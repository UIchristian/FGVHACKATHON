import { NextResponse } from 'next/server';
import { NATIVE_SPECIES } from '@/data/species';
import { buildClimateFromNasaPower, generateBaselineClimateAnalysis, type NasaPowerRawMonthly } from '@/engine/climate';
import type { Biome, PropertyProfile } from '@/types/nativa';

const climateCache = new Map<string, { expiresAt: number; payload: ReturnType<typeof generateBaselineClimateAnalysis> }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get('lat') ?? '-1.7219');
  const lng = Number(searchParams.get('lng') ?? '-48.8825');
  const biome = (searchParams.get('biome') === 'cerrado' ? 'cerrado' : 'amazonia') as Biome;
  const altitudeM = Number(searchParams.get('altitudeM') ?? (biome === 'cerrado' ? '1000' : '20'));
  const floodRegime = (searchParams.get('floodRegime') ?? 'terra_firme') as PropertyProfile['environment']['floodRegime'];
  const fireHistory = (searchParams.get('fireHistory') ?? 'ocasional') as PropertyProfile['environment']['fireHistory'];

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return NextResponse.json({ error: 'Coordenadas geográficas inválidas.' }, { status: 400 });
  }

  const stubProperty = {
    latitude: lat,
    longitude: lng,
    biome,
    environment: { altitudeM, floodRegime, fireHistory },
  } as PropertyProfile;

  const cacheKey = `${lat.toFixed(2)}:${lng.toFixed(2)}:${biome}:${floodRegime}:${fireHistory}`;
  const cached = climateCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ climate: cached.payload, cached: true });
  }

  try {
    const url =
      `https://power.larc.nasa.gov/api/temporal/monthly/point` +
      `?parameters=PRECTOTCORR,T2M,T2M_MIN,T2M_MAX,RH2M,WS2M,ALLSKY_SFC_SW_DWN` +
      `&community=AG&longitude=${lng.toFixed(4)}&latitude=${lat.toFixed(4)}&start=1991&end=2024&format=JSON`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    clearTimeout(timeout);

    if (res.ok) {
      const json = (await res.json()) as { properties?: { parameter?: NasaPowerRawMonthly } };
      const rawParams = json?.properties?.parameter;
      if (rawParams) {
        const parsed = buildClimateFromNasaPower(rawParams, stubProperty, NATIVE_SPECIES);
        if (parsed) {
          climateCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload: parsed });
          return NextResponse.json({ climate: parsed, cached: false });
        }
      }
    }
  } catch {
    // Graceful fallback when external NASA POWER API is offline or unreachable
  }

  const fallback = generateBaselineClimateAnalysis(stubProperty, NATIVE_SPECIES);
  return NextResponse.json({
    climate: fallback,
    cached: false,
    unavailableNotice:
      'NASA POWER indisponível no momento (rede ou tempo limite). Exibindo série regional demonstrativa claramente sinalizada; você pode tentar novamente ou inserir observações locais.',
  });
}
