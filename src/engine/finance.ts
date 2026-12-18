import type {
  ClimateAnalysisResult,
  FinancialSummary,
  PropertyProfile,
  SimulationConfig,
  SpeciesRecord,
  UnviableAlternative,
  YearlyCashFlow,
} from '@/types/nativa';
import { evaluateSpeciesEnvironmentFit, generateSpeciesGrowthCurves } from './biology';
import { clamp } from './math';

export interface SpeciesAdjustedEconomics {
  species: SpeciesRecord;
  survivalRate: number;
  effectiveYieldKgHa: number;
  unitPriceBrlKg: number;
  capexPerHaBrl: number;
  opexPerHaYearBrl: number;
  logisticsAndProcPerKgBrl: number;
  safYieldFactor: number;
}

export function resolveSpeciesEconomics(
  species: SpeciesRecord,
  property: PropertyProfile,
  climate: ClimateAnalysisResult,
  config: SimulationConfig,
  overrides?: { yieldShock?: number; priceShock?: number; costShock?: number; survivalShock?: number }
): SpeciesAdjustedEconomics {
  const env = evaluateSpeciesEnvironmentFit(species, property, climate, config.climateScenario);

  const baseSurvival = config.customSurvivalOverrides[species.id] ?? species.growth.baselineSurvivalRate.value;
  const survivalRate = clamp(
    baseSurvival * env.survivalMultiplier * (overrides?.survivalShock ?? 1),
    0,
    0.99
  );

  const baseYield = config.customYieldOverrides[species.id] ?? species.production.yieldPerHaKg.value;
  const safYieldFactor = config.mode === 'saf_consorciado' ? species.economics.safShadeCompatibilityFactor : 1.0;

  // Never sum monoculture yields naively in SAF mode: apply shade/competition factor + post-harvest loss + survival
  const postHarvestRetained = clamp(1 - species.production.postHarvestLossRate.value, 0.3, 1.0);
  const buyerLossRetained = clamp(1 - config.climateScenario.buyerLossPct / 100, 0, 1);

  const effectiveYieldKgHa = Math.max(
    0,
    baseYield *
      env.yieldMultiplier *
      safYieldFactor *
      survivalRate *
      postHarvestRetained *
      buyerLossRetained *
      (overrides?.yieldShock ?? 1)
  );

  const rawPrice = config.customPriceOverrides[species.id] ?? species.economics.farmgatePricePerKgBrl.value;
  const safePrice = Math.max(0, rawPrice);
  const valueAddMult = config.includeProcessingValueAdd ? species.economics.processingValueMultiplier : 1.0;
  const scenarioPriceFactor = Math.max(0, 1 + config.climateScenario.priceShockPct / 100);
  const unitPriceBrlKg = safePrice * valueAddMult * scenarioPriceFactor * (overrides?.priceShock ?? 1);

  const scenarioCostFactor = Math.max(0.2, 1 + config.climateScenario.costShockPct / 100) * (overrides?.costShock ?? 1);
  // Distance penalty to processing/road slightly adjusts operational/logistics cost
  const roadPenalty = 1 + clamp((property.distanceRoadKm - 5) * 0.004, 0, 0.18);
  const spDistFactor = clamp(property.distanceSaoPauloKm / 1800, 0.65, 1.65);

  const capexPerHaBrl = species.economics.capexPerHaBrl.value * scenarioCostFactor * roadPenalty;
  const opexPerHaYearBrl = species.economics.opexPerHaYearBrl.value * scenarioCostFactor;
  const processingCost = config.includeProcessingValueAdd ? species.economics.processingCostPerKgBrl.value : 0;
  const freightCost = species.economics.freightCostPerKgToSpBrl.value * spDistFactor;
  const logisticsAndProcPerKgBrl = (processingCost + freightCost) * scenarioCostFactor;

  return {
    species,
    survivalRate,
    effectiveYieldKgHa,
    unitPriceBrlKg,
    capexPerHaBrl,
    opexPerHaYearBrl,
    logisticsAndProcPerKgBrl,
    safYieldFactor,
  };
}

/**
 * Compute Internal Rate of Return (IRR) via guarded bisection on [-0.85, 2.5].
 * Returns null if cash flows never change sign or have no root in range.
 */
export function computeIRR(cashFlows: number[]): number | null {
  if (cashFlows.length < 2) return null;
  const hasPos = cashFlows.some((c) => c > 0);
  const hasNeg = cashFlows.some((c) => c < 0);
  if (!hasPos || !hasNeg) return null;

  const npvAt = (r: number) =>
    cashFlows.reduce((acc, cf, t) => acc + cf / Math.pow(1 + r, t), 0);

  let lo = -0.8;
  let hi = 2.5;
  let fLo = npvAt(lo);
  let fHi = npvAt(hi);

  if (fLo * fHi > 0) {
    // Try narrower scan for sign change
    let found = false;
    for (let r = -0.5; r <= 2.0; r += 0.05) {
      const val = npvAt(r);
      if (val * fLo <= 0) {
        hi = r;
        fHi = val;
        found = true;
        break;
      }
      lo = r;
      fLo = val;
    }
    if (!found) return null;
  }

  for (let iter = 0; iter < 60; iter++) {
    const mid = (lo + hi) / 2;
    const fMid = npvAt(mid);
    if (Math.abs(fMid) < 1e-4 || Math.abs(hi - lo) < 1e-6) {
      return Number((mid * 100).toFixed(2));
    }
    if (fLo * fMid <= 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return Number((((lo + hi) / 2) * 100).toFixed(2));
}

/**
 * Core deterministic financial model for a given portfolio allocation (weights sum to 1 over effectiveAreaHa).
 */
export function evaluatePortfolioFinances(
  weights: Record<string, number>,
  speciesById: Record<string, SpeciesRecord>,
  property: PropertyProfile,
  climate: ClimateAnalysisResult,
  config: SimulationConfig,
  areaOverrideHa?: number,
  shockOverrides?: {
    yieldShockBySpecies?: Record<string, number>;
    priceShockBySpecies?: Record<string, number>;
    costShock?: number;
    survivalShockBySpecies?: Record<string, number>;
    freightDiscountFactor?: number;
    processingDiscountFactor?: number;
    phasedPlanting?: boolean;
  }
): FinancialSummary {
  const areaHa = Math.max(0, areaOverrideHa ?? property.restorationAreaHa);
  const horizon = Math.max(3, Math.min(35, Math.round(config.horizonYears)));

  // Maintain strict consistency between real and nominal discount rates (Fisher equation)
  const effectiveDiscountRate = config.useNominalValues
    ? (1 + config.discountRateReal) * (1 + config.inflationRate) - 1
    : config.discountRateReal;

  const activeEntries = Object.entries(weights).filter(([, w]) => w > 1e-5 && areaHa > 0);
  const growthCache = new Map<string, ReturnType<typeof generateSpeciesGrowthCurves>>();
  const econCache = new Map<string, SpeciesAdjustedEconomics>();

  for (const [spId] of activeEntries) {
    const sp = speciesById[spId];
    if (!sp) continue;
    growthCache.set(spId, generateSpeciesGrowthCurves(sp, horizon, 1.0));
    econCache.set(
      spId,
      resolveSpeciesEconomics(sp, property, climate, config, {
        yieldShock: shockOverrides?.yieldShockBySpecies?.[spId],
        priceShock: shockOverrides?.priceShockBySpecies?.[spId],
        costShock: shockOverrides?.costShock,
        survivalShock: shockOverrides?.survivalShockBySpecies?.[spId],
      })
    );
  }

  const cashFlows: YearlyCashFlow[] = [];
  let cumulativeCash = 0;
  let cumulativeDisc = 0;
  let totalCapex = 0;
  let totalOpex = 0;
  let totalGrossRev = 0;
  let totalNetRev = 0;
  let totalProdKg = 0;
  let totalVariableCost = 0;
  let maxNegCumulative = 0;
  let simplePayback: number | null = null;
  let discountedPayback: number | null = null;
  let breakEvenYear: number | null = null;
  let firstRevenueYear: number | null = null;

  for (let year = 0; year <= horizon; year++) {
    const inflationMult = config.useNominalValues ? Math.pow(1 + config.inflationRate, year) : 1.0;

    let capex = 0;
    let opex = 0;
    let replanting = 0;
    let logAndProc = 0;
    let grossRev = 0;
    let prodKg = 0;

    for (const [spId, w] of activeEntries) {
      const econ = econCache.get(spId);
      const curve = growthCache.get(spId);
      if (!econ || !curve) continue;
      const spArea = areaHa * w;

      if (shockOverrides?.phasedPlanting) {
        // Phased planting: 50% Year 0, 50% Year 2
        if (year === 0) capex += spArea * 0.5 * econ.capexPerHaBrl;
        if (year === 2) capex += spArea * 0.5 * econ.capexPerHaBrl;
      } else {
        if (year === 0) capex += spArea * econ.capexPerHaBrl;
      }

      if (year === 1) {
        // Replanting proportional to first-year seedling mortality (capped at 45% CAPEX)
        const mortality = clamp(1 - econ.survivalRate, 0, 0.95);
        replanting += spArea * econ.capexPerHaBrl * Math.min(0.45, mortality * 0.55);
      }

      if (year >= 1) {
        opex += spArea * econ.opexPerHaYearBrl;
        const maturityFactor = shockOverrides?.phasedPlanting
          ? 0.5 * (curve[year]?.relativeYieldFactor ?? 0) +
            0.5 * (year >= 2 ? (curve[year - 2]?.relativeYieldFactor ?? 0) : 0)
          : curve[year]?.relativeYieldFactor ?? 0;

        const yearProd = spArea * econ.effectiveYieldKgHa * maturityFactor;
        prodKg += yearProd;
        grossRev += yearProd * econ.unitPriceBrlKg;

        const freightMult = shockOverrides?.freightDiscountFactor ?? 1.0;
        const procMult = shockOverrides?.processingDiscountFactor ?? 1.0;
        const adjustedUnitLogProc = econ.logisticsAndProcPerKgBrl * ((freightMult + procMult) / 2);
        logAndProc += yearProd * adjustedUnitLogProc;
      }
    }

    // Technical assistance & monitoring (~4% of OPEX when active)
    const techAssist = year >= 1 ? opex * 0.04 : 0;
    const oppCost = year >= 1 ? areaHa * config.landOpportunityCostPerHaYear : 0;

    capex *= inflationMult;
    opex = (opex + techAssist) * inflationMult;
    replanting *= inflationMult;
    logAndProc *= inflationMult;
    grossRev *= inflationMult;
    const oppCostAdj = oppCost * inflationMult;

    const operatingProfit = Math.max(0, grossRev - opex - logAndProc);
    const taxes = operatingProfit * clamp(config.taxRate, 0, 0.45);
    const netCashFlow = grossRev - capex - opex - replanting - logAndProc - oppCostAdj - taxes;

    const prevCum = cumulativeCash;
    const prevDisc = cumulativeDisc;
    cumulativeCash += netCashFlow;
    const discounted = netCashFlow / Math.pow(1 + effectiveDiscountRate, year);
    cumulativeDisc += discounted;

    if (cumulativeCash < maxNegCumulative) maxNegCumulative = cumulativeCash;
    if (grossRev > 0 && firstRevenueYear === null) firstRevenueYear = year;
    if (year > 0 && prevCum < 0 && cumulativeCash >= 0 && simplePayback === null) {
      const frac = netCashFlow > 0 ? Math.abs(prevCum) / netCashFlow : 0;
      simplePayback = Number((year - 1 + clamp(frac, 0, 1)).toFixed(1));
    }
    if (year > 0 && prevDisc < 0 && cumulativeDisc >= 0 && discountedPayback === null) {
      const frac = discounted > 0 ? Math.abs(prevDisc) / discounted : 0;
      discountedPayback = Number((year - 1 + clamp(frac, 0, 1)).toFixed(1));
    }
    if (year > 0 && netCashFlow > 0 && breakEvenYear === null) {
      breakEvenYear = year;
    }

    totalCapex += capex + replanting;
    totalOpex += opex + oppCostAdj;
    totalGrossRev += grossRev;
    totalNetRev += Math.max(0, grossRev - logAndProc - taxes);
    totalVariableCost += logAndProc + taxes;
    totalProdKg += prodKg;

    cashFlows.push({
      year,
      capexBrl: Math.round(capex),
      opexBrl: Math.round(opex),
      replantingBrl: Math.round(replanting),
      logisticsAndProcessingBrl: Math.round(logAndProc),
      opportunityCostBrl: Math.round(oppCostAdj),
      grossRevenueBrl: Math.round(grossRev),
      taxesBrl: Math.round(taxes),
      netCashFlowBrl: Math.round(netCashFlow),
      cumulativeCashFlowBrl: Math.round(cumulativeCash),
      discountedCashFlowBrl: Math.round(discounted),
      cumulativeDiscountedBrl: Math.round(cumulativeDisc),
      productionKg: Math.round(prodKg),
    });
  }

  const initialInvestmentBrl = cashFlows[0]?.capexBrl ?? 0;
  const npvBrl = Math.round(cumulativeDisc);
  const irrPct = computeIRR(cashFlows.map((c) => c.netCashFlowBrl));
  const roiPct = totalCapex > 0 ? Number((((totalGrossRev - totalCapex - totalOpex - totalVariableCost) / totalCapex) * 100).toFixed(1)) : 0;
  const contributionMarginPct =
    totalGrossRev > 0 ? Number((((totalGrossRev - totalVariableCost) / totalGrossRev) * 100).toFixed(1)) : 0;
  const totalCostAll = totalCapex + totalOpex + totalVariableCost;
  const minCommercialPricePerKgBrl = totalProdKg > 0 ? Number((totalCostAll / totalProdKg).toFixed(2)) : 0;
  const workingCapitalNeededBrl = Math.round(Math.abs(Math.min(0, maxNegCumulative)));
  const budgetExceededBrl = Math.max(0, Math.round(initialInvestmentBrl - property.availableCapitalBrl));

  return {
    initialInvestmentBrl,
    totalCapexBrl: Math.round(totalCapex),
    totalOpexBrl: Math.round(totalOpex),
    totalGrossRevenueBrl: Math.round(totalGrossRev),
    totalNetRevenueBrl: Math.round(totalNetRev),
    npvBrl,
    irrPct,
    simplePaybackYears: simplePayback,
    discountedPaybackYears: discountedPayback,
    roiPct,
    contributionMarginPct,
    breakEvenYear,
    minCommercialPricePerKgBrl,
    workingCapitalNeededBrl,
    firstRevenueYear,
    viable: npvBrl > 0 && budgetExceededBrl === 0 && totalProdKg > 0,
    budgetExceededBrl,
    cashFlows,
  };
}

/**
 * Automatic Unviable-Project Alternatives Analyzer (Section 14).
 * Quantifies concrete structural adjustments when NPV <= 0 or capital is exceeded.
 */
export function analyzeUnviableAlternatives(
  baseFinancial: FinancialSummary,
  weights: Record<string, number>,
  speciesById: Record<string, SpeciesRecord>,
  property: PropertyProfile,
  climate: ClimateAnalysisResult,
  config: SimulationConfig,
  eligibleSpeciesIds: string[]
): UnviableAlternative[] {
  if (baseFinancial.viable) return [];

  const alternatives: UnviableAlternative[] = [];

  // 1. Reduce initial area to fit available capital
  if (baseFinancial.initialInvestmentBrl > property.availableCapitalBrl && baseFinancial.initialInvestmentBrl > 0) {
    const affordableArea = Math.max(
      0.5,
      Number(((property.availableCapitalBrl / baseFinancial.initialInvestmentBrl) * property.restorationAreaHa * 0.95).toFixed(1))
    );
    const fin = evaluatePortfolioFinances(weights, speciesById, property, climate, config, affordableArea);
    alternatives.push({
      strategy: 'Redução da área inicial',
      description: `Ajustar implantação inicial de ${property.restorationAreaHa} ha para ${affordableArea} ha compatível com o capital disponível.`,
      requiredChange: `Reduzir área em ${Math.round((1 - affordableArea / property.restorationAreaHa) * 100)}%`,
      projectedNpvBrl: fin.npvBrl,
      projectedCapexBrl: fin.initialInvestmentBrl,
      resolvesViability: fin.viable,
    });
  }

  // 2. Phased planting (50% Ano 0 + 50% Ano 2)
  {
    const fin = evaluatePortfolioFinances(weights, speciesById, property, climate, config, property.restorationAreaHa, {
      phasedPlanting: true,
    });
    alternatives.push({
      strategy: 'Implantação em etapas (50% Ano 0 / 50% Ano 2)',
      description: 'Dilui o pico de CAPEX inicial e reduz a necessidade imediata de capital de giro.',
      requiredChange: 'Escalonar 50% do plantio para o 2º ano',
      projectedNpvBrl: fin.npvBrl,
      projectedCapexBrl: fin.initialInvestmentBrl,
      resolvesViability: fin.viable,
    });
  }

  // 3. Collective processing & shared logistics (-25% freight & processing)
  {
    const fin = evaluatePortfolioFinances(weights, speciesById, property, climate, config, property.restorationAreaHa, {
      freightDiscountFactor: 0.72,
      processingDiscountFactor: 0.75,
    });
    alternatives.push({
      strategy: 'Beneficiamento coletivo e frete compartilhado (SP)',
      description: 'Consolidação de lotes em cooperativa para reduzir custos de frete e agroindústria em ~25%.',
      requiredChange: 'Reduzir custo logístico/beneficiamento em 25% via arranjo coletivo',
      projectedNpvBrl: fin.npvBrl,
      projectedCapexBrl: fin.initialInvestmentBrl,
      resolvesViability: fin.viable,
    });
  }

  // 4. Extend investment horizon (+5 years, up to 25)
  if (config.horizonYears < 25) {
    const extHorizon = Math.min(25, config.horizonYears + 5);
    const fin = evaluatePortfolioFinances(weights, speciesById, property, climate, {
      ...config,
      horizonYears: extHorizon,
    });
    alternatives.push({
      strategy: `Ampliação do horizonte de análise (${config.horizonYears} → ${extHorizon} anos)`,
      description: 'Captura maturação plena de espécies florestais perenes de ciclo mais longo.',
      requiredChange: `Estender horizonte em +${extHorizon - config.horizonYears} anos`,
      projectedNpvBrl: fin.npvBrl,
      projectedCapexBrl: fin.initialInvestmentBrl,
      resolvesViability: fin.viable,
    });
  }

  // 5. Early-revenue species mix shift
  if (eligibleSpeciesIds.length >= 2) {
    const sortedEarly = [...eligibleSpeciesIds].sort(
      (a, b) => speciesById[a].growth.firstProductionYear.value - speciesById[b].growth.firstProductionYear.value
    );
    const earlyWeights: Record<string, number> = {};
    const topK = sortedEarly.slice(0, Math.min(3, sortedEarly.length));
    const shares = topK.length === 3 ? [0.5, 0.3, 0.2] : topK.length === 2 ? [0.6, 0.4] : [1.0];
    topK.forEach((id, i) => {
      earlyWeights[id] = shares[i];
    });
    const fin = evaluatePortfolioFinances(earlyWeights, speciesById, property, climate, config);
    alternatives.push({
      strategy: 'Priorização de espécies de retorno antecipado',
      description: `Concentrar alocação nas espécies elegíveis mais precoces (${topK.map((id) => speciesById[id].popularName).join(', ')}).`,
      requiredChange: 'Rebalancear portfólio para antecipar primeira receita',
      projectedNpvBrl: fin.npvBrl,
      projectedCapexBrl: fin.initialInvestmentBrl,
      resolvesViability: fin.viable,
    });
  }

  // 6. Price renegotiation / direct SP buyer channel (+20% price)
  {
    const priceShocks = Object.fromEntries(Object.keys(weights).map((id) => [id, 1.22]));
    const fin = evaluatePortfolioFinances(weights, speciesById, property, climate, config, property.restorationAreaHa, {
      priceShockBySpecies: priceShocks,
    });
    alternatives.push({
      strategy: 'Renegociação comercial / acesso direto a compradores em SP (+22% preço)',
      description: 'Reduzir intermediação via venda de produto beneficiado com rastreabilidade diretamente a indústrias/atacado.',
      requiredChange: 'Aumentar preço líquido realizado em +22% (via qualidade/origem)',
      projectedNpvBrl: fin.npvBrl,
      projectedCapexBrl: fin.initialInvestmentBrl,
      resolvesViability: fin.viable,
    });
  }

  // 7. Public credit (Pronaf / RenovAgro / Fundo Clima — lower real discount rate proxy)
  {
    const fin = evaluatePortfolioFinances(weights, speciesById, property, climate, {
      ...config,
      discountRateReal: Math.max(0.035, config.discountRateReal - 0.03),
    });
    alternatives.push({
      strategy: 'Estruturação via crédito rural sustentável (ex.: Pronaf Floresta / RenovAgro)',
      description: 'Redução do custo de capital (sem contabilizar subvenção não garantida como receita).',
      requiredChange: 'Reduzir taxa real de desconto em ~3 p.p. via linha de crédito aderente',
      projectedNpvBrl: fin.npvBrl,
      projectedCapexBrl: fin.initialInvestmentBrl,
      resolvesViability: fin.viable,
    });
  }

  return alternatives;
}

/**
 * Legal land-use benchmark comparison (Section 14 & 16).
 * Strictly respects Brazilian Forest Code: never presents legally prohibited land uses as available alternatives.
 */
export function buildLegalLandUseComparison(
  property: PropertyProfile,
  portfolioFinancial: FinancialSummary
) {
  const area = property.restorationAreaHa;
  const isApp = property.legalCategory === 'app';
  const isRl = property.legalCategory === 'reserva_legal';

  return [
    {
      system: 'Portfólio Produtivo NATIVA (Espécies Nativas / SAF)',
      legallyPermitted: !isApp || property.propertyType === 'agricultura_familiar',
      legalNote: isApp
        ? 'Em APP, manejo agroflorestal de baixo impacto somente é admitido em hipóteses estritas da Lei nº 12.651/2012 (pequena propriedade/agricultura familiar e autorização do órgão ambiental).'
        : 'Admitido em Reserva Legal (manejo sustentável) e áreas de uso alternativo conforme Lei nº 12.651/2012 e normas do PRA estadual.',
      estimatedCapexBrl: portfolioFinancial.initialInvestmentBrl,
      estimatedNpvBrl: portfolioFinancial.npvBrl,
      ecologicalScore: 86,
      provenance: 'modelo' as const,
    },
    {
      system: 'Restauração Ecológica Convencional (sem colheita econômica)',
      legallyPermitted: true,
      legalNote: 'Permitida em APP, Reserva Legal e uso alternativo; gera custo líquido sem receita direta de produtos florestais.',
      estimatedCapexBrl: Math.round(area * 12500),
      estimatedNpvBrl: Math.round(-area * 16500),
      ecologicalScore: 92,
      provenance: 'demonstrativo' as const,
    },
    {
      system: 'Regeneração Natural Assistida (RNA)',
      legallyPermitted: true,
      legalNote: 'Viável onde há banco de sementes e resiliência natural; menor CAPEX, sem receita comercial direta prevista.',
      estimatedCapexBrl: Math.round(area * 3800),
      estimatedNpvBrl: Math.round(-area * 5400),
      ecologicalScore: 88,
      provenance: 'demonstrativo' as const,
    },
    {
      system: 'Sistema Misto com Exóticas Intercaladas (até limite normativo)',
      legallyPermitted: !isApp,
      legalNote: isApp
        ? 'Restrito em APP pela Lei nº 12.651/2012 (exige espécies nativas na recomposição).'
        : 'Em Reserva Legal, a Lei nº 12.651/2012 admite intercalação limitada de exóticas (até 50% de área em recomposição sob regras estaduais), sem substituir a obrigatoriedade de cobertura nativa.',
      estimatedCapexBrl: isApp ? null : Math.round(area * 10500),
      estimatedNpvBrl: isApp ? null : Math.round(portfolioFinancial.npvBrl * 0.85),
      ecologicalScore: 62,
      provenance: 'demonstrativo' as const,
    },
    {
      system: 'Uso Produtivo Atual (Pastagem degradada / conversão sem regularização)',
      legallyPermitted: !isApp && !isRl,
      legalNote:
        isApp || isRl
          ? 'LEGALMENTE PROIBIDO como alternativa econômica em passivo de APP ou Reserva Legal (Lei nº 12.651/2012). Excluído da comparação financeira.'
          : 'Permitido apenas em área consolidada de uso alternativo regularizada no CAR.',
      estimatedCapexBrl: !isApp && !isRl ? Math.round(area * 2500) : null,
      estimatedNpvBrl: !isApp && !isRl ? Math.round(area * 3200) : null,
      ecologicalScore: 18,
      provenance: 'demonstrativo' as const,
    },
  ];
}
