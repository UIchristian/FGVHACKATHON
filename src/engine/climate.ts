import type {
  AnnualClimateRecord,
  Biome,
  ClimateAnalysisResult,
  ClimateSourceKind,
  MonthlyClimatePoint,
  PropertyProfile,
  SpeciesRecord,
} from '@/types/nativa';
import { clamp, mean, mulberry32, normalCdf, stdDev } from './math';

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * FAO-56 Penman-Monteith daily reference evapotranspiration (mm/day).
 * Uses monthly average Tmin, Tmax, RH, solar radiation (MJ/m2/day), wind speed (m/s), and elevation (m).
 */
export function computeFao56PenmanMonteithDaily(
  tMinC: number,
  tMaxC: number,
  rhPct: number,
  radiationMjM2Day: number,
  windMs: number,
  elevationM: number
): number {
  const tMean = (tMinC + tMaxC) / 2;
  const P = 101.3 * Math.pow((293 - 0.0065 * Math.max(0, elevationM)) / 293, 5.26); // kPa
  const gamma = 0.000665 * P; // psychrometric constant kPa/C
  const esTmax = 0.6108 * Math.exp((17.27 * tMaxC) / (tMaxC + 237.3));
  const esTmin = 0.6108 * Math.exp((17.27 * tMinC) / (tMinC + 237.3));
  const es = (esTmax + esTmin) / 2;
  const ea = es * clamp(rhPct / 100, 0.15, 0.98);
  const delta = (4098 * (0.6108 * Math.exp((17.27 * tMean) / (tMean + 237.3)))) / Math.pow(tMean + 237.3, 2);

  // Net radiation approximation (albedo 0.23, net longwave conservative estimate)
  const rns = 0.77 * radiationMjM2Day;
  const rnl = Math.max(1.2, 4.903e-9 * ((Math.pow(tMaxC + 273.16, 4) + Math.pow(tMinC + 273.16, 4)) / 2) * (0.34 - 0.14 * Math.sqrt(Math.max(0.1, ea))) * 0.55);
  const rn = Math.max(2.0, rns - rnl);
  const u2 = Math.max(0.5, windMs);

  const num = 0.408 * delta * rn + gamma * (900 / (tMean + 273)) * u2 * Math.max(0, es - ea);
  const den = delta + gamma * (1 + 0.34 * u2);
  return clamp(num / Math.max(0.01, den), 1.5, 9.5);
}

/**
 * Mann-Kendall non-parametric monotonic trend test + Sen's slope estimator.
 */
export function computeMannKendall(series: number[]): {
  S: number;
  Z: number;
  pValue: number;
  trend: 'crescente' | 'decrescente' | 'sem_tendencia';
  senSlopePerYear: number;
} {
  const n = series.length;
  if (n < 4) {
    return { S: 0, Z: 0, pValue: 1, trend: 'sem_tendencia', senSlopePerYear: 0 };
  }

  let S = 0;
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    for (let j = i + 1; j < n; j++) {
      const diff = series[j] - series[i];
      if (diff > 0) S += 1;
      else if (diff < 0) S -= 1;
      slopes.push(diff / (j - i));
    }
  }

  slopes.sort((a, b) => a - b);
  const mid = Math.floor(slopes.length / 2);
  const senSlope = slopes.length % 2 === 0 ? (slopes[mid - 1] + slopes[mid]) / 2 : slopes[mid];

  const varS = (n * (n - 1) * (2 * n + 5)) / 18;
  let Z = 0;
  if (S > 0) Z = (S - 1) / Math.sqrt(varS);
  else if (S < 0) Z = (S + 1) / Math.sqrt(varS);

  const pValue = 2 * (1 - normalCdf(Math.abs(Z)));
  let trend: 'crescente' | 'decrescente' | 'sem_tendencia' = 'sem_tendencia';
  if (pValue < 0.05) {
    trend = Z > 0 ? 'crescente' : 'decrescente';
  }

  return {
    S,
    Z: Number(Z.toFixed(3)),
    pValue: Number(pValue.toFixed(4)),
    trend,
    senSlopePerYear: Number(senSlope.toFixed(3)),
  };
}

/**
 * Compute Standardized Index (SPI / SPEI) over annual series using log/normal standardization.
 */
function computeStandardizedIndex(values: number[]): number {
  if (values.length < 3) return 0;
  const m = mean(values);
  const sd = stdDev(values, true);
  if (sd <= 1e-6) return 0;
  return Number(((values[values.length - 1] - m) / sd).toFixed(2));
}

export interface NasaPowerRawMonthly {
  PRECTOTCORR?: Record<string, number>; // mm/day
  T2M?: Record<string, number>;
  T2M_MIN?: Record<string, number>;
  T2M_MAX?: Record<string, number>;
  RH2M?: Record<string, number>;
  WS2M?: Record<string, number>;
  ALLSKY_SFC_SW_DWN?: Record<string, number>; // MJ/m2/day
}

/**
 * Parse genuine NASA POWER API monthly dataset (1991-2024) into full NATIVA climate analytics.
 */
export function buildClimateFromNasaPower(
  raw: NasaPowerRawMonthly,
  property: PropertyProfile,
  speciesList: SpeciesRecord[]
): ClimateAnalysisResult | null {
  if (!raw.PRECTOTCORR || !raw.T2M) return null;

  const yearMap = new Map<number, { precip: number[]; tMean: number[]; tMin: number[]; tMax: number[]; rh: number[]; ws: number[]; rad: number[] }>();
  const monthlyAcc = Array.from({ length: 12 }, () => ({
    precip: [] as number[],
    tMean: [] as number[],
    tMin: [] as number[],
    tMax: [] as number[],
    rh: [] as number[],
    ws: [] as number[],
    rad: [] as number[],
  }));

  for (const [key, val] of Object.entries(raw.PRECTOTCORR)) {
    if (key.length !== 6) continue;
    const year = Number(key.slice(0, 4));
    const month = Number(key.slice(4, 6));
    if (month < 1 || month > 12 || val < 0 || val < -900) continue;

    const days = DAYS_IN_MONTH[month - 1];
    const precipMm = val * days;
    const tMean = raw.T2M?.[key] ?? 25;
    const tMin = raw.T2M_MIN?.[key] ?? tMean - 5;
    const tMax = raw.T2M_MAX?.[key] ?? tMean + 5;
    const rh = raw.RH2M?.[key] ?? (property.biome === 'amazonia' ? 82 : 62);
    const ws = raw.WS2M?.[key] ?? 1.8;
    const rad = raw.ALLSKY_SFC_SW_DWN?.[key] ?? 18.5;

    if (tMean < -50 || tMin < -50 || tMax < -50) continue;

    monthlyAcc[month - 1].precip.push(precipMm);
    monthlyAcc[month - 1].tMean.push(tMean);
    monthlyAcc[month - 1].tMin.push(tMin);
    monthlyAcc[month - 1].tMax.push(tMax);
    monthlyAcc[month - 1].rh.push(rh);
    monthlyAcc[month - 1].ws.push(ws);
    monthlyAcc[month - 1].rad.push(rad);

    if (!yearMap.has(year)) {
      yearMap.set(year, { precip: [], tMean: [], tMin: [], tMax: [], rh: [], ws: [], rad: [] });
    }
    const bucket = yearMap.get(year)!;
    bucket.precip[month - 1] = precipMm;
    bucket.tMean[month - 1] = tMean;
    bucket.tMin[month - 1] = tMin;
    bucket.tMax[month - 1] = tMax;
    bucket.rh[month - 1] = rh;
    bucket.ws[month - 1] = ws;
    bucket.rad[month - 1] = rad;
  }

  const validYears = Array.from(yearMap.entries())
    .filter(([, b]) => b.precip.filter((v) => typeof v === 'number').length === 12)
    .sort((a, b) => a[0] - b[0]);

  if (validYears.length < 10) return null;

  const monthly: MonthlyClimatePoint[] = monthlyAcc.map((m, idx) => {
    const p = mean(m.precip);
    const tMn = mean(m.tMin);
    const tMe = mean(m.tMean);
    const tMx = mean(m.tMax);
    const rh = mean(m.rh);
    const ws = mean(m.ws);
    const rad = mean(m.rad);
    const et0Daily = computeFao56PenmanMonteithDaily(tMn, tMx, rh, rad, ws, property.environment.altitudeM);
    const et0Mm = et0Daily * DAYS_IN_MONTH[idx];
    const dryFactor = p < 60 ? 1 : 0;
    const hotspotProxy = property.biome === 'cerrado'
      ? (idx >= 6 && idx <= 9 ? 18 + dryFactor * 14 : 2)
      : (idx >= 7 && idx <= 10 ? 9 + dryFactor * 6 : 1);

    return {
      month: idx + 1,
      label: MONTH_LABELS[idx],
      precipMm: Number(p.toFixed(1)),
      tMinC: Number(tMn.toFixed(1)),
      tMeanC: Number(tMe.toFixed(1)),
      tMaxC: Number(tMx.toFixed(1)),
      et0Mm: Number(et0Mm.toFixed(1)),
      waterBalanceMm: Number((p - et0Mm).toFixed(1)),
      radiationMjM2: Number(rad.toFixed(1)),
      windMs: Number(ws.toFixed(2)),
      rhPct: Number(rh.toFixed(1)),
      heatHotspotsMonthlyAvg: hotspotProxy,
    };
  });

  const annualSeries: AnnualClimateRecord[] = validYears.map(([year, b]) => {
    let dryMonths = 0;
    let curConsec = 0;
    let maxConsec = 0;
    let heavyRainMonths = 0;
    let annualEt0 = 0;
    let annualDeficit = 0;

    for (let m = 0; m < 12; m++) {
      const p = b.precip[m];
      const et0 = computeFao56PenmanMonteithDaily(
        b.tMin[m],
        b.tMax[m],
        b.rh[m],
        b.rad[m],
        b.ws[m],
        property.environment.altitudeM
      ) * DAYS_IN_MONTH[m];
      annualEt0 += et0;
      if (et0 > p) annualDeficit += et0 - p;
      if (p < 60) {
        dryMonths++;
        curConsec++;
        if (curConsec > maxConsec) maxConsec = curConsec;
      } else {
        curConsec = 0;
      }
      if (p > 260) heavyRainMonths++;
    }

    return {
      year,
      precipMm: Number(b.precip.reduce((a, v) => a + v, 0).toFixed(1)),
      tMeanC: Number(mean(b.tMean).toFixed(2)),
      tMaxC: Number(mean(b.tMax).toFixed(2)),
      dryMonths,
      maxConsecutiveDryMonths: maxConsec,
      et0Mm: Number(annualEt0.toFixed(1)),
      waterDeficitMm: Number(annualDeficit.toFixed(1)),
      heatHotspots: Math.round((property.biome === 'cerrado' ? 42 : 18) * (1 + Math.max(0, dryMonths - 3) * 0.14)),
      heavyRainMonths,
    };
  });

  return finalizeClimateAnalysis(
    annualSeries,
    monthly,
    property,
    speciesList,
    'NASA POWER (Reanálise MERRA-2 / CERES — consulta ao vivo)',
    'reanalise',
    true
  );
}

/**
 * Deterministic regional demonstrative baseline (1991–2025, 35 years) used strictly as offline fallback
 * or initial instant render before NASA POWER live fetch completes — always transparently labeled!
 */
export function generateBaselineClimateAnalysis(
  property: PropertyProfile,
  speciesList: SpeciesRecord[]
): ClimateAnalysisResult {
  const isAmazon = property.biome === 'amazonia';
  const seed = Math.round(Math.abs(property.latitude * 1000) + Math.abs(property.longitude * 1000)) + (isAmazon ? 101 : 202);
  const rng = mulberry32(seed);

  // Realistic regional climatological curves (Abaetetuba/PA vs Distrito Federal/Cerrado)
  const basePrecip = isAmazon
    ? [340, 385, 420, 360, 265, 165, 130, 95, 78, 72, 92, 185]
    : [235, 205, 195, 115, 32, 9, 7, 14, 46, 155, 225, 255];

  const baseTmean = isAmazon
    ? [26.2, 26.0, 26.1, 26.4, 26.7, 26.8, 26.9, 27.3, 27.7, 27.9, 27.7, 26.9]
    : [22.1, 22.2, 22.0, 21.4, 20.1, 19.1, 19.2, 21.1, 22.9, 22.8, 22.0, 21.9];

  const baseAmp = isAmazon ? 7.8 : 11.4;
  const baseRh = isAmazon
    ? [87, 89, 89, 88, 85, 82, 79, 76, 74, 73, 76, 82]
    : [76, 75, 75, 69, 60, 54, 48, 42, 46, 62, 73, 77];
  const baseRad = isAmazon
    ? [15.5, 15.2, 15.6, 16.5, 17.5, 18.8, 19.8, 21.0, 21.5, 21.2, 19.5, 17.2]
    : [19.4, 19.8, 18.6, 17.9, 16.8, 16.2, 16.9, 19.2, 20.2, 19.8, 19.1, 18.9];

  const annualSeries: AnnualClimateRecord[] = [];
  const monthlyAcc = Array.from({ length: 12 }, () => ({
    precip: [] as number[],
    tMean: [] as number[],
    tMin: [] as number[],
    tMax: [] as number[],
    et0: [] as number[],
    rh: [] as number[],
    rad: [] as number[],
  }));

  const startYear = 1991;
  const endYear = 2025;

  for (let year = startYear; year <= endYear; year++) {
    const idxYr = year - startYear;
    const warmTrend = idxYr * (isAmazon ? 0.022 : 0.028);
    // Multi-year oscillation (ENSO-like proxy for interannual variability)
    const cycle = Math.sin(idxYr * 1.15) * 0.12 + (rng() - 0.5) * 0.24;

    let annualPrecip = 0;
    let annualEt0 = 0;
    let annualDeficit = 0;
    let dryMonths = 0;
    let curConsec = 0;
    let maxConsec = 0;
    let heavyRainMonths = 0;
    let sumT = 0;
    let sumTmax = 0;

    for (let m = 0; m < 12; m++) {
      const mNoise = 1 + cycle + (rng() - 0.5) * 0.22;
      const p = Math.max(0, basePrecip[m] * mNoise);
      const tMean = baseTmean[m] + warmTrend + (rng() - 0.5) * 0.8;
      const tMin = tMean - baseAmp / 2;
      const tMax = tMean + baseAmp / 2;
      const rh = clamp(baseRh[m] - warmTrend * 2 + (rng() - 0.5) * 6, 28, 95);
      const rad = baseRad[m] + (rng() - 0.5) * 1.4;
      const ws = isAmazon ? 1.5 : 2.2;
      const et0 = computeFao56PenmanMonteithDaily(tMin, tMax, rh, rad, ws, property.environment.altitudeM) * DAYS_IN_MONTH[m];

      annualPrecip += p;
      annualEt0 += et0;
      if (et0 > p) annualDeficit += et0 - p;
      if (p < 60) {
        dryMonths++;
        curConsec++;
        if (curConsec > maxConsec) maxConsec = curConsec;
      } else {
        curConsec = 0;
      }
      if (p > 260) heavyRainMonths++;
      sumT += tMean;
      sumTmax += tMax;

      monthlyAcc[m].precip.push(p);
      monthlyAcc[m].tMean.push(tMean);
      monthlyAcc[m].tMin.push(tMin);
      monthlyAcc[m].tMax.push(tMax);
      monthlyAcc[m].et0.push(et0);
      monthlyAcc[m].rh.push(rh);
      monthlyAcc[m].rad.push(rad);
    }

    const hotspots = Math.max(
      0,
      Math.round((isAmazon ? 16 : 48) * (1 + Math.max(0, maxConsec - 2) * 0.2) + (rng() - 0.4) * 12)
    );

    annualSeries.push({
      year,
      precipMm: Number(annualPrecip.toFixed(1)),
      tMeanC: Number((sumT / 12).toFixed(2)),
      tMaxC: Number((sumTmax / 12).toFixed(2)),
      dryMonths,
      maxConsecutiveDryMonths: maxConsec,
      et0Mm: Number(annualEt0.toFixed(1)),
      waterDeficitMm: Number(annualDeficit.toFixed(1)),
      heatHotspots: hotspots,
      heavyRainMonths,
    });
  }

  const monthly: MonthlyClimatePoint[] = monthlyAcc.map((m, idx) => {
    const p = mean(m.precip);
    const et0 = mean(m.et0);
    return {
      month: idx + 1,
      label: MONTH_LABELS[idx],
      precipMm: Number(p.toFixed(1)),
      tMinC: Number(mean(m.tMin).toFixed(1)),
      tMeanC: Number(mean(m.tMean).toFixed(1)),
      tMaxC: Number(mean(m.tMax).toFixed(1)),
      et0Mm: Number(et0.toFixed(1)),
      waterBalanceMm: Number((p - et0).toFixed(1)),
      radiationMjM2: Number(mean(m.rad).toFixed(1)),
      windMs: isAmazon ? 1.5 : 2.2,
      rhPct: Number(mean(m.rh).toFixed(1)),
      heatHotspotsMonthlyAvg: isAmazon
        ? (idx >= 7 && idx <= 10 ? 4 : 1)
        : (idx >= 6 && idx <= 9 ? 14 : 1),
    };
  });

  return finalizeClimateAnalysis(
    annualSeries,
    monthly,
    property,
    speciesList,
    'Série Climatológica Regional Demonstrativa (fallback offline — clique em "Consultar NASA POWER" para reanálise ao vivo)',
    'estimativa_espacial',
    false
  );
}

function finalizeClimateAnalysis(
  annualSeries: AnnualClimateRecord[],
  monthly: MonthlyClimatePoint[],
  property: PropertyProfile,
  speciesList: SpeciesRecord[],
  sourceName: string,
  sourceKind: ClimateSourceKind,
  apiLive: boolean
): ClimateAnalysisResult {
  const precipVals = annualSeries.map((a) => a.precipMm);
  const tempVals = annualSeries.map((a) => a.tMeanC);
  const waterBalVals = annualSeries.map((a) => a.precipMm - a.et0Mm);

  const annualPrecipMeanMm = Number(mean(precipVals).toFixed(1));
  const annualPrecipCv = Number((stdDev(precipVals) / Math.max(1, annualPrecipMeanMm)).toFixed(3));
  const tMeanC = Number(mean(tempVals).toFixed(2));
  const tMinC = Number(mean(monthly.map((m) => m.tMinC)).toFixed(1));
  const tMaxC = Number(mean(monthly.map((m) => m.tMaxC)).toFixed(1));
  const thermalAmplitudeC = Number((tMaxC - tMinC).toFixed(1));
  const annualEt0Mm = Number(mean(annualSeries.map((a) => a.et0Mm)).toFixed(1));
  const annualWaterBalanceMm = Number((annualPrecipMeanMm - annualEt0Mm).toFixed(1));
  const annualWaterDeficitMm = Number(mean(annualSeries.map((a) => a.waterDeficitMm)).toFixed(1));
  const avgDryMonthsPerYear = Number(mean(annualSeries.map((a) => a.dryMonths)).toFixed(1));
  const maxConsecutiveDryMonthsHistorical = Math.max(...annualSeries.map((a) => a.maxConsecutiveDryMonths));
  const dryThresholdMonths = property.biome === 'amazonia' ? 2 : 5;
  const yearsExceedingDryThreshold = annualSeries.filter((a) => a.maxConsecutiveDryMonths >= dryThresholdMonths).length;
  const heavyRainFrequencyPct = Number(
    ((annualSeries.filter((a) => a.heavyRainMonths >= 2).length / annualSeries.length) * 100).toFixed(1)
  );

  const spiLastYear = computeStandardizedIndex(precipVals);
  const speiLastYear = computeStandardizedIndex(waterBalVals);
  const mannKendallPrecip = computeMannKendall(precipVals);
  const mannKendallTemp = computeMannKendall(tempVals);
  const annualHeatHotspotsAvg = Math.round(mean(annualSeries.map((a) => a.heatHotspots)));

  const biomeSpecies = speciesList.filter((s) => s.biome === property.biome);
  const calendar = monthly.map((m) => {
    const plantingRecommended = m.precipMm >= 110 && m.precipMm <= 360 && m.waterBalanceMm >= -15;
    const waterAttention = m.precipMm < 65 || m.waterBalanceMm < -40;
    const fireExposure = m.precipMm < 50 && m.tMaxC >= 28;
    const excessWaterRisk = m.precipMm >= 300 || (property.environment.floodRegime !== 'terra_firme' && m.precipMm >= 220);
    const monitoringRecommended = m.month === 3 || m.month === 6 || m.month === 9 || m.month === 12;

    const floweringSpecies = biomeSpecies
      .filter((s) => s.production.floweringMonths.includes(m.month))
      .map((s) => s.popularName);
    const harvestSpecies = biomeSpecies
      .filter((s) => s.production.harvestMonths.includes(m.month))
      .map((s) => s.popularName);

    return {
      month: m.month,
      label: m.label,
      plantingRecommended,
      waterAttention,
      fireExposure,
      excessWaterRisk,
      monitoringRecommended,
      floweringSpecies,
      harvestSpecies,
    };
  });

  const plainLanguageSummary =
    `Em ${yearsExceedingDryThreshold} dos últimos ${annualSeries.length} anos analisados (${annualSeries[0].year}–${annualSeries[annualSeries.length - 1].year}) ocorreram períodos secos consecutivos iguais ou superiores a ${dryThresholdMonths} meses (< 60 mm/mês). ` +
    `A precipitação média anual estimada é de ${Math.round(annualPrecipMeanMm)} mm (CV ${(annualPrecipCv * 100).toFixed(0)}%) frente a uma evapotranspiração de referência FAO-56 de ${Math.round(annualEt0Mm)} mm/ano. ` +
    (property.biome === 'cerrado'
      ? 'Para implantação no Cerrado, recomenda-se concentrar o plantio no início das chuvas (outubro–dezembro), estruturar aceiros preventivos antes da estação seca e selecionar espécies com elevada tolerância ao déficit hídrico.'
      : 'Na Amazônia, recomenda-se alinhar o plantio ao início do período chuvoso, respeitar rigorosamente o regime de inundação (terra firme vs várzea) e monitorar veranicos na estação menos chuvosa.');

  return {
    sourceName,
    sourceKind,
    apiLive,
    disclaimer:
      'Separação obrigatória de fontes: tendências recentes (Mann-Kendall/Sen) descrevem comportamento estatístico da série e não constituem prova automática de causalidade climática. Focos de calor municipais (INPE) indicam exposição regional histórica e NÃO representam probabilidade direta de incêndio na propriedade. Precipitação elevada não equivale automaticamente a inundação efetiva sem evidência hidrológica local.',
    yearsAnalyzed: annualSeries.length,
    periodStart: annualSeries[0].year,
    periodEnd: annualSeries[annualSeries.length - 1].year,
    annualPrecipMeanMm,
    annualPrecipCv,
    tMeanC,
    tMinC,
    tMaxC,
    thermalAmplitudeC,
    annualEt0Mm,
    annualWaterBalanceMm,
    annualWaterDeficitMm,
    avgDryMonthsPerYear,
    maxConsecutiveDryMonthsHistorical,
    yearsExceedingDryThreshold,
    dryThresholdMonths,
    heavyRainFrequencyPct,
    spiLastYear,
    speiLastYear,
    mannKendallPrecip,
    mannKendallTemp,
    annualHeatHotspotsAvg,
    burnedAreaNote:
      property.environment.fireHistory === 'frequente'
        ? 'Histórico informado de fogo frequente na propriedade/entorno; validar cicatrizes de área queimada via MapBiomas Fogo / INPE Queimadas.'
        : 'Validar histórico de área queimada em campo e via plataforma INPE Programa Queimadas / MapBiomas Fogo.',
    floodEvidenceNote:
      property.environment.floodRegime === 'terra_firme'
        ? 'Propriedade classificada como Terra Firme; sem evidência informada de inundação periódica (chuvas intensas exigem apenas controle de erosão).'
        : 'Regime de inundação periódica/alagamento informado pelo usuário; restrição aplicada diretamente à elegibilidade das espécies.',
    monthly,
    annualSeries,
    plainLanguageSummary,
    calendar,
  };
}
