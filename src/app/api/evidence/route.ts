import { NextResponse } from 'next/server';
import type { EvidenceRecord } from '@/types/nativa';
import { computeDeltaPercent, computeLnRR } from '@/engine/evidence';
import { listEvidence, upsertEvidence } from '@/lib/storage';

export async function GET() {
  return NextResponse.json({ evidence: listEvidence() });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<EvidenceRecord>;
    if (!body.speciesId || !body.title || typeof body.treatmentMean !== 'number' || typeof body.controlMean !== 'number') {
      return NextResponse.json(
        { error: 'Campos obrigatórios: speciesId, title, treatmentMean e controlMean.' },
        { status: 400 }
      );
    }

    const record: EvidenceRecord = {
      id: body.id ?? `ev-${Date.now()}`,
      speciesId: body.speciesId,
      title: body.title,
      authors: body.authors ?? 'Não informado',
      year: body.year ?? new Date().getFullYear(),
      journal: body.journal ?? 'Fonte informada pelo usuário',
      doi: body.doi,
      url: body.url,
      sourceRepository: body.sourceRepository ?? 'Upload Manual',
      treatment: body.treatment ?? 'Tratamento experimental',
      control: body.control ?? 'Controle',
      independentVar: body.independentVar ?? 'Manejo / Ambiente',
      dependentVar: body.dependentVar ?? 'yieldPerHaKg',
      treatmentMean: body.treatmentMean,
      controlMean: body.controlMean,
      treatmentSd: body.treatmentSd,
      controlSd: body.controlSd,
      sampleSize: body.sampleSize,
      durationMonths: body.durationMonths,
      unit: body.unit ?? 'unidade padrão',
      location: body.location ?? 'Local não informado',
      environmentalConditions: body.environmentalConditions ?? 'Não especificado',
      genotype: body.genotype,
      pageOrTable: body.pageOrTable ?? 'Não informado',
      stage: body.stage ?? 'saf',
      evidenceGrade: body.evidenceGrade ?? 'C',
      provenance: body.provenance ?? 'literatura',
      deltaPct: computeDeltaPercent(body.treatmentMean, body.controlMean),
      lnRR: computeLnRR(body.treatmentMean, body.controlMean),
      // Human-in-the-loop gate: ALWAYS starts as pending until explicitly confirmed!
      status: 'pendente',
    };

    const saved = upsertEvidence(record);
    return NextResponse.json({ evidence: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao registrar evidência.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      id: string;
      status: 'pendente' | 'confirmado' | 'rejeitado';
      confirmedBy?: string;
    };
    const existing = listEvidence().find((e) => e.id === body.id);
    if (!existing) {
      return NextResponse.json({ error: 'Evidência não encontrada.' }, { status: 404 });
    }
    const updated: EvidenceRecord = {
      ...existing,
      status: body.status,
      confirmedBy: body.confirmedBy ?? 'Responsável Técnico',
      confirmedAt: new Date().toISOString(),
    };
    upsertEvidence(updated);
    return NextResponse.json({ evidence: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao atualizar status da evidência.' },
      { status: 500 }
    );
  }
}
