import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNotificationFeed,
  countUnreadNotifications,
  getDeckTurnFlashState,
  resolveDiscardPileTapAction,
  resolveRightPileSlotMode,
  type LocalTableNotice,
} from './tableNotifications';
import type { TableActionEvent } from '../types/canasta';

const SAMPLE_ACTIONS: TableActionEvent[] = [
  {
    id: 'act-2',
    type: 'foot',
    playerName: 'Dolly',
    teamId: 'team2',
    textEn: 'Dolly picked up her 11-card Foot!',
    textFr: 'Dolly a ramassé son Pied de 11 cartes !',
  },
  {
    id: 'act-1',
    type: 'pure',
    playerName: 'Jimmy',
    teamId: 'team1',
    textEn: 'Jimmy completed a Pure Canasta!',
    textFr: 'Jimmy a complété une Canasta Pure !',
  },
];

const SAMPLE_NOTICES: LocalTableNotice[] = [
  {
    id: 'notice-1',
    text: 'Select 3+ matching rank cards to meld.',
    kind: 'info',
    createdAt: 1000,
  },
];

test('buildNotificationFeed merges latest play, local notices, and actionLog without duplicating newest action', () => {
  const feed = buildNotificationFeed({
    actionLog: SAMPLE_ACTIONS,
    localNotices: SAMPLE_NOTICES,
    lastPlayText: 'Jim discarded 4♥.',
    lang: 'en',
  });

  assert.equal(feed.length, 4);
  assert.equal(feed[0].type, 'play');
  assert.equal(feed[0].text, 'Jim discarded 4♥.');
  assert.equal(feed[1].id, 'notice-1');
  assert.equal(feed[2].id, 'act-2');
  assert.equal(feed[3].id, 'act-1');
});

test('buildNotificationFeed deduplicates lastPlayText when it matches the newest actionLog entry', () => {
  const feed = buildNotificationFeed({
    actionLog: SAMPLE_ACTIONS,
    localNotices: [],
    lastPlayText: 'Dolly picked up her 11-card Foot!',
    lang: 'en',
  });

  assert.equal(feed.length, 2);
  assert.equal(feed[0].id, 'act-2');
  assert.equal(feed[1].id, 'act-1');
});

test('buildNotificationFeed uses French text when lang is fr', () => {
  const feed = buildNotificationFeed({
    actionLog: SAMPLE_ACTIONS,
    localNotices: [],
    lastPlayText: '',
    lang: 'fr',
  });

  assert.equal(feed[0].text, 'Dolly a ramassé son Pied de 11 cartes !');
  assert.equal(feed[1].text, 'Jimmy a complété une Canasta Pure !');
});

test('countUnreadNotifications counts both unread actionLog items and unread local notices', () => {
  assert.equal(
    countUnreadNotifications(SAMPLE_ACTIONS, SAMPLE_NOTICES, new Set()),
    3
  );
  assert.equal(
    countUnreadNotifications(SAMPLE_ACTIONS, SAMPLE_NOTICES, new Set(['act-1', 'notice-1'])),
    1
  );
  assert.equal(
    countUnreadNotifications(
      SAMPLE_ACTIONS,
      SAMPLE_NOTICES,
      new Set(['act-1', 'act-2', 'notice-1'])
    ),
    0
  );
});

test('resolveRightPileSlotMode switches between pile, discard, meld, and keep_last_foot', () => {
  assert.equal(
    resolveRightPileSlotMode({
      isHumanTurn: true,
      turnPhase: 'DRAW',
      selectedCount: 1,
      showMeldBtn: false,
      humanAtLastFootCard: false,
    }),
    'pile'
  );
  assert.equal(
    resolveRightPileSlotMode({
      isHumanTurn: true,
      turnPhase: 'PLAY',
      selectedCount: 0,
      showMeldBtn: false,
      humanAtLastFootCard: false,
    }),
    'pile'
  );
  assert.equal(
    resolveRightPileSlotMode({
      isHumanTurn: true,
      turnPhase: 'PLAY',
      selectedCount: 1,
      showMeldBtn: false,
      humanAtLastFootCard: false,
    }),
    'discard'
  );
  assert.equal(
    resolveRightPileSlotMode({
      isHumanTurn: true,
      turnPhase: 'PLAY',
      selectedCount: 3,
      showMeldBtn: true,
      humanAtLastFootCard: false,
    }),
    'meld'
  );
  assert.equal(
    resolveRightPileSlotMode({
      isHumanTurn: true,
      turnPhase: 'PLAY',
      selectedCount: 2,
      showMeldBtn: true,
      humanAtLastFootCard: false,
    }),
    'meld'
  );
  assert.equal(
    resolveRightPileSlotMode({
      isHumanTurn: true,
      turnPhase: 'PLAY',
      selectedCount: 1,
      showMeldBtn: false,
      humanAtLastFootCard: true,
    }),
    'keep_last_foot'
  );
});

test('resolveDiscardPileTapAction routes PLAY (meld/discard/keep) and DRAW taps accurately', () => {
  assert.equal(
    resolveDiscardPileTapAction({
      isHumanTurn: false,
      turnPhase: 'DRAW',
      selectedCount: 1,
      showMeldBtn: false,
      humanAtLastFootCard: false,
    }),
    'noop'
  );
  assert.equal(
    resolveDiscardPileTapAction({
      isHumanTurn: true,
      turnPhase: 'DRAW',
      selectedCount: 0,
      showMeldBtn: false,
      humanAtLastFootCard: false,
    }),
    'take_pile'
  );
  assert.equal(
    resolveDiscardPileTapAction({
      isHumanTurn: true,
      turnPhase: 'PLAY',
      selectedCount: 3,
      showMeldBtn: true,
      humanAtLastFootCard: false,
    }),
    'meld_selected'
  );
  assert.equal(
    resolveDiscardPileTapAction({
      isHumanTurn: true,
      turnPhase: 'PLAY',
      selectedCount: 1,
      showMeldBtn: false,
      humanAtLastFootCard: false,
    }),
    'discard_selected'
  );
  assert.equal(
    resolveDiscardPileTapAction({
      isHumanTurn: true,
      turnPhase: 'PLAY',
      selectedCount: 0,
      showMeldBtn: false,
      humanAtLastFootCard: false,
    }),
    'prompt_select_one'
  );
  assert.equal(
    resolveDiscardPileTapAction({
      isHumanTurn: true,
      turnPhase: 'PLAY',
      selectedCount: 1,
      showMeldBtn: false,
      humanAtLastFootCard: true,
    }),
    'keep_last_foot'
  );
});

test('getDeckTurnFlashState flashes ONLY during human DRAW phase and stops once cards are drawn', () => {
  assert.deepEqual(
    getDeckTurnFlashState({ status: 'PLAYING', isHumanTurn: true, turnPhase: 'DRAW' }),
    { active: true, mode: 'draw' }
  );
  assert.deepEqual(
    getDeckTurnFlashState({ status: 'PLAYING', isHumanTurn: true, turnPhase: 'PLAY' }),
    { active: false, mode: 'idle' }
  );
  assert.deepEqual(
    getDeckTurnFlashState({ status: 'PLAYING', isHumanTurn: false, turnPhase: 'DRAW' }),
    { active: false, mode: 'idle' }
  );
  assert.deepEqual(
    getDeckTurnFlashState({ status: 'ROUND_SUMMARY', isHumanTurn: true, turnPhase: 'DRAW' }),
    { active: false, mode: 'idle' }
  );
});
