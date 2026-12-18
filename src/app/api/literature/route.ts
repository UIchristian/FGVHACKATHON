import { NextResponse } from 'next/server';

export interface LiteratureSearchItem {
  id: string;
  title: string;
  authors: string;
  year: number;
  journal: string;
  doi?: string;
  url?: string;
  citedByCount?: number;
  source: 'OpenAlex' | 'Crossref';
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get('q') ?? '').trim();
  const doi = (searchParams.get('doi') ?? '').trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');

  if (!query && !doi) {
    return NextResponse.json({ items: [], error: 'Informe um termo científico ou DOI.' }, { status: 400 });
  }

  const results: LiteratureSearchItem[] = [];
  const errors: string[] = [];

  // 1. DOI direct lookup via Crossref
  if (doi) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': 'NATIVA-Bioeconomia/1.0 (mailto:contato@nativa.bio.br)' },
      });
      clearTimeout(timeout);
      if (res.ok) {
        const json = (await res.json()) as {
          message?: {
            DOI?: string;
            title?: string[];
            author?: { given?: string; family?: string }[];
            'container-title'?: string[];
            issued?: { 'date-parts'?: number[][] };
            URL?: string;
            'is-referenced-by-count'?: number;
          };
        };
        const m = json.message;
        if (m) {
          results.push({
            id: `cr-${m.DOI ?? doi}`,
            title: m.title?.[0] ?? 'Sem título informado',
            authors:
              m.author?.slice(0, 5).map((a) => `${a.given ?? ''} ${a.family ?? ''}`.trim()).join(', ') ||
              'Autores não informados',
            year: m.issued?.['date-parts']?.[0]?.[0] ?? 0,
            journal: m['container-title']?.[0] ?? 'Periódico não informado',
            doi: m.DOI ?? doi,
            url: m.URL ?? `https://doi.org/${doi}`,
            citedByCount: m['is-referenced-by-count'],
            source: 'Crossref',
          });
        }
      } else {
        errors.push(`Crossref retornou status ${res.status} para DOI ${doi}.`);
      }
    } catch {
      errors.push('Crossref indisponível no momento (verifique conectividade).');
    }
  }

  // 2. OpenAlex academic search (official open API — zero scraping)
  if (query) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const oaUrl = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=8&sort=cited_by_count:desc`;
      const res = await fetch(oaUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'NATIVA-Bioeconomia/1.0 (mailto:contato@nativa.bio.br)' },
      });
      clearTimeout(timeout);
      if (res.ok) {
        const json = (await res.json()) as {
          results?: {
            id: string;
            display_name?: string;
            publication_year?: number;
            doi?: string;
            cited_by_count?: number;
            primary_location?: { source?: { display_name?: string }; landing_page_url?: string };
            authorships?: { author?: { display_name?: string } }[];
          }[];
        };
        for (const w of json.results ?? []) {
          const cleanDoi = w.doi?.replace(/^https?:\/\/doi\.org\//i, '');
          results.push({
            id: `oa-${w.id}`,
            title: w.display_name ?? 'Artigo sem título',
            authors:
              w.authorships?.slice(0, 4).map((a) => a.author?.display_name ?? '').filter(Boolean).join(', ') ||
              'Autores não listados',
            year: w.publication_year ?? 0,
            journal: w.primary_location?.source?.display_name ?? 'Repositório / Periódico',
            doi: cleanDoi,
            url: w.primary_location?.landing_page_url ?? w.doi ?? w.id,
            citedByCount: w.cited_by_count,
            source: 'OpenAlex',
          });
        }
      } else {
        errors.push(`OpenAlex retornou status ${res.status}.`);
      }
    } catch {
      errors.push('OpenAlex indisponível no momento (modo offline). Utilize importação BibTeX/RIS ou entrada manual.');
    }
  }

  return NextResponse.json({
    items: results,
    warnings: errors,
    integrityNotice:
      'A existência de um artigo ou DOI não garante validade direta do coeficiente para esta propriedade. Avalie condições edafoclimáticas, estágio da planta e confirme manualmente antes de aplicar ao modelo.',
  });
}
