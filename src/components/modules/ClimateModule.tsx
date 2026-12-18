'use client';

import React from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ClimateAnalysisResult, ClimateStressScenario } from '@/types/nativa';
import { PRESET_SCENARIOS } from '@/data/demoProjects';
import { MethodologyAccordion, ProvenancePill } from '@/components/ProvenanceBadge';
import { CloudRain, Flame, RefreshCw, Thermometer, Waves } from 'lucide-react';

interface ClimateModuleProps {
  climate: ClimateAnalysisResult;
  scenario: ClimateStressScenario;
  loadingLive: boolean;
  liveNotice: string | null;
  specialistMode: boolean;
  onEnableSpecialistMode?: () => void;
  onFetchLiveClimate: () => void;
  onChangeScenario: (next: ClimateStressScenario) => void;
}

export default function ClimateModule({
  climate,
  scenario,
  loadingLive,
  liveNotice,
  specialistMode,
  onEnableSpecialistMode,
  onFetchLiveClimate,
  onChangeScenario,
}: ClimateModuleProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#456B4F]">Módulo 3</span>
          <h1 className="font-serif-editorial text-xl sm:text-2xl font-semibold text-[#123B30]">
            {specialistMode
              ? 'Inteligência Climática, Balanço Hídrico e Riscos'
              : 'Clima da Região & Melhores Meses para Plantar e Colher'}
          </h1>
          <p className="text-xs text-[#5A635F]">
            {specialistMode
              ? `Séries históricas de ${climate.yearsAnalyzed} anos (${climate.periodStart}–${climate.periodEnd}), FAO-56 Penman-Monteith, SPI/SPEI, Mann-Kendall, Sen e cenários de estresse.`
              : `Baseado nos últimos ${climate.yearsAnalyzed} anos de chuva e temperatura da sua região para planejar o plantio sem perder mudas.`}
          </p>
        </div>

        <button
          type="button"
          disabled={loadingLive}
          onClick={onFetchLiveClimate}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md bg-[#123B30] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D2B23] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingLive ? 'animate-spin' : ''}`} />
          {loadingLive ? 'Consultando NASA POWER...' : 'Consultar NASA POWER ao vivo'}
        </button>
      </div>

      {/* Explicit Data Source Classification Banner */}
      <div className="nativa-panel p-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between bg-[#FAF9F5]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[#123B30] px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
              Tipo: {climate.sourceKind.replace('_', ' ')}
            </span>
            <span className="text-xs font-semibold text-[#123B30]">{climate.sourceName}</span>
            <ProvenancePill provenance={climate.apiLive ? 'observado' : 'demonstrativo'} compact />
          </div>
          <p className="text-xs text-[#4B5551]">{climate.plainLanguageSummary}</p>
          {liveNotice && <p className="text-[11px] font-medium text-[#B66B42]">{liveNotice}</p>}
        </div>
      </div>

      {/* Key Climate Metrics Strip */}
      {!specialistMode ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 text-xs">
          <MetricBox
            label="Chuva Média no Ano"
            value={`${Math.round(climate.annualPrecipMeanMm)} mm`}
            sub="Volume anual histórico na região"
          />
          <MetricBox
            label="Período Seco"
            value={`${climate.avgDryMonthsPerYear} meses/ano`}
            sub="Exige cobertura de solo e aceiros"
            alert={climate.avgDryMonthsPerYear >= 4}
          />
          <MetricBox
            label="Temperatura Local"
            value={`${climate.tMeanC.toFixed(1)} °C`}
            sub={`Mín ${climate.tMinC}°C a Máx ${climate.tMaxC}°C`}
          />
          <MetricBox
            label="Frequência de Seca Forte"
            value={`${climate.yearsExceedingDryThreshold} em ${climate.yearsAnalyzed} anos`}
            sub="Anos que exigiram atenção redobrada"
            alert={climate.yearsExceedingDryThreshold >= 6}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 text-xs">
          <MetricBox label="Precipitação Anual" value={`${Math.round(climate.annualPrecipMeanMm)} mm`} sub={`CV ${(climate.annualPrecipCv * 100).toFixed(0)}%`} />
          <MetricBox label="ET₀ FAO-56 Anual" value={`${Math.round(climate.annualEt0Mm)} mm`} sub={`Saldo: ${Math.round(climate.annualWaterBalanceMm)} mm`} />
          <MetricBox label="Déficit Hídrico" value={`${Math.round(climate.annualWaterDeficitMm)} mm`} sub={`Meses secos: ${climate.avgDryMonthsPerYear}/ano`} alert={climate.annualWaterDeficitMm > 450} />
          <MetricBox label="Temperatura Média" value={`${climate.tMeanC.toFixed(1)} °C`} sub={`Min ${climate.tMinC}° / Máx ${climate.tMaxC}° (Δ ${climate.thermalAmplitudeC}°)`} />
          <MetricBox label="SPI / SPEI (Últ. Ano)" value={`${climate.spiLastYear} / ${climate.speiLastYear}`} sub="Índice padronizado" alert={climate.spiLastYear < -1 || climate.speiLastYear < -1} />
          <MetricBox
            label="Tendência Temp. (MK)"
            value={climate.mannKendallTemp.trend === 'crescente' ? 'Crescente' : climate.mannKendallTemp.trend === 'decrescente' ? 'Decrescente' : 'Estável'}
            sub={`Sen: ${climate.mannKendallTemp.senSlopePerYear > 0 ? '+' : ''}${climate.mannKendallTemp.senSlopePerYear} °C/ano (p=${climate.mannKendallTemp.pValue})`}
            alert={climate.mannKendallTemp.trend === 'crescente'}
          />
        </div>
      )}

      {/* Interactive Stress Scenario Controls */}
      <div className="nativa-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#123B30]">
              Cenários Hipotéticos de Estresse Climático (Recalcula o Simulador em Tempo Real)
            </h2>
            <p className="text-xs text-[#5A635F]">
              Sem probabilidade real atribuída a cenários hipotéticos sem calibração regional.
            </p>
          </div>
          <ProvenancePill provenance="hipotetico" />
        </div>

        <div className="flex flex-wrap gap-2">
          {PRESET_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => onChangeScenario(sc)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                scenario.id === sc.id
                  ? sc.isCrisis
                    ? 'border-[#B66B42] bg-[#B66B42] text-white'
                    : 'border-[#123B30] bg-[#123B30] text-white'
                  : 'border-[#CFCBC0] bg-white text-[#242E2B] hover:bg-[#F5F3EB]'
              }`}
            >
              {sc.name}
            </button>
          ))}
        </div>

        {specialistMode ? (
        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div>
            <label className="flex justify-between font-medium text-[#242E2B] mb-1">
              <span>Aquecimento (ΔT)</span>
              <span className="font-mono-tabular text-[#B66B42]">+{scenario.tempDeltaC.toFixed(1)} °C</span>
            </label>
            <input
              type="range"
              min={0}
              max={3.5}
              step={0.5}
              value={scenario.tempDeltaC}
              onChange={(e) =>
                onChangeScenario({
                  ...scenario,
                  id: 'custom',
                  name: 'Cenário Climático Personalizado',
                  tempDeltaC: Number(e.target.value),
                  sourceKind: 'cenario_hipotetico',
                })
              }
              className="w-full accent-[#123B30]"
            />
          </div>

          <div>
            <label className="flex justify-between font-medium text-[#242E2B] mb-1">
              <span>Alteração Precipitação</span>
              <span className="font-mono-tabular text-[#123B30]">
                {scenario.precipDeltaPct > 0 ? '+' : ''}
                {scenario.precipDeltaPct}%
              </span>
            </label>
            <input
              type="range"
              min={-35}
              max={35}
              step={5}
              value={scenario.precipDeltaPct}
              onChange={(e) =>
                onChangeScenario({
                  ...scenario,
                  id: 'custom',
                  name: 'Cenário Climático Personalizado',
                  precipDeltaPct: Number(e.target.value),
                  sourceKind: 'cenario_hipotetico',
                })
              }
              className="w-full accent-[#123B30]"
            />
          </div>

          <div>
            <label className="flex justify-between font-medium text-[#242E2B] mb-1">
              <span>Multiplicador Seca Consecutiva</span>
              <span className="font-mono-tabular">{scenario.drySpellMultiplier.toFixed(2)}×</span>
            </label>
            <input
              type="range"
              min={0.8}
              max={1.8}
              step={0.1}
              value={scenario.drySpellMultiplier}
              onChange={(e) =>
                onChangeScenario({
                  ...scenario,
                  id: 'custom',
                  name: 'Cenário Climático Personalizado',
                  drySpellMultiplier: Number(e.target.value),
                  sourceKind: 'cenario_hipotetico',
                })
              }
              className="w-full accent-[#123B30]"
            />
          </div>

          <div className="flex items-center gap-2 pt-3">
            <label className="flex items-center gap-2 cursor-pointer font-medium text-[#242E2B]">
              <input
                type="checkbox"
                checked={scenario.floodShift}
                onChange={(e) =>
                  onChangeScenario({
                    ...scenario,
                    id: 'custom',
                    name: 'Cenário Climático Personalizado',
                    floodShift: e.target.checked,
                    sourceKind: 'cenario_hipotetico',
                  })
                }
              />
              Alteração no regime de inundação (cheia extrema)
            </label>
          </div>
        </div>
        ) : (
          onEnableSpecialistMode && (
            <div className="pt-1 text-xs text-[#5A635F]">
              Quer calibrar sliders finos de ΔT (°C), variação percentual de chuva e persistência de seca?{' '}
              <button
                type="button"
                onClick={onEnableSpecialistMode}
                className="font-semibold text-[#123B30] underline hover:text-[#456B4F]"
              >
                Abrir parâmetros climáticos no Modo Especialista →
              </button>
            </div>
          )
        )}
      </div>

      {/* Charts: Monthly Water Balance (+ 35-Year Historical Trend in Specialist Mode) */}
      <div className={`grid grid-cols-1 gap-5 ${specialistMode ? 'lg:grid-cols-2' : ''}`}>
        <div className="nativa-panel p-4 sm:p-5 min-w-0 space-y-3">
          <h3 className="text-sm font-semibold text-[#123B30] flex items-center gap-1.5">
            <CloudRain className="h-4 w-4 shrink-0 text-[#456B4F]" />
            {specialistMode
              ? 'Balanço Hídrico Climatológico Mensal (Precipitação vs ET₀)'
              : 'Distribuição das Chuvas Mês a Mês na Região'}
          </h3>
          <div className="h-[240px] sm:h-[250px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ComposedChart data={climate.monthly} margin={{ left: -8, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAE8DF" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis width={48} unit="mm" tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="precipMm" name="Chuva Média (mm)" fill="#123B30" radius={[3, 3, 0, 0]} />
                {specialistMode && (
                  <Line type="monotone" dataKey="et0Mm" name="ET₀ FAO-56 (mm)" stroke="#B66B42" strokeWidth={2} />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {specialistMode && (
        <div className="nativa-panel p-4 sm:p-5 min-w-0 space-y-3">
          <h3 className="text-sm font-semibold text-[#123B30] flex items-center gap-1.5">
            <Thermometer className="h-4 w-4 shrink-0 text-[#B66B42]" />
            Série Histórica Interanual ({climate.periodStart}–{climate.periodEnd})
          </h3>
          <div className="h-[240px] sm:h-[250px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={climate.annualSeries} margin={{ left: -8, right: -8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAE8DF" />
                <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" width={52} unit="mm" tick={{ fontSize: 10.5 }} />
                <YAxis yAxisId="right" width={42} orientation="right" unit="°C" tick={{ fontSize: 10.5 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line yAxisId="left" type="monotone" dataKey="precipMm" name="Chuva Anual (mm)" stroke="#456B4F" strokeWidth={1.8} dot={false} />
                <Line yAxisId="right" type="monotone" dataKey="tMeanC" name="Temp. Média (°C)" stroke="#B66B42" strokeWidth={1.8} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        )}
      </div>

      {/* Visual 12-Month Operational Calendar (Jan - Dez) */}
      <div className="nativa-panel p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#123B30]">
              Calendário Operacional e Fenológico (Janeiro a Dezembro)
            </h2>
            <p className="text-xs text-[#5A635F]">
              Janelas de implantação, atenção hídrica, exposição histórica ao fogo, risco de excesso de água, floração e colheita das espécies do bioma.
            </p>
          </div>
          <span className="md:hidden text-[11px] font-medium text-[#456B4F]">
            Deslize a tabela p/ ver Jan–Dez →
          </span>
        </div>

        <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[720px] border-collapse text-[11px]">
          <thead>
            <tr className="border-b border-[#DFDDD3] text-[#5A635F]">
              <th className="py-2 pr-3 text-left font-semibold">Indicador / Operação</th>
              {climate.calendar.map((m) => (
                <th key={m.month} className="px-1 py-2 text-center font-semibold">
                  {m.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE4]">
            <tr>
              <td className="py-2 pr-3 font-medium text-[#123B30]">Implantação recomendada</td>
              {climate.calendar.map((m) => (
                <td key={m.month} className="p-1 text-center">
                  <span
                    className={`inline-block h-5 w-full rounded ${
                      m.plantingRecommended ? 'bg-[#123B30] text-white leading-5 font-semibold' : 'bg-[#F5F3EB]'
                    }`}
                  >
                    {m.plantingRecommended ? 'OK' : ''}
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-2 pr-3 font-medium text-[#7A5416]">Atenção hídrica (seca)</td>
              {climate.calendar.map((m) => (
                <td key={m.month} className="p-1 text-center">
                  <span
                    className={`inline-block h-5 w-full rounded ${
                      m.waterAttention ? 'bg-[#D5AC62] text-[#242E2B] leading-5 font-semibold' : 'bg-[#F5F3EB]'
                    }`}
                  >
                    {m.waterAttention ? 'Seca' : ''}
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-2 pr-3 font-medium text-[#B66B42]">Exposição histórica ao fogo</td>
              {climate.calendar.map((m) => (
                <td key={m.month} className="p-1 text-center">
                  <span
                    className={`inline-block h-5 w-full rounded ${
                      m.fireExposure ? 'bg-[#B66B42] text-white leading-5 font-semibold' : 'bg-[#F5F3EB]'
                    }`}
                  >
                    {m.fireExposure ? 'Fogo' : ''}
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-2 pr-3 font-medium text-[#2B6CB0]">Risco excesso de água</td>
              {climate.calendar.map((m) => (
                <td key={m.month} className="p-1 text-center">
                  <span
                    className={`inline-block h-5 w-full rounded ${
                      m.excessWaterRisk ? 'bg-[#2B6CB0]/80 text-white leading-5 font-semibold' : 'bg-[#F5F3EB]'
                    }`}
                  >
                    {m.excessWaterRisk ? 'Cheia' : ''}
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-2 pr-3 font-medium text-[#456B4F]">Acompanhamento / Parcelas</td>
              {climate.calendar.map((m) => (
                <td key={m.month} className="p-1 text-center">
                  <span
                    className={`inline-block h-5 w-full rounded ${
                      m.monitoringRecommended ? 'bg-[#DCE9DC] text-[#123B30] leading-5 font-semibold' : 'bg-[#F5F3EB]'
                    }`}
                  >
                    {m.monitoringRecommended ? 'Med.' : ''}
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-2 pr-3 font-medium text-[#242E2B]">Floração esperada</td>
              {climate.calendar.map((m) => (
                <td key={m.month} className="p-1 text-center text-[10px] text-[#456B4F]">
                  {m.floweringSpecies.length > 0 ? m.floweringSpecies.map((n) => n.slice(0, 3)).join(', ') : '—'}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-2 pr-3 font-medium text-[#123B30]">Colheita esperada</td>
              {climate.calendar.map((m) => (
                <td key={m.month} className="p-1 text-center text-[10px] font-semibold text-[#123B30]">
                  {m.harvestSpecies.length > 0 ? m.harvestSpecies.map((n) => n.slice(0, 3)).join(', ') : '—'}
                </td>
              ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Temporal Horizons + Fire/Flood Scientific Disclaimers */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4 text-xs">
        {[
          { h: '12 Meses', role: 'Planejamento operacional, preparo de solo, janelas de plantio e aceiros (atualização anual).' },
          { h: '3 Anos', role: 'Estabelecimento das mudas, avaliação de sobrevivência e reposição pós-seca.' },
          { h: '10 Anos', role: 'Viabilidade econômica, início de produção comercial e payback do portfólio.' },
          { h: '20–30 Anos', role: 'Ciclos longos (Castanha, Andiroba, Baru, Pequi) e cenários estruturais CMIP6 (quando validados).' },
        ].map((item) => (
          <div key={item.h} className="nativa-panel p-4 space-y-1">
            <div className="font-mono-tabular font-semibold text-[#123B30]">{item.h}</div>
            <p className="text-[#5A635F] leading-relaxed">{item.role}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
        <div className="nativa-panel p-4 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-[#B66B42]">
            <Flame className="h-4 w-4" /> Exposição ao Fogo (INPE / MapBiomas Fogo)
          </div>
          <p className="text-[#242E2B]">{climate.burnedAreaNote}</p>
          <p className="text-[11px] text-[#5A635F]">
            Média regional ilustrativa de focos: {climate.annualHeatHotspotsAvg}/ano. Focos municipais NÃO equivalem à probabilidade de incêndio na propriedade.
          </p>
        </div>
        <div className="nativa-panel p-4 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-[#2B6CB0]">
            <Waves className="h-4 w-4" /> Evidência Hidrológica e Inundação
          </div>
          <p className="text-[#242E2B]">{climate.floodEvidenceNote}</p>
          <p className="text-[11px] text-[#5A635F]">
            Frequência histórica de anos com ≥ 2 meses de chuva intensa (&gt;260 mm): {climate.heavyRainFrequencyPct}%. Precipitação alta não equivale a inundação efetiva.
          </p>
        </div>
      </div>

      {specialistMode && (
        <MethodologyAccordion title="Testes Estatísticos Climáticos (Mann-Kendall, Sen, SPI/SPEI e Fontes Integradas)">
          <p className="font-mono-tabular">
            Mann-Kendall Precipitação: S={climate.mannKendallPrecip.S}, Z={climate.mannKendallPrecip.Z}, p={climate.mannKendallPrecip.pValue}, Sen={climate.mannKendallPrecip.senSlopePerYear} mm/ano ({climate.mannKendallPrecip.trend}).
          </p>
          <p className="font-mono-tabular">
            Mann-Kendall Temperatura: S={climate.mannKendallTemp.S}, Z={climate.mannKendallTemp.Z}, p={climate.mannKendallTemp.pValue}, Sen={climate.mannKendallTemp.senSlopePerYear} °C/ano ({climate.mannKendallTemp.trend}).
          </p>
          <p>{climate.disclaimer}</p>
          <p>
            Arquitetura preparada para consumo complementar de INMET, INPE Programa Queimadas, MapBiomas, ANA HidroWeb, CEMADEN, CHIRPS, ERA5-Land, SoilGrids, WorldClim, TerraClimate e CMIP6 regionalizado.
          </p>
        </MethodologyAccordion>
      )}
    </div>
  );
}

function MetricBox({ label, value, sub, alert }: { label: string; value: string; sub: string; alert?: boolean }) {
  return (
    <div className="nativa-panel p-3.5 space-y-1">
      <div className="text-[11px] text-[#5A635F]">{label}</div>
      <div className={`font-mono-tabular text-base font-semibold ${alert ? 'text-[#B66B42]' : 'text-[#123B30]'}`}>
        {value}
      </div>
      <div className="text-[10px] text-[#5A635F]">{sub}</div>
    </div>
  );
}
