import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
  onInstalledToast?: (msg: string) => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  onInstalledToast,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        onInstalledToast?.('Vizinhô instalado na tela inicial!');
      }
      return;
    }
    setShowGuide(true);
  };

  // Already running as an installed app (standalone mode)
  if (isInstalled) {
    if (variant === 'header') return null;
    return (
      <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#10B981]/15 text-[#10B981] flex items-center justify-center shrink-0">
          <CheckCircle2 size={20} />
        </div>
        <div className="min-w-0">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            App instalado neste dispositivo
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Você já está usando o Vizinhô direto da tela inicial.
          </p>
        </div>
      </div>
    );
  }

  // Header variant: compact button on desktop/mobile (shows when installable or on iOS/Android)
  if (variant === 'header') {
    if (!isInstallable && !isIOS && !isAndroid) {
      return null;
    }
    return (
      <>
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="min-h-[38px] min-w-[38px] px-2 sm:px-3 rounded-xl bg-[#0F766E]/10 hover:bg-[#0F766E]/18 text-[#0F766E] dark:text-[#5EEAD4] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          aria-label="Baixar app Vizinhô"
          title="Baixar app"
        >
          <Download size={15} />
          <span className="hidden sm:inline">Baixar app</span>
        </button>

        {showGuide && (
          <InstallGuideModal
            isIOS={isIOS}
            isAndroid={isAndroid}
            onClose={() => setShowGuide(false)}
          />
        )}
      </>
    );
  }

  // Card variant (used in Perfil): always visible when not installed
  return (
    <>
      <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#0F766E]/12 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center shrink-0">
              <Smartphone size={21} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Baixar app no celular
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                Instale o Vizinhô na tela inicial do Android, iPhone ou computador para abrir em tela cheia, receber alertas e consultar mesmo com sinal fraco.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="min-h-[44px] px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D645D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Download size={17} />
            <span>
              {isInstallable
                ? 'Instalar agora'
                : isIOS
                  ? 'Como instalar no iPhone'
                  : 'Instalar no celular'}
            </span>
          </button>
        </div>
      </div>

      {showGuide && (
        <InstallGuideModal
          isIOS={isIOS}
          isAndroid={isAndroid}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
};

interface InstallGuideModalProps {
  isIOS: boolean;
  isAndroid: boolean;
  onClose: () => void;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  isIOS,
  isAndroid,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1D1F] shadow-2xl animate-sheet-in overflow-hidden">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-white/20" />
        </div>

        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100 dark:border-white/8">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
              <Download size={19} />
            </div>
            <h3
              id="pwa-guide-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white truncate"
            >
              {isIOS
                ? 'Instalar no iPhone / iPad'
                : isAndroid
                  ? 'Instalar no Android'
                  : 'Instalar o Vizinhô'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar instruções"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X size={19} />
          </button>
        </div>

        <div className="px-5 py-5 space-y-4 text-sm text-slate-600 dark:text-slate-300">
          {isIOS ? (
            <ol className="space-y-3">
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-lg bg-[#0F766E]/12 text-[#0F766E] dark:text-[#5EEAD4] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span className="leading-relaxed">
                  Abra o site no <strong>Safari</strong> e toque no botão{' '}
                  <strong className="inline-flex items-center gap-1 align-middle text-slate-900 dark:text-white">
                    <Share size={14} /> Compartilhar
                  </strong>{' '}
                  na barra inferior.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-lg bg-[#0F766E]/12 text-[#0F766E] dark:text-[#5EEAD4] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span className="leading-relaxed">
                  Role as opções e toque em{' '}
                  <strong className="inline-flex items-center gap-1 align-middle text-slate-900 dark:text-white">
                    <PlusSquare size={14} /> Adicionar à Tela de Início
                  </strong>
                  .
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-lg bg-[#0F766E]/12 text-[#0F766E] dark:text-[#5EEAD4] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span className="leading-relaxed">
                  Confirme tocando em <strong>Adicionar</strong> no canto superior direito. O ícone do Vizinhô aparecerá junto aos seus apps.
                </span>
              </li>
            </ol>
          ) : (
            <ol className="space-y-3">
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-lg bg-[#0F766E]/12 text-[#0F766E] dark:text-[#5EEAD4] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span className="leading-relaxed">
                  No <strong>Chrome</strong> ou navegador compatível, toque no menu{' '}
                  <strong className="inline-flex items-center gap-0.5 align-middle text-slate-900 dark:text-white">
                    <MoreVertical size={14} /> três pontos
                  </strong>{' '}
                  no canto superior direito.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-lg bg-[#0F766E]/12 text-[#0F766E] dark:text-[#5EEAD4] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span className="leading-relaxed">
                  Selecione <strong>Instalar app</strong> ou{' '}
                  <strong>Adicionar à tela inicial</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-lg bg-[#0F766E]/12 text-[#0F766E] dark:text-[#5EEAD4] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span className="leading-relaxed">
                  Confirme e o Vizinhô abrirá em tela cheia como um app nativo no seu dispositivo.
                </span>
              </li>
            </ol>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] rounded-2xl bg-[#0F766E] hover:bg-[#0D645D] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-6 left-4 z-50 px-3.5 py-2 rounded-xl bg-[#D97706] text-white text-xs font-semibold shadow-lg flex items-center gap-2"
    >
      <WifiOff size={14} />
      <span>Modo offline · Exibindo dados salvos</span>
    </div>
  );
};
