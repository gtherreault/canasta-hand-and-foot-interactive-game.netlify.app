import { RoundRecord, TeamId } from '../types/canasta';

export interface RoundBannerScoreSummary {
  youLabel: string;
  oppLabel: string;
  youRoundDelta: number;
  oppRoundDelta: number;
  youTotal: number;
  oppTotal: number;
  roundWinner: 'you' | 'opp' | 'tie';
}

export const ROUND_BANNER_BASE_DELAY_MS = 70;
export const ROUND_BANNER_STEP_DELAY_MS = 55;
export const ROUND_BANNER_MAX_STAGGER_INDEX = 8;

/**
 * Formats a signed round delta cleanly (e.g. "+1,420", "-150", "0").
 */
export function formatSignedRoundPoints(points: number): string {
  const safe = Number.isFinite(points) ? Math.trunc(points) : 0;
  if (safe === 0) return '0';
  const formatted = Math.abs(safe).toLocaleString('en-US');
  return safe > 0 ? `+${formatted}` : `-${formatted}`;
}

/**
 * Computes the perspective-aligned round score summary shown inside the animated
 * round-over score banner for both single-player and multiplayer (team1 or team2).
 */
export function buildRoundBannerScores(params: {
  roundRecord: RoundRecord;
  teamScores: { team1: number; team2: number };
  myTeamId?: TeamId;
  youLabel: string;
  oppLabel: string;
}): RoundBannerScoreSummary {
  const { roundRecord, teamScores, myTeamId = 'team1', youLabel, oppLabel } = params;
  const oppTeamId: TeamId = myTeamId === 'team1' ? 'team2' : 'team1';

  const youRoundDelta =
    myTeamId === 'team1' ? roundRecord.team1.roundTotal : roundRecord.team2.roundTotal;
  const oppRoundDelta =
    myTeamId === 'team1' ? roundRecord.team2.roundTotal : roundRecord.team1.roundTotal;
  const youTotal = teamScores[myTeamId];
  const oppTotal = teamScores[oppTeamId];

  const roundWinner: 'you' | 'opp' | 'tie' =
    youRoundDelta > oppRoundDelta ? 'you' : oppRoundDelta > youRoundDelta ? 'opp' : 'tie';

  return {
    youLabel,
    oppLabel,
    youRoundDelta,
    oppRoundDelta,
    youTotal,
    oppTotal,
    roundWinner,
  };
}

/**
 * Computes a bounded CSS animation-delay (ms) for staggered items inside the round score banner.
 */
export function computeBannerItemDelayMs(
  index: number,
  baseMs: number = ROUND_BANNER_BASE_DELAY_MS,
  stepMs: number = ROUND_BANNER_STEP_DELAY_MS
): number {
  const clamped = Math.max(0, Math.min(Math.trunc(index), ROUND_BANNER_MAX_STAGGER_INDEX));
  return Math.max(0, baseMs) + clamped * Math.max(0, stepMs);
}
