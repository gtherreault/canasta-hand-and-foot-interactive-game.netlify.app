import assert from 'node:assert/strict';
import test from 'node:test';
import { GameState } from '../types/canasta';
import { ActiveMultiplayerSession, MultiplayerSeat } from './multiplayer';
import {
  applySeatReclaimInRoom,
  findReclaimableHumanSeat,
  resolveStartupLocalGame,
  shouldPersistLocalGame,
} from './multiplayerReconnect';

function makeSeat(
  seatIndex: 0 | 1 | 2 | 3,
  overrides: Partial<MultiplayerSeat> = {}
): MultiplayerSeat {
  return {
    seatIndex,
    teamId: seatIndex % 2 === 0 ? 'team1' : 'team2',
    uid: '',
    name: `Player ${seatIndex + 1}`,
    gender: 'male',
    avatarId: 'm_1',
    isBot: true,
    botSkill: 'intermediate',
    ready: true,
    ...overrides,
  };
}

function makeFakeGame(humanCount: number, status: GameState['status'] = 'PLAYING'): GameState {
  return {
    status,
    players: [0, 1, 2, 3].map((idx) => ({
      id: `p_${idx}`,
      name: `P${idx}`,
      teamId: idx % 2 === 0 ? 'team1' : 'team2',
      isHuman: idx < humanCount,
    })),
  } as unknown as GameState;
}

const sampleSession: ActiveMultiplayerSession = {
  roomCode: 'ABCD',
  uid: 'uid_host',
  seatIndex: 0,
  playerName: 'Jimmy',
  tournamentId: '',
  tournamentName: '',
};

test('shouldPersistLocalGame blocks saving whenever an online multiplayer session is active', () => {
  const mpGame = makeFakeGame(2, 'PLAYING');
  assert.equal(shouldPersistLocalGame(mpGame, true), false);
  assert.equal(shouldPersistLocalGame(mpGame, false), true);
  assert.equal(shouldPersistLocalGame(makeFakeGame(1, 'GAME_OVER'), false), false);
  assert.equal(shouldPersistLocalGame(null, false), false);
});

test('resolveStartupLocalGame discards poisoned 2-human local copy when an active multiplayer session exists', () => {
  const poisonedMpCopy = makeFakeGame(2, 'PLAYING');
  const res = resolveStartupLocalGame(poisonedMpCopy, sampleSession);
  assert.equal(res.localGame, null);
  assert.equal(res.discardedPoisonedMultiplayerCopy, true);

  // Genuine solo saved game is preserved even if an old multiplayer session exists
  const soloSave = makeFakeGame(1, 'PLAYING');
  const soloRes = resolveStartupLocalGame(soloSave, sampleSession);
  assert.equal(soloRes.localGame, soloSave);
  assert.equal(soloRes.discardedPoisonedMultiplayerCopy, false);

  // Genuine offline Pass & Play save is preserved when there is no active multiplayer session
  const passAndPlaySave = makeFakeGame(2, 'PLAYING');
  const pnpRes = resolveStartupLocalGame(passAndPlaySave, null);
  assert.equal(pnpRes.localGame, passAndPlaySave);
  assert.equal(pnpRes.discardedPoisonedMultiplayerCopy, false);
});

test('findReclaimableHumanSeat matches existing UID first, then non-host human seat by seatIndex or name', () => {
  const seats: MultiplayerSeat[] = [
    makeSeat(0, { isBot: false, uid: 'uid_host', name: 'Jimmy' }),
    makeSeat(1, { isBot: true, uid: '', name: 'John' }),
    makeSeat(2, { isBot: false, uid: 'uid_guest_old', name: 'Johanne' }),
    makeSeat(3, { isBot: true, uid: '', name: 'Nina' }),
  ];

  // Existing UID reconnects immediately
  assert.deepEqual(
    findReclaimableHumanSeat(seats, 'uid_host', 'uid_guest_old', 'Other'),
    { kind: 'existing_uid', seatIndex: 2 }
  );

  // Returning guest with a refreshed UID reclaims their seat by name (accent/case insensitive)
  assert.deepEqual(
    findReclaimableHumanSeat(seats, 'uid_host', 'uid_guest_new', '  johanne '),
    { kind: 'reclaim_seat', seatIndex: 2 }
  );

  // Returning guest tapping their seat explicitly reclaims seat 2
  assert.deepEqual(
    findReclaimableHumanSeat(seats, 'uid_host', 'uid_guest_new', 'Friend', 2),
    { kind: 'reclaim_seat', seatIndex: 2 }
  );

  // Cannot reclaim the host seat or a bot seat with a different UID
  assert.equal(findReclaimableHumanSeat(seats, 'uid_host', 'uid_intruder', 'Jimmy', 0), null);
  assert.equal(findReclaimableHumanSeat(seats, 'uid_host', 'uid_intruder', 'John', 1), null);
});

test('applySeatReclaimInRoom updates guest UID and memberUids while keeping host intact', () => {
  const seats: MultiplayerSeat[] = [
    makeSeat(0, { isBot: false, uid: 'uid_host', name: 'Jimmy' }),
    makeSeat(1, { isBot: true, uid: '', name: 'John' }),
    makeSeat(2, { isBot: false, uid: 'uid_guest_old', name: 'Johanne' }),
    makeSeat(3, { isBot: true, uid: '', name: 'Nina' }),
  ];

  const reclaimed = applySeatReclaimInRoom(seats, 'uid_host', 2, 'uid_guest_new');
  assert.ok(reclaimed);
  assert.equal(reclaimed.seats[2].uid, 'uid_guest_new');
  assert.equal(reclaimed.seats[2].name, 'Johanne');
  assert.equal(reclaimed.seats[0].uid, 'uid_host');
  assert.deepEqual(reclaimed.memberUids, ['uid_host', 'uid_guest_new']);

  // Guard: refusing to reclaim host seat or bot seat
  assert.equal(applySeatReclaimInRoom(seats, 'uid_host', 0, 'uid_intruder'), null);
  assert.equal(applySeatReclaimInRoom(seats, 'uid_host', 1, 'uid_intruder'), null);
});
