import React, { useMemo, useState } from 'react';
import {
  MapPin,
  MessageCircle,
  PawPrint,
  Plus,
  Send,
  X,
  CheckCircle2,
} from 'lucide-react';
import { PetListing, PetSpecies, PetStatus } from '../types/vizinho';
import { formatDistance } from '../utils/formatters';
import { isPetListingAuthor } from '../utils/notifications';

interface PetsBoardProps {
  pets: PetListing[];
  currentUserPhone: string;
  focusedPetId?: string | null;
  onClearFocus?: () => void;
  onAddPet: () => void;
  onSendPetSightingMessage: (pet: PetListing, message: string) => void;
  onResolvePet: (petId: string) => void;
}

const STATUS_LABEL: Record<PetStatus, { text: string; color: string }> = {
  perdido: { text: 'Perdido', color: '#EF4444' },
  encontrado: { text: 'Encontrado', color: '#10B981' },
  avistamento: { text: 'Avistamento', color: '#F59E0B' },
};

export const PetsBoard: React.FC<PetsBoardProps> = ({
  pets,
  currentUserPhone,
  focusedPetId,
  onClearFocus,
  onAddPet,
  onSendPetSightingMessage,
  onResolvePet,
}) => {
  const [speciesFilter, setSpeciesFilter] = useState<'todos' | PetSpecies>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | PetStatus>('todos');
  const [contactPet, setContactPet] = useState<PetListing | null>(null);
  const [sightingNote, setSightingNote] = useState('');
  const [sentConfirmation, setSentConfirmation] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return pets.filter((p) => {
      if (speciesFilter !== 'todos' && p.species !== speciesFilter) return false;
      if (statusFilter !== 'todos' && p.status !== statusFilter) return false;
      return true;
    });
  }, [pets, speciesFilter, statusFilter]);

  const handleOpenContact = (pet: PetListing) => {
    setContactPet(pet);
    setSightingNote(`Olá! Acabei de ver ${pet.name} perto da ${pet.lastSeenStreet}.`);
    setSentConfirmation(null);
  };

  const handleSubmitSighting = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactPet || !sightingNote.trim()) return;
    onSendPetSightingMessage(contactPet, sightingNote.trim());
    setSentConfirmation(
      `Mensagem enviada para ${contactPet.ownerName} no chat do grupo Resgate de Pets.`
    );
    window.setTimeout(() => {
      setContactPet(null);
      setSentConfirmation(null);
    }, 1800);
  };

  return (
    <section className="space-y-5">
      {/* Header & Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            Mural de Pets da Vizinhança
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Animais perdidos, encontrados e avistamentos recentes com contato rápido ao tutor.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddPet}
          className="min-h-[44px] px-5 rounded-xl bg-[#F59E0B] hover:bg-amber-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Plus size={17} />
          <span>Cadastrar pet</span>
        </button>
      </div>

      {/* Interactive Filter Controls */}
      <div className="flex flex-wrap items-center gap-3 pb-2 border-b border-slate-200/70 dark:border-white/8">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/8">
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'cao', label: 'Cães' },
            { id: 'gato', label: 'Gatos' },
            { id: 'outros', label: 'Outros' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSpeciesFilter(item.id as 'todos' | PetSpecies)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                speciesFilter === item.id
                  ? 'bg-white dark:bg-[#1C1D1F] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/8">
          {[
            { id: 'todos', label: 'Qualquer status' },
            { id: 'perdido', label: 'Perdidos' },
            { id: 'encontrado', label: 'Encontrados' },
            { id: 'avistamento', label: 'Avistamentos' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStatusFilter(item.id as 'todos' | PetStatus)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === item.id
                  ? 'bg-white dark:bg-[#1C1D1F] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {focusedPetId && onClearFocus && (
          <button
            type="button"
            onClick={onClearFocus}
            className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
          >
            Mostrar todos
          </button>
        )}
      </div>

      {/* Pets Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-12 text-center">
          <PawPrint size={34} className="mx-auto text-slate-300 dark:text-slate-600" />
          <p className="font-display font-semibold text-slate-900 dark:text-white mt-3">
            Nenhum pet com esse filtro
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Tente ajustar a espécie ou o status para ver outros registros do bairro.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((pet) => {
            const st = STATUS_LABEL[pet.status];
            const isHighlighted = focusedPetId === pet.id;
            const isAuthor = isPetListingAuthor(pet, currentUserPhone);
            return (
              <article
                key={pet.id}
                className={`flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-[#1C1D1F] transition-all ${
                  isHighlighted
                    ? 'ring-2 ring-[#F59E0B] shadow-lg'
                    : 'border border-slate-200/75 dark:border-white/8'
                }`}
              >
                <div className="relative aspect-[4/3] bg-slate-100 dark:bg-white/5 overflow-hidden">
                  <img
                    src={pet.photoUrl}
                    alt={pet.photoAlt}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                  <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between text-white">
                    <div>
                      <h3 className="font-display text-xl font-bold leading-tight">
                        {pet.name}
                      </h3>
                      <p className="text-xs text-white/90">
                        {pet.breed} · {pet.color}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-4 flex flex-col flex-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold" style={{ color: st.color }}>
                      {st.text}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {pet.lastSeenTime} · ~{formatDistance(pet.distanceMeters)}
                    </span>
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-2.5 flex-1">
                    {pet.description}
                  </p>

                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-3">
                    <MapPin size={13} className="text-[#0F766E] shrink-0" />
                    <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                      {pet.lastSeenStreet}
                    </span>
                    {pet.collarInfo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{pet.collarInfo}</span>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-white/8">
                    <button
                      type="button"
                      onClick={() => handleOpenContact(pet)}
                      className="min-h-[42px] px-3 rounded-xl bg-[#0F766E] hover:bg-[#0D645D] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle size={14} />
                      <span>Encontrei / Avisar</span>
                    </button>
                    <a
                      href={`https://wa.me/${pet.contactPhone}?text=${encodeURIComponent(
                        `Olá! Vi o aviso sobre ${pet.name} no app Vizinhô.`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[42px] px-3 rounded-xl bg-slate-100 dark:bg-white/8 hover:bg-[#10B981]/15 hover:text-[#059669] dark:hover:text-[#34D399] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <span>WhatsApp</span>
                    </a>
                  </div>

                  {isAuthor && (
                    <button
                      type="button"
                      onClick={() => onResolvePet(pet.id)}
                      className="mt-2 w-full min-h-[40px] px-3 rounded-xl bg-[#10B981]/12 dark:bg-[#10B981]/18 hover:bg-[#10B981] text-[#059669] dark:text-[#34D399] hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 size={14} />
                      <span>Marcar como resolvido (remover)</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Quick Pet Contact Modal */}
      {contactPet && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setContactPet(null);
          }}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1D1F] p-5 shadow-2xl animate-sheet-in">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Avisar sobre {contactPet.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Contato direto com {contactPet.ownerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setContactPet(null)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {sentConfirmation ? (
              <div className="mt-5 p-4 rounded-2xl bg-[#10B981]/12 text-[#059669] dark:text-[#34D399] flex items-center gap-3 text-sm font-medium">
                <CheckCircle2 size={20} className="shrink-0" />
                <span>{sentConfirmation}</span>
              </div>
            ) : (
              <form onSubmit={handleSubmitSighting} className="mt-4 space-y-3.5">
                <textarea
                  rows={3}
                  value={sightingNote}
                  onChange={(e) => setSightingNote(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E] resize-none"
                />
                <button
                  type="submit"
                  className="w-full min-h-[46px] rounded-xl bg-[#0F766E] hover:bg-[#0D645D] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Send size={16} />
                  <span>Enviar aviso no chat interno</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
