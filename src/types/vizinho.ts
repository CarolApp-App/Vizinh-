export type AlertCategory =
  | 'seguranca'
  | 'pets'
  | 'obras'
  | 'clima'
  | 'servicos';

export type AlertStatus =
  | 'ativo'
  | 'verificacao'
  | 'resolvido'
  | 'falso_alarme';

export type PetSpecies = 'cao' | 'gato' | 'outros';
export type PetStatus = 'perdido' | 'encontrado' | 'avistamento';

export type MonitoringRadius = 500 | 1000 | 3000;

export type AppTab = 'inicio' | 'pets' | 'vizinhos' | 'perfil';

export interface CategoryMeta {
  id: AlertCategory;
  label: string;
  shortLabel: string;
  color: string;
  softBgLight: string;
  softBgDark: string;
  description: string;
  subcategories: string[];
}

export const CATEGORY_META: Record<AlertCategory, CategoryMeta> = {
  seguranca: {
    id: 'seguranca',
    label: 'Segurança / Perigo',
    shortLabel: 'Segurança',
    color: '#EF4444',
    softBgLight: 'rgba(239, 68, 68, 0.10)',
    softBgDark: 'rgba(239, 68, 68, 0.18)',
    description: 'Assalto, furto, atividade suspeita ou SOS',
    subcategories: [
      'Atividade suspeita',
      'Furto ou arrombamento',
      'Assalto',
      'Tentativa de invasão',
      'Vandalismo',
    ],
  },
  pets: {
    id: 'pets',
    label: 'Pets',
    shortLabel: 'Pets',
    color: '#F59E0B',
    softBgLight: 'rgba(245, 158, 11, 0.12)',
    softBgDark: 'rgba(245, 158, 11, 0.18)',
    description: 'Animal perdido, encontrado ou avistado',
    subcategories: [
      'Animal perdido',
      'Animal encontrado',
      'Avistamento na rua',
    ],
  },
  obras: {
    id: 'obras',
    label: 'Obras e Via',
    shortLabel: 'Obras',
    color: '#D97706',
    softBgLight: 'rgba(217, 119, 6, 0.12)',
    softBgDark: 'rgba(217, 119, 6, 0.18)',
    description: 'Obra na pista, buraco grave ou rua interditada',
    subcategories: [
      'Obra na pista',
      'Rua interditada',
      'Buraco grave',
      'Desvio de trânsito',
      'Calçada bloqueada',
    ],
  },
  clima: {
    id: 'clima',
    label: 'Clima e Riscos',
    shortLabel: 'Clima',
    color: '#2563EB',
    softBgLight: 'rgba(37, 99, 235, 0.10)',
    softBgDark: 'rgba(37, 99, 235, 0.20)',
    description: 'Alagamento, queda de árvore, vendaval ou incêndio',
    subcategories: [
      'Ponto de alagamento',
      'Queda de árvore/galho',
      'Vendaval ou granizo',
      'Deslizamento',
      'Risco de incêndio',
    ],
  },
  servicos: {
    id: 'servicos',
    label: 'Serviços',
    shortLabel: 'Serviços',
    color: '#7C3AED',
    softBgLight: 'rgba(124, 58, 237, 0.10)',
    softBgDark: 'rgba(124, 58, 237, 0.20)',
    description: 'Falta de energia, água, iluminação ou cabo rompido',
    subcategories: [
      'Falta de energia',
      'Queda de água',
      'Rompimento de fio/cabo',
      'Falta de iluminação pública',
      'Queda de internet na rua',
    ],
  },
};

export const CATEGORY_LIST: CategoryMeta[] = [
  CATEGORY_META.seguranca,
  CATEGORY_META.pets,
  CATEGORY_META.obras,
  CATEGORY_META.clima,
  CATEGORY_META.servicos,
];

export const RESOLVED_COLOR = '#10B981';

export type ServiceType = 'agua' | 'luz' | 'internet';

export interface ServiceProviderOption {
  id: string;
  name: string;
  shortCode: string;
  hint: string;
  phone?: string;
  whatsapp?: string;
  phoneNote?: string;
}

export interface ServiceTypeMeta {
  id: ServiceType;
  label: string;
  subcategory: string;
  color: string;
  softBgLight: string;
  providers: ServiceProviderOption[];
}

export const SERVICE_TYPE_LIST: ServiceTypeMeta[] = [
  {
    id: 'agua',
    label: 'Água',
    subcategory: 'Queda de água',
    color: '#0284C7',
    softBgLight: 'rgba(2, 132, 199, 0.12)',
    providers: [
      {
        id: 'sabesp',
        name: 'Sabesp',
        shortCode: 'SB',
        hint: 'Água e esgoto · SP',
        phone: '0800 055 0195',
        whatsapp: '551133888000',
        phoneNote: 'Central 24h · WhatsApp (11) 3388-8000',
      },
      {
        id: 'sanepar',
        name: 'Sanepar',
        shortCode: 'SN',
        hint: 'Água e esgoto · PR',
        phone: '0800 200 0115',
        whatsapp: '5541995440115',
        phoneNote: 'Central 24h · WhatsApp (41) 99544-0115',
      },
      {
        id: 'copasa',
        name: 'Copasa',
        shortCode: 'CP',
        hint: 'Água e esgoto · MG',
        phone: '0800 0300 115',
        whatsapp: '5531997707000',
        phoneNote: 'Ou disque 115 · WhatsApp (31) 99770-7000',
      },
      {
        id: 'aguas-do-rio',
        name: 'Águas do Rio / Cedae',
        shortCode: 'AR',
        hint: 'Água e esgoto · RJ',
        phone: '0800 195 0195',
        phoneNote: 'Central e WhatsApp 24h pelo mesmo número',
      },
      {
        id: 'embasa',
        name: 'Embasa',
        shortCode: 'EM',
        hint: 'Água e esgoto · BA',
        phone: '0800 0555 195',
        whatsapp: '5571997170999',
        phoneNote: 'Emergências: 0800 283 1381 · WhatsApp (71) 99717-0999',
      },
      {
        id: 'cagece',
        name: 'Cagece',
        shortCode: 'CG',
        hint: 'Água e esgoto · CE',
        phone: '0800 275 0195',
        whatsapp: '5585987680195',
        phoneNote: 'Central 24h · WhatsApp (85) 98768-0195',
      },
      {
        id: 'corsan',
        name: 'Corsan',
        shortCode: 'CR',
        hint: 'Água e esgoto · RS',
        phone: '0800 646 6444',
        phoneNote: 'Central 24h para falta de água e vazamentos',
      },
      { id: 'outra', name: 'Outra operadora', shortCode: '+', hint: 'Informar manualmente' },
    ],
  },
  {
    id: 'luz',
    label: 'Luz',
    subcategory: 'Falta de energia',
    color: '#D97706',
    softBgLight: 'rgba(217, 119, 6, 0.12)',
    providers: [
      {
        id: 'enel',
        name: 'Enel',
        shortCode: 'EN',
        hint: 'Energia elétrica',
        phone: '0800 72 72 196',
        whatsapp: '5521996019608',
        phoneNote: 'Emergência 24h · WhatsApp (21) 99601-9608',
      },
      {
        id: 'cpfl',
        name: 'CPFL',
        shortCode: 'CF',
        hint: 'Energia elétrica',
        phone: '0800 010 10 10',
        whatsapp: '5519999088888',
        phoneNote: 'Paulista: 0800 010 10 10 · Piratininga: 0800 010 25 70 · Santa Cruz: 0800 772 21 96',
      },
      {
        id: 'copel',
        name: 'Copel',
        shortCode: 'CL',
        hint: 'Energia elétrica · PR',
        phone: '0800 51 00 116',
        phoneNote: 'Central 24h · SMS grátis: SL + número da UC para 28593',
      },
      {
        id: 'cemig',
        name: 'Cemig',
        shortCode: 'CM',
        hint: 'Energia elétrica · MG',
        phone: '116',
        whatsapp: '553135061160',
        phoneNote: 'Fora de MG: 0800 721 0116 · WhatsApp (31) 3506-1160',
      },
      {
        id: 'light',
        name: 'Light',
        shortCode: 'LG',
        hint: 'Energia elétrica · RJ',
        phone: '0800 021 0196',
        whatsapp: '5521999816059',
        phoneNote: 'Emergência 24h · WhatsApp (21) 99981-6059',
      },
      {
        id: 'neoenergia',
        name: 'Neoenergia',
        shortCode: 'NE',
        hint: 'Energia elétrica',
        phone: '116',
        phoneNote: 'Coelba, Celpe, Cosern e Brasília: 116 · Elektro (SP/MS): 0800 701 01 02',
      },
      {
        id: 'equatorial',
        name: 'Equatorial',
        shortCode: 'EQ',
        hint: 'Energia elétrica',
        phone: '0800 062 0196',
        phoneNote: 'GO: 0800 062 0196 · PA: 0800 091 0196 · MA: 0800 286 0196 · PI: 0800 086 0800 · AL: 0800 082 0196 · RS: 0800 721 2333',
      },
      { id: 'outra', name: 'Outra operadora', shortCode: '+', hint: 'Informar manualmente' },
    ],
  },
  {
    id: 'internet',
    label: 'Internet',
    subcategory: 'Queda de internet na rua',
    color: '#7C3AED',
    softBgLight: 'rgba(124, 58, 237, 0.12)',
    providers: [
      { id: 'vivo', name: 'Vivo Fibra', shortCode: 'VV', hint: 'Fibra e banda larga' },
      { id: 'claro', name: 'Claro / NET', shortCode: 'CL', hint: 'Fibra e cabo' },
      { id: 'tim', name: 'TIM Live', shortCode: 'TM', hint: 'Fibra óptica' },
      { id: 'oi', name: 'Oi Fibra', shortCode: 'OI', hint: 'Fibra óptica' },
      { id: 'brisanet', name: 'Brisanet', shortCode: 'BR', hint: 'Provedor fibra' },
      { id: 'desktop', name: 'Desktop', shortCode: 'DT', hint: 'Provedor fibra' },
      { id: 'vero', name: 'Vero / Americanet', shortCode: 'VR', hint: 'Provedor fibra' },
      { id: 'outra', name: 'Outra operadora', shortCode: '+', hint: 'Informar manualmente' },
    ],
  },
];

export const SERVICE_TYPE_META: Record<ServiceType, ServiceTypeMeta> = {
  agua: SERVICE_TYPE_LIST[0],
  luz: SERVICE_TYPE_LIST[1],
  internet: SERVICE_TYPE_LIST[2],
};

export interface GeoPoint {
  /** Normalized map position in percentage [12..88] */
  x: number;
  y: number;
  lat: number;
  lng: number;
}

export interface AlertItem {
  id: string;
  category: AlertCategory;
  subcategory: string;
  title: string;
  description: string;
  streetName: string; // Public approximate street only (never house number)
  neighborhood: string;
  distanceMeters: number;
  createdAt: string; // ISO string
  status: AlertStatus;
  isSos?: boolean;
  photoUrl?: string;
  photoAlt?: string;
  authorName: string;
  authorInitials: string;
  location: GeoPoint;
  confirmations: number;
  stillActiveVotes: number;
  resolvedVotes: number;
  falseAlarmVotes: number;
  userVote?: 'confirm' | 'active' | 'resolved' | 'false';
  petId?: string;
  authorId?: string;
  canResolve?: boolean;
  createdByPhone?: string;
  serviceType?: ServiceType;
  providerName?: string;
  lastCheckedAt?: string;
}

export const ALERT_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
export const PET_CHECKIN_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
export const WORKS_CHECKIN_MS = 10 * 24 * 60 * 60 * 1000; // 10 days

export interface PetListing {
  id: string;
  name: string;
  species: PetSpecies;
  breed: string;
  color: string;
  status: PetStatus;
  lastSeenStreet: string;
  distanceMeters: number;
  lastSeenTime: string;
  description: string;
  photoUrl: string;
  photoAlt: string;
  ownerName: string;
  contactPhone: string;
  collarInfo?: string;
  location: GeoPoint;
  alertCount?: number;
  createdAt?: string;
  lastCheckedAt?: string;
  createdByPhone?: string;
  authorId?: string;
}

export interface NeighborGroup {
  id: string;
  name: string;
  streetScope: string;
  membersCount: number;
  lastMessage: string;
  lastMessageTime: string;
  unread: number;
}

export interface ChatMessage {
  id: string;
  groupId: string;
  senderName: string;
  senderInitials: string;
  text: string;
  time: string;
  isMe?: boolean;
  relatedAlertId?: string;
}

export interface EmergencyContact {
  id: string;
  name: string;
  role: string;
  phone: string;
  description: string;
  category: 'publico' | 'bairro';
}

export interface NotificationPrefs {
  seguranca: boolean;
  sos: boolean;
  pets: boolean;
  obras: boolean;
  clima: boolean;
  servicos: boolean;
}

export interface UserProfile {
  name: string;
  phone: string;
  email?: string;
  initials: string;
  neighborhood: string;
  baseStreet: string;
  radiusMeters: MonitoringRadius;
  emergencyContacts: { name: string; phone: string; relation: string }[];
  notifications: NotificationPrefs;
}

export interface RegisteredProfileRecord {
  phoneDigits: string;
  name: string;
  phone: string;
  email?: string;
  neighborhood: string;
  baseStreet: string;
  radiusMeters: MonitoringRadius;
  registeredAt: string;
  updatedAt: string;
}
