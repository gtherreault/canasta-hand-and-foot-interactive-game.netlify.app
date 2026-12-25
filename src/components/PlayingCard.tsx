import React from 'react';
import { Card, Suit } from '../types/canasta';
import { isThreeCard, isWildCard } from '../engine/canastaRules';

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
  size?: 'sm' | 'md' | 'lg';
  overlap?: boolean;
  dimmed?: boolean;
  coachSuggested?: boolean;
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
  size = 'lg',
  overlap = false,
  dimmed = false,
  coachSuggested = false,
}) => {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const wild = isWildCard(card);
  const three = isThreeCard(card);

  const suitChar = SUIT_SYMBOL[card.suit];
  const displayRank = card.rank === 'JOKER' ? 'JKR' : card.rank;

  const sizeClasses =
    size === 'sm'
      ? 'w-10 h-14 text-xs rounded-lg'
      : size === 'md'
        ? 'w-12 h-[68px] text-sm rounded-xl'
        : 'w-[54px] h-[80px] sm:w-[62px] sm:h-[90px] text-base rounded-xl';

  const colorText = wild
    ? card.rank === 'JOKER'
      ? 'text-amber-700'
      : 'text-sky-700'
    : three
      ? 'text-rose-700'
      : isRed
        ? 'text-red-600'
        : 'text-slate-900';

  const bgSurface = wild
    ? 'bg-amber-50/95'
    : three
      ? 'bg-rose-50/95'
      : 'bg-[#FCFBF7]';

  const borderStyle = dropTargetActive
    ? 'ring-2 ring-emerald-400 border-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.55)]'
    : selected
      ? 'ring-2 ring-amber-400 border-amber-500 shadow-[0_10px_22px_rgba(251,191,36,0.35)]'
      : justDrawn
        ? 'ring-2 ring-emerald-400 border-emerald-500 shadow-[0_8px_18px_rgba(16,185,129,0.35)]'
        : pairedBadge
          ? 'ring-2 ring-emerald-300/80 border-emerald-400 shadow-md'
          : coachSuggested
            ? 'ring-2 ring-sky-400/90 border-sky-400 shadow-[0_6px_16px_rgba(56,189,248,0.35)]'
            : 'border border-slate-300/90 shadow-md';

  const marginLeft = overlap ? (size === 'sm' ? '-ml-5' : '-ml-5 sm:-ml-6') : '';

  const sharedClassName = `relative shrink-0 select-none transition-transform duration-150 ease-out ${sizeClasses} ${bgSurface} ${borderStyle} ${marginLeft} ${
    touchDragEnabled ? 'touch-none' : ''
  } ${
    isDragging
      ? 'opacity-30 scale-95'
      : dropTargetActive
        ? '-translate-y-2 z-20'
        : selected
          ? '-translate-y-3.5 z-20'
          : justDrawn
            ? '-translate-y-2.5 z-10'
            : onClick
              ? 'hover:-translate-y-1'
              : ''
  } ${dimmed ? 'opacity-60' : 'opacity-100'} ${
    onClick || onPointerDown
      ? touchDragEnabled
        ? 'cursor-grab active:cursor-grabbing'
        : 'cursor-pointer active:scale-95'
      : 'cursor-default'
  }`;

  const cardInner = (
    <>
      {/* Top-left corner index — always visible even when fanned */}
      <div className={`absolute top-1 left-1.5 flex flex-col items-center leading-none font-bold ${colorText}`}>
        <span className={card.rank === 'JOKER' ? 'text-[10px] tracking-tighter' : 'text-[15px] sm:text-[17px]'}>
          {displayRank}
        </span>
        <span className="text-[12px] sm:text-[13px] -mt-0.5">{suitChar}</span>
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

      {/* Center watermark suit or tag */}
      <div className={`flex h-full w-full items-center justify-center ${colorText}`}>
        {card.rank === 'JOKER' ? (
          <span className="text-xl sm:text-2xl mt-2" aria-hidden="true">🃏</span>
        ) : (
          <span className="text-xl sm:text-2xl opacity-85 mt-2" aria-hidden="true">
            {suitChar}
          </span>
        )}
      </div>

      {/* Subtle corner badge for Wild or -100 Three */}
      {wild && (
        <span className="absolute bottom-1 right-1 text-[9px] font-extrabold uppercase tracking-tight text-amber-700">
          {card.rank === 'JOKER' ? 'J' : '2'}
        </span>
      )}
      {three && (
        <span className="absolute bottom-1 right-1 text-[9px] font-extrabold font-mono-num text-rose-700">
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
      aria-pressed={selected}
      aria-label={`${card.rank} ${card.suit}`}
      className={sharedClassName}
    >
      {cardInner}
    </button>
  );
};
