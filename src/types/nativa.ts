export type Biome = 'amazonia' | 'cerrado';

export type DataProvenance =
  | 'observado'
  | 'literatura'
  | 'modelo'
  | 'usuario'
  | 'hipotetico'
  | 'demonstrativo';

export type EvidenceGrade = 'A' | 'B' | 'C' | 'D';

export type PlantStage =
  | 'muda'
  | 'jovem'
  | 'adulta'
  | 'populacao_natural'
  | 'extrativismo'
  | 'monocultura'
  | 'saf';

export type ClimateSourceKind =
  | 'observado'
  | 'reanalise'
  | 'estimativa_espacial'
  | 'previsao'
  | 'projecao_climatica'
  | 'cenario_hipotetico';

export interface ScientificParameter<T = number> {
  value: T;
  unit: string;
  source: string;
  year: number;
  location: string;
  studyType: string;
  sampleSize?: number;
  confidenceInterval?: [number, number];
  stage: PlantStage;
  applicability: 'alta' | 'media' | 'baixa' | 'nao_validada';
  provenance: DataProvenance;
  evidenceGrade: EvidenceGrade;
  notes?: string;
}

export type FloodRegime = 'terra_firme' | 'inundacao_periodica' | 'alagado_permanente';

export type LegalCategory = 'reserva_legal' | 'app' | 'uso_alternativo' | 'misto';

export interface SoilProfile {
  texture?: 'arenoso' | 'franco' | 'argiloso' | 'muito_argiloso';
  ph?: number | null;
  organicMatterPct?: number | null;
  ctcCmol?: number | null;
  baseSaturationPct?: number | null;
  aluminumCmol?: number | null;
  phosphorusMgDm3?: number | null;
  potassiumMgDm3?: number | null;
  depthCm?: number | null;
  compaction?: 'baixa' | 'media' | 'alta' | null;
  drainage: 'bem_drenado' | 'moderada' | 'mal_drenado';
  waterRetention?: 'baixa' | 'media' | 'alta' | null;
}

export interface EnvironmentalProfile {
  slopePct: number;
  altitudeM: number;
  sunExposure: 'pleno_sol' | 'meia_sombra' | 'sombreado';
  vegetationCover: 'solo_exposto' | 'pastagem_degradada' | 'capoeira' | 'cerrado_ralo' | 'floresta_secundaria';
  distanceWaterM: number;
  floodRegime: FloodRegime;
  fireHistory: 'nenhum' | 'ocasional' | 'frequente';
  waterAvailability: 'baixa' | 'moderada' | 'alta';
}

export interface FieldPhotoObservation {
  id: string;
  filename: string;
  dataUrl?: string;
  uploadedAt: string;
  visualCover: string;
  degradationSigns: string;
  erosionDetected: boolean;
  waterloggingDetected: boolean;
  disclaimer: string;
}

export interface PropertyProfile {
  id: string;
  name: string;
  municipality: string;
  state: string;
  latitude: number;
  longitude: number;
  polygonGeoJson?: GeoJSONPolygon | null;
  totalAreaHa: number;
  restorationAreaHa: number;
  biome: Biome;
  phytophysiognomy: string;
  previousLandUse: string;
  existingVegetation: string;
  propertyType: 'agricultura_familiar' | 'media_propriedade' | 'grande_propriedade' | 'assentamento' | 'cooperativa';
  legalCategory: LegalCategory;
  restorationGoal: 'produtiva_saf' | 'silvicultura_nativas' | 'adequacao_rl' | 'recuperacao_app';
  cultivationHistory: string;
  laborAvailability: 'baixa' | 'media' | 'alta';
  availableCapitalBrl: number;
  infrastructure: 'basica' | 'intermediaria' | 'estruturada';
  distanceRoadKm: number;
  distanceProcessingKm: number;
  distanceSaoPauloKm: number;
  soil: SoilProfile;
  environment: EnvironmentalProfile;
  photos: FieldPhotoObservation[];
}

export interface GeoJSONPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface SpeciesRecord {
  id: string;
  popularName: string;
  scientificName: string;
  family: string;
  biome: Biome;
  category: 'frutifera' | 'oleaginosa' | 'madeireira_oleaginosa' | 'castanha_frutifera';
  distribution: string;
  naturalOccurrence: string;
  phytophysiognomy: string;
  geneticProvenanceNote: string;

  physiology: {
    tempMinC: ScientificParameter<number>;
    tempOptMinC: number;
    tempOptMaxC: number;
    tempMaxC: ScientificParameter<number>;
    precipMinMm: ScientificParameter<number>;
    precipMaxMm: ScientificParameter<number>;
    waterDemand: 'baixa' | 'media' | 'alta';
    droughtTolerance: 'baixa' | 'media' | 'alta';
    floodTolerance: 'nenhuma' | 'baixa' | 'media' | 'alta';
    thermalSensitivity: 'baixa' | 'media' | 'alta';
    shadeTolerance: 'heliotila' | 'meia_sombra' | 'umbrofila';
    nutrientDemand: 'baixa' | 'media' | 'alta';
    phMin: number;
    phMax: number;
    stressResponses: string;
  };

  growth: {
    maxHeightM: ScientificParameter<number>;
    dbhCm: ScientificParameter<number>;
    annualGrowthM: ScientificParameter<number>;
    crownDiameterM: ScientificParameter<number>;
    rootSystem: string;
    baselineSurvivalRate: ScientificParameter<number>; // 0..1
    maturationYears: ScientificParameter<number>;
    firstProductionYear: ScientificParameter<number>;
    productiveLongevityYears: ScientificParameter<number>;
    gompertz: { A: number; B: number; k: number };
    chapmanRichards: { A: number; k: number; m: number };
    logistic: { K: number; r: number; t0: number };
  };

  ecology: {
    successionalGroup: 'pioneira' | 'secundaria_inicial' | 'secundaria_tardia' | 'climax';
    stratum: 'emergente' | 'dossel' | 'sub_bosque' | 'estrato_medio';
    pollinationSyndrome: string;
    dispersalSyndrome: string;
    pollinatorDependence: 'baixa' | 'media' | 'alta';
    faunaAttraction: string;
    litterProduction: 'baixa' | 'media' | 'alta';
    soilRecoveryPotential: 'baixo' | 'medio' | 'alto';
    interspecificCompetition: 'baixa' | 'media' | 'alta';
    functionalComplementarity: string[];
    fireSensitivity: 'baixa' | 'media' | 'alta';
    biodiversityNotes: string;
  };

  production: {
    yieldPerTreeKg: ScientificParameter<number>;
    yieldPerHaKg: ScientificParameter<number>;
    plantingDensityPerHa: ScientificParameter<number>;
    spacingM: string;
    harvestMonths: number[]; // 1..12
    floweringMonths: number[]; // 1..12
    interannualVariationCv: ScientificParameter<number>; // coefficient of variation
    managementIntensity: 'baixa' | 'media' | 'alta';
    postHarvestLossRate: ScientificParameter<number>; // 0..1
    pestsAndDiseases: string[];
    primaryProductUnit: string;
  };

  economics: {
    capexPerHaBrl: ScientificParameter<number>;
    opexPerHaYearBrl: ScientificParameter<number>;
    farmgatePricePerKgBrl: ScientificParameter<number>;
    priceVolatilityCv: ScientificParameter<number>;
    freightCostPerKgToSpBrl: ScientificParameter<number>;
    processingCostPerKgBrl: ScientificParameter<number>;
    processingValueMultiplier: number;
    commercialAvailability: 'alta' | 'media' | 'restrita';
    seedlingAvailability: 'alta' | 'media' | 'restrita';
    safShadeCompatibilityFactor: number; // 0.55..0.95 to avoid summing monocultures
    climateSensitivityDrought: number; // yield impact per 10% rainfall drop
    climateSensitivityHeat: number; // yield impact per +1C
    climateSensitivityFlood: number; // yield impact under periodic flooding
    climateSensitivityFire: number; // mortality risk multiplier under high fire
    priceYieldCorrelation: number; // -0.45..0.2
  };
}

export interface EvidenceRecord {
  id: string;
  speciesId: string;
  title: string;
  authors: string;
  year: number;
  journal: string;
  doi?: string;
  url?: string;
  sourceRepository:
    | 'OpenAlex'
    | 'Crossref'
    | 'SciELO'
    | 'Embrapa'
    | 'Google Scholar'
    | 'BibTeX/RIS'
    | 'Upload Manual';
  treatment: string;
  control: string;
  independentVar: string;
  dependentVar: 'yieldPerHaKg' | 'baselineSurvivalRate' | 'farmgatePricePerKgBrl' | 'capexPerHaBrl' | 'annualGrowthM';
  treatmentMean: number;
  controlMean: number;
  treatmentSd?: number;
  controlSd?: number;
  sampleSize?: number;
  durationMonths?: number;
  unit: string;
  location: string;
  environmentalConditions: string;
  genotype?: string;
  pageOrTable: string;
  stage: PlantStage;
  evidenceGrade: EvidenceGrade;
  provenance: DataProvenance;
  deltaPct: number;
  lnRR: number | null;
  status: 'pendente' | 'confirmado' | 'rejeitado';
  confirmedBy?: string;
  confirmedAt?: string;
  appliedMultiplier?: number;
}

export interface MonthlyClimatePoint {
  month: number; // 1..12
  label: string;
  precipMm: number;
  tMinC: number;
  tMeanC: number;
  tMaxC: number;
  et0Mm: number;
  waterBalanceMm: number;
  radiationMjM2?: number;
  windMs?: number;
  rhPct?: number;
  heatHotspotsMonthlyAvg: number;
}

export interface AnnualClimateRecord {
  year: number;
  precipMm: number;
  tMeanC: number;
  tMaxC: number;
  dryMonths: number;
  maxConsecutiveDryMonths: number;
  et0Mm: number;
  waterDeficitMm: number;
  heatHotspots: number;
  heavyRainMonths: number;
}

export interface ClimateStressScenario {
  id: string;
  name: string;
  tempDeltaC: number; // +0, +1, +2, +3
  precipDeltaPct: number; // e.g., -20, 0, +15
  drySpellMultiplier: number; // 1.0..1.8
  extremeEventIntensity: number; // 0..1
  floodShift: boolean;
  priceShockPct: number; // e.g., -20
  costShockPct: number; // e.g., +15
  buyerLossPct: number; // 0..100
  isCrisis: boolean;
  sourceKind: ClimateSourceKind;
}

export interface ClimateAnalysisResult {
  sourceName: string;
  sourceKind: ClimateSourceKind;
  apiLive: boolean;
  disclaimer: string;
  yearsAnalyzed: number;
  periodStart: number;
  periodEnd: number;
  annualPrecipMeanMm: number;
  annualPrecipCv: number;
  tMeanC: number;
  tMinC: number;
  tMaxC: number;
  thermalAmplitudeC: number;
  annualEt0Mm: number;
  annualWaterBalanceMm: number;
  annualWaterDeficitMm: number;
  avgDryMonthsPerYear: number;
  maxConsecutiveDryMonthsHistorical: number;
  yearsExceedingDryThreshold: number;
  dryThresholdMonths: number;
  heavyRainFrequencyPct: number;
  spiLastYear: number;
  speiLastYear: number;
  mannKendallPrecip: { S: number; Z: number; pValue: number; trend: 'crescente' | 'decrescente' | 'sem_tendencia'; senSlopePerYear: number };
  mannKendallTemp: { S: number; Z: number; pValue: number; trend: 'crescente' | 'decrescente' | 'sem_tendencia'; senSlopePerYear: number };
  annualHeatHotspotsAvg: number;
  burnedAreaNote: string;
  floodEvidenceNote: string;
  monthly: MonthlyClimatePoint[];
  annualSeries: AnnualClimateRecord[];
  plainLanguageSummary: string;
  calendar: {
    month: number;
    label: string;
    plantingRecommended: boolean;
    waterAttention: boolean;
    fireExposure: boolean;
    excessWaterRisk: boolean;
    monitoringRecommended: boolean;
    floweringSpecies: string[];
    harvestSpecies: string[];
  }[];
}

export type SimulationMode = 'territorial' | 'saf_consorciado';

export type OptimizationObjective =
  | 'equilibrio'
  | 'max_retorno'
  | 'min_risco'
  | 'min_prejuizo'
  | 'max_diversidade'
  | 'max_resiliencia'
  | 'antecipar_receita'
  | 'min_capital';

export interface SimulationConfig {
  mode: SimulationMode;
  objective: OptimizationObjective;
  horizonYears: number; // 10..30
  discountRateReal: number; // e.g., 0.08
  inflationRate: number; // e.g., 0.045
  taxRate: number; // e.g., 0.05
  landOpportunityCostPerHaYear: number;
  riskAversionLambda: number; // 0..3
  minSpeciesCount: number;
  maxSpeciesShare: number; // 0.2..1.0
  minBudgetBufferPct: number;
  monteCarloRuns: 1000 | 5000 | 10000;
  seed: number;
  useNominalValues: boolean;
  includeProcessingValueAdd: boolean;
  climateScenario: ClimateStressScenario;
  customPriceOverrides: Record<string, number>;
  customSurvivalOverrides: Record<string, number>;
  customYieldOverrides: Record<string, number>;
  manualWeights?: Record<string, number> | null;
}

export interface SpeciesEligibility {
  speciesId: string;
  popularName: string;
  scientificName: string;
  eligible: boolean;
  suitabilityScore: number; // 0..100
  reasons: string[];
  warnings: string[];
  adjustedSurvivalRate: number;
  adjustedYieldPerHaKg: number;
  expectedNpvPerHaBrl: number;
  stdNpvPerHaBrl: number;
  firstRevenueYear: number;
  evidenceGrade: EvidenceGrade;
}

export interface YearlyCashFlow {
  year: number;
  capexBrl: number;
  opexBrl: number;
  replantingBrl: number;
  logisticsAndProcessingBrl: number;
  opportunityCostBrl: number;
  grossRevenueBrl: number;
  taxesBrl: number;
  netCashFlowBrl: number;
  cumulativeCashFlowBrl: number;
  discountedCashFlowBrl: number;
  cumulativeDiscountedBrl: number;
  productionKg: number;
}

export interface FinancialSummary {
  initialInvestmentBrl: number;
  totalCapexBrl: number;
  totalOpexBrl: number;
  totalGrossRevenueBrl: number;
  totalNetRevenueBrl: number;
  npvBrl: number;
  irrPct: number | null;
  simplePaybackYears: number | null;
  discountedPaybackYears: number | null;
  roiPct: number;
  contributionMarginPct: number;
  breakEvenYear: number | null;
  minCommercialPricePerKgBrl: number;
  workingCapitalNeededBrl: number; // max cumulative negative cash
  firstRevenueYear: number | null;
  viable: boolean;
  budgetExceededBrl: number;
  cashFlows: YearlyCashFlow[];
}

export interface UnviableAlternative {
  strategy: string;
  description: string;
  requiredChange: string;
  projectedNpvBrl: number;
  projectedCapexBrl: number;
  resolvesViability: boolean;
}

export interface EfficientFrontierPoint {
  id: string;
  label: string;
  expectedNpvBrl: number;
  stdNpvBrl: number;
  utilityScore: number;
  shannonDiversity: number;
  resilienceScore: number;
  weights: Record<string, number>;
  capexBrl: number;
  isSelected?: boolean;
}

export interface MonteCarloResult {
  runs: number;
  seed: number;
  meanNpvBrl: number;
  medianNpvBrl: number;
  stdNpvBrl: number;
  p5NpvBrl: number;
  p10NpvBrl: number;
  p50NpvBrl: number;
  p90NpvBrl: number;
  p95NpvBrl: number;
  simulatedLossFrequencyPct: number;
  var95Brl: number;
  cvar95Brl: number;
  maxCashDeficitP95Brl: number;
  histogram: { binLabel: string; minVal: number; maxVal: number; count: number; pct: number }[];
  tornado: {
    variable: string;
    lowNpvBrl: number;
    highNpvBrl: number;
    spreadBrl: number;
  }[];
  stressTests: {
    id: string;
    label: string;
    npvBrl: number;
    deltaNpvBrl: number;
    lossFrequencyPct: number;
    capexBrl: number;
    viable: boolean;
  }[];
  interpretation: string;
}

export interface PortfolioSimulationResult {
  generatedAt: string;
  mode: SimulationMode;
  objective: OptimizationObjective;
  methodUsed: string;
  methodLimitations: string;
  effectiveAreaHa: number;
  feasible: boolean;
  infeasibilityReason?: string;
  eligibility: SpeciesEligibility[];
  weights: Record<string, number>; // sum = 1 over selected species
  areaBySpeciesHa: Record<string, number>;
  covarianceMatrix: { speciesIds: string[]; labels: string[]; correlations: number[][]; covariances: number[][] };
  frontier: EfficientFrontierPoint[];
  financial: FinancialSummary;
  monteCarlo: MonteCarloResult;
  functionalDiversityScore: number; // 0..100
  climateResilienceScore: number; // 0..100
  evidenceConfidenceIndex: number; // 0..100
  alternativesIfUnviable: UnviableAlternative[];
  recommendationSummary: string;
  landUseComparison: {
    system: string;
    legallyPermitted: boolean;
    legalNote: string;
    estimatedCapexBrl: number | null;
    estimatedNpvBrl: number | null;
    ecologicalScore: number;
    provenance: DataProvenance;
  }[];
}

export type BuyerClassification =
  | 'confirmado_documental'
  | 'historico_identificado'
  | 'afinidade_industrial'
  | 'a_validar';

export interface MarketBuyerCandidate {
  id: string;
  name: string;
  cityState: string;
  sector: string;
  speciesIds: string[];
  classification: BuyerClassification;
  productsOfInterest: string[];
  qualityRequirements: string[];
  estimatedMinBatchKg: number;
  purchasePeriodicity: string;
  storageRequirements: string;
  traceabilityRequirements: string;
  contactChannel: string;
  supplierPortalUrl?: string;
  verificationNote: string;
}

export interface SpeciesMarketIntel {
  speciesId: string;
  derivatives: {
    name: string;
    category: 'fruto' | 'semente' | 'polpa' | 'oleo' | 'manteiga' | 'farinha' | 'cosmetico' | 'alimenticio' | 'farmaceutico_potencial' | 'madeira' | 'coproduto';
    valueAddedMultiplier: number;
    notes: string;
  }[];
  productionVolumeNote: string;
  commercializedNote: string;
  exportNote: string;
  priceSeriesAnnual: { year: number; farmgateBrlKg: number; wholesaleSpBrlKg: number; retailRefBrlKg: number; provenance: DataProvenance }[];
  institutionalSources: string[];
  spLogisticsNotes: string;
}

export interface PublicPolicyRecord {
  id: string;
  name: string;
  institution: string;
  category: 'credito_rural' | 'fundo_climatico' | 'psa' | 'compra_publica' | 'marco_legal';
  eligibleAudience: string;
  geographicScope: string;
  conditions: string;
  requiredDocs: string[];
  officialUrl: string;
  lastUpdated: string;
  status: 'ativo' | 'chamada_periodica' | 'regulamentacao_em_curso';
  legalDisclaimer: string;
}

export interface MonitoringPlot {
  id: string;
  projectId: string;
  code: string;
  speciesId: string;
  latitude: number;
  longitude: number;
  seedlingProvenance: string;
  plantingDate: string;
  areaM2: number;
  initialPlants: number;
  lgpdResearchConsent: boolean;
  measurements: {
    id: string;
    date: string;
    frequency: 'trimestral' | 'semestral' | 'anual';
    ageMonths: number;
    heightM: number;
    dbhCm: number;
    circumferenceCm: number;
    survivalRatePct: number;
    canopyCoverPct: number;
    flowering: boolean;
    fruiting: boolean;
    harvestedKg: number;
    pestsNotes: string;
    climateEventsNotes: string;
    managementAction: string;
    actualCostBrl: number;
    actualRevenueBrl: number;
  }[];
}

export interface ProjectVersionSnapshot {
  id: string;
  createdAt: string;
  label: string;
  author: string;
  npvBrl: number;
  capexBrl: number;
  lossFrequencyPct: number;
  weights: Record<string, number>;
  scenarioName: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  details: string;
}

export interface NativaProject {
  id: string;
  organizationId: string;
  isDemo: boolean;
  demoTag?: string;
  createdAt: string;
  updatedAt: string;
  property: PropertyProfile;
  simulationConfig: SimulationConfig;
  evidenceIds: string[];
  monitoringPlots: MonitoringPlot[];
  versions: ProjectVersionSnapshot[];
  auditLog: AuditLogEntry[];
  consultancyBranding?: {
    companyName: string;
    technicalLead: string;
    creaOrCrBio: string;
    logoDataUrl?: string;
  };
}
