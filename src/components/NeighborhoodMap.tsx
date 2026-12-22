import React, { useMemo, useRef, useState } from 'react';
import {
  LocateFixed,
  Minus,
  Plus,
  X,
  CheckCircle2,
  MapPin,
  AlertTriangle,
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

interface NeighborhoodMapProps {
  alerts: AlertItem[];
  radiusMeters: MonitoringRadius;
  selectedAlertId: string | null;
  onSelectAlert: (id: string | null) => void;
  onVoteAlert: (id: string, vote: 'confirm' | 'active' | 'resolved' | 'false') => void;
  isDark: boolean;
  activeSos: boolean;
  className?: string;
}

const USER_POS = { x: 50, y: 48 };

export const NeighborhoodMap: React.FC<NeighborhoodMapProps> = ({
  alerts,
  radiusMeters,
  selectedAlertId,
  onSelectAlert,
  onVoteAlert,
  isDark,
  activeSos,
  className = '',
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);

  const selectedAlert = useMemo(
    () => alerts.find((a) => a.id === selectedAlertId) ?? null,
    [alerts, selectedAlertId]
  );

  // Visual radius percentage for the SVG circle matching 500m / 1km / 3km
  const radiusPercent = radiusMeters === 500 ? 19 : radiusMeters === 1000 ? 31 : 46;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const maxOffset = 140 * zoom;
    setPan({
      x: Math.max(-maxOffset, Math.min(maxOffset, dragRef.current.origX + dx)),
      y: Math.max(-maxOffset, Math.min(maxOffset, dragRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  const handleZoomIn = () => setZoom((z) => Math.min(1.8, Number((z + 0.2).toFixed(2))));
  const handleZoomOut = () => setZoom((z) => Math.max(0.85, Number((z - 0.2).toFixed(2))));
  const handleRecenter = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const mapColors = isDark
    ? {
        bg: '#191C20',
        block: '#22262C',
        park: '#1C2B25',
        parkStroke: '#233B31',
        minorRoad: '#2D323A',
        majorRoad: '#383E48',
        avenue: '#434A56',
        roadLabel: '#7A8391',
        water: '#1B2836',
      }
    : {
        bg: '#EAECEF',
        block: '#F4F5F7',
        park: '#D8ECDF',
        parkStroke: '#C1DFCC',
        minorRoad: '#FFFFFF',
        majorRoad: '#FFFFFF',
        avenue: '#FFF7E8',
        roadLabel: '#6B7280',
        water: '#CBE2F5',
      };

  return (
    <div
      className={`relative overflow-hidden select-none rounded-2xl border border-slate-200/80 dark:border-white/10 ${className}`}
      style={{ backgroundColor: mapColors.bg }}
      aria-label="Mapa interativo da vizinhança"
    >
      {/* Draggable / Zoomable Map Stage */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={(e) => {
          if ((e.target as HTMLElement).dataset.mapBg === 'true') {
            onSelectAlert(null);
          }
        }}
        className={`relative w-full h-full touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div
          className="absolute inset-0 transition-transform duration-150 ease-out origin-center"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
        >
          {/* Cartographic SVG Layer (Apple Maps calm palette) */}
          <svg
            viewBox="0 0 1000 720"
            preserveAspectRatio="xMidYMid slice"
            className="w-full h-full pointer-events-none"
            data-map-bg="true"
          >
            {/* Urban City Blocks */}
            <rect width="1000" height="720" fill={mapColors.bg} />
            <g fill={mapColors.block}>
              <rect x="60" y="55" width="145" height="90" rx="8" />
              <rect x="235" y="45" width="160" height="100" rx="8" />
              <rect x="425" y="50" width="175" height="95" rx="8" />
              <rect x="630" y="45" width="150" height="110" rx="8" />
              <rect x="810" y="60" width="140" height="95" rx="8" />

              <rect x="55" y="185" width="150" height="115" rx="8" />
              <rect x="240" y="180" width="155" height="120" rx="8" />
              <rect x="430" y="180" width="165" height="125" rx="8" />
              <rect x="630" y="188" width="148" height="110" rx="8" />
              <rect x="808" y="192" width="145" height="118" rx="8" />

              <rect x="65" y="340" width="140" height="110" rx="8" />
              <rect x="238" y="338" width="160" height="112" rx="8" />
              <rect x="432" y="342" width="168" height="116" rx="8" />
              <rect x="632" y="336" width="150" height="118" rx="8" />
              <rect x="812" y="345" width="140" height="108" rx="8" />

              <rect x="58" y="490" width="148" height="125" rx="8" />
              <rect x="242" y="488" width="156" height="122" rx="8" />
              <rect x="432" y="492" width="164" height="130" rx="8" />
              <rect x="628" y="490" width="154" height="126" rx="8" />
              <rect x="810" y="488" width="142" height="128" rx="8" />
            </g>

            {/* Parks & Plazas */}
            <path
              d="M 248 192 C 295 186, 360 194, 380 225 C 392 246, 380 282, 336 290 C 290 296, 250 282, 246 250 Z"
              fill={mapColors.park}
              stroke={mapColors.parkStroke}
              strokeWidth="2"
            />
            <path
              d="M 738 498 C 770 492, 840 498, 868 532 C 886 555, 868 594, 822 602 C 778 608, 740 582, 738 548 Z"
              fill={mapColors.park}
              stroke={mapColors.parkStroke}
              strokeWidth="2"
            />
            <circle cx="485" cy="306" r="24" fill={mapColors.park} stroke={mapColors.parkStroke} strokeWidth="2" />

            {/* Subtle stream / canal corner */}
            <path
              d="M -20 675 Q 240 620 520 665 T 1040 615"
              fill="none"
              stroke={mapColors.water}
              strokeWidth="24"
              strokeLinecap="round"
            />

            {/* Secondary Street Network */}
            <g fill="none" stroke={mapColors.minorRoad} strokeWidth="10" strokeLinecap="round">
              <path d="M 0 165 L 1000 160" />
              <path d="M 0 320 L 1000 315" />
              <path d="M 0 472 L 1000 468" />
              <path d="M 220 0 L 216 720" />
              <path d="M 412 0 L 414 720" />
              <path d="M 612 0 L 610 720" />
              <path d="M 795 0 L 798 720" />
            </g>

            {/* Primary Diagonal Neighborhood Streets */}
            <g fill="none" stroke={mapColors.majorRoad} strokeWidth="14" strokeLinecap="round">
              <path d="M 40 60 C 260 220, 560 410, 960 660" />
              <path d="M 920 40 C 700 220, 480 430, 120 670" />
            </g>

            {/* Main Avenue */}
            <path
              d="M -10 470 Q 320 450 610 468 T 1020 455"
              fill="none"
              stroke={mapColors.avenue}
              strokeWidth="18"
            />

            {/* Calm Street Labels */}
            <g
              fill={mapColors.roadLabel}
              fontSize="12"
              fontFamily="DM Sans, sans-serif"
              fontWeight="500"
              letterSpacing="0.02em"
            >
              <text x="435" y="156">Rua Fidalga</text>
              <text x="438" y="311">Rua Harmonia</text>
              <text x="112" y="466">Rua Girassol</text>
              <text x="642" y="463">Rua Fradique Coutinho</text>
              <text x="448" y="608">Rua Mourato Coelho</text>
              <text x="622" y="268" transform="rotate(-38 622 268)">Rua Aspicuelta</text>
              <text x="275" y="250" textAnchor="middle">Praça das Árvores</text>
              <text x="802" y="556" textAnchor="middle">Pç. Benedito</text>
              <text x="260" y="395">Rua Purpurina</text>
              <text x="72" y="260">Rua Wisard</text>
            </g>
          </svg>

          {/* Monitoring Radius Circle (centered at user approximate area) */}
          <div
            className="absolute rounded-full pointer-events-none transition-all duration-300"
            style={{
              left: `${USER_POS.x}%`,
              top: `${USER_POS.y}%`,
              width: `${radiusPercent * 2}%`,
              aspectRatio: '1 / 1',
              transform: 'translate(-50%, -50%)',
              border: activeSos
                ? '2px solid rgba(239, 68, 68, 0.7)'
                : isDark
                  ? '1.5px dashed rgba(20, 184, 166, 0.55)'
                  : '1.5px dashed rgba(15, 118, 110, 0.45)',
              backgroundColor: activeSos
                ? 'rgba(239, 68, 68, 0.09)'
                : isDark
                  ? 'rgba(15, 118, 110, 0.12)'
                  : 'rgba(15, 118, 110, 0.06)',
            }}
          />

          {/* Live SOS Expanding Broadcast Wave */}
          {activeSos && (
            <div
              className="absolute rounded-full pointer-events-none animate-sos-ring border-2 border-[#EF4444]"
              style={{
                left: `${USER_POS.x}%`,
                top: `${USER_POS.y}%`,
                width: '120px',
                height: '120px',
                marginLeft: '-60px',
                marginTop: '-60px',
              }}
            />
          )}

          {/* User Approximate Location Marker (Privacy-Safe Halo) */}
          <div
            className="absolute z-10 pointer-events-none"
            style={{
              left: `${USER_POS.x}%`,
              top: `${USER_POS.y}%`,
              transform: 'translate(-50%, -50%)',
            }}
            title="Sua área aproximada (endereço exato oculto)"
          >
            <div className="w-10 h-10 rounded-full bg-[#0F766E]/18 dark:bg-[#14B8A6]/25 flex items-center justify-center">
              <div className="w-4 h-4 rounded-full bg-[#0F766E] border-[2.5px] border-white dark:border-[#121212] shadow-md" />
            </div>
          </div>

          {/* Interactive Alert Pins */}
          {alerts.map((alert) => {
            const isResolved = alert.status === 'resolvido' || alert.status === 'falso_alarme';
            const color = isResolved ? RESOLVED_COLOR : CATEGORY_META[alert.category].color;
            const isSelected = selectedAlertId === alert.id;
            const outsideRadius = alert.distanceMeters > radiusMeters;

            return (
              <button
                key={alert.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectAlert(isSelected ? null : alert.id);
                }}
                aria-label={`${alert.title} em ${alert.streetName}`}
                className={`absolute z-20 flex items-center justify-center transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
                  isSelected ? 'scale-125 z-30' : 'hover:scale-110'
                } ${outsideRadius ? 'opacity-55' : 'opacity-100'}`}
                style={{
                  left: `${alert.location.x}%`,
                  top: `${alert.location.y}%`,
                  transform: 'translate(-50%, -88%)',
                  minWidth: '44px',
                  minHeight: '44px',
                }}
              >
                <span className="relative flex flex-col items-center">
                  <span
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-white shadow-lg transition-shadow ${
                      isSelected ? 'ring-4 ring-white dark:ring-[#1C1D1F]' : 'ring-2 ring-white dark:ring-[#1C1D1F]'
                    }`}
                    style={{ backgroundColor: color }}
                  >
                    {alert.isSos && !isResolved ? (
                      <AlertTriangle size={17} strokeWidth={2.4} />
                    ) : (
                      <CategoryIcon category={alert.category} size={17} resolved={isResolved} />
                    )}
                  </span>
                  <span
                    className="w-2.5 h-2.5 -mt-1 rotate-45 rounded-[1px]"
                    style={{ backgroundColor: color }}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Top-Left Radius Readout Overlay */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#1C1D1F]/90 backdrop-blur-md text-xs font-medium text-slate-800 dark:text-slate-100 shadow-sm pointer-events-none">
        <MapPin size={14} className="text-[#0F766E] shrink-0" />
        <span className="tabular-nums whitespace-nowrap">
          Vila Madalena · Raio {radiusMeters >= 1000 ? `${radiusMeters / 1000} km` : `${radiusMeters} m`}
        </span>
      </div>

      {/* Right Map Zoom / Recenter Controls */}
      <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Aproximar mapa"
          className="w-10 h-10 rounded-xl bg-white/92 dark:bg-[#1C1D1F]/92 backdrop-blur-md shadow-sm flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#25272A] transition-colors cursor-pointer"
        >
          <Plus size={18} />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Afastar mapa"
          className="w-10 h-10 rounded-xl bg-white/92 dark:bg-[#1C1D1F]/92 backdrop-blur-md shadow-sm flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#25272A] transition-colors cursor-pointer"
        >
          <Minus size={18} />
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Centralizar na minha área"
          className="w-10 h-10 rounded-xl bg-white/92 dark:bg-[#1C1D1F]/92 backdrop-blur-md shadow-sm flex items-center justify-center text-[#0F766E] dark:text-[#2DD4BF] hover:bg-white dark:hover:bg-[#25272A] transition-colors cursor-pointer"
        >
          <LocateFixed size={17} />
        </button>
      </div>

      {/* Compact Legend (Bottom-left when no pin selected) */}
      {!selectedAlert && (
        <div className="hidden sm:flex absolute bottom-3 left-3 z-20 items-center gap-3 px-3 py-1.5 rounded-xl bg-white/88 dark:bg-[#1C1D1F]/88 backdrop-blur-md text-[11px] font-medium text-slate-600 dark:text-slate-300 shadow-sm pointer-events-none">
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
