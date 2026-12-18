import { NextResponse } from 'next/server';
import type { NativaProject } from '@/types/nativa';
import { nativaProjectPayloadSchema } from '@/lib/schemas';
import { listProjects, upsertProject } from '@/lib/storage';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const orgId = searchParams.get('organizationId') ?? undefined;
  const projects = listProjects(orgId);
  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const parsed = nativaProjectPayloadSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Payload de projeto inválido.',
          issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        },
        { status: 400 }
      );
    }
    const saved = upsertProject(parsed.data as unknown as NativaProject);
    return NextResponse.json({ project: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao salvar projeto.' },
      { status: 500 }
    );
  }
}
