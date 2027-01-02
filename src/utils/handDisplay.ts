import { Card, Rank } from '../types/canasta';

export type HandCardSize = 'compact' | 'standard';
export type HandLayoutMode = 'fan' | 'twoRow';

export const STORAGE_HAND_CARD_SIZE_KEY = 'canasta_hand_card_size_v1';
export const STORAGE_HAND_LAYOUT_MODE_KEY = 'canasta_hand_layout_mode_v1';
export const DOUBLE_TAP_WINDOW_MS = 360;

export function loadHandCardSize(): HandCardSize {
  try {
    if (typeof localStorage === 'undefined') return 'standard';
    const raw = localStorage.getItem(STORAGE_HAND_CARD_SIZE_KEY);
    return raw === 'compact' ? 'compact' : 'standard';
  } catch {
    return 'standard';
  }
}

export function saveHandCardSize(size: HandCardSize): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_HAND_CARD_SIZE_KEY, size);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Toggles between the 2 hand card sizes:
 * standard (A) <-> compact (A-).
 */
export function cycleHandCardSize(current: HandCardSize): HandCardSize {
  return current === 'compact' ? 'standard' : 'compact';
}

export function getHandCardSizeBadge(size: HandCardSize): 'A-' | 'A' {
  return size === 'compact' ? 'A-' : 'A';
}

export function loadHandLayoutMode(): HandLayoutMode {
  try {
    if (typeof localStorage === 'undefined') return 'fan';
    return localStorage.getItem(STORAGE_HAND_LAYOUT_MODE_KEY) === 'twoRow' ? 'twoRow' : 'fan';
  } catch {
    return 'fan';
  }
}

export function saveHandLayoutMode(mode: HandLayoutMode): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_HAND_LAYOUT_MODE_KEY, mode);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Splits a sorted hand into two balanced rows for phone-friendly 2-row viewing.
 * Keeps hands of 5 or fewer cards on a single row, and avoids splitting matching ranks
 * across rows when a clean rank boundary exists within 1 card of the midpoint.
 */
export function splitHandIntoTwoRows<T extends { rank: Rank }>(cards: readonly T[]): [T[], T[]] {
  if (cards.length <= 5) {
    return [[...cards], []];
  }

  let cut = Math.ceil(cards.length / 2);

  // If the midpoint slices through a rank group, nudge by +/- 1 card to keep same ranks together
  if (cut > 0 && cut < cards.length && cards[cut - 1].rank === cards[cut].rank) {
    const leftCut = cut - 1;
    const rightCut = cut + 1;
    const leftIsBoundary =
      leftCut >= 2 && cards[leftCut - 1].rank !== cards[leftCut].rank;
    const rightIsBoundary =
      rightCut <= cards.length - 2 && cards[rightCut - 1].rank !== cards[rightCut].rank;

    if (leftIsBoundary && rightIsBoundary) {
      cut = rightCut;
    } else if (rightIsBoundary) {
      cut = rightCut;
    } else if (leftIsBoundary) {
      cut = leftCut;
    }
  }

  return [cards.slice(0, cut), cards.slice(cut)];
}

/**
 * Computes responsive horizontal card spacing (Tailwind margin-left utility)
 * so hand cards maximize readable corner strips and fit cleanly inside iPhone 390px viewports.
 */
export function getHandCardOverlapClass(
  sizeMode: HandCardSize,
  layoutMode: HandLayoutMode,
  rowCardCount: number
): string {
  if (layoutMode === 'fan') {
    return sizeMode === 'compact' ? '-ml-3 sm:-ml-3.5' : '-ml-4 sm:-ml-5';
  }

  // Two-row layout: adapt spacing to row density so 11-16 card hands fit with zero horizontal scroll on iPhone
  if (sizeMode === 'compact') {
    if (rowCardCount <= 5) return 'ml-1 sm:ml-1.5';
    if (rowCardCount <= 7) return '-ml-0.5 sm:ml-0.5';
    if (rowCardCount <= 9) return '-ml-2.5 sm:-ml-1';
    return '-ml-3.5 sm:-ml-2';
  }
  if (rowCardCount <= 5) return 'ml-0.5 sm:ml-1.5';
  if (rowCardCount <= 7) return '-ml-2 sm:-ml-1';
  if (rowCardCount <= 9) return '-ml-4 sm:-ml-2';
  return '-ml-5 sm:-ml-3';
}

export interface LastCardTapState {
  cardId: string;
  rank: Rank;
  timeMs: number;
  allOfRankWereSelectedBeforeFirstTap: boolean;
}

export interface CardTapSelectionResult {
  nextSelectedIds: string[];
  nextLastTap: LastCardTapState | null;
  didDoubleTap: boolean;
  doubleTapAction: 'select_rank' | 'deselect_rank' | null;
  rankCount: number;
}

/**
 * Resolves single-tap toggle and double-tap matching-rank selection with zero single-tap lag.
 * - Single tap immediately toggles the tapped card.
 * - Double tap within the window selects ALL cards of that same rank in the player's active hand
 *   (or deselects all cards of that rank if the entire rank group was already selected before the first tap).
 */
export function resolveCardTapSelection(params: {
  cards: readonly Card[];
  tappedCard: Card;
  currentSelectedIds: readonly string[];
  lastTap: LastCardTapState | null;
  nowMs: number;
  windowMs?: number;
}): CardTapSelectionResult {
  const {
    cards,
    tappedCard,
    currentSelectedIds,
    lastTap,
    nowMs,
    windowMs = DOUBLE_TAP_WINDOW_MS,
  } = params;

  const sameRankIds = cards
    .filter((c) => c.rank === tappedCard.rank)
    .map((c) => c.id);
  const sameRankSet = new Set(sameRankIds);

  const isDoubleTap =
    lastTap !== null &&
    lastTap.cardId === tappedCard.id &&
    nowMs - lastTap.timeMs >= 0 &&
    nowMs - lastTap.timeMs <= windowMs &&
    sameRankIds.length > 1;

  if (isDoubleTap) {
    if (lastTap.allOfRankWereSelectedBeforeFirstTap) {
      return {
        nextSelectedIds: currentSelectedIds.filter((id) => !sameRankSet.has(id)),
        nextLastTap: null,
        didDoubleTap: true,
        doubleTapAction: 'deselect_rank',
        rankCount: sameRankIds.length,
      };
    }

    const next = [...currentSelectedIds];
    for (const id of sameRankIds) {
      if (!next.includes(id)) {
        next.push(id);
      }
    }
    return {
      nextSelectedIds: next,
      nextLastTap: null,
      didDoubleTap: true,
      doubleTapAction: 'select_rank',
      rankCount: sameRankIds.length,
    };
  }

  const allOfRankWereSelectedBeforeFirstTap =
    sameRankIds.length > 1 && sameRankIds.every((id) => currentSelectedIds.includes(id));

  const nextSelectedIds = currentSelectedIds.includes(tappedCard.id)
    ? currentSelectedIds.filter((id) => id !== tappedCard.id)
    : [...currentSelectedIds, tappedCard.id];

  return {
    nextSelectedIds,
    nextLastTap: {
      cardId: tappedCard.id,
      rank: tappedCard.rank,
      timeMs: nowMs,
      allOfRankWereSelectedBeforeFirstTap,
    },
    didDoubleTap: false,
    doubleTapAction: null,
    rankCount: sameRankIds.length,
  };
}

export const DEAL_CARD_STAGGER_MS = 52;
export const DEAL_CARD_DURATION_MS = 560;
export const DEAL_SEAT_STAGGER_MS = 85;
export const MAX_DEAL_STAGGER_INDEX = 16;
export const MAX_DEAL_SOUND_CARDS = 12;

export interface CardDealArc {
  fromX: number;
  fromY: number;
  fromRot: number;
}

/**
 * Computes the CSS animation-delay (ms) for a dealt card so cards spring smoothly into a player's hand.
 */
export function computeCardDealDelayMs(
  cardIndex: number,
  staggerMs: number = DEAL_CARD_STAGGER_MS
): number {
  const safeIndex = Math.max(0, Math.min(Math.trunc(cardIndex), MAX_DEAL_STAGGER_INDEX));
  return safeIndex * Math.max(0, staggerMs);
}

/**
 * Computes per-card fan arc start offsets (px / deg) so left cards sweep further across from the
 * center-right deck while right cards glide in tighter with natural dealer wrist rotation.
 */
export function computeCardDealArc(cardIndex: number, totalCards: number): CardDealArc {
  const count = Math.max(1, Math.trunc(totalCards));
  const clampedIdx = Math.max(0, Math.min(Math.trunc(cardIndex), count - 1));
  const t = count === 1 ? 0.5 : clampedIdx / (count - 1); // 0 = leftmost, 1 = rightmost
  const fromX = Math.round(56 - t * 38); // 56px -> 18px
  const fromY = Math.round(-62 + Math.sin(t * Math.PI) * -10); // subtle upward arc
  const fromRot = Number((-13 + t * 9).toFixed(1)); // -13deg -> -4deg
  return { fromX, fromY, fromRot };
}

/**
 * Computes scheduled sound effect offsets (ms) synchronized with the staggered card deal spring wave.
 */
export function computeDealSoundOffsetsMs(
  cardCount: number,
  staggerMs: number = DEAL_CARD_STAGGER_MS
): number[] {
  const count = Math.max(0, Math.min(Math.trunc(cardCount), MAX_DEAL_SOUND_CARDS));
  const safeStagger = Math.max(0, staggerMs);
  const offsets: number[] = [];
  for (let i = 0; i < count; i++) {
    offsets.push(i * safeStagger);
  }
  return offsets;
}

/**
 * Computes the clockwise CSS animation-delay (ms) for each of the 4 table seats receiving dealt cards.
 */
export function computeSeatDealDelayMs(
  seatIndex: number,
  staggerMs: number = DEAL_SEAT_STAGGER_MS
): number {
  const safeSeat = ((Math.trunc(seatIndex) % 4) + 4) % 4;
  return safeSeat * Math.max(0, staggerMs);
}

/**
 * Total duration (ms) until the last staggered card finishes its spring animation plus a small buffer.
 */
export function computeDealAnimationTotalMs(
  cardCount: number,
  staggerMs: number = DEAL_CARD_STAGGER_MS,
  durationMs: number = DEAL_CARD_DURATION_MS
): number {
  const lastIndex = Math.max(0, cardCount - 1);
  return computeCardDealDelayMs(lastIndex, staggerMs) + Math.max(0, durationMs) + 160;
}

/**
 * Returns true strictly when a fresh round transitions into active play (e.g. CUT_DECK -> PLAYING
 * or ROUND_OVER -> PLAYING on a new round), avoiding false triggers on mid-round resume or normal turns.
 */
export function shouldTriggerRoundDealAnimation(
  prev: { status: string | null; roundNumber: number } | null,
  next: { status: string; roundNumber: number } | null
): boolean {
  if (!next || next.status !== 'PLAYING') return false;
  if (!prev) return false;
  if (prev.status === 'CUT_DECK') return true;
  if (prev.status === 'ROUND_OVER' && next.roundNumber !== prev.roundNumber) return true;
  return false;
}

