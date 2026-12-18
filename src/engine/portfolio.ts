import type {
  ClimateAnalysisResult,
  EfficientFrontierPoint,
  EvidenceRecord,
  OptimizationObjective,
  PortfolioSimulationResult,
  PropertyProfile,
  SimulationConfig,
  SpeciesEligibility,
  SpeciesRecord,
} from '@/types/nativa';
import { evaluateSpeciesEnvironmentFit } from './biology';
import { applyConfirmedEvidenceToSpecies } from './evidence';
import {
  analyzeUnviableAlternatives,
  buildLegalLandUseComparison,
  evaluatePortfolioFinances,
  resolveSpeciesEconomics,
} from './finance';
import { clamp, portfolioVariance, shannonDiversityScore } from './math';
import { buildSpeciesCorrelationMatrix, runMonteCarloSimulation } from './montecarlo';

interface CandidateMetrics {
  speciesId: string;
  npvPerHa: number;
  stdPerHa: number;
  capexPerHa: number;
  firstRevYear: number;
  resilienceScore: number;
  suitabilityScore: number;
  stratum: string;
}

/**
 * Generate structured simplex weight vectors respecting:
 * - sum(w_i) = 1
 * - 0 <= w_i <= maxShare
 * - active species count >= minCount (when feasible)
 */
function generateFeasibleCandidates(
  n: number,
  minCount: number,
  maxShare: number
): number[][] {
  const candidates: number[][] = [];
  const effectiveMinCount = Math.min(n, Math.max(1, minCount));
  const effectiveMaxShare = clamp(maxShare, 1 / Math.max(1, n), 1.0);

  if (n === 1) return [[1.0]];

  // Equal weight always included
  candidates.push(Array(n).fill(1 / n));

  // Structured Dirichlet/grid sweep over step size (exact enumeration for small n <= 5!)
  const step = n <= 3 ? 0.05 : n === 4 ? 0.1 : 0.1;
  const units = Math.round(1 / step);
  const maxUnits = Math.floor(effectiveMaxShare / step + 1e-6);

  function recurse(idx: number, remaining: number, current: number[]) {
    if (idx === n - 1) {
      if (remaining <= maxUnits) {
        const vec = [...current, remaining].map((u) => Number((u * step).toFixed(4)));
        const active = vec.filter((v) => v > 1e-4).length;
        if (active >= effectiveMinCount) {
          candidates.push(vec);
        }
      }
      return;
    }
    const upper = Math.min(remaining, maxUnits);
    for (let u = 0; u <= upper; u++) {
      current.push(u);
      recurse(idx + 1, remaining - u, current);
      current.pop();
    }
  }

  recurse(0, units, []);

  // Ensure at least one fallback vector if rounding excluded edge configurations
  if (candidates.length === 0) {
    const w = Array(n).fill(1 / n);
    candidates.push(w);
  }

  return candidates;
}

function scorePortfolioCandidate(
  vec: number[],
  metrics: CandidateMetrics[],
  covMatrix: number[][],
  areaHa: number,
  budgetBrl: number,
  objective: OptimizationObjective,
  lambda: number
) {
  let expNpv = 0;
  let capex = 0;
  let resilience = 0;
  let weightedFirstRev = 0;
  const strataSet = new Set<string>();

  for (let i = 0; i < vec.length; i++) {
    const w = vec[i];
    if (w <= 1e-5) continue;
    expNpv += w * metrics[i].npvPerHa * areaHa;
    capex += w * metrics[i].capexPerHa * areaHa;
    resilience += w * metrics[i].resilienceScore;
    weightedFirstRev += w * metrics[i].firstRevYear;
    strataSet.add(metrics[i].stratum);
  }

  // Variance of total portfolio NPV: (area^2) * w^T Sigma w
  const varTotal = areaHa * areaHa * portfolioVariance(vec, covMatrix);
  const stdNpv = Math.sqrt(varTotal);

  const shannon = shannonDiversityScore(vec);
  const stratumBonus = Math.min(20, strataSet.size * 6.5);
  const functionalDiv = clamp(shannon * 0.8 + stratumBonus, 0, 100);

  // Budget compliance soft/hard flag
  const withinBudget = capex <= budgetBrl * 1.001;
  const budgetOverrunPenalty = withinBudget ? 0 : (capex - budgetBrl) * 4.5;

  // Approximate normal downside probability proxy for min_prejuizo
  const zDown = stdNpv > 1 ? -expNpv / stdNpv : expNpv < 0 ? 4 : -4;
  const lossRiskScore = 50 * (1 + Math.tanh(zDown * 0.72));

  // Scale normalization for multi-objective terms
  const scale = Math.max(25000, Math.abs(expNpv) + stdNpv);

  let utility = 0;
  switch (objective) {
    case 'max_retorno':
      utility = expNpv - 0.05 * stdNpv;
      break;
    case 'min_risco':
      utility = -stdNpv + 0.12 * expNpv;
      break;
    case 'min_prejuizo':
      utility = -lossRiskScore * (scale / 30) + 0.25 * expNpv - 0.6 * stdNpv;
      break;
    case 'max_diversidade':
      utility = functionalDiv * (scale / 45) + 0.35 * expNpv - 0.3 * lambda * stdNpv;
      break;
    case 'max_resiliencia':
      utility = resilience * (scale / 40) + 0.35 * expNpv - 0.4 * lambda * stdNpv;
      break;
    case 'antecipar_receita':
      utility = -weightedFirstRev * (scale / 6) + 0.45 * expNpv - 0.25 * stdNpv;
      break;
    case 'min_capital':
      utility = -capex * 2.5 + 0.35 * expNpv;
      break;
    case 'equilibrio':
    default:
      // Adapted Markowitz objective: E[VPL] - lambda * sigma(VPL) + ecological/resilience term
      utility = expNpv - lambda * stdNpv + (functionalDiv * 0.5 + resilience * 0.5) * (scale * 0.0022);
      break;
  }

  utility -= budgetOverrunPenalty;

  return {
    expNpv,
    stdNpv,
    capex,
    resilience,
    functionalDiv,
    withinBudget,
    utility,
  };
}

/**
 * Master Portfolio Simulation Orchestrator (Markowitz + Biological GxExM + Finance + Monte Carlo).
 */
export function runPortfolioSimulation(
  property: PropertyProfile,
  climate: ClimateAnalysisResult,
  config: SimulationConfig,
  rawSpeciesList: SpeciesRecord[],
  evidenceRecords: EvidenceRecord[]
): PortfolioSimulationResult {
  // 1. Apply ONLY human-confirmed scientific evidence
  const speciesList = applyConfirmedEvidenceToSpecies(rawSpeciesList, evidenceRecords);
  const speciesById: Record<string, SpeciesRecord> = Object.fromEntries(speciesList.map((s) => [s.id, s]));

  // Guard edge cases: invalid negative area or negative prices
  const effectiveAreaHa = Math.max(0, property.restorationAreaHa);
  const sanitizedConfig: SimulationConfig = {
    ...config,
    customPriceOverrides: Object.fromEntries(
      Object.entries(config.customPriceOverrides).map(([k, v]) => [k, Math.max(0, Number.isFinite(v) ? v : 0)])
    ),
    customYieldOverrides: Object.fromEntries(
      Object.entries(config.customYieldOverrides).map(([k, v]) => [k, Math.max(0, Number.isFinite(v) ? v : 0)])
    ),
    customSurvivalOverrides: Object.fromEntries(
      Object.entries(config.customSurvivalOverrides).map(([k, v]) => [k, clamp(Number.isFinite(v) ? v : 0, 0, 0.99)])
    ),
  };

  // 2. Evaluate species eligibility & per-hectare standalone economics
  const eligibility: SpeciesEligibility[] = speciesList.map((sp) => {
    const env = evaluateSpeciesEnvironmentFit(sp, property, climate, sanitizedConfig.climateScenario);
    const econ = resolveSpeciesEconomics(sp, property, climate, sanitizedConfig);

    // Evaluate 1-ha standalone cash flow for expected NPV/ha
    const singleFin = evaluatePortfolioFinances(
      { [sp.id]: 1.0 },
      speciesById,
      property,
      climate,
      sanitizedConfig,
      1.0
    );

    // Analytical per-hectare NPV volatility incorporating biological CV, price CV, and climate volatility
    const combinedCv = Math.sqrt(
      sp.production.interannualVariationCv.value ** 2 +
        sp.economics.priceVolatilityCv.value ** 2 +
        climate.annualPrecipCv ** 2 +
        2 * sp.economics.priceYieldCorrelation * sp.production.interannualVariationCv.value * sp.economics.priceVolatilityCv.value
    );
    const revBase = Math.max(econ.capexPerHaBrl * 1.4, singleFin.totalGrossRevenueBrl * 0.45);
    const stdPerHa = Math.max(1500, revBase * clamp(combinedCv, 0.14, 0.72));

    const extraReasons = [...env.reasons];
    let isEligible = env.eligible;
    if (econ.survivalRate <= 0.01) {
      isEligible = false;
      extraReasons.push('Mortalidade total simulada (sobrevivência ≤ 1%): inviável biologicamente.');
    }

    return {
      speciesId: sp.id,
      popularName: sp.popularName,
      scientificName: sp.scientificName,
      eligible: isEligible,
      suitabilityScore: env.suitabilityScore,
      reasons: extraReasons,
      warnings: env.warnings,
      adjustedSurvivalRate: Number(econ.survivalRate.toFixed(3)),
      adjustedYieldPerHaKg: Math.round(econ.effectiveYieldKgHa),
      expectedNpvPerHaBrl: singleFin.npvBrl,
      stdNpvPerHaBrl: Math.round(stdPerHa),
      firstRevenueYear: sp.growth.firstProductionYear.value,
      evidenceGrade: sp.production.yieldPerHaKg.evidenceGrade,
    };
  });

  const eligibleList = eligibility.filter((e) => e.eligible);

  // Edge Case: Zero eligible species or zero area
  if (eligibleList.length === 0 || effectiveAreaHa <= 0) {
    const emptyFin = evaluatePortfolioFinances({}, speciesById, property, climate, sanitizedConfig, 0);
    const emptyMc = runMonteCarloSimulation({}, speciesById, property, climate, sanitizedConfig, 0);
    return {
      generatedAt: new Date().toISOString(),
      mode: sanitizedConfig.mode,
      objective: sanitizedConfig.objective,
      methodUsed: 'Enumeração exata no simplex com projeção de restrições (Markowitz adaptado)',
      methodLimitations: 'Nenhuma espécie elegível sob as restrições ambientais/biológicas atuais.',
      effectiveAreaHa,
      feasible: false,
      infeasibilityReason:
        effectiveAreaHa <= 0
          ? 'Área disponível para restauração informada é igual a zero.'
          : 'Nenhuma das espécies cadastradas atende simultaneamente às condições ambientais (bioma, regime de inundação, precipitação ou sobrevivência) desta propriedade.',
      eligibility,
      weights: {},
      areaBySpeciesHa: {},
      covarianceMatrix: { speciesIds: [], labels: [], correlations: [], covariances: [] },
      frontier: [],
      financial: emptyFin,
      monteCarlo: emptyMc,
      functionalDiversityScore: 0,
      climateResilienceScore: 0,
      evidenceConfidenceIndex: 0,
      alternativesIfUnviable: [],
      recommendationSummary:
        'Investimento NÃO recomendado nas condições informadas: nenhuma espécie do banco atual é biologicamente elegível para o cenário ambiental configurado. Revise o regime hídrico, selecione outro bioma ou incorpore novas espécies adaptadas.',
      landUseComparison: buildLegalLandUseComparison(property, emptyFin),
    };
  }

  // 3. Build Covariance Matrix Sigma preserving shared climate exposure
  const spIds = eligibleList.map((e) => e.speciesId);
  const labels = eligibleList.map((e) => e.popularName);
  const corrMatrix = buildSpeciesCorrelationMatrix(spIds, speciesById, climate);
  const covMatrix: number[][] = spIds.map((_, i) =>
    spIds.map((__, j) => Math.round(corrMatrix[i][j] * eligibleList[i].stdNpvPerHaBrl * eligibleList[j].stdNpvPerHaBrl))
  );

  // 4. Check simultaneous constraint impossibility (e.g., minSpeciesCount * maxSpeciesShare < 1)
  const effectiveMinSpecies = Math.min(spIds.length, Math.max(1, sanitizedConfig.minSpeciesCount));
  let constraintWarning: string | undefined;
  let adjustedMaxShare = sanitizedConfig.maxSpeciesShare;
  if (spIds.length * adjustedMaxShare < 0.999) {
    adjustedMaxShare = Number((1 / spIds.length + 0.01).toFixed(2));
    constraintWarning = `Restrição impossível ajustada automaticamente: com ${spIds.length} espécie(s) elegível(is), o limite máximo individual foi flexibilizado para ${(adjustedMaxShare * 100).toFixed(0)}% para garantir soma = 100%.`;
  }
  if (sanitizedConfig.minSpeciesCount > spIds.length) {
    constraintWarning =
      (constraintWarning ? `${constraintWarning} ` : '') +
      `Apenas ${spIds.length} espécie(s) elegível(is) disponível(is) frente ao mínimo solicitado de ${sanitizedConfig.minSpeciesCount}.`;
  }

  const candidateMetrics: CandidateMetrics[] = eligibleList.map((el) => {
    const sp = speciesById[el.speciesId];
    const econ = resolveSpeciesEconomics(sp, property, climate, sanitizedConfig);
    const droughtRes = sp.physiology.droughtTolerance === 'alta' ? 92 : sp.physiology.droughtTolerance === 'media' ? 68 : 42;
    const fireRes = sp.ecology.fireSensitivity === 'baixa' ? 90 : sp.ecology.fireSensitivity === 'media' ? 65 : 38;
    const resilienceScore = Math.round(0.45 * droughtRes + 0.25 * fireRes + 0.30 * el.suitabilityScore);
    return {
      speciesId: el.speciesId,
      npvPerHa: el.expectedNpvPerHaBrl,
      stdPerHa: el.stdNpvPerHaBrl,
      capexPerHa: econ.capexPerHaBrl,
      firstRevYear: el.firstRevenueYear,
      resilienceScore,
      suitabilityScore: el.suitabilityScore,
      stratum: sp.ecology.stratum,
    };
  });

  // 5. Generate feasible simplex grid (exact enumeration for 1..5 native species per biome!)
  const candidates = generateFeasibleCandidates(spIds.length, effectiveMinSpecies, adjustedMaxShare);
  const budgetLimit = property.availableCapitalBrl * (1 - clamp(sanitizedConfig.minBudgetBufferPct, 0, 40) / 100);

  // Evaluate all candidates for target objective
  let bestVec = candidates[0];
  let bestScore = -Infinity;
  let anyWithinBudget = false;

  const scoredAll = candidates.map((vec) => {
    const sc = scorePortfolioCandidate(
      vec,
      candidateMetrics,
      covMatrix,
      effectiveAreaHa,
      budgetLimit,
      sanitizedConfig.objective,
      sanitizedConfig.riskAversionLambda
    );
    if (sc.withinBudget) anyWithinBudget = true;
    return { vec, ...sc };
  });

  for (const item of scoredAll) {
    // Prefer budget-feasible portfolios when at least one exists
    if (anyWithinBudget && !item.withinBudget) continue;
    if (item.utility > bestScore) {
      bestScore = item.utility;
      bestVec = item.vec;
    }
  }

  // Respect manual weight overrides if explicitly set by user (renormalized to sum = 1)
  let selectedWeights: Record<string, number> = {};
  if (sanitizedConfig.manualWeights && Object.keys(sanitizedConfig.manualWeights).length > 0) {
    let totalW = 0;
    for (const id of spIds) {
      const w = Math.max(0, sanitizedConfig.manualWeights[id] ?? 0);
      selectedWeights[id] = w;
      totalW += w;
    }
    if (totalW > 1e-4) {
      for (const id of spIds) selectedWeights[id] = Number((selectedWeights[id] / totalW).toFixed(4));
    } else {
      spIds.forEach((id, i) => (selectedWeights[id] = bestVec[i]));
    }
  } else {
    spIds.forEach((id, i) => {
      if (bestVec[i] > 1e-4) selectedWeights[id] = bestVec[i];
    });
  }

  // Ensure exact sum = 1 across selected species
  const wSum = Object.values(selectedWeights).reduce((a, b) => a + b, 0);
  if (wSum > 0) {
    const keys = Object.keys(selectedWeights);
    let running = 0;
    keys.forEach((k, idx) => {
      if (idx === keys.length - 1) {
        selectedWeights[k] = Number(Math.max(0, 1 - running).toFixed(4));
      } else {
        const val = Number((selectedWeights[k] / wSum).toFixed(4));
        selectedWeights[k] = val;
        running += val;
      }
    });
  }

  const areaBySpeciesHa: Record<string, number> = Object.fromEntries(
    Object.entries(selectedWeights).map(([id, w]) => [id, Number((w * effectiveAreaHa).toFixed(2))])
  );

  // 6. Construct Efficient Frontier (Pareto non-dominated portfolios in Risk-Return space)
  const riskBuckets = new Map<number, typeof scoredAll[number]>();
  const validForFrontier = anyWithinBudget ? scoredAll.filter((s) => s.withinBudget) : scoredAll;
  const minStd = Math.min(...validForFrontier.map((s) => s.stdNpv));
  const maxStd = Math.max(...validForFrontier.map((s) => s.stdNpv));
  const bucketSpan = Math.max(1000, (maxStd - minStd) / 14);

  for (const s of validForFrontier) {
    const bIdx = Math.floor((s.stdNpv - minStd) / bucketSpan);
    const existing = riskBuckets.get(bIdx);
    if (!existing || s.expNpv > existing.expNpv) {
      riskBuckets.set(bIdx, s);
    }
  }

  const sortedFrontierRaw = Array.from(riskBuckets.values()).sort((a, b) => a.stdNpv - b.stdNpv);
  const paretoFrontier: EfficientFrontierPoint[] = [];
  let maxNpvSoFar = -Infinity;

  sortedFrontierRaw.forEach((pt, idx) => {
    if (pt.expNpv >= maxNpvSoFar - 500 || idx === 0) {
      maxNpvSoFar = Math.max(maxNpvSoFar, pt.expNpv);
      const wMap: Record<string, number> = {};
      spIds.forEach((id, i) => {
        if (pt.vec[i] > 1e-4) wMap[id] = pt.vec[i];
      });
      paretoFrontier.push({
        id: `ef-${idx}`,
        label:
          idx === 0
            ? 'Mínimo Risco'
            : idx === sortedFrontierRaw.length - 1
            ? 'Máximo Retorno'
            : `Portfólio F${idx + 1}`,
        expectedNpvBrl: Math.round(pt.expNpv),
        stdNpvBrl: Math.round(pt.stdNpv),
        utilityScore: Math.round(pt.utility),
        shannonDiversity: Math.round(pt.functionalDiv),
        resilienceScore: Math.round(pt.resilience),
        weights: wMap,
        capexBrl: Math.round(pt.capex),
      });
    }
  });

  // Always include the currently selected portfolio explicitly on the frontier chart
  const selectedVec = spIds.map((id) => selectedWeights[id] ?? 0);
  const selScore = scorePortfolioCandidate(
    selectedVec,
    candidateMetrics,
    covMatrix,
    effectiveAreaHa,
    budgetLimit,
    sanitizedConfig.objective,
    sanitizedConfig.riskAversionLambda
  );
  paretoFrontier.push({
    id: 'selected',
    label: 'Portfólio Selecionado',
    expectedNpvBrl: Math.round(selScore.expNpv),
    stdNpvBrl: Math.round(selScore.stdNpv),
    utilityScore: Math.round(selScore.utility),
    shannonDiversity: Math.round(selScore.functionalDiv),
    resilienceScore: Math.round(selScore.resilience),
    weights: selectedWeights,
    capexBrl: Math.round(selScore.capex),
    isSelected: true,
  });

  // 7. Full deterministic financials + Correlated Monte Carlo
  const financial = evaluatePortfolioFinances(
    selectedWeights,
    speciesById,
    property,
    climate,
    sanitizedConfig,
    effectiveAreaHa
  );
  const monteCarlo = runMonteCarloSimulation(
    selectedWeights,
    speciesById,
    property,
    climate,
    sanitizedConfig,
    effectiveAreaHa
  );

  // 8. Automatic alternatives if unviable or budget exceeded
  const alternativesIfUnviable = analyzeUnviableAlternatives(
    financial,
    selectedWeights,
    speciesById,
    property,
    climate,
    sanitizedConfig,
    spIds
  );

  // 9. Aggregate evidence confidence index (A=95, B=78, C=56, D=34)
  const gradeMap = { A: 95, B: 78, C: 56, D: 34 };
  let weightedConf = 0;
  for (const [id, w] of Object.entries(selectedWeights)) {
    const sp = speciesById[id];
    if (!sp) continue;
    const gYield = gradeMap[sp.production.yieldPerHaKg.evidenceGrade];
    const gPrice = gradeMap[sp.economics.farmgatePricePerKgBrl.evidenceGrade];
    const gPhys = gradeMap[sp.physiology.precipMinMm.evidenceGrade];
    weightedConf += w * (0.4 * gYield + 0.3 * gPrice + 0.3 * gPhys);
  }
  const evidenceConfidenceIndex = Math.round(weightedConf);

  const topMixText = Object.entries(selectedWeights)
    .sort((a, b) => b[1] - a[1])
    .map(([id, w]) => `${speciesById[id]?.popularName ?? id} (${Math.round(w * 100)}%)`)
    .join(', ');

  let recommendationSummary = '';
  if (!financial.viable) {
    const anyResolves = alternativesIfUnviable.some((a) => a.resolvesViability);
    recommendationSummary = anyResolves
      ? `ATENÇÃO: Nas condições atuais, o portfólio (${topMixText}) apresenta inviabilidade financeira ou estouro de orçamento (VPL R$ ${financial.npvBrl.toLocaleString('pt-BR')}; CAPEX R$ ${financial.initialInvestmentBrl.toLocaleString('pt-BR')}). Veja o plano automático de alternativas viáveis abaixo (ex.: redução de área inicial, escalonamento em etapas ou beneficiamento coletivo).`
      : `INVESTIMENTO NÃO RECOMENDADO nas condições simuladas: nenhuma das alternativas estruturais testadas recuperou a viabilidade financeira dentro do horizonte analisado. Recomenda-se revisão profunda de custos, escala, acesso a mercado ou modalidade de restauração (ex.: RNA).`;
  } else {
    recommendationSummary =
      `Portfólio recomendado (${sanitizedConfig.mode === 'saf_consorciado' ? 'Modo SAF Consorciado com ajuste de sombreamento/competição' : 'Modo Distribuição Territorial'}): ${topMixText}. ` +
      `Investimento inicial estimado de R$ ${financial.initialInvestmentBrl.toLocaleString('pt-BR')} (dentro do capital disponível de R$ ${property.availableCapitalBrl.toLocaleString('pt-BR')}), ` +
      `VPL determinístico de R$ ${financial.npvBrl.toLocaleString('pt-BR')}, primeira receita no ano ${financial.firstRevenueYear ?? '—'} e frequência simulada de prejuízo de ${monteCarlo.simulatedLossFrequencyPct}%.`;
  }

  return {
    generatedAt: new Date().toISOString(),
    mode: sanitizedConfig.mode,
    objective: sanitizedConfig.objective,
    methodUsed:
      'Enumeração exata estruturada no simplex com otimização multiobjetivo de Markowitz (E[VPL] - λ·σ(VPL) + diversidade funcional/resiliência) e matriz de covariância climática Σ.',
    methodLimitations:
      (constraintWarning ? `${constraintWarning} ` : '') +
      'Resultados dependem da qualidade das evidências (índice atual: ' +
      `${evidenceConfidenceIndex}/100). No modo SAF consorciado aplica-se fator conservador de compatibilidade de estrato/sombreamento (nunca soma linear de monoculturas), exigindo validação agronômica de campo.`,
    effectiveAreaHa,
    feasible: anyWithinBudget,
    infeasibilityReason: !anyWithinBudget
      ? `O capital disponível (R$ ${property.availableCapitalBrl.toLocaleString('pt-BR')}) é inferior ao CAPEX mínimo necessário para implantar ${effectiveAreaHa} ha com as espécies elegíveis (mínimo estimado: R$ ${Math.round(selScore.capex).toLocaleString('pt-BR')}).`
      : undefined,
    eligibility,
    weights: selectedWeights,
    areaBySpeciesHa,
    covarianceMatrix: {
      speciesIds: spIds,
      labels,
      correlations: corrMatrix,
      covariances: covMatrix,
    },
    frontier: paretoFrontier,
    financial,
    monteCarlo,
    functionalDiversityScore: Math.round(selScore.functionalDiv),
    climateResilienceScore: Math.round(selScore.resilience),
    evidenceConfidenceIndex,
    alternativesIfUnviable,
    recommendationSummary,
    landUseComparison: buildLegalLandUseComparison(property, financial),
  };
}
