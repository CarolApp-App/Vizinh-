import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  LocateFixed,
  Minus,
  Plus,
  X,
  CheckCircle2,
  MapPin,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import {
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
import { getRadiusBoundsLiteral, LatLngPoint } from '../utils/geo';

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
  isDark: boolean;
  activeSos: boolean;
  fitVersion: number;
  className?: string;
}

const RadiusCircleOverlay: React.FC<{
  center: LatLngPoint;
  radiusMeters: MonitoringRadius;
  activeSos: boolean;
  isDark: boolean;
  fitVersion: number;
}> = ({ center, radiusMeters, activeSos, isDark, fitVersion }) => {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);
  const sosCircleRef = useRef<google.maps.Circle | null>(null);

  const centerLat = center.lat;
  const centerLng = center.lng;

  // Create and maintain the monitoring radius circle imperatively via useRef
  useEffect(() => {
    if (!map) return;

    const strokeColor = activeSos ? '#EF4444' : isDark ? '#2DD4BF' : '#0F766E';
    const fillColor = activeSos ? '#EF4444' : '#0F766E';

    if (!circleRef.current) {
      circleRef.current = new google.maps.Circle({
        map,
        center: { lat: centerLat, lng: centerLng },
        radius: radiusMeters,
        strokeColor,
        strokeOpacity: activeSos ? 0.85 : 0.65,
        strokeWeight: activeSos ? 2.5 : 2,
        fillColor,
        fillOpacity: activeSos ? 0.12 : isDark ? 0.14 : 0.08,
        clickable: false,
      });
    } else {
      circleRef.current.setOptions({
        map,
        center: { lat: centerLat, lng: centerLng },
        radius: radiusMeters,
        strokeColor,
        strokeOpacity: activeSos ? 0.85 : 0.65,
        strokeWeight: activeSos ? 2.5 : 2,
        fillColor,
        fillOpacity: activeSos ? 0.12 : isDark ? 0.14 : 0.08,
      });
    }

    // Secondary inner privacy halo (~120m general area instead of exact house point)
    if (!sosCircleRef.current) {
      sosCircleRef.current = new google.maps.Circle({
        map,
        center: { lat: centerLat, lng: centerLng },
        radius: 120,
        strokeColor: activeSos ? '#EF4444' : '#0F766E',
        strokeOpacity: 0.35,
        strokeWeight: 1,
        fillColor: activeSos ? '#EF4444' : '#0F766E',
        fillOpacity: activeSos ? 0.22 : 0.16,
        clickable: false,
      });
    } else {
      sosCircleRef.current.setOptions({
        map,
        center: { lat: centerLat, lng: centerLng },
        strokeColor: activeSos ? '#EF4444' : '#0F766E',
        fillColor: activeSos ? '#EF4444' : '#0F766E',
        fillOpacity: activeSos ? 0.22 : 0.16,
      });
    }
  }, [map, centerLat, centerLng, radiusMeters, activeSos, isDark]);

  // Cleanup circles on unmount only
  useEffect(() => {
    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
      if (sosCircleRef.current) {
        sosCircleRef.current.setMap(null);
        sosCircleRef.current = null;
      }
    };
  }, []);

  // Automatically fit the viewport to the user's general monitoring radius
  useEffect(() => {
    if (!map) return;
    const bounds = getRadiusBoundsLiteral(
      { lat: centerLat, lng: centerLng },
      radiusMeters
    );
    map.fitBounds(bounds, { top: 56, right: 56, bottom: 56, left: 40 });
  }, [map, centerLat, centerLng, radiusMeters, fitVersion]);

  return null;
};

const MapControlsBinder: React.FC<{
  onZoomIn: React.MutableRefObject<() => void>;
  onZoomOut: React.MutableRefObject<() => void>;
  selectedAlert: AlertItem | null;
}> = ({ onZoomIn, onZoomOut, selectedAlert }) => {
  const map = useMap();

  useEffect(() => {
    onZoomIn.current = () => {
      if (!map) return;
      const current = map.getZoom() ?? 14;
      map.setZoom(Math.min(20, current + 1));
    };
    onZoomOut.current = () => {
      if (!map) return;
      const current = map.getZoom() ?? 14;
      map.setZoom(Math.max(10, current - 1));
    };
  }, [map, onZoomIn, onZoomOut]);

  // Smoothly pan to selected pin when selected from feed
  const selId = selectedAlert?.id ?? null;
  const selLat = selectedAlert?.location.lat ?? null;
  const selLng = selectedAlert?.location.lng ?? null;

  useEffect(() => {
    if (!map || !selId || selLat === null || selLng === null) return;
    map.panTo({ lat: selLat, lng: selLng });
  }, [map, selId, selLat, selLng]);

  return null;
};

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
  isDark,
  activeSos,
  fitVersion,
  className = '',
}) => {
  const zoomInRef = useRef<() => void>(() => {});
  const zoomOutRef = useRef<() => void>(() => {});
  const [mapLoadError, setMapLoadError] = useState(false);

  const selectedAlert = useMemo(
    () => alerts.find((a) => a.id === selectedAlertId) ?? null,
    [alerts, selectedAlertId]
  );

  const hasApiKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

  useEffect(() => {
    const onQuota = () => setMapLoadError(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  return (
    <div
      className={`relative overflow-hidden select-none rounded-2xl border border-slate-200/80 dark:border-white/10 bg-[#EAECEF] dark:bg-[#191C20] ${className}`}
      aria-label="Mapa interativo da vizinhança"
    >
      {hasApiKey && !mapLoadError ? (
        <div className="w-full h-full">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={center}
            defaultZoom={radiusMeters === 500 ? 15 : radiusMeters === 1000 ? 14 : 13}
            gestureHandling="greedy"
            disableDefaultUI
            clickableIcons={false}
            colorScheme={isDark ? 'DARK' : 'LIGHT'}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={() => onSelectAlert(null)}
            style={{ width: '100%', height: '100%' }}
          >
            <RadiusCircleOverlay
              center={center}
              radiusMeters={radiusMeters}
              activeSos={activeSos}
              isDark={isDark}
              fitVersion={fitVersion}
            />

            <MapControlsBinder
              onZoomIn={zoomInRef}
              onZoomOut={zoomOutRef}
              selectedAlert={selectedAlert}
            />

            {/* User general-area marker (privacy-safe) */}
            <AdvancedMarker
              position={center}
              title="Sua área geral (número da casa oculto)"
              zIndex={40}
            >
              <div className="relative flex items-center justify-center">
                {activeSos && (
                  <div className="absolute w-14 h-14 rounded-full border-2 border-[#EF4444] animate-sos-ring" />
                )}
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center ${
                    activeSos ? 'bg-[#EF4444]/25' : 'bg-[#0F766E]/20'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full border-[2.5px] border-white dark:border-[#121212] shadow-md ${
                      activeSos ? 'bg-[#EF4444]' : 'bg-[#0F766E]'
                    }`}
                  />
                </div>
              </div>
            </AdvancedMarker>

            {/* Alert Category Pins */}
            {alerts.map((alert) => {
              const isResolved =
                alert.status === 'resolvido' || alert.status === 'falso_alarme';
              const color = isResolved
                ? RESOLVED_COLOR
                : CATEGORY_META[alert.category].color;
              const isSelected = selectedAlertId === alert.id;
              const outsideRadius = alert.distanceMeters > radiusMeters;

              return (
                <AdvancedMarker
                  key={alert.id}
                  position={{ lat: alert.location.lat, lng: alert.location.lng }}
                  title={`${alert.title} — ${alert.streetName}`}
                  zIndex={isSelected ? 60 : outsideRadius ? 10 : 30}
                  onClick={() => onSelectAlert(isSelected ? null : alert.id)}
                >
                  <div
                    className={`flex flex-col items-center transition-transform duration-150 cursor-pointer ${
                      isSelected ? 'scale-125' : 'hover:scale-110'
                    } ${outsideRadius ? 'opacity-60' : 'opacity-100'}`}
                  >
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-white shadow-lg ${
                        isSelected
                          ? 'ring-4 ring-white dark:ring-[#1C1D1F]'
                          : 'ring-2 ring-white dark:ring-[#1C1D1F]'
                      }`}
                      style={{ backgroundColor: color }}
                    >
                      {alert.isSos && !isResolved ? (
                        <AlertTriangle size={17} strokeWidth={2.4} />
                      ) : (
                        <CategoryIcon
                          category={alert.category}
                          size={17}
                          resolved={isResolved}
                        />
                      )}
                    </span>
                    <span
                      className="w-2.5 h-2.5 -mt-1 rotate-45 rounded-[1px]"
                      style={{ backgroundColor: color }}
                    />
                  </div>
                </AdvancedMarker>
              );
            })}
          </GoogleMap>
        </div>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
          <MapPin size={32} className="text-[#0F766E] mb-2" />
          <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Mapa indisponível temporariamente
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
            Não foi possível carregar os tiles do Google Maps neste momento. Os alertas do seu raio continuam disponíveis no feed ao lado.
          </p>
        </div>
      )}

      {/* Top-Left Radius & GPS Readout Overlay */}
      <div className="absolute top-3 left-3 z-20 flex flex-col gap-1.5 max-w-[calc(100%-5.5rem)]">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/92 dark:bg-[#1C1D1F]/92 backdrop-blur-md text-xs font-medium text-slate-800 dark:text-slate-100 shadow-sm">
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
            className="self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50/95 dark:bg-amber-950/90 border border-amber-200 dark:border-amber-800/70 text-[11px] font-semibold text-amber-800 dark:text-amber-200 shadow-sm hover:bg-amber-100 transition-colors cursor-pointer"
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
      <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => zoomInRef.current()}
          aria-label="Aproximar mapa"
          className="w-10 h-10 rounded-xl bg-white/94 dark:bg-[#1C1D1F]/94 backdrop-blur-md shadow-sm flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#25272A] transition-colors cursor-pointer"
        >
          <Plus size={18} />
        </button>
        <button
          type="button"
          onClick={() => zoomOutRef.current()}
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
        <div className="hidden sm:flex absolute bottom-3 left-3 z-20 items-center gap-3 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#1C1D1F]/90 backdrop-blur-md text-[11px] font-medium text-slate-600 dark:text-slate-300 shadow-sm pointer-events-none">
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
        <div className="absolute bottom-3 left-3 right-3 z-30 animate-sheet-in">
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
              <button
                type="button"
                onClick={() => onVoteAlert(selectedAlert.id, 'resolved')}
                className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-[#10B981]/15 hover:text-[#10B981] transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 size={14} /> Resolvido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
