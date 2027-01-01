import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHumanVsAiComparison,
  createEmptyAiTrainingStore,
  createEmptyHumanStandingsStore,
  recordHumanMatchOnStore,
  runAllCombosSimulationOnStore,
} from './botLeague';
import { buildHumanStandingsReportHtml, buildLeagueReportHtml, escapeHtml } from './reportHtml';
import { GameState } from '../types/canasta';

function createSampleHumanGame(
  humanName: string,
  oppSkill: 'beginner' | 'guru',
  team1Score: number,
  team2Score: number
): GameState {
  const opp1 = oppSkill === 'guru' ? 'Gillis the Guru' : 'Walter Novice';
  const opp2 = oppSkill === 'guru' ? 'Alan Grandmaster' : 'Toby Rookie';
  return {
    status: 'GAME_OVER',
    roundNumber: 4,
    players: [
      {
        id: 'p1',
        name: humanName,
        isHuman: true,
        teamId: 'team1',
        gender: 'male',
        skillLevel: 'intermediate',
        hand: [],
        foot: [],
        inFoot: true,
        pickedUpFoot: true,
        bonusTaken: true,
      },
      {
        id: 'p2',
        name: 'Darius Expert',
        isHuman: false,
        teamId: 'team1',
        gender: 'male',
        skillLevel: 'expert',
        hand: [],
        foot: [],
        inFoot: true,
        pickedUpFoot: true,
        bonusTaken: false,
      },
      {
        id: 'p3',
        name: opp1,
        isHuman: false,
        teamId: 'team2',
        gender: 'male',
        skillLevel: oppSkill,
        hand: [],
        foot: [],
        inFoot: true,
        pickedUpFoot: true,
        bonusTaken: false,
      },
      {
        id: 'p4',
        name: opp2,
        isHuman: false,
        teamId: 'team2',
        gender: 'male',
        skillLevel: oppSkill,
        hand: [],
        foot: [],
        inFoot: true,
        pickedUpFoot: true,
        bonusTaken: false,
      },
    ],
    teamNames: {
      team1: 'North <Stars>',
      team2: 'Bot Squad',
    },
    teamScores: { team1: team1Score, team2: team2Score },
    roundHistory: [
      {
        roundNumber: 1,
        winnerTeamId: team1Score >= team2Score ? 'team1' : 'team2',
        wentOutPlayerName: humanName,
        team1: { pureCount: 2, impureCount: 1, bonusCount: 1, roundTotal: team1Score },
        team2: { pureCount: 1, impureCount: 1, bonusCount: 0, roundTotal: team2Score },
      },
    ],
    cutResults: [{ playerName: humanName, cutCount: 22, bonusEarned: true }],
  } as unknown as GameState;
}

test('escapeHtml safely escapes HTML meta-characters', () => {
  assert.equal(escapeHtml('A & <B> "C" \'D\''), 'A &amp; &lt;B&gt; &quot;C&quot; &#39;D&#39;');
});

test('buildLeagueReportHtml renders unified Won/Played with %, Cut 22, 4-col Canasta, Foot, Points and escapes names', () => {
  let store = createEmptyHumanStandingsStore();
  store = recordHumanMatchOnStore(store, createSampleHumanGame('Guy <Pro>', 'beginner', 5200, 3100)).store;

  const html = buildLeagueReportHtml(
    'vs Beginner Bots',
    'Human vs AI Standings Report',
    Object.values(store.beginner.teams),
    Object.values(store.beginner.players),
    'en',
    '2026-12-22'
  );

  assert.match(html, /<th colspan="6">NHL Standings<\/th>/);
  assert.match(html, /<th colspan="3">Won\/Played<\/th>/);
  assert.match(html, /<th colspan="4">Canasta<\/th>/);
  assert.match(html, /<th colspan="2">Foot<\/th>/);
  assert.match(html, /<th colspan="2">Card Score<\/th>/);
  // Verify exact top-row column order: NHL Standings -> Won/Played -> Rounds Out -> Cut 22 -> Canasta -> Foot -> Card Score
  assert.match(
    html,
    /<th colspan="6">NHL Standings<\/th>\s*<th colspan="3">Won\/Played<\/th>\s*<th rowspan="2">Rounds Out<\/th>\s*<th rowspan="2">Cut 22<\/th>\s*<th colspan="4">Canasta<\/th>\s*<th colspan="2">Foot<\/th>\s*<th colspan="2">Card Score<\/th>/
  );
  // Verify sub-headers include GP, W, OTW, L, OTL, PTS plus Win %, Rounds, Round %, Canasta, Foot, Avg/Total
  assert.match(
    html,
    /<th>GP<\/th>\s*<th>W<\/th>\s*<th>OTW<\/th>\s*<th>L<\/th>\s*<th>OTL<\/th>\s*<th>PTS<\/th>\s*<th>Win %<\/th>\s*<th>Rounds<\/th>\s*<th>Round %<\/th>\s*<th>Pure<\/th>\s*<th>Impure<\/th>\s*<th>1st<\/th>\s*<th>Last<\/th>\s*<th>Opens<\/th>\s*<th>Bon\.<\/th>\s*<th>Avg<\/th>\s*<th>Total<\/th>/
  );
  assert.match(html, /100%/);
  assert.match(html, /North &lt;Stars&gt;/);
  assert.match(html, /Guy &lt;Pro&gt;/);
  assert.doesNotMatch(html, /<Pro>/);
  assert.match(html, /HUMAN/);
});

test('buildHumanStandingsReportHtml and multi-tier bot report share the exact same unified table headers', () => {
  let store = createEmptyHumanStandingsStore();
  store = recordHumanMatchOnStore(store, createSampleHumanGame('Guy', 'beginner', 6400, 2900)).store;
  store = recordHumanMatchOnStore(store, createSampleHumanGame('Guy', 'guru', 3200, 5800)).store;

  const comparison = computeHumanVsAiComparison(store, 'Guy');
  const humanHtml = buildHumanStandingsReportHtml(store, comparison, 'en', '2026-12-22');

  assert.match(humanHtml, /Performance by AI Opponent Level/);
  assert.match(humanHtml, /Overall Career vs AI/);
  assert.match(humanHtml, /vs Beginner Bots/);
  assert.match(humanHtml, /vs Guru Bots/);
  assert.match(humanHtml, /<th colspan="6">NHL Standings<\/th>/);
  assert.match(humanHtml, /<th>GP<\/th>\s*<th>W<\/th>\s*<th>OTW<\/th>\s*<th>L<\/th>\s*<th>OTL<\/th>\s*<th>PTS<\/th>/);
  // Unplayed leagues should not add empty detail sections
  assert.doesNotMatch(humanHtml, /<h2>vs Expert Bots<\/h2>/);
  assert.doesNotMatch(humanHtml, /<h2>vs Mixed Bots<\/h2>/);

  // Bot report with multiple skill levels renders matching Performance by AI Skill Level table
  const multiSkillPlayers = [
    ...Object.values(store.beginner.players).filter((p) => !p.isHuman),
    ...Object.values(store.guru.players).filter((p) => !p.isHuman),
  ];
  const botHtml = buildLeagueReportHtml(
    'AI Bot Training Statistics',
    'AI Bot Training Report',
    Object.values(store.guru.teams),
    multiSkillPlayers,
    'en',
    '2026-12-22'
  );
  assert.match(botHtml, /Performance by AI Skill Level/);
  assert.match(botHtml, /Overall All AI Levels/);
  assert.match(botHtml, /<th colspan="6">NHL Standings<\/th>/);
  assert.match(botHtml, /<th>Win %<\/th>\s*<th>Rounds<\/th>\s*<th>Round %<\/th>/);
});

test('clearing human standings produces empty overview report with zero career record', () => {
  const emptyStore = createEmptyHumanStandingsStore();
  const comparison = computeHumanVsAiComparison(emptyStore, 'Guy');

  assert.equal(comparison.overall.matchesPlayed, 0);
  assert.equal(comparison.overall.matchesWon, 0);
  assert.equal(comparison.overall.hockeyPts, 0);
  assert.equal(comparison.overall.totalPoints, 0);

  const html = buildHumanStandingsReportHtml(emptyStore, comparison, 'en', '2026-12-22');
  assert.match(html, /<td>0<\/td>/);
  assert.match(html, /No completed Human vs AI matches recorded yet/);
});

test('All-Combos PDF report renders Performance by Team Level Combination with unified columns', () => {
  const sim = runAllCombosSimulationOnStore(createEmptyAiTrainingStore(), 2);
  const teams = Object.values(sim.all_combos.teams);
  const players = Object.values(sim.all_combos.players);

  const html = buildLeagueReportHtml(
    'All-Combos Mixed Teams (120 Pairings)',
    'AI Bot Training Report',
    teams,
    players,
    'en',
    '2026-12-23'
  );

  assert.match(html, /Performance by Team Level Combination/);
  assert.match(html, /Overall All Combos/);
  assert.match(html, /Guru \+ Beginner/);
  assert.match(html, /Expert \+ Intermediate/);
  assert.match(html, /Performance by AI Skill Level/);
  assert.match(html, /<th colspan="6">NHL Standings<\/th>/);
  assert.match(html, /<th>Win %<\/th>\s*<th>Rounds<\/th>\s*<th>Round %<\/th>/);
});
