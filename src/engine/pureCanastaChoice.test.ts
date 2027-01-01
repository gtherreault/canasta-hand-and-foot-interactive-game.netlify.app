import test from 'node:test';
import assert from 'node:assert/strict';
import { Card, Meld, Rank, Suit } from '../types/canasta';
import { groupSelectionIntoMelds } from './canastaRules';

let seq = 1;
function mkCard(rank: Rank, suit: Suit = 'spades'): Card {
  const id = `c_${seq++}`;
  return { id, rank, suit };
}

function mkPureCanasta(rank: Rank, id = 'meld_pure_done'): Meld {
  return {
    id,
    rank,
    cards: Array.from({ length: 7 }, (_, i) =>
      mkCard(rank, (['spades', 'hearts', 'diamonds', 'clubs'] as Suit[])[i % 4])
    ),
  };
}

function mkIncompleteImpureMeld(rank: Rank, id = 'meld_impure_open'): Meld {
  return {
    id,
    rank,
    cards: [mkCard(rank, 'spades'), mkCard(rank, 'hearts'), mkCard('2', 'clubs')],
  };
}

test('completed Pure Canasta + 3 natural cards of same rank asks whether to start a new Pure meld or merge', () => {
  const existing: Meld[] = [mkPureCanasta('8')];
  const sel = [mkCard('8', 'spades'), mkCard('8', 'hearts'), mkCard('8', 'diamonds')];

  const ask = groupSelectionIntoMelds(sel, existing, true, 'ask');
  assert.equal(ask.valid, false);
  assert.equal(ask.errorKey, 'choose_completed_rank_mode');
  assert.deepEqual(ask.ambiguousRanks, ['8']);
});

test('completed Pure Canasta + coexisting incomplete Impure meld of same rank + 3 natural cards STILL asks instead of silently merging into Impure', () => {
  const existing: Meld[] = [mkPureCanasta('8'), mkIncompleteImpureMeld('8')];
  const sel = [mkCard('8', 'spades'), mkCard('8', 'hearts'), mkCard('8', 'clubs')];

  const ask = groupSelectionIntoMelds(sel, existing, true, 'ask');
  assert.equal(ask.valid, false);
  assert.equal(ask.errorKey, 'choose_completed_rank_mode');
  assert.deepEqual(ask.ambiguousRanks, ['8']);
});

test('choosing "new" creates a brand-new Pure meld alongside the completed Pure Canasta', () => {
  const existing: Meld[] = [mkPureCanasta('8')];
  const sel = [mkCard('8', 'spades'), mkCard('8', 'hearts'), mkCard('8', 'diamonds')];

  const res = groupSelectionIntoMelds(sel, existing, true, 'new');
  assert.equal(res.valid, true);
  assert.equal(res.newMelds.length, 1);
  assert.equal(res.newMelds[0].rank, '8');
  assert.equal(res.newMelds[0].cards.length, 3);
  assert.equal(res.extensions.length, 0);
});

test('choosing "extend" merges into the completed Pure Canasta (respecting preferredExtendMeldId)', () => {
  const pureA = mkPureCanasta('8', 'pure_a');
  const impureOpen = mkIncompleteImpureMeld('8', 'impure_open');
  const existing: Meld[] = [pureA, impureOpen];
  const sel = [mkCard('8', 'spades'), mkCard('8', 'hearts'), mkCard('8', 'diamonds')];

  const res = groupSelectionIntoMelds(sel, existing, true, 'extend', undefined, 'pure_a');
  assert.equal(res.valid, true);
  assert.equal(res.newMelds.length, 0);
  assert.equal(res.extensions.length, 1);
  assert.equal(res.extensions[0].meldId, 'pure_a');
  assert.equal(res.extensions[0].cards.length, 3);
});

test('selecting 3 naturals of a completed Pure rank PLUS a separate pair+wild still prompts for the completed Pure rank', () => {
  const existing: Meld[] = [mkPureCanasta('8')];
  const wild = mkCard('2', 'hearts');
  const sel = [
    mkCard('8', 'spades'),
    mkCard('8', 'hearts'),
    mkCard('8', 'diamonds'),
    mkCard('K', 'spades'),
    mkCard('K', 'hearts'),
    wild,
  ];

  const ask = groupSelectionIntoMelds(sel, existing, true, 'ask', { [wild.id]: 'K' });
  assert.equal(ask.valid, false);
  assert.equal(ask.errorKey, 'choose_completed_rank_mode');
  assert.deepEqual(ask.ambiguousRanks, ['8']);
});

test('selecting only 2 natural cards of a completed Pure rank extends directly without prompting', () => {
  const existing: Meld[] = [mkPureCanasta('8', 'pure_8')];
  const sel = [mkCard('8', 'spades'), mkCard('8', 'hearts')];

  const ask = groupSelectionIntoMelds(sel, existing, true, 'ask');
  assert.equal(ask.valid, true);
  assert.equal(ask.newMelds.length, 0);
  assert.equal(ask.extensions.length, 1);
  assert.equal(ask.extensions[0].meldId, 'pure_8');
});
