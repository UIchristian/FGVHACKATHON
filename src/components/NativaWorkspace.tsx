'use client';

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ClimateAnalysisResult,
  EvidenceRecord,
  NativaProject,
  PropertyProfile,
  SimulationConfig,
} from '@/types/nativa';
import { NATIVE_SPECIES } from '@/data/species';
import {
  CLIMATE_CRISIS_SCENARIO,
  DEFAULT_REFERENCE_SCENARIO,
  PRESET_SCENARIOS,
} from '@/data/demoProjects';
import { generateBaselineClimateAnalysis } from '@/engine/climate';
import { applyConfirmedEvidenceToSpecies } from '@/engine/evidence';
import { runPortfolioSimulation } from '@/engine/portfolio';
import DashboardModule from './modules/DashboardModule';
import TerritorialModule from './modules/TerritorialModule';
import BiologyLibraryModule from './modules/BiologyLibraryModule';
import ClimateModule from './modules/ClimateModule';
import PortfolioSimulatorModule from './modules/PortfolioSimulatorModule';
import MarketPolicyModule from './modules/MarketPolicyModule';
import ReportModule from './modules/ReportModule';
import MonitoringModule from './modules/MonitoringModule';
import SettingsModule, {
  AccessibilityPreferences,
  DEFAULT_ACCESSIBILITY_PREFS,
  DEFAULT_BIOVERUM_PROFILE,
  UserOrgProfile,
} from './modules/SettingsModule';
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  CloudRain,
  Compass,
  FileCheck2,
  FolderPlus,
  LayoutDashboard,
  Menu,
  Save,
  Settings,
  WifiOff,
  X,
} from 'lucide-react';

export interface ImpactBaselineSnapshot {
  triggerLabel: string;
  prevNpvBrl: number;
  prevLossPct: number;
  prevCapexBrl: number;
  prevWeights: Record<string, number>;
}

interface NativaWorkspaceProps {
  initialProjects: NativaProject[];
  initialEvidence: EvidenceRecord[];
}

type ModuleTab =
  | 'dashboard'
  | 'territorial'
  | 'biologia'
  | 'clima'
  | 'simulador'
  | 'mercado'
  | 'relatorio'
  | 'monitoramento'
  | 'configuracoes';

const NAV_ITEMS: { id: ModuleTab; label: string; moduleTag: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Visão Geral', moduleTag: 'Painel', icon: LayoutDashboard },
  { id: 'territorial', label: 'Diagnóstico Territorial', moduleTag: 'Módulo 1', icon: Compass },
  { id: 'biologia', label: 'Biologia & Biblioteca', moduleTag: 'Módulo 2', icon: BookOpen },
  { id: 'clima', label: 'Inteligência Climática', moduleTag: 'Módulo 3', icon: CloudRain },
  { id: 'mercado', label: 'Mercado SP & Políticas', moduleTag: 'Módulo 4', icon: Building2 },
  { id: 'simulador', label: 'Simulador de Portfólios', moduleTag: 'Módulo 5', icon: BarChart3 },
  { id: 'relatorio', label: 'Relatório PDF / Excel', moduleTag: 'Módulo 6', icon: FileCheck2 },
  { id: 'monitoramento', label: 'Monitoramento Anual', moduleTag: 'Módulo 7', icon: Activity },
  { id: 'configuracoes', label: 'Configurações & Perfil', moduleTag: 'BioVerum · A11y', icon: Settings },
];

const LOCAL_STORAGE_KEY = 'nativa_offline_projects_v1';
const PROFILE_STORAGE_KEY = 'nativa_bioverum_profile_v1';
const PREFS_STORAGE_KEY = 'nativa_ui_prefs_v1';

export default function NativaWorkspace({
  initialProjects,
  initialEvidence,
}: NativaWorkspaceProps) {
  const [projects, setProjects] = useState<NativaProject[]>(initialProjects);
  const [activeProjectId, setActiveProjectId] = useState<string>(initialProjects[0]?.id ?? '');
  const [evidenceRecords, setEvidenceRecords] = useState<EvidenceRecord[]>(initialEvidence);
  const [activeTab, setActiveTab] = useState<ModuleTab>('dashboard');
  // Modo Especialista é o modo principal/padrão da plataforma
  const [specialistMode, setSpecialistMode] = useState<boolean>(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Perfil institucional padrão: BioVerum
  const [userOrg, setUserOrg] = useState<UserOrgProfile>(DEFAULT_BIOVERUM_PROFILE);
  const [accessibility, setAccessibility] = useState<AccessibilityPreferences>(
    DEFAULT_ACCESSIBILITY_PREFS
  );

  // Live Climate State
  const [liveClimateByProject, setLiveClimateByProject] = useState<Record<string, ClimateAnalysisResult>>({});
  const [loadingClimate, setLoadingClimate] = useState(false);
  const [climateNotice, setClimateNotice] = useState<string | null>(null);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [impactBaseline, setImpactBaseline] = useState<ImpactBaselineSnapshot | null>(null);
  const silentSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Restore offline saved projects, BioVerum profile, and accessibility preferences
  useEffect(() => {
    try {
      setIsOffline(typeof navigator !== 'undefined' && !navigator.onLine);
      const savedProfile = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (savedProfile) {
        const parsedProfile = JSON.parse(savedProfile) as Partial<UserOrgProfile>;
        if (parsedProfile && parsedProfile.orgName) {
          setUserOrg((prev) => ({ ...prev, ...parsedProfile }));
        }
      }

      const savedPrefs = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (savedPrefs) {
        const parsedPrefs = JSON.parse(savedPrefs) as {
          specialistMode?: boolean;
          accessibility?: Partial<AccessibilityPreferences>;
        };
        if (typeof parsedPrefs.specialistMode === 'boolean') {
          setSpecialistMode(parsedPrefs.specialistMode);
        }
        if (parsedPrefs.accessibility) {
          setAccessibility((prev) => ({ ...prev, ...parsedPrefs.accessibility }));
        }
      }

      const saved = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as NativaProject[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProjects((prev) => {
            const byId = new Map(prev.map((p) => [p.id, p]));
            parsed.forEach((p) => {
              const upgradedBranding =
                p.consultancyBranding?.companyName ===
                'Consultoria Ambiental Demonstrativa — NATIVA Piloto'
                  ? {
                      ...p.consultancyBranding,
                      companyName: 'BioVerum — Inteligência & Consultoria Bioeconômica',
                      technicalLead: 'Equipe Técnica BioVerum',
                      creaOrCrBio: 'CREA / CRBio — BioVerum',
                    }
                  : p.consultancyBranding;
              byId.set(p.id, { ...p, consultancyBranding: upgradedBranding });
            });
            return Array.from(byId.values());
          });
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  // Apply accessibility attributes & root font scaling to <html>
  useEffect(() => {
    const html = document.documentElement;
    const scaleMap: Record<AccessibilityPreferences['fontScale'], string> = {
      normal: '100%',
      large: '108%',
      xlarge: '116%',
    };
    html.style.fontSize = scaleMap[accessibility.fontScale] ?? '100%';
    html.dataset.a11yContrast = accessibility.highContrast ? 'high' : 'normal';
    html.dataset.a11yColorblind = accessibility.colorblindSafe ? 'true' : 'false';
    html.dataset.a11yMotion = accessibility.reducedMotion ? 'reduce' : 'normal';
    html.dataset.a11ySpacing = accessibility.wideSpacing ? 'wide' : 'normal';
    html.dataset.a11yFocus = accessibility.strongFocus ? 'strong' : 'normal';
  }, [accessibility]);

  function handleChangeSpecialistMode(nextSpecialist: boolean) {
    setSpecialistMode(nextSpecialist);
    try {
      window.localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ specialistMode: nextSpecialist, accessibility })
      );
    } catch {
      // ignore storage errors
    }
  }

  function handleChangeAccessibility(nextA11y: AccessibilityPreferences) {
    setAccessibility(nextA11y);
    try {
      window.localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ specialistMode, accessibility: nextA11y })
      );
    } catch {
      // ignore storage errors
    }
  }

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );

  // Species list with human-confirmed scientific evidence applied
  const effectiveSpeciesList = useMemo(
    () => applyConfirmedEvidenceToSpecies(NATIVE_SPECIES, evidenceRecords),
    [evidenceRecords]
  );

  const speciesById = useMemo(
    () => Object.fromEntries(effectiveSpeciesList.map((s) => [s.id, s])),
    [effectiveSpeciesList]
  );

  // Active climate (live NASA POWER if fetched, else transparent deterministic regional baseline)
  const activeClimate = useMemo(() => {
    const key = `${activeProject.id}:${activeProject.property.latitude.toFixed(2)}:${activeProject.property.longitude.toFixed(2)}:${activeProject.property.biome}:${activeProject.property.environment.floodRegime}:${activeProject.property.environment.fireHistory}`;
    if (liveClimateByProject[key]) return liveClimateByProject[key];
    return generateBaselineClimateAnalysis(activeProject.property, effectiveSpeciesList);
  }, [activeProject, effectiveSpeciesList, liveClimateByProject]);

  // Deferred inputs keep typing & slider dragging 60fps smooth even at 10,000 Monte Carlo trajectories
  const simInputs = useMemo(
    () => ({
      property: activeProject.property,
      climate: activeClimate,
      config: activeProject.simulationConfig,
      evidence: evidenceRecords,
    }),
    [activeProject.property, activeClimate, activeProject.simulationConfig, evidenceRecords]
  );
  const deferredSimInputs = useDeferredValue(simInputs);

  // Master live portfolio simulation
  const simulation = useMemo(
    () =>
      runPortfolioSimulation(
        deferredSimInputs.property,
        deferredSimInputs.climate,
        deferredSimInputs.config,
        NATIVE_SPECIES,
        deferredSimInputs.evidence
      ),
    [deferredSimInputs]
  );

  const persistProject = useCallback(
    async (updated: NativaProject, silent = false) => {
      setProjects((prev) => {
        const exists = prev.some((p) => p.id === updated.id);
        const nextList = exists ? prev.map((p) => (p.id === updated.id ? updated : p)) : [updated, ...prev];
        try {
          window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextList));
        } catch {
          // ignore quota error
        }
        return nextList;
      });

      const sendPut = async () => {
        try {
          const res = await fetch(`/api/projects/${encodeURIComponent(updated.id)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updated),
          });
          if (!silent) {
            setSaveToast(
              res.ok
                ? 'Projeto salvo no servidor e sincronizado localmente.'
                : 'Salvo localmente (modo offline).'
            );
            setTimeout(() => setSaveToast(null), 3200);
          }
        } catch {
          setIsOffline(true);
          if (!silent) {
            setSaveToast('Salvo localmente (offline) — sincronizará quando a conexão retornar.');
            setTimeout(() => setSaveToast(null), 3200);
          }
        }
      };

      if (silentSaveTimerRef.current) {
        clearTimeout(silentSaveTimerRef.current);
        silentSaveTimerRef.current = null;
      }

      if (silent) {
        silentSaveTimerRef.current = setTimeout(() => {
          void sendPut();
        }, 550);
      } else {
        await sendPut();
      }
    },
    []
  );

  function mutateActiveProject(mutator: (proj: NativaProject) => NativaProject, auditAction?: string, auditDetails?: string) {
    const next = mutator(activeProject);
    const withAudit: NativaProject = auditAction
      ? {
          ...next,
          updatedAt: new Date().toISOString(),
          auditLog: [
            {
              id: `aud-${Date.now()}`,
              timestamp: new Date().toISOString(),
              actor: userOrg.userName,
              action: auditAction,
              details: auditDetails ?? auditAction,
            },
            ...next.auditLog,
          ],
        }
      : { ...next, updatedAt: new Date().toISOString() };
    void persistProject(withAudit, true);
  }

  async function handleFetchLiveClimate() {
    setLoadingClimate(true);
    setClimateNotice(null);
    const p = activeProject.property;
    const key = `${activeProject.id}:${p.latitude.toFixed(2)}:${p.longitude.toFixed(2)}:${p.biome}:${p.environment.floodRegime}:${p.environment.fireHistory}`;
    try {
      const qs = new URLSearchParams({
        lat: String(p.latitude),
        lng: String(p.longitude),
        biome: p.biome,
        altitudeM: String(p.environment.altitudeM),
        floodRegime: p.environment.floodRegime,
        fireHistory: p.environment.fireHistory,
      });
      const res = await fetch(`/api/climate?${qs.toString()}`);
      const json = await res.json();
      if (json.climate) {
        setLiveClimateByProject((prev) => ({ ...prev, [key]: json.climate }));
        setClimateNotice(
          json.unavailableNotice ??
            (json.cached
              ? 'Série NASA POWER carregada do cache institucional.'
              : 'Série histórica 1991–2024 obtida ao vivo da API NASA POWER.')
        );
      }
    } catch {
      setClimateNotice('Sem conectividade para NASA POWER. Mantendo série regional demonstrativa offline.');
    } finally {
      setLoadingClimate(false);
    }
  }

  function handleUpdateProperty(nextProp: PropertyProfile) {
    mutateActiveProject((p) => ({
      ...p,
      property: nextProp,
      simulationConfig: {
        ...p.simulationConfig,
        manualWeights: null,
      },
    }));
  }

  function handleUpdateConfig(nextCfg: SimulationConfig) {
    mutateActiveProject((p) => ({ ...p, simulationConfig: nextCfg }));
  }

  function captureImpactSnapshot(triggerLabel: string) {
    setImpactBaseline({
      triggerLabel,
      prevNpvBrl: simulation.financial.npvBrl,
      prevLossPct: simulation.monteCarlo.simulatedLossFrequencyPct,
      prevCapexBrl: simulation.financial.initialInvestmentBrl,
      prevWeights: { ...simulation.weights },
    });
  }

  function handleToggleFloodRegime() {
    const nextRegime =
      activeProject.property.environment.floodRegime === 'terra_firme'
        ? 'inundacao_periodica'
        : 'terra_firme';
    captureImpactSnapshot(
      nextRegime === 'inundacao_periodica'
        ? 'Mudança Hidrológica: Terra Firme → Várzea / Inundação Periódica'
        : 'Mudança Hidrológica: Várzea → Terra Firme'
    );
    mutateActiveProject(
      (p) => ({
        ...p,
        property: {
          ...p.property,
          environment: { ...p.property.environment, floodRegime: nextRegime },
        },
        simulationConfig: { ...p.simulationConfig, manualWeights: null },
      }),
      'ALTERACAO_HIDROLOGIA',
      `Regime hidrológico alternado para ${nextRegime === 'terra_firme' ? 'Terra Firme' : 'Várzea / Inundação Periódica'}.`
    );
  }

  function handleTriggerClimateCrisis() {
    captureImpactSnapshot('Choque de Crise Climática (+2,5 °C, -25% Chuva e Choque de Mercado)');
    mutateActiveProject(
      (p) => ({
        ...p,
        simulationConfig: {
          ...p.simulationConfig,
          climateScenario: CLIMATE_CRISIS_SCENARIO,
          manualWeights: null,
        },
      }),
      'SIMULACAO_CRISE_CLIMATICA',
      'Botão "Simular uma crise climática" acionado (+2,5 °C, -25% chuva, seca prolongada, choque de mercado).'
    );
  }

  function handleResetReferenceScenario() {
    setImpactBaseline(null);
    mutateActiveProject(
      (p) => ({
        ...p,
        simulationConfig: {
          ...p.simulationConfig,
          climateScenario: DEFAULT_REFERENCE_SCENARIO,
          manualWeights: null,
        },
      }),
      'RESTAURACAO_CENARIO',
      'Retornado ao cenário climático de referência.'
    );
  }

  function handleApplyCerradoPreset(presetId: string) {
    if (presetId === 'referencia' || presetId === 'otimizado') {
      setImpactBaseline(null);
    } else {
      const labelMap: Record<string, string> = {
        precip_menos_20: 'Estresse Cerrado: -20% Precipitação',
        queda_precos_20: 'Choque Comercial: -20% Preços de Mercado',
        restricao_capital: 'Restrição Orçamentária: Capital reduzido para R$ 55.000',
      };
      captureImpactSnapshot(labelMap[presetId] ?? `Cenário Cerrado (${presetId})`);
    }
    if (presetId === 'restricao_capital') {
      mutateActiveProject(
        (p) => ({
          ...p,
          property: { ...p.property, availableCapitalBrl: 55000 },
          simulationConfig: { ...p.simulationConfig, climateScenario: DEFAULT_REFERENCE_SCENARIO, manualWeights: null },
        }),
        'PRESET_CERRADO',
        'Cenário Cerrado com restrição de capital (R$ 55.000) aplicado.'
      );
      return;
    }
    if (presetId === 'otimizado') {
      mutateActiveProject(
        (p) => ({
          ...p,
          property: { ...p.property, availableCapitalBrl: 95000 },
          simulationConfig: {
            ...p.simulationConfig,
            objective: 'equilibrio',
            climateScenario: DEFAULT_REFERENCE_SCENARIO,
            manualWeights: null,
          },
        }),
        'PRESET_CERRADO',
        'Portfólio otimizado do Cerrado (DF) restaurado.'
      );
      return;
    }
    const found = PRESET_SCENARIOS.find((s) => s.id === presetId) ?? DEFAULT_REFERENCE_SCENARIO;
    mutateActiveProject(
      (p) => ({
        ...p,
        property: { ...p.property, availableCapitalBrl: 95000 },
        simulationConfig: { ...p.simulationConfig, climateScenario: found, manualWeights: null },
      }),
      'PRESET_CERRADO',
      `Cenário "${found.name}" aplicado.`
    );
  }

  function handleCreateNewProject() {
    const id = `proj-${Date.now()}`;
    const template = structuredClone(activeProject);
    const created: NativaProject = {
      ...template,
      id,
      organizationId: userOrg.orgId,
      isDemo: false,
      demoTag: undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      property: {
        ...template.property,
        id: `prop-${Date.now()}`,
        name: `Novo Projeto Bioeconômico (${projects.length + 1})`,
      },
      monitoringPlots: [],
      versions: [],
      auditLog: [
        {
          id: `aud-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: userOrg.userName,
          action: 'CRIACAO_PROJETO',
          details: 'Novo projeto criado na organização ativa.',
        },
      ],
    };
    void persistProject(created);
    setActiveProjectId(id);
    setActiveTab('territorial');
  }

  async function handleAddEvidence(record: EvidenceRecord) {
    setEvidenceRecords((prev) => [record, ...prev]);
    try {
      await fetch('/api/evidence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      });
    } catch {
      // keep local state if offline
    }
  }

  async function handleUpdateEvidenceStatus(id: string, status: 'pendente' | 'confirmado' | 'rejeitado') {
    setEvidenceRecords((prev) =>
      prev.map((e) =>
        e.id === id
          ? { ...e, status, confirmedBy: userOrg.userName, confirmedAt: new Date().toISOString() }
          : e
      )
    );
    mutateActiveProject(
      (p) => p,
      'VALIDACAO_EVIDENCIA',
      `Evidência ${id} marcada como ${status.toUpperCase()} por ${userOrg.userName}.`
    );
    try {
      await fetch('/api/evidence', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status, confirmedBy: userOrg.userName }),
      });
    } catch {
      // keep local state
    }
  }

  function handleSaveSnapshot(label: string) {
    mutateActiveProject(
      (p) => ({
        ...p,
        versions: [
          {
            id: `ver-${Date.now()}`,
            createdAt: new Date().toISOString(),
            label,
            author: userOrg.userName,
            npvBrl: simulation.financial.npvBrl,
            capexBrl: simulation.financial.initialInvestmentBrl,
            lossFrequencyPct: simulation.monteCarlo.simulatedLossFrequencyPct,
            weights: simulation.weights,
            scenarioName: p.simulationConfig.climateScenario.name,
          },
          ...p.versions,
        ],
      }),
      'VERSAO_SALVA',
      `Versão "${label}" registrada (VPL R$ ${simulation.financial.npvBrl.toLocaleString('pt-BR')}).`
    );
    setSaveToast(`Versão "${label}" salva no histórico do projeto.`);
    setTimeout(() => setSaveToast(null), 3000);
  }

  const activeNavItem = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F5F3EB] text-[#242E2B]">
      {/* Mobile Sidebar Backdrop Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Institutional Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] lg:w-64 transform bg-[#123B30] text-white shadow-xl lg:shadow-none transition-transform duration-200 ease-out lg:static lg:translate-x-0 flex flex-col ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#D5AC62]" />
              <span className="font-serif-editorial text-xl font-semibold tracking-wide text-white">NATIVA</span>
            </div>
            <p className="text-[10px] uppercase tracking-widest text-[#DCE9DC]/75 mt-0.5">
              Bioeconomia Florestal
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded p-1 text-white/70 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Project Switcher */}
        <div className="border-b border-white/10 px-4 py-3 space-y-2">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#DCE9DC]/75">
            <span>Projeto Ativo</span>
            <button
              type="button"
              onClick={handleCreateNewProject}
              className="inline-flex items-center gap-1 text-[#D5AC62] hover:underline font-medium normal-case"
            >
              <FolderPlus className="h-3 w-3" /> Novo
            </button>
          </div>
          <select
            value={activeProject.id}
            onChange={(e) => {
              setImpactBaseline(null);
              setActiveProjectId(e.target.value);
            }}
            className="w-full rounded border border-white/20 bg-[#0D2B23] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#D5AC62]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.demoTag ?? p.property.name}
              </option>
            ))}
          </select>
        </div>

        {/* 7 Integrated Modules Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-white/15 text-white font-semibold'
                    : 'text-[#DCE9DC]/80 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#D5AC62]' : 'text-[#DCE9DC]/70'}`} />
                <div className="min-w-0">
                  <div className="text-xs truncate">{item.label}</div>
                  <div className="text-[10px] text-[#DCE9DC]/55">{item.moduleTag}</div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Organization & Settings Footer (BioVerum) */}
        <div className="border-t border-white/10 p-4 space-y-2.5 text-xs">
          <button
            type="button"
            onClick={() => {
              setActiveTab('configuracoes');
              setMobileMenuOpen(false);
            }}
            className={`flex w-full items-center justify-between gap-2 rounded px-2.5 py-2 text-left transition-colors ${
              activeTab === 'configuracoes'
                ? 'bg-white/20 ring-1 ring-[#D5AC62]/60'
                : 'bg-white/8 hover:bg-white/14'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#D5AC62] font-serif-editorial text-xs font-bold text-[#123B30]">
                {userOrg.orgName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-white truncate">{userOrg.orgName}</div>
                <div className="text-[10px] text-[#DCE9DC]/75 truncate">{userOrg.userName}</div>
              </div>
            </div>
            <Settings className="h-3.5 w-3.5 text-[#D5AC62] shrink-0" />
          </button>
          <div className="text-[10px] text-[#DCE9DC]/60 leading-snug">
            Integridade científica: todos os cálculos são reproduzíveis e auditáveis.
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Institutional Top Bar */}
        <header className="sticky top-0 z-30 border-b border-[#DFDDD3] bg-white/95 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 sm:px-5 lg:px-7">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#DFDDD3] text-[#123B30] hover:bg-[#F5F3EB]"
                aria-label="Abrir menu"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Mobile Brand & Active Module Indicator */}
              <div className="lg:hidden min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 shrink-0 rounded-xs bg-[#D5AC62]" />
                  <span className="font-serif-editorial text-base font-semibold leading-none text-[#123B30]">
                    NATIVA
                  </span>
                  <span className="text-[10px] text-[#5A635F] truncate">
                    · {userOrg.orgName}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-[#242E2B] truncate max-w-[175px] sm:max-w-xs">
                  {activeNavItem.label}
                </div>
              </div>

              <div className="text-xs text-[#5A635F] hidden lg:block">
                Fluxo: <span className="text-[#123B30] font-medium">Propriedade → Biologia → Clima → Mercado SP → Portfólio → PDF → Monitoramento</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {isOffline && (
                <span className="inline-flex items-center gap-1 rounded bg-[#F8EBE4] px-2 py-1 text-[11px] font-medium text-[#B66B42]">
                  <WifiOff className="h-3 w-3" />
                  <span className="hidden sm:inline">Modo offline</span>
                </span>
              )}

              {/* BioVerum Profile & Settings Shortcut Button */}
              <button
                type="button"
                onClick={() => setActiveTab('configuracoes')}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  activeTab === 'configuracoes'
                    ? 'border-[#123B30] bg-[#123B30] text-white'
                    : 'border-[#DFDDD3] bg-[#F5F3EB] text-[#123B30] hover:bg-[#DCE9DC]/50'
                }`}
                title="Abrir perfil BioVerum, modo de exibição e acessibilidade"
              >
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-xs bg-[#123B30] text-[9px] font-bold text-[#D5AC62]">
                  {userOrg.orgName.slice(0, 2).toUpperCase()}
                </span>
                <span className="hidden sm:inline font-semibold">{userOrg.orgName}</span>
                <Settings className="h-3.5 w-3.5 opacity-80" />
              </button>

              <button
                type="button"
                onClick={() => void persistProject(activeProject)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#123B30] bg-white px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#123B30] hover:bg-[#DCE9DC]/40"
                aria-label="Salvar projeto"
              >
                <Save className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Salvar</span>
              </button>
            </div>
          </div>

          {/* Mobile & Tablet Thumb-Friendly Module Switcher Strip */}
          <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-[#EFECE4] bg-[#FAF9F5] px-3.5 py-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#123B30] text-white shadow-xs'
                      : 'border border-[#DFDDD3] bg-white text-[#242E2B] hover:bg-[#F5F3EB]'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#D5AC62]' : 'text-[#456B4F]'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {saveToast && (
          <div className="bg-[#123B30] px-4 sm:px-6 py-2 text-xs text-white text-center font-medium">
            {saveToast}
          </div>
        )}

        {/* Subtle notice ONLY when secondary Simplified Mode was manually enabled inside Settings */}
        {!specialistMode && (
          <div className="border-b border-[#DFDDD3] bg-[#DCE9DC]/55 px-3.5 py-1.5 sm:px-5 lg:px-7 text-xs text-[#123B30]">
            <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Modo Simplificado (Apresentação ao Produtor)</strong> ativo nas Configurações.
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('configuracoes')}
                  className="underline hover:text-[#456B4F]"
                >
                  Configurações
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeSpecialistMode(true)}
                  className="font-semibold underline hover:text-[#456B4F]"
                >
                  Voltar ao Modo Principal ({userOrg.orgName}) →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="flex-1 p-3.5 sm:p-5 lg:p-7 max-w-[1440px] w-full mx-auto min-w-0">
          {activeTab === 'dashboard' && (
            <DashboardModule
              project={activeProject}
              climate={activeClimate}
              simulation={simulation}
              speciesById={speciesById}
              specialistMode={specialistMode}
              impactBaseline={impactBaseline}
              onDismissImpactBaseline={() => setImpactBaseline(null)}
              onToggleSpecialistMode={() => handleChangeSpecialistMode(!specialistMode)}
              onNavigate={(tab) => setActiveTab(tab as ModuleTab)}
              onToggleFloodRegime={handleToggleFloodRegime}
              onTriggerClimateCrisis={handleTriggerClimateCrisis}
              onResetReferenceScenario={handleResetReferenceScenario}
              onApplyCerradoPreset={handleApplyCerradoPreset}
              onSwitchDemoProject={(id) => {
                if (projects.some((p) => p.id === id)) {
                  setImpactBaseline(null);
                  setActiveProjectId(id);
                }
              }}
            />
          )}

          {activeTab === 'territorial' && (
            <TerritorialModule
              property={activeProject.property}
              monitoringPlots={activeProject.monitoringPlots}
              specialistMode={specialistMode}
              onEnableSpecialistMode={() => handleChangeSpecialistMode(true)}
              onChangeProperty={handleUpdateProperty}
              onRefreshClimate={handleFetchLiveClimate}
            />
          )}

          {activeTab === 'biologia' && (
            <BiologyLibraryModule
              speciesList={effectiveSpeciesList}
              evidenceRecords={evidenceRecords}
              specialistMode={specialistMode}
              onEnableSpecialistMode={() => handleChangeSpecialistMode(true)}
              onAddEvidence={handleAddEvidence}
              onUpdateEvidenceStatus={handleUpdateEvidenceStatus}
            />
          )}

          {activeTab === 'clima' && (
            <ClimateModule
              climate={activeClimate}
              scenario={activeProject.simulationConfig.climateScenario}
              loadingLive={loadingClimate}
              liveNotice={climateNotice}
              specialistMode={specialistMode}
              onEnableSpecialistMode={() => handleChangeSpecialistMode(true)}
              onFetchLiveClimate={handleFetchLiveClimate}
              onChangeScenario={(sc) =>
                handleUpdateConfig({ ...activeProject.simulationConfig, climateScenario: sc })
              }
            />
          )}

          {activeTab === 'mercado' && (
            <MarketPolicyModule
              property={activeProject.property}
              simulation={simulation}
              speciesList={effectiveSpeciesList}
              specialistMode={specialistMode}
              onEnableSpecialistMode={() => handleChangeSpecialistMode(true)}
            />
          )}

          {activeTab === 'simulador' && (
            <PortfolioSimulatorModule
              property={activeProject.property}
              config={activeProject.simulationConfig}
              simulation={simulation}
              speciesById={speciesById}
              specialistMode={specialistMode}
              onEnableSpecialistMode={() => handleChangeSpecialistMode(true)}
              onChangeConfig={handleUpdateConfig}
              onTriggerClimateCrisis={handleTriggerClimateCrisis}
              onResetReferenceScenario={handleResetReferenceScenario}
              onSaveSnapshot={handleSaveSnapshot}
            />
          )}

          {activeTab === 'relatorio' && (
            <ReportModule
              project={activeProject}
              climate={activeClimate}
              simulation={simulation}
              speciesById={speciesById}
              evidenceRecords={evidenceRecords}
              specialistMode={specialistMode}
              onEnableSpecialistMode={() => handleChangeSpecialistMode(true)}
              onUpdateBranding={(branding) =>
                mutateActiveProject((p) => ({ ...p, consultancyBranding: branding }))
              }
            />
          )}

          {activeTab === 'monitoramento' && (
            <MonitoringModule
              project={activeProject}
              speciesList={effectiveSpeciesList}
              specialistMode={specialistMode}
              onEnableSpecialistMode={() => handleChangeSpecialistMode(true)}
              onUpdatePlots={(plots) =>
                mutateActiveProject(
                  (p) => ({ ...p, monitoringPlots: plots }),
                  'ATUALIZACAO_PARCELAS',
                  `Parcelas permanentes atualizadas (${plots.length} parcelas registradas).`
                )
              }
              onRestoreVersion={(weights) => {
                handleUpdateConfig({ ...activeProject.simulationConfig, manualWeights: weights });
                setActiveTab('simulador');
              }}
            />
          )}

          {activeTab === 'configuracoes' && (
            <SettingsModule
              profile={userOrg}
              specialistMode={specialistMode}
              accessibility={accessibility}
              onSaveProfile={(nextProfile) => {
                setUserOrg(nextProfile);
                try {
                  window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
                } catch {
                  // ignore storage errors
                }
                const fullCompanyTitle = nextProfile.orgSubtitle
                  ? `${nextProfile.orgName} — ${nextProfile.orgSubtitle}`
                  : nextProfile.orgName;
                mutateActiveProject(
                  (p) => ({
                    ...p,
                    organizationId: nextProfile.orgId,
                    consultancyBranding: {
                      companyName: fullCompanyTitle,
                      technicalLead: nextProfile.userName,
                      creaOrCrBio: nextProfile.creaOrCrBio,
                      logoDataUrl: nextProfile.logoDataUrl ?? p.consultancyBranding?.logoDataUrl,
                    },
                  }),
                  'ATUALIZACAO_PERFIL_CONSULTORIA',
                  `Perfil institucional atualizado para ${fullCompanyTitle} (${nextProfile.userName}).`
                );
                setSaveToast(`Perfil ${nextProfile.orgName} salvo e sincronizado com os relatórios.`);
                setTimeout(() => setSaveToast(null), 3000);
              }}
              onChangeSpecialistMode={handleChangeSpecialistMode}
              onChangeAccessibility={handleChangeAccessibility}
            />
          )}
        </main>
      </div>
    </div>
  );
}
