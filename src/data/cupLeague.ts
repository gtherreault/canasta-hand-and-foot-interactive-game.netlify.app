import { BotSkillLevel, Language } from '../types/canasta';
import { PlayerRosterEntry } from './players';
import {
  buildCombinedPairTeamName,
  getEffectiveBalancedBotTeams,
  getEffectiveBuiltinBotTeams,
  SavedTeamName,
  sanitizeFirestoreSafeId,
} from './savedTeams';

export type CupTeamType = 'human' | 'bot';
export type CupLeagueDivision = 'solo' | 'friends';
export type CupPlayoffSeriesBestOf = 1 | 3 | 5;
export type CupSeasonStatus = 'REGULAR_SEASON' | 'PLAYOFFS' | 'COMPLETED';

/**
 * Classifies a league into either:
 * - 'friends': Humans vs Humans championship (all teams are human; played flexibly whenever friends are available)
 * - 'solo': Solo practice league (1 human team vs bots & bots vs bots, or all-bot; played sequentially)
 */
export function getCupLeagueDivision(league: Pick<CupLeagueSeason, 'teams'>): CupLeagueDivision {
  if (league.teams.length >= 2 && league.teams.every((t) => t.type === 'human')) {
    return 'friends';
  }
  return 'solo';
}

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
  overtime?: boolean;
  roundsPlayed?: number;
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
  /** Total wins (regW + otW) */
  w: number;
  /** Regulation wins (<= 4 rounds) — 2 pts */
  regW: number;
  /** Overtime wins (Round 5+) — 2 pts */
  otW: number;
  /** Regulation losses (<= 4 rounds) — 0 pts */
  l: number;
  /** Overtime losses (Round 5+, plus any legacy ties) — 1 pt */
  otL: number;
  /** Legacy ties (subset of otL) */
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
  /** Optional bot difficulty override (used by per-level Quick Game Leagues) */
  difficulty?: BotSkillLevel;
}

export const STORAGE_CUP_LEAGUES_KEY = 'canasta_cup_leagues_v1';
export const STORAGE_QUICK_LEAGUE_OPT_OUT_KEY = 'canasta_quick_league_opt_out_v1';
export const STORAGE_LAST_QUICK_DIFFICULTY_KEY = 'canasta_last_quick_difficulty_v1';
export const DEFAULT_QUICK_LEAGUE_ID_PREFIX = 'cup_quick_game_league';
export const QUICK_LEAGUE_DIFFICULTIES: readonly BotSkillLevel[] = [
  'beginner',
  'intermediate',
  'expert',
  'guru',
] as const;
export const QUICK_LEAGUE_DEFAULTS = {
  teamCount: 8 as const,
  matchesPerTeam: 12,
  playoffTeamCount: 4 as const,
  playoffBestOf: 5 as const,
};
export const MAX_CUP_LEAGUE_TEAMS = 8;
export const MAX_CUP_MATCHES_PER_TEAM = 20;
export const MAX_CUP_LEAGUES_STORED = 24;

export function isQuickGameLeague(league: Pick<CupLeagueSeason, 'id'>): boolean {
  return league.id.startsWith(DEFAULT_QUICK_LEAGUE_ID_PREFIX);
}

/**
 * Extracts the difficulty tier encoded in a Quick Game League ID
 * (`cup_quick_game_league_<level>_<ts>`), or null for legacy/non-Quick leagues.
 */
export function getQuickLeagueDifficulty(
  league: Pick<CupLeagueSeason, 'id'>
): BotSkillLevel | null {
  if (!isQuickGameLeague(league)) return null;
  const suffix = league.id.slice(DEFAULT_QUICK_LEAGUE_ID_PREFIX.length);
  for (const level of QUICK_LEAGUE_DIFFICULTIES) {
    if (suffix === `_${level}` || suffix.startsWith(`_${level}_`)) {
      return level;
    }
  }
  return null;
}

export function getQuickDifficultyLabel(level: BotSkillLevel, lang: Language): string {
  const fr = lang === 'fr';
  const es = lang === 'es';
  const de = lang === 'de';
  const it = lang === 'it';
  switch (level) {
    case 'beginner':
      return fr ? 'Débutant' : es ? 'Principiante' : de ? 'Anfänger' : it ? 'Principiante' : 'Beginner';
    case 'intermediate':
      return fr ? 'Intermédiaire' : es ? 'Intermedio' : de ? 'Mittel' : it ? 'Intermedio' : 'Intermediate';
    case 'expert':
      return fr ? 'Expert' : es ? 'Experto' : de ? 'Experte' : it ? 'Esperto' : 'Expert';
    case 'guru':
      return 'Guru';
  }
}

export function loadLastQuickDifficulty(): BotSkillLevel {
  try {
    if (typeof localStorage === 'undefined') return 'beginner';
    const raw = localStorage.getItem(STORAGE_LAST_QUICK_DIFFICULTY_KEY);
    if (raw === 'beginner' || raw === 'intermediate' || raw === 'expert' || raw === 'guru') {
      return raw;
    }
    return 'beginner';
  } catch {
    return 'beginner';
  }
}

export function saveLastQuickDifficulty(level: BotSkillLevel): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_LAST_QUICK_DIFFICULTY_KEY, level);
    }
  } catch {
    // ignore storage errors
  }
}

export function readQuickLeagueOptOut(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(STORAGE_QUICK_LEAGUE_OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setQuickLeagueOptOut(optedOut: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (optedOut) {
      localStorage.setItem(STORAGE_QUICK_LEAGUE_OPT_OUT_KEY, '1');
    } else {
      localStorage.removeItem(STORAGE_QUICK_LEAGUE_OPT_OUT_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export interface CupLeagueValidationResult {
  ok: boolean;
  reason?:
    | 'empty_league_name'
    | 'invalid_team_count'
    | 'empty_team_name'
    | 'duplicate_team_name'
    | 'incomplete_roster'
    | 'duplicate_player_across_teams'
    | 'solo_max_one_human_team'
    | 'friends_requires_all_human_teams';
  conflictNames?: string[];
}

export function validateCupLeagueTeams(
  leagueName: string,
  teams: readonly CupLeagueTeam[],
  division?: CupLeagueDivision
): CupLeagueValidationResult {
  if (!leagueName.trim()) {
    return { ok: false, reason: 'empty_league_name' };
  }
  if (teams.length < 2 || teams.length > MAX_CUP_LEAGUE_TEAMS || teams.length % 2 !== 0) {
    return { ok: false, reason: 'invalid_team_count' };
  }
  if (division === 'solo') {
    const humanCount = teams.filter((t) => t.type === 'human').length;
    if (humanCount > 1) {
      return { ok: false, reason: 'solo_max_one_human_team' };
    }
  } else if (division === 'friends') {
    if (teams.some((t) => t.type !== 'human')) {
      return { ok: false, reason: 'friends_requires_all_human_teams' };
    }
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
 * Generates default teams for a new Canasta Cup League in the chosen division:
 * - 'solo': at most 1 Human team (your team) + AI Bot teams (Human vs Bots & Bots vs Bots).
 * - 'friends': all Human teams (Humans vs Humans championship played flexibly over time).
 * Guarantees zero duplicate players across the league.
 */
export function buildDefaultCupTeams(
  teamCount: 2 | 4 | 6 | 8,
  savedTeams: readonly SavedTeamName[],
  availableRoster: readonly PlayerRosterEntry[],
  currentHumanName?: string,
  division: CupLeagueDivision = 'solo',
  preferredBotSkill?: BotSkillLevel,
  botBalanceMode: 'default' | 'balanced' = 'default'
): CupLeagueTeam[] {
  const usedPlayers = new Set<string>();
  const usedTeamNames = new Set<string>();
  const teams: CupLeagueTeam[] = [];

  const rosterNames = availableRoster.map((r) => r.name.trim()).filter(Boolean);
  const humanNames = availableRoster
    .filter((r) => r.isHumanProfile)
    .map((r) => r.name.trim())
    .filter(Boolean);

  const pickUnusedPlayer = (preferred?: string, preferHumanProfiles = false): string => {
    if (preferred && preferred.trim() && !usedPlayers.has(preferred.trim().toLowerCase())) {
      const canonical =
        rosterNames.find((n) => n.toLowerCase() === preferred.trim().toLowerCase()) ??
        preferred.trim();
      usedPlayers.add(canonical.toLowerCase());
      return canonical;
    }
    if (preferHumanProfiles) {
      for (const name of humanNames) {
        if (!usedPlayers.has(name.toLowerCase())) {
          usedPlayers.add(name.toLowerCase());
          return name;
        }
      }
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

  if (division === 'friends') {
    const savedHuman = savedTeams.filter((t) => t.category === 'human');
    for (const st of savedHuman) {
      if (teams.length >= teamCount) break;
      const cleanName = st.name.trim().slice(0, 24);
      if (!cleanName || usedTeamNames.has(cleanName.toLowerCase())) continue;
      usedTeamNames.add(cleanName.toLowerCase());
      const p1 = pickUnusedPlayer(
        st.memberNames[0] ?? (teams.length === 0 ? currentHumanName : undefined),
        true
      );
      const p2 = pickUnusedPlayer(st.memberNames[1], true);
      teams.push({
        id: sanitizeFirestoreSafeId(`t_${teams.length + 1}_${cleanName.toLowerCase()}`, 'team'),
        name: cleanName,
        type: 'human',
        players: [p1, p2],
      });
    }

    while (teams.length < teamCount) {
      const p1 = pickUnusedPlayer(teams.length === 0 ? currentHumanName : undefined, true);
      const p2 = pickUnusedPlayer(undefined, true);
      let candidateName = `${p1} & ${p2}`.slice(0, 24);
      if (usedTeamNames.has(candidateName.toLowerCase())) {
        candidateName = `Team ${teams.length + 1}`;
      }
      usedTeamNames.add(candidateName.toLowerCase());
      teams.push({
        id: sanitizeFirestoreSafeId(`t_${teams.length + 1}_${candidateName.toLowerCase()}`, 'team'),
        name: candidateName,
        type: 'human',
        players: [p1, p2],
      });
    }

    return teams;
  }

  const effectiveBuiltinBots = getEffectiveBuiltinBotTeams();
  const preferredSkillBot = preferredBotSkill
    ? availableRoster.find(
        (r) =>
          !r.isHumanProfile &&
          r.skillLevel === preferredBotSkill &&
          r.name.trim().toLowerCase() !== (currentHumanName ?? '').trim().toLowerCase()
      )?.name
    : undefined;
  const defaultBotPartner = preferredSkillBot ?? effectiveBuiltinBots[0]?.memberNames[1];

  // Solo Practice League: at most 1 Human team (#1) + AI Bot teams (#2..N)
  const firstSavedHuman = savedTeams.find((t) => t.category === 'human');
  if (firstSavedHuman) {
    const cleanName = firstSavedHuman.name.trim().slice(0, 24);
    if (cleanName) {
      usedTeamNames.add(cleanName.toLowerCase());
      const preferredP1 =
        firstSavedHuman.memberNames[0]?.trim() ||
        currentHumanName?.trim() ||
        humanNames[0] ||
        'Player 1';
      const p1 = pickUnusedPlayer(preferredP1, true);
      const secondHuman = humanNames.find((n) => n.toLowerCase() !== p1.toLowerCase());
      const preferredP2 =
        firstSavedHuman.memberNames[1]?.trim() || secondHuman || defaultBotPartner;
      const p2 = pickUnusedPlayer(preferredP2, Boolean(firstSavedHuman.memberNames[1] || secondHuman));
      teams.push({
        id: sanitizeFirestoreSafeId(`t_1_${cleanName.toLowerCase()}`, 'team'),
        name: cleanName,
        type: 'human',
        players: [p1, p2],
      });
    }
  }

  // Ensure #1 Human team if none came from saved human teams
  if (teams.length === 0) {
    const primaryHuman = currentHumanName?.trim() || humanNames[0] || 'Player 1';
    const p1 = pickUnusedPlayer(primaryHuman, true);
    const secondHuman = humanNames.find((n) => n.toLowerCase() !== p1.toLowerCase());
    const p2 = pickUnusedPlayer(secondHuman ?? defaultBotPartner, Boolean(secondHuman));
    const name = buildCombinedPairTeamName(p1, p2) || `${p1} & ${p2}`.slice(0, 24);
    usedTeamNames.add(name.toLowerCase());
    teams.push({
      id: 't_1_human',
      name,
      type: 'human',
      players: [p1, p2],
    });
  }

  // Fill remaining slots with Saved Bot teams first (only in default mode; balanced mode prioritizes balanced pairs)
  if (botBalanceMode !== 'balanced') {
    const savedBots = savedTeams.filter((t) => t.category === 'bot');
    for (const st of savedBots) {
      if (teams.length >= teamCount) break;
      const cleanName = st.name.trim().slice(0, 24);
      if (!cleanName || usedTeamNames.has(cleanName.toLowerCase())) continue;
      usedTeamNames.add(cleanName.toLowerCase());
      const p1 = pickUnusedPlayer(st.memberNames[0]);
      const p2 = pickUnusedPlayer(st.memberNames[1]);
      teams.push({
        id: sanitizeFirestoreSafeId(`t_${teams.length + 1}_${cleanName.toLowerCase()}`, 'team'),
        name: cleanName,
        type: 'bot',
        players: [p1, p2],
      });
    }
  }

  // Fill remaining slots with either Balanced Mixed-Skill Bot teams or Built-In Same-Tier Bot teams
  const botCandidates =
    botBalanceMode === 'balanced' ? getEffectiveBalancedBotTeams() : effectiveBuiltinBots;
  for (const builtin of botCandidates) {
    if (teams.length >= teamCount) break;
    const [m1, m2] = builtin.memberNames;
    if (
      usedPlayers.has(m1.toLowerCase()) ||
      usedPlayers.has(m2.toLowerCase()) ||
      usedTeamNames.has(builtin.name.toLowerCase())
    ) {
      continue;
    }
    const p1 = pickUnusedPlayer(m1);
    const p2 = pickUnusedPlayer(m2);
    const teamName = buildCombinedPairTeamName(p1, p2);
    usedTeamNames.add(teamName.toLowerCase());
    teams.push({
      id: sanitizeFirestoreSafeId(`t_${teams.length + 1}_${teamName.toLowerCase()}`, 'team'),
      name: teamName,
      type: 'bot',
      players: [p1, p2],
    });
  }

  // Fallback if additional bot teams are needed (e.g., when a bot from a built-in pair was taken as a human partner):
  // pair remaining unused bots (preferring 1 Male + 1 Female) and name them "<P1> & <P2>"
  while (teams.length < teamCount) {
    const unusedBots = availableRoster.filter(
      (r) => !r.isHumanProfile && !usedPlayers.has(r.name.toLowerCase())
    );
    const p1Candidate =
      unusedBots.find((r) => r.gender === 'male')?.name ?? unusedBots[0]?.name;
    const p1 = pickUnusedPlayer(p1Candidate);
    const remainingUnusedBots = availableRoster.filter(
      (r) => !r.isHumanProfile && !usedPlayers.has(r.name.toLowerCase())
    );
    const p2Candidate =
      remainingUnusedBots.find((r) => r.gender === 'female')?.name ??
      remainingUnusedBots[0]?.name;
    const p2 = pickUnusedPlayer(p2Candidate);
    let teamName = buildCombinedPairTeamName(p1, p2);
    if (!teamName || usedTeamNames.has(teamName.toLowerCase())) {
      teamName = `Bot Team ${teams.length + 1}`;
    }
    usedTeamNames.add(teamName.toLowerCase());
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
  idOverride?: string;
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
    id: sanitizeFirestoreSafeId(params.idOverride ?? `cup_${slug}_${now}`, 'cup'),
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
 * Creates the default Quick Game League for solo players so stats accumulate automatically:
 * 8 Teams (1 Human team + 7 AI Bot teams), 12 Regular Season Games per team,
 * Top 4 Semifinals, Best of 5 Playoff Series.
 */
export function createDefaultQuickGameLeague(params: {
  lang: Language;
  savedTeams: readonly SavedTeamName[];
  availableRoster: readonly PlayerRosterEntry[];
  currentHumanName?: string;
  difficulty?: BotSkillLevel;
  nowMs?: number;
  seasonNumber?: number;
}): CupLeagueSeason {
  const now = params.nowMs ?? Date.now();
  const fr = params.lang === 'fr';
  const difficulty: BotSkillLevel = params.difficulty ?? 'beginner';
  const season = params.seasonNumber && params.seasonNumber > 1 ? Math.floor(params.seasonNumber) : 1;
  const levelLabel = getQuickDifficultyLabel(difficulty, params.lang);
  const basePrefix = fr ? 'Ligue Rapide' : 'Quick League';
  const baseName = `${basePrefix} · ${levelLabel}`;
  const name = (season > 1 ? `${baseName} · S${season}` : baseName).slice(0, 36);
  const teams = buildDefaultCupTeams(
    QUICK_LEAGUE_DEFAULTS.teamCount,
    params.savedTeams,
    params.availableRoster,
    params.currentHumanName,
    'solo',
    difficulty
  );

  return createCupLeagueSeason({
    name,
    teams,
    matchesPerTeam: QUICK_LEAGUE_DEFAULTS.matchesPerTeam,
    playoffTeamCount: QUICK_LEAGUE_DEFAULTS.playoffTeamCount,
    playoffBestOf: QUICK_LEAGUE_DEFAULTS.playoffBestOf,
    nowMs: now,
    idOverride: `${DEFAULT_QUICK_LEAGUE_ID_PREFIX}_${difficulty}_${now}`,
  });
}

/**
 * Finds the latest Quick Game League matching a specific difficulty level.
 * For `beginner`, also falls back to legacy un-tiered Quick Leagues so existing
 * players keep their in-progress season seamlessly.
 */
export function findQuickLeagueForDifficulty(
  leagues: readonly CupLeagueSeason[],
  difficulty: BotSkillLevel,
  options?: { includeCompleted?: boolean }
): CupLeagueSeason | null {
  const includeCompleted = Boolean(options?.includeCompleted);
  const matchesStatus = (l: CupLeagueSeason) => includeCompleted || l.status !== 'COMPLETED';

  const exact = leagues.find(
    (l) => isQuickGameLeague(l) && getQuickLeagueDifficulty(l) === difficulty && matchesStatus(l)
  );
  if (exact) return exact;

  if (difficulty === 'beginner') {
    const legacy = leagues.find(
      (l) => isQuickGameLeague(l) && getQuickLeagueDifficulty(l) === null && matchesStatus(l)
    );
    if (legacy) return legacy;
  }

  return null;
}

/**
 * Returns the active Quick Game League for the requested difficulty level,
 * automatically creating a new 8-team · 12-game · Top-4 Best-of-5 season
 * (or Season N+1 if a previous season at that level finished) when none is active.
 */
export function ensureQuickGameLeagueForDifficulty(
  leagues: readonly CupLeagueSeason[],
  difficulty: BotSkillLevel,
  params: {
    lang: Language;
    savedTeams: readonly SavedTeamName[];
    availableRoster: readonly PlayerRosterEntry[];
    currentHumanName?: string;
    nowMs?: number;
  }
): { leagues: CupLeagueSeason[]; league: CupLeagueSeason; created: boolean } {
  const existing = findQuickLeagueForDifficulty(leagues, difficulty, { includeCompleted: false });
  if (existing) {
    return { leagues: [...leagues], league: existing, created: false };
  }

  const prevSameLevelCount = leagues.filter((l) => {
    const d = getQuickLeagueDifficulty(l);
    if (d === difficulty) return true;
    return difficulty === 'beginner' && isQuickGameLeague(l) && d === null;
  }).length;

  const created = createDefaultQuickGameLeague({
    lang: params.lang,
    savedTeams: params.savedTeams,
    availableRoster: params.availableRoster,
    currentHumanName: params.currentHumanName,
    difficulty,
    nowMs: params.nowMs,
    seasonNumber: prevSameLevelCount + 1,
  });

  return {
    leagues: [created, ...leagues],
    league: created,
    created: true,
  };
}

/**
 * Ensures a default Quick Game League exists in Standings when no Solo Practice league
 * exists yet and the player has not explicitly deleted it.
 */
export function ensureDefaultQuickGameLeague(
  leagues: readonly CupLeagueSeason[],
  params: {
    lang: Language;
    savedTeams: readonly SavedTeamName[];
    availableRoster: readonly PlayerRosterEntry[];
    currentHumanName?: string;
    difficulty?: BotSkillLevel;
    optedOut?: boolean;
    nowMs?: number;
  }
): { leagues: CupLeagueSeason[]; created: CupLeagueSeason | null } {
  if (params.optedOut || leagues.some((l) => getCupLeagueDivision(l) === 'solo')) {
    return { leagues: [...leagues], created: null };
  }
  const created = createDefaultQuickGameLeague({
    lang: params.lang,
    savedTeams: params.savedTeams,
    availableRoster: params.availableRoster,
    currentHumanName: params.currentHumanName,
    difficulty: params.difficulty ?? 'beginner',
    nowMs: params.nowMs,
  });
  return {
    leagues: [created, ...leagues],
    created,
  };
}

/**
 * Keeps Team #1's human player name in sync with Game Setup if zero games have been
 * played yet in the default Quick Game League (never alters a season already in progress).
 */
export function syncUnplayedQuickLeagueHumanName(
  league: CupLeagueSeason,
  nextHumanName: string
): CupLeagueSeason {
  const clean = nextHumanName.trim().slice(0, 18);
  if (!clean || !isQuickGameLeague(league)) return league;
  if (league.status !== 'REGULAR_SEASON') return league;
  if (league.regularFixtures.some((f) => f.status === 'COMPLETED')) return league;

  const humanIdx = league.teams.findIndex((t) => t.type === 'human');
  if (humanIdx === -1) return league;
  const humanTeam = league.teams[humanIdx];
  if (humanTeam.players[0].trim().toLowerCase() === clean.toLowerCase()) return league;

  // Avoid creating a duplicate player name if the chosen name is already on another team
  const otherPlayerNorms = new Set<string>();
  league.teams.forEach((team, idx) => {
    team.players.forEach((p, pi) => {
      if (idx === humanIdx && pi === 0) return;
      otherPlayerNorms.add(p.trim().toLowerCase());
    });
  });
  if (otherPlayerNorms.has(clean.toLowerCase())) return league;

  const partner = humanTeam.players[1];
  const prevDefaultTeamName = buildCombinedPairTeamName(humanTeam.players[0], partner);
  const shouldRenameTeam =
    humanTeam.name.trim().toLowerCase() === prevDefaultTeamName.trim().toLowerCase();
  const nextTeamName = shouldRenameTeam
    ? buildCombinedPairTeamName(clean, partner) || humanTeam.name
    : humanTeam.name;

  const nextTeams = league.teams.map((t, idx) =>
    idx === humanIdx
      ? { ...t, name: nextTeamName, players: [clean, partner] as [string, string] }
      : t
  );
  return {
    ...league,
    teams: nextTeams,
  };
}

/**
 * Resolves the next playable match for the solo human team in a Cup League
 * (earliest scheduled Regular Season matchday, or active Best-of-5 Playoff game).
 */
export function getNextHumanCupMatchContext(
  league: CupLeagueSeason,
  lang: Language
): ActiveCupMatchContext | null {
  const fr = lang === 'fr';
  const teamById = new Map(league.teams.map((t) => [t.id, t]));

  const leagueDifficulty = getQuickLeagueDifficulty(league) ?? undefined;

  if (league.status === 'REGULAR_SEASON') {
    const nextFixture = league.regularFixtures
      .filter((f) => f.status === 'SCHEDULED' && isHumanInvolvedFixture(league, f))
      .slice()
      .sort((a, b) => a.matchday - b.matchday)[0];
    if (!nextFixture) return null;
    const home = teamById.get(nextFixture.homeTeamId);
    const away = teamById.get(nextFixture.awayTeamId);
    if (!home || !away) return null;
    return {
      leagueId: league.id,
      leagueName: league.name,
      stage: 'REGULAR',
      fixtureOrSeriesId: nextFixture.id,
      homeTeamId: home.id,
      awayTeamId: away.id,
      homeTeamName: home.name,
      awayTeamName: away.name,
      homeTeamType: home.type,
      awayTeamType: away.type,
      homePlayers: home.players,
      awayPlayers: away.players,
      label: fr ? `Journée ${nextFixture.matchday}` : `Matchday ${nextFixture.matchday}`,
      localUserOnHome: home.type === 'human',
      ...(leagueDifficulty ? { difficulty: leagueDifficulty } : {}),
    };
  }

  if (league.status === 'PLAYOFFS') {
    const nextSeries = league.playoffSeries.find((s) => {
      if (s.winnerTeamId || !s.highSeedTeamId || !s.lowSeedTeamId) return false;
      const high = teamById.get(s.highSeedTeamId);
      const low = teamById.get(s.lowSeedTeamId);
      return Boolean(high && low && (high.type === 'human' || low.type === 'human'));
    });
    if (!nextSeries || !nextSeries.highSeedTeamId || !nextSeries.lowSeedTeamId) return null;
    const high = teamById.get(nextSeries.highSeedTeamId);
    const low = teamById.get(nextSeries.lowSeedTeamId);
    if (!high || !low) return null;
    const gameNum = nextSeries.games.length + 1;
    return {
      leagueId: league.id,
      leagueName: league.name,
      stage: 'PLAYOFF',
      fixtureOrSeriesId: nextSeries.id,
      homeTeamId: high.id,
      awayTeamId: low.id,
      homeTeamName: high.name,
      awayTeamName: low.name,
      homeTeamType: high.type,
      awayTeamType: low.type,
      homePlayers: high.players,
      awayPlayers: low.players,
      label: `${nextSeries.label} · ${fr ? 'Match' : 'Game'} ${gameNum}`,
      localUserOnHome: high.type === 'human',
      ...(leagueDifficulty ? { difficulty: leagueDifficulty } : {}),
    };
  }

  return null;
}

/**
 * Records a completed human league/playoff match, automatically simulates all unlocked
 * Bot-vs-Bot matches for that matchday/playoff step, and optionally starts Playoffs
 * automatically as soon as the final regular-season matchday finishes.
 */
export function completeCupLeagueMatchAndAdvance(params: {
  league: CupLeagueSeason;
  stage: 'REGULAR' | 'PLAYOFF';
  fixtureOrSeriesId: string;
  homeScore: number;
  awayScore: number;
  overtime?: boolean;
  roundsPlayed?: number;
  roster: readonly PlayerRosterEntry[];
  autoStartPlayoffs?: boolean;
  rng?: () => number;
  playedAtMs?: number;
}): { league: CupLeagueSeason; simulatedCount: number; playoffsStarted: boolean } {
  const {
    league,
    stage,
    fixtureOrSeriesId,
    homeScore,
    awayScore,
    overtime,
    roundsPlayed,
    roster,
    autoStartPlayoffs = false,
    rng,
    playedAtMs,
  } = params;

  const recorded =
    stage === 'REGULAR'
      ? recordRegularFixtureResult(league, fixtureOrSeriesId, homeScore, awayScore, {
          simulated: false,
          overtime,
          roundsPlayed,
          playedAtMs,
        })
      : recordPlayoffGameResult(league, fixtureOrSeriesId, homeScore, awayScore, {
          simulated: false,
          playedAtMs,
        });

  const botAdvance =
    stage === 'REGULAR'
      ? advanceSequentialBotFixtures(recorded, roster, rng)
      : advanceSequentialBotPlayoffGames(recorded, roster, rng);

  let updatedLeague = botAdvance.league;
  let playoffsStarted = false;

  if (
    autoStartPlayoffs &&
    stage === 'REGULAR' &&
    updatedLeague.status === 'REGULAR_SEASON' &&
    isRegularSeasonComplete(updatedLeague)
  ) {
    updatedLeague = startPlayoffsForLeague(updatedLeague, playedAtMs);
    playoffsStarted = updatedLeague.status === 'PLAYOFFS';
  }

  return {
    league: updatedLeague,
    simulatedCount: botAdvance.simulatedCount,
    playoffsStarted,
  };
}

/**
 * Computes NHL-style hockey standings:
 * - Regulation Win (W): 2 pts
 * - Overtime Win (OTW, Round 5+): 2 pts
 * - Overtime Loss (OTL, Round 5+ or legacy tie): 1 pt
 * - Regulation Loss (L): 0 pts
 * Points = (W + OTW) * 2 + OTL.
 * Tiebreakers: PTS -> Total Wins (W+OTW) -> Regulation Wins (W) -> DIFF (PF - PA) -> PF -> Team Name.
 */
export function computeHockeyStandings(league: CupLeagueSeason): CupStandingRow[] {
  type ResultCode = 'W' | 'L' | 'OTL';
  const acc = new Map<
    string,
    {
      team: CupLeagueTeam;
      gp: number;
      regW: number;
      otW: number;
      regL: number;
      otL: number;
      t: number;
      pf: number;
      pa: number;
      results: ResultCode[];
    }
  >();

  for (const team of league.teams) {
    acc.set(team.id, {
      team,
      gp: 0,
      regW: 0,
      otW: 0,
      regL: 0,
      otL: 0,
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
    const isOT = Boolean(f.overtime || (typeof f.roundsPlayed === 'number' && f.roundsPlayed > 4));

    home.gp += 1;
    away.gp += 1;
    home.pf += hs;
    home.pa += as;
    away.pf += as;
    away.pa += hs;

    if (hs > as) {
      if (isOT) {
        home.otW += 1;
        away.otL += 1;
        home.results.push('W');
        away.results.push('OTL');
      } else {
        home.regW += 1;
        away.regL += 1;
        home.results.push('W');
        away.results.push('L');
      }
    } else if (as > hs) {
      if (isOT) {
        away.otW += 1;
        home.otL += 1;
        away.results.push('W');
        home.results.push('OTL');
      } else {
        away.regW += 1;
        home.regL += 1;
        away.results.push('W');
        home.results.push('L');
      }
    } else {
      // Legacy tie: awards 1 NHL point to both teams under OTL
      home.t += 1;
      away.t += 1;
      home.otL += 1;
      away.otL += 1;
      home.results.push('OTL');
      away.results.push('OTL');
    }
  }

  const computeStreak = (results: ResultCode[]): string => {
    if (results.length === 0) return '—';
    const last = results[results.length - 1];
    let count = 0;
    for (let i = results.length - 1; i >= 0; i--) {
      if (results[i] === last) count += 1;
      else break;
    }
    return `${last}${count}`;
  };

  const computeLast5 = (results: ResultCode[]): string => {
    if (results.length === 0) return '0-0-0';
    const slice = results.slice(-5);
    const w = slice.filter((r) => r === 'W').length;
    const l = slice.filter((r) => r === 'L').length;
    const otl = slice.filter((r) => r === 'OTL').length;
    return `${w}-${l}-${otl}`;
  };

  const rows: CupStandingRow[] = Array.from(acc.values()).map((entry) => {
    const totalW = entry.regW + entry.otW;
    return {
      rank: 1,
      team: entry.team,
      gp: entry.gp,
      w: totalW,
      regW: entry.regW,
      otW: entry.otW,
      l: entry.regL,
      otL: entry.otL,
      t: entry.t,
      pts: totalW * 2 + entry.otL,
      pf: entry.pf,
      pa: entry.pa,
      diff: entry.pf - entry.pa,
      streak: computeStreak(entry.results),
      last5: computeLast5(entry.results),
      inPlayoffSpot: false,
    };
  });

  rows.sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    if (b.w !== a.w) return b.w - a.w;
    if (b.regW !== a.regW) return b.regW - a.regW;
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
  options?: { simulated?: boolean; playedAtMs?: number; overtime?: boolean; roundsPlayed?: number }
): CupLeagueSeason {
  const hs = Math.round(homeScore);
  const as = Math.round(awayScore);
  const now = options?.playedAtMs ?? Date.now();
  const isOvertime =
    typeof options?.overtime === 'boolean'
      ? options.overtime
      : typeof options?.roundsPlayed === 'number'
        ? options.roundsPlayed > 4
        : undefined;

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
      ...(typeof isOvertime === 'boolean' ? { overtime: isOvertime } : {}),
      ...(typeof options?.roundsPlayed === 'number'
        ? { roundsPlayed: Math.max(1, Math.min(10, Math.round(options.roundsPlayed))) }
        : {}),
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
 * Produces realistic Rimouski Canasta scores (multiples of 5, 10,000-pt target,
 * 4 regulation rounds + Round 5+ overtime when neither team hits 10,000 or tied)
 * for simulating Bot-vs-Bot league or playoff matches.
 */
export function simulateRimouskiCupMatch(
  homeTeam: CupLeagueTeam,
  awayTeam: CupLeagueTeam,
  roster: readonly PlayerRosterEntry[],
  options?: { allowTie?: boolean; rng?: () => number; skillOverride?: BotSkillLevel | null }
): { homeScore: number; awayScore: number; overtime: boolean; roundsPlayed: number } {
  const rng = options?.rng ?? Math.random;
  const overrideStrength = options?.skillOverride ? SKILL_STRENGTH[options.skillOverride] : null;
  const homeRating =
    overrideStrength ??
    (getPlayerStrength(homeTeam.players[0], roster) +
      getPlayerStrength(homeTeam.players[1], roster)) /
      2;
  const awayRating =
    overrideStrength ??
    (getPlayerStrength(awayTeam.players[0], roster) +
      getPlayerStrength(awayTeam.players[1], roster)) /
      2;

  const sampleRoundScore = (rating: number): number => {
    const variance = (rng() + rng() + rng() - 1.5) * 950;
    const roundPts = Math.max(850, 2250 * rating + variance);
    return Math.round(roundPts / 5) * 5;
  };

  const TARGET_SCORE = 10000;
  const MAX_ROUNDS = 10;
  let maxRounds = 4;
  let roundsPlayed = 0;
  let homeScore = 0;
  let awayScore = 0;

  for (let r = 0; r < maxRounds && r < MAX_ROUNDS; r++) {
    roundsPlayed += 1;
    homeScore += sampleRoundScore(homeRating);
    awayScore += sampleRoundScore(awayRating);

    const reachedTarget = homeScore >= TARGET_SCORE || awayScore >= TARGET_SCORE;
    const isTied = homeScore === awayScore;
    if (reachedTarget && !isTied) break;
    if (r + 1 === maxRounds && (!reachedTarget || isTied) && maxRounds < MAX_ROUNDS) {
      if (maxRounds === 4 || isTied) {
        maxRounds += 1;
      }
    }
  }

  if (homeScore === awayScore) {
    if (rng() < homeRating / (homeRating + awayRating)) {
      homeScore += 150;
    } else {
      awayScore += 150;
    }
  }

  return { homeScore, awayScore, overtime: roundsPlayed > 4, roundsPlayed };
}

export function isBotVsBotFixture(
  league: CupLeagueSeason,
  fixture: CupRegularFixture
): boolean {
  const home = league.teams.find((t) => t.id === fixture.homeTeamId);
  const away = league.teams.find((t) => t.id === fixture.awayTeamId);
  return Boolean(home && away && home.type === 'bot' && away.type === 'bot');
}

export function isHumanInvolvedFixture(
  league: CupLeagueSeason,
  fixture: CupRegularFixture
): boolean {
  const home = league.teams.find((t) => t.id === fixture.homeTeamId);
  const away = league.teams.find((t) => t.id === fixture.awayTeamId);
  return Boolean(home && away && (home.type === 'human' || away.type === 'human'));
}

export function hasHumanTeamsInLeague(league: CupLeagueSeason): boolean {
  return league.teams.some((t) => t.type === 'human');
}

/**
 * Returns the earliest matchday (<= targetMatchday) that still has an unplayed
 * human-involved match (Human vs Bot or Human vs Human), or null if all human
 * matches up through targetMatchday are complete.
 * For all-bot leagues, returns the earliest prior matchday (< targetMatchday)
 * that still has an unplayed match so bots still progress one matchday at a time.
 */
export function getBlockingMatchdayForBotFixture(
  league: CupLeagueSeason,
  targetMatchday: number
): number | null {
  const hasHumans = hasHumanTeamsInLeague(league);
  if (hasHumans) {
    let earliest: number | null = null;
    for (const f of league.regularFixtures) {
      if (f.status !== 'SCHEDULED') continue;
      if (f.matchday > targetMatchday) continue;
      if (!isHumanInvolvedFixture(league, f)) continue;
      if (earliest === null || f.matchday < earliest) {
        earliest = f.matchday;
      }
    }
    return earliest;
  }

  let earliestPrior: number | null = null;
  for (const f of league.regularFixtures) {
    if (f.status !== 'SCHEDULED') continue;
    if (f.matchday >= targetMatchday) continue;
    if (earliestPrior === null || f.matchday < earliestPrior) {
      earliestPrior = f.matchday;
    }
  }
  return earliestPrior;
}

export function isBotFixtureUnlocked(
  league: CupLeagueSeason,
  fixture: CupRegularFixture
): boolean {
  if (fixture.status !== 'SCHEDULED') return false;
  if (!isBotVsBotFixture(league, fixture)) return true;
  return getBlockingMatchdayForBotFixture(league, fixture.matchday) === null;
}

/**
 * Automatically simulates all unlocked Bot-vs-Bot regular-season fixtures in
 * strict matchday sequence (only for matchdays where human matches through that
 * matchday have been played).
 * Note: For all-bot leagues (zero human teams), call simulateBotRegularFixtures
 * for the current matchday instead so the whole season isn't skipped at once.
 */
export function advanceSequentialBotFixtures(
  league: CupLeagueSeason,
  roster: readonly PlayerRosterEntry[],
  rng?: () => number
): { league: CupLeagueSeason; simulatedCount: number; completedMatchdays: number[] } {
  if (league.status !== 'REGULAR_SEASON' || !hasHumanTeamsInLeague(league)) {
    return { league, simulatedCount: 0, completedMatchdays: [] };
  }

  const teamById = new Map(league.teams.map((t) => [t.id, t]));
  const orderedMatchdays = Array.from(
    new Set(league.regularFixtures.map((f) => f.matchday))
  ).sort((a, b) => a - b);

  let updated = league;
  let simulatedCount = 0;
  const completedMatchdays: number[] = [];

  for (const day of orderedMatchdays) {
    // Stop as soon as we hit a matchday with an unplayed human match
    if (getBlockingMatchdayForBotFixture(updated, day) !== null) {
      break;
    }
    const dayBotFixtures = updated.regularFixtures.filter((f) => {
      if (f.status !== 'SCHEDULED' || f.matchday !== day) return false;
      const h = teamById.get(f.homeTeamId);
      const a = teamById.get(f.awayTeamId);
      return h?.type === 'bot' && a?.type === 'bot';
    });
    if (dayBotFixtures.length === 0) continue;

    for (const fixture of dayBotFixtures) {
      const home = teamById.get(fixture.homeTeamId);
      const away = teamById.get(fixture.awayTeamId);
      if (!home || !away) continue;
      const { homeScore, awayScore, overtime, roundsPlayed } = simulateRimouskiCupMatch(home, away, roster, {
        allowTie: false,
        rng,
        skillOverride: getQuickLeagueDifficulty(updated),
      });
      updated = recordRegularFixtureResult(updated, fixture.id, homeScore, awayScore, {
        simulated: true,
        overtime,
        roundsPlayed,
      });
      simulatedCount += 1;
    }
    completedMatchdays.push(day);
  }

  return { league: updated, simulatedCount, completedMatchdays };
}

/**
 * In a 4-team playoff, a Bot-vs-Bot semifinal stays synchronized with a parallel
 * Human semifinal so Bot games play in sequence after each Human playoff game.
 */
export function isBotPlayoffGameUnlocked(
  league: CupLeagueSeason,
  series: CupPlayoffSeries
): boolean {
  if (league.status !== 'PLAYOFFS' || series.winnerTeamId) return false;
  if (!series.highSeedTeamId || !series.lowSeedTeamId) return false;
  const teamById = new Map(league.teams.map((t) => [t.id, t]));
  const high = teamById.get(series.highSeedTeamId);
  const low = teamById.get(series.lowSeedTeamId);
  if (!high || !low) return false;
  if (high.type !== 'bot' || low.type !== 'bot') return true;
  if (series.round !== 'SEMIFINAL') return true;

  const otherSemi = league.playoffSeries.find(
    (s) => s.round === 'SEMIFINAL' && s.id !== series.id
  );
  if (!otherSemi || !otherSemi.highSeedTeamId || !otherSemi.lowSeedTeamId) return true;
  const otherHigh = teamById.get(otherSemi.highSeedTeamId);
  const otherLow = teamById.get(otherSemi.lowSeedTeamId);
  const otherHasHuman = otherHigh?.type === 'human' || otherLow?.type === 'human';
  if (!otherHasHuman) return true;

  // Once the human semifinal has finished, all remaining games of the Bot semifinal unlock.
  if (otherSemi.winnerTeamId) return true;
  // Otherwise bots may only play up to the number of games already played in the human semifinal.
  return series.games.length < otherSemi.games.length;
}

/**
 * Automatically simulates any unlocked Bot-vs-Bot playoff semifinal games
 * right after a Human playoff game completes so both semifinals advance in lockstep.
 */
export function advanceSequentialBotPlayoffGames(
  league: CupLeagueSeason,
  roster: readonly PlayerRosterEntry[],
  rng?: () => number
): { league: CupLeagueSeason; simulatedCount: number } {
  if (league.status !== 'PLAYOFFS' || !hasHumanTeamsInLeague(league)) {
    return { league, simulatedCount: 0 };
  }

  const teamById = new Map(league.teams.map((t) => [t.id, t]));
  let updated = league;
  let simulatedCount = 0;

  for (const s of updated.playoffSeries) {
    if (s.round !== 'SEMIFINAL' || s.winnerTeamId) continue;
    if (!s.highSeedTeamId || !s.lowSeedTeamId) continue;
    const high = teamById.get(s.highSeedTeamId);
    const low = teamById.get(s.lowSeedTeamId);
    if (!high || !low || high.type !== 'bot' || low.type !== 'bot') continue;

    let guard = 0;
    while (guard < 7) {
      guard += 1;
      const liveSeries = updated.playoffSeries.find((ps) => ps.id === s.id);
      if (!liveSeries || liveSeries.winnerTeamId) break;
      if (!isBotPlayoffGameUnlocked(updated, liveSeries)) break;
      const { homeScore, awayScore } = simulateRimouskiCupMatch(high, low, roster, {
        allowTie: false,
        rng,
        skillOverride: getQuickLeagueDifficulty(updated),
      });
      updated = recordPlayoffGameResult(updated, liveSeries.id, homeScore, awayScore, {
        simulated: true,
      });
      simulatedCount += 1;
    }
  }

  return { league: updated, simulatedCount };
}

/**
 * Simulates all remaining unlocked Bot-vs-Bot fixtures in the specified matchday
 * (or all unlocked matchdays when matchdayOnly is omitted).
 */
export function simulateBotRegularFixtures(
  league: CupLeagueSeason,
  roster: readonly PlayerRosterEntry[],
  matchdayOnly?: number,
  rng?: () => number,
  options?: { respectSequence?: boolean }
): { league: CupLeagueSeason; simulatedCount: number } {
  const teamById = new Map(league.teams.map((t) => [t.id, t]));
  const respectSequence = options?.respectSequence ?? false;
  let updated = league;
  let simulatedCount = 0;

  for (const fixture of league.regularFixtures) {
    if (fixture.status !== 'SCHEDULED') continue;
    if (matchdayOnly !== undefined && fixture.matchday !== matchdayOnly) continue;
    const home = teamById.get(fixture.homeTeamId);
    const away = teamById.get(fixture.awayTeamId);
    if (!home || !away) continue;
    if (home.type !== 'bot' || away.type !== 'bot') continue;
    if (respectSequence && !isBotFixtureUnlocked(updated, fixture)) continue;

    const { homeScore, awayScore, overtime, roundsPlayed } = simulateRimouskiCupMatch(home, away, roster, {
      allowTie: false,
      rng,
      skillOverride: getQuickLeagueDifficulty(updated),
    });
    updated = recordRegularFixtureResult(updated, fixture.id, homeScore, awayScore, {
      simulated: true,
      overtime,
      roundsPlayed,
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
          ...(typeof f.overtime === 'boolean' ? { overtime: f.overtime } : {}),
          ...(typeof f.roundsPlayed === 'number'
            ? { roundsPlayed: Math.max(1, Math.min(10, Math.round(f.roundsPlayed))) }
            : {}),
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
          <td style="text-align:right;">${row.regW}</td>
          <td style="text-align:right;">${row.otW}</td>
          <td style="text-align:right;">${row.l}</td>
          <td style="text-align:right;">${row.otL}</td>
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

  const divisionLabel =
    getCupLeagueDivision(league) === 'friends'
      ? fr
        ? 'Championnat Amis (Humains vs Humains)'
        : 'Friends Championship (Humans vs Humans)'
      : fr
        ? 'Ligue Pratique Solo (Humain vs Bots)'
        : 'Solo Practice League (Human vs Bots)';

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
  <div class="sub">${escapeHtml(divisionLabel)} · ${fr ? 'Barème LNH : V = 2 pts · VP (M5+) = 2 pts · DP = 1 pt · D = 0 pt' : 'NHL Standings: W = 2 pts · OTW (Rd 5+) = 2 pts · OTL = 1 pt · L = 0 pts'} · ${new Date().toLocaleDateString(fr ? 'fr-CA' : 'en-CA')}</div>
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
        <th style="text-align:right;">${fr ? 'V' : 'W'}</th>
        <th style="text-align:right;">${fr ? 'VP' : 'OTW'}</th>
        <th style="text-align:right;">${fr ? 'D' : 'L'}</th>
        <th style="text-align:right;">${fr ? 'DP' : 'OTL'}</th>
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
