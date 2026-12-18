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
import type { PortfolioSimulationResult, PropertyProfile, SpeciesRecord } from '@/types/nativa';
import { SP_BUYER_CANDIDATES, SPECIES_MARKET_INTEL } from '@/data/markets';
import { PUBLIC_POLICIES } from '@/data/policies';
import { COMPETITIVE_MATRIX } from '@/data/demoProjects';
import { BUYER_CLASS_META, formatBrl, formatNumber } from '@/lib/format';
import { ProvenancePill } from '@/components/ProvenanceBadge';
import { Building2, Calculator, ExternalLink, Landmark, Scale, Truck } from 'lucide-react';

interface MarketPolicyModuleProps {
  property: PropertyProfile;
  simulation: PortfolioSimulationResult;
  speciesList: SpeciesRecord[];
  specialistMode: boolean;
  onEnableSpecialistMode?: () => void;
}

export default function MarketPolicyModule({
  property,
  simulation,
  speciesList,
  specialistMode,
  onEnableSpecialistMode,
}: MarketPolicyModuleProps) {
  const biomeSpecies = speciesList.filter((s) => s.biome === property.biome);
  const [selectedSpId, setSelectedSpId] = useState(biomeSpecies[0]?.id ?? 'acai');
  const [subTab, setSubTab] = useState<'sp_mercado' | 'coletivo' | 'politicas' | 'negocio'>('sp_mercado');

  // Collective commercialization calculator state
  const [producersCount, setProducersCount] = useState(12);
  const [volumePerProducerKg, setVolumePerProducerKg] = useState(1800);
  const [soloFreightPerKg, setSoloFreightPerKg] = useState(1.15);
  const [sharedFreightDiscountPct, setSharedFreightDiscountPct] = useState(32);
  const [collectivePricePremiumPct, setCollectivePricePremiumPct] = useState(14);
  const [baseFarmgatePrice, setBaseFarmgatePrice] = useState(6.2);

  // Consultancy ROI calculator state (Section 19)
  const [hoursSavedPerProject, setHoursSavedPerProject] = useState(28);
  const [hourlyRateBrl, setHourlyRateBrl] = useState(145);
  const [reworkReductionBrl, setReworkReductionBrl] = useState(850);
  const [pilotPriceBrl, setPilotPriceBrl] = useState(900);
  const [nativaVariableCostBrl, setNativaVariableCostBrl] = useState(180);

  const activeSpecies =
    biomeSpecies.find((s) => s.id === selectedSpId) ?? biomeSpecies[0] ?? speciesList[0];
  const marketIntel = SPECIES_MARKET_INTEL[activeSpecies.id];
  const matchingBuyers = useMemo(
    () => SP_BUYER_CANDIDATES.filter((b) => b.speciesIds.includes(activeSpecies.id)),
    [activeSpecies.id]
  );

  // Collective math
  const totalLotKg = producersCount * volumePerProducerKg;
  const sharedFreightPerKg = soloFreightPerKg * (1 - sharedFreightDiscountPct / 100);
  const freightSavingsPerKg = soloFreightPerKg - sharedFreightPerKg;
  const collectivePricePerKg = baseFarmgatePrice * (1 + collectivePricePremiumPct / 100);
  const priceGainPerKg = collectivePricePerKg - baseFarmgatePrice;
  const extraGainPerFamilyBrl = volumePerProducerKg * (freightSavingsPerKg + priceGainPerKg);
  const minBatchSatisfied = matchingBuyers.some((b) => totalLotKg >= b.estimatedMinBatchKg);

  // Consultancy ROI math
  const grossSavingsConsultancy = hoursSavedPerProject * hourlyRateBrl + reworkReductionBrl;
  const netSavingsConsultancy = grossSavingsConsultancy - pilotPriceBrl;
  const roiConsultancyPct = pilotPriceBrl > 0 ? (netSavingsConsultancy / pilotPriceBrl) * 100 : 0;
  const nativaMarginBrl = pilotPriceBrl - nativaVariableCostBrl;
  const nativaMarginPct = pilotPriceBrl > 0 ? (nativaMarginBrl / pilotPriceBrl) * 100 : 0;

  const effectiveSubTab = !specialistMode && subTab === 'negocio' ? 'sp_mercado' : subTab;
  const visibleTabs = specialistMode
    ? [
        { id: 'sp_mercado', label: 'Mercado & Compradores SP' },
        { id: 'coletivo', label: 'Comercialização Coletiva' },
        { id: 'politicas', label: 'Políticas & Segurança Jurídica' },
        { id: 'negocio', label: 'ROI Consultoria & Comparativo' },
      ]
    : [
        { id: 'sp_mercado', label: 'Compradores em SP' },
        { id: 'coletivo', label: 'Venda Coletiva & Frete' },
        { id: 'politicas', label: 'Crédito & Apoio Público' },
      ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#456B4F]">Módulo 4</span>
          <h1 className="font-serif-editorial text-xl sm:text-2xl font-semibold text-[#123B30]">
            {specialistMode
              ? 'Inteligência de Mercado (São Paulo), Políticas Públicas & Negócio B2B'
              : 'Onde Vender em São Paulo, Frete Coletivo & Linhas de Apoio'}
          </h1>
          <p className="text-xs text-[#5A635F]">
            {specialistMode
              ? 'Conexão de plantios dispersos a beneficiadores e compradores em São Paulo, comercialização coletiva, triagem legal (Lei nº 12.651/2012) e calculadora de ROI da consultoria.'
              : 'Veja empresas que compram produtos da floresta em São Paulo, quanto você economiza juntando carga com vizinhos e programas de crédito rural.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap rounded-md border border-[#DFDDD3] bg-white p-1 sm:p-0.5 gap-1 sm:gap-0 text-xs">
          {visibleTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`rounded px-2.5 sm:px-3 py-1.5 font-medium leading-tight ${
                effectiveSubTab === t.id ? 'bg-[#123B30] text-white' : 'text-[#242E2B] hover:bg-[#F5F3EB]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUBTAB 1: SP MARKET & BUYERS */}
      {effectiveSubTab === 'sp_mercado' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {biomeSpecies.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => setSelectedSpId(sp.id)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                  activeSpecies.id === sp.id
                    ? 'border-[#123B30] bg-[#123B30] text-white'
                    : 'border-[#CFCBC0] bg-white text-[#242E2B] hover:bg-[#F5F3EB]'
                }`}
              >
                {sp.popularName} ({Math.round((simulation.weights[sp.id] ?? 0) * 100)}% portfólio)
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Price Evolution Chart separating Farmgate vs SP Wholesale vs Retail */}
            <div className="nativa-panel p-4 sm:p-5 lg:col-span-7 min-w-0 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#123B30]">
                    Preços Referenciais: Produtor vs Atacado SP vs Varejo ({activeSpecies.popularName})
                  </h2>
                  <p className="text-xs text-[#5A635F]">
                    Distinção rigorosa: preço de varejo NUNCA representa remuneração ao produtor.
                  </p>
                </div>
                <ProvenancePill provenance="demonstrativo" source="Série ilustrativa calibrável via IBGE/CONAB/CEAGESP" />
              </div>

              <div className="h-[240px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart data={marketIntel.priceSeriesAnnual}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EAE8DF" />
                    <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                    <YAxis unit=" R$" tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: unknown) => [`R$ ${Number(val).toFixed(2)}/kg`]} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="farmgateBrlKg" name="Pago ao Produtor (R$/kg)" stroke="#123B30" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="wholesaleSpBrlKg" name="Atacado SP Beneficiado" stroke="#456B4F" strokeWidth={2} />
                    {specialistMode && (
                      <Line type="monotone" dataKey="retailRefBrlKg" name="Referência Varejo SP" stroke="#B66B42" strokeWidth={1.8} strokeDasharray="4 3" />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 border-t border-[#EFECE4] pt-3 text-[11px] text-[#5A635F]">
                <div>
                  <strong className="text-[#123B30] block">Produção (IBGE)</strong>
                  {marketIntel.productionVolumeNote}
                </div>
                <div>
                  <strong className="text-[#123B30] block">Comercialização efetiva</strong>
                  {marketIntel.commercializedNote}
                </div>
                <div>
                  <strong className="text-[#123B30] block">Logística → SP</strong>
                  {marketIntel.spLogisticsNotes}
                </div>
              </div>
            </div>

            {/* Derivatives & Value Added */}
            <div className="nativa-panel p-5 lg:col-span-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#123B30]">Produtos Derivados e Agregação de Valor</h2>
              <div className="divide-y divide-[#EFECE4] text-xs">
                {marketIntel.derivatives.map((d) => (
                  <div key={d.name} className="py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#242E2B]">{d.name}</span>
                      <span className="rounded bg-[#DCE9DC] px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#123B30]">
                        {d.valueAddedMultiplier.toFixed(2)}×
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5A635F]">{d.notes}</p>
                  </div>
                ))}
              </div>
              <div className="rounded bg-[#FAF9F5] border border-[#EAE8DF] p-2.5 text-[11px] text-[#5A635F]">
                <strong>Fontes institucionais de referência:</strong> {marketIntel.institutionalSources.join(' · ')}.
              </div>
            </div>
          </div>

          {/* Strictly Classified SP Buyers Table */}
          <div className="nativa-panel p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#123B30] flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-[#456B4F]" />
                  Potenciais Compradores e Canais em São Paulo ({matchingBuyers.length} mapeados para {activeSpecies.popularName})
                </h2>
                <p className="text-xs text-[#5A635F]">
                  Governança comercial estrita: nenhuma empresa é apresentada como parceira confirmada sem documento formal.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {matchingBuyers.map((buyer) => {
                const badge = BUYER_CLASS_META[buyer.classification];
                return (
                  <div key={buyer.id} className="rounded-md border border-[#DFDDD3] bg-[#FAF9F5] p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-[#123B30]">{buyer.name}</h3>
                        <p className="text-[11px] text-[#5A635F]">{buyer.sector} · {buyer.cityState}</p>
                      </div>
                      <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${badge.colorClass}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="space-y-1 text-[11px] text-[#242E2B]">
                      <p><strong>Produtos:</strong> {buyer.productsOfInterest.join('; ')}.</p>
                      <p><strong>Lote mínimo estimado:</strong> {buyer.estimatedMinBatchKg.toLocaleString('pt-BR')} kg · <strong>Periodicidade:</strong> {buyer.purchasePeriodicity}.</p>
                      <p><strong>Qualidade & Rastreabilidade:</strong> {buyer.qualityRequirements.join('; ')}. {buyer.traceabilityRequirements}.</p>
                      <p className="italic text-[#6B5A45]">{buyer.verificationNote}</p>
                    </div>
                    {buyer.supplierPortalUrl && (
                      <a
                        href={buyer.supplierPortalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#123B30] hover:underline"
                      >
                        Canal institucional público <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: COLLECTIVE COMMERCIALIZATION CALCULATOR */}
      {effectiveSubTab === 'coletivo' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="nativa-panel p-5 lg:col-span-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-[#123B30] flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-[#456B4F]" />
              Simulador de Comercialização Coletiva & Frete Compartilhado → SP
            </h2>
            <p className="text-[#5A635F]">
              Agrupe produtores dispersos para atingir lote mínimo de compradores paulistas, diluir frete e elevar o ganho por família.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-[11px] text-[#5A635F] mb-1">Produtores no Arranjo</label>
                <input type="number" min={1} className="nativa-input font-mono-tabular" value={producersCount} onChange={(e) => setProducersCount(Math.max(1, Number(e.target.value)))} />
              </div>
              <div>
                <label className="block text-[11px] text-[#5A635F] mb-1">Volume/Produtor (kg/safra)</label>
                <input type="number" min={50} step={100} className="nativa-input font-mono-tabular" value={volumePerProducerKg} onChange={(e) => setVolumePerProducerKg(Math.max(0, Number(e.target.value)))} />
              </div>
              <div>
                <label className="block text-[11px] text-[#5A635F] mb-1">Preço Base Individual (R$/kg)</label>
                <input type="number" step="0.5" min={0} className="nativa-input font-mono-tabular" value={baseFarmgatePrice} onChange={(e) => setBaseFarmgatePrice(Math.max(0, Number(e.target.value)))} />
              </div>
              <div>
                <label className="block text-[11px] text-[#5A635F] mb-1">Frete Individual (R$/kg)</label>
                <input type="number" step="0.05" min={0} className="nativa-input font-mono-tabular" value={soloFreightPerKg} onChange={(e) => setSoloFreightPerKg(Math.max(0, Number(e.target.value)))} />
              </div>
              <div>
                <label className="block text-[11px] text-[#5A635F] mb-1">Redução Frete Coletivo (%)</label>
                <input type="number" min={0} max={70} className="nativa-input font-mono-tabular" value={sharedFreightDiscountPct} onChange={(e) => setSharedFreightDiscountPct(Number(e.target.value))} />
              </div>
              <div>
                <label className="block text-[11px] text-[#5A635F] mb-1">Ganho Preço Negociação (%)</label>
                <input type="number" min={0} max={50} className="nativa-input font-mono-tabular" value={collectivePricePremiumPct} onChange={(e) => setCollectivePricePremiumPct(Number(e.target.value))} />
              </div>
            </div>
          </div>

          <div className="nativa-panel p-5 lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#123B30]">Resultado do Lote Consolidado</h3>
              <ProvenancePill provenance="modelo" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono-tabular">
              <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3">
                <span className="block font-sans text-[11px] text-[#5A635F]">Volume Consolidado</span>
                <strong className="text-lg text-[#123B30]">{(totalLotKg / 1000).toFixed(1)} ton</strong>
                <span className="block font-sans text-[10px] text-[#456B4F]">
                  {minBatchSatisfied ? 'Atende lote mínimo de compradores SP' : 'Abaixo do lote mínimo industrial'}
                </span>
              </div>
              <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3">
                <span className="block font-sans text-[11px] text-[#5A635F]">Frete Compartilhado</span>
                <strong className="text-lg text-[#123B30]">R$ {sharedFreightPerKg.toFixed(2)}/kg</strong>
                <span className="block font-sans text-[10px] text-[#5A635F]">
                  Economia de R$ {freightSavingsPerKg.toFixed(2)}/kg
                </span>
              </div>
              <div className="rounded border border-[#456B4F]/40 bg-[#DCE9DC]/40 p-3">
                <span className="block font-sans text-[11px] text-[#123B30]">Ganho Extra / Família</span>
                <strong className="text-lg text-[#123B30]">{formatBrl(extraGainPerFamilyBrl)}</strong>
                <span className="block font-sans text-[10px] text-[#123B30]">
                  por safra ({formatBrl(extraGainPerFamilyBrl * producersCount)} no grupo)
                </span>
              </div>
            </div>
            <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3 text-xs text-[#242E2B] space-y-1">
              <p><strong>Preço líquido coletivo estimado:</strong> R$ {collectivePricePerKg.toFixed(2)}/kg (piso mínimo sem prejuízo logístico: R$ {(sharedFreightPerKg + baseFarmgatePrice * 0.7).toFixed(2)}/kg).</p>
              <p className="text-[#5A635F]">
                Requisitos para efetivação: padronização de qualidade por lote, controle de umidade/cadeia fria, rastreabilidade por CAR/origem e emissão fiscal via cooperativa ou associação.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: PUBLIC POLICIES & LEGAL SECURITY */}
      {effectiveSubTab === 'politicas' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-[#123B30]/30 bg-[#DCE9DC]/40 p-4 text-xs text-[#123B30] flex items-start gap-2.5">
            <Scale className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <strong>Regra de Governança Jurídica (Seção 16):</strong> Esta triagem diferencia explicitamente APP e Reserva Legal, não generaliza percentuais de conservação por bioma e NUNCA incorpora recursos de programas públicos como receita garantida. Não substitui licenciamento nem parecer de profissional habilitado.
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {PUBLIC_POLICIES.map((pol) => (
              <div key={pol.id} className="nativa-panel p-4 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <Landmark className="h-4 w-4 text-[#456B4F] shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-semibold text-[#123B30]">{pol.name}</h3>
                      <p className="text-[11px] text-[#5A635F]">{pol.institution}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-[#F5F3EB] border border-[#DFDDD3] px-2 py-0.5 text-[10px] font-medium text-[#242E2B]">
                    {pol.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p><strong>Público elegível:</strong> {pol.eligibleAudience}</p>
                <p><strong>Abrangência:</strong> {pol.geographicScope}</p>
                <p className="text-[#242E2B] leading-relaxed">{pol.conditions}</p>
                <p className="text-[11px] text-[#5A635F]"><strong>Documentos:</strong> {pol.requiredDocs.join(' · ')}.</p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE4] pt-2 text-[11px]">
                  <span className="text-[#6B726E]">Atualizado: {pol.lastUpdated}</span>
                  <a
                    href={pol.officialUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#123B30] hover:underline"
                  >
                    Link oficial <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="text-[10px] italic text-[#8A4221]">{pol.legalDisclaimer}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBTAB 4: B2B BUSINESS MODEL ROI + COMPETITIVE MATRIX */}
      {effectiveSubTab === 'negocio' && specialistMode && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="nativa-panel p-5 lg:col-span-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#123B30] flex items-center gap-1.5">
                  <Calculator className="h-4 w-4 text-[#456B4F]" />
                  Calculadora de Retorno para Consultorias B2B
                </h2>
                <ProvenancePill provenance="hipotetico" compact />
              </div>
              <p className="text-[#5A635F]">
                Todos os preços e economias abaixo são <strong>hipóteses de validação comercial</strong> (produto piloto inicial: estudo bioeconômico a R$ 900/projeto).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Horas técnicas economizadas</label>
                  <input type="number" min={0} className="nativa-input font-mono-tabular" value={hoursSavedPerProject} onChange={(e) => setHoursSavedPerProject(Number(e.target.value))} />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Custo hora técnica (R$/h)</label>
                  <input type="number" min={0} className="nativa-input font-mono-tabular" value={hourlyRateBrl} onChange={(e) => setHourlyRateBrl(Number(e.target.value))} />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Redução retrabalho (R$)</label>
                  <input type="number" min={0} step={50} className="nativa-input font-mono-tabular" value={reworkReductionBrl} onChange={(e) => setReworkReductionBrl(Number(e.target.value))} />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5A635F] mb-1">Hipótese preço NATIVA (R$)</label>
                  <input type="number" min={0} step={50} className="nativa-input font-mono-tabular" value={pilotPriceBrl} onChange={(e) => setPilotPriceBrl(Number(e.target.value))} />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-[#5A635F] mb-1">Custo variável de entrega NATIVA (R$/estudo)</label>
                  <input type="number" min={0} step={20} className="nativa-input font-mono-tabular" value={nativaVariableCostBrl} onChange={(e) => setNativaVariableCostBrl(Number(e.target.value))} />
                </div>
              </div>
            </div>

            <div className="nativa-panel p-5 lg:col-span-7 space-y-4">
              <h3 className="text-sm font-semibold text-[#123B30]">
                Economia Estimada da Consultoria & Unit Economics (Hipótese)
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono-tabular">
                <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3">
                  <span className="block font-sans text-[11px] text-[#5A635F]">Economia Bruta</span>
                  <strong className="text-base text-[#123B30]">{formatBrl(grossSavingsConsultancy)}</strong>
                </div>
                <div className="rounded border border-[#456B4F]/40 bg-[#DCE9DC]/40 p-3">
                  <span className="block font-sans text-[11px] text-[#123B30]">Economia Líquida</span>
                  <strong className="text-base text-[#123B30]">{formatBrl(netSavingsConsultancy)}</strong>
                </div>
                <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3">
                  <span className="block font-sans text-[11px] text-[#5A635F]">ROI Cliente</span>
                  <strong className="text-base text-[#123B30]">{formatNumber(roiConsultancyPct, 0)}%</strong>
                </div>
                <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3">
                  <span className="block font-sans text-[11px] text-[#5A635F]">Margem NATIVA</span>
                  <strong className="text-base text-[#123B30]">{formatNumber(nativaMarginPct, 0)}%</strong>
                  <span className="block font-sans text-[10px] text-[#5A635F]">{formatBrl(nativaMarginBrl)}/estudo</span>
                </div>
              </div>
              <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3.5 text-xs text-[#242E2B] space-y-2">
                <p>
                  <strong>1. Entrada Self-Service Automatizada (Land · hipótese R$ 900/estudo):</strong> Geração 100% automatizada (zero hora humana BioVerum) do diagnóstico territorial, 3 cenários Markowitz/Monte Carlo, mapa comercial SP e relatório técnico PDF White-Label de 31 seções — eliminando a barreira de entrada frente ao Excel artesanal.
                </p>
                <p>
                  <strong>2. Expansão SaaS Recorrente (Expand · Consultorias & Cooperativas):</strong> Assinatura mensal multi-projetos com capa personalizada da consultoria e <strong>lock-in plurianual (10–20 anos)</strong> via Monitoramento Longitudinal de Parcelas Permanentes (Módulo 7 — obrigação PRADA/PRA), formando o <em>Data Moat</em> proprietário <code>Genótipo × Ambiente × Manejo</code>.
                </p>
                <p>
                  <strong>3. Escala Enterprise & Rigor Fiduciário (Bancos, Seguradoras & Offtakers SP):</strong> Motor de <em>underwriting</em> para destravar crédito (<code>RenovAgro</code>, <code>Pronaf Floresta</code>, <code>Fundo Clima</code>). A viabilidade para em pé pela bioeconomia real (alimentos, óleos e bioativos); créditos de carbono ARR, CRA e PSA entram como <em>upside</em> adicional de desrisco — nunca como muleta para arranjos inviáveis.
                </p>
              </div>
            </div>
          </div>

          {/* Verifiable Competitive Comparison Matrix */}
          <div className="nativa-panel p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#123B30]">
                Matriz Comparativa de Diferencial Competitivo (Informações Verificáveis)
              </h2>
              <span className="md:hidden text-[11px] font-medium text-[#456B4F]">
                Deslize para comparar →
              </span>
            </div>
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
              <table className="w-full min-w-[820px] text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#DFDDD3] text-left text-[11px] text-[#5A635F]">
                  <th className="py-2 pr-3">Ferramenta / Abordagem</th>
                  <th className="py-2 pr-3">Evidências Científicas</th>
                  <th className="py-2 pr-3">Risco Climático</th>
                  <th className="py-2 pr-3">Otimização Portfólio</th>
                  <th className="py-2 pr-3">Financeiro & Estocástico</th>
                  <th className="py-2 pr-3">Mercado SP</th>
                  <th className="py-2">Monitoramento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {COMPETITIVE_MATRIX.map((row, idx) => (
                  <tr key={row.tool} className={idx === 0 ? 'bg-[#DCE9DC]/30 font-medium' : ''}>
                    <td className="py-2.5 pr-3 font-semibold text-[#123B30]">{row.tool}</td>
                    <td className="py-2.5 pr-3 text-[#242E2B]">{row.scientificEvidence}</td>
                    <td className="py-2.5 pr-3 text-[#242E2B]">{row.climateRisk}</td>
                    <td className="py-2.5 pr-3 text-[#242E2B]">{row.portfolioOptimization}</td>
                    <td className="py-2.5 pr-3 text-[#242E2B]">{row.financialMonteCarlo}</td>
                    <td className="py-2.5 pr-3 text-[#242E2B]">{row.spMarketIntel}</td>
                    <td className="py-2.5 text-[#242E2B]">{row.longitudinalMonitoring}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {!specialistMode && onEnableSpecialistMode && (
        <div className="rounded-lg border border-[#DFDDD3] bg-[#FAF9F5] px-4 py-3 text-xs text-[#5A635F] flex flex-wrap items-center justify-between gap-2">
          <span>Consultor ou avaliador? Veja também a Calculadora de ROI B2B e a Matriz Competitiva completa.</span>
          <button
            type="button"
            onClick={() => {
              onEnableSpecialistMode();
              setSubTab('negocio');
            }}
            className="font-semibold text-[#123B30] underline hover:text-[#456B4F]"
          >
            Abrir análise B2B no Modo Especialista →
          </button>
        </div>
      )}
    </div>
  );
}
