'use client';

import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { EvidenceGrade, EvidenceRecord, PlantStage, SpeciesRecord } from '@/types/nativa';
import { generateSpeciesGrowthCurves } from '@/engine/biology';
import {
  buildGoogleScholarLinks,
  computeDeltaPercent,
  computeLnRR,
  parseBibTexOrRis,
  runRandomEffectsMetaAnalysis,
} from '@/engine/evidence';
import { EvidenceGradeBadge, MethodologyAccordion, ProvenancePill } from '@/components/ProvenanceBadge';
import {
  BookOpen,
  Check,
  ExternalLink,
  FileText,
  FlaskConical,
  Search,
  Sparkles,
  X,
} from 'lucide-react';

interface LiteratureItem {
  id: string;
  title: string;
  authors: string;
  year: number;
  journal: string;
  doi?: string;
  url?: string;
  citedByCount?: number;
  source: 'OpenAlex' | 'Crossref';
}

interface BiologyLibraryModuleProps {
  speciesList: SpeciesRecord[];
  evidenceRecords: EvidenceRecord[];
  specialistMode: boolean;
  onEnableSpecialistMode?: () => void;
  onAddEvidence: (record: EvidenceRecord) => void;
  onUpdateEvidenceStatus: (id: string, status: 'pendente' | 'confirmado' | 'rejeitado') => void;
}

export default function BiologyLibraryModule({
  speciesList,
  evidenceRecords,
  specialistMode,
  onEnableSpecialistMode,
  onAddEvidence,
  onUpdateEvidenceStatus,
}: BiologyLibraryModuleProps) {
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>(speciesList[0]?.id ?? 'acai');
  const [biomeFilter, setBiomeFilter] = useState<'all' | 'amazonia' | 'cerrado'>('all');
  const [activeSubTab, setActiveSubTab] = useState<'especies' | 'biblioteca' | 'extracao'>('especies');

  // Literature search state
  const [searchQuery, setSearchQuery] = useState('');
  const [doiQuery, setDoiQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<LiteratureItem[]>([]);
  const [searchWarnings, setSearchWarnings] = useState<string[]>([]);
  const [bibText, setBibText] = useState('');
  const [bibMessage, setBibMessage] = useState<string | null>(null);

  // Assisted evidence extraction form
  const [evTitle, setEvTitle] = useState('');
  const [evAuthors, setEvAuthors] = useState('');
  const [evYear, setEvYear] = useState(2024);
  const [evJournal, setEvJournal] = useState('');
  const [evDoi, setEvDoi] = useState('');
  const [evTreatment, setEvTreatment] = useState('Manejo agroflorestal / adubação orgânica');
  const [evControl, setEvControl] = useState('Controle convencional');
  const [evDependentVar, setEvDependentVar] = useState<EvidenceRecord['dependentVar']>('yieldPerHaKg');
  const [evTreatMean, setEvTreatMean] = useState(1100);
  const [evCtrlMean, setEvCtrlMean] = useState(950);
  const [evTreatSd, setEvTreatSd] = useState(140);
  const [evCtrlSd, setEvCtrlSd] = useState(150);
  const [evSampleSize, setEvSampleSize] = useState(20);
  const [evLocation, setEvLocation] = useState('Pará / Cerrado');
  const [evStage, setEvStage] = useState<PlantStage>('saf');
  const [evGrade, setEvGrade] = useState<EvidenceGrade>('B');
  const [evPageTable, setEvPageTable] = useState('Tabela 2, p. 14');

  const filteredSpecies = speciesList.filter((s) => biomeFilter === 'all' || s.biome === biomeFilter);
  const selectedSpecies = speciesList.find((s) => s.id === selectedSpeciesId) ?? speciesList[0];

  const growthData = useMemo(
    () => generateSpeciesGrowthCurves(selectedSpecies, 25, 1.0),
    [selectedSpecies]
  );

  const scholarLinks = useMemo(
    () => buildGoogleScholarLinks(selectedSpecies, searchQuery || undefined),
    [selectedSpecies, searchQuery]
  );

  const speciesEvidence = useMemo(
    () => evidenceRecords.filter((e) => e.speciesId === selectedSpecies.id),
    [evidenceRecords, selectedSpecies.id]
  );

  const metaAnalysis = useMemo(
    () => runRandomEffectsMetaAnalysis(speciesEvidence),
    [speciesEvidence]
  );

  const previewDelta = computeDeltaPercent(evTreatMean, evCtrlMean);
  const previewLnRR = computeLnRR(evTreatMean, evCtrlMean);

  async function runLiteratureSearch(customQ?: string) {
    const q = (customQ ?? searchQuery).trim() || selectedSpecies.scientificName;
    setSearchLoading(true);
    setSearchWarnings([]);
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (doiQuery.trim()) params.set('doi', doiQuery.trim());
      const res = await fetch(`/api/literature?${params.toString()}`);
      const json = await res.json();
      setSearchResults(json.items ?? []);
      setSearchWarnings(json.warnings ?? []);
    } catch {
      setSearchWarnings(['Erro de rede ao consultar OpenAlex/Crossref. Use BibTeX/RIS ou entrada manual.']);
    } finally {
      setSearchLoading(false);
    }
  }

  function handleImportBib() {
    const parsed = parseBibTexOrRis(bibText);
    if (parsed.length === 0) {
      setBibMessage('Nenhuma referência BibTeX (@article{...}) ou RIS (TY  - ...) identificada.');
      return;
    }
    const first = parsed[0];
    setEvTitle(first.title);
    setEvAuthors(first.authors);
    setEvYear(first.year);
    setEvJournal(first.journal);
    setEvDoi(first.doi ?? '');
    setBibMessage(
      `${parsed.length} referência(s) importada(s). A primeira ("${first.title.slice(0, 60)}...") foi pré-carregada no formulário de Extração de Evidências.`
    );
    setActiveSubTab('extracao');
  }

  function handleSaveEvidence(e: React.FormEvent) {
    e.preventDefault();
    if (!evTitle.trim()) return;
    const record: EvidenceRecord = {
      id: `ev-${Date.now()}`,
      speciesId: selectedSpecies.id,
      title: evTitle.trim(),
      authors: evAuthors.trim() || 'Autores não informados',
      year: evYear,
      journal: evJournal.trim() || 'Fonte científica informada',
      doi: evDoi.trim() || undefined,
      sourceRepository: evDoi.trim() ? 'Crossref' : 'Upload Manual',
      treatment: evTreatment,
      control: evControl,
      independentVar: evTreatment,
      dependentVar: evDependentVar,
      treatmentMean: evTreatMean,
      controlMean: evCtrlMean,
      treatmentSd: evTreatSd,
      controlSd: evCtrlSd,
      sampleSize: evSampleSize,
      unit: evDependentVar === 'yieldPerHaKg' ? 'kg/ha/ano' : evDependentVar === 'baselineSurvivalRate' ? 'proporção' : 'R$/unid',
      location: evLocation,
      environmentalConditions: `Bioma ${selectedSpecies.biome}`,
      pageOrTable: evPageTable,
      stage: evStage,
      evidenceGrade: evGrade,
      provenance: 'literatura',
      deltaPct: previewDelta,
      lnRR: previewLnRR,
      status: 'pendente',
    };
    onAddEvidence(record);
    setEvTitle('');
    setEvDoi('');
  }

  const effectiveSubTab = specialistMode ? activeSubTab : 'especies';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#456B4F]">Módulo 2</span>
          <h1 className="font-serif-editorial text-xl sm:text-2xl font-semibold text-[#123B30]">
            {specialistMode
              ? 'Inteligência Biológica & Biblioteca Científica'
              : 'Guia Prático das 10 Espécies Nativas (Amazônia & Cerrado)'}
          </h1>
          <p className="text-xs text-[#5A635F]">
            {specialistMode
              ? '10 espécies nativas (Amazônia e Cerrado), curvas de crescimento quantitativas, pesquisa científica sem raspagem indevida e extração com confirmação humana.'
              : 'Veja quando cada árvore começa a produzir, quanto custa plantar, resistência à seca/alagamento e potencial de venda.'}
          </p>
        </div>

        {specialistMode ? (
          <div className="grid grid-cols-1 sm:flex rounded-md border border-[#DFDDD3] bg-white p-1 sm:p-0.5 gap-1 sm:gap-0 text-xs">
            {[
              { id: 'especies', label: 'Base das 10 Espécies' },
              { id: 'biblioteca', label: 'Biblioteca Científica' },
              { id: 'extracao', label: `Extração & Meta-Análise (${evidenceRecords.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)}
                className={`rounded px-3 py-1.5 font-medium transition-colors ${
                  effectiveSubTab === tab.id ? 'bg-[#123B30] text-white' : 'text-[#242E2B] hover:bg-[#F5F3EB]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : (
          onEnableSpecialistMode && (
            <button
              type="button"
              onClick={() => {
                onEnableSpecialistMode();
                setActiveSubTab('biblioteca');
              }}
              className="rounded-md border border-[#123B30] bg-white px-3.5 py-2 text-xs font-semibold text-[#123B30] hover:bg-[#DCE9DC]/40"
            >
              Abrir Artigos Científicos & Meta-Análise (Modo Especialista) →
            </button>
          )
        )}
      </div>

      {/* Species Selector Strip */}
      <div className="nativa-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#123B30]">Filtrar bioma:</span>
            {(['all', 'amazonia', 'cerrado'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBiomeFilter(b)}
                className={`rounded px-2.5 py-1 font-medium ${
                  biomeFilter === b
                    ? 'bg-[#123B30] text-white'
                    : 'border border-[#DFDDD3] bg-[#FAF9F5] text-[#242E2B]'
                }`}
              >
                {b === 'all' ? 'Todas (10)' : b === 'amazonia' ? 'Amazônia (5)' : 'Cerrado (5)'}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-[#5A635F]">
            Diferenciação explícita entre mudas, plantas adultas, populações naturais, extrativismo, monoculturas e SAF.
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {filteredSpecies.map((sp) => (
            <button
              key={sp.id}
              type="button"
              onClick={() => setSelectedSpeciesId(sp.id)}
              className={`rounded-md border p-2.5 text-left transition-colors ${
                selectedSpecies.id === sp.id
                  ? 'border-[#123B30] bg-[#DCE9DC]/45'
                  : 'border-[#EAE8DF] bg-[#FAF9F5] hover:border-[#456B4F]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-[#123B30] truncate">{sp.popularName}</span>
                <EvidenceGradeBadge grade={sp.production.yieldPerHaKg.evidenceGrade} />
              </div>
              <div className="text-[11px] italic text-[#5A635F] truncate">{sp.scientificName}</div>
              <div className="mt-1 text-[10px] uppercase tracking-wide text-[#456B4F]">
                {sp.biome === 'amazonia' ? 'Amazônia' : 'Cerrado'} · 1ª prod. Ano {sp.growth.firstProductionYear.value}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* SUBTAB 1: SPECIES PROFILE + GROWTH CURVES */}
      {effectiveSubTab === 'especies' && (
        <div className="space-y-5">
          <div className="nativa-panel p-5 space-y-4">
            <div className="flex flex-col gap-2 border-b border-[#EAE8DF] pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="font-serif-editorial text-xl font-semibold text-[#123B30]">
                  {selectedSpecies.popularName}
                  {specialistMode && (
                    <>
                      {' '}— <span className="italic">{selectedSpecies.scientificName}</span>
                    </>
                  )}
                </h2>
                <p className="text-xs text-[#5A635F]">
                  {specialistMode
                    ? `Família ${selectedSpecies.family} · ${selectedSpecies.phytophysiognomy} · ${selectedSpecies.distribution}`
                    : `${selectedSpecies.biome === 'amazonia' ? 'Nativa da Amazônia' : 'Nativa do Cerrado'} · ${selectedSpecies.distribution}`}
                </p>
              </div>
              {specialistMode && (
                <div className="flex flex-wrap gap-1.5">
                  <ProvenancePill provenance={selectedSpecies.production.yieldPerHaKg.provenance} />
                  <EvidenceGradeBadge grade={selectedSpecies.production.yieldPerHaKg.evidenceGrade} />
                </div>
              )}
            </div>

            {!specialistMode ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                <div className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-3.5 space-y-1">
                  <span className="text-[11px] font-semibold text-[#456B4F] uppercase">Quando produz</span>
                  <div className="text-base font-semibold text-[#123B30]">
                    A partir do {selectedSpecies.growth.firstProductionYear.value}º ano
                  </div>
                  <p className="text-[#5A635F]">
                    Produção adulta estabiliza por volta do {selectedSpecies.growth.maturationYears.value}º ano (~{selectedSpecies.production.yieldPerHaKg.value} kg/ha/ano).
                  </p>
                </div>
                <div className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-3.5 space-y-1">
                  <span className="text-[11px] font-semibold text-[#456B4F] uppercase">Custo & Venda Ref.</span>
                  <div className="text-base font-semibold text-[#123B30] font-mono-tabular">
                    R$ {selectedSpecies.economics.farmgatePricePerKgBrl.value.toFixed(2)}/kg
                  </div>
                  <p className="text-[#5A635F]">
                    Implantação ref.: R$ {selectedSpecies.economics.capexPerHaBrl.value.toLocaleString('pt-BR')}/ha ({selectedSpecies.production.plantingDensityPerHa.value} mudas/ha).
                  </p>
                </div>
                <div className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-3.5 space-y-1">
                  <span className="text-[11px] font-semibold text-[#456B4F] uppercase">Clima & Água</span>
                  <div className="text-base font-semibold text-[#123B30] capitalize">
                    Seca: {selectedSpecies.physiology.droughtTolerance}
                  </div>
                  <p className="text-[#5A635F]">
                    Tolerância a alagamento: <strong>{selectedSpecies.physiology.floodTolerance}</strong> · Chuva ideal {selectedSpecies.physiology.precipMinMm.value}–{selectedSpecies.physiology.precipMaxMm.value} mm.
                  </p>
                </div>
                <div className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-3.5 space-y-1">
                  <span className="text-[11px] font-semibold text-[#456B4F] uppercase">Uso em Consórcio (SAF)</span>
                  <div className="text-base font-semibold text-[#123B30] capitalize">
                    Sombra: {selectedSpecies.physiology.shadeTolerance}
                  </div>
                  <p className="text-[#5A635F]">
                    Ocupa estrato <strong>{selectedSpecies.ecology.stratum}</strong> ({selectedSpecies.ecology.biodiversityNotes})
                  </p>
                </div>
              </div>
            ) : (
            /* 4-Domain Grid: Physiology, Ecology, Production, Economics */
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-4 space-y-2 text-xs">
                <h3 className="font-semibold text-[#123B30] uppercase tracking-wider text-[11px]">
                  Fisiologia & Tolerâncias
                </h3>
                <Row label="Temperatura adequada" val={`${selectedSpecies.physiology.tempOptMinC}–${selectedSpecies.physiology.tempOptMaxC} °C (lim. ${selectedSpecies.physiology.tempMinC.value}–${selectedSpecies.physiology.tempMaxC.value} °C)`} />
                <Row label="Precipitação" val={`${selectedSpecies.physiology.precipMinMm.value}–${selectedSpecies.physiology.precipMaxMm.value} mm/ano`} />
                <Row label="Tolerância seca / alagamento" val={`Seca: ${selectedSpecies.physiology.droughtTolerance} | Alagamento: ${selectedSpecies.physiology.floodTolerance}`} />
                <Row label="Sombreamento / pH solo" val={`${selectedSpecies.physiology.shadeTolerance} | pH ${selectedSpecies.physiology.phMin}–${selectedSpecies.physiology.phMax}`} />
                <p className="pt-1 text-[11px] text-[#5A635F]">{selectedSpecies.physiology.stressResponses}</p>
              </div>

              <div className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-4 space-y-2 text-xs">
                <h3 className="font-semibold text-[#123B30] uppercase tracking-wider text-[11px]">
                  Ecologia Funcional & Biodiversidade
                </h3>
                <Row label="Grupo sucessional / Estrato" val={`${selectedSpecies.ecology.successionalGroup} · ${selectedSpecies.ecology.stratum}`} />
                <Row label="Polinização" val={selectedSpecies.ecology.pollinationSyndrome} />
                <Row label="Dispersão" val={selectedSpecies.ecology.dispersalSyndrome} />
                <Row label="Sensibilidade ao fogo / Solo" val={`Fogo: ${selectedSpecies.ecology.fireSensitivity} | Recup. solo: ${selectedSpecies.ecology.soilRecoveryPotential}`} />
                <p className="pt-1 text-[11px] text-[#5A635F]">{selectedSpecies.ecology.biodiversityNotes}</p>
              </div>

              <div className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-[#123B30] uppercase tracking-wider text-[11px]">
                    Parâmetros Produtivos (Contexto: {selectedSpecies.production.yieldPerHaKg.stage.toUpperCase()})
                  </h3>
                  <ProvenancePill provenance={selectedSpecies.production.yieldPerHaKg.provenance} compact />
                </div>
                <Row label="Produtividade ref./ha" val={`${selectedSpecies.production.yieldPerHaKg.value} ${selectedSpecies.production.yieldPerHaKg.unit}`} />
                <Row label="Densidade / Espaçamento" val={`${selectedSpecies.production.plantingDensityPerHa.value}/ha (${selectedSpecies.production.spacingM})`} />
                <Row label="1ª Produção / Maturação" val={`Ano ${selectedSpecies.growth.firstProductionYear.value} / Ano ${selectedSpecies.growth.maturationYears.value}`} />
                <Row label="Perda pós-colheita / CV safra" val={`${Math.round(selectedSpecies.production.postHarvestLossRate.value * 100)}% / CV ${Math.round(selectedSpecies.production.interannualVariationCv.value * 100)}%`} />
                <p className="pt-1 text-[11px] text-[#5A635F]">
                  Fonte: {selectedSpecies.production.yieldPerHaKg.source} ({selectedSpecies.production.yieldPerHaKg.year}).
                </p>
              </div>

              <div className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-[#123B30] uppercase tracking-wider text-[11px]">
                    Base Econômica Calibrável
                  </h3>
                  <ProvenancePill provenance={selectedSpecies.economics.capexPerHaBrl.provenance} compact />
                </div>
                <Row label="CAPEX / OPEX ref." val={`R$ ${selectedSpecies.economics.capexPerHaBrl.value.toLocaleString('pt-BR')}/ha · R$ ${selectedSpecies.economics.opexPerHaYearBrl.value.toLocaleString('pt-BR')}/ha/ano`} />
                <Row label="Preço produtor ref." val={`R$ ${selectedSpecies.economics.farmgatePricePerKgBrl.value.toFixed(2)}/kg (CV ${Math.round(selectedSpecies.economics.priceVolatilityCv.value * 100)}%)`} />
                <Row label="Frete SP / Beneficiamento" val={`R$ ${selectedSpecies.economics.freightCostPerKgToSpBrl.value.toFixed(2)}/kg · R$ ${selectedSpecies.economics.processingCostPerKgBrl.value.toFixed(2)}/kg`} />
                <Row label="Fator SAF (não soma monocultura)" val={`${Math.round(selectedSpecies.economics.safShadeCompatibilityFactor * 100)}% da área efetiva`} />
                <p className="pt-1 text-[11px] text-[#5A635F]">
                  {selectedSpecies.geneticProvenanceNote}
                </p>
              </div>
            </div>
            )}
          </div>

          {/* Quantitative Growth Models Chart: Gompertz vs Chapman-Richards vs Logistic */}
          <div className="nativa-panel p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#123B30]">
                  {specialistMode
                    ? 'Curvas de Crescimento em Altura (m) — Comparação de Modelos Não Lineares'
                    : `Crescimento Estimado da Árvore ao Longo dos Anos — ${selectedSpecies.popularName}`}
                </h3>
                <p className="text-xs text-[#5A635F]">
                  {specialistMode
                    ? `Gompertz, Chapman-Richards e Logístico parametrizados para ${selectedSpecies.popularName} (0 a 25 anos).`
                    : 'Altura média esperada em metros do plantio até a árvore adulta (0 a 25 anos).'}
                </p>
              </div>
              {specialistMode && (
                <ProvenancePill provenance="modelo" source="Modelos não lineares calibráveis por observações de parcelas permanentes" />
              )}
            </div>

            <div className="h-[240px] sm:h-[260px] min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <LineChart data={growthData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE8DF" />
                  <XAxis dataKey="year" tickFormatter={(v) => `Ano ${v}`} tick={{ fontSize: 11 }} />
                  <YAxis unit="m" tick={{ fontSize: 11 }} />
                  <Tooltip labelFormatter={(l) => `Idade: ${l} anos`} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line
                    type="monotone"
                    dataKey="gompertzM"
                    name={specialistMode ? 'Gompertz (m)' : 'Altura Estimada (m)'}
                    stroke="#123B30"
                    strokeWidth={2.4}
                    dot={false}
                  />
                  {specialistMode && (
                    <>
                      <Line type="monotone" dataKey="chapmanRichardsM" name="Chapman-Richards (m)" stroke="#456B4F" strokeWidth={2} strokeDasharray="5 3" dot={false} />
                      <Line type="monotone" dataKey="logisticM" name="Logístico (m)" stroke="#B66B42" strokeWidth={2} strokeDasharray="2 2" dot={false} />
                    </>
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>

            {specialistMode && (
              <MethodologyAccordion title="Equações Biológicas (Gompertz, Chapman-Richards, Logístico e G × E × M)">
                <p className="font-mono-tabular">
                  Gompertz: Y(t) = A · exp(-B · exp(-k · t)) — Parâmetros atuais: A={selectedSpecies.growth.gompertz.A}, B={selectedSpecies.growth.gompertz.B}, k={selectedSpecies.growth.gompertz.k}
                </p>
                <p className="font-mono-tabular">
                  Chapman-Richards: Y(t) = A · (1 - exp(-k · t))^m — Parâmetros atuais: A={selectedSpecies.growth.chapmanRichards.A}, k={selectedSpecies.growth.chapmanRichards.k}, m={selectedSpecies.growth.chapmanRichards.m}
                </p>
                <p className="font-mono-tabular">
                  Logístico: Y(t) = K / (1 + exp(-r · (t - t0))) — Parâmetros atuais: K={selectedSpecies.growth.logistic.K}, r={selectedSpecies.growth.logistic.r}, t0={selectedSpecies.growth.logistic.t0}
                </p>
                <p>
                  Os parâmetros demonstrativos servem como prior inicial; à medida que parcelas permanentes são registradas no Módulo 7, RMSE, MAE, AIC e BIC permitem comparar e recalibrar cada curva com dados locais (Genótipo × Ambiente × Manejo).
                </p>
              </MethodologyAccordion>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: SCIENTIFIC LIBRARY (OPENALEX / CROSSREF / GOOGLE SCHOLAR / BIBTEX-RIS) */}
      {effectiveSubTab === 'biblioteca' && (
        <div className="space-y-5">
          <div className="nativa-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#123B30]">
                  Pesquisa Científica Integrada (OpenAlex + Crossref DOI + Links Google Scholar / Embrapa / SciELO)
                </h2>
                <p className="text-xs text-[#5A635F]">
                  Zero raspagem indevida do Google Scholar: links parametrizados oficiais + APIs abertas OpenAlex/Crossref + importação BibTeX/RIS.
                </p>
              </div>
              <BookOpen className="h-4 w-4 text-[#456B4F]" />
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-5">
                <label className="block text-[11px] font-medium text-[#5A635F] mb-1">
                  Consulta científica (nome científico, variável ou bioma)
                </label>
                <input
                  className="nativa-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`${selectedSpecies.scientificName} agroforestry productivity`}
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[11px] font-medium text-[#5A635F] mb-1">
                  Ou buscar metadados por DOI (Crossref)
                </label>
                <input
                  className="nativa-input font-mono-tabular"
                  value={doiQuery}
                  onChange={(e) => setDoiQuery(e.target.value)}
                  placeholder="Ex.: 10.1590/..."
                />
              </div>
              <div className="md:col-span-3 flex items-end">
                <button
                  type="button"
                  disabled={searchLoading}
                  onClick={() => runLiteratureSearch()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#123B30] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D2B23] disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  {searchLoading ? 'Consultando APIs...' : 'Pesquisar OpenAlex / Crossref'}
                </button>
              </div>
            </div>

            {/* Parameterized Official Links (No Scraping) */}
            <div className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-3.5 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#456B4F]">
                Links Parametrizados para {selectedSpecies.scientificName} (Abertura Direta em Fontes Oficiais)
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                {[
                  { label: 'Google Scholar (Espécie)', href: scholarLinks.byScientificName },
                  { label: 'Google Scholar (Produtividade)', href: scholarLinks.byProductivity },
                  { label: 'Google Scholar (Seca/Sobrevivência)', href: scholarLinks.byClimateStress },
                  { label: 'SciELO Brasil', href: scholarLinks.scielo },
                  { label: 'Embrapa Alice', href: scholarLinks.embrapaAlice },
                  { label: 'Embrapa Infoteca-e', href: scholarLinks.embrapaInfoteca },
                  { label: 'Flora e Funga do Brasil', href: scholarLinks.floraBrasil },
                  { label: 'GBIF', href: scholarLinks.gbif },
                  { label: 'speciesLink', href: scholarLinks.speciesLink },
                ].map((lnk) => (
                  <a
                    key={lnk.label}
                    href={lnk.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-[#CFCBC0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#123B30] hover:bg-[#DCE9DC]/40"
                  >
                    {lnk.label} <ExternalLink className="h-3 w-3 opacity-70" />
                  </a>
                ))}
              </div>
            </div>

            {searchWarnings.length > 0 && (
              <div className="rounded border border-[#D5AC62] bg-[#FBF7EC] p-3 text-xs text-[#6B4E12]">
                {searchWarnings.join(' ')}
              </div>
            )}

            {/* Live OpenAlex / Crossref Results */}
            {searchResults.length > 0 && (
              <div className="divide-y divide-[#EAE8DF] rounded-md border border-[#DFDDD3]">
                {searchResults.map((item) => (
                  <div key={item.id} className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#DCE9DC] px-1.5 py-0.5 text-[10px] font-semibold text-[#123B30]">
                          {item.source}
                        </span>
                        <span className="text-xs font-semibold text-[#123B30]">{item.title}</span>
                      </div>
                      <p className="text-[11px] text-[#5A635F]">
                        {item.authors} · {item.journal} ({item.year || 's/d'})
                        {item.doi ? ` · DOI: ${item.doi}` : ''}
                        {item.citedByCount !== undefined ? ` · ${item.citedByCount} citações` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded border border-[#CFCBC0] bg-white px-2.5 py-1 text-[11px] text-[#242E2B] hover:bg-[#F5F3EB]"
                        >
                          Abrir
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEvTitle(item.title);
                          setEvAuthors(item.authors);
                          setEvYear(item.year || 2024);
                          setEvJournal(item.journal);
                          setEvDoi(item.doi ?? '');
                          setActiveSubTab('extracao');
                        }}
                        className="rounded bg-[#123B30] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#0D2B23]"
                      >
                        Extrair Evidência
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* BibTeX / RIS Import */}
          <div className="nativa-panel p-5 space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#456B4F]" />
              <h3 className="text-sm font-semibold text-[#123B30]">Importar Referências BibTeX ou RIS</h3>
            </div>
            <textarea
              rows={4}
              className="nativa-input font-mono-tabular text-xs"
              value={bibText}
              onChange={(e) => setBibText(e.target.value)}
              placeholder={'Cole um registro BibTeX (@article{...}) ou RIS (TY  - JOUR ... ER  -) exportado do Google Scholar, Zotero ou Mendeley.'}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#456B4F]">{bibMessage ?? 'A referência importada preenche os metadados na aba de extração.'}</span>
              <button
                type="button"
                onClick={handleImportBib}
                className="rounded-md border border-[#123B30] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#123B30] hover:bg-[#DCE9DC]/40"
              >
                Interpretar BibTeX / RIS
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: EVIDENCE EXTRACTION, DELTA%, LNRR, META-ANALYSIS & HUMAN GATE */}
      {effectiveSubTab === 'extracao' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form onSubmit={handleSaveEvidence} className="nativa-panel p-5 lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#123B30] flex items-center gap-1.5">
                <FlaskConical className="h-4 w-4 text-[#456B4F]" />
                Extrair Evidência ({selectedSpecies.popularName})
              </h2>
              <span className="text-[11px] text-[#B66B42] font-medium">Exige confirmação humana</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block text-[11px] text-[#5A635F] mb-1">Título do Artigo / Estudo *</label>
                <input
                  required
                  className="nativa-input"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Ex.: Produtividade de Euterpe oleracea sob manejo..."
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Autores</label>
                  <input className="nativa-input" value={evAuthors} onChange={(e) => setEvAuthors(e.target.value)} />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Ano / DOI</label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      className="nativa-input w-24 shrink-0 font-mono-tabular"
                      value={evYear}
                      onChange={(e) => setEvYear(Number(e.target.value))}
                    />
                    <input
                      className="nativa-input min-w-0 font-mono-tabular"
                      value={evDoi}
                      onChange={(e) => setEvDoi(e.target.value)}
                      placeholder="DOI (opcional)"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Variável Dependente (Modelo)</label>
                  <select
                    className="nativa-input"
                    value={evDependentVar}
                    onChange={(e) => setEvDependentVar(e.target.value as EvidenceRecord['dependentVar'])}
                  >
                    <option value="yieldPerHaKg">Produtividade (kg/ha/ano)</option>
                    <option value="baselineSurvivalRate">Sobrevivência de mudas (0-1)</option>
                    <option value="farmgatePricePerKgBrl">Preço produtor (R$/kg)</option>
                    <option value="capexPerHaBrl">CAPEX implantação (R$/ha)</option>
                    <option value="annualGrowthM">Crescimento anual (m/ano)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Estágio / Classificação</label>
                  <div className="flex gap-1.5">
                    <select className="nativa-input min-w-0" value={evStage} onChange={(e) => setEvStage(e.target.value as PlantStage)}>
                      <option value="saf">SAF</option>
                      <option value="muda">Muda</option>
                      <option value="adulta">Adulta</option>
                      <option value="extrativismo">Extrativismo</option>
                      <option value="monocultura">Monocultura</option>
                    </select>
                    <select className="nativa-input w-24 shrink-0" value={evGrade} onChange={(e) => setEvGrade(e.target.value as EvidenceGrade)}>
                      <option value="A">Grau A</option>
                      <option value="B">Grau B</option>
                      <option value="C">Grau C</option>
                      <option value="D">Grau D</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Média Tratamento</label>
                  <input
                    type="number"
                    step="any"
                    className="nativa-input font-mono-tabular"
                    value={evTreatMean}
                    onChange={(e) => setEvTreatMean(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Média Controle</label>
                  <input
                    type="number"
                    step="any"
                    className="nativa-input font-mono-tabular"
                    value={evCtrlMean}
                    onChange={(e) => setEvCtrlMean(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">DP Trat.</label>
                  <input type="number" step="any" className="nativa-input font-mono-tabular" value={evTreatSd} onChange={(e) => setEvTreatSd(Number(e.target.value))} />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">DP Contr.</label>
                  <input type="number" step="any" className="nativa-input font-mono-tabular" value={evCtrlSd} onChange={(e) => setEvCtrlSd(Number(e.target.value))} />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Amostra (n)</label>
                  <input type="number" min={2} className="nativa-input font-mono-tabular" value={evSampleSize} onChange={(e) => setEvSampleSize(Number(e.target.value))} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Localidade</label>
                  <input className="nativa-input" value={evLocation} onChange={(e) => setEvLocation(e.target.value)} />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Página / Tabela</label>
                  <input className="nativa-input" value={evPageTable} onChange={(e) => setEvPageTable(e.target.value)} />
                </div>
              </div>

              {/* Live Effect Size Preview */}
              <div className="rounded border border-[#456B4F]/30 bg-[#DCE9DC]/35 p-3 font-mono-tabular text-xs flex items-center justify-between">
                <span>
                  Δ% = <strong>{previewDelta > 0 ? '+' : ''}{previewDelta}%</strong>
                </span>
                <span>
                  lnRR = <strong>{previewLnRR !== null ? previewLnRR.toFixed(4) : 'N/A (valores ≤ 0)'}</strong>
                </span>
              </div>

              <button
                type="submit"
                className="w-full rounded-md bg-[#123B30] py-2 text-xs font-semibold text-white hover:bg-[#0D2B23]"
              >
                Registrar Evidência (Aguardando Confirmação Humana)
              </button>
            </div>
          </form>

          {/* Evidence Ledger + DerSimonian-Laird Meta-Analysis */}
          <div className="lg:col-span-7 space-y-4">
            {metaAnalysis && (
              <div className="nativa-panel p-4 border-l-4 border-l-[#456B4F] space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#123B30] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#456B4F]" />
                    Meta-Análise de Efeitos Aleatórios (DerSimonian-Laird — {selectedSpecies.popularName})
                  </h3>
                  <span className="font-mono-tabular text-[11px] text-[#5A635F]">k = {metaAnalysis.kStudies} estudos</span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono-tabular text-xs">
                  <div className="rounded bg-[#FAF9F5] p-2 border border-[#EAE8DF]">
                    <span className="block text-[10px] font-sans text-[#5A635F]">Efeito Combinado</span>
                    <strong className="text-[#123B30]">
                      {metaAnalysis.pooledDeltaPct > 0 ? '+' : ''}
                      {metaAnalysis.pooledDeltaPct}%
                    </strong>
                  </div>
                  <div className="rounded bg-[#FAF9F5] p-2 border border-[#EAE8DF]">
                    <span className="block text-[10px] font-sans text-[#5A635F]">IC 95%</span>
                    <strong>
                      [{metaAnalysis.ci95LowPct}%, {metaAnalysis.ci95HighPct}%]
                    </strong>
                  </div>
                  <div className="rounded bg-[#FAF9F5] p-2 border border-[#EAE8DF]">
                    <span className="block text-[10px] font-sans text-[#5A635F]">Heterogeneidade I²</span>
                    <strong>
                      {metaAnalysis.iSquaredPct}% ({metaAnalysis.heterogeneityLevel})
                    </strong>
                  </div>
                  <div className="rounded bg-[#FAF9F5] p-2 border border-[#EAE8DF]">
                    <span className="block text-[10px] font-sans text-[#5A635F]">Q de Cochran / τ²</span>
                    <strong>
                      {metaAnalysis.cochranQ} / {metaAnalysis.tauSquared}
                    </strong>
                  </div>
                </div>
                <p className="text-[11px] text-[#5A635F]">{metaAnalysis.cautionNote}</p>
              </div>
            )}

            <div className="nativa-panel p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#123B30]">
                  Registros de Evidências & Aprovação para Produção ({evidenceRecords.length})
                </h3>
                <span className="text-[11px] text-[#5A635F]">
                  Somente registros <strong>Confirmados</strong> alteram os coeficientes do Simulador.
                </span>
              </div>

              <div className="divide-y divide-[#EAE8DF]">
                {evidenceRecords.map((ev) => (
                  <div key={ev.id} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[#F5F3EB] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#123B30]">
                            {speciesList.find((s) => s.id === ev.speciesId)?.popularName ?? ev.speciesId}
                          </span>
                          <EvidenceGradeBadge grade={ev.evidenceGrade} />
                          <ProvenancePill provenance={ev.provenance} compact />
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              ev.status === 'confirmado'
                                ? 'bg-[#123B30] text-white'
                                : ev.status === 'rejeitado'
                                ? 'bg-[#B66B42]/20 text-[#B66B42]'
                                : 'bg-[#D5AC62]/30 text-[#6B4E12]'
                            }`}
                          >
                            {ev.status === 'confirmado'
                              ? 'Confirmado no Modelo'
                              : ev.status === 'rejeitado'
                              ? 'Rejeitado'
                              : 'Pendente de Confirmação'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-[#242E2B]">{ev.title}</p>
                        <p className="text-[11px] text-[#5A635F]">
                          {ev.authors} ({ev.year}) · {ev.pageOrTable} · Estágio: {ev.stage}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateEvidenceStatus(ev.id, 'confirmado')}
                          className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold ${
                            ev.status === 'confirmado'
                              ? 'bg-[#123B30] text-white'
                              : 'border border-[#123B30] bg-white text-[#123B30] hover:bg-[#DCE9DC]/40'
                          }`}
                        >
                          <Check className="h-3 w-3" /> Confirmar e Aplicar
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateEvidenceStatus(ev.id, 'rejeitado')}
                          className="inline-flex items-center gap-1 rounded border border-[#CFCBC0] bg-white px-2 py-1 text-[11px] text-[#5A635F] hover:bg-[#FAF1EC] hover:text-[#B66B42]"
                        >
                          <X className="h-3 w-3" /> Rejeitar
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4 font-mono-tabular text-[11px] text-[#242E2B] bg-[#FAF9F5] rounded px-3 py-1.5">
                      <span>Var: {ev.dependentVar}</span>
                      <span>
                        Trat: {ev.treatmentMean} vs Contr: {ev.controlMean} {ev.unit}
                      </span>
                      <span className="font-semibold text-[#123B30]">
                        Δ%: {ev.deltaPct > 0 ? '+' : ''}
                        {ev.deltaPct}%
                      </span>
                      <span>lnRR: {ev.lnRR !== null ? ev.lnRR : 'N/A'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, val }: { label: string; val: string }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-0.5 sm:gap-3 border-b border-[#EAE8DF]/70 pb-1.5 sm:pb-1">
      <span className="text-[#5A635F] sm:shrink-0">{label}</span>
      <span className="sm:text-right font-medium text-[#242E2B] break-words">{val}</span>
    </div>
  );
}
