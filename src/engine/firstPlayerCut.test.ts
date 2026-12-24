import test from 'node:test';
import assert from 'node:assert/strict';
import { Card, Rank, Suit } from '../types/canasta';
import {
  getCutCardRankValue,
  getMatchStarterOrder,
  getStarterIndexForRound,
  resolveFirstPlayerCutAttempt,
} from './firstPlayerCut';

function makeCard(id: string, rank: Rank, suit: Suit = 'spades'): Card {
  return { id, rank, suit };
}

test('getCutCardRankValue orders 3..7 < 8..10 < J < Q < K < A < 2 < JOKER regardless of suit', () => {
  const orderedRanks: Rank[] = [
    '3',
    '4',
    '5',
    '6',
    '7',
    '8',
    '9',
    '10',
    'J',
    'Q',
    'K',
    'A',
    '2',
    'JOKER',
  ];
  for (let i = 1; i < orderedRanks.length; i += 1) {
    const prev = getCutCardRankValue(makeCard(`p_${i}`, orderedRanks[i - 1], 'hearts'));
    const curr = getCutCardRankValue(makeCard(`c_${i}`, orderedRanks[i], 'clubs'));
    assert.ok(curr > prev, `Expected ${orderedRanks[i]} (${curr}) > ${orderedRanks[i - 1]} (${prev})`);
  }
  assert.equal(
    getCutCardRankValue(makeCard('k1', 'K', 'spades')),
    getCutCardRankValue(makeCard('k2', 'K', 'diamonds'))
  );
  // Wild 2 beats Ace, and Joker beats Wild 2
  assert.ok(
    getCutCardRankValue(makeCard('w2', '2', 'clubs')) >
      getCutCardRankValue(makeCard('ace', 'A', 'spades'))
  );
  assert.ok(
    getCutCardRankValue(makeCard('jkr', 'JOKER', 'joker')) >
      getCutCardRankValue(makeCard('w2b', '2', 'hearts'))
  );
});

test('resolveFirstPlayerCutAttempt awards victory to Wild 2 over Ace/King and ties on matching 2s', () => {
  const decksWithSingleTwo: Card[][] = [
    [makeCard('d0_0', 'A', 'spades')],
    [makeCard('d1_0', 'K', 'hearts')],
    [makeCard('d2_0', '2', 'clubs')],
    [makeCard('d3_0', 'Q', 'diamonds')],
  ];
  const res = resolveFirstPlayerCutAttempt({
    personalDecks: decksWithSingleTwo,
    activeIndices: [0, 1, 2, 3],
    humanCutIndex: 0,
    attemptNumber: 1,
    rng: () => 0,
  });
  assert.equal(res.status, 'winner');
  assert.equal(res.winnerIndex, 2);
  assert.equal(res.highestRank, '2');

  const decksWithTiedTwos: Card[][] = [
    [makeCard('t0_0', '2', 'hearts')],
    [makeCard('t1_0', 'A', 'spades')],
    [makeCard('t2_0', '2', 'spades')],
    [makeCard('t3_0', 'K', 'clubs')],
  ];
  const tieRes = resolveFirstPlayerCutAttempt({
    personalDecks: decksWithTiedTwos,
    activeIndices: [0, 1, 2, 3],
    humanCutIndex: 0,
    attemptNumber: 1,
    rng: () => 0,
  });
  assert.equal(tieRes.status, 'tie');
  assert.equal(tieRes.highestRank, '2');
  assert.deepEqual(tieRes.tiedIndices, [0, 2]);
});

test('resolveFirstPlayerCutAttempt selects the single player with the highest card without mutating piles', () => {
  const decks: Card[][] = [
    [makeCard('d0_0', '9', 'hearts'), makeCard('d0_1', 'Q', 'spades')],
    [makeCard('d1_0', 'K', 'clubs')],
    [makeCard('d2_0', '7', 'diamonds')],
    [makeCard('d3_0', '10', 'spades')],
  ];

  const result = resolveFirstPlayerCutAttempt({
    personalDecks: decks,
    activeIndices: [0, 1, 2, 3],
    humanCutIndex: 1, // Queen
    attemptNumber: 1,
    rng: () => 0,
  });

  assert.equal(result.status, 'winner');
  assert.equal(result.winnerIndex, 1); // King beats Q, 7, 10
  assert.equal(result.highestRank, 'K');
  assert.deepEqual(result.tiedIndices, []);
  assert.equal(result.draws.length, 4);
  // Original personal decks remain completely untouched
  assert.equal(decks[0].length, 2);
  assert.equal(decks[1].length, 1);
});

test('resolveFirstPlayerCutAttempt detects exact rank ties and returns ONLY the tied players for re-cut', () => {
  const decks: Card[][] = [
    [makeCard('d0_0', 'A', 'hearts'), makeCard('d0_1', 'J', 'spades')],
    [makeCard('d1_0', '8', 'clubs'), makeCard('d1_1', '4', 'hearts')],
    [makeCard('d2_0', 'A', 'diamonds'), makeCard('d2_1', 'K', 'clubs')],
    [makeCard('d3_0', 'Q', 'spades'), makeCard('d3_1', '5', 'diamonds')],
  ];

  // Attempt 1: Players 0 and 2 tie on Ace; players 1 and 3 are eliminated
  const attempt1 = resolveFirstPlayerCutAttempt({
    personalDecks: decks,
    activeIndices: [0, 1, 2, 3],
    humanCutIndex: 0,
    attemptNumber: 1,
    rng: () => 0,
  });

  assert.equal(attempt1.status, 'tie');
  assert.equal(attempt1.winnerIndex, null);
  assert.equal(attempt1.highestRank, 'A');
  assert.deepEqual(attempt1.tiedIndices, [0, 2]);

  // Attempt 2: ONLY tied players [0, 2] cut again, skipping already-drawn card IDs
  const used: Record<number, string[]> = {
    0: [attempt1.draws.find((d) => d.playerIndex === 0)!.card.id],
    2: [attempt1.draws.find((d) => d.playerIndex === 2)!.card.id],
  };

  const attempt2 = resolveFirstPlayerCutAttempt({
    personalDecks: decks,
    activeIndices: attempt1.tiedIndices,
    humanCutIndex: 0, // skips d0_0 (already used) -> picks d0_1 (J)
    attemptNumber: 2,
    usedCardIdsByPlayer: used,
    rng: () => 0, // skips d2_0 (already used) -> picks d2_1 (K)
  });

  assert.equal(attempt2.status, 'winner');
  assert.equal(attempt2.winnerIndex, 2); // K beats J
  assert.equal(attempt2.draws.length, 2);
  assert.deepEqual(
    attempt2.draws.map((d) => d.playerIndex),
    [0, 2]
  );
});

test('getStarterIndexForRound rotates to the player on the left (+1 mod 4) each round', () => {
  // If Player 2 (Partner/North) wins Round 1 cut:
  // Round 1 -> 2, Round 2 -> 3 (East, to North's left), Round 3 -> 0 (You), Round 4 -> 1 (West)
  assert.deepEqual(getMatchStarterOrder(2, 4), [2, 3, 0, 1]);
  assert.equal(getStarterIndexForRound(2, 1), 2);
  assert.equal(getStarterIndexForRound(2, 2), 3);
  assert.equal(getStarterIndexForRound(2, 3), 0);
  assert.equal(getStarterIndexForRound(2, 4), 1);

  // If Player 3 (East) wins Round 1 cut: 3 -> 0 -> 1 -> 2
  assert.deepEqual(getMatchStarterOrder(3, 4), [3, 0, 1, 2]);
});
