'use client';

import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  OptimizationObjective,
  PortfolioSimulationResult,
  PropertyProfile,
  SimulationConfig,
  SpeciesRecord,
} from '@/types/nativa';
import { formatBrl, formatNumber, formatPct } from '@/lib/format';
import { EvidenceGradeBadge, MethodologyAccordion, ProvenancePill } from '@/components/ProvenanceBadge';
import {
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';

interface PortfolioSimulatorModuleProps {
  property: PropertyProfile;
  config: SimulationConfig;
  simulation: PortfolioSimulationResult;
  speciesById: Record<string, SpeciesRecord>;
  specialistMode: boolean;
  onEnableSpecialistMode?: () => void;
  onChangeConfig: (next: SimulationConfig) => void;
  onTriggerClimateCrisis: () => void;
  onResetReferenceScenario: () => void;
  onSaveSnapshot: (label: string) => void;
}

const OBJECTIVES: { id: OptimizationObjective; label: string; desc: string }[] = [
  { id: 'equilibrio', label: 'Equilíbrio (Markowitz + Ecologia)', desc: 'E[VPL] - λ·σ(VPL) + diversidade/resiliência' },
  { id: 'max_retorno', label: 'Máximo Retorno Financeiro', desc: 'Prioriza VPL esperado' },
  { id: 'min_risco', label: 'Mínimo Risco Financeiro', desc: 'Minimiza variância xᵀΣx' },
  { id: 'min_prejuizo', label: 'Mínimo Risco de Prejuízo', desc: 'Reduz probabilidade simulada de VPL < 0' },
  { id: 'max_diversidade', label: 'Máxima Diversidade Funcional', desc: 'Equilibra estratos e índice de Shannon' },
  { id: 'max_resiliencia', label: 'Máxima Resiliência Climática', desc: 'Prioriza tolerância a seca/calor/fogo' },
  { id: 'antecipar_receita', label: 'Antecipar Primeira Receita', desc: 'Reduz tempo até fluxo de caixa positivo' },
  { id: 'min_capital', label: 'Mínimo Capital Necessário', desc: 'Minimiza CAPEX de implantação' },
];

export default function PortfolioSimulatorModule({
  property,
  config,
  simulation,
  speciesById,
  specialistMode,
  onEnableSpecialistMode,
  onChangeConfig,
  onTriggerClimateCrisis,
  onResetReferenceScenario,
  onSaveSnapshot,
}: PortfolioSimulatorModuleProps) {
  const [showParamOverrides, setShowParamOverrides] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState('');

  const { financial, monteCarlo, covarianceMatrix, frontier } = simulation;

  function updateConfig<K extends keyof SimulationConfig>(key: K, val: SimulationConfig[K]) {
    onChangeConfig({ ...config, [key]: val, manualWeights: key === 'manualWeights' ? (val as Record<string, number> | null) : null });
  }

  function selectFrontierPoint(weights: Record<string, number>) {
    onChangeConfig({ ...config, manualWeights: weights });
  }

  const frontierOther = frontier.filter((p) => !p.isSelected);
  const frontierSelected = frontier.filter((p) => p.isSelected);

  const tornadoChartData = monteCarlo.tornado.map((t) => ({
    variable: t.variable,
    lowDelta: t.lowNpvBrl - financial.npvBrl,
    highDelta: t.highNpvBrl - financial.npvBrl,
    lowAbs: t.lowNpvBrl,
    highAbs: t.highNpvBrl,
  }));

  return (
    <div className="space-y-6">
      {/* Header + Crisis Button */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#456B4F]">
            Módulo 5 — Núcleo da Plataforma
          </span>
          <h1 className="font-serif-editorial text-xl sm:text-2xl font-semibold text-[#123B30]">
            {specialistMode
              ? 'Simulador de Portfólios Florestais (Markowitz + Monte Carlo)'
              : 'Planejador Prático da Combinação de Árvores'}
          </h1>
          <p className="text-xs text-[#5A635F]">
            {specialistMode
              ? `Otimização multiobjetivo com matriz de covariância climática Σ, fronteira eficiente e ${config.monteCarloRuns.toLocaleString('pt-BR')} trajetórias estocásticas reproduzíveis (semente ${config.seed}).`
              : 'Escolha seu objetivo principal e veja quanto plantar de cada espécie para equilibrar custo, renda e proteção contra secas.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
          {!config.climateScenario.isCrisis ? (
            <button
              type="button"
              onClick={onTriggerClimateCrisis}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#B66B42] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9D5935]"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Simular uma crise climática
            </button>
          ) : (
            <button
              type="button"
              onClick={onResetReferenceScenario}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#123B30] bg-[#DCE9DC] px-3.5 py-2 text-xs font-semibold text-[#123B30]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Sair da Crise Climática
            </button>
          )}
          {specialistMode && (
            <div className="flex items-center gap-1.5">
              <input
                value={snapshotLabel}
                onChange={(e) => setSnapshotLabel(e.target.value)}
                placeholder="Nome da versão..."
                className="nativa-input flex-1 sm:w-40 text-xs py-1.5"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveSnapshot(snapshotLabel.trim() || `Cenário ${new Date().toLocaleTimeString('pt-BR')}`);
                  setSnapshotLabel('');
                }}
                className="shrink-0 rounded-md border border-[#123B30] bg-white px-3 py-2 sm:py-1.5 text-xs font-semibold text-[#123B30] hover:bg-[#F5F3EB]"
              >
                Salvar Versão
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Control Panel — Simplified (3 intuitive decisions) vs Specialist (Full 8-parameter Markowitz & Overrides) */}
      {!specialistMode ? (
        <div className="nativa-panel p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-[#123B30] mb-1.5">
                1. Como deseja plantar na área?
              </label>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={() => updateConfig('mode', 'territorial')}
                  className={`rounded-md px-3 py-2 text-left font-medium border ${
                    config.mode === 'territorial'
                      ? 'border-[#123B30] bg-[#123B30] text-white'
                      : 'border-[#CFCBC0] bg-white text-[#242E2B]'
                  }`}
                >
                  Talhões separados por espécie
                </button>
                <button
                  type="button"
                  onClick={() => updateConfig('mode', 'saf_consorciado')}
                  className={`rounded-md px-3 py-2 text-left font-medium border ${
                    config.mode === 'saf_consorciado'
                      ? 'border-[#123B30] bg-[#123B30] text-white'
                      : 'border-[#CFCBC0] bg-white text-[#242E2B]'
                  }`}
                >
                  Agrofloresta (SAF consorciado)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#123B30] mb-1.5">
                2. O que é mais importante para você?
              </label>
              <select
                className="nativa-input"
                value={config.objective}
                onChange={(e) => updateConfig('objective', e.target.value as OptimizationObjective)}
              >
                <option value="equilibrio">Equilibrar renda e segurança</option>
                <option value="max_retorno">Buscar o maior lucro total</option>
                <option value="min_prejuizo">Ter o menor risco de prejuízo</option>
                <option value="antecipar_receita">Começar a receber mais cedo</option>
                <option value="min_capital">Gastar menos para implantar</option>
                <option value="max_resiliencia">Maior resistência a secas e calor</option>
                <option value="max_diversidade">Maior variedade de árvores</option>
                <option value="min_risco">Menor oscilação de receita</option>
              </select>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="flex justify-between text-[11px] font-semibold text-[#123B30] mb-1">
                  <span>3. Tempo de planejamento</span>
                  <span className="font-mono-tabular">{config.horizonYears} anos</span>
                </label>
                <input
                  type="range"
                  min={8}
                  max={30}
                  step={1}
                  value={config.horizonYears}
                  onChange={(e) => updateConfig('horizonYears', Number(e.target.value))}
                  className="w-full accent-[#123B30]"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-xs text-[#242E2B]">
                <input
                  type="checkbox"
                  checked={config.includeProcessingValueAdd}
                  onChange={(e) => updateConfig('includeProcessingValueAdd', e.target.checked)}
                />
                Considerar venda beneficiada (polpa/óleo/amêndoa)
              </label>
            </div>
          </div>
        </div>
      ) : (
      <div className="nativa-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE8DF] pb-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#123B30]">
            <SlidersHorizontal className="h-4 w-4 text-[#456B4F]" />
            Parâmetros de Otimização e Restrições
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#5A635F]">Modo de arranjo:</span>
            <button
              type="button"
              onClick={() => updateConfig('mode', 'territorial')}
              className={`rounded px-2.5 py-1 font-medium ${
                config.mode === 'territorial' ? 'bg-[#123B30] text-white' : 'border border-[#CFCBC0] bg-white text-[#242E2B]'
              }`}
            >
              Modo 1: Distribuição Territorial
            </button>
            <button
              type="button"
              onClick={() => updateConfig('mode', 'saf_consorciado')}
              className={`rounded px-2.5 py-1 font-medium ${
                config.mode === 'saf_consorciado' ? 'bg-[#123B30] text-white' : 'border border-[#CFCBC0] bg-white text-[#242E2B]'
              }`}
            >
              Modo 2: SAF Consorciado (c/ fator estrato/sombra)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Objetivo de Otimização</label>
            <select
              className="nativa-input"
              value={config.objective}
              onChange={(e) => updateConfig('objective', e.target.value as OptimizationObjective)}
            >
              {OBJECTIVES.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="flex justify-between text-[11px] font-medium text-[#5A635F] mb-1">
              <span>Aversão ao Risco (λ Markowitz)</span>
              <span className="font-mono-tabular font-semibold text-[#123B30]">{config.riskAversionLambda.toFixed(2)}</span>
            </label>
            <input
              type="range"
              min={0}
              max={2.5}
              step={0.15}
              value={config.riskAversionLambda}
              onChange={(e) => updateConfig('riskAversionLambda', Number(e.target.value))}
              className="w-full accent-[#123B30]"
            />
            <div className="flex justify-between text-[10px] text-[#5A635F]">
              <span>Agressivo (0)</span>
              <span>Conservador (2,5)</span>
            </div>
          </div>

          <div>
            <label className="flex justify-between text-[11px] font-medium text-[#5A635F] mb-1">
              <span>Horizonte de Análise</span>
              <span className="font-mono-tabular font-semibold text-[#123B30]">{config.horizonYears} anos</span>
            </label>
            <input
              type="range"
              min={8}
              max={30}
              step={1}
              value={config.horizonYears}
              onChange={(e) => updateConfig('horizonYears', Number(e.target.value))}
              className="w-full accent-[#123B30]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Trajetórias Monte Carlo</label>
            <select
              className="nativa-input font-mono-tabular"
              value={config.monteCarloRuns}
              onChange={(e) => updateConfig('monteCarloRuns', Number(e.target.value) as 1000 | 5000 | 10000)}
            >
              <option value={1000}>1.000 trajetórias (rápido)</option>
              <option value={5000}>5.000 trajetórias (alta precisão)</option>
              <option value={10000}>10.000 trajetórias (institucional)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Diversidade Mínima (espécies)</label>
            <input
              type="number"
              min={1}
              max={5}
              className="nativa-input font-mono-tabular"
              value={config.minSpeciesCount}
              onChange={(e) => updateConfig('minSpeciesCount', Math.max(1, Math.min(5, Number(e.target.value))))}
            />
          </div>

          <div>
            <label className="flex justify-between text-[11px] font-medium text-[#5A635F] mb-1">
              <span>Teto por Espécie</span>
              <span className="font-mono-tabular font-semibold">{Math.round(config.maxSpeciesShare * 100)}%</span>
            </label>
            <input
              type="range"
              min={0.25}
              max={1.0}
              step={0.05}
              value={config.maxSpeciesShare}
              onChange={(e) => updateConfig('maxSpeciesShare', Number(e.target.value))}
              className="w-full accent-[#123B30]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Taxa de Desconto Real (% a.a.)</label>
            <input
              type="number"
              step="0.5"
              min={1}
              max={25}
              className="nativa-input font-mono-tabular"
              value={Number((config.discountRateReal * 100).toFixed(1))}
              onChange={(e) => updateConfig('discountRateReal', Math.max(0.01, Number(e.target.value) / 100))}
            />
          </div>

          <div className="flex flex-col justify-center gap-1.5 pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={config.includeProcessingValueAdd}
                onChange={(e) => updateConfig('includeProcessingValueAdd', e.target.checked)}
              />
              Incluir agregação de beneficiamento (SP)
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={config.useNominalValues}
                onChange={(e) => updateConfig('useNominalValues', e.target.checked)}
              />
              Fluxo nominal (inflação {(config.inflationRate * 100).toFixed(1)}% a.a.)
            </label>
          </div>
        </div>

        {/* Custom Overrides Drawer (for testing sensitivity & edge cases) */}
        <div className="border-t border-[#EAE8DF] pt-3">
          <button
            type="button"
            onClick={() => setShowParamOverrides((s) => !s)}
            className="text-xs font-semibold text-[#123B30] hover:underline"
          >
            {showParamOverrides
              ? 'Ocultar ajustes manuais de preço, produtividade e sobrevivência'
              : 'Ajustar preços, produtividade ou sobrevivência manualmente por espécie (testes de sensibilidade)'}
          </button>

          {showParamOverrides && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#DFDDD3] text-left text-[11px] text-[#5A635F]">
                    <th className="py-1.5 pr-3">Espécie (Bioma)</th>
                    <th className="py-1.5 pr-3">Preço Produtor (R$/kg)</th>
                    <th className="py-1.5 pr-3">Produtividade (kg/ha/ano)</th>
                    <th className="py-1.5 pr-3">Sobrevivência Mudas (0–1)</th>
                    <th className="py-1.5">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4]">
                  {simulation.eligibility
                    .filter((e) => speciesById[e.speciesId]?.biome === property.biome)
                    .map((el) => {
                      const sp = speciesById[el.speciesId];
                      return (
                        <tr key={sp.id}>
                          <td className="py-1.5 pr-3 font-medium text-[#123B30]">{sp.popularName}</td>
                          <td className="py-1.5 pr-3">
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              className="nativa-input w-28 font-mono-tabular py-1"
                              value={config.customPriceOverrides[sp.id] ?? sp.economics.farmgatePricePerKgBrl.value}
                              onChange={(e) =>
                                onChangeConfig({
                                  ...config,
                                  customPriceOverrides: { ...config.customPriceOverrides, [sp.id]: Number(e.target.value) },
                                })
                              }
                            />
                          </td>
                          <td className="py-1.5 pr-3">
                            <input
                              type="number"
                              step="100"
                              min={0}
                              className="nativa-input w-28 font-mono-tabular py-1"
                              value={config.customYieldOverrides[sp.id] ?? sp.production.yieldPerHaKg.value}
                              onChange={(e) =>
                                onChangeConfig({
                                  ...config,
                                  customYieldOverrides: { ...config.customYieldOverrides, [sp.id]: Number(e.target.value) },
                                })
                              }
                            />
                          </td>
                          <td className="py-1.5 pr-3">
                            <input
                              type="number"
                              step="0.05"
                              min={0}
                              max={0.99}
                              className="nativa-input w-24 font-mono-tabular py-1"
                              value={config.customSurvivalOverrides[sp.id] ?? sp.growth.baselineSurvivalRate.value}
                              onChange={(e) =>
                                onChangeConfig({
                                  ...config,
                                  customSurvivalOverrides: {
                                    ...config.customSurvivalOverrides,
                                    [sp.id]: Number(e.target.value),
                                  },
                                })
                              }
                            />
                          </td>
                          <td className="py-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const nextP = { ...config.customPriceOverrides };
                                const nextY = { ...config.customYieldOverrides };
                                const nextS = { ...config.customSurvivalOverrides };
                                delete nextP[sp.id];
                                delete nextY[sp.id];
                                delete nextS[sp.id];
                                onChangeConfig({
                                  ...config,
                                  customPriceOverrides: nextP,
                                  customYieldOverrides: nextY,
                                  customSurvivalOverrides: nextS,
                                });
                              }}
                              className="text-[11px] text-[#5A635F] hover:text-[#123B30] underline"
                            >
                              Restaurar padrão
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Infeasibility / Unviable Automatic Alternatives Panel */}
      {(!simulation.feasible || !financial.viable) && (
        <div className="nativa-panel border-l-4 border-l-[#B66B42] p-5 space-y-4">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="h-5 w-5 text-[#B66B42] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-[#783B1B]">
                Alerta de Inviabilidade ou Restrição de Capital — Análise Automática de Alternativas
              </h2>
              <p className="text-xs text-[#5A4438] mt-0.5">
                {simulation.infeasibilityReason ?? simulation.recommendationSummary}
              </p>
            </div>
          </div>

          {simulation.alternativesIfUnviable.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#DFDDD3] text-left text-[11px] text-[#5A635F]">
                    <th className="py-2 pr-3">Estratégia Testada</th>
                    <th className="py-2 pr-3">Mudança Necessária</th>
                    <th className="py-2 pr-3 text-right">CAPEX Inicial</th>
                    <th className="py-2 pr-3 text-right">VPL Projetado</th>
                    <th className="py-2 text-right">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4]">
                  {simulation.alternativesIfUnviable.map((alt) => (
                    <tr key={alt.strategy}>
                      <td className="py-2 pr-3 font-medium text-[#242E2B]">
                        {alt.strategy}
                        <span className="block text-[11px] font-normal text-[#5A635F]">{alt.description}</span>
                      </td>
                      <td className="py-2 pr-3 text-[#456B4F]">{alt.requiredChange}</td>
                      <td className="py-2 pr-3 text-right font-mono-tabular">{formatBrl(alt.projectedCapexBrl)}</td>
                      <td
                        className={`py-2 pr-3 text-right font-mono-tabular font-semibold ${
                          alt.projectedNpvBrl > 0 ? 'text-[#123B30]' : 'text-[#B66B42]'
                        }`}
                      >
                        {formatBrl(alt.projectedNpvBrl)}
                      </td>
                      <td className="py-2 text-right">
                        {alt.resolvesViability ? (
                          <span className="inline-flex items-center gap-1 rounded bg-[#DCE9DC] px-2 py-0.5 text-[10px] font-semibold text-[#123B30]">
                            <CheckCircle2 className="h-3 w-3" /> Viabiliza
                          </span>
                        ) : (
                          <span className="rounded bg-[#FAF1EC] px-2 py-0.5 text-[10px] font-medium text-[#B66B42]">
                            Insuficiente isoladamente
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Simplified Producer Summary vs Full Quantitative Suite (Frontier, Monte Carlo, Tornado, Cholesky, Stress) */}
      {!specialistMode ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Simple Species Planting Plan */}
            <div className="nativa-panel p-4 sm:p-5 lg:col-span-6 space-y-3">
              <h2 className="text-sm font-semibold text-[#123B30]">
                Quanto Plantar de Cada Espécie ({formatNumber(simulation.effectiveAreaHa, 1)} ha)
              </h2>
              <div className="space-y-3 text-xs">
                {Object.entries(simulation.weights)
                  .sort((a, b) => b[1] - a[1])
                  .map(([spId, weight]) => {
                    const sp = speciesById[spId];
                    const ha = simulation.areaBySpeciesHa[spId] ?? 0;
                    const pct = Math.round(weight * 100);
                    const mudas = Math.round(
                      ha *
                        (sp?.production.plantingDensityPerHa.value ?? 200) *
                        (config.mode === 'saf_consorciado' ? sp?.economics.safShadeCompatibilityFactor ?? 0.7 : 1)
                    );
                    return (
                      <div key={spId} className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-3 space-y-1.5">
                        <div className="flex items-center justify-between font-semibold text-[#123B30]">
                          <span>{sp?.popularName ?? spId}</span>
                          <span className="font-mono-tabular">{ha} ha ({pct}%)</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#EAE8DF] overflow-hidden">
                          <div className="h-full rounded-full bg-[#123B30]" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex flex-wrap justify-between text-[11px] text-[#5A635F]">
                          <span>~{mudas.toLocaleString('pt-BR')} mudas estimadas</span>
                          <span>1ª colheita: {sp?.growth.firstProductionYear.value}º ano</span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Simple 3-Scenario Financial Band */}
            <div className="nativa-panel p-4 sm:p-5 lg:col-span-6 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-[#123B30]">
                  Faixa de Resultado Esperado (Testado contra Secas e Oscilação de Preços)
                </h2>
                <p className="text-xs text-[#5A635F]">
                  Em vez de prometer um único número fixo, mostramos como o plantio se comporta em anos ruins, normais e bons:
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-md border border-[#DFDDD3] bg-[#FAF9F5] p-3.5 space-y-1">
                  <span className="text-[11px] font-medium text-[#5A635F]">Cenário Cauteloso (Clima/Preço ruim)</span>
                  <div
                    className={`font-mono-tabular text-base font-semibold ${
                      monteCarlo.p10NpvBrl < 0 ? 'text-[#B66B42]' : 'text-[#123B30]'
                    }`}
                  >
                    {formatBrl(monteCarlo.p10NpvBrl)}
                  </div>
                </div>
                <div className="rounded-md border-2 border-[#123B30] bg-[#DCE9DC]/35 p-3.5 space-y-1">
                  <span className="text-[11px] font-semibold text-[#123B30]">Resultado Mais Provável</span>
                  <div className="font-mono-tabular text-base font-bold text-[#123B30]">
                    {formatBrl(monteCarlo.p50NpvBrl)}
                  </div>
                </div>
                <div className="rounded-md border border-[#DFDDD3] bg-[#FAF9F5] p-3.5 space-y-1">
                  <span className="text-[11px] font-medium text-[#5A635F]">Cenário Favorável (Clima/Preço bom)</span>
                  <div className="font-mono-tabular text-base font-semibold text-[#123B30]">
                    {formatBrl(monteCarlo.p90NpvBrl)}
                  </div>
                </div>
              </div>

              <div className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-3 text-xs text-[#242E2B] space-y-1">
                <p>
                  <strong>Investimento inicial:</strong> {formatBrl(financial.initialInvestmentBrl)} ·{' '}
                  <strong>Reserva recomendada p/ manutenção até a 1ª safra:</strong> {formatBrl(financial.workingCapitalNeededBrl)}
                </p>
                <p className="text-[#5A635F]">{simulation.recommendationSummary}</p>
              </div>
            </div>
          </div>

          {onEnableSpecialistMode && (
            <div className="rounded-lg border border-[#123B30]/25 bg-[#DCE9DC]/35 px-4 py-3 text-xs text-[#123B30] flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Modo Especialista disponível:</strong> desbloqueia Fronteira Eficiente de Markowitz, Histograma Monte Carlo (VaR/CVaR 95%), Sensibilidade Tornado, Matriz de Correlação Climática e 9 Testes de Estresse.
              </span>
              <button
                type="button"
                onClick={onEnableSpecialistMode}
                className="rounded-md bg-[#123B30] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D2B23]"
              >
                Abrir Gráficos & Matrizes Avançadas →
              </button>
            </div>
          )}
        </div>
      ) : (
      <>
      {/* Efficient Frontier + Monte Carlo Distribution */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="nativa-panel p-4 sm:p-5 min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#123B30]">Fronteira Eficiente de Portfólios (Risco × Retorno)</h2>
              <p className="text-xs text-[#5A635F]">
                Clique em qualquer ponto da fronteira para inspecionar sua composição. Eixo X = σ(VPL), Eixo Y = E[VPL].
              </p>
            </div>
            <Sparkles className="h-4 w-4 shrink-0 text-[#456B4F]" />
          </div>

          <div className="h-[240px] sm:h-[260px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ScatterChart margin={{ top: 12, right: 12, bottom: 8, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAE8DF" />
                <XAxis
                  type="number"
                  dataKey="stdNpvBrl"
                  name="Risco σ(VPL)"
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  width={48}
                  type="number"
                  dataKey="expectedNpvBrl"
                  name="VPL Esperado"
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                  tick={{ fontSize: 11 }}
                />
                <ReferenceLine y={0} stroke="#B66B42" strokeDasharray="3 3" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  formatter={(val: unknown, name: string) => [formatBrl(Number(val)), name]}
                />
                <Scatter
                  name="Fronteira Pareto"
                  data={frontierOther}
                  fill="#456B4F"
                  onClick={(pt) => {
                    if (pt?.weights) selectFrontierPoint(pt.weights);
                  }}
                />
                <Scatter name="Portfólio Selecionado" data={frontierSelected} fill="#B66B42" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          {config.manualWeights && (
            <button
              type="button"
              onClick={() => updateConfig('manualWeights', null)}
              className="text-xs font-semibold text-[#B66B42] hover:underline"
            >
              Voltar à seleção ótima automática do objetivo atual
            </button>
          )}
        </div>

        <div className="nativa-panel p-4 sm:p-5 min-w-0 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#123B30]">
                Distribuição Probabilística do VPL ({monteCarlo.runs.toLocaleString('pt-BR')} Simulações)
              </h2>
              <p className="text-xs text-[#5A635F]">
                Frequência simulada de prejuízo: <strong>{formatPct(monteCarlo.simulatedLossFrequencyPct)}</strong> · P50:{' '}
                <strong>{formatBrl(monteCarlo.p50NpvBrl)}</strong>
              </p>
            </div>
            <ProvenancePill provenance="modelo" compact />
          </div>

          <div className="h-[220px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={monteCarlo.histogram} margin={{ left: -12, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAE8DF" vertical={false} />
                <XAxis dataKey="binLabel" tick={{ fontSize: 10 }} />
                <YAxis width={42} unit="%" tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: unknown) => [`${val}% das trajetórias`, 'Frequência simulada']} />
                <Bar dataKey="pct" radius={[3, 3, 0, 0]}>
                  {monteCarlo.histogram.map((bin, idx) => (
                    <Cell key={idx} fill={bin.maxVal <= 0 ? '#B66B42' : '#123B30'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 border-t border-[#EFECE4] pt-2.5 text-center font-mono-tabular text-[11px]">
            <div className="rounded bg-[#FAF9F5] sm:bg-transparent p-1.5 sm:p-0">
              <span className="block font-sans text-[10px] text-[#5A635F]">P5 (VaR 95%)</span>
              <strong className={monteCarlo.p5NpvBrl < 0 ? 'text-[#B66B42]' : 'text-[#123B30]'}>
                {formatBrl(monteCarlo.p5NpvBrl, true)}
              </strong>
            </div>
            <div className="rounded bg-[#FAF9F5] sm:bg-transparent p-1.5 sm:p-0">
              <span className="block font-sans text-[10px] text-[#5A635F]">P10</span>
              <strong>{formatBrl(monteCarlo.p10NpvBrl, true)}</strong>
            </div>
            <div className="rounded bg-[#FAF9F5] sm:bg-transparent p-1.5 sm:p-0">
              <span className="block font-sans text-[10px] text-[#5A635F]">P50 (Mediana)</span>
              <strong className="text-[#123B30]">{formatBrl(monteCarlo.p50NpvBrl, true)}</strong>
            </div>
            <div className="rounded bg-[#FAF9F5] sm:bg-transparent p-1.5 sm:p-0">
              <span className="block font-sans text-[10px] text-[#5A635F]">P90</span>
              <strong>{formatBrl(monteCarlo.p90NpvBrl, true)}</strong>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded bg-[#FAF9F5] sm:bg-transparent p-1.5 sm:p-0">
              <span className="block font-sans text-[10px] text-[#5A635F]">CVaR 95%</span>
              <strong className="text-[#B66B42]">{formatBrl(monteCarlo.cvar95Brl, true)}</strong>
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-[#5A635F]">{monteCarlo.interpretation}</p>
        </div>
      </div>

      {/* Tornado Sensitivity + Correlation Matrix Heatmap */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="nativa-panel p-4 sm:p-5 lg:col-span-7 min-w-0 space-y-3">
          <h2 className="text-sm font-semibold text-[#123B30]">Análise de Sensibilidade Tornado (Impacto no VPL)</h2>
          <p className="text-xs text-[#5A635F]">
            Desvio no VPL a partir da variação isolada de cada parâmetro-chave (barras à esquerda: choque desfavorável; à direita: favorável).
          </p>
          <div className="h-[250px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={tornadoChartData} layout="vertical" margin={{ left: 4, right: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAE8DF" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => `${Math.round(v / 1000)}k`} tick={{ fontSize: 10.5 }} />
                <YAxis type="category" dataKey="variable" width={118} tick={{ fontSize: 10 }} />
                <ReferenceLine x={0} stroke="#242E2B" />
                <Tooltip formatter={(val: unknown) => [formatBrl(Number(val)), 'Variação no VPL']} />
                <Bar dataKey="lowDelta" name="Choque Desfavorável" fill="#B66B42" radius={[3, 0, 0, 3]} />
                <Bar dataKey="highDelta" name="Choque Favorável" fill="#123B30" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="nativa-panel p-4 sm:p-5 lg:col-span-5 min-w-0 space-y-3">
          <h2 className="text-sm font-semibold text-[#123B30]">Matriz de Correlação Climática & Biológica</h2>
          <p className="text-xs text-[#5A635F]">
            Preserva exposição compartilhada das espécies aos mesmos eventos climáticos (nunca assume independência).
          </p>
          {covarianceMatrix.labels.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[280px] text-center font-mono-tabular text-[11px] border-collapse">
              <thead>
                <tr>
                  <th className="p-1 text-left font-sans text-[#5A635F]" />
                  {covarianceMatrix.labels.map((lbl) => (
                    <th key={lbl} className="p-1 font-sans text-[10px] text-[#242E2B]">
                      {lbl.slice(0, 6)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {covarianceMatrix.correlations.map((row, i) => (
                  <tr key={covarianceMatrix.speciesIds[i]}>
                    <td className="p-1 text-left font-sans text-[10px] font-medium text-[#242E2B]">
                      {covarianceMatrix.labels[i]}
                    </td>
                    {row.map((val, j) => {
                      const bg =
                        i === j
                          ? 'bg-[#123B30] text-white'
                          : val >= 0.6
                          ? 'bg-[#B66B42]/30 text-[#242E2B]'
                          : val >= 0.45
                          ? 'bg-[#D5AC62]/30 text-[#242E2B]'
                          : 'bg-[#DCE9DC]/60 text-[#123B30]';
                      return (
                        <td key={j} className={`border border-white p-1.5 rounded ${bg}`}>
                          {val.toFixed(2)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          ) : (
            <p className="text-xs text-[#5A635F]">Sem matriz disponível.</p>
          )}
        </div>
      </div>

      {/* Species Eligibility & Discards Table */}
      <div className="nativa-panel p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#123B30]">
            Elegibilidade Fisiológica, Alocação Ótima e Espécies Descartadas
          </h2>
          <span className="md:hidden text-[11px] font-medium text-[#456B4F]">
            Deslize para detalhes →
          </span>
        </div>
        <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[760px] text-xs border-collapse">
          <thead>
            <tr className="border-b border-[#DFDDD3] text-left text-[11px] text-[#5A635F]">
              <th className="py-2 pr-3">Espécie</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3 text-right">Aptidão</th>
              <th className="py-2 pr-3 text-right">Alocação</th>
              <th className="py-2 pr-3 text-right">VPL/ha Est.</th>
              <th className="py-2 pr-3 text-right">Sobrev. Adj.</th>
              <th className="py-2 pr-3">Evidência</th>
              <th className="py-2">Justificativa Técnica / Alertas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE4]">
            {simulation.eligibility
              .filter((e) => speciesById[e.speciesId]?.biome === property.biome)
              .map((el) => {
                const w = simulation.weights[el.speciesId] ?? 0;
                const ha = simulation.areaBySpeciesHa[el.speciesId] ?? 0;
                return (
                  <tr key={el.speciesId} className={!el.eligible ? 'bg-[#FAF1EC]/50' : ''}>
                    <td className="py-2 pr-3">
                      <span className="font-semibold text-[#123B30]">{el.popularName}</span>
                      <span className="block italic text-[11px] text-[#5A635F]">{el.scientificName}</span>
                    </td>
                    <td className="py-2 pr-3">
                      {el.eligible ? (
                        <span className="rounded bg-[#DCE9DC] px-2 py-0.5 text-[10px] font-semibold text-[#123B30]">
                          Elegível
                        </span>
                      ) : (
                        <span className="rounded bg-[#B66B42] px-2 py-0.5 text-[10px] font-semibold text-white">
                          Descartada
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono-tabular">{el.suitabilityScore}/100</td>
                    <td className="py-2 pr-3 text-right font-mono-tabular font-semibold text-[#123B30]">
                      {w > 0 ? `${Math.round(w * 100)}% (${ha} ha)` : '0%'}
                    </td>
                    <td
                      className={`py-2 pr-3 text-right font-mono-tabular ${
                        el.expectedNpvPerHaBrl >= 0 ? 'text-[#123B30]' : 'text-[#B66B42]'
                      }`}
                    >
                      {formatBrl(el.expectedNpvPerHaBrl)}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono-tabular">{Math.round(el.adjustedSurvivalRate * 100)}%</td>
                    <td className="py-2 pr-3">
                      <EvidenceGradeBadge grade={el.evidenceGrade} />
                    </td>
                    <td className="py-2 text-[11px] text-[#5A635F] max-w-xs">
                      {el.reasons.length > 0
                        ? el.reasons.join(' ')
                        : el.warnings.length > 0
                        ? el.warnings[0]
                        : 'Compatível com o ambiente e restrições da propriedade.'}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
        </div>
      </div>

      {/* Stress Tests & Legal Land-Use Comparison */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="nativa-panel p-4 sm:p-5 min-w-0 space-y-3">
          <h2 className="text-sm font-semibold text-[#123B30]">Testes de Estresse Comparativos (9 Cenários)</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#DFDDD3] text-left text-[11px] text-[#5A635F]">
                <th className="py-1.5 pr-2">Cenário</th>
                <th className="py-1.5 pr-2 text-right">VPL</th>
                <th className="py-1.5 pr-2 text-right">Δ VPL</th>
                <th className="py-1.5 text-right">Risco Prejuízo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4]">
              {monteCarlo.stressTests.map((st) => (
                <tr key={st.id}>
                  <td className="py-1.5 pr-2 font-medium text-[#242E2B]">{st.label}</td>
                  <td
                    className={`py-1.5 pr-2 text-right font-mono-tabular font-semibold ${
                      st.npvBrl >= 0 ? 'text-[#123B30]' : 'text-[#B66B42]'
                    }`}
                  >
                    {formatBrl(st.npvBrl)}
                  </td>
                  <td className="py-1.5 pr-2 text-right font-mono-tabular text-[#5A635F]">
                    {st.deltaNpvBrl >= 0 ? '+' : ''}
                    {formatBrl(st.deltaNpvBrl, true)}
                  </td>
                  <td className="py-1.5 text-right font-mono-tabular">{formatPct(st.lossFrequencyPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>

        <div className="nativa-panel p-4 sm:p-5 min-w-0 space-y-3">
          <h2 className="text-sm font-semibold text-[#123B30]">
            Comparação Econômica & Legal de Alternativas de Uso do Solo
          </h2>
          <p className="text-xs text-[#5A635F]">
            Usos legalmente proibidos pela Lei nº 12.651/2012 (ex.: pastagem em APP/RL) são bloqueados na comparação financeira.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#DFDDD3] text-left text-[11px] text-[#5A635F]">
                <th className="py-1.5 pr-2">Sistema</th>
                <th className="py-1.5 pr-2">Legal</th>
                <th className="py-1.5 pr-2 text-right">CAPEX</th>
                <th className="py-1.5 text-right">VPL Est.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4]">
              {simulation.landUseComparison.map((row) => (
                <tr key={row.system} className={!row.legallyPermitted ? 'bg-[#FAF1EC]/50' : ''}>
                  <td className="py-2 pr-2">
                    <span className="font-medium text-[#242E2B] block">{row.system}</span>
                    <span className="text-[10px] text-[#5A635F]">{row.legalNote}</span>
                  </td>
                  <td className="py-2 pr-2">
                    {row.legallyPermitted ? (
                      <span className="rounded bg-[#DCE9DC] px-1.5 py-0.5 text-[10px] font-semibold text-[#123B30]">
                        Permitido
                      </span>
                    ) : (
                      <span className="rounded bg-[#B66B42] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Proibido
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-2 text-right font-mono-tabular">
                    {row.estimatedCapexBrl !== null ? formatBrl(row.estimatedCapexBrl) : 'Bloqueado'}
                  </td>
                  <td className="py-2 text-right font-mono-tabular font-semibold">
                    {row.estimatedNpvBrl !== null ? formatBrl(row.estimatedNpvBrl) : 'Bloqueado'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      </div>

      {/* Expandable Mathematical Methodology */}
      <MethodologyAccordion title="Metodologia Matemática: Otimização de Markowitz Adaptada, Finanças e Monte Carlo">
        <p className="font-mono-tabular">
          Função objetivo (Equilíbrio): max E[VPL(x)] - λ · √(xᵀ Σ x) + w_eco · (Diversidade + Resiliência), sujeito a Σ x_i = 1, 0 ≤ x_i ≤ x_max, CAPEX(x) ≤ Capital, |{'{i : x_i > 0}'}| ≥ k_min.
        </p>
        <p className="font-mono-tabular">
          VPL = -I₀ + Σ_(t=1..T) FC_t / (1 + r)^t · Consistência real/nominal via equação de Fisher: (1 + r_nom) = (1 + r_real)(1 + π).
        </p>
        <p>
          <strong>Método utilizado:</strong> {simulation.methodUsed}
        </p>
        <p>
          <strong>Limitações declaradas:</strong> {simulation.methodLimitations}
        </p>
        {specialistMode && (
          <p>
            <strong>Simulação Estocástica:</strong> Gerador determinístico Mulberry32 (semente {config.seed}), decomposição de Cholesky L·Lᵀ = R para choques biológicos correlacionados entre espécies, processo AR(1) (φ = 0,35) para persistência de secas interanuais e correlação negativa produtividade-preço por espécie. As {config.monteCarloRuns.toLocaleString('pt-BR')} trajetórias NÃO representam {config.monteCarloRuns.toLocaleString('pt-BR')} observações independentes de campo.
          </p>
        )}
      </MethodologyAccordion>
      </>
      )}
    </div>
  );
}
