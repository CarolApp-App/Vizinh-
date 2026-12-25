import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Droplets,
  MessageCircle,
  Phone,
  X,
  Zap,
} from 'lucide-react';
import { ServiceType } from '../types/vizinho';

export interface ServiceContactInfo {
  serviceType: Extract<ServiceType, 'agua' | 'luz'>;
  providerName: string;
  streetName: string;
  phone?: string;
  whatsapp?: string;
  phoneNote?: string;
}

interface ServiceContactModalProps {
  info: ServiceContactInfo | null;
  onClose: () => void;
}

export const ServiceContactModal: React.FC<ServiceContactModalProps> = ({
  info,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!info) return null;

  const isWater = info.serviceType === 'agua';
  const accentColor = isWater ? '#0284C7' : '#D97706';
  const serviceLabel = isWater ? 'água' : 'luz';
  const Icon = isWater ? Droplets : Zap;
  const dialHref = info.phone ? `tel:${info.phone.replace(/\D/g, '')}` : undefined;
  const whatsappText = encodeURIComponent(
    `Olá, gostaria de informar falta de ${serviceLabel} na região de ${info.streetName}.`
  );
  const whatsappHref = info.whatsapp
    ? `https://wa.me/${info.whatsapp}?text=${whatsappText}`
    : undefined;

  const handleCopy = async () => {
    if (!info.phone) return;
    try {
      await navigator.clipboard.writeText(info.phone);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-contact-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1D1F] shadow-2xl animate-sheet-in overflow-hidden">
        {/* Mobile Drag Handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-white/20" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100 dark:border-white/8">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: accentColor }}
            >
              <Icon size={22} strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#10B981]">
                <CheckCircle2 size={14} />
                <span>Alerta publicado para os vizinhos</span>
              </div>
              <h2
                id="service-contact-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight truncate mt-0.5"
              >
                Ligar para {info.providerName}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar pop-up"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X size={19} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-5 space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Informe a falta de <strong className="text-slate-900 dark:text-white">{serviceLabel}</strong>{' '}
            diretamente à central da operadora para agilizar o atendimento na{' '}
            <strong className="text-slate-900 dark:text-white">{info.streetName}</strong>.
          </p>

          {info.phone ? (
            <div
              className="rounded-2xl p-4 border"
              style={{
                backgroundColor: isWater
                  ? 'rgba(2, 132, 199, 0.08)'
                  : 'rgba(217, 119, 6, 0.08)',
                borderColor: isWater
                  ? 'rgba(2, 132, 199, 0.25)'
                  : 'rgba(217, 119, 6, 0.25)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                    Central de atendimento
                  </span>
                  <div
                    className="font-display text-2xl font-extrabold tabular-nums tracking-tight mt-0.5"
                    style={{ color: accentColor }}
                  >
                    {info.phone}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#2A2D31] border border-slate-200 dark:border-white/12 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  {copied ? (
                    <>
                      <Check size={14} className="text-[#10B981]" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>

              {info.phoneNote && (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-white/10">
                  {info.phoneNote}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-2xl p-4 bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Consulte o telefone de emergência na fatura recente de{' '}
              <strong className="text-slate-900 dark:text-white">{info.providerName}</strong> ou
              no site oficial da concessionária da sua cidade.
            </div>
          )}

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Dica: tenha em mãos o número da unidade consumidora/matrícula (na fatura) e anote o protocolo do atendimento.
          </p>

          {/* Actions */}
          <div className="space-y-2.5 pt-1">
            {dialHref && (
              <a
                href={dialHref}
                className="w-full min-h-[48px] rounded-2xl text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm hover:brightness-95 active:scale-[0.99] transition-all"
                style={{ backgroundColor: accentColor }}
              >
                <Phone size={18} />
                <span>Ligar agora ({info.phone})</span>
              </a>
            )}

            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[46px] rounded-2xl bg-[#10B981]/12 hover:bg-[#10B981]/20 text-[#047857] dark:text-[#34D399] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle size={18} />
                <span>Abrir WhatsApp da operadora</span>
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-2xl bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/14 text-slate-700 dark:text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
