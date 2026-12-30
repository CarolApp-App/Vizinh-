export type MobileNotificationPermission =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export function getNotificationPermissionState(): MobileNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

/**
 * Registers the lightweight service worker needed by Android Chrome for showNotification().
 */
export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) {
      return existing;
    }
    const ready = await navigator.serviceWorker.ready;
    return ready ?? null;
  } catch {
    return null;
  }
}

export async function requestMobileNotificationPermission(): Promise<MobileNotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    await registerNotificationServiceWorker();
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export interface AlertPushPayload {
  title: string;
  body: string;
  tag: string;
  isSos?: boolean;
}

/**
 * Fires a real device notification (preferring ServiceWorkerRegistration.showNotification
 * for Android Chrome compatibility, falling back to window.Notification on desktop)
 * plus subtle haptic vibration on mobile phones.
 */
export async function triggerDeviceNotification(
  payload: AlertPushPayload
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(payload.isSos ? [220, 80, 220, 80, 220] : [120, 60, 120]);
    } catch {
      // ignore vibration errors
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }

  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body: payload.body,
    tag: payload.tag,
    requireInteraction: Boolean(payload.isSos),
    renotify: true,
    vibrate: payload.isSos ? [220, 80, 220, 80, 220] : [120, 60, 120],
  };

  try {
    if ('serviceWorker' in navigator) {
      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        reg = (await registerNotificationServiceWorker()) ?? undefined;
      }
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(payload.title, options);
        return true;
      }
    }
  } catch {
    // Fall back to window.Notification below
  }

  try {
    new Notification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      requireInteraction: Boolean(payload.isSos),
    });
    return true;
  } catch {
    return false;
  }
}

/** Formats Brazilian phone digits as (11) 99999-9999 */
export function formatPhoneBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/** Validates a required email address. */
export function isValidEmail(raw: string): boolean {
  const clean = raw.trim();
  if (!clean) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

/** Checks if the user completed mandatory registration: first name, valid email, and phone. */
export function isUserRegistered(
  name: string,
  email: string | undefined,
  phone: string
): boolean {
  const cleanName = name.trim();
  const digits = phone.replace(/\D/g, '');
  return cleanName.length >= 2 && isValidEmail(email || '') && digits.length >= 10;
}

/** Checks if the user filled the required first name and a valid phone number */
export function isProfileReadyForAlerts(
  name: string,
  phone: string,
  email?: string
): boolean {
  const cleanName = name.trim();
  const digits = phone.replace(/\D/g, '');
  const emailOk = email === undefined ? true : isValidEmail(email);
  return cleanName.length >= 2 && digits.length >= 10 && emailOk;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const ADMIN_PHONE_DIGITS = '41987793974';

/** Strips non-digits and optional leading Brazilian country code (55). */
export function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('55') && digits.length > 11) {
    return digits.slice(2);
  }
  return digits;
}

/** Strict check: only phone 41987793974 has ADM access to the profiles report. */
export function isAdminPhone(phone: string): boolean {
  return normalizePhoneDigits(phone) === ADMIN_PHONE_DIGITS;
}

/** Validates email only when provided (empty string is allowed since email is optional). */
export function isValidOptionalEmail(raw: string): boolean {
  const clean = raw.trim();
  if (!clean) return true;
  return isValidEmail(clean);
}

/** Returns true only when the current user phone matches the author who posted the pet. */
export function isPetListingAuthor(
  item: { createdByPhone?: string; ownerName?: string },
  userPhone: string
): boolean {
  const userDigits = normalizePhoneDigits(userPhone);
  const creatorDigits = item.createdByPhone
    ? normalizePhoneDigits(item.createdByPhone)
    : '';
  if (creatorDigits) {
    return userDigits.length >= 10 && creatorDigits === userDigits;
  }
  return Boolean(item.ownerName?.includes('(você)'));
}

