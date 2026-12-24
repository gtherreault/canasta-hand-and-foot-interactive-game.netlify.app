import { Card, Rank } from '../types/canasta';

export const FIRST_PLAYER_CUT_RANK_ORDER: Record<Rank, number> = {
  '3': 1,
  '4': 2,
  '5': 3,
  '6': 4,
  '7': 5,
  '8': 6,
  '9': 7,
  '10': 8,
  J: 9,
  Q: 10,
  K: 11,
  A: 12,
  '2': 13,
  JOKER: 14,
};

export interface CutDrawEntry {
  playerIndex: number;
  card: Card;
  rankValue: number;
}

export interface FirstPlayerCutAttemptResult {
  status: 'winner' | 'tie';
  attemptNumber: number;
  draws: CutDrawEntry[];
  highestRank: Rank;
  highestValue: number;
  winnerIndex: number | null;
  tiedIndices: number[];
}

export function getCutCardRankValue(card: Card): number {
  return FIRST_PLAYER_CUT_RANK_ORDER[card.rank] ?? 0;
}

/**
 * Computes the starting player index for any round (1-based) given the Round 1 starter.
 * Seat order around the table is clockwise / to the left:
 * 0 (You) -> 1 (West / Left) -> 2 (Partner / North) -> 3 (East / Right) -> 0.
 */
export function getStarterIndexForRound(round1StarterIndex: number, roundNumber: number): number {
  const safeBase = ((Math.trunc(round1StarterIndex) % 4) + 4) % 4;
  const offset = Math.max(0, Math.trunc(roundNumber) - 1);
  return (safeBase + offset) % 4;
}

/**
 * Returns the 4-round starter sequence [Round 1, Round 2, Round 3, Round 4]
 * starting with the Round 1 winner and moving to the player on the left each round.
 */
export function getMatchStarterOrder(round1StarterIndex: number, maxRounds = 4): number[] {
  const count = Math.max(1, Math.trunc(maxRounds));
  const out: number[] = [];
  for (let r = 1; r <= count; r += 1) {
    out.push(getStarterIndexForRound(round1StarterIndex, r));
  }
  return out;
}

/**
 * Picks a card from a player's personal deck at a chosen cut index (or randomly for bots),
 * without mutating the deck. If a previously revealed card ID is at that spot (on a tie-breaker),
 * shifts cleanly to the next unseen card in the pile so tie-breakers always draw a fresh card.
 */
export function pickCutCardFromPile(
  pile: readonly Card[],
  preferredIndex: number,
  excludeCardIds: ReadonlySet<string> = new Set()
): Card {
  if (pile.length === 0) {
    throw new Error('Cannot cut an empty personal deck pile');
  }
  const start = ((Math.trunc(preferredIndex) % pile.length) + pile.length) % pile.length;
  for (let step = 0; step < pile.length; step += 1) {
    const candidate = pile[(start + step) % pile.length];
    if (!excludeCardIds.has(candidate.id)) {
      return candidate;
    }
  }
  return pile[start];
}

/**
 * Resolves one cut-for-first-player attempt among `activeIndices`.
 * - Each active contender cuts a card from their own personal deck pile (no mutation).
 * - Highest rank wins (2 < 3 < ... < 10 < J < Q < K < A < JOKER).
 * - Suits do NOT break ties: if 2+ players cut the exact same highest rank,
 *   returns `status: 'tie'` with `tiedIndices` containing ONLY those tied contenders.
 */
export function resolveFirstPlayerCutAttempt(params: {
  personalDecks: readonly (readonly Card[])[];
  activeIndices: readonly number[];
  humanCutIndex?: number;
  cutIndicesByPlayer?: Readonly<Record<number, number>>;
  attemptNumber: number;
  usedCardIdsByPlayer?: Readonly<Record<number, readonly string[]>>;
  rng?: () => number;
}): FirstPlayerCutAttemptResult {
  const {
    personalDecks,
    activeIndices,
    humanCutIndex,
    cutIndicesByPlayer,
    attemptNumber,
    usedCardIdsByPlayer = {},
    rng = Math.random,
  } = params;

  if (activeIndices.length === 0) {
    throw new Error('At least one active player is required for first-player cut');
  }

  const draws: CutDrawEntry[] = activeIndices.map((playerIndex) => {
    const pile = personalDecks[playerIndex];
    if (!pile || pile.length === 0) {
      throw new Error(`Player ${playerIndex} has no cards in personal deck to cut`);
    }
    const excluded = new Set(usedCardIdsByPlayer[playerIndex] ?? []);
    const explicitSeatIdx = cutIndicesByPlayer?.[playerIndex];
    const chosenIdx =
      typeof explicitSeatIdx === 'number' && Number.isFinite(explicitSeatIdx)
        ? explicitSeatIdx
        : playerIndex === 0 && typeof humanCutIndex === 'number'
          ? humanCutIndex
          : Math.floor(rng() * pile.length);
    const card = pickCutCardFromPile(pile, chosenIdx, excluded);
    return {
      playerIndex,
      card,
      rankValue: getCutCardRankValue(card),
    };
  });

  let highestValue = -1;
  for (const d of draws) {
    if (d.rankValue > highestValue) {
      highestValue = d.rankValue;
    }
  }

  const topDraws = draws.filter((d) => d.rankValue === highestValue);
  const highestRank = topDraws[0].card.rank;

  if (topDraws.length === 1) {
    return {
      status: 'winner',
      attemptNumber,
      draws,
      highestRank,
      highestValue,
      winnerIndex: topDraws[0].playerIndex,
      tiedIndices: [],
    };
  }

  return {
    status: 'tie',
    attemptNumber,
    draws,
    highestRank,
    highestValue,
    winnerIndex: null,
    tiedIndices: topDraws.map((d) => d.playerIndex),
  };
}
