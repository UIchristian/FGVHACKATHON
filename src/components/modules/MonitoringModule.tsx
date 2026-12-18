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
import type { MonitoringPlot, NativaProject, SpeciesRecord } from '@/types/nativa';
import { computeKaplanMeier, evaluateGompertz, evaluateModelFit } from '@/engine/biology';
import { formatBrl } from '@/lib/format';
import { Activity, History, Lock, Plus, ShieldCheck } from 'lucide-react';

interface MonitoringModuleProps {
  project: NativaProject;
  speciesList: SpeciesRecord[];
  specialistMode: boolean;
  onEnableSpecialistMode?: () => void;
  onUpdatePlots: (plots: MonitoringPlot[]) => void;
  onRestoreVersion: (weights: Record<string, number>) => void;
}

export default function MonitoringModule({
  project,
  speciesList,
  specialistMode,
  onEnableSpecialistMode,
  onUpdatePlots,
  onRestoreVersion,
}: MonitoringModuleProps) {
  const biomeSpecies = speciesList.filter((s) => s.biome === project.property.biome);
  const [selectedPlotId, setSelectedPlotId] = useState<string>(project.monitoringPlots[0]?.id ?? '');

  // New Plot Form
  const [plotCode, setPlotCode] = useState('');
  const [plotSpeciesId, setPlotSpeciesId] = useState(biomeSpecies[0]?.id ?? 'acai');
  const [plotProvenance, setPlotProvenance] = useState('Viveiro certificado local');
  const [plotDate, setPlotDate] = useState('2025-11-15');
  const [plotAreaM2, setPlotAreaM2] = useState(400);
  const [plotInitialPlants, setPlotInitialPlants] = useState(25);
  const [plotLgpdConsent, setPlotLgpdConsent] = useState(false);

  // New Measurement Form
  const [mDate, setMDate] = useState('2026-05-15');
  const [mFreq, setMFreq] = useState<'trimestral' | 'semestral' | 'anual'>('semestral');
  const [mAgeMonths, setMAgeMonths] = useState(18);
  const [mHeight, setMHeight] = useState(1.9);
  const [mDbh, setMDbh] = useState(3.4);
  const [mSurvPct, setMSurvPct] = useState(86);
  const [mCanopyPct, setMCanopyPct] = useState(40);
  const [mHarvestKg, setMHarvestKg] = useState(0);
  const [mCostBrl, setMCostBrl] = useState(420);
  const [mRevBrl, setMRevBrl] = useState(0);
  const [mNotes, setMNotes] = useState('Acompanhamento de rotina sem pragas severas');

  const activePlot =
    project.monitoringPlots.find((p) => p.id === selectedPlotId) ?? project.monitoringPlots[0] ?? null;
  const activeSpecies = activePlot ? speciesList.find((s) => s.id === activePlot.speciesId) : undefined;

  // Predicted vs Observed comparison + RMSE/MAE/AIC/BIC
  const comparisonData = useMemo(() => {
    if (!activePlot || !activeSpecies) return [];
    const g = activeSpecies.growth.gompertz;
    return [...activePlot.measurements]
      .sort((a, b) => a.ageMonths - b.ageMonths)
      .map((m) => {
        const ageYears = m.ageMonths / 12;
        const predHeight = Number(evaluateGompertz(ageYears, g.A, g.B, g.k).toFixed(2));
        return {
          ageMonths: m.ageMonths,
          date: m.date,
          observedHeightM: m.heightM,
          predictedHeightM: predHeight,
          errorM: Number((m.heightM - predHeight).toFixed(2)),
          survivalRatePct: m.survivalRatePct,
        };
      });
  }, [activePlot, activeSpecies]);

  const fitMetrics = useMemo(() => {
    if (!activeSpecies || comparisonData.length === 0) return null;
    const g = activeSpecies.growth.gompertz;
    return evaluateModelFit(
      'gompertz',
      comparisonData.map((d) => ({ t: d.ageMonths / 12, y: d.observedHeightM })),
      (t) => evaluateGompertz(t, g.A, g.B, g.k),
      3
    );
  }, [activeSpecies, comparisonData]);

  // Kaplan-Meier survival synthetic expansion from plot plant mortality records
  const kaplanMeier = useMemo(() => {
    if (!activePlot || activePlot.measurements.length === 0) return [];
    const obs: { timeMonths: number; eventObserved: boolean }[] = [];
    const total = Math.max(10, activePlot.initialPlants);
    const sorted = [...activePlot.measurements].sort((a, b) => a.ageMonths - b.ageMonths);
    let prevAlive = total;
    for (const m of sorted) {
      const aliveNow = Math.round((m.survivalRatePct / 100) * total);
      const died = Math.max(0, prevAlive - aliveNow);
      for (let i = 0; i < died; i++) obs.push({ timeMonths: m.ageMonths, eventObserved: true });
      prevAlive = Math.min(prevAlive, aliveNow);
    }
    const maxTime = sorted[sorted.length - 1].ageMonths;
    for (let i = 0; i < prevAlive; i++) obs.push({ timeMonths: maxTime, eventObserved: false });
    return computeKaplanMeier(obs);
  }, [activePlot]);

  function handleCreatePlot(e: React.FormEvent) {
    e.preventDefault();
    const nextPlot: MonitoringPlot = {
      id: `plot-${Date.now()}`,
      projectId: project.id,
      code: plotCode.trim() || `PARC-${project.monitoringPlots.length + 1}`,
      speciesId: plotSpeciesId,
      latitude: project.property.latitude,
      longitude: project.property.longitude,
      seedlingProvenance: plotProvenance,
      plantingDate: plotDate,
      areaM2: plotAreaM2,
      initialPlants: plotInitialPlants,
      lgpdResearchConsent: plotLgpdConsent,
      measurements: [],
    };
    const nextList = [nextPlot, ...project.monitoringPlots];
    onUpdatePlots(nextList);
    setSelectedPlotId(nextPlot.id);
    setPlotCode('');
  }

  function handleAddMeasurement(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlot) return;
    const nextMeas = {
      id: `meas-${Date.now()}`,
      date: mDate,
      frequency: mFreq,
      ageMonths: mAgeMonths,
      heightM: mHeight,
      dbhCm: mDbh,
      circumferenceCm: Number((mDbh * Math.PI).toFixed(1)),
      survivalRatePct: mSurvPct,
      canopyCoverPct: mCanopyPct,
      flowering: mAgeMonths >= 36,
      fruiting: mHarvestKg > 0,
      harvestedKg: mHarvestKg,
      pestsNotes: mNotes,
      climateEventsNotes: 'Registrado em campo',
      managementAction: 'Acompanhamento técnico periódico',
      actualCostBrl: mCostBrl,
      actualRevenueBrl: mRevBrl,
    };
    const nextList = project.monitoringPlots.map((p) =>
      p.id === activePlot.id ? { ...p, measurements: [...p.measurements, nextMeas] } : p
    );
    onUpdatePlots(nextList);
  }

  function togglePlotLgpd(plotId: string) {
    const nextList = project.monitoringPlots.map((p) =>
      p.id === plotId ? { ...p, lgpdResearchConsent: !p.lgpdResearchConsent } : p
    );
    onUpdatePlots(nextList);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#456B4F]">Módulo 7</span>
          <h1 className="font-serif-editorial text-xl sm:text-2xl font-semibold text-[#123B30]">
            {specialistMode
              ? 'Monitoramento Longitudinal, Parcelas Permanentes & Governança'
              : 'Acompanhamento do Crescimento das Árvores em Campo'}
          </h1>
          <p className="text-xs text-[#5A635F]">
            {specialistMode
              ? 'Compare previsto vs observado, acompanhe sobrevivência (Kaplan-Meier), controle versões e respeite consentimento explícito LGPD.'
              : 'Anote a altura e quantas mudas seguem vivas a cada visita para acompanhar se a floresta está crescendo no ritmo esperado.'}
          </p>
        </div>
        <span className="inline-flex items-start sm:items-center gap-1.5 rounded border border-[#123B30]/30 bg-[#DCE9DC]/40 px-3 py-1.5 text-[11px] font-medium text-[#123B30]">
          <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5 sm:mt-0" />
          <span>LGPD: dados privados por padrão (compartilhamento científico exige opt-in)</span>
        </span>
      </div>

      {/* Permanent Plots List + Add Plot Form */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="nativa-panel p-4 sm:p-5 lg:col-span-5 min-w-0 space-y-4">
          <h2 className="text-sm font-semibold text-[#123B30]">Cadastrar Nova Parcela Permanente</h2>
          <form onSubmit={handleCreatePlot} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#5A635F] mb-1">Código da Parcela</label>
                <input
                  className="nativa-input"
                  value={plotCode}
                  onChange={(e) => setPlotCode(e.target.value)}
                  placeholder="Ex.: PA-SAF-02"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#5A635F] mb-1">Espécie</label>
                <select className="nativa-input" value={plotSpeciesId} onChange={(e) => setPlotSpeciesId(e.target.value)}>
                  {biomeSpecies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.popularName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#5A635F] mb-1">Data de Plantio</label>
                <input type="date" className="nativa-input" value={plotDate} onChange={(e) => setPlotDate(e.target.value)} />
              </div>
              <div>
                <label className="block text-[11px] text-[#5A635F] mb-1">Plantas Iniciais / Área (m²)</label>
                <div className="flex gap-1.5">
                  <input type="number" min={5} className="nativa-input font-mono-tabular" value={plotInitialPlants} onChange={(e) => setPlotInitialPlants(Number(e.target.value))} />
                  <input type="number" min={50} className="nativa-input font-mono-tabular" value={plotAreaM2} onChange={(e) => setPlotAreaM2(Number(e.target.value))} />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-[#5A635F] mb-1">Procedência da Muda / Genótipo</label>
              <input className="nativa-input" value={plotProvenance} onChange={(e) => setPlotProvenance(e.target.value)} />
            </div>
            <label className="flex items-start gap-2 rounded border border-[#EAE8DF] bg-[#FAF9F5] p-2.5 text-[11px] text-[#242E2B] cursor-pointer">
              <input
                type="checkbox"
                checked={plotLgpdConsent}
                onChange={(e) => setPlotLgpdConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong>Opt-in voluntário LGPD:</strong> Autorizo compartilhamento anonimizado (sem coordenadas exatas da propriedade) para pesquisa científica colaborativa.
              </span>
            </label>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#123B30] py-2 text-xs font-semibold text-white hover:bg-[#0D2B23]"
            >
              <Plus className="h-3.5 w-3.5" /> Cadastrar Parcela Permanente
            </button>
          </form>

          <div className="border-t border-[#EAE8DF] pt-3 space-y-2">
            <h3 className="text-xs font-semibold text-[#123B30]">
              Parcelas Cadastradas ({project.monitoringPlots.length})
            </h3>
            {project.monitoringPlots.map((p) => (
              <div
                key={p.id}
                onClick={() => setSelectedPlotId(p.id)}
                className={`cursor-pointer rounded-md border p-3 text-xs transition-colors ${
                  activePlot?.id === p.id
                    ? 'border-[#123B30] bg-[#DCE9DC]/40'
                    : 'border-[#EAE8DF] bg-[#FAF9F5] hover:border-[#456B4F]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <strong className="text-[#123B30]">
                    {p.code} · {speciesList.find((s) => s.id === p.speciesId)?.popularName ?? p.speciesId}
                  </strong>
                  <span className="font-mono-tabular text-[11px] text-[#5A635F]">{p.measurements.length} medições</span>
                </div>
                <p className="text-[11px] text-[#5A635F]">
                  Plantio: {p.plantingDate} · {p.initialPlants} plantas ({p.areaM2} m²)
                </p>
                <div className="mt-1.5 flex items-center justify-between text-[10px]">
                  <span className={p.lgpdResearchConsent ? 'text-[#123B30] font-semibold' : 'text-[#5A635F]'}>
                    {p.lgpdResearchConsent ? 'Pesquisa anonimizada: Autorizada' : 'Pesquisa anonimizada: Privado (padrão)'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePlotLgpd(p.id);
                    }}
                    className="underline text-[#123B30]"
                  >
                    Alterar consentimento
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Predicted vs Observed Diagnostics + Add Measurement */}
        <div className="lg:col-span-7 min-w-0 space-y-5">
          {activePlot ? (
            <>
              <div className="nativa-panel p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[#123B30] flex items-center gap-1.5">
                      <Activity className="h-4 w-4 shrink-0 text-[#456B4F]" />
                      Previsto vs Observado — Parcela {activePlot.code} ({activeSpecies?.popularName})
                    </h2>
                    <p className="text-xs text-[#5A635F]">
                      Erros de previsão alimentam validação periódica dos modelos Gompertz / Chapman-Richards / Kaplan-Meier.
                    </p>
                  </div>
                  {specialistMode && fitMetrics && (
                    <div className="flex flex-wrap gap-1.5 font-mono-tabular text-[11px]">
                      <span className="rounded bg-[#FAF9F5] border border-[#DFDDD3] px-2 py-0.5">RMSE: {fitMetrics.rmse}m</span>
                      <span className="rounded bg-[#FAF9F5] border border-[#DFDDD3] px-2 py-0.5">MAE: {fitMetrics.mae}m</span>
                      <span className="rounded bg-[#FAF9F5] border border-[#DFDDD3] px-2 py-0.5">AIC: {fitMetrics.aic}</span>
                    </div>
                  )}
                </div>

                {comparisonData.length > 0 ? (
                  <div className={`grid grid-cols-1 gap-4 ${specialistMode ? 'md:grid-cols-2' : ''}`}>
                    <div className="space-y-1 min-w-0">
                      <div className="text-[11px] font-medium text-[#5A635F]">
                        {specialistMode ? 'Altura: Previsto (Gompertz) vs Observado (m)' : 'Altura Média das Árvores: Esperado vs Medido (m)'}
                      </div>
                      <div className="h-[190px] min-w-0">
                        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                          <LineChart data={comparisonData} margin={{ left: -12, right: 8 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#EAE8DF" />
                            <XAxis dataKey="ageMonths" unit="m" tick={{ fontSize: 10 }} />
                            <YAxis width={38} unit="m" tick={{ fontSize: 10 }} />
                            <Tooltip />
                            <Legend wrapperStyle={{ fontSize: 10 }} />
                            <Line type="monotone" dataKey="predictedHeightM" name="Ritmo Esperado (m)" stroke="#456B4F" strokeDasharray="4 3" strokeWidth={2} />
                            <Line type="monotone" dataKey="observedHeightM" name="Medido no Campo (m)" stroke="#123B30" strokeWidth={2.5} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                    {specialistMode && (
                      <div className="space-y-1 min-w-0">
                        <div className="text-[11px] font-medium text-[#5A635F]">Curva de Sobrevivência Kaplan-Meier</div>
                        <div className="h-[190px] min-w-0">
                          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                            <LineChart data={kaplanMeier} margin={{ left: -10, right: 8 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#EAE8DF" />
                              <XAxis dataKey="timeMonths" unit="m" tick={{ fontSize: 10 }} />
                              <YAxis width={42} domain={[0, 1]} tickFormatter={(v) => `${Math.round(v * 100)}%`} tick={{ fontSize: 10 }} />
                              <Tooltip formatter={(v: unknown) => [`${Math.round(Number(v) * 100)}%`, 'Sobrevivência KM']} />
                              <Line type="stepAfter" dataKey="survivalProb" name="Kaplan-Meier" stroke="#B66B42" strokeWidth={2.5} />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#5A635F] italic">Registre a primeira medição abaixo para gerar o gráfico Previsto vs Observado.</p>
                )}

                {/* Add New Measurement Form */}
                <form onSubmit={handleAddMeasurement} className="border-t border-[#EAE8DF] pt-4 space-y-2.5 text-xs">
                  <div className="font-semibold text-[#123B30]">Registrar Nova Medição Periódica</div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <label className="block text-[10px] text-[#5A635F]">Data</label>
                      <input type="date" className="nativa-input py-1" value={mDate} onChange={(e) => setMDate(e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#5A635F]">Periodicidade</label>
                      <select className="nativa-input py-1" value={mFreq} onChange={(e) => setMFreq(e.target.value as typeof mFreq)}>
                        <option value="trimestral">Trimestral</option>
                        <option value="semestral">Semestral</option>
                        <option value="anual">Anual</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#5A635F]">Idade (meses)</label>
                      <input type="number" min={1} className="nativa-input font-mono-tabular py-1" value={mAgeMonths} onChange={(e) => setMAgeMonths(Number(e.target.value))} />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#5A635F]">Altura (m)</label>
                      <input type="number" step="0.05" min={0} className="nativa-input font-mono-tabular py-1" value={mHeight} onChange={(e) => setMHeight(Number(e.target.value))} />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#5A635F]">DAP (cm)</label>
                      <input type="number" step="0.1" min={0} className="nativa-input font-mono-tabular py-1" value={mDbh} onChange={(e) => setMDbh(Number(e.target.value))} />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#5A635F]">Sobrevivência (%)</label>
                      <input type="number" min={0} max={100} className="nativa-input font-mono-tabular py-1" value={mSurvPct} onChange={(e) => setMSurvPct(Number(e.target.value))} />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#5A635F]">Custo Real (R$)</label>
                      <input type="number" min={0} className="nativa-input font-mono-tabular py-1" value={mCostBrl} onChange={(e) => setMCostBrl(Number(e.target.value))} />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#5A635F]">Receita Real (R$)</label>
                      <input type="number" min={0} className="nativa-input font-mono-tabular py-1" value={mRevBrl} onChange={(e) => setMRevBrl(Number(e.target.value))} />
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      className="nativa-input py-1"
                      value={mNotes}
                      onChange={(e) => setMNotes(e.target.value)}
                      placeholder="Pragas, eventos climáticos e intervenções de manejo"
                    />
                    <button
                      type="submit"
                      className="w-full sm:w-auto shrink-0 rounded-md bg-[#123B30] px-4 py-2 sm:py-1.5 text-xs font-semibold text-white hover:bg-[#0D2B23]"
                    >
                      Adicionar Medição
                    </button>
                  </div>
                </form>
              </div>
            </>
          ) : (
            <div className="nativa-panel p-5 text-xs text-[#5A635F]">
              Nenhuma parcela cadastrada. Utilize o formulário ao lado para iniciar o monitoramento longitudinal.
            </div>
          )}

          {/* Version History & Audit Trail (Specialist Mode) */}
          {specialistMode ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="nativa-panel p-4 space-y-2.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#123B30]">
                  <History className="h-4 w-4 text-[#456B4F]" />
                  Histórico de Versões Salvas ({project.versions.length})
                </div>
                {project.versions.length > 0 ? (
                  <div className="divide-y divide-[#EFECE4] max-h-48 overflow-y-auto">
                    {project.versions.map((v) => (
                      <div key={v.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#242E2B]">{v.label}</div>
                          <div className="text-[10px] text-[#5A635F]">
                            VPL {formatBrl(v.npvBrl)} · Risco {v.lossFrequencyPct}% · {v.scenarioName}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRestoreVersion(v.weights)}
                          className="rounded border border-[#123B30] px-2 py-0.5 text-[10px] font-semibold text-[#123B30] hover:bg-[#DCE9DC]/40"
                        >
                          Carregar
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#5A635F]">
                    Salve versões no Simulador de Portfólios para comparar decisões e auditar a evolução do projeto.
                  </p>
                )}
              </div>

              <div className="nativa-panel p-4 space-y-2.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#123B30]">
                  <ShieldCheck className="h-4 w-4 text-[#456B4F]" />
                  Trilha de Auditoria e Rastreabilidade ({project.auditLog.length})
                </div>
                <div className="divide-y divide-[#EFECE4] max-h-48 overflow-y-auto text-[11px]">
                  {project.auditLog.slice(0, 12).map((entry) => (
                    <div key={entry.id} className="py-1.5">
                      <span className="font-mono-tabular text-[10px] text-[#5A635F]">
                        {new Date(entry.timestamp).toLocaleString('pt-BR')} · {entry.actor}
                      </span>
                      <div className="text-[#242E2B]">{entry.details}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            onEnableSpecialistMode && (
              <div className="rounded-lg border border-[#DFDDD3] bg-[#FAF9F5] px-4 py-3 text-xs text-[#5A635F] flex flex-wrap items-center justify-between gap-2">
                <span>Deseja ver métricas estatísticas de erro (RMSE, MAE, AIC), curva Kaplan-Meier e trilha de auditoria?</span>
                <button
                  type="button"
                  onClick={onEnableSpecialistMode}
                  className="font-semibold text-[#123B30] underline hover:text-[#456B4F]"
                >
                  Abrir no Modo Especialista →
                </button>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
