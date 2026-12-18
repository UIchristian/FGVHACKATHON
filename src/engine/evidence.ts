import type { EvidenceRecord, SpeciesRecord } from '@/types/nativa';

/**
 * Percentage variation between treatment and control:
 * Delta% = ((Treatment - Control) / Control) * 100
 */
export function computeDeltaPercent(treatmentMean: number, controlMean: number): number {
  if (controlMean === 0) return 0;
  return Number((((treatmentMean - controlMean) / Math.abs(controlMean)) * 100).toFixed(2));
}

/**
 * Natural log response ratio:
 * lnRR = ln(Treatment / Control)
 * Strictly computed ONLY when both values are strictly positive.
 */
export function computeLnRR(treatmentMean: number, controlMean: number): number | null {
  if (treatmentMean <= 0 || controlMean <= 0) return null;
  return Number(Math.log(treatmentMean / controlMean).toFixed(4));
}

export interface MetaAnalysisResult {
  kStudies: number;
  pooledLnRR: number;
  pooledDeltaPct: number;
  sePooled: number;
  ci95LowPct: number;
  ci95HighPct: number;
  cochranQ: number;
  tauSquared: number;
  iSquaredPct: number;
  heterogeneityLevel: 'baixa' | 'moderada' | 'alta';
  cautionNote: string;
}

/**
 * DerSimonian-Laird random-effects meta-analysis on lnRR across comparable independent studies.
 */
export function runRandomEffectsMetaAnalysis(records: EvidenceRecord[]): MetaAnalysisResult | null {
  const valid = records.filter(
    (r) =>
      r.lnRR !== null &&
      r.treatmentMean > 0 &&
      r.controlMean > 0 &&
      (r.sampleSize ?? 0) >= 2
  );
  if (valid.length < 2) return null;

  const studies = valid.map((r) => {
    const n = Math.max(4, r.sampleSize ?? 10);
    const nt = Math.max(2, Math.floor(n / 2));
    const nc = Math.max(2, n - nt);
    const sdT = r.treatmentSd && r.treatmentSd > 0 ? r.treatmentSd : r.treatmentMean * 0.2;
    const sdC = r.controlSd && r.controlSd > 0 ? r.controlSd : r.controlMean * 0.2;
    const yi = Math.log(r.treatmentMean / r.controlMean);
    const vi = (sdT * sdT) / (nt * r.treatmentMean * r.treatmentMean) + (sdC * sdC) / (nc * r.controlMean * r.controlMean);
    return { yi, vi: Math.max(vi, 1e-5) };
  });

  // Fixed-effect step for Q
  const wFE = studies.map((s) => 1 / s.vi);
  const sumW = wFE.reduce((a, b) => a + b, 0);
  const muFE = studies.reduce((acc, s, i) => acc + wFE[i] * s.yi, 0) / sumW;

  const Q = studies.reduce((acc, s, i) => acc + wFE[i] * (s.yi - muFE) ** 2, 0);
  const df = studies.length - 1;
  const sumW2 = wFE.reduce((acc, w) => acc + w * w, 0);
  const C = sumW - sumW2 / sumW;
  const tau2 = C > 0 ? Math.max(0, (Q - df) / C) : 0;
  const i2 = Q > 0 ? Math.max(0, ((Q - df) / Q) * 100) : 0;

  // Random-effects pooled estimate
  const wRE = studies.map((s) => 1 / (s.vi + tau2));
  const sumWRE = wRE.reduce((a, b) => a + b, 0);
  const muRE = studies.reduce((acc, s, i) => acc + wRE[i] * s.yi, 0) / sumWRE;
  const seRE = Math.sqrt(1 / sumWRE);

  const ciLow = muRE - 1.96 * seRE;
  const ciHigh = muRE + 1.96 * seRE;

  const heterogeneityLevel: 'baixa' | 'moderada' | 'alta' =
    i2 < 25 ? 'baixa' : i2 < 60 ? 'moderada' : 'alta';

  return {
    kStudies: studies.length,
    pooledLnRR: Number(muRE.toFixed(4)),
    pooledDeltaPct: Number(((Math.exp(muRE) - 1) * 100).toFixed(2)),
    sePooled: Number(seRE.toFixed(4)),
    ci95LowPct: Number(((Math.exp(ciLow) - 1) * 100).toFixed(2)),
    ci95HighPct: Number(((Math.exp(ciHigh) - 1) * 100).toFixed(2)),
    cochranQ: Number(Q.toFixed(3)),
    tauSquared: Number(tau2.toFixed(5)),
    iSquaredPct: Number(i2.toFixed(1)),
    heterogeneityLevel,
    cautionNote:
      'Meta-análise de efeitos aleatórios (DerSimonian-Laird) requer verificação de comparabilidade edafoclimática, independência entre estudos e estágio de desenvolvimento antes de extrapolar para a propriedade.',
  };
}

/**
 * Build compliant parameterized Google Scholar search URLs (no scraping).
 */
export function buildGoogleScholarLinks(species: SpeciesRecord, customVariable?: string) {
  const sci = `"${species.scientificName}"`;
  const biomeLabel = species.biome === 'amazonia' ? 'Amazonia OR Amazon' : 'Cerrado';
  const base = 'https://scholar.google.com/scholar?q=';
  return {
    byScientificName: `${base}${encodeURIComponent(sci)}`,
    byProductivity: `${base}${encodeURIComponent(`${sci} (productivity OR yield OR produtividade) (${biomeLabel})`)}`,
    byClimateStress: `${base}${encodeURIComponent(`${sci} (drought OR seca OR water deficit OR survival OR sobrevivencia)`)}`,
    byCustomVar: customVariable
      ? `${base}${encodeURIComponent(`${sci} "${customVariable}" (${biomeLabel})`)}`
      : `${base}${encodeURIComponent(`${sci} agroforestry OR "sistema agroflorestal" (${biomeLabel})`)}`,
    scielo: `https://search.scielo.org/?q=${encodeURIComponent(species.scientificName)}`,
    embrapaAlice: `https://www.alice.cnptia.embrapa.br/alice/discover?query=${encodeURIComponent(species.scientificName)}`,
    embrapaInfoteca: `https://www.infoteca.cnptia.embrapa.br/infoteca/discover?query=${encodeURIComponent(species.scientificName)}`,
    floraBrasil: `https://floradobrasil.jbrj.gov.br/reflora/listaBrasil/ConsultaPublicaUC/ConsultaPublicaUC.do`,
    gbif: `https://www.gbif.org/species/search?q=${encodeURIComponent(species.scientificName)}`,
    speciesLink: `https://specieslink.net/search/?scientificName=${encodeURIComponent(species.scientificName)}`,
  };
}

export interface ParsedCitation {
  title: string;
  authors: string;
  year: number;
  journal: string;
  doi?: string;
}

/**
 * Lightweight BibTeX and RIS parser for reference imports.
 */
export function parseBibTexOrRis(rawText: string): ParsedCitation[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // Detect RIS format (TY  - ...)
  if (/^TY\s+-/m.test(trimmed)) {
    const entries = trimmed.split(/\r?\nER\s*-/g).filter((block) => block.trim().length > 0);
    return entries.map((block) => {
      const getFirst = (tags: string[]) => {
        for (const tag of tags) {
          const m = block.match(new RegExp(`^${tag}\\s+-\\s*(.+)$`, 'm'));
          if (m) return m[1].trim();
        }
        return '';
      };
      const authors = Array.from(block.matchAll(/^(?:AU|A1)\s+-\s*(.+)$/gm))
        .map((m) => m[1].trim())
        .join('; ');
      const yearStr = getFirst(['PY', 'Y1']).match(/\d{4}/)?.[0];
      return {
        title: getFirst(['TI', 'T1']) || 'Referência importada (RIS)',
        authors: authors || 'Autor não informado',
        year: yearStr ? Number(yearStr) : new Date().getFullYear(),
        journal: getFirst(['JO', 'T2', 'JF']) || 'Periódico não informado',
        doi: getFirst(['DO']) || undefined,
      };
    });
  }

  // BibTeX format (@article{...})
  const entries = trimmed.split(/(?=@\w+\s*\{)/g).filter((e) => e.trim().startsWith('@'));
  return entries.map((entry) => {
    const extract = (field: string) => {
      const rx = new RegExp(`${field}\\s*=\\s*(?:\\{([\\s\\S]*?)\\}|"([\\s\\S]*?)"|(\\d+))`, 'i');
      const m = entry.match(rx);
      if (!m) return '';
      return (m[1] ?? m[2] ?? m[3] ?? '').replace(/\s+/g, ' ').replace(/[{}]/g, '').trim();
    };
    const yearRaw = extract('year').match(/\d{4}/)?.[0];
    return {
      title: extract('title') || 'Referência importada (BibTeX)',
      authors: extract('author') || 'Autor não informado',
      year: yearRaw ? Number(yearRaw) : new Date().getFullYear(),
      journal: extract('journal') || extract('booktitle') || extract('publisher') || 'Fonte não informada',
      doi: extract('doi') || undefined,
    };
  });
}

/**
 * Applies ONLY human-confirmed evidence records to species parameters, returning a fresh species array.
 * Pending or rejected evidence NEVER mutates model parameters.
 */
export function applyConfirmedEvidenceToSpecies(
  speciesList: SpeciesRecord[],
  evidenceList: EvidenceRecord[]
): SpeciesRecord[] {
  const confirmed = evidenceList.filter((e) => e.status === 'confirmado');
  if (confirmed.length === 0) return speciesList;

  return speciesList.map((sp) => {
    const relevant = confirmed.filter((e) => e.speciesId === sp.id);
    if (relevant.length === 0) return sp;

    const clone: SpeciesRecord = structuredClone(sp);
    for (const ev of relevant) {
      const ratio =
        ev.appliedMultiplier ??
        (ev.controlMean > 0 ? ev.treatmentMean / ev.controlMean : 1 + ev.deltaPct / 100);
      if (!Number.isFinite(ratio) || ratio <= 0) continue;

      if (ev.dependentVar === 'yieldPerHaKg') {
        clone.production.yieldPerHaKg = {
          ...clone.production.yieldPerHaKg,
          value: Number((clone.production.yieldPerHaKg.value * ratio).toFixed(1)),
          source: `Ajustado por evidência confirmada: ${ev.title} (${ev.year})`,
          provenance: 'literatura',
          evidenceGrade: ev.evidenceGrade,
        };
      } else if (ev.dependentVar === 'baselineSurvivalRate') {
        const nextVal = Math.min(0.98, Math.max(0.05, clone.growth.baselineSurvivalRate.value * ratio));
        clone.growth.baselineSurvivalRate = {
          ...clone.growth.baselineSurvivalRate,
          value: Number(nextVal.toFixed(3)),
          source: `Ajustado por evidência confirmada: ${ev.title} (${ev.year})`,
          provenance: 'literatura',
          evidenceGrade: ev.evidenceGrade,
        };
      } else if (ev.dependentVar === 'farmgatePricePerKgBrl') {
        clone.economics.farmgatePricePerKgBrl = {
          ...clone.economics.farmgatePricePerKgBrl,
          value: Number((clone.economics.farmgatePricePerKgBrl.value * ratio).toFixed(2)),
          source: `Ajustado por evidência confirmada: ${ev.title} (${ev.year})`,
          provenance: 'literatura',
          evidenceGrade: ev.evidenceGrade,
        };
      } else if (ev.dependentVar === 'capexPerHaBrl') {
        clone.economics.capexPerHaBrl = {
          ...clone.economics.capexPerHaBrl,
          value: Number((clone.economics.capexPerHaBrl.value * ratio).toFixed(0)),
          source: `Ajustado por evidência confirmada: ${ev.title} (${ev.year})`,
          provenance: 'literatura',
          evidenceGrade: ev.evidenceGrade,
        };
      } else if (ev.dependentVar === 'annualGrowthM') {
        clone.growth.annualGrowthM = {
          ...clone.growth.annualGrowthM,
          value: Number((clone.growth.annualGrowthM.value * ratio).toFixed(2)),
          source: `Ajustado por evidência confirmada: ${ev.title} (${ev.year})`,
          provenance: 'literatura',
          evidenceGrade: ev.evidenceGrade,
        };
      }
    }
    return clone;
  });
}
