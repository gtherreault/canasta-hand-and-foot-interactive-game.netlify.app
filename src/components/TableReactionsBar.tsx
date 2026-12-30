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
  | 'cheers'
  | 'pas_de_classe';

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
  { key: 'pas_de_classe', emoji: '😤', labelEn: 'Pas de classe!', labelFr: 'Pas de classe !' },
] as const;

export function getTableReactionPreset(key: string): TableReactionPreset | null {
  return TABLE_REACTION_PRESETS.find((r) => r.key === key) ?? null;
}

interface TableReactionsPickerProps {
  open: boolean;
  lang: Language;
  cooldownActive: boolean;
  placement?: 'up' | 'down';
  onToggle: () => void;
  onClose?: () => void;
  onSelect: (key: TableReactionKey) => void;
}

export const TableReactionsTrigger: React.FC<TableReactionsPickerProps> = ({
  open,
  lang,
  cooldownActive,
  placement = 'up',
  onToggle,
  onClose,
  onSelect,
}) => {
  const fr = lang === 'fr';
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        if (onClose) onClose();
        else onToggle();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (onClose) onClose();
        else onToggle();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, onToggle]);

  return (
    <div ref={containerRef} className="sm:relative shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={fr ? 'Réactions rapides' : 'Quick Reactions'}
        title={fr ? 'Réactions rapides de table' : 'Quick Table Reactions'}
        className={`min-h-[30px] px-2 rounded-lg flex items-center gap-1 text-[11px] font-extrabold transition-colors cursor-pointer shrink-0 whitespace-nowrap border ${
          open
            ? 'bg-amber-400 text-slate-950 border-amber-200'
            : 'bg-slate-800/90 hover:bg-slate-700 text-amber-200 border-amber-400/35'
        }`}
      >
        <SmilePlus className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{fr ? 'Réagir' : 'React'}</span>
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute right-0 z-50 w-[264px] sm:w-[300px] rounded-2xl bg-slate-950/95 border border-amber-400/45 shadow-2xl p-2.5 space-y-2 backdrop-blur-md ${
            placement === 'up' ? 'bottom-[calc(100%+8px)]' : 'top-[calc(100%+6px)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-[11px] font-extrabold text-amber-200">
              {fr ? 'Réactions de table' : 'Quick Table Reactions'}
            </span>
            <button
              type="button"
              onClick={() => (onClose ? onClose() : onToggle())}
              aria-label={fr ? 'Fermer' : 'Close'}
              className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {TABLE_REACTION_PRESETS.map((preset) => {
              const isPasDeClasse = preset.key === 'pas_de_classe';
              return (
                <button
                  key={preset.key}
                  type="button"
                  disabled={cooldownActive}
                  onClick={() => onSelect(preset.key)}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl active:scale-95 disabled:opacity-50 border flex items-center gap-1.5 text-[11px] font-bold text-white cursor-pointer transition-all ${
                    isPasDeClasse
                      ? 'col-span-2 justify-center bg-rose-950/70 hover:bg-rose-900/80 border-rose-400/45 text-rose-100'
                      : 'bg-slate-900 hover:bg-slate-800 border-white/10 text-left'
                  }`}
                >
                  <span className="text-sm shrink-0" aria-hidden="true">
                    {preset.emoji}
                  </span>
                  <span className="truncate">{fr ? preset.labelFr : preset.labelEn}</span>
                </button>
              );
            })}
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
