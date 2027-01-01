import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MultiplayerRoomDoc,
  STALE_HOST_SESSION_MS,
  applyMultiplayerCut22Submission,
  applyMultiplayerFirstPlayerCutSubmission,
  applyMultiplayerShuffleDeck,
  applyMultiplayerStartRoundAfterCut,
  buildMultiplayerRoundState,
  claimSeatInRoom,
  createInitialRoomSeats,
  generateRoomCode,
  getSeatPerspective,
  isRoomInProgress,
  isRoomReactivatedForGuest,
  isValidRoomCodeClient,
  normalizeRoomCode,
  releaseSeatInRoom,
  resolveLobbyTeamNames,
  rotateLobbyPartnerSeats,
  slugifyTournamentName,
  sortInProgressRooms,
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
  // All-bot Team 2 always uses the two seated bots' names rather than a stale/unrelated team name
  assert.equal(
    state.teamNames?.team2,
    `${state.players[1].name} & ${state.players[3].name}` === 'Janis & Jim'
      ? 'Jim & Janis'
      : `${state.players[1].name} & ${state.players[3].name}`
  );

  // Verify stripUndefinedDeep removed every undefined key
  const cleaned = stripUndefinedDeep({ a: 1, b: undefined, nested: { c: undefined, d: 'ok' } });
  assert.equal('b' in cleaned, false);
  assert.equal('c' in cleaned.nested, false);
  assert.equal(cleaned.nested.d, 'ok');
});

test('multiplayer all-bot teams always resolve to their actual bot players (Prince & Whitney, never stale Jim & Janis)', () => {
  const seats = createInitialRoomSeats('host_1', 'Gilles', 'male', 'expert_male', 'en', {
    2: { name: 'Johanne', gender: 'female', avatarId: 'inter_female', botSkill: 'intermediate', expectedHuman: true },
    1: { name: 'Prince', gender: 'male', avatarId: 'expert_male', botSkill: 'expert' },
    3: { name: 'Whitney', gender: 'female', avatarId: 'expert_female', botSkill: 'expert' },
  });

  // In the lobby: Team 1 has human host + invited friend -> keeps "Rimouski Oceanic";
  // Team 2 has two pure bots (Prince & Whitney) -> resolves to "Prince & Whitney" even if raw name was "Jim & Janis"
  const lobbyNames = resolveLobbyTeamNames(seats, 'Rimouski Oceanic', 'Jim & Janis');
  assert.equal(lobbyNames.team1Name, 'Rimouski Oceanic');
  assert.equal(lobbyNames.team2Name, 'Prince & Whitney');

  // When round state starts with Prince & Whitney on Team 2, state.teamNames.team2 is "Prince & Whitney"
  const joined = claimSeatInRoom(seats, 'host_1', 'u_2', 'Johanne', 'female', 'inter_female', 2)!;
  const roundState = buildMultiplayerRoundState(
    { seats: joined.seats, team1Name: 'Rimouski Oceanic', team2Name: 'Jim & Janis' },
    'en',
    1
  );
  assert.equal(roundState.teamNames?.team1, 'Rimouski Oceanic');
  assert.equal(roundState.teamNames?.team2, 'Prince & Whitney');

  // If Team 2 has reserved human friends ("Sherbrooke"), lobby preserves "Sherbrooke" while waiting for them
  const friendSeats = createInitialRoomSeats('host_1', 'Gilles', 'male', 'expert_male', 'en', {
    1: { name: 'Alain', gender: 'male', avatarId: 'inter_male', botSkill: 'intermediate', expectedHuman: true },
    3: { name: 'Jolene', gender: 'female', avatarId: 'inter_female', botSkill: 'intermediate', expectedHuman: true },
  });
  const friendLobbyNames = resolveLobbyTeamNames(friendSeats, 'Rimouski Oceanic', 'Sherbrooke');
  assert.equal(friendLobbyNames.team2Name, 'Sherbrooke');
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

test('multiplayer Cut-22 waits for all human seats and honors each human exact cut count', () => {
  const initial = createInitialRoomSeats('host_1', 'Gilles', 'male', '', 'en');
  const joined = claimSeatInRoom(initial, 'host_1', 'u_2', 'Johanne', 'female', '')!;
  let state = buildMultiplayerRoundState(
    { seats: joined.seats, team1Name: 'Team A', team2Name: 'Team B' },
    'en',
    1
  );

  // Shuffling seat 2 only mutates seat 2 deck without touching seat 0 deck
  const seat0Before = state.players[0].personalDeck.map((c) => c.id);
  state = applyMultiplayerShuffleDeck(state, 2);
  assert.deepEqual(
    state.players[0].personalDeck.map((c) => c.id),
    seat0Before
  );

  // Host (seat 0) submits 22 -> still waiting for seat 2 (Johanne)
  state = applyMultiplayerCut22Submission(state, 0, 22);
  assert.equal(state.cutResults, undefined);
  assert.equal(state.mpCut22Submissions?.['0'], 22);

  // Guest (seat 2) submits 22 -> resolves atomically for all 4 seats + initializes Round 1 First Player Cut
  state = applyMultiplayerCut22Submission(state, 2, 22);
  assert.equal(state.cutResults?.length, 4);
  assert.equal(state.cutResults?.[0].cutCount, 22);
  assert.equal(state.cutResults?.[0].bonusEarned, true);
  assert.equal(state.cutResults?.[2].cutCount, 22);
  assert.equal(state.cutResults?.[2].bonusEarned, true);
  assert.ok(state.mpFirstPlayerCut);
  assert.equal(state.mpFirstPlayerCut?.stage, 'AWAITING_CUTS');
  assert.deepEqual(state.mpFirstPlayerCut?.activeContenders, [0, 1, 2, 3]);
});

test('multiplayer Cut-for-First-Player lets every human cut independently and resolves ties cleanly', () => {
  const initial = createInitialRoomSeats('host_1', 'Gilles', 'male', '', 'en');
  const joined = claimSeatInRoom(initial, 'host_1', 'u_2', 'Johanne', 'female', '')!;
  let state = buildMultiplayerRoundState(
    { seats: joined.seats, team1Name: 'Team A', team2Name: 'Team B' },
    'en',
    1
  );
  state = applyMultiplayerCut22Submission(state, 0, 21);
  state = applyMultiplayerCut22Submission(state, 2, 22);

  // Force deterministic top cards to test an exact tie between seat 0 (host) and seat 2 (guest),
  // followed by seat 2 winning the tie-breaker!
  state.players[0].personalDeck[0] = { id: 'tie_a0', suit: 'spades', rank: 'A' };
  state.players[0].personalDeck[1] = { id: 'tb_k0', suit: 'hearts', rank: 'K' };
  state.players[1].personalDeck[0] = { id: 'low_5', suit: 'clubs', rank: '5' };
  state.players[2].personalDeck[0] = { id: 'tie_a2', suit: 'hearts', rank: 'A' };
  state.players[2].personalDeck[1] = { id: 'tb_joker2', suit: 'joker', rank: 'JOKER' };
  state.players[3].personalDeck[0] = { id: 'low_4', suit: 'diamonds', rank: '4' };

  // Seat 2 cuts first -> still waiting on seat 0
  state = applyMultiplayerFirstPlayerCutSubmission(state, 2, 0, () => 0);
  assert.equal(state.mpFirstPlayerCut?.stage, 'AWAITING_CUTS');
  assert.equal(state.mpFirstPlayerCut?.submissions['2'], 0);
  assert.equal(state.mpFirstPlayerCut?.latestAttempt, null);

  // Seat 0 cuts -> both Aces tie -> TIE_BREAK with ONLY [0, 2]
  state = applyMultiplayerFirstPlayerCutSubmission(state, 0, 0, () => 0);
  assert.equal(state.mpFirstPlayerCut?.stage, 'TIE_BREAK');
  assert.equal(state.mpFirstPlayerCut?.attemptNumber, 2);
  assert.deepEqual(state.mpFirstPlayerCut?.activeContenders, [0, 2]);
  assert.equal(state.mpFirstPlayerCut?.latestAttempt?.status, 'tie');

  // Tie-breaker: seat 0 picks K (index 1), seat 2 picks JOKER (index 1) -> seat 2 wins!
  state = applyMultiplayerFirstPlayerCutSubmission(state, 0, 1, () => 0);
  assert.equal(state.mpFirstPlayerCut?.stage, 'TIE_BREAK');
  state = applyMultiplayerFirstPlayerCutSubmission(state, 2, 1, () => 0);
  assert.equal(state.mpFirstPlayerCut?.stage, 'RESOLVED');
  assert.equal(state.mpFirstPlayerCut?.latestAttempt?.winnerIndex, 2);

  // Starting the round transitions cleanly to PLAYING with seat 2 starting
  const playing = applyMultiplayerStartRoundAfterCut(state);
  assert.equal(playing.status, 'PLAYING');
  assert.equal(playing.currentPlayerIndex, 2);
  assert.equal(playing.firstRoundStarterIndex, 2);

  // Calling start again is idempotent
  const playingAgain = applyMultiplayerStartRoundAfterCut(playing);
  assert.equal(playingAgain.status, 'PLAYING');
  assert.equal(playingAgain.currentPlayerIndex, 2);
});

test('in-progress room lifecycle highlights host-reactivated matches and greys out paused or next-day stale rooms for guests', () => {
  const now = 1_760_000_000_000;
  const seats = createInitialRoomSeats('host_1', 'Gilles', 'male', '', 'en');
  const makeRoom = (overrides: Partial<MultiplayerRoomDoc>): MultiplayerRoomDoc => ({
    roomCode: 'K7M4',
    hostUid: 'host_1',
    status: 'PLAYING',
    hostActive: true,
    team1Name: 'Team 1',
    team2Name: 'Team 2',
    tournamentId: 'rimouski-2026',
    tournamentName: 'Rimouski 2026',
    seats,
    memberUids: ['host_1', 'guest_2'],
    gameVersion: 3,
    state: null,
    pendingGoOutRequest: null,
    updatedAt: now - 5_000,
    ...overrides,
  });

  const reactivatedRoom = makeRoom({ roomCode: 'K7M4', status: 'PLAYING', hostActive: true, updatedAt: now - 10_000 });
  const pausedRoom = makeRoom({ roomCode: 'P9R2', status: 'PAUSED', hostActive: false, updatedAt: now - 2_000 });
  const staleYesterdayRoom = makeRoom({
    roomCode: 'W3X8',
    status: 'PLAYING',
    hostActive: true,
    updatedAt: now - STALE_HOST_SESSION_MS - 60_000,
  });
  const finishedRoom = makeRoom({ roomCode: 'DONE', status: 'FINISHED', hostActive: false });
  const cancelledRoom = makeRoom({ roomCode: 'CANC', status: 'CANCELLED', hostActive: false });

  assert.equal(isRoomInProgress(reactivatedRoom), true);
  assert.equal(isRoomInProgress(pausedRoom), true);
  assert.equal(isRoomInProgress(finishedRoom), false);
  assert.equal(isRoomInProgress(cancelledRoom), false);

  // Guest sees ONLY the reactivated room as active; paused and next-day stale rooms are greyed out
  assert.equal(isRoomReactivatedForGuest(reactivatedRoom, now), true);
  assert.equal(isRoomReactivatedForGuest(pausedRoom, now), false);
  assert.equal(isRoomReactivatedForGuest(staleYesterdayRoom, now), false);
  assert.equal(isRoomReactivatedForGuest(finishedRoom, now), false);
  assert.equal(isRoomReactivatedForGuest(cancelledRoom, now), false);

  // Sorting for guest puts the reactivated match FIRST, drops finished/cancelled, and places paused/stale below
  const sortedForGuest = sortInProgressRooms(
    [pausedRoom, finishedRoom, staleYesterdayRoom, cancelledRoom, reactivatedRoom],
    'guest_2',
    now
  );
  assert.deepEqual(
    sortedForGuest.map((r) => r.roomCode),
    ['K7M4', 'P9R2', 'W3X8']
  );
});

test('createInitialRoomSeats respects saved team preferences while strictly blocking duplicate players across teams', () => {
  const seats = createInitialRoomSeats('host_1', 'Gilles', 'male', 'expert_male', 'en', {
    2: { name: 'Freddie', gender: 'male', avatarId: 'expert_male', botSkill: 'guru' },
    // Duplicate of host AND duplicate of seat 2 -> must be replaced by unique fallback bots!
    1: { name: 'gilles', gender: 'male', avatarId: 'expert_male', botSkill: 'expert' },
    3: { name: 'Freddie', gender: 'male', avatarId: 'expert_male', botSkill: 'guru' },
  });

  assert.equal(seats[0].name, 'Gilles');
  assert.equal(seats[2].name, 'Freddie');
  assert.equal(seats[2].botSkill, 'guru');

  const lowerNames = seats.map((s) => s.name.toLowerCase());
  assert.equal(new Set(lowerNames).size, 4, 'All 4 seats must have distinct player names');
  assert.notEqual(seats[1].name.toLowerCase(), 'gilles');
  assert.notEqual(seats[3].name.toLowerCase(), 'freddie');
});

test('claimSeatInRoom blocks duplicate human names and auto-replaces conflicting bot seats', () => {
  const seats = createInitialRoomSeats('host_1', 'Gilles', 'male', 'expert_male', 'en', {
    1: { name: 'Johanne', gender: 'female', avatarId: 'inter_female', botSkill: 'intermediate' },
    2: { name: 'Freddie', gender: 'male', avatarId: 'expert_male', botSkill: 'guru' },
    3: { name: 'Dolly', gender: 'female', avatarId: 'expert_female', botSkill: 'guru' },
  });

  // Another human trying to join with host's name is strictly rejected
  assert.throws(
    () => claimSeatInRoom(seats, 'host_1', 'guest_dup', 'gilles', 'male', 'inter_male'),
    /DUPLICATE_PLAYER_NAME/
  );

  // Human named Johanne joins partner seat (2) -> bot seat (1) named Johanne is automatically swapped to a unique bot
  const joined = claimSeatInRoom(seats, 'host_1', 'guest_2', 'Johanne', 'female', 'inter_female', 2);
  assert.ok(joined);
  assert.equal(joined.seats[2].name, 'Johanne');
  assert.equal(joined.seats[2].isBot, false);
  assert.notEqual(joined.seats[1].name.toLowerCase(), 'johanne');
  assert.equal(
    new Set(joined.seats.map((s) => s.name.toLowerCase())).size,
    4,
    'Joining human must never duplicate a bot on the opposing team'
  );
});

test('rotateLobbyPartnerSeats cycles partners across teams around seat 0 in 3 steps', () => {
  const initial = createInitialRoomSeats('host_1', 'Gilles', 'male', 'expert_male', 'en', {
    1: { name: 'Dolly', gender: 'female', avatarId: 'expert_female', botSkill: 'guru' },
    2: { name: 'Freddie', gender: 'male', avatarId: 'expert_male', botSkill: 'guru' },
    3: { name: 'Janis', gender: 'female', avatarId: 'expert_female', botSkill: 'guru' },
  });

  // Initial: Team 1 = Gilles & Freddie | Team 2 = Dolly & Janis
  const rot1 = rotateLobbyPartnerSeats(initial);
  assert.equal(rot1[0].name, 'Gilles');
  assert.equal(rot1[0].teamId, 'team1');
  assert.equal(rot1[2].name, 'Janis');
  assert.equal(rot1[2].teamId, 'team1');
  assert.equal(rot1[1].name, 'Freddie');
  assert.equal(rot1[1].teamId, 'team2');
  assert.equal(rot1[3].name, 'Dolly');
  assert.equal(rot1[3].teamId, 'team2');

  const rot2 = rotateLobbyPartnerSeats(rot1);
  assert.equal(rot2[0].name, 'Gilles');
  assert.equal(rot2[2].name, 'Dolly');

  const rot3 = rotateLobbyPartnerSeats(rot2);
  assert.deepEqual(
    rot3.map((s) => s.name),
    initial.map((s) => s.name)
  );
});

test('host-reserved human teams match real friends by name, accent-insensitively, or via 1-tap expected identity', () => {
  // Gilles hosts Rimouski Oceanic (Gilles & Johanne) vs Sherbrooke (Alain & Jolene)
  const seats = createInitialRoomSeats('uid_gilles', 'Gilles', 'male', 'expert_male', 'en', {
    2: {
      name: 'Johanne',
      gender: 'female',
      avatarId: 'inter_female',
      botSkill: 'intermediate',
      expectedHuman: true,
    },
    1: {
      name: 'Alain',
      gender: 'male',
      avatarId: 'inter_male',
      botSkill: 'intermediate',
      expectedHuman: true,
    },
    3: {
      name: 'Jolene',
      gender: 'female',
      avatarId: 'inter_female',
      botSkill: 'intermediate',
      expectedHuman: true,
    },
  });

  assert.equal(seats[2].expectedPlayerName, 'Johanne');
  assert.equal(seats[2].expectedHuman, true);
  assert.equal(seats[1].expectedPlayerName, 'Alain');
  assert.equal(seats[3].expectedPlayerName, 'Jolene');

  // 1. Alain joins by typing "alain" (no seat specified) -> automatically lands on Seat 1 (Sherbrooke) with canonical "Alain"
  const afterAlain = claimSeatInRoom(seats, 'uid_gilles', 'uid_alain', 'alain', 'male', 'inter_male');
  assert.ok(afterAlain);
  assert.equal(afterAlain.seatIndex, 1);
  assert.equal(afterAlain.seats[1].name, 'Alain');
  assert.equal(afterAlain.seats[1].teamId, 'team2');
  assert.equal(afterAlain.seats[1].isBot, false);

  // 2. Jolene joins typing "Jolène" (with accent) -> automatically lands on Seat 3 (Sherbrooke) with host's canonical "Jolene"
  const afterJolene = claimSeatInRoom(
    afterAlain.seats,
    'uid_gilles',
    'uid_jolene',
    'Jolène',
    'female',
    'inter_female'
  );
  assert.ok(afterJolene);
  assert.equal(afterJolene.seatIndex, 3);
  assert.equal(afterJolene.seats[3].name, 'Jolene');
  assert.equal(afterJolene.seats[3].teamId, 'team2');
  assert.equal(afterJolene.seats[3].isBot, false);

  // 3. Johanne taps "I'm Johanne" on her phone (even if her phone previously said "Player") -> claims Seat 2 with canonical "Johanne"
  const afterJohanne = claimSeatInRoom(
    afterJolene.seats,
    'uid_gilles',
    'uid_johanne',
    'Player',
    'male',
    'inter_male',
    2,
    'en',
    { useExpectedIdentity: true }
  );
  assert.ok(afterJohanne);
  assert.equal(afterJohanne.seatIndex, 2);
  assert.equal(afterJohanne.seats[2].name, 'Johanne');
  assert.equal(afterJohanne.seats[2].gender, 'female');
  assert.equal(afterJohanne.seats[2].teamId, 'team1');
  assert.equal(afterJohanne.seats[2].isBot, false);

  // 4. If Alain leaves before start, Seat 1 restores "Waiting for Alain" so he can rejoin cleanly
  const afterAlainLeaves = releaseSeatInRoom(afterJohanne.seats, 'uid_gilles', 'uid_alain', 'en');
  assert.equal(afterAlainLeaves.seats[1].isBot, true);
  assert.equal(afterAlainLeaves.seats[1].name, 'Alain');
  assert.equal(afterAlainLeaves.seats[1].expectedPlayerName, 'Alain');
  assert.equal(afterAlainLeaves.seats[1].expectedHuman, true);
});



