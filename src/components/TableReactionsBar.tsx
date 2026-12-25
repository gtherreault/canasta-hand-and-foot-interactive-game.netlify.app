import React from 'react';
import { SmilePlus, X } from 'lucide-react';
import { Language } from '../types/canasta';

export type TableReactionKey =
  | 'nice_canasta'
  | 'good_game'
  | 'great_play'
  | 'taking_pile'
  | 'uh_oh'
  | 'one_sec'
  | 'your_turn'
  | 'cheers';

export interface TableReactionPreset {
  key: TableReactionKey;
  emoji: string;
  labelEn: string;
  labelFr: string;
}

export const TABLE_REACTION_PRESETS: readonly TableReactionPreset[] = [
  { key: 'nice_canasta', emoji: '🏆', labelEn: 'Nice Canasta!', labelFr: 'Belle Canasta !' },
  { key: 'great_play', emoji: '🔥', labelEn: 'Great play!', labelFr: 'Super coup !' },
  { key: 'taking_pile', emoji: '🃏', labelEn: 'Taking the pile!', labelFr: 'Je prends la pile !' },
  { key: 'good_game', emoji: '👏', labelEn: 'Good game!', labelFr: 'Belle partie !' },
  { key: 'uh_oh', emoji: '😅', labelEn: 'Uh oh...', labelFr: 'Oups...' },
  { key: 'one_sec', emoji: '⏳', labelEn: 'One sec!', labelFr: 'Une seconde !' },
  { key: 'your_turn', emoji: '👋', labelEn: 'Your turn!', labelFr: 'À ton tour !' },
  { key: 'cheers', emoji: '🎉', labelEn: 'Cheers!', labelFr: 'Bravo !' },
] as const;

export function getTableReactionPreset(key: string): TableReactionPreset | null {
  return TABLE_REACTION_PRESETS.find((r) => r.key === key) ?? null;
}

interface TableReactionsPickerProps {
  open: boolean;
  lang: Language;
  cooldownActive: boolean;
  onToggle: () => void;
  onSelect: (key: TableReactionKey) => void;
}

export const TableReactionsTrigger: React.FC<TableReactionsPickerProps> = ({
  open,
  lang,
  cooldownActive,
  onToggle,
  onSelect,
}) => {
  const fr = lang === 'fr';

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={fr ? 'Réactions rapides' : 'Quick Reactions'}
        className={`min-h-[32px] px-2.5 rounded-xl flex items-center gap-1 text-[11px] font-extrabold transition-all cursor-pointer shrink-0 whitespace-nowrap border ${
          open
            ? 'bg-amber-400 text-slate-950 border-amber-200'
            : 'bg-slate-900/90 hover:bg-slate-800 text-amber-200 border-white/15'
        }`}
      >
        <SmilePlus className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{fr ? 'Réagir' : 'React'}</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+6px)] z-40 w-[264px] sm:w-[300px] rounded-2xl bg-slate-950/95 border border-amber-400/45 shadow-2xl p-2.5 space-y-2 backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-[11px] font-extrabold text-amber-200">
              {fr ? 'Réactions de table' : 'Quick Table Reactions'}
            </span>
            <button
              type="button"
              onClick={onToggle}
              aria-label={fr ? 'Fermer' : 'Close'}
              className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {TABLE_REACTION_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                disabled={cooldownActive}
                onClick={() => onSelect(preset.key)}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-95 disabled:opacity-50 border border-white/10 text-left flex items-center gap-1.5 text-[11px] font-bold text-white cursor-pointer transition-all"
              >
                <span className="text-sm shrink-0" aria-hidden="true">
                  {preset.emoji}
                </span>
                <span className="truncate">{fr ? preset.labelFr : preset.labelEn}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface TableReactionToastProps {
  senderName: string;
  reactionKey: TableReactionKey;
  lang: Language;
}

export const TableReactionToast: React.FC<TableReactionToastProps> = ({
  senderName,
  reactionKey,
  lang,
}) => {
  const preset = getTableReactionPreset(reactionKey);
  if (!preset) return null;
  const fr = lang === 'fr';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[calc(env(safe-area-inset-top)+4.1rem)] left-1/2 -translate-x-1/2 z-40 pointer-events-none px-3 w-full max-w-sm flex justify-center"
    >
      <div className="rounded-2xl bg-slate-950/95 border border-amber-400/60 shadow-2xl px-4 py-2.5 flex items-center gap-2.5 backdrop-blur-md">
        <span className="text-xl leading-none shrink-0" aria-hidden="true">
          {preset.emoji}
        </span>
        <div className="min-w-0">
          <div className="text-[10px] font-extrabold text-amber-300 truncate">{senderName}</div>
          <div className="text-xs sm:text-sm font-extrabold text-white truncate">
            {fr ? preset.labelFr : preset.labelEn}
          </div>
        </div>
      </div>
    </div>
  );
};
