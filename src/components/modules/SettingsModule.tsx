'use client';

import React, { useState } from 'react';
import {
  Building2,
  Check,
  Eye,
  ImagePlus,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Type,
  UserCheck,
} from 'lucide-react';

export interface UserOrgProfile {
  orgId: string;
  orgName: string;
  orgSubtitle: string;
  userName: string;
  email: string;
  creaOrCrBio: string;
  headquarters: string;
  role: string;
  logoDataUrl?: string;
}

export interface AccessibilityPreferences {
  fontScale: 'normal' | 'large' | 'xlarge';
  highContrast: boolean;
  colorblindSafe: boolean;
  reducedMotion: boolean;
  wideSpacing: boolean;
  strongFocus: boolean;
}

export const DEFAULT_BIOVERUM_PROFILE: UserOrgProfile = {
  orgId: 'org-bioverum',
  orgName: 'BioVerum',
  orgSubtitle: 'Inteligência & Consultoria Bioeconômica',
  userName: 'Equipe Técnica BioVerum',
  email: 'contato@bioverum.com.br',
  creaOrCrBio: 'CREA / CRBio — BioVerum',
  headquarters: 'São Paulo, SP · Operação Amazônia & Cerrado',
  role: 'Responsável Técnico (Edição + Aprovação Evidências)',
};

export const DEFAULT_ACCESSIBILITY_PREFS: AccessibilityPreferences = {
  fontScale: 'normal',
  highContrast: false,
  colorblindSafe: false,
  reducedMotion: false,
  wideSpacing: false,
  strongFocus: false,
};

interface SettingsModuleProps {
  profile: UserOrgProfile;
  specialistMode: boolean;
  accessibility: AccessibilityPreferences;
  onSaveProfile: (nextProfile: UserOrgProfile) => void;
  onChangeSpecialistMode: (isSpecialist: boolean) => void;
  onChangeAccessibility: (nextPrefs: AccessibilityPreferences) => void;
}

export default function SettingsModule({
  profile,
  specialistMode,
  accessibility,
  onSaveProfile,
  onChangeSpecialistMode,
  onChangeAccessibility,
}: SettingsModuleProps) {
  const [draftProfile, setDraftProfile] = useState<UserOrgProfile>(profile);
  const [savedNotice, setSavedNotice] = useState(false);

  const initials =
    draftProfile.orgName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'BV';

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const updated = { ...draftProfile, logoDataUrl: reader.result };
        setDraftProfile(updated);
        onSaveProfile(updated);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSaveProfile(draftProfile);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3000);
  }

  function updateA11y<K extends keyof AccessibilityPreferences>(
    key: K,
    val: AccessibilityPreferences[K]
  ) {
    onChangeAccessibility({ ...accessibility, [key]: val });
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#456B4F]">
            Configurações da Conta & Plataforma
          </span>
          <h1 className="font-serif-editorial text-xl sm:text-2xl font-semibold text-[#123B30]">
            Perfil Institucional ({profile.orgName}), Modo de Exibição & Acessibilidade
          </h1>
          <p className="text-xs text-[#5A635F]">
            Gerencie a identidade da consultoria nos relatórios e trilhas de auditoria, recursos de acessibilidade visual e o modo secundário de apresentação ao produtor.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded border border-[#123B30]/25 bg-[#DCE9DC]/45 px-3 py-1.5 text-[11px] font-semibold text-[#123B30]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Tenant Ativo: {profile.orgId}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* COLUNA ESQUERDA: PERFIL BIOVERUM */}
        <form
          onSubmit={handleProfileSubmit}
          className="nativa-panel p-4 sm:p-5 lg:col-span-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[#EAE8DF] pb-4">
            <div className="flex items-center gap-3 min-w-0">
              {draftProfile.logoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={draftProfile.logoDataUrl}
                  alt={draftProfile.orgName}
                  className="h-12 w-12 rounded-lg border border-[#DFDDD3] object-contain bg-white p-1 shrink-0"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#123B30] font-serif-editorial text-lg font-bold text-[#D5AC62]">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-[#123B30] truncate">
                    {draftProfile.orgName || 'BioVerum'}
                  </h2>
                  <span className="rounded bg-[#DCE9DC] px-2 py-0.5 text-[10px] font-semibold text-[#123B30]">
                    Organização Ativa
                  </span>
                </div>
                <p className="text-xs text-[#5A635F] truncate">
                  {draftProfile.orgSubtitle}
                </p>
              </div>
            </div>

            <label className="shrink-0 inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#123B30] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#123B30] hover:bg-[#F5F3EB]">
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{draftProfile.logoDataUrl ? 'Trocar Logo' : 'Logo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/svg+xml"
                onChange={handleLogoUpload}
                className="hidden"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">
                Organização / Consultoria
              </label>
              <input
                required
                className="nativa-input font-semibold"
                value={draftProfile.orgName}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, orgName: e.target.value })
                }
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">
                Especialidade / Subtítulo na Capa
              </label>
              <input
                className="nativa-input"
                value={draftProfile.orgSubtitle}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, orgSubtitle: e.target.value })
                }
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">
                Profissional Responsável (Auditoria)
              </label>
              <input
                required
                className="nativa-input"
                value={draftProfile.userName}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, userName: e.target.value })
                }
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">
                Registro Profissional (CREA / CRBio)
              </label>
              <input
                className="nativa-input font-mono-tabular"
                value={draftProfile.creaOrCrBio}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, creaOrCrBio: e.target.value })
                }
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">
                E-mail Institucional
              </label>
              <input
                type="email"
                className="nativa-input"
                value={draftProfile.email}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, email: e.target.value })
                }
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">
                Base & Biomas de Atuação
              </label>
              <input
                className="nativa-input"
                value={draftProfile.headquarters}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, headquarters: e.target.value })
                }
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">
                Perfil de Permissão na Sessão
              </label>
              <select
                className="nativa-input"
                value={draftProfile.role}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, role: e.target.value })
                }
              >
                <option>Responsável Técnico (Edição + Aprovação Evidências)</option>
                <option>Analista Bioeconômico BioVerum (Edição)</option>
                <option>Diretoria / Financiador (Leitura e Auditoria)</option>
              </select>
            </div>
          </div>

          <div className="rounded-md border border-[#EAE8DF] bg-[#FAF9F5] p-3 text-[11px] text-[#5A635F] space-y-1">
            <p className="flex items-center gap-1.5 font-medium text-[#123B30]">
              <Building2 className="h-3.5 w-3.5 text-[#456B4F]" />
              Integração Automática White-Label & Governança Multi-Tenant
            </p>
            <p>
              Ao salvar o perfil, o nome <strong>{draftProfile.orgName}</strong>, o responsável técnico, o registro CREA/CRBio e o logotipo são sincronizados automaticamente com a capa dos relatórios técnicos em PDF e com a trilha de auditoria.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setDraftProfile(DEFAULT_BIOVERUM_PROFILE);
                onSaveProfile(DEFAULT_BIOVERUM_PROFILE);
              }}
              className="text-xs text-[#5A635F] hover:text-[#123B30] underline"
            >
              Restaurar dados padrão BioVerum
            </button>

            <button
              type="submit"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md bg-[#123B30] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D2B23]"
            >
              {savedNotice ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#D5AC62]" />
                  Perfil BioVerum Salvo!
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  Salvar Perfil & Sincronizar Relatórios
                </>
              )}
            </button>
          </div>
        </form>

        {/* COLUNA DIREITA: ACESSIBILIDADE + MODO DE EXIBIÇÃO SECUNDÁRIO */}
        <div className="lg:col-span-6 space-y-6">
          {/* 1. ACESSIBILIDADE VISUAL E MOTORA */}
          <div className="nativa-panel p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE8DF] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#123B30] flex items-center gap-1.5">
                  <Eye className="h-4 w-4 text-[#456B4F]" />
                  Acessibilidade & Conforto de Leitura
                </h2>
                <p className="text-xs text-[#5A635F]">
                  Ajustes aplicados imediatamente em todos os gráficos, tabelas e formulários (salvos neste dispositivo).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onChangeAccessibility(DEFAULT_ACCESSIBILITY_PREFS)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5A635F] hover:text-[#123B30] underline"
              >
                <RotateCcw className="h-3 w-3" />
                Padrão
              </button>
            </div>

            {/* Escala de Fonte */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#123B30]">
                <Type className="h-3.5 w-3.5 text-[#456B4F]" />
                Tamanho do Texto na Interface
              </label>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {(
                  [
                    { id: 'normal', label: 'Padrão (100%)' },
                    { id: 'large', label: 'Ampliado (108%)' },
                    { id: 'xlarge', label: 'Grande (116%)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateA11y('fontScale', opt.id)}
                    className={`rounded-md border px-2.5 py-2 font-medium transition-colors ${
                      accessibility.fontScale === opt.id
                        ? 'border-[#123B30] bg-[#123B30] text-white'
                        : 'border-[#CFCBC0] bg-white text-[#242E2B] hover:bg-[#F5F3EB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Toggles de Acessibilidade */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-1">
              <A11yToggleCard
                checked={accessibility.highContrast}
                onChange={(v) => updateA11y('highContrast', v)}
                title="Alto Contraste"
                desc="Escurece textos secundários e bordas para uso em campo sob luz forte ou baixa visão."
              />
              <A11yToggleCard
                checked={accessibility.colorblindSafe}
                onChange={(v) => updateA11y('colorblindSafe', v)}
                title="Modo Daltonismo"
                desc="Adapta alertas verde/terracota para azul-petróleo e âmbar de luminância distinta."
              />
              <A11yToggleCard
                checked={accessibility.wideSpacing}
                onChange={(v) => updateA11y('wideSpacing', v)}
                title="Espaçamento de Leitura"
                desc="Amplia entrelinhas e espaçamento em tabelas densas e textos metodológicos."
              />
              <A11yToggleCard
                checked={accessibility.reducedMotion}
                onChange={(v) => updateA11y('reducedMotion', v)}
                title="Reduzir Animações"
                desc="Desativa transições visuais para conforto vestibular e economia de bateria."
              />
              <div className="sm:col-span-2">
                <A11yToggleCard
                  checked={accessibility.strongFocus}
                  onChange={(v) => updateA11y('strongFocus', v)}
                  title="Destaque Forte de Foco por Teclado (Tab)"
                  desc="Exibe contorno dourado/floresta reforçado no elemento focado durante navegação por teclado."
                />
              </div>
            </div>
          </div>

          {/* 2. MODO DE EXIBIÇÃO DA PLATAFORMA (ESPECIALISTA PADRÃO vs SIMPLIFICADO SECUNDÁRIO) */}
          <div className="nativa-panel p-4 sm:p-5 space-y-3">
            <div className="border-b border-[#EAE8DF] pb-3">
              <h2 className="text-sm font-semibold text-[#123B30] flex items-center gap-1.5">
                <Sliders className="h-4 w-4 text-[#456B4F]" />
                Modo de Exibição da Plataforma
              </h2>
              <p className="text-xs text-[#5A635F]">
                O <strong>Modo Especialista</strong> é a interface principal de trabalho da {profile.orgName}. Utilize o modo simplificado apenas quando desejar apresentar um resumo leigo diretamente ao produtor rural.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => onChangeSpecialistMode(true)}
                className={`rounded-lg border p-3.5 text-left transition-colors ${
                  specialistMode
                    ? 'border-2 border-[#123B30] bg-[#DCE9DC]/40'
                    : 'border-[#DFDDD3] bg-white hover:bg-[#FAF9F5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#123B30] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#456B4F]" />
                    Modo Especialista & Consultoria (Principal / Padrão)
                  </span>
                  {specialistMode && (
                    <span className="rounded bg-[#123B30] px-2 py-0.5 text-[10px] font-semibold text-white">
                      Ativo
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-[#5A635F]">
                  Exibe todos os motores quantitativos e científicos: Markowitz (λ, Σ), Monte Carlo (VaR/CVaR), FAO-56/SPI/Mann-Kendall, Gompertz/AIC, DerSimonian-Laird, laudo edáfico, ROI B2B e relatórios de 31 seções.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onChangeSpecialistMode(false)}
                className={`rounded-lg border p-3.5 text-left transition-colors ${
                  !specialistMode
                    ? 'border-2 border-[#123B30] bg-[#DCE9DC]/40'
                    : 'border-[#DFDDD3] bg-white hover:bg-[#FAF9F5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#123B30]">
                    Modo Simplificado (Apresentação ao Produtor / Campo)
                  </span>
                  {!specialistMode && (
                    <span className="rounded bg-[#123B30] px-2 py-0.5 text-[10px] font-semibold text-white">
                      Ativo
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-[#5A635F]">
                  Oculta matrizes, equações e parâmetros laboratoriais para reuniões rápidas com proprietários rurais ou associações comunitárias.
                </p>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function A11yToggleCard({
  checked,
  onChange,
  title,
  desc,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  title: string;
  desc: string;
}) {
  return (
    <label
      className={`flex items-start gap-2.5 rounded-md border p-3 cursor-pointer transition-colors ${
        checked
          ? 'border-[#123B30] bg-[#DCE9DC]/35'
          : 'border-[#EAE8DF] bg-[#FAF9F5] hover:border-[#CFCBC0]'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 accent-[#123B30]"
      />
      <div className="min-w-0">
        <div className="font-semibold text-[#123B30] leading-tight">{title}</div>
        <p className="text-[11px] text-[#5A635F] mt-0.5 leading-snug">{desc}</p>
      </div>
    </label>
  );
}
