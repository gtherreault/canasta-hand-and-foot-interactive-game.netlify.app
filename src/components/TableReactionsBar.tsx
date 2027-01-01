import React from 'react';
import { SmilePlus, X } from 'lucide-react';
import { Language, Rank } from '../types/canasta';

export type TableReactionKey =
  | 'nice_canasta'
  | 'good_game'
  | 'great_play'
  | 'taking_pile'
  | 'uh_oh'
  | 'one_sec'
  | 'your_turn'
  | 'cheers'
  | 'pas_de_classe'
  | 'je_bonifie';

export interface TableReactionPreset {
  key: TableReactionKey;
  emoji: string;
  labelEn: string;
  labelFr: string;
  spokenEn?: string;
  spokenFr?: string;
}

export interface TableReactionRecipient {
  id: string;
  name: string;
  role: 'partner' | 'opponent';
}

export const NATURAL_INVEST_RANKS: readonly Rank[] = [
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
] as const;

export function sortInvestRanks(ranks: readonly Rank[]): Rank[] {
  const unique = Array.from(new Set(ranks));
  return unique.sort((a, b) => {
    const idxA = NATURAL_INVEST_RANKS.indexOf(a);
    const idxB = NATURAL_INVEST_RANKS.indexOf(b);
    const normA = idxA === -1 ? Number.MAX_SAFE_INTEGER : idxA;
    const normB = idxB === -1 ? Number.MAX_SAFE_INTEGER : idxB;
    return normA - normB;
  });
}

export function formatInvestRankLabel(rank: Rank, lang: Language): string {
  const fr = lang === 'fr';
  switch (rank) {
    case 'A':
      return fr ? 'As' : 'Aces';
    case 'K':
      return fr ? 'Rois' : 'Kings';
    case 'Q':
      return fr ? 'Dames' : 'Queens';
    case 'J':
      return fr ? 'Valets' : 'Jacks';
    default:
      return rank;
  }
}

export const TABLE_REACTION_PRESETS: readonly TableReactionPreset[] = [
  { key: 'nice_canasta', emoji: '🏆', labelEn: 'Nice Canasta!', labelFr: 'Belle Canasta !' },
  {
    key: 'great_play',
    emoji: '🔥',
    labelEn: 'Nice play',
    labelFr: 'Beau jeu',
    spokenEn: 'Nice play',
    spokenFr: 'Beau jeu',
  },
  { key: 'taking_pile', emoji: '🃏', labelEn: 'Taking the pile!', labelFr: 'Je prends la pile !' },
  { key: 'good_game', emoji: '👏', labelEn: 'Good game!', labelFr: 'Belle partie !' },
  { key: 'uh_oh', emoji: '😅', labelEn: 'Uh oh...', labelFr: 'Oups...' },
  { key: 'one_sec', emoji: '⏳', labelEn: 'One sec!', labelFr: 'Une seconde !' },
  { key: 'your_turn', emoji: '👋', labelEn: 'Your turn!', labelFr: 'À ton tour !' },
  { key: 'cheers', emoji: '🎉', labelEn: 'Cheers!', labelFr: 'Bravo !' },
  {
    key: 'je_bonifie',
    emoji: '✨',
    labelEn: "J'investis sur les",
    labelFr: "J'investis sur les",
    spokenEn: "J'investis sur les",
    spokenFr: "J'investis sur les",
  },
  {
    key: 'pas_de_classe',
    emoji: '😤',
    labelEn: 'Pas de classe!',
    labelFr: 'Pas de classe !',
    spokenEn: "Tu n'as pas de classe",
    spokenFr: "Tu n'as pas de classe",
  },
] as const;

export function getTableReactionPreset(key: string): TableReactionPreset | null {
  return TABLE_REACTION_PRESETS.find((r) => r.key === key) ?? null;
}

export function formatTableReactionMessage(params: {
  senderName: string;
  targetName?: string | null;
  reactionKey: TableReactionKey;
  cardRank?: Rank | null;
  lang: Language;
  detailEn?: string | null;
  detailFr?: string | null;
}): string {
  const preset = getTableReactionPreset(params.reactionKey);
  if (!preset) return '';
  const fr = params.lang === 'fr';
  const cleanSender = params.senderName.trim() || (fr ? 'Joueur' : 'Player');
  const cleanTarget = params.targetName?.trim() || '';

  let baseQuote: string;
  if (params.reactionKey === 'je_bonifie') {
    if (params.cardRank) {
      baseQuote = `J’investis sur les ${formatInvestRankLabel(params.cardRank, params.lang)}`;
    } else {
      baseQuote = "J’investis sur l'impure";
    }
  } else {
    baseQuote = fr ? (preset.spokenFr ?? preset.labelFr) : (preset.spokenEn ?? preset.labelEn);
  }

  const detail = fr ? params.detailFr?.trim() : params.detailEn?.trim();
  const quoteWithDetail = detail ? `${baseQuote} — ${detail}` : baseQuote;

  if (fr) {
    return cleanTarget
      ? `${cleanSender} dit, « ${quoteWithDetail} », ${cleanTarget}`
      : `${cleanSender} dit, « ${quoteWithDetail} »`;
  }
  return cleanTarget
    ? `${cleanSender} says, “${quoteWithDetail}”, ${cleanTarget}`
    : `${cleanSender} says, “${quoteWithDetail}”`;
}

interface TableReactionsPickerProps {
  open: boolean;
  lang: Language;
  cooldownActive: boolean;
  placement?: 'up' | 'down';
  recipients?: TableReactionRecipient[];
  defaultTargetName?: string | null;
  investRanks?: Rank[];
  defaultInvestRank?: Rank | null;
  onToggle: () => void;
  onClose?: () => void;
  onSelect: (key: TableReactionKey, targetName?: string | null, cardRank?: Rank | null) => void;
}

export const TableReactionsTrigger: React.FC<TableReactionsPickerProps> = ({
  open,
  lang,
  cooldownActive,
  placement = 'up',
  recipients = [],
  defaultTargetName = null,
  investRanks = [],
  defaultInvestRank = null,
  onToggle,
  onClose,
  onSelect,
}) => {
  const fr = lang === 'fr';
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [selectedTarget, setSelectedTarget] = React.useState<string | null>(
    defaultTargetName ?? recipients[0]?.name ?? null
  );

  const rankOptions: Rank[] = React.useMemo(
    () => (investRanks.length > 0 ? sortInvestRanks(investRanks) : [...NATURAL_INVEST_RANKS]),
    [investRanks]
  );

  const [selectedInvestRank, setSelectedInvestRank] = React.useState<Rank>(
    defaultInvestRank ?? rankOptions[0] ?? '9'
  );

  // Sync default recipient when opening if current selection isn't at this table
  React.useEffect(() => {
    if (!open) return;
    const validNames = new Set(recipients.map((r) => r.name));
    if (selectedTarget && !validNames.has(selectedTarget)) {
      setSelectedTarget(defaultTargetName ?? recipients[0]?.name ?? null);
    }
  }, [open, recipients, defaultTargetName, selectedTarget]);

  // Sync default card rank when opening to match the active/latest meld rank
  React.useEffect(() => {
    if (!open) return;
    if (defaultInvestRank && rankOptions.includes(defaultInvestRank)) {
      setSelectedInvestRank(defaultInvestRank);
    } else if (!rankOptions.includes(selectedInvestRank)) {
      setSelectedInvestRank(rankOptions[0] ?? '9');
    }
  }, [open, defaultInvestRank, rankOptions.join(',')]);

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
        data-testid="reactions-trigger-btn"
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
          data-testid="reactions-picker-menu"
          className={`absolute right-0 z-50 w-[286px] sm:w-[324px] rounded-2xl bg-slate-950/95 border border-amber-400/45 shadow-2xl p-2.5 space-y-2 backdrop-blur-md ${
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

          {recipients.length > 0 && (
            <div className="space-y-1 px-0.5">
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                {fr ? 'Envoyer à :' : 'Send to:'}
              </div>
              <div className="flex flex-wrap gap-1" data-testid="reaction-recipient-bar">
                {recipients.map((rec) => {
                  const isActive = selectedTarget === rec.name;
                  const isPartner = rec.role === 'partner';
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      data-testid={`reaction-target-${rec.name}`}
                      onClick={() => setSelectedTarget(rec.name)}
                      className={`min-h-[28px] px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold border transition-all cursor-pointer truncate max-w-[110px] ${
                        isActive
                          ? isPartner
                            ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-xs'
                            : 'bg-purple-400 text-slate-950 border-purple-200 shadow-xs'
                          : isPartner
                            ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border-amber-400/35'
                            : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-white/15'
                      }`}
                    >
                      {rec.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  data-testid="reaction-target-all"
                  onClick={() => setSelectedTarget(null)}
                  className={`min-h-[28px] px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold border transition-all cursor-pointer ${
                    selectedTarget === null
                      ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow-xs'
                      : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-white/15'
                  }`}
                >
                  {fr ? 'Tous' : 'All'}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            {TABLE_REACTION_PRESETS.map((preset) => {
              const isPasDeClasse = preset.key === 'pas_de_classe';
              const isInvest = preset.key === 'je_bonifie';

              if (isInvest) {
                const investLabel = `J’investis sur les ${formatInvestRankLabel(selectedInvestRank, lang)}`;
                return (
                  <div
                    key={preset.key}
                    className="col-span-2 rounded-xl bg-emerald-950/70 border border-emerald-400/45 p-1.5 space-y-1.5"
                  >
                    <button
                      type="button"
                      data-testid="reaction-preset-je_bonifie"
                      disabled={cooldownActive}
                      onClick={() => onSelect('je_bonifie', selectedTarget, selectedInvestRank)}
                      className="w-full min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 active:scale-[0.98] disabled:opacity-50 border border-emerald-300/40 flex items-center justify-center gap-1.5 text-[11.5px] font-extrabold text-emerald-100 cursor-pointer transition-all"
                    >
                      <span className="text-sm shrink-0" aria-hidden="true">
                        {preset.emoji}
                      </span>
                      <span className="truncate">{investLabel}</span>
                    </button>
                    {rankOptions.length > 1 && (
                      <div
                        className="flex flex-wrap items-center justify-center gap-1"
                        data-testid="reaction-invest-ranks"
                      >
                        {rankOptions.map((rk) => {
                          const activeRank = selectedInvestRank === rk;
                          return (
                            <button
                              key={rk}
                              type="button"
                              data-testid={`reaction-invest-rank-${rk}`}
                              onClick={() => setSelectedInvestRank(rk)}
                              className={`min-w-[24px] h-[22px] px-1.5 rounded-md text-[10px] font-extrabold font-mono-num border cursor-pointer transition-all ${
                                activeRank
                                  ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                                  : 'bg-slate-900/90 hover:bg-slate-800 text-emerald-200 border-emerald-400/30'
                              }`}
                            >
                              {rk}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <button
                  key={preset.key}
                  type="button"
                  data-testid={`reaction-preset-${preset.key}`}
                  disabled={cooldownActive}
                  onClick={() => onSelect(preset.key, selectedTarget)}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-xl active:scale-95 disabled:opacity-50 border flex items-center gap-1.5 text-[11px] font-bold text-white cursor-pointer transition-all ${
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
  targetName?: string | null;
  reactionKey: TableReactionKey;
  cardRank?: Rank | null;
  detailEn?: string | null;
  detailFr?: string | null;
  lang: Language;
  placement?: 'above-hand' | 'top';
}

export const TableReactionToast: React.FC<TableReactionToastProps> = ({
  senderName,
  targetName,
  reactionKey,
  cardRank,
  detailEn,
  detailFr,
  lang,
  placement = 'above-hand',
}) => {
  const preset = getTableReactionPreset(reactionKey);
  if (!preset) return null;

  const formattedMessage = formatTableReactionMessage({
    senderName,
    targetName,
    reactionKey,
    cardRank,
    lang,
    detailEn,
    detailFr,
  });

  const isInvest = reactionKey === 'je_bonifie';

  const wrapperClass =
    placement === 'top'
      ? 'fixed top-[calc(env(safe-area-inset-top)+4.1rem)] left-1/2 -translate-x-1/2 z-50 pointer-events-none px-3 w-full max-w-md flex justify-center'
      : 'pointer-events-none w-full max-w-md flex justify-center';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="table-reaction-toast"
      className={wrapperClass}
    >
      <div
        className={`rounded-2xl bg-slate-950/95 border-2 shadow-2xl px-4 py-2.5 flex items-center gap-2.5 backdrop-blur-md ${
          isInvest ? 'border-emerald-400' : 'border-amber-400/75'
        }`}
      >
        <span className="text-xl leading-none shrink-0" aria-hidden="true">
          {preset.emoji}
        </span>
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-extrabold text-white leading-snug break-words">
            {formattedMessage}
          </div>
        </div>
      </div>
    </div>
  );
};
