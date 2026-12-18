import { NextResponse } from 'next/server';
import type { EvidenceRecord } from '@/types/nativa';
import { computeDeltaPercent, computeLnRR } from '@/engine/evidence';
import { evidenceCreateSchema, evidencePatchSchema } from '@/lib/schemas';
import { listEvidence, upsertEvidence } from '@/lib/storage';

export async function GET() {
  return NextResponse.json({ evidence: listEvidence() });
}

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const parsed = evidenceCreateSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Dados de evidência inválidos.',
          issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        },
        { status: 400 }
      );
    }
    const body = parsed.data as Partial<EvidenceRecord> & {
      speciesId: string;
      title: string;
      treatmentMean: number;
      controlMean: number;
    };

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
    const json = await request.json();
    const parsed = evidencePatchSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Payload de validação inválido.',
          issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        },
        { status: 400 }
      );
    }
    const body = parsed.data;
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
