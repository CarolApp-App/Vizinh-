import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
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
  Plus,
  Trash2,
  AlertCircle,
  Smartphone,
} from 'lucide-react';
import {
  MonitoringRadius,
  NotificationPrefs,
  RegisteredProfileRecord,
  UserProfile,
} from '../types/vizinho';
import {
  FIRESTORE_SCHEMA_SQL,
  FOLDER_STRUCTURE_TREE,
} from '../data/mockData';
import {
  formatPhoneBR,
  getInitials,
  isAdminPhone,
  isProfileReadyForAlerts,
  isValidOptionalEmail,
  MobileNotificationPermission,
} from '../utils/notifications';
import { PWAInstallButton } from './PWAInstallButton';
import { AdminProfilesReport } from './AdminProfilesReport';

interface ProfileViewProps {
  profile: UserProfile;
  registeredProfiles?: RegisteredProfileRecord[];
  isDark: boolean;
  highlightProfileForm?: boolean;
  onClearHighlight?: () => void;
  notificationPermission: MobileNotificationPermission;
  onRequestNotificationPermission: () => void;
  onTestNotification: () => void;
  onSaveProfile: (updates: Partial<UserProfile>) => void;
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
  registeredProfiles = [],
  isDark,
  highlightProfileForm = false,
  onClearHighlight,
  notificationPermission,
  onRequestNotificationPermission,
  onTestNotification,
  onSaveProfile,
  onToggleTheme,
  onChangeRadius,
  onToggleNotification,
  alertsInsideRadiusCount,
}) => {
  const [nameInput, setNameInput] = useState(profile.name);
  const [phoneInput, setPhoneInput] = useState(profile.phone);
  const [emailInput, setEmailInput] = useState(profile.email || '');
  const [neighborhoodInput, setNeighborhoodInput] = useState(profile.neighborhood);
  const [streetInput, setStreetInput] = useState(profile.baseStreet);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactRelation, setContactRelation] = useState('');

  const [showDocs, setShowDocs] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'tree' | 'schema' | null>(null);

  const nameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNameInput(profile.name);
    setPhoneInput(profile.phone);
    setEmailInput(profile.email || '');
    setNeighborhoodInput(profile.neighborhood);
    setStreetInput(profile.baseStreet);
  }, [profile.name, profile.phone, profile.email, profile.neighborhood, profile.baseStreet]);

  useEffect(() => {
    if (highlightProfileForm) {
      nameRef.current?.focus();
    }
  }, [highlightProfileForm]);

  const profileComplete = isProfileReadyForAlerts(profile.name, profile.phone);
  const isAdm = isAdminPhone(profile.phone);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    const digits = phoneInput.replace(/\D/g, '');
    const cleanEmail = emailInput.trim();

    if (cleanName.length < 2) {
      setFormError('Informe seu primeiro nome (mínimo 2 letras).');
      nameRef.current?.focus();
      return;
    }
    if (digits.length < 10) {
      setFormError('Informe um telefone válido com DDD (ex: (11) 99999-9999).');
      return;
    }
    if (!isValidOptionalEmail(cleanEmail)) {
      setFormError('Informe um e-mail válido ou deixe o campo em branco.');
      return;
    }

    setFormError(null);
    onSaveProfile({
      name: cleanName,
      phone: formatPhoneBR(digits),
      email: cleanEmail,
      initials: getInitials(cleanName),
      neighborhood: neighborhoodInput.trim(),
      baseStreet: streetInput.trim(),
    });
    onClearHighlight?.();
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2600);
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = contactPhone.replace(/\D/g, '');
    if (!contactName.trim() || digits.length < 8) return;
    const next = [
      ...profile.emergencyContacts,
      {
        name: contactName.trim(),
        phone: formatPhoneBR(digits),
        relation: contactRelation.trim() || 'Contato',
      },
    ];
    onSaveProfile({ emergencyContacts: next });
    setContactName('');
    setContactPhone('');
    setContactRelation('');
  };

  const handleRemoveContact = (idx: number) => {
    const next = profile.emergencyContacts.filter((_, i) => i !== idx);
    onSaveProfile({ emergencyContacts: next });
  };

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
            {profile.initials || '?'}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {profileComplete ? profile.name : 'Complete seu perfil'}
              </h1>
              {isAdm && (
                <span className="px-2 py-0.5 rounded-md bg-[#0F766E] text-white text-[10px] font-bold tracking-wide">
                  ADM
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {profileComplete
                ? `${profile.phone}${profile.email ? ` · ${profile.email}` : ''}${profile.neighborhood ? ` · ${profile.neighborhood}` : ''}`
                : 'Informe seu primeiro nome e telefone para publicar avisos'}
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

      {/* Install App on Android / iOS / Web (PWA) */}
      <PWAInstallButton variant="card" />

      {/* Required Profile Form (First Name + Phone) */}
      <form
        onSubmit={handleSave}
        className={`rounded-2xl bg-white dark:bg-[#1C1D1F] p-5 space-y-4 transition-all ${
          highlightProfileForm && !profileComplete
            ? 'ring-2 ring-[#EF4444] shadow-md'
            : 'border border-slate-200/75 dark:border-white/8'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Seus dados para publicação
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Para evitar trotes, só é possível publicar avisos ou pets após preencher primeiro nome e telefone.
            </p>
          </div>
          {profileComplete ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#10B981]">
              <Check size={14} /> Pronto para avisar
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#EF4444]">
              <AlertCircle size={14} /> Pendente
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="profile-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Primeiro nome <span className="text-[#EF4444]">*</span>
            </label>
            <input
              ref={nameRef}
              id="profile-name"
              type="text"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                setFormError(null);
              }}
              placeholder="Ex: Ana"
              autoComplete="given-name"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
            />
          </div>

          <div>
            <label
              htmlFor="profile-phone"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Telefone / WhatsApp <span className="text-[#EF4444]">*</span>
            </label>
            <input
              id="profile-phone"
              type="tel"
              inputMode="tel"
              value={phoneInput}
              onChange={(e) => {
                setPhoneInput(formatPhoneBR(e.target.value));
                setFormError(null);
              }}
              placeholder="(11) 99999-9999"
              autoComplete="tel"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="profile-email"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              E-mail (opcional)
            </label>
            <input
              id="profile-email"
              type="email"
              inputMode="email"
              value={emailInput}
              onChange={(e) => {
                setEmailInput(e.target.value);
                setFormError(null);
              }}
              placeholder="Ex: voce@email.com"
              autoComplete="email"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
            />
          </div>

          <div>
            <label
              htmlFor="profile-neighborhood"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Bairro (opcional)
            </label>
            <input
              id="profile-neighborhood"
              type="text"
              value={neighborhoodInput}
              onChange={(e) => setNeighborhoodInput(e.target.value)}
              placeholder="Ex: Centro"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
            />
          </div>

          <div>
            <label
              htmlFor="profile-street"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Rua de referência, sem número (opcional)
            </label>
            <input
              id="profile-street"
              type="text"
              value={streetInput}
              onChange={(e) => setStreetInput(e.target.value)}
              placeholder="Ex: Rua das Flores"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
            />
          </div>
        </div>

        {formError && (
          <p className="text-xs font-semibold text-[#EF4444]">{formError}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Seu telefone fica salvo localmente neste aparelho e nunca exibimos o número da sua casa.
          </span>
          <button
            type="submit"
            className="min-h-[44px] px-5 rounded-xl bg-[#0F766E] hover:bg-[#0D645D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Check size={16} />
            <span>{savedFeedback ? 'Dados salvos!' : 'Salvar perfil'}</span>
          </button>
        </div>
      </form>

      {/* Exclusive ADM Report (ONLY visible when saved profile phone is 41987793974) */}
      {isAdm && (
        <AdminProfilesReport
          adminPhone={profile.phone}
          profiles={registeredProfiles}
        />
      )}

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
            {profile.baseStreet || profile.neighborhood
              ? [profile.baseStreet, profile.neighborhood].filter(Boolean).join(', ')
              : 'Usando área aproximada do GPS'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
            Por segurança, o número da sua casa nunca é exibido nos alertas públicos. Vizinhos veem apenas a rua ou um raio aproximado no mapa.
          </p>
        </div>
      </div>

      {/* Mobile Notification Activation & Granular Push Preferences */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-5">
        <div className="flex items-center gap-2 mb-1">
          <Bell size={17} className="text-[#0F766E]" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Notificações no celular
          </h2>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Toda vez que um aviso for publicado, disparamos um alerta com vibração e notificação no aparelho.
        </p>

        {/* Device Permission Box */}
        <div className="mb-5 p-4 rounded-2xl bg-[#F8F9FA] dark:bg-[#25272A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                notificationPermission === 'granted'
                  ? 'bg-[#10B981]/15 text-[#10B981]'
                  : notificationPermission === 'denied'
                    ? 'bg-[#EF4444]/15 text-[#EF4444]'
                    : 'bg-[#0F766E]/12 text-[#0F766E] dark:text-[#5EEAD4]'
              }`}
            >
              <Smartphone size={19} />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {notificationPermission === 'granted'
                  ? 'Notificações ativas neste aparelho'
                  : notificationPermission === 'denied'
                    ? 'Notificações bloqueadas no navegador'
                    : notificationPermission === 'unsupported'
                      ? 'Notificação nativa indisponível aqui'
                      : 'Ativar notificações push no celular'}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {notificationPermission === 'granted'
                  ? 'Você receberá alertas em tempo real com som/vibração.'
                  : notificationPermission === 'denied'
                    ? 'Libere a permissão nas configurações do navegador para receber no Android/iOS.'
                    : 'Exibiremos alertas internos no app mesmo se as notificações do sistema estiverem desligadas.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {notificationPermission === 'default' && (
              <button
                type="button"
                onClick={onRequestNotificationPermission}
                className="min-h-[40px] px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D645D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <BellRing size={14} />
                <span>Ativar agora</span>
              </button>
            )}
            <button
              type="button"
              onClick={onTestNotification}
              className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#1C1D1F] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              Testar alerta
            </button>
          </div>
        </div>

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

      {/* Emergency Contacts (starts blank, editable) */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Users size={17} className="text-[#EF4444]" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Contatos acionados no botão SOS
          </h2>
        </div>

        {profile.emergencyContacts.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {profile.emergencyContacts.map((c, idx) => (
              <div
                key={`${c.phone}-${idx}`}
                className="rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] p-3.5 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs text-[#0F766E] dark:text-[#5EEAD4] font-semibold">
                    {c.relation}
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                    {c.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {c.phone}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveContact(idx)}
                  aria-label={`Remover contato ${c.name}`}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer shrink-0"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Nenhum contato de emergência cadastrado ainda. Adicione familiares ou o síndico abaixo.
          </p>
        )}

        <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_140px_auto] gap-2.5">
          <input
            type="text"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            placeholder="Nome do contato"
            className="min-h-[42px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
          />
          <input
            type="tel"
            inputMode="tel"
            value={contactPhone}
            onChange={(e) => setContactPhone(formatPhoneBR(e.target.value))}
            placeholder="(11) 99999-9999"
            className="min-h-[42px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
          />
          <input
            type="text"
            value={contactRelation}
            onChange={(e) => setContactRelation(e.target.value)}
            placeholder="Parentesco"
            className="min-h-[42px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
          />
          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-[#0F766E] hover:text-white text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} />
            <span>Adicionar</span>
          </button>
        </form>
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
