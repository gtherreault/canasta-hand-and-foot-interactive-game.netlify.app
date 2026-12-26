import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNextPassAndPlayRoundState,
  buildPassAndPlayRoundState,
  getNextPendingCut22HumanSeat,
  getNextPendingFirstCutHumanSeat,
  isPassAndPlayGame,
  PassAndPlayMatchConfig,
  validatePassAndPlaySeats,
} from './passAndPlay';
import {
  applyMultiplayerCut22Submission,
  applyMultiplayerFirstPlayerCutSubmission,
} from './multiplayer';

function makeFourHumanConfig(): PassAndPlayMatchConfig {
  return {
    teamNames: {
      team1: 'Rimouski Oceanic',
      team2: 'Sherbrooke',
    },
    seats: [
      { seatIndex: 0, teamId: 'team1', isHuman: true, name: 'Gilles', gender: 'male' },
      { seatIndex: 1, teamId: 'team2', isHuman: true, name: 'Alain', gender: 'male' },
      { seatIndex: 2, teamId: 'team1', isHuman: true, name: 'Johanne', gender: 'female' },
      { seatIndex: 3, teamId: 'team2', isHuman: true, name: 'Jolene', gender: 'female' },
    ],
  };
}

test('validatePassAndPlaySeats enforces >= 2 humans and rejects duplicate names', () => {
  const valid = validatePassAndPlaySeats(makeFourHumanConfig().seats);
  assert.equal(valid.ok, true);

  const onlyOneHuman = validatePassAndPlaySeats([
    { seatIndex: 0, teamId: 'team1', isHuman: true, name: 'Gilles', gender: 'male' },
    { seatIndex: 1, teamId: 'team2', isHuman: false, name: 'Prince', gender: 'male' },
    { seatIndex: 2, teamId: 'team1', isHuman: false, name: 'Dolly', gender: 'female' },
    { seatIndex: 3, teamId: 'team2', isHuman: false, name: 'Freddie', gender: 'male' },
  ]);
  assert.equal(onlyOneHuman.ok, false);
  if (!onlyOneHuman.ok) assert.equal(onlyOneHuman.reason, 'NEED_TWO_HUMANS');

  const duplicateAccent = validatePassAndPlaySeats([
    { seatIndex: 0, teamId: 'team1', isHuman: true, name: 'Jolene', gender: 'female' },
    { seatIndex: 1, teamId: 'team2', isHuman: true, name: 'Jolène', gender: 'female' },
    { seatIndex: 2, teamId: 'team1', isHuman: false, name: 'Dolly', gender: 'female' },
    { seatIndex: 3, teamId: 'team2', isHuman: false, name: 'Freddie', gender: 'male' },
  ]);
  assert.equal(duplicateAccent.ok, false);
  if (!duplicateAccent.ok) assert.equal(duplicateAccent.reason, 'DUPLICATE_NAME');
});

test('Pass & Play 4-human game flows through sequential Cut-22, Cut-for-First, and Round 2 preservation', () => {
  let state = buildPassAndPlayRoundState({
    config: makeFourHumanConfig(),
    roundNumber: 1,
    teamScores: { team1: 0, team2: 0 },
    roundHistory: [],
  });

  assert.equal(isPassAndPlayGame(state, false), true);
  assert.equal(isPassAndPlayGame(state, true), false);
  assert.equal(state.players.filter((p) => p.isHuman).length, 4);
  assert.equal(state.teamNames?.team1, 'Rimouski Oceanic');
  assert.equal(state.teamNames?.team2, 'Sherbrooke');

  // Sequential Cut-22 for seats 0 -> 1 -> 2 -> 3
  assert.equal(getNextPendingCut22HumanSeat(state), 0);
  state = applyMultiplayerCut22Submission(state, 0, 22);
  assert.equal(state.cutResults, undefined);
  assert.equal(getNextPendingCut22HumanSeat(state), 1);

  state = applyMultiplayerCut22Submission(state, 1, 20);
  assert.equal(getNextPendingCut22HumanSeat(state), 2);

  state = applyMultiplayerCut22Submission(state, 2, 22);
  assert.equal(getNextPendingCut22HumanSeat(state), 3);

  state = applyMultiplayerCut22Submission(state, 3, 24);
  assert.equal(getNextPendingCut22HumanSeat(state), null);
  assert.equal(state.cutResults?.length, 4);
  assert.equal(state.players[0].bonusEarned, true);
  assert.equal(state.players[2].bonusEarned, true);
  assert.equal(state.players[1].bonusEarned, false);

  // Sequential Round 1 Cut-for-First
  assert.equal(getNextPendingFirstCutHumanSeat(state), 0);
  let safety = 0;
  while (getNextPendingFirstCutHumanSeat(state) !== null && safety < 20) {
    const nextSeat = getNextPendingFirstCutHumanSeat(state)!;
    state = applyMultiplayerFirstPlayerCutSubmission(state, nextSeat, (safety * 3 + nextSeat) % 10);
    safety += 1;
  }
  assert.equal(state.mpFirstPlayerCut?.stage, 'RESOLVED');
  assert.ok(typeof state.mpFirstPlayerCut?.latestAttempt?.winnerIndex === 'number');

  // Round 2 preserves all 4 human seats & team names
  const r2 = buildNextPassAndPlayRoundState({
    ...state,
    firstRoundStarterIndex: state.mpFirstPlayerCut?.latestAttempt?.winnerIndex ?? 0,
    teamScores: { team1: 3200, team2: 2800 },
  });
  assert.equal(r2.roundNumber, 2);
  assert.equal(isPassAndPlayGame(r2, false), true);
  assert.deepEqual(
    r2.players.map((p) => ({ name: p.name, isHuman: p.isHuman })),
    [
      { name: 'Gilles', isHuman: true },
      { name: 'Alain', isHuman: true },
      { name: 'Johanne', isHuman: true },
      { name: 'Jolene', isHuman: true },
    ]
  );
  assert.equal(r2.teamNames?.team1, 'Rimouski Oceanic');
  assert.equal(r2.teamNames?.team2, 'Sherbrooke');
  assert.equal(getNextPendingCut22HumanSeat(r2), 0);
});
