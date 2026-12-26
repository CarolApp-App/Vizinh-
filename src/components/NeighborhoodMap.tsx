import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  LocateFixed,
  Minus,
  Plus,
  X,
  CheckCircle2,
  MapPin,
  Loader2,
  Lock,
} from 'lucide-react';
import {
  AlertCategory,
  AlertItem,
  CATEGORY_META,
  MonitoringRadius,
  RESOLVED_COLOR,
} from '../types/vizinho';
import {
  CategoryIcon,
  formatDistance,
  formatRelativeTime,
  getStatusLabel,
} from '../utils/formatters';
import { LatLngPoint } from '../utils/geo';

export type GeolocationStatus =
  | 'idle'
  | 'locating'
  | 'granted'
  | 'denied'
  | 'unavailable';

interface NeighborhoodMapProps {
  alerts: AlertItem[];
  center: LatLngPoint;
  radiusMeters: MonitoringRadius;
  locationStatus: GeolocationStatus;
  accuracyMeters: number | null;
  locationLabel: string;
  onRequestLocation: () => void;
  selectedAlertId: string | null;
  onSelectAlert: (id: string | null) => void;
  onVoteAlert: (id: string, vote: 'confirm' | 'active' | 'resolved' | 'false') => void;
  canResolveAlert?: (alert: AlertItem) => boolean;
  isDark: boolean;
  activeSos: boolean;
  fitVersion: number;
  className?: string;
}

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ESRI_FALLBACK_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';
const ESRI_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Source: Esri, TomTom, Garmin, OpenStreetMap';

// Static SVG icon paths matching Lucide category icons (safe: zero user-supplied HTML)
function getCategoryIconSvg(category: AlertCategory, resolved: boolean, isSos: boolean): string {
  if (resolved) {
    return '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="m9 11 3 3L22 4" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  if (isSos) {
    return '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round"/><path d="M12 9v4M12 17h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
  }
  switch (category) {
    case 'seguranca':
      return '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="currentColor" stroke-width="2.1" fill="none" stroke-linejoin="round"/><path d="M12 8v4M12 16h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
    case 'pets':
      return '<circle cx="11" cy="4" r="2" fill="currentColor"/><circle cx="18" cy="8" r="2" fill="currentColor"/><circle cx="20" cy="16" r="2" fill="currentColor"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z" stroke="currentColor" stroke-width="1.9" fill="none"/>';
    case 'obras':
      return '<path d="M2 18h20M4 18l2-10h12l2 10M8 8l1-4h6l1 4M6 13h12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
    case 'clima':
      return '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" stroke="currentColor" stroke-width="2.1" fill="none" stroke-linecap="round"/><path d="M16 14v6M8 14v6M12 16v6" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>';
    case 'servicos':
      return '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/>';
  }
}

function buildPinIcon(
  color: string,
  svgBody: string,
  isSelected: boolean,
  outsideRadius: boolean
): L.DivIcon {
  const scale = isSelected ? 'transform: scale(1.2);' : '';
  const opacity = outsideRadius ? 'opacity: 0.62;' : 'opacity: 1;';
  const ringWidth = isSelected ? '4px' : '2.5px';
  const html = `
    <div style="display:flex;flex-direction:column;align-items:center;${scale}${opacity}transition:transform 150ms ease;">
      <div style="width:36px;height:36px;border-radius:9999px;background:${color};color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 16px rgba(15,23,42,0.28);border:${ringWidth} solid #fff;">
        <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">${svgBody}</svg>
      </div>
      <div style="width:10px;height:10px;background:${color};margin-top:-5px;transform:rotate(45deg);border-radius:1px;"></div>
    </div>
  `;
  return L.divIcon({
    html,
    className: 'vizinho-leaflet-pin',
    iconSize: [40, 44],
    iconAnchor: [20, 41],
  });
}

function buildUserIcon(activeSos: boolean): L.DivIcon {
  const mainColor = activeSos ? '#EF4444' : '#0F766E';
  const haloBg = activeSos ? 'rgba(239,68,68,0.22)' : 'rgba(15,118,110,0.20)';
  const pulseRing = activeSos
    ? '<span class="animate-sos-ring" style="position:absolute;width:54px;height:54px;border-radius:9999px;border:2px solid #EF4444;"></span>'
    : '';
  const html = `
    <div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
      ${pulseRing}
      <div style="width:36px;height:36px;border-radius:9999px;background:${haloBg};display:flex;align-items:center;justify-content:center;">
        <div style="width:16px;height:16px;border-radius:9999px;background:${mainColor};border:2.5px solid #fff;box-shadow:0 2px 8px rgba(15,23,42,0.35);"></div>
      </div>
    </div>
  `;
  return L.divIcon({
    html,
    className: 'vizinho-user-marker',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

export const NeighborhoodMap: React.FC<NeighborhoodMapProps> = ({
  alerts,
  center,
  radiusMeters,
  locationStatus,
  accuracyMeters,
  locationLabel,
  onRequestLocation,
  selectedAlertId,
  onSelectAlert,
  onVoteAlert,
  canResolveAlert,
  isDark,
  activeSos,
  fitVersion,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const radiusCircleRef = useRef<L.Circle | null>(null);
  const privacyHaloRef = useRef<L.Circle | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectAlertRef = useRef(onSelectAlert);
  const [tileFallbackUsed, setTileFallbackUsed] = useState(false);

  onSelectAlertRef.current = onSelectAlert;

  const selectedAlert = useMemo(
    () => alerts.find((a) => a.id === selectedAlertId) ?? null,
    [alerts, selectedAlertId]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom: radiusMeters === 500 ? 15 : radiusMeters === 1000 ? 14 : 13,
      zoomControl: false,
      attributionControl: true,
    });

    map.attributionControl.setPrefix('');

    const layerGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = layerGroup;

    map.on('click', () => {
      onSelectAlertRef.current(null);
    });

    mapRef.current = map;

    // Ensure proper tile sizing after responsive layout paints
    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      radiusCircleRef.current = null;
      privacyHaloRef.current = null;
      userMarkerRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Load keyless OpenStreetMap tiles (with automatic Esri World Street Map fallback on error)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const tileUrl = tileFallbackUsed ? ESRI_FALLBACK_TILES : OSM_TILES;
    const attribution = tileFallbackUsed ? ESRI_ATTRIBUTION : OSM_ATTRIBUTION;

    const layer = L.tileLayer(tileUrl, {
      attribution,
      maxZoom: 19,
      crossOrigin: true,
    });

    let errorCount = 0;
    layer.on('tileerror', () => {
      errorCount += 1;
      if (!tileFallbackUsed && errorCount >= 3) {
        setTileFallbackUsed(true);
      }
    });

    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [tileFallbackUsed]);

  // Update user marker, monitoring radius circle, and privacy halo
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const latLng: L.LatLngExpression = [center.lat, center.lng];
    const strokeColor = activeSos ? '#EF4444' : isDark ? '#2DD4BF' : '#0F766E';
    const fillColor = activeSos ? '#EF4444' : '#0F766E';

    if (!radiusCircleRef.current) {
      radiusCircleRef.current = L.circle(latLng, {
        radius: radiusMeters,
        color: strokeColor,
        weight: activeSos ? 2.5 : 2,
        opacity: activeSos ? 0.85 : 0.65,
        dashArray: activeSos ? undefined : '6 6',
        fillColor,
        fillOpacity: activeSos ? 0.12 : isDark ? 0.14 : 0.07,
        interactive: false,
      }).addTo(map);
    } else {
      radiusCircleRef.current.setLatLng(latLng);
      radiusCircleRef.current.setRadius(radiusMeters);
      radiusCircleRef.current.setStyle({
        color: strokeColor,
        weight: activeSos ? 2.5 : 2,
        opacity: activeSos ? 0.85 : 0.65,
        dashArray: activeSos ? undefined : '6 6',
        fillColor,
        fillOpacity: activeSos ? 0.12 : isDark ? 0.14 : 0.07,
      });
    }

    if (!privacyHaloRef.current) {
      privacyHaloRef.current = L.circle(latLng, {
        radius: 120,
        color: strokeColor,
        weight: 1,
        opacity: 0.35,
        fillColor,
        fillOpacity: activeSos ? 0.22 : 0.15,
        interactive: false,
      }).addTo(map);
    } else {
      privacyHaloRef.current.setLatLng(latLng);
      privacyHaloRef.current.setStyle({
        color: strokeColor,
        fillColor,
        fillOpacity: activeSos ? 0.22 : 0.15,
      });
    }

    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker(latLng, {
        icon: buildUserIcon(activeSos),
        interactive: false,
        zIndexOffset: 600,
      }).addTo(map);
    } else {
      userMarkerRef.current.setLatLng(latLng);
      userMarkerRef.current.setIcon(buildUserIcon(activeSos));
    }
  }, [center.lat, center.lng, radiusMeters, activeSos, isDark]);

  // Fit viewport cleanly to the user's general monitoring radius whenever center, radius, or fitVersion changes
  useEffect(() => {
    const map = mapRef.current;
    const circle = radiusCircleRef.current;
    if (!map || !circle) return;

    map.invalidateSize();
    const bounds = circle.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        paddingTopLeft: [36, 56],
        paddingBottomRight: [54, 48],
        animate: true,
        duration: 0.5,
      });
    }
  }, [center.lat, center.lng, radiusMeters, fitVersion]);

  // Render category alert markers
  useEffect(() => {
    const layerGroup = markersLayerRef.current;
    if (!layerGroup) return;

    layerGroup.clearLayers();

    alerts.forEach((alert) => {
      const isResolved =
        alert.status === 'resolvido' || alert.status === 'falso_alarme';
      const color = isResolved
        ? RESOLVED_COLOR
        : CATEGORY_META[alert.category].color;
      const isSelected = selectedAlertId === alert.id;
      const outsideRadius = alert.distanceMeters > radiusMeters;

      const marker = L.marker([alert.location.lat, alert.location.lng], {
        icon: buildPinIcon(
          color,
          getCategoryIconSvg(alert.category, isResolved, Boolean(alert.isSos)),
          isSelected,
          outsideRadius
        ),
        zIndexOffset: isSelected ? 500 : outsideRadius ? 10 : 250,
        title: `${alert.title} — ${alert.streetName}`,
      });

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectAlertRef.current(isSelected ? null : alert.id);
      });

      marker.addTo(layerGroup);
    });
  }, [alerts, selectedAlertId, radiusMeters]);

  // Smoothly pan to selected pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedAlert) return;
    map.panTo([selectedAlert.location.lat, selectedAlert.location.lng], {
      animate: true,
      duration: 0.35,
    });
  }, [selectedAlert?.id]);

  const handleZoomIn = () => mapRef.current?.zoomIn();
  const handleZoomOut = () => mapRef.current?.zoomOut();

  return (
    <div
      className={`relative overflow-hidden select-none rounded-2xl border border-slate-200/80 dark:border-white/10 bg-[#EAECEF] dark:bg-[#191C20] ${className}`}
      aria-label="Mapa interativo aberto da vizinhança"
    >
      {/* Leaflet Map Stage (z-0 keeps Leaflet panes safely under UI overlays and modals) */}
      <div
        ref={containerRef}
        className={`w-full h-full relative z-0 ${
          isDark ? 'vizinho-osm-dark-filter' : 'vizinho-osm-light-filter'
        }`}
      />

      {/* Top-Left Radius & GPS Readout Overlay */}
      <div className="absolute top-3 left-3 z-[450] flex flex-col gap-1.5 max-w-[calc(100%-5.5rem)] pointer-events-none">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/92 dark:bg-[#1C1D1F]/92 backdrop-blur-md text-xs font-medium text-slate-800 dark:text-slate-100 shadow-sm pointer-events-auto">
          {locationStatus === 'locating' ? (
            <Loader2 size={14} className="text-[#0F766E] animate-spin shrink-0" />
          ) : (
            <MapPin size={14} className="text-[#0F766E] shrink-0" />
          )}
          <span className="tabular-nums truncate">
            {locationStatus === 'locating'
              ? 'Buscando localização do celular...'
              : `${locationLabel} · Raio ${
                  radiusMeters >= 1000 ? `${radiusMeters / 1000} km` : `${radiusMeters} m`
                }`}
          </span>
        </div>

        {(locationStatus === 'denied' || locationStatus === 'unavailable') && (
          <button
            type="button"
            onClick={onRequestLocation}
            className="self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50/95 dark:bg-amber-950/90 border border-amber-200 dark:border-amber-800/70 text-[11px] font-semibold text-amber-800 dark:text-amber-200 shadow-sm hover:bg-amber-100 transition-colors cursor-pointer pointer-events-auto"
          >
            <LocateFixed size={12} />
            <span>
              {locationStatus === 'denied'
                ? 'Permissão negada · Tentar GPS novamente'
                : 'GPS indisponível · Usar área padrão'}
            </span>
          </button>
        )}

        {locationStatus === 'granted' && accuracyMeters !== null && (
          <div className="self-start px-2.5 py-0.5 rounded-lg bg-white/85 dark:bg-[#1C1D1F]/85 backdrop-blur-md text-[10px] font-medium text-slate-600 dark:text-slate-300 shadow-sm tabular-nums">
            GPS ativo · Área geral (±{Math.max(50, Math.round(accuracyMeters))} m)
          </div>
        )}
      </div>

      {/* Right Map Zoom / Recenter-on-Phone-GPS Controls */}
      <div className="absolute top-3 right-3 z-[450] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Aproximar mapa"
          className="w-10 h-10 rounded-xl bg-white/94 dark:bg-[#1C1D1F]/94 backdrop-blur-md shadow-sm flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#25272A] transition-colors cursor-pointer"
        >
          <Plus size={18} />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Afastar mapa"
          className="w-10 h-10 rounded-xl bg-white/94 dark:bg-[#1C1D1F]/94 backdrop-blur-md shadow-sm flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#25272A] transition-colors cursor-pointer"
        >
          <Minus size={18} />
        </button>
        <button
          type="button"
          onClick={onRequestLocation}
          aria-label="Centralizar no raio da minha localização"
          title="Usar minha localização e ajustar ao raio"
          className="w-10 h-10 rounded-xl bg-white/94 dark:bg-[#1C1D1F]/94 backdrop-blur-md shadow-sm flex items-center justify-center text-[#0F766E] dark:text-[#2DD4BF] hover:bg-white dark:hover:bg-[#25272A] transition-colors cursor-pointer"
        >
          {locationStatus === 'locating' ? (
            <Loader2 size={17} className="animate-spin" />
          ) : (
            <LocateFixed size={17} />
          )}
        </button>
      </div>

      {/* Compact Legend (Bottom-left when no pin selected) */}
      {!selectedAlert && (
        <div className="hidden sm:flex absolute bottom-7 left-3 z-[450] items-center gap-3 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#1C1D1F]/90 backdrop-blur-md text-[11px] font-medium text-slate-600 dark:text-slate-300 shadow-sm pointer-events-none">
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" /> Segurança
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" /> Pets
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" /> Obras
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" /> Clima
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-[#7C3AED]" /> Serviços
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> Resolvido
          </span>
        </div>
      )}

      {/* Selected Pin Floating Preview Card */}
      {selectedAlert && (
        <div className="absolute bottom-7 left-3 right-3 z-[460] animate-sheet-in">
          <div className="rounded-2xl bg-white/96 dark:bg-[#1C1D1F]/96 backdrop-blur-md p-3.5 shadow-lg border border-slate-200/70 dark:border-white/10">
            <div className="flex items-start gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                style={{
                  backgroundColor:
                    selectedAlert.status === 'resolvido' ||
                    selectedAlert.status === 'falso_alarme'
                      ? RESOLVED_COLOR
                      : CATEGORY_META[selectedAlert.category].color,
                }}
              >
                <CategoryIcon
                  category={selectedAlert.category}
                  size={19}
                  resolved={
                    selectedAlert.status === 'resolvido' ||
                    selectedAlert.status === 'falso_alarme'
                  }
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span
                    className="font-semibold"
                    style={{
                      color:
                        selectedAlert.status === 'resolvido' ||
                        selectedAlert.status === 'falso_alarme'
                          ? RESOLVED_COLOR
                          : CATEGORY_META[selectedAlert.category].color,
                    }}
                  >
                    {selectedAlert.status === 'resolvido'
                      ? 'Resolvido'
                      : selectedAlert.subcategory}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatRelativeTime(selectedAlert.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatDistance(selectedAlert.distanceMeters)}
                  </span>
                </div>
                <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white leading-snug mt-0.5 truncate">
                  {selectedAlert.title}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                  {selectedAlert.streetName} · {getStatusLabel(selectedAlert.status)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectAlert(null)}
                aria-label="Fechar prévia do alerta"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-white/10">
              <button
                type="button"
                onClick={() => onVoteAlert(selectedAlert.id, 'confirm')}
                className="flex-1 min-h-[38px] px-3 rounded-xl text-xs font-semibold bg-[#0F766E] text-white hover:bg-[#0D645D] transition-colors cursor-pointer whitespace-nowrap"
              >
                Confirmar ({selectedAlert.confirmations})
              </button>
              {!canResolveAlert || canResolveAlert(selectedAlert) ? (
                <button
                  type="button"
                  onClick={() => onVoteAlert(selectedAlert.id, 'resolved')}
                  className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-[#10B981]/15 hover:text-[#10B981] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 size={14} /> Resolvido
                </button>
              ) : (
                <span
                  title="Somente quem publicou o aviso do pet pode marcar como resolvido"
                  className="min-h-[38px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 bg-slate-100/70 dark:bg-white/5 text-slate-400 dark:text-slate-500 cursor-not-allowed select-none whitespace-nowrap"
                >
                  <Lock size={13} /> Só o autor
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
