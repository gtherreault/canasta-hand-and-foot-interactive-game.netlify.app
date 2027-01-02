import test from 'node:test';
import assert from 'node:assert/strict';
import { Card, GameState, Meld, Rank } from '../types/canasta';
import {
  BOT_HIGHLIGHT_DURATION_MS,
  BOT_SPEED_DELAY_MS,
  cycleBotSpeed,
  diffBotTurnHighlights,
  getBotSpeedLabel,
} from './botTableFeedback';

function mkCard(id: string, rank: Rank): Card {
  return { id, rank, suit: 'hearts' };
}

function mkState(melds: Meld[], discard: Card[], isHuman = false): GameState {
  return {
    status: 'PLAYING',
    currentPlayerIndex: 1,
    players: [
      { id: 'p0', name: 'Human', isHuman: true, teamId: 'team1' },
      { id: 'p1', name: 'Dolly', isHuman, teamId: 'team2' },
      { id: 'p2', name: 'Partner', isHuman: false, teamId: 'team1' },
      { id: 'p3', name: 'Edith', isHuman: false, teamId: 'team2' },
    ],
    teamMelds: { team1: [], team2: melds },
    discardPile: discard,
  } as unknown as GameState;
}

test('bot speed modes have strictly ordered delays and cycle cleanly', () => {
  assert.ok(BOT_SPEED_DELAY_MS.fast < BOT_SPEED_DELAY_MS.normal);
  assert.ok(BOT_SPEED_DELAY_MS.normal < BOT_SPEED_DELAY_MS.slow);
  assert.ok(BOT_HIGHLIGHT_DURATION_MS.fast < BOT_HIGHLIGHT_DURATION_MS.normal);
  assert.ok(BOT_HIGHLIGHT_DURATION_MS.normal < BOT_HIGHLIGHT_DURATION_MS.slow);

  assert.equal(cycleBotSpeed('slow'), 'normal');
  assert.equal(cycleBotSpeed('normal'), 'fast');
  assert.equal(cycleBotSpeed('fast'), 'slow');
  assert.equal(getBotSpeedLabel('fast', 'en'), 'Fast');
  assert.equal(getBotSpeedLabel('fast', 'fr'), 'Rapide');
});

test('diffBotTurnHighlights detects newly created melds, extended melds, and new top discard card', () => {
  const prevMeld: Meld = {
    id: 'm1',
    rank: 'K',
    cards: [mkCard('c1', 'K'), mkCard('c2', 'K'), mkCard('c3', 'K')],
  };
  const nextMeldExtended: Meld = {
    id: 'm1',
    rank: 'K',
    cards: [mkCard('c1', 'K'), mkCard('c2', 'K'), mkCard('c3', 'K'), mkCard('c4', 'K'), mkCard('c5', 'K')],
  };
  const nextMeldNew: Meld = {
    id: 'm2',
    rank: 'A',
    cards: [mkCard('a1', 'A'), mkCard('a2', 'A'), mkCard('a3', 'A')],
  };

  const prev = mkState([prevMeld], [mkCard('d1', '5')]);
  const next = mkState([nextMeldExtended, nextMeldNew], [mkCard('d1', '5'), mkCard('d2', '9')]);

  const diff = diffBotTurnHighlights(prev, next, 12345);
  assert.ok(diff);
  assert.equal(diff.key, 12345);
  assert.equal(diff.actorName, 'Dolly');
  assert.equal(diff.teamId, 'team2');
  assert.deepEqual(diff.highlightedMeldDeltas, { m1: 2, m2: 3 });
  assert.equal(diff.highlightedDiscardCardId, 'd2');
});

test('diffBotTurnHighlights ignores human turns and returns null when nothing changed', () => {
  const prevHuman = mkState([], [mkCard('d1', '5')], true);
  const nextHuman = mkState([], [mkCard('d1', '5'), mkCard('d2', '9')], true);
  assert.equal(diffBotTurnHighlights(prevHuman, nextHuman, 1), null);

  const same = mkState([], [mkCard('d1', '5')], false);
  assert.equal(diffBotTurnHighlights(same, same, 1), null);
});
