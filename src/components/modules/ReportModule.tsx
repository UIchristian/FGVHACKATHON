'use client';

import React, { useState } from 'react';
import type {
  ClimateAnalysisResult,
  EvidenceRecord,
  NativaProject,
  PortfolioSimulationResult,
  SpeciesRecord,
} from '@/types/nativa';
import {
  exportBioeconomicPdf,
  exportSimulationCsv,
  exportSimulationExcel,
} from '@/engine/report';
import { SP_BUYER_CANDIDATES } from '@/data/markets';
import { BUYER_CLASS_META, formatBrl } from '@/lib/format';
import { Download, FileSpreadsheet, FileText, ImagePlus, Layers } from 'lucide-react';

interface ReportModuleProps {
  project: NativaProject;
  climate: ClimateAnalysisResult;
  simulation: PortfolioSimulationResult;
  speciesById: Record<string, SpeciesRecord>;
  evidenceRecords: EvidenceRecord[];
  specialistMode: boolean;
  onEnableSpecialistMode?: () => void;
  onUpdateBranding: (branding: NonNullable<NativaProject['consultancyBranding']>) => void;
}

const TECHNICAL_31_SECTIONS = [
  '1. Capa personalizada',
  '2. Identificação do projeto',
  '3. Resumo executivo',
  '4. Caracterização territorial',
  '5. Diagnóstico ambiental',
  '6. Caracterização do solo (com pendências)',
  '7. Histórico climático',
  '8. Riscos de seca, inundação e fogo',
  '9. Projeções e cenários climáticos',
  '10. Espécies avaliadas',
  '11. Fundamentação fisiológica e ecológica',
  '12. Espécies descartadas e justificativas',
  '13. Portfólio recomendado',
  '14. Alternativas de composição',
  '15. Densidade e espaçamento',
  '16. Calendário de implantação',
  '17. Curvas de crescimento',
  '18. Projeções de produtividade',
  '19. Análise financeira completa',
  '20. Análise de risco (Monte Carlo)',
  '21. Inteligência de mercado',
  '22. Produtos derivados',
  '23. Potenciais compradores em São Paulo',
  '24. Viabilidade logística',
  '25. Políticas públicas',
  '26. Condicionantes ambientais',
  '27. Plano de manejo',
  '28. Plano de monitoramento',
  '29. Limitações e incertezas',
  '30. Referências bibliográficas',
  '31. Anexo metodológico',
];

export default function ReportModule({
  project,
  climate,
  simulation,
  speciesById,
  evidenceRecords,
  specialistMode,
  onEnableSpecialistMode,
  onUpdateBranding,
}: ReportModuleProps) {
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const brand = project.consultancyBranding ?? {
    companyName: 'BioVerum — Inteligência & Consultoria Bioeconômica',
    technicalLead: 'Equipe Técnica BioVerum',
    creaOrCrBio: 'CREA / CRBio — BioVerum',
  };

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateBranding({ ...brand, logoDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }

  function handleDownloadPdf() {
    exportBioeconomicPdf(project, climate, simulation, speciesById, evidenceRecords);
    setExportMessage('Relatório técnico bioeconômico em PDF (2 camadas + 31 seções) gerado com os dados exatos da simulação atual.');
  }

  function handleDownloadExcel() {
    exportSimulationExcel(project, simulation, speciesById);
    setExportMessage('Planilha Excel (.xlsx) exportada com 4 abas (Resumo Executivo, Portfólio, Fluxo de Caixa e Testes de Estresse).');
  }

  function handleDownloadCsv() {
    exportSimulationCsv(project, simulation, speciesById);
    setExportMessage('Arquivo CSV auditável exportado com sucesso.');
  }

  const spIdsSelected = Object.keys(simulation.weights);
  const buyers = SP_BUYER_CANDIDATES.filter((b) => b.speciesIds.some((id) => spIdsSelected.includes(id)));
  const plantingMonths = climate.calendar.filter((m) => m.plantingRecommended).map((m) => m.label);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#456B4F]">Módulo 6</span>
          <h1 className="font-serif-editorial text-xl sm:text-2xl font-semibold text-[#123B30]">
            {specialistMode
              ? 'Relatório Técnico Bioeconômico (PDF, Excel e CSV)'
              : 'Resumo Executivo do Plantio (Pronto para PDF)'}
          </h1>
          <p className="text-xs text-[#5A635F]">
            {specialistMode
              ? 'Entregável comercial em duas camadas (Executiva + Técnica de 31 seções) sincronizado em tempo real com todos os cálculos da simulação.'
              : 'Baixe o plano completo com o que plantar, quanto investir, calendário de chuvas e compradores em São Paulo.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md bg-[#123B30] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D2B23]"
          >
            <Download className="h-3.5 w-3.5" />
            {specialistMode ? 'Exportar PDF Profissional (31 Seções)' : 'Baixar Plano em PDF'}
          </button>
          {specialistMode && (
            <>
              <button
                type="button"
                onClick={handleDownloadExcel}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md border border-[#123B30] bg-white px-3.5 py-2 text-xs font-semibold text-[#123B30] hover:bg-[#DCE9DC]/40"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md border border-[#CFCBC0] bg-white px-3.5 py-2 text-xs font-semibold text-[#242E2B] hover:bg-[#F5F3EB]"
              >
                <FileText className="h-3.5 w-3.5" />
                CSV
              </button>
            </>
          )}
        </div>
      </div>

      {exportMessage && (
        <div className="rounded-md border border-[#456B4F]/40 bg-[#DCE9DC]/45 px-4 py-2.5 text-xs font-medium text-[#123B30]">
          {exportMessage}
        </div>
      )}

      {/* Consultancy White-Label Branding (Specialist Mode) */}
      {specialistMode && (
        <div className="nativa-panel p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#123B30]">Personalização da Consultoria na Capa do Relatório</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4 text-xs">
            <div>
              <label className="block text-[11px] text-[#5A635F] mb-1">Nome da Consultoria</label>
              <input
                className="nativa-input"
                value={brand.companyName}
                onChange={(e) => onUpdateBranding({ ...brand, companyName: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#5A635F] mb-1">Responsável Técnico</label>
              <input
                className="nativa-input"
                value={brand.technicalLead}
                onChange={(e) => onUpdateBranding({ ...brand, technicalLead: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#5A635F] mb-1">CREA / CRBio / Registro</label>
              <input
                className="nativa-input"
                value={brand.creaOrCrBio}
                onChange={(e) => onUpdateBranding({ ...brand, creaOrCrBio: e.target.value })}
              />
            </div>
            <div className="flex items-end">
              <label className="w-full inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#123B30] bg-white px-3 py-2 text-xs font-semibold text-[#123B30] hover:bg-[#F5F3EB]">
                <ImagePlus className="h-3.5 w-3.5" />
                {brand.logoDataUrl ? 'Trocar Logotipo (PNG/JPG)' : 'Carregar Logotipo'}
                <input type="file" accept="image/png,image/jpeg" onChange={handleLogoUpload} className="hidden" />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Live Preview: Layer 1 Executive (+ Layer 2 Technical Structure in Specialist Mode) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={`nativa-panel p-5 space-y-4 ${specialistMode ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
          <div className="flex items-center justify-between border-b border-[#EAE8DF] pb-3">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#456B4F]">Camada 1 — Produtor & Decisor</span>
              <h2 className="font-serif-editorial text-lg font-semibold text-[#123B30]">Prévia Executiva ao Vivo</h2>
            </div>
            {brand.logoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={brand.logoDataUrl} alt="Logo consultoria" className="h-10 w-auto rounded border border-[#EAE8DF]" />
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
            <ExecBox
              q="O que plantar?"
              a={
                Object.entries(simulation.weights)
                  .sort((a, b) => b[1] - a[1])
                  .map(([id, w]) => `${speciesById[id]?.popularName} (${Math.round(w * 100)}%)`)
                  .join(', ') || 'Nenhuma espécie elegível'
              }
            />
            <ExecBox
              q="Onde e quanto plantar?"
              a={`${project.property.municipality}/${project.property.state} · ${simulation.effectiveAreaHa} ha (${project.property.environment.floodRegime === 'terra_firme' ? 'Terra Firme' : 'Várzea'})`}
            />
            <ExecBox
              q="Quando plantar?"
              a={plantingMonths.length > 0 ? `Janelas ideais: ${plantingMonths.join(', ')}` : 'Início da estação chuvosa local'}
            />
            <ExecBox
              q="Quanto investir?"
              a={`CAPEX: ${formatBrl(simulation.financial.initialInvestmentBrl)} · Capital de giro máx.: ${formatBrl(simulation.financial.workingCapitalNeededBrl)}`}
            />
            <ExecBox
              q="Quando começar a receber?"
              a={simulation.financial.firstRevenueYear ? `Ano ${simulation.financial.firstRevenueYear} após implantação` : 'Fora do horizonte simulado'}
            />
            <ExecBox
              q="Quanto pode render?"
              a={`VPL: ${formatBrl(simulation.financial.npvBrl)} · Mediana Monte Carlo (P50): ${formatBrl(simulation.monteCarlo.p50NpvBrl)}`}
            />
            <ExecBox
              q="Quais os principais riscos?"
              a={`Prejuízo simulado em ${simulation.monteCarlo.simulatedLossFrequencyPct}% das trajetórias · VaR 95%: ${formatBrl(simulation.monteCarlo.var95Brl)}`}
            />
            <ExecBox
              q="Para quem vender (SP)?"
              a={
                buyers
                  .slice(0, 2)
                  .map((b) => `${b.name} (${BUYER_CLASS_META[b.classification].label})`)
                  .join('; ') || 'Validar compradores regionais'
              }
            />
          </div>
        </div>

        {specialistMode && (
          <div className="nativa-panel p-5 lg:col-span-5 space-y-3">
            <div className="flex items-center gap-2 border-b border-[#EAE8DF] pb-3">
              <Layers className="h-4 w-4 text-[#456B4F]" />
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#456B4F]">Camada 2 — Consultoria & Financiador</span>
                <h2 className="text-sm font-semibold text-[#123B30]">Estrutura Técnica Completa (31 Seções no PDF)</h2>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-1 max-h-[340px] overflow-y-auto pr-1 text-[11px] text-[#242E2B]">
              {TECHNICAL_31_SECTIONS.map((sec) => (
                <div key={sec} className="flex items-center justify-between rounded bg-[#FAF9F5] px-2.5 py-1.5 border border-[#EFECE4]">
                  <span>{sec}</span>
                  <span className="text-[10px] font-semibold text-[#456B4F]">Incluída</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {!specialistMode && onEnableSpecialistMode && (
        <div className="rounded-lg border border-[#DFDDD3] bg-[#FAF9F5] px-4 py-3 text-xs text-[#5A635F] flex flex-wrap items-center justify-between gap-2">
          <span>Precisa personalizar capa com logotipo/CREA da consultoria ou exportar planilhas Excel (.xlsx) e CSV?</span>
          <button
            type="button"
            onClick={onEnableSpecialistMode}
            className="font-semibold text-[#123B30] underline hover:text-[#456B4F]"
          >
            Habilitar no Modo Especialista →
          </button>
        </div>
      )}
    </div>
  );
}

function ExecBox({ q, a }: { q: string; a: string }) {
  return (
    <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3 space-y-1">
      <div className="text-[11px] font-semibold text-[#123B30]">{q}</div>
      <div className="text-xs text-[#242E2B] leading-snug">{a}</div>
    </div>
  );
}
