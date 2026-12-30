import test from 'node:test';
import assert from 'node:assert/strict';
import { Card, GameState, Meld, Rank, Suit } from '../types/canasta';
import {
  analyzeTableSituation,
  assessPartnerGoOutWithThrees,
  computeStrategicHint,
  createInitialRoundState,
  executeBotTurn,
} from './canastaRules';
import { getTableReactionPreset } from '../components/TableReactionsBar';

function c(id: string, rank: Rank, suit: Suit = 'spades'): Card {
  return { id, rank, suit };
}

function makeMeld(id: string, rank: Rank, naturalCount: number, wildCount = 0): Meld {
  const suits: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];
  const cards: Card[] = [];
  for (let i = 0; i < naturalCount; i += 1) {
    cards.push(c(`${id}_n${i}`, rank, suits[i % suits.length]));
  }
  for (let w = 0; w < wildCount; w += 1) {
    cards.push(c(`${id}_w${w}`, '2', suits[w % suits.length]));
  }
  return { id, rank, cards };
}

function makeBaseState(): GameState {
  const state = createInitialRoundState(1, { team1: 0, team2: 0 }, []);
  state.status = 'PLAYING';
  state.turnPhase = 'PLAY';
  state.teamOpened = { team1: true, team2: true };
  state.players.forEach((p, idx) => {
    p.hasOpened = true;
    p.skillLevel = 'guru';
    p.personalDeck =
      idx === 0
        ? Array.from({ length: 24 }, (_, i) => c(`dk_${i}`, '9'))
        : [];
  });
  return state;
}

test('Partner Foot rule: bot partner refuses & never asks human to go out if partner has not picked up Foot', () => {
  const state = makeBaseState();
  // Team 1 can go out (3 Pure + 3 Impure)
  state.teamMelds.team1 = [
    makeMeld('t1_p1', 'A', 7, 0),
    makeMeld('t1_p2', 'K', 7, 0),
    makeMeld('t1_p3', 'Q', 7, 0),
    makeMeld('t1_i1', 'J', 6, 1),
    makeMeld('t1_i2', '10', 6, 1),
    makeMeld('t1_i3', '9', 6, 1),
  ];
  // Both opponents HAVE picked up their Foot (not trapped!)
  state.players[1].inFoot = true;
  state.players[1].hand = [];
  state.players[1].foot = [c('o1_1', '5'), c('o1_2', '6')];
  state.players[3].inFoot = true;
  state.players[3].hand = [];
  state.players[3].foot = [c('o2_1', '7'), c('o2_2', '8')];

  // Human (seat 0) has NOT picked up their Foot yet!
  state.players[0].inFoot = false;
  state.players[0].hand = [c('h1', 'K'), c('h2', 'Q'), c('h3', 'J'), c('h4', '10')];
  state.players[0].foot = Array.from({ length: 11 }, (_, i) => c(`hf_${i}`, '8'));

  // Bot partner (seat 2) is in Foot and could empty to 0 cards if allowed
  state.players[2].inFoot = true;
  state.players[2].hand = [];
  state.players[2].foot = [c('b_a1', 'A')];
  state.players[2].personalDeck = [c('bd1', 'A'), c('bd2', 'K')];
  state.currentPlayerIndex = 2;
  state.turnPhase = 'DRAW';

  // Assessment for seat 0 MUST refuse because seat 0 hasn't picked up their Foot!
  const assessment = assessPartnerGoOutWithThrees(state, 0);
  assert.equal(assessment.approved, false);
  assert.equal(assessment.holdReason, 'partner_unpicked_foot');

  // Bot partner MUST NOT ask human to end the round!
  const after = executeBotTurn(state);
  assert.equal(after.pendingGoOutRequest, null);
  assert.equal(after.status, 'PLAYING');
});

test('Partner Foot rule exception: approves when opposing team is also trapped without picking up their Foot', () => {
  const state = makeBaseState();
  state.teamMelds.team1 = [
    makeMeld('t1_p1', 'A', 7, 0),
    makeMeld('t1_p2', 'K', 7, 0),
    makeMeld('t1_p3', 'Q', 7, 0),
    makeMeld('t1_i1', 'J', 6, 1),
    makeMeld('t1_i2', '10', 6, 1),
    makeMeld('t1_i3', '9', 6, 1),
  ];

  // Human (seat 0) has NOT picked up Foot
  state.players[0].inFoot = false;
  state.players[0].hand = [c('h1', '5'), c('h2', '6')];
  state.players[0].foot = Array.from({ length: 11 }, (_, i) => c(`hf_${i}`, '7'));

  // BOTH opponents ALSO haven't picked up their Foot (massive offsetting negative points!)
  state.players[1].inFoot = false;
  state.players[1].hand = [c('o1_1', 'K'), c('o1_2', 'Q'), c('o1_3', 'J')];
  state.players[1].foot = Array.from({ length: 11 }, (_, i) => c(`o1f_${i}`, '8'));
  state.players[3].inFoot = false;
  state.players[3].hand = [c('o2_1', 'A'), c('o2_2', '10'), c('o2_3', '9')];
  state.players[3].foot = Array.from({ length: 11 }, (_, i) => c(`o2f_${i}`, '4'));

  const assessment = assessPartnerGoOutWithThrees(state, 0);
  assert.equal(assessment.approved, true);
  assert.equal(assessment.exceptionKind, 'opp_unpicked_foot');
});

test('Opponent missing Pure Canasta: keep going when not 1 card away, but close immediately when 1 card away', () => {
  const state = makeBaseState();
  // Team 1 can go out AND has an open incomplete Pure meld (5 cards) to build more Canastas!
  state.teamMelds.team1 = [
    makeMeld('t1_p1', 'A', 7, 0),
    makeMeld('t1_p2', 'K', 7, 0),
    makeMeld('t1_p3', 'Q', 7, 0),
    makeMeld('t1_i1', 'J', 6, 1),
    makeMeld('t1_i2', '10', 6, 1),
    makeMeld('t1_i3', '9', 6, 1),
    makeMeld('t1_open_p', '8', 5, 0), // Actively building a 4th Pure Canasta!
  ];
  // Opponents have 2 Pure + 3 Impure, and their open Pure meld only has 4 cards (NOT 1 card away)
  state.teamMelds.team2 = [
    makeMeld('t2_p1', '7', 7, 0),
    makeMeld('t2_p2', '6', 7, 0),
    makeMeld('t2_i1', '5', 6, 1),
    makeMeld('t2_i2', '4', 6, 1),
    makeMeld('t2_i3', 'K', 6, 1),
    makeMeld('t2_open_p', 'Q', 4, 0),
  ];

  // Everyone is in Foot
  state.players.forEach((p, idx) => {
    p.inFoot = true;
    p.hand = [];
    p.foot = idx === 2 ? [c('p2_1', '8'), c('p2_2', '8')] : [c(`f_${idx}_1`, '5'), c(`f_${idx}_2`, '6')];
  });

  const sitSafe = analyzeTableSituation(state, 'team1');
  assert.equal(sitSafe.oppMissingPure, true);
  assert.equal(sitSafe.oppPureOneCardAway, false);
  assert.equal(sitSafe.ownCanBuildMoreCanastas, true);

  // Should hold off and keep building more Canastas!
  const holdAssessment = assessPartnerGoOutWithThrees(state, 2);
  assert.equal(holdAssessment.approved, false);
  assert.equal(holdAssessment.holdReason, 'build_more_canastas');

  // Now opponents reach 6 cards on their open Pure meld (ONLY 1 CARD AWAY!)
  state.teamMelds.team2[5] = makeMeld('t2_open_p', 'Q', 6, 0);
  const sitUrgent = analyzeTableSituation(state, 'team1');
  assert.equal(sitUrgent.oppPureOneCardAway, true);
  assert.deepEqual(sitUrgent.oppPureOneCardAwayRanks, ['Q']);

  // Timing is crucial — MUST approve closing immediately!
  const urgentAssessment = assessPartnerGoOutWithThrees(state, 2);
  assert.equal(urgentAssessment.approved, true);
  assert.equal(urgentAssessment.oppPureOneCardAway, true);
});

test('Late-round wild card shedding: bot discards Joker (-50) first when opponents are likely to end the round', () => {
  const state = makeBaseState();
  // Opponents have 3 Pure + 3 Impure and seat 1 is in Foot with only 2 cards -> oppLikelyEndingSoon = true!
  state.teamMelds.team2 = [
    makeMeld('t2_p1', 'A', 7, 0),
    makeMeld('t2_p2', 'K', 7, 0),
    makeMeld('t2_p3', 'Q', 7, 0),
    makeMeld('t2_i1', 'J', 6, 1),
    makeMeld('t2_i2', '10', 6, 1),
    makeMeld('t2_i3', '9', 6, 1),
  ];
  // Team 1 has only Pure melds (no open impure slot)
  state.teamMelds.team1 = [makeMeld('t1_p1', '8', 5, 0)];

  state.players[1].inFoot = true;
  state.players[1].hand = [];
  state.players[1].foot = [c('o1_a', 'A'), c('o1_k', 'K')];
  state.players[3].inFoot = true;
  state.players[3].hand = [];
  state.players[3].foot = [c('o3_a', 'Q'), c('o3_k', 'J')];

  // Bot (seat 2, Guru) is in Foot holding a Joker (-50), a 2 (-20), and dead naturals
  state.players[2].inFoot = true;
  state.players[2].hand = [];
  state.players[2].foot = [
    c('b_joker', 'JOKER', 'joker'),
    c('b_two', '2', 'hearts'),
    c('b_4', '4', 'spades'),
    c('b_5', '5', 'clubs'),
  ];
  state.players[2].personalDeck = [c('bd1', '6', 'diamonds'), c('bd2', '7', 'hearts')];
  state.currentPlayerIndex = 2;
  state.turnPhase = 'DRAW';

  const sit = analyzeTableSituation(state, 'team1');
  assert.equal(sit.oppLikelyEndingSoon, true);

  const after = executeBotTurn(state, false);
  const discarded = after.discardPile[after.discardPile.length - 1];
  assert.equal(discarded.rank, 'JOKER', 'Bot should shed the -50 Joker first when opponents are about to go out');
});

test('Pure-first discipline: bot holds natural pairs instead of burning them on extra Impure melds when 3 Impure tracks exist', () => {
  const state = makeBaseState();
  // Team 1 already has 3 Impure Canastas, only 1 Pure Canasta -> needs Pure Canastas!
  state.teamMelds.team1 = [
    makeMeld('t1_p1', 'A', 7, 0),
    makeMeld('t1_i1', 'J', 6, 1),
    makeMeld('t1_i2', '10', 6, 1),
    makeMeld('t1_i3', '9', 6, 1),
  ];
  state.teamMelds.team2 = [makeMeld('t2_p1', '4', 4, 0)];

  // Bot (seat 2, Guru) holds a natural pair of Kings + a wild 2 + unrelated singletons
  state.players[2].inFoot = true;
  state.players[2].hand = [];
  state.players[2].foot = [
    c('b_k1', 'K', 'spades'),
    c('b_k2', 'K', 'hearts'),
    c('b_w', '2', 'clubs'),
    c('b_5', '5', 'diamonds'),
    c('b_6', '6', 'spades'),
  ];
  state.players[2].personalDeck = [c('bd1', '7', 'hearts'), c('bd2', '8', 'clubs')];
  state.currentPlayerIndex = 2;
  state.turnPhase = 'DRAW';

  const after = executeBotTurn(state, false);
  // Bot must NOT have created a 4th Impure meld out of the natural pair of Kings!
  const kingImpureMeld = after.teamMelds.team1.find(
    (m) => m.rank === 'K' && m.cards.some((card) => card.rank === '2' || card.rank === 'JOKER')
  );
  assert.equal(kingImpureMeld, undefined, 'Bot should hold natural pair of Kings for Pure Canasta instead of creating a 4th Impure meld');
  // Bot should still hold BOTH Kings in its Foot!
  const kingsRemaining = after.players[2].foot.filter((card) => card.rank === 'K').length;
  assert.equal(kingsRemaining, 2, 'Bot should protect its natural pair of Kings during discard');
});

test('Direct Foot pickup sets directContinuation: true on actionLog foot event; discard-into-Foot sets false', () => {
  const state = makeBaseState();
  state.teamMelds.team2 = [makeMeld('t2_p1', 'K', 4, 0)];
  // Opponent bot (seat 1) has 2 Kings in Hand + draws 2 Kings -> melds all 4 Kings -> Hand hits 0 mid-turn -> direct Foot continuation!
  state.players[1].inFoot = false;
  state.players[1].hand = [c('o1_k1', 'K', 'spades'), c('o1_k2', 'K', 'hearts')];
  state.players[1].foot = [
    c('o1_f1', '4', 'spades'),
    c('o1_f2', '5', 'hearts'),
    c('o1_f3', '6', 'clubs'),
    c('o1_f4', '7', 'diamonds'),
  ];
  state.players[1].personalDeck = [c('o1_d1', 'K', 'clubs'), c('o1_d2', 'K', 'diamonds')];
  state.currentPlayerIndex = 1;
  state.turnPhase = 'DRAW';

  const afterDirect = executeBotTurn(state);
  assert.equal(afterDirect.players[1].inFoot, true);
  const directFootEvent = (afterDirect.actionLog ?? []).find((ev) => ev.type === 'foot' && ev.teamId === 'team2');
  assert.ok(directFootEvent, 'Expected a foot TableActionEvent in actionLog');
  assert.equal(directFootEvent.directContinuation, true);

  // Now test discard-into-Foot (bot only has 1 dead card left after melding, discards it -> Foot next turn)
  const state2 = makeBaseState();
  state2.teamMelds.team2 = [makeMeld('t2_p1', 'K', 4, 0)];
  state2.players[1].inFoot = false;
  state2.players[1].hand = [];
  state2.players[1].foot = [c('o1_f1', '4'), c('o1_f2', '5'), c('o1_f3', '6')];
  // Draws 1 King (melds onto K) + 1 dead 5 (discards to empty Hand!)
  state2.players[1].personalDeck = [c('o1_d1', 'K', 'clubs'), c('o1_d2', '5', 'diamonds')];
  state2.currentPlayerIndex = 1;
  state2.turnPhase = 'DRAW';

  const afterDiscardFoot = executeBotTurn(state2);
  assert.equal(afterDiscardFoot.players[1].inFoot, true);
  const nextTurnFootEvent = (afterDiscardFoot.actionLog ?? []).find((ev) => ev.type === 'foot' && ev.teamId === 'team2');
  assert.ok(nextTurnFootEvent);
  assert.equal(nextTurnFootEvent.directContinuation, false);
});

test('Coach strategic hint reflects unpicked partner Foot, 1-card-away Pure timing, and Pas de classe preset exists', () => {
  const preset = getTableReactionPreset('pas_de_classe');
  assert.ok(preset);
  assert.equal(preset.labelFr, 'Pas de classe !');

  const state = makeBaseState();
  state.teamMelds.team1 = [
    makeMeld('t1_p1', 'A', 7, 0),
    makeMeld('t1_p2', 'K', 7, 0),
    makeMeld('t1_p3', 'Q', 7, 0),
    makeMeld('t1_i1', 'J', 6, 1),
    makeMeld('t1_i2', '10', 6, 1),
    makeMeld('t1_i3', '9', 6, 1),
  ];
  state.players[0].inFoot = true;
  state.players[0].hand = [];
  state.players[0].foot = [c('h_a', 'A'), c('h_k', 'K')];
  // Partner (seat 2) has NOT picked up Foot while both opponents ARE in Foot
  state.players[2].inFoot = false;
  state.players[2].hand = [c('p_1', '5'), c('p_2', '6')];
  state.players[2].foot = Array.from({ length: 11 }, (_, i) => c(`pf_${i}`, '7'));
  state.players[1].inFoot = true;
  state.players[1].hand = [];
  state.players[1].foot = [c('o1_1', '4')];
  state.players[3].inFoot = true;
  state.players[3].hand = [];
  state.players[3].foot = [c('o2_1', '5')];

  const hintHold = computeStrategicHint(state, 0);
  assert.notEqual(hintHold.category, 'go_out', 'Hint must NOT advise going out while partner has not picked up Foot');
  assert.match(hintHold.detailEn, /Foot/i);

  // Now partner IS in Foot, and opponents are 1 card away from a Pure Canasta!
  state.players[2].inFoot = true;
  state.players[2].hand = [];
  state.players[2].foot = [c('p_1', '5'), c('p_2', '6')];
  state.teamMelds.team2 = [
    makeMeld('t2_p1', '7', 7, 0),
    makeMeld('t2_p2', '6', 7, 0),
    makeMeld('t2_open_p', '5', 6, 0), // 1 card away!
  ];
  const hintUrgent = computeStrategicHint(state, 0);
  assert.equal(hintUrgent.category, 'go_out');
  assert.match(hintUrgent.detailEn, /1 card away/i);
});

test('Beginner bot in Hand picks up Foot even when team already has 3 Pure + 4 Impure Canastas', () => {
  const state = makeBaseState();
  // Team 2 already has 3 Pure + 4 Impure Canastas (impureTracks = 4)
  state.teamMelds.team2 = [
    makeMeld('t2_p1', '7', 7, 0),
    makeMeld('t2_p2', '9', 7, 0),
    makeMeld('t2_p3', 'Q', 7, 0),
    makeMeld('t2_i1', '8', 6, 1),
    makeMeld('t2_i2', '10', 6, 1),
    makeMeld('t2_i3', 'K', 6, 1),
    makeMeld('t2_i4', 'A', 6, 1),
  ];
  state.players[3].skillLevel = 'beginner';
  state.players[3].inFoot = false;
  // Nina has 1 dead card (6♥) + 1 pair (4♠, 4♦) and draws a wild 2 + dead? Wait: has [6♥, 4♠] and draws [4♦, 2♣] -> 2×4+2 melds, discards 6♥ -> picks up Foot!
  state.players[3].hand = [c('n_6', '6', 'hearts'), c('n_4a', '4', 'spades')];
  state.players[3].foot = Array.from({ length: 11 }, (_, i) => c(`nf_${i}`, 'J'));
  state.players[3].personalDeck = [c('nd1', '4', 'diamonds'), c('nd2', '2', 'clubs')];
  state.currentPlayerIndex = 3;
  state.turnPhase = 'DRAW';

  const after = executeBotTurn(state);
  assert.equal(after.players[3].inFoot, true, 'Beginner bot must meld pair+wild to empty Hand and pick up Foot even with 4 Impure Canastas');
});

test('Beginner bot in Foot ready to go out never randomly discards a meldable card over a dead card', () => {
  for (let run = 0; run < 25; run += 1) {
    const state = makeBaseState();
    state.teamMelds.team2 = [
      makeMeld('t2_p1', '7', 7, 0),
      makeMeld('t2_p2', '9', 7, 0),
      makeMeld('t2_p3', 'Q', 7, 0),
      makeMeld('t2_i1', '8', 6, 1),
      makeMeld('t2_i2', '10', 6, 1),
      makeMeld('t2_i3', 'K', 6, 1),
    ];
    state.players[1].skillLevel = 'beginner';
    state.players[1].inFoot = true;
    state.players[1].hand = [];
    // John has dead 6♣ in Foot, draws 8♦ and K♠ (both meldable on team2's table)
    state.players[1].foot = [c('j_6', '6', 'clubs')];
    state.players[1].personalDeck = [c('jd1', '8', 'diamonds'), c('jd2', 'K', 'spades')];
    state.players[3].inFoot = true;
    state.players[3].hand = [];
    state.players[3].foot = [c('n_k', 'K', 'hearts')];
    state.currentPlayerIndex = 1;
    state.turnPhase = 'DRAW';

    const after = executeBotTurn(state);
    const discarded = after.discardPile[after.discardPile.length - 1];
    assert.equal(discarded.rank, '6', 'Beginner bot in Foot ready to go out must ALWAYS discard dead 6 and keep meldable card');
    assert.equal(after.players[1].foot.length, 1);
    assert.notEqual(after.players[1].foot[0].rank, '6');
  }
});

test('Bot team with 4 Pure + 3 Impure and 1 card each in Foot closes immediately instead of stalling for build_more_canastas', () => {
  const state = makeBaseState();
  // Round 2 scenario: John & Nina have 4 Pure + 3 Impure (7 Canastas) + 1 card each in Foot + 2 open melds (3-card 7s, 5-card Ks)
  state.teamMelds.team2 = [
    makeMeld('t2_p1', '4', 8, 0),
    makeMeld('t2_p2', '8', 7, 0),
    makeMeld('t2_p3', 'J', 8, 0),
    makeMeld('t2_p4', 'Q', 10, 0),
    makeMeld('t2_i1', '5', 5, 2),
    makeMeld('t2_i2', '6', 6, 2),
    makeMeld('t2_i3', '10', 5, 2),
    makeMeld('t2_open_7', '7', 3, 0),
    makeMeld('t2_open_k', 'K', 5, 0),
  ];
  // Jimmy & Dolly have 2 Pure + 4 Impure (6 Canastas) + 5-card Pure meld of 4s, both in Foot!
  state.teamMelds.team1 = [
    makeMeld('t1_p1', '7', 7, 0),
    makeMeld('t1_p2', 'J', 7, 0),
    makeMeld('t1_i1', '8', 6, 1),
    makeMeld('t1_i2', 'Q', 5, 2),
    makeMeld('t1_i3', 'K', 6, 1),
    makeMeld('t1_i4', 'A', 8, 2),
    makeMeld('t1_open_4', '4', 5, 0),
  ];
  state.players.forEach((p) => {
    p.inFoot = true;
    p.hand = [];
    p.foot = [c(`f_${p.id}`, 'Q')];
  });

  const assessment = assessPartnerGoOutWithThrees(state, 3);
  assert.equal(assessment.approved, true, 'Must approve closing immediately when already at 7 Canastas and opponents threaten 3rd Pure');
  assert.notEqual(assessment.holdReason, 'build_more_canastas');
});

test('Partner with unpicked Foot or 3 approves emergency finish when opponents already have 3 Pure + 3 Impure and <= 3 cards in Foot', () => {
  const state = makeBaseState();
  state.teamMelds.team2 = [
    makeMeld('t2_p1', '7', 7, 0),
    makeMeld('t2_p2', '9', 7, 0),
    makeMeld('t2_p3', 'Q', 7, 0),
    makeMeld('t2_i1', '8', 6, 1),
    makeMeld('t2_i2', '10', 6, 1),
    makeMeld('t2_i3', 'K', 6, 1),
  ];
  // Opponents ALSO have 3 Pure + 3 Impure and Dolly has only 1 card left in Foot!
  state.teamMelds.team1 = [
    makeMeld('t1_p1', '4', 7, 0),
    makeMeld('t1_p2', '6', 7, 0),
    makeMeld('t1_p3', 'A', 7, 0),
    makeMeld('t1_i1', '5', 6, 1),
    makeMeld('t1_i2', 'J', 6, 1),
    makeMeld('t1_i3', 'K', 6, 1),
  ];
  state.players[0].inFoot = true;
  state.players[0].hand = [];
  state.players[0].foot = [c('h_1', '4'), c('h_2', '4')];
  state.players[2].inFoot = true;
  state.players[2].hand = [];
  state.players[2].foot = [c('d_1', 'A')]; // Only 1 card left in Foot!
  state.players[1].inFoot = true;
  state.players[1].hand = [];
  state.players[1].foot = [c('j_1', '7')];
  // Nina is still in Hand
  state.players[3].inFoot = false;
  state.players[3].hand = [c('n_1', '6')];
  state.players[3].foot = Array.from({ length: 11 }, (_, i) => c(`nf_${i}`, '8'));

  const assessmentUnpicked = assessPartnerGoOutWithThrees(state, 3);
  assert.equal(assessmentUnpicked.approved, true, 'Must approve emergency finish when opponents are about to go out anyway');

  // Same check when partner IS in Foot but holds a 3 (-100)
  state.players[3].inFoot = true;
  state.players[3].hand = [];
  state.players[3].foot = [c('n_3', '3', 'hearts')];
  const assessmentThree = assessPartnerGoOutWithThrees(state, 3);
  assert.equal(assessmentThree.approved, true, 'Must approve emergency finish despite holding a 3 when opponents are about to go out');
});

test('Go-out permission checks partner.isHuman instead of hardcoded team1 (no deadlock for all-bot team1, asks human on team2)', () => {
  const state = makeBaseState();
  state.teamMelds.team1 = [
    makeMeld('t1_p1', 'A', 7, 0),
    makeMeld('t1_p2', 'K', 7, 0),
    makeMeld('t1_p3', 'Q', 7, 0),
    makeMeld('t1_i1', 'J', 6, 1),
    makeMeld('t1_i2', '10', 6, 1),
    makeMeld('t1_i3', '9', 6, 1),
  ];
  state.players.forEach((p) => {
    p.isHuman = false;
    p.inFoot = true;
    p.hand = [];
    p.foot = [c(`f_${p.id}`, '5')];
  });
  state.players[2].foot = [c('b_a1', 'A')];
  state.players[2].personalDeck = [c('bd1', 'K'), c('bd2', 'Q')];
  state.currentPlayerIndex = 2;
  state.turnPhase = 'DRAW';

  const afterAllBot = executeBotTurn(state);
  assert.equal(afterAllBot.pendingGoOutRequest, null, 'All-bot team1 must never deadlock waiting on pendingGoOutRequest');
  assert.equal(afterAllBot.status, 'ROUND_SUMMARY', 'All-bot team1 should finish the round cleanly');

  // Now test human on team2 (seat 1) with bot partner on team2 (seat 3)
  const stateT2 = makeBaseState();
  stateT2.teamMelds.team2 = [
    makeMeld('t2_p1', 'A', 7, 0),
    makeMeld('t2_p2', 'K', 7, 0),
    makeMeld('t2_p3', 'Q', 7, 0),
    makeMeld('t2_i1', 'J', 6, 1),
    makeMeld('t2_i2', '10', 6, 1),
    makeMeld('t2_i3', '9', 6, 1),
  ];
  stateT2.players.forEach((p, idx) => {
    p.isHuman = idx === 1;
    p.inFoot = true;
    p.hand = [];
    p.foot = [c(`f2_${p.id}`, '5')];
  });
  stateT2.players[3].foot = [c('b3_a1', 'A')];
  stateT2.players[3].personalDeck = [c('b3d1', 'K'), c('b3d2', 'Q')];
  stateT2.currentPlayerIndex = 3;
  stateT2.turnPhase = 'DRAW';

  const afterT2 = executeBotTurn(stateT2);
  assert.ok(afterT2.pendingGoOutRequest, 'Bot on team2 must ask its human partner before going out');
  assert.equal(afterT2.pendingGoOutRequest?.teamId, 'team2');
});

test('Guru discards dead opponent-rank card over its own natural pair while personal decks remain (>4 cards)', () => {
  const state = makeBaseState();
  // Opponents have a 6-card Pure meld of 6s, but personal decks still have 24 cards so discard pile is locked
  state.teamMelds.team2 = [makeMeld('o_p1', '6', 6, 0)];
  state.teamMelds.team1 = [makeMeld('t1_m1', 'A', 4, 0)];

  state.players[2].inFoot = false;
  state.players[2].hand = [c('k1', 'K', 'spades'), c('k2', 'K', 'hearts'), c('dead6', '6', 'clubs')];
  state.players[2].personalDeck = [c('d1', 'A', 'diamonds'), c('d2', 'A', 'clubs')];
  state.currentPlayerIndex = 2;
  state.turnPhase = 'DRAW';

  const after = executeBotTurn(state);
  const discarded = after.discardPile[after.discardPile.length - 1];
  assert.equal(discarded.rank, '6', 'Guru must discard the dead 6 instead of breaking its K pair when discard pile is locked');
});
