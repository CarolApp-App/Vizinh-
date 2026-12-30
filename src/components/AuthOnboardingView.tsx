import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Moon,
  Phone,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { VizinhoLogo } from './VizinhoLogo';
import { RegisteredProfileRecord } from '../types/vizinho';
import {
  formatPhoneBR,
  isValidEmail,
  normalizePhoneDigits,
} from '../utils/notifications';
import {
  isSupabaseConfigured,
  registerWithEmailPassword,
  signInWithEmailPassword,
} from '../lib/supabase';

interface AuthOnboardingViewProps {
  isDark: boolean;
  onToggleTheme: () => void;
  initialName?: string;
  initialEmail?: string;
  initialPhone?: string;
  registeredProfiles: RegisteredProfileRecord[];
  /** Called when the user finishes registration/sign-in in local fallback mode. */
  onCompleteLocal: (data: { firstName: string; email: string; phone: string }) => void;
  supabaseReady?: boolean;
  hasAuthenticatedSession?: boolean;
  onCompleteExistingSession?: (data: {
    firstName: string;
    email: string;
    phone: string;
  }) => Promise<string | null>;
  onSupabaseAuthenticated: (
    userId: string,
    email: string,
    pendingRegistration?: { firstName: string; email: string; phone: string }
  ) => void;
}

type AuthMode = 'cadastro' | 'entrar';

export const AuthOnboardingView: React.FC<AuthOnboardingViewProps> = ({
  isDark,
  onToggleTheme,
  initialName = '',
  initialEmail = '',
  initialPhone = '',
  registeredProfiles,
  onCompleteLocal,
  supabaseReady,
  hasAuthenticatedSession = false,
  onCompleteExistingSession,
  onSupabaseAuthenticated,
}) => {
  const cloudEnabled = supabaseReady ?? isSupabaseConfigured;
  const [mode, setMode] = useState<AuthMode>('cadastro');
  const [firstName, setFirstName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [phone, setPhone] = useState(initialPhone);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingConfirmNotice, setPendingConfirmNotice] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setPendingConfirmNotice(null);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPendingConfirmNotice(null);

    const cleanEmail = email.trim().toLowerCase();

    if (mode === 'cadastro') {
      const cleanName = firstName.trim();
      const digits = normalizePhoneDigits(phone);

      if (cleanName.length < 2) {
        setError('Informe seu primeiro nome (mínimo 2 letras).');
        return;
      }
      if (!isValidEmail(cleanEmail)) {
        setError('Informe um e-mail válido.');
        return;
      }
      if (digits.length < 10) {
        setError('Informe um telefone válido com DDD (ex: (41) 99999-9999).');
        return;
      }

      const formattedPhone = formatPhoneBR(digits);

      if (!cloudEnabled) {
        onCompleteLocal({
          firstName: cleanName,
          email: cleanEmail,
          phone: formattedPhone,
        });
        return;
      }

      if (hasAuthenticatedSession && onCompleteExistingSession) {
        setBusy(true);
        const saveErr = await onCompleteExistingSession({
          firstName: cleanName,
          email: cleanEmail,
          phone: formattedPhone,
        });
        setBusy(false);
        if (saveErr) {
          setError(saveErr);
        }
        return;
      }

      if (password.length < 6) {
        setError('Crie uma senha com pelo menos 6 caracteres.');
        return;
      }

      setBusy(true);
      const { user, session, needsEmailConfirmation, error: authErr } =
        await registerWithEmailPassword({
          firstName: cleanName,
          email: cleanEmail,
          phone: formattedPhone,
          password,
        });
      setBusy(false);

      if (authErr) {
        setError(authErr);
        return;
      }

      if (needsEmailConfirmation || !session || !user) {
        setPendingConfirmNotice(
          `Seu cadastro foi gravado no Supabase para ${cleanEmail}, mas o projeto ainda está com "Confirm email" ativado. Para entrar direto sem confirmação, desative "Confirm email" em Authentication → Providers → Email no painel do Supabase.`
        );
        return;
      }

      onSupabaseAuthenticated(user.id, user.email || cleanEmail, {
        firstName: cleanName,
        email: cleanEmail,
        phone: formattedPhone,
      });
      return;
    }

    // Returning user sign-in mode
    if (!isValidEmail(cleanEmail)) {
      setError('Informe o e-mail usado no seu cadastro.');
      return;
    }

    if (!cloudEnabled) {
      const found = registeredProfiles.find(
        (p) => (p.email || '').trim().toLowerCase() === cleanEmail
      );
      if (!found) {
        setError('E-mail ainda não cadastrado neste aparelho. Crie seu cadastro primeiro.');
        return;
      }
      onCompleteLocal({
        firstName: found.name,
        email: found.email || cleanEmail,
        phone: found.phone,
      });
      return;
    }

    if (!password) {
      setError('Digite sua senha para entrar.');
      return;
    }

    setBusy(true);
    const { user, session, error: authErr } = await signInWithEmailPassword(
      cleanEmail,
      password
    );
    setBusy(false);

    if (authErr || !user || !session) {
      setError(authErr || 'Não foi possível entrar agora. Confira seus dados.');
      return;
    }

    onSupabaseAuthenticated(user.id, user.email || cleanEmail);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#121315] text-slate-900 dark:text-slate-100 flex flex-col relative overflow-hidden">
      {/* Subtle atmospheric glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(15,118,110,0.12),_transparent_55%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(45,212,191,0.10),_transparent_55%)]"
      />

      {/* Top bar */}
      <header className="relative z-10 w-full max-w-md mx-auto px-5 pt-6 flex items-center justify-between">
        <VizinhoLogo />
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
          className="w-10 h-10 rounded-xl bg-white dark:bg-[#1C1D1F] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>

      {/* Main Centered Onboarding Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/80 dark:border-white/10 shadow-xl shadow-slate-900/5 dark:shadow-black/30 p-6 sm:p-7 space-y-5">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {mode === 'cadastro' ? 'Cadastre-se no Vizinhô' : 'Entrar na sua conta'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {mode === 'cadastro'
                ? 'Preencha seus dados para acessar direto os alertas e vizinhos da sua área.'
                : 'Informe seu e-mail e senha cadastrados para entrar.'}
            </p>
          </div>

          {/* Segmented mode switcher */}
          {!hasAuthenticatedSession && (
            <div
              role="tablist"
              aria-label="Tipo de acesso"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#25272A]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'cadastro'}
                onClick={() => switchMode('cadastro')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  mode === 'cadastro'
                    ? 'bg-white dark:bg-[#1C1D1F] text-[#0F766E] dark:text-[#2DD4BF] shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Criar cadastro
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'entrar'}
                onClick={() => switchMode('entrar')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  mode === 'entrar'
                    ? 'bg-white dark:bg-[#1C1D1F] text-[#0F766E] dark:text-[#2DD4BF] shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Já sou cadastrado
              </button>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmitForm(e)} className="space-y-4">
            {mode === 'cadastro' && (
              <div>
                <label
                  htmlFor="auth-first-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  Primeiro nome <span className="text-[#EF4444]">*</span>
                </label>
                <div className="relative">
                  <UserIcon
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="auth-first-name"
                    type="text"
                    required
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(e) => {
                      setFirstName(e.target.value);
                      setError(null);
                    }}
                    placeholder="Ex: Ana"
                    className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
              >
                E-mail <span className="text-[#EF4444]">*</span>
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="auth-email"
                  type="email"
                  inputMode="email"
                  required
                  autoComplete="email"
                  readOnly={hasAuthenticatedSession && Boolean(initialEmail)}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                    setPendingConfirmNotice(null);
                  }}
                  placeholder="voce@email.com"
                  className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white read-only:opacity-70 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                />
              </div>
            </div>

            {mode === 'cadastro' && (
              <div>
                <label
                  htmlFor="auth-phone"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  Telefone / WhatsApp <span className="text-[#EF4444]">*</span>
                </label>
                <div className="relative">
                  <Phone
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="auth-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(formatPhoneBR(e.target.value));
                      setError(null);
                    }}
                    placeholder="(41) 99999-9999"
                    className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  />
                </div>
              </div>
            )}

            {cloudEnabled && !hasAuthenticatedSession && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  {mode === 'cadastro' ? 'Crie uma senha (mín. 6 caracteres)' : 'Senha'}{' '}
                  <span className="text-[#EF4444]">*</span>
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'cadastro' ? 6 : undefined}
                    autoComplete={mode === 'cadastro' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    placeholder={mode === 'cadastro' ? 'Mínimo 6 caracteres' : 'Digite sua senha'}
                    className="w-full min-h-[46px] pl-10 pr-11 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            )}

            {pendingConfirmNotice && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{pendingConfirmNotice}</span>
              </div>
            )}

            {error && (
              <p className="text-xs font-semibold text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/20 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] px-5 rounded-xl bg-[#0F766E] hover:bg-[#0D645D] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {busy ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <>
                  <span>
                    {mode === 'cadastro' ? 'Cadastrar e entrar' : 'Entrar no app'}
                  </span>
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 dark:border-white/8 flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            <Lock size={13} className="shrink-0 mt-0.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>
              Privacidade garantida: o número da sua casa nunca é exibido. Os avisos ficam visíveis apenas para vizinhos da sua área.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
};
