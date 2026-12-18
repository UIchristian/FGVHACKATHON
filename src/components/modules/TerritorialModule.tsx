'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import type {
  FieldPhotoObservation,
  GeoJSONPolygon,
  MonitoringPlot,
  PropertyProfile,
} from '@/types/nativa';
import { ProvenancePill } from '@/components/ProvenanceBadge';
import { AlertCircle, Camera, FileUp, MapPin, ShieldCheck } from 'lucide-react';

const TerritorialMap = dynamic(() => import('@/components/TerritorialMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] items-center justify-center rounded-md border border-[#DFDDD3] bg-[#EAE7DD] text-xs text-[#5A635F]">
      Carregando mapa territorial interativo...
    </div>
  ),
});

interface TerritorialModuleProps {
  property: PropertyProfile;
  monitoringPlots: MonitoringPlot[];
  specialistMode: boolean;
  onEnableSpecialistMode?: () => void;
  onChangeProperty: (next: PropertyProfile) => void;
  onRefreshClimate: () => void;
}

/**
 * Parse GeoJSON or KML text into a GeoJSON Polygon (client-side, zero server dependency).
 */
function parseSpatialFile(filename: string, text: string): { polygon: GeoJSONPolygon; center?: [number, number] } | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
    const parsed = JSON.parse(text);
    const geom =
      parsed.type === 'FeatureCollection'
        ? parsed.features?.[0]?.geometry
        : parsed.type === 'Feature'
        ? parsed.geometry
        : parsed;
    if (geom?.type === 'Polygon' && Array.isArray(geom.coordinates?.[0])) {
      const pts = geom.coordinates[0] as [number, number][];
      const avgLng = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const avgLat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      return { polygon: geom, center: [avgLat, avgLng] };
    }
    if (geom?.type === 'MultiPolygon' && Array.isArray(geom.coordinates?.[0]?.[0])) {
      const ring = geom.coordinates[0][0] as [number, number][];
      const avgLng = ring.reduce((s, p) => s + p[0], 0) / ring.length;
      const avgLat = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      return { polygon: { type: 'Polygon', coordinates: [ring] }, center: [avgLat, avgLng] };
    }
  }

  if (lower.endsWith('.kml')) {
    const match = text.match(/<coordinates>([\s\S]*?)<\/coordinates>/i);
    if (match) {
      const pairs = match[1]
        .trim()
        .split(/\s+/)
        .map((tuple) => {
          const [lng, lat] = tuple.split(',').map(Number);
          return [lng, lat] as [number, number];
        })
        .filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat));
      if (pairs.length >= 3) {
        const avgLng = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
        const avgLat = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
        return { polygon: { type: 'Polygon', coordinates: [pairs] }, center: [avgLat, avgLng] };
      }
    }
  }

  return null;
}

export default function TerritorialModule({
  property,
  monitoringPlots,
  specialistMode,
  onEnableSpecialistMode,
  onChangeProperty,
  onRefreshClimate,
}: TerritorialModuleProps) {
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [photoCoverNote, setPhotoCoverNote] = useState('Vegetação secundária / pastagem degradada');
  const [photoDegNote, setPhotoDegNote] = useState('Sinais visuais moderados de compactação superficial');
  const [photoErosion, setPhotoErosion] = useState(false);
  const [photoWaterlog, setPhotoWaterlog] = useState(false);

  function updateField<K extends keyof PropertyProfile>(key: K, val: PropertyProfile[K]) {
    onChangeProperty({ ...property, [key]: val });
  }

  function updateSoil<K extends keyof PropertyProfile['soil']>(key: K, val: PropertyProfile['soil'][K]) {
    onChangeProperty({ ...property, soil: { ...property.soil, [key]: val } });
  }

  function updateEnv<K extends keyof PropertyProfile['environment']>(key: K, val: PropertyProfile['environment'][K]) {
    onChangeProperty({ ...property, environment: { ...property.environment, [key]: val } });
  }

  async function handleSpatialUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.kmz')) {
      setUploadStatus(
        'Arquivo KMZ detectado (compactado ZIP). Extraia o arquivo doc.kml interno ou exporte em GeoJSON/KML para leitura direta no navegador.'
      );
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseSpatialFile(file.name, text);
      if (!parsed) {
        setUploadStatus('Não foi possível localizar um polígono válido no arquivo KML/GeoJSON enviado.');
        return;
      }
      onChangeProperty({
        ...property,
        polygonGeoJson: parsed.polygon,
        latitude: parsed.center ? Number(parsed.center[0].toFixed(5)) : property.latitude,
        longitude: parsed.center ? Number(parsed.center[1].toFixed(5)) : property.longitude,
      });
      setUploadStatus(`Polígono importado com sucesso de "${file.name}" (${parsed.polygon.coordinates[0].length} vértices).`);
    } catch {
      setUploadStatus('Erro ao interpretar o arquivo espacial. Verifique a formatação GeoJSON/KML.');
    }
  }

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const obs: FieldPhotoObservation = {
        id: `photo-${Date.now()}`,
        filename: file.name,
        dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
        uploadedAt: new Date().toISOString(),
        visualCover: photoCoverNote,
        degradationSigns: photoDegNote,
        erosionDetected: photoErosion,
        waterloggingDetected: photoWaterlog,
        disclaimer:
          'Triagem visual preliminar apenas para cobertura vegetal, erosão e encharcamento. NUNCA estima pH, nutrientes ou fertilidade química do solo por fotografia.',
      };
      onChangeProperty({ ...property, photos: [obs, ...property.photos] });
    };
    reader.readAsDataURL(file);
  }

  // Diagnostic pendencies list (Section 7)
  const pendencies: string[] = [];
  if (property.soil.ph == null) pendencies.push('pH do solo (análise laboratorial ausente)');
  if (property.soil.organicMatterPct == null) pendencies.push('Matéria orgânica (%)');
  if (property.soil.ctcCmol == null) pendencies.push('Capacidade de troca catiônica — CTC (cmolc/dm³)');
  if (property.soil.baseSaturationPct == null) pendencies.push('Saturação por bases — V%');
  if (property.soil.aluminumCmol == null) pendencies.push('Alumínio trocável (Al³⁺)');
  if (property.soil.phosphorusMgDm3 == null) pendencies.push('Disponibilidade de Fósforo (P)');
  if (property.soil.potassiumMgDm3 == null) pendencies.push('Disponibilidade de Potássio (K)');
  if (property.soil.depthCm == null) pendencies.push('Profundidade efetiva do solo (cm)');
  if (!property.polygonGeoJson) pendencies.push('Perímetro georreferenciado (polígono/CAR)');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#456B4F]">Módulo 1</span>
          <h1 className="font-serif-editorial text-xl sm:text-2xl font-semibold text-[#123B30]">
            Diagnóstico Territorial, Edáfico e Ambiental
          </h1>
          <p className="text-xs text-[#5A635F]">
            Cadastre a propriedade por coordenadas, mapa, polígono ou KML/GeoJSON. Cada alteração recalcula elegibilidade de espécies, custos e clima.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefreshClimate}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md bg-[#123B30] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D2B23]"
        >
          <MapPin className="h-3.5 w-3.5" />
          Atualizar Clima para Coordenadas
        </button>
      </div>

      {/* Pending Diagnostics Banner (Full lab audit list in Specialist Mode; friendly concise note in Simplified) */}
      {pendencies.length > 0 && specialistMode && (
        <div className="rounded-lg border border-[#D5AC62] bg-[#FBF7EC] p-4 text-xs text-[#6B4E12]">
          <div className="flex items-center gap-2 font-semibold mb-1.5">
            <AlertCircle className="h-4 w-4 text-[#B66B42]" />
            Pendências de Diagnóstico Identificadas ({pendencies.length})
          </div>
          <p className="mb-1.5">
            Os dados ausentes abaixo NÃO foram inventados pelo sistema e aparecerão como pendências de validação no relatório técnico:
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {pendencies.map((item) => (
              <li key={item} className="rounded border border-[#D5AC62]/60 bg-white px-2 py-0.5 text-[11px]">
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Map + Spatial Upload */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="nativa-panel p-5 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#123B30]">Localização, Polígono e Exposição Ambiental</h2>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#123B30] bg-white px-2.5 py-1 text-xs font-medium text-[#123B30] hover:bg-[#F5F3EB]">
              <FileUp className="h-3.5 w-3.5" />
              Importar KML / GeoJSON
              <input
                type="file"
                accept=".geojson,.json,.kml,.kmz"
                onChange={handleSpatialUpload}
                className="hidden"
              />
            </label>
          </div>
          {uploadStatus && (
            <div className="rounded border border-[#456B4F]/30 bg-[#DCE9DC]/40 px-3 py-2 text-xs text-[#123B30]">
              {uploadStatus}
            </div>
          )}
          <TerritorialMap
            property={property}
            monitoringPlots={monitoringPlots}
            onSelectCoordinate={(lat, lng) => onChangeProperty({ ...property, latitude: lat, longitude: lng })}
            onUpdatePolygon={(polygon, areaHa) =>
              onChangeProperty({
                ...property,
                polygonGeoJson: polygon,
                restorationAreaHa: areaHa ?? property.restorationAreaHa,
              })
            }
          />
        </div>

        {/* Core Identification & Capital */}
        <div className="nativa-panel p-5 lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#123B30]">Cadastro da Propriedade e Recursos</h2>
            <ProvenancePill provenance="usuario" compact />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Nome do Projeto / Imóvel</label>
              <input
                className="nativa-input"
                value={property.name}
                onChange={(e) => updateField('name', e.target.value)}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Município</label>
              <input
                className="nativa-input"
                value={property.municipality}
                onChange={(e) => updateField('municipality', e.target.value)}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">UF</label>
              <input
                className="nativa-input"
                maxLength={2}
                value={property.state}
                onChange={(e) => updateField('state', e.target.value.toUpperCase())}
              />
            </div>

            {specialistMode && (
              <>
                <div>
                  <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    className="nativa-input font-mono-tabular"
                    value={property.latitude}
                    onChange={(e) => updateField('latitude', Number(e.target.value))}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    className="nativa-input font-mono-tabular"
                    value={property.longitude}
                    onChange={(e) => updateField('longitude', Number(e.target.value))}
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Bioma</label>
              <select
                className="nativa-input"
                value={property.biome}
                onChange={(e) => updateField('biome', e.target.value as PropertyProfile['biome'])}
              >
                <option value="amazonia">Amazônia</option>
                <option value="cerrado">Cerrado</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Enquadramento Legal</label>
              <select
                className="nativa-input"
                value={property.legalCategory}
                onChange={(e) => updateField('legalCategory', e.target.value as PropertyProfile['legalCategory'])}
              >
                <option value="reserva_legal">Reserva Legal (RL)</option>
                <option value="app">Área de Preservação Permanente (APP)</option>
                <option value="uso_alternativo">Área de Uso Alternativo</option>
                <option value="misto">Misto (RL + Uso Alternativo)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Área Total (ha)</label>
              <input
                type="number"
                min={0}
                step="0.5"
                className="nativa-input font-mono-tabular"
                value={property.totalAreaHa}
                onChange={(e) => updateField('totalAreaHa', Math.max(0, Number(e.target.value)))}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Área p/ Restauração (ha)</label>
              <input
                type="number"
                min={0}
                step="0.5"
                className="nativa-input font-mono-tabular font-semibold"
                value={property.restorationAreaHa}
                onChange={(e) => updateField('restorationAreaHa', Math.max(0, Number(e.target.value)))}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Capital Disponível (R$)</label>
              <input
                type="number"
                min={0}
                step="5000"
                className="nativa-input font-mono-tabular font-semibold"
                value={property.availableCapitalBrl}
                onChange={(e) => updateField('availableCapitalBrl', Math.max(0, Number(e.target.value)))}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Perfil da Propriedade</label>
              <select
                className="nativa-input"
                value={property.propertyType}
                onChange={(e) => updateField('propertyType', e.target.value as PropertyProfile['propertyType'])}
              >
                <option value="agricultura_familiar">Agricultura Familiar</option>
                <option value="media_propriedade">Média Propriedade</option>
                <option value="grande_propriedade">Grande Propriedade</option>
                <option value="assentamento">Assentamento Rural</option>
                <option value="cooperativa">Cooperativa / Associação</option>
              </select>
            </div>

            {specialistMode && (
              <>
                <div>
                  <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Dist. Beneficiadora (km)</label>
                  <input
                    type="number"
                    min={0}
                    className="nativa-input font-mono-tabular"
                    value={property.distanceProcessingKm}
                    onChange={(e) => updateField('distanceProcessingKm', Math.max(0, Number(e.target.value)))}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Dist. São Paulo (km)</label>
                  <input
                    type="number"
                    min={0}
                    className="nativa-input font-mono-tabular"
                    value={property.distanceSaoPauloKm}
                    onChange={(e) => updateField('distanceSaoPauloKm', Math.max(0, Number(e.target.value)))}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Edaphic + Environmental Characterization */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="nativa-panel p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#123B30]">
              {specialistMode ? 'Caracterização Edáfica Laboratorial (Solo)' : 'Condição Básica do Solo'}
            </h2>
            <span className="text-[11px] text-[#5A635F]">
              {specialistMode ? 'Campos vazios geram pendência formal' : 'Visão simplificada de campo'}
            </span>
          </div>
          <div className={`grid gap-3 ${specialistMode ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Textura da Terra</label>
              <select
                className="nativa-input"
                value={property.soil.texture ?? 'franco'}
                onChange={(e) => updateSoil('texture', e.target.value as PropertyProfile['soil']['texture'])}
              >
                <option value="arenoso">Arenoso (terra leve)</option>
                <option value="franco">Franco (terra mista / média)</option>
                <option value="argiloso">Argiloso (barro firme)</option>
                <option value="muito_argiloso">Muito Argiloso</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Drenagem da Água</label>
              <select
                className="nativa-input"
                value={property.soil.drainage}
                onChange={(e) => updateSoil('drainage', e.target.value as PropertyProfile['soil']['drainage'])}
              >
                <option value="bem_drenado">Bem drenado (não empoça)</option>
                <option value="moderada">Moderada</option>
                <option value="mal_drenado">Mal drenado (empoça fácil)</option>
              </select>
            </div>
            {specialistMode && (
              <>
                <div>
                  <label className="block text-[11px] font-medium text-[#5A635F] mb-1">pH (H₂O)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Pendente"
                    className="nativa-input font-mono-tabular"
                    value={property.soil.ph ?? ''}
                    onChange={(e) => updateSoil('ph', e.target.value === '' ? null : Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Matéria Org. (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Pendente"
                    className="nativa-input font-mono-tabular"
                    value={property.soil.organicMatterPct ?? ''}
                    onChange={(e) => updateSoil('organicMatterPct', e.target.value === '' ? null : Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5A635F] mb-1">CTC (cmolc/dm³)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Pendente"
                    className="nativa-input font-mono-tabular"
                    value={property.soil.ctcCmol ?? ''}
                    onChange={(e) => updateSoil('ctcCmol', e.target.value === '' ? null : Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5A635F] mb-1">V% (Bases)</label>
                  <input
                    type="number"
                    step="1"
                    placeholder="Pendente"
                    className="nativa-input font-mono-tabular"
                    value={property.soil.baseSaturationPct ?? ''}
                    onChange={(e) => updateSoil('baseSaturationPct', e.target.value === '' ? null : Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Al³⁺ (cmolc/dm³)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Pendente"
                    className="nativa-input font-mono-tabular"
                    value={property.soil.aluminumCmol ?? ''}
                    onChange={(e) => updateSoil('aluminumCmol', e.target.value === '' ? null : Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Fósforo P (mg/dm³)</label>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Pendente"
                    className="nativa-input font-mono-tabular"
                    value={property.soil.phosphorusMgDm3 ?? ''}
                    onChange={(e) => updateSoil('phosphorusMgDm3', e.target.value === '' ? null : Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Potássio K (mg/dm³)</label>
                  <input
                    type="number"
                    step="1"
                    placeholder="Pendente"
                    className="nativa-input font-mono-tabular"
                    value={property.soil.potassiumMgDm3 ?? ''}
                    onChange={(e) => updateSoil('potassiumMgDm3', e.target.value === '' ? null : Number(e.target.value))}
                  />
                </div>
              </>
            )}
          </div>
          {!specialistMode && onEnableSpecialistMode && (
            <div className="rounded border border-[#EAE8DF] bg-[#FAF9F5] p-3 text-xs text-[#5A635F] flex flex-wrap items-center justify-between gap-2">
              <span>Tem laudo químico de solo em mãos (pH, CTC, V%, P, K e Alumínio)?</span>
              <button
                type="button"
                onClick={onEnableSpecialistMode}
                className="font-semibold text-[#123B30] underline hover:text-[#456B4F]"
              >
                Preencher no Modo Especialista →
              </button>
            </div>
          )}
        </div>

        <div className="nativa-panel p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#123B30]">Caracterização Ambiental e Hidrológica</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Regime de Inundação</label>
              <select
                className="nativa-input font-medium"
                value={property.environment.floodRegime}
                onChange={(e) => updateEnv('floodRegime', e.target.value as PropertyProfile['environment']['floodRegime'])}
              >
                <option value="terra_firme">Terra Firme (sem inundação)</option>
                <option value="inundacao_periodica">Várzea / Inundação Periódica</option>
                <option value="alagado_permanente">Alagado Permanente / Igapó</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Histórico de Incêndios</label>
              <select
                className="nativa-input"
                value={property.environment.fireHistory}
                onChange={(e) => updateEnv('fireHistory', e.target.value as PropertyProfile['environment']['fireHistory'])}
              >
                <option value="nenhum">Nenhum registro recente</option>
                <option value="ocasional">Ocasional no entorno</option>
                <option value="frequente">Frequente na propriedade/entorno</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Disponibilidade Hídrica</label>
              <select
                className="nativa-input"
                value={property.environment.waterAvailability}
                onChange={(e) =>
                  updateEnv('waterAvailability', e.target.value as PropertyProfile['environment']['waterAvailability'])
                }
              >
                <option value="alta">Alta (irrigação de salvamento viável)</option>
                <option value="moderada">Moderada</option>
                <option value="baixa">Baixa (estritamente sequeiro)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Cobertura Vegetal Atual</label>
              <select
                className="nativa-input"
                value={property.environment.vegetationCover}
                onChange={(e) =>
                  updateEnv('vegetationCover', e.target.value as PropertyProfile['environment']['vegetationCover'])
                }
              >
                <option value="solo_exposto">Solo exposto / degradado</option>
                <option value="pastagem_degradada">Pastagem degradada</option>
                <option value="capoeira">Capoeira / regeneração inicial</option>
                <option value="cerrado_ralo">Cerrado ralo / savânico</option>
                <option value="floresta_secundaria">Floresta secundária</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Declividade (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                className="nativa-input font-mono-tabular"
                value={property.environment.slopePct}
                onChange={(e) => updateEnv('slopePct', Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5A635F] mb-1">Altitude (m)</label>
              <input
                type="number"
                min={0}
                className="nativa-input font-mono-tabular"
                value={property.environment.altitudeM}
                onChange={(e) => updateEnv('altitudeM', Number(e.target.value))}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Field Photo Upload & Strict Scientific Guardrail */}
      <div className="nativa-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#123B30]">Registro Fotográfico de Campo (Triagem Visual)</h2>
            <p className="text-xs text-[#5A635F]">
              Auxilia na documentação preliminar de cobertura vegetal, sinais de erosão e encharcamento.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded border border-[#123B30]/30 bg-[#DCE9DC]/40 px-2.5 py-1 text-[11px] font-medium text-[#123B30]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Restrição científica: fotos NUNCA estimam pH ou nutrientes químicos
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            className="nativa-input"
            value={photoCoverNote}
            onChange={(e) => setPhotoCoverNote(e.target.value)}
            placeholder="Descrição visual da cobertura"
          />
          <input
            className="nativa-input"
            value={photoDegNote}
            onChange={(e) => setPhotoDegNote(e.target.value)}
            placeholder="Sinais visuais de degradação"
          />
          <div className="flex items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={photoErosion} onChange={(e) => setPhotoErosion(e.target.checked)} />
              Erosão visual
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={photoWaterlog} onChange={(e) => setPhotoWaterlog(e.target.checked)} />
              Encharcamento
            </label>
          </div>
          <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#123B30] bg-white px-3 py-1.5 text-xs font-semibold text-[#123B30] hover:bg-[#F5F3EB]">
            <Camera className="h-3.5 w-3.5" />
            Anexar Fotografia
            <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
          </label>
        </div>

        {property.photos.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-2">
            {property.photos.map((ph) => (
              <div key={ph.id} className="rounded-md border border-[#DFDDD3] bg-[#FAF9F5] p-3 text-xs space-y-2">
                {ph.dataUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={ph.dataUrl} alt={ph.filename} className="h-28 w-full rounded object-cover" />
                )}
                <div className="font-semibold text-[#123B30] truncate">{ph.filename}</div>
                <p className="text-[#242E2B]">Cobertura: {ph.visualCover}</p>
                <p className="text-[#5A635F]">{ph.degradationSigns}</p>
                <div className="flex gap-2">
                  {ph.erosionDetected && (
                    <span className="rounded bg-[#F8EBE4] px-1.5 py-0.5 text-[10px] font-medium text-[#B66B42]">
                      Sinal de erosão
                    </span>
                  )}
                  {ph.waterloggingDetected && (
                    <span className="rounded bg-[#E6F0FA] px-1.5 py-0.5 text-[10px] font-medium text-[#2B6CB0]">
                      Sinal de encharcamento
                    </span>
                  )}
                </div>
                <p className="text-[10px] italic text-[#6B726E]">{ph.disclaimer}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
