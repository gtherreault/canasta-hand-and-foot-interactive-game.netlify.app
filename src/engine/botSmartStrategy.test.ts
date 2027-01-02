import test from 'node:test';
import assert from 'node:assert/strict';
import { Card, GameState, Meld, Rank, Suit } from '../types/canasta';
import { executeBotTurn } from './canastaRules';

let seq = 1;
function card(rank: Rank, suit: Suit = 'spades'): Card {
  return { id: `bs_${seq++}_${rank}_${suit}`, rank, suit };
}

function makeMeld(id: string, rank: Rank, cards: Card[]): Meld {
  return { id, rank, cards };
}

function makeFullPure(id: string, rank: Rank): Meld {
  return makeMeld(id, rank, [
    card(rank, 'spades'),
    card(rank, 'hearts'),
    card(rank, 'diamonds'),
    card(rank, 'clubs'),
    card(rank, 'spades'),
    card(rank, 'hearts'),
    card(rank, 'diamonds'),
  ]);
}

function makeFullImpure(id: string, rank: Rank): Meld {
  return makeMeld(id, rank, [
    card(rank, 'spades'),
    card(rank, 'hearts'),
    card(rank, 'diamonds'),
    card(rank, 'clubs'),
    card(rank, 'spades'),
    card('2', 'hearts'),
    card('2', 'clubs'),
  ]);
}

function buildState(opts: {
  botSkill?: 'beginner' | 'intermediate' | 'expert' | 'guru';
  botOpened?: boolean;
  botInFoot?: boolean;
  botCards: Card[];
  botDeck?: Card[];
  oppDeck?: Card[];
  team1Melds?: Meld[];
  team2Melds?: Meld[];
  oppCardsCount?: number;
  oppInFoot?: boolean;
}): GameState {
  const oppCards = Array.from({ length: opts.oppCardsCount ?? 8 }, (_, i) =>
    card(i % 2 === 0 ? '4' : '5', 'clubs')
  );
  const deckCards = opts.botDeck ?? Array.from({ length: 10 }, () => card('4', 'diamonds'));
  const oppDeck = opts.oppDeck ?? Array.from({ length: 10 }, () => card('6', 'clubs'));

  return {
    status: 'PLAYING',
    roundNumber: 1,
    maxRounds: 4,
    currentPlayerIndex: 1, // Bot seat on team2
    turnPhase: 'DRAW',
    players: [
      {
        id: 'p0',
        name: 'Human',
        isHuman: true,
        teamId: 'team1',
        gender: 'male',
        skillLevel: 'intermediate',
        hasOpened: true,
        hand: opts.oppInFoot ? [] : oppCards,
        foot: opts.oppInFoot ? oppCards : Array.from({ length: 11 }, () => card('7', 'hearts')),
        inFoot: opts.oppInFoot ?? false,
        personalDeck: oppDeck,
        bonusEarned: false,
      },
      {
        id: 'p1',
        name: 'Smart Bot',
        isHuman: false,
        teamId: 'team2',
        gender: 'female',
        skillLevel: opts.botSkill ?? 'guru',
        hasOpened: opts.botOpened ?? true,
        hand: opts.botInFoot ? [] : opts.botCards,
        foot: opts.botInFoot ? opts.botCards : Array.from({ length: 11 }, () => card('8', 'spades')),
        inFoot: opts.botInFoot ?? false,
        personalDeck: deckCards,
        bonusEarned: false,
      },
      {
        id: 'p2',
        name: 'Partner Human',
        isHuman: false,
        teamId: 'team1',
        gender: 'female',
        skillLevel: 'expert',
        hasOpened: true,
        hand: opts.oppInFoot ? [] : oppCards,
        foot: opts.oppInFoot ? oppCards : Array.from({ length: 11 }, () => card('9', 'hearts')),
        inFoot: opts.oppInFoot ?? false,
        personalDeck: oppDeck,
        bonusEarned: false,
      },
      {
        id: 'p3',
        name: 'Bot Partner',
        isHuman: false,
        teamId: 'team2',
        gender: 'male',
        skillLevel: 'expert',
        hasOpened: true,
        hand: [],
        foot: Array.from({ length: 5 }, () => card('10', 'clubs')),
        inFoot: true,
        personalDeck: deckCards,
        bonusEarned: false,
      },
    ],
    teamNames: { team1: 'Team 1', team2: 'Team 2' },
    teamScores: { team1: 0, team2: 0 },
    teamOpened: { team1: true, team2: opts.botOpened ?? true },
    teamMelds: {
      team1: opts.team1Melds ?? [],
      team2: opts.team2Melds ?? [],
    },
    discardPile: [card('6', 'hearts')],
    pileBlocked: false,
    lastDiscardedBy: 'Human',
    lastActionText: '',
    lastActionTextFr: '',
    actionLog: [],
    roundHistory: [],
    cutResults: [],
    pendingGoOutRequest: null,
  } as unknown as GameState;
}

test('bot prioritizes higher-point Pure meld (Aces over 4s) when Foot reserve allows only one new meld', () => {
  // In Foot with 5 cards + 2 drawn (6, 7) = 7 cards, footReserve=2 -> max 5 cards can be melded, so only ONE 3-card Pure fits!
  // Put 4s before As in hand to prove insertion order does not win.
  const state = buildState({
    botSkill: 'guru',
    botOpened: true,
    botInFoot: true,
    botCards: [
      card('4', 'spades'),
      card('4', 'hearts'),
      card('4', 'diamonds'),
      card('A', 'spades'),
      card('A', 'hearts'),
      card('A', 'diamonds'),
    ],
    botDeck: [card('6', 'clubs'), card('7', 'clubs'), card('8', 'clubs'), card('9', 'clubs')],
    team2Melds: [makeMeld('m_k', 'K', [card('K', 'spades'), card('K', 'hearts'), card('K', 'diamonds')])],
  });

  const after = executeBotTurn(state, false);
  const newAcesMeld = after.teamMelds.team2.find((m) => m.rank === 'A');
  assert.ok(newAcesMeld, 'Bot should meld the high-value 3×Aces Pure meld first');
});

test('bot sheds high-point dead singleton Ace (-20) instead of 5 (-5) when ready to go out in Foot', () => {
  // Bot is in Foot, team has 3 Pure + 3 Impure (readyToEnd), holds meldable K + dead Ace + dead 5.
  // Draw 2 cards that are also K (so bot melds K's and discards the dead high-point Ace, NOT the 5!).
  const state = buildState({
    botSkill: 'guru',
    botOpened: true,
    botInFoot: true,
    botCards: [card('5', 'spades'), card('A', 'hearts'), card('K', 'clubs')],
    botDeck: [card('K', 'spades'), card('K', 'diamonds'), card('9', 'clubs'), card('9', 'hearts')],
    team2Melds: [
      makeFullPure('p1', 'K'),
      makeFullPure('p2', 'Q'),
      makeFullPure('p3', 'J'),
      makeFullImpure('i1', '10'),
      makeFullImpure('i2', '9'),
      makeFullImpure('i3', '8'),
    ],
  });

  const after = executeBotTurn(state, false);
  const topDiscard = after.discardPile[after.discardPile.length - 1];
  assert.equal(topDiscard.rank, 'A', 'Ready-to-go-out bot should discard dead -20 Ace before -5 five');
});

test('top-tier bot discards dead exhausted-rank Ace instead of uncontested 5 when opponents already hold 6 Aces', () => {
  const state = buildState({
    botSkill: 'guru',
    botOpened: true,
    botInFoot: false,
    botCards: [card('5', 'spades'), card('A', 'hearts'), card('9', 'clubs'), card('9', 'diamonds')],
    botDeck: [card('7', 'clubs'), card('8', 'clubs'), card('6', 'spades'), card('6', 'diamonds')],
    oppDeck: Array.from({ length: 12 }, () => card('6', 'hearts')),
    team1Melds: [
      makeMeld('opp_a', 'A', [
        card('A', 'spades'),
        card('A', 'clubs'),
        card('A', 'diamonds'),
        card('A', 'hearts'),
        card('A', 'spades'),
        card('A', 'clubs'),
      ]),
    ],
    team2Melds: [
      makeMeld('m_q', 'Q', [card('Q', 'spades'), card('Q', 'hearts'), card('Q', 'diamonds')]),
    ],
  });

  const after = executeBotTurn(state, false);
  const topDiscard = after.discardPile[after.discardPile.length - 1];
  assert.equal(
    topDiscard.rank,
    'A',
    'Guru bot should discard dead singleton Ace (6 already on opponent table) rather than an uncontested 5'
  );
});

test('endgame wild rescue converts pair + Joker into positive Impure meld even when team already has 3 Impure Canastas', () => {
  // Opponents are in Foot with 2 cards and 3P+3I (oppLikelyEndingSoon = true).
  // Bot has already opened, has 3 Impure Canastas, holds pair of 10s + Joker (-50) + dead 4 + dead 5.
  // With endgame wild rescue, bot should meld 10+10+Joker so it doesn't get caught holding a -50 Joker!
  const state = buildState({
    botSkill: 'expert',
    botOpened: true,
    botInFoot: false,
    oppInFoot: true,
    oppCardsCount: 2,
    botCards: [
      card('10', 'spades'),
      card('10', 'hearts'),
      card('JOKER', 'joker'),
      card('4', 'clubs'),
      card('5', 'clubs'),
    ],
    botDeck: [card('6', 'diamonds'), card('7', 'diamonds')],
    oppDeck: [card('8', 'clubs'), card('9', 'clubs')],
    team1Melds: [
      makeFullPure('op1', 'A'),
      makeFullPure('op2', 'K'),
      makeFullPure('op3', 'Q'),
      makeFullImpure('oi1', 'J'),
      makeFullImpure('oi2', '9'),
      makeFullImpure('oi3', '8'),
    ],
    team2Melds: [
      makeFullImpure('bi1', 'K'),
      makeFullImpure('bi2', 'Q'),
      makeFullImpure('bi3', 'J'),
    ],
  });

  const after = executeBotTurn(state, false);
  const rescuedMeld = after.teamMelds.team2.find(
    (m) => m.rank === '10' && m.cards.some((c) => c.rank === 'JOKER')
  );
  assert.ok(rescuedMeld, 'Expert bot should rescue Joker into a 10+10+Joker Impure meld when opponents are about to go out');
});
