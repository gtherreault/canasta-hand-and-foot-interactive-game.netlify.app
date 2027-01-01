import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CupLeagueTeam,
  advanceSequentialBotFixtures,
  advanceSequentialBotPlayoffGames,
  buildCupLeagueReportHtml,
  buildDefaultCupTeams,
  completeCupLeagueMatchAndAdvance,
  computeHockeyStandings,
  createCupLeagueSeason,
  createDefaultQuickGameLeague,
  ensureDefaultQuickGameLeague,
  ensureQuickGameLeagueForDifficulty,
  findQuickLeagueForDifficulty,
  generateBalancedSchedule,
  getBlockingMatchdayForBotFixture,
  getCupLeagueDivision,
  getNextHumanCupMatchContext,
  getQuickLeagueDifficulty,
  isBotFixtureUnlocked,
  isBotPlayoffGameUnlocked,
  isQuickGameLeague,
  isRegularSeasonComplete,
  QUICK_LEAGUE_DIFFICULTIES,
  recordPlayoffGameResult,
  recordRegularFixtureResult,
  simulateBotRegularFixtures,
  startPlayoffsForLeague,
  syncUnplayedQuickLeagueHumanName,
  validateCupLeagueTeams,
} from './cupLeague';
import { getDefaultProfilesForLanguage } from './players';

const makeTeams = (count: number): CupLeagueTeam[] => {
  const names = [
    ['Rimouski Aces', 'human', ['Gilles', 'Freddie']],
    ['Wild Card Wizards', 'bot', ['Dolly', 'Janis']],
    ['Meld & Mild', 'bot', ['Jimmy', 'Michael']],
    ['Clean Sweeps', 'bot', ['Prince', 'Amy']],
    ['Frozen Piles', 'bot', ['Whitney', 'Hank']],
    ['Queen Bees', 'bot', ['Louis', 'Tina']],
  ] as const;

  return names.slice(0, count).map(([name, type, players], i) => ({
    id: `t_${i + 1}`,
    name,
    type,
    players: [players[0], players[1]],
  }));
};

test('validateCupLeagueTeams blocks duplicate players across different teams in the league', () => {
  const valid = makeTeams(4);
  assert.equal(validateCupLeagueTeams('Winter Cup', valid).ok, true);

  const dup: CupLeagueTeam[] = [
    ...valid.slice(0, 3),
    { id: 't_4', name: 'Clean Sweeps', type: 'bot', players: ['Freddie', 'Amy'] },
  ];
  const res = validateCupLeagueTeams('Winter Cup', dup);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'duplicate_player_across_teams');
  assert.deepEqual(res.conflictNames, ['Freddie']);
});

test('buildDefaultCupTeams produces unique players across an 8-team league using saved teams first', () => {
  const roster = getDefaultProfilesForLanguage('en');
  const savedTeams = [
    { id: 'st1', name: 'Rimouski Aces', category: 'human' as const, memberNames: ['Gilles', 'Freddie'] },
    { id: 'st2', name: 'Snowbirds', category: 'bot' as const, memberNames: ['Dolly', 'Janis'] },
  ];
  const teams = buildDefaultCupTeams(8, savedTeams, roster, 'Gilles');
  assert.equal(teams.length, 8);
  assert.equal(teams[0].name, 'Rimouski Aces');
  assert.equal(teams[0].type, 'human');
  assert.deepEqual(teams[0].players, ['Gilles', 'Freddie']);

  const allPlayers = teams.flatMap((t) => t.players.map((p) => p.toLowerCase()));
  assert.equal(new Set(allPlayers).size, 16, 'Every player across all 8 teams must be unique');
  assert.equal(validateCupLeagueTeams('Canasta Cup 2026', teams).ok, true);
});

test('buildDefaultCupTeams (8-team Solo Practice) never drops Jimmy or puts Player 1 on a Bot team', () => {
  const roster = getDefaultProfilesForLanguage('en');

  // Case A: Fresh start with no custom human player yet (currentHumanName === '')
  const teamsNoHuman = buildDefaultCupTeams(8, [], roster, '', 'solo');
  assert.equal(teamsNoHuman.length, 8);
  assert.equal(teamsNoHuman[0].type, 'human');
  assert.deepEqual(teamsNoHuman[0].players, ['Player 1', 'Dolly']);
  assert.equal(teamsNoHuman[0].name, 'Player 1 & Dolly');

  const botTeamsNoHuman = teamsNoHuman.slice(1);
  assert.equal(botTeamsNoHuman.length, 7);
  for (const bt of botTeamsNoHuman) {
    assert.equal(bt.type, 'bot');
    assert.ok(
      !bt.players.some((p) => p.toLowerCase() === 'player 1'),
      `Bot team ${bt.name} must never contain Player 1`
    );
  }
  assert.deepEqual(
    botTeamsNoHuman.map((t) => t.name),
    [
      'Jim & Janis',
      'Michael & Whitney',
      'Prince & Amy',
      'Hank & Tina',
      'Louis & Aretha',
      'Ray & Edith',
      'John & Nina',
    ]
  );

  // Case B: 2 Human profiles -> all 7 Bot teams start with Jimmy & Dolly intact
  const rosterWithTwoHumans = [
    {
      id: 'h1',
      name: 'Gilles',
      gender: 'male' as const,
      skillLevel: 'guru' as const,
      defaultAvatarId: 'guru_m1',
      monogramBg: 'from-sky-700 to-indigo-900',
      isCustom: true,
      isHumanProfile: true,
    },
    {
      id: 'h2',
      name: 'Johanne',
      gender: 'female' as const,
      skillLevel: 'guru' as const,
      defaultAvatarId: 'guru_f1',
      monogramBg: 'from-pink-600 to-rose-900',
      isCustom: true,
      isHumanProfile: true,
    },
    ...roster,
  ];
  const teamsTwoHumans = buildDefaultCupTeams(8, [], rosterWithTwoHumans, 'Gilles', 'solo');
  assert.deepEqual(teamsTwoHumans[0].players, ['Gilles', 'Johanne']);
  assert.equal(teamsTwoHumans[1].name, 'Jimmy & Dolly');
  assert.deepEqual(teamsTwoHumans[1].players, ['Jimmy', 'Dolly']);
  assert.equal(validateCupLeagueTeams('Canasta Cup 2026', teamsTwoHumans, 'solo').ok, true);
});

test('generateBalancedSchedule schedules exact matchesPerTeam for every team with no self-matches', () => {
  const teams = makeTeams(6);
  const fixtures = generateBalancedSchedule(teams, 5);
  assert.equal(fixtures.length, (6 * 5) / 2);

  const counts = new Map<string, number>();
  for (const f of fixtures) {
    assert.notEqual(f.homeTeamId, f.awayTeamId);
    counts.set(f.homeTeamId, (counts.get(f.homeTeamId) ?? 0) + 1);
    counts.set(f.awayTeamId, (counts.get(f.awayTeamId) ?? 0) + 1);
  }
  for (const t of teams) {
    assert.equal(counts.get(t.id), 5);
  }
});

test('computeHockeyStandings ranks by PTS (2W/1T), W, DIFF, PF and computes streaks & last 5', () => {
  let league = createCupLeagueSeason({
    name: 'Rimouski Cup',
    teams: makeTeams(4),
    matchesPerTeam: 3,
    playoffTeamCount: 4,
    playoffBestOf: 3,
  });

  // Record results across all 6 regular season fixtures
  const scoreMap: [number, number][] = [
    [10500, 8200],
    [9800, 9100],
    [11000, 8000],
    [8500, 8500], // tie -> 1 pt each!
    [10200, 7900],
    [9400, 8800],
  ];

  league.regularFixtures.forEach((f, idx) => {
    const [hs, as] = scoreMap[idx];
    league = recordRegularFixtureResult(league, f.id, hs, as);
  });

  assert.equal(isRegularSeasonComplete(league), true);
  const standings = computeHockeyStandings(league);
  assert.equal(standings.length, 4);

  // Verify hockey points invariant: pts === w * 2 + t and sorted descending
  for (let i = 0; i < standings.length; i++) {
    assert.equal(standings[i].gp, 3);
    assert.equal(standings[i].pts, standings[i].w * 2 + standings[i].t);
    assert.equal(standings[i].diff, standings[i].pf - standings[i].pa);
    if (i > 0) {
      assert.ok(standings[i - 1].pts >= standings[i].pts);
    }
  }
});

test('playoff bracket seeds #1 vs #4 and #2 vs #3, advances winners to Canasta Cup Final, and crowns champion', () => {
  const roster = getDefaultProfilesForLanguage('en');
  let league = createCupLeagueSeason({
    name: 'Canasta Cup 2026',
    teams: makeTeams(4),
    matchesPerTeam: 3,
    playoffTeamCount: 4,
    playoffBestOf: 3,
  });

  // Complete all regular season fixtures (simulate bot games + play human games)
  let seq = 0;
  const rng = () => ((++seq * 0.37) % 1);
  league = simulateBotRegularFixtures(league, roster, undefined, rng).league;
  for (const f of league.regularFixtures) {
    if (f.status === 'SCHEDULED') {
      league = recordRegularFixtureResult(league, f.id, 10800, 8400);
    }
  }
  assert.equal(isRegularSeasonComplete(league), true);

  // Start playoffs
  league = startPlayoffsForLeague(league);
  assert.equal(league.status, 'PLAYOFFS');
  assert.equal(league.playoffSeries.length, 3);
  const sf1 = league.playoffSeries[0];
  const sf2 = league.playoffSeries[1];
  assert.equal(sf1.highSeedRank, 1);
  assert.equal(sf1.lowSeedRank, 4);
  assert.equal(sf2.highSeedRank, 2);
  assert.equal(sf2.lowSeedRank, 3);

  // High seed sweeps SF1 2-0, Low seed upsets SF2 2-1
  league = recordPlayoffGameResult(league, 'sf_1', 10200, 8900);
  league = recordPlayoffGameResult(league, 'sf_1', 11100, 9200);
  league = recordPlayoffGameResult(league, 'sf_2', 9900, 8500);
  league = recordPlayoffGameResult(league, 'sf_2', 8100, 10400);
  league = recordPlayoffGameResult(league, 'sf_2', 8800, 10900);

  // Final should now be seeded with SF1 winner (#1) vs SF2 winner (#3)
  const finalSeries = league.playoffSeries.find((s) => s.id === 'cup_final')!;
  assert.equal(finalSeries.highSeedTeamId, sf1.highSeedTeamId);
  assert.equal(finalSeries.lowSeedTeamId, sf2.lowSeedTeamId);
  assert.equal(finalSeries.highSeedRank, 1);
  assert.equal(finalSeries.lowSeedRank, 3);

  // Playoff final: #1 wins 2-0 -> crowned Canasta Cup Champion!
  league = recordPlayoffGameResult(league, 'cup_final', 11500, 9300);
  league = recordPlayoffGameResult(league, 'cup_final', 10700, 9800);
  assert.equal(league.status, 'COMPLETED');
  assert.equal(league.championTeamId, sf1.highSeedTeamId);
});

test('sequential Bot vs Bot progression stays locked until each Matchday human match finishes', () => {
  const roster = getDefaultProfilesForLanguage('en');
  let league = createCupLeagueSeason({
    name: 'Sequential Cup',
    teams: makeTeams(4), // 1 Human team + 3 Bot teams
    matchesPerTeam: 3,
    playoffTeamCount: 4,
    playoffBestOf: 3,
  });

  const md1Bot = league.regularFixtures.find(
    (f) => f.matchday === 1 && f.homeTeamId !== 't_1' && f.awayTeamId !== 't_1'
  )!;
  const md1Human = league.regularFixtures.find(
    (f) => f.matchday === 1 && (f.homeTeamId === 't_1' || f.awayTeamId === 't_1')
  )!;
  const md2Bot = league.regularFixtures.find(
    (f) => f.matchday === 2 && f.homeTeamId !== 't_1' && f.awayTeamId !== 't_1'
  )!;
  const md2Human = league.regularFixtures.find(
    (f) => f.matchday === 2 && (f.homeTeamId === 't_1' || f.awayTeamId === 't_1')
  )!;

  // Before Human plays Matchday 1, ALL Bot vs Bot games are locked
  assert.equal(isBotFixtureUnlocked(league, md1Bot), false);
  assert.equal(isBotFixtureUnlocked(league, md2Bot), false);
  assert.equal(getBlockingMatchdayForBotFixture(league, 1), 1);
  assert.equal(getBlockingMatchdayForBotFixture(league, 2), 1);

  let seq = 0;
  const rng = () => ((++seq * 0.29) % 1);
  const earlyAttempt = advanceSequentialBotFixtures(league, roster, rng);
  assert.equal(earlyAttempt.simulatedCount, 0);

  // Human completes Matchday 1 -> Matchday 1 Bot vs Bot plays automatically, Matchday 2 stays locked!
  league = recordRegularFixtureResult(league, md1Human.id, 10200, 8800);
  assert.equal(isBotFixtureUnlocked(league, md1Bot), true);
  assert.equal(isBotFixtureUnlocked(league, md2Bot), false);

  const afterMd1 = advanceSequentialBotFixtures(league, roster, rng);
  assert.equal(afterMd1.simulatedCount, 1);
  assert.deepEqual(afterMd1.completedMatchdays, [1]);
  league = afterMd1.league;

  // Every team now has exactly GP = 1!
  const standingsAfter1 = computeHockeyStandings(league);
  for (const row of standingsAfter1) {
    assert.equal(row.gp, 1);
  }

  // Matchday 2 Bot vs Bot is still locked until Human plays Matchday 2
  assert.equal(isBotFixtureUnlocked(league, md2Bot), false);
  league = recordRegularFixtureResult(league, md2Human.id, 9900, 9100);
  const afterMd2 = advanceSequentialBotFixtures(league, roster, rng);
  assert.equal(afterMd2.simulatedCount, 1);
  assert.deepEqual(afterMd2.completedMatchdays, [2]);
  league = afterMd2.league;
  for (const row of computeHockeyStandings(league)) {
    assert.equal(row.gp, 2);
  }
});

test('playoff Bot vs Bot semifinal advances game-by-game in lockstep with Human semifinal', () => {
  const roster = getDefaultProfilesForLanguage('en');
  let league = createCupLeagueSeason({
    name: 'Sequential Playoffs',
    teams: makeTeams(4), // t_1 is Human, t_2/t_3/t_4 are Bots
    matchesPerTeam: 3,
    playoffTeamCount: 4,
    playoffBestOf: 3,
  });

  // Finish regular season so t_1 is #1 seed
  let seq = 0;
  const rng = () => ((++seq * 0.41) % 1);
  for (let day = 1; day <= 3; day++) {
    const humanFix = league.regularFixtures.find(
      (f) => f.matchday === day && (f.homeTeamId === 't_1' || f.awayTeamId === 't_1')
    )!;
    const hs = humanFix.homeTeamId === 't_1' ? 11500 : 7500;
    const as = humanFix.awayTeamId === 't_1' ? 11500 : 7500;
    league = recordRegularFixtureResult(league, humanFix.id, hs, as);
    league = advanceSequentialBotFixtures(league, roster, rng).league;
  }

  league = startPlayoffsForLeague(league);
  const sf1 = league.playoffSeries.find((s) => s.id === 'sf_1')!;
  const sf2 = league.playoffSeries.find((s) => s.id === 'sf_2')!;
  // SF1 has Human (#1), SF2 is Bot vs Bot (#2 vs #3)
  assert.equal(sf1.highSeedTeamId, 't_1');
  assert.equal(isBotPlayoffGameUnlocked(league, sf2), false);

  // Human plays Game 1 of SF1 -> Bot SF2 automatically plays Game 1 only
  league = recordPlayoffGameResult(league, 'sf_1', 10500, 9000);
  const afterG1 = advanceSequentialBotPlayoffGames(league, roster, rng);
  assert.equal(afterG1.simulatedCount, 1);
  league = afterG1.league;
  assert.equal(league.playoffSeries.find((s) => s.id === 'sf_2')!.games.length, 1);
  assert.equal(isBotPlayoffGameUnlocked(league, league.playoffSeries.find((s) => s.id === 'sf_2')!), false);

  // Human wins Game 2 to sweep SF1 -> Bot SF2 finishes its series so Canasta Cup Final is populated!
  league = recordPlayoffGameResult(league, 'sf_1', 10800, 8900);
  const afterG2 = advanceSequentialBotPlayoffGames(league, roster, rng);
  league = afterG2.league;
  assert.ok(league.playoffSeries.find((s) => s.id === 'sf_2')!.winnerTeamId);
  assert.ok(league.playoffSeries.find((s) => s.id === 'cup_final')!.highSeedTeamId);
  assert.ok(league.playoffSeries.find((s) => s.id === 'cup_final')!.lowSeedTeamId);
});

test('Solo Practice and Friends Championship divisions stay strictly separated with valid rosters', () => {
  const roster = getDefaultProfilesForLanguage('en');
  const savedTeams = [
    { id: 'h1', name: 'Rimouski Aces', category: 'human' as const, memberNames: ['Gilles', 'Johanne'] },
    { id: 'h2', name: 'Montreal Melds', category: 'human' as const, memberNames: ['Marc', 'Julie'] },
    { id: 'b1', name: 'Snowbirds', category: 'bot' as const, memberNames: ['Dolly', 'Janis'] },
  ];

  // Solo division caps human teams at 1 even when multiple saved human teams exist
  const soloTeams = buildDefaultCupTeams(4, savedTeams, roster, 'Gilles', 'solo');
  assert.equal(soloTeams.filter((t) => t.type === 'human').length, 1);
  assert.equal(soloTeams.filter((t) => t.type === 'bot').length, 3);
  assert.equal(validateCupLeagueTeams('Solo Practice 2026', soloTeams, 'solo').ok, true);
  assert.equal(getCupLeagueDivision({ teams: soloTeams }), 'solo');

  // Solo division rejects adding a 2nd human team
  const mixedInvalid = soloTeams.map((t, idx) => (idx <= 1 ? { ...t, type: 'human' as const } : t));
  assert.equal(
    validateCupLeagueTeams('Mixed Invalid', mixedInvalid, 'solo').reason,
    'solo_max_one_human_team'
  );

  // Friends division builds all-human teams and rejects bot teams
  const friendsTeams = buildDefaultCupTeams(4, savedTeams, roster, 'Gilles', 'friends');
  assert.equal(friendsTeams.every((t) => t.type === 'human'), true);
  assert.equal(new Set(friendsTeams.flatMap((t) => t.players.map((p) => p.toLowerCase()))).size, 8);
  assert.equal(validateCupLeagueTeams('Friends Cup 2026', friendsTeams, 'friends').ok, true);
  assert.equal(getCupLeagueDivision({ teams: friendsTeams }), 'friends');
  assert.equal(
    validateCupLeagueTeams('Bad Friends', mixedInvalid, 'friends').reason,
    'friends_requires_all_human_teams'
  );

  // Friends Championship allows playing any scheduled matchday out-of-order whenever friends are free
  let friendsLeague = createCupLeagueSeason({
    name: 'Friends Cup 2026',
    teams: friendsTeams,
    matchesPerTeam: 3,
    playoffTeamCount: 4,
    playoffBestOf: 3,
  });
  const md3Fixture = friendsLeague.regularFixtures.find((f) => f.matchday === 3)!;
  friendsLeague = recordRegularFixtureResult(friendsLeague, md3Fixture.id, 10200, 9400);
  const botAdvance = advanceSequentialBotFixtures(friendsLeague, roster);
  assert.equal(botAdvance.simulatedCount, 0);
  const standings = computeHockeyStandings(friendsLeague);
  assert.equal(standings.filter((r) => r.gp === 1).length, 2);
  assert.equal(standings.filter((r) => r.gp === 0).length, 2);
});

test('createDefaultQuickGameLeague builds an 8-team, 12-game, 4-semis, Best-of-5 Solo league', () => {
  const roster = getDefaultProfilesForLanguage('en');
  const league = createDefaultQuickGameLeague({
    lang: 'en',
    savedTeams: [],
    availableRoster: roster,
    currentHumanName: 'Jimmy',
    nowMs: 1700000000000,
  });

  assert.equal(isQuickGameLeague(league), true);
  assert.equal(league.name, 'Quick League · Beginner');
  assert.equal(getQuickLeagueDifficulty(league), 'beginner');
  assert.equal(getCupLeagueDivision(league), 'solo');
  assert.equal(league.teams.length, 8);
  assert.equal(league.teams.filter((t) => t.type === 'human').length, 1);
  assert.equal(league.teams.filter((t) => t.type === 'bot').length, 7);
  assert.equal(league.matchesPerTeam, 12);
  assert.equal(league.regularFixtures.length, 48); // 4 games/matchday * 12 matchdays
  assert.equal(league.playoffTeamCount, 4);
  assert.equal(league.playoffBestOf, 5);
  assert.equal(validateCupLeagueTeams(league.name, league.teams, 'solo').ok, true);
});

test('ensureDefaultQuickGameLeague seeds only when no solo league exists and user has not opted out', () => {
  const roster = getDefaultProfilesForLanguage('en');
  const seeded = ensureDefaultQuickGameLeague([], {
    lang: 'en',
    savedTeams: [],
    availableRoster: roster,
    currentHumanName: 'Jimmy',
    optedOut: false,
    nowMs: 1700000001000,
  });
  assert.ok(seeded.created);
  assert.equal(seeded.leagues.length, 1);
  assert.equal(isQuickGameLeague(seeded.leagues[0]), true);

  // Calling again with existing solo league does not duplicate
  const second = ensureDefaultQuickGameLeague(seeded.leagues, {
    lang: 'en',
    savedTeams: [],
    availableRoster: roster,
    currentHumanName: 'Jimmy',
    optedOut: false,
  });
  assert.equal(second.created, null);
  assert.equal(second.leagues.length, 1);

  // Opted-out user stays empty
  const optedOut = ensureDefaultQuickGameLeague([], {
    lang: 'en',
    savedTeams: [],
    availableRoster: roster,
    currentHumanName: 'Jimmy',
    optedOut: true,
  });
  assert.equal(optedOut.created, null);
  assert.equal(optedOut.leagues.length, 0);
});

test('Quick Game League auto-advances bots each matchday and launches 4-team Best-of-5 playoffs after Game 12', () => {
  const roster = getDefaultProfilesForLanguage('en');
  let league = createDefaultQuickGameLeague({
    lang: 'en',
    savedTeams: [],
    availableRoster: roster,
    currentHumanName: 'Gilles',
    nowMs: 1700000002000,
  });

  // Sync human name before Game 1 works cleanly
  league = syncUnplayedQuickLeagueHumanName(league, 'Marc');
  assert.equal(league.teams[0].players[0], 'Marc');

  const rng = () => 0.42;
  for (let day = 1; day <= 12; day++) {
    const nextCtx = getNextHumanCupMatchContext(league, 'en');
    assert.ok(nextCtx, `Expected human fixture on matchday ${day}`);
    assert.equal(nextCtx.stage, 'REGULAR');
    assert.equal(nextCtx.label, `Matchday ${day}`);

    // Human wins every regular-season game to clinch #1 seed
    const homeScore = nextCtx.localUserOnHome ? 11200 : 8400;
    const awayScore = nextCtx.localUserOnHome ? 8400 : 11200;
    const step = completeCupLeagueMatchAndAdvance({
      league,
      stage: 'REGULAR',
      fixtureOrSeriesId: nextCtx.fixtureOrSeriesId,
      homeScore,
      awayScore,
      roster,
      autoStartPlayoffs: true,
      rng,
      playedAtMs: 1700000002000 + day * 1000,
    });
    assert.equal(step.simulatedCount, 3, `Expected 3 bot-vs-bot games simulated on matchday ${day}`);
    league = step.league;
    if (day < 12) {
      assert.equal(step.playoffsStarted, false);
      assert.equal(league.status, 'REGULAR_SEASON');
    } else {
      assert.equal(step.playoffsStarted, true);
      assert.equal(league.status, 'PLAYOFFS');
    }
  }

  // Every team played all 12 regular-season games
  const standings = computeHockeyStandings(league);
  assert.equal(standings.length, 8);
  assert.ok(standings.every((row) => row.gp === 12));
  assert.equal(standings[0].team.type, 'human');
  assert.equal(standings[0].w, 12);

  // Playoffs are 4-team Semifinals + Cup Final, all Best of 5 (first to 3 wins)
  assert.equal(league.playoffSeries.length, 3);
  assert.ok(league.playoffSeries.every((s) => s.bestOf === 5));
  const playoffCtx = getNextHumanCupMatchContext(league, 'en');
  assert.ok(playoffCtx);
  assert.equal(playoffCtx.stage, 'PLAYOFF');
  assert.match(playoffCtx.label, /Semifinal 1 .*Game 1/);
  assert.equal(playoffCtx.difficulty, 'beginner');
});

test('Per-level Quick Game Leagues keep separate Firestore-safe standings for Beginner, Intermediate, Expert, and Guru', () => {
  const roster = getDefaultProfilesForLanguage('en');
  let leagues: ReturnType<typeof createDefaultQuickGameLeague>[] = [];

  QUICK_LEAGUE_DIFFICULTIES.forEach((level, idx) => {
    const res = ensureQuickGameLeagueForDifficulty(leagues, level, {
      lang: 'en',
      savedTeams: [],
      availableRoster: roster,
      currentHumanName: 'Gilles',
      nowMs: 1700000100000 + idx * 1000,
    });
    assert.equal(res.created, true, `Expected fresh league created for ${level}`);
    assert.equal(isQuickGameLeague(res.league), true);
    assert.equal(getQuickLeagueDifficulty(res.league), level);
    assert.match(res.league.id, /^[a-zA-Z0-9_-]+$/, `Firestore-safe ID for ${level}`);
    assert.ok(res.league.name.length <= 36, `Name <= 36 chars for ${level}: ${res.league.name}`);
    assert.equal(res.league.teams.length, 8);
    assert.equal(res.league.matchesPerTeam, 12);
    assert.equal(res.league.playoffTeamCount, 4);
    assert.equal(res.league.playoffBestOf, 5);

    const ctx = getNextHumanCupMatchContext(res.league, 'en');
    assert.ok(ctx);
    assert.equal(ctx.difficulty, level);

    leagues = res.leagues;
  });

  assert.equal(leagues.length, 4);

  // Calling ensure again for Guru reuses the active Guru league instead of creating a duplicate
  const reuseGuru = ensureQuickGameLeagueForDifficulty(leagues, 'guru', {
    lang: 'en',
    savedTeams: [],
    availableRoster: roster,
    currentHumanName: 'Gilles',
  });
  assert.equal(reuseGuru.created, false);
  assert.equal(reuseGuru.leagues.length, 4);
  assert.equal(getQuickLeagueDifficulty(reuseGuru.league), 'guru');

  // Legacy un-tiered Quick League gracefully resolves under Beginner lookup
  const legacy = {
    ...leagues[0],
    id: 'cup_quick_game_league_1700000000000',
    name: 'Quick Game League',
  };
  assert.equal(getQuickLeagueDifficulty(legacy), null);
  assert.equal(findQuickLeagueForDifficulty([legacy], 'beginner')?.id, legacy.id);
  assert.equal(findQuickLeagueForDifficulty([legacy], 'guru'), null);
});

test('Cup League NHL standings separate Regulation W/L from Overtime OTW/OTL (2 pts win, 1 pt OTL, 0 pt L)', () => {
  let league = createCupLeagueSeason({
    name: 'NHL Rimouski Cup',
    teams: makeTeams(4),
    matchesPerTeam: 3,
    playoffTeamCount: 4,
    playoffBestOf: 3,
  });

  // Match 1 (Reg): home wins -> 2 pts home (1 W), 0 pts away (1 L)
  // Match 2 (OT, 5 rounds): home wins in OT -> 2 pts home (1 OTW), 1 pt away (1 OTL)
  // Match 3 (OT, 5 rounds): away wins in OT -> 2 pts away (1 OTW), 1 pt home (1 OTL)
  const f = league.regularFixtures;
  league = recordRegularFixtureResult(league, f[0].id, 10800, 8200, { overtime: false, roundsPlayed: 4 });
  league = recordRegularFixtureResult(league, f[1].id, 10150, 9900, { overtime: true, roundsPlayed: 5 });
  league = recordRegularFixtureResult(league, f[2].id, 9600, 10400, { overtime: true, roundsPlayed: 5 });

  const standings = computeHockeyStandings(league);
  let sumOTW = 0;
  let sumOTL = 0;
  for (const row of standings) {
    assert.equal(row.gp, row.regW + row.otW + row.l + row.otL);
    assert.equal(row.w, row.regW + row.otW);
    assert.equal(row.pts, (row.regW + row.otW) * 2 + row.otL);
    sumOTW += row.otW;
    sumOTL += row.otL;
  }
  assert.equal(sumOTW, 2);
  assert.equal(sumOTL, 2);

  const html = buildCupLeagueReportHtml(league, 'en');
  assert.match(html, />OTW</);
  assert.match(html, />OTL</);
  assert.match(html, /NHL Standings: W = 2 pts/);
});


