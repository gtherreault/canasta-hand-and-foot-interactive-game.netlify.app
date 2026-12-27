import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SKILL_COMBO_ORDER,
  buildAllComboPairingRounds,
  buildInitialAiBotTrainingLeague,
  classifyOpponentLeague,
  computeHumanVsAiComparison,
  createEmptyAiTrainingStore,
  createEmptyHumanStandingsStore,
  getActiveBotLeagueTeamPairs,
  getAllComboTeamPairs,
  listHumanPlayersInStore,
  recordHumanMatchOnStore,
  runAllCombosSimulationOnStore,
  runBotTrainingSimulationOnStore,
  sanitizeAiTrainingStore,
  sanitizeHumanStandingsStore,
} from './botLeague';
import {
  FIXED_DEFAULT_PROFILES,
  getDefaultProfilesForLanguage,
  renameBotInOverrides,
  setActiveBotNameOverrides,
} from './players';
import { GameState, Language } from '../types/canasta';

const OLD_LEGACY_NAMES = [
  'Ace Ventura',
  'Chip Stacker',
  'Bella Donna-Draw',
  'Victoria Secret-Hand',
  'Drew A. Three',
  'Rusty Shuffles',
  'Carrie the-Team',
  'Hope for-Wilds',
  'Phil McDiscard',
  'Noah Meld',
  'Penny Ante',
  'Barb Wire-Discard',
  'Aurelius Master',
  'Kenji Pro',
  'Gerald Novice',
];

function makeMockCompletedGame(opts: {
  humanName: string;
  partnerName: string;
  partnerSkill: 'guru' | 'expert' | 'intermediate' | 'beginner';
  opp1Name: string;
  opp1Skill: 'guru' | 'expert' | 'intermediate' | 'beginner';
  opp2Name: string;
  opp2Skill: 'guru' | 'expert' | 'intermediate' | 'beginner';
  team1Score: number;
  team2Score: number;
}): GameState {
  const t1Won = opts.team1Score >= opts.team2Score;
  return {
    status: 'GAME_OVER',
    roundNumber: 4,
    dealerIndex: 0,
    currentPlayerIndex: 0,
    turnPhase: 'DRAW',
    discardPile: [],
    discardFrozen: false,
    teamMelds: { team1: [], team2: [] },
    teamScores: { team1: opts.team1Score, team2: opts.team2Score },
    teamNames: { team1: `${opts.humanName} & ${opts.partnerName}`, team2: 'AI Opponents' },
    players: [
      {
        id: 'p0',
        name: opts.humanName,
        isHuman: true,
        teamId: 'team1',
        gender: 'male',
        skillLevel: 'intermediate',
        hand: [],
        foot: [],
        inFoot: true,
        footBonusEarned: true,
        personalDeck: [],
        redThrees: [],
        hasOpenedThisRound: true,
      },
      {
        id: 'p1',
        name: opts.opp1Name,
        isHuman: false,
        teamId: 'team2',
        gender: 'male',
        skillLevel: opts.opp1Skill,
        hand: [],
        foot: [],
        inFoot: true,
        footBonusEarned: false,
        personalDeck: [],
        redThrees: [],
        hasOpenedThisRound: true,
      },
      {
        id: 'p2',
        name: opts.partnerName,
        isHuman: false,
        teamId: 'team1',
        gender: 'female',
        skillLevel: opts.partnerSkill,
        hand: [],
        foot: [],
        inFoot: true,
        footBonusEarned: false,
        personalDeck: [],
        redThrees: [],
        hasOpenedThisRound: true,
      },
      {
        id: 'p3',
        name: opts.opp2Name,
        isHuman: false,
        teamId: 'team2',
        gender: 'female',
        skillLevel: opts.opp2Skill,
        hand: [],
        foot: [],
        inFoot: true,
        footBonusEarned: false,
        personalDeck: [],
        redThrees: [],
        hasOpenedThisRound: true,
      },
    ],
    roundHistory: [
      {
        roundNumber: 1,
        winnerTeamId: t1Won ? 'team1' : 'team2',
        wentOutPlayerName: t1Won ? opts.humanName : opts.opp1Name,
        team1: {
          pureCount: 1,
          impureCount: 1,
          bonusCount: 1,
          meldCardPoints: 600,
          canastaBonusPoints: 800,
          footBonusPoints: 100,
          goOutPoints: t1Won ? 200 : 0,
          redThreePoints: 0,
          unmeldedPenaltyPoints: 0,
          cut22BonusPoints: 100,
          classiqueBonusPoints: 0,
          roundTotal: Math.round(opts.team1Score / 4),
        },
        team2: {
          pureCount: 0,
          impureCount: 1,
          bonusCount: 0,
          meldCardPoints: 400,
          canastaBonusPoints: 300,
          footBonusPoints: 0,
          goOutPoints: t1Won ? 0 : 200,
          redThreePoints: 0,
          unmeldedPenaltyPoints: 0,
          cut22BonusPoints: 0,
          classiqueBonusPoints: 0,
          roundTotal: Math.round(opts.team2Score / 4),
        },
      },
    ],
    cutResults: [
      { playerId: 'p0', playerName: opts.humanName, cutCount: 22, bonusEarned: true },
    ],
    recentActions: [],
  } as unknown as GameState;
}

test('AI Bot Training league uses strictly the 16 new avatar bots across 8 teams', () => {
  const teamPairs = getActiveBotLeagueTeamPairs();
  assert.equal(teamPairs.length, 8);

  const initial = buildInitialAiBotTrainingLeague();
  const teamValues = Object.values(initial.teams);
  const playerValues = Object.values(initial.players);

  assert.equal(teamValues.length, 8);
  assert.equal(playerValues.length, 16);

  const expectedNames = new Set(FIXED_DEFAULT_PROFILES.map((p) => p.name));
  for (const pl of playerValues) {
    assert.ok(expectedNames.has(pl.name), `Unexpected bot name: ${pl.name}`);
    assert.ok(!OLD_LEGACY_NAMES.includes(pl.name), `Legacy bot name leaked: ${pl.name}`);
  }
  for (const tm of teamValues) {
    assert.equal(tm.matchesPlayed, 1000);
    assert.equal(tm.roundsPlayed, 4000);
  }
});

test('AI Bot Training simulator produces realistic, skill-ordered Canasta stats with exact team=p1+p2 accounting', () => {
  const fresh = createEmptyAiTrainingStore();
  const simulated = runBotTrainingSimulationOnStore(fresh, 500, true);
  const league = simulated.ai_bot_training;

  const teams = Object.values(league.teams);
  assert.equal(teams.length, 8);

  for (const tm of teams) {
    assert.equal(tm.matchesPlayed, 500);
    assert.equal(tm.roundsPlayed, 2000);
    const p1 = league.players[tm.player1Name!];
    const p2 = league.players[tm.player2Name!];
    assert.ok(p1 && p2);

    assert.equal(tm.canastasPure, p1.canastasPure + p2.canastasPure);
    assert.equal(tm.canastasImpure, p1.canastasImpure + p2.canastasImpure);
    assert.equal(tm.firstCanastaOpens, p1.firstCanastaOpens + p2.firstCanastaOpens);
    assert.equal(tm.lastCanastaCloses, p1.lastCanastaCloses + p2.lastCanastaCloses);
    assert.equal(tm.roundsEndedCount, p1.roundsEndedCount + p2.roundsEndedCount);
    assert.equal(tm.footOpensCount, p1.footOpensCount + p2.footOpensCount);
    assert.equal(tm.footBonuses, p1.footBonuses + p2.footBonuses);
    assert.equal(tm.cut22Count, p1.cut22Count + p2.cut22Count);
    assert.equal(tm.totalPoints, p1.totalPoints + p2.totalPoints);
  }

  const guruPts = league.teams['team_guru_1'].totalPoints;
  const expertPts = league.teams['team_expert_1'].totalPoints;
  const interPts = league.teams['team_inter_1'].totalPoints;
  const begPts = league.teams['team_beg_1'].totalPoints;
  assert.ok(guruPts > expertPts && expertPts > interPts && interPts > begPts);
});

test('classifyOpponentLeague classifies Human vs AI matches strictly by opposing AI bot levels', () => {
  assert.equal(
    classifyOpponentLeague([
      { name: 'Jimmy', skillLevel: 'guru', isHuman: false },
      { name: 'Freddie', skillLevel: 'guru', isHuman: false },
    ]),
    'guru'
  );
  assert.equal(
    classifyOpponentLeague([
      { name: 'Michael', skillLevel: 'expert', isHuman: false },
      { name: 'Prince', skillLevel: 'expert', isHuman: false },
    ]),
    'expert'
  );
  assert.equal(
    classifyOpponentLeague([
      { name: 'Hank', skillLevel: 'intermediate', isHuman: false },
      { name: 'Louis', skillLevel: 'intermediate', isHuman: false },
    ]),
    'intermediate'
  );
  assert.equal(
    classifyOpponentLeague([
      { name: 'Ray', skillLevel: 'beginner', isHuman: false },
      { name: 'John', skillLevel: 'beginner', isHuman: false },
    ]),
    'beginner'
  );
  assert.equal(
    classifyOpponentLeague([
      { name: 'Jimmy', skillLevel: 'guru', isHuman: false },
      { name: 'Ray', skillLevel: 'beginner', isHuman: false },
    ]),
    'mixed'
  );
});

test('Human vs AI Standings and AI Bot Training Statistics stay completely isolated', () => {
  const humanStore = createEmptyHumanStandingsStore();
  const trainingStore = runBotTrainingSimulationOnStore(createEmptyAiTrainingStore(), 50, true);

  // Bot training simulation has 50 matches per team, while human store remains 100% empty
  assert.equal(trainingStore.ai_bot_training.teams['team_guru_1'].matchesPlayed, 50);
  assert.equal(Object.keys(humanStore.guru.players).length, 0);
  assert.equal(Object.keys(humanStore.beginner.players).length, 0);

  // Record 1 human win vs Beginners and 1 human loss vs Gurus
  const gameVsBeg = makeMockCompletedGame({
    humanName: 'Gilles',
    partnerName: 'Janis',
    partnerSkill: 'guru',
    opp1Name: 'Ray',
    opp1Skill: 'beginner',
    opp2Name: 'Edith',
    opp2Skill: 'beginner',
    team1Score: 10800,
    team2Score: 6200,
  });
  const res1 = recordHumanMatchOnStore(humanStore, gameVsBeg);
  assert.equal(res1.leagueId, 'beginner');

  const gameVsGuru = makeMockCompletedGame({
    humanName: 'Gilles',
    partnerName: 'John',
    partnerSkill: 'beginner',
    opp1Name: 'Jimmy',
    opp1Skill: 'guru',
    opp2Name: 'Dolly',
    opp2Skill: 'guru',
    team1Score: 7400,
    team2Score: 11200,
  });
  const res2 = recordHumanMatchOnStore(res1.store, gameVsGuru);
  assert.equal(res2.leagueId, 'guru');

  const humans = listHumanPlayersInStore(res2.store);
  assert.deepEqual(humans, ['Gilles']);

  const cmp = computeHumanVsAiComparison(res2.store, 'Gilles');
  const begRow = cmp.tiers.find((t) => t.leagueId === 'beginner')!;
  const guruRow = cmp.tiers.find((t) => t.leagueId === 'guru')!;

  assert.equal(begRow.matchesPlayed, 1);
  assert.equal(begRow.matchesWon, 1);
  assert.equal(begRow.winRate, 100);

  assert.equal(guruRow.matchesPlayed, 1);
  assert.equal(guruRow.matchesWon, 0);
  assert.equal(guruRow.winRate, 0);

  assert.equal(cmp.overall.matchesPlayed, 2);
  assert.equal(cmp.overall.matchesWon, 1);
  assert.equal(cmp.overall.winRate, 50);
});

test('Sanitizers purge legacy names and flat placeholder data cleanly', () => {
  const flatTeam = {
    teamName: 'Grand Guru Council',
    player1Name: 'Victor Grandguru',
    player2Name: 'Marcus Guru',
    matchesPlayed: 5000,
    matchesWon: 4500,
    roundsPlayed: 20000,
    roundsWon: 11400,
    canastasPure: 7000,
    canastasImpure: 12500,
    footBonuses: 2500,
    cut22Count: 975,
    totalPoints: 33800000,
    firstCanastaOpens: 5000,
    lastCanastaCloses: 5000,
    roundsEndedCount: 5000,
    footOpensCount: 5000,
  };

  const { store: cleanTraining, migrated: tMig } = sanitizeAiTrainingStore({
    ai_bot_training: { leagueId: 'ai_bot_training', teams: { team_guru_1: flatTeam }, players: {} },
  });
  assert.equal(tMig, true);
  assert.equal(Object.keys(cleanTraining.ai_bot_training.teams).length, 0);

  const legacyNoveltyTeam = {
    ...flatTeam,
    teamName: 'The Wild Card Wizards',
    player1Name: 'Freddie',
    player2Name: 'Dolly',
    matchesPlayed: 4,
    matchesWon: 3,
    roundsPlayed: 16,
    roundsWon: 10,
    firstCanastaOpens: 1,
    lastCanastaCloses: 2,
    roundsEndedCount: 3,
    footOpensCount: 4,
  };
  const { store: cleanHuman, migrated: hMig } = sanitizeHumanStandingsStore({
    guru: {
      leagueId: 'guru',
      teams: { team_guru_1: flatTeam, team_legacy_wizard: legacyNoveltyTeam },
      players: {},
    },
  });
  assert.equal(hMig, true);
  assert.equal(Object.keys(cleanHuman.guru.teams).length, 0);
});

test('AI Bot Training simulator respects renamed bot avatar overrides', () => {
  try {
    const res = renameBotInOverrides({}, 'bot_0', 'Gillis the Guru', []);
    assert.equal(res.ok, true);
    setActiveBotNameOverrides(res.nextOverrides);

    const fresh = createEmptyAiTrainingStore();
    const sim = runBotTrainingSimulationOnStore(fresh, 15, false);

    assert.ok(sim.ai_bot_training.players['Gillis the Guru']);
    assert.equal(sim.ai_bot_training.players['Jimmy'], undefined);
  } finally {
    setActiveBotNameOverrides({});
  }
});

test('All-Combos 1-factorization covers all 120 unique pairs across 15 disjoint rounds with zero self-matches', () => {
  const rounds = buildAllComboPairingRounds();
  assert.equal(rounds.length, 15);

  const seenPairs = new Set<string>();
  for (const round of rounds) {
    assert.equal(round.length, 8);
    const seenPlayersInRound = new Set<number>();
    for (const [a, b] of round) {
      assert.notEqual(a, b, 'Bot cannot be paired with itself');
      assert.ok(a >= 0 && a < 16 && b >= 0 && b < 16);
      assert.ok(!seenPlayersInRound.has(a), `Duplicate player ${a} in same round`);
      assert.ok(!seenPlayersInRound.has(b), `Duplicate player ${b} in same round`);
      seenPlayersInRound.add(a);
      seenPlayersInRound.add(b);

      const key = `${Math.min(a, b)}_${Math.max(a, b)}`;
      assert.ok(!seenPairs.has(key), `Duplicate pairing ${key}`);
      seenPairs.add(key);
    }
    assert.equal(seenPlayersInRound.size, 16);
  }

  assert.equal(seenPairs.size, 120);
  assert.equal(getAllComboTeamPairs().length, 120);
});

test('runAllCombosSimulationOnStore simulates all 120 pairings across all 10 skill combos with realistic cross-level ordering', () => {
  const fresh = createEmptyAiTrainingStore();
  // Deterministic RNG so ordering assertions never flake
  let seed = 424242;
  const rng = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const sim = runAllCombosSimulationOnStore(fresh, 20, undefined, rng);
  const comboLeague = sim.all_combos;
  const teams = Object.values(comboLeague.teams);
  const players = Object.values(comboLeague.players);

  assert.equal(teams.length, 120);
  assert.equal(players.length, 16);

  for (const tm of teams) {
    assert.equal(tm.matchesPlayed, 20);
    assert.equal(tm.roundsPlayed, 80);
  }
  for (const pl of players) {
    assert.equal(pl.matchesPlayed, 20 * 15);
    assert.equal(pl.roundsPlayed, 20 * 15 * 4);
  }

  // Every one of the 10 skill combos must be present
  const avgPtsByCombo = new Map<string, number>();
  for (const label of SKILL_COMBO_ORDER) {
    const group = teams.filter((t) => t.teamName === label);
    assert.ok(group.length > 0, `Missing combo ${label}`);
    const totalPts = group.reduce((s, t) => s + t.totalPoints, 0);
    const totalMatches = group.reduce((s, t) => s + t.matchesPlayed, 0);
    avgPtsByCombo.set(label, totalPts / totalMatches);
  }

  // Verify realistic mixed-tier ordering:
  // Guru + Guru > Guru + Beginner > Beginner + Beginner
  assert.ok(avgPtsByCombo.get('Guru + Guru')! > avgPtsByCombo.get('Guru + Beginner')!);
  assert.ok(avgPtsByCombo.get('Guru + Beginner')! > avgPtsByCombo.get('Beginner + Beginner')!);
  // Expert + Expert > Expert + Intermediate > Intermediate + Intermediate
  assert.ok(avgPtsByCombo.get('Expert + Expert')! > avgPtsByCombo.get('Expert + Intermediate')!);
  assert.ok(
    avgPtsByCombo.get('Expert + Intermediate')! > avgPtsByCombo.get('Intermediate + Intermediate')!
  );
});

test('All 16 AI bot names and custom overrides persist identically across all 5 languages', () => {
  const languages: Language[] = ['en', 'fr', 'es', 'de', 'it'];
  const baseline = FIXED_DEFAULT_PROFILES.map((p) => p.name);
  assert.equal(baseline.length, 16);

  for (const lang of languages) {
    const names = getDefaultProfilesForLanguage(lang).map((p) => p.name);
    assert.deepEqual(names, baseline, `Language ${lang} diverged from canonical 16 bot names`);
  }

  try {
    const res = renameBotInOverrides({}, 'bot_0', 'Master Rimouski', []);
    assert.equal(res.ok, true);
    setActiveBotNameOverrides(res.nextOverrides);

    for (const lang of languages) {
      const names = getDefaultProfilesForLanguage(lang).map((p) => p.name);
      assert.equal(names[0], 'Master Rimouski', `Custom rename did not persist in ${lang}`);
      assert.equal(names.length, 16);
    }
  } finally {
    setActiveBotNameOverrides({});
  }
});

test('Active bot league teams pair 1 Male + 1 Female per team (2 per skill level) named "<Male> & <Female>"', () => {
  const pairs = getActiveBotLeagueTeamPairs();
  assert.equal(pairs.length, 8);
  for (const pair of pairs) {
    assert.equal(pair.p1.gender, 'male');
    assert.equal(pair.p2.gender, 'female');
    assert.equal(pair.p1.skillLevel, pair.targetLeague);
    assert.equal(pair.p2.skillLevel, pair.targetLeague);
    assert.equal(pair.teamName, `${pair.p1.name} & ${pair.p2.name}`);
  }
});

