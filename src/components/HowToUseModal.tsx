import React, { useEffect } from 'react';
import {
  Bell,
  Clock,
  HelpCircle,
  MapPin,
  PawPrint,
  PlusCircle,
  ShieldAlert,
  Smartphone,
  UserCheck,
  Users,
  X,
} from 'lucide-react';

interface HowToUseModalProps {
  open: boolean;
  onClose: () => void;
}

interface GuideStep {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  description: string;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    icon: <UserCheck size={18} />,
    iconBg: 'bg-[#0F766E]/12 text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF]',
    title: '1. Complete seu Perfil',
    description:
      'Abra a aba Perfil e preencha seu primeiro nome e telefone (o e-mail é opcional). Isso libera a criação de avisos, Pets e o botão SOS.',
  },
  {
    icon: <MapPin size={18} />,
    iconBg: 'bg-[#0EA5E9]/12 text-[#0284C7] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]',
    title: '2. Mapa e raio da vizinhança',
    description:
      'Permita o acesso ao GPS para centralizar o mapa na sua região e escolha o raio de alertas desejado (500 m, 1 km ou 2 km).',
  },
  {
    icon: <PlusCircle size={18} />,
    iconBg: 'bg-[#10B981]/12 text-[#059669] dark:bg-[#34D399]/15 dark:text-[#34D399]',
    title: '3. Publicar avisos em segundos',
    description:
      'Toque em Avisar (ou no botão +) e escolha a categoria. Em Serviços (Água, Luz ou Internet), selecione a operadora para receber o telefone oficial após publicar.',
  },
  {
    icon: <ShieldAlert size={18} />,
    iconBg: 'bg-[#EF4444]/12 text-[#DC2626] dark:bg-[#F87171]/15 dark:text-[#FCA5A5]',
    title: '4. Botão SOS (segurar 2s)',
    description:
      'Em emergência, pressione e segure o botão SOS por 2 segundos até completar o círculo. O alerta avisa os vizinhos do raio e exibe atalhos para 190, 192 e 193.',
  },
  {
    icon: <PawPrint size={18} />,
    iconBg: 'bg-[#F59E0B]/12 text-[#D97706] dark:bg-[#FBBF24]/15 dark:text-[#FCD34D]',
    title: '5. Pets perdidos e Obras',
    description:
      'Avisos comuns somem automaticamente após 12 horas. Pets desaparecidos pedem confirmação a cada 3 dias e Obras permanecem no mapa com verificação a cada 10 dias.',
  },
  {
    icon: <Users size={18} />,
    iconBg: 'bg-[#6366F1]/12 text-[#4F46E5] dark:bg-[#818CF8]/15 dark:text-[#A5B4FC]',
    title: '6. Confirme, converse e ajude',
    description:
      'Nos alertas do feed, confirme se o problema continua ou marque como resolvido. Use a aba Vizinhos para trocar informações rápidas com a região.',
  },
  {
    icon: <Bell size={18} />,
    iconBg: 'bg-[#14B8A6]/12 text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:text-[#5EEAD4]',
    title: '7. Notificações e app no celular',
    description:
      'Ative as notificações na aba Perfil para receber alertas no celular. Você também pode instalar o Vizinhô na tela inicial em Android, iPhone ou computador.',
  },
];

export const HowToUseModal: React.FC<HowToUseModalProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-to-use-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1D1F] shadow-2xl animate-sheet-in overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200/75 dark:border-white/8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#0F766E]/12 text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
              <HelpCircle size={22} />
            </div>
            <div className="min-w-0">
              <h2
                id="how-to-use-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white"
              >
                Como usar o Vizinhô
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Guia rápido para proteger e acompanhar sua vizinhança
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar guia Como Usar"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-3">
          {GUIDE_STEPS.map((step) => (
            <div
              key={step.title}
              className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/6"
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${step.iconBg}`}
              >
                {step.icon}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {step.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {step.description}
                </p>
              </div>
            </div>
          ))}

          {/* Quick summary footer hint */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock size={13} className="text-[#0F766E] dark:text-[#2DD4BF]" />
              Avisos expiram em 12h (exceto Pets e Obras)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Smartphone size={13} className="text-[#0F766E] dark:text-[#2DD4BF]" />
              Funciona no celular, tablet e PC
            </span>
          </div>
        </div>

        {/* Footer Action */}
        <div className="px-5 sm:px-6 pt-3 pb-5 border-t border-slate-200/75 dark:border-white/8 shrink-0 bg-white dark:bg-[#1C1D1F]">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-2xl bg-[#0F766E] hover:bg-[#0D645D] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Entendi, começar a usar
          </button>
        </div>
      </div>
    </div>
  );
};
