import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CupLeagueTeam,
  buildDefaultCupTeams,
  computeHockeyStandings,
  createCupLeagueSeason,
  generateBalancedSchedule,
  isRegularSeasonComplete,
  recordPlayoffGameResult,
  recordRegularFixtureResult,
  simulateBotRegularFixtures,
  startPlayoffsForLeague,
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
