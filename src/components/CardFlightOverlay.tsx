import React from 'react';
import type { Suit } from '../types/canasta';
import type { CardFlightSpec } from '../utils/cardFlight';

interface CardFlightOverlayProps {
  flights: readonly CardFlightSpec[];
  cardBackSurfaceClass: string;
  cardBackBorderClass: string;
  cardBackPatternColor: string;
}

const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  joker: '🃏',
};

export const CardFlightOverlay: React.FC<CardFlightOverlayProps> = ({
  flights,
  cardBackSurfaceClass,
  cardBackBorderClass,
  cardBackPatternColor,
}) => {
  if (flights.length === 0) return null;

  return (
    <div
      data-testid="card-flight-overlay"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[75] overflow-hidden"
    >
      {flights.map((f) => {
        const card = f.card;
        const isJoker = card?.rank === 'JOKER';
        const isRed = card?.suit === 'hearts' || card?.suit === 'diamonds';
        const flightStyle = {
          left: `${f.fromX}px`,
          top: `${f.fromY}px`,
          animationDelay: `${f.delayMs}ms`,
          animationDuration: `${f.durationMs}ms`,
          '--cf-dx': `${f.dx}px`,
          '--cf-dy': `${f.dy}px`,
          '--cf-mid-x': `${f.midX}px`,
          '--cf-mid-y': `${f.midY}px`,
          '--cf-rot-start': `${f.startRotateDeg}deg`,
          '--cf-rot-end': `${f.endRotateDeg}deg`,
        } as React.CSSProperties;

        return (
          <div
            key={f.id}
            data-testid={`card-flight-item-${f.kind}`}
            style={flightStyle}
            className="animate-card-flight-arc fixed -ml-[19px] -mt-[26px] w-[38px] h-[52px]"
          >
            {f.faceDown || !card ? (
              <div
                style={{
                  backgroundImage: `repeating-linear-gradient(45deg, ${cardBackPatternColor} 0px, ${cardBackPatternColor} 2px, transparent 2px, transparent 6px)`,
                }}
                className={`w-full h-full rounded-md border-2 shadow-[0_8px_18px_rgba(0,0,0,0.45)] flex items-center justify-center ${cardBackSurfaceClass} ${cardBackBorderClass}`}
              >
                <div className="w-[24px] h-[36px] rounded-[3px] border border-white/30 bg-white/10" />
              </div>
            ) : (
              <div
                className={`relative w-full h-full rounded-md border border-slate-300 bg-[#FCFBF7] shadow-[0_8px_18px_rgba(0,0,0,0.42)] flex flex-col items-center justify-center select-none ${
                  isJoker
                    ? 'text-purple-700'
                    : isRed
                      ? 'text-red-600'
                      : 'text-slate-950'
                }`}
              >
                <span className="text-[13px] font-black leading-none font-mono-num">
                  {isJoker ? 'JKR' : card.rank}
                </span>
                <span className="text-[13px] leading-none mt-0.5">
                  {SUIT_SYMBOL[card.suit]}
                </span>
                {f.extraCount && f.extraCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 px-1 py-[1px] rounded-full bg-amber-400 border border-slate-950 text-[9px] font-black font-mono-num text-slate-950 leading-none shadow">
                    +{f.extraCount}
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
