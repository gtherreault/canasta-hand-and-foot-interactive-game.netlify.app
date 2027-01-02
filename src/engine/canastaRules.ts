import {
  BonifieEvent,
  BotSkillLevel,
  Card,
  DeckReshuffleEvent,
  GameState,
  HandSortOrder,
  HumanPlayerSetup,
  Meld,
  Player,
  PlayerCutInfo,
  PlayerHint,
  PlayerLeftoverInfo,
  Rank,
  RoundRecord,
  SavedCustomPlayer,
  Suit,
  TableActionEvent,
  TeamId,
  TeamRoundBreakdown,
} from '../types/canasta';
import {
  DEFAULT_PLAYER_PROFILES,
  getDefaultAvatarIdForPlayer,
  getDefaultProfileByName,
  getPronouns,
  getSavedPhotoForName,
  resolvePlayerGender,
  resolvePlayerSkill,
} from '../data/players';

export const RANK_ORDER: Record<Rank, number> = {
  '3': 1,
  '4': 2,
  '5': 3,
  '6': 4,
  '7': 5,
  '8': 6,
  '9': 7,
  '10': 8,
  'J': 9,
  'Q': 10,
  'K': 11,
  'A': 12,
  '2': 13,
  'JOKER': 14,
};

export const SUIT_ORDER: Record<Suit, number> = {
  spades: 1,
  hearts: 2,
  clubs: 3,
  diamonds: 4,
  joker: 5,
};

export function isWildCard(card: Card): boolean {
  return card.rank === '2' || card.rank === 'JOKER';
}

export function isThreeCard(card: Card): boolean {
  return card.rank === '3';
}

/**
 * Exact point values matching the Rimouski Scoring App:
 * - 3's: -100 pts (penalty when left in hand/foot at round end)
 * - Jokers: +50 pts
 * - 2's & Aces: +20 pts
 * - 8, 9, 10, J, Q, K ("Valeur 10"): +10 pts
 * - 4, 5, 6, 7 ("Valeur 5"): +5 pts
 */
export function getCardPoints(card: Card): number {
  switch (card.rank) {
    case '3':
      return -100;
    case 'JOKER':
      return 50;
    case '2':
    case 'A':
      return 20;
    case '8':
    case '9':
    case '10':
    case 'J':
    case 'Q':
    case 'K':
      return 10;
    default:
      return 5;
  }
}

export function getUnmeldedCardPenalty(card: Card): number {
  if (card.rank === '3') return 100;
  return getCardPoints(card);
}

/**
 * Exact Opening Thresholds ("Seuils de descente") from the Scoring App:
 * 0 - 1,999     -> 50 pts
 * 2,000 - 3,999 -> 90 pts
 * 4,000 - 5,999 -> 120 pts
 * 6,000 - 7,999 -> 150 pts
 * 8,000+        -> 190 pts
 */
export function getOpeningThreshold(cumulativeScore: number): number {
  if (cumulativeScore >= 8000) return 190;
  if (cumulativeScore >= 6000) return 150;
  if (cumulativeScore >= 4000) return 120;
  if (cumulativeScore >= 2000) return 90;
  return 50;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildShuffledDeck(): Card[] {
  const suits: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
  const ranks: Rank[] = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
  const deck: Card[] = [];
  let seq = 0;

  // 5 standard decks + 10 Jokers = 270 cards (classic 4-player Hand & Foot)
  for (let d = 0; d < 5; d += 1) {
    for (const suit of suits) {
      for (const rank of ranks) {
        deck.push({ id: `c_${seq++}_${d}_${suit}_${rank}`, suit, rank });
      }
    }
    deck.push({ id: `c_${seq++}_${d}_joker_a`, suit: 'joker', rank: 'JOKER' });
    deck.push({ id: `c_${seq++}_${d}_joker_b`, suit: 'joker', rank: 'JOKER' });
  }

  return shuffleArray(deck);
}

const CARD_SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  joker: '🃏',
};

export function formatCardShort(card: Card): string {
  return card.rank === 'JOKER' ? '🃏' : `${card.rank}${CARD_SUIT_SYMBOL[card.suit]}`;
}

/**
 * Shuffles a personal deck thoroughly:
 * 1. Multi-pass Fisher-Yates shuffle on naturals, wilds, and 3s separately.
 * 2. Evenly spaces wild cards (2s & Jokers) across buckets (~1 every 8-9 cards) so players never
 *    end up with 20+ cards in hand without drawing a wild card.
 * 3. Evenly spaces 3s across the deck so no 11-card Hand or Foot gets clogged with 3s.
 * 4. Spaces out same-rank natural neighbors while keeping wilds and 3s evenly distributed.
 */
export function shufflePersonalDeck(cards: Card[]): Card[] {
  if (cards.length < 4) return shuffleArray(cards);

  const threes = shuffleArray(cards.filter(isThreeCard));
  const wilds = shuffleArray(cards.filter(isWildCard));
  const naturals = shuffleArray(shuffleArray(cards.filter((c) => !isThreeCard(c) && !isWildCard(c))));

  const arr: Card[] = [...naturals];

  // Evenly distribute wild cards (2s & Jokers) into spaced buckets across the entire personal stack
  if (wilds.length > 0) {
    const targetLen = naturals.length + wilds.length;
    const bucketSize = Math.max(4, Math.floor(targetLen / wilds.length));
    for (let w = 0; w < wilds.length; w += 1) {
      const minIdx = Math.min(arr.length, w * bucketSize + 1);
      const maxIdx = Math.min(arr.length, (w + 1) * bucketSize - 1);
      const insertAt =
        maxIdx > minIdx
          ? minIdx + Math.floor(Math.random() * (maxIdx - minIdx + 1))
          : Math.min(arr.length, minIdx);
      arr.splice(insertAt, 0, wilds[w]);
    }
  }

  // Evenly distribute 3s into spaced buckets so no 11-card Hand or Foot gets clogged with 3s
  if (threes.length > 0) {
    const totalLen = cards.length;
    const bucketSize = Math.max(4, Math.floor(totalLen / threes.length));
    for (let t = 0; t < threes.length; t += 1) {
      const minIdx = Math.min(arr.length, t * bucketSize + 1);
      const maxIdx = Math.min(arr.length, (t + 1) * bucketSize - 1);
      const insertAt =
        maxIdx > minIdx
          ? minIdx + Math.floor(Math.random() * (maxIdx - minIdx + 1))
          : Math.min(arr.length, minIdx);
      arr.splice(insertAt, 0, threes[t]);
    }
  }

  // Space out same-rank natural neighbors while keeping wilds and 3s in their balanced buckets
  for (let pass = 0; pass < 4; pass += 1) {
    for (let i = 0; i < arr.length - 1; i += 1) {
      if (arr[i].rank === arr[i + 1].rank) {
        const movingCard = arr[i + 1];
        if (isThreeCard(movingCard) || isWildCard(movingCard)) continue;
        const candidates: number[] = [];
        for (let j = 0; j < arr.length; j += 1) {
          if (j === i || j === i + 1) continue;
          if (isThreeCard(arr[j]) || isWildCard(arr[j])) continue;
          const prevJ = j > 0 ? arr[j - 1] : null;
          const nextJ = j < arr.length - 1 ? arr[j + 1] : null;
          const prevI = i > 0 ? arr[i] : null;
          const nextI = i + 2 < arr.length ? arr[i + 2] : null;

          const okAtJ =
            (!prevJ || prevJ.rank !== movingCard.rank) &&
            (!nextJ || nextJ.rank !== movingCard.rank);
          const okAtI =
            (!prevI || prevI.rank !== arr[j].rank) &&
            (!nextI || nextI.rank !== arr[j].rank);

          if (okAtJ && okAtI) candidates.push(j);
        }

        if (candidates.length > 0) {
          const pick = candidates[Math.floor(Math.random() * candidates.length)];
          [arr[i + 1], arr[pick]] = [arr[pick], arr[i + 1]];
        }
      }
    }
  }

  return arr;
}

/**
 * Separates all 5 decks (270 cards) into 4 balanced personal decks:
 * - 5 copies of every rank (all 4 suits + 1 extra suit evenly distributed) = 65 cards each
 * - 2 Jokers guaranteed per deck (67 cards each)
 * - The 2 extra Jokers are randomly placed into 2 different personal decks (68 cards)
 */
export function buildBalancedFourPiles(): Card[][] {
  const suits: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
  const ranks: Rank[] = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
  const piles: Card[][] = [[], [], [], []];
  const jokers: Card[] = [];
  let seq = 0;

  for (const rank of ranks) {
    // 4 full sets of the 4 suits -> 1 of each suit per pile (shuffled assignment of deck copies)
    for (const suit of suits) {
      const pileIndices = shuffleArray([0, 1, 2, 3]);
      for (let d = 0; d < 4; d += 1) {
        piles[pileIndices[d]].push({
          id: `c_${seq++}_${d}_${suit}_${rank}`,
          suit,
          rank,
        });
      }
    }

    // 5th deck's 4 suits for this rank -> 1 extra card per pile, shuffled across the 4 suits
    const fifthSuits = shuffleArray(suits);
    for (let p = 0; p < 4; p += 1) {
      piles[p].push({
        id: `c_${seq++}_4_${fifthSuits[p]}_${rank}`,
        suit: fifthSuits[p],
        rank,
      });
    }
  }

  for (let d = 0; d < 5; d += 1) {
    jokers.push({ id: `c_${seq++}_${d}_joker_a`, suit: 'joker', rank: 'JOKER' });
    jokers.push({ id: `c_${seq++}_${d}_joker_b`, suit: 'joker', rank: 'JOKER' });
  }

  const shuffledJokers = shuffleArray(jokers);
  for (let p = 0; p < 4; p += 1) {
    piles[p].push(shuffledJokers[p * 2], shuffledJokers[p * 2 + 1]);
  }

  // Randomly place the 2 extra Jokers into 2 distinct personal decks (no center stock)
  const extraDeckTargets = shuffleArray([0, 1, 2, 3]);
  piles[extraDeckTargets[0]].push(shuffledJokers[8]);
  piles[extraDeckTargets[1]].push(shuffledJokers[9]);

  return piles.map((pile) => shufflePersonalDeck(pile));
}

export function sortCards(cards: Card[], mode: HandSortOrder = 'asc'): Card[] {
  return [...cards].sort((a, b) => {
    const rDiff =
      mode === 'desc'
        ? RANK_ORDER[b.rank] - RANK_ORDER[a.rank]
        : RANK_ORDER[a.rank] - RANK_ORDER[b.rank];
    if (rDiff !== 0) return rDiff;
    return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
  });
}

export function sortMeldsAscending(melds: Meld[]): Meld[] {
  return [...melds].sort((a, b) => {
    const rDiff = RANK_ORDER[a.rank] - RANK_ORDER[b.rank];
    if (rDiff !== 0) return rDiff;
    const aImpure = a.cards.some(isWildCard) ? 1 : 0;
    const bImpure = b.cards.some(isWildCard) ? 1 : 0;
    if (aImpure !== bImpure) return aImpure - bImpure;
    const aComplete = a.cards.length >= 7 ? 0 : 1;
    const bComplete = b.cards.length >= 7 ? 0 : 1;
    return aComplete - bComplete;
  });
}

export function getActivePile(player: Player): Card[] {
  return player.inFoot ? player.foot : player.hand;
}

export function isCanasta(meld: Meld): boolean {
  return meld.cards.length >= 7;
}

export function isPureCanasta(meld: Meld): boolean {
  return meld.cards.length >= 7 && meld.cards.every((c) => !isWildCard(c));
}

export function isImpureCanasta(meld: Meld): boolean {
  return meld.cards.length >= 7 && meld.cards.some((c) => isWildCard(c));
}

export function getTeamCanastaCounts(melds: Meld[]): { pure: number; impure: number } {
  let pure = 0;
  let impure = 0;
  for (const m of melds) {
    if (isPureCanasta(m)) pure += 1;
    else if (isImpureCanasta(m)) impure += 1;
  }
  return { pure, impure };
}

export function canTeamGoOut(melds: Meld[]): boolean {
  const { pure, impure } = getTeamCanastaCounts(melds);
  return pure >= 3 && impure >= 3;
}

/**
 * Every player must open individually each round (meeting the team's round score threshold
 * with at least 1 Pure and 1 Impure meld), even if their teammate has already opened.
 * Falls back to `state.teamOpened[player.teamId]` for older saved matches without `player.hasOpened`.
 */
export function hasPlayerOpened(state: GameState, player: Player): boolean {
  if (typeof player.hasOpened === 'boolean') return player.hasOpened;
  return Boolean(state.teamOpened?.[player.teamId]);
}

/**
 * Places a player's newly opened melds onto their team's shared table area.
 * If their teammate already opened an incomplete meld of the same rank and same type
 * (Pure with Pure, or Impure with Impure while respecting wilds < naturals & max 3 wilds),
 * merges them cleanly; otherwise adds as a separate meld.
 */
export function placeOpeningMeldsOnTeamTable(
  teamMelds: Meld[],
  newMelds: { rank: Rank; cards: Card[] }[]
): void {
  for (const nm of newMelds) {
    const nmHasWild = nm.cards.some(isWildCard);
    const compatibleExisting = teamMelds.find((m) => {
      if (m.rank !== nm.rank || m.cards.length >= 7) return false;
      const mHasWild = m.cards.some(isWildCard);
      if (mHasWild !== nmHasWild) return false;
      return canAddCardsToMeld(nm.cards, m);
    });
    if (compatibleExisting) {
      compatibleExisting.cards.push(...nm.cards);
    } else {
      teamMelds.push({
        id: `meld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        rank: nm.rank,
        cards: [...nm.cards],
      });
    }
  }
}

export function validateSingleMeld(cards: Card[]): { valid: boolean; rank: Rank | null; points: number } {
  if (cards.length < 3) return { valid: false, rank: null, points: 0 };
  if (cards.some(isThreeCard)) return { valid: false, rank: null, points: 0 };

  const naturals = cards.filter((c) => !isWildCard(c));
  const wilds = cards.filter(isWildCard);

  if (naturals.length < 2) return { valid: false, rank: null, points: 0 };
  const targetRank = naturals[0].rank;
  if (!naturals.every((c) => c.rank === targetRank)) {
    return { valid: false, rank: null, points: 0 };
  }
  if (wilds.length > 3 || wilds.length >= naturals.length) {
    return { valid: false, rank: null, points: 0 };
  }

  const points = cards.reduce((sum, c) => sum + getCardPoints(c), 0);
  return { valid: true, rank: targetRank, points };
}

export type ExtendMeldBlockReason =
  | 'empty'
  | 'threes'
  | 'pure_no_wild'
  | 'impure_complete_no_wild'
  | 'wrong_rank'
  | 'max_wilds'
  | 'need_more_naturals';

export function getExtendMeldBlockReason(cards: Card[], meld: Meld): ExtendMeldBlockReason | null {
  if (cards.length === 0) return 'empty';
  if (cards.some(isThreeCard)) return 'threes';

  // Revision 1: A wild card can NEVER be added to a Pure meld (must stay 100% natural)
  const meldIsPure = meld.cards.every((c) => !isWildCard(c));
  if (meldIsPure && cards.some(isWildCard)) {
    return 'pure_no_wild';
  }

  // Once an impure Canasta of 7+ cards is complete, spare regular cards may be added, never wilds
  if (isImpureCanasta(meld) && cards.some(isWildCard)) {
    return 'impure_complete_no_wild';
  }

  const combined = [...meld.cards, ...cards];
  const naturals = combined.filter((c) => !isWildCard(c));
  const wilds = combined.filter(isWildCard);

  if (!naturals.every((c) => c.rank === meld.rank)) return 'wrong_rank';
  if (wilds.length > 3) return 'max_wilds';
  // Wilds can never equal or outnumber natural cards (e.g. 2A+1W -> 3A+1W -> 3A+2W -> 4A+2W -> 4A+3W)
  if (wilds.length >= naturals.length) return 'need_more_naturals';
  return null;
}

export function canAddCardsToMeld(cards: Card[], meld: Meld): boolean {
  return getExtendMeldBlockReason(cards, meld) === null;
}

/**
 * Rimouski "Je Bonifie" condition (pre-placement):
 * An in-progress Impure meld that currently holds exactly 5 cards: 4 natural cards + 1 wild.
 */
export function isBonifiableImpureMeldBeforeWild(meld: Meld): boolean {
  if (meld.cards.length !== 5) return false;
  const naturals = meld.cards.filter((c) => !isWildCard(c)).length;
  const wilds = meld.cards.filter(isWildCard).length;
  return naturals === 4 && wilds === 1;
}

/**
 * True while an in-progress Impure meld (< 7 cards) is marked bonified
 * (a wild card was placed onto 4 naturals + 1 wild, bringing it to 6 cards — 1 card left).
 */
export function isMeldCurrentlyBonified(meld: Meld): boolean {
  return Boolean(meld.bonified) && meld.cards.length < 7;
}

/**
 * Checks if adding `addedCards` to `meld` (whose pre-add counts were `preNaturalCount` + `preWildCount`)
 * triggers "Je Bonifie" l'impure (placing 1 wild card onto a 4-natural + 1-wild impure meld to reach 6 cards).
 * If triggered, marks `meld.bonified = true` (sideways visual reference), stores `state.bonifieEvent`,
 * and logs an EN/FR callout addressed to the player's teammate.
 */
export function applyBonifieIfTriggered(
  state: GameState,
  meld: Meld,
  preNaturalCount: number,
  preWildCount: number,
  addedCards: Card[],
  actorPlayer: Player
): BonifieEvent | null {
  if (meld.cards.length >= 7) {
    meld.bonified = false;
    return null;
  }
  const addedWild = addedCards.find(isWildCard);
  const addedNaturalsCount = addedCards.filter((c) => !isWildCard(c)).length;
  if (
    preNaturalCount !== 4 ||
    preWildCount !== 1 ||
    !addedWild ||
    addedNaturalsCount !== 0 ||
    meld.cards.length !== 6
  ) {
    return null;
  }

  meld.bonified = true;
  meld.bonifiedBy = actorPlayer.name;
  meld.bonifiedWildCard = addedWild;

  const partner = state.players.find(
    (pl) => pl.teamId === actorPlayer.teamId && pl.id !== actorPlayer.id
  );
  const partnerName = partner?.name ?? (actorPlayer.teamId === 'team1' ? 'Partner' : 'Teammate');
  const wildRank: '2' | 'JOKER' = addedWild.rank === 'JOKER' ? 'JOKER' : '2';

  const event: BonifieEvent = {
    id: `bonifie_${meld.id}_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    playerName: actorPlayer.name,
    partnerName,
    teamId: actorPlayer.teamId,
    rank: meld.rank,
    wildRank,
    meldId: meld.id,
  };
  state.bonifieEvent = event;

  const rankLabelEn =
    meld.rank === 'A'
      ? 'Aces'
      : meld.rank === 'K'
        ? 'Kings'
        : meld.rank === 'Q'
          ? 'Queens'
          : meld.rank === 'J'
            ? 'Jacks'
            : meld.rank;
  const rankLabelFr =
    meld.rank === 'A'
      ? 'As'
      : meld.rank === 'K'
        ? 'Rois'
        : meld.rank === 'Q'
          ? 'Dames'
          : meld.rank === 'J'
            ? 'Valets'
            : meld.rank;

  appendTableAction(state, {
    type: 'bonifie',
    playerName: actorPlayer.name,
    teamId: actorPlayer.teamId,
    textEn: `${actorPlayer.name} says, “J’investis sur les ${rankLabelEn}”, ${partnerName}`,
    textFr: `${actorPlayer.name} dit, « J’investis sur les ${rankLabelFr} », ${partnerName}`,
  });

  return event;
}

/**
 * Checks whether a single remaining card in a player's Foot can legally be placed
 * on an existing table meld to finish the round (requiring 3+ Pure & 3+ Impure Canastas
 * after placing that final card).
 */
export function canLastFootCardLegallyFinish(lastCard: Card, teamMelds: Meld[]): boolean {
  if (isThreeCard(lastCard)) return false;
  for (let i = 0; i < teamMelds.length; i += 1) {
    const meld = teamMelds[i];
    if (!canAddCardsToMeld([lastCard], meld)) continue;
    const simulatedMelds = teamMelds.map((m, idx) =>
      idx === i ? { ...m, cards: [...m.cards, lastCard] } : m
    );
    if (canTeamGoOut(simulatedMelds)) {
      return true;
    }
  }
  return false;
}

/**
 * Allows selecting 1 or multiple meld groups at once (essential for meeting opening threshold on iPhone).
 * Groups naturals by rank and attaches wilds to compatible natural groups (or incomplete impure melds if already opened).
 */
export function groupSelectionIntoMelds(
  selectedCards: Card[],
  existingTeamMelds: Meld[],
  isOpened: boolean,
  completedRankMode: 'ask' | 'new' | 'extend' = 'extend',
  wildAssignments?: Record<string, Rank>,
  preferredExtendMeldId?: string
): {
  valid: boolean;
  newMelds: { rank: Rank; cards: Card[] }[];
  extensions: { meldId: string; cards: Card[] }[];
  totalPoints: number;
  ambiguousRanks?: Rank[];
  errorKey?:
    | 'threes'
    | 'need_cards'
    | 'invalid_combo'
    | 'too_many_wilds'
    | 'pure_no_wild'
    | 'impure_complete_no_wild'
    | 'need_pure_and_impure_open'
    | 'choose_completed_rank_mode'
    | 'not_opened';
} {
  if (selectedCards.length === 0) {
    return { valid: false, newMelds: [], extensions: [], totalPoints: 0, errorKey: 'need_cards' };
  }
  if (selectedCards.some(isThreeCard)) {
    return { valid: false, newMelds: [], extensions: [], totalPoints: 0, errorKey: 'threes' };
  }

  const naturalsByRank = new Map<Rank, Card[]>();
  const wilds: Card[] = [];

  for (const c of selectedCards) {
    if (isWildCard(c)) wilds.push(c);
    else {
      const list = naturalsByRank.get(c.rank) || [];
      list.push(c);
      naturalsByRank.set(c.rank, list);
    }
  }

  // If opened and user only selected wilds or mixed cards matching existing melds, let them extend directly via meld tap
  if (naturalsByRank.size === 0) {
    return { valid: false, newMelds: [], extensions: [], totalPoints: 0, errorKey: 'invalid_combo' };
  }

  // Honor explicit wild-to-rank assignments dragged by the player
  const assignedWildsByRank = new Map<Rank, Card[]>();
  const remainingWilds: Card[] = [];
  for (const w of wilds) {
    const targetRank = wildAssignments?.[w.id];
    if (targetRank && naturalsByRank.has(targetRank)) {
      const list = assignedWildsByRank.get(targetRank) || [];
      list.push(w);
      assignedWildsByRank.set(targetRank, list);
    } else {
      remainingWilds.push(w);
    }
  }

  const newMelds: { rank: Rank; cards: Card[] }[] = [];
  const extensions: { meldId: string; cards: Card[] }[] = [];
  const ambiguousRanks: Rank[] = [];

  const rankEntries = Array.from(naturalsByRank.entries()).sort((a, b) => b[1].length - a[1].length);

  for (const [rank, rankNaturals] of rankEntries) {
    const explicitWilds = assignedWildsByRank.get(rank) ?? [];

    // Only treat unassigned wilds as targeting this rank if this rank needs a wild (e.g. a pair)
    // or if this is the only natural rank selected alongside wilds.
    const otherRankNeedsWild = rankEntries.some(
      ([otherRank, otherNaturals]) =>
        otherRank !== rank &&
        otherNaturals.length === 2 &&
        (assignedWildsByRank.get(otherRank)?.length ?? 0) === 0
    );
    const usesUnassignedWild =
      remainingWilds.length > 0 &&
      (rankNaturals.length === 2 || (rankEntries.length === 1 && !otherRankNeedsWild));
    const hasWildForThisRank = explicitWilds.length > 0 || usesUnassignedWild;

    // Prefer an incomplete Impure meld if wilds are present; otherwise check incomplete Pure / Impure separately
    const incompleteImpure = isOpened
      ? existingTeamMelds.find(
          (m) => m.rank === rank && m.cards.length < 7 && m.cards.some(isWildCard)
        )
      : undefined;
    const incompletePure = isOpened
      ? existingTeamMelds.find(
          (m) => m.rank === rank && m.cards.length < 7 && m.cards.every((c) => !isWildCard(c))
        )
      : undefined;
    const completedPure = isOpened
      ? existingTeamMelds.find(
          (m) => m.rank === rank && m.cards.length >= 7 && m.cards.every((c) => !isWildCard(c))
        )
      : undefined;
    const preferredCompleted =
      isOpened && preferredExtendMeldId
        ? existingTeamMelds.find(
            (m) => m.id === preferredExtendMeldId && m.rank === rank && m.cards.length >= 7
          )
        : undefined;
    const completedAny = isOpened
      ? preferredCompleted ??
        completedPure ??
        existingTeamMelds.find((m) => m.rank === rank && m.cards.length >= 7)
      : undefined;

    // If a team already has a completed Pure Canasta of this rank (and no open incomplete Pure meld),
    // and the player selected 3+ natural cards with no wilds for this rank, NEVER silently dump them
    // into either the completed Pure Canasta or a coexisting incomplete Impure meld — always honor completedRankMode!
    const isPureSecondTrackCandidate = Boolean(
      isOpened &&
        !hasWildForThisRank &&
        rankNaturals.length >= 3 &&
        !incompletePure &&
        completedPure
    );

    const incompleteExisting = isPureSecondTrackCandidate
      ? undefined
      : hasWildForThisRank && rankNaturals.length >= 2
        ? incompleteImpure
        : incompletePure ?? incompleteImpure;
    const completedExisting =
      isOpened && !incompleteExisting ? completedAny : undefined;

    let targetToExtend: Meld | undefined = incompleteExisting;

    // If player selected 2+ natural cards + wild(s) for a rank that only has a Pure meld on table,
    // let them create a brand-new Impure meld (2+ naturals + wild) rather than blocking it on Pure!
    if (!targetToExtend && !hasWildForThisRank && incompletePure) {
      targetToExtend = incompletePure;
    }

    if (!targetToExtend && completedExisting) {
      const canFormNewMeld =
        rankNaturals.length >= 3 || (rankNaturals.length >= 2 && hasWildForThisRank);

      if (canFormNewMeld) {
        if (completedRankMode === 'ask' && !hasWildForThisRank && rankNaturals.length >= 3) {
          ambiguousRanks.push(rank);
        } else if (completedRankMode === 'new' || hasWildForThisRank) {
          // Start a brand-new meld of this rank rather than forcing onto the completed Canasta
          targetToExtend = undefined;
        } else {
          targetToExtend = completedExisting;
        }
      } else {
        targetToExtend = completedExisting;
      }
    }

    if (targetToExtend) {
      const targetIsPure = targetToExtend.cards.every((c) => !isWildCard(c));
      // Pure melds and completed 7+ Impure Canastas never receive wild cards
      if (targetIsPure) {
        if (explicitWilds.length > 0) {
          return { valid: false, newMelds: [], extensions: [], totalPoints: 0, errorKey: 'pure_no_wild' };
        }
        extensions.push({ meldId: targetToExtend.id, cards: [...rankNaturals] });
      } else if (isImpureCanasta(targetToExtend)) {
        if (explicitWilds.length > 0) {
          return {
            valid: false,
            newMelds: [],
            extensions: [],
            totalPoints: 0,
            errorKey: 'impure_complete_no_wild',
          };
        }
        extensions.push({ meldId: targetToExtend.id, cards: [...rankNaturals] });
      } else {
        const currentNaturals = targetToExtend.cards.filter((c) => !isWildCard(c)).length + rankNaturals.length;
        const currentWilds = targetToExtend.cards.filter(isWildCard).length;
        const maxAddWilds = Math.max(0, Math.min(3 - currentWilds, currentNaturals - 1 - currentWilds));
        if (explicitWilds.length > maxAddWilds) {
          return { valid: false, newMelds: [], extensions: [], totalPoints: 0, errorKey: 'too_many_wilds' };
        }
        const extraFromRemaining = remainingWilds.splice(0, Math.max(0, maxAddWilds - explicitWilds.length));
        extensions.push({
          meldId: targetToExtend.id,
          cards: [...rankNaturals, ...explicitWilds, ...extraFromRemaining],
        });
      }
    } else {
      const maxWildsForNew = Math.max(0, Math.min(3, rankNaturals.length - 1));
      if (rankNaturals.length < 2) {
        return { valid: false, newMelds: [], extensions: [], totalPoints: 0, errorKey: 'invalid_combo' };
      }
      if (explicitWilds.length > maxWildsForNew) {
        return { valid: false, newMelds: [], extensions: [], totalPoints: 0, errorKey: 'too_many_wilds' };
      }
      const neededMore = Math.max(0, 3 - rankNaturals.length - explicitWilds.length);
      if (explicitWilds.length + neededMore > maxWildsForNew || remainingWilds.length < neededMore) {
        return { valid: false, newMelds: [], extensions: [], totalPoints: 0, errorKey: 'invalid_combo' };
      }
      const extraWilds = remainingWilds.splice(0, neededMore);
      newMelds.push({ rank, cards: [...rankNaturals, ...explicitWilds, ...extraWilds] });
    }
  }

  if (ambiguousRanks.length > 0) {
    return {
      valid: false,
      newMelds: [],
      extensions: [],
      totalPoints: 0,
      ambiguousRanks,
      errorKey: 'choose_completed_rank_mode',
    };
  }

  // Distribute any leftover wilds into newMelds or incomplete impure extensions while respecting wild < natural, max 3 wilds, and pure/completed-impure rules
  while (remainingWilds.length > 0) {
    let placed = false;

    // When opening, prefer stacking extra wilds onto an already-impure meld first so at least 1 Pure meld stays intact
    if (!isOpened && newMelds.length >= 2) {
      for (const nm of newMelds) {
        const nCount = nm.cards.filter((c) => !isWildCard(c)).length;
        const wCount = nm.cards.filter(isWildCard).length;
        if (wCount > 0 && wCount < 3 && wCount + 1 < nCount) {
          nm.cards.push(remainingWilds.shift()!);
          placed = true;
          break;
        }
      }
    }

    if (!placed) {
      const pureCount = newMelds.filter((nm) => nm.cards.every((c) => !isWildCard(c))).length;
      for (const nm of newMelds) {
        const nCount = nm.cards.filter((c) => !isWildCard(c)).length;
        const wCount = nm.cards.filter(isWildCard).length;
        if (!isOpened && wCount === 0 && pureCount <= 1) continue;
        if (wCount < 3 && wCount + 1 < nCount) {
          nm.cards.push(remainingWilds.shift()!);
          placed = true;
          break;
        }
      }
    }

    if (!placed) {
      for (const ext of extensions) {
        const base = existingTeamMelds.find((m) => m.id === ext.meldId);
        if (!base) continue;
        const baseIsPure = base.cards.every((c) => !isWildCard(c));
        if (baseIsPure || isImpureCanasta(base)) continue;
        const combined = [...base.cards, ...ext.cards];
        const nCount = combined.filter((c) => !isWildCard(c)).length;
        const wCount = combined.filter(isWildCard).length;
        if (wCount < 3 && wCount + 1 < nCount) {
          ext.cards.push(remainingWilds.shift()!);
          placed = true;
          break;
        }
      }
    }

    if (!placed) {
      const blockedByPure =
        newMelds.length === 0 &&
        extensions.length > 0 &&
        extensions.every((ext) => {
          const base = existingTeamMelds.find((m) => m.id === ext.meldId);
          return Boolean(base && base.cards.every((c) => !isWildCard(c)));
        });
      const blockedByCompleteImpure =
        newMelds.length === 0 &&
        extensions.length > 0 &&
        extensions.every((ext) => {
          const base = existingTeamMelds.find((m) => m.id === ext.meldId);
          return Boolean(base && isImpureCanasta(base));
        });
      return {
        valid: false,
        newMelds: [],
        extensions: [],
        totalPoints: 0,
        errorKey: blockedByPure
          ? 'pure_no_wild'
          : blockedByCompleteImpure
            ? 'impure_complete_no_wild'
            : 'too_many_wilds',
      };
    }
  }

  // Final validation
  for (const nm of newMelds) {
    if (!validateSingleMeld(nm.cards).valid) {
      return { valid: false, newMelds: [], extensions: [], totalPoints: 0, errorKey: 'invalid_combo' };
    }
  }

  // Personalized opening rule: opening requires at least 1 Pure meld AND 1 Impure meld
  if (!isOpened) {
    const hasPure = newMelds.some((nm) => nm.cards.every((c) => !isWildCard(c)));
    const hasImpure = newMelds.some((nm) => nm.cards.some((c) => isWildCard(c)));
    if (!hasPure || !hasImpure) {
      return {
        valid: false,
        newMelds: [],
        extensions: [],
        totalPoints: 0,
        errorKey: 'need_pure_and_impure_open',
      };
    }
  }

  const totalPoints = selectedCards.reduce((sum, c) => sum + getCardPoints(c), 0);
  return { valid: true, newMelds, extensions, totalPoints };
}

export function canPickUpDiscardPile(state: GameState, player: Player): {
  allowed: boolean;
  reason?: string;
  matchingNaturals: Card[];
  openingMelds?: { rank: Rank; cards: Card[] }[];
} {
  if (state.turnPhase !== 'DRAW') {
    return { allowed: false, matchingNaturals: [] };
  }
  // Batch 3 Rule: Discard pile is never played unless all player personal decks are depleted
  if (totalPersonalDeckCount(state) > 0) {
    return { allowed: false, reason: 'personal_decks_remaining', matchingNaturals: [] };
  }
  if (state.discardPile.length === 0 || state.pileBlocked) {
    return { allowed: false, reason: 'blocked', matchingNaturals: [] };
  }

  const topCard = state.discardPile[state.discardPile.length - 1];
  if (isThreeCard(topCard) || isWildCard(topCard)) {
    return { allowed: false, reason: 'wild_or_three', matchingNaturals: [] };
  }

  const activeCards = getActivePile(player);
  const matchingNaturals = activeCards.filter((c) => !isWildCard(c) && c.rank === topCard.rank);

  if (matchingNaturals.length < 2) {
    return { allowed: false, reason: 'need_pair', matchingNaturals: [] };
  }

  // Check if picking up would illegally empty Foot when team cannot go out
  if (player.inFoot && activeCards.length === 2 && !canTeamGoOut(state.teamMelds[player.teamId])) {
    if (state.discardPile.length === 1) {
      return { allowed: false, reason: 'cannot_go_out', matchingNaturals: [] };
    }
  }

  // If THIS player has not yet opened, check if the mandatory Pure meld + remaining melds in hand meet threshold AND include an Impure meld
  if (!hasPlayerOpened(state, player)) {
    const threshold = getOpeningThreshold(state.teamScores[player.teamId]);
    const mandatoryMeldPts = getCardPoints(topCard) + getCardPoints(matchingNaturals[0]) + getCardPoints(matchingNaturals[1]);

    const usedIds = new Set([matchingNaturals[0].id, matchingNaturals[1].id]);
    const rest = activeCards.filter((c) => !usedIds.has(c.id));
    const neededAdditional = Math.max(0, threshold - mandatoryMeldPts);
    const additionalPlan = findBestBotOpeningMelds(rest, neededAdditional, 1);

    if (additionalPlan.length === 0) {
      return { allowed: false, reason: 'threshold', matchingNaturals };
    }

    const extraUsedCount = additionalPlan.reduce((s, m) => s + m.cards.length, 0);
    if (
      player.inFoot &&
      state.discardPile.length === 1 &&
      rest.length - extraUsedCount === 0 &&
      !canTeamGoOut(state.teamMelds[player.teamId])
    ) {
      return { allowed: false, reason: 'cannot_go_out', matchingNaturals };
    }

    return {
      allowed: true,
      matchingNaturals: matchingNaturals.slice(0, 2),
      openingMelds: additionalPlan,
    };
  }

  return { allowed: true, matchingNaturals: matchingNaturals.slice(0, 2) };
}

export const DEFAULT_PLAYER_NAMES = DEFAULT_PLAYER_PROFILES.map((p) => p.name);

export function createInitialRoundState(
  roundNumber: number,
  teamScores: Record<TeamId, number>,
  roundHistory: RoundRecord[],
  dealerOffset = 0,
  existingBotNames?: [string, string, string],
  humanSetup?: HumanPlayerSetup,
  savedPhotos: Record<string, string> = {},
  customPlayers: readonly SavedCustomPlayer[] = [],
  teamNames?: Record<TeamId, string>
): GameState {
  const personalDecks = buildBalancedFourPiles();
  const humanName = humanSetup?.name?.trim() || DEFAULT_PLAYER_PROFILES[0].name;
  const humanProfile = getDefaultProfileByName(humanName, customPlayers);
  const humanGender = humanSetup?.gender ?? humanProfile?.gender ?? 'male';
  const humanSavedPhoto =
    humanSetup?.avatarId === 'custom'
      ? humanSetup.customAvatarDataUrl ?? getSavedPhotoForName(savedPhotos, humanName)
      : getSavedPhotoForName(savedPhotos, humanName);
  const humanAvatarId = humanSavedPhoto
    ? 'custom'
    : humanSetup?.avatarId ??
      humanProfile?.defaultAvatarId ??
      getDefaultAvatarIdForPlayer(humanName, humanGender, customPlayers);

  // Pick 3 unique bot names from the default cast, excluding the human player's chosen name
  const availableBotNames = DEFAULT_PLAYER_PROFILES.map((p) => p.name).filter(
    (n) => n.toLowerCase() !== humanName.toLowerCase()
  );
  const pickedBots =
    existingBotNames ??
    (shuffleArray(availableBotNames).slice(0, 3) as [string, string, string]);

  const botMeta = (name: string) => {
    const prof = getDefaultProfileByName(name, customPlayers);
    const savedPhoto = getSavedPhotoForName(savedPhotos, name);
    const gender = prof?.gender ?? 'male';
    const skillLevel = prof?.skillLevel ?? 'intermediate';
    return {
      name,
      gender,
      skillLevel,
      avatarId: savedPhoto
        ? 'custom'
        : prof?.defaultAvatarId ?? getDefaultAvatarIdForPlayer(name, gender, customPlayers, skillLevel),
      customAvatarDataUrl: savedPhoto,
    };
  };

  const names = [
    {
      id: 'p_you',
      name: humanName,
      gender: humanGender,
      avatarId: humanAvatarId,
      customAvatarDataUrl: humanSavedPhoto,
      teamId: 'team1' as TeamId,
      isHuman: true,
    },
    { id: 'p_west', ...botMeta(pickedBots[0]), teamId: 'team2' as TeamId, isHuman: false },
    { id: 'p_partner', ...botMeta(pickedBots[1]), teamId: 'team1' as TeamId, isHuman: false },
    { id: 'p_east', ...botMeta(pickedBots[2]), teamId: 'team2' as TeamId, isHuman: false },
  ];

  const players: Player[] = names.map((meta, idx) => ({
    ...meta,
    hand: [],
    foot: [],
    personalDeck: personalDecks[idx],
    inFoot: false,
    hasOpened: false,
    bonusEarned: false,
  }));

  const starterIdx = dealerOffset % 4;

  return {
    status: 'CUT_DECK',
    roundNumber,
    maxRounds: roundNumber > 4 ? 5 : 4,
    targetScore: 10000,
    players,
    currentPlayerIndex: starterIdx,
    turnPhase: 'DRAW',
    discardPile: [],
    lastDiscardedBy: null,
    pileBlocked: false,
    teamOpened: { team1: false, team2: false },
    teamMelds: { team1: [], team2: [] },
    teamScores: { ...teamScores },
    teamNames: teamNames ? { ...teamNames } : undefined,
    roundHistory: [...roundHistory],
    lastActionText: `Round ${roundNumber} — Cut 22 cards from your personal deck.`,
    lastActionTextFr: `Manche ${roundNumber} — Coupez 22 cartes de votre paquet personnel.`,
    dealerOffset,
    cutResults: undefined,
    deckReshuffleCount: 0,
    deckReshuffleEvent: null,
    bonifieEvent: null,
  };
}

export function generateBotCutCount(): number {
  // ~22% chance to nail exact 22; otherwise realistic human spread around 18..26
  const roll = Math.random();
  if (roll < 0.22) return 22;
  const offsets = [-4, -3, -2, -1, 1, 2, 3, 4];
  const weights = [1, 2, 3, 4, 4, 3, 2, 1];
  const totalW = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * totalW;
  for (let i = 0; i < offsets.length; i += 1) {
    r -= weights[i];
    if (r <= 0) return 22 + offsets[i];
  }
  return 21;
}

/**
 * Resolves the Cut-22 phase for all 4 players (no center stock):
 * - Each player cuts from their personal deck aiming for 22 cards (2 piles of 11).
 * - Exact 22 earns +100 bonus for the round.
 * - <22 pulls missing cards from personal deck; >22 puts extra cards randomly back into personal deck.
 * - Left pile of 11 goes to player on left ((i + 1) % 4) as Hand; Right pile of 11 becomes player's Foot.
 * - Each player keeps the rest of their personal deck as their own draw pile during the round.
 */
export function resolveCutPhase(
  state: GameState,
  humanCutCountOrMap: number | Readonly<Record<number, number>>
): GameState {
  if (!state.players || state.players.length !== 4 || state.players.some((p) => p.personalDeck.length < 22)) {
    return state;
  }

  const next = structuredClone(state) as GameState;
  const clampCut = (val: number) => Math.max(10, Math.min(34, Math.round(val)));
  const cutCounts: number[] =
    typeof humanCutCountOrMap === 'number'
      ? [clampCut(humanCutCountOrMap), generateBotCutCount(), generateBotCutCount(), generateBotCutCount()]
      : [0, 1, 2, 3].map((seatIdx) => {
          const submitted = humanCutCountOrMap[seatIdx];
          return typeof submitted === 'number' && Number.isFinite(submitted)
            ? clampCut(submitted)
            : generateBotCutCount();
        });

  const leftPiles: Card[][] = [];
  const rightPiles: Card[][] = [];
  const cutResults: PlayerCutInfo[] = [];

  for (let i = 0; i < 4; i += 1) {
    const deck = next.players[i].personalDeck;
    const cutCount = cutCounts[i];
    const cutPile = deck.splice(0, cutCount);

    if (cutPile.length < 22) {
      const missing = 22 - cutPile.length;
      const pulled = deck.splice(0, missing);
      cutPile.push(...pulled);
    } else if (cutPile.length > 22) {
      const extra = cutPile.splice(22);
      for (const card of extra) {
        const insertIdx = Math.floor(Math.random() * (deck.length + 1));
        deck.splice(insertIdx, 0, card);
      }
    }

    // Split into 2 equal piles of 11: Left goes to player on left, Right becomes own Foot
    const left11 = cutPile.slice(0, 11);
    const right11 = cutPile.slice(11, 22);

    // Ensure neither 11-card pile is unrealistically clogged with 3s (cap at max 2 threes per pile)
    const rebalancePileThrees = (pile: Card[]) => {
      const threeIndices = pile.map((c, idx) => (isThreeCard(c) ? idx : -1)).filter((idx) => idx >= 0);
      while (threeIndices.length > 2) {
        const swapOutIdx = threeIndices.pop()!;
        const replacementIdx = deck.findIndex((c) => !isThreeCard(c));
        if (replacementIdx === -1) break;
        const [replacement] = deck.splice(replacementIdx, 1);
        const removedThree = pile[swapOutIdx];
        pile[swapOutIdx] = replacement;
        const insertAt = Math.floor(Math.random() * (deck.length + 1));
        deck.splice(insertAt, 0, removedThree);
      }
    };
    rebalancePileThrees(left11);
    rebalancePileThrees(right11);

    // Ensure every starting 11-card Hand (left11) has at least 1 wild card if available,
    // and ensure remaining personal deck keeps wilds well-spaced (no 20-card wild drought!)
    if (!left11.some(isWildCard)) {
      const deckWildIdx = deck.findIndex(isWildCard);
      const nonWildIdx = left11.findIndex((c) => !isWildCard(c) && !isThreeCard(c));
      if (deckWildIdx !== -1 && nonWildIdx !== -1) {
        const [pulledWild] = deck.splice(deckWildIdx, 1);
        const swappedNatural = left11[nonWildIdx];
        left11[nonWildIdx] = pulledWild;
        deck.push(swappedNatural);
      }
    }

    // Re-balance remaining personal deck so wilds & 3s stay evenly spaced throughout the draw stack
    next.players[i].personalDeck = shufflePersonalDeck(deck);

    leftPiles[i] = left11;
    rightPiles[i] = right11;

    const exactBonus = cutCount === 22;
    next.players[i].bonusEarned = exactBonus;
    cutResults.push({
      playerId: next.players[i].id,
      playerName: next.players[i].name,
      teamId: next.players[i].teamId,
      cutCount,
      bonusEarned: exactBonus,
    });
  }

  for (let i = 0; i < 4; i += 1) {
    const leftNeighborIdx = (i + 1) % 4;
    next.players[leftNeighborIdx].hand = sortCards(leftPiles[i], 'asc');
    next.players[i].foot = sortCards(rightPiles[i], 'asc');
    next.players[i].inFoot = false;
    next.players[i].hasOpened = false;
  }

  // Flip 1 initial non-3/non-wild card to start the discard pile, preferring a 46-card deck so counts stay even
  const starterIdx = (next.dealerOffset ?? 0) % 4;
  let discardSourceIdx = next.players.findIndex((p) => p.personalDeck.length >= 46);
  if (discardSourceIdx === -1) discardSourceIdx = (starterIdx + 3) % 4;
  const sourceDeck = next.players[discardSourceIdx].personalDeck;
  let firstDiscardIdx = sourceDeck.findIndex((c) => !isThreeCard(c) && !isWildCard(c));
  if (firstDiscardIdx === -1) firstDiscardIdx = 0;
  const [firstDiscard] = sourceDeck.splice(firstDiscardIdx, 1);

  const starterName = next.players[starterIdx].name;

  next.discardPile = [firstDiscard];
  next.lastDiscardedBy = null;
  next.pileBlocked = isThreeCard(firstDiscard);
  next.currentPlayerIndex = starterIdx;
  next.turnPhase = 'DRAW';
  next.cutResults = cutResults;
  next.lastActionText = `Round ${next.roundNumber} started! ${starterName}'s turn to draw.`;
  next.lastActionTextFr = `Manche ${next.roundNumber} commencée ! Au tour de ${starterName} de piger.`;

  return next;
}

export const MAX_DISCARD_RESHUFFLES_PER_ROUND = 2;

export function totalPersonalDeckCount(state: GameState): number {
  return state.players.reduce((sum, p) => sum + p.personalDeck.length, 0);
}

/**
 * True when all 4 personal decks are empty, there are cards beneath the top discard
 * card available to recycle, and the round has not exceeded the reshuffle safety cap.
 */
export function canReshuffleDiscardPile(state: GameState): boolean {
  return (
    totalPersonalDeckCount(state) === 0 &&
    state.discardPile.length > 1 &&
    (state.deckReshuffleCount ?? 0) < MAX_DISCARD_RESHUFFLES_PER_ROUND
  );
}

/**
 * Reshuffles all cards beneath the top discard card and deals them equally
 * round-robin across all 4 players' personal decks, keeping the top discard on the table.
 * Records a DeckReshuffleEvent on `state` and appends an EN/FR notice to `actionLog`.
 */
export function reshuffleDiscardPileIntoPersonalDecks(
  state: GameState,
  triggeredByIdx: number
): DeckReshuffleEvent | null {
  if (!canReshuffleDiscardPile(state)) return null;

  const topDiscard = state.discardPile[state.discardPile.length - 1];
  const pool = shufflePersonalDeck(state.discardPile.slice(0, -1));
  state.discardPile = [topDiscard];
  state.pileBlocked = isThreeCard(topDiscard);

  const safeStartIdx = ((triggeredByIdx % 4) + 4) % 4;
  const addedCounts: [number, number, number, number] = [0, 0, 0, 0];

  for (let i = 0; i < pool.length; i += 1) {
    const seatIdx = (safeStartIdx + i) % 4;
    state.players[seatIdx].personalDeck.push(pool[i]);
    addedCounts[seatIdx] += 1;
  }

  for (let seatIdx = 0; seatIdx < 4; seatIdx += 1) {
    state.players[seatIdx].personalDeck = shufflePersonalDeck(state.players[seatIdx].personalDeck);
  }

  const reshuffleNumber = (state.deckReshuffleCount ?? 0) + 1;
  state.deckReshuffleCount = reshuffleNumber;

  const minPerPlayer = Math.min(...addedCounts);
  const maxPerPlayer = Math.max(...addedCounts);
  const triggerPlayer = state.players[safeStartIdx];
  const triggeredByName = triggerPlayer?.name ?? 'Player';

  const event: DeckReshuffleEvent = {
    id: `reshuffle_r${state.roundNumber}_${reshuffleNumber}_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    cardsReshuffled: pool.length,
    perPlayerCounts: addedCounts,
    minPerPlayer,
    maxPerPlayer,
    reshuffleNumber,
    triggeredByName,
  };
  state.deckReshuffleEvent = event;

  const perPlayerEn =
    minPerPlayer === maxPerPlayer
      ? `${minPerPlayer} each`
      : `${minPerPlayer}–${maxPerPlayer} each`;
  const perPlayerFr =
    minPerPlayer === maxPerPlayer
      ? `${minPerPlayer} chacun`
      : `${minPerPlayer} à ${maxPerPlayer} chacun`;

  appendTableAction(state, {
    type: 'reshuffle',
    playerName: triggeredByName,
    teamId: triggerPlayer?.teamId ?? 'team1',
    textEn: `All personal decks ran empty — discard pile (${pool.length} cards) was reshuffled and equally placed into each player's deck (${perPlayerEn}).`,
    textFr: `Tous les paquets personnels étaient vides — la défausse (${pool.length} cartes) a été remélangée et distribuée également dans le paquet de chaque joueur (${perPlayerFr}).`,
  });

  return event;
}

export interface DrawCardsResult {
  drawn: Card[];
  borrowedFromNames: string[];
  reshuffleEvent: DeckReshuffleEvent | null;
}

/**
 * Draws `count` cards starting from the active player's personal deck.
 * - If their personal deck runs empty while other players still have cards, pulls remaining
 *   needed cards clockwise from the next available personal deck(s) and reports who was borrowed from.
 * - If all 4 personal decks run empty and cards remain beneath the top discard card, reshuffles
 *   the discard pile and distributes it equally across all 4 personal decks before finishing the draw.
 */
export function drawCardsForPlayerDetailed(
  state: GameState,
  playerIdx: number,
  count = 2
): DrawCardsResult {
  const drawn: Card[] = [];
  const borrowedFromNames: string[] = [];
  let reshuffleEvent: DeckReshuffleEvent | null = null;

  const pullFromDecks = () => {
    for (let offset = 0; offset < 4 && drawn.length < count; offset += 1) {
      const idx = (playerIdx + offset) % 4;
      const deck = state.players[idx].personalDeck;
      if (deck.length > 0) {
        const take = Math.min(count - drawn.length, deck.length);
        drawn.push(...deck.splice(0, take));
        if (offset > 0) {
          const donorName = state.players[idx].name;
          if (!borrowedFromNames.includes(donorName)) {
            borrowedFromNames.push(donorName);
          }
        }
      }
    }
  };

  pullFromDecks();

  if (drawn.length < count && canReshuffleDiscardPile(state)) {
    reshuffleEvent = reshuffleDiscardPileIntoPersonalDecks(state, playerIdx);
    if (reshuffleEvent) {
      pullFromDecks();
    }
  }

  return { drawn, borrowedFromNames, reshuffleEvent };
}

export function drawCardsForPlayer(state: GameState, playerIdx: number, count = 2): Card[] {
  return drawCardsForPlayerDetailed(state, playerIdx, count).drawn;
}

export function computeTeamRoundBreakdown(
  teamId: TeamId,
  players: Player[],
  melds: Meld[],
  wentOut: boolean,
  priorCumulative: number
): TeamRoundBreakdown {
  const teamPlayers = players.filter((p) => p.teamId === teamId);
  const { pure: pureCount, impure: impureCount } = getTeamCanastaCounts(melds);
  const purePoints = pureCount * 500;
  const impurePoints = impureCount * 300;
  const bonusCount = teamPlayers.filter((p) => p.bonusEarned).length;
  const bonusPoints = bonusCount * 100;
  const sortiePoints = wentOut ? 100 : 0;
  const isClassique = wentOut && pureCount >= 3 && impureCount >= 3;

  let meldedCardsPoints = 0;
  for (const m of melds) {
    for (const c of m.cards) {
      meldedCardsPoints += getCardPoints(c);
    }
  }

  let unmeldedPenaltyPoints = 0;
  for (const p of teamPlayers) {
    for (const c of p.hand) unmeldedPenaltyPoints += getUnmeldedCardPenalty(c);
    for (const c of p.foot) unmeldedPenaltyPoints += getUnmeldedCardPenalty(c);
  }

  const cartesPoints = meldedCardsPoints - unmeldedPenaltyPoints;
  const roundTotal = purePoints + impurePoints + bonusPoints + sortiePoints + cartesPoints;

  return {
    teamId,
    pureCount,
    purePoints,
    impureCount,
    impurePoints,
    bonusCount,
    bonusPoints,
    meldedCardsPoints,
    unmeldedPenaltyPoints,
    cartesPoints,
    sortiePoints,
    isClassique,
    roundTotal,
    cumulativeTotal: priorCumulative + roundTotal,
  };
}

/* ---------------- Smart Bot AI ---------------- */

export function appendTableAction(
  state: GameState,
  event: Omit<TableActionEvent, 'id'>
): void {
  const list = state.actionLog ? [...state.actionLog] : [];
  list.unshift({
    ...event,
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  });
  state.actionLog = list.slice(0, 30);
}

interface CompleteFootPlan {
  extensions: { meldId: string; rank: Rank; cards: Card[] }[];
  newMelds: { rank: Rank; cards: Card[] }[];
}

function runPlanCompleteFootEmpty(
  cards: Card[],
  existingMelds: Meld[],
  preferNewMeldsForWilds: boolean
): CompleteFootPlan | null {
  if (cards.some(isThreeCard)) return null;
  if (cards.length === 0) {
    return canTeamGoOut(existingMelds) ? { extensions: [], newMelds: [] } : null;
  }

  const simMelds: Meld[] = existingMelds.map((m) => ({ ...m, cards: [...m.cards] }));
  const extensions: { meldId: string; rank: Rank; cards: Card[] }[] = [];
  const newMelds: { rank: Rank; cards: Card[] }[] = [];

  const wilds = cards.filter(isWildCard);
  const byRank = new Map<Rank, Card[]>();
  for (const c of cards) {
    if (isWildCard(c)) continue;
    const arr = byRank.get(c.rank) || [];
    arr.push(c);
    byRank.set(c.rank, arr);
  }

  const addExtension = (meld: Meld, added: Card[]) => {
    if (added.length === 0) return;
    meld.cards.push(...added);
    const existing = extensions.find((e) => e.meldId === meld.id);
    if (existing) existing.cards.push(...added);
    else extensions.push({ meldId: meld.id, rank: meld.rank, cards: [...added] });
  };

  // Step 1: Place natural groups onto existing melds or form new melds
  const leftoverPairs: { rank: Rank; cards: Card[] }[] = [];
  const remainingWilds = [...wilds];

  for (const [rank, group] of byRank.entries()) {
    const incompletePure = simMelds.find(
      (m) => m.rank === rank && m.cards.length < 7 && m.cards.every((c) => !isWildCard(c))
    );
    const incompleteImpure = simMelds.find(
      (m) => m.rank === rank && m.cards.length < 7 && m.cards.some(isWildCard)
    );
    const completed = simMelds.find((m) => m.rank === rank && m.cards.length >= 7);

    // When we hold stray wilds that cannot fit on existing incomplete Impure melds,
    // allow pairs (2) or triples (3+) on completed/Pure ranks to form a fresh Impure meld to absorb wilds!
    if (preferNewMeldsForWilds && remainingWilds.length > 0 && group.length >= 3 && !incompleteImpure) {
      const nm = { rank, cards: [...group] };
      newMelds.push(nm);
      simMelds.push({ id: `sim_new_${rank}_${newMelds.length}`, rank, cards: nm.cards });
      continue;
    }
    if (preferNewMeldsForWilds && remainingWilds.length > 0 && group.length === 2 && !incompleteImpure) {
      leftoverPairs.push({ rank, cards: [...group] });
      continue;
    }

    // Prefer completing an incomplete meld first
    if (incompletePure) {
      addExtension(incompletePure, group);
    } else if (incompleteImpure) {
      addExtension(incompleteImpure, group);
    } else if (group.length >= 3) {
      // Can form a brand-new meld (which can also legally hold wilds if needed!)
      const nm = { rank, cards: [...group] };
      newMelds.push(nm);
      simMelds.push({ id: `sim_new_${rank}_${newMelds.length}`, rank, cards: nm.cards });
    } else if (completed) {
      // 1 or 2 naturals extend the already completed Canasta cleanly
      addExtension(completed, group);
    } else if (group.length === 2) {
      leftoverPairs.push({ rank, cards: [...group] });
    } else {
      // 1 natural card with NO existing meld of that rank on the table -> cannot empty!
      return null;
    }
  }

  // Step 2: Every leftover natural pair MUST be paired with 1 wild to form a valid 3-card Impure meld
  for (const pair of leftoverPairs) {
    if (remainingWilds.length === 0) {
      // If we reserved a pair in wild-absorption mode but didn't need it, attach it back to an existing meld if one exists
      const fallback = simMelds.find((m) => m.rank === pair.rank);
      if (fallback) {
        addExtension(fallback, pair.cards);
        continue;
      }
      return null;
    }
    const w = remainingWilds.shift()!;
    const nm = { rank: pair.rank, cards: [...pair.cards, w] };
    newMelds.push(nm);
    simMelds.push({ id: `sim_imp_${pair.rank}_${newMelds.length}`, rank: pair.rank, cards: nm.cards });
  }

  // Step 3: Place any remaining wilds ONLY onto:
  // (a) existing incomplete Impure melds (wCount > 0 && length < 7 && wCount < 3 && wCount + 1 < nCount)
  // (b) newly created melds (respecting wCount < 3 && wCount + 1 < nCount) — NEVER on Pure existing melds or completed Canastas!
  while (remainingWilds.length > 0) {
    let placed = false;

    // (a) Incomplete existing Impure melds first
    for (const m of simMelds) {
      if (m.id.startsWith('sim_')) continue;
      const wCount = m.cards.filter(isWildCard).length;
      const nCount = m.cards.filter((c) => !isWildCard(c)).length;
      if (wCount > 0 && m.cards.length < 7 && wCount < 3 && wCount + 1 < nCount) {
        const w = remainingWilds.shift()!;
        addExtension(m, [w]);
        placed = true;
        break;
      }
    }

    // (b) Newly created melds that are already Impure
    if (!placed) {
      for (const nm of newMelds) {
        const wCount = nm.cards.filter(isWildCard).length;
        const nCount = nm.cards.filter((c) => !isWildCard(c)).length;
        if (wCount > 0 && wCount < 3 && wCount + 1 < nCount) {
          nm.cards.push(remainingWilds.shift()!);
          placed = true;
          break;
        }
      }
    }

    // (c) Newly created 3+ natural melds (converting a new meld to Impure to absorb the stray wild)
    if (!placed) {
      for (const nm of newMelds) {
        const wCount = nm.cards.filter(isWildCard).length;
        const nCount = nm.cards.filter((c) => !isWildCard(c)).length;
        if (wCount < 3 && wCount + 1 < nCount) {
          nm.cards.push(remainingWilds.shift()!);
          placed = true;
          break;
        }
      }
    }

    if (!placed) return null;
  }

  if (!canTeamGoOut(simMelds)) return null;
  return { extensions, newMelds };
}

/**
 * Checks whether ALL cards in `cards` can be legally melded onto `existingMelds` or into new melds
 * so the player empties their Foot to 0 cards AND ends with >= 3 Pure + >= 3 Impure Canastas.
 * Respects every rule: NO 3s, NO wild on Pure melds, NO wild on completed 7+ Canastas, wilds < naturals (max 3).
 */
export function planCompleteFootEmpty(
  cards: Card[],
  existingMelds: Meld[]
): CompleteFootPlan | null {
  return (
    runPlanCompleteFootEmpty(cards, existingMelds, false) ??
    runPlanCompleteFootEmpty(cards, existingMelds, true)
  );
}

export interface TableSituationAnalysis {
  ownTeamId: TeamId;
  oppTeamId: TeamId;
  ownPure: number;
  ownImpure: number;
  ownTotalCanastas: number;
  ownCanGoOut: boolean;
  ownOpenPureCount: number;
  ownOpenImpureCount: number;
  oppPure: number;
  oppImpure: number;
  oppTotalCanastas: number;
  oppCanGoOut: boolean;
  oppMissingPure: boolean;
  oppMissingImpure: boolean;
  oppOpenPureCount: number;
  oppOpenImpureCount: number;
  oppMaxOpenPureSize: number;
  oppMaxOpenImpureSize: number;
  oppPureOneCardAway: boolean;
  oppPureOneCardAwayRanks: Rank[];
  oppImpureOneCardAway: boolean;
  ownUnpickedFeet: number;
  oppUnpickedFeet: number;
  oppUnopenedCount: number;
  oppMinFootCards: number;
  decksRemaining: number;
  ownCanBuildMoreCanastas: boolean;
  oppLikelyEndingSoon: boolean;
  oppEstimatedTotalPenalty: number;
}

/**
 * Estimates a player's unmelded negative points at round end.
 * When `exactActivePile` is true (e.g. a player inspecting their own hand), uses exact point penalties
 * for the active pile plus a fair ~15 pts/card estimate for an unseen untouched Foot.
 * When false (inspecting opponents), uses card counts + unopened risk without peeking at hidden card values.
 */
export function estimatePlayerUnmeldedPenalty(
  state: GameState,
  player: Player,
  exactActivePile: boolean
): number {
  if (exactActivePile) {
    const active = getActivePile(player);
    const activePts = active.reduce((s, c) => s + getUnmeldedCardPenalty(c), 0);
    const unseenFootPts = player.inFoot ? 0 : player.foot.length * 15;
    return activePts + unseenFootPts;
  }
  const unopenedExtra = hasPlayerOpened(state, player) ? 0 : 40;
  if (player.inFoot) {
    return player.foot.length * 12 + unopenedExtra;
  }
  return player.hand.length * 12 + player.foot.length * 15 + unopenedExtra;
}

/**
 * Holistic analysis of BOTH teams' tables, open melds, Pure/Impure progress,
 * 1-card-away Canasta threats, Foot status, and remaining personal deck cards.
 */
export function analyzeTableSituation(
  state: GameState,
  teamId: TeamId
): TableSituationAnalysis {
  const oppTeamId: TeamId = teamId === 'team1' ? 'team2' : 'team1';
  const ownMelds = state.teamMelds[teamId];
  const oppMelds = state.teamMelds[oppTeamId];

  const ownCounts = getTeamCanastaCounts(ownMelds);
  const oppCounts = getTeamCanastaCounts(oppMelds);

  const ownOpenPure = ownMelds.filter((m) => m.cards.length < 7 && !m.cards.some(isWildCard));
  const ownOpenImpure = ownMelds.filter((m) => m.cards.length < 7 && m.cards.some(isWildCard));
  const oppOpenPure = oppMelds.filter((m) => m.cards.length < 7 && !m.cards.some(isWildCard));
  const oppOpenImpure = oppMelds.filter((m) => m.cards.length < 7 && m.cards.some(isWildCard));

  const oppMaxOpenPureSize = oppOpenPure.reduce((mx, m) => Math.max(mx, m.cards.length), 0);
  const oppMaxOpenImpureSize = oppOpenImpure.reduce((mx, m) => Math.max(mx, m.cards.length), 0);

  const oppMissingPure = oppCounts.pure < 3;
  const oppMissingImpure = oppCounts.impure < 3;
  const oppPureOneCardAwayRanks = oppOpenPure
    .filter((m) => m.cards.length === 6)
    .map((m) => m.rank);
  const oppPureOneCardAway = oppMissingPure && oppPureOneCardAwayRanks.length > 0;
  const oppImpureOneCardAway =
    oppMissingImpure && oppOpenImpure.some((m) => m.cards.length === 6);

  const ownPlayers = state.players.filter((pl) => pl.teamId === teamId);
  const oppPlayers = state.players.filter((pl) => pl.teamId === oppTeamId);

  const ownUnpickedFeet = ownPlayers.filter((pl) => !pl.inFoot).length;
  const oppUnpickedFeet = oppPlayers.filter((pl) => !pl.inFoot).length;
  const oppUnopenedCount = oppPlayers.filter((pl) => !hasPlayerOpened(state, pl)).length;

  const oppInFootPlayers = oppPlayers.filter((pl) => pl.inFoot);
  const oppMinFootCards =
    oppInFootPlayers.length > 0
      ? Math.min(...oppInFootPlayers.map((pl) => pl.foot.length))
      : Infinity;

  const decksRemaining = totalPersonalDeckCount(state);
  const ownMaxActiveCards = ownPlayers.reduce(
    (mx, pl) => Math.max(mx, getActivePile(pl).length),
    0
  );
  const ownHasStrongOpenMeld =
    ownOpenPure.some((m) => m.cards.length >= 5) ||
    ownOpenImpure.some((m) => m.cards.length >= 5) ||
    (ownMaxActiveCards >= 4 && ownOpenPure.length + ownOpenImpure.length > 0);
  const ownCanBuildMoreCanastas =
    decksRemaining > 8 && (ownHasStrongOpenMeld || ownMaxActiveCards >= 6);

  const ownCanGoOut = canTeamGoOut(ownMelds);
  const oppCanGoOut = canTeamGoOut(oppMelds);

  const oppLikelyEndingSoon =
    (oppCanGoOut && oppMinFootCards <= 4) ||
    (oppCounts.pure === 2 && oppPureOneCardAway && oppCounts.impure >= 3 && oppMinFootCards <= 5) ||
    (oppCounts.impure === 2 && oppImpureOneCardAway && oppCounts.pure >= 3 && oppMinFootCards <= 5) ||
    decksRemaining <= 6;

  const oppEstimatedTotalPenalty = oppPlayers.reduce(
    (sum, pl) => sum + estimatePlayerUnmeldedPenalty(state, pl, false),
    0
  );

  return {
    ownTeamId: teamId,
    oppTeamId,
    ownPure: ownCounts.pure,
    ownImpure: ownCounts.impure,
    ownTotalCanastas: ownCounts.pure + ownCounts.impure,
    ownCanGoOut,
    ownOpenPureCount: ownOpenPure.length,
    ownOpenImpureCount: ownOpenImpure.length,
    oppPure: oppCounts.pure,
    oppImpure: oppCounts.impure,
    oppTotalCanastas: oppCounts.pure + oppCounts.impure,
    oppCanGoOut,
    oppMissingPure,
    oppMissingImpure,
    oppOpenPureCount: oppOpenPure.length,
    oppOpenImpureCount: oppOpenImpure.length,
    oppMaxOpenPureSize,
    oppMaxOpenImpureSize,
    oppPureOneCardAway,
    oppPureOneCardAwayRanks,
    oppImpureOneCardAway,
    ownUnpickedFeet,
    oppUnpickedFeet,
    oppUnopenedCount,
    oppMinFootCards,
    decksRemaining,
    ownCanBuildMoreCanastas,
    oppLikelyEndingSoon,
    oppEstimatedTotalPenalty,
  };
}

export interface PartnerGoOutAssessment {
  approved: boolean;
  threesInHand: number;
  threesPenalty: number;
  oppTotalCanastas: number;
  oppUnpickedFeet: number;
  exceptionKind: 'none' | 'opp_unpicked_foot' | 'few_opp_canastas' | 'decks_nearly_empty';
  partnerInFoot?: boolean;
  holdReason?: 'none' | 'partner_unpicked_foot' | 'threes_in_hand' | 'build_more_canastas';
  oppPureOneCardAway?: boolean;
  reasonEn: string;
  reasonFr: string;
}

/**
 * Evaluates whether `partnerIdx` should approve their teammate ending the round right now:
 * 1. NEVER approve ending the round if the partner has NOT picked up their Foot yet (causes hundreds of negative points),
 *    UNLESS the opposing team is in the same/worse situation and their negative points offset ours (or decks <= 4).
 * 2. Holding a 3 in hand costs -100 pts at round end and must normally be discarded ASAP before finishing,
 *    with exceptions for trapped opponent Foot, massive Canasta lead, urgent opponent 1-card-away threat, or empty decks.
 * 3. Two-team table awareness: if the opposing team is still missing a complete Pure Canasta AND our team can build more
 *    Canastas, keep going — UNLESS opponents are only 1 card away from completing a Pure Canasta (timing is crucial!).
 */
export function assessPartnerGoOutWithThrees(
  state: GameState,
  partnerIdx: number
): PartnerGoOutAssessment {
  const partner = state.players[partnerIdx];
  if (!partner) {
    return {
      approved: true,
      threesInHand: 0,
      threesPenalty: 0,
      oppTotalCanastas: 0,
      oppUnpickedFeet: 0,
      exceptionKind: 'none',
      partnerInFoot: true,
      holdReason: 'none',
      oppPureOneCardAway: false,
      reasonEn: 'Yes — go ahead and finish the round!',
      reasonFr: 'Oui — allez-y, terminez la manche !',
    };
  }

  const sit = analyzeTableSituation(state, partner.teamId);
  const ownCanastaPts = sit.ownPure * 500 + sit.ownImpure * 300;
  const oppCanastaPts = sit.oppPure * 500 + sit.oppImpure * 300;

  const activeCards = getActivePile(partner);
  const threesInHand = activeCards.filter(isThreeCard).length;
  const threesPenalty = threesInHand * 100;

  // RULE 1: Never end the round if partner has NOT picked up their Foot yet,
  // unless the opposing team is in the same/worse situation and their negative points offset ours!
  if (!partner.inFoot) {
    const partnerPenalty = estimatePlayerUnmeldedPenalty(state, partner, true);
    const offsetByOpponents =
      sit.oppUnpickedFeet >= 2 ||
      (sit.oppUnpickedFeet >= 1 && sit.oppEstimatedTotalPenalty >= partnerPenalty);

    if (offsetByOpponents) {
      return {
        approved: true,
        threesInHand,
        threesPenalty,
        oppTotalCanastas: sit.oppTotalCanastas,
        oppUnpickedFeet: sit.oppUnpickedFeet,
        exceptionKind: 'opp_unpicked_foot',
        partnerInFoot: false,
        holdReason: 'none',
        oppPureOneCardAway: sit.oppPureOneCardAway,
        reasonEn: `${partner.name}: "Yes! I haven't picked up my Foot yet, but ${
          sit.oppUnpickedFeet === 2
            ? "neither opponent has picked up theirs either"
            : "an opponent is trapped in the same Foot situation"
        } — their negative points offset ours, so finish now!"`,
        reasonFr: `${partner.name} : « Oui ! Je n'ai pas encore pris mon Pied, mais ${
          sit.oppUnpickedFeet === 2
            ? "les deux adversaires non plus"
            : "un adversaire est dans la même situation"
        } — leurs points négatifs compensent les nôtres, terminez maintenant ! »`,
      };
    }

    if (sit.decksRemaining <= 4 || (sit.oppCanGoOut && sit.oppMinFootCards <= 3)) {
      return {
        approved: true,
        threesInHand,
        threesPenalty,
        oppTotalCanastas: sit.oppTotalCanastas,
        oppUnpickedFeet: sit.oppUnpickedFeet,
        exceptionKind: 'decks_nearly_empty',
        partnerInFoot: false,
        holdReason: 'none',
        oppPureOneCardAway: sit.oppPureOneCardAway,
        reasonEn:
          sit.oppCanGoOut && sit.oppMinFootCards <= 3
            ? `${partner.name}: "Yes — finish right now! Opponents are about to go out anyway, so lock in the +100 sortie!"`
            : `${partner.name}: "Yes — I still haven't picked up my Foot, but the decks are almost empty, so lock in the +100 finish now!"`,
        reasonFr:
          sit.oppCanGoOut && sit.oppMinFootCards <= 3
            ? `${partner.name} : « Oui — terminez tout de suite ! Les adversaires sont sur le point de finir de toute façon, prenez le +100 ! »`
            : `${partner.name} : « Oui — je n'ai pas encore pris mon Pied, mais les paquets sont presque vides, terminez pour le +100 ! »`,
      };
    }

    return {
      approved: false,
      threesInHand,
      threesPenalty,
      oppTotalCanastas: sit.oppTotalCanastas,
      oppUnpickedFeet: sit.oppUnpickedFeet,
      exceptionKind: 'none',
      partnerInFoot: false,
      holdReason: 'partner_unpicked_foot',
      oppPureOneCardAway: sit.oppPureOneCardAway,
      reasonEn: `${partner.name}: "No, don't go out yet! I haven't picked up my Foot — ending now would cost us hundreds of negative points!"`,
      reasonFr: `${partner.name} : « Non, ne terminez pas encore ! Je n'ai pas encore pris mon Pied — finir maintenant nous coûterait des centaines de points négatifs ! »`,
    };
  }

  // RULE 2: Partner IS in Foot and has NO 3s -> check opponent Pure Canasta status & 1-card-away timing!
  if (threesInHand === 0) {
    // Crucial timing alert: opponents are missing a Pure Canasta, AND are only 1 card away from finishing one!
    if (sit.oppMissingPure && sit.oppPureOneCardAway) {
      return {
        approved: true,
        threesInHand: 0,
        threesPenalty: 0,
        oppTotalCanastas: sit.oppTotalCanastas,
        oppUnpickedFeet: sit.oppUnpickedFeet,
        exceptionKind: 'none',
        partnerInFoot: true,
        holdReason: 'none',
        oppPureOneCardAway: true,
        reasonEn: `${partner.name}: "Yes — finish RIGHT NOW! Opponents are only 1 card away from completing a Pure Canasta — timing is crucial!"`,
        reasonFr: `${partner.name} : « Oui — terminez TOUT DE SUITE ! Les adversaires ne sont qu'à 1 carte d'une Canasta Pure — le timing est crucial ! »`,
      };
    }

    // Opponents are missing a complete Pure Canasta (and NOT close to finishing their 3rd Pure), both already picked up
    // their Foot, and our team actively has strong open melds to build more Canastas without letting opponents catch up!
    const ownMaxActive = state.players
      .filter((pl) => pl.teamId === partner.teamId)
      .reduce((mx, pl) => Math.max(mx, getActivePile(pl).length), 0);
    const oppThreateningThirdPure =
      sit.oppPure === 2 && sit.oppMaxOpenPureSize >= 5 && sit.oppImpure >= 3;
    const ownAlreadyStackedAndLow = sit.ownTotalCanastas >= 7 && ownMaxActive <= 2;

    if (
      sit.oppMissingPure &&
      !sit.oppPureOneCardAway &&
      !oppThreateningThirdPure &&
      sit.oppUnpickedFeet === 0 &&
      sit.ownCanBuildMoreCanastas &&
      !ownAlreadyStackedAndLow &&
      sit.oppTotalCanastas < sit.ownTotalCanastas &&
      !sit.oppLikelyEndingSoon &&
      sit.decksRemaining > 8
    ) {
      return {
        approved: false,
        threesInHand: 0,
        threesPenalty: 0,
        oppTotalCanastas: sit.oppTotalCanastas,
        oppUnpickedFeet: sit.oppUnpickedFeet,
        exceptionKind: 'none',
        partnerInFoot: true,
        holdReason: 'build_more_canastas',
        oppPureOneCardAway: false,
        reasonEn: `${partner.name}: "Wait — keep going! Opponents still need ${3 - sit.oppPure} Pure Canasta${
          3 - sit.oppPure > 1 ? 's' : ''
        } (not 1 card away) and we can build more Canastas first!"`,
        reasonFr: `${partner.name} : « Continuons ! Il manque encore ${3 - sit.oppPure} Canasta${
          3 - sit.oppPure > 1 ? 's Pures' : ' Pure'
        } aux adversaires (aucune à 1 carte) et nous pouvons créer d'autres Canastas ! »`,
      };
    }

    return {
      approved: true,
      threesInHand: 0,
      threesPenalty: 0,
      oppTotalCanastas: sit.oppTotalCanastas,
      oppUnpickedFeet: sit.oppUnpickedFeet,
      exceptionKind: 'none',
      partnerInFoot: true,
      holdReason: 'none',
      oppPureOneCardAway: sit.oppPureOneCardAway,
      reasonEn: `${partner.name}: "Yes! We have ${sit.ownPure} Pure & ${sit.ownImpure} Impure — finish the round right away!"`,
      reasonFr: `${partner.name} : « Oui ! Nous avons ${sit.ownPure} Pure et ${sit.ownImpure} Impure — terminez la manche tout de suite ! »`,
    };
  }

  const threeLabelEn =
    threesInHand === 1 ? 'a 3 (-100)' : `${threesInHand} threes (-${threesPenalty})`;
  const threeLabelFr =
    threesInHand === 1 ? 'un 3 (-100)' : `${threesInHand} trois (-${threesPenalty})`;

  // Exception 1: One or both opponents haven't picked up their Foot yet -> massive negative points for them
  const trappedOppFootException =
    threesInHand === 1
      ? sit.oppUnpickedFeet >= 1
      : sit.oppUnpickedFeet === 2 || (sit.oppUnpickedFeet >= 1 && sit.oppTotalCanastas <= 2);

  if (trappedOppFootException) {
    return {
      approved: true,
      threesInHand,
      threesPenalty,
      oppTotalCanastas: sit.oppTotalCanastas,
      oppUnpickedFeet: sit.oppUnpickedFeet,
      exceptionKind: 'opp_unpicked_foot',
      partnerInFoot: true,
      holdReason: 'none',
      oppPureOneCardAway: sit.oppPureOneCardAway,
      reasonEn: `${partner.name}: "Yes! I'm holding ${threeLabelEn}, but ${
        sit.oppUnpickedFeet === 2
          ? "neither opponent has picked up their Foot yet"
          : "an opponent still hasn't picked up their Foot"
      } — end it now to hit them with huge negative points!"`,
      reasonFr: `${partner.name} : « Oui ! J'ai ${threeLabelFr}, mais ${
        sit.oppUnpickedFeet === 2
          ? "les deux adversaires n'ont pas encore pris leur Pied"
          : "un adversaire n'a pas encore pris son Pied"
      } — terminez maintenant pour leur infliger une énorme pénalité ! »`,
    };
  }

  // Exception 2: Opponents have very few Canastas so our Canasta/point lead compensates for the -100/3 penalty
  const fewOppCanastasException =
    threesInHand === 1
      ? sit.oppTotalCanastas <= 2 && ownCanastaPts - oppCanastaPts >= 1200 + threesPenalty
      : sit.oppTotalCanastas <= 1 && ownCanastaPts - oppCanastaPts >= 1500 + threesPenalty;

  if (fewOppCanastasException) {
    return {
      approved: true,
      threesInHand,
      threesPenalty,
      oppTotalCanastas: sit.oppTotalCanastas,
      oppUnpickedFeet: sit.oppUnpickedFeet,
      exceptionKind: 'few_opp_canastas',
      partnerInFoot: true,
      holdReason: 'none',
      oppPureOneCardAway: sit.oppPureOneCardAway,
      reasonEn: `${partner.name}: "Yes! I have ${threeLabelEn}, but the other team only has ${sit.oppTotalCanastas} Canasta${
        sit.oppTotalCanastas === 1 ? '' : 's'
      } — their lack of points easily compensates, so finish now!"`,
      reasonFr: `${partner.name} : « Oui ! J'ai ${threeLabelFr}, mais l'autre équipe n'a que ${sit.oppTotalCanastas} Canasta${
        sit.oppTotalCanastas === 1 ? '' : 's'
      } — notre avance compense largement, terminez maintenant ! »`,
    };
  }

  // Safety exception: Decks almost empty (<= 4 cards left) OR opponents are about to go out anyway -> secure +100 sortie!
  if (sit.decksRemaining <= 4 || (sit.oppCanGoOut && sit.oppMinFootCards <= 3)) {
    return {
      approved: true,
      threesInHand,
      threesPenalty,
      oppTotalCanastas: sit.oppTotalCanastas,
      oppUnpickedFeet: sit.oppUnpickedFeet,
      exceptionKind: 'decks_nearly_empty',
      partnerInFoot: true,
      holdReason: 'none',
      oppPureOneCardAway: sit.oppPureOneCardAway,
      reasonEn:
        sit.oppCanGoOut && sit.oppMinFootCards <= 3
          ? `${partner.name}: "Yes — I have ${threeLabelEn}, but opponents are about to finish anyway, so lock in the +100 now!"`
          : `${partner.name}: "Yes — I still have ${threeLabelEn}, but the decks are almost empty, so lock in the +100 finish now!"`,
      reasonFr:
        sit.oppCanGoOut && sit.oppMinFootCards <= 3
          ? `${partner.name} : « Oui — j'ai ${threeLabelFr}, mais les adversaires vont finir de toute façon, prenez le +100 ! »`
          : `${partner.name} : « Oui — j'ai encore ${threeLabelFr}, mais les paquets sont presque vides, terminez pour le +100 ! »`,
    };
  }

  // Default rule: Do NOT approve ending the round while holding a 3 (-100 penalty) — discard it ASAP first!
  return {
    approved: false,
    threesInHand,
    threesPenalty,
    oppTotalCanastas: sit.oppTotalCanastas,
    oppUnpickedFeet: sit.oppUnpickedFeet,
    exceptionKind: 'none',
    partnerInFoot: true,
    holdReason: 'threes_in_hand',
    oppPureOneCardAway: sit.oppPureOneCardAway,
    reasonEn: `${partner.name}: "No, wait a turn! I still have ${threeLabelEn} in hand — give me a chance to discard it ASAP before ending the round!"`,
    reasonFr: `${partner.name} : « Non, attends un tour ! J'ai encore ${threeLabelFr} en main — laisse-moi m'en débarrasser au plus vite avant de terminer ! »`,
  };
}

export function evaluateBotPartnerGoOutAnswer(
  state: GameState,
  partnerIdx: number
): { approved: boolean; reasonEn: string; reasonFr: string } {
  const assessment = assessPartnerGoOutWithThrees(state, partnerIdx);
  return {
    approved: assessment.approved,
    reasonEn: assessment.reasonEn,
    reasonFr: assessment.reasonFr,
  };
}

export function executeBotTurn(
  state: GameState,
  partnerGoOutDecision?: boolean
): GameState {
  const playerIdx = state.currentPlayerIndex;
  const player = state.players[playerIdx];
  if (!player || player.isHuman) return state;

  const partnerIdx = (playerIdx + 2) % 4;
  const partner = state.players[partnerIdx];

  // If this bot's partner is a human and hasn't been asked yet,
  // check table rules FIRST:
  //   1. Never ask a teammate to end the round if they haven't picked up their Foot yet,
  //      unless the opposing team's unpicked-Foot negative points offset ours (or decks <= 4).
  //   2. If opponents are missing a Pure Canasta (and NOT 1 card away) while we can still build
  //      more Canastas and opponents already picked up their Foot, keep going instead of asking early!
  if (partner?.isHuman && partnerGoOutDecision === undefined) {
    const sit = analyzeTableSituation(state, player.teamId);
    let shouldHoldOffAsking = false;

    if (!partner.inFoot) {
      const partnerPenalty = estimatePlayerUnmeldedPenalty(state, partner, true);
      const offsetByOpponents =
        sit.oppUnpickedFeet >= 2 ||
        (sit.oppUnpickedFeet >= 1 && sit.oppEstimatedTotalPenalty >= partnerPenalty);
      if (!offsetByOpponents && sit.decksRemaining > 4 && !(sit.oppCanGoOut && sit.oppMinFootCards <= 3)) {
        shouldHoldOffAsking = true;
      }
    } else {
      const ownMaxActive = state.players
        .filter((pl) => pl.teamId === player.teamId)
        .reduce((mx, pl) => Math.max(mx, getActivePile(pl).length), 0);
      const oppThreateningThirdPure =
        sit.oppPure === 2 && sit.oppMaxOpenPureSize >= 5 && sit.oppImpure >= 3;
      const ownAlreadyStackedAndLow = sit.ownTotalCanastas >= 7 && ownMaxActive <= 2;

      if (
        sit.oppMissingPure &&
        !sit.oppPureOneCardAway &&
        !oppThreateningThirdPure &&
        sit.oppUnpickedFeet === 0 &&
        sit.ownCanBuildMoreCanastas &&
        !ownAlreadyStackedAndLow &&
        sit.oppTotalCanastas < sit.ownTotalCanastas &&
        !sit.oppLikelyEndingSoon &&
        sit.decksRemaining > 8
      ) {
        shouldHoldOffAsking = true;
      }
    }

    if (!shouldHoldOffAsking) {
      const simulatedFinish = runBotTurnInternal(state, true);
      if (simulatedFinish.status === 'ROUND_SUMMARY' || simulatedFinish.status === 'GAME_OVER') {
        const pr = getPronouns(resolvePlayerGender(player));
        return {
          ...state,
          pendingGoOutRequest: {
            requesterIndex: playerIdx,
            requesterName: player.name,
            requesterGender: resolvePlayerGender(player),
            teamId: player.teamId,
          },
          lastActionText: `${player.name} can play ${pr.pos} last cards to finish the round and is asking you: Yes or No?`,
          lastActionTextFr: `${player.name} peut jouer ses dernières cartes pour terminer la manche et vous demande : Oui ou Non ?`,
        };
      }
    }
  }

  // Bots with a human partner respect the human's Yes/No answer; bots with a bot partner consult their bot partner
  // (respecting unpicked-Foot rule, opponent Pure Canasta 1-card-away timing, and 3-in-hand rule).
  const allowGoOut = partner?.isHuman
    ? partnerGoOutDecision === true
    : evaluateBotPartnerGoOutAnswer(state, partnerIdx).approved;

  const result = runBotTurnInternal(state, allowGoOut);
  result.pendingGoOutRequest = null;
  return result;
}

function runBotTurnInternal(state: GameState, allowGoOut: boolean): GameState {
  const playerIdx = state.currentPlayerIndex;
  const player = state.players[playerIdx];
  if (!player || player.isHuman) return state;

  const next = structuredClone(state) as GameState;
  next.pendingGoOutRequest = null;
  const p = next.players[playerIdx];
  const botSkill = resolvePlayerSkill(p);
  const isTopTier = botSkill === 'guru' || botSkill === 'expert';
  const teamId = p.teamId;
  const oppTeamId: TeamId = teamId === 'team1' ? 'team2' : 'team1';
  let actionSummaryEn = '';
  let actionSummaryFr = '';
  const meldDetailsEn: string[] = [];
  const meldDetailsFr: string[] = [];

  const beforePure = getTeamCanastaCounts(next.teamMelds[teamId]).pure;
  const beforeImpure = getTeamCanastaCounts(next.teamMelds[teamId]).impure;
  const wasPlayerOpenedBefore = hasPlayerOpened(next, p);
  const wasInFootBefore = p.inFoot;
  let pickedUpFootMidTurn = false;

  // Analyze BOTH teams' tables at the start of the turn
  const initialSit = analyzeTableSituation(next, teamId);

  // 1. DRAW PHASE (discard pile is never played while personal decks still have cards)
  const pickupCheck = canPickUpDiscardPile(next, p);
  const readyToGoOutBeforeDraw = p.inFoot && allowGoOut && canTeamGoOut(next.teamMelds[teamId]);
  // Do not sabotage an imminent Foot go-out OR pick up a massive pile right when opponents are about to end the round
  const shouldTakePile =
    pickupCheck.allowed &&
    !(readyToGoOutBeforeDraw && next.discardPile.length > 4) &&
    !(isTopTier && initialSit.oppLikelyEndingSoon && next.discardPile.length > 5 && p.inFoot) &&
    (next.discardPile.length >= 3 || hasPlayerOpened(next, p) || pickupCheck.matchingNaturals.length >= 2);

  if (shouldTakePile && next.discardPile.length > 0) {
    const pileCards = [...next.discardPile];
    const topCard = pileCards[pileCards.length - 1];
    next.discardPile = [];
    next.pileBlocked = false;

    const playerWasOpen = hasPlayerOpened(next, p);
    const matchingIds = new Set(pickupCheck.matchingNaturals.map((c) => c.id));
    const extraOpeningMelds = !playerWasOpen ? (pickupCheck.openingMelds ?? []) : [];
    const extraOpeningIds = new Set(extraOpeningMelds.flatMap((m) => m.cards.map((c) => c.id)));
    const activePile = p.inFoot ? p.foot : p.hand;
    const removedMatching = activePile.filter((c) => matchingIds.has(c.id));
    const remainingActive = activePile.filter((c) => !matchingIds.has(c.id) && !extraOpeningIds.has(c.id));

    const meldCards = [...removedMatching, topCard];
    placeOpeningMeldsOnTeamTable(next.teamMelds[teamId], [
      { rank: topCard.rank, cards: meldCards },
      ...extraOpeningMelds,
    ]);

    const restPile = pileCards.slice(0, -1);
    const updatedActive = sortCards([...remainingActive, ...restPile], 'asc');
    if (p.inFoot) p.foot = updatedActive;
    else p.hand = updatedActive;

    if (!playerWasOpen) {
      p.hasOpened = true;
      next.teamOpened[teamId] = true;
    }
    if (!p.inFoot && p.hand.length === 0) {
      p.inFoot = true;
      pickedUpFootMidTurn = true;
    }

    appendTableAction(next, {
      type: 'pile',
      playerName: p.name,
      teamId,
      textEn: `${p.name} picked up the discard pile (${pileCards.length} cards) with ${topCard.rank}s`,
      textFr: `${p.name} a ramassé la défausse (${pileCards.length} cartes) avec des ${topCard.rank}`,
    });

    actionSummaryEn = `${p.name} took pile (${pileCards.length})`;
    actionSummaryFr = `${p.name} a pris la pile (${pileCards.length})`;
  } else {
    const { drawn, borrowedFromNames, reshuffleEvent } = drawCardsForPlayerDetailed(
      next,
      playerIdx,
      2
    );
    if (drawn.length === 0) {
      // All 4 personal decks are exhausted and no discard reshuffle/pickup is possible -> end & score round cleanly
      return finalizeRound(
        next,
        null,
        `Round ${next.roundNumber} ended because all 4 personal decks ran out with no discard pickup (${p.name}'s turn).`,
        `Manche ${next.roundNumber} terminée : les 4 paquets personnels sont épuisés sans ramassage (tour de ${p.name}).`
      );
    }
    if (p.inFoot) p.foot = sortCards([...p.foot, ...drawn], 'asc');
    else p.hand = sortCards([...p.hand, ...drawn], 'asc');
    const pPronouns = getPronouns(resolvePlayerGender(p));
    if (reshuffleEvent) {
      actionSummaryEn = `Discard pile reshuffled into all 4 decks · ${p.name} drew ${drawn.length}`;
      actionSummaryFr = `Défausse remélangée dans les 4 paquets · ${p.name} a pigé ${drawn.length}`;
    } else if (borrowedFromNames.length > 0) {
      actionSummaryEn = `${p.name}'s deck ran empty — drew ${drawn.length} from ${borrowedFromNames.join(' & ')}'s deck`;
      actionSummaryFr = `Paquet de ${p.name} vide — a pigé ${drawn.length} du paquet de ${borrowedFromNames.join(' & ')}`;
    } else {
      actionSummaryEn = `${p.name} drew ${drawn.length} from ${pPronouns.pos} deck`;
      actionSummaryFr = `${p.name} a pigé ${drawn.length}`;
    }
  }

  // 2. MELD PHASE
  const activeCards = () => (p.inFoot ? p.foot : p.hand);
  const setActiveCards = (cards: Card[]) => {
    if (p.inFoot) p.foot = sortCards(cards, 'asc');
    else p.hand = sortCards(cards, 'asc');
  };

  // Every player must open individually with 1 Pure + 1 Impure meeting the team's round threshold,
  // even if their teammate has already opened.
  if (!hasPlayerOpened(next, p)) {
    const threshold = getOpeningThreshold(next.teamScores[teamId]);
    const planned = findBestBotOpeningMelds(activeCards(), threshold);
    if (planned.length > 0) {
      const usedIds = new Set(planned.flatMap((m) => m.cards.map((c) => c.id)));
      const remainingCount = activeCards().length - usedIds.size;
      const canFinishOpening = allowGoOut && canTeamGoOut(next.teamMelds[teamId]);
      if (!(p.inFoot && remainingCount <= 1 && !canFinishOpening)) {
        setActiveCards(activeCards().filter((c) => !usedIds.has(c.id)));
        const openRanks = planned.map((nm) => `${nm.cards.length}×${nm.rank}`);
        placeOpeningMeldsOnTeamTable(next.teamMelds[teamId], planned);
        p.hasOpened = true;
        next.teamOpened[teamId] = true;
        meldDetailsEn.push(`opened (${openRanks.join(', ')})`);
        meldDetailsFr.push(`ouvert (${openRanks.join(', ')})`);
      }
    }
  }

  // Helper to apply a full-foot empty plan when bot can legally go out right now to 0 cards!
  const tryExecuteFullGoOutPlan = (): boolean => {
    if (!p.inFoot || !allowGoOut) return false;
    const plan = planCompleteFootEmpty(activeCards(), next.teamMelds[teamId]);
    if (!plan) return false;

    for (const ext of plan.extensions) {
      const target = next.teamMelds[teamId].find((m) => m.id === ext.meldId);
      if (target) {
        target.cards.push(...ext.cards);
        meldDetailsEn.push(`+${ext.cards.length} ${ext.rank}s`);
        meldDetailsFr.push(`+${ext.cards.length} ${ext.rank}`);
      }
    }
    for (const nm of plan.newMelds) {
      next.teamMelds[teamId].push({
        id: `meld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        rank: nm.rank,
        cards: nm.cards,
      });
      meldDetailsEn.push(`${nm.cards.length}×${nm.rank}`);
      meldDetailsFr.push(`${nm.cards.length}×${nm.rank}`);
    }
    p.foot = [];
    return true;
  };

  // Only extend existing melds and lay down new melds once THIS player has opened
  if (hasPlayerOpened(next, p)) {
    const checkFootTransition = () => {
      if (!p.inFoot && p.hand.length === 0) {
        p.inFoot = true;
        pickedUpFootMidTurn = true;
      }
    };
    checkFootTransition();

    // First check if bot is already in Foot and can empty ALL cards to 0 right now!
    let finishedByPlan = tryExecuteFullGoOutPlan();

    const runBotMeldPass = () => {
      const passSit = analyzeTableSituation(next, teamId);
      const oppTableRanks = new Set(next.teamMelds[oppTeamId].map((m) => m.rank));

      // CRITICAL DEADLOCK & FAST-FINISH LOGIC:
      // 1. If in Foot and not emptying to 0 this turn, keep >= 2 cards before Discard so we always discard a dead card.
      // 2. When already at 3 Pure + 3 Impure in Foot and holding dead cards (3s, unmelded ranks, stranded wilds),
      //    keep at least 1 MELDABLE card in hand so after discarding the dead card, we end the turn holding a clean
      //    meldable card and can finish on the very next turn!
      const footReserve = () => (p.inFoot ? 2 : 0);
      const countDeadCardsInFoot = (cards: Card[]) => {
        const tableRanks = new Set(next.teamMelds[teamId].map((m) => m.rank));
        const hasOpenImpure = next.teamMelds[teamId].some((m) => {
          const w = m.cards.filter(isWildCard).length;
          const n = m.cards.filter((c) => !isWildCard(c)).length;
          return w > 0 && m.cards.length < 7 && w < 3 && w + 1 < n;
        });
        const naturalPairs = cards.some(
          (c) => !isThreeCard(c) && !isWildCard(c) && cards.filter((x) => x.rank === c.rank).length >= 2
        );
        return cards.filter((c) => {
          if (isThreeCard(c)) return true;
          if (isWildCard(c)) return !hasOpenImpure && !naturalPairs;
          if (tableRanks.has(c.rank)) return false;
          const sameRank = cards.filter((x) => !isWildCard(x) && x.rank === c.rank).length;
          if (sameRank >= 3) return false;
          if (sameRank === 2 && cards.some(isWildCard)) return false;
          return true;
        }).length;
      };
      const shouldKeepMeldableCardForNextTurn = (afterRemoveCards: Card[]) => {
        if (!p.inFoot || !allowGoOut || !canTeamGoOut(next.teamMelds[teamId])) return false;
        const deadCount = countDeadCardsInFoot(afterRemoveCards);
        const meldableCount = afterRemoveCards.length - deadCount;
        // Never meld away our very last meldable card if we still have dead cards to discard!
        return deadCount >= 1 && meldableCount === 0;
      };

      // 1. Extend existing melds with matching naturals
      //    Guru/Expert & Intermediate prioritize incomplete Pure melds (+500) first and save 3+ naturals from
      //    already-completed Canastas so they launch brand-new +500 Pure Canastas!
      const teamCounts = getTeamCanastaCounts(next.teamMelds[teamId]);
      const needPure = teamCounts.pure < 3;
      const needImpure = teamCounts.impure < 3;
      const sortedMeldsForExt =
        botSkill === 'beginner'
          ? [...next.teamMelds[teamId]]
          : [...next.teamMelds[teamId]].sort((a, b) => {
              const aInc = a.cards.length < 7 ? 0 : 1;
              const bInc = b.cards.length < 7 ? 0 : 1;
              if (aInc !== bInc) return aInc - bInc;
              if (aInc === 0) {
                const aIsImpure = a.cards.some(isWildCard);
                const bIsImpure = b.cards.some(isWildCard);
                // Guru/Expert always prioritize incomplete Pure melds (+500) over Impure (+300) when building Pure
                if ((needPure || isTopTier) && aIsImpure !== bIsImpure) {
                  if (isTopTier || !needImpure) {
                    return aIsImpure ? 1 : -1;
                  }
                }
                const aWanted = (aIsImpure && needImpure) || (!aIsImpure && needPure) ? 0 : 1;
                const bWanted = (bIsImpure && needImpure) || (!bIsImpure && needPure) ? 0 : 1;
                if (aWanted !== bWanted) return aWanted - bWanted;
              }
              return b.cards.length - a.cards.length;
            });

      const urgentFootPickup = !p.inFoot && activeCards().length <= 4;
      const urgentGoOut = p.inFoot && allowGoOut && canTeamGoOut(next.teamMelds[teamId]);

      for (const meld of sortedMeldsForExt) {
        const matching = activeCards().filter((c) => !isWildCard(c) && c.rank === meld.rank);
        // Save 3+ naturals from already-completed Canastas (7+ cards) to start a brand-new +500 Pure Canasta
        // instead of adding mere card points onto an already-finished Canasta — unless emptying Hand to pick up Foot or closing!
        const preserveForNewPure =
          !urgentFootPickup && !urgentGoOut
            ? isTopTier
              ? meld.cards.length >= 7 && (teamCounts.pure < 6 || passSit.decksRemaining > 8)
              : botSkill === 'intermediate'
                ? meld.cards.length >= 7 && teamCounts.pure < 4
                : false
            : false;
        if (matching.length >= 3 && preserveForNewPure) continue;
        let addedForMeld = 0;
        for (const card of matching) {
          const cur = activeCards();
          if (p.inFoot && cur.length - 1 < footReserve()) break;
          if (!p.inFoot && cur.length === 0) break;
          const remainingAfter = cur.filter((c) => c.id !== card.id);
          if (shouldKeepMeldableCardForNextTurn(remainingAfter)) break;
          meld.cards.push(card);
          setActiveCards(remainingAfter);
          addedForMeld += 1;
          checkFootTransition();
        }
        if (addedForMeld > 0) {
          meldDetailsEn.push(`+${addedForMeld} ${meld.rank}s`);
          meldDetailsFr.push(`+${addedForMeld} ${meld.rank}`);
        }
      }

      // 2. Create new natural Pure melds (3+ of same rank) — ALWAYS preferred over Impure!
      const byRank = new Map<Rank, Card[]>();
      for (const c of activeCards()) {
        if (isThreeCard(c) || isWildCard(c)) continue;
        const arr = byRank.get(c.rank) || [];
        arr.push(c);
        byRank.set(c.rank, arr);
      }

      // Prioritize larger natural sets (closer to +500 Pure Canasta) and higher-point ranks (A, K-10 before 4-7)
      // so Foot reserve limits or imminent round ends always bank/shed the highest-value Pure melds first.
      const sortedNewPureEntries = Array.from(byRank.entries()).sort((a, b) => {
        if (b[1].length !== a[1].length) return b[1].length - a[1].length;
        return getCardPoints(b[1][0]) - getCardPoints(a[1][0]);
      });

      for (const [rank, cards] of sortedNewPureEntries) {
        if (cards.length >= 3) {
          const minLeft = footReserve();
          const maxCanPlay = activeCards().length - minLeft;
          const toPlay = cards.slice(0, Math.min(cards.length, maxCanPlay));
          if (toPlay.length >= 3) {
            const usedIds = new Set(toPlay.map((c) => c.id));
            const remainingAfter = activeCards().filter((c) => !usedIds.has(c.id));
            if (shouldKeepMeldableCardForNextTurn(remainingAfter)) continue;
            next.teamMelds[teamId].push({
              id: `meld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              rank,
              cards: toPlay,
            });
            setActiveCards(remainingAfter);
            meldDetailsEn.push(`${toPlay.length}×${rank}`);
            meldDetailsFr.push(`${toPlay.length}×${rank}`);
            checkFootTransition();
          }
        }
      }

      // Helper: Add wilds to incomplete melds that ALREADY started Impure (wCount > 0 && length < 7)
      // When onlyFinishingCanasta is true, only spends a wild if it completes a 6->7 card Canasta immediately (+300)!
      const extendExistingImpureWithWilds = (onlyFinishingCanasta = false) => {
        const impureTargets = isTopTier
          ? [...next.teamMelds[teamId]].sort((a, b) => b.cards.length - a.cards.length)
          : next.teamMelds[teamId];

        for (const meld of impureTargets) {
          if (onlyFinishingCanasta && meld.cards.length !== 6) continue;
          // Beginners are cautious with extra wilds on existing melds unless holding 2+ wilds,
          // EXCEPT when emptying Hand to pick up Foot or trying to finish the round in Foot!
          while (meld.cards.length < 7) {
            if (onlyFinishingCanasta && meld.cards.length !== 6) break;
            const needWildShedNow =
              (!p.inFoot && activeCards().length <= 4) ||
              (p.inFoot && canTeamGoOut(next.teamMelds[teamId]));
            if (botSkill === 'beginner' && !needWildShedNow && activeCards().filter(isWildCard).length < 2) break;
            const wCount = meld.cards.filter(isWildCard).length;
            const nCount = meld.cards.filter((c) => !isWildCard(c)).length;
            if (!(wCount > 0 && wCount < 3 && wCount + 1 < nCount)) break;
            // Sort wilds descending when opponents might end soon (shed -50 Joker onto table first!)
            const availWilds = activeCards()
              .filter(isWildCard)
              .sort((a, b) =>
                passSit.oppLikelyEndingSoon
                  ? getCardPoints(b) - getCardPoints(a)
                  : getCardPoints(a) - getCardPoints(b)
              );
            const wild = availWilds[0];
            if (!wild) break;
            const currentLen = activeCards().length;
            if (currentLen - 1 < footReserve()) break;
            const remainingAfter = activeCards().filter((c) => c.id !== wild.id);
            if (shouldKeepMeldableCardForNextTurn(remainingAfter)) break;
            const preNaturals = nCount;
            const preWilds = wCount;
            meld.cards.push(wild);
            if (meld.cards.length >= 7) {
              meld.bonified = false;
            }
            const bonifieEv = applyBonifieIfTriggered(next, meld, preNaturals, preWilds, [wild], p);
            setActiveCards(remainingAfter);
            const wTag = wild.rank === 'JOKER' ? 'J' : '2';
            if (bonifieEv) {
              meldDetailsEn.push(`J’investis sur les ${meld.rank}`);
              meldDetailsFr.push(`J’investis sur les ${meld.rank}`);
            } else {
              meldDetailsEn.push(`+${wTag} on ${meld.rank}s`);
              meldDetailsFr.push(`+${wTag} sur ${meld.rank}`);
            }
            checkFootTransition();
          }
        }
      };

      // Guru/Expert snipe immediate 6->7 Impure Canasta completions (+300) first
      if (isTopTier) {
        extendExistingImpureWithWilds(true);
      }

      // 3. Start an Impure meld (2 naturals + 1 wild) ONLY with Pure-first discipline!
      //    Hold onto natural pairs to give ourselves a much better chance to draw a 3rd natural for +500 Pure Canastas,
      //    instead of blindly converting every natural pair into an Impure meld (+300)!
      //    CRITICAL: Never block emptying Hand into Foot or emptying Foot to end the round!
      const countsAfterNaturals = getTeamCanastaCounts(next.teamMelds[teamId]);
      const openImpureCount = next.teamMelds[teamId].filter(
        (m) => m.cards.length < 7 && m.cards.some(isWildCard)
      ).length;
      const impureTracks = countsAfterNaturals.impure + openImpureCount;
      const wildsInHandCount = activeCards().filter(isWildCard).length;
      const emptiesHandToFootDirectly = !p.inFoot && activeCards().length <= 5 && activeCards().length >= 3;
      const tryingToCloseFoot = p.inFoot && allowGoOut && canTeamGoOut(next.teamMelds[teamId]);

      const endgameWildRescue =
        botSkill !== 'beginner' &&
        (passSit.oppLikelyEndingSoon || passSit.decksRemaining <= 6) &&
        activeCards().some((c) => c.rank === 'JOKER' || c.rank === '2');

      const shouldCreateImpure =
        wildsInHandCount > 0 &&
        (impureTracks < 3 ||
          emptiesHandToFootDirectly ||
          tryingToCloseFoot ||
          endgameWildRescue ||
          (countsAfterNaturals.pure >= 3 &&
            countsAfterNaturals.pure >= countsAfterNaturals.impure &&
            !passSit.oppLikelyEndingSoon &&
            passSit.decksRemaining > 8 &&
            impureTracks < 5));

      if (shouldCreateImpure) {
        const currentByRank = new Map<Rank, Card[]>();
        for (const c of activeCards()) {
          if (isThreeCard(c) || isWildCard(c)) continue;
          const arr = currentByRank.get(c.rank) || [];
          arr.push(c);
          currentByRank.set(c.rank, arr);
        }

        // Prefer turning a pair whose rank opponents are ALREADY melding into an Impure meld
        // (since finding 5 more naturals of that contested rank for a Pure Canasta is harder!),
        // keeping uncontested pairs free to grow into +500 Pure Canastas.
        const pairEntries = Array.from(currentByRank.entries());
        if (isTopTier) {
          pairEntries.sort((a, b) => {
            const aContested = oppTableRanks.has(a[0]) ? 1 : 0;
            const bContested = oppTableRanks.has(b[0]) ? 1 : 0;
            if (aContested !== bContested) return bContested - aContested;
            return getCardPoints(b[1][0]) - getCardPoints(a[1][0]);
          });
        }

        // Cap new Impure melds so we don't burn multiple natural pairs in a single turn once we already have 2+ Impure tracks
        const maxNewImpureThisTurn =
          botSkill === 'beginner'
            ? 1
            : impureTracks < 2
              ? 2
              : 1;

        let createdImpureThisTurn = 0;
        for (const [rank, cards] of pairEntries) {
          if (createdImpureThisTurn >= maxNewImpureThisTurn) break;
          // Stop once we've satisfied the 3 Impure tracks unless emptying Hand into Foot, closing Foot, or strong Pure count
          const curOpenImpure = next.teamMelds[teamId].filter(
            (m) => m.cards.length < 7 && m.cards.some(isWildCard)
          ).length;
          const curImpureTracks = getTeamCanastaCounts(next.teamMelds[teamId]).impure + curOpenImpure;
          if (
            curImpureTracks >= 3 &&
            !emptiesHandToFootDirectly &&
            !tryingToCloseFoot &&
            !endgameWildRescue &&
            !(countsAfterNaturals.pure >= 3 && countsAfterNaturals.pure >= countsAfterNaturals.impure)
          ) {
            break;
          }

          if (cards.length === 2 && !next.teamMelds[teamId].some((m) => m.rank === rank && m.cards.length < 7)) {
            // Prefer using a Joker (-50) if opponents might end soon, otherwise 2 (-20)
            const availWilds = activeCards()
              .filter(isWildCard)
              .sort((a, b) =>
                passSit.oppLikelyEndingSoon
                  ? getCardPoints(b) - getCardPoints(a)
                  : getCardPoints(a) - getCardPoints(b)
              );
            const wild = availWilds[0];
            if (wild) {
              const currentLen = activeCards().length;
              if (currentLen - 3 >= footReserve()) {
                const usedIds = new Set([cards[0].id, cards[1].id, wild.id]);
                const remainingAfter = activeCards().filter((c) => !usedIds.has(c.id));
                if (shouldKeepMeldableCardForNextTurn(remainingAfter)) continue;
                next.teamMelds[teamId].push({
                  id: `meld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  rank,
                  cards: [cards[0], cards[1], wild],
                });
                setActiveCards(remainingAfter);
                meldDetailsEn.push(`2×${rank}+${wild.rank === 'JOKER' ? 'J' : '2'}`);
                meldDetailsFr.push(`2×${rank}+${wild.rank === 'JOKER' ? 'J' : '2'}`);
                createdImpureThisTurn += 1;
                checkFootTransition();
              }
            }
          }
        }
      }

      // 4. Add remaining wilds to incomplete Impure melds closest to completion
      //    (especially critical when opponents may end soon so wilds score +50/+20 instead of -50/-20!)
      extendExistingImpureWithWilds(false);
    };

    if (!finishedByPlan) {
      runBotMeldPass();

      // Re-check if bot can now finish to 0 cards (e.g., just completed 3rd Pure/Impure or just picked up Foot!)
      if (p.inFoot && p.foot.length > 0) {
        finishedByPlan = tryExecuteFullGoOutPlan();
      }

      if (!finishedByPlan && pickedUpFootMidTurn && p.inFoot && p.foot.length > 0) {
        runBotMeldPass();
        finishedByPlan = tryExecuteFullGoOutPlan();
        const pr = getPronouns(resolvePlayerGender(p));
        meldDetailsEn.push(`picked up ${pr.pos} Foot & kept playing`);
        meldDetailsFr.push('a pris son Pied et continué');
      }
    }

    if (meldDetailsEn.length > 0) {
      actionSummaryEn += ` · ${meldDetailsEn.join(', ')}`;
      actionSummaryFr += ` · ${meldDetailsFr.join(', ')}`;
    }
  }

  // Record opening, Pure/Impure Canastas, and notable melds in actionLog
  if (!wasPlayerOpenedBefore && hasPlayerOpened(next, p)) {
    appendTableAction(next, {
      type: 'open',
      playerName: p.name,
      teamId,
      textEn: `${p.name} opened (${meldDetailsEn[0] ?? 'melds'})!`,
      textFr: `${p.name} a ouvert (${meldDetailsFr[0] ?? 'jeux'}) !`,
    });
  }
  const afterCounts = getTeamCanastaCounts(next.teamMelds[teamId]);
  if (afterCounts.pure > beforePure) {
    const diff = afterCounts.pure - beforePure;
    appendTableAction(next, {
      type: 'pure',
      playerName: p.name,
      teamId,
      textEn: `${p.name} completed ${diff > 1 ? `${diff} Pure Canastas` : 'a Pure Canasta (+500)'}!`,
      textFr: `${p.name} a complété ${diff > 1 ? `${diff} Canastas Pures` : 'une Canasta Pure (+500)'} !`,
    });
  }
  if (afterCounts.impure > beforeImpure) {
    const diff = afterCounts.impure - beforeImpure;
    appendTableAction(next, {
      type: 'impure',
      playerName: p.name,
      teamId,
      textEn: `${p.name} completed ${diff > 1 ? `${diff} Impure Canastas` : 'an Impure Canasta (+300)'}!`,
      textFr: `${p.name} a complété ${diff > 1 ? `${diff} Canastas Impures` : 'une Canasta Impure (+300)'} !`,
    });
  }

  // Check if bot legally emptied Foot to 0 cards by melding (and teammate approved)
  if (p.inFoot && p.foot.length === 0 && allowGoOut && canTeamGoOut(next.teamMelds[teamId])) {
    return finalizeRound(
      next,
      p,
      `${p.name} finished Round ${next.roundNumber} by melding all remaining Foot cards (${actionSummaryEn}) — 0 cards left!`,
      `${p.name} a terminé la manche ${next.roundNumber} en étalant ses dernières cartes du Pied (${actionSummaryFr}) — 0 carte !`
    );
  }

  // 3. SMART DISCARD PHASE (full two-team table awareness, Pure pair protection, & smart wild shedding)
  // Batch 3 Rule: A player can NEVER discard their last card in Foot to end the round, nor end with a card in hand!
  const cardsToChoose = activeCards();
  if (cardsToChoose.length > 0 && !(p.inFoot && cardsToChoose.length === 1)) {
    const discardSit = analyzeTableSituation(next, teamId);
    const teamRanksOnTable = new Set(next.teamMelds[teamId].map((m) => m.rank));
    const oppIncompleteMelds = next.teamMelds[oppTeamId].filter((m) => m.cards.length < 7);
    const oppPureOneCardAwaySet = new Set(discardSit.oppPureOneCardAwayRanks);
    const oppNearCompleteRanks = new Set(
      oppIncompleteMelds.filter((m) => m.cards.length >= 4).map((m) => m.rank)
    );
    const oppIncompleteRanks = new Set(oppIncompleteMelds.map((m) => m.rank));
    const oppVisibleRankCounts = new Map<Rank, number>();
    for (const m of next.teamMelds[oppTeamId]) {
      const natCount = m.cards.filter((c) => !isWildCard(c)).length;
      oppVisibleRankCounts.set(m.rank, (oppVisibleRankCounts.get(m.rank) ?? 0) + natCount);
    }
    const readyToEnd = p.inFoot && canTeamGoOut(next.teamMelds[teamId]);
    const botOpened = hasPlayerOpened(next, p);

    const hasOpenImpureSlot = next.teamMelds[teamId].some((m) => {
      const w = m.cards.filter(isWildCard).length;
      const n = m.cards.filter((c) => !isWildCard(c)).length;
      return w > 0 && m.cards.length < 7 && w < 3 && w + 1 < n;
    });
    const hasGrowableImpureMeld = next.teamMelds[teamId].some((m) => {
      const w = m.cards.filter(isWildCard).length;
      return w > 0 && m.cards.length < 7 && w < 3;
    });
    const hasNaturalPair = cardsToChoose.some(
      (c) =>
        !isThreeCard(c) &&
        !isWildCard(c) &&
        cardsToChoose.filter((x) => x.rank === c.rank).length >= 2
    );

    // Only keep wilds if there is genuine potential to create or complete an Impure Canasta
    // (or player hasn't opened yet and opponents aren't about to end the round).
    const hasImpureCanastaPotential =
      (!botOpened && !discardSit.oppLikelyEndingSoon) ||
      hasOpenImpureSlot ||
      (hasGrowableImpureMeld && discardSit.decksRemaining > 8 && !discardSit.oppLikelyEndingSoon) ||
      (hasNaturalPair &&
        discardSit.decksRemaining > 10 &&
        !discardSit.oppLikelyEndingSoon &&
        (discardSit.ownImpure + discardSit.ownOpenImpureCount < 3 || discardSit.ownPure >= 3));

    const sortedDiscardCandidates = [...cardsToChoose].sort((a, b) => {
      const scoreDiscard = (c: Card) => {
        // 3s are ALWAYS dead weight (-100 penalty) -> discard immediately!
        if (c.rank === '3') return -1000;

        if (isWildCard(c)) {
          // Near the end when the opposing team is likely to end/win the round soon:
          // discard unmeldable wilds urgently (Jokers -50 FIRST, then 2s -20) to slash negative points!
          if (discardSit.oppLikelyEndingSoon && !readyToEnd) {
            return -280 - getCardPoints(c);
          }
          // If in Foot trying to finish and wild has NO open impure meld AND NO natural pair -> shed highest-penalty wild first!
          if (readyToEnd && !hasOpenImpureSlot && !hasNaturalPair) {
            return -240 - getCardPoints(c);
          }
          // After opening, do NOT hoard stranded wilds when there is no realistic Impure Canasta potential
          // OR when holding <= 3 cards in Hand trying to pick up our 11-card Foot!
          if (
            botOpened &&
            !hasOpenImpureSlot &&
            !hasNaturalPair &&
            (!p.inFoot && cardsToChoose.length <= 3)
          ) {
            return -190 - getCardPoints(c);
          }
          if (botOpened && !hasImpureCanastaPotential && (p.inFoot || discardSit.decksRemaining <= 16)) {
            return -190 - getCardPoints(c);
          }
          return 250 + getCardPoints(c);
        }

        const countSame = cardsToChoose.filter((x) => x.rank === c.rank).length;
        const onOurTable = teamRanksOnTable.has(c.rank);
        // Defensive discard-pile protection ONLY matters when personal decks are nearly empty (<= 4 cards left),
        // because under Rimouski rules the discard pile cannot be picked up while personal decks still have cards!
        const pileSoonPlayable = discardSit.decksRemaining <= 4;
        const helpsOpponent = !pileSoonPlayable
          ? 0
          : isTopTier
            ? oppPureOneCardAwaySet.has(c.rank)
              ? 140
              : oppNearCompleteRanks.has(c.rank)
                ? 75
                : oppIncompleteRanks.has(c.rank)
                  ? 28
                  : 0
            : botSkill === 'intermediate'
              ? oppPureOneCardAwaySet.has(c.rank)
                ? 75
                : oppNearCompleteRanks.has(c.rank)
                  ? 35
                  : oppIncompleteRanks.has(c.rank)
                    ? 10
                    : 0
              : 0;

        if (readyToEnd) {
          // When trying to go out in Foot, KEEP cards that match our existing melds and discard highest-point dead singletons first!
          if (onOurTable) return 140 + getCardPoints(c);
          if (countSame === 1) return -180 - getCardPoints(c) + helpsOpponent;
          return -40 + countSame * 25 - getCardPoints(c) * 0.5 + helpsOpponent;
        }

        // If opponents are likely to end the round very soon, shed dead high-point singletons (A/K/Q/J/10)
        // FIRST (even if unopened!) so we slash negative hand penalties!
        if (discardSit.oppLikelyEndingSoon && !onOurTable && countSame === 1) {
          return -120 - getCardPoints(c) + helpsOpponent;
        }

        // While this player has NOT opened yet, prioritize holding pairs/triples (to build 1 Pure + 1 Impure) over singletons on teammate's melds
        if (!botOpened) {
          return countSame * 46 + getCardPoints(c) * 1.4 + (onOurTable ? 8 : 0) + helpsOpponent;
        }

        if (botSkill === 'beginner') {
          // Beginner doesn't read opponent melds and values pairs less consistently
          return (onOurTable ? 18 : 0) + countSame * 10 + getCardPoints(c);
        }

        // Protect cards matching incomplete Pure melds AND hold natural pairs strongly so bots create more Pure Canastas (+500)!
        const currentCounts = getTeamCanastaCounts(next.teamMelds[teamId]);
        const stillNeedsPure = currentCounts.pure < 3;
        const pureBehindImpure = currentCounts.pure <= currentCounts.impure;
        const onIncompletePure = next.teamMelds[teamId].some(
          (m) => m.rank === c.rank && m.cards.length < 7 && !m.cards.some(isWildCard)
        );
        const onIncompleteAny = next.teamMelds[teamId].some(
          (m) => m.rank === c.rank && m.cards.length < 7
        );
        const tableKeepBonus = onIncompletePure && (stillNeedsPure || isTopTier)
          ? isTopTier
            ? 80
            : 55
          : onIncompleteAny
            ? 42
            : onOurTable
              ? 16
              : 0;
        const pairWeight =
          stillNeedsPure || pureBehindImpure
            ? isTopTier
              ? 52
              : 38
            : isTopTier
              ? 38
              : 28;

        // Dead-rank & late-round high-point singleton shedding:
        // If a card is a singleton NOT on our table, and opponents already hold 5+ naturals of that rank
        // (making it nearly impossible for us to build a new Pure Canasta) OR decks are winding down (<= 20)
        // / opponents already hold 4+ Canastas, discard higher-penalty dead cards (A -20, K-10 -10) before 4-7 (-5)!
        const oppExhaustedRank = (oppVisibleRankCounts.get(c.rank) ?? 0) >= 5;
        const lateOrPressured =
          discardSit.decksRemaining <= 20 || discardSit.oppTotalCanastas >= 4 || p.inFoot;
        const deadSingletonPenalty =
          !onOurTable && countSame === 1 && (oppExhaustedRank || lateOrPressured)
            ? (oppExhaustedRank ? -26 : -10) - getCardPoints(c) * (isTopTier ? 1.4 : 0.9)
            : getCardPoints(c) * (countSame >= 2 ? 0.6 : -0.3);

        return tableKeepBonus + countSame * pairWeight + deadSingletonPenalty + helpsOpponent;
      };
      return scoreDiscard(a) - scoreDiscard(b);
    });

    // Beginner occasionally picks the 2nd-best non-3 discard candidate for casual variety,
    // EXCEPT when trying to empty Hand into Foot, trying to finish the round in Foot, or when the 2nd card is meldable on our table!
    const allowBeginnerDiscardNoise =
      botSkill === 'beginner' &&
      !readyToEnd &&
      !(!p.inFoot && cardsToChoose.length <= 4) &&
      sortedDiscardCandidates.length >= 2 &&
      sortedDiscardCandidates[0].rank !== '3' &&
      !isWildCard(sortedDiscardCandidates[1]) &&
      !(
        !teamRanksOnTable.has(sortedDiscardCandidates[0].rank) &&
        teamRanksOnTable.has(sortedDiscardCandidates[1].rank)
      );
    const discardCard =
      allowBeginnerDiscardNoise && Math.random() < 0.3
        ? sortedDiscardCandidates[1]
        : sortedDiscardCandidates[0];
    setActiveCards(cardsToChoose.filter((c) => c.id !== discardCard.id));
    next.discardPile.push(discardCard);
    next.lastDiscardedBy = p.name;
    next.pileBlocked = isThreeCard(discardCard);

    const cardLabel = formatCardShort(discardCard);
    actionSummaryEn += ` · discarded ${cardLabel}`;
    actionSummaryFr += ` · défaussé ${cardLabel}`;

    // Hand -> Foot transition after discarding last Hand card (picks up Foot, plays next turn)
    if (!p.inFoot && p.hand.length === 0) {
      p.inFoot = true;
      const pr = getPronouns(resolvePlayerGender(p));
      actionSummaryEn += ` (picked up ${pr.pos} Foot for next turn)`;
      actionSummaryFr += ` (ramasse son Pied au prochain tour)`;
    }
  } else if (p.inFoot && cardsToChoose.length === 1) {
    const pr = getPronouns(resolvePlayerGender(p));
    actionSummaryEn += ` · kept ${pr.pos} last card`;
    actionSummaryFr += ` · garde sa dernière carte`;
  }

  if (!wasInFootBefore && p.inFoot) {
    const pr = getPronouns(resolvePlayerGender(p));
    appendTableAction(next, {
      type: 'foot',
      playerName: p.name,
      teamId,
      directContinuation: pickedUpFootMidTurn,
      textEn: pickedUpFootMidTurn
        ? `${p.name} picked up ${pr.pos} 11-card Foot and kept playing!`
        : `${p.name} picked up ${pr.pos} 11-card Foot!`,
      textFr: pickedUpFootMidTurn
        ? `${p.name} a ramassé son Pied de 11 cartes et continue à jouer !`
        : `${p.name} a ramassé son Pied de 11 cartes !`,
    });
  }

  // Advance turn
  next.currentPlayerIndex = (next.currentPlayerIndex + 1) % 4;
  next.turnPhase = 'DRAW';
  next.lastActionText = actionSummaryEn;
  next.lastActionTextFr = actionSummaryFr;

  // If all 4 personal decks just ran empty, immediately reshuffle & equally deal the discard pile into each deck
  if (totalPersonalDeckCount(next) === 0) {
    if (canReshuffleDiscardPile(next)) {
      const reshuffled = reshuffleDiscardPileIntoPersonalDecks(next, next.currentPlayerIndex);
      if (reshuffled) {
        const perEn =
          reshuffled.minPerPlayer === reshuffled.maxPerPlayer
            ? `${reshuffled.minPerPlayer} each`
            : `${reshuffled.minPerPlayer}–${reshuffled.maxPerPlayer} each`;
        const perFr =
          reshuffled.minPerPlayer === reshuffled.maxPerPlayer
            ? `${reshuffled.minPerPlayer} chacun`
            : `${reshuffled.minPerPlayer} à ${reshuffled.maxPerPlayer} chacun`;
        next.lastActionText = `All personal decks ran empty — discard pile (${reshuffled.cardsReshuffled} cards) reshuffled equally (${perEn}).`;
        next.lastActionTextFr = `Paquets personnels vides — défausse (${reshuffled.cardsReshuffled} cartes) remélangée également (${perFr}).`;
      }
    } else if (next.discardPile.length <= 1) {
      // Safety check: if all personal decks AND discard are exhausted, end round cleanly
      return finalizeRound(
        next,
        null,
        `Round ${next.roundNumber} ended because all personal decks were exhausted (${actionSummaryEn}).`,
        `Manche ${next.roundNumber} terminée : tous les paquets personnels sont épuisés (${actionSummaryFr}).`
      );
    }
  }

  return next;
}

function findBestBotOpeningMelds(
  cards: Card[],
  threshold: number,
  existingPureCount = 0
): { rank: Rank; cards: Card[] }[] {
  const byRank = new Map<Rank, Card[]>();
  const wilds: Card[] = [];
  for (const c of cards) {
    if (isThreeCard(c)) continue;
    if (isWildCard(c)) wilds.push(c);
    else {
      const arr = byRank.get(c.rank) || [];
      arr.push(c);
      byRank.set(c.rank, arr);
    }
  }

  // Sort wilds descending by points (50-pt Jokers first, then 20-pt 2s) to reach high opening thresholds cleanly
  const remainingWilds = [...wilds].sort((a, b) => getCardPoints(b) - getCardPoints(a));

  const pureCandidates: { rank: Rank; cards: Card[]; pts: number; isPure: boolean }[] = [];
  const impureCandidates: { rank: Rank; cards: Card[]; pts: number; isPure: boolean }[] = [];
  const pairs: [Rank, Card[]][] = [];

  for (const [rank, naturals] of byRank.entries()) {
    if (naturals.length >= 3) {
      const pts = naturals.reduce((s, c) => s + getCardPoints(c), 0);
      pureCandidates.push({ rank, cards: [...naturals], pts, isPure: true });
    } else if (naturals.length === 2) {
      pairs.push([rank, naturals]);
    }
  }

  // Must have at least 1 Pure meld (either from hand or mandatory pile pickup) AND at least 1 wild for an Impure meld
  if (pureCandidates.length + existingPureCount < 1 || remainingWilds.length === 0) {
    return [];
  }

  // Pure-first opening discipline:
  // Convert ONLY the single best natural pair into the required 1 Impure opening meld first,
  // preserving remaining natural pairs in hand so they can become +500 Pure Canastas!
  pairs.sort((a, b) => getCardPoints(b[1][0]) - getCardPoints(a[1][0]));
  const unusedPairs: [Rank, Card[]][] = [...pairs];
  if (unusedPairs.length > 0 && remainingWilds.length > 0) {
    const [rank, naturals] = unusedPairs.shift()!;
    const w = remainingWilds.shift()!;
    const group = [...naturals, w];
    impureCandidates.push({
      rank,
      cards: group,
      pts: group.reduce((s, c) => s + getCardPoints(c), 0),
      isPure: false,
    });
  }

  // If no pairs existed, convert a spare 3+ natural group into the required 1 Impure meld while keeping at least 1 Pure meld
  if (impureCandidates.length === 0 && pureCandidates.length + existingPureCount >= 2 && remainingWilds.length > 0) {
    pureCandidates.sort((a, b) => b.cards.length - a.cards.length || b.pts - a.pts);
    const target = pureCandidates[0];
    const w = remainingWilds.shift()!;
    target.cards.push(w);
    target.pts += getCardPoints(w);
    target.isPure = false;
    impureCandidates.push(pureCandidates.shift()!);
  }

  if (pureCandidates.length + existingPureCount < 1 || impureCandidates.length < 1) {
    return [];
  }

  pureCandidates.sort((a, b) => b.pts - a.pts);
  impureCandidates.sort((a, b) => b.pts - a.pts);

  const chosenPure: { rank: Rank; cards: Card[]; pts: number }[] = [];
  const chosenImpure: { rank: Rank; cards: Card[]; pts: number }[] = [];
  let sum = 0;

  // Always include at least 1 Pure (if not already provided) and 1 Impure meld
  if (existingPureCount === 0) {
    const firstPure = pureCandidates.shift()!;
    chosenPure.push(firstPure);
    sum += firstPure.pts;
  }
  const firstImpure = impureCandidates.shift()!;
  chosenImpure.push(firstImpure);
  sum += firstImpure.pts;

  // Step A: Add any remaining Pure melds first to reach threshold without wasting wilds!
  for (const m of [...pureCandidates]) {
    if (sum >= threshold) break;
    chosenPure.push(m);
    sum += m.pts;
  }

  // Step B: If STILL below threshold, add extra wilds onto the already-Impure meld (up to max 3 wilds & wilds < naturals)
  for (const m of chosenImpure) {
    while (sum < threshold && remainingWilds.length > 0) {
      const nCount = m.cards.filter((c) => !isWildCard(c)).length;
      const wCount = m.cards.filter(isWildCard).length;
      if (wCount < 3 && wCount + 1 < nCount) {
        const w = remainingWilds.shift()!;
        m.cards.push(w);
        m.pts += getCardPoints(w);
        sum += getCardPoints(w);
      } else {
        break;
      }
    }
  }

  // Step C: If STILL below threshold, convert additional natural pairs with remaining wilds ONLY as needed to hit threshold
  while (sum < threshold && unusedPairs.length > 0 && remainingWilds.length > 0) {
    const [rank, naturals] = unusedPairs.shift()!;
    const w = remainingWilds.shift()!;
    const group = [...naturals, w];
    const pts = group.reduce((s, c) => s + getCardPoints(c), 0);
    chosenImpure.push({ rank, cards: group, pts });
    sum += pts;
  }

  // Step D: Last resort if STILL below threshold: upgrade a spare Pure meld beyond the required 1 Pure with remaining wilds
  while (sum < threshold && remainingWilds.length > 0 && chosenPure.length + existingPureCount > 1) {
    const spare = chosenPure.pop()!;
    const w = remainingWilds.shift()!;
    spare.cards.push(w);
    spare.pts += getCardPoints(w);
    sum += getCardPoints(w);
    while (sum < threshold && remainingWilds.length > 0) {
      const nCount = spare.cards.filter((c) => !isWildCard(c)).length;
      const wCount = spare.cards.filter(isWildCard).length;
      if (wCount < 3 && wCount + 1 < nCount) {
        const extraW = remainingWilds.shift()!;
        spare.cards.push(extraW);
        spare.pts += getCardPoints(extraW);
        sum += getCardPoints(extraW);
      } else {
        break;
      }
    }
    chosenImpure.push(spare);
  }

  if (sum < threshold) return [];
  return [...chosenPure, ...chosenImpure].map((m) => ({ rank: m.rank, cards: m.cards }));
}

export function finalizeRound(
  state: GameState,
  wentOutPlayer: Player | null,
  actionEn: string,
  actionFr: string
): GameState {
  const next = structuredClone(state) as GameState;
  const wentOutTeamId = wentOutPlayer?.teamId ?? null;

  const t1Breakdown = computeTeamRoundBreakdown(
    'team1',
    next.players,
    next.teamMelds.team1,
    wentOutTeamId === 'team1',
    next.teamScores.team1
  );
  const t2Breakdown = computeTeamRoundBreakdown(
    'team2',
    next.players,
    next.teamMelds.team2,
    wentOutTeamId === 'team2',
    next.teamScores.team2
  );

  const winnerTeamId: TeamId =
    wentOutTeamId ?? (t1Breakdown.roundTotal >= t2Breakdown.roundTotal ? 'team1' : 'team2');

  next.teamScores.team1 = t1Breakdown.cumulativeTotal;
  next.teamScores.team2 = t2Breakdown.cumulativeTotal;

  const leftoverPlayers: PlayerLeftoverInfo[] = next.players.map((pl) => {
    const sortedHand = sortCards(pl.hand, 'asc');
    const sortedFoot = sortCards(pl.foot, 'asc');
    const penaltyPoints =
      sortedHand.reduce((s, c) => s + getUnmeldedCardPenalty(c), 0) +
      sortedFoot.reduce((s, c) => s + getUnmeldedCardPenalty(c), 0);
    return {
      playerId: pl.id,
      playerName: pl.name,
      gender: resolvePlayerGender(pl),
      teamId: pl.teamId,
      hand: sortedHand,
      foot: sortedFoot,
      penaltyPoints,
    };
  });

  const cut22Players = next.players.filter((p) => p.bonusEarned).map((p) => p.name);
  const footOpenedPlayers = next.players.filter((p) => p.inFoot).map((p) => p.name);

  const record: RoundRecord = {
    roundNumber: next.roundNumber,
    winnerTeamId,
    wentOutPlayerName: wentOutPlayer ? wentOutPlayer.name : '—',
    wentOutTeamId,
    finishReason: wentOutPlayer ? 'went_out' : 'decks_exhausted',
    finishSummaryEn: actionEn,
    finishSummaryFr: actionFr,
    team1: t1Breakdown,
    team2: t2Breakdown,
    leftoverPlayers,
    cut22Players,
    footOpenedPlayers,
  };
  next.roundHistory.push(record);
  next.lastActionText = actionEn;
  next.lastActionTextFr = actionFr;

  const reachedTarget =
    next.teamScores.team1 >= next.targetScore || next.teamScores.team2 >= next.targetScore;
  // Rare real-world Canasta case: if Round 4 finishes and NEITHER team reached 10,000 pts,
  // unlock a deciding 5th round so a team can finish the match properly.
  if (!reachedTarget && next.roundNumber === 4) {
    next.maxRounds = Math.max(next.maxRounds, 5);
  }
  const finishedAllRounds = next.roundNumber >= next.maxRounds;

  if (reachedTarget || finishedAllRounds) {
    next.status = 'GAME_OVER';
  } else {
    next.status = 'ROUND_SUMMARY';
  }
  return next;
}

/**
 * Computes a deterministic, rule-accurate strategic hint for the active human player.
 * Considers opening thresholds, Pure (+500) / Impure (+300) Canasta completions,
 * Hand-to-Foot pickups, teammate/opponent status for finishing the round, and safe discards.
 */
export function computeStrategicHint(state: GameState, playerIdx = 0): PlayerHint {
  const player = state.players[playerIdx];
  const partnerIdx = (playerIdx + 2) % 4;
  const partner = state.players[partnerIdx];
  const teamId = player.teamId;
  const oppTeamId: TeamId = teamId === 'team1' ? 'team2' : 'team1';
  const active = getActivePile(player);
  const teamMelds = state.teamMelds[teamId];
  const oppMelds = state.teamMelds[oppTeamId];
  const ownCounts = getTeamCanastaCounts(teamMelds);
  const oppCounts = getTeamCanastaCounts(oppMelds);
  const sit = analyzeTableSituation(state, teamId);
  const oppUnpickedFeet = sit.oppUnpickedFeet;

  if (state.turnPhase === 'DRAW') {
    return {
      category: 'draw',
      titleEn: 'Draw 2 Cards First',
      titleFr: 'Pigez 2 cartes d’abord',
      detailEn: 'Tap "Draw 2 Cards" from your personal deck to start your turn, then check for melds.',
      detailFr: 'Touchez « Piger 2 cartes » de votre paquet personnel pour commencer votre tour.',
      cardIds: [],
    };
  }

  // Helper to suggest the best single discard
  const buildBestDiscardHint = (prefixEn?: string, prefixFr?: string): PlayerHint => {
    const teamRanks = new Set(teamMelds.map((m) => m.rank));
    const oppIncompleteRanks = new Set(oppMelds.filter((m) => m.cards.length < 7).map((m) => m.rank));
    const oppPureOneCardAwaySet = new Set(sit.oppPureOneCardAwayRanks);
    const readyToEnd = player.inFoot && canTeamGoOut(teamMelds);
    const playerOpened = hasPlayerOpened(state, player);
    const hasOpenImpureSlot = teamMelds.some((m) => {
      const w = m.cards.filter(isWildCard).length;
      const n = m.cards.filter((c) => !isWildCard(c)).length;
      return w > 0 && m.cards.length < 7 && w < 3 && w + 1 < n;
    });
    const hasGrowableImpureMeld = teamMelds.some((m) => {
      const w = m.cards.filter(isWildCard).length;
      return w > 0 && m.cards.length < 7 && w < 3;
    });
    const hasPair = active.some(
      (c) => !isThreeCard(c) && !isWildCard(c) && active.filter((x) => x.rank === c.rank).length >= 2
    );
    const hasImpurePotential =
      (!playerOpened && !sit.oppLikelyEndingSoon) ||
      hasOpenImpureSlot ||
      (hasGrowableImpureMeld && sit.decksRemaining > 8 && !sit.oppLikelyEndingSoon) ||
      (hasPair &&
        sit.decksRemaining > 10 &&
        !sit.oppLikelyEndingSoon &&
        (sit.ownImpure + sit.ownOpenImpureCount < 3 || sit.ownPure >= 3));

    if (player.inFoot && active.length === 1) {
      return {
        category: 'discard',
        titleEn: 'Keep Last Foot Card & End Turn',
        titleFr: 'Gardez votre dernière carte et finissez le tour',
        detailEn: `You cannot discard your last Foot card (${formatCardShort(active[0])}). Keep it until next turn so you can meld out to 0 cards.`,
        detailFr: `Vous ne pouvez pas défausser votre dernière carte (${formatCardShort(active[0])}). Gardez-la jusqu'au prochain tour.`,
        cardIds: [],
      };
    }

    const sorted = [...active].sort((a, b) => {
      const score = (c: Card) => {
        if (c.rank === '3') return -1000;
        if (isWildCard(c)) {
          if (sit.oppLikelyEndingSoon && !readyToEnd) return -280 - getCardPoints(c);
          if (readyToEnd && !hasOpenImpureSlot && !hasPair) return -240 - getCardPoints(c);
          if (playerOpened && !hasImpurePotential && (player.inFoot || sit.decksRemaining <= 16)) {
            return -190 - getCardPoints(c);
          }
          return 250 + getCardPoints(c);
        }
        const same = active.filter((x) => x.rank === c.rank).length;
        const onTable = teamRanks.has(c.rank);
        const helpsOpp = oppPureOneCardAwaySet.has(c.rank)
          ? 120
          : oppIncompleteRanks.has(c.rank)
            ? 24
            : 0;
        if (readyToEnd) {
          if (onTable) return 140 + getCardPoints(c);
          if (same === 1) return -180 + getCardPoints(c) + helpsOpp;
          return -40 + same * 25 + getCardPoints(c) + helpsOpp;
        }
        if (sit.oppLikelyEndingSoon && playerOpened && !onTable && same === 1) {
          return -120 - getCardPoints(c) + helpsOpp;
        }
        return (onTable ? 35 : 0) + same * 38 + getCardPoints(c) + helpsOpp;
      };
      return score(a) - score(b);
    });

    const best = sorted[0];
    if (!best) {
      return {
        category: 'discard',
        titleEn: 'End Turn',
        titleFr: 'Fin du tour',
        detailEn: 'No playable cards left.',
        detailFr: 'Aucune carte jouable.',
        cardIds: [],
      };
    }

    const label = formatCardShort(best);
    if (best.rank === '3') {
      return {
        category: 'discard',
        titleEn: `Discard ${label} (-100 penalty card)`,
        titleFr: `Défaussez ${label} (carte de -100 pts)`,
        detailEn: `${prefixEn ? `${prefixEn} ` : ''}Always discard 3s early — keeping a 3 costs -100 pts at round end and can never be melded.`,
        detailFr: `${prefixFr ? `${prefixFr} ` : ''}Défaussez toujours vos 3 rapidement : ils coûtent -100 pts en fin de manche et ne s'étalent jamais.`,
        cardIds: [best.id],
      };
    }

    if (isWildCard(best)) {
      const penPts = getUnmeldedCardPenalty(best);
      return {
        category: 'discard',
        titleEn: `Shed Wild ${label} (-${penPts} pts risk)`,
        titleFr: `Défaussez le wild ${label} (risque -${penPts} pts)`,
        detailEn: `${prefixEn ? `${prefixEn} ` : ''}${
          sit.oppLikelyEndingSoon
            ? `Opponents may end the round soon — discard ${label} now to avoid -${penPts} negative points.`
            : `No Impure Canasta slot for ${label} right now — shed it to avoid getting caught with -${penPts} negative points.`
        }`,
        detailFr: `${prefixFr ? `${prefixFr} ` : ''}${
          sit.oppLikelyEndingSoon
            ? `L'autre équipe risque de terminer bientôt — défaussez ${label} pour éviter -${penPts} points négatifs.`
            : `Aucun jeu Impur disponible pour ${label} — défaussez-le pour réduire les points négatifs (-${penPts} pts).`
        }`,
        cardIds: [best.id],
      };
    }

    return {
      category: 'discard',
      titleEn: `Best Discard: ${label}`,
      titleFr: `Meilleure défausse : ${label}`,
      detailEn: `${prefixEn ? `${prefixEn} ` : ''}Discard ${label} (${getCardPoints(best)} pts) — it protects your natural pairs for Pure Canastas and avoids feeding opponents' table.`,
      detailFr: `${prefixFr ? `${prefixFr} ` : ''}Défaussez ${label} (${getCardPoints(best)} pts) — cela protège vos paires naturelles (Canastas Pures) et évite d'aider les adversaires.`,
      cardIds: [best.id],
    };
  };

  // 1. THIS PLAYER NOT OPENED YET -> check if individual opening is possible!
  if (!hasPlayerOpened(state, player)) {
    const threshold = getOpeningThreshold(state.teamScores[teamId]);
    const teammateAlreadyOpened = state.teamOpened[teamId];
    const openPlan = findBestBotOpeningMelds(active, threshold);
    if (openPlan.length > 0) {
      const cards = openPlan.flatMap((m) => m.cards);
      const pts = cards.reduce((s, c) => s + getCardPoints(c), 0);
      const summary = openPlan.map((m) => `${m.cards.length}×${m.rank}`).join(' + ');
      return {
        category: 'open',
        titleEn: `Open Now for ${pts} pts!`,
        titleFr: `Descendez maintenant (${pts} pts) !`,
        detailEn: `You meet the ${threshold}-pt threshold with 1 Pure + 1 Impure: play ${summary} to open${teammateAlreadyOpened ? ' and join your teammate on the table' : ' for your team'}.`,
        detailFr: `Vous atteignez le seuil de ${threshold} pts (1 Pur + 1 Impur) : étalez ${summary} pour ouvrir${teammateAlreadyOpened ? ' et rejoindre votre partenaire' : ''}.`,
        cardIds: cards.map((c) => c.id),
        pointsGain: pts,
      };
    }

    // Explain what's missing to open and give best discard
    const hasWild = active.some(isWildCard);
    const rankCounts = new Map<Rank, number>();
    for (const c of active) {
      if (!isThreeCard(c) && !isWildCard(c)) {
        rankCounts.set(c.rank, (rankCounts.get(c.rank) || 0) + 1);
      }
    }
    const hasNaturalTriple = Array.from(rankCounts.values()).some((n) => n >= 3);
    const teammatePrefixEn = teammateAlreadyOpened
      ? 'You must still open individually even though your teammate opened. '
      : '';
    const teammatePrefixFr = teammateAlreadyOpened
      ? 'Vous devez quand même ouvrir personnellement même si votre partenaire a ouvert. '
      : '';
    const missEn = `${teammatePrefixEn}${
      !hasNaturalTriple
        ? `Hold sets toward a 3+ natural Pure meld (opening needs ${threshold} pts + 1 Pure + 1 Impure).`
        : !hasWild
          ? `Keep a wild (2 or Joker) for your required Impure opening meld (${threshold} pts).`
          : `Not enough points yet for the ${threshold}-pt opening threshold.`
    }`;
    const missFr = `${teammatePrefixFr}${
      !hasNaturalTriple
        ? `Gardez vos paires pour un étalement Pur de 3+ naturelles (seuil ${threshold} pts + 1 Pur + 1 Impur).`
        : !hasWild
          ? `Attendez un wild (2 ou Joker) pour votre jeu Impur d'ouverture (${threshold} pts).`
          : `Pas encore assez de points pour le seuil de ${threshold} pts.`
    }`;

    return buildBestDiscardHint(missEn, missFr);
  }

  // 2. PLAYER IS OPENED -> Check Priority A: Can finish the round RIGHT NOW (Go Out to 0 cards in Foot)!
  if (player.inFoot) {
    const goOutPlan = planCompleteFootEmpty(active, teamMelds);
    if (goOutPlan) {
      const partnerAssessment = partner ? assessPartnerGoOutWithThrees(state, partnerIdx) : null;

      // Never recommend asking partner to end the round if partner hasn't picked up their Foot (unless opponents' negative points offset it)
      if (partner && !partner.inFoot && partnerAssessment && !partnerAssessment.approved) {
        return buildBestDiscardHint(
          `Hold off ending the round — ${partner.name} hasn't picked up their Foot yet (risk of hundreds of negative points)!`,
          `Ne terminez pas encore — ${partner.name} n'a pas pris son Pied (risque de centaines de points négatifs) !`
        );
      }

      // If opponents are missing a Pure Canasta (and NOT 1 card away) while we can build more Canastas, keep going!
      if (partnerAssessment?.holdReason === 'build_more_canastas') {
        return buildBestDiscardHint(
          `Keep going to build more Canastas! Opponents still need ${3 - sit.oppPure} Pure Canasta(s) and none is 1 card away.`,
          `Continuez pour créer plus de Canastas ! Il manque ${3 - sit.oppPure} Canasta(s) Pure(s) aux adversaires (aucune à 1 carte).`
        );
      }

      const oppUnopened = state.players.filter(
        (pl) => pl.teamId === oppTeamId && !hasPlayerOpened(state, pl)
      );
      const oppAdviceEn =
        sit.oppPureOneCardAway
          ? `Timing is crucial — opponents are only 1 card away from completing a Pure Canasta! Finish NOW!`
          : oppUnopened.length > 0
            ? `${oppUnopened.map((pl) => pl.name).join(' & ')} still ${oppUnopened.length > 1 ? "haven't" : "hasn't"} opened — finish ASAP for a massive Hand + Foot penalty!`
            : oppUnpickedFeet > 0
              ? `Opponents still have ${oppUnpickedFeet} unpicked Foot — finishing now deals a huge penalty!`
              : oppCounts.pure < 3 || oppCounts.impure < 3
                ? `Opponents only have ${oppCounts.pure} Pure & ${oppCounts.impure} Impure — lock in the win now!`
                : 'Ask your partner Yes/No, then meld all remaining cards to finish with 0 cards left!';
      const oppAdviceFr =
        sit.oppPureOneCardAway
          ? `Timing crucial — les adversaires ne sont qu'à 1 carte d'une Canasta Pure ! Terminez MAINTENANT !`
          : oppUnopened.length > 0
            ? `${oppUnopened.map((pl) => pl.name).join(' et ')} ${oppUnopened.length > 1 ? "n'ont" : "n'a"} toujours pas ouvert — terminez vite pour une énorme pénalité Main + Pied !`
            : oppUnpickedFeet > 0
              ? `Les adversaires ont encore ${oppUnpickedFeet} Pied non ramassé — terminez maintenant pour les pénaliser !`
              : oppCounts.pure < 3 || oppCounts.impure < 3
                ? `Les adversaires n'ont que ${oppCounts.pure} Pure et ${oppCounts.impure} Impure — profitez-en !`
                : 'Demandez Oui/Non à votre partenaire puis étalez vos dernières cartes (0 restante) !';

      if (goOutPlan.extensions.length > 0) {
        const firstExt = goOutPlan.extensions[0];
        return {
          category: 'go_out',
          titleEn: 'You Can Finish the Round Now!',
          titleFr: 'Vous pouvez terminer la manche !',
          detailEn: `${oppAdviceEn} Step 1: add ${firstExt.cards.map(formatCardShort).join(', ')} to your ${firstExt.rank}s meld.`,
          detailFr: `${oppAdviceFr} Étape 1 : ajoutez ${firstExt.cards.map(formatCardShort).join(', ')} à vos ${firstExt.rank}.`,
          cardIds: firstExt.cards.map((c) => c.id),
          targetMeldId: firstExt.meldId,
        };
      }
      if (goOutPlan.newMelds.length > 0) {
        const allNewCards = goOutPlan.newMelds.flatMap((m) => m.cards);
        return {
          category: 'go_out',
          titleEn: 'You Can Finish the Round Now!',
          titleFr: 'Vous pouvez terminer la manche !',
          detailEn: `${oppAdviceEn} Meld ${goOutPlan.newMelds.map((m) => `${m.cards.length}×${m.rank}`).join(' + ')} to empty your Foot!`,
          detailFr: `${oppAdviceFr} Étalez ${goOutPlan.newMelds.map((m) => `${m.cards.length}×${m.rank}`).join(' + ')} pour vider votre Pied !`,
          cardIds: allNewCards.map((c) => c.id),
        };
      }
    }
  }

  // Reserve 2 cards in Foot if we cannot empty to 0 this turn so we don't trap ourselves at 1 unmeldable card
  const footReserve = player.inFoot ? 2 : 0;
  const maxRemovable = Math.max(0, active.length - footReserve);

  // 3. Priority B: Complete a Pure (+500) or Impure (+300) Canasta right now!
  let bestCanastaFinish: {
    meld: Meld;
    cards: Card[];
    isPure: boolean;
    bonus: number;
  } | null = null;

  for (const meld of teamMelds) {
    if (meld.cards.length >= 7) continue;
    const meldIsPure = meld.cards.every((c) => !isWildCard(c));
    const matchingNaturals = active.filter((c) => !isWildCard(c) && c.rank === meld.rank);

    if (meldIsPure) {
      const needed = 7 - meld.cards.length;
      if (matchingNaturals.length >= needed && matchingNaturals.length <= maxRemovable) {
        if (!bestCanastaFinish || !bestCanastaFinish.isPure) {
          bestCanastaFinish = { meld, cards: matchingNaturals, isPure: true, bonus: 500 };
        }
      }
    } else {
      const currentN = meld.cards.filter((c) => !isWildCard(c)).length;
      const currentW = meld.cards.filter(isWildCard).length;
      const wildsInHand = active.filter(isWildCard);
      const totalN = currentN + matchingNaturals.length;
      const maxAddWilds = Math.max(0, Math.min(3 - currentW, totalN - 1 - currentW, wildsInHand.length));
      const candidateCards = [...matchingNaturals, ...wildsInHand.slice(0, maxAddWilds)];
      if (meld.cards.length + candidateCards.length >= 7 && candidateCards.length <= maxRemovable) {
        if (!bestCanastaFinish) {
          bestCanastaFinish = { meld, cards: candidateCards, isPure: false, bonus: 300 };
        }
      }
    }
  }

  if (bestCanastaFinish) {
    const { meld, cards, isPure, bonus } = bestCanastaFinish;
    const pts = cards.reduce((s, c) => s + getCardPoints(c), 0) + bonus;
    return {
      category: 'complete_canasta',
      titleEn: `Complete ${isPure ? 'Pure' : 'Impure'} ${meld.rank}s Canasta (+${bonus})!`,
      titleFr: `Complétez la Canasta ${isPure ? 'Pure' : 'Impure'} de ${meld.rank} (+${bonus}) !`,
      detailEn: `Select ${cards.map(formatCardShort).join(', ')} and tap your ${meld.rank}s box to lock in +${bonus} Canasta bonus (+${pts} total).`,
      detailFr: `Sélectionnez ${cards.map(formatCardShort).join(', ')} puis touchez votre boîte de ${meld.rank} pour gagner +${bonus} pts !`,
      cardIds: cards.map((c) => c.id),
      targetMeldId: meld.id,
      pointsGain: pts,
    };
  }

  // Group remaining naturals by rank
  const byRank = new Map<Rank, Card[]>();
  const wilds = active.filter(isWildCard);
  for (const c of active) {
    if (isThreeCard(c) || isWildCard(c)) continue;
    const list = byRank.get(c.rank) || [];
    list.push(c);
    byRank.set(c.rank, list);
  }

  // 4. Priority C: Build missing Pure Canastas (new 3+ natural meld or extending closest incomplete Pure)
  if (ownCounts.pure < 3) {
    // Prefer extending the closest incomplete Pure meld
    const incompletePures = teamMelds
      .filter((m) => m.cards.length < 7 && m.cards.every((c) => !isWildCard(c)))
      .sort((a, b) => b.cards.length - a.cards.length);
    for (const m of incompletePures) {
      const matching = (byRank.get(m.rank) ?? []).slice(0, maxRemovable);
      if (matching.length > 0) {
        return {
          category: 'build_canasta',
          titleEn: `Build Pure ${m.rank}s (${m.cards.length + matching.length}/7)`,
          titleFr: `Avancez le Pur de ${m.rank} (${m.cards.length + matching.length}/7)`,
          detailEn: `You still need ${3 - ownCounts.pure} Pure Canasta(s). Add ${matching.map(formatCardShort).join(', ')} to your ${m.rank}s meld.`,
          detailFr: `Il vous manque ${3 - ownCounts.pure} Canasta(s) Pure(s). Ajoutez ${matching.map(formatCardShort).join(', ')} à vos ${m.rank}.`,
          cardIds: matching.map((c) => c.id),
          targetMeldId: m.id,
          pointsGain: matching.reduce((s, c) => s + getCardPoints(c), 0),
        };
      }
    }

    // Or start a brand-new 3+ natural Pure meld (highest points first)
    const pureNew = Array.from(byRank.entries())
      .filter(([, cards]) => cards.length >= 3 && maxRemovable >= 3)
      .sort((a, b) => b[1].reduce((s, c) => s + getCardPoints(c), 0) - a[1].reduce((s, c) => s + getCardPoints(c), 0));
    if (pureNew.length > 0) {
      const [rank, cards] = pureNew[0];
      const toPlay = cards.slice(0, maxRemovable);
      const pts = toPlay.reduce((s, c) => s + getCardPoints(c), 0);
      return {
        category: 'build_canasta',
        titleEn: `Start Pure ${rank}s Meld (${pts} pts)`,
        titleFr: `Démarrez un jeu Pur de ${rank} (${pts} pts)`,
        detailEn: `Lay down ${toPlay.map(formatCardShort).join(', ')} toward your 3 required Pure Canastas (currently ${ownCounts.pure}/3).`,
        detailFr: `Étalez ${toPlay.map(formatCardShort).join(', ')} pour avancer vers vos 3 Canastas Pures (${ownCounts.pure}/3).`,
        cardIds: toPlay.map((c) => c.id),
        pointsGain: pts,
      };
    }
  }

  // 5. Priority D: Build missing Impure Canastas (< 3 Impure)
  if (ownCounts.impure < 3) {
    const incompleteImpures = teamMelds
      .filter((m) => m.cards.length < 7 && m.cards.some(isWildCard))
      .sort((a, b) => b.cards.length - a.cards.length);

    for (const m of incompleteImpures) {
      const matching = byRank.get(m.rank) ?? [];
      const currentN = m.cards.filter((c) => !isWildCard(c)).length;
      const currentW = m.cards.filter(isWildCard).length;
      const maxWildsAdd = Math.max(0, Math.min(3 - currentW, currentN + matching.length - 1 - currentW, wilds.length));
      const combined = [...matching, ...wilds.slice(0, maxWildsAdd)].slice(0, maxRemovable);
      if (combined.length > 0 && canAddCardsToMeld(combined, m)) {
        return {
          category: 'build_canasta',
          titleEn: `Build Impure ${m.rank}s (${m.cards.length + combined.length}/7)`,
          titleFr: `Avancez l'Impur de ${m.rank} (${m.cards.length + combined.length}/7)`,
          detailEn: `You still need ${3 - ownCounts.impure} Impure Canasta(s). Add ${combined.map(formatCardShort).join(', ')} to your ${m.rank}s meld.`,
          detailFr: `Il vous manque ${3 - ownCounts.impure} Canasta(s) Impure(s). Ajoutez ${combined.map(formatCardShort).join(', ')} à vos ${m.rank}.`,
          cardIds: combined.map((c) => c.id),
          targetMeldId: m.id,
          pointsGain: combined.reduce((s, c) => s + getCardPoints(c), 0),
        };
      }
    }

    // Start a new Impure meld (2 naturals + 1 wild)
    if (wilds.length > 0 && maxRemovable >= 3) {
      const pairChoices = Array.from(byRank.entries())
        .filter(([rank, cards]) => cards.length === 2 && !teamMelds.some((m) => m.rank === rank && m.cards.length < 7))
        .sort((a, b) => getCardPoints(b[1][0]) - getCardPoints(a[1][0]));
      if (pairChoices.length > 0) {
        const [rank, pairCards] = pairChoices[0];
        const chosenWild = wilds[0];
        const combo = [pairCards[0], pairCards[1], chosenWild];
        const pts = combo.reduce((s, c) => s + getCardPoints(c), 0);
        return {
          category: 'build_canasta',
          titleEn: `Start Impure ${rank}s Meld (${pts} pts)`,
          titleFr: `Démarrez un jeu Impur de ${rank} (${pts} pts)`,
          detailEn: `Combine ${combo.map(formatCardShort).join(' + ')} to progress toward your 3 Impure Canastas (${ownCounts.impure}/3).`,
          detailFr: `Combinez ${combo.map(formatCardShort).join(' + ')} pour avancer vers vos 3 Canastas Impures (${ownCounts.impure}/3).`,
          cardIds: combo.map((c) => c.id),
          pointsGain: pts,
        };
      }
    }
  }

  // 6. Priority E: Extend any existing meld or lay any 3+ natural set (to empty Hand into Foot or score extra points)
  for (const m of teamMelds) {
    const matching = (byRank.get(m.rank) ?? []).slice(0, maxRemovable);
    if (matching.length > 0 && canAddCardsToMeld(matching, m)) {
      const pts = matching.reduce((s, c) => s + getCardPoints(c), 0);
      const footMsgEn = !player.inFoot && active.length - matching.length <= 1
        ? ' This puts you right at your 11-card Foot!'
        : '';
      const footMsgFr = !player.inFoot && active.length - matching.length <= 1
        ? ' Cela vous amène directement à votre Pied de 11 cartes !'
        : '';
      return {
        category: !player.inFoot && active.length - matching.length <= 1 ? 'foot_pickup' : 'extend',
        titleEn: `Add ${matching.length}×${m.rank} (+${pts} pts)`,
        titleFr: `Ajoutez ${matching.length}×${m.rank} (+${pts} pts)`,
        detailEn: `Tap your ${m.rank}s meld to place ${matching.map(formatCardShort).join(', ')} for +${pts} pts.${footMsgEn}`,
        detailFr: `Touchez votre boîte de ${m.rank} pour ajouter ${matching.map(formatCardShort).join(', ')} (+${pts} pts).${footMsgFr}`,
        cardIds: matching.map((c) => c.id),
        targetMeldId: m.id,
        pointsGain: pts,
      };
    }
  }

  const anyNaturalSet = Array.from(byRank.entries())
    .filter(([, cards]) => cards.length >= 3 && maxRemovable >= 3)
    .sort((a, b) => b[1].reduce((s, c) => s + getCardPoints(c), 0) - a[1].reduce((s, c) => s + getCardPoints(c), 0));
  if (anyNaturalSet.length > 0) {
    const [rank, cards] = anyNaturalSet[0];
    const toPlay = cards.slice(0, maxRemovable);
    const pts = toPlay.reduce((s, c) => s + getCardPoints(c), 0);
    return {
      category: 'extend',
      titleEn: `Meld ${toPlay.length}×${rank} (+${pts} pts)`,
      titleFr: `Étalez ${toPlay.length}×${rank} (+${pts} pts)`,
      detailEn: `Lay down ${toPlay.map(formatCardShort).join(', ')} to score +${pts} pts and reduce your hand.`,
      detailFr: `Étalez ${toPlay.map(formatCardShort).join(', ')} pour +${pts} pts et alléger votre main.`,
      cardIds: toPlay.map((c) => c.id),
      pointsGain: pts,
    };
  }

  // 7. Priority F: Best strategic discard
  return buildBestDiscardHint();
}

export interface AdaptiveAIWeights {
  guru: { aggression: number; pureBonus: number; wildHoard: number; goOutSpeed: number };
  expert: { aggression: number; pureBonus: number; wildHoard: number; goOutSpeed: number };
  intermediate: { aggression: number; pureBonus: number; wildHoard: number; goOutSpeed: number };
  beginner: { aggression: number; pureBonus: number; wildHoard: number; goOutSpeed: number };
}

const STORAGE_AI_WEIGHTS_KEY = 'canasta_iphone_ai_weights_v1';

export function loadAdaptiveAIWeights(): AdaptiveAIWeights {
  try {
    const raw = localStorage.getItem(STORAGE_AI_WEIGHTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as AdaptiveAIWeights;
    }
  } catch {
    // fallback
  }
  return {
    guru: { aggression: 1.30, pureBonus: 1.40, wildHoard: 1.20, goOutSpeed: 1.35 },
    expert: { aggression: 1.15, pureBonus: 1.25, wildHoard: 1.10, goOutSpeed: 1.20 },
    intermediate: { aggression: 1.0, pureBonus: 1.0, wildHoard: 1.0, goOutSpeed: 1.0 },
    beginner: { aggression: 0.85, pureBonus: 0.80, wildHoard: 0.90, goOutSpeed: 0.85 },
  };
}

export function updateAdaptiveAIWeights(winningSkill: BotSkillLevel, count = 1) {
  const steps = Math.max(1, Math.floor(count) || 1);
  const weights = loadAdaptiveAIWeights();
  const tier = weights[winningSkill as keyof AdaptiveAIWeights];
  if (tier) {
    tier.aggression = Math.min(1.5, tier.aggression + 0.005 * steps);
    tier.pureBonus = Math.min(1.6, tier.pureBonus + 0.006 * steps);
    tier.goOutSpeed = Math.min(1.5, tier.goOutSpeed + 0.005 * steps);
    try {
      localStorage.setItem(STORAGE_AI_WEIGHTS_KEY, JSON.stringify(weights));
    } catch {
      // ignore
    }
  }
}
