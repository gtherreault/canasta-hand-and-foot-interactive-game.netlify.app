import React from 'react';
import { Star } from 'lucide-react';
import { HumanStarRank, formatStarRankTooltip } from '../data/humanRanking';
import { Language } from '../types/canasta';

interface HumanStarRankBadgeProps {
  rank: HumanStarRank;
  lang: Language;
  size?: 'xs' | 'sm' | 'md';
  surface?: 'dark' | 'light';
  showLabel?: boolean;
  className?: string;
}

const STAR_INDEXES = [1, 2, 3, 4, 5] as const;

export const HumanStarRankBadge: React.FC<HumanStarRankBadgeProps> = ({
  rank,
  lang,
  size = 'xs',
  surface = 'dark',
  showLabel = false,
  className = '',
}) => {
  const fr = lang === 'fr';
  const tierLabel = fr ? rank.tierLabelFr : rank.tierLabelEn;
  const tooltip = formatStarRankTooltip(rank, fr ? 'fr' : 'en');

  if (size === 'md') {
    const recordText =
      rank.matchesPlayed > 0
        ? fr
          ? `${rank.matchesWon}V–${rank.matchesLost}D (${rank.winRate}%)`
          : `${rank.matchesWon}W–${rank.matchesLost}L (${rank.winRate}%)`
        : fr
          ? 'Aucune partie terminée'
          : 'No completed matches yet';

    return (
      <div
        data-testid="human-star-rank-card"
        className={`rounded-2xl bg-gradient-to-br from-amber-950/45 via-slate-950/85 to-slate-950/90 border border-amber-400/35 p-3.5 space-y-2.5 ${className}`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300/90">
              {fr ? 'Niveau de Classement Humain' : 'Human Skill Ranking'}
            </div>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <span className="text-sm sm:text-base font-extrabold text-white truncate">
                {rank.humanName}
              </span>
              <span className="text-xs font-extrabold text-amber-200 px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35">
                {tierLabel}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-0.5 shrink-0">
            <div
              className="flex items-center gap-0.5"
              aria-label={tooltip}
              title={tooltip}
            >
              {STAR_INDEXES.map((n) => {
                const filled = n <= rank.stars;
                return (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${
                      filled
                        ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_4px_rgba(251,191,36,0.45)]'
                        : 'text-slate-600'
                    }`}
                    aria-hidden="true"
                  />
                );
              })}
            </div>
            <div className="text-[11px] font-mono-num font-bold text-slate-300">
              {rank.ratingPoints.toLocaleString()} RP · {recordText}
            </div>
          </div>
        </div>

        {/* Progress Bar Toward Next Star */}
        <div className="space-y-1">
          <div className="h-1.5 rounded-full bg-slate-800/90 overflow-hidden border border-white/5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-300 to-yellow-200 transition-all duration-300"
              style={{ width: `${rank.progressPercent}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-400 font-semibold">
            <span>
              {fr
                ? 'Monte avec les victoires · descend avec les défaites'
                : 'Rises with wins · drops with losses'}
            </span>
            <span className="text-amber-200/95 font-mono-num shrink-0">
              {rank.nextStarThreshold !== null
                ? fr
                  ? `+${rank.pointsToNextStar} RP pour ${rank.stars + 1}★`
                  : `+${rank.pointsToNextStar} RP to ${rank.stars + 1}★`
                : fr
                  ? 'Rang 5★ atteint !'
                  : 'Top 5★ rank achieved!'}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const iconSize = size === 'sm' ? 'w-3 h-3' : 'w-2.5 h-2.5';
  const filledClass =
    surface === 'light'
      ? 'text-amber-600 fill-amber-500'
      : 'text-amber-400 fill-amber-400';
  const emptyClass = surface === 'light' ? 'text-slate-400/75' : 'text-slate-500/75';
  const labelClass =
    surface === 'light'
      ? 'text-[9px] font-extrabold text-amber-900'
      : 'text-[10px] font-bold text-amber-200/95';

  return (
    <span
      data-testid="human-star-rank-badge"
      data-stars={rank.stars}
      title={tooltip}
      aria-label={tooltip}
      className={`inline-flex items-center gap-1 shrink-0 ${className}`}
    >
      <span className="inline-flex items-center gap-[1px]">
        {STAR_INDEXES.map((n) => (
          <Star
            key={n}
            className={`${iconSize} ${n <= rank.stars ? filledClass : emptyClass}`}
            aria-hidden="true"
          />
        ))}
      </span>
      {showLabel && <span className={labelClass}>{tierLabel}</span>}
    </span>
  );
};
