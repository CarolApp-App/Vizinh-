import React, { useMemo, useState } from 'react';
import {
  Phone,
  Send,
  Users,
  Shield,
  MessageSquare,
} from 'lucide-react';
import {
  ChatMessage,
  EmergencyContact,
  NeighborGroup,
} from '../types/vizinho';

interface NeighborsViewProps {
  groups: NeighborGroup[];
  messages: ChatMessage[];
  contacts: EmergencyContact[];
  onSendMessage: (groupId: string, text: string) => void;
  activeGroupId: string;
  onSelectGroup: (groupId: string) => void;
}

export const NeighborsView: React.FC<NeighborsViewProps> = ({
  groups,
  messages,
  contacts,
  onSendMessage,
  activeGroupId,
  onSelectGroup,
}) => {
  const [draft, setDraft] = useState('');

  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? groups[0];
  const groupMessages = useMemo(
    () => messages.filter((m) => m.groupId === activeGroup.id),
    [messages, activeGroup.id]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendMessage(activeGroup.id, draft.trim());
    setDraft('');
  };

  return (
    <section className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
          Vizinhos & Rede de Apoio
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          Grupos por rua para confirmar alertas rapidamente e contatos úteis sempre à mão.
        </p>
      </div>

      {/* Main 2-column layout: Groups + Active Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5 items-stretch">
        {/* Groups List */}
        <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-slate-100 dark:border-white/8 flex items-center gap-2">
            <Users size={16} className="text-[#0F766E]" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Grupos da região
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-white/8">
            {groups.map((grp) => {
              const selected = grp.id === activeGroup.id;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => onSelectGroup(grp.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#0F766E]/8 dark:bg-[#0F766E]/18'
                      : 'hover:bg-slate-50 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-display text-sm font-semibold truncate ${
                        selected
                          ? 'text-[#0F766E] dark:text-[#5EEAD4]'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {grp.name}
                    </span>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                      {grp.lastMessageTime}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {grp.streetScope} · {grp.membersCount} vizinhos
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 truncate">
                    {grp.lastMessage}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Chat Panel */}
        <div className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 flex flex-col min-h-[420px]">
          <div className="px-4 py-3.5 border-b border-slate-100 dark:border-white/8 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                {activeGroup.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {activeGroup.membersCount} moradores verificados · {activeGroup.streetScope}
              </p>
            </div>
            <MessageSquare size={17} className="text-slate-400 shrink-0" />
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 max-h-[380px]">
            {groupMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex items-end gap-2.5 ${msg.isMe ? 'justify-end' : 'justify-start'}`}
              >
                {!msg.isMe && (
                  <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-white/12 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                    {msg.senderInitials}
                  </div>
                )}
                <div
                  className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    msg.isMe
                      ? 'bg-[#0F766E] text-white rounded-br-md'
                      : 'bg-[#F8F9FA] dark:bg-[#25272A] text-slate-800 dark:text-slate-100 rounded-bl-md'
                  }`}
                >
                  {!msg.isMe && (
                    <div className="text-[11px] font-semibold text-[#0F766E] dark:text-[#5EEAD4] mb-0.5">
                      {msg.senderName}
                    </div>
                  )}
                  <p>{msg.text}</p>
                  <div
                    className={`text-[10px] mt-1 tabular-nums ${
                      msg.isMe ? 'text-white/75 text-right' : 'text-slate-400'
                    }`}
                  >
                    {msg.time}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Quick Confirmation Prompts + Input */}
          <div className="p-3.5 border-t border-slate-100 dark:border-white/8 space-y-2.5">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {[
                'Confirmo, acabei de passar lá',
                'Situação já normalizada',
                'Estou atento na minha rua',
              ].map((quick) => (
                <button
                  key={quick}
                  type="button"
                  onClick={() => onSendMessage(activeGroup.id, quick)}
                  className="min-h-[32px] px-3 rounded-xl bg-slate-100 dark:bg-white/8 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-[#0F766E]/12 hover:text-[#0F766E] dark:hover:text-[#5EEAD4] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  {quick}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Escreva uma mensagem rápida ao grupo..."
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#F8F9FA] dark:bg-[#25272A] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              />
              <button
                type="submit"
                aria-label="Enviar mensagem"
                className="min-h-[44px] w-12 rounded-xl bg-[#0F766E] hover:bg-[#0D645D] text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Send size={17} />
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Useful Contacts Directory */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Shield size={17} className="text-[#0F766E]" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Contatos úteis de emergência
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {contacts.map((ct) => (
            <div
              key={ct.id}
              className="rounded-2xl bg-white dark:bg-[#1C1D1F] border border-slate-200/75 dark:border-white/8 p-4 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#0F766E] dark:text-[#5EEAD4]">
                  {ct.role}
                </div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                  {ct.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                  {ct.description}
                </p>
              </div>
              <a
                href={`tel:${ct.phone.replace(/\D/g, '')}`}
                className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-white/8 hover:bg-[#0F766E] hover:text-white text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0 tabular-nums whitespace-nowrap"
              >
                <Phone size={13} />
                <span>{ct.phone}</span>
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
