'use client';

import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ClimateAnalysisResult,
  NativaProject,
  PortfolioSimulationResult,
  SpeciesRecord,
} from '@/types/nativa';
import { formatBrl, formatNumber, formatPct } from '@/lib/format';
import { EvidenceGradeBadge, ProvenancePill } from '@/components/ProvenanceBadge';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Droplets,
  Flame,
  GitCompareArrows,
  ShieldAlert,
  Sprout,
  TrendingUp,
  X,
} from 'lucide-react';
import type { ImpactBaselineSnapshot } from '@/components/NativaWorkspace';

const CHART_COLORS = ['#123B30', '#456B4F', '#D5AC62', '#B66B42', '#6B8F71'];

interface DashboardModuleProps {
  project: NativaProject;
  climate: ClimateAnalysisResult;
  simulation: PortfolioSimulationResult;
  speciesById: Record<string, SpeciesRecord>;
  specialistMode: boolean;
  impactBaseline?: ImpactBaselineSnapshot | null;
  onDismissImpactBaseline?: () => void;
  onToggleSpecialistMode?: () => void;
  onNavigate: (tab: string) => void;
  onToggleFloodRegime: () => void;
  onTriggerClimateCrisis: () => void;
  onResetReferenceScenario: () => void;
  onApplyCerradoPreset: (presetId: string) => void;
  onSwitchDemoProject: (projectId: string) => void;
}

export default function DashboardModule({
  project,
  climate,
  simulation,
  speciesById,
  specialistMode,
  impactBaseline,
  onDismissImpactBaseline,
  onToggleSpecialistMode,
  onNavigate,
  onToggleFloodRegime,
  onTriggerClimateCrisis,
  onResetReferenceScenario,
  onApplyCerradoPreset,
  onSwitchDemoProject,
}: DashboardModuleProps) {
  const { property, simulationConfig } = project;
  const { financial, monteCarlo } = simulation;
  const isCrisis = simulationConfig.climateScenario.isCrisis;

  const allocationData = Object.entries(simulation.weights)
    .sort((a, b) => b[1] - a[1])
    .map(([id, w], idx) => ({
      id,
      name: speciesById[id]?.popularName ?? id,
      scientific: speciesById[id]?.scientificName ?? '',
      pct: Math.round(w * 100),
      ha: simulation.areaBySpeciesHa[id] ?? 0,
      color: CHART_COLORS[idx % CHART_COLORS.length],
    }));

  // Count missing soil/diagnostic fields as explicit pending items
  const soilPendings: string[] = [];
  if (property.soil.ph === null || property.soil.ph === undefined) soilPendings.push('pH do solo');
  if (property.soil.organicMatterPct === null || property.soil.organicMatterPct === undefined) soilPendings.push('Matéria orgânica');
  if (property.soil.phosphorusMgDm3 === null || property.soil.phosphorusMgDm3 === undefined) soilPendings.push('Fósforo (P)');
  if (property.soil.potassiumMgDm3 === null || property.soil.potassiumMgDm3 === undefined) soilPendings.push('Potássio (K)');
  if (property.soil.ctcCmol === null || property.soil.ctcCmol === undefined) soilPendings.push('CTC');

  return (
    <div className="space-y-6">
      {/* Executive Header Strip & 60-Second Demo Controls */}
      <div className="nativa-panel p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5 max-w-3xl min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="rounded bg-[#123B30] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                {property.biome === 'amazonia' ? 'Bioma Amazônia' : 'Bioma Cerrado'}
              </span>
              <span className="rounded border border-[#DFDDD3] bg-[#F5F3EB] px-2 py-0.5 text-[11px] font-medium text-[#242E2B]">
                {property.municipality} — {property.state}
              </span>
              <span className="rounded border border-[#DFDDD3] bg-white px-2 py-0.5 text-[11px] font-medium text-[#456B4F]">
                {simulation.mode === 'saf_consorciado' ? 'Modo SAF Consorciado' : 'Modo Distribuição Territorial'}
              </span>
              {project.isDemo && (
                <ProvenancePill
                  provenance="demonstrativo"
                  source="Projeto demonstrativo do Hackathon — mistura séries climáticas com parâmetros econômicos calibráveis"
                />
              )}
            </div>
            <h1 className="font-serif-editorial text-xl sm:text-2xl font-semibold tracking-tight text-[#123B30] break-words">
              {property.name}
            </h1>
            <p className="text-xs sm:text-sm text-[#4B5551]">
              Simule o futuro econômico de uma floresta antes de plantar a primeira muda — integrando biologia, clima, risco financeiro e mercado em São Paulo.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSwitchDemoProject('demo-amazonia-abaetetuba')}
              className={`rounded-md border px-3 py-2 sm:py-1.5 text-xs font-medium transition-colors ${
                project.id === 'demo-amazonia-abaetetuba'
                  ? 'border-[#123B30] bg-[#123B30] text-white'
                  : 'border-[#CFCBC0] bg-white text-[#242E2B] hover:bg-[#F5F3EB]'
              }`}
            >
              Demo 1: Amazônia (PA)
            </button>
            <button
              type="button"
              onClick={() => onSwitchDemoProject('demo-cerrado-df')}
              className={`rounded-md border px-3 py-2 sm:py-1.5 text-xs font-medium transition-colors ${
                project.id === 'demo-cerrado-df'
                  ? 'border-[#123B30] bg-[#123B30] text-white'
                  : 'border-[#CFCBC0] bg-white text-[#242E2B] hover:bg-[#F5F3EB]'
              }`}
            >
              Demo 2: Cerrado (DF)
            </button>
            {!isCrisis ? (
              <button
                type="button"
                onClick={onTriggerClimateCrisis}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#B66B42] px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-white hover:bg-[#9D5935] transition-colors"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Simular uma crise climática
              </button>
            ) : (
              <button
                type="button"
                onClick={onResetReferenceScenario}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#123B30] bg-[#DCE9DC] px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-[#123B30] hover:bg-[#CDE0CD]"
              >
                Restaurar cenário de referência
              </button>
            )}
          </div>
        </div>

        {/* Interactive Biome-Specific Quick Switch Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE8DF] pt-3 text-xs">
          {property.biome === 'amazonia' ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-[#242E2B]">Condição hidrológica da área:</span>
              <button
                type="button"
                onClick={onToggleFloodRegime}
                className="inline-flex items-center gap-1.5 rounded border border-[#123B30]/30 bg-[#F5F3EB] px-2.5 py-1.5 text-left leading-snug font-medium text-[#123B30] hover:bg-[#DCE9DC]/60"
              >
                <Droplets className="h-3.5 w-3.5 shrink-0 text-[#456B4F]" />
                <span>
                  {property.environment.floodRegime === 'terra_firme'
                    ? 'Terra Firme (toque p/ alternar p/ Várzea)'
                    : 'Várzea / Inundação Periódica (toque p/ Terra Firme)'}
                </span>
              </button>
              <span className="text-[#5A635F]">
                Alterar a hidrologia recalcula imediatamente elegibilidade e composição de espécies.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-[#242E2B]">Cenários rápidos Cerrado (DF):</span>
              {[
                { id: 'referencia', label: 'Referência' },
                { id: 'precip_menos_20', label: '-20% Precipitação' },
                { id: 'queda_precos_20', label: '-20% Preços' },
                { id: 'restricao_capital', label: 'Restrição Capital (R$ 55k)' },
                { id: 'otimizado', label: 'Portfólio Otimizado' },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => onApplyCerradoPreset(btn.id)}
                  className="rounded border border-[#CFCBC0] bg-[#FAF9F5] px-2.5 py-1 font-medium text-[#242E2B] hover:border-[#123B30] hover:bg-[#DCE9DC]/40"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          )}

          <span className="font-mono-tabular text-[11px] text-[#5A635F]">
            Cenário ativo: <strong className="text-[#123B30]">{simulationConfig.climateScenario.name}</strong>
          </span>
        </div>
      </div>

      {/* Live Before -> After Impact Comparison Strip (Instant visual proof for pitch & analysis) */}
      {impactBaseline && (() => {
        const deltaNpv = financial.npvBrl - impactBaseline.prevNpvBrl;
        const deltaRiskPp = Number(
          (monteCarlo.simulatedLossFrequencyPct - impactBaseline.prevLossPct).toFixed(1)
        );
        const removedSpecies = Object.entries(impactBaseline.prevWeights)
          .filter(([id, w]) => w > 0.01 && (simulation.weights[id] ?? 0) <= 0.01)
          .map(([id]) => speciesById[id]?.popularName ?? id);
        const boostedSpecies = Object.entries(simulation.weights)
          .filter(([id, w]) => w - (impactBaseline.prevWeights[id] ?? 0) >= 0.03)
          .map(([id, w]) => `${speciesById[id]?.popularName ?? id} (${Math.round(w * 100)}%)`);

        return (
          <div className="rounded-lg border-2 border-[#123B30] bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#123B30]">
                <GitCompareArrows className="h-4 w-4 text-[#B66B42] shrink-0" />
                <span>Impacto Recalculado ao Vivo — {impactBaseline.triggerLabel}</span>
              </div>
              {onDismissImpactBaseline && (
                <button
                  type="button"
                  onClick={onDismissImpactBaseline}
                  className="rounded p-1 text-[#5A635F] hover:bg-[#F5F3EB] hover:text-[#123B30]"
                  aria-label="Fechar comparativo"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3">
                <span className="block text-[11px] text-[#5A635F]">VPL do Portfólio (Antes → Agora)</span>
                <div className="mt-0.5 font-mono-tabular font-semibold text-[#242E2B]">
                  {formatBrl(impactBaseline.prevNpvBrl)} →{' '}
                  <span className={financial.npvBrl >= 0 ? 'text-[#123B30]' : 'text-[#B66B42]'}>
                    {formatBrl(financial.npvBrl)}
                  </span>
                </div>
                <span
                  className={`inline-block mt-1 font-mono-tabular text-[11px] font-semibold ${
                    deltaNpv >= 0 ? 'text-[#123B30]' : 'text-[#B66B42]'
                  }`}
                >
                  Δ {deltaNpv >= 0 ? '+' : ''}
                  {formatBrl(deltaNpv)}
                </span>
              </div>

              <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3">
                <span className="block text-[11px] text-[#5A635F]">Frequência de Prejuízo (Antes → Agora)</span>
                <div className="mt-0.5 font-mono-tabular font-semibold text-[#242E2B]">
                  {formatPct(impactBaseline.prevLossPct, 1)} →{' '}
                  <span className={monteCarlo.simulatedLossFrequencyPct >= 30 ? 'text-[#B66B42]' : 'text-[#123B30]'}>
                    {formatPct(monteCarlo.simulatedLossFrequencyPct, 1)}
                  </span>
                </div>
                <span
                  className={`inline-block mt-1 font-mono-tabular text-[11px] font-semibold ${
                    deltaRiskPp <= 0 ? 'text-[#123B30]' : 'text-[#B66B42]'
                  }`}
                >
                  Δ {deltaRiskPp > 0 ? '+' : ''}
                  {deltaRiskPp} p.p. no risco
                </span>
              </div>

              <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3 space-y-1">
                <span className="block text-[11px] text-[#5A635F]">Rebalanceamento Biológico & Markowitz</span>
                {removedSpecies.length > 0 ? (
                  <p className="text-[11px] text-[#B66B42]">
                    <strong>Bloqueadas/Saíram:</strong> {removedSpecies.join(', ')}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#456B4F]">Mesmas espécies mantidas com pesos ajustados.</p>
                )}
                {boostedSpecies.length > 0 && (
                  <p className="text-[11px] text-[#123B30]">
                    <strong>Ampliadas:</strong> {boostedSpecies.join(', ')}
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Crisis Alert Banner when active */}
      {isCrisis && (
        <div className="flex flex-col gap-2 rounded-lg border border-[#B66B42] bg-[#FAF1EC] p-4 text-sm text-[#783B1B] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B66B42]" />
            <div>
              <p className="font-semibold">
                Modo Crise Climática Ativo (+2,5 °C, -25% chuva, seca prolongada, choque de custos/preços)
              </p>
              <p className="text-xs mt-0.5">
                Todas as curvas de produtividade, mortalidade, covariância, composição do portfólio e frequências de prejuízo foram recalculadas ao vivo. Este é um cenário hipotético de estresse sem probabilidade calibrada.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('simulador')}
            className="shrink-0 rounded bg-[#B66B42] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9D5935]"
          >
            Inspecionar no Simulador
          </button>
        </div>
      )}

      {/* Priority KPI Strip — Distinct for Simplified (Producer/Executive) vs Specialist (Audit/Quant) */}
      {!specialistMode ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="nativa-panel p-4 space-y-1">
            <span className="text-xs font-medium text-[#5A635F]">1. Quanto investir para plantar</span>
            <div
              className={`font-mono-tabular text-xl font-semibold ${
                financial.budgetExceededBrl > 0 ? 'text-[#B66B42]' : 'text-[#123B30]'
              }`}
            >
              {formatBrl(financial.initialInvestmentBrl)}
            </div>
            <p className="text-xs text-[#5A635F]">
              {financial.budgetExceededBrl > 0
                ? `Faltam ${formatBrl(financial.budgetExceededBrl)} frente ao orçamento atual`
                : `Cabe no orçamento disponível (${formatBrl(property.availableCapitalBrl)}) para ${formatNumber(simulation.effectiveAreaHa, 1)} ha`}
            </p>
          </div>

          <div className="nativa-panel p-4 space-y-1">
            <span className="text-xs font-medium text-[#5A635F]">2. Ganho líquido estimado ({simulationConfig.horizonYears} anos)</span>
            <div
              className={`font-mono-tabular text-xl font-semibold ${
                financial.npvBrl > 0 ? 'text-[#123B30]' : 'text-[#B66B42]'
              }`}
            >
              {formatBrl(financial.npvBrl)}
            </div>
            <p className="text-xs text-[#5A635F]">
              {financial.npvBrl > 0
                ? 'Resultado positivo já descontando custos de plantio, manutenção e frete até SP'
                : 'Atenção: nas condições atuais o retorno não paga todo o investimento'}
            </p>
          </div>

          <div className="nativa-panel p-4 space-y-1">
            <span className="text-xs font-medium text-[#5A635F]">3. Nível de segurança do plantio</span>
            <div
              className={`text-xl font-semibold ${
                monteCarlo.simulatedLossFrequencyPct < 15
                  ? 'text-[#123B30]'
                  : monteCarlo.simulatedLossFrequencyPct < 35
                  ? 'text-[#8A6218]'
                  : 'text-[#B66B42]'
              }`}
            >
              {monteCarlo.simulatedLossFrequencyPct < 15
                ? 'Risco Baixo'
                : monteCarlo.simulatedLossFrequencyPct < 35
                ? 'Risco Moderado'
                : 'Risco Elevado'}
            </div>
            <p className="text-xs text-[#5A635F]">
              Em {formatNumber(100 - monteCarlo.simulatedLossFrequencyPct, 0)}% dos cenários de clima e preço testados o projeto fecha no azul
            </p>
          </div>

          <div className="nativa-panel p-4 space-y-1">
            <span className="text-xs font-medium text-[#5A635F]">4. Quando começa a gerar renda</span>
            <div className="font-mono-tabular text-xl font-semibold text-[#123B30]">
              {financial.firstRevenueYear ? `${financial.firstRevenueYear}º ano` : 'Ciclo longo'}
            </div>
            <p className="text-xs text-[#5A635F]">
              {financial.simplePaybackYears
                ? `Investimento se paga por completo por volta do ${financial.simplePaybackYears}º ano`
                : 'Retorno concentrado no longo prazo'}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <KpiCard
              label="Área Analisada"
              value={`${formatNumber(simulation.effectiveAreaHa, 1)} ha`}
              sub={`Total imóvel: ${formatNumber(property.totalAreaHa, 0)} ha`}
              provenance="usuario"
            />
            <KpiCard
              label="Investimento Inicial"
              value={formatBrl(financial.initialInvestmentBrl)}
              sub={
                financial.budgetExceededBrl > 0
                  ? `Excede capital em ${formatBrl(financial.budgetExceededBrl)}`
                  : `Capital disp.: ${formatBrl(property.availableCapitalBrl)}`
              }
              alert={financial.budgetExceededBrl > 0}
              provenance="modelo"
            />
            <KpiCard
              label="VPL Esperado"
              value={formatBrl(financial.npvBrl)}
              sub={`TIR: ${financial.irrPct !== null ? `${formatNumber(financial.irrPct, 1)}% a.a.` : 'N/A'} · ${simulationConfig.horizonYears} anos`}
              alert={financial.npvBrl <= 0}
              positive={financial.npvBrl > 0}
              provenance="modelo"
            />
            <KpiCard
              label="Risco de Prejuízo (Sim.)"
              value={formatPct(monteCarlo.simulatedLossFrequencyPct, 1)}
              sub={`${monteCarlo.runs.toLocaleString('pt-BR')} cenários · P50 ${formatBrl(monteCarlo.medianNpvBrl, true)}`}
              alert={monteCarlo.simulatedLossFrequencyPct >= 30}
              provenance="modelo"
            />
            <KpiCard
              label="1ª Receita / Giro"
              value={financial.firstRevenueYear ? `Ano ${financial.firstRevenueYear}` : '—'}
              sub={`Giro máx.: ${formatBrl(financial.workingCapitalNeededBrl, true)}`}
              provenance="modelo"
            />
            <KpiCard
              label="Confiabilidade Evidências"
              value={`${simulation.evidenceConfidenceIndex}/100`}
              sub={`Resiliência clim.: ${simulation.climateResilienceScore}/100`}
              provenance="literatura"
            />
          </div>

          {/* Specialist Quantitative Telemetry Bar */}
          <div className="rounded-lg border border-[#123B30]/25 bg-[#123B30]/[0.04] px-4 py-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-mono-tabular">
            <div>
              <span className="block font-sans text-[10px] uppercase tracking-wider text-[#5A635F]">VaR 95% (P5)</span>
              <strong className={monteCarlo.var95Brl < 0 ? 'text-[#B66B42]' : 'text-[#123B30]'}>
                {formatBrl(monteCarlo.var95Brl)}
              </strong>
            </div>
            <div>
              <span className="block font-sans text-[10px] uppercase tracking-wider text-[#5A635F]">CVaR 95% (Cauda)</span>
              <strong className={monteCarlo.cvar95Brl < 0 ? 'text-[#B66B42]' : 'text-[#123B30]'}>
                {formatBrl(monteCarlo.cvar95Brl)}
              </strong>
            </div>
            <div>
              <span className="block font-sans text-[10px] uppercase tracking-wider text-[#5A635F]">Taxa Desconto Real</span>
              <strong className="text-[#123B30]">{formatNumber(simulationConfig.discountRateReal * 100, 1)}% a.a.</strong>
            </div>
            <div>
              <span className="block font-sans text-[10px] uppercase tracking-wider text-[#5A635F]">Preço Equilíbrio</span>
              <strong className="text-[#242E2B]">R$ {formatNumber(financial.minCommercialPricePerKgBrl, 2)}/kg</strong>
            </div>
            <div>
              <span className="block font-sans text-[10px] uppercase tracking-wider text-[#5A635F]">Aversão Risco (λ)</span>
              <strong className="text-[#123B30]">λ = {simulationConfig.riskAversionLambda.toFixed(2)}</strong>
            </div>
            <div>
              <span className="block font-sans text-[10px] uppercase tracking-wider text-[#5A635F]">PRNG Mulberry32</span>
              <strong className="text-[#242E2B]">Seed #{simulationConfig.seed}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Main Executive Recommendation Panel */}
      <div
        className={`nativa-panel p-4 border-l-4 ${
          financial.viable ? 'border-l-[#123B30]' : 'border-l-[#B66B42]'
        }`}
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#456B4F]">
              {financial.viable ? (
                <CheckCircle2 className="h-4 w-4 text-[#123B30]" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-[#B66B42]" />
              )}
              Síntese Decisória do Portfólio
            </div>
            <p className="text-sm leading-relaxed text-[#242E2B]">{simulation.recommendationSummary}</p>
          </div>
          <div className="flex flex-wrap shrink-0 gap-2">
            <button
              type="button"
              onClick={() => onNavigate('simulador')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md bg-[#123B30] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D2B23]"
            >
              Otimizar Portfólio <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('relatorio')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md border border-[#123B30] bg-white px-3.5 py-2 text-xs font-semibold text-[#123B30] hover:bg-[#F5F3EB]"
            >
              Gerar Relatório PDF
            </button>
          </div>
        </div>
      </div>

      {/* Two Core Visuals: Species Allocation + Cumulative Cash Flow */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="nativa-panel p-4 sm:p-5 lg:col-span-5 min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#123B30]">Espécies Recomendadas (% da Área)</h2>
              <p className="text-xs text-[#5A635F]">
                Diversidade funcional: {simulation.functionalDiversityScore}/100 · Soma exata = {formatNumber(simulation.effectiveAreaHa, 1)} ha
              </p>
            </div>
            <Sprout className="h-4 w-4 shrink-0 text-[#456B4F]" />
          </div>

          {allocationData.length > 0 ? (
            <>
              <div className="h-[200px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={allocationData} layout="vertical" margin={{ left: 4, right: 16, top: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EAE8DF" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={96} tick={{ fontSize: 11, fill: '#242E2B' }} />
                    <Tooltip
                      formatter={(val: unknown, _name, item) => [
                        `${val}% (${item?.payload?.ha ?? 0} ha)`,
                        item?.payload?.scientific ?? 'Alocação',
                      ]}
                    />
                    <Bar dataKey="pct" radius={[0, 4, 4, 0]}>
                      {allocationData.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="divide-y divide-[#EFECE4] text-xs">
                {allocationData.map((row) => {
                  const el = simulation.eligibility.find((e) => e.speciesId === row.id);
                  return (
                    <div key={row.id} className="flex flex-wrap items-center justify-between gap-1.5 py-2">
                      <div className="min-w-0">
                        <span className="font-medium text-[#242E2B]">{row.name}</span>{' '}
                        {specialistMode && <span className="italic text-[#5A635F]">{row.scientific}</span>}
                      </div>
                      <div className="flex items-center gap-2 font-mono-tabular shrink-0">
                        <span>{row.ha} ha ({row.pct}%)</span>
                        {specialistMode && el && <EvidenceGradeBadge grade={el.evidenceGrade} />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="rounded border border-[#B66B42]/40 bg-[#FAF1EC] p-4 text-xs text-[#783B1B]">
              Nenhuma espécie elegível para compor o portfólio sob as condições ambientais atuais.
            </div>
          )}
        </div>

        <div className="nativa-panel p-4 sm:p-5 lg:col-span-7 min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#123B30]">
                {specialistMode
                  ? `Fluxo de Caixa Acumulado & VPL Descontado (${simulationConfig.useNominalValues ? 'Valores Nominais' : 'Valores Reais'})`
                  : 'Evolução do Dinheiro no Caixa ao Longo dos Anos'}
              </h2>
              <p className="text-xs text-[#5A635F]">
                {specialistMode ? (
                  <>
                    Payback simples: {financial.simplePaybackYears ? `${financial.simplePaybackYears} anos` : 'Fora do horizonte'} · Payback descontado:{' '}
                    {financial.discountedPaybackYears ? `${financial.discountedPaybackYears} anos` : 'Fora do horizonte'}
                  </>
                ) : (
                  <>
                    Mostra quando o saldo acumulado das colheitas supera o custo inicial investido no plantio.
                  </>
                )}
              </p>
            </div>
            <TrendingUp className="h-4 w-4 shrink-0 text-[#456B4F]" />
          </div>

          <div className="h-[240px] sm:h-[250px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={financial.cashFlows} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAE8DF" />
                <XAxis dataKey="year" tickFormatter={(v) => `A${v}`} tick={{ fontSize: 11 }} />
                <YAxis width={46} tickFormatter={(v) => `${Math.round(v / 1000)}k`} tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(v: unknown, name: string) => [
                    formatBrl(Number(v)),
                    name === 'cumulativeCashFlowBrl' ? 'Caixa Acumulado' : 'VPL Acumulado (Descontado)',
                  ]}
                  labelFormatter={(l) => `Ano ${l}`}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeCashFlowBrl"
                  stroke="#123B30"
                  fill="#DCE9DC"
                  fillOpacity={0.65}
                  strokeWidth={2}
                />
                {specialistMode && (
                  <Area
                    type="monotone"
                    dataKey="cumulativeDiscountedBrl"
                    stroke="#456B4F"
                    fill="none"
                    strokeDasharray="4 3"
                    strokeWidth={2}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {specialistMode && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 border-t border-[#EFECE4] pt-3 text-xs font-mono-tabular">
              <div>
                <span className="text-[#5A635F] block font-sans">VaR 95% (P5)</span>
                <strong className={monteCarlo.var95Brl < 0 ? 'text-[#B66B42]' : 'text-[#123B30]'}>
                  {formatBrl(monteCarlo.var95Brl)}
                </strong>
              </div>
              <div>
                <span className="text-[#5A635F] block font-sans">CVaR 95% (Cauda)</span>
                <strong className={monteCarlo.cvar95Brl < 0 ? 'text-[#B66B42]' : 'text-[#123B30]'}>
                  {formatBrl(monteCarlo.cvar95Brl)}
                </strong>
              </div>
              <div>
                <span className="text-[#5A635F] block font-sans">Preço Mín. Equilíbrio</span>
                <strong className="text-[#242E2B]">
                  R$ {formatNumber(financial.minCommercialPricePerKgBrl, 2)}/kg
                </strong>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Environmental Risks & Pending Diagnostics Strip */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="nativa-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#123B30]">Principais Riscos Ambientais e Climáticos</h3>
            <Flame className="h-4 w-4 text-[#B66B42]" />
          </div>
          <p className="text-xs leading-relaxed text-[#242E2B]">{climate.plainLanguageSummary}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
            <div className="rounded bg-[#FAF9F5] border border-[#EAE8DF] p-2.5">
              <span className="text-[11px] text-[#5A635F] block">Precipitação Média</span>
              <strong className="font-mono-tabular text-[#123B30]">{Math.round(climate.annualPrecipMeanMm)} mm/ano</strong>
            </div>
            <div className="rounded bg-[#FAF9F5] border border-[#EAE8DF] p-2.5">
              <span className="text-[11px] text-[#5A635F] block">Déficit Hídrico Anual</span>
              <strong className="font-mono-tabular text-[#B66B42]">{Math.round(climate.annualWaterDeficitMm)} mm</strong>
            </div>
            <div className="rounded bg-[#FAF9F5] border border-[#EAE8DF] p-2.5">
              <span className="text-[11px] text-[#5A635F] block">Anos c/ Seca Crítica</span>
              <strong className="font-mono-tabular text-[#242E2B]">
                {climate.yearsExceedingDryThreshold}/{climate.yearsAnalyzed} anos
              </strong>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('clima')}
            className="text-xs font-semibold text-[#123B30] hover:underline inline-flex items-center gap-1"
          >
            Abrir Inteligência Climática e Calendário <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="nativa-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#123B30]">
              {specialistMode ? 'Pendências de Diagnóstico & Governança' : 'Próximos Passos Recomendados'}
            </h3>
            {specialistMode && <ProvenancePill provenance={climate.apiLive ? 'observado' : 'demonstrativo'} compact />}
          </div>
          {specialistMode ? (
            soilPendings.length > 0 ? (
              <div className="rounded border border-[#D5AC62]/60 bg-[#FBF7EC] p-3 text-xs text-[#6B4E12]">
                <strong className="block mb-1">Parâmetros edáficos ausentes (laudo laboratorial pendente):</strong>
                <span>{soilPendings.join(', ')}.</span>
              </div>
            ) : (
              <div className="rounded border border-[#456B4F]/30 bg-[#DCE9DC]/40 p-3 text-xs text-[#123B30]">
                Caracterização edáfica básica preenchida. Validar recomendações de calagem/adubação com laudo agronômico.
              </div>
            )
          ) : (
            <div className="rounded border border-[#456B4F]/30 bg-[#FAF9F5] p-3 text-xs text-[#242E2B] space-y-1">
              <p>
                <strong>1. Revisar área e orçamento:</strong> confirme hectares e capital disponível no diagnóstico da propriedade.
              </p>
              <p>
                <strong>2. Conferir venda em São Paulo:</strong> veja compradores e simule frete coletivo com vizinhos para aumentar a margem.
              </p>
              {soilPendings.length > 0 && (
                <p className="text-[#6B4E12]">
                  <strong>3. Análise de solo:</strong> há {soilPendings.length} itens de laboratório ainda não preenchidos (recomendado antes do plantio).
                </p>
              )}
            </div>
          )}
          <div className="text-xs text-[#5A635F] space-y-1">
            <p>
              • <strong>Espécies descartadas p/ proteger seu plantio:</strong>{' '}
              {simulation.eligibility.filter((e) => !e.eligible && speciesById[e.speciesId]?.biome === property.biome).length}{' '}
              espécies incompatíveis com a água/clima atual foram filtradas automaticamente.
            </p>
            {!specialistMode && onToggleSpecialistMode && (
              <p>
                •{' '}
                <button
                  type="button"
                  onClick={onToggleSpecialistMode}
                  className="font-semibold text-[#123B30] underline hover:text-[#456B4F]"
                >
                  Ativar Modo Especialista
                </button>{' '}
                para inspecionar TIR, VaR/CVaR 95%, graus de evidência científica (A–D) e parâmetros de solo.
              </p>
            )}
          </div>
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('territorial')}
              className="text-xs font-semibold text-[#123B30] hover:underline inline-flex items-center gap-1"
            >
              Completar Diagnóstico <ArrowRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('mercado')}
              className="text-xs font-semibold text-[#456B4F] hover:underline inline-flex items-center gap-1"
            >
              Ver Compradores SP <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  alert,
  positive,
  provenance,
}: {
  label: string;
  value: string;
  sub: string;
  alert?: boolean;
  positive?: boolean;
  provenance: 'observado' | 'literatura' | 'modelo' | 'usuario' | 'hipotetico' | 'demonstrativo';
}) {
  return (
    <div className="nativa-panel p-3 sm:p-3.5 flex flex-col justify-between gap-1.5 min-w-0">
      <div className="flex items-start justify-between gap-1.5">
        <span className="text-[11px] font-medium text-[#5A635F] leading-tight">{label}</span>
        <ProvenancePill provenance={provenance} compact />
      </div>
      <div
        className={`font-mono-tabular text-base sm:text-lg font-semibold tracking-tight break-words ${
          alert ? 'text-[#B66B42]' : positive ? 'text-[#123B30]' : 'text-[#242E2B]'
        }`}
      >
        {value}
      </div>
      <div className="text-[11px] text-[#5A635F] leading-snug break-words">{sub}</div>
    </div>
  );
}
