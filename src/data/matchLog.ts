import {
  BotSkillLevel,
  GameState,
  Language,
  PlayerGender,
  RoundRecord,
  SavedCustomPlayer,
  TeamId,
  TeamRoundBreakdown,
} from '../types/canasta';
import {
  HumanLeagueId,
  HumanStandingsStore,
  classifyOpponentLeague,
  recordHumanMatchOnStore,
} from './botLeague';
import { resolvePlayerGender, resolvePlayerSkill } from './players';
import { resolveTeamDisplayName, sanitizeFirestoreSafeId } from './savedTeams';
import { TableFeltThemeId } from './tableThemes';
import { ScorecardImageInput } from '../utils/scorecardImage';
import { escapeHtml } from './reportHtml';

export type MatchLogMode = 'solo' | 'multiplayer' | 'tournament';

export interface MatchLogPlayer {
  name: string;
  teamId: TeamId;
  isHuman: boolean;
  skillLevel: BotSkillLevel;
  gender: PlayerGender;
}

export interface MatchLogTeamRound {
  pureCount: number;
  impureCount: number;
  bonusCount: number;
  meldedCardsPoints: number;
  unmeldedPenaltyPoints: number;
  cartesPoints: number;
  sortiePoints: number;
  isClassique: boolean;
  roundTotal: number;
  cumulativeTotal: number;
}

export interface MatchLogRound {
  roundNumber: number;
  winnerTeamId: TeamId;
  wentOutPlayerName: string;
  finishReason: 'went_out' | 'decks_exhausted';
  team1: MatchLogTeamRound;
  team2: MatchLogTeamRound;
  cut22Players: string[];
  footOpenedPlayers: string[];
}

export interface MatchLogEntry {
  id: string;
  playedAtMs: number;
  mode: MatchLogMode;
  leagueId: HumanLeagueId;
  roomCode: string;
  tournamentId: string;
  tournamentName: string;
  myTeamId: TeamId;
  winnerTeamId: TeamId | 'tie';
  myWon: boolean;
  roundsPlayed: number;
  maxRounds: number;
  team1Name: string;
  team2Name: string;
  team1Score: number;
  team2Score: number;
  team1Pure: number;
  team1Impure: number;
  team1Cut22: number;
  team1Sorties: number;
  team1Classiques: number;
  team2Pure: number;
  team2Impure: number;
  team2Cut22: number;
  team2Sorties: number;
  team2Classiques: number;
  players: MatchLogPlayer[];
  rounds: MatchLogRound[];
}

export const STORAGE_MATCH_LOGS_KEY = 'canasta_iphone_match_logs_v1';
export const STORAGE_SYNCED_MATCH_IDS_KEY = 'canasta_iphone_synced_match_ids_v1';
export const MAX_STORED_MATCH_LOGS = 250;

/**
 * Formats a team name cleanly with its player roster, avoiding duplicate
 * patterns like "Gilles & Janis (Gilles & Janis)".
 */
export function formatTeamLabelWithRoster(
  rawTeamName: string | undefined | null,
  player1Name: string,
  player2Name: string
): string {
  const p1 = player1Name.trim() || 'Player 1';
  const p2 = player2Name.trim() || 'Player 2';
  const roster = `${p1} & ${p2}`;
  const cleanTeam = (rawTeamName ?? '').trim();
  if (!cleanTeam) return roster;

  const normTeam = cleanTeam.toLowerCase().replace(/\s+/g, ' ');
  const normRoster = roster.toLowerCase().replace(/\s+/g, ' ');
  const normRosterRev = `${p2} & ${p1}`.toLowerCase().replace(/\s+/g, ' ');

  if (
    normTeam === normRoster ||
    normTeam === normRosterRev ||
    normTeam.endsWith(`(${normRoster})`) ||
    normTeam.endsWith(`(${normRosterRev})`)
  ) {
    return cleanTeam;
  }

  return `${cleanTeam} (${roster})`;
}

function compactTeamRound(br?: TeamRoundBreakdown): MatchLogTeamRound {
  return {
    pureCount: Math.max(0, Math.round(br?.pureCount ?? 0)),
    impureCount: Math.max(0, Math.round(br?.impureCount ?? 0)),
    bonusCount: Math.max(0, Math.round(br?.bonusCount ?? 0)),
    meldedCardsPoints: Math.round(br?.meldedCardsPoints ?? 0),
    unmeldedPenaltyPoints: Math.max(0, Math.round(br?.unmeldedPenaltyPoints ?? 0)),
    cartesPoints: Math.round(br?.cartesPoints ?? 0),
    sortiePoints: Math.max(0, Math.round(br?.sortiePoints ?? 0)),
    isClassique: Boolean(br?.isClassique),
    roundTotal: Math.round(br?.roundTotal ?? 0),
    cumulativeTotal: Math.round(br?.cumulativeTotal ?? 0),
  };
}

export function buildMatchLogEntryFromGame(params: {
  game: GameState;
  customPlayers?: readonly SavedCustomPlayer[];
  myTeamId?: TeamId;
  isMultiplayer?: boolean;
  roomCode?: string | null;
  tournamentId?: string | null;
  tournamentName?: string | null;
  matchId?: string | null;
  playedAtMs?: number;
}): MatchLogEntry | null {
  const { game } = params;
  if (!game || game.status !== 'GAME_OVER' || game.roundHistory.length === 0) {
    return null;
  }

  const customPlayers = params.customPlayers ?? [];
  const playedAtMs =
    typeof params.playedAtMs === 'number' && Number.isFinite(params.playedAtMs) && params.playedAtMs > 0
      ? Math.round(params.playedAtMs)
      : Date.now();

  const cleanRoomCode = (params.roomCode ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z2-9]/g, '')
    .slice(0, 6);
  const cleanTournamentId = (params.tournamentId ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 40);
  const cleanTournamentName = (params.tournamentName ?? '').trim().slice(0, 32);

  const humanCount = game.players.filter((p) => p.isHuman).length;
  const isMultiplayer = Boolean(params.isMultiplayer || cleanRoomCode || humanCount >= 2);
  const mode: MatchLogMode = cleanTournamentId
    ? 'tournament'
    : isMultiplayer
      ? 'multiplayer'
      : 'solo';

  const t1Players = game.players.filter((p) => p.teamId === 'team1');
  const t2Players = game.players.filter((p) => p.teamId === 'team2');
  const leagueId: HumanLeagueId = isMultiplayer
    ? 'multiplayer'
    : classifyOpponentLeague(t2Players, customPlayers);

  const myTeamId: TeamId = params.myTeamId === 'team2' ? 'team2' : 'team1';
  const team1Score = Math.round(game.teamScores.team1 ?? 0);
  const team2Score = Math.round(game.teamScores.team2 ?? 0);
  const winnerTeamId: TeamId | 'tie' =
    team1Score > team2Score ? 'team1' : team2Score > team1Score ? 'team2' : 'tie';
  const myWon = winnerTeamId === myTeamId;

  const t1p1 = t1Players[0]?.name ?? 'Player 1';
  const t1p2 = t1Players[1]?.name ?? 'Partner';
  const t2p1 = t2Players[0]?.name ?? 'Opponent 1';
  const t2p2 = t2Players[1]?.name ?? 'Opponent 2';

  const resolvedTeam1Label = resolveTeamDisplayName(
    game.teamNames?.team1,
    t1Players[0],
    t1Players[1]
  );
  const resolvedTeam2Label = resolveTeamDisplayName(
    game.teamNames?.team2,
    t2Players[0],
    t2Players[1]
  );
  const team1Name = formatTeamLabelWithRoster(resolvedTeam1Label, t1p1, t1p2).slice(0, 80);
  const team2Name = formatTeamLabelWithRoster(resolvedTeam2Label, t2p1, t2p2).slice(0, 80);

  let team1Pure = 0;
  let team1Impure = 0;
  let team1Cut22 = 0;
  let team1Sorties = 0;
  let team1Classiques = 0;
  let team2Pure = 0;
  let team2Impure = 0;
  let team2Cut22 = 0;
  let team2Sorties = 0;
  let team2Classiques = 0;

  const rounds: MatchLogRound[] = game.roundHistory.slice(0, 10).map((rh) => {
    const r1 = compactTeamRound(rh.team1);
    const r2 = compactTeamRound(rh.team2);
    team1Pure += r1.pureCount;
    team1Impure += r1.impureCount;
    team1Cut22 += r1.bonusCount;
    if (r1.sortiePoints > 0) team1Sorties += 1;
    if (r1.isClassique) team1Classiques += 1;

    team2Pure += r2.pureCount;
    team2Impure += r2.impureCount;
    team2Cut22 += r2.bonusCount;
    if (r2.sortiePoints > 0) team2Sorties += 1;
    if (r2.isClassique) team2Classiques += 1;

    const cut22Players = Array.isArray(rh.cut22Players)
      ? rh.cut22Players.slice(0, 4).map((n) => String(n).trim().slice(0, 18)).filter(Boolean)
      : [];
    const footOpenedPlayers = Array.isArray(rh.footOpenedPlayers)
      ? rh.footOpenedPlayers.slice(0, 4).map((n) => String(n).trim().slice(0, 18)).filter(Boolean)
      : [];

    return {
      roundNumber: Math.max(1, Math.round(rh.roundNumber)),
      winnerTeamId: rh.winnerTeamId === 'team2' ? 'team2' : 'team1',
      wentOutPlayerName: (rh.wentOutPlayerName || '—').trim().slice(0, 24),
      finishReason: rh.finishReason === 'decks_exhausted' ? 'decks_exhausted' : 'went_out',
      team1: r1,
      team2: r2,
      cut22Players,
      footOpenedPlayers,
    };
  });

  const players: MatchLogPlayer[] = game.players.slice(0, 4).map((p) => ({
    name: (p.name || 'Player').trim().slice(0, 18),
    teamId: p.teamId === 'team2' ? 'team2' : 'team1',
    isHuman: Boolean(p.isHuman),
    skillLevel: resolvePlayerSkill(p, customPlayers),
    gender: resolvePlayerGender(p, customPlayers),
  }));

  while (players.length < 4) {
    players.push({
      name: `Player ${players.length + 1}`,
      teamId: players.length % 2 === 0 ? 'team1' : 'team2',
      isHuman: false,
      skillLevel: 'intermediate',
      gender: 'male',
    });
  }

  const rawId =
    params.matchId?.trim() ||
    (cleanRoomCode
      ? `mp_${cleanRoomCode}_${playedAtMs}`
      : `ml_${playedAtMs}_${Math.random().toString(36).slice(2, 7)}`);

  return {
    id: sanitizeFirestoreSafeId(rawId, 'ml'),
    playedAtMs,
    mode,
    leagueId,
    roomCode: cleanRoomCode,
    tournamentId: cleanTournamentId,
    tournamentName: cleanTournamentName,
    myTeamId,
    winnerTeamId,
    myWon,
    roundsPlayed: Math.max(1, rounds.length),
    maxRounds: Math.max(rounds.length, Math.round(game.maxRounds || 4)),
    team1Name,
    team2Name,
    team1Score,
    team2Score,
    team1Pure,
    team1Impure,
    team1Cut22,
    team1Sorties,
    team1Classiques,
    team2Pure,
    team2Impure,
    team2Cut22,
    team2Sorties,
    team2Classiques,
    players,
    rounds,
  };
}

export function sanitizeMatchLogEntry(raw: unknown): MatchLogEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<MatchLogEntry>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? sanitizeFirestoreSafeId(obj.id, 'ml') : '';
  if (!id) return null;

  const playedAtMs =
    typeof obj.playedAtMs === 'number' && Number.isFinite(obj.playedAtMs) && obj.playedAtMs > 0
      ? Math.round(obj.playedAtMs)
      : Date.now();
  const mode: MatchLogMode =
    obj.mode === 'multiplayer' || obj.mode === 'tournament' ? obj.mode : 'solo';
  const validLeagues: readonly HumanLeagueId[] = [
    'beginner',
    'intermediate',
    'expert',
    'guru',
    'mixed',
    'multiplayer',
  ];
  const leagueId: HumanLeagueId = validLeagues.includes(obj.leagueId as HumanLeagueId)
    ? (obj.leagueId as HumanLeagueId)
    : mode === 'solo'
      ? 'mixed'
      : 'multiplayer';

  const myTeamId: TeamId = obj.myTeamId === 'team2' ? 'team2' : 'team1';
  const team1Score = typeof obj.team1Score === 'number' && Number.isFinite(obj.team1Score) ? Math.round(obj.team1Score) : 0;
  const team2Score = typeof obj.team2Score === 'number' && Number.isFinite(obj.team2Score) ? Math.round(obj.team2Score) : 0;
  const winnerTeamId: TeamId | 'tie' =
    obj.winnerTeamId === 'team1' || obj.winnerTeamId === 'team2' || obj.winnerTeamId === 'tie'
      ? obj.winnerTeamId
      : team1Score > team2Score
        ? 'team1'
        : team2Score > team1Score
          ? 'team2'
          : 'tie';

  const players: MatchLogPlayer[] = Array.isArray(obj.players)
    ? obj.players
        .slice(0, 4)
        .filter((p): p is MatchLogPlayer => Boolean(p && typeof p === 'object' && typeof p.name === 'string'))
        .map((p) => ({
          name: p.name.trim().slice(0, 18) || 'Player',
          teamId: p.teamId === 'team2' ? 'team2' : 'team1',
          isHuman: Boolean(p.isHuman),
          skillLevel:
            p.skillLevel === 'beginner' ||
            p.skillLevel === 'expert' ||
            p.skillLevel === 'guru'
              ? p.skillLevel
              : 'intermediate',
          gender: p.gender === 'female' ? 'female' : 'male',
        }))
    : [];
  if (players.length !== 4) return null;

  const rounds: MatchLogRound[] = Array.isArray(obj.rounds)
    ? obj.rounds
        .slice(0, 10)
        .filter((r): r is MatchLogRound => Boolean(r && typeof r === 'object'))
        .map((r, idx) => ({
          roundNumber:
            typeof r.roundNumber === 'number' && r.roundNumber >= 1
              ? Math.round(r.roundNumber)
              : idx + 1,
          winnerTeamId: r.winnerTeamId === 'team2' ? 'team2' : 'team1',
          wentOutPlayerName:
            typeof r.wentOutPlayerName === 'string' && r.wentOutPlayerName.trim()
              ? r.wentOutPlayerName.trim().slice(0, 24)
              : '—',
          finishReason: r.finishReason === 'decks_exhausted' ? 'decks_exhausted' : 'went_out',
          team1: compactTeamRound(r.team1 as unknown as TeamRoundBreakdown),
          team2: compactTeamRound(r.team2 as unknown as TeamRoundBreakdown),
          cut22Players: Array.isArray(r.cut22Players)
            ? r.cut22Players.slice(0, 4).map((n) => String(n).trim().slice(0, 18)).filter(Boolean)
            : [],
          footOpenedPlayers: Array.isArray(r.footOpenedPlayers)
            ? r.footOpenedPlayers.slice(0, 4).map((n) => String(n).trim().slice(0, 18)).filter(Boolean)
            : [],
        }))
    : [];
  if (rounds.length === 0) return null;

  const team1Name =
    typeof obj.team1Name === 'string' && obj.team1Name.trim()
      ? obj.team1Name.trim().slice(0, 80)
      : 'Team 1';
  const team2Name =
    typeof obj.team2Name === 'string' && obj.team2Name.trim()
      ? obj.team2Name.trim().slice(0, 80)
      : 'Team 2';

  return {
    id,
    playedAtMs,
    mode,
    leagueId,
    roomCode:
      typeof obj.roomCode === 'string'
        ? obj.roomCode.trim().toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6)
        : '',
    tournamentId:
      typeof obj.tournamentId === 'string'
        ? obj.tournamentId.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40)
        : '',
    tournamentName:
      typeof obj.tournamentName === 'string' ? obj.tournamentName.trim().slice(0, 32) : '',
    myTeamId,
    winnerTeamId,
    myWon: winnerTeamId === myTeamId,
    roundsPlayed: Math.max(1, rounds.length),
    maxRounds: Math.max(rounds.length, typeof obj.maxRounds === 'number' ? Math.round(obj.maxRounds) : 4),
    team1Name,
    team2Name,
    team1Score,
    team2Score,
    team1Pure:
      typeof obj.team1Pure === 'number'
        ? Math.max(0, Math.round(obj.team1Pure))
        : rounds.reduce((s, r) => s + r.team1.pureCount, 0),
    team1Impure:
      typeof obj.team1Impure === 'number'
        ? Math.max(0, Math.round(obj.team1Impure))
        : rounds.reduce((s, r) => s + r.team1.impureCount, 0),
    team1Cut22:
      typeof obj.team1Cut22 === 'number'
        ? Math.max(0, Math.round(obj.team1Cut22))
        : rounds.reduce((s, r) => s + r.team1.bonusCount, 0),
    team1Sorties:
      typeof obj.team1Sorties === 'number'
        ? Math.max(0, Math.round(obj.team1Sorties))
        : rounds.filter((r) => r.team1.sortiePoints > 0).length,
    team1Classiques:
      typeof obj.team1Classiques === 'number'
        ? Math.max(0, Math.round(obj.team1Classiques))
        : rounds.filter((r) => r.team1.isClassique).length,
    team2Pure:
      typeof obj.team2Pure === 'number'
        ? Math.max(0, Math.round(obj.team2Pure))
        : rounds.reduce((s, r) => s + r.team2.pureCount, 0),
    team2Impure:
      typeof obj.team2Impure === 'number'
        ? Math.max(0, Math.round(obj.team2Impure))
        : rounds.reduce((s, r) => s + r.team2.impureCount, 0),
    team2Cut22:
      typeof obj.team2Cut22 === 'number'
        ? Math.max(0, Math.round(obj.team2Cut22))
        : rounds.reduce((s, r) => s + r.team2.bonusCount, 0),
    team2Sorties:
      typeof obj.team2Sorties === 'number'
        ? Math.max(0, Math.round(obj.team2Sorties))
        : rounds.filter((r) => r.team2.sortiePoints > 0).length,
    team2Classiques:
      typeof obj.team2Classiques === 'number'
        ? Math.max(0, Math.round(obj.team2Classiques))
        : rounds.filter((r) => r.team2.isClassique).length,
    players,
    rounds,
  };
}

export function loadMatchLogs(): MatchLogEntry[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_MATCH_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: MatchLogEntry[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const clean = sanitizeMatchLogEntry(item);
      if (!clean || seen.has(clean.id)) continue;
      seen.add(clean.id);
      out.push(clean);
    }
    out.sort((a, b) => b.playedAtMs - a.playedAtMs);
    return out.slice(0, MAX_STORED_MATCH_LOGS);
  } catch {
    return [];
  }
}

export function saveMatchLogs(entries: readonly MatchLogEntry[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const sorted = [...entries]
      .sort((a, b) => b.playedAtMs - a.playedAtMs)
      .slice(0, MAX_STORED_MATCH_LOGS);
    localStorage.setItem(STORAGE_MATCH_LOGS_KEY, JSON.stringify(sorted));
  } catch {
    // ignore quota errors
  }
}

export function upsertMatchLogEntry(entry: MatchLogEntry): MatchLogEntry[] {
  const existing = loadMatchLogs();
  const next = [entry, ...existing.filter((e) => e.id !== entry.id)]
    .sort((a, b) => b.playedAtMs - a.playedAtMs)
    .slice(0, MAX_STORED_MATCH_LOGS);
  saveMatchLogs(next);
  return next;
}

export function deleteMatchLogEntryLocal(matchId: string): MatchLogEntry[] {
  const existing = loadMatchLogs();
  const next = existing.filter((e) => e.id !== matchId);
  saveMatchLogs(next);
  return next;
}

export function clearMatchLogsLocal(): void {
  saveMatchLogs([]);
  clearSyncedMatchIds();
}

export function mergeMatchLogs(
  local: readonly MatchLogEntry[],
  remote: readonly MatchLogEntry[]
): MatchLogEntry[] {
  const map = new Map<string, MatchLogEntry>();
  for (const item of remote) {
    map.set(item.id, item);
  }
  for (const item of local) {
    if (!map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.playedAtMs - a.playedAtMs)
    .slice(0, MAX_STORED_MATCH_LOGS);
}

export function loadSyncedMatchIds(): Set<string> {
  try {
    if (typeof localStorage === 'undefined') return new Set();
    const raw = localStorage.getItem(STORAGE_SYNCED_MATCH_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === 'string' && x.length > 0));
  } catch {
    return new Set();
  }
}

export function saveSyncedMatchIds(ids: Set<string>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      STORAGE_SYNCED_MATCH_IDS_KEY,
      JSON.stringify(Array.from(ids).slice(-500))
    );
  } catch {
    // ignore quota errors
  }
}

export function markMatchIdRecordedInStandings(matchId: string): void {
  const set = loadSyncedMatchIds();
  set.add(matchId);
  saveSyncedMatchIds(set);
}

export function clearSyncedMatchIds(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_SYNCED_MATCH_IDS_KEY);
    }
  } catch {
    // ignore
  }
}

/**
 * Reconstructs a minimal GameState snapshot from a MatchLogEntry so cloud-synced
 * matches from another device can be idempotently folded into local HumanStandingsStore.
 */
export function recordMatchLogIntoStandings(
  store: HumanStandingsStore,
  entry: MatchLogEntry,
  customPlayers: readonly SavedCustomPlayer[] = []
): HumanStandingsStore {
  const roundHistory: RoundRecord[] = entry.rounds.map((r) => ({
    roundNumber: r.roundNumber,
    winnerTeamId: r.winnerTeamId,
    wentOutPlayerName: r.wentOutPlayerName,
    finishReason: r.finishReason,
    team1: {
      teamId: 'team1',
      pureCount: r.team1.pureCount,
      purePoints: r.team1.pureCount * 500,
      impureCount: r.team1.impureCount,
      impurePoints: r.team1.impureCount * 300,
      bonusCount: r.team1.bonusCount,
      bonusPoints: r.team1.bonusCount * 100,
      meldedCardsPoints: r.team1.meldedCardsPoints,
      unmeldedPenaltyPoints: r.team1.unmeldedPenaltyPoints,
      cartesPoints: r.team1.cartesPoints,
      sortiePoints: r.team1.sortiePoints,
      isClassique: r.team1.isClassique,
      roundTotal: r.team1.roundTotal,
      cumulativeTotal: r.team1.cumulativeTotal,
    },
    team2: {
      teamId: 'team2',
      pureCount: r.team2.pureCount,
      purePoints: r.team2.pureCount * 500,
      impureCount: r.team2.impureCount,
      impurePoints: r.team2.impureCount * 300,
      bonusCount: r.team2.bonusCount,
      bonusPoints: r.team2.bonusCount * 100,
      meldedCardsPoints: r.team2.meldedCardsPoints,
      unmeldedPenaltyPoints: r.team2.unmeldedPenaltyPoints,
      cartesPoints: r.team2.cartesPoints,
      sortiePoints: r.team2.sortiePoints,
      isClassique: r.team2.isClassique,
      roundTotal: r.team2.roundTotal,
      cumulativeTotal: r.team2.cumulativeTotal,
    },
    cut22Players: r.cut22Players,
    footOpenedPlayers: r.footOpenedPlayers,
  }));

  const fakeGame: GameState = {
    status: 'GAME_OVER',
    roundNumber: entry.roundsPlayed,
    maxRounds: entry.maxRounds,
    targetScore: 10000,
    players: entry.players.map((p, idx) => ({
      id: `p_${idx}`,
      name: p.name,
      gender: p.gender,
      skillLevel: p.skillLevel,
      teamId: p.teamId,
      isHuman: p.isHuman,
      hand: [],
      foot: [],
      personalDeck: [],
      inFoot: true,
      bonusEarned: false,
    })),
    currentPlayerIndex: 0,
    turnPhase: 'DRAW',
    discardPile: [],
    pileBlocked: false,
    teamOpened: { team1: true, team2: true },
    teamMelds: { team1: [], team2: [] },
    teamScores: { team1: entry.team1Score, team2: entry.team2Score },
    teamNames: { team1: entry.team1Name, team2: entry.team2Name },
    roundHistory,
    lastActionText: '',
    lastActionTextFr: '',
  };

  const { store: nextStore } = recordHumanMatchOnStore(store, fakeGame, customPlayers, {
    isMultiplayer: entry.mode !== 'solo',
  });
  return nextStore;
}

/**
 * Converts a stored MatchLogEntry into a ScorecardImageInput so any past
 * match can be re-rendered and shared as a PNG scorecard anytime.
 */
export function matchLogEntryToScorecardInput(
  entry: MatchLogEntry,
  lang: Language,
  feltThemeId: TableFeltThemeId = 'emerald'
): ScorecardImageInput {
  const myIsTeam2 = entry.myTeamId === 'team2';
  const roundHistory: RoundRecord[] = entry.rounds.map((r) => ({
    roundNumber: r.roundNumber,
    winnerTeamId: r.winnerTeamId,
    wentOutPlayerName: r.wentOutPlayerName,
    finishReason: r.finishReason,
    team1: {
      teamId: 'team1',
      pureCount: r.team1.pureCount,
      purePoints: r.team1.pureCount * 500,
      impureCount: r.team1.impureCount,
      impurePoints: r.team1.impureCount * 300,
      bonusCount: r.team1.bonusCount,
      bonusPoints: r.team1.bonusCount * 100,
      meldedCardsPoints: r.team1.meldedCardsPoints,
      unmeldedPenaltyPoints: r.team1.unmeldedPenaltyPoints,
      cartesPoints: r.team1.cartesPoints,
      sortiePoints: r.team1.sortiePoints,
      isClassique: r.team1.isClassique,
      roundTotal: r.team1.roundTotal,
      cumulativeTotal: r.team1.cumulativeTotal,
    },
    team2: {
      teamId: 'team2',
      pureCount: r.team2.pureCount,
      purePoints: r.team2.pureCount * 500,
      impureCount: r.team2.impureCount,
      impurePoints: r.team2.impureCount * 300,
      bonusCount: r.team2.bonusCount,
      bonusPoints: r.team2.bonusCount * 100,
      meldedCardsPoints: r.team2.meldedCardsPoints,
      unmeldedPenaltyPoints: r.team2.unmeldedPenaltyPoints,
      cartesPoints: r.team2.cartesPoints,
      sortiePoints: r.team2.sortiePoints,
      isClassique: r.team2.isClassique,
      roundTotal: r.team2.roundTotal,
      cumulativeTotal: r.team2.cumulativeTotal,
    },
  }));

  return {
    isGameOver: true,
    roundNumber: entry.roundsPlayed,
    maxRounds: entry.maxRounds,
    myTeamId: entry.myTeamId,
    youTeamName: myIsTeam2 ? entry.team2Name : entry.team1Name,
    oppTeamName: myIsTeam2 ? entry.team1Name : entry.team2Name,
    team1Score: myIsTeam2 ? entry.team2Score : entry.team1Score,
    team2Score: myIsTeam2 ? entry.team1Score : entry.team2Score,
    roundHistory,
    tournamentName: entry.tournamentName || undefined,
    feltThemeId,
    lang,
  };
}

export function buildMatchLogReportHtml(
  entries: readonly MatchLogEntry[],
  lang: Language,
  filterLabel?: string
): string {
  const fr = lang === 'fr';
  const dateStr = new Date().toLocaleDateString(fr ? 'fr-CA' : 'en-CA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const rowsHtml = entries
    .map((m) => {
      const dt = new Date(m.playedAtMs).toLocaleString(fr ? 'fr-CA' : 'en-CA', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const modeBadge =
        m.mode === 'tournament'
          ? `${fr ? 'Tournoi' : 'Tournament'}${m.tournamentName ? ` · ${m.tournamentName}` : ''}`
          : m.mode === 'multiplayer'
            ? `${fr ? 'Multijoueur' : 'Multiplayer'}${m.roomCode ? ` · ${m.roomCode}` : ''}`
            : `Solo · ${m.leagueId}`;
      const outcome =
        m.winnerTeamId === 'tie'
          ? fr
            ? 'Nul'
            : 'Tie'
          : m.myWon
            ? fr
              ? 'Victoire'
              : 'Win'
            : fr
              ? 'Défaite'
              : 'Loss';
      const roundDetails = m.rounds
        .map(
          (r) =>
            `R${r.roundNumber} (${escapeHtml(r.wentOutPlayerName)}): ${r.team1.roundTotal >= 0 ? '+' : ''}${r.team1.roundTotal.toLocaleString()} / ${r.team2.roundTotal >= 0 ? '+' : ''}${r.team2.roundTotal.toLocaleString()}`
        )
        .join(' · ');

      return `
        <tr>
          <td>${escapeHtml(dt)}<br/><span class="muted">${escapeHtml(modeBadge)}</span></td>
          <td><strong>${escapeHtml(outcome)}</strong> (${m.roundsPlayed} ${fr ? 'm.' : 'rds'})</td>
          <td>
            <strong>${escapeHtml(m.team1Name)}</strong>: ${m.team1Score.toLocaleString()} pts
            <span class="muted">(♦${m.team1Pure} / ♠${m.team1Impure}${m.team1Cut22 ? ` / 22×${m.team1Cut22}` : ''})</span><br/>
            <strong>${escapeHtml(m.team2Name)}</strong>: ${m.team2Score.toLocaleString()} pts
            <span class="muted">(♦${m.team2Pure} / ♠${m.team2Impure}${m.team2Cut22 ? ` / 22×${m.team2Cut22}` : ''})</span>
            <div class="rounds">${roundDetails}</div>
          </td>
        </tr>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="${fr ? 'fr' : 'en'}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(fr ? 'Journal des Parties — Canasta Hand & Foot' : 'Match Log — Canasta Hand & Foot')}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; padding: 24px; max-width: 960px; margin: 0 auto; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .sub { color: #475569; font-size: 13px; margin-bottom: 18px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    .muted { color: #64748b; font-size: 11px; }
    .rounds { color: #475569; font-size: 11px; margin-top: 4px; }
  </style>
</head>
<body>
  <h1>${escapeHtml(fr ? 'Journal des Parties — Canasta Hand & Foot' : 'Match Log — Canasta Hand & Foot')}</h1>
  <div class="sub">JG Interactive Gaming · ${escapeHtml(dateStr)}${filterLabel ? ` · ${escapeHtml(filterLabel)}` : ''} · ${entries.length} ${fr ? 'partie(s)' : 'match(es)'}</div>
  <table>
    <thead>
      <tr>
        <th>${fr ? 'Date & Mode' : 'Date & Mode'}</th>
        <th>${fr ? 'Résultat' : 'Result'}</th>
        <th>${fr ? 'Équipes, Pointages & Manches' : 'Teams, Scores & Rounds'}</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || `<tr><td colspan="3">${fr ? 'Aucune partie enregistrée.' : 'No matches logged yet.'}</td></tr>`}
    </tbody>
  </table>
</body>
</html>`;
}
