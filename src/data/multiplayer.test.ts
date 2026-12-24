import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMultiplayerRoundState,
  claimSeatInRoom,
  createInitialRoomSeats,
  generateRoomCode,
  getSeatPerspective,
  isValidRoomCodeClient,
  normalizeRoomCode,
  releaseSeatInRoom,
  slugifyTournamentName,
  stripUndefinedDeep,
} from './multiplayer';
import {
  createEmptyHumanStandingsStore,
  recordHumanMatchOnStore,
  recordMultiplayerMatchOnLeagueStats,
} from './botLeague';
import { GameState } from '../types/canasta';

test('room code generation and normalization obey strict unambiguous 4-6 char format', () => {
  for (let i = 0; i < 20; i++) {
    const code = generateRoomCode(4);
    assert.equal(code.length, 4);
    assert.equal(isValidRoomCodeClient(code), true);
    assert.doesNotMatch(code, /[0O1I]/);
  }
  assert.equal(normalizeRoomCode(' k7-m4! '), 'K7M4');
  assert.equal(isValidRoomCodeClient('K7M4'), true);
  assert.equal(isValidRoomCodeClient('AB'), false);
});

test('tournament slugification handles accents, spaces, and length safely', () => {
  assert.equal(slugifyTournamentName('Rimouski Été 2026!'), 'rimouski-ete-2026');
  assert.equal(slugifyTournamentName('   '), '');
  assert.equal(slugifyTournamentName('A'), '');
  assert.ok(slugifyTournamentName('A'.repeat(60)).length <= 40);
});

test('claimSeatInRoom and releaseSeatInRoom manage 2-4 human seats plus bot fill cleanly', () => {
  const initial = createInitialRoomSeats('host_1', 'Gilles', 'male', '', 'en');
  assert.equal(initial.length, 4);
  assert.equal(initial[0].isBot, false);
  assert.equal(initial[0].uid, 'host_1');
  assert.equal(initial[1].isBot, true);
  assert.equal(initial[2].isBot, true);
  assert.equal(initial[3].isBot, true);

  // Friend 1 joins -> defaults to partner seat (2)
  const j1 = claimSeatInRoom(initial, 'host_1', 'u_2', 'Johanne', 'female', '');
  assert.ok(j1);
  assert.equal(j1.seatIndex, 2);
  assert.equal(j1.seats[2].name, 'Johanne');
  assert.equal(j1.seats[2].isBot, false);
  assert.deepEqual(j1.memberUids, ['host_1', 'u_2']);

  // Friend 1 switches to opponent seat (1) -> seat 2 returns to bot
  const sw = claimSeatInRoom(j1.seats, 'host_1', 'u_2', 'Johanne', 'female', '', 1);
  assert.ok(sw);
  assert.equal(sw.seatIndex, 1);
  assert.equal(sw.seats[1].name, 'Johanne');
  assert.equal(sw.seats[2].isBot, true);

  // Friend 2 tries to take seat 1 (occupied by Johanne) -> rejected
  const blocked = claimSeatInRoom(sw.seats, 'host_1', 'u_3', 'Marc', 'male', '', 1);
  assert.equal(blocked, null);

  // Friend 1 leaves -> seat 1 reverts to bot and UID removed from memberUids
  const left = releaseSeatInRoom(sw.seats, 'host_1', 'u_2');
  assert.equal(left.seats[1].isBot, true);
  assert.deepEqual(left.memberUids, ['host_1']);
});

test('getSeatPerspective rotates teams and seats properly for all 4 chairs', () => {
  assert.deepEqual(getSeatPerspective(0), {
    mySeatIndex: 0,
    partnerSeatIndex: 2,
    leftOppSeatIndex: 1,
    rightOppSeatIndex: 3,
    myTeamId: 'team1',
    oppTeamId: 'team2',
  });
  assert.deepEqual(getSeatPerspective(1), {
    mySeatIndex: 1,
    partnerSeatIndex: 3,
    leftOppSeatIndex: 2,
    rightOppSeatIndex: 0,
    myTeamId: 'team2',
    oppTeamId: 'team1',
  });
  assert.deepEqual(getSeatPerspective(2), {
    mySeatIndex: 2,
    partnerSeatIndex: 0,
    leftOppSeatIndex: 3,
    rightOppSeatIndex: 1,
    myTeamId: 'team1',
    oppTeamId: 'team2',
  });
  assert.deepEqual(getSeatPerspective(3), {
    mySeatIndex: 3,
    partnerSeatIndex: 1,
    leftOppSeatIndex: 0,
    rightOppSeatIndex: 2,
    myTeamId: 'team2',
    oppTeamId: 'team1',
  });
});

test('buildMultiplayerRoundState preserves multi-human seats and strips undefined for Firestore', () => {
  const initial = createInitialRoomSeats('host_1', 'Gilles', 'male', '', 'en');
  const joined = claimSeatInRoom(initial, 'host_1', 'u_2', 'Johanne', 'female', '')!;
  const state = buildMultiplayerRoundState(
    { seats: joined.seats, team1Name: 'Rimouski Aces', team2Name: 'Snowbirds' },
    'en',
    1
  );

  assert.equal(state.players[0].name, 'Gilles');
  assert.equal(state.players[0].isHuman, true);
  assert.equal(state.players[2].name, 'Johanne');
  assert.equal(state.players[2].isHuman, true);
  assert.equal(state.players[1].isHuman, false);
  assert.equal(state.players[3].isHuman, false);
  assert.equal(state.teamNames?.team1, 'Rimouski Aces');
  assert.equal(state.teamNames?.team2, 'Snowbirds');

  // Verify stripUndefinedDeep removed every undefined key
  const cleaned = stripUndefinedDeep({ a: 1, b: undefined, nested: { c: undefined, d: 'ok' } });
  assert.equal('b' in cleaned, false);
  assert.equal('c' in cleaned.nested, false);
  assert.equal(cleaned.nested.d, 'ok');
});

test('multiplayer matches accumulate stats across sessions in multiplayer league and shared tournament stats', () => {
  const initial = createInitialRoomSeats('host_1', 'Gilles', 'male', '', 'en');
  const joined = claimSeatInRoom(initial, 'host_1', 'u_2', 'Johanne', 'female', '')!;
  const state = buildMultiplayerRoundState(
    { seats: joined.seats, team1Name: 'Rimouski Aces', team2Name: 'Snowbirds' },
    'en',
    4
  );

  const finishedGame: GameState = {
    ...state,
    status: 'GAME_OVER',
    teamScores: { team1: 10850, team2: 8420 },
    roundHistory: [
      {
        roundNumber: 1,
        wentOutPlayerName: 'Gilles',
        wentOutTeamId: 'team1',
        winnerTeamId: 'team1',
        team1: {
          teamId: 'team1',
          pureCount: 3,
          purePoints: 1500,
          impureCount: 3,
          impurePoints: 900,
          bonusCount: 2,
          bonusPoints: 1000,
          meldedCardsPoints: 650,
          unmeldedPenaltyPoints: 0,
          cartesPoints: 650,
          sortiePoints: 200,
          isClassique: false,
          roundTotal: 3250,
          cumulativeTotal: 3250,
        },
        team2: {
          teamId: 'team2',
          pureCount: 2,
          purePoints: 1000,
          impureCount: 2,
          impurePoints: 600,
          bonusCount: 1,
          bonusPoints: 500,
          meldedCardsPoints: 420,
          unmeldedPenaltyPoints: 150,
          cartesPoints: 270,
          sortiePoints: 0,
          isClassique: false,
          roundTotal: 1970,
          cumulativeTotal: 1970,
        },
      },
    ],
  };

  // Local standings store routes multi-human match cleanly into 'multiplayer' league
  const emptyStore = createEmptyHumanStandingsStore();
  const { store, leagueId } = recordHumanMatchOnStore(emptyStore, finishedGame);
  assert.equal(leagueId, 'multiplayer');
  const gillesRec = Object.values(store.multiplayer.players).find((p) => p.name === 'Gilles');
  const johanneRec = Object.values(store.multiplayer.players).find((p) => p.name === 'Johanne');
  assert.ok(gillesRec);
  assert.ok(johanneRec);
  assert.equal(gillesRec.matchesPlayed, 1);
  assert.equal(gillesRec.matchesWon, 1);
  assert.equal(johanneRec.matchesPlayed, 1);
  assert.equal(Object.keys(store.mixed.players).length, 0);

  // Cumulative tournament stats accumulate match #1 + match #2 (weeks later!)
  const afterMatch1 = recordMultiplayerMatchOnLeagueStats(null, finishedGame);
  const afterMatch2 = recordMultiplayerMatchOnLeagueStats(afterMatch1, finishedGame);
  const gillesTourn = Object.values(afterMatch2.players).find((p) => p.name === 'Gilles');
  assert.ok(gillesTourn);
  assert.equal(gillesTourn.matchesPlayed, 2);
  assert.equal(gillesTourn.matchesWon, 2);
  assert.equal(gillesTourn.totalPoints, 6500);
  const teamKeys = Object.keys(afterMatch2.teams);
  assert.equal(teamKeys.length, 2);
  const t1Team = Object.values(afterMatch2.teams).find((tm) => tm.teamName === 'Rimouski Aces');
  assert.ok(t1Team);
  assert.equal(t1Team.matchesPlayed, 2);
  assert.equal(t1Team.matchesWon, 2);
});
