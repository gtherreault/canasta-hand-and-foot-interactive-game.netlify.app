import { BotSkillLevel, Language } from '../types/canasta';
import { PlayerRosterEntry } from './players';
import {
  BUILTIN_BOT_TEAM_PRESETS,
  SavedTeamName,
  sanitizeFirestoreSafeId,
} from './savedTeams';

export type CupTeamType = 'human' | 'bot';
export type CupPlayoffSeriesBestOf = 1 | 3 | 5;
export type CupSeasonStatus = 'REGULAR_SEASON' | 'PLAYOFFS' | 'COMPLETED';

export interface CupLeagueTeam {
  id: string;
  name: string;
  type: CupTeamType;
  players: [string, string];
}

export interface CupRegularFixture {
  id: string;
  matchday: number;
  homeTeamId: string;
  awayTeamId: string;
  status: 'SCHEDULED' | 'COMPLETED';
  homeScore?: number;
  awayScore?: number;
  winnerTeamId?: string | 'tie';
  playedAtMs?: number;
  simulated?: boolean;
}

export interface CupPlayoffGame {
  gameNumber: number;
  homeScore: number;
  awayScore: number;
  winnerTeamId: string;
  playedAtMs: number;
  simulated?: boolean;
}

export interface CupPlayoffSeries {
  id: string;
  round: 'SEMIFINAL' | 'FINAL';
  label: string;
  highSeedTeamId: string | null;
  lowSeedTeamId: string | null;
  highSeedRank: number | null;
  lowSeedRank: number | null;
  highSeedWins: number;
  lowSeedWins: number;
  bestOf: CupPlayoffSeriesBestOf;
  winnerTeamId: string | null;
  games: CupPlayoffGame[];
}

export interface CupLeagueSeason {
  id: string;
  name: string;
  status: CupSeasonStatus;
  createdAtMs: number;
  updatedAtMs: number;
  matchesPerTeam: number;
  playoffTeamCount: 2 | 4;
  playoffBestOf: CupPlayoffSeriesBestOf;
  teams: CupLeagueTeam[];
  regularFixtures: CupRegularFixture[];
  playoffSeries: CupPlayoffSeries[];
  championTeamId: string | null;
}

export interface CupStandingRow {
  rank: number;
  team: CupLeagueTeam;
  gp: number;
  w: number;
  l: number;
  t: number;
  pts: number;
  pf: number;
  pa: number;
  diff: number;
  streak: string;
  last5: string;
  inPlayoffSpot: boolean;
}

export interface ActiveCupMatchContext {
  leagueId: string;
  leagueName: string;
  stage: 'REGULAR' | 'PLAYOFF';
  fixtureOrSeriesId: string;
  homeTeamId: string;
  awayTeamId: string;
  homeTeamName: string;
  awayTeamName: string;
  homeTeamType: CupTeamType;
  awayTeamType: CupTeamType;
  homePlayers: [string, string];
  awayPlayers: [string, string];
  label: string;
  /** True when local user plays on homeTeam, false when playing on awayTeam */
  localUserOnHome: boolean;
}

export const STORAGE_CUP_LEAGUES_KEY = 'canasta_cup_leagues_v1';
export const MAX_CUP_LEAGUE_TEAMS = 8;
export const MAX_CUP_MATCHES_PER_TEAM = 20;
export const MAX_CUP_LEAGUES_STORED = 24;

export interface CupLeagueValidationResult {
  ok: boolean;
  reason?:
    | 'empty_league_name'
    | 'invalid_team_count'
    | 'empty_team_name'
    | 'duplicate_team_name'
    | 'incomplete_roster'
    | 'duplicate_player_across_teams';
  conflictNames?: string[];
}

export function validateCupLeagueTeams(
  leagueName: string,
  teams: readonly CupLeagueTeam[]
): CupLeagueValidationResult {
  if (!leagueName.trim()) {
    return { ok: false, reason: 'empty_league_name' };
  }
  if (teams.length < 2 || teams.length > MAX_CUP_LEAGUE_TEAMS || teams.length % 2 !== 0) {
    return { ok: false, reason: 'invalid_team_count' };
  }

  const teamNamesSeen = new Set<string>();
  const playerTeamMap = new Map<string, string>();
  const duplicatePlayers = new Set<string>();

  for (const team of teams) {
    const cleanTeam = team.name.trim();
    if (!cleanTeam) {
      return { ok: false, reason: 'empty_team_name' };
    }
    const teamNorm = cleanTeam.toLowerCase();
    if (teamNamesSeen.has(teamNorm)) {
      return { ok: false, reason: 'duplicate_team_name', conflictNames: [cleanTeam] };
    }
    teamNamesSeen.add(teamNorm);

    const p1 = team.players[0]?.trim() ?? '';
    const p2 = team.players[1]?.trim() ?? '';
    if (!p1 || !p2) {
      return { ok: false, reason: 'incomplete_roster', conflictNames: [cleanTeam] };
    }

    for (const pName of [p1, p2]) {
      const pNorm = pName.toLowerCase();
      if (playerTeamMap.has(pNorm)) {
        duplicatePlayers.add(pName);
      } else {
        playerTeamMap.set(pNorm, cleanTeam);
      }
    }
  }

  if (duplicatePlayers.size > 0) {
    return {
      ok: false,
      reason: 'duplicate_player_across_teams',
      conflictNames: Array.from(duplicatePlayers),
    };
  }

  return { ok: true };
}

/**
 * Generates default teams for a new Canasta Cup League using the user's saved teams first
 * and filling remaining slots from built-in team presets & available roster players
 * with zero duplicate players across the league.
 */
export function buildDefaultCupTeams(
  teamCount: 2 | 4 | 6 | 8,
  savedTeams: readonly SavedTeamName[],
  availableRoster: readonly PlayerRosterEntry[],
  currentHumanName?: string
): CupLeagueTeam[] {
  const usedPlayers = new Set<string>();
  const usedTeamNames = new Set<string>();
  const teams: CupLeagueTeam[] = [];

  const rosterNames = availableRoster.map((r) => r.name.trim()).filter(Boolean);
  const humanNames = availableRoster
    .filter((r) => r.isHumanProfile)
    .map((r) => r.name.trim())
    .filter(Boolean);

  const pickUnusedPlayer = (preferred?: string): string => {
    if (preferred && preferred.trim() && !usedPlayers.has(preferred.trim().toLowerCase())) {
      const canonical =
        rosterNames.find((n) => n.toLowerCase() === preferred.trim().toLowerCase()) ??
        preferred.trim();
      usedPlayers.add(canonical.toLowerCase());
      return canonical;
    }
    for (const name of rosterNames) {
      if (!usedPlayers.has(name.toLowerCase())) {
        usedPlayers.add(name.toLowerCase());
        return name;
      }
    }
    let idx = 1;
    while (usedPlayers.has(`player ${idx}`)) idx++;
    const fallback = `Player ${idx}`;
    usedPlayers.add(fallback.toLowerCase());
    return fallback;
  };

  // Prioritize saved human teams first, then saved bot teams
  const orderedSaved = [
    ...savedTeams.filter((t) => t.category === 'human'),
    ...savedTeams.filter((t) => t.category === 'bot'),
  ];

  for (const st of orderedSaved) {
    if (teams.length >= teamCount) break;
    const cleanName = st.name.trim().slice(0, 24);
    if (!cleanName || usedTeamNames.has(cleanName.toLowerCase())) continue;
    usedTeamNames.add(cleanName.toLowerCase());
    const p1 = pickUnusedPlayer(st.memberNames[0] ?? (teams.length === 0 ? currentHumanName : undefined));
    const p2 = pickUnusedPlayer(st.memberNames[1]);
    teams.push({
      id: sanitizeFirestoreSafeId(`t_${teams.length + 1}_${cleanName.toLowerCase()}`, 'team'),
      name: cleanName,
      type: st.category === 'human' ? 'human' : 'bot',
      players: [p1, p2],
    });
  }

  // Ensure at least 1 Human team if none came from saved teams
  if (teams.length === 0) {
    const primaryHuman = currentHumanName?.trim() || humanNames[0] || pickUnusedPlayer();
    const p1 = pickUnusedPlayer(primaryHuman);
    const p2 = pickUnusedPlayer(humanNames.find((n) => n.toLowerCase() !== p1.toLowerCase()));
    const name = `${p1} & ${p2}`.slice(0, 24);
    usedTeamNames.add(name.toLowerCase());
    teams.push({
      id: 't_1_human',
      name,
      type: 'human',
      players: [p1, p2],
    });
  }

  // Fill remaining slots with Bot teams from built-in presets
  let presetIdx = 0;
  while (teams.length < teamCount) {
    let teamName = `Bot Club ${teams.length + 1}`;
    while (presetIdx < BUILTIN_BOT_TEAM_PRESETS.length) {
      const candidate = BUILTIN_BOT_TEAM_PRESETS[presetIdx++];
      if (!usedTeamNames.has(candidate.toLowerCase())) {
        teamName = candidate.slice(0, 24);
        break;
      }
    }
    usedTeamNames.add(teamName.toLowerCase());
    const p1 = pickUnusedPlayer();
    const p2 = pickUnusedPlayer();
    teams.push({
      id: sanitizeFirestoreSafeId(`t_${teams.length + 1}_${teamName.toLowerCase()}`, 'team'),
      name: teamName,
      type: 'bot',
      players: [p1, p2],
    });
  }

  return teams;
}

/**
 * Generates a balanced circle-method round-robin schedule so every team plays
 * exactly `matchesPerTeam` regular-season matches with balanced home/away rotation.
 */
export function generateBalancedSchedule(
  teams: readonly CupLeagueTeam[],
  matchesPerTeam: number
): CupRegularFixture[] {
  const n = teams.length;
  if (n < 2 || n % 2 !== 0) return [];
  const safeMatches = Math.max(1, Math.min(MAX_CUP_MATCHES_PER_TEAM, Math.round(matchesPerTeam)));

  const teamIds = teams.map((t) => t.id);
  const fixtures: CupRegularFixture[] = [];

  // Build one full single round-robin (n - 1 matchdays) via circle method
  const baseRounds: { home: string; away: string }[][] = [];
  const rotating = teamIds.slice(1);

  for (let roundIdx = 0; roundIdx < n - 1; roundIdx++) {
    const order = [teamIds[0], ...rotating];
    const pairs: { home: string; away: string }[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = order[i];
      const b = order[n - 1 - i];
      const flip = (roundIdx + i) % 2 === 1;
      pairs.push(flip ? { home: b, away: a } : { home: a, away: b });
    }
    baseRounds.push(pairs);
    // Rotate clockwise
    const last = rotating.pop();
    if (last !== undefined) rotating.unshift(last);
  }

  let matchCounter = 1;
  for (let day = 0; day < safeMatches; day++) {
    const cycle = Math.floor(day / baseRounds.length);
    const roundPairs = baseRounds[day % baseRounds.length];
    const swapHomeAway = cycle % 2 === 1;
    for (const pair of roundPairs) {
      fixtures.push({
        id: `fix_${day + 1}_${matchCounter++}`,
        matchday: day + 1,
        homeTeamId: swapHomeAway ? pair.away : pair.home,
        awayTeamId: swapHomeAway ? pair.home : pair.away,
        status: 'SCHEDULED',
      });
    }
  }

  return fixtures;
}

export function createCupLeagueSeason(params: {
  name: string;
  teams: CupLeagueTeam[];
  matchesPerTeam: number;
  playoffTeamCount: 2 | 4;
  playoffBestOf: CupPlayoffSeriesBestOf;
  nowMs?: number;
}): CupLeagueSeason {
  const now = params.nowMs ?? Date.now();
  const cleanName = params.name.trim().slice(0, 36) || 'Canasta Cup Season';
  const safeTeams = params.teams.map((t, idx) => ({
    id: sanitizeFirestoreSafeId(t.id || `team_${idx + 1}`, `team_${idx + 1}`),
    name: t.name.trim().slice(0, 24),
    type: t.type === 'human' ? ('human' as const) : ('bot' as const),
    players: [t.players[0].trim().slice(0, 18), t.players[1].trim().slice(0, 18)] as [
      string,
      string,
    ],
  }));
  const playoffCount: 2 | 4 = safeTeams.length >= 4 && params.playoffTeamCount === 4 ? 4 : 2;
  const slug =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 28) || 'cup';

  return {
    id: sanitizeFirestoreSafeId(`cup_${slug}_${now}`, 'cup'),
    name: cleanName,
    status: 'REGULAR_SEASON',
    createdAtMs: now,
    updatedAtMs: now,
    matchesPerTeam: Math.max(1, Math.min(MAX_CUP_MATCHES_PER_TEAM, Math.round(params.matchesPerTeam))),
    playoffTeamCount: playoffCount,
    playoffBestOf: params.playoffBestOf,
    teams: safeTeams,
    regularFixtures: generateBalancedSchedule(safeTeams, params.matchesPerTeam),
    playoffSeries: [],
    championTeamId: null,
  };
}

/**
 * Computes NHL / Hockey-style league standings:
 * Points = W * 2 + T (Losses = 0).
 * Tiebreakers: PTS -> W -> DIFF (PF - PA) -> PF -> Team Name.
 */
export function computeHockeyStandings(league: CupLeagueSeason): CupStandingRow[] {
  const acc = new Map<
    string,
    {
      team: CupLeagueTeam;
      gp: number;
      w: number;
      l: number;
      t: number;
      pf: number;
      pa: number;
      results: ('W' | 'L' | 'T')[];
    }
  >();

  for (const team of league.teams) {
    acc.set(team.id, {
      team,
      gp: 0,
      w: 0,
      l: 0,
      t: 0,
      pf: 0,
      pa: 0,
      results: [],
    });
  }

  const completed = league.regularFixtures
    .filter((f) => f.status === 'COMPLETED' && typeof f.homeScore === 'number' && typeof f.awayScore === 'number')
    .slice()
    .sort((a, b) => (a.playedAtMs ?? 0) - (b.playedAtMs ?? 0) || a.matchday - b.matchday);

  for (const f of completed) {
    const home = acc.get(f.homeTeamId);
    const away = acc.get(f.awayTeamId);
    if (!home || !away) continue;
    const hs = Math.round(f.homeScore ?? 0);
    const as = Math.round(f.awayScore ?? 0);

    home.gp += 1;
    away.gp += 1;
    home.pf += hs;
    home.pa += as;
    away.pf += as;
    away.pa += hs;

    if (hs > as) {
      home.w += 1;
      away.l += 1;
      home.results.push('W');
      away.results.push('L');
    } else if (as > hs) {
      away.w += 1;
      home.l += 1;
      away.results.push('W');
      home.results.push('L');
    } else {
      home.t += 1;
      away.t += 1;
      home.results.push('T');
      away.results.push('T');
    }
  }

  const computeStreak = (results: ('W' | 'L' | 'T')[]): string => {
    if (results.length === 0) return '—';
    const last = results[results.length - 1];
    let count = 0;
    for (let i = results.length - 1; i >= 0; i--) {
      if (results[i] === last) count += 1;
      else break;
    }
    return `${last}${count}`;
  };

  const computeLast5 = (results: ('W' | 'L' | 'T')[]): string => {
    if (results.length === 0) return '0-0-0';
    const slice = results.slice(-5);
    const w = slice.filter((r) => r === 'W').length;
    const l = slice.filter((r) => r === 'L').length;
    const t = slice.filter((r) => r === 'T').length;
    return `${w}-${l}-${t}`;
  };

  const rows: CupStandingRow[] = Array.from(acc.values()).map((entry) => ({
    rank: 1,
    team: entry.team,
    gp: entry.gp,
    w: entry.w,
    l: entry.l,
    t: entry.t,
    pts: entry.w * 2 + entry.t,
    pf: entry.pf,
    pa: entry.pa,
    diff: entry.pf - entry.pa,
    streak: computeStreak(entry.results),
    last5: computeLast5(entry.results),
    inPlayoffSpot: false,
  }));

  rows.sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    if (b.w !== a.w) return b.w - a.w;
    if (b.diff !== a.diff) return b.diff - a.diff;
    if (b.pf !== a.pf) return b.pf - a.pf;
    return a.team.name.localeCompare(b.team.name);
  });

  const cutoff = Math.min(league.playoffTeamCount, rows.length);
  return rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
    inPlayoffSpot: idx < cutoff,
  }));
}

export function isRegularSeasonComplete(league: CupLeagueSeason): boolean {
  return (
    league.regularFixtures.length > 0 &&
    league.regularFixtures.every((f) => f.status === 'COMPLETED')
  );
}

export function recordRegularFixtureResult(
  league: CupLeagueSeason,
  fixtureId: string,
  homeScore: number,
  awayScore: number,
  options?: { simulated?: boolean; playedAtMs?: number }
): CupLeagueSeason {
  const hs = Math.round(homeScore);
  const as = Math.round(awayScore);
  const now = options?.playedAtMs ?? Date.now();

  const nextFixtures = league.regularFixtures.map((f): CupRegularFixture => {
    if (f.id !== fixtureId) return f;
    const winnerTeamId: string | 'tie' =
      hs > as ? f.homeTeamId : as > hs ? f.awayTeamId : 'tie';
    return {
      ...f,
      status: 'COMPLETED',
      homeScore: hs,
      awayScore: as,
      winnerTeamId,
      playedAtMs: now,
      simulated: Boolean(options?.simulated),
    };
  });

  return {
    ...league,
    updatedAtMs: now,
    regularFixtures: nextFixtures,
  };
}

export function startPlayoffsForLeague(
  league: CupLeagueSeason,
  nowMs: number = Date.now()
): CupLeagueSeason {
  if (league.status !== 'REGULAR_SEASON') return league;
  const standings = computeHockeyStandings(league);
  if (standings.length < 2) return league;

  const useFour = league.playoffTeamCount === 4 && standings.length >= 4;
  const series: CupPlayoffSeries[] = useFour
    ? [
        {
          id: 'sf_1',
          round: 'SEMIFINAL',
          label: 'Semifinal 1 (#1 vs #4)',
          highSeedTeamId: standings[0].team.id,
          lowSeedTeamId: standings[3].team.id,
          highSeedRank: 1,
          lowSeedRank: 4,
          highSeedWins: 0,
          lowSeedWins: 0,
          bestOf: league.playoffBestOf,
          winnerTeamId: null,
          games: [],
        },
        {
          id: 'sf_2',
          round: 'SEMIFINAL',
          label: 'Semifinal 2 (#2 vs #3)',
          highSeedTeamId: standings[1].team.id,
          lowSeedTeamId: standings[2].team.id,
          highSeedRank: 2,
          lowSeedRank: 3,
          highSeedWins: 0,
          lowSeedWins: 0,
          bestOf: league.playoffBestOf,
          winnerTeamId: null,
          games: [],
        },
        {
          id: 'cup_final',
          round: 'FINAL',
          label: 'Canasta Cup Final',
          highSeedTeamId: null,
          lowSeedTeamId: null,
          highSeedRank: null,
          lowSeedRank: null,
          highSeedWins: 0,
          lowSeedWins: 0,
          bestOf: league.playoffBestOf,
          winnerTeamId: null,
          games: [],
        },
      ]
    : [
        {
          id: 'cup_final',
          round: 'FINAL',
          label: 'Canasta Cup Final (#1 vs #2)',
          highSeedTeamId: standings[0].team.id,
          lowSeedTeamId: standings[1].team.id,
          highSeedRank: 1,
          lowSeedRank: 2,
          highSeedWins: 0,
          lowSeedWins: 0,
          bestOf: league.playoffBestOf,
          winnerTeamId: null,
          games: [],
        },
      ];

  return {
    ...league,
    status: 'PLAYOFFS',
    updatedAtMs: nowMs,
    playoffSeries: series,
  };
}

export function recordPlayoffGameResult(
  league: CupLeagueSeason,
  seriesId: string,
  highSeedScore: number,
  lowSeedScore: number,
  options?: { simulated?: boolean; playedAtMs?: number }
): CupLeagueSeason {
  if (league.status !== 'PLAYOFFS') return league;
  const now = options?.playedAtMs ?? Date.now();
  const target = league.playoffSeries.find((s) => s.id === seriesId);
  if (!target || !target.highSeedTeamId || !target.lowSeedTeamId || target.winnerTeamId) {
    return league;
  }

  let hs = Math.round(highSeedScore);
  const ls = Math.round(lowSeedScore);
  // Playoff games cannot end in a tie — higher seed edge (+50 OT tiebreaker) if equal
  if (hs === ls) {
    hs += 50;
  }
  const winnerTeamId = hs > ls ? target.highSeedTeamId : target.lowSeedTeamId;
  const winsNeeded = Math.ceil(target.bestOf / 2);

  const nextHighWins = target.highSeedWins + (winnerTeamId === target.highSeedTeamId ? 1 : 0);
  const nextLowWins = target.lowSeedWins + (winnerTeamId === target.lowSeedTeamId ? 1 : 0);
  const seriesWinner =
    nextHighWins >= winsNeeded
      ? target.highSeedTeamId
      : nextLowWins >= winsNeeded
        ? target.lowSeedTeamId
        : null;

  const updatedGame: CupPlayoffGame = {
    gameNumber: target.games.length + 1,
    homeScore: hs,
    awayScore: ls,
    winnerTeamId,
    playedAtMs: now,
    simulated: Boolean(options?.simulated),
  };

  let nextSeries = league.playoffSeries.map((s) =>
    s.id === seriesId
      ? {
          ...s,
          highSeedWins: nextHighWins,
          lowSeedWins: nextLowWins,
          winnerTeamId: seriesWinner,
          games: [...s.games, updatedGame],
        }
      : s
  );

  // If both semifinals are decided, populate Canasta Cup Final with higher seed on top
  const sf1 = nextSeries.find((s) => s.id === 'sf_1');
  const sf2 = nextSeries.find((s) => s.id === 'sf_2');
  const finalSeries = nextSeries.find((s) => s.id === 'cup_final');
  if (sf1?.winnerTeamId && sf2?.winnerTeamId && finalSeries && !finalSeries.highSeedTeamId) {
    const standings = computeHockeyStandings(league);
    const rankOf = (tid: string) => standings.find((r) => r.team.id === tid)?.rank ?? 99;
    const r1 = rankOf(sf1.winnerTeamId);
    const r2 = rankOf(sf2.winnerTeamId);
    const highId = r1 <= r2 ? sf1.winnerTeamId : sf2.winnerTeamId;
    const lowId = r1 <= r2 ? sf2.winnerTeamId : sf1.winnerTeamId;
    nextSeries = nextSeries.map((s) =>
      s.id === 'cup_final'
        ? {
            ...s,
            highSeedTeamId: highId,
            lowSeedTeamId: lowId,
            highSeedRank: Math.min(r1, r2),
            lowSeedRank: Math.max(r1, r2),
          }
        : s
    );
  }

  const finalAfter = nextSeries.find((s) => s.id === 'cup_final');
  const championTeamId = finalAfter?.winnerTeamId ?? null;

  return {
    ...league,
    status: championTeamId ? 'COMPLETED' : 'PLAYOFFS',
    updatedAtMs: now,
    playoffSeries: nextSeries,
    championTeamId,
  };
}

const SKILL_STRENGTH: Record<BotSkillLevel, number> = {
  beginner: 0.78,
  intermediate: 0.94,
  expert: 1.09,
  guru: 1.24,
};

function getPlayerStrength(
  playerName: string,
  roster: readonly PlayerRosterEntry[]
): number {
  const match = roster.find(
    (r) => r.name.trim().toLowerCase() === playerName.trim().toLowerCase()
  );
  if (!match) return 0.98;
  if (match.isHumanProfile) return 1.08;
  return SKILL_STRENGTH[match.skillLevel] ?? 0.95;
}

/**
 * Produces realistic 4-round Rimouski Canasta scores (multiples of 5, ~7,000–13,500 pts)
 * for simulating Bot-vs-Bot league or playoff matches.
 */
export function simulateRimouskiCupMatch(
  homeTeam: CupLeagueTeam,
  awayTeam: CupLeagueTeam,
  roster: readonly PlayerRosterEntry[],
  options?: { allowTie?: boolean; rng?: () => number }
): { homeScore: number; awayScore: number } {
  const rng = options?.rng ?? Math.random;
  const homeRating =
    (getPlayerStrength(homeTeam.players[0], roster) +
      getPlayerStrength(homeTeam.players[1], roster)) /
    2;
  const awayRating =
    (getPlayerStrength(awayTeam.players[0], roster) +
      getPlayerStrength(awayTeam.players[1], roster)) /
    2;

  const sampleMatchScore = (rating: number): number => {
    let total = 0;
    for (let r = 0; r < 4; r++) {
      // Box-Muller-like bell variance via sum of 3 uniforms
      const variance = (rng() + rng() + rng() - 1.5) * 950;
      const roundPts = Math.max(850, 2250 * rating + variance);
      total += Math.round(roundPts / 5) * 5;
    }
    return total;
  };

  let homeScore = sampleMatchScore(homeRating);
  let awayScore = sampleMatchScore(awayRating);

  if (!options?.allowTie && homeScore === awayScore) {
    if (rng() < homeRating / (homeRating + awayRating)) {
      homeScore += 150;
    } else {
      awayScore += 150;
    }
  }

  return { homeScore, awayScore };
}

/**
 * Simulates all remaining Bot-vs-Bot fixtures in the current matchday (or entire regular season).
 */
export function simulateBotRegularFixtures(
  league: CupLeagueSeason,
  roster: readonly PlayerRosterEntry[],
  matchdayOnly?: number,
  rng?: () => number
): { league: CupLeagueSeason; simulatedCount: number } {
  const teamById = new Map(league.teams.map((t) => [t.id, t]));
  let updated = league;
  let simulatedCount = 0;

  for (const fixture of league.regularFixtures) {
    if (fixture.status !== 'SCHEDULED') continue;
    if (matchdayOnly !== undefined && fixture.matchday !== matchdayOnly) continue;
    const home = teamById.get(fixture.homeTeamId);
    const away = teamById.get(fixture.awayTeamId);
    if (!home || !away) continue;
    if (home.type !== 'bot' || away.type !== 'bot') continue;

    const { homeScore, awayScore } = simulateRimouskiCupMatch(home, away, roster, {
      allowTie: true,
      rng,
    });
    updated = recordRegularFixtureResult(updated, fixture.id, homeScore, awayScore, {
      simulated: true,
    });
    simulatedCount += 1;
  }

  return { league: updated, simulatedCount };
}

export function sanitizeCupLeagueSeason(raw: unknown): CupLeagueSeason | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<CupLeagueSeason>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return null;
  if (!Array.isArray(obj.teams) || obj.teams.length < 2 || obj.teams.length > MAX_CUP_LEAGUE_TEAMS) {
    return null;
  }

  const teams: CupLeagueTeam[] = [];
  for (const t of obj.teams) {
    if (!t || typeof t !== 'object') continue;
    const tm = t as Partial<CupLeagueTeam>;
    const id = typeof tm.id === 'string' && tm.id.trim() ? tm.id.trim() : `t_${teams.length + 1}`;
    const name = typeof tm.name === 'string' ? tm.name.trim().slice(0, 24) : '';
    const playersArr = Array.isArray(tm.players) ? tm.players : [];
    const p1 = typeof playersArr[0] === 'string' ? playersArr[0].trim().slice(0, 18) : '';
    const p2 = typeof playersArr[1] === 'string' ? playersArr[1].trim().slice(0, 18) : '';
    if (!name || !p1 || !p2) continue;
    teams.push({
      id,
      name,
      type: tm.type === 'human' ? 'human' : 'bot',
      players: [p1, p2],
    });
  }
  if (teams.length < 2) return null;

  const status: CupSeasonStatus =
    obj.status === 'PLAYOFFS' || obj.status === 'COMPLETED' ? obj.status : 'REGULAR_SEASON';
  const playoffBestOf: CupPlayoffSeriesBestOf =
    obj.playoffBestOf === 1 || obj.playoffBestOf === 5 ? obj.playoffBestOf : 3;
  const playoffTeamCount: 2 | 4 = obj.playoffTeamCount === 4 && teams.length >= 4 ? 4 : 2;
  const matchesPerTeam =
    typeof obj.matchesPerTeam === 'number' && Number.isFinite(obj.matchesPerTeam)
      ? Math.max(1, Math.min(MAX_CUP_MATCHES_PER_TEAM, Math.round(obj.matchesPerTeam)))
      : 6;

  const regularFixtures: CupRegularFixture[] = Array.isArray(obj.regularFixtures)
    ? obj.regularFixtures
        .filter((f): f is CupRegularFixture => Boolean(f && typeof f === 'object'))
        .slice(0, 120)
        .map((f, idx) => ({
          id: typeof f.id === 'string' && f.id.trim() ? f.id.trim() : `fix_${idx + 1}`,
          matchday: typeof f.matchday === 'number' && f.matchday >= 1 ? Math.round(f.matchday) : 1,
          homeTeamId: String(f.homeTeamId ?? ''),
          awayTeamId: String(f.awayTeamId ?? ''),
          status: f.status === 'COMPLETED' ? 'COMPLETED' : 'SCHEDULED',
          ...(typeof f.homeScore === 'number' ? { homeScore: Math.round(f.homeScore) } : {}),
          ...(typeof f.awayScore === 'number' ? { awayScore: Math.round(f.awayScore) } : {}),
          ...(typeof f.winnerTeamId === 'string' ? { winnerTeamId: f.winnerTeamId } : {}),
          ...(typeof f.playedAtMs === 'number' ? { playedAtMs: Math.round(f.playedAtMs) } : {}),
          ...(typeof f.simulated === 'boolean' ? { simulated: f.simulated } : {}),
        }))
    : [];

  const playoffSeries: CupPlayoffSeries[] = Array.isArray(obj.playoffSeries)
    ? obj.playoffSeries
        .filter((s): s is CupPlayoffSeries => Boolean(s && typeof s === 'object'))
        .slice(0, 8)
        .map((s, idx) => ({
          id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `ser_${idx + 1}`,
          round: s.round === 'FINAL' ? 'FINAL' : 'SEMIFINAL',
          label: typeof s.label === 'string' ? s.label.slice(0, 48) : 'Playoff Series',
          highSeedTeamId: typeof s.highSeedTeamId === 'string' ? s.highSeedTeamId : null,
          lowSeedTeamId: typeof s.lowSeedTeamId === 'string' ? s.lowSeedTeamId : null,
          highSeedRank: typeof s.highSeedRank === 'number' ? Math.round(s.highSeedRank) : null,
          lowSeedRank: typeof s.lowSeedRank === 'number' ? Math.round(s.lowSeedRank) : null,
          highSeedWins: typeof s.highSeedWins === 'number' ? Math.max(0, Math.round(s.highSeedWins)) : 0,
          lowSeedWins: typeof s.lowSeedWins === 'number' ? Math.max(0, Math.round(s.lowSeedWins)) : 0,
          bestOf: s.bestOf === 1 || s.bestOf === 5 ? s.bestOf : 3,
          winnerTeamId: typeof s.winnerTeamId === 'string' ? s.winnerTeamId : null,
          games: Array.isArray(s.games)
            ? s.games
                .filter((g): g is CupPlayoffGame => Boolean(g && typeof g === 'object'))
                .slice(0, 7)
                .map((g, gi) => ({
                  gameNumber: typeof g.gameNumber === 'number' ? Math.round(g.gameNumber) : gi + 1,
                  homeScore: typeof g.homeScore === 'number' ? Math.round(g.homeScore) : 0,
                  awayScore: typeof g.awayScore === 'number' ? Math.round(g.awayScore) : 0,
                  winnerTeamId: String(g.winnerTeamId ?? ''),
                  playedAtMs: typeof g.playedAtMs === 'number' ? Math.round(g.playedAtMs) : Date.now(),
                  ...(typeof g.simulated === 'boolean' ? { simulated: g.simulated } : {}),
                }))
            : [],
        }))
    : [];

  return {
    id: sanitizeFirestoreSafeId(obj.id.trim(), 'cup'),
    name: obj.name.trim().slice(0, 36),
    status,
    createdAtMs: typeof obj.createdAtMs === 'number' && obj.createdAtMs > 0 ? Math.round(obj.createdAtMs) : Date.now(),
    updatedAtMs: typeof obj.updatedAtMs === 'number' && obj.updatedAtMs > 0 ? Math.round(obj.updatedAtMs) : Date.now(),
    matchesPerTeam,
    playoffTeamCount,
    playoffBestOf,
    teams,
    regularFixtures,
    playoffSeries,
    championTeamId: typeof obj.championTeamId === 'string' ? obj.championTeamId : null,
  };
}

export function loadCupLeagues(): CupLeagueSeason[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_CUP_LEAGUES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: CupLeagueSeason[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const clean = sanitizeCupLeagueSeason(item);
      if (!clean || seen.has(clean.id)) continue;
      seen.add(clean.id);
      out.push(clean);
    }
    return out.sort((a, b) => b.updatedAtMs - a.updatedAtMs).slice(0, MAX_CUP_LEAGUES_STORED);
  } catch {
    return [];
  }
}

export function saveCupLeagues(leagues: readonly CupLeagueSeason[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        STORAGE_CUP_LEAGUES_KEY,
        JSON.stringify(leagues.slice(0, MAX_CUP_LEAGUES_STORED))
      );
    }
  } catch {
    // ignore quota errors
  }
}

export function mergeCupLeagues(
  localLeagues: readonly CupLeagueSeason[],
  cloudLeagues: readonly CupLeagueSeason[]
): CupLeagueSeason[] {
  const byId = new Map<string, CupLeagueSeason>();
  for (const item of localLeagues) {
    byId.set(item.id, item);
  }
  for (const item of cloudLeagues) {
    const existing = byId.get(item.id);
    if (!existing || item.updatedAtMs >= existing.updatedAtMs) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, MAX_CUP_LEAGUES_STORED);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildCupLeagueReportHtml(league: CupLeagueSeason, lang: Language): string {
  const fr = lang === 'fr';
  const standings = computeHockeyStandings(league);
  const teamById = new Map(league.teams.map((t) => [t.id, t]));
  const champ = league.championTeamId ? teamById.get(league.championTeamId) : null;

  const rowsHtml = standings
    .map((row) => {
      const diffSign = row.diff > 0 ? '+' : '';
      const cutoffBorder =
        row.rank === league.playoffTeamCount && standings.length > league.playoffTeamCount
          ? 'border-bottom: 2px dashed #d97706;'
          : '';
      return `
        <tr style="${cutoffBorder}">
          <td style="text-align:center;font-weight:700;">${row.rank}</td>
          <td>
            <div style="font-weight:700;">${escapeHtml(row.team.name)} <span style="font-size:11px;color:#64748b;">(${row.team.type === 'human' ? (fr ? 'Humain' : 'Human') : 'Bot'})</span></div>
            <div style="font-size:11px;color:#475569;">${escapeHtml(row.team.players.join(' & '))}</div>
          </td>
          <td style="text-align:right;">${row.gp}</td>
          <td style="text-align:right;">${row.w}</td>
          <td style="text-align:right;">${row.l}</td>
          <td style="text-align:right;">${row.t}</td>
          <td style="text-align:right;font-weight:800;color:#0f172a;">${row.pts}</td>
          <td style="text-align:right;">${row.pf.toLocaleString()}</td>
          <td style="text-align:right;">${row.pa.toLocaleString()}</td>
          <td style="text-align:right;font-weight:700;color:${row.diff >= 0 ? '#047857' : '#be123c'};">${diffSign}${row.diff.toLocaleString()}</td>
          <td style="text-align:center;">${escapeHtml(row.streak)}</td>
          <td style="text-align:center;">${escapeHtml(row.last5)}</td>
        </tr>`;
    })
    .join('');

  const playoffsHtml =
    league.playoffSeries.length > 0
      ? `
      <h2 style="margin-top:24px;font-size:16px;">${fr ? 'Séries Éliminatoires — Coupe Canasta' : 'Canasta Cup Playoffs'}</h2>
      <table style="width:100%;border-collapse:collapse;margin-top:8px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="text-align:left;padding:8px;">${fr ? 'Série' : 'Series'}</th>
            <th style="text-align:left;padding:8px;">${fr ? 'Duel' : 'Matchup'}</th>
            <th style="text-align:center;padding:8px;">${fr ? 'Résultat' : 'Series Score'}</th>
            <th style="text-align:left;padding:8px;">${fr ? 'Gagnant' : 'Winner'}</th>
          </tr>
        </thead>
        <tbody>
          ${league.playoffSeries
            .map((s) => {
              const high = s.highSeedTeamId ? teamById.get(s.highSeedTeamId)?.name ?? 'TBD' : 'TBD';
              const low = s.lowSeedTeamId ? teamById.get(s.lowSeedTeamId)?.name ?? 'TBD' : 'TBD';
              const winName = s.winnerTeamId ? teamById.get(s.winnerTeamId)?.name ?? '—' : '—';
              return `
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="padding:8px;font-weight:600;">${escapeHtml(s.label)}</td>
                  <td style="padding:8px;">${escapeHtml(high)} vs ${escapeHtml(low)}</td>
                  <td style="padding:8px;text-align:center;font-weight:700;">${s.highSeedWins} – ${s.lowSeedWins}</td>
                  <td style="padding:8px;font-weight:700;color:#047857;">${escapeHtml(winName)}</td>
                </tr>`;
            })
            .join('')}
        </tbody>
      </table>`
      : '';

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(league.name)} — ${fr ? 'Classement Coupe Canasta' : 'Canasta Cup Standings'}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 24px; max-width: 960px; margin: 0 auto; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .sub { color: #475569; font-size: 13px; margin-bottom: 16px; }
    .champ { background: #fef3c7; border: 1px solid #f59e0b; border-radius: 10px; padding: 12px 16px; margin-bottom: 16px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 8px 6px; border-bottom: 1px solid #e2e8f0; }
    th { background: #f8fafc; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #475569; }
  </style>
</head>
<body>
  <h1>${escapeHtml(league.name)}</h1>
  <div class="sub">${fr ? 'Ligue Coupe Canasta · Classement de saison régulière (2 pts victoire, 1 pt nulle)' : 'Canasta Cup League · Regular Season Standings (2 pts Win, 1 pt Tie)'} · ${new Date().toLocaleDateString(fr ? 'fr-CA' : 'en-CA')}</div>
  ${
    champ
      ? `<div class="champ">🏆 ${fr ? 'Champions de la Coupe Canasta' : 'Canasta Cup Champions'}: ${escapeHtml(champ.name)} (${escapeHtml(champ.players.join(' & '))})</div>`
      : ''
  }
  <table>
    <thead>
      <tr>
        <th>RK</th>
        <th style="text-align:left;">${fr ? 'Équipe' : 'Team'}</th>
        <th style="text-align:right;">GP</th>
        <th style="text-align:right;">W</th>
        <th style="text-align:right;">L</th>
        <th style="text-align:right;">T</th>
        <th style="text-align:right;">PTS</th>
        <th style="text-align:right;">PF</th>
        <th style="text-align:right;">PA</th>
        <th style="text-align:right;">DIFF</th>
        <th>STRK</th>
        <th>L5</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  ${playoffsHtml}
</body>
</html>`;
}
