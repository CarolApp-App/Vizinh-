import React from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  MapPin,
  X,
} from 'lucide-react';
import { AlertItem, CATEGORY_META } from '../types/vizinho';
import { CategoryIcon, formatDistance } from '../utils/formatters';

interface NearbyAlertConfirmModalProps {
  alert: AlertItem | null;
  canResolve: boolean;
  onConfirm: (alertId: string) => void;
  onResolve: (alertId: string) => void;
  onViewOnMap: (alertId: string) => void;
  onDismiss: () => void;
}

/**
 * Confirmation pop-up shown ONLY to other neighbors in the same area when a
 * new alert arrives — never displayed to the user who created the alert.
 */
export const NearbyAlertConfirmModal: React.FC<NearbyAlertConfirmModalProps> = ({
  alert,
  canResolve,
  onConfirm,
  onResolve,
  onViewOnMap,
  onDismiss,
}) => {
  if (!alert) return null;

  const meta = CATEGORY_META[alert.category];
  const accentColor = alert.isSos ? '#EF4444' : meta.color;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={onDismiss}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="nearby-alert-confirm-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1D1F] p-5 sm:p-6 shadow-2xl animate-sheet-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl text-white flex items-center justify-center shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              {alert.isSos ? (
                <AlertTriangle size={22} />
              ) : (
                <CategoryIcon category={alert.category} size={21} />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold" style={{ color: accentColor }}>
                {alert.isSos ? 'SOS próximo na sua área' : `Novo alerta · ${meta.shortLabel}`}
              </div>
              <h2
                id="nearby-alert-confirm-title"
                className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug mt-0.5"
              >
                {alert.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fechar aviso"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-3">
          {alert.description}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
            <MapPin size={13} style={{ color: accentColor }} />
            {alert.streetName}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">~{formatDistance(alert.distanceMeters)}</span>
          <span aria-hidden="true">·</span>
          <span>Por {alert.authorName}</span>
        </div>

        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-4">
          Você também está vendo ou sendo afetado por este aviso na sua região?
        </p>

        <div className="mt-3 space-y-2">
          <button
            type="button"
            onClick={() => onConfirm(alert.id)}
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D645D] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Check size={17} />
            <span>Confirmar aviso</span>
          </button>

          <div className={`grid gap-2 ${canResolve ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button
              type="button"
              onClick={() => onViewOnMap(alert.id)}
              className="min-h-[42px] px-3 rounded-xl bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/14 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <MapPin size={14} />
              <span>Ver no mapa</span>
            </button>
            {canResolve && (
              <button
                type="button"
                onClick={() => onResolve(alert.id)}
                className="min-h-[42px] px-3 rounded-xl bg-[#10B981]/12 hover:bg-[#10B981] text-[#059669] dark:text-[#34D399] hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <CheckCircle2 size={14} />
                <span>Já resolvido</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
