import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCardFlightSpecs,
  computeFlightBatchCleanupMs,
  detectNewlyCompletedCanastas,
} from './cardFlight';
import type { Card, Meld } from '../types/canasta';

const mkCard = (id: string, rank: Card['rank'], suit: Card['suit'] = 'spades'): Card => ({
  id,
  rank,
  suit,
});

test('computeCardFlightSpecs generates 2 staggered face-down draw flights with snappy timing', () => {
  const specs = computeCardFlightSpecs({
    batchId: 'draw1',
    kind: 'draw',
    from: { x: 320, y: 610 },
    to: { x: 180, y: 540 },
    count: 2,
  });

  assert.equal(specs.length, 2);
  assert.equal(specs[0].faceDown, true);
  assert.equal(specs[1].faceDown, true);
  assert.equal(specs[0].delayMs, 0);
  assert.ok(specs[1].delayMs > 0);
  assert.ok(specs[0].durationMs <= 300);
  assert.ok(specs[0].midY < specs[0].dy * 0.5);
});

test('computeCardFlightSpecs caps large melds to 3 visible flying cards with +N overflow badge', () => {
  const fiveKings = [
    mkCard('k1', 'K', 'spades'),
    mkCard('k2', 'K', 'hearts'),
    mkCard('k3', 'K', 'diamonds'),
    mkCard('k4', 'K', 'clubs'),
    mkCard('k5', 'K', 'spades'),
  ];
  const specs = computeCardFlightSpecs({
    batchId: 'meld1',
    kind: 'meld',
    from: { x: 195, y: 540 },
    to: { x: 195, y: 200 },
    cards: fiveKings,
  });

  assert.equal(specs.length, 3);
  assert.equal(specs[0].faceDown, false);
  assert.equal(specs[0].card?.id, 'k1');
  assert.equal(specs[0].extraCount, undefined);
  assert.equal(specs[2].extraCount, 2);
  assert.ok(computeFlightBatchCleanupMs(specs) < 500);
});

test('computeCardFlightSpecs generates single crisp discard flight with wrist flick rotation', () => {
  const specs = computeCardFlightSpecs({
    batchId: 'disc1',
    kind: 'discard',
    from: { x: 160, y: 540 },
    to: { x: 330, y: 360 },
    cards: [mkCard('4c', '4', 'clubs')],
  });

  assert.equal(specs.length, 1);
  assert.equal(specs[0].card?.rank, '4');
  assert.notEqual(specs[0].startRotateDeg, specs[0].endRotateDeg);
});

test('detectNewlyCompletedCanastas flags pure and impure transitions to 7+ cards and ignores existing canastas', () => {
  const existingPure: Meld = {
    id: 'm-existing',
    rank: '9',
    cards: Array.from({ length: 7 }, (_, i) => mkCard(`e${i}`, '9')),
  };
  const sixNatural: Meld = {
    id: 'm-pure-new',
    rank: 'Q',
    cards: Array.from({ length: 6 }, (_, i) => mkCard(`q${i}`, 'Q')),
  };
  const sevenNatural: Meld = {
    id: 'm-pure-new',
    rank: 'Q',
    cards: Array.from({ length: 7 }, (_, i) => mkCard(`q${i}`, 'Q')),
  };
  const sevenImpure: Meld = {
    id: 'm-impure-new',
    rank: '8',
    cards: [
      ...Array.from({ length: 5 }, (_, i) => mkCard(`n${i}`, '8')),
      mkCard('w1', '2'),
      mkCard('w2', 'JOKER', 'joker'),
    ],
  };

  const result = detectNewlyCompletedCanastas(
    { team1: [existingPure, sixNatural], team2: [] },
    {
      team1: [
        { ...existingPure, cards: [...existingPure.cards, mkCard('e8', '9')] },
        sevenNatural,
      ],
      team2: [sevenImpure],
    }
  );

  assert.deepEqual(result, {
    'm-pure-new': 'pure',
    'm-impure-new': 'impure',
  });
});
