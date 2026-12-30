import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Map,
  PawPrint,
  Plus,
  Users,
  User,
  Moon,
  Sun,
  CheckCircle2,
  SlidersHorizontal,
  BellRing,
  HelpCircle,
  X,
} from 'lucide-react';
import {
  ALERT_TTL_MS,
  AlertCategory,
  AlertItem,
  AppTab,
  CATEGORY_LIST,
  CATEGORY_META,
  ChatMessage,
  MonitoringRadius,
  NeighborGroup,
  NotificationPrefs,
  PET_CHECKIN_MS,
  PetListing,
  RegisteredProfileRecord,
  SERVICE_TYPE_META,
  UserProfile,
  WORKS_CHECKIN_MS,
} from './types/vizinho';
import {
  EMERGENCY_CONTACTS,
  INITIAL_ALERTS,
  INITIAL_GROUPS,
  INITIAL_MESSAGES,
  INITIAL_PETS,
  INITIAL_USER,
} from './data/mockData';
import { VizinhoLogo } from './components/VizinhoLogo';
import { GeolocationStatus, NeighborhoodMap } from './components/NeighborhoodMap';
import { AlertCard } from './components/AlertCard';
import { CreateAlertModal } from './components/CreateAlertModal';
import { ServiceContactInfo, ServiceContactModal } from './components/ServiceContactModal';
import { PetCheckinModal } from './components/PetCheckinModal';
import { WorksCheckinModal } from './components/WorksCheckinModal';
import { SplashIntro } from './components/SplashIntro';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ActiveSosModal, SosHoldButton } from './components/SosHoldButton';
import { HowToUseModal } from './components/HowToUseModal';
import { NearbyAlertConfirmModal } from './components/NearbyAlertConfirmModal';
import { AuthOnboardingView } from './components/AuthOnboardingView';
import { PetsBoard } from './components/PetsBoard';
import { NeighborsView } from './components/NeighborsView';
import { ProfileView } from './components/ProfileView';
import {
  DEFAULT_CENTER,
  fuzzPublicLocation,
  haversineMeters,
  LatLngPoint,
  offsetLatLng,
  reverseGeocodeNeighborhood,
} from './utils/geo';
import {
  getInitials,
  getNotificationPermissionState,
  isAdminPhone,
  isPetListingAuthor,
  isProfileReadyForAlerts,
  isUserRegistered,
  MobileNotificationPermission,
  normalizePhoneDigits,
  registerNotificationServiceWorker,
  requestMobileNotificationPermission,
  triggerDeviceNotification,
} from './utils/notifications';
import {
  initSupabaseRuntimeConfig,
  isSupabaseConfigured,
  signOutSupabase,
  supabase,
} from './lib/supabase';
import {
  confirmWorkActiveInSupabase,
  fetchAdminProfilesFromSupabase,
  fetchMyProfileFromSupabase,
  fetchVisibleAlertsFromSupabase,
  fetchVisiblePetsFromSupabase,
  publishAlertToSupabase,
  renewPetInSupabase,
  resolvePetInSupabase,
  syncProfileToSupabase,
  voteAlertInSupabase,
} from './services/supabaseService';

const STORAGE_KEYS = {
  alerts: 'vizinho_alerts_v1',
  pets: 'vizinho_pets_v1',
  messages: 'vizinho_messages_v1',
  groups: 'vizinho_groups_v1',
  profile: 'vizinho_profile_v2',
  registeredProfiles: 'vizinho_registered_profiles_v1',
  theme: 'vizinho_theme_v1',
};

function upsertRegisteredProfile(
  list: RegisteredProfileRecord[],
  prof: UserProfile
): RegisteredProfileRecord[] {
  if (!isProfileReadyForAlerts(prof.name, prof.phone)) {
    return list;
  }
  const phoneDigits = normalizePhoneDigits(prof.phone);
  const nowIso = new Date().toISOString();
  const idx = list.findIndex((item) => item.phoneDigits === phoneDigits);

  if (idx >= 0) {
    const updated = [...list];
    updated[idx] = {
      ...updated[idx],
      name: prof.name.trim(),
      phone: prof.phone,
      email: prof.email?.trim() || '',
      neighborhood: prof.neighborhood.trim(),
      baseStreet: prof.baseStreet.trim(),
      radiusMeters: prof.radiusMeters,
      updatedAt: nowIso,
    };
    return updated;
  }

  return [
    {
      phoneDigits,
      name: prof.name.trim(),
      phone: prof.phone,
      email: prof.email?.trim() || '',
      neighborhood: prof.neighborhood.trim(),
      baseStreet: prof.baseStreet.trim(),
      radiusMeters: prof.radiusMeters,
      registeredAt: nowIso,
      updatedAt: nowIso,
    },
    ...list,
  ];
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function isAlertByUser(alert: AlertItem, userPhone: string): boolean {
  return isPetListingAuthor(
    { createdByPhone: alert.createdByPhone, ownerName: alert.authorName },
    userPhone
  );
}

function filterActiveAlerts(
  list: AlertItem[],
  userPhone = '',
  nowMs = Date.now()
): AlertItem[] {
  return list.filter((alert) => {
    // Alerts always remain visible to the user who created them until closed/deleted
    if (isAlertByUser(alert, userPhone)) {
      return true;
    }
    // Lost/found pets follow the 3-day renewal check-in; Obras persist with a 10-day check-in
    if (alert.category === 'pets' || alert.petId || alert.category === 'obras') {
      return true;
    }
    const createdMs = new Date(alert.createdAt).getTime();
    if (!Number.isFinite(createdMs)) return true;
    return nowMs - createdMs < ALERT_TTL_MS;
  });
}

function findPetDueForCheckin(
  pets: PetListing[],
  userPhone: string,
  dismissedIds: string[],
  nowMs = Date.now()
): PetListing | null {
  const dismissed = new Set(dismissedIds);

  for (const pet of pets) {
    if (pet.status !== 'perdido') continue;
    if (dismissed.has(pet.id)) continue;

    if (!isPetListingAuthor(pet, userPhone)) continue;

    const refIso = pet.lastCheckedAt || pet.createdAt;
    if (!refIso) continue;
    const refMs = new Date(refIso).getTime();
    if (!Number.isFinite(refMs)) continue;

    if (nowMs - refMs >= PET_CHECKIN_MS) {
      return pet;
    }
  }
  return null;
}

function findWorkDueForCheckin(
  alerts: AlertItem[],
  dismissedIds: string[],
  nowMs = Date.now()
): AlertItem | null {
  const dismissed = new Set(dismissedIds);

  for (const alert of alerts) {
    if (alert.category !== 'obras') continue;
    if (alert.status !== 'ativo' && alert.status !== 'verificacao') continue;
    if (dismissed.has(alert.id)) continue;

    const refIso = alert.lastCheckedAt || alert.createdAt;
    if (!refIso) continue;
    const refMs = new Date(refIso).getTime();
    if (!Number.isFinite(refMs)) continue;

    if (nowMs - refMs >= WORKS_CHECKIN_MS) {
      return alert;
    }
  }
  return null;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('inicio');
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.theme);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return false;
    } catch {
      return false;
    }
  });

  const [alerts, setAlerts] = useState<AlertItem[]>(() => {
    const savedProfile = loadJson<UserProfile>(STORAGE_KEYS.profile, INITIAL_USER);
    return filterActiveAlerts(
      loadJson<AlertItem[]>(STORAGE_KEYS.alerts, INITIAL_ALERTS),
      savedProfile.phone
    );
  });
  const [pets, setPets] = useState<PetListing[]>(() =>
    loadJson<PetListing[]>(STORAGE_KEYS.pets, INITIAL_PETS)
  );
  const [groups, setGroups] = useState<NeighborGroup[]>(() =>
    loadJson<NeighborGroup[]>(STORAGE_KEYS.groups, INITIAL_GROUPS)
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadJson<ChatMessage[]>(STORAGE_KEYS.messages, INITIAL_MESSAGES)
  );
  const [profile, setProfile] = useState<UserProfile>(() =>
    loadJson<UserProfile>(STORAGE_KEYS.profile, INITIAL_USER)
  );
  const [registeredProfiles, setRegisteredProfiles] = useState<
    RegisteredProfileRecord[]
  >(() => {
    const savedList = loadJson<RegisteredProfileRecord[]>(
      STORAGE_KEYS.registeredProfiles,
      []
    );
    const savedProfile = loadJson<UserProfile>(STORAGE_KEYS.profile, INITIAL_USER);
    return upsertRegisteredProfile(savedList, savedProfile);
  });

  // Feed & Map interactive state
  const [categoryFilter, setCategoryFilter] = useState<'todos' | AlertCategory>('todos');
  const [onlyInsideRadius, setOnlyInsideRadius] = useState(false);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [focusedPetId, setFocusedPetId] = useState<string | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<string>(INITIAL_GROUPS[0].id);

  // Modal & SOS state
  const [showSplash, setShowSplash] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [createInitialCategory, setCreateInitialCategory] = useState<AlertCategory | null>(null);
  const [activeSosAlertId, setActiveSosAlertId] = useState<string | null>(null);
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [howToUseOpen, setHowToUseOpen] = useState(false);
  const [serviceContactInfo, setServiceContactInfo] = useState<ServiceContactInfo | null>(null);
  const [incomingAlertForConfirm, setIncomingAlertForConfirm] =
    useState<AlertItem | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [authPhone, setAuthPhone] = useState<string | null>(null);
  const [isServerAdmin, setIsServerAdmin] = useState(false);
  const [supabaseReady, setSupabaseReady] = useState(isSupabaseConfigured);
  const [authSessionChecked, setAuthSessionChecked] = useState(false);
  const seenRemoteAlertIdsRef = useRef<Set<string>>(new Set());
  const [dismissedCheckinIds, setDismissedCheckinIds] = useState<string[]>([]);
  const [dismissedWorkIds, setDismissedWorkIds] = useState<string[]>([]);
  const [checkinTick, setCheckinTick] = useState(0);
  const notifiedCheckinRef = useRef<Set<string>>(new Set());
  const notifiedWorkCheckinRef = useRef<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const [highlightProfileForm, setHighlightProfileForm] = useState(false);
  const [notificationPermission, setNotificationPermission] =
    useState<MobileNotificationPermission>(() => getNotificationPermissionState());
  const [pushBanner, setPushBanner] = useState<{
    id: string;
    title: string;
    body: string;
    color: string;
    alertId?: string;
    isSos?: boolean;
  } | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  // Device Geolocation state (Leaflet / OpenStreetMap — 100% open & free)
  const [mapCenter, setMapCenter] = useState<LatLngPoint>(DEFAULT_CENTER);
  const [locationStatus, setLocationStatus] = useState<GeolocationStatus>('idle');
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [detectedArea, setDetectedArea] = useState<string | null>(null);
  const [fitVersion, setFitVersion] = useState(0);
  const reanchoredRef = useRef(false);

  const profileReady = isProfileReadyForAlerts(profile.name, profile.phone);

  const handleFinishSplash = useCallback(() => {
    setShowSplash(false);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const showPushBanner = useCallback(
    (payload: {
      title: string;
      body: string;
      color: string;
      alertId?: string;
      isSos?: boolean;
    }) => {
      if (bannerTimerRef.current) {
        window.clearTimeout(bannerTimerRef.current);
      }
      const id = `bnr-${Date.now()}`;
      setPushBanner({ id, ...payload });
      bannerTimerRef.current = window.setTimeout(() => {
        setPushBanner((curr) => (curr?.id === id ? null : curr));
      }, 6000);
    },
    []
  );

  useEffect(() => {
    void registerNotificationServiceWorker();
    return () => {
      if (bannerTimerRef.current) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  // Load runtime Supabase config (Publish → Secrets), restore session & hydrate profile
  useEffect(() => {
    let active = true;
    let unsubscribeAuth: (() => void) | null = null;

    const applySession = async (
      session: { user?: { id: string; email?: string | null; phone?: string | null } } | null
    ) => {
      if (!active) return;
      const user = session?.user ?? null;
      setAuthUserId(user?.id ?? null);
      setAuthEmail(user?.email ?? null);
      setAuthPhone(user?.phone ?? null);

      if (user?.id) {
        const { data: remoteProf, error: profErr } = await fetchMyProfileFromSupabase();
        if (!active) return;
        if (profErr) {
          showToast(`Não foi possível carregar seu perfil do Supabase: ${profErr}`);
        } else if (remoteProf) {
          setIsServerAdmin(remoteProf.isAdmin);
          setProfile((prev) => {
            const sameEmail =
              !prev.email ||
              !user.email ||
              prev.email.trim().toLowerCase() === user.email.trim().toLowerCase();
            const mergedName =
              remoteProf.profile.name || (sameEmail ? prev.name : '');
            const mergedPhone =
              remoteProf.profile.phone || (sameEmail ? prev.phone : '');
            return {
              ...prev,
              ...remoteProf.profile,
              name: mergedName,
              phone: mergedPhone,
              initials:
                remoteProf.profile.initials && remoteProf.profile.initials !== '?'
                  ? remoteProf.profile.initials
                  : mergedName
                    ? getInitials(mergedName)
                    : '?',
              email: user.email || remoteProf.profile.email || (sameEmail ? prev.email : '') || '',
            };
          });
          if (remoteProf.lat !== null && remoteProf.lng !== null) {
            setMapCenter({ lat: remoteProf.lat, lng: remoteProf.lng });
          }
        }
      } else {
        setIsServerAdmin(false);
      }
      setAuthSessionChecked(true);
    };

    const bootstrap = async () => {
      const configured = await initSupabaseRuntimeConfig();
      if (!active) return;
      setSupabaseReady(configured);

      if (!configured || !supabase) {
        setAuthSessionChecked(true);
        return;
      }

      const client = supabase;
      const { data } = await client.auth.getSession();
      await applySession(data.session);

      const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
        void applySession(session);
      });
      unsubscribeAuth = () => listener.subscription.unsubscribe();
    };

    void bootstrap();

    return () => {
      active = false;
      unsubscribeAuth?.();
    };
  }, []);

  // Load Supabase visible alerts/pets/ADM report & subscribe to Realtime area events
  useEffect(() => {
    if (!supabaseReady || !supabase || !authUserId) return;
    const client = supabase;
    let active = true;

    const refreshFromSupabase = async (newlyInsertedAlertId?: string) => {
      const [remoteAlerts, remotePets] = await Promise.all([
        fetchVisibleAlertsFromSupabase(authUserId),
        fetchVisiblePetsFromSupabase(),
      ]);
      if (!active) return;

      for (const a of remoteAlerts) {
        if (!newlyInsertedAlertId) {
          seenRemoteAlertIdsRef.current.add(a.id);
        }
      }

      setAlerts(remoteAlerts);
      setPets(remotePets);

      // Show confirmation pop-up + notification ONLY to OTHER users in the same area
      if (newlyInsertedAlertId) {
        const incoming = remoteAlerts.find((a) => a.id === newlyInsertedAlertId);
        if (
          incoming &&
          incoming.authorId !== authUserId &&
          !seenRemoteAlertIdsRef.current.has(incoming.id)
        ) {
          seenRemoteAlertIdsRef.current.add(incoming.id);
          setIncomingAlertForConfirm(incoming);
          const catMeta = CATEGORY_META[incoming.category];
          const title = incoming.isSos
            ? 'SOS Vizinhô · Emergência próxima'
            : `Vizinhô · ${catMeta.shortLabel}: ${incoming.subcategory}`;
          const body = `${incoming.title} — ${incoming.streetName}`;
          showPushBanner({
            title,
            body,
            color: incoming.isSos ? '#EF4444' : catMeta.color,
            alertId: incoming.id,
            isSos: incoming.isSos,
          });
          const prefKey: keyof NotificationPrefs = incoming.isSos
            ? 'sos'
            : incoming.category;
          if (profile.notifications[prefKey]) {
            void triggerDeviceNotification({
              title,
              body,
              tag: incoming.id,
              isSos: incoming.isSos,
            });
          }
        }
      }

      if (isServerAdmin || (authPhone && isAdminPhone(authPhone))) {
        const { data: adminList, error: adminErr } =
          await fetchAdminProfilesFromSupabase();
        if (active && !adminErr) {
          setRegisteredProfiles(adminList);
        }
      }
    };

    void refreshFromSupabase();

    const channel = client
      .channel(`vizinho-area-${authUserId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'alerts' },
        (payload) => {
          const newId = (payload.new as { id?: string; author_id?: string })?.id;
          const authorId = (payload.new as { author_id?: string })?.author_id;
          // Refresh everyone's map/feed; only notify/prompt OTHER users (never the creator)
          void refreshFromSupabase(authorId && authorId !== authUserId ? newId : undefined);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'alerts' },
        () => {
          void refreshFromSupabase();
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'alerts' },
        () => {
          void refreshFromSupabase();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pets' },
        () => {
          void refreshFromSupabase();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void client.removeChannel(channel);
    };
  }, [supabaseReady, authUserId, authPhone, isServerAdmin, profile.notifications, showPushBanner]);

  // Auto-expire non-pet alerts from other neighbors after 12h (keep author's own until closed)
  useEffect(() => {
    const runSweep = () => {
      const nowMs = Date.now();
      setAlerts((prev) => {
        const next = filterActiveAlerts(prev, profile.phone, nowMs);
        if (next.length === prev.length) return prev;
        const keptIds = new Set(next.map((a) => a.id));
        setSelectedAlertId((curr) => (curr && !keptIds.has(curr) ? null : curr));
        setActiveSosAlertId((curr) => {
          if (curr && !keptIds.has(curr)) {
            setSosModalOpen(false);
            return null;
          }
          return curr;
        });
        return next;
      });
      setCheckinTick((t) => t + 1);
    };

    const interval = window.setInterval(runSweep, 60_000);
    return () => window.clearInterval(interval);
  }, [profile.phone]);

  const petDueForCheckin = useMemo(
    () =>
      findPetDueForCheckin(
        pets,
        profile.phone,
        dismissedCheckinIds,
        Date.now() + checkinTick * 0
      ),
    [pets, profile.phone, dismissedCheckinIds, checkinTick]
  );

  useEffect(() => {
    if (!petDueForCheckin) return;
    if (notifiedCheckinRef.current.has(petDueForCheckin.id)) return;
    notifiedCheckinRef.current.add(petDueForCheckin.id);

    if (profile.notifications.pets) {
      void triggerDeviceNotification({
        title: `Vizinhô · Verificação de ${petDueForCheckin.name}`,
        body: `${petDueForCheckin.name} já foi encontrado? Toque para atualizar ou renovar o aviso por mais 3 dias.`,
        tag: `pet-checkin-${petDueForCheckin.id}`,
      });
    }
  }, [petDueForCheckin, profile.notifications.pets]);

  const workDueForCheckin = useMemo(
    () =>
      findWorkDueForCheckin(
        alerts,
        dismissedWorkIds,
        Date.now() + checkinTick * 0
      ),
    [alerts, dismissedWorkIds, checkinTick]
  );

  useEffect(() => {
    if (!workDueForCheckin) return;
    if (notifiedWorkCheckinRef.current.has(workDueForCheckin.id)) return;
    notifiedWorkCheckinRef.current.add(workDueForCheckin.id);

    if (profile.notifications.obras) {
      void triggerDeviceNotification({
        title: 'Vizinhô · Verificação de obra',
        body: `A obra em ${workDueForCheckin.streetName} ainda existe? Confirme para atualizar os vizinhos.`,
        tag: `work-checkin-${workDueForCheckin.id}`,
      });
    }
  }, [workDueForCheckin, profile.notifications.obras]);

  const locationLabel =
    locationStatus === 'granted'
      ? detectedArea || 'Sua região (GPS)'
      : profile.neighborhood || 'Vila Madalena';

  const requestDeviceLocation = useCallback(
    (showFeedback = true) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        setLocationStatus('unavailable');
        if (showFeedback) {
          showToast('Geolocalização indisponível neste dispositivo.');
        }
        return;
      }

      setLocationStatus('locating');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const rawPoint: LatLngPoint = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          // Slightly fuzz center (~110m) so the map frames the user's general radius privately
          const approxCenter = fuzzPublicLocation(rawPoint);
          setMapCenter(approxCenter);
          setAccuracyMeters(pos.coords.accuracy);
          setLocationStatus('granted');
          setFitVersion((v) => v + 1);

          // Resolve approximate neighborhood/city name via free OpenStreetMap Nominatim
          void reverseGeocodeNeighborhood(approxCenter).then((areaName) => {
            if (areaName) {
              setDetectedArea(areaName);
            }
          });

          // If the user is far (> 5 km) from the demo Vila Madalena center,
          // re-anchor initial mock alerts/pets relative to the user's real area once
          // so the map radius immediately shows realistic nearby examples.
          const distFromDefault = haversineMeters(rawPoint, DEFAULT_CENTER);
          if (distFromDefault > 5000 && !reanchoredRef.current) {
            reanchoredRef.current = true;
            setAlerts((prev) =>
              prev.map((a) => {
                if (!a.id.startsWith('alt-')) return a;
                const dLat = a.location.lat - DEFAULT_CENTER.lat;
                const dLng = a.location.lng - DEFAULT_CENTER.lng;
                const shifted: LatLngPoint = {
                  lat: Number((approxCenter.lat + dLat).toFixed(6)),
                  lng: Number((approxCenter.lng + dLng).toFixed(6)),
                };
                return {
                  ...a,
                  location: { ...a.location, ...shifted },
                  distanceMeters: haversineMeters(approxCenter, shifted),
                };
              })
            );
            setPets((prev) =>
              prev.map((p) => {
                if (!p.id.startsWith('pet-')) return p;
                const dLat = p.location.lat - DEFAULT_CENTER.lat;
                const dLng = p.location.lng - DEFAULT_CENTER.lng;
                const shifted: LatLngPoint = {
                  lat: Number((approxCenter.lat + dLat).toFixed(6)),
                  lng: Number((approxCenter.lng + dLng).toFixed(6)),
                };
                return {
                  ...p,
                  location: { ...p.location, ...shifted },
                  distanceMeters: haversineMeters(approxCenter, shifted),
                };
              })
            );
          } else {
            setAlerts((prev) =>
              prev.map((a) => ({
                ...a,
                distanceMeters: haversineMeters(approxCenter, {
                  lat: a.location.lat,
                  lng: a.location.lng,
                }),
              }))
            );
          }

          if (showFeedback) {
            showToast('Mapa ajustado ao raio da sua localização atual.');
          }
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setLocationStatus('denied');
            if (showFeedback) {
              showToast('Permita o acesso ao GPS para centralizar no seu raio.');
            }
          } else {
            setLocationStatus('unavailable');
            if (showFeedback) {
              showToast('Não foi possível obter o GPS agora. Usando área padrão.');
            }
          }
        },
        {
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 60000,
        }
      );
    },
    [showToast]
  );

  // Automatically ask for device location once when opening the app
  useEffect(() => {
    requestDeviceLocation(false);
  }, [requestDeviceLocation]);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.theme, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Persist user data locally for immediate seamless testing
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.alerts, JSON.stringify(alerts));
    } catch {
      // ignore
    }
  }, [alerts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.pets, JSON.stringify(pets));
    } catch {
      // ignore
    }
  }, [pets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(messages));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.groups, JSON.stringify(groups));
    } catch {
      // ignore
    }
  }, [groups]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.registeredProfiles,
        JSON.stringify(registeredProfiles)
      );
    } catch {
      // ignore
    }
  }, [registeredProfiles]);

  const alertsInsideRadius = useMemo(
    () =>
      alerts.filter(
        (a) =>
          isAlertByUser(a, profile.phone) ||
          a.distanceMeters <= profile.radiusMeters
      ),
    [alerts, profile.phone, profile.radiusMeters]
  );

  const filteredAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      if (categoryFilter !== 'todos' && alert.category !== categoryFilter) return false;
      if (
        onlyInsideRadius &&
        !isAlertByUser(alert, profile.phone) &&
        alert.distanceMeters > profile.radiusMeters
      ) {
        return false;
      }
      return true;
    });
  }, [alerts, categoryFilter, onlyInsideRadius, profile.phone, profile.radiusMeters]);

  const activeAlertsCount = useMemo(
    () =>
      alertsInsideRadius.filter(
        (a) => a.status === 'ativo' || a.status === 'verificacao'
      ).length,
    [alertsInsideRadius]
  );

  const requireProfile = useCallback(
    (
      message = 'Preencha seu primeiro nome e telefone para publicar avisos.'
    ): boolean => {
      if (isProfileReadyForAlerts(profile.name, profile.phone)) {
        return true;
      }
      setHighlightProfileForm(true);
      setActiveTab('perfil');
      showToast(message);
      return false;
    },
    [profile.name, profile.phone, showToast]
  );

  const handleOpenCreate = (cat: AlertCategory | null = null) => {
    if (!requireProfile()) return;
    setCreateInitialCategory(cat);
    setCreateOpen(true);
  };

  const handlePublishAlert = (newAlert: AlertItem, newPet?: PetListing) => {
    if (!requireProfile()) {
      setCreateOpen(false);
      return;
    }
    const authoredAlert: AlertItem = {
      ...newAlert,
      authorId: authUserId ?? newAlert.authorId,
    };
    const authoredPet: PetListing | undefined = newPet
      ? { ...newPet, authorId: authUserId ?? newPet.authorId }
      : undefined;

    setAlerts((prev) => [authoredAlert, ...prev]);
    if (authoredPet) {
      setPets((prev) => [authoredPet, ...prev]);
      showToast(`${authoredPet.name} publicado no mural de Pets e no mapa.`);
    } else {
      showToast('Alerta publicado para os vizinhos próximos.');
    }
    // Icon appears immediately on creator's map & feed; NO confirmation pop-up for the creator.
    // Other users in the same area receive the confirmation pop-up via Supabase Realtime.
    setSelectedAlertId(authoredAlert.id);
    setCategoryFilter('todos');
    setActiveTab('inicio');

    if (isSupabaseConfigured && authUserId) {
      void publishAlertToSupabase(authUserId, authoredAlert, authoredPet).then(
        (res) => {
          if (res.error) {
            showToast(`Não foi possível sincronizar agora: ${res.error}`);
          } else if (res.alertId) {
            seenRemoteAlertIdsRef.current.add(res.alertId);
            setAlerts((prev) =>
              prev.map((a) =>
                a.id === authoredAlert.id
                  ? { ...a, id: res.alertId!, petId: res.petId ?? a.petId }
                  : a
              )
            );
            setSelectedAlertId((curr) =>
              curr === authoredAlert.id ? res.alertId! : curr
            );
            if (authoredPet && res.petId) {
              setPets((prev) =>
                prev.map((p) =>
                  p.id === authoredPet.id ? { ...p, id: res.petId! } : p
                )
              );
            }
          }
        }
      );
    }

    if (
      newAlert.category === 'servicos' &&
      (newAlert.serviceType === 'agua' || newAlert.serviceType === 'luz') &&
      newAlert.providerName
    ) {
      const providerMeta = SERVICE_TYPE_META[newAlert.serviceType].providers.find(
        (p) => p.name === newAlert.providerName
      );
      setServiceContactInfo({
        serviceType: newAlert.serviceType,
        providerName: newAlert.providerName,
        streetName: newAlert.streetName,
        phone: providerMeta?.phone,
        whatsapp: providerMeta?.whatsapp,
        phoneNote: providerMeta?.phoneNote,
      });
    }
  };

  const canResolveAlert = useCallback(
    (alert: AlertItem): boolean => {
      if (typeof alert.canResolve === 'boolean') {
        return alert.canResolve;
      }
      if (alert.category !== 'pets' && !alert.petId) return true;
      if (authUserId && alert.authorId) {
        return alert.authorId === authUserId;
      }
      if (alert.petId) {
        const linkedPet = pets.find((p) => p.id === alert.petId);
        if (linkedPet) {
          return isPetListingAuthor(linkedPet, profile.phone);
        }
      }
      return isPetListingAuthor(
        {
          createdByPhone: alert.createdByPhone,
          ownerName: alert.authorName,
        },
        profile.phone
      );
    },
    [authUserId, pets, profile.phone]
  );

  const handleVoteAlert = (
    id: string,
    vote: 'confirm' | 'active' | 'resolved' | 'false'
  ) => {
    if (vote === 'resolved') {
      const target = alerts.find((a) => a.id === id);
      if (!target) return;

      if (!canResolveAlert(target)) {
        showToast(
          'Somente quem incluiu o aviso do pet pode marcar como resolvido.'
        );
        return;
      }

      setAlerts((prev) => prev.filter((a) => a.id !== id));
      setSelectedAlertId((curr) => (curr === id ? null : curr));

      if (target.id === activeSosAlertId) {
        setActiveSosAlertId(null);
        setSosModalOpen(false);
      }

      if (target.category === 'obras') {
        notifiedWorkCheckinRef.current.delete(id);
      }

      if (isSupabaseConfigured && authUserId) {
        void voteAlertInSupabase(id, 'resolved');
      }
      if (target.petId) {
        const petId = target.petId;
        setPets((prev) => prev.filter((p) => p.id !== petId));
        setFocusedPetId((curr) => (curr === petId ? null : curr));
        notifiedCheckinRef.current.delete(petId);
        showToast('Que ótima notícia! Aviso do pet resolvido e removido.');
      } else if (target.category === 'obras') {
        showToast('Obrigado! Obra concluída e removida.');
      } else {
        showToast('Obrigado! Alerta resolvido e removido.');
      }
      return;
    }

    if (isSupabaseConfigured && authUserId) {
      void voteAlertInSupabase(id, vote);
    }

    setAlerts((prev) =>
      prev.map((alert) => {
        if (alert.id !== id) return alert;
        const alreadySame = alert.userVote === vote;
        const updated = { ...alert };

        if (vote === 'confirm') {
          updated.confirmations = alreadySame
            ? Math.max(0, alert.confirmations - 1)
            : alert.confirmations + 1;
          updated.userVote = alreadySame ? undefined : 'confirm';
        } else if (vote === 'active') {
          updated.stillActiveVotes = alreadySame
            ? Math.max(0, alert.stillActiveVotes - 1)
            : alert.stillActiveVotes + 1;
          updated.status = 'ativo';
          updated.userVote = alreadySame ? undefined : 'active';
        } else if (vote === 'false') {
          updated.falseAlarmVotes = alert.falseAlarmVotes + 1;
          updated.status = 'falso_alarme';
          updated.userVote = 'false';
          showToast('Registro sinalizado para revisão da comunidade.');
        }

        return updated;
      })
    );
  };

  const handleTriggerSos = () => {
    if (
      !requireProfile(
        'Preencha nome e telefone antes do SOS. Em emergência imediata, ligue 190/193/192.'
      )
    ) {
      return;
    }
    const sosId = `sos-${Date.now()}`;
    const sosPos = offsetLatLng(mapCenter, 20, 15);
    const firstName = profile.name.trim().split(' ')[0] || 'Vizinho';
    const sosAlert: AlertItem = {
      id: sosId,
      category: 'seguranca',
      subcategory: 'SOS Emergência',
      title: 'Pedido de SOS enviado pela sua região',
      description:
        'Alerta prioritário disparado via botão de pânico (2s). Vizinhos no raio e contatos de emergência foram notificados com localização aproximada.',
      streetName:
        locationStatus === 'granted'
          ? 'Sua área aproximada (GPS)'
          : profile.baseStreet || 'Sua área aproximada',
      neighborhood: locationLabel,
      distanceMeters: 20,
      createdAt: new Date().toISOString(),
      status: 'ativo',
      isSos: true,
      authorName: `${firstName} (você)`,
      authorInitials: profile.initials || '?',
      createdByPhone: normalizePhoneDigits(profile.phone),
      authorId: authUserId ?? undefined,
      location: { x: 50, y: 48, lat: sosPos.lat, lng: sosPos.lng },
      confirmations: 1,
      stillActiveVotes: 1,
      resolvedVotes: 0,
      falseAlarmVotes: 0,
    };

    setAlerts((prev) => [sosAlert, ...prev]);
    // Creator sees SOS icon & active SOS control modal directly; no neighbor confirm pop-up
    setActiveSosAlertId(sosId);
    setSelectedAlertId(sosId);
    setSosModalOpen(true);
    setActiveTab('inicio');

    if (isSupabaseConfigured && authUserId) {
      void publishAlertToSupabase(authUserId, sosAlert).then((res) => {
        if (res.alertId) {
          seenRemoteAlertIdsRef.current.add(res.alertId);
          setAlerts((prev) =>
            prev.map((a) => (a.id === sosId ? { ...a, id: res.alertId! } : a))
          );
          setActiveSosAlertId((curr) => (curr === sosId ? res.alertId! : curr));
          setSelectedAlertId((curr) => (curr === sosId ? res.alertId! : curr));
        }
      });
    }
  };

  const handleResolveSos = () => {
    if (activeSosAlertId) {
      if (isSupabaseConfigured && authUserId) {
        void voteAlertInSupabase(activeSosAlertId, 'resolved');
      }
      setAlerts((prev) => prev.filter((a) => a.id !== activeSosAlertId));
      setSelectedAlertId((curr) => (curr === activeSosAlertId ? null : curr));
    }
    setActiveSosAlertId(null);
    setSosModalOpen(false);
    showToast('SOS encerrado e removido. Avisamos seus vizinhos que você está seguro.');
  };

  const handleSendMessage = (groupId: string, text: string) => {
    const nowTime = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      groupId,
      senderName: profile.name.trim() || 'Vizinho',
      senderInitials: profile.initials || '?',
      text,
      time: nowTime,
      isMe: true,
    };
    setMessages((prev) => [...prev, newMsg]);
    setGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, lastMessage: text, lastMessageTime: 'Agora', unread: 0 }
          : g
      )
    );
  };

  const handleSendPetSightingMessage = (pet: PetListing, text: string) => {
    handleSendMessage('grp-3', `[${pet.name}] ${text}`);
    showToast(`Aviso enviado no grupo Resgate de Pets sobre ${pet.name}.`);
  };

  const handleOpenPetFromFeed = (petId: string) => {
    setFocusedPetId(petId);
    setActiveTab('pets');
  };

  const handleConfirmPetFound = (petId: string) => {
    const targetPet = pets.find((p) => p.id === petId);
    if (!targetPet) return;
    if (!isPetListingAuthor(targetPet, profile.phone)) {
      showToast('Somente quem incluiu este pet pode marcar como resolvido.');
      return;
    }

    if (isSupabaseConfigured && authUserId) {
      void resolvePetInSupabase(petId);
    }
    const removedIds = new Set(
      alerts.filter((a) => a.petId === petId).map((a) => a.id)
    );
    setPets((prev) => prev.filter((p) => p.id !== petId));
    setAlerts((prev) => prev.filter((a) => a.petId !== petId));
    if (removedIds.size > 0) {
      setSelectedAlertId((curr) => (curr && removedIds.has(curr) ? null : curr));
    }
    setFocusedPetId((curr) => (curr === petId ? null : curr));
    notifiedCheckinRef.current.delete(petId);
    showToast(
      `Que ótima notícia! ${targetPet.name} foi resolvido e removido do mural.`
    );
  };

  const handleRenewPetAlert = (petId: string) => {
    const nowIso = new Date().toISOString();
    const targetPet = pets.find((p) => p.id === petId);
    setPets((prev) =>
      prev.map((p) =>
        p.id === petId
          ? {
              ...p,
              lastCheckedAt: nowIso,
              lastSeenTime: 'Renovado agora',
              alertCount: (p.alertCount || 1) + 1,
            }
          : p
      )
    );
    setAlerts((prev) => {
      const existing = prev.find((a) => a.petId === petId);
      if (existing) {
        const refreshed: AlertItem = {
          ...existing,
          createdAt: nowIso,
          status: 'ativo',
          stillActiveVotes: existing.stillActiveVotes + 1,
        };
        return [refreshed, ...prev.filter((a) => a.id !== existing.id)];
      }
      if (!targetPet) return prev;
      const recreated: AlertItem = {
        id: `alt-renew-${Date.now()}`,
        category: 'pets',
        subcategory: 'Animal perdido',
        title: `${targetPet.name} — ${targetPet.breed} perdido`,
        description: targetPet.description,
        streetName: targetPet.lastSeenStreet,
        neighborhood: locationLabel,
        distanceMeters: targetPet.distanceMeters,
        createdAt: nowIso,
        status: 'ativo',
        photoUrl: targetPet.photoUrl,
        photoAlt: targetPet.photoAlt,
        authorName: targetPet.ownerName,
        authorInitials: profile.initials || '?',
        location: targetPet.location,
        confirmations: 1,
        stillActiveVotes: 1,
        resolvedVotes: 0,
        falseAlarmVotes: 0,
        petId: targetPet.id,
      };
      return [recreated, ...prev];
    });
    if (isSupabaseConfigured && authUserId) {
      void renewPetInSupabase(petId);
    }
    notifiedCheckinRef.current.delete(petId);
    showToast(
      `Aviso de ${targetPet?.name || 'seu pet'} renovado por mais 3 dias.`
    );
  };

  const handleRemindPetLater = (petId: string) => {
    setDismissedCheckinIds((prev) =>
      prev.includes(petId) ? prev : [...prev, petId]
    );
  };

  const handleConfirmWorkActive = (alertId: string) => {
    const nowIso = new Date().toISOString();
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId
          ? {
              ...a,
              lastCheckedAt: nowIso,
              status: 'ativo',
              stillActiveVotes: a.stillActiveVotes + 1,
            }
          : a
      )
    );
    if (isSupabaseConfigured && authUserId) {
      void confirmWorkActiveInSupabase(alertId);
    }
    notifiedWorkCheckinRef.current.delete(alertId);
    showToast('Obra confirmada como ativa. Nova verificação em 10 dias.');
  };

  const handleConfirmWorkFinished = (alertId: string) => {
    if (isSupabaseConfigured && authUserId) {
      void voteAlertInSupabase(alertId, 'resolved');
    }
    setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    setSelectedAlertId((curr) => (curr === alertId ? null : curr));
    notifiedWorkCheckinRef.current.delete(alertId);
    showToast('Obrigado! Obra concluída e removida.');
  };

  const handleRemindWorkLater = (alertId: string) => {
    setDismissedWorkIds((prev) =>
      prev.includes(alertId) ? prev : [...prev, alertId]
    );
  };

  const handleChangeRadius = (radiusMeters: MonitoringRadius) => {
    const next = { ...profile, radiusMeters };
    setProfile(next);
    setRegisteredProfiles((list) => upsertRegisteredProfile(list, next));
    if (isSupabaseConfigured && authUserId) {
      void syncProfileToSupabase(authUserId, next, mapCenter).then(({ error }) => {
        if (error) {
          showToast(`Erro ao sincronizar raio no Supabase: ${error}`);
        }
      });
    }
    showToast(
      `Raio atualizado para ${radiusMeters >= 1000 ? `${radiusMeters / 1000} km` : `${radiusMeters} m`}.`
    );
  };

  const handleToggleNotification = (key: keyof NotificationPrefs) => {
    setProfile((prev) => {
      const next = {
        ...prev,
        notifications: {
          ...prev.notifications,
          [key]: !prev.notifications[key],
        },
      };
      if (isSupabaseConfigured && authUserId) {
        void syncProfileToSupabase(authUserId, next, mapCenter).then(({ error }) => {
          if (error) {
            showToast(`Erro ao sincronizar preferências no Supabase: ${error}`);
          }
        });
      }
      return next;
    });
  };

  const handleSaveProfile = (updates: Partial<UserProfile>) => {
    const next = { ...profile, ...updates };
    setProfile(next);
    setRegisteredProfiles((list) => upsertRegisteredProfile(list, next));
    setHighlightProfileForm(false);
    if (isSupabaseConfigured && authUserId) {
      void syncProfileToSupabase(authUserId, next, mapCenter).then(({ data, error }) => {
        if (error) {
          showToast(`Não foi possível salvar no Supabase: ${error}`);
          return;
        }
        if (data) {
          setIsServerAdmin(data.isAdmin);
          setProfile((prev) => ({
            ...prev,
            ...data.profile,
            email: authEmail || data.profile.email || prev.email || '',
          }));
        }
        showToast('Perfil salvo e sincronizado com o Supabase.');
      });
      return;
    }
    showToast('Perfil salvo neste aparelho.');
  };

  const handleCompleteLocalOnboarding = (data: {
    firstName: string;
    email: string;
    phone: string;
  }) => {
    const next: UserProfile = {
      ...profile,
      name: data.firstName,
      email: data.email,
      phone: data.phone,
      initials: getInitials(data.firstName),
    };
    setProfile(next);
    setRegisteredProfiles((list) => upsertRegisteredProfile(list, next));
    setActiveTab('inicio');
    showToast(`Bem-vindo(a), ${data.firstName}!`);
  };

  const handleSupabaseAuthenticated = (
    userId: string,
    verifiedEmail: string,
    pendingRegistration?: { firstName: string; email: string; phone: string }
  ) => {
    setAuthUserId(userId);
    setAuthEmail(verifiedEmail);

    const candidate: UserProfile = pendingRegistration
      ? {
          ...profile,
          name: pendingRegistration.firstName,
          email: verifiedEmail,
          phone: pendingRegistration.phone,
          initials: getInitials(pendingRegistration.firstName),
        }
      : {
          ...profile,
          email: verifiedEmail,
        };

    if (pendingRegistration) {
      setProfile(candidate);
      setRegisteredProfiles((list) => upsertRegisteredProfile(list, candidate));
      void syncProfileToSupabase(userId, candidate, mapCenter).then(({ data, error }) => {
        if (error) {
          showToast(`Erro ao gravar cadastro no Supabase: ${error}`);
          return;
        }
        if (data) {
          setIsServerAdmin(data.isAdmin);
          setProfile((prev) => ({
            ...prev,
            ...data.profile,
            name: data.profile.name || prev.name,
            phone: data.profile.phone || prev.phone,
            email: verifiedEmail || data.profile.email || prev.email || '',
          }));
        }
        showToast('Acesso confirmado e salvo no Supabase!');
      });
    } else {
      void fetchMyProfileFromSupabase().then(({ data, error }) => {
        if (error) {
          showToast(`Não foi possível carregar seu perfil: ${error}`);
          return;
        }
        if (data) {
          setIsServerAdmin(data.isAdmin);
          setProfile((prev) => ({
            ...prev,
            ...data.profile,
            name: data.profile.name || prev.name,
            phone: data.profile.phone || prev.phone,
            email: verifiedEmail || data.profile.email || prev.email || '',
          }));
        }
      });
      showToast('Acesso confirmado! Bem-vindo(a) ao Vizinhô.');
    }

    setActiveTab('inicio');
  };

  const handleSignOut = () => {
    const finishSignOut = () => {
      setAuthUserId(null);
      setAuthEmail(null);
      setAuthPhone(null);
      setIsServerAdmin(false);
      setProfile({
        ...INITIAL_USER,
        name: '',
        email: '',
        phone: '',
        initials: '?',
      });
      setActiveTab('inicio');
      showToast('Você saiu da sua conta.');
    };

    if (isSupabaseConfigured) {
      void signOutSupabase().then(finishSignOut);
    } else {
      finishSignOut();
    }
  };

  const handleRequestNotificationPermission = () => {
    void requestMobileNotificationPermission().then((perm) => {
      setNotificationPermission(perm);
      if (perm === 'granted') {
        showToast('Notificações ativadas no seu celular.');
      } else if (perm === 'denied') {
        showToast('Permissão bloqueada no navegador. Libere nas configurações do site.');
      } else if (perm === 'unsupported') {
        showToast('Este navegador não suporta notificações push locais.');
      }
    });
  };

  const handleTestNotification = () => {
    const title = 'Vizinhô · Teste de notificação';
    const body = 'Seus alertas no celular estão funcionando!';
    showPushBanner({
      title,
      body,
      color: '#0F766E',
    });
    if (notificationPermission === 'default') {
      void requestMobileNotificationPermission().then((perm) => {
        setNotificationPermission(perm);
        if (perm === 'granted') {
          void triggerDeviceNotification({
            title,
            body,
            tag: 'vizinho-test',
          });
        }
      });
      return;
    }
    void triggerDeviceNotification({
      title,
      body,
      tag: 'vizinho-test',
    }).then((sent) => {
      if (!sent && notificationPermission === 'denied') {
        showToast('Libere as notificações nas configurações do navegador.');
      }
    });
  };

  const navItems: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'inicio', label: 'Início', icon: <Map size={21} /> },
    { id: 'pets', label: 'Pets', icon: <PawPrint size={21} /> },
    { id: 'vizinhos', label: 'Vizinhos', icon: <Users size={21} /> },
    { id: 'perfil', label: 'Perfil', icon: <User size={21} /> },
  ];

  const isRegistered = isUserRegistered(profile.name, profile.email, profile.phone);
  const needsOnboarding = supabaseReady
    ? !authUserId || !isRegistered
    : !isRegistered;

  if (!authSessionChecked) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#121315] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#0F766E]/25 border-t-[#0F766E] animate-spin" />
        {showSplash && <SplashIntro onFinish={handleFinishSplash} />}
      </div>
    );
  }

  if (needsOnboarding) {
    return (
      <>
        <AuthOnboardingView
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          initialName={profile.name}
          initialEmail={authEmail || profile.email || ''}
          initialPhone={profile.phone}
          registeredProfiles={registeredProfiles}
          onCompleteLocal={handleCompleteLocalOnboarding}
          supabaseReady={supabaseReady}
          hasAuthenticatedSession={Boolean(authUserId)}
          onCompleteExistingSession={async (data) => {
            if (!authUserId) return 'Sessão expirada. Entre novamente.';
            const next: UserProfile = {
              ...profile,
              name: data.firstName,
              email: authEmail || data.email,
              phone: data.phone,
              initials: getInitials(data.firstName),
            };
            const { data: saved, error } = await syncProfileToSupabase(
              authUserId,
              next,
              mapCenter
            );
            if (error) return error;
            if (saved) {
              setIsServerAdmin(saved.isAdmin);
              setProfile((prev) => ({ ...prev, ...saved.profile }));
            } else {
              setProfile(next);
            }
            setRegisteredProfiles((list) => upsertRegisteredProfile(list, next));
            setActiveTab('inicio');
            showToast(`Cadastro concluído! Bem-vindo(a), ${data.firstName}.`);
            return null;
          }}
          onSupabaseAuthenticated={handleSupabaseAuthenticated}
        />
        {showSplash && <SplashIntro onFinish={handleFinishSplash} />}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#121212] text-[#111827] dark:text-[#F5F6F7] transition-colors duration-200 flex flex-col">
      {/* Clean 3-Zone Top Navigation Bar (Desktop) & Compact Top Bar (Mobile) */}
      <header className="sticky top-0 z-40 h-14 sm:h-16 bg-white/90 dark:bg-[#161719]/90 backdrop-blur-md border-b border-slate-200/75 dark:border-white/8">
        <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 lg:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('inicio')}
            className="flex items-center gap-1.5 sm:gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded-lg"
          >
            <VizinhoLogo size={28} />
            <span className="font-display text-base sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Vizinhô
            </span>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav
            className="hidden lg:flex items-center gap-7 text-sm font-semibold"
            aria-label="Navegação principal"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install + Single Primary Action (Desktop) / Compact Install+SOS+Theme (Mobile) */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton
              variant="header"
              onInstalledToast={showToast}
            />
            <div className="lg:hidden flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setHowToUseOpen(true)}
                aria-label="Como Usar o Vizinhô"
                className="min-h-[42px] px-2.5 rounded-xl bg-slate-100 dark:bg-white/8 hover:bg-slate-200/80 dark:hover:bg-white/14 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <HelpCircle size={14} className="text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                <span>Como Usar</span>
              </button>
              <SosHoldButton
                compact
                activeSos={Boolean(activeSosAlertId)}
                onTriggerSos={handleTriggerSos}
                onCancelSos={() => setSosModalOpen(true)}
                radiusMeters={profile.radiusMeters}
              />
              <button
                type="button"
                onClick={() => setIsDark((d) => !d)}
                aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
                className="hidden sm:flex w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200 items-center justify-center cursor-pointer"
              >
                {isDark ? <Sun size={17} /> : <Moon size={17} />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleOpenCreate(null)}
              className="hidden lg:inline-flex min-h-[40px] px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D645D] text-white text-sm font-semibold items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus size={17} strokeWidth={2.5} />
              <span>Avisar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-24 lg:pb-10">
        {activeTab === 'inicio' && (
          <div className="space-y-4">
            {/* Workspace Toolbar (Title + Desktop SOS + Theme) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Sua vizinhança em tempo real
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {locationLabel} · {activeAlertsCount} alertas ativos no raio de{' '}
                  {profile.radiusMeters >= 1000
                    ? `${profile.radiusMeters / 1000} km`
                    : `${profile.radiusMeters} m`}
                </p>
              </div>

              <div className="hidden lg:flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsDark((d) => !d)}
                  aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#1C1D1F] border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isDark ? <Sun size={15} /> : <Moon size={15} />}
                  <span>{isDark ? 'Claro' : 'Escuro'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHowToUseOpen(true)}
                  aria-label="Como Usar o Vizinhô"
                  className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#1C1D1F] border border-slate-200/80 dark:border-white/10 text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <HelpCircle size={16} className="text-[#0F766E] dark:text-[#2DD4BF]" />
                  <span>Como Usar</span>
                </button>
                <SosHoldButton
                  activeSos={Boolean(activeSosAlertId)}
                  onTriggerSos={handleTriggerSos}
                  onCancelSos={() => setSosModalOpen(true)}
                  radiusMeters={profile.radiusMeters}
                />
              </div>
            </div>

            {/* Hybrid Map + Feed Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-5 items-stretch">
              {/* Interactive Map Column */}
              <div className="lg:sticky lg:top-20 h-[350px] sm:h-[420px] lg:h-[calc(100vh-12rem)] min-h-[340px]">
                <NeighborhoodMap
                  alerts={filteredAlerts}
                  center={mapCenter}
                  radiusMeters={profile.radiusMeters}
                  locationStatus={locationStatus}
                  accuracyMeters={accuracyMeters}
                  locationLabel={locationLabel}
                  onRequestLocation={() => requestDeviceLocation(true)}
                  selectedAlertId={selectedAlertId}
                  onSelectAlert={setSelectedAlertId}
                  onVoteAlert={handleVoteAlert}
                  canResolveAlert={canResolveAlert}
                  isDark={isDark}
                  activeSos={Boolean(activeSosAlertId)}
                  fitVersion={fitVersion}
                  className="w-full h-full"
                />
              </div>

              {/* Filter Bar + Scrollable Alerts Feed Column */}
              <div className="flex flex-col min-w-0">
                {/* Category Filter Buttons */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-3">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('todos')}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      categoryFilter === 'todos'
                        ? 'bg-[#0F766E] text-white shadow-sm'
                        : 'bg-white dark:bg-[#1C1D1F] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/8'
                    }`}
                  >
                    Todos ({alerts.length})
                  </button>

                  {CATEGORY_LIST.map((cat) => {
                    const active = categoryFilter === cat.id;
                    const count = alerts.filter((a) => a.category === cat.id).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryFilter(cat.id)}
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'text-white shadow-sm'
                            : 'bg-white dark:bg-[#1C1D1F] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/8'
                        }`}
                        style={active ? { backgroundColor: cat.color } : undefined}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: active ? '#FFFFFF' : cat.color }}
                        />
                        <span>{cat.shortLabel}</span>
                        <span className="tabular-nums opacity-75">{count}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Radius Toggle Row */}
                <div className="flex items-center justify-between gap-3 mb-3 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    Mostrando {filteredAlerts.length} ocorrências
                  </span>
                  <button
                    type="button"
                    onClick={() => setOnlyInsideRadius((v) => !v)}
                    className={`inline-flex items-center gap-1.5 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      onlyInsideRadius
                        ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <SlidersHorizontal size={13} />
                    <span>
                      {onlyInsideRadius
                        ? `Apenas no meu raio (${profile.radiusMeters >= 1000 ? `${profile.radiusMeters / 1000} km` : `${profile.radiusMeters} m`})`
                        : 'Filtrar pelo meu raio'}
                    </span>
                  </button>
                </div>

                {/* Alerts Feed */}
                {filteredAlerts.length === 0 ? (
                  <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-10 text-center">
                    <CheckCircle2 size={32} className="mx-auto text-[#10B981]" />
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mt-3">
                      Tudo tranquilo por aqui
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      Nenhum alerta encontrado para o filtro selecionado no momento.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {filteredAlerts.map((alert) => (
                      <AlertCard
                        key={alert.id}
                        alert={alert}
                        isSelected={selectedAlertId === alert.id}
                        onSelectOnMap={(id) => {
                          setSelectedAlertId(id);
                          if (window.innerWidth < 1024) {
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }
                        }}
                        onVote={handleVoteAlert}
                        onOpenPet={handleOpenPetFromFeed}
                        canResolve={canResolveAlert(alert)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'pets' && (
          <PetsBoard
            pets={pets}
            currentUserPhone={profile.phone}
            focusedPetId={focusedPetId}
            onClearFocus={() => setFocusedPetId(null)}
            onAddPet={() => handleOpenCreate('pets')}
            onSendPetSightingMessage={handleSendPetSightingMessage}
            onResolvePet={handleConfirmPetFound}
          />
        )}

        {activeTab === 'vizinhos' && (
          <NeighborsView
            groups={groups}
            messages={messages}
            contacts={EMERGENCY_CONTACTS}
            onSendMessage={handleSendMessage}
            activeGroupId={activeGroupId}
            onSelectGroup={setActiveGroupId}
          />
        )}

        {activeTab === 'perfil' && (
          <ProfileView
            profile={profile}
            registeredProfiles={
              (supabaseReady
                ? isServerAdmin
                : isAdminPhone(profile.phone))
                ? registeredProfiles
                : []
            }
            isDark={isDark}
            highlightProfileForm={highlightProfileForm}
            onClearHighlight={() => setHighlightProfileForm(false)}
            notificationPermission={notificationPermission}
            onRequestNotificationPermission={handleRequestNotificationPermission}
            onTestNotification={handleTestNotification}
            onSaveProfile={handleSaveProfile}
            onToggleTheme={() => setIsDark((d) => !d)}
            onChangeRadius={handleChangeRadius}
            onToggleNotification={handleToggleNotification}
            alertsInsideRadiusCount={alertsInsideRadius.length}
            authUserId={authUserId}
            authEmail={authEmail}
            authPhone={authPhone}
            isServerAdmin={isServerAdmin}
            supabaseReady={supabaseReady}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar with Central Elevated FAB */}
      <nav
        aria-label="Navegação inferior"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#161719]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-white/10 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
          {/* Início */}
          <button
            type="button"
            onClick={() => setActiveTab('inicio')}
            className={`flex flex-col items-center justify-center min-h-[48px] transition-colors cursor-pointer ${
              activeTab === 'inicio'
                ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Map size={21} />
            <span className="text-[10px] font-semibold mt-1 tracking-tight">Início</span>
          </button>

          {/* Pets */}
          <button
            type="button"
            onClick={() => setActiveTab('pets')}
            className={`flex flex-col items-center justify-center min-h-[48px] transition-colors cursor-pointer ${
              activeTab === 'pets'
                ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <PawPrint size={21} />
            <span className="text-[10px] font-semibold mt-1 tracking-tight">Pets</span>
          </button>

          {/* Central Prominent FAB "+" Avisar */}
          <div className="flex flex-col items-center justify-center -mt-5">
            <button
              type="button"
              onClick={() => handleOpenCreate(null)}
              aria-label="Avisar vizinhos"
              className="w-13 h-13 rounded-2xl bg-[#0F766E] hover:bg-[#0D645D] text-white shadow-lg shadow-[#0F766E]/30 flex items-center justify-center active:scale-95 transition-transform cursor-pointer border-4 border-[#F8F9FA] dark:border-[#121212]"
            >
              <Plus size={25} strokeWidth={2.6} />
            </button>
            <span className="text-[10px] font-bold text-[#0F766E] dark:text-[#2DD4BF] mt-0.5">
              Avisar
            </span>
          </div>

          {/* Vizinhos */}
          <button
            type="button"
            onClick={() => setActiveTab('vizinhos')}
            className={`flex flex-col items-center justify-center min-h-[48px] transition-colors cursor-pointer ${
              activeTab === 'vizinhos'
                ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Users size={21} />
            <span className="text-[10px] font-semibold mt-1 tracking-tight">Vizinhos</span>
          </button>

          {/* Perfil */}
          <button
            type="button"
            onClick={() => setActiveTab('perfil')}
            className={`relative flex flex-col items-center justify-center min-h-[48px] transition-colors cursor-pointer ${
              activeTab === 'perfil'
                ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <span className="relative">
              <User size={21} />
              {!profileReady && (
                <span
                  aria-label="Perfil incompleto"
                  className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#F59E0B] ring-2 ring-white dark:ring-[#161719]"
                />
              )}
            </span>
            <span className="text-[10px] font-semibold mt-1 tracking-tight">Perfil</span>
          </button>
        </div>
      </nav>

      {/* Alert Creation Modal (3 clicks max) */}
      <CreateAlertModal
        open={createOpen}
        initialCategory={createInitialCategory}
        authorName={`${profile.name.trim().split(' ')[0] || 'Vizinho'} (você)`}
        authorInitials={profile.initials || '?'}
        authorPhone={profile.phone}
        defaultStreet={profile.baseStreet}
        neighborhood={locationLabel}
        userCenter={mapCenter}
        onClose={() => setCreateOpen(false)}
        onPublishAlert={handlePublishAlert}
      />

      {/* Active SOS Modal */}
      <ActiveSosModal
        open={sosModalOpen}
        onClose={() => setSosModalOpen(false)}
        onResolve={handleResolveSos}
        radiusMeters={profile.radiusMeters}
        streetName={
          locationStatus === 'granted'
            ? 'Sua área aproximada (GPS)'
            : profile.baseStreet || 'Sua área aproximada'
        }
      />

      {/* How to Use Guide Pop-up */}
      <HowToUseModal
        open={howToUseOpen}
        onClose={() => setHowToUseOpen(false)}
      />

      {/* Utility Provider Contact Pop-up (Água / Luz) */}
      <ServiceContactModal
        info={serviceContactInfo}
        onClose={() => setServiceContactInfo(null)}
      />

      {/* Incoming Alert Confirmation Pop-up (ONLY for OTHER users in same area) */}
      <NearbyAlertConfirmModal
        alert={
          !showSplash &&
          !serviceContactInfo &&
          !createOpen &&
          !sosModalOpen &&
          !howToUseOpen &&
          incomingAlertForConfirm &&
          incomingAlertForConfirm.authorId !== authUserId &&
          !isAlertByUser(incomingAlertForConfirm, profile.phone)
            ? incomingAlertForConfirm
            : null
        }
        canResolve={
          incomingAlertForConfirm
            ? canResolveAlert(incomingAlertForConfirm)
            : false
        }
        onConfirm={(alertId) => {
          handleVoteAlert(alertId, 'confirm');
          setIncomingAlertForConfirm(null);
          showToast('Obrigado por confirmar este alerta na sua área.');
        }}
        onResolve={(alertId) => {
          handleVoteAlert(alertId, 'resolved');
          setIncomingAlertForConfirm(null);
        }}
        onViewOnMap={(alertId) => {
          setSelectedAlertId(alertId);
          setActiveTab('inicio');
          setIncomingAlertForConfirm(null);
        }}
        onDismiss={() => setIncomingAlertForConfirm(null)}
      />

      {/* Lost Pet 3-Day Check-in Pop-up (only for the author of the alert) */}
      <PetCheckinModal
        pet={
          !showSplash &&
          !serviceContactInfo &&
          !createOpen &&
          !sosModalOpen &&
          !howToUseOpen &&
          !incomingAlertForConfirm
            ? petDueForCheckin
            : null
        }
        onConfirmFound={handleConfirmPetFound}
        onRenewAlert={handleRenewPetAlert}
        onRemindLater={handleRemindPetLater}
      />

      {/* Persistent Obras 10-Day Check-in Pop-up */}
      <WorksCheckinModal
        alert={
          !showSplash &&
          !serviceContactInfo &&
          !createOpen &&
          !sosModalOpen &&
          !howToUseOpen &&
          !incomingAlertForConfirm &&
          !petDueForCheckin
            ? workDueForCheckin
            : null
        }
        onConfirmActive={handleConfirmWorkActive}
        onConfirmFinished={handleConfirmWorkFinished}
        onRemindLater={handleRemindWorkLater}
      />

      {/* In-App Mobile Notification Banner */}
      {pushBanner && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed top-16 sm:top-20 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-50 rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/90 dark:border-white/12 shadow-2xl p-3.5 animate-sheet-in"
        >
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => {
                if (pushBanner.alertId) {
                  setSelectedAlertId(pushBanner.alertId);
                  setActiveTab('inicio');
                }
                setPushBanner(null);
              }}
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white cursor-pointer"
              style={{ backgroundColor: pushBanner.color }}
              aria-label="Ver alerta no mapa"
            >
              <BellRing size={19} className={pushBanner.isSos ? 'animate-pulse' : ''} />
            </button>
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => {
                  if (pushBanner.alertId) {
                    setSelectedAlertId(pushBanner.alertId);
                    setActiveTab('inicio');
                  }
                  setPushBanner(null);
                }}
                className="text-left w-full cursor-pointer"
              >
                <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                  {pushBanner.title}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                  {pushBanner.body}
                </p>
              </button>
              {notificationPermission === 'default' && (
                <button
                  type="button"
                  onClick={handleRequestNotificationPermission}
                  className="mt-2 min-h-[34px] px-3 rounded-lg bg-[#0F766E] hover:bg-[#0D645D] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <BellRing size={13} />
                  <span>Ativar no celular</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPushBanner(null)}
              aria-label="Fechar notificação"
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-semibold shadow-xl flex items-center gap-2 animate-sheet-in">
          <CheckCircle2 size={16} className="text-[#10B981] shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}

      {/* Offline Mode Indicator */}
      <OfflineIndicator />

      {/* Opening Splash Animation */}
      {showSplash && <SplashIntro onFinish={handleFinishSplash} />}
    </div>
  );
}
