import { createClient, Session, SupabaseClient, User } from '@supabase/supabase-js';
import {
  formatPhoneBR,
  isValidEmail,
  normalizePhoneDigits,
} from '../utils/notifications';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const rawAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

function isServiceRoleKey(token: string): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload?.role === 'service_role';
  } catch {
    return false;
  }
}

export const isSupabaseUrlValid =
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(rawUrl) || /^https?:\/\/.+/.test(rawUrl);

export const hasUnsafeKeyConfigured = Boolean(rawAnonKey) && isServiceRoleKey(rawAnonKey);

export const isSupabaseConfigured =
  Boolean(rawUrl) && Boolean(rawAnonKey) && isSupabaseUrlValid && !hasUnsafeKeyConfigured;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // Allows Supabase Magic Link verification emails to automatically complete sign-in
        detectSessionInUrl: true,
        storageKey: 'vizinho_supabase_auth',
      },
    })
  : null;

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
        'As chaves públicas do Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) não estão disponíveis neste ambiente.',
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
        'As chaves públicas do Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) não estão disponíveis neste ambiente.',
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
  if (lower.includes('rate limit') || lower.includes('too many') || lower.includes('security purposes')) {
    return 'Aguarde alguns segundos antes de solicitar um novo e-mail de acesso.';
  }
  return message || 'Não foi possível concluir a autenticação agora.';
}
