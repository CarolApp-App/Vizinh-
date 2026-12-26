import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Flag,
  MapPin,
  AlertTriangle,
  PawPrint,
  Lock,
} from 'lucide-react';
import {
  AlertItem,
  CATEGORY_META,
  RESOLVED_COLOR,
} from '../types/vizinho';
import {
  CategoryIcon,
  formatDistance,
  formatRelativeTime,
  getStatusLabel,
} from '../utils/formatters';

interface AlertCardProps {
  alert: AlertItem;
  isSelected?: boolean;
  onSelectOnMap: (id: string) => void;
  onVote: (id: string, vote: 'confirm' | 'active' | 'resolved' | 'false') => void;
  onOpenPet?: (petId: string) => void;
  canResolve?: boolean;
}

export const AlertCard: React.FC<AlertCardProps> = ({
  alert,
  isSelected = false,
  onSelectOnMap,
  onVote,
  onOpenPet,
  canResolve = true,
}) => {
  const [imgError, setImgError] = useState(false);
  const [showMoreActions, setShowMoreActions] = useState(false);

  const meta = CATEGORY_META[alert.category];
  const isResolved = alert.status === 'resolvido' || alert.status === 'falso_alarme';
  const accentColor = isResolved ? RESOLVED_COLOR : meta.color;

  return (
    <article
      className={`rounded-2xl bg-white dark:bg-[#1C1D1F] p-4 transition-all duration-150 ${
        isSelected
          ? 'ring-2 ring-[#0F766E] shadow-md'
          : 'border border-slate-200/75 dark:border-white/8 hover:border-slate-300 dark:hover:border-white/16'
      }`}
    >
      {/* Clean Zero-Pill Header Metadata */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: accentColor }}
          >
            {alert.isSos && !isResolved ? (
              <AlertTriangle size={19} strokeWidth={2.2} />
            ) : (
              <CategoryIcon category={alert.category} size={19} resolved={isResolved} />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
              <span className="font-semibold" style={{ color: accentColor }}>
                {alert.isSos && !isResolved ? 'SOS Emergência' : meta.shortLabel}
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-600 dark:text-slate-300 truncate">
                {alert.subcategory}
              </span>
              {alert.providerName && (
                <>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {alert.providerName}
                  </span>
                </>
              )}
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {formatRelativeTime(alert.createdAt)}
              </span>
            </div>
            <h3 className="font-display text-[15px] font-semibold text-slate-900 dark:text-white leading-snug mt-1">
              {alert.title}
            </h3>
          </div>
        </div>

        <span
          className="text-[11px] font-semibold whitespace-nowrap shrink-0 pt-0.5"
          style={{
            color:
              alert.status === 'resolvido'
                ? RESOLVED_COLOR
                : alert.status === 'falso_alarme'
                  ? '#6B7280'
                  : alert.status === 'verificacao'
                    ? '#D97706'
                    : meta.color,
          }}
        >
          {getStatusLabel(alert.status)}
        </span>
      </div>

      {/* Description */}
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-2.5">
        {alert.description}
      </p>

      {/* Optional Photo with Zero-Broken-Image Fallback */}
      {alert.photoUrl && (
        <button
          type="button"
          onClick={() => onSelectOnMap(alert.id)}
          className="mt-3 block w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-white/5 text-left cursor-pointer group"
        >
          {!imgError ? (
            <img
              src={alert.photoUrl}
              alt={alert.photoAlt || alert.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-44 object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="w-full h-36 flex flex-col items-center justify-center gap-2 text-slate-400 dark:text-slate-500">
              <CategoryIcon category={alert.category} size={28} />
              <span className="text-xs font-medium">{alert.subcategory}</span>
            </div>
          )}
        </button>
      )}

      {/* Privacy-safe Location Row + Author */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-xs text-slate-500 dark:text-slate-400">
        <button
          type="button"
          onClick={() => onSelectOnMap(alert.id)}
          className="inline-flex items-center gap-1.5 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors cursor-pointer"
        >
          <MapPin size={13} className="shrink-0 text-[#0F766E] dark:text-[#2DD4BF]" />
          <span className="font-medium text-slate-700 dark:text-slate-200">
            {alert.streetName}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">~{formatDistance(alert.distanceMeters)}</span>
        </button>

        <span className="whitespace-nowrap">Por {alert.authorName}</span>
      </div>

      {/* Linked Pet Mural Shortcut */}
      {alert.petId && onOpenPet && (
        <button
          type="button"
          onClick={() => onOpenPet(alert.petId!)}
          className="mt-3 w-full min-h-[38px] px-3 rounded-xl bg-[#F59E0B]/10 dark:bg-[#F59E0B]/16 text-[#B45309] dark:text-[#FCD34D] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#F59E0B]/18 transition-colors cursor-pointer"
        >
          <PawPrint size={14} />
          Abrir ficha no mural de Pets
        </button>
      )}

      {/* Community Validation Controls */}
      <div className="flex flex-wrap items-center gap-2 mt-3.5 pt-3 border-t border-slate-100 dark:border-white/8">
        <button
          type="button"
          onClick={() => onVote(alert.id, 'confirm')}
          className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            alert.userVote === 'confirm'
              ? 'bg-[#0F766E] text-white'
              : 'bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200 hover:bg-[#0F766E]/12 hover:text-[#0F766E] dark:hover:text-[#2DD4BF]'
          }`}
        >
          <Check size={13} />
          <span>Confirmar</span>
          <span className="tabular-nums opacity-85">{alert.confirmations}</span>
        </button>

        <button
          type="button"
          onClick={() => onVote(alert.id, 'active')}
          className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            alert.userVote === 'active'
              ? 'bg-amber-600 text-white'
              : 'bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200 hover:bg-amber-500/12 hover:text-amber-700 dark:hover:text-amber-300'
          }`}
        >
          <Clock size={13} />
          <span>Ainda ativo</span>
          <span className="tabular-nums opacity-85">{alert.stillActiveVotes}</span>
        </button>

        {canResolve ? (
          <button
            type="button"
            onClick={() => onVote(alert.id, 'resolved')}
            className="min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200 hover:bg-[#10B981]/14 hover:text-[#059669] dark:hover:text-[#34D399]"
          >
            <CheckCircle2 size={13} />
            <span>Resolvido</span>
          </button>
        ) : (
          <span
            title="Somente quem publicou o aviso do pet pode marcar como resolvido"
            className="min-h-[36px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap bg-slate-100/70 dark:bg-white/5 text-slate-400 dark:text-slate-500 cursor-not-allowed select-none"
          >
            <Lock size={12} />
            <span>Só o autor resolve</span>
          </span>
        )}

        <button
          type="button"
          onClick={() => setShowMoreActions((s) => !s)}
          aria-label="Outras ações"
          className="ml-auto min-h-[36px] w-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/8 transition-colors cursor-pointer"
        >
          <Flag size={14} />
        </button>
      </div>

      {showMoreActions && (
        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-white/8 flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Ajude a manter o feed confiável
          </span>
          <button
            type="button"
            onClick={() => {
              onVote(alert.id, 'false');
              setShowMoreActions(false);
            }}
            className="font-semibold text-slate-600 dark:text-slate-300 hover:text-[#EF4444] transition-colors cursor-pointer"
          >
            Marcar falso alarme
          </button>
        </div>
      )}
    </article>
  );
};
