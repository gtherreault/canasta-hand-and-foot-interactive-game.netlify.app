import React from 'react';
import { Language, Meld, Suit } from '../types/canasta';
import { isImpureCanasta, isPureCanasta, isWildCard } from '../engine/canastaRules';

interface MeldGroupProps {
  meld: Meld;
  canExtend: boolean;
  hintHighlight?: boolean;
  onExtend?: (meldId: string) => void;
  lang: Language;
  compact?: boolean;
}

const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  joker: '🃏',
};

const SEVEN_LEVELS = [0, 1, 2, 3, 4, 5, 6] as const;

export const MeldGroup: React.FC<MeldGroupProps> = ({
  meld,
  canExtend,
  hintHighlight = false,
  onExtend,
  lang,
  compact = false,
}) => {
  const pureComplete = isPureCanasta(meld);
  const impureComplete = isImpureCanasta(meld);
  const hasWild = meld.cards.some(isWildCard);
  const isComplete = pureComplete || impureComplete;

  const twosCount = meld.cards.filter((c) => c.rank === '2').length;
  const jokersCount = meld.cards.filter((c) => c.rank === 'JOKER').length;
  const count = meld.cards.length;
  const filledLevels = Math.min(7, count);

  const sampleNatural = meld.cards.find((c) => !isWildCard(c));
  const sampleSuit: Suit = sampleNatural?.suit ?? 'spades';
  const isRedSuit = sampleSuit === 'hearts' || sampleSuit === 'diamonds';

  const wildParts: string[] = [];
  if (twosCount > 0) wildParts.push(`${twosCount}×2`);
  if (jokersCount > 0) wildParts.push(`${jokersCount}×J`);

  const ariaLabel = `${meld.rank}s ${hasWild ? 'Impure' : 'Pure'} ${count} ${lang === 'fr' ? 'cartes' : 'cards'}${
    wildParts.length > 0 ? ` (${wildParts.join(' ')})` : ''
  }`;

  // Reduced-size sleek box once a Canasta is completed (7+ cards) to save screen space
  // and visually differentiate completed Canastas from 7-level in-progress melds.
  if (isComplete) {
    const completeOuterStyle = pureComplete
      ? 'bg-yellow-300 border-yellow-700/65 text-slate-950 shadow-sm shadow-yellow-900/20'
      : 'bg-emerald-400 border-emerald-800/65 text-slate-950 shadow-sm shadow-emerald-900/20';

    return (
      <button
        type="button"
        onClick={() => onExtend?.(meld.id)}
        disabled={!onExtend}
        aria-label={ariaLabel}
        title={ariaLabel}
        className={`relative ${
          compact ? 'h-[28px] px-1 py-0.5 gap-1 rounded-md' : 'h-[34px] px-1.5 py-0.5 gap-1 rounded-lg'
        } border inline-flex items-center transition-all duration-200 text-left ${completeOuterStyle} ${
          hintHighlight
            ? 'ring-2 ring-sky-300 scale-[1.03] cursor-pointer'
            : canExtend
              ? 'ring-2 ring-white/95 active:scale-95 cursor-pointer'
              : onExtend
                ? 'cursor-pointer hover:brightness-105'
                : 'cursor-default'
        }`}
      >
        {/* Compact mini card */}
        <div
          className={`${
            compact ? 'w-[18px] h-[20px]' : 'w-[20px] h-[24px]'
          } rounded-[3px] bg-white border border-slate-500/60 flex flex-col items-center justify-center shrink-0 ${
            isRedSuit ? 'text-red-600' : 'text-slate-950'
          }`}
        >
          <span className={`${compact ? 'text-[9px]' : 'text-[10px]'} font-extrabold leading-none`}>
            {meld.rank}
          </span>
          <span className={`${compact ? 'text-[7px]' : 'text-[8px]'} leading-none`}>
            {SUIT_SYMBOL[sampleSuit]}
          </span>
        </div>

        {/* Count + compact vertically-stacked wild counts (2×2 above 1×J) or pure check */}
        <div className="flex items-center gap-0.5 leading-none">
          <span className={`${compact ? 'text-xs' : 'text-sm'} font-extrabold font-mono-num text-slate-950`}>
            {count}
          </span>
          {wildParts.length > 0 ? (
            <span
              data-testid={`meld-wild-stack-${meld.rank}`}
              className={`inline-flex flex-col items-center justify-center font-extrabold font-mono-num text-slate-900 bg-black/10 rounded shrink-0 ${
                compact
                  ? 'text-[7.5px] leading-[1.0] px-1 py-[1px]'
                  : 'text-[8px] leading-[1.02] px-1 py-[1.5px]'
              }`}
            >
              {twosCount > 0 && <span>{twosCount}×2</span>}
              {jokersCount > 0 && <span>{jokersCount}×J</span>}
            </span>
          ) : (
            <span className="text-[9px] font-black text-yellow-950/80" aria-hidden="true">
              ✓
            </span>
          )}
          {canExtend && (
            <span className="w-3.5 h-3.5 rounded-full bg-slate-950 text-white text-[10px] font-black flex items-center justify-center leading-none shadow">
              +
            </span>
          )}
        </div>
      </button>
    );
  }

  // In-progress meld (< 7 cards): 7-level progress bar tile
  // Pure: soft yellow | Impure: soft green
  const outerStyle = hasWild
    ? 'bg-slate-900/92 border-emerald-500/70 text-emerald-50 shadow-xs'
    : 'bg-slate-900/92 border-yellow-400/75 text-yellow-50 shadow-xs';

  return (
    <button
      type="button"
      onClick={() => onExtend?.(meld.id)}
      disabled={!onExtend}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`relative overflow-hidden ${
        compact ? 'min-h-[44px] rounded-lg p-1' : 'min-h-[60px] rounded-xl p-1.5'
      } border flex flex-col justify-between transition-all duration-200 text-left ${outerStyle} ${
        hintHighlight
          ? 'ring-2 ring-sky-300 scale-[1.02] cursor-pointer'
          : canExtend
            ? 'ring-2 ring-white/95 active:scale-95 cursor-pointer'
            : onExtend
              ? 'cursor-pointer hover:brightness-110'
              : 'cursor-default'
      }`}
    >
      {/* 7-level background fill sweeping across the box */}
      <div
        className="absolute inset-0 grid grid-cols-7 pointer-events-none"
        aria-hidden="true"
      >
        {SEVEN_LEVELS.map((lvl) => {
          const filled = lvl < filledLevels;
          return (
            <div
              key={lvl}
              className={`h-full border-r last:border-r-0 transition-colors duration-200 ${
                hasWild
                  ? filled
                    ? 'bg-emerald-300/30 border-emerald-200/15'
                    : 'bg-transparent border-white/5'
                  : filled
                    ? 'bg-yellow-200/35 border-yellow-100/15'
                    : 'bg-transparent border-white/5'
              }`}
            />
          );
        })}
      </div>

      {/* Main Content: Mini Card + Card Count + Impure Wild Counts */}
      <div className="relative z-10 flex items-center justify-between gap-1 w-full">
        {/* Card inside the box */}
        <div
          className={`${
            compact ? 'w-5 h-6 rounded-[3px]' : 'w-6 h-8 rounded-[4px]'
          } border flex flex-col items-center justify-center shrink-0 shadow-xs ${
            hasWild
              ? 'bg-[#ECFDF5] border-emerald-300/80'
              : 'bg-[#FEFCE8] border-yellow-300/80'
          } ${isRedSuit ? 'text-red-600' : 'text-slate-950'}`}
        >
          <span className={`${compact ? 'text-[10px]' : 'text-[11px]'} font-extrabold leading-none`}>
            {meld.rank}
          </span>
          <span className={`${compact ? 'text-[8px]' : 'text-[9px] mt-0.5'} leading-none`}>
            {SUIT_SYMBOL[sampleSuit]}
          </span>
        </div>

        {/* Count number + 2s/Jokers for Impure */}
        <div className="flex flex-col items-end justify-center min-w-0 flex-1">
          <div className="flex items-center gap-0.5">
            <span className={`${compact ? 'text-sm' : 'text-base'} font-extrabold font-mono-num leading-none text-white`}>
              {count}
            </span>
            {canExtend && (
              <span className="w-3.5 h-3.5 rounded-full bg-white text-slate-950 text-[10px] font-black flex items-center justify-center leading-none shadow">
                +
              </span>
            )}
          </div>

          {wildParts.length > 0 && (
            <div className={`${compact ? 'text-[8px]' : 'text-[9px] mt-0.5'} font-extrabold font-mono-num leading-tight truncate max-w-full text-emerald-200`}>
              {wildParts.join(' ')}
            </div>
          )}
        </div>
      </div>

      {/* Crisp 7-level progress bar at bottom of box */}
      <div
        className={`relative z-10 grid grid-cols-7 gap-[2px] w-full ${compact ? 'pt-1' : 'pt-1.5'}`}
        aria-hidden="true"
      >
        {SEVEN_LEVELS.map((lvl) => {
          const filled = lvl < filledLevels;
          return (
            <div
              key={lvl}
              className={`${compact ? 'h-1' : 'h-1.5'} rounded-[2px] transition-colors duration-200 ${
                hasWild
                  ? filled
                    ? 'bg-emerald-300'
                    : 'bg-slate-900/80 border border-emerald-300/20'
                  : filled
                    ? 'bg-yellow-200'
                    : 'bg-slate-900/80 border border-yellow-200/20'
              }`}
            />
          );
        })}
      </div>
    </button>
  );
};
