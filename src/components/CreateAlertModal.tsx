import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AlertCategory,
  AlertItem,
  CATEGORY_LIST,
  CATEGORY_META,
  PetListing,
  PetSpecies,
  PetStatus,
} from '../types/vizinho';
import {
  NEIGHBORHOOD_STREETS,
  SAMPLE_UPLOAD_OPTIONS,
  STREET_COORDS,
} from '../data/mockData';
import { CategoryIcon } from '../utils/formatters';
import { fuzzPublicLocation, LatLngPoint, offsetLatLng } from '../utils/geo';

interface CreateAlertModalProps {
  open: boolean;
  initialCategory?: AlertCategory | null;
  authorName: string;
  authorInitials: string;
  defaultStreet: string;
  neighborhood: string;
  userCenter: LatLngPoint;
  onClose: () => void;
  onPublishAlert: (alert: AlertItem, newPet?: PetListing) => void;
}

export const CreateAlertModal: React.FC<CreateAlertModalProps> = ({
  open,
  initialCategory = null,
  authorName,
  authorInitials,
  defaultStreet,
  neighborhood,
  userCenter,
  onClose,
  onPublishAlert,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [category, setCategory] = useState<AlertCategory>('seguranca');
  const [subcategory, setSubcategory] = useState<string>('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [street, setStreet] = useState(defaultStreet);
  const [photoUrl, setPhotoUrl] = useState<string>('');

  // Pet-specific fields
  const [petName, setPetName] = useState('');
  const [petSpecies, setPetSpecies] = useState<PetSpecies>('cao');
  const [petBreed, setPetBreed] = useState('');
  const [petColor, setPetColor] = useState('');
  const [petStatus, setPetStatus] = useState<PetStatus>('perdido');
  const [collarInfo, setCollarInfo] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setDescription('');
    setTitle('');
    setPhotoUrl('');
    setPetName('');
    setPetBreed('');
    setPetColor('');
    setCollarInfo('');
    setStreet(defaultStreet);
    if (initialCategory) {
      setCategory(initialCategory);
      setSubcategory(CATEGORY_META[initialCategory].subcategories[0]);
      setStep(2);
    } else {
      setStep(1);
    }
  }, [open, initialCategory, defaultStreet]);

  if (!open) return null;

  const meta = CATEGORY_META[category];
  const isPet = category === 'pets';

  const handleSelectCategory = (cat: AlertCategory) => {
    setCategory(cat);
    setSubcategory(CATEGORY_META[cat].subcategories[0]);
    if (cat === 'pets') {
      setPetStatus('perdido');
    }
    setPhotoUrl('');
    setFormError(null);
    setStep(2);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoUrl(reader.result);
        setFormError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPet && !photoUrl) {
      setFormError('Adicione uma foto do pet para ajudar os vizinhos a reconhecê-lo.');
      return;
    }

    const baseCoord = STREET_COORDS[street] ?? { x: 50, y: 48, dist: 250 };
    // Subtle random jitter around the user's general area so pins don't overlap identically
    const jitterX = Math.max(14, Math.min(86, baseCoord.x + (Math.random() - 0.5) * 6));
    const jitterY = Math.max(16, Math.min(84, baseCoord.y + (Math.random() - 0.5) * 6));
    const northOffset = (Math.random() - 0.5) * Math.min(600, baseCoord.dist * 1.1);
    const eastOffset = (Math.random() - 0.5) * Math.min(600, baseCoord.dist * 1.1);
    const approxLatLng = fuzzPublicLocation(
      offsetLatLng(userCenter, northOffset, eastOffset)
    );
    const nowIso = new Date().toISOString();
    const alertId = `alt-${Date.now()}`;

    if (isPet) {
      const resolvedPetName = petName.trim() || 'Pet sem nome';
      const petId = `pet-${Date.now()}`;
      const statusLabel =
        petStatus === 'perdido'
          ? 'perdido'
          : petStatus === 'encontrado'
            ? 'encontrado'
            : 'avistado';
      const newPet: PetListing = {
        id: petId,
        name: resolvedPetName,
        species: petSpecies,
        breed: petBreed.trim() || 'Raça não informada',
        color: petColor.trim() || 'Cor variada',
        status: petStatus,
        lastSeenStreet: street,
        distanceMeters: baseCoord.dist,
        lastSeenTime: 'Agora',
        description:
          description.trim() ||
          `Visto pela última vez próximo à ${street}. Entre em contato se tiver notícias.`,
        photoUrl,
        photoAlt: `${resolvedPetName} — ${petBreed || petSpecies}`,
        ownerName: authorName,
        contactPhone: '5511999990000',
        collarInfo: collarInfo.trim() || undefined,
        location: { x: jitterX, y: jitterY, lat: approxLatLng.lat, lng: approxLatLng.lng },
        alertCount: 1,
      };

      const petAlert: AlertItem = {
        id: alertId,
        category: 'pets',
        subcategory:
          petStatus === 'perdido'
            ? 'Animal perdido'
            : petStatus === 'encontrado'
              ? 'Animal encontrado'
              : 'Avistamento na rua',
        title: `${resolvedPetName} — ${petBreed.trim() || (petSpecies === 'gato' ? 'gato' : 'cão')} ${statusLabel}`,
        description: newPet.description,
        streetName: street,
        neighborhood,
        distanceMeters: baseCoord.dist,
        createdAt: nowIso,
        status: 'ativo',
        photoUrl,
        photoAlt: newPet.photoAlt,
        authorName,
        authorInitials,
        location: newPet.location,
        confirmations: 1,
        stillActiveVotes: 1,
        resolvedVotes: 0,
        falseAlarmVotes: 0,
        petId,
      };

      onPublishAlert(petAlert, newPet);
      onClose();
      return;
    }

    const finalTitle = title.trim() || `${subcategory} em ${street}`;
    const finalDesc =
      description.trim() ||
      `Registro rápido feito por morador próximo à ${street}. Confirme se ainda está ocorrendo.`;

    const newAlert: AlertItem = {
      id: alertId,
      category,
      subcategory,
      title: finalTitle,
      description: finalDesc,
      streetName: street,
      neighborhood,
      distanceMeters: baseCoord.dist,
      createdAt: nowIso,
      status: 'ativo',
      photoUrl: photoUrl || undefined,
      photoAlt: finalTitle,
      authorName,
      authorInitials,
      location: { x: jitterX, y: jitterY, lat: approxLatLng.lat, lng: approxLatLng.lng },
      confirmations: 1,
      stillActiveVotes: 1,
      resolvedVotes: 0,
      falseAlarmVotes: 0,
    };

    onPublishAlert(newAlert);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-alert-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1D1F] shadow-2xl animate-sheet-in overflow-hidden">
        {/* Sheet Drag Handle (mobile) */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-white/20" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-white/8">
          <div className="flex items-center gap-2.5 min-w-0">
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(1)}
                aria-label="Voltar para categorias"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div className="min-w-0">
              <h2
                id="create-alert-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white truncate"
              >
                {step === 1 ? 'Avisar vizinhos' : meta.label}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {step === 1
                  ? 'Clique 1 de 3 · Escolha a categoria do alerta'
                  : 'Clique 2 de 3 · Confirme os detalhes e publique'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X size={19} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto px-5 py-5">
          {step === 1 ? (
            <div>
              <div className="grid grid-cols-2 gap-3">
                {CATEGORY_LIST.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`group rounded-2xl p-4 text-left border border-slate-200/80 dark:border-white/10 hover:border-transparent hover:shadow-md transition-all cursor-pointer ${
                      cat.id === 'servicos' ? 'col-span-2 flex items-center gap-4' : ''
                    } bg-[#F8F9FA] dark:bg-[#25272A] hover:bg-white dark:hover:bg-[#2A2D31]`}
                  >
                    <div
                      className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 transition-transform group-hover:scale-105"
                      style={{ backgroundColor: cat.color }}
                    >
                      <CategoryIcon category={cat.id} size={22} />
                    </div>
                    <div className={cat.id === 'servicos' ? '' : 'mt-3'}>
                      <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {cat.label}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {cat.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>

              <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#0F766E]/8 dark:bg-[#0F766E]/16 p-3.5 text-xs text-[#0F766E] dark:text-[#5EEAD4]">
                <ShieldCheck size={16} className="shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Sua privacidade é prioridade: publicamos apenas o nome da rua ou raio aproximado. O número da sua casa nunca aparece no mapa.
                </p>
              </div>
            </div>
          ) : (
            <form id="publish-alert-form" onSubmit={handlePublish} className="space-y-4">
              {/* Subcategory or Pet Status */}
              {!isPet ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                    O que está acontecendo?
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {meta.subcategories.map((sub) => {
                      const active = subcategory === sub;
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => setSubcategory(sub)}
                          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'text-white shadow-sm'
                              : 'bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/14'
                          }`}
                          style={active ? { backgroundColor: meta.color } : undefined}
                        >
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                      Situação do pet
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'perdido' as PetStatus, label: 'Perdido' },
                        { id: 'encontrado' as PetStatus, label: 'Encontrado' },
                        { id: 'avistamento' as PetStatus, label: 'Avistamento' },
                      ].map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setPetStatus(st.id)}
                          className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                            petStatus === st.id
                              ? 'bg-[#F59E0B] text-white'
                              : 'bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        Nome do pet
                      </label>
                      <input
                        type="text"
                        value={petName}
                        onChange={(e) => setPetName(e.target.value)}
                        placeholder="Ex: Pipoca"
                        className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        Espécie
                      </label>
                      <select
                        value={petSpecies}
                        onChange={(e) => setPetSpecies(e.target.value as PetSpecies)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                      >
                        <option value="cao">Cão</option>
                        <option value="gato">Gato</option>
                        <option value="outros">Outros</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        Raça / Porte
                      </label>
                      <input
                        type="text"
                        value={petBreed}
                        onChange={(e) => setPetBreed(e.target.value)}
                        placeholder="Ex: SRD médio"
                        className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        Cor / Coleira
                      </label>
                      <input
                        type="text"
                        value={collarInfo}
                        onChange={(e) => {
                          setCollarInfo(e.target.value);
                          setPetColor(e.target.value);
                        }}
                        placeholder="Ex: Caramelo, coleira verde"
                        className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Title (for non-pet alerts) */}
              {!isPet && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Resumo curto (opcional)
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={`Ex: ${subcategory} próximo à esquina`}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  />
                </div>
              )}

              {/* Street selector (privacy-safe GPS mock) */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Localização aproximada (GPS detectado)
                </label>
                <div className="relative">
                  <MapPin
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#0F766E]"
                  />
                  <select
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  >
                    {NEIGHBORHOOD_STREETS.map((st) => (
                      <option key={st} value={st}>
                        {st} — {neighborhood}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Detalhes para os vizinhos
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    isPet
                      ? 'Conte se o pet é dócil, última direção em que seguiu ou ponto de referência...'
                      : 'Adicione um ponto de referência rápido (sem informar número de residência).'
                  }
                  className="w-full p-3.5 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E] resize-none"
                />
              </div>

              {/* Photo Attachment */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {isPet ? 'Foto do pet (obrigatória)' : 'Foto (opcional)'}
                  </label>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                  >
                    Enviar do dispositivo
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>

                {photoUrl ? (
                  <div className="relative rounded-2xl overflow-hidden bg-slate-100 dark:bg-white/5">
                    <img
                      src={photoUrl}
                      alt="Prévia anexada"
                      className="w-full h-36 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      aria-label="Remover foto"
                      className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-black/60 text-white flex items-center justify-center hover:bg-black/80 cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[42px] px-3.5 rounded-xl border border-dashed border-slate-300 dark:border-white/20 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-2 hover:border-[#0F766E] hover:text-[#0F766E] transition-colors cursor-pointer"
                    >
                      <Camera size={15} />
                      <span>Escolher foto</span>
                    </button>
                    {SAMPLE_UPLOAD_OPTIONS[category].map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        onClick={() => {
                          setPhotoUrl(sample.url);
                          setFormError(null);
                        }}
                        className="min-h-[42px] px-3 rounded-xl bg-slate-100 dark:bg-white/8 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/14 transition-colors cursor-pointer"
                      >
                        Usar exemplo: {sample.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {formError && (
                <p className="text-xs font-semibold text-[#EF4444]">{formError}</p>
              )}
            </form>
          )}
        </div>

        {/* Sticky Footer CTA */}
        {step === 2 && (
          <div className="px-5 py-4 border-t border-slate-100 dark:border-white/8 bg-white dark:bg-[#1C1D1F]">
            <button
              type="submit"
              form="publish-alert-form"
              className="w-full min-h-[48px] rounded-2xl text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm hover:brightness-95 active:scale-[0.99] transition-all cursor-pointer"
              style={{ backgroundColor: '#0F766E' }}
            >
              <Check size={18} />
              <span>
                {isPet ? 'Publicar no mural de Pets e no mapa' : 'Publicar alerta agora'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
