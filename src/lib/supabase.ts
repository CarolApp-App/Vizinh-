import { createClient, Session, SupabaseClient, User } from '@supabase/supabase-js';
import {
  formatPhoneBR,
  isValidEmail,
  normalizePhoneDigits,
} from '../utils/notifications';

function isUnsafePrivateKey(token: string): boolean {
  if (!token) return false;
  if (token.startsWith('sb_secret_')) return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload?.role === 'service_role';
  } catch {
    return false;
  }
}

function isValidSupabaseUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function buildClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Allows Supabase Magic Link verification emails to automatically complete sign-in
      detectSessionInUrl: true,
      storageKey: 'vizinho_supabase_auth',
    },
  });
}

const envUrlCandidates = [
  import.meta.env.VITE_PUBLIC_SUPABASE_URL as string | undefined,
  import.meta.env.VITE_SUPABASE_URL as string | undefined,
];
const envKeyCandidates = [
  import.meta.env.VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY as string | undefined,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined,
  import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
];

const buildUrl =
  envUrlCandidates.map((v) => (v || '').trim()).find((v) => isValidSupabaseUrl(v)) || '';
const rawBuildKeyAny =
  envKeyCandidates.map((v) => (v || '').trim()).find((v) => Boolean(v)) || '';
const buildAnonKey =
  envKeyCandidates
    .map((v) => (v || '').trim())
    .find((v) => Boolean(v) && !isUnsafePrivateKey(v)) || '';

export let isSupabaseUrlValid = isValidSupabaseUrl(buildUrl);
export let hasUnsafeKeyConfigured = Boolean(rawBuildKeyAny) && !buildAnonKey;
export let isSupabaseConfigured =
  Boolean(buildUrl) && Boolean(buildAnonKey) && isSupabaseUrlValid;

export let supabase: SupabaseClient | null = isSupabaseConfigured
  ? buildClient(buildUrl, buildAnonKey)
  : null;

let runtimeInitPromise: Promise<boolean> | null = null;

/**
 * Loads public Supabase config from `/api/config` when build-time VITE_* vars
 * were not embedded (for example, keys set via Publish → Secrets at runtime).
 */
export function initSupabaseRuntimeConfig(): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    return Promise.resolve(true);
  }
  if (runtimeInitPromise) {
    return runtimeInitPromise;
  }

  runtimeInitPromise = (async () => {
    try {
      const res = await fetch('/api/config', {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return false;

      const data = (await res.json()) as {
        configured?: boolean;
        supabaseUrl?: string | null;
        supabaseAnonKey?: string | null;
      };

      const url = (data.supabaseUrl || '').trim();
      const key = (data.supabaseAnonKey || '').trim();
      if (!data.configured || !url || !key) return false;

      const urlValid = isValidSupabaseUrl(url);
      const unsafe = isUnsafePrivateKey(key);
      isSupabaseUrlValid = urlValid;
      hasUnsafeKeyConfigured = unsafe;

      if (!urlValid || unsafe) {
        return false;
      }

      supabase = buildClient(url, key);
      isSupabaseConfigured = true;
      return true;
    } catch {
      return false;
    }
  })();

  return runtimeInitPromise;
}

export interface RegistrationPayload {
  firstName: string;
  email: string;
  phone: string;
  password: string;
}

export interface DirectAuthResult {
  session: Session | null;
  user: User | null;
  needsEmailConfirmation: boolean;
  error: string | null;
}

/**
 * Registers a user directly via Supabase Email + Password (no OTP code step).
 * Attaches first_name + formatted phone in user_metadata so the DB trigger
 * populates public.profiles automatically.
 *
 * For immediate login right after sign-up, "Confirm email" must be turned OFF
 * in Supabase Dashboard → Authentication → Providers → Email.
 */
export async function registerWithEmailPassword(
  payload: RegistrationPayload
): Promise<DirectAuthResult> {
  if (!supabase) {
    return {
      session: null,
      user: null,
      needsEmailConfirmation: false,
      error:
        'As chaves públicas do Supabase não estão disponíveis neste ambiente.',
    };
  }

  const firstName = payload.firstName.trim();
  const email = payload.email.trim().toLowerCase();
  const digits = normalizePhoneDigits(payload.phone);
  const password = payload.password;

  if (firstName.length < 2) {
    return {
      session: null,
      user: null,
      needsEmailConfirmation: false,
      error: 'Informe seu primeiro nome (mínimo 2 letras).',
    };
  }
  if (!isValidEmail(email)) {
    return {
      session: null,
      user: null,
      needsEmailConfirmation: false,
      error: 'Informe um e-mail válido.',
    };
  }
  if (digits.length < 10) {
    return {
      session: null,
      user: null,
      needsEmailConfirmation: false,
      error: 'Informe um telefone válido com DDD.',
    };
  }
  if (password.length < 6) {
    return {
      session: null,
      user: null,
      needsEmailConfirmation: false,
      error: 'Crie uma senha com pelo menos 6 caracteres.',
    };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        first_name: firstName,
        name: firstName,
        phone: formatPhoneBR(digits),
      },
    },
  });

  if (error) {
    return {
      session: null,
      user: null,
      needsEmailConfirmation: false,
      error: translateSupabaseAuthError(error.message),
    };
  }

  // Supabase returns empty identities when attempting to re-register an existing email
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return {
      session: null,
      user: null,
      needsEmailConfirmation: false,
      error: 'Este e-mail já está cadastrado. Use a aba "Já sou cadastrado" para entrar.',
    };
  }

  if (!data.session) {
    return {
      session: null,
      user: data.user,
      needsEmailConfirmation: true,
      error: null,
    };
  }

  return {
    session: data.session,
    user: data.user,
    needsEmailConfirmation: false,
    error: null,
  };
}

/**
 * Signs in a returning user directly with email + password (no OTP code step).
 */
export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<DirectAuthResult> {
  if (!supabase) {
    return {
      session: null,
      user: null,
      needsEmailConfirmation: false,
      error:
        'As chaves públicas do Supabase não estão disponíveis neste ambiente.',
    };
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return {
      session: null,
      user: null,
      needsEmailConfirmation: false,
      error: 'Informe o e-mail cadastrado.',
    };
  }
  if (!password) {
    return {
      session: null,
      user: null,
      needsEmailConfirmation: false,
      error: 'Digite sua senha.',
    };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error) {
    return {
      session: null,
      user: null,
      needsEmailConfirmation: false,
      error: translateSupabaseAuthError(error.message),
    };
  }

  return {
    session: data.session,
    user: data.user,
    needsEmailConfirmation: false,
    error: null,
  };
}

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

function translateSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('already registered') || lower.includes('already exists')) {
    return 'Este e-mail já está cadastrado. Use a aba "Já sou cadastrado" para entrar.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'O Supabase ainda está exigindo confirmação de e-mail para esta conta. Desative "Confirm email" em Authentication → Providers → Email no painel do Supabase.';
  }
  if (lower.includes('signups not allowed')) {
    return 'Novos cadastros estão desativados no painel do Supabase (Authentication → Providers → Email).';
  }
  if (lower.includes('email') && lower.includes('disabled')) {
    return 'Ative o provedor Email em Authentication → Providers no Supabase.';
  }
  if (lower.includes('password') && (lower.includes('short') || lower.includes('least'))) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  if (
    lower.includes('rate limit') ||
    lower.includes('too many') ||
    lower.includes('security purposes')
  ) {
    return 'Muitas tentativas seguidas. Aguarde alguns segundos e tente novamente.';
  }
  return message || 'Não foi possível concluir o acesso agora.';
}
