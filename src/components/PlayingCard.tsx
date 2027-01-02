import React from 'react';
import { Card, Suit } from '../types/canasta';
import { isThreeCard, isWildCard } from '../engine/canastaRules';

import type { CardDealArc, HandCardSize } from '../utils/handDisplay';

interface PlayingCardProps {
  card: Card;
  selected?: boolean;
  justDrawn?: boolean;
  onClick?: () => void;
  onPointerDown?: (e: React.PointerEvent) => void;
  dataDropRank?: string;
  pairedBadge?: string;
  dropTargetActive?: boolean;
  isDragging?: boolean;
  touchDragEnabled?: boolean;
  touchDragMode?: 'all' | 'vertical' | 'none';
  size?: 'sm' | 'md' | 'lg';
  cardSizeMode?: HandCardSize;
  overlap?: boolean;
  overlapClassName?: string;
  dimmed?: boolean;
  coachSuggested?: boolean;
  dealDelayMs?: number;
  dealArc?: CardDealArc;
  dealVariant?: 'hand' | 'discard';
}

const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  joker: '★',
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  selected = false,
  justDrawn = false,
  onClick,
  onPointerDown,
  dataDropRank,
  pairedBadge,
  dropTargetActive = false,
  isDragging = false,
  touchDragEnabled = false,
  touchDragMode,
  size = 'lg',
  cardSizeMode = 'standard',
  overlap = false,
  overlapClassName,
  dimmed = false,
  coachSuggested = false,
  dealDelayMs,
  dealArc,
  dealVariant = 'hand',
}) => {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const wild = isWildCard(card);
  const three = isThreeCard(card);
  const isHandCompact = size === 'lg' && cardSizeMode === 'compact';
  const isDealingNow = dealDelayMs !== undefined && !selected && !isDragging;

  const suitChar = SUIT_SYMBOL[card.suit];
  const displayRank = card.rank === 'JOKER' ? 'JKR' : card.rank;

  const sizeClasses =
    size === 'sm'
      ? 'w-10 h-14 text-xs rounded-lg'
      : size === 'md'
        ? 'w-12 h-[68px] text-sm rounded-xl'
        : isHandCompact
          ? 'w-[48px] h-[68px] sm:w-[54px] sm:h-[78px] text-sm rounded-lg'
          : 'w-[58px] h-[86px] sm:w-[66px] sm:h-[96px] text-base rounded-xl';

  const colorText = wild
    ? card.rank === 'JOKER'
      ? 'text-amber-700'
      : 'text-sky-700'
    : three
      ? 'text-rose-700'
      : isRed
        ? 'text-red-600'
        : 'text-slate-950';

  const bgSurface = wild
    ? 'bg-amber-50/95'
    : three
      ? 'bg-rose-50/95'
      : 'bg-[#FCFBF7]';

  const borderStyle = dropTargetActive
    ? 'ring-2 ring-emerald-400 border-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.55)]'
    : selected
      ? 'ring-[3px] ring-amber-400 border-amber-500 shadow-[0_12px_24px_rgba(251,191,36,0.42)]'
      : justDrawn
        ? 'ring-2 ring-emerald-400 border-emerald-500 shadow-[0_8px_18px_rgba(16,185,129,0.35)]'
        : pairedBadge
          ? 'ring-2 ring-emerald-300/80 border-emerald-400 shadow-md'
          : coachSuggested
            ? 'ring-2 ring-sky-400/90 border-sky-400 shadow-[0_6px_16px_rgba(56,189,248,0.35)]'
            : 'border border-slate-300/95 shadow-md';

  const marginLeft = overlap
    ? overlapClassName ??
      (size === 'sm'
        ? '-ml-5'
        : isHandCompact
          ? '-ml-3 sm:-ml-3.5'
          : '-ml-4 sm:-ml-5')
    : '';

  const dealAnimClass = isDealingNow
    ? dealVariant === 'discard'
      ? 'animate-discard-deal-in'
      : 'animate-card-deal-in'
    : '';

  const dealStyle: React.CSSProperties | undefined = isDealingNow
    ? ({
        animationDelay: `${dealDelayMs}ms`,
        ...(dealArc
          ? {
              '--deal-from-x': `${dealArc.fromX}px`,
              '--deal-from-y': `${dealArc.fromY}px`,
              '--deal-rot': `${dealArc.fromRot}deg`,
            }
          : {}),
      } as React.CSSProperties)
    : undefined;

  const effectiveTouchMode = touchDragMode ?? (touchDragEnabled ? 'all' : 'none');
  const touchActionClass =
    effectiveTouchMode === 'all'
      ? 'touch-none'
      : effectiveTouchMode === 'vertical'
        ? 'touch-pan-x'
        : '';

  const sharedClassName = `relative shrink-0 select-none transition-transform duration-150 ease-out ${sizeClasses} ${bgSurface} ${borderStyle} ${marginLeft} ${dealAnimClass} ${touchActionClass} ${
    isDragging
      ? 'opacity-30 scale-95'
      : dropTargetActive
        ? '-translate-y-2 z-20'
        : selected
          ? '-translate-y-4 z-20'
          : justDrawn
            ? '-translate-y-2.5 z-10'
            : onClick
              ? 'hover:-translate-y-1'
              : ''
  } ${dimmed ? 'opacity-60' : 'opacity-100'} ${
    onClick || onPointerDown
      ? effectiveTouchMode !== 'none'
        ? 'cursor-grab active:cursor-grabbing'
        : 'cursor-pointer active:scale-95'
      : 'cursor-default'
  }`;

  const cornerRankClass =
    size !== 'lg'
      ? card.rank === 'JOKER'
        ? 'text-[9px] tracking-tighter font-extrabold'
        : 'text-[14px] font-black tracking-tight'
      : isHandCompact
        ? card.rank === 'JOKER'
          ? 'text-[9.5px] tracking-tighter font-black'
          : card.rank === '10'
            ? 'text-[14px] sm:text-[16px] tracking-tighter font-black'
            : 'text-[16px] sm:text-[18px] tracking-tight font-black'
        : card.rank === 'JOKER'
          ? 'text-[11px] tracking-tighter font-black'
          : card.rank === '10'
            ? 'text-[17px] sm:text-[19px] tracking-tighter font-black'
            : 'text-[19px] sm:text-[21px] tracking-tight font-black';

  const cornerSuitClass =
    size !== 'lg'
      ? 'text-[12px] -mt-0.5'
      : isHandCompact
        ? 'text-[12px] sm:text-[14px] -mt-0.5'
        : 'text-[15px] sm:text-[17px] -mt-0.5';

  const centerPipClass =
    size !== 'lg'
      ? 'text-lg opacity-85 mt-2'
      : isHandCompact
        ? 'text-[19px] sm:text-[22px] opacity-85 mt-3 ml-2'
        : 'text-2xl sm:text-[26px] opacity-85 mt-4 ml-2.5';

  const cardInner = (
    <>
      {/* Top-left Jumbo corner index — crystal clear on iPhone even when fanned */}
      <div
        className={`absolute ${
          isHandCompact ? 'top-1 left-1' : 'top-1 left-1.5'
        } flex flex-col items-center leading-none ${colorText}`}
      >
        <span className={cornerRankClass}>{displayRank}</span>
        <span className={cornerSuitClass}>{suitChar}</span>
      </div>

      {/* Just-drawn indicator badge */}
      {justDrawn && !selected && !pairedBadge && (
        <span className="absolute -top-2 right-1 px-1 py-[1px] rounded bg-emerald-400 text-slate-950 text-[8px] font-extrabold leading-none shadow-sm">
          NEW
        </span>
      )}

      {/* Wild paired-beside-rank badge */}
      {pairedBadge && (
        <span className="absolute -top-2 right-0.5 px-1 py-[1px] rounded bg-emerald-400 text-slate-950 text-[8px] font-extrabold leading-none shadow-sm font-mono-num">
          {pairedBadge}
        </span>
      )}

      {/* Center watermark suit or tag (offset slightly bottom-right so it never crowds Jumbo corner index) */}
      <div className={`flex h-full w-full items-center justify-center ${colorText}`}>
        {card.rank === 'JOKER' ? (
          <span className={centerPipClass} aria-hidden="true">🃏</span>
        ) : (
          <span className={centerPipClass} aria-hidden="true">
            {suitChar}
          </span>
        )}
      </div>

      {/* Subtle corner badge for Wild or -100 Three */}
      {wild && (
        <span
          className={`absolute bottom-1 right-1 font-extrabold uppercase tracking-tight text-amber-700 ${
            isHandCompact ? 'text-[8px]' : 'text-[9px]'
          }`}
        >
          {card.rank === 'JOKER' ? 'J' : '2'}
        </span>
      )}
      {three && (
        <span
          className={`absolute bottom-1 right-1 font-extrabold font-mono-num text-rose-700 ${
            isHandCompact ? 'text-[8px]' : 'text-[9px]'
          }`}
        >
          -100
        </span>
      )}
    </>
  );

  if (!onClick && !onPointerDown) {
    return (
      <div
        aria-label={`${card.rank} ${card.suit}`}
        data-hand-drop-rank={dataDropRank}
        data-dealing={isDealingNow ? 'true' : undefined}
        style={dealStyle}
        className={sharedClassName}
      >
        {cardInner}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={onPointerDown}
      data-hand-drop-rank={dataDropRank}
      data-dealing={isDealingNow ? 'true' : undefined}
      style={dealStyle}
      aria-pressed={selected}
      aria-label={`${card.rank} ${card.suit}`}
      className={sharedClassName}
    >
      {cardInner}
    </button>
  );
};
