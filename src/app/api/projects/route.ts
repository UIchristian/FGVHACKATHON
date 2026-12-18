import { NextResponse } from 'next/server';
import type { NativaProject } from '@/types/nativa';
import { listProjects, upsertProject } from '@/lib/storage';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const orgId = searchParams.get('organizationId') ?? undefined;
  const projects = listProjects(orgId);
  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as NativaProject;
    if (!body?.id || !body?.property?.name) {
      return NextResponse.json({ error: 'Projeto inválido: id e nome da propriedade são obrigatórios.' }, { status: 400 });
    }
    const saved = upsertProject(body);
    return NextResponse.json({ project: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao salvar projeto.' },
      { status: 500 }
    );
  }
}
