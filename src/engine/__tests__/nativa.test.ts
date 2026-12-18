import { describe, expect, it } from 'vitest';
import { NATIVE_SPECIES, SPECIES_BY_ID } from '@/data/species';
import {
  CLIMATE_CRISIS_SCENARIO,
  DEMO_PROJECTS,
  INITIAL_EVIDENCE_RECORDS,
} from '@/data/demoProjects';
import { generateBaselineClimateAnalysis, computeMannKendall, computeFao56PenmanMonteithDaily } from '@/engine/climate';
import {
  computeKaplanMeier,
  evaluateChapmanRichards,
  evaluateGompertz,
  evaluateLogistic,
  evaluateModelFit,
} from '@/engine/biology';
import {
  applyConfirmedEvidenceToSpecies,
  computeDeltaPercent,
  computeLnRR,
  parseBibTexOrRis,
  runRandomEffectsMetaAnalysis,
} from '@/engine/evidence';
import { runPortfolioSimulation } from '@/engine/portfolio';
import {
  evidenceCreateSchema,
  evidencePatchSchema,
  nativaProjectPayloadSchema,
} from '@/lib/schemas';
import type { EvidenceRecord } from '@/types/nativa';

const amazonDemo = DEMO_PROJECTS[0];
const cerradoDemo = DEMO_PROJECTS[1];

describe('NATIVA — Critérios de Aceitação e Casos Extremos (Seção 27)', () => {
  it('1. Alterar a área modifica proporcionalmente custos (CAPEX) e VPL, respeitando a soma exata da área', () => {
    const climate = generateBaselineClimateAnalysis(amazonDemo.property, NATIVE_SPECIES);
    const sim10 = runPortfolioSimulation(
      amazonDemo.property,
      climate,
      amazonDemo.simulationConfig,
      NATIVE_SPECIES,
      []
    );
    const prop20 = { ...amazonDemo.property, restorationAreaHa: 20, availableCapitalBrl: 250000 };
    const sim20 = runPortfolioSimulation(
      prop20,
      climate,
      amazonDemo.simulationConfig,
      NATIVE_SPECIES,
      []
    );

    expect(sim20.financial.initialInvestmentBrl).toBeGreaterThan(sim10.financial.initialInvestmentBrl * 1.5);
    const sumWeights = Object.values(sim10.weights).reduce((a, b) => a + b, 0);
    expect(sumWeights).toBeCloseTo(1.0, 2);
    const sumArea = Object.values(sim10.areaBySpeciesHa).reduce((a, b) => a + b, 0);
    expect(sumArea).toBeCloseTo(amazonDemo.property.restorationAreaHa, 1);
  });

  it('2. Alterar a condição hídrica (Terra Firme vs Inundação Periódica em Abaetetuba) modifica a elegibilidade das espécies', () => {
    const climateTerra = generateBaselineClimateAnalysis(amazonDemo.property, NATIVE_SPECIES);
    const simTerra = runPortfolioSimulation(
      amazonDemo.property,
      climateTerra,
      amazonDemo.simulationConfig,
      NATIVE_SPECIES,
      []
    );

    const varzeaProp = {
      ...amazonDemo.property,
      environment: { ...amazonDemo.property.environment, floodRegime: 'inundacao_periodica' as const },
    };
    const climateVarzea = generateBaselineClimateAnalysis(varzeaProp, NATIVE_SPECIES);
    const simVarzea = runPortfolioSimulation(
      varzeaProp,
      climateVarzea,
      amazonDemo.simulationConfig,
      NATIVE_SPECIES,
      []
    );

    const castanhaTerra = simTerra.eligibility.find((e) => e.speciesId === 'castanha_do_brasil');
    const castanhaVarzea = simVarzea.eligibility.find((e) => e.speciesId === 'castanha_do_brasil');
    const acaiVarzea = simVarzea.eligibility.find((e) => e.speciesId === 'acai');
    const andirobaVarzea = simVarzea.eligibility.find((e) => e.speciesId === 'andiroba');

    expect(castanhaTerra?.eligible).toBe(true);
    expect(castanhaVarzea?.eligible).toBe(false);
    expect(acaiVarzea?.eligible).toBe(true);
    expect(andirobaVarzea?.eligible).toBe(true);
    expect(simVarzea.weights.castanha_do_brasil ?? 0).toBe(0);
  });

  it('3. Alterar preços e premissas climáticas (Simular uma crise climática) altera efetivamente os resultados', () => {
    const climate = generateBaselineClimateAnalysis(cerradoDemo.property, NATIVE_SPECIES);
    const simRef = runPortfolioSimulation(
      cerradoDemo.property,
      climate,
      cerradoDemo.simulationConfig,
      NATIVE_SPECIES,
      []
    );
    const simCrisis = runPortfolioSimulation(
      cerradoDemo.property,
      climate,
      { ...cerradoDemo.simulationConfig, climateScenario: CLIMATE_CRISIS_SCENARIO },
      NATIVE_SPECIES,
      []
    );
    const simLowPrice = runPortfolioSimulation(
      cerradoDemo.property,
      climate,
      { ...cerradoDemo.simulationConfig, customPriceOverrides: { baru: 15, pequi: 1.5, macauba: 0.4, mangaba: 2, cagaita: 1.5 } },
      NATIVE_SPECIES,
      []
    );

    expect(simCrisis.financial.npvBrl).toBeLessThan(simRef.financial.npvBrl);
    expect(simLowPrice.financial.npvBrl).toBeLessThan(simRef.financial.npvBrl);
  });

  it('4. Evidência científica só altera parâmetros após confirmação humana explícita', () => {
    const pendingEv: EvidenceRecord = { ...INITIAL_EVIDENCE_RECORDS[0], status: 'pendente' };
    const confirmedEv: EvidenceRecord = { ...INITIAL_EVIDENCE_RECORDS[0], status: 'confirmado' };

    const withPending = applyConfirmedEvidenceToSpecies(NATIVE_SPECIES, [pendingEv]);
    const withConfirmed = applyConfirmedEvidenceToSpecies(NATIVE_SPECIES, [confirmedEv]);

    const baseCacau = SPECIES_BY_ID.cacau.production.yieldPerHaKg.value;
    expect(withPending.find((s) => s.id === 'cacau')?.production.yieldPerHaKg.value).toBe(baseCacau);
    expect(withConfirmed.find((s) => s.id === 'cacau')?.production.yieldPerHaKg.value).toBeGreaterThan(baseCacau);
  });

  it('5. Caso extremo: orçamento insuficiente sinaliza inviabilidade e gera plano de alternativas', () => {
    const poorProp = { ...amazonDemo.property, availableCapitalBrl: 15000 };
    const climate = generateBaselineClimateAnalysis(poorProp, NATIVE_SPECIES);
    const sim = runPortfolioSimulation(poorProp, climate, amazonDemo.simulationConfig, NATIVE_SPECIES, []);

    expect(sim.feasible).toBe(false);
    expect(sim.financial.viable).toBe(false);
    expect(sim.alternativesIfUnviable.length).toBeGreaterThan(0);
  });

  it('6. Casos extremos: produtividade zero, mortalidade total (0%), preços negativos e ausência de comprador', () => {
    const climate = generateBaselineClimateAnalysis(cerradoDemo.property, NATIVE_SPECIES);

    // Mortalidade total (sobrevivência = 0) -> nenhuma espécie elegível
    const allDead = runPortfolioSimulation(
      cerradoDemo.property,
      climate,
      {
        ...cerradoDemo.simulationConfig,
        customSurvivalOverrides: { baru: 0, pequi: 0, macauba: 0, mangaba: 0, cagaita: 0 },
      },
      NATIVE_SPECIES,
      []
    );
    expect(allDead.feasible).toBe(false);
    expect(Object.keys(allDead.weights)).toHaveLength(0);

    // Preços negativos (sanitizados para 0 sem NaN) + produtividade zero
    const zeroYieldNegPrice = runPortfolioSimulation(
      cerradoDemo.property,
      climate,
      {
        ...cerradoDemo.simulationConfig,
        customPriceOverrides: { baru: -50, pequi: -10 },
        customYieldOverrides: { baru: 0, pequi: 0, macauba: 0, mangaba: 0, cagaita: 0 },
      },
      NATIVE_SPECIES,
      []
    );
    expect(Number.isFinite(zeroYieldNegPrice.financial.npvBrl)).toBe(true);
    expect(zeroYieldNegPrice.financial.viable).toBe(false);

    // Ausência total de comprador (buyerLossPct = 100)
    const noBuyer = runPortfolioSimulation(
      cerradoDemo.property,
      climate,
      {
        ...cerradoDemo.simulationConfig,
        climateScenario: { ...cerradoDemo.simulationConfig.climateScenario, buyerLossPct: 100 },
      },
      NATIVE_SPECIES,
      []
    );
    expect(noBuyer.financial.totalGrossRevenueBrl).toBe(0);
    expect(noBuyer.financial.viable).toBe(false);
  });

  it('7. Caso extremo: restrições simultaneamente impossíveis (minSpeciesCount * maxSpeciesShare < 1) e apenas 1 espécie elegível', () => {
    const climate = generateBaselineClimateAnalysis(amazonDemo.property, NATIVE_SPECIES);

    // Only 1 species alive while minSpeciesCount = 4 & maxSpeciesShare = 0.25
    const oneSpecies = runPortfolioSimulation(
      amazonDemo.property,
      climate,
      {
        ...amazonDemo.simulationConfig,
        minSpeciesCount: 4,
        maxSpeciesShare: 0.25,
        customSurvivalOverrides: { cacau: 0, cupuacu: 0, andiroba: 0, castanha_do_brasil: 0 },
      },
      NATIVE_SPECIES,
      []
    );
    expect(Object.keys(oneSpecies.weights)).toEqual(['acai']);
    expect(oneSpecies.weights.acai).toBeCloseTo(1.0, 2);
    expect(oneSpecies.methodLimitations).toContain('flexibilizado');
  });

  it('8. Reprodutibilidade Monte Carlo (mesma semente gera exatamente o mesmo resultado)', () => {
    const climate = generateBaselineClimateAnalysis(amazonDemo.property, NATIVE_SPECIES);
    const run1 = runPortfolioSimulation(amazonDemo.property, climate, amazonDemo.simulationConfig, NATIVE_SPECIES, []);
    const run2 = runPortfolioSimulation(amazonDemo.property, climate, amazonDemo.simulationConfig, NATIVE_SPECIES, []);
    expect(run1.monteCarlo.p50NpvBrl).toBe(run2.monteCarlo.p50NpvBrl);
    expect(run1.monteCarlo.var95Brl).toBe(run2.monteCarlo.var95Brl);
    expect(run1.monteCarlo.simulatedLossFrequencyPct).toBe(run2.monteCarlo.simulatedLossFrequencyPct);
  });

  it('9. Motores biológicos, climáticos e estatísticos (Gompertz, Kaplan-Meier, Δ%/lnRR, Meta-análise, Mann-Kendall, BibTeX/RIS)', () => {
    // Growth curves strictly increasing
    expect(evaluateGompertz(10, 16, 2.8, 0.2)).toBeGreaterThan(evaluateGompertz(2, 16, 2.8, 0.2));
    expect(evaluateChapmanRichards(10, 16, 0.2, 1.8)).toBeGreaterThan(evaluateChapmanRichards(2, 16, 0.2, 1.8));
    expect(evaluateLogistic(10, 16, 0.3, 5)).toBeGreaterThan(evaluateLogistic(2, 16, 0.3, 5));

    const fit = evaluateModelFit(
      'gompertz',
      [{ t: 1, y: 1.8 }, { t: 3, y: 5.2 }, { t: 6, y: 10.5 }],
      (t) => evaluateGompertz(t, 16, 2.8, 0.2)
    );
    expect(fit.rmse).toBeGreaterThanOrEqual(0);

    const km = computeKaplanMeier([
      { timeMonths: 6, eventObserved: true },
      { timeMonths: 6, eventObserved: false },
      { timeMonths: 12, eventObserved: true },
      { timeMonths: 12, eventObserved: false },
    ]);
    expect(km[km.length - 1].survivalProb).toBeLessThan(1);

    // Effect sizes: lnRR returns null for non-positive inputs
    expect(computeDeltaPercent(120, 100)).toBe(20);
    expect(computeLnRR(120, 100)).toBeCloseTo(Math.log(1.2), 3);
    expect(computeLnRR(-5, 100)).toBeNull();

    // DerSimonian-Laird Meta-analysis
    const meta = runRandomEffectsMetaAnalysis([
      INITIAL_EVIDENCE_RECORDS[0],
      { ...INITIAL_EVIDENCE_RECORDS[0], id: 'ev-2', treatmentMean: 1150, controlMean: 940 },
    ]);
    expect(meta).not.toBeNull();
    expect(meta!.pooledDeltaPct).toBeGreaterThan(10);

    // Mann-Kendall monotonic increasing trend
    const mk = computeMannKendall([20, 21, 22, 23, 24, 25, 26, 27, 28, 29]);
    expect(mk.trend).toBe('crescente');
    expect(mk.senSlopePerYear).toBeCloseTo(1.0, 2);

    // FAO-56 Penman-Monteith sanity
    const et0 = computeFao56PenmanMonteithDaily(18, 31, 60, 19, 2.0, 1000);
    expect(et0).toBeGreaterThan(2);
    expect(et0).toBeLessThan(9);

    // BibTeX & RIS parsing
    const bib = parseBibTexOrRis('@article{silva2023, title={Produtividade de Baru}, author={Silva, A.}, journal={Pesq. Agropec.}, year={2023}, doi={10.1590/test}}');
    expect(bib[0].title).toBe('Produtividade de Baru');
    expect(bib[0].doi).toBe('10.1590/test');

    const ris = parseBibTexOrRis('TY  - JOUR\nTI  - Manejo de Acai\nAU  - Costa, M.\nPY  - 2022\nDO  - 10.1000/xyz\nER  -');
    expect(ris[0].title).toBe('Manejo de Acai');
    expect(ris[0].year).toBe(2022);
  });

  it('10. Schemas Zod validam payloads reais dos projetos BioVerum e bloqueiam coordenadas ou status inválidos', () => {
    expect(nativaProjectPayloadSchema.safeParse(amazonDemo).success).toBe(true);
    expect(nativaProjectPayloadSchema.safeParse(cerradoDemo).success).toBe(true);

    const invalidCoords = structuredClone(amazonDemo);
    invalidCoords.property.latitude = -140;
    expect(nativaProjectPayloadSchema.safeParse(invalidCoords).success).toBe(false);

    expect(
      evidenceCreateSchema.safeParse({
        speciesId: 'baru',
        title: 'Ensaio de produtividade de Dipteryx alata',
        treatmentMean: 1200,
        controlMean: 900,
      }).success
    ).toBe(true);

    expect(
      evidencePatchSchema.safeParse({
        id: 'ev-demo-1',
        status: 'invalido',
      }).success
    ).toBe(false);
  });
});
