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
}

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
  initials: string;
  neighborhood: string;
  baseStreet: string;
  radiusMeters: MonitoringRadius;
  emergencyContacts: { name: string; phone: string; relation: string }[];
  notifications: NotificationPrefs;
}
