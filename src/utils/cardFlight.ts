import { Card, Meld, TeamId } from '../types/canasta';
import { isImpureCanasta, isPureCanasta } from '../engine/canastaRules';

export type CardFlightKind = 'draw' | 'meld' | 'discard';

export interface ViewportPoint {
  x: number;
  y: number;
}

export interface CardFlightSpec {
  id: string;
  kind: CardFlightKind;
  faceDown: boolean;
  card?: Card;
  extraCount?: number;
  fromX: number;
  fromY: number;
  dx: number;
  dy: number;
  midX: number;
  midY: number;
  startRotateDeg: number;
  endRotateDeg: number;
  delayMs: number;
  durationMs: number;
}

export const MAX_SIMULTANEOUS_FLIGHT_CARDS = 3;

export const FLIGHT_TIMING_MS: Record<
  CardFlightKind,
  { durationMs: number; staggerMs: number; arcLiftPx: number }
> = {
  draw: { durationMs: 270, staggerMs: 55, arcLiftPx: 26 },
  meld: { durationMs: 280, staggerMs: 36, arcLiftPx: 22 },
  discard: { durationMs: 250, staggerMs: 0, arcLiftPx: 28 },
};

/**
 * Computes snappy, non-blocking card flight trajectories from a source viewport point
 * to a destination viewport point, capping visible cards to 3 with an optional +N badge.
 */
export function computeCardFlightSpecs(params: {
  batchId: string;
  kind: CardFlightKind;
  from: ViewportPoint;
  to: ViewportPoint;
  cards?: readonly Card[];
  count?: number;
  faceDown?: boolean;
}): CardFlightSpec[] {
  const { batchId, kind, from, to, cards = [], faceDown = kind === 'draw' } = params;
  const totalCount = Math.max(1, params.count ?? (cards.length || 1));
  const visibleCount = Math.min(MAX_SIMULTANEOUS_FLIGHT_CARDS, totalCount);
  const extraCount = totalCount > visibleCount ? totalCount - visibleCount : 0;
  const { durationMs, staggerMs, arcLiftPx } = FLIGHT_TIMING_MS[kind];

  const specs: CardFlightSpec[] = [];
  for (let idx = 0; idx < visibleCount; idx++) {
    const centerOffset = idx - (visibleCount - 1) / 2;
    const startSpreadX = kind === 'meld' ? centerOffset * 12 : centerOffset * 4;
    const endSpreadX = kind === 'draw' ? centerOffset * 16 : centerOffset * 6;
    const endSpreadY = kind === 'draw' ? Math.abs(centerOffset) * 3 : 0;

    const fromX = Math.round(from.x + startSpreadX);
    const fromY = Math.round(from.y);
    const toX = Math.round(to.x + endSpreadX);
    const toY = Math.round(to.y + endSpreadY);
    const dx = toX - fromX;
    const dy = toY - fromY;

    const midX = Math.round(dx * 0.5);
    const midY = Math.round(dy * 0.5 - arcLiftPx);

    const startRotateDeg =
      kind === 'discard'
        ? -7
        : kind === 'draw'
          ? 8 + centerOffset * 4
          : centerOffset * 6;
    const endRotateDeg =
      kind === 'discard'
        ? 4
        : kind === 'draw'
          ? centerOffset * 5
          : centerOffset * 2;

    specs.push({
      id: `${batchId}_${idx}`,
      kind,
      faceDown,
      card: faceDown ? undefined : cards[idx],
      extraCount: idx === visibleCount - 1 && extraCount > 0 ? extraCount : undefined,
      fromX,
      fromY,
      dx,
      dy,
      midX,
      midY,
      startRotateDeg,
      endRotateDeg,
      delayMs: idx * staggerMs,
      durationMs,
    });
  }

  return specs;
}

/**
 * Computes the total cleanup timeout (ms) after which all cards in a flight batch have finished.
 */
export function computeFlightBatchCleanupMs(specs: readonly CardFlightSpec[]): number {
  if (specs.length === 0) return 0;
  let maxEnd = 0;
  for (const s of specs) {
    const end = s.delayMs + s.durationMs;
    if (end > maxEnd) maxEnd = end;
  }
  return maxEnd + 70;
}

export type CanastaShimmerType = 'pure' | 'impure';

/**
 * Detects melds that just transitioned into completed Canastas (>= 7 cards) between two game snapshots.
 */
export function detectNewlyCompletedCanastas(
  prevTeamMelds: Record<TeamId, readonly Meld[]> | null,
  nextTeamMelds: Record<TeamId, readonly Meld[]>
): Record<string, CanastaShimmerType> {
  if (!prevTeamMelds) return {};

  const prevCountById = new Map<string, number>();
  for (const teamId of ['team1', 'team2'] as const) {
    for (const m of prevTeamMelds[teamId] ?? []) {
      prevCountById.set(m.id, m.cards.length);
    }
  }

  const newlyCompleted: Record<string, CanastaShimmerType> = {};
  for (const teamId of ['team1', 'team2'] as const) {
    for (const m of nextTeamMelds[teamId] ?? []) {
      const prevLen = prevCountById.get(m.id) ?? 0;
      if (prevLen < 7 && m.cards.length >= 7) {
        if (isPureCanasta(m)) {
          newlyCompleted[m.id] = 'pure';
        } else if (isImpureCanasta(m)) {
          newlyCompleted[m.id] = 'impure';
        }
      }
    }
  }

  return newlyCompleted;
}
