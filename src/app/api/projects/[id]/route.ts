import { NextResponse } from 'next/server';
import type { NativaProject } from '@/types/nativa';
import { nativaProjectPayloadSchema } from '@/lib/schemas';
import { deleteProject, getProjectById, upsertProject } from '@/lib/storage';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const project = getProjectById(id);
  if (!project) {
    return NextResponse.json({ error: 'Projeto não encontrado.' }, { status: 404 });
  }
  return NextResponse.json({ project });
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const json = await request.json();
    const parsed = nativaProjectPayloadSchema.safeParse({ ...json, id });
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Payload de atualização inválido.',
          issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        },
        { status: 400 }
      );
    }
    const saved = upsertProject(parsed.data as unknown as NativaProject);
    return NextResponse.json({ project: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao atualizar projeto.' },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const ok = deleteProject(id);
  if (!ok) {
    return NextResponse.json({ error: 'Projeto não encontrado.' }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
