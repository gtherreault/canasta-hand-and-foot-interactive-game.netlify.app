import test from 'node:test';
import assert from 'node:assert/strict';
import { Card, Rank, Suit } from '../types/canasta';
import {
  computeCardDealArc,
  computeCardDealDelayMs,
  computeDealAnimationTotalMs,
  computeDealSoundOffsetsMs,
  computeSeatDealDelayMs,
  cycleHandCardSize,
  getHandCardOverlapClass,
  getHandCardSizeBadge,
  resolveCardTapSelection,
  shouldTriggerRoundDealAnimation,
  splitHandIntoTwoRows,
} from './handDisplay';

function makeCard(id: string, rank: Rank, suit: Suit = 'spades'): Card {
  return { id, rank, suit };
}

test('splitHandIntoTwoRows keeps hands of 5 or fewer cards on a single row', () => {
  const hand = [
    makeCard('1', '4'),
    makeCard('2', '7'),
    makeCard('3', '7', 'hearts'),
    makeCard('4', 'K'),
    makeCard('5', 'A'),
  ];
  const [top, bottom] = splitHandIntoTwoRows(hand);
  assert.equal(top.length, 5);
  assert.equal(bottom.length, 0);
});

test('splitHandIntoTwoRows splits a 13-card hand cleanly and avoids breaking a rank group near midpoint', () => {
  const hand = [
    makeCard('c1', '4'),
    makeCard('c2', '5'),
    makeCard('c3', '6'),
    makeCard('c4', '6', 'hearts'),
    makeCard('c5', '9'),
    makeCard('c6', '9', 'hearts'),
    makeCard('c7', '9', 'clubs'),
    makeCard('c8', '9', 'diamonds'),
    makeCard('c9', 'Q'),
    makeCard('c10', 'K'),
    makeCard('c11', 'K', 'hearts'),
    makeCard('c12', 'A'),
    makeCard('c13', '2'),
  ];
  // Midpoint is 7 (indices 0..6 vs 7..12), which would split the four 9s (indices 4..7).
  // Shifting to cut=8 keeps all four 9s together on Row 1!
  const [top, bottom] = splitHandIntoTwoRows(hand);
  assert.equal(top.length + bottom.length, 13);
  assert.equal(top.length, 8);
  assert.equal(bottom.length, 5);
  assert.equal(top[top.length - 1].rank, '9');
  assert.equal(bottom[0].rank, 'Q');
});

test('resolveCardTapSelection toggles single tap immediately and selects all matching ranks on double tap', () => {
  const hand = [
    makeCard('q1', 'Q', 'spades'),
    makeCard('q2', 'Q', 'hearts'),
    makeCard('q3', 'Q', 'clubs'),
    makeCard('w1', '2', 'diamonds'),
    makeCard('k1', 'K', 'spades'),
  ];

  // Tap 1 on q1 (with wild w1 already selected) -> adds q1 immediately
  const tap1 = resolveCardTapSelection({
    cards: hand,
    tappedCard: hand[0],
    currentSelectedIds: ['w1'],
    lastTap: null,
    nowMs: 1000,
  });
  assert.equal(tap1.didDoubleTap, false);
  assert.deepEqual(tap1.nextSelectedIds, ['w1', 'q1']);
  assert.ok(tap1.nextLastTap);

  // Tap 2 on q1 within 220ms -> selects ALL Queens while preserving w1
  const tap2 = resolveCardTapSelection({
    cards: hand,
    tappedCard: hand[0],
    currentSelectedIds: tap1.nextSelectedIds,
    lastTap: tap1.nextLastTap,
    nowMs: 1220,
  });
  assert.equal(tap2.didDoubleTap, true);
  assert.equal(tap2.doubleTapAction, 'select_rank');
  assert.equal(tap2.rankCount, 3);
  assert.deepEqual(tap2.nextSelectedIds, ['w1', 'q1', 'q2', 'q3']);
  assert.equal(tap2.nextLastTap, null);
});

test('resolveCardTapSelection deselects the entire rank group when double-tapping an already-selected group', () => {
  const hand = [
    makeCard('q1', 'Q', 'spades'),
    makeCard('q2', 'Q', 'hearts'),
    makeCard('q3', 'Q', 'clubs'),
    makeCard('w1', '2', 'diamonds'),
  ];

  // All 3 Queens + w1 are already selected. First tap removes q2 and remembers group was fully selected.
  const tap1 = resolveCardTapSelection({
    cards: hand,
    tappedCard: hand[1],
    currentSelectedIds: ['w1', 'q1', 'q2', 'q3'],
    lastTap: null,
    nowMs: 2000,
  });
  assert.equal(tap1.didDoubleTap, false);
  assert.equal(tap1.nextLastTap?.allOfRankWereSelectedBeforeFirstTap, true);
  assert.deepEqual(tap1.nextSelectedIds, ['w1', 'q1', 'q3']);

  // Second tap within 200ms clears all remaining Queens while keeping w1
  const tap2 = resolveCardTapSelection({
    cards: hand,
    tappedCard: hand[1],
    currentSelectedIds: tap1.nextSelectedIds,
    lastTap: tap1.nextLastTap,
    nowMs: 2200,
  });
  assert.equal(tap2.didDoubleTap, true);
  assert.equal(tap2.doubleTapAction, 'deselect_rank');
  assert.deepEqual(tap2.nextSelectedIds, ['w1']);
});

test('resolveCardTapSelection treats slow taps or singleton ranks as normal toggles', () => {
  const hand = [
    makeCard('k1', 'K', 'spades'),
    makeCard('a1', 'A', 'hearts'),
    makeCard('a2', 'A', 'clubs'),
  ];

  // Singleton K double-tap just toggles back off
  const s1 = resolveCardTapSelection({
    cards: hand,
    tappedCard: hand[0],
    currentSelectedIds: [],
    lastTap: null,
    nowMs: 100,
  });
  const s2 = resolveCardTapSelection({
    cards: hand,
    tappedCard: hand[0],
    currentSelectedIds: s1.nextSelectedIds,
    lastTap: s1.nextLastTap,
    nowMs: 250,
  });
  assert.equal(s2.didDoubleTap, false);
  assert.deepEqual(s2.nextSelectedIds, []);

  // Slow second tap (> 360ms) on Ace toggles off normally instead of selecting all Aces
  const slow1 = resolveCardTapSelection({
    cards: hand,
    tappedCard: hand[1],
    currentSelectedIds: [],
    lastTap: null,
    nowMs: 1000,
  });
  const slow2 = resolveCardTapSelection({
    cards: hand,
    tappedCard: hand[1],
    currentSelectedIds: slow1.nextSelectedIds,
    lastTap: slow1.nextLastTap,
    nowMs: 1600,
  });
  assert.equal(slow2.didDoubleTap, false);
  assert.deepEqual(slow2.nextSelectedIds, []);
});

test('getHandCardOverlapClass adapts cleanly for compact and standard fan vs two-row densities', () => {
  assert.equal(getHandCardOverlapClass('compact', 'fan', 12), '-ml-3 sm:-ml-3.5');
  assert.equal(getHandCardOverlapClass('standard', 'fan', 12), '-ml-4 sm:-ml-5');
  assert.equal(getHandCardOverlapClass('compact', 'twoRow', 7), '-ml-0.5 sm:ml-0.5');
  assert.equal(getHandCardOverlapClass('standard', 'twoRow', 7), '-ml-2 sm:-ml-1');
});

test('cycleHandCardSize toggles standard <-> compact with clear A / A- badges', () => {
  assert.equal(cycleHandCardSize('standard'), 'compact');
  assert.equal(cycleHandCardSize('compact'), 'standard');
  assert.equal(getHandCardSizeBadge('compact'), 'A-');
  assert.equal(getHandCardSizeBadge('standard'), 'A');
});

test('computeCardDealDelayMs staggers cards smoothly and caps very large hands', () => {
  assert.equal(computeCardDealDelayMs(0), 0);
  assert.equal(computeCardDealDelayMs(1), 52);
  assert.equal(computeCardDealDelayMs(10), 520);
  assert.equal(computeCardDealDelayMs(25), 16 * 52);
});

test('computeCardDealArc fans left cards further than right cards with natural tilt', () => {
  const left = computeCardDealArc(0, 11);
  const mid = computeCardDealArc(5, 11);
  const right = computeCardDealArc(10, 11);
  assert.ok(left.fromX > mid.fromX && mid.fromX > right.fromX);
  assert.ok(left.fromRot < right.fromRot);
  assert.ok(mid.fromY < left.fromY); // mid card rises slightly higher along the arc
});

test('computeDealSoundOffsetsMs schedules synchronized card flicks capped at 12 sounds', () => {
  assert.deepEqual(computeDealSoundOffsetsMs(0), []);
  assert.deepEqual(computeDealSoundOffsetsMs(4), [0, 52, 104, 156]);
  assert.equal(computeDealSoundOffsetsMs(11).length, 11);
  assert.equal(computeDealSoundOffsetsMs(20).length, 12);
});

test('computeSeatDealDelayMs staggers all 4 seats clockwise', () => {
  assert.equal(computeSeatDealDelayMs(0), 0);
  assert.equal(computeSeatDealDelayMs(1), 85);
  assert.equal(computeSeatDealDelayMs(2), 170);
  assert.equal(computeSeatDealDelayMs(3), 255);
});

test('computeDealAnimationTotalMs covers full 11-card stagger plus spring duration and buffer', () => {
  // 10 * 52 + 560 + 160 = 1240ms
  assert.equal(computeDealAnimationTotalMs(11), 1240);
});

test('shouldTriggerRoundDealAnimation fires on CUT_DECK -> PLAYING and avoids false mid-round triggers', () => {
  assert.equal(
    shouldTriggerRoundDealAnimation(
      { status: 'CUT_DECK', roundNumber: 1 },
      { status: 'PLAYING', roundNumber: 1 }
    ),
    true
  );
  assert.equal(
    shouldTriggerRoundDealAnimation(
      { status: 'CUT_DECK', roundNumber: 3 },
      { status: 'PLAYING', roundNumber: 3 }
    ),
    true
  );
  // Resuming an already-playing saved game should not falsely replay dealing
  assert.equal(
    shouldTriggerRoundDealAnimation(null, { status: 'PLAYING', roundNumber: 2 }),
    false
  );
  // Normal turn transitions inside the same round should not retrigger
  assert.equal(
    shouldTriggerRoundDealAnimation(
      { status: 'PLAYING', roundNumber: 2 },
      { status: 'PLAYING', roundNumber: 2 }
    ),
    false
  );
});

