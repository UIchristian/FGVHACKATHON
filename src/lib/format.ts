import type { BuyerClassification, DataProvenance, EvidenceGrade } from '@/types/nativa';

export function formatBrl(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (compact && Math.abs(value) >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (compact && Math.abs(value) >= 100_000) {
    return `R$ ${(value / 1_000).toFixed(1).replace('.', ',')} k`;
  }
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
}

export function formatNumber(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPct(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${formatNumber(value, decimals)}%`;
}

export const PROVENANCE_META: Record<DataProvenance, { label: string; colorClass: string; desc: string }> = {
  observado: {
    label: 'Observado',
    colorClass: 'bg-[#DCE9DC] text-[#123B30] border-[#456B4F]/30',
    desc: 'Dado medido diretamente em campo ou estação oficial.',
  },
  literatura: {
    label: 'Literatura',
    colorClass: 'bg-[#E8F1EC] text-[#123B30] border-[#123B30]/20',
    desc: 'Extraído de publicação científica ou boletim técnico institucional.',
  },
  modelo: {
    label: 'Modelo',
    colorClass: 'bg-[#EEF2F6] text-[#242E2B] border-[#242E2B]/20',
    desc: 'Estimado matematicamente pelos modelos auditáveis da NATIVA.',
  },
  usuario: {
    label: 'Usuário',
    colorClass: 'bg-[#F5EFE0] text-[#7A5416] border-[#D5AC62]/50',
    desc: 'Parâmetro informado ou ajustado diretamente pelo responsável técnico.',
  },
  hipotetico: {
    label: 'Hipotético',
    colorClass: 'bg-[#F8EBE4] text-[#8A4221] border-[#B66B42]/40',
    desc: 'Cenário de estresse ou hipótese de validação sem probabilidade calibrada.',
  },
  demonstrativo: {
    label: 'Demonstrativo',
    colorClass: 'bg-[#F5F3EB] text-[#5C5647] border-[#B66B42]/30',
    desc: 'Valor demonstrativo calibrável — substituir por levantamento local.',
  },
};

export const EVIDENCE_GRADE_META: Record<EvidenceGrade, { label: string; colorClass: string; desc: string }> = {
  A: {
    label: 'Grau A',
    colorClass: 'bg-[#123B30] text-white',
    desc: 'Dados locais de campo, comparáveis e validados.',
  },
  B: {
    label: 'Grau B',
    colorClass: 'bg-[#456B4F] text-white',
    desc: 'Estudos regionais com condições edafoclimáticas semelhantes.',
  },
  C: {
    label: 'Grau C',
    colorClass: 'bg-[#D5AC62] text-[#242E2B]',
    desc: 'Estudos experimentais ou de outras regiões com limitações relevantes.',
  },
  D: {
    label: 'Grau D',
    colorClass: 'bg-[#B66B42] text-white',
    desc: 'Hipóteses, extrapolações ou parâmetros demonstrativos.',
  },
};

export const BUYER_CLASS_META: Record<BuyerClassification, { label: string; colorClass: string }> = {
  confirmado_documental: {
    label: '1. Confirmado Documentalmente',
    colorClass: 'bg-[#123B30] text-white',
  },
  historico_identificado: {
    label: '2. Comprador Histórico Identificado',
    colorClass: 'bg-[#456B4F] text-white',
  },
  afinidade_industrial: {
    label: '3. Potencial por Afinidade Industrial',
    colorClass: 'bg-[#D5AC62]/30 text-[#5C4410] border border-[#D5AC62]',
  },
  a_validar: {
    label: '4. Canal Comercial a Validar',
    colorClass: 'bg-[#F5F3EB] text-[#5A5347] border border-[#242E2B]/20',
  },
};
