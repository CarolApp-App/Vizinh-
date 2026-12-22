import React, { useState } from 'react';
import {
  Bell,
  Code2,
  Copy,
  Check,
  Lock,
  MapPin,
  Moon,
  Sun,
  Users,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  MonitoringRadius,
  NotificationPrefs,
  UserProfile,
} from '../types/vizinho';
import {
  FIRESTORE_SCHEMA_SQL,
  FOLDER_STRUCTURE_TREE,
} from '../data/mockData';

interface ProfileViewProps {
  profile: UserProfile;
  isDark: boolean;
  onToggleTheme: () => void;
  onChangeRadius: (radius: MonitoringRadius) => void;
  onToggleNotification: (key: keyof NotificationPrefs) => void;
  alertsInsideRadiusCount: number;
}

const NOTIF_OPTIONS: {
  key: keyof NotificationPrefs;
  label: string;
  desc: string;
  color: string;
}[] = [
  {
    key: 'sos',
    label: 'SOS e Emergência',
    desc: 'Prioridade máxima imediata no seu raio',
    color: '#EF4444',
  },
  {
    key: 'seguranca',
    label: 'Segurança / Perigo',
    desc: 'Assaltos, furtos e atividade suspeita',
    color: '#EF4444',
  },
  {
    key: 'clima',
    label: 'Clima e Riscos Naturais',
    desc: 'Alagamento, queda de árvore e vendaval',
    color: '#2563EB',
  },
  {
    key: 'pets',
    label: 'Pets Perdidos e Encontrados',
    desc: 'Avisos urgentes de animais próximos',
    color: '#F59E0B',
  },
  {
    key: 'servicos',
    label: 'Serviços e Infraestrutura',
    desc: 'Falta de luz, água, iluminação ou cabo',
    color: '#7C3AED',
  },
  {
    key: 'obras',
    label: 'Obras e Trânsito',
    desc: 'Interdições, buracos e desvios',
    color: '#D97706',
  },
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  isDark,
  onToggleTheme,
  onChangeRadius,
  onToggleNotification,
  alertsInsideRadiusCount,
}) => {
  const [showDocs, setShowDocs] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'tree' | 'schema' | null>(null);

  const handleCopy = async (content: string, key: 'tree' | 'schema') => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="max-w-4xl mx-auto space-y-6">
      {/* Header card */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#0F766E] text-white font-display text-lg font-bold flex items-center justify-center shrink-0">
            {profile.initials}
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {profile.name}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {profile.baseStreet} · {profile.neighborhood}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="min-h-[42px] px-4 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-200 dark:hover:bg-white/16 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          {isDark ? <Sun size={16} /> : <Moon size={16} />}
          <span>{isDark ? 'Usar modo claro' : 'Usar modo escuro'}</span>
        </button>
      </div>

      {/* Monitoring Radius & Privacy */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-5">
          <div className="flex items-center gap-2 mb-1">
            <MapPin size={17} className="text-[#0F766E]" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Raio de monitoramento
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Receba apenas alertas relevantes à distância escolhida. Hoje há{' '}
            <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
              {alertsInsideRadiusCount} registros
            </span>{' '}
            nesse alcance.
          </p>

          <div className="grid grid-cols-3 gap-2 mt-4">
            {([500, 1000, 3000] as MonitoringRadius[]).map((r) => {
              const active = profile.radiusMeters === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChangeRadius(r)}
                  className={`min-h-[46px] rounded-xl text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F766E] text-white shadow-sm'
                      : 'bg-[#F8F9FA] dark:bg-[#25272A] text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/12'
                  }`}
                >
                  {r >= 1000 ? `${r / 1000} km` : `${r} m`}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-5">
          <div className="flex items-center gap-2 mb-1">
            <Lock size={17} className="text-[#0F766E]" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Endereço base & privacidade
            </h2>
          </div>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 mt-3">
            {profile.baseStreet}, {profile.neighborhood}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
            Por segurança, o número da sua casa nunca é exibido nos alertas públicos. Vizinhos veem apenas a rua ou um raio aproximado no mapa.
          </p>
        </div>
      </div>

      {/* Granular Push Preferences */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-5">
        <div className="flex items-center gap-2 mb-1">
          <Bell size={17} className="text-[#0F766E]" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Preferências de notificações push
          </h2>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Personalize quais categorias podem interromper você (ex: silenciar obras, manter SOS e clima ativos).
        </p>

        <div className="divide-y divide-slate-100 dark:divide-white/8">
          {NOTIF_OPTIONS.map((item) => {
            const enabled = profile.notifications[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {item.label}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {item.desc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`Notificações para ${item.label}`}
                  onClick={() => onToggleNotification(item.key)}
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                    enabled ? 'bg-[#0F766E]' : 'bg-slate-300 dark:bg-white/20'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Emergency Contacts */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-5">
        <div className="flex items-center gap-2 mb-3">
          <Users size={17} className="text-[#EF4444]" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Contatos acionados no botão SOS
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {profile.emergencyContacts.map((c) => (
            <div
              key={c.phone}
              className="rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] p-3.5"
            >
              <div className="text-xs text-[#0F766E] dark:text-[#5EEAD4] font-semibold">
                {c.relation}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                {c.name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {c.phone}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Expandable Architecture & Schema Reference */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDocs((s) => !s)}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Code2 size={18} className="text-[#0F766E]" />
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Arquitetura recomendada & Esquema Firestore
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Estrutura de pastas React Native (Expo) e coleções Usuários, Alertas e Pets
              </p>
            </div>
          </div>
          {showDocs ? (
            <ChevronUp size={18} className="text-slate-400" />
          ) : (
            <ChevronDown size={18} className="text-slate-400" />
          )}
        </button>

        {showDocs && (
          <div className="px-5 pb-5 space-y-4 border-t border-slate-100 dark:border-white/8 pt-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  1. Estrutura de pastas (React Native + Expo)
                </h3>
                <button
                  type="button"
                  onClick={() => handleCopy(FOLDER_STRUCTURE_TREE, 'tree')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#5EEAD4] cursor-pointer"
                >
                  {copiedKey === 'tree' ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedKey === 'tree' ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 text-xs overflow-x-auto leading-relaxed font-mono">
                {FOLDER_STRUCTURE_TREE}
              </pre>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  2. Esquema do banco de dados (Firebase Firestore)
                </h3>
                <button
                  type="button"
                  onClick={() => handleCopy(FIRESTORE_SCHEMA_SQL, 'schema')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#5EEAD4] cursor-pointer"
                >
                  {copiedKey === 'schema' ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedKey === 'schema' ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 text-xs overflow-x-auto leading-relaxed font-mono">
                {FIRESTORE_SCHEMA_SQL}
              </pre>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
