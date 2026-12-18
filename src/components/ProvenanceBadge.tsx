'use client';

import React, { useState } from 'react';
import type { DataProvenance, EvidenceGrade } from '@/types/nativa';
import { EVIDENCE_GRADE_META, PROVENANCE_META } from '@/lib/format';
import { BookOpen, ChevronDown, ChevronUp, Info } from 'lucide-react';

export function ProvenancePill({
  provenance,
  source,
  compact = false,
}: {
  provenance: DataProvenance;
  source?: string;
  compact?: boolean;
}) {
  const meta = PROVENANCE_META[provenance];
  return (
    <span
      title={source ? `${meta.desc} — Fonte: ${source}` : meta.desc}
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium leading-none ${meta.colorClass}`}
    >
      {!compact && <Info className="h-2.5 w-2.5 shrink-0 opacity-75" />}
      {meta.label}
    </span>
  );
}

export function EvidenceGradeBadge({ grade }: { grade: EvidenceGrade }) {
  const meta = EVIDENCE_GRADE_META[grade];
  return (
    <span
      title={meta.desc}
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold tracking-wide leading-none ${meta.colorClass}`}
    >
      {meta.label}
    </span>
  );
}

export function MethodologyAccordion({
  title = 'Metodologia, Equações e Limitações Auditáveis',
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="nativa-panel overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs sm:text-sm font-semibold text-[#123B30] hover:bg-[#F5F3EB]/60 transition-colors"
      >
        <span className="flex items-center gap-2 min-w-0">
          <BookOpen className="h-4 w-4 shrink-0 text-[#456B4F]" />
          <span className="leading-snug">{title}</span>
        </span>
        {open ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
      </button>
      {open && (
        <div className="border-t border-[#DFDDD3] bg-[#FAF9F5] px-4 sm:px-5 py-4 text-xs leading-relaxed text-[#242E2B] space-y-3 break-words overflow-x-auto">
          {children}
        </div>
      )}
    </div>
  );
}
