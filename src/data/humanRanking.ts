import {
  HumanLeagueId,
  HumanStandingsStore,
  HumanVsAiTierRow,
  computeHumanVsAiComparison,
  loadHumanStandingsStore,
} from './botLeague';

export type HumanStarLevel = 1 | 2 | 3 | 4 | 5;

export interface HumanStarRank {
  humanName: string;
  stars: HumanStarLevel;
  ratingPoints: number;
  tierLabelEn: string;
  tierLabelFr: string;
  progressPercent: number;
  pointsToNextStar: number;
  nextStarThreshold: number | null;
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  winRate: number;
}

export const BASE_RATING_POINTS = 1000;
export const MIN_RATING_POINTS = 600;
export const MAX_RATING_POINTS = 2200;

interface LeagueRatingWeights {
  winGain: number;
  lossDrop: number;
}

export const LEAGUE_RATING_WEIGHTS: Record<HumanLeagueId, LeagueRatingWeights> = {
  beginner: { winGain: 35, lossDrop: 45 },
  intermediate: { winGain: 55, lossDrop: 40 },
  mixed: { winGain: 60, lossDrop: 40 },
  multiplayer: { winGain: 65, lossDrop: 40 },
  expert: { winGain: 75, lossDrop: 35 },
  guru: { winGain: 95, lossDrop: 30 },
};

interface StarBand {
  stars: HumanStarLevel;
  minPoints: number;
  nextPoints: number | null;
  barFloor: number;
  labelEn: string;
  labelFr: string;
}

export const STAR_RANK_BANDS: readonly StarBand[] = [
  {
    stars: 1,
    minPoints: MIN_RATING_POINTS,
    nextPoints: 1050,
    barFloor: 850,
    labelEn: 'Rookie',
    labelFr: 'Recrue',
  },
  {
    stars: 2,
    minPoints: 1050,
    nextPoints: 1200,
    barFloor: 1050,
    labelEn: 'Club Player',
    labelFr: 'Joueur de Club',
  },
  {
    stars: 3,
    minPoints: 1200,
    nextPoints: 1400,
    barFloor: 1200,
    labelEn: 'Strategist',
    labelFr: 'Stratège',
  },
  {
    stars: 4,
    minPoints: 1400,
    nextPoints: 1650,
    barFloor: 1400,
    labelEn: 'Canasta Master',
    labelFr: 'Maître Canasta',
  },
  {
    stars: 5,
    minPoints: 1650,
    nextPoints: null,
    barFloor: 1650,
    labelEn: 'Grand Champion',
    labelFr: 'Grand Champion',
  },
];

export function resolveStarBandForPoints(ratingPoints: number): StarBand {
  for (let i = STAR_RANK_BANDS.length - 1; i >= 0; i--) {
    if (ratingPoints >= STAR_RANK_BANDS[i].minPoints) {
      return STAR_RANK_BANDS[i];
    }
  }
  return STAR_RANK_BANDS[0];
}

export function computeHumanStarRankFromTiers(
  humanName: string,
  tiers: readonly HumanVsAiTierRow[]
): HumanStarRank {
  let rating = BASE_RATING_POINTS;
  let matchesPlayed = 0;
  let matchesWon = 0;
  let matchesLost = 0;
  let roundsPlayed = 0;
  let roundsWon = 0;

  for (const row of tiers) {
    const leagueId = row.leagueId;
    if (leagueId === 'overall') continue;
    const weights = LEAGUE_RATING_WEIGHTS[leagueId];
    if (!weights) continue;

    const won = Math.max(0, row.matchesWon);
    const lost = Math.max(0, row.matchesLost);
    matchesPlayed += Math.max(0, row.matchesPlayed);
    matchesWon += won;
    matchesLost += lost;
    roundsPlayed += Math.max(0, row.roundsPlayed);
    roundsWon += Math.max(0, row.roundsWon);

    rating += won * weights.winGain - lost * weights.lossDrop;
  }

  // Modest round-dominance adjustment once a player has at least 2 matches logged
  if (matchesPlayed >= 2 && roundsPlayed >= 4) {
    const roundWinRate = (roundsWon / roundsPlayed) * 100;
    const roundBonus = Math.round(Math.max(-40, Math.min(40, (roundWinRate - 50) * 1.2)));
    rating += roundBonus;
  }

  const ratingPoints = Math.max(MIN_RATING_POINTS, Math.min(MAX_RATING_POINTS, Math.round(rating)));
  const band = resolveStarBandForPoints(ratingPoints);

  let progressPercent = 100;
  let pointsToNextStar = 0;
  if (band.nextPoints !== null) {
    const span = Math.max(1, band.nextPoints - band.barFloor);
    const rawPct = ((ratingPoints - band.barFloor) / span) * 100;
    progressPercent = Math.max(0, Math.min(99, Math.round(rawPct)));
    pointsToNextStar = Math.max(1, band.nextPoints - ratingPoints);
  }

  const winRate = matchesPlayed > 0 ? Math.round((matchesWon / matchesPlayed) * 100) : 0;

  return {
    humanName: humanName.trim() || 'Player',
    stars: band.stars,
    ratingPoints,
    tierLabelEn: band.labelEn,
    tierLabelFr: band.labelFr,
    progressPercent,
    pointsToNextStar,
    nextStarThreshold: band.nextPoints,
    matchesPlayed,
    matchesWon,
    matchesLost,
    winRate,
  };
}

export function computeHumanStarRank(
  store: HumanStandingsStore,
  humanName: string
): HumanStarRank {
  const comparison = computeHumanVsAiComparison(store, humanName);
  return computeHumanStarRankFromTiers(humanName, comparison.tiers);
}

export function getHumanStarRank(humanName: string): HumanStarRank {
  return computeHumanStarRank(loadHumanStandingsStore(), humanName);
}

export function formatStarRankTooltip(rank: HumanStarRank, lang: 'en' | 'fr'): string {
  const fr = lang === 'fr';
  const title = fr ? rank.tierLabelFr : rank.tierLabelEn;
  const record =
    rank.matchesPlayed > 0
      ? fr
        ? `${rank.matchesWon}V–${rank.matchesLost}D (${rank.winRate}%)`
        : `${rank.matchesWon}W–${rank.matchesLost}L (${rank.winRate}%)`
      : fr
        ? '0 partie jouée'
        : '0 matches played';
  const nextPart =
    rank.nextStarThreshold !== null
      ? fr
        ? ` · +${rank.pointsToNextStar} pts pour ${rank.stars + 1}★`
        : ` · +${rank.pointsToNextStar} pts to ${rank.stars + 1}★`
      : fr
        ? ' · Niveau max'
        : ' · Max rank';
  return `${rank.stars}/5★ ${title} · ${rank.ratingPoints} RP · ${record}${nextPart}`;
}
