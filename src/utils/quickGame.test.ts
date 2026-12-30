import test from 'node:test';
import assert from 'node:assert/strict';
import { getCombinedPlayerRoster } from '../data/players';
import { buildQuickGameSetup } from './quickGame';

function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('Quick Game picks 3 distinct random AI bots and builds default team names', () => {
  const roster = getCombinedPlayerRoster('en', [
    {
      id: 'cp_human_1',
      name: 'Gilles',
      gender: 'male',
      skillLevel: 'expert',
      defaultAvatarId: 'expert_male',
      isHumanProfile: true,
    },
    {
      id: 'cp_human_2',
      name: 'Johanne',
      gender: 'female',
      skillLevel: 'guru',
      defaultAvatarId: 'guru_female',
      isHumanProfile: true,
    },
  ]);

  const result = buildQuickGameSetup({
    humanName: 'Gilles',
    roster,
    lang: 'en',
    rng: makeSeededRng(42),
  });

  assert.equal(result.humanName, 'Gilles');
  assert.equal(result.bots.length, 3);

  const uniqueNames = new Set([result.humanName, ...result.bots].map((n) => n.toLowerCase()));
  assert.equal(uniqueNames.size, 4, 'All 4 table seats must be distinct');

  // Must not draft human-tagged profiles as random bots when AI bots are available
  assert.equal(result.bots.includes('Johanne'), false);
  assert.equal(result.bots.includes('Gilles'), false);

  const [opp1, partner, opp2] = result.bots;
  assert.equal(result.teamNames.team1, `Gilles & ${partner}`);
  assert.ok(
    result.teamNames.team2.includes(opp1) && result.teamNames.team2.includes(opp2),
    `Expected opposing bot team name "${result.teamNames.team2}" to name both ${opp1} and ${opp2}`
  );
});

test('Quick Game defaults to Jimmy (never Player 1) when human name is blank or placeholder', () => {
  const roster = getCombinedPlayerRoster('en', []);
  const blankResult = buildQuickGameSetup({
    humanName: '   ',
    roster,
    lang: 'en',
    rng: makeSeededRng(7),
  });
  assert.equal(blankResult.humanName, 'Jimmy');
  assert.equal(blankResult.bots.includes('Jimmy'), false, 'Jimmy must not be duplicated as a bot');
  assert.equal(blankResult.teamNames.team1, `Jimmy & ${blankResult.bots[1]}`);

  const placeholderResult = buildQuickGameSetup({
    humanName: 'Player 1',
    roster,
    lang: 'fr',
    rng: makeSeededRng(7),
  });
  assert.equal(placeholderResult.humanName, 'Jimmy');
  assert.equal(placeholderResult.teamNames.team1, `Jimmy & ${placeholderResult.bots[1]}`);
});

test('Quick Game produces different random bot lineups across different RNG seeds', () => {
  const roster = getCombinedPlayerRoster('en', []);
  const a = buildQuickGameSetup({ humanName: 'Jimmy', roster, lang: 'en', rng: makeSeededRng(1) });
  const b = buildQuickGameSetup({ humanName: 'Jimmy', roster, lang: 'en', rng: makeSeededRng(999) });
  assert.notDeepEqual(a.bots, b.bots);
});
