import type {
  ClimateAnalysisResult,
  MonteCarloResult,
  PropertyProfile,
  SimulationConfig,
  SpeciesRecord,
} from '@/types/nativa';
import { generateSpeciesGrowthCurves } from './biology';
import { evaluatePortfolioFinances, resolveSpeciesEconomics } from './finance';
import {
  choleskyDecomposition,
  clamp,
  createNormalSampler,
  mean,
  mulberry32,
  quantile,
  stdDev,
} from './math';

export function buildSpeciesCorrelationMatrix(
  speciesIds: string[],
  speciesById: Record<string, SpeciesRecord>,
  climate: ClimateAnalysisResult
): number[][] {
  const n = speciesIds.length;
  const corr: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const climateStressFactor = clamp(climate.annualPrecipCv * 1.4, 0.15, 0.45);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) {
        corr[i][j] = 1.0;
        continue;
      }
      const si = speciesById[speciesIds[i]];
      const sj = speciesById[speciesIds[j]];
      if (!si || !sj) {
        corr[i][j] = 0.2;
        continue;
      }
      // Shared exposure to regional climate events (NEVER assume independence!)
      let rho = si.biome === sj.biome ? 0.30 + climateStressFactor * 0.45 : 0.12;
      // Same drought sensitivity increases shared climate risk
      if (si.physiology.droughtTolerance === sj.physiology.droughtTolerance) rho += 0.14;
      // Same flood tolerance increases shared hydrological risk
      if (si.physiology.floodTolerance === sj.physiology.floodTolerance) rho += 0.08;
      // Same family / pest guild adds biotic correlation
      if (si.family === sj.family) rho += 0.12;
      // Same product category adds market co-movement
      if (si.category === sj.category) rho += 0.07;

      corr[i][j] = Number(clamp(rho, 0.08, 0.88).toFixed(3));
    }
  }
  return corr;
}

/**
 * High-performance correlated Monte Carlo engine (1,000 / 5,000 / 10,000 trajectories).
 * Preserves:
 * - Cross-species climate correlation (via Cholesky decomposition)
 * - Temporal autocorrelation AR(1) in climate anomalies across years
 * - Yield-price correlation per species
 * - Reproducible seeded PRNG (Mulberry32)
 */
export function runMonteCarloSimulation(
  weights: Record<string, number>,
  speciesById: Record<string, SpeciesRecord>,
  property: PropertyProfile,
  climate: ClimateAnalysisResult,
  config: SimulationConfig,
  effectiveAreaHa: number
): MonteCarloResult {
  const runs = config.monteCarloRuns;
  const activeEntries = Object.entries(weights).filter(([, w]) => w > 1e-5);

  if (activeEntries.length === 0 || effectiveAreaHa <= 0) {
    return {
      runs,
      seed: config.seed,
      meanNpvBrl: 0,
      medianNpvBrl: 0,
      stdNpvBrl: 0,
      p5NpvBrl: 0,
      p10NpvBrl: 0,
      p50NpvBrl: 0,
      p90NpvBrl: 0,
      p95NpvBrl: 0,
      simulatedLossFrequencyPct: 100,
      var95Brl: 0,
      cvar95Brl: 0,
      maxCashDeficitP95Brl: 0,
      histogram: [],
      tornado: [],
      stressTests: [],
      interpretation: 'Nenhuma espécie alocada para simulação estocástica.',
    };
  }

  const spIds = activeEntries.map(([id]) => id);
  const spWeights = activeEntries.map(([, w]) => w);
  const k = spIds.length;
  const horizon = Math.max(3, Math.min(35, Math.round(config.horizonYears)));
  const effectiveDiscountRate = config.useNominalValues
    ? (1 + config.discountRateReal) * (1 + config.inflationRate) - 1
    : config.discountRateReal;

  const corrMatrix = buildSpeciesCorrelationMatrix(spIds, speciesById, climate);
  const L = choleskyDecomposition(corrMatrix);

  // Precompute deterministic baseline profiles per species for fast vectorized simulation
  const baseProfiles = spIds.map((id) => {
    const sp = speciesById[id];
    const econ = resolveSpeciesEconomics(sp, property, climate, config);
    const curve = generateSpeciesGrowthCurves(sp, horizon, 1.0);
    return {
      sp,
      econ,
      yieldCv: Math.max(0.02, sp.production.interannualVariationCv.value),
      priceCv: Math.max(0.02, sp.economics.priceVolatilityCv.value),
      priceYieldCorr: clamp(sp.economics.priceYieldCorrelation, -0.6, 0.3),
      droughtSens: sp.economics.climateSensitivityDrought,
      maturityByYear: curve.map((c) => c.relativeYieldFactor),
    };
  });

  const discountFactors = Array.from({ length: horizon + 1 }, (_, t) => Math.pow(1 + effectiveDiscountRate, t));
  const inflationFactors = Array.from({ length: horizon + 1 }, (_, t) =>
    config.useNominalValues ? Math.pow(1 + config.inflationRate, t) : 1.0
  );

  // Historical climate precipitation CV & crisis volatility boost
  const climVolatility = clamp(climate.annualPrecipCv, 0.08, 0.35) * (config.climateScenario.isCrisis ? 1.35 : 1.0);
  const extremeProb = clamp(0.06 + config.climateScenario.extremeEventIntensity * 0.14, 0.04, 0.28);

  const rng = mulberry32(config.seed);
  const randn = createNormalSampler(rng);

  const npvs = new Float64Array(runs);
  const maxDeficits = new Float64Array(runs);
  const zIndep = new Float64Array(k);
  const zCorr = new Float64Array(k);

  for (let r = 0; r < runs; r++) {
    // Initial cost & mortality shock for trajectory r
    const costShock = clamp(1 + randn() * 0.10, 0.72, 1.42);
    const survivalGlobalShock = clamp(1 + randn() * 0.09, 0.55, 1.12);

    // Per-trajectory persistent price regime shift
    const priceRegime = new Float64Array(k);
    for (let i = 0; i < k; i++) {
      priceRegime[i] = clamp(1 + randn() * baseProfiles[i].priceCv * 0.65, 0.45, 1.75);
    }

    let cumCash = 0;
    let maxNeg = 0;
    let npv = 0;
    let prevClimateAnom = 0; // AR(1) temporal persistence for multi-year droughts

    for (let year = 0; year <= horizon; year++) {
      // AR(1) climate anomaly (phi = 0.35 preserves multi-year dry spells)
      const climateInnov = randn() * climVolatility;
      const climateAnom = 0.35 * prevClimateAnom + Math.sqrt(1 - 0.35 * 0.35) * climateInnov;
      prevClimateAnom = climateAnom;

      // Occasional acute extreme event (severe drought/fire/storm)
      const isExtremeYear = year >= 1 && rng() < extremeProb;
      const extremeMultiplier = isExtremeYear ? clamp(0.72 - config.climateScenario.extremeEventIntensity * 0.25, 0.35, 0.85) : 1.0;

      // Correlated species shocks via Cholesky L
      for (let i = 0; i < k; i++) zIndep[i] = randn();
      for (let i = 0; i < k; i++) {
        let s = 0;
        for (let j = 0; j <= i; j++) s += L[i][j] * zIndep[j];
        zCorr[i] = s;
      }

      const inf = inflationFactors[year];
      let capex = 0;
      let opex = 0;
      let replant = 0;
      let logProc = 0;
      let grossRev = 0;

      for (let i = 0; i < k; i++) {
        const prof = baseProfiles[i];
        const spArea = effectiveAreaHa * spWeights[i];

        if (year === 0) {
          capex += spArea * prof.econ.capexPerHaBrl * costShock;
        }
        if (year === 1) {
          const effSurv = clamp(prof.econ.survivalRate * survivalGlobalShock * (isExtremeYear ? 0.86 : 1), 0.05, 0.99);
          const mort = 1 - effSurv;
          replant += spArea * prof.econ.capexPerHaBrl * costShock * Math.min(0.45, mort * 0.55);
        }
        if (year >= 1) {
          opex += spArea * prof.econ.opexPerHaYearBrl * costShock;
          const maturity = prof.maturityByYear[year] ?? 0;
          if (maturity > 0) {
            // Shared climate anomaly + correlated biological shock
            const climEffect = 1 + climateAnom * (0.6 + prof.droughtSens * 1.4);
            const bioShock = 1 + zCorr[i] * prof.yieldCv;
            const yFactor = clamp(climEffect * bioShock * extremeMultiplier * survivalGlobalShock, 0.08, 1.75);

            // Price shock correlated with yield shock (supply-price elasticity)
            const pNoise = prof.priceYieldCorr * zCorr[i] + Math.sqrt(1 - prof.priceYieldCorr ** 2) * randn();
            const pFactor = clamp(priceRegime[i] * (1 + pNoise * prof.priceCv * 0.55), 0.35, 2.0);

            const prodKg = spArea * prof.econ.effectiveYieldKgHa * maturity * yFactor;
            grossRev += prodKg * prof.econ.unitPriceBrlKg * pFactor;
            logProc += prodKg * prof.econ.logisticsAndProcPerKgBrl * costShock;
          }
        }
      }

      const techAssist = year >= 1 ? opex * 0.04 : 0;
      const oppCost = year >= 1 ? effectiveAreaHa * config.landOpportunityCostPerHaYear : 0;

      const capexAdj = capex * inf;
      const opexAdj = (opex + techAssist) * inf;
      const replantAdj = replant * inf;
      const logProcAdj = logProc * inf;
      const grossRevAdj = grossRev * inf;
      const oppAdj = oppCost * inf;

      const opProfit = Math.max(0, grossRevAdj - opexAdj - logProcAdj);
      const tax = opProfit * clamp(config.taxRate, 0, 0.45);
      const netCf = grossRevAdj - capexAdj - opexAdj - replantAdj - logProcAdj - oppAdj - tax;

      cumCash += netCf;
      if (cumCash < maxNeg) maxNeg = cumCash;
      npv += netCf / discountFactors[year];
    }

    npvs[r] = npv;
    maxDeficits[r] = Math.abs(Math.min(0, maxNeg));
  }

  const sortedNpvs = Array.from(npvs).sort((a, b) => a - b);
  const sortedDeficits = Array.from(maxDeficits).sort((a, b) => a - b);

  const meanNpv = mean(sortedNpvs);
  const sdNpv = stdDev(sortedNpvs, true);
  const p5 = quantile(sortedNpvs, 0.05);
  const p10 = quantile(sortedNpvs, 0.10);
  const p50 = quantile(sortedNpvs, 0.50);
  const p90 = quantile(sortedNpvs, 0.90);
  const p95 = quantile(sortedNpvs, 0.95);
  const lossCount = sortedNpvs.filter((v) => v < 0).length;
  const simulatedLossFrequencyPct = Number(((lossCount / runs) * 100).toFixed(1));

  // VaR 95% (5th percentile outcome) and CVaR 95% (mean of worst 5% outcomes)
  const var95 = p5;
  const tailCutoff = Math.max(1, Math.floor(runs * 0.05));
  const cvar95 = mean(sortedNpvs.slice(0, tailCutoff));
  const maxCashDeficitP95 = quantile(sortedDeficits, 0.95);

  // Build 12-bin histogram
  const minVal = sortedNpvs[0];
  const maxVal = sortedNpvs[sortedNpvs.length - 1];
  const binsCount = 12;
  const span = Math.max(1000, maxVal - minVal);
  const step = span / binsCount;
  const histogram = Array.from({ length: binsCount }, (_, b) => {
    const lo = minVal + b * step;
    const hi = lo + step;
    const count = sortedNpvs.filter((v) => (b === binsCount - 1 ? v >= lo && v <= hi : v >= lo && v < hi)).length;
    return {
      binLabel: `${Math.round(lo / 1000)}k`,
      minVal: Math.round(lo),
      maxVal: Math.round(hi),
      count,
      pct: Number(((count / runs) * 100).toFixed(1)),
    };
  });

  // Tornado one-at-a-time sensitivity analysis (-20% vs +20% on key drivers)
  const tornadoSpecs: { variable: string; low: () => number; high: () => number }[] = [
    {
      variable: 'Preço de Comercialização (±20%)',
      low: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, config, effectiveAreaHa, {
          priceShockBySpecies: Object.fromEntries(spIds.map((id) => [id, 0.8])),
        }).npvBrl,
      high: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, config, effectiveAreaHa, {
          priceShockBySpecies: Object.fromEntries(spIds.map((id) => [id, 1.2])),
        }).npvBrl,
    },
    {
      variable: 'Produtividade Biológica (±20%)',
      low: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, config, effectiveAreaHa, {
          yieldShockBySpecies: Object.fromEntries(spIds.map((id) => [id, 0.8])),
        }).npvBrl,
      high: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, config, effectiveAreaHa, {
          yieldShockBySpecies: Object.fromEntries(spIds.map((id) => [id, 1.2])),
        }).npvBrl,
    },
    {
      variable: 'Custos (CAPEX / OPEX / Frete ±20%)',
      low: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, config, effectiveAreaHa, {
          costShock: 1.2,
        }).npvBrl,
      high: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, config, effectiveAreaHa, {
          costShock: 0.8,
        }).npvBrl,
    },
    {
      variable: 'Taxa Real de Desconto (±2,5 p.p.)',
      low: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, {
          ...config,
          discountRateReal: config.discountRateReal + 0.025,
        }, effectiveAreaHa).npvBrl,
      high: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, {
          ...config,
          discountRateReal: Math.max(0.02, config.discountRateReal - 0.025),
        }, effectiveAreaHa).npvBrl,
    },
    {
      variable: 'Sobrevivência de Mudas (±15%)',
      low: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, config, effectiveAreaHa, {
          survivalShockBySpecies: Object.fromEntries(spIds.map((id) => [id, 0.85])),
        }).npvBrl,
      high: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, config, effectiveAreaHa, {
          survivalShockBySpecies: Object.fromEntries(spIds.map((id) => [id, 1.12])),
        }).npvBrl,
    },
    {
      variable: 'Precipitação Anual (±20%)',
      low: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, {
          ...config,
          climateScenario: { ...config.climateScenario, precipDeltaPct: config.climateScenario.precipDeltaPct - 20 },
        }, effectiveAreaHa).npvBrl,
      high: () =>
        evaluatePortfolioFinances(weights, speciesById, property, climate, {
          ...config,
          climateScenario: { ...config.climateScenario, precipDeltaPct: config.climateScenario.precipDeltaPct + 20 },
        }, effectiveAreaHa).npvBrl,
    },
  ];

  const tornado = tornadoSpecs
    .map((t) => {
      const lowNpvBrl = t.low();
      const highNpvBrl = t.high();
      return {
        variable: t.variable,
        lowNpvBrl,
        highNpvBrl,
        spreadBrl: Math.abs(highNpvBrl - lowNpvBrl),
      };
    })
    .sort((a, b) => b.spreadBrl - a.spreadBrl);

  // Structured 9 Stress Tests (Section 13)
  const baseDetNpv = evaluatePortfolioFinances(weights, speciesById, property, climate, config, effectiveAreaHa).npvBrl;
  const stressConfigs: { id: string; label: string; cfg: SimulationConfig }[] = [
    {
      id: 'conservador',
      label: 'Conservador (-10% preço, +10% custo)',
      cfg: { ...config, climateScenario: { ...config.climateScenario, priceShockPct: -10, costShockPct: 10 } },
    },
    {
      id: 'central',
      label: 'Central (premissas atuais)',
      cfg: config,
    },
    {
      id: 'favoravel',
      label: 'Favorável (+12% preço, -8% custo)',
      cfg: { ...config, climateScenario: { ...config.climateScenario, priceShockPct: 12, costShockPct: -8 } },
    },
    {
      id: 'seca_prolongada',
      label: 'Seca Prolongada (-25% chuva, +1,5 °C)',
      cfg: {
        ...config,
        climateScenario: { ...config.climateScenario, precipDeltaPct: -25, tempDeltaC: 1.5, drySpellMultiplier: 1.55 },
      },
    },
    {
      id: 'excesso_precip',
      label: 'Excesso de Precipitação (+25% chuva)',
      cfg: {
        ...config,
        climateScenario: { ...config.climateScenario, precipDeltaPct: 25, floodShift: true, costShockPct: 8 },
      },
    },
    {
      id: 'queda_precos',
      label: 'Queda de Preços (-20%)',
      cfg: { ...config, climateScenario: { ...config.climateScenario, priceShockPct: -20 } },
    },
    {
      id: 'aumento_custos',
      label: 'Aumento de Custos (+20%)',
      cfg: { ...config, climateScenario: { ...config.climateScenario, costShockPct: 20 } },
    },
    {
      id: 'perda_comprador',
      label: 'Perda Parcial de Comprador (-30% escoamento)',
      cfg: { ...config, climateScenario: { ...config.climateScenario, buyerLossPct: 30 } },
    },
    {
      id: 'eventos_combinados',
      label: 'Eventos Combinados (Seca +2,5 °C + Queda Preço -15%)',
      cfg: {
        ...config,
        climateScenario: {
          ...config.climateScenario,
          tempDeltaC: 2.5,
          precipDeltaPct: -25,
          drySpellMultiplier: 1.65,
          priceShockPct: -15,
          costShockPct: 12,
          isCrisis: true,
        },
      },
    },
  ];

  const stressTests = stressConfigs.map((sc) => {
    const fin = evaluatePortfolioFinances(weights, speciesById, property, climate, sc.cfg, effectiveAreaHa);
    // Estimate loss frequency shift analytically from std dev relative to central
    const zLoss = sdNpv > 1 ? -fin.npvBrl / sdNpv : fin.npvBrl < 0 ? 3 : -3;
    const estLossPct = Number(clamp(50 * (1 + Math.tanh(zLoss * 0.72)), 0, 100).toFixed(1));
    return {
      id: sc.id,
      label: sc.label,
      npvBrl: fin.npvBrl,
      deltaNpvBrl: fin.npvBrl - baseDetNpv,
      lossFrequencyPct: estLossPct,
      capexBrl: fin.initialInvestmentBrl,
      viable: fin.viable,
    };
  });

  const interpretation =
    `Em ${simulatedLossFrequencyPct.toFixed(1)}% das ${runs.toLocaleString('pt-BR')} trajetórias simuladas (semente ${config.seed}), o projeto não recuperou o capital descontado no horizonte de ${horizon} anos (VPL < 0). ` +
    `O VPL mediano (P50) é de R$ ${Math.round(p50).toLocaleString('pt-BR')}, com 5% dos piores cenários abaixo de R$ ${Math.round(var95).toLocaleString('pt-BR')} (VaR 95%) e média da cauda adversa de R$ ${Math.round(cvar95).toLocaleString('pt-BR')} (CVaR 95%). ` +
    `Atenção metodológica: esta é uma frequência simulada condicional às premissas e matriz de covariância adotadas — não equivale a frequência histórica observada nem a probabilidade preditiva validada em campo.`;

  return {
    runs,
    seed: config.seed,
    meanNpvBrl: Math.round(meanNpv),
    medianNpvBrl: Math.round(p50),
    stdNpvBrl: Math.round(sdNpv),
    p5NpvBrl: Math.round(p5),
    p10NpvBrl: Math.round(p10),
    p50NpvBrl: Math.round(p50),
    p90NpvBrl: Math.round(p90),
    p95NpvBrl: Math.round(p95),
    simulatedLossFrequencyPct,
    var95Brl: Math.round(var95),
    cvar95Brl: Math.round(cvar95),
    maxCashDeficitP95Brl: Math.round(maxCashDeficitP95),
    histogram,
    tornado,
    stressTests,
    interpretation,
  };
}
