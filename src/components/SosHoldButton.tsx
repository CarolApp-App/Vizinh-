import React, { useEffect, useRef, useState } from 'react';
import { Phone, ShieldAlert, X, CheckCircle2, Users } from 'lucide-react';
import { MonitoringRadius } from '../types/vizinho';

interface SosHoldButtonProps {
  onTriggerSos: () => void;
  activeSos: boolean;
  onCancelSos: () => void;
  radiusMeters: MonitoringRadius;
  compact?: boolean;
}

const HOLD_DURATION_MS = 2000;

export const SosHoldButton: React.FC<SosHoldButtonProps> = ({
  onTriggerSos,
  activeSos,
  onCancelSos,
  radiusMeters,
  compact = false,
}) => {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0); // 0 to 1
  const [hint, setHint] = useState<string | null>(null);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const triggeredRef = useRef(false);

  const stopHold = (completed = false) => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    startRef.current = null;
    setHolding(false);
    setProgress(0);
    if (!completed && !triggeredRef.current) {
      setHint('Segure por 2s para enviar SOS');
      window.setTimeout(() => setHint(null), 2200);
    }
    triggeredRef.current = false;
  };

  const tick = (now: number) => {
    if (startRef.current === null) return;
    const elapsed = now - startRef.current;
    const pct = Math.min(1, elapsed / HOLD_DURATION_MS);
    setProgress(pct);
    if (pct >= 1) {
      triggeredRef.current = true;
      stopHold(true);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([120, 60, 120]);
        } catch {
          // ignore vibration errors
        }
      }
      onTriggerSos();
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleStart = (e: React.PointerEvent) => {
    e.preventDefault();
    if (activeSos) return;
    setHint(null);
    triggeredRef.current = false;
    startRef.current = performance.now();
    setHolding(true);
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleEnd = () => {
    if (!holding) return;
    stopHold(false);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const ringRadius = 17;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="relative inline-flex items-center">
      {activeSos ? (
        <button
          type="button"
          onClick={onCancelSos}
          className="min-h-[42px] px-4 rounded-xl bg-[#EF4444] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-sm hover:bg-red-600 transition-colors cursor-pointer whitespace-nowrap"
        >
          <ShieldAlert size={16} />
          <span>SOS ativo · Ver</span>
        </button>
      ) : (
        <button
          type="button"
          onPointerDown={handleStart}
          onPointerUp={handleEnd}
          onPointerLeave={handleEnd}
          onPointerCancel={handleEnd}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Botão SOS — pressione e segure por 2 segundos para acionar alerta de pânico"
          className={`relative min-h-[42px] rounded-xl flex items-center gap-2 font-semibold transition-transform select-none touch-none cursor-pointer whitespace-nowrap ${
            holding ? 'scale-95' : 'hover:brightness-95'
          } ${
            compact
              ? 'px-3 text-xs bg-[#EF4444]/10 dark:bg-[#EF4444]/20 text-[#EF4444] dark:text-[#FCA5A5] border border-[#EF4444]/25'
              : 'px-3.5 text-sm bg-[#EF4444] text-white shadow-sm'
          }`}
        >
          <span className="relative w-6 h-6 flex items-center justify-center shrink-0">
            <svg className="absolute inset-0 -rotate-90 w-6 h-6" viewBox="0 0 40 40">
              <circle
                cx="20"
                cy="20"
                r={ringRadius}
                fill="none"
                stroke={compact ? 'rgba(239,68,68,0.2)' : 'rgba(255,255,255,0.28)'}
                strokeWidth="3.5"
              />
              <circle
                cx="20"
                cy="20"
                r={ringRadius}
                fill="none"
                stroke={compact ? '#EF4444' : '#FFFFFF'}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <ShieldAlert size={13} />
          </span>
          <span>
            {holding
              ? `Segure ${Math.max(0.1, ((1 - progress) * 2)).toFixed(1).replace('.', ',')}s`
              : compact
                ? 'SOS 2s'
                : 'SOS (segurar 2s)'}
          </span>
        </button>
      )}

      {hint && !holding && !activeSos && (
        <div className="absolute top-full right-0 mt-2 z-50 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium shadow-md whitespace-nowrap pointer-events-none">
          {hint}
        </div>
      )}
    </div>
  );
};

interface ActiveSosModalProps {
  open: boolean;
  onClose: () => void;
  onResolve: () => void;
  radiusMeters: MonitoringRadius;
  streetName: string;
}

export const ActiveSosModal: React.FC<ActiveSosModalProps> = ({
  open,
  onClose,
  onResolve,
  radiusMeters,
  streetName,
}) => {
  if (!open) return null;
  const neighborsNotified = radiusMeters === 500 ? 64 : radiusMeters === 1000 ? 148 : 312;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1D1F] p-6 shadow-2xl animate-sheet-in">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#EF4444] text-white flex items-center justify-center shrink-0">
              <ShieldAlert size={24} />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Alerta SOS enviado
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Localização aproximada · {streetName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Minimizar janela SOS"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-5 p-4 rounded-2xl bg-[#EF4444]/8 dark:bg-[#EF4444]/14 border border-[#EF4444]/20">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
            <Users size={16} />
            <span className="tabular-nums">
              {neighborsNotified} vizinhos notificados no raio de{' '}
              {radiusMeters >= 1000 ? `${radiusMeters / 1000} km` : `${radiusMeters} m`}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
            Seus 3 contatos de emergência receberam sua posição em tempo real. O número exato da sua residência permanece oculto no feed público.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 mt-4">
          {[
            { label: 'Polícia', num: '190' },
            { label: 'Bombeiros', num: '193' },
            { label: 'SAMU', num: '192' },
          ].map((svc) => (
            <a
              key={svc.num}
              href={`tel:${svc.num}`}
              className="min-h-[54px] rounded-2xl bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/14 flex flex-col items-center justify-center text-center transition-colors"
            >
              <span className="flex items-center gap-1 text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                <Phone size={13} className="text-[#EF4444]" /> {svc.num}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{svc.label}</span>
            </a>
          ))}
        </div>

        <button
          type="button"
          onClick={onResolve}
          className="mt-5 w-full min-h-[48px] rounded-2xl bg-[#10B981] hover:bg-emerald-600 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <CheckCircle2 size={18} />
          Estou seguro · Encerrar SOS
        </button>
      </div>
    </div>
  );
};
