import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBonifieIfTriggered,
  createInitialRoundState,
  executeBotTurn,
  isBonifiableImpureMeldBeforeWild,
  isMeldCurrentlyBonified,
  resolveCutPhase,
} from './canastaRules';
import { formatTableReactionMessage, sortInvestRanks } from '../components/TableReactionsBar';
import { buildMeldBarSlots, buildWildTokens } from '../components/MeldGroup';
import type { Card, GameState, Meld, Rank, Suit } from '../types/canasta';

let seq = 1;
function card(rank: Rank, suit: Suit = 'spades'): Card {
  return { id: `t_card_${seq++}_${rank}_${suit}`, rank, suit };
}

function makePlayingState(): GameState {
  const initial = createInitialRoundState(
    1,
    { team1: 0, team2: 0 },
    [],
    0,
    ['Prince', 'Johanne', 'Whitney'],
    { name: 'Gilles', gender: 'male', avatarId: 'male_1' }
  );
  const playing = resolveCutPhase(initial, 22);
  playing.status = 'PLAYING';
  return playing;
}

test('formatTableReactionMessage includes sender and target player names in EN and FR', () => {
  assert.equal(
    formatTableReactionMessage({
      senderName: 'Gilles',
      targetName: 'Johanne',
      reactionKey: 'great_play',
      lang: 'en',
    }),
    'Gilles says, “Nice play”, Johanne'
  );

  assert.equal(
    formatTableReactionMessage({
      senderName: 'Johanne',
      targetName: 'Gilles',
      reactionKey: 'pas_de_classe',
      lang: 'en',
    }),
    "Johanne says, “Tu n'as pas de classe”, Gilles"
  );

  assert.equal(
    formatTableReactionMessage({
      senderName: 'Johanne',
      targetName: 'Gilles',
      reactionKey: 'pas_de_classe',
      lang: 'fr',
    }),
    "Johanne dit, « Tu n'as pas de classe », Gilles"
  );

  assert.equal(
    formatTableReactionMessage({
      senderName: 'Gilles',
      targetName: null,
      reactionKey: 'great_play',
      lang: 'en',
    }),
    'Gilles says, “Nice play”'
  );

  assert.equal(
    formatTableReactionMessage({
      senderName: 'Gilles',
      targetName: 'Johanne',
      reactionKey: 'je_bonifie',
      cardRank: '9',
      lang: 'en',
    }),
    'Gilles says, “J’investis sur les 9”, Johanne'
  );

  assert.equal(
    formatTableReactionMessage({
      senderName: 'Gilles',
      targetName: 'Johanne',
      reactionKey: 'je_bonifie',
      cardRank: 'K',
      lang: 'fr',
    }),
    'Gilles dit, « J’investis sur les Rois », Johanne'
  );
});

test('sortInvestRanks sorts card ranks strictly low to high (4 through A) and deduplicates', () => {
  assert.deepEqual(sortInvestRanks(['4', '6', '5', 'Q']), ['4', '5', '6', 'Q']);
  assert.deepEqual(sortInvestRanks(['A', 'J', '10', 'K', 'Q', '4', '9', '5', '10']), [
    '4',
    '5',
    '9',
    '10',
    'J',
    'Q',
    'K',
    'A',
  ]);
});

test('buildMeldBarSlots places 2 and J markers at the end of filled impure meld bars', () => {
  // 4-card impure: 3 naturals + 1 two
  assert.deepEqual(
    buildMeldBarSlots([card('4'), card('4', 'hearts'), card('4', 'diamonds'), card('2')]),
    ['natural', 'natural', 'natural', '2', 'empty', 'empty', 'empty']
  );

  // 6-card bonified impure: 4 naturals + 1 two + 1 joker
  assert.deepEqual(
    buildMeldBarSlots([
      card('9'),
      card('9', 'hearts'),
      card('9', 'diamonds'),
      card('9', 'clubs'),
      card('JOKER', 'joker'),
      card('2', 'spades'),
    ]),
    ['natural', 'natural', 'natural', 'natural', '2', 'J', 'empty']
  );

  // 6-card pure: 6 naturals
  assert.deepEqual(
    buildMeldBarSlots([card('6'), card('6'), card('6'), card('6'), card('6'), card('6')]),
    ['natural', 'natural', 'natural', 'natural', 'natural', 'natural', 'empty']
  );

  // Completed impure wild token order (2s then Js)
  assert.deepEqual(
    buildWildTokens([
      card('5'),
      card('JOKER', 'joker'),
      card('2', 'hearts'),
      card('5'),
      card('2', 'spades'),
    ]),
    ['2', '2', 'J']
  );
});

test('placing a wild card on a 5-card impure meld (4 naturals + 1 wild) triggers Je Bonifie', () => {
  const state = makePlayingState();
  const gilles = state.players[0];
  const meld: Meld = {
    id: 'm_impure_7',
    rank: '7',
    cards: [
      card('7', 'spades'),
      card('7', 'hearts'),
      card('7', 'diamonds'),
      card('7', 'clubs'),
      card('2', 'spades'),
    ],
  };
  state.teamMelds.team1 = [meld];

  assert.equal(isBonifiableImpureMeldBeforeWild(meld), true);
  assert.equal(isMeldCurrentlyBonified(meld), false);

  const wild = card('JOKER', 'joker');
  meld.cards.push(wild);
  const ev = applyBonifieIfTriggered(state, meld, 4, 1, [wild], gilles);

  assert.ok(ev, 'Expected BonifieEvent to be created');
  assert.equal(ev.playerName, 'Gilles');
  assert.equal(ev.partnerName, 'Johanne');
  assert.equal(ev.rank, '7');
  assert.equal(ev.wildRank, 'JOKER');
  assert.equal(meld.bonified, true);
  assert.equal(isMeldCurrentlyBonified(meld), true);
  assert.equal(state.bonifieEvent?.id, ev.id);

  const logEntry = (state.actionLog ?? []).find((e) => e.type === 'bonifie');
  assert.ok(logEntry, 'Expected bonifie entry in actionLog');
  assert.ok(logEntry.textEn.includes('J’investis sur les 7'));
  assert.ok(logEntry.textEn.includes('Johanne'));

  // Completing the 7th card clears the sideways bonified state
  const seventh = card('7', 'hearts');
  meld.cards.push(seventh);
  applyBonifieIfTriggered(state, meld, 4, 2, [seventh], gilles);
  assert.equal(meld.bonified, false);
  assert.equal(isMeldCurrentlyBonified(meld), false);
});

test('non-wild placement or 4-card impure meld does NOT trigger Je Bonifie', () => {
  const state = makePlayingState();
  const gilles = state.players[0];

  // Case A: Adding a 5th natural to 4 naturals + 1 wild -> 5 naturals + 1 wild (NOT a wild placement)
  const meldNatural: Meld = {
    id: 'm_nat_8',
    rank: '8',
    cards: [card('8'), card('8', 'hearts'), card('8', 'diamonds'), card('8', 'clubs'), card('2')],
  };
  const fifthNat = card('8', 'spades');
  meldNatural.cards.push(fifthNat);
  const evA = applyBonifieIfTriggered(state, meldNatural, 4, 1, [fifthNat], gilles);
  assert.equal(evA, null);
  assert.equal(isMeldCurrentlyBonified(meldNatural), false);

  // Case B: Adding a wild to 3 naturals + 1 wild (only 4 cards before -> 5 cards after)
  const meldFour: Meld = {
    id: 'm_four_9',
    rank: '9',
    cards: [card('9'), card('9', 'hearts'), card('9', 'diamonds'), card('2')],
  };
  assert.equal(isBonifiableImpureMeldBeforeWild(meldFour), false);
  const w2 = card('2', 'hearts');
  meldFour.cards.push(w2);
  const evB = applyBonifieIfTriggered(state, meldFour, 3, 1, [w2], gilles);
  assert.equal(evB, null);
  assert.equal(isMeldCurrentlyBonified(meldFour), false);
});

test('bot teammate triggers Je Bonifie when placing a wild onto a 4-natural + 1-wild impure meld', () => {
  const state = makePlayingState();
  // Seat 2 is Johanne (Gilles's teammate on team1)
  state.currentPlayerIndex = 2;
  state.turnPhase = 'DRAW';
  state.teamOpened.team1 = true;
  state.players[0].hasOpened = true;
  state.players[2].hasOpened = true;
  state.players[2].skillLevel = 'expert';
  state.players[2].inFoot = false;
  // Give Johanne 2 wilds + non-matching naturals so she places a wild onto the 4+1 impure 7s
  state.players[2].hand = [
    card('2', 'hearts'),
    card('2', 'diamonds'),
    card('4', 'clubs'),
    card('5', 'spades'),
    card('10', 'hearts'),
    card('J', 'clubs'),
  ];
  state.players[2].personalDeck = [card('6', 'diamonds'), card('K', 'spades'), card('A', 'clubs')];
  state.teamMelds.team1 = [
    {
      id: 'm_team1_7s',
      rank: '7',
      cards: [
        card('7', 'spades'),
        card('7', 'hearts'),
        card('7', 'diamonds'),
        card('7', 'clubs'),
        card('2', 'spades'),
      ],
    },
  ];

  const afterBot = executeBotTurn(state);
  const updatedMeld = afterBot.teamMelds.team1.find((m) => m.id === 'm_team1_7s');
  assert.ok(updatedMeld);
  // Bot may either place 1 wild (bonified at 6) OR place both wilds (completing 7).
  // Verify: if she placed 1 wild to reach 6, bonifieEvent & bonified are set; if she placed 2 wilds to reach 7, bonifieEvent still recorded the 5->6 step!
  assert.ok(
    afterBot.bonifieEvent && afterBot.bonifieEvent.playerName === 'Johanne' && afterBot.bonifieEvent.partnerName === 'Gilles',
    'Expected Johanne bot to trigger Je Bonifie addressed to Gilles'
  );
  if (updatedMeld.cards.length === 6) {
    assert.equal(isMeldCurrentlyBonified(updatedMeld), true);
  } else {
    assert.equal(updatedMeld.cards.length, 7);
    assert.equal(isMeldCurrentlyBonified(updatedMeld), false);
  }
});
