import React from 'react';
import {
  CloudRain,
  Construction,
  PawPrint,
  ShieldAlert,
  Wrench,
  CheckCircle2,
} from 'lucide-react';
import { AlertCategory, AlertStatus } from '../types/vizinho';

export function formatRelativeTime(isoDate: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000));
  if (diffSec < 60) return 'Agora';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Há ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Há ${days} d`;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

export function getStatusLabel(status: AlertStatus): string {
  switch (status) {
    case 'ativo':
      return 'Ativo';
    case 'verificacao':
      return 'Em verificação';
    case 'resolvido':
      return 'Resolvido';
    case 'falso_alarme':
      return 'Falso alarme';
  }
}

export function CategoryIcon({
  category,
  size = 18,
  className = '',
  resolved = false,
}: {
  category: AlertCategory;
  size?: number;
  className?: string;
  resolved?: boolean;
}) {
  if (resolved) {
    return <CheckCircle2 size={size} className={className} />;
  }
  switch (category) {
    case 'seguranca':
      return <ShieldAlert size={size} className={className} />;
    case 'pets':
      return <PawPrint size={size} className={className} />;
    case 'obras':
      return <Construction size={size} className={className} />;
    case 'clima':
      return <CloudRain size={size} className={className} />;
    case 'servicos':
      return <Wrench size={size} className={className} />;
  }
}
