import React, { useState } from 'react';
import { CheckCircle2, MapPin, PawPrint, RefreshCw, X } from 'lucide-react';
import { PetListing } from '../types/vizinho';

interface PetCheckinModalProps {
  pet: PetListing | null;
  onConfirmFound: (petId: string) => void;
  onRenewAlert: (petId: string) => void;
  onRemindLater: (petId: string) => void;
}

export const PetCheckinModal: React.FC<PetCheckinModalProps> = ({
  pet,
  onConfirmFound,
  onRenewAlert,
  onRemindLater,
}) => {
  const [imgError, setImgError] = useState(false);

  if (!pet) return null;

  const baseIso = pet.lastCheckedAt || pet.createdAt;
  const elapsedDays = baseIso
    ? Math.max(3, Math.floor((Date.now() - new Date(baseIso).getTime()) / (24 * 60 * 60 * 1000)))
    : 3;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pet-checkin-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1D1F] shadow-2xl animate-sheet-in overflow-hidden">
        {/* Mobile Drag Handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-white/20" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100 dark:border-white/8">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#F59E0B] text-white flex items-center justify-center shrink-0">
              <PawPrint size={22} strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-[#D97706] dark:text-[#FBBF24]">
                Verificação de {elapsedDays} dias
              </span>
              <h2
                id="pet-checkin-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight truncate mt-0.5"
              >
                {pet.name} já foi encontrado?
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onRemindLater(pet.id)}
            aria-label="Lembrar depois"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X size={19} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-5 space-y-4">
          <div className="flex items-center gap-3.5 rounded-2xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200/80 dark:border-white/10 p-3">
            {pet.photoUrl && !imgError ? (
              <img
                src={pet.photoUrl}
                alt={pet.photoAlt || pet.name}
                onError={() => setImgError(true)}
                className="w-16 h-16 rounded-xl object-cover shrink-0 bg-slate-200 dark:bg-white/10"
              />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center shrink-0">
                <PawPrint size={26} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                {pet.name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {pet.breed} · {pet.color}
              </div>
              <div className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 mt-1">
                <MapPin size={12} className="text-[#0F766E] shrink-0" />
                <span className="truncate">{pet.lastSeenStreet}</span>
              </div>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Já se passaram <strong className="text-slate-900 dark:text-white">{elapsedDays} dias</strong> desde o último aviso de desaparecimento. Se ele já voltou para casa, avisaremos os vizinhos; caso contrário, renove para manter o alerta visível no mapa e no feed.
          </p>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => onConfirmFound(pet.id)}
              className="w-full min-h-[48px] rounded-2xl bg-[#10B981] hover:brightness-95 active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
            >
              <CheckCircle2 size={18} />
              <span>Sim, foi encontrado!</span>
            </button>

            <button
              type="button"
              onClick={() => onRenewAlert(pet.id)}
              className="w-full min-h-[46px] rounded-2xl bg-[#0F766E] hover:bg-[#0D645D] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <RefreshCw size={17} />
              <span>Ainda perdido · Renovar por +3 dias</span>
            </button>

            <button
              type="button"
              onClick={() => onRemindLater(pet.id)}
              className="w-full min-h-[42px] rounded-2xl bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/14 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              Lembrar depois
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
