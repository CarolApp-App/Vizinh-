import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Mail,
  MapPin,
  Phone,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import { RegisteredProfileRecord } from '../types/vizinho';
import { isAdminPhone } from '../utils/notifications';

interface AdminProfilesReportProps {
  adminPhone: string;
  profiles: RegisteredProfileRecord[];
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatDateTimeBR(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const AdminProfilesReport: React.FC<AdminProfilesReportProps> = ({
  adminPhone,
  profiles,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [search, setSearch] = useState('');

  const allowed = isAdminPhone(adminPhone);

  const sortedProfiles = useMemo(
    () =>
      allowed
        ? [...profiles].sort(
            (a, b) =>
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          )
        : [],
    [allowed, profiles]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedProfiles;
    return sortedProfiles.filter((p) =>
      [p.name, p.phone, p.email || '', p.neighborhood, p.baseStreet]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [sortedProfiles, search]);

  const withEmailCount = useMemo(
    () => sortedProfiles.filter((p) => Boolean(p.email?.trim())).length,
    [sortedProfiles]
  );

  const withLocationCount = useMemo(
    () =>
      sortedProfiles.filter(
        (p) => Boolean(p.neighborhood?.trim() || p.baseStreet?.trim())
      ).length,
    [sortedProfiles]
  );

  // Defensive guard: strictly only phone 41987793974 can view this report
  if (!allowed) {
    return null;
  }

  const handleExportCsv = () => {
    const header = [
      'Nome',
      'Telefone',
      'E-mail',
      'Bairro',
      'Rua de referência',
      'Raio (m)',
      'Cadastrado em',
      'Atualizado em',
    ]
      .map(escapeCsvCell)
      .join(';');

    const rows = sortedProfiles.map((p) =>
      [
        p.name,
        p.phone,
        p.email || '',
        p.neighborhood || '',
        p.baseStreet || '',
        String(p.radiusMeters),
        formatDateTimeBR(p.registeredAt),
        formatDateTimeBR(p.updatedAt),
      ]
        .map(escapeCsvCell)
        .join(';')
    );

    const csvContent = `\uFEFF${[header, ...rows].join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vizinho-perfis-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-[#0F766E]/35 dark:border-[#2DD4BF]/25 overflow-hidden">
      {/* Header Toggle */}
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="w-full p-5 flex items-center justify-between gap-3 text-left hover:bg-[#0F766E]/[0.03] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
            <Shield size={20} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Relatório de perfis cadastrados
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-[#0F766E]/12 text-[#0F766E] dark:text-[#5EEAD4] text-[10px] font-bold uppercase tracking-wide">
                Acesso exclusivo ADM
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Visível apenas para o telefone (41) 98779-3974 · {sortedProfiles.length}{' '}
              {sortedProfiles.length === 1 ? 'perfil registrado' : 'perfis registrados'}
            </p>
          </div>
        </div>

        <span className="text-slate-400 shrink-0">
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </span>
      </button>

      {expanded && (
        <div className="px-5 pb-5 pt-1 space-y-4 border-t border-slate-100 dark:border-white/8">
          {/* Summary Stats */}
          <div className="grid grid-cols-3 gap-2.5 pt-3">
            <div className="rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] p-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Total
              </div>
              <div className="font-display text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {sortedProfiles.length}
              </div>
            </div>
            <div className="rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] p-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Com e-mail
              </div>
              <div className="font-display text-xl font-extrabold text-[#0F766E] dark:text-[#5EEAD4] tabular-nums mt-0.5">
                {withEmailCount}
              </div>
            </div>
            <div className="rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] p-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Com endereço
              </div>
              <div className="font-display text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {withLocationCount}
              </div>
            </div>
          </div>

          {/* Search + Export */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome, telefone, e-mail ou bairro..."
                className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              />
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={sortedProfiles.length === 0}
              className="min-h-[42px] px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D645D] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Download size={15} />
              <span>Exportar CSV</span>
            </button>
          </div>

          {/* Profiles List */}
          {filtered.length === 0 ? (
            <div className="rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              <Users size={22} className="mx-auto mb-2 opacity-60" />
              {sortedProfiles.length === 0
                ? 'Nenhum perfil cadastrado neste dispositivo ainda.'
                : 'Nenhum perfil encontrado para a busca informada.'}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-0.5">
              {filtered.map((item) => {
                const isAdmRow = isAdminPhone(item.phoneDigits);
                return (
                  <div
                    key={item.phoneDigits}
                    className="rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200/70 dark:border-white/8 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                          {item.name}
                        </span>
                        {isAdmRow && (
                          <span className="px-1.5 py-0.5 rounded bg-[#0F766E] text-white text-[10px] font-bold">
                            ADM
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone size={12} className="text-[#0F766E] shrink-0" />
                          {item.phone}
                        </span>
                        {item.email ? (
                          <span className="inline-flex items-center gap-1 truncate">
                            <Mail size={12} className="text-[#0F766E] shrink-0" />
                            {item.email}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Sem e-mail</span>
                        )}
                      </div>

                      {(item.neighborhood || item.baseStreet) && (
                        <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <MapPin size={11} className="shrink-0" />
                          <span className="truncate">
                            {[item.baseStreet, item.neighborhood]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 sm:text-right shrink-0 tabular-nums">
                      <div>
                        Raio:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {item.radiusMeters >= 1000
                            ? `${item.radiusMeters / 1000} km`
                            : `${item.radiusMeters} m`}
                        </strong>
                      </div>
                      <div className="mt-0.5">
                        {formatDateTimeBR(item.updatedAt)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            No modo atual (armazenamento local), este relatório exibe os perfis salvos neste aparelho/navegador. Para reunir todos os usuários de diferentes celulares em tempo real com proteção no servidor, conecte um banco de dados na nuvem.
          </p>
        </div>
      )}
    </div>
  );
};
