import { supabase } from '../lib/supabase';
import {
  AlertCategory,
  AlertItem,
  AlertStatus,
  MonitoringRadius,
  PetListing,
  PetSpecies,
  PetStatus,
  RegisteredProfileRecord,
  ServiceType,
  UserProfile,
} from '../types/vizinho';
import { LatLngPoint } from '../utils/geo';

const PHOTO_BUCKET = 'vizinho-photos';
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface RpcAlertRow {
  id: string;
  author_id: string;
  author_name: string;
  author_initials: string;
  category: AlertCategory;
  subcategory: string;
  title: string;
  description: string;
  street_name: string;
  neighborhood: string;
  status: AlertStatus;
  is_sos: boolean;
  service_type: ServiceType | null;
  provider_name: string | null;
  photo_path: string | null;
  photo_url: string | null;
  photo_alt: string | null;
  pet_id: string | null;
  lat: number;
  lng: number;
  distance_meters: number;
  confirmations: number;
  still_active_votes: number;
  false_alarm_votes: number;
  user_vote: 'confirm' | 'active' | 'resolved' | 'false' | null;
  is_author: boolean;
  can_resolve: boolean;
  is_expired: boolean;
  last_checked_at: string;
  expires_at: string | null;
  created_at: string;
}

interface RpcPetRow {
  id: string;
  author_id: string;
  name: string;
  species: PetSpecies;
  breed: string;
  color: string;
  status: PetStatus;
  last_seen_street: string;
  neighborhood: string;
  last_seen_time: string;
  description: string;
  photo_path: string | null;
  photo_url: string | null;
  photo_alt: string | null;
  owner_name: string;
  contact_phone: string;
  collar_info: string | null;
  lat: number;
  lng: number;
  distance_meters: number;
  alert_count: number;
  is_author: boolean;
  last_checked_at: string;
  created_at: string;
}

interface RpcProfileRow {
  id: string;
  first_name?: string;
  name: string;
  phone: string;
  phone_digits: string;
  email: string | null;
  initials?: string;
  neighborhood: string;
  base_street: string;
  radius_meters: MonitoringRadius;
  lat?: number | null;
  lng?: number | null;
  notifications?: UserProfile['notifications'];
  emergency_contacts?: UserProfile['emergencyContacts'];
  is_complete?: boolean;
  is_admin?: boolean;
  registered_at?: string | null;
  created_at?: string;
  updated_at: string;
}

export interface MySupabaseProfile {
  profile: Partial<UserProfile>;
  isComplete: boolean;
  isAdmin: boolean;
  lat: number | null;
  lng: number | null;
}

async function resolveSignedPhotoUrl(
  photoPath: string | null,
  fallbackUrl?: string | null
): Promise<string | undefined> {
  if (supabase && photoPath) {
    const { data } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrl(photoPath, 3600);
    if (data?.signedUrl) {
      return data.signedUrl;
    }
  }
  return fallbackUrl || undefined;
}

function dataUrlToFile(dataUrl: string, baseName: string): File | null {
  try {
    const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i.exec(dataUrl);
    if (!match) return null;
    const mime = match[1].toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mime)) return null;
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    if (bytes.byteLength > MAX_PHOTO_BYTES) return null;
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    return new File([bytes], `${baseName}.${ext}`, { type: mime });
  } catch {
    return null;
  }
}

async function uploadPhotoToPrivateBucket(
  userId: string,
  entityType: 'alerts' | 'pets',
  entityId: string,
  photoUrl: string | undefined,
  altText: string
): Promise<{ storagePath: string; mimeType: string; sizeBytes: number } | null> {
  if (!supabase || !photoUrl || !photoUrl.startsWith('data:image/')) {
    return null;
  }

  const file = dataUrlToFile(photoUrl, `${Date.now()}`);
  if (!file) return null;

  const storagePath = `${userId}/${entityType}/${entityId}/${file.name}`;
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (error) {
    return null;
  }

  await supabase.from('alert_photos').insert({
    alert_id: entityType === 'alerts' ? entityId : null,
    pet_id: entityType === 'pets' ? entityId : null,
    owner_id: userId,
    storage_bucket: PHOTO_BUCKET,
    storage_path: storagePath,
    mime_type: file.type,
    size_bytes: file.size,
    alt_text: altText,
  });

  return {
    storagePath,
    mimeType: file.type,
    sizeBytes: file.size,
  };
}

export async function fetchMyProfileFromSupabase(): Promise<{
  data: MySupabaseProfile | null;
  error: string | null;
}> {
  if (!supabase) return { data: null, error: null };
  const { data, error } = await supabase.rpc('get_my_profile');
  if (error) return { data: null, error: error.message };
  const rows = Array.isArray(data) ? (data as RpcProfileRow[]) : [];
  if (rows.length === 0) return { data: null, error: null };
  const row = rows[0];
  return {
    data: {
      profile: {
        name: row.first_name || row.name || '',
        email: row.email || '',
        phone: row.phone || '',
        initials: row.initials || '?',
        neighborhood: row.neighborhood || '',
        baseStreet: row.base_street || '',
        radiusMeters: row.radius_meters || 1000,
        notifications: row.notifications,
        emergencyContacts: Array.isArray(row.emergency_contacts)
          ? row.emergency_contacts
          : [],
      },
      isComplete: Boolean(row.is_complete),
      isAdmin: Boolean(row.is_admin),
      lat: row.lat ?? null,
      lng: row.lng ?? null,
    },
    error: null,
  };
}

export async function syncProfileToSupabase(
  _userId: string,
  profile: UserProfile,
  center: LatLngPoint | null
): Promise<{ data: MySupabaseProfile | null; error: string | null }> {
  if (!supabase) return { data: null, error: null };

  const { data, error } = await supabase.rpc('register_or_update_profile', {
    p_first_name: profile.name.trim(),
    p_email: (profile.email || '').trim().toLowerCase(),
    p_phone: profile.phone.trim(),
    p_neighborhood: profile.neighborhood.trim(),
    p_base_street: profile.baseStreet.trim(),
    p_radius_meters: profile.radiusMeters,
    p_lat: center?.lat ?? null,
    p_lng: center?.lng ?? null,
    p_notifications: profile.notifications,
    p_emergency_contacts: profile.emergencyContacts,
  });

  if (error) {
    return { data: null, error: error.message };
  }

  const rows = Array.isArray(data) ? (data as RpcProfileRow[]) : [];
  const row = rows[0];
  if (!row) return { data: null, error: null };

  return {
    data: {
      profile: {
        name: row.first_name || row.name || profile.name,
        email: row.email || profile.email || '',
        phone: row.phone || profile.phone,
        initials: row.initials || profile.initials || '?',
        neighborhood: row.neighborhood || '',
        baseStreet: row.base_street || '',
        radiusMeters: row.radius_meters || profile.radiusMeters,
        notifications: row.notifications || profile.notifications,
        emergencyContacts: Array.isArray(row.emergency_contacts)
          ? row.emergency_contacts
          : profile.emergencyContacts,
      },
      isComplete: Boolean(row.is_complete),
      isAdmin: Boolean(row.is_admin),
      lat: row.lat ?? null,
      lng: row.lng ?? null,
    },
    error: null,
  };
}

export async function fetchVisibleAlertsFromSupabase(
  currentUserId: string
): Promise<AlertItem[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('get_visible_alerts');
  if (error || !Array.isArray(data)) return [];

  const rows = data as RpcAlertRow[];
  return Promise.all(
    rows.map(async (row) => {
      const signedPhoto = await resolveSignedPhotoUrl(row.photo_path, row.photo_url);
      return {
        id: row.id,
        category: row.category,
        subcategory: row.subcategory,
        title: row.title,
        description: row.description,
        streetName: row.street_name,
        neighborhood: row.neighborhood,
        distanceMeters: row.distance_meters,
        createdAt: row.created_at,
        status: row.status,
        isSos: row.is_sos,
        photoUrl: signedPhoto,
        photoAlt: row.photo_alt || undefined,
        authorName: row.author_id === currentUserId ? `${row.author_name.replace(/\s*\(você\)$/i, '')} (você)` : row.author_name,
        authorInitials: row.author_initials,
        authorId: row.author_id,
        location: { x: 50, y: 50, lat: row.lat, lng: row.lng },
        confirmations: row.confirmations,
        stillActiveVotes: row.still_active_votes,
        resolvedVotes: 0,
        falseAlarmVotes: row.false_alarm_votes,
        userVote: row.user_vote || undefined,
        petId: row.pet_id || undefined,
        serviceType: row.service_type || undefined,
        providerName: row.provider_name || undefined,
        lastCheckedAt: row.last_checked_at,
        canResolve: row.can_resolve,
      } as AlertItem;
    })
  );
}

export async function fetchVisiblePetsFromSupabase(): Promise<PetListing[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('get_visible_pets');
  if (error || !Array.isArray(data)) return [];

  const rows = data as RpcPetRow[];
  return Promise.all(
    rows.map(async (row) => {
      const signedPhoto = await resolveSignedPhotoUrl(row.photo_path, row.photo_url);
      return {
        id: row.id,
        name: row.name,
        species: row.species,
        breed: row.breed,
        color: row.color,
        status: row.status,
        lastSeenStreet: row.last_seen_street,
        distanceMeters: row.distance_meters,
        lastSeenTime: row.last_seen_time,
        description: row.description,
        photoUrl: signedPhoto || '',
        photoAlt: row.photo_alt || row.name,
        ownerName: row.is_author ? `${row.owner_name.replace(/\s*\(você\)$/i, '')} (você)` : row.owner_name,
        contactPhone: row.contact_phone,
        collarInfo: row.collar_info || undefined,
        location: { x: 50, y: 50, lat: row.lat, lng: row.lng },
        alertCount: row.alert_count,
        createdAt: row.created_at,
        lastCheckedAt: row.last_checked_at,
        authorId: row.author_id,
      } as PetListing;
    })
  );
}

export async function fetchAdminProfilesFromSupabase(): Promise<{
  data: RegisteredProfileRecord[];
  error: string | null;
}> {
  if (!supabase) return { data: [], error: 'Supabase não configurado.' };
  const { data, error } = await supabase.rpc('admin_list_profiles');
  if (error) return { data: [], error: error.message };
  if (!Array.isArray(data)) return { data: [], error: null };

  return {
    data: (data as RpcProfileRow[]).map((row) => ({
      phoneDigits: row.phone_digits,
      name: row.first_name || row.name || 'Sem nome',
      phone: row.phone,
      email: row.email || undefined,
      neighborhood: row.neighborhood,
      baseStreet: row.base_street,
      radiusMeters: row.radius_meters,
      registeredAt: row.registered_at || row.created_at || row.updated_at,
      updatedAt: row.updated_at,
    })),
    error: null,
  };
}

export async function publishAlertToSupabase(
  userId: string,
  alert: AlertItem,
  pet?: PetListing
): Promise<{ error: string | null; alertId?: string; petId?: string }> {
  if (!supabase) return { error: null };

  let insertedPetId: string | null = null;
  let petPhotoPath: string | null = null;

  if (pet) {
    const externalUrl =
      pet.photoUrl && /^https?:\/\//i.test(pet.photoUrl) ? pet.photoUrl : null;
    const { data: petRow, error: petErr } = await supabase
      .from('pets')
      .insert({
        author_id: userId,
        name: pet.name,
        species: pet.species,
        breed: pet.breed,
        color: pet.color,
        status: pet.status,
        last_seen_street: pet.lastSeenStreet,
        neighborhood: alert.neighborhood,
        last_seen_time: pet.lastSeenTime,
        description: pet.description,
        photo_url: externalUrl,
        photo_alt: pet.photoAlt,
        owner_name: pet.ownerName.replace(/\s*\(você\)$/i, ''),
        contact_phone: pet.contactPhone,
        collar_info: pet.collarInfo || null,
        lat: pet.location.lat,
        lng: pet.location.lng,
      })
      .select('id')
      .single();

    if (petErr || !petRow) {
      return { error: petErr?.message || 'Erro ao salvar pet no Supabase.' };
    }
    const petId = String(petRow.id);
    insertedPetId = petId;

    const uploaded = await uploadPhotoToPrivateBucket(
      userId,
      'pets',
      petId,
      pet.photoUrl,
      pet.photoAlt
    );
    if (uploaded) {
      petPhotoPath = uploaded.storagePath;
      await supabase
        .from('pets')
        .update({ photo_path: petPhotoPath })
        .eq('id', petId);
    }
  }

  const externalAlertUrl =
    alert.photoUrl && /^https?:\/\//i.test(alert.photoUrl) ? alert.photoUrl : null;

  const { data: alertRow, error: alertErr } = await supabase
    .from('alerts')
    .insert({
      author_id: userId,
      author_name: alert.authorName.replace(/\s*\(você\)$/i, ''),
      author_initials: alert.authorInitials,
      category: alert.category,
      subcategory: alert.subcategory,
      title: alert.title,
      description: alert.description,
      street_name: alert.streetName,
      neighborhood: alert.neighborhood,
      status: alert.status,
      is_sos: Boolean(alert.isSos),
      service_type: alert.serviceType || null,
      provider_name: alert.providerName || null,
      photo_path: petPhotoPath,
      photo_url: externalAlertUrl,
      photo_alt: alert.photoAlt || null,
      pet_id: insertedPetId,
      lat: alert.location.lat,
      lng: alert.location.lng,
    })
    .select('id')
    .single();

  if (alertErr || !alertRow) {
    return { error: alertErr?.message || 'Erro ao publicar alerta no Supabase.' };
  }

  if (!pet && alert.photoUrl?.startsWith('data:image/')) {
    const uploaded = await uploadPhotoToPrivateBucket(
      userId,
      'alerts',
      alertRow.id,
      alert.photoUrl,
      alert.photoAlt || alert.title
    );
    if (uploaded) {
      await supabase
        .from('alerts')
        .update({ photo_path: uploaded.storagePath })
        .eq('id', alertRow.id);
    }
  }

  return {
    error: null,
    alertId: alertRow.id,
    petId: insertedPetId || undefined,
  };
}

export async function voteAlertInSupabase(
  alertId: string,
  vote: 'confirm' | 'active' | 'resolved' | 'false'
): Promise<{ error: string | null }> {
  if (!supabase) return { error: null };
  const { data, error } = await supabase.rpc('vote_alert', {
    p_alert_id: alertId,
    p_vote: vote,
  });
  if (error) {
    return { error: error.message };
  }

  const paths = data?.storage_paths_to_remove;
  if (Array.isArray(paths) && paths.length > 0) {
    await supabase.storage.from(PHOTO_BUCKET).remove(paths);
  }
  return { error: null };
}

export async function resolvePetInSupabase(
  petId: string
): Promise<{ error: string | null }> {
  if (!supabase) return { error: null };
  const { data, error } = await supabase.rpc('resolve_pet', {
    p_pet_id: petId,
  });
  if (error) {
    return { error: error.message };
  }
  if (Array.isArray(data) && data.length > 0) {
    await supabase.storage.from(PHOTO_BUCKET).remove(data);
  }
  return { error: null };
}

export async function renewPetInSupabase(petId: string): Promise<void> {
  if (!supabase) return;
  await supabase.rpc('renew_pet_alert', { p_pet_id: petId });
}

export async function confirmWorkActiveInSupabase(alertId: string): Promise<void> {
  if (!supabase) return;
  await supabase.rpc('confirm_work_active', { p_alert_id: alertId });
}
