import type { ClimateAnalysisResult, ClimateStressScenario, PropertyProfile, SpeciesRecord } from '@/types/nativa';
import { clamp } from './math';

export type GrowthModelType = 'gompertz' | 'chapman_richards' | 'logistic';

export interface GrowthCurvePoint {
  year: number;
  gompertzM: number;
  chapmanRichardsM: number;
  logisticM: number;
  canopyCoverPct: number;
  relativeYieldFactor: number; // 0..1 maturity ramp
}

export interface ModelFitMetrics {
  model: GrowthModelType;
  rmse: number;
  mae: number;
  aic: number;
  bic: number;
  n: number;
}

export function evaluateGompertz(t: number, A: number, B: number, k: number): number {
  return A * Math.exp(-B * Math.exp(-k * Math.max(0, t)));
}

export function evaluateChapmanRichards(t: number, A: number, k: number, m: number): number {
  const base = Math.max(0, 1 - Math.exp(-k * Math.max(0, t)));
  return A * Math.pow(base, m);
}

export function evaluateLogistic(t: number, K: number, r: number, t0: number): number {
  return K / (1 + Math.exp(-r * (Math.max(0, t) - t0)));
}

export function generateSpeciesGrowthCurves(
  species: SpeciesRecord,
  horizonYears: number,
  envGrowthMultiplier = 1.0
): GrowthCurvePoint[] {
  const { gompertz, chapmanRichards, logistic } = species.growth;
  const firstProd = Math.max(1, species.growth.firstProductionYear.value);
  const fullMat = Math.max(firstProd + 1, species.growth.maturationYears.value);
  const points: GrowthCurvePoint[] = [];

  for (let t = 0; t <= horizonYears; t++) {
    const gVal = evaluateGompertz(t, gompertz.A * envGrowthMultiplier, gompertz.B, gompertz.k);
    const crVal = evaluateChapmanRichards(t, chapmanRichards.A * envGrowthMultiplier, chapmanRichards.k, chapmanRichards.m);
    const logVal = evaluateLogistic(t, logistic.K * envGrowthMultiplier, logistic.r, logistic.t0);

    const canopyRatio = clamp(gVal / Math.max(1, gompertz.A), 0, 1);
    const canopyCoverPct = Math.round(canopyRatio * 88);

    let relativeYieldFactor = 0;
    if (t >= firstProd) {
      const progress = clamp((t - firstProd + 1) / (fullMat - firstProd + 1), 0.15, 1.0);
      // Smooth S-shaped productive ramp
      relativeYieldFactor = Number((0.25 + 0.75 * Math.pow(progress, 0.85)).toFixed(3));
    }

    points.push({
      year: t,
      gompertzM: Number(gVal.toFixed(2)),
      chapmanRichardsM: Number(crVal.toFixed(2)),
      logisticM: Number(logVal.toFixed(2)),
      canopyCoverPct,
      relativeYieldFactor,
    });
  }

  return points;
}

export function evaluateModelFit(
  model: GrowthModelType,
  observed: { t: number; y: number }[],
  predictedFn: (t: number) => number,
  paramCount = 3
): ModelFitMetrics {
  const n = observed.length;
  if (n === 0) {
    return { model, rmse: 0, mae: 0, aic: 0, bic: 0, n: 0 };
  }
  let sse = 0;
  let sae = 0;
  for (const pt of observed) {
    const err = pt.y - predictedFn(pt.t);
    sse += err * err;
    sae += Math.abs(err);
  }
  const mse = sse / n;
  const rmse = Math.sqrt(mse);
  const mae = sae / n;
  const safeMse = Math.max(mse, 1e-9);
  const aic = n * Math.log(safeMse) + 2 * paramCount;
  const bic = n * Math.log(safeMse) + paramCount * Math.log(Math.max(n, 2));

  return {
    model,
    rmse: Number(rmse.toFixed(4)),
    mae: Number(mae.toFixed(4)),
    aic: Number(aic.toFixed(2)),
    bic: Number(bic.toFixed(2)),
    n,
  };
}

/**
 * Kaplan-Meier non-parametric survival curve estimator for field monitoring observations.
 */
export interface KaplanMeierPoint {
  timeMonths: number;
  atRisk: number;
  events: number;
  survivalProb: number;
}

export function computeKaplanMeier(
  observations: { timeMonths: number; eventObserved: boolean }[]
): KaplanMeierPoint[] {
  if (observations.length === 0) return [];
  const sorted = [...observations].sort((a, b) => a.timeMonths - b.timeMonths);
  const uniqueTimes = Array.from(new Set(sorted.map((o) => o.timeMonths)));
  let survival = 1.0;
  const curve: KaplanMeierPoint[] = [{ timeMonths: 0, atRisk: sorted.length, events: 0, survivalProb: 1.0 }];

  for (const t of uniqueTimes) {
    const atRisk = sorted.filter((o) => o.timeMonths >= t).length;
    const events = sorted.filter((o) => o.timeMonths === t && o.eventObserved).length;
    if (atRisk > 0 && events > 0) {
      survival *= 1 - events / atRisk;
    }
    curve.push({
      timeMonths: t,
      atRisk,
      events,
      survivalProb: Number(clamp(survival, 0, 1).toFixed(4)),
    });
  }
  return curve;
}

/**
 * G x E x M (Genotype x Environment x Management) eligibility and physiological adjustment.
 * Explicitly enforces flood/biome/soil/climate constraints so changing property hydrology or climate
 * genuinely changes species eligibility, survival, and yield.
 */
export interface EnvironmentalAdjustment {
  eligible: boolean;
  suitabilityScore: number;
  reasons: string[];
  warnings: string[];
  survivalMultiplier: number;
  yieldMultiplier: number;
}

export function evaluateSpeciesEnvironmentFit(
  species: SpeciesRecord,
  property: PropertyProfile,
  climate: ClimateAnalysisResult,
  scenario: ClimateStressScenario
): EnvironmentalAdjustment {
  const reasons: string[] = [];
  const warnings: string[] = [];
  let eligible = true;
  let score = 88;
  let survivalMult = 1.0;
  let yieldMult = 1.0;

  // 1. Biome restriction
  if (species.biome !== property.biome) {
    eligible = false;
    score = 5;
    reasons.push(
      `Bioma incompatível: ${species.popularName} é nativa de ${species.biome === 'amazonia' ? 'Amazônia' : 'Cerrado'}, enquanto a propriedade localiza-se em ${property.biome === 'amazonia' ? 'Amazônia' : 'Cerrado'}.`
    );
    return { eligible, suitabilityScore: score, reasons, warnings, survivalMultiplier: 0, yieldMultiplier: 0 };
  }

  // 2. Flood / Hydrology regime (critical for Abaetetuba Terra Firme vs Várzea toggle!)
  const floodRegime = scenario.floodShift && property.environment.floodRegime === 'terra_firme'
    ? 'inundacao_periodica'
    : property.environment.floodRegime;

  if (floodRegime === 'alagado_permanente') {
    if (species.physiology.floodTolerance !== 'alta') {
      eligible = false;
      score -= 75;
      reasons.push(`Incompatível com área permanentemente alagada (tolerância ao alagamento: ${species.physiology.floodTolerance}).`);
    } else {
      warnings.push('Área alagada permanente exige manejo adaptado e verificação de cota de inundação.');
      yieldMult *= 0.85;
      score -= 10;
    }
  } else if (floodRegime === 'inundacao_periodica') {
    if (species.physiology.floodTolerance === 'nenhuma') {
      eligible = false;
      score -= 70;
      reasons.push(`Descartada para várzea/inundação periódica: ${species.popularName} não tolera encharcamento radicular.`);
    } else if (species.physiology.floodTolerance === 'baixa') {
      eligible = false;
      score -= 55;
      reasons.push(`Alto risco de asfixia radicular sob inundação periódica (tolerância baixa); recomendada apenas em terra firme ou várzea alta drenada.`);
    } else if (species.physiology.floodTolerance === 'alta') {
      score += 8;
      yieldMult *= 1 - species.economics.climateSensitivityFlood; // slight bonus for açaí/andiroba
      warnings.push('Espécie naturalmente adaptada à várzea/inundação periódica.');
    }
  } else if (property.soil.drainage === 'mal_drenado' && species.physiology.floodTolerance === 'nenhuma') {
    eligible = false;
    score -= 60;
    reasons.push('Solo mal drenado incompatível com sistema radicular pivotante profundo da espécie.');
  }

  // 3. Precipitation & Drought Stress (includes climate stress scenario delta)
  const effectivePrecip = Math.max(100, climate.annualPrecipMeanMm * (1 + scenario.precipDeltaPct / 100));
  const minPrecip = species.physiology.precipMinMm.value;
  if (effectivePrecip < minPrecip * 0.72) {
    eligible = false;
    score -= 55;
    reasons.push(
      `Déficit pluviométrico severo (${Math.round(effectivePrecip)} mm/ano estimados vs mínimo de referência ${minPrecip} mm/ano).`
    );
  } else if (effectivePrecip < minPrecip) {
    const gapPct = (minPrecip - effectivePrecip) / minPrecip;
    const penalty = gapPct * 10 * species.economics.climateSensitivityDrought;
    yieldMult *= clamp(1 - penalty, 0.35, 1.0);
    survivalMult *= clamp(1 - gapPct * 0.55, 0.45, 1.0);
    score -= Math.round(gapPct * 50);
    warnings.push(
      `Precipitação projetada (${Math.round(effectivePrecip)} mm/ano) abaixo da faixa ótima (${minPrecip} mm/ano); requer proteção hídrica/irrigação de salvamento.`
    );
  }

  // Direct drought scenario impact even above minimum threshold
  if (scenario.precipDeltaPct < 0) {
    const drop10 = Math.abs(scenario.precipDeltaPct) / 10;
    const droughtLoss = drop10 * species.economics.climateSensitivityDrought * (scenario.drySpellMultiplier > 1 ? 1.15 : 1);
    yieldMult *= clamp(1 - droughtLoss * 0.65, 0.30, 1.0);
    survivalMult *= clamp(1 - droughtLoss * 0.25, 0.40, 1.0);
    score -= Math.round(droughtLoss * 28);
  }

  // 4. Thermal Stress (+1C, +2C, +3C)
  const effectiveTmean = climate.tMeanC + scenario.tempDeltaC;
  const effectiveTmax = climate.tMaxC + scenario.tempDeltaC;
  if (effectiveTmax > species.physiology.tempMaxC.value + 3.5) {
    score -= 22;
    const heatLoss = Math.max(0, scenario.tempDeltaC) * species.economics.climateSensitivityHeat * 1.4;
    yieldMult *= clamp(1 - heatLoss, 0.45, 1.0);
    survivalMult *= clamp(1 - heatLoss * 0.35, 0.55, 1.0);
    warnings.push(`Estresse térmico elevado (Tmáx média ~${effectiveTmax.toFixed(1)} °C) acima do conforto fisiológico.`);
  } else if (scenario.tempDeltaC > 0) {
    const heatLoss = scenario.tempDeltaC * species.economics.climateSensitivityHeat;
    yieldMult *= clamp(1 - heatLoss, 0.55, 1.0);
    score -= Math.round(heatLoss * 22);
  }

  if (effectiveTmean < species.physiology.tempMinC.value - 2) {
    score -= 25;
    yieldMult *= 0.78;
    warnings.push('Temperatura média próxima do limite inferior térmico da espécie.');
  }

  // 5. Fire history & extreme dry spell
  if (property.environment.fireHistory === 'frequente') {
    const fireImpact = species.economics.climateSensitivityFire * (scenario.isCrisis ? 1.35 : 0.75);
    survivalMult *= clamp(1 - fireImpact * 0.35, 0.45, 1.0);
    score -= Math.round(fireImpact * 35);
    warnings.push(
      species.ecology.fireSensitivity === 'alta'
        ? 'Espécie sensível ao fogo em área com histórico frequente: aceiros rigorosos são obrigatórios.'
        : 'Histórico frequente de fogo na região exige manejo preventivo de aceiros nos 3 primeiros anos.'
    );
  } else if (property.environment.fireHistory === 'ocasional') {
    survivalMult *= clamp(1 - species.economics.climateSensitivityFire * 0.12, 0.75, 1.0);
    score -= Math.round(species.economics.climateSensitivityFire * 10);
  }

  // 6. Soil pH (only if provided — missing data stays explicit pending diagnostic!)
  if (typeof property.soil.ph === 'number' && !Number.isNaN(property.soil.ph)) {
    if (property.soil.ph < species.physiology.phMin - 0.5 || property.soil.ph > species.physiology.phMax + 0.6) {
      score -= 15;
      yieldMult *= 0.86;
      warnings.push(
        `pH informado (${property.soil.ph.toFixed(1)}) fora da faixa recomendada (${species.physiology.phMin}–${species.physiology.phMax}); recomenda-se correção edáfica com base em laudo.`
      );
    }
  }

  // 7. Water availability on property
  if (property.environment.waterAvailability === 'baixa' && species.physiology.waterDemand === 'alta') {
    score -= 18;
    survivalMult *= 0.84;
    yieldMult *= 0.82;
    warnings.push('Baixa disponibilidade hídrica na propriedade para espécie de alta demanda.');
  }

  // 8. Shade compatibility check for exposed degraded areas
  if (
    species.physiology.shadeTolerance === 'umbrofila' &&
    (property.environment.vegetationCover === 'solo_exposto' || property.environment.vegetationCover === 'pastagem_degradada')
  ) {
    warnings.push('Espécie umbrófila em área aberta requer plantio prévio/simultâneo de sombreamento provisório (ex.: bananeira/feijão-guandu/pioneiras).');
    score -= 6;
  }

  return {
    eligible,
    suitabilityScore: clamp(Math.round(score), 0, 100),
    reasons,
    warnings,
    survivalMultiplier: clamp(survivalMult, 0.15, 1.1),
    yieldMultiplier: clamp(yieldMult, 0.15, 1.15),
  };
}
