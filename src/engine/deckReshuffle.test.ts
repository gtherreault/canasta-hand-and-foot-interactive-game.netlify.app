import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_DISCARD_RESHUFFLES_PER_ROUND,
  buildBalancedFourPiles,
  canReshuffleDiscardPile,
  createInitialRoundState,
  drawCardsForPlayerDetailed,
  executeBotTurn,
  reshuffleDiscardPileIntoPersonalDecks,
  resolveCutPhase,
  totalPersonalDeckCount,
} from './canastaRules';
import type { Card, GameState } from '../types/canasta';

function collectAllCards(state: GameState): Card[] {
  const all: Card[] = [];
  for (const p of state.players) {
    all.push(...p.hand, ...p.foot, ...p.personalDeck);
  }
  for (const m of state.teamMelds.team1) all.push(...m.cards);
  for (const m of state.teamMelds.team2) all.push(...m.cards);
  all.push(...state.discardPile);
  return all;
}

function assertExact270UniqueCards(state: GameState, label: string) {
  const all = collectAllCards(state);
  assert.equal(all.length, 270, `${label}: expected exactly 270 total cards, got ${all.length}`);
  const uniqueIds = new Set(all.map((c) => c.id));
  assert.equal(
    uniqueIds.size,
    270,
    `${label}: expected 270 unique card IDs, found ${uniqueIds.size} (duplicates detected!)`
  );
}

function createPlayingRound(): GameState {
  const initial = createInitialRoundState(
    1,
    { team1: 0, team2: 0 },
    [],
    0,
    ['Prince', 'Johanne', 'Whitney'],
    { name: 'Gilles', gender: 'male', avatarId: 'male_1' }
  );
  assertExact270UniqueCards(initial, 'after createInitialRoundState');
  const playing = resolveCutPhase(initial, 22);
  playing.status = 'PLAYING';
  assertExact270UniqueCards(playing, 'after resolveCutPhase');
  return playing;
}

test('5-deck deal starts with 270 unique cards (67/67/68/68 -> 45/45/45/46 after cut & starter discard)', () => {
  const piles = buildBalancedFourPiles();
  assert.equal(piles.length, 4);
  const sortedLengths = piles.map((p) => p.length).sort((a, b) => a - b);
  assert.deepEqual(sortedLengths, [67, 67, 68, 68]);

  const playing = createPlayingRound();
  const postCutLengths = playing.players.map((p) => p.personalDeck.length).sort((a, b) => a - b);
  assert.deepEqual(postCutLengths, [45, 45, 45, 46]);
  assert.equal(totalPersonalDeckCount(playing), 181);
  assert.equal(playing.discardPile.length, 1);
  assertExact270UniqueCards(playing, 'post-cut verification');
});

test('single player empty deck draws clockwise from next available deck without premature reshuffle', () => {
  const state = createPlayingRound();
  // Move all of player 0's personal deck into discardPile so only player 0 has 0 cards
  const moved = state.players[0].personalDeck.splice(0);
  state.discardPile.push(...moved);
  assert.equal(state.players[0].personalDeck.length, 0);
  assert.equal(canReshuffleDiscardPile(state), false);

  const p1Before = state.players[1].personalDeck.length;
  const result = drawCardsForPlayerDetailed(state, 0, 2);

  assert.equal(result.drawn.length, 2);
  assert.equal(result.reshuffleEvent, null);
  assert.deepEqual(result.borrowedFromNames, [state.players[1].name]);
  assert.equal(state.players[1].personalDeck.length, p1Before - 2);
  assert.equal(state.deckReshuffleCount ?? 0, 0);

  // Put drawn cards into player 0 hand to verify strict 270 conservation
  state.players[0].hand.push(...result.drawn);
  assertExact270UniqueCards(state, 'after single-deck borrow');
});

test('all 4 personal decks empty triggers equal discard pile reshuffle keeping top discard intact', () => {
  const state = createPlayingRound();
  // Empty all 4 personal decks into discard pile (total 181 + 1 = 182 cards in discardPile -> 181 reshuffled)
  for (const pl of state.players) {
    state.discardPile.push(...pl.personalDeck.splice(0));
  }
  assert.equal(totalPersonalDeckCount(state), 0);
  assert.equal(state.discardPile.length, 182);
  const topBefore = state.discardPile[state.discardPile.length - 1];
  assert.equal(canReshuffleDiscardPile(state), true);

  const ev = reshuffleDiscardPileIntoPersonalDecks(state, 0);
  assert.ok(ev, 'Expected DeckReshuffleEvent');
  assert.equal(ev.cardsReshuffled, 181);
  assert.equal(ev.minPerPlayer, 45);
  assert.equal(ev.maxPerPlayer, 46);
  assert.deepEqual(ev.perPlayerCounts, [46, 45, 45, 45]);
  assert.equal(state.discardPile.length, 1);
  assert.equal(state.discardPile[0].id, topBefore.id);
  assert.equal(state.deckReshuffleCount, 1);
  assert.equal(state.deckReshuffleEvent?.id, ev.id);

  const logEntry = (state.actionLog ?? []).find((e) => e.type === 'reshuffle');
  assert.ok(logEntry, 'Expected a reshuffle TableActionEvent in actionLog');
  assert.ok(logEntry.textEn.includes('181 cards'));
  assert.ok(logEntry.textFr.includes('181 cartes'));

  assertExact270UniqueCards(state, 'after full discard pile reshuffle');
});

test('mid-draw reshuffle completes a 2-card draw when only 1 card remains across all 4 decks', () => {
  const state = createPlayingRound();
  // Leave exactly 1 card in player 0's personal deck; move all other personal deck cards into discard pile (80 cards under top)
  const keepOne = state.players[0].personalDeck.splice(0, 1);
  for (const pl of state.players) {
    state.discardPile.push(...pl.personalDeck.splice(0));
  }
  state.players[0].personalDeck.push(...keepOne);
  assert.equal(totalPersonalDeckCount(state), 1);
  assert.equal(state.discardPile.length, 181); // 180 beneath top + 1 top

  const result = drawCardsForPlayerDetailed(state, 0, 2);
  assert.equal(result.drawn.length, 2);
  assert.ok(result.reshuffleEvent, 'Expected mid-draw reshuffle event');
  assert.equal(result.reshuffleEvent.cardsReshuffled, 180);
  assert.deepEqual(result.reshuffleEvent.perPlayerCounts, [45, 45, 45, 45]);
  // Player 0 received 45 then drew the 2nd card from their refilled deck -> 44 left
  assert.deepEqual(
    state.players.map((p) => p.personalDeck.length),
    [44, 45, 45, 45]
  );
  assert.equal(state.discardPile.length, 1);

  state.players[0].hand.push(...result.drawn);
  assertExact270UniqueCards(state, 'after mid-draw reshuffle');
});

test('reshuffle safety cap stops endless reshuffles after MAX_DISCARD_RESHUFFLES_PER_ROUND', () => {
  const state = createPlayingRound();
  for (let roundReshuffle = 1; roundReshuffle <= MAX_DISCARD_RESHUFFLES_PER_ROUND; roundReshuffle += 1) {
    for (const pl of state.players) {
      state.discardPile.push(...pl.personalDeck.splice(0));
    }
    const ev = reshuffleDiscardPileIntoPersonalDecks(state, 0);
    assert.ok(ev, `Expected reshuffle #${roundReshuffle} to succeed`);
    assert.equal(ev.reshuffleNumber, roundReshuffle);
  }

  for (const pl of state.players) {
    state.discardPile.push(...pl.personalDeck.splice(0));
  }
  assert.equal(canReshuffleDiscardPile(state), false);
  assert.equal(reshuffleDiscardPileIntoPersonalDecks(state, 0), null);
  assertExact270UniqueCards(state, 'after hitting reshuffle cap');
});

test('bot turn proactively reshuffles discard pile and conserves all 270 cards when decks empty', () => {
  const state = createPlayingRound();
  // Set current player to bot at seat 1; leave only 2 cards in seat 1 deck and 0 in others
  state.currentPlayerIndex = 1;
  state.turnPhase = 'DRAW';
  const keepTwo = state.players[1].personalDeck.splice(0, 2);
  for (const pl of state.players) {
    state.discardPile.push(...pl.personalDeck.splice(0));
  }
  state.players[1].personalDeck.push(...keepTwo);
  assert.equal(totalPersonalDeckCount(state), 2);
  assertExact270UniqueCards(state, 'before bot turn');

  const afterBot = executeBotTurn(state);
  assert.equal(afterBot.status, 'PLAYING');
  assert.ok(afterBot.deckReshuffleEvent, 'Expected proactive reshuffle after bot emptied last 2 cards');
  assert.ok(totalPersonalDeckCount(afterBot) > 0, 'Expected all personal decks to be refilled');
  const counts = afterBot.players.map((p) => p.personalDeck.length);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `Expected equal distribution, got ${counts}`);
  assertExact270UniqueCards(afterBot, 'after bot turn with reshuffle');
});
