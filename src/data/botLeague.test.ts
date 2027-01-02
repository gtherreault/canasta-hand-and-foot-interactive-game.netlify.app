import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SKILL_COMBO_ORDER,
  buildAllComboPairingRounds,
  buildInitialAiBotTrainingLeague,
  classifyOpponentLeague,
  compareHockeyStandingsDesc,
  computeHumanVsAiComparison,
  createEmptyAiTrainingStore,
  createEmptyHumanStandingsStore,
  getActiveBotLeagueTeamPairs,
  getAllComboTeamPairs,
  getBalancedBotLeagueTeamPairs,
  getHockeyStandingStats,
  listHumanPlayersInStore,
  parseBotSimCountDraft,
  recordHumanMatchOnStore,
  resolveTeamSkillComboLabel,
  runAllCombosSimulationOnStore,
  runBalancedTeamsSimulationOnStore,
  runBotTrainingSimulationOnStore,
  sanitizeAiTrainingStore,
  sanitizeBotSimCountDraft,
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
    assert.ok(tm.roundsPlayed >= 1000 * 2 && tm.roundsPlayed <= 1000 * 6);
  }
  assert.ok(teamValues.some((tm) => tm.roundsPlayed > tm.matchesPlayed * 4));
});

test('AI Bot Training simulator produces realistic, skill-ordered Canasta stats with exact team=p1+p2 accounting', () => {
  const fresh = createEmptyAiTrainingStore();
  const simulated = runBotTrainingSimulationOnStore(fresh, 500, true);
  const league = simulated.ai_bot_training;

  const teams = Object.values(league.teams);
  assert.equal(teams.length, 8);

  for (const tm of teams) {
    assert.equal(tm.matchesPlayed, 500);
    // With Rimouski rules (early finish at 10,000 pts or Round 5+ overtime under 10,000),
    // actual rounds played varies around 3–5 rounds per match rather than fixed 4.
    assert.ok(tm.roundsPlayed >= 500 * 2 && tm.roundsPlayed <= 500 * 6);
    const p1 = league.players[tm.player1Name!];
    const p2 = league.players[tm.player2Name!];
    assert.ok(p1 && p2);

    assert.equal(tm.matchesPlayed, p1.matchesPlayed);
    assert.equal(tm.matchesPlayed, p2.matchesPlayed);
    assert.equal(tm.matchesWon, p1.matchesWon);
    assert.equal(tm.matchesWon, p2.matchesWon);
    assert.equal(tm.roundsPlayed, p1.roundsPlayed);
    assert.equal(tm.roundsPlayed, p2.roundsPlayed);
    assert.equal(tm.roundsWon, p1.roundsWon);
    assert.equal(tm.roundsWon, p2.roundsWon);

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
  // Confirm variable round lengths actually occur (not stuck at exact 4.00 rounds/match)
  assert.ok(teams.some((tm) => tm.roundsPlayed !== tm.matchesPlayed * 4));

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

  let totalTeamRounds = 0;
  for (const tm of teams) {
    assert.equal(tm.matchesPlayed, 20);
    assert.ok(tm.roundsPlayed >= 20 * 2 && tm.roundsPlayed <= 20 * 6);
    totalTeamRounds += tm.roundsPlayed;
  }
  let totalPlayerRounds = 0;
  for (const pl of players) {
    assert.equal(pl.matchesPlayed, 20 * 15);
    assert.ok(pl.roundsPlayed >= 20 * 15 * 2 && pl.roundsPlayed <= 20 * 15 * 6);
    totalPlayerRounds += pl.roundsPlayed;
  }
  // Each team has 2 players, so sum of player rounds must equal exactly 2 × sum of team rounds
  assert.equal(totalPlayerRounds, totalTeamRounds * 2);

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

test('Bot simulator count input allows clearing, caps at 4 digits (9999), and runs >200 combo cycles', () => {
  assert.equal(sanitizeBotSimCountDraft(''), '');
  assert.equal(sanitizeBotSimCountDraft('2500'), '2500');
  assert.equal(sanitizeBotSimCountDraft('123456'), '1234');
  assert.equal(sanitizeBotSimCountDraft('99a9b9c'), '9999');

  assert.equal(parseBotSimCountDraft(''), null);
  assert.equal(parseBotSimCountDraft('0'), null);
  assert.equal(parseBotSimCountDraft('000'), null);
  assert.equal(parseBotSimCountDraft('1'), 1);
  assert.equal(parseBotSimCountDraft('250'), 250);
  assert.equal(parseBotSimCountDraft('9999'), 9999);

  // Verify runAllCombosSimulationOnStore no longer caps at 200 cycles
  const fresh = createEmptyAiTrainingStore();
  let seed = 1337;
  const rng = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const sim = runAllCombosSimulationOnStore(fresh, 250, undefined, rng);
  const teams = Object.values(sim.all_combos.teams);
  assert.equal(teams.length, 120);
  assert.equal(teams[0].matchesPlayed, 250);
});

test('NHL-style standings math computes GP = W + OTW + L + OTL and PTS = (W + OTW)*2 + OTL with exact teammate parity', () => {
  // 80-game hockey season example: 35 W, 10 OTW, 27 L, 8 OTL -> 80 GP, 45 total wins, 98 PTS
  const sample = getHockeyStandingStats({
    matchesPlayed: 80,
    matchesWon: 45,
    matchesOTWon: 10,
    matchesOTLost: 8,
  });
  assert.equal(sample.gp, 80);
  assert.equal(sample.w, 35);
  assert.equal(sample.otw, 10);
  assert.equal(sample.l, 27);
  assert.equal(sample.otl, 8);
  assert.equal(sample.totalWins, 45);
  assert.equal(sample.pts, 98);

  // Tiebreaker test: same PTS (20), more total wins ranks higher; same total wins, more RW ranks higher
  const teamMoreWins = { matchesPlayed: 10, matchesWon: 10, matchesOTWon: 2, matchesOTLost: 0, totalPoints: 90000 }; // 20 pts, 10W
  const teamFewerWins = { matchesPlayed: 12, matchesWon: 9, matchesOTWon: 0, matchesOTLost: 2, totalPoints: 120000 }; // 20 pts, 9W
  assert.ok(compareHockeyStandingsDesc(teamMoreWins, teamFewerWins) < 0);

  const teamMoreRW = { matchesPlayed: 10, matchesWon: 8, matchesOTWon: 1, matchesOTLost: 1, totalPoints: 80000 }; // 17 pts, 7 RW
  const teamMoreOTW = { matchesPlayed: 10, matchesWon: 8, matchesOTWon: 4, matchesOTLost: 1, totalPoints: 99000 }; // 17 pts, 4 RW
  assert.ok(compareHockeyStandingsDesc(teamMoreRW, teamMoreOTW) < 0);

  // Simulated Rimouski matches record overtime wins & losses identically across teammates
  const fresh = createEmptyAiTrainingStore();
  let seed = 424242;
  const rng = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const sim = runBotTrainingSimulationOnStore(fresh, 100, false, undefined, rng);
  const league = sim.ai_bot_training;
  const teams = Object.values(league.teams);
  let totalOTW = 0;
  let totalOTL = 0;
  for (const tm of teams) {
    const h = getHockeyStandingStats(tm);
    assert.equal(h.gp, h.w + h.otw + h.l + h.otl);
    assert.equal(h.pts, (h.w + h.otw) * 2 + h.otl);
    totalOTW += h.otw;
    totalOTL += h.otl;
    const p1 = league.players[tm.player1Name!];
    const p2 = league.players[tm.player2Name!];
    assert.equal(tm.matchesOTWon, p1.matchesOTWon);
    assert.equal(tm.matchesOTWon, p2.matchesOTWon);
    assert.equal(tm.matchesOTLost, p1.matchesOTLost);
    assert.equal(tm.matchesOTLost, p2.matchesOTLost);
  }
  assert.ok(totalOTW > 0, 'Expected overtime wins in 100-match Rimouski simulation');
  assert.equal(totalOTW, totalOTL, 'Every overtime win must have a matching overtime loss');
});

test('runBalancedTeamsSimulationOnStore creates 8 balanced M+F teams with far tighter NHL PTS spread than fixed same-tier teams', () => {
  const balPairs = getBalancedBotLeagueTeamPairs();
  assert.equal(balPairs.length, 8);
  const usedSlots = new Set<number>();
  for (const bp of balPairs) {
    assert.notEqual(bp.p1.gender, bp.p2.gender, `Balanced pair ${bp.teamName} must be 1 Male + 1 Female`);
    assert.equal(usedSlots.has(bp.p1.slotIndex), false);
    assert.equal(usedSlots.has(bp.p2.slotIndex), false);
    usedSlots.add(bp.p1.slotIndex);
    usedSlots.add(bp.p2.slotIndex);
    const comboLabel = resolveTeamSkillComboLabel({
      teamName: bp.teamName,
      player1Name: bp.p1.name,
      player2Name: bp.p2.name,
    });
    assert.ok(
      comboLabel === 'Guru + Beginner' || comboLabel === 'Expert + Intermediate',
      `Unexpected balanced combo: ${comboLabel}`
    );
  }
  assert.equal(usedSlots.size, 16);

  const makeRng = (initial: number) => {
    let seed = initial;
    return () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const fixedSim = runBotTrainingSimulationOnStore(
    createEmptyAiTrainingStore(),
    80,
    false,
    undefined,
    makeRng(90909)
  );
  const balSim = runBalancedTeamsSimulationOnStore(
    createEmptyAiTrainingStore(),
    80,
    undefined,
    makeRng(90909)
  );

  const balTeams = Object.values(balSim.balanced_teams.teams);
  const balPlayers = Object.values(balSim.balanced_teams.players);
  assert.equal(balTeams.length, 8);
  assert.equal(balPlayers.length, 16);

  for (const tm of balTeams) {
    assert.equal(tm.matchesPlayed, 80);
    const p1 = balSim.balanced_teams.players[tm.player1Name!];
    const p2 = balSim.balanced_teams.players[tm.player2Name!];
    assert.equal(p1.matchesPlayed, 80);
    assert.equal(p2.matchesPlayed, 80);
    assert.equal(getHockeyStandingStats(tm).pts, getHockeyStandingStats(p1).pts);
    assert.equal(getHockeyStandingStats(tm).pts, getHockeyStandingStats(p2).pts);
  }

  const fixedPts = Object.values(fixedSim.ai_bot_training.teams).map(
    (t) => getHockeyStandingStats(t).pts
  );
  const balPts = balTeams.map((t) => getHockeyStandingStats(t).pts);
  const fixedSpread = Math.max(...fixedPts) - Math.min(...fixedPts);
  const balSpread = Math.max(...balPts) - Math.min(...balPts);
  assert.ok(
    balSpread < fixedSpread * 0.5,
    `Expected balanced spread (${balSpread}) to be far tighter than fixed same-tier spread (${fixedSpread})`
  );
});

test('runAllCombosSimulationOnStore balanced matchmaking keeps all 120 pairings equal GP with tighter tier parity', () => {
  const makeRng = (initial: number) => {
    let seed = initial;
    return () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const openSim = runAllCombosSimulationOnStore(
    createEmptyAiTrainingStore(),
    15,
    undefined,
    makeRng(77777),
    { matchmaking: 'random' }
  );
  const balMatchSim = runAllCombosSimulationOnStore(
    createEmptyAiTrainingStore(),
    15,
    undefined,
    makeRng(77777),
    { matchmaking: 'balanced' }
  );

  const balTeams = Object.values(balMatchSim.all_combos.teams);
  assert.equal(balTeams.length, 120);
  for (const tm of balTeams) {
    assert.equal(tm.matchesPlayed, 15);
  }

  const comboWinPct = (teams: typeof balTeams, label: string) => {
    const group = teams.filter((t) => t.teamName === label);
    const won = group.reduce((s, t) => s + t.matchesWon, 0);
    const gp = group.reduce((s, t) => s + t.matchesPlayed, 0);
    return won / gp;
  };

  const openGap =
    comboWinPct(Object.values(openSim.all_combos.teams), 'Guru + Guru') -
    comboWinPct(Object.values(openSim.all_combos.teams), 'Beginner + Beginner');
  const balGap =
    comboWinPct(balTeams, 'Guru + Guru') - comboWinPct(balTeams, 'Beginner + Beginner');

  assert.ok(
    balGap < openGap,
    `Expected balanced matchmaking gap (${balGap.toFixed(3)}) to be smaller than open random gap (${openGap.toFixed(3)})`
  );
});



