'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { GeoJSONPolygon, MonitoringPlot, PropertyProfile } from '@/types/nativa';

interface TerritorialMapProps {
  property: PropertyProfile;
  monitoringPlots?: MonitoringPlot[];
  onSelectCoordinate?: (lat: number, lng: number) => void;
  onUpdatePolygon?: (polygon: GeoJSONPolygon | null, computedAreaHa?: number) => void;
  heightClass?: string;
}

/**
 * Shoelace geodesic approximation for polygon area in hectares.
 */
function estimatePolygonAreaHa(coords: [number, number][]): number {
  if (coords.length < 3) return 0;
  const meanLatRad = (coords.reduce((s, c) => s + c[0], 0) / coords.length) * (Math.PI / 180);
  const metersPerDegLat = 111132.92;
  const metersPerDegLng = 111319.49 * Math.cos(meanLatRad);

  let areaM2 = 0;
  for (let i = 0; i < coords.length; i++) {
    const j = (i + 1) % coords.length;
    const x1 = coords[i][1] * metersPerDegLng;
    const y1 = coords[i][0] * metersPerDegLat;
    const x2 = coords[j][1] * metersPerDegLng;
    const y2 = coords[j][0] * metersPerDegLat;
    areaM2 += x1 * y2 - x2 * y1;
  }
  return Number((Math.abs(areaM2) / 2 / 10000).toFixed(2));
}

export default function TerritorialMap({
  property,
  monitoringPlots = [],
  onSelectCoordinate,
  onUpdatePolygon,
  heightClass = 'h-[260px] sm:h-[340px]',
}: TerritorialMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const layerGroupRef = useRef<import('leaflet').LayerGroup | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  const [draftPoints, setDraftPoints] = useState<[number, number][]>([]);
  const drawModeRef = useRef(false);
  drawModeRef.current = drawMode;

  useEffect(() => {
    let active = true;
    async function initMap() {
      const L = await import('leaflet');
      if (!active || !containerRef.current || mapRef.current) return;

      const map = L.map(containerRef.current, {
        center: [property.latitude, property.longitude],
        zoom: 13,
        scrollWheelZoom: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;

      const ro =
        typeof ResizeObserver !== 'undefined' && containerRef.current
          ? new ResizeObserver(() => {
              map.invalidateSize();
            })
          : null;
      if (ro && containerRef.current) ro.observe(containerRef.current);

      map.on('click', (e: import('leaflet').LeafletMouseEvent) => {
        const lat = Number(e.latlng.lat.toFixed(5));
        const lng = Number(e.latlng.lng.toFixed(5));
        if (drawModeRef.current) {
          setDraftPoints((prev) => [...prev, [lat, lng]]);
        } else {
          onSelectCoordinate?.(lat, lng);
        }
      });

      return () => {
        ro?.disconnect();
      };
    }
    let cleanupObserver: (() => void) | undefined;
    void initMap().then((fn) => {
      cleanupObserver = fn;
    });
    return () => {
      active = false;
      cleanupObserver?.();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-render markers, polygon, and exposure circle whenever property or draft changes
  useEffect(() => {
    async function syncLayers() {
      const map = mapRef.current;
      const group = layerGroupRef.current;
      if (!map || !group) return;
      const L = await import('leaflet');

      group.clearLayers();

      // Center view smoothly if far from current view
      const currentCenter = map.getCenter();
      if (
        Math.abs(currentCenter.lat - property.latitude) > 0.05 ||
        Math.abs(currentCenter.lng - property.longitude) > 0.05
      ) {
        map.setView([property.latitude, property.longitude], 13);
      }

      // Environmental exposure overlay ring (fire / flood risk indicator)
      const exposureColor =
        property.environment.floodRegime !== 'terra_firme'
          ? '#2B6CB0'
          : property.environment.fireHistory === 'frequente'
          ? '#B66B42'
          : '#456B4F';

      L.circle([property.latitude, property.longitude], {
        radius: Math.max(250, Math.sqrt(Math.max(1, property.restorationAreaHa) * 10000 / Math.PI) * 1.4),
        color: exposureColor,
        weight: 1.5,
        dashArray: '5 4',
        fillColor: exposureColor,
        fillOpacity: 0.12,
      })
        .bindTooltip(
          `Exposição ambiental: ${
            property.environment.floodRegime !== 'terra_firme'
              ? 'Várzea / Inundação periódica'
              : property.environment.fireHistory === 'frequente'
              ? 'Histórico frequente de fogo no entorno'
              : 'Terra firme — risco moderado'
          }`
        )
        .addTo(group);

      // Saved GeoJSON polygon
      if (property.polygonGeoJson?.coordinates?.[0]?.length) {
        const latLngs = property.polygonGeoJson.coordinates[0].map(
          ([lng, lat]) => [lat, lng] as [number, number]
        );
        L.polygon(latLngs, {
          color: '#123B30',
          weight: 2,
          fillColor: '#456B4F',
          fillOpacity: 0.28,
        })
          .bindPopup(
            `<strong>${property.name}</strong><br/>Área restauração: ${property.restorationAreaHa} ha<br/>Bioma: ${property.biome.toUpperCase()}`
          )
          .addTo(group);
      }

      // Draft polygon vertices while drawing
      if (draftPoints.length > 0) {
        draftPoints.forEach((pt, idx) => {
          L.circleMarker(pt, {
            radius: 5,
            color: '#B66B42',
            fillColor: '#D5AC62',
            fillOpacity: 1,
          })
            .bindTooltip(`Vértice ${idx + 1}`)
            .addTo(group);
        });
        if (draftPoints.length >= 2) {
          L.polyline(draftPoints, { color: '#B66B42', weight: 2, dashArray: '4 4' }).addTo(group);
        }
      }

      // Property headquarters marker
      L.circleMarker([property.latitude, property.longitude], {
        radius: 7,
        color: '#FFFFFF',
        weight: 2,
        fillColor: '#123B30',
        fillOpacity: 1,
      })
        .bindPopup(
          `<strong>${property.municipality} / ${property.state}</strong><br/>Lat: ${property.latitude.toFixed(4)}, Lng: ${property.longitude.toFixed(4)}`
        )
        .addTo(group);

      // Monitoring plots
      monitoringPlots.forEach((plot) => {
        L.circleMarker([plot.latitude, plot.longitude], {
          radius: 5,
          color: '#123B30',
          weight: 1.5,
          fillColor: '#D5AC62',
          fillOpacity: 0.95,
        })
          .bindTooltip(`Parcela ${plot.code} (${plot.measurements.length} medições)`)
          .addTo(group);
      });
    }
    syncLayers();
  }, [property, monitoringPlots, draftPoints]);

  function finishPolygon() {
    if (draftPoints.length < 3) return;
    const closed = [...draftPoints, draftPoints[0]];
    const geoJson: GeoJSONPolygon = {
      type: 'Polygon',
      coordinates: [closed.map(([lat, lng]) => [lng, lat])],
    };
    const areaHa = estimatePolygonAreaHa(draftPoints);
    onUpdatePolygon?.(geoJson, areaHa > 0.1 ? areaHa : undefined);
    setDraftPoints([]);
    setDrawMode(false);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[#456B4F] font-medium">
          {drawMode
            ? `Modo desenho ativo (${draftPoints.length} vértices): clique no mapa para marcar o perímetro.`
            : 'Clique no mapa para atualizar coordenadas ou ative o desenho de polígono.'}
        </span>
        <div className="flex items-center gap-2">
          {!drawMode ? (
            <button
              type="button"
              onClick={() => {
                setDraftPoints([]);
                setDrawMode(true);
              }}
              className="rounded border border-[#123B30] bg-white px-2.5 py-1 text-xs font-medium text-[#123B30] hover:bg-[#DCE9DC]/40"
            >
              Desenhar polígono
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={draftPoints.length < 3}
                onClick={finishPolygon}
                className="rounded bg-[#123B30] px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
              >
                Fechar polígono ({draftPoints.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftPoints([]);
                  setDrawMode(false);
                }}
                className="rounded border border-[#CFCBC0] bg-white px-2.5 py-1 text-xs text-[#242E2B]"
              >
                Cancelar
              </button>
            </>
          )}
          {property.polygonGeoJson && (
            <button
              type="button"
              onClick={() => onUpdatePolygon?.(null)}
              className="rounded border border-[#B66B42]/40 bg-white px-2.5 py-1 text-xs text-[#B66B42] hover:bg-[#B66B42]/10"
            >
              Limpar polígono
            </button>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        className={`w-full ${heightClass} overflow-hidden rounded-md border border-[#DFDDD3] bg-[#EAE7DD]`}
      />

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#5A635F]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#123B30]" /> Ponto da propriedade
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-[#123B30] bg-[#456B4F]/40" /> Polígono de restauração
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#D5AC62] border border-[#123B30]" /> Parcela permanente
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full border border-dashed border-[#B66B42]" /> Anel de exposição ambiental
        </span>
      </div>
    </div>
  );
}
