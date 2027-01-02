import React from 'react';
import { Card, Language, Meld, Suit } from '../types/canasta';
import {
  isImpureCanasta,
  isMeldCurrentlyBonified,
  isPureCanasta,
  isWildCard,
} from '../engine/canastaRules';

interface MeldGroupProps {
  meld: Meld;
  canExtend: boolean;
  hintHighlight?: boolean;
  recentDelta?: number;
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

export type MeldBarSlot = 'natural' | '2' | 'J' | 'empty';

/**
 * Computes the 7 vertical bar slots for an in-progress meld:
 * natural cards fill from the left, followed by individual '2' and 'J' wild bars at the end of the filled sequence.
 */
export function buildMeldBarSlots(cards: readonly Card[]): MeldBarSlot[] {
  const filled = Math.min(7, cards.length);
  const twosCount = cards.filter((c) => c.rank === '2').length;
  const jokersCount = cards.filter((c) => c.rank === 'JOKER').length;
  const naturalCount = Math.max(0, filled - twosCount - jokersCount);

  const slots: MeldBarSlot[] = [];
  for (let i = 0; i < 7; i++) {
    if (i < naturalCount) {
      slots.push('natural');
    } else if (i < Math.min(filled, naturalCount + twosCount)) {
      slots.push('2');
    } else if (i < filled) {
      slots.push('J');
    } else {
      slots.push('empty');
    }
  }
  return slots;
}

/**
 * Returns individual wild tokens ('2' followed by 'J') for compact end-bar rendering on completed impure Canastas.
 */
export function buildWildTokens(cards: readonly Card[]): ('2' | 'J')[] {
  const tokens: ('2' | 'J')[] = [];
  for (const c of cards) {
    if (c.rank === '2') tokens.push('2');
  }
  for (const c of cards) {
    if (c.rank === 'JOKER') tokens.push('J');
  }
  return tokens;
}

export const MeldGroup: React.FC<MeldGroupProps> = ({
  meld,
  canExtend,
  hintHighlight = false,
  recentDelta = 0,
  onExtend,
  lang,
  compact = false,
}) => {
  const isRecentlyMelded = recentDelta > 0;
  const pureComplete = isPureCanasta(meld);
  const impureComplete = isImpureCanasta(meld);
  const hasWild = meld.cards.some(isWildCard);
  const isComplete = pureComplete || impureComplete;
  const isSixCardMeld = !isComplete && meld.cards.length === 6;
  const isBonified = !isComplete && isMeldCurrentlyBonified(meld);

  const twosCount = meld.cards.filter((c) => c.rank === '2').length;
  const jokersCount = meld.cards.filter((c) => c.rank === 'JOKER').length;
  const count = meld.cards.length;
  const barSlots = buildMeldBarSlots(meld.cards);
  const wildTokens = buildWildTokens(meld.cards);

  const sampleNatural = meld.cards.find((c) => !isWildCard(c));
  const sampleSuit: Suit = sampleNatural?.suit ?? 'spades';
  const isRedSuit = sampleSuit === 'hearts' || sampleSuit === 'diamonds';

  const wildParts: string[] = [];
  if (twosCount > 0) wildParts.push(`${twosCount}×2`);
  if (jokersCount > 0) wildParts.push(`${jokersCount}×J`);

  const ariaLabel = `${meld.rank}s ${hasWild ? 'Impure' : 'Pure'} ${count} ${lang === 'fr' ? 'cartes' : 'cards'}${
    wildParts.length > 0 ? ` (${wildParts.join(' ')})` : ''
  }${isSixCardMeld ? (lang === 'fr' ? ' — carte tournée (manque 1 carte)' : ' — card turned sideways (1 card left)') : ''}`;

  // Reduced-size sleek box once a Canasta is completed (7+ cards) to save screen space
  // and visually differentiate completed Canastas from 7-level in-progress melds.
  if (isComplete) {
    const completeOuterStyle = pureComplete
      ? 'bg-yellow-300 border-yellow-700/65 text-slate-950 shadow-sm shadow-yellow-900/20'
      : 'bg-emerald-400 border-emerald-800/65 text-slate-950 shadow-sm shadow-emerald-900/20';

    return (
      <button
        type="button"
        data-recent-meld={isRecentlyMelded ? 'true' : 'false'}
        onClick={() => onExtend?.(meld.id)}
        disabled={!onExtend}
        aria-label={ariaLabel}
        title={ariaLabel}
        className={`relative overflow-hidden ${
          compact ? 'h-[26px] pl-1 pr-1 gap-1 rounded-md' : 'h-[30px] pl-1 pr-1.5 gap-1 rounded-lg'
        } border inline-flex items-center transition-all duration-200 text-left ${completeOuterStyle} ${
          isRecentlyMelded
            ? 'animate-bot-meld-flash ring-2 ring-amber-400 z-10'
            : hintHighlight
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
            compact ? 'w-[17px] h-[19px]' : 'w-[19px] h-[22px]'
          } rounded-[3px] bg-white border border-slate-500/60 flex flex-col items-center justify-center shrink-0 ${
            isRedSuit ? 'text-red-600' : 'text-slate-950'
          }`}
        >
          <span className={`${compact ? 'text-[8.5px]' : 'text-[9.5px]'} font-extrabold leading-none`}>
            {meld.rank}
          </span>
          <span className={`${compact ? 'text-[6.5px]' : 'text-[7.5px]'} leading-none`}>
            {SUIT_SYMBOL[sampleSuit]}
          </span>
        </div>

        {/* Count + compact wild mini-bars (2 / J) at the end, or pure check */}
        <div className="flex items-center gap-1 leading-none">
          <span className={`${compact ? 'text-xs' : 'text-[13px]'} font-extrabold font-mono-num text-slate-950`}>
            {count}
          </span>
          {wildTokens.length > 0 ? (
            <span
              data-testid={`meld-wild-bars-${meld.rank}`}
              className="inline-flex items-center gap-[2px] shrink-0"
            >
              {wildTokens.map((tok, idx) => (
                <span
                  key={`${tok}_${idx}`}
                  data-wild-token={tok}
                  className={`inline-flex items-center justify-center font-black font-mono-num rounded-[3px] ${
                    compact ? 'w-[11px] h-[18px] text-[8.5px]' : 'w-[12px] h-[21px] text-[9.5px]'
                  } ${
                    tok === 'J'
                      ? 'bg-emerald-950/90 text-white border border-emerald-100/75'
                      : 'bg-emerald-950/75 text-emerald-100 border border-emerald-200/45'
                  }`}
                >
                  {tok}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-[9px] font-black text-yellow-950/80" aria-hidden="true">
              ✓
            </span>
          )}
          {isRecentlyMelded && (
            <span
              data-testid={`meld-recent-delta-${meld.rank}`}
              className="px-1 py-[1px] rounded bg-amber-400 text-slate-950 text-[8.5px] font-black font-mono-num leading-none shadow-xs"
            >
              +{recentDelta}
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

  // In-progress meld (< 7 cards): full-height 7-level progress bar tile with 2/J directly in the wild bars
  // Pure: strictly yellow | Impure: strictly green | 6-card meld (1 card away): horizontal card laid across vertical stack
  const outerStyle = isSixCardMeld
    ? hasWild
      ? 'bg-slate-900/95 border-emerald-300 text-emerald-50 shadow-sm ring-1 ring-emerald-300/70'
      : 'bg-slate-900/95 border-yellow-300 text-yellow-50 shadow-sm ring-1 ring-yellow-300/65'
    : hasWild
      ? 'bg-slate-900/92 border-emerald-500/70 text-emerald-50 shadow-xs'
      : 'bg-slate-900/92 border-yellow-400/75 text-yellow-50 shadow-xs';

  return (
    <button
      type="button"
      data-testid={`meld-tile-${meld.rank}`}
      data-six-cards={isSixCardMeld ? 'true' : 'false'}
      data-bonified={isBonified ? 'true' : 'false'}
      data-recent-meld={isRecentlyMelded ? 'true' : 'false'}
      onClick={() => onExtend?.(meld.id)}
      disabled={!onExtend}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`relative overflow-hidden ${
        compact ? 'h-[34px] rounded-lg pl-1 pr-1 py-0.5' : 'h-[40px] rounded-xl pl-1 pr-1.5 py-1'
      } border flex items-center transition-all duration-200 text-left ${outerStyle} ${
        isRecentlyMelded
          ? 'animate-bot-meld-flash ring-2 ring-amber-400 z-10'
          : hintHighlight
            ? 'ring-2 ring-sky-300 scale-[1.02] cursor-pointer'
            : canExtend
              ? 'ring-2 ring-white/95 active:scale-95 cursor-pointer'
              : onExtend
                ? 'cursor-pointer hover:brightness-110'
                : 'cursor-default'
      }`}
    >
      {/* 7-level full-height vertical progress bars sweeping across the box, with 2/J rendered in green inside impure wild bars */}
      <div
        className="absolute inset-0 grid grid-cols-7 pointer-events-none"
        aria-hidden="true"
      >
        {barSlots.map((slot, lvl) => {
          const isWildSlot = slot === '2' || slot === 'J';
          const filled = slot !== 'empty';
          return (
            <div
              key={lvl}
              data-testid={isWildSlot ? `meld-bar-wild-${meld.rank}-${lvl}` : undefined}
              data-wild-slot={isWildSlot ? slot : undefined}
              className={`h-full border-r last:border-r-0 flex items-end justify-center pb-[2px] transition-colors duration-200 ${
                slot === 'J'
                  ? 'bg-emerald-400/55 border-emerald-100/40'
                  : slot === '2'
                    ? 'bg-emerald-300/45 border-emerald-100/35'
                    : hasWild
                      ? filled
                        ? 'bg-emerald-300/28 border-emerald-200/20'
                        : 'bg-transparent border-white/5'
                      : filled
                        ? 'bg-yellow-200/38 border-yellow-100/20'
                        : 'bg-transparent border-white/5'
              }`}
            >
              {isWildSlot && (
                <span
                  className={`${
                    compact ? 'text-[8px]' : 'text-[9.5px]'
                  } font-black font-mono-num leading-none text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]`}
                >
                  {slot}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Main Content: Mini Card (sideways across stack at 6 cards) + Top-Right Card Count */}
      <div className="relative z-10 flex items-center justify-between gap-1 w-full h-full">
        {/* Card inside the box — at 6 cards, a crisp horizontal card laid visibly across the vertical backing card with upright rank on top & suit below */}
        <div
          className={`relative flex items-center justify-center shrink-0 ${
            isSixCardMeld
              ? compact
                ? 'w-[30px] h-[27px]'
                : 'w-[33px] h-[31px]'
              : compact
                ? 'w-[18px] h-[24px]'
                : 'w-[20px] h-[29px]'
          }`}
        >
          {isSixCardMeld && (
            <div
              aria-hidden="true"
              className={`absolute ${
                compact ? 'w-[16px] h-[27px] rounded-[3px]' : 'w-[18px] h-[31px] rounded-[3.5px]'
              } border ${
                hasWild
                  ? 'bg-emerald-50/45 border-emerald-200/75'
                  : 'bg-yellow-50/45 border-yellow-200/75'
              }`}
            />
          )}
          <div
            data-testid={isSixCardMeld ? `meld-sideways-${meld.rank}` : undefined}
            className={`relative z-10 ${
              isSixCardMeld
                ? compact
                  ? 'w-[30px] h-[18px] rounded-[3px]'
                  : 'w-[33px] h-[20px] rounded-[3.5px]'
                : compact
                  ? 'w-[18px] h-[24px] rounded-[3px]'
                  : 'w-[20px] h-[29px] rounded-[4px]'
            } border flex flex-col items-center justify-center shrink-0 shadow-sm transition-all ${
              isSixCardMeld
                ? hasWild
                  ? 'bg-[#ECFDF5] border-emerald-400 shadow-black/40'
                  : 'bg-[#FEFCE8] border-yellow-400 shadow-black/40'
                : hasWild
                  ? 'bg-[#ECFDF5] border-emerald-300/80'
                  : 'bg-[#FEFCE8] border-yellow-300/80'
            } ${isRedSuit ? 'text-red-600' : 'text-slate-950'}`}
          >
            <div
              className={`flex flex-col items-center justify-center leading-none ${
                isSixCardMeld ? '-rotate-90' : ''
              }`}
            >
              <span
                className={`${
                  isSixCardMeld
                    ? compact
                      ? 'text-[9px]'
                      : 'text-[10px]'
                    : compact
                      ? 'text-[9.5px]'
                      : 'text-[10.5px]'
                } font-extrabold leading-none`}
              >
                {meld.rank}
              </span>
              <span
                className={`${
                  isSixCardMeld
                    ? compact
                      ? 'text-[7.5px] mt-[1px]'
                      : 'text-[8.5px] mt-[1px]'
                    : compact
                      ? 'text-[7.5px]'
                      : 'text-[8.5px] mt-0.5'
                } leading-none`}
              >
                {SUIT_SYMBOL[sampleSuit]}
              </span>
            </div>
          </div>
        </div>

        {/* Count number cleanly tucked in upper-right (leaves lower bars wide open for 2 / J markers) */}
        <div
          className={`flex items-center gap-0.5 shrink-0 ${
            hasWild ? 'self-start pt-[1px]' : 'self-center'
          }`}
        >
          <span
            className={`${
              compact ? 'text-xs' : 'text-sm'
            } font-extrabold font-mono-num leading-none text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]`}
          >
            {count}
          </span>
          {isRecentlyMelded && (
            <span
              data-testid={`meld-recent-delta-${meld.rank}`}
              className="px-1 py-[1px] rounded bg-amber-400 text-slate-950 text-[8.5px] font-black font-mono-num leading-none shadow-xs"
            >
              +{recentDelta}
            </span>
          )}
          {canExtend && (
            <span className="w-3.5 h-3.5 rounded-full bg-white text-slate-950 text-[10px] font-black flex items-center justify-center leading-none shadow">
              +
            </span>
          )}
        </div>
      </div>
    </button>
  );
};
