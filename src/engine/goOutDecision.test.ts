import test from 'node:test';
import assert from 'node:assert/strict';
import { Card, GameState, Meld, Rank, Suit } from '../types/canasta';
import {
  assessPartnerGoOutWithThrees,
  createInitialRoundState,
  evaluateBotPartnerGoOutAnswer,
  executeBotTurn,
  finalizeRound,
} from './canastaRules';
import { getStarterIndexForRound } from './firstPlayerCut';

function c(id: string, rank: Rank, suit: Suit = 'spades'): Card {
  return { id, rank, suit };
}

function makeCanasta(id: string, rank: Rank, impure = false): Meld {
  const cards: Card[] = [
    c(`${id}_1`, rank, 'spades'),
    c(`${id}_2`, rank, 'hearts'),
    c(`${id}_3`, rank, 'clubs'),
    c(`${id}_4`, rank, 'diamonds'),
    c(`${id}_5`, rank, 'spades'),
    c(`${id}_6`, rank, 'hearts'),
    impure ? c(`${id}_7`, '2', 'clubs') : c(`${id}_7`, rank, 'clubs'),
  ];
  return { id, rank, cards };
}

function buildGoOutScenario(opts: {
  partnerHand: Card[];
  oppCanastaCount: number;
  oppInFoot: [boolean, boolean];
  deckRemaining?: number;
}): GameState {
  const state = createInitialRoundState(1, { team1: 0, team2: 0 }, []);
  state.status = 'PLAYING';
  state.turnPhase = 'PLAY';

  // Team 1 has 3 Pure + 3 Impure (can go out)
  state.teamMelds.team1 = [
    makeCanasta('t1_p1', 'A', false),
    makeCanasta('t1_p2', 'K', false),
    makeCanasta('t1_p3', 'Q', false),
    makeCanasta('t1_i1', 'J', true),
    makeCanasta('t1_i2', '10', true),
    makeCanasta('t1_i3', '9', true),
  ];

  // Team 2 has requested number of Canastas
  const oppRanks: Rank[] = ['8', '7', '6', '5', '4', 'K'];
  state.teamMelds.team2 = Array.from({ length: opts.oppCanastaCount }, (_, idx) =>
    makeCanasta(`t2_c${idx}`, oppRanks[idx % oppRanks.length], idx % 2 === 1)
  );

  // Players setup: 0 (Human, team1), 1 (Opp1, team2), 2 (Partner, team1), 3 (Opp2, team2)
  state.players[0].inFoot = true;
  state.players[0].hasOpened = true;
  state.players[0].hand = [];
  state.players[0].foot = [c('h_a', 'A')];

  state.players[2].inFoot = true;
  state.players[2].hasOpened = true;
  state.players[2].hand = [];
  state.players[2].foot = [...opts.partnerHand];

  state.players[1].inFoot = opts.oppInFoot[0];
  state.players[1].hasOpened = true;
  state.players[1].hand = opts.oppInFoot[0] ? [] : [c('o1_h', '5')];
  state.players[1].foot = [c('o1_f', '6')];

  state.players[3].inFoot = opts.oppInFoot[1];
  state.players[3].hasOpened = true;
  state.players[3].hand = opts.oppInFoot[1] ? [] : [c('o2_h', '7')];
  state.players[3].foot = [c('o2_f', '8')];

  const remaining = opts.deckRemaining ?? 20;
  state.players.forEach((p, idx) => {
    p.personalDeck =
      idx === 0
        ? Array.from({ length: remaining }, (_, i) => c(`dk_${i}`, '9'))
        : [];
  });

  return state;
}

test('Partner with a 3 in hand refuses go-out when opponents have picked up their feet and have several canastas', () => {
  const state = buildGoOutScenario({
    partnerHand: [c('p_3', '3', 'hearts'), c('p_9', '9', 'spades')],
    oppCanastaCount: 4,
    oppInFoot: [true, true],
  });

  const assessment = assessPartnerGoOutWithThrees(state, 2);
  assert.equal(assessment.approved, false);
  assert.equal(assessment.threesInHand, 1);
  assert.equal(assessment.threesPenalty, 100);
  assert.equal(assessment.exceptionKind, 'none');

  const reply = evaluateBotPartnerGoOutAnswer(state, 2);
  assert.equal(reply.approved, false);
  assert.match(reply.reasonEn, /No, wait/i);
});

test('Partner with a 3 approves go-out exception when an opponent has NOT picked up their Foot yet', () => {
  const state = buildGoOutScenario({
    partnerHand: [c('p_3', '3', 'spades'), c('p_k', 'K', 'hearts')],
    oppCanastaCount: 4,
    oppInFoot: [false, true], // One opponent still trapped in Hand with unpicked Foot!
  });

  const assessment = assessPartnerGoOutWithThrees(state, 2);
  assert.equal(assessment.approved, true);
  assert.equal(assessment.exceptionKind, 'opp_unpicked_foot');
  assert.equal(assessment.oppUnpickedFeet, 1);
});

test('Partner with a 3 approves go-out exception when opponents have very few canastas (<= 2)', () => {
  const state = buildGoOutScenario({
    partnerHand: [c('p_3', '3', 'diamonds'), c('p_q', 'Q', 'clubs')],
    oppCanastaCount: 1, // Very few opponent Canastas -> massive lead compensates for -100
    oppInFoot: [true, true],
  });

  const assessment = assessPartnerGoOutWithThrees(state, 2);
  assert.equal(assessment.approved, true);
  assert.equal(assessment.exceptionKind, 'few_opp_canastas');
});

test('Partner with no 3s in hand approves go-out immediately', () => {
  const state = buildGoOutScenario({
    partnerHand: [c('p_k', 'K', 'clubs'), c('p_q', 'Q', 'hearts')],
    oppCanastaCount: 5,
    oppInFoot: [true, true],
  });

  const assessment = assessPartnerGoOutWithThrees(state, 2);
  assert.equal(assessment.approved, true);
  assert.equal(assessment.threesInHand, 0);
});

test('Bot discards a 3 ASAP on its turn before any other card', () => {
  const state = buildGoOutScenario({
    partnerHand: [c('p_3', '3', 'clubs'), c('p_4', '4', 'spades'), c('p_5', '5', 'hearts')],
    oppCanastaCount: 4,
    oppInFoot: [true, true],
  });
  state.currentPlayerIndex = 2;
  state.turnPhase = 'DRAW';
  state.players[2].personalDeck = [c('d1', '7', 'diamonds'), c('d2', '8', 'clubs')];

  const after = executeBotTurn(state, false);
  const topDiscard = after.discardPile[after.discardPile.length - 1];
  assert.equal(topDiscard.rank, '3');
  assert.equal(after.players[2].foot.some((card) => card.rank === '3'), false);
});

test('Round 4 ending with both teams under 10,000 pts unlocks a deciding 5th round', () => {
  const state = createInitialRoundState(4, { team1: 5200, team2: 4900 }, []);
  state.status = 'PLAYING';
  state.teamMelds.team1 = [
    makeCanasta('r4_p1', 'A', false),
    makeCanasta('r4_p2', 'K', false),
    makeCanasta('r4_p3', 'Q', false),
    makeCanasta('r4_i1', 'J', true),
    makeCanasta('r4_i2', '10', true),
    makeCanasta('r4_i3', '9', true),
  ];
  state.players.forEach((p) => {
    p.hand = [];
    p.foot = [];
    p.inFoot = true;
  });

  const afterR4 = finalizeRound(state, state.players[0], 'Round 4 ended', 'Manche 4 terminée');
  assert.ok(afterR4.teamScores.team1 < 10000);
  assert.ok(afterR4.teamScores.team2 < 10000);
  assert.equal(afterR4.maxRounds, 5);
  assert.equal(afterR4.status, 'ROUND_SUMMARY');

  // Round 5 starter rotates clockwise back to Round 1 starter
  assert.equal(getStarterIndexForRound(2, 5), 2);

  // When Round 5 finishes, the match ends cleanly
  const r5 = createInitialRoundState(5, afterR4.teamScores, afterR4.roundHistory);
  assert.equal(r5.maxRounds, 5);
  r5.players.forEach((p) => {
    p.hand = [];
    p.foot = [];
  });
  const afterR5 = finalizeRound(r5, r5.players[0], 'Round 5 ended', 'Manche 5 terminée');
  assert.equal(afterR5.status, 'GAME_OVER');
  assert.equal(afterR5.maxRounds, 5);
});

test('Round 4 ending with a team at >= 10,000 pts ends the match normally without a 5th round', () => {
  const state = createInitialRoundState(4, { team1: 8200, team2: 6500 }, []);
  state.status = 'PLAYING';
  state.teamMelds.team1 = [
    makeCanasta('r4b_p1', 'A', false),
    makeCanasta('r4b_p2', 'K', false),
    makeCanasta('r4b_p3', 'Q', false),
    makeCanasta('r4b_i1', 'J', true),
    makeCanasta('r4b_i2', '10', true),
    makeCanasta('r4b_i3', '9', true),
  ];
  state.players.forEach((p) => {
    p.hand = [];
    p.foot = [];
    p.inFoot = true;
  });

  const afterR4 = finalizeRound(state, state.players[0], 'Round 4 ended', 'Manche 4 terminée');
  assert.ok(afterR4.teamScores.team1 >= 10000);
  assert.equal(afterR4.maxRounds, 4);
  assert.equal(afterR4.status, 'GAME_OVER');
});

