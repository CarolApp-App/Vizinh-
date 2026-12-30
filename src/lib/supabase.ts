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
}

/**
 * Registers or signs in a user via Supabase Email OTP / Magic Link,
 * attaching first_name + formatted phone in user metadata so the DB trigger
 * populates public.profiles automatically once verified.
 */
export async function requestEmailRegistrationOtp(
  payload: RegistrationPayload
): Promise<{ error: string | null }> {
  if (!supabase) {
    return {
      error:
        'As chaves públicas do Supabase não estão disponíveis neste ambiente.',
    };
  }

  const firstName = payload.firstName.trim();
  const email = payload.email.trim().toLowerCase();
  const digits = normalizePhoneDigits(payload.phone);

  if (firstName.length < 2) {
    return { error: 'Informe seu primeiro nome (mínimo 2 letras).' };
  }
  if (!isValidEmail(email)) {
    return { error: 'Informe um e-mail válido.' };
  }
  if (digits.length < 10) {
    return { error: 'Informe um telefone válido com DDD.' };
  }

  const redirectTo =
    typeof window !== 'undefined' ? window.location.origin : undefined;

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: redirectTo,
      data: {
        first_name: firstName,
        name: firstName,
        phone: formatPhoneBR(digits),
      },
    },
  });

  if (error) {
    return { error: translateSupabaseAuthError(error.message) };
  }
  return { error: null };
}

/**
 * Requests a login link / 6-digit OTP code for an already-registered email.
 */
export async function requestEmailSignInOtp(
  email: string
): Promise<{ error: string | null }> {
  if (!supabase) {
    return {
      error:
        'As chaves públicas do Supabase não estão disponíveis neste ambiente.',
    };
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return { error: 'Informe o e-mail cadastrado.' };
  }

  const redirectTo =
    typeof window !== 'undefined' ? window.location.origin : undefined;

  const { error } = await supabase.auth.signInWithOtp({
    email: cleanEmail,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: redirectTo,
    },
  });

  if (error) {
    return { error: translateSupabaseAuthError(error.message) };
  }
  return { error: null };
}

/**
 * Verifies the 6-digit code sent by Supabase Auth to the user's email.
 */
export async function verifyEmailOtpCode(
  email: string,
  code: string
): Promise<{ session: Session | null; user: User | null; error: string | null }> {
  if (!supabase) {
    return {
      session: null,
      user: null,
      error: 'As chaves públicas do Supabase não estão disponíveis neste ambiente.',
    };
  }

  const cleanEmail = email.trim().toLowerCase();
  const token = code.replace(/\D/g, '');
  if (!isValidEmail(cleanEmail) || token.length < 6) {
    return {
      session: null,
      user: null,
      error: 'Digite o código de 6 dígitos enviado para o seu e-mail.',
    };
  }

  const { data, error } = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token,
    type: 'email',
  });

  if (error) {
    return {
      session: null,
      user: null,
      error: translateSupabaseAuthError(error.message),
    };
  }

  return { session: data.session, user: data.user, error: null };
}

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

function translateSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('signups not allowed') || lower.includes('user not found')) {
    return 'E-mail ainda não cadastrado. Use a aba "Criar cadastro" para entrar.';
  }
  if (lower.includes('email') && lower.includes('disabled')) {
    return 'Ative o provedor Email em Authentication → Providers no Supabase.';
  }
  if (lower.includes('expired') || lower.includes('invalid') || lower.includes('token')) {
    return 'Código inválido ou expirado. Solicite um novo código ou clique no link enviado no e-mail.';
  }
  if (
    lower.includes('rate limit') ||
    lower.includes('too many') ||
    lower.includes('security purposes')
  ) {
    return 'Aguarde alguns segundos antes de solicitar um novo e-mail de acesso.';
  }
  return message || 'Não foi possível concluir a autenticação agora.';
}
