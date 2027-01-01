import { signInAnonymously } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BotSkillLevel,
  Card,
  GameState,
  Language,
  MultiplayerFirstPlayerCutState,
  PlayerGender,
  SavedCustomPlayer,
  TeamId,
} from '../types/canasta';
import {
  createInitialRoundState,
  resolveCutPhase,
  shufflePersonalDeck,
} from '../engine/canastaRules';
import { resolveFirstPlayerCutAttempt } from '../engine/firstPlayerCut';
import {
  LeagueStats,
  recordMultiplayerMatchOnLeagueStats,
} from './botLeague';
import {
  getDefaultProfilesForLanguage,
  normalizeSkillAvatarId,
} from './players';
import {
  resolveBotPairTeamName,
  resolveTeamDisplayName,
  validateTableLineupNoDuplicates,
} from './savedTeams';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import { TableReactionKey } from '../components/TableReactionsBar';
import {
  applySeatReclaimInRoom,
  findReclaimableHumanSeat,
} from './multiplayerReconnect';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const STORAGE_ACTIVE_MP_SESSION_KEY = 'canasta_active_mp_session_v1';
export const STORAGE_RECENT_TOURNAMENTS_KEY = 'canasta_recent_tournaments_v1';

export type RoomStatus = 'LOBBY' | 'PLAYING' | 'PAUSED' | 'FINISHED' | 'CANCELLED';

export const STALE_HOST_SESSION_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface MultiplayerSeat {
  seatIndex: 0 | 1 | 2 | 3;
  teamId: TeamId;
  uid: string;
  name: string;
  gender: PlayerGender;
  avatarId: string;
  isBot: boolean;
  botSkill: BotSkillLevel;
  ready: boolean;
  /** Optional host-assigned human player name waiting to claim this seat on their phone */
  expectedPlayerName?: string;
  /** True when the host designated this seat for a real human friend (Bot fills in only if started early) */
  expectedHuman?: boolean;
}

export interface PendingGoOutRequest {
  requesterSeatIndex: 0 | 1 | 2 | 3;
  partnerSeatIndex: 0 | 1 | 2 | 3;
  requesterName: string;
  partnerHasThree: boolean;
}

export interface RoomReaction {
  id: string;
  reactionKey: TableReactionKey;
  senderUid: string;
  senderSeatIndex: 0 | 1 | 2 | 3;
  senderName: string;
  targetName?: string;
  cardRank?: string;
  sentAtMs: number;
}

export interface MultiplayerRoomDoc {
  roomCode: string;
  hostUid: string;
  status: RoomStatus;
  hostActive?: boolean;
  team1Name: string;
  team2Name: string;
  tournamentId: string;
  tournamentName: string;
  seats: MultiplayerSeat[];
  memberUids: string[];
  gameVersion: number;
  state: GameState | null;
  pendingGoOutRequest: PendingGoOutRequest | null;
  lastReaction?: RoomReaction | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MultiplayerTournamentDoc {
  tournamentId: string;
  name: string;
  ownerUid: string;
  matchesRecorded: number;
  recordedMatchIds: string[];
  stats: LeagueStats<'multiplayer'>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActiveMultiplayerSession {
  roomCode: string;
  uid: string;
  seatIndex: 0 | 1 | 2 | 3;
  playerName: string;
  tournamentId: string;
  tournamentName: string;
}

export interface RecentTournamentEntry {
  tournamentId: string;
  name: string;
  matchesRecorded: number;
  lastPlayedAt: number;
}

export interface SeatPerspective {
  mySeatIndex: 0 | 1 | 2 | 3;
  partnerSeatIndex: 0 | 1 | 2 | 3;
  leftOppSeatIndex: 0 | 1 | 2 | 3;
  rightOppSeatIndex: 0 | 1 | 2 | 3;
  myTeamId: TeamId;
  oppTeamId: TeamId;
}

export class AnonymousAuthDisabledError extends Error {
  constructor() {
    super('ANONYMOUS_AUTH_DISABLED');
    this.name = 'AnonymousAuthDisabledError';
  }
}

export function generateRoomCode(length = 4): string {
  const safeLen = Math.max(4, Math.min(6, length));
  let out = '';
  for (let i = 0; i < safeLen; i++) {
    const idx = Math.floor(Math.random() * ROOM_CODE_ALPHABET.length);
    out += ROOM_CODE_ALPHABET[idx];
  }
  return out;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z2-9]/g, '')
    .slice(0, 6);
}

export function isValidRoomCodeClient(code: string): boolean {
  return /^[A-Z2-9]{4,6}$/.test(code);
}

export function slugifyTournamentName(raw: string): string {
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return clean.length >= 2 ? clean : '';
}

/**
 * Accent- and case-insensitive normalization used to match a friend's phone
 * against a host-reserved human seat (e.g. "Jolène" matches "Jolene").
 */
export function normalizePlayerNameForMatch(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function buildPlayerInviteUrl(
  roomCode: string,
  seatIndex?: 0 | 1 | 2 | 3,
  playerName?: string
): string {
  const code = normalizeRoomCode(roomCode);
  const base =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://canasta-hand-foot.app/';
  const params = new URLSearchParams();
  params.set('join', code);
  if (seatIndex !== undefined) {
    params.set('seat', String(seatIndex));
  }
  const cleanPlayer = (playerName || '').trim().slice(0, 18);
  if (cleanPlayer) {
    params.set('player', cleanPlayer);
  }
  return `${base}?${params.toString()}`;
}

export function getSeatPerspective(seatIndex: 0 | 1 | 2 | 3): SeatPerspective {
  const partnerSeatIndex = ((seatIndex + 2) % 4) as 0 | 1 | 2 | 3;
  const leftOppSeatIndex = ((seatIndex + 1) % 4) as 0 | 1 | 2 | 3;
  const rightOppSeatIndex = ((seatIndex + 3) % 4) as 0 | 1 | 2 | 3;
  const myTeamId: TeamId = seatIndex % 2 === 0 ? 'team1' : 'team2';
  const oppTeamId: TeamId = myTeamId === 'team1' ? 'team2' : 'team1';
  return {
    mySeatIndex: seatIndex,
    partnerSeatIndex,
    leftOppSeatIndex,
    rightOppSeatIndex,
    myTeamId,
    oppTeamId,
  };
}

export function getRoomTimestampMs(ts: unknown): number {
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts && typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      return maybe.toMillis();
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
      return maybe.seconds * 1000;
    }
  }
  return 0;
}

export function isRoomInProgress(room: Pick<MultiplayerRoomDoc, 'status'>): boolean {
  return room.status === 'LOBBY' || room.status === 'PLAYING' || room.status === 'PAUSED';
}

export function isRoomReactivatedForGuest(
  room: Pick<MultiplayerRoomDoc, 'status' | 'hostActive' | 'updatedAt'>,
  nowMs: number = Date.now()
): boolean {
  if (room.status !== 'PLAYING' && room.status !== 'LOBBY') {
    return false;
  }
  if (room.hostActive === false) {
    return false;
  }
  const updatedMs = getRoomTimestampMs(room.updatedAt);
  if (updatedMs > 0 && nowMs - updatedMs > STALE_HOST_SESSION_MS) {
    return false;
  }
  return true;
}

export function sortInProgressRooms(
  rooms: readonly MultiplayerRoomDoc[],
  viewerUid: string,
  nowMs: number = Date.now()
): MultiplayerRoomDoc[] {
  return rooms
    .filter((r) => isRoomInProgress(r))
    .slice()
    .sort((a, b) => {
      const aIsHost = a.hostUid === viewerUid;
      const bIsHost = b.hostUid === viewerUid;
      const aLive = aIsHost
        ? a.status === 'PLAYING' && a.hostActive !== false
        : isRoomReactivatedForGuest(a, nowMs);
      const bLive = bIsHost
        ? b.status === 'PLAYING' && b.hostActive !== false
        : isRoomReactivatedForGuest(b, nowMs);
      if (aLive !== bLive) return aLive ? -1 : 1;
      const aMs = getRoomTimestampMs(a.updatedAt) || getRoomTimestampMs(a.createdAt);
      const bMs = getRoomTimestampMs(b.updatedAt) || getRoomTimestampMs(b.createdAt);
      return bMs - aMs;
    });
}

export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export interface InitialBotSeatPreference {
  name: string;
  gender: PlayerGender;
  avatarId: string;
  botSkill: BotSkillLevel;
  /** When true, marks this seat as reserved for a real human friend with this exact roster name */
  expectedHuman?: boolean;
}

export function getFallbackBotSeat(
  seatIndex: 0 | 1 | 2 | 3,
  lang: Language = 'en',
  botSkill: BotSkillLevel = 'intermediate',
  excludeNames: readonly string[] = []
): MultiplayerSeat {
  const defaults = getDefaultProfilesForLanguage(lang);
  const excluded = new Set(excludeNames.map((n) => n.trim().toLowerCase()).filter(Boolean));
  let pick = defaults[(seatIndex + 4) % defaults.length];
  if (pick && excluded.has(pick.name.trim().toLowerCase())) {
    const alternative = defaults.find((d) => !excluded.has(d.name.trim().toLowerCase()));
    if (alternative) pick = alternative;
  }
  const gender: PlayerGender = pick?.gender === 'female' ? 'female' : 'male';
  const skill: BotSkillLevel = pick?.skillLevel ?? botSkill;
  return {
    seatIndex,
    teamId: seatIndex % 2 === 0 ? 'team1' : 'team2',
    uid: '',
    name: (pick?.name || `Bot ${seatIndex + 1}`).slice(0, 18),
    gender,
    avatarId: normalizeSkillAvatarId(pick?.defaultAvatarId, gender, skill),
    isBot: true,
    botSkill: skill,
    ready: true,
  };
}

export function createInitialRoomSeats(
  hostUid: string,
  hostName: string,
  hostGender: PlayerGender,
  hostAvatarId: string,
  lang: Language = 'en',
  initialBotPreferences?: Partial<Record<1 | 2 | 3, InitialBotSeatPreference>>
): MultiplayerSeat[] {
  const cleanName = hostName.trim().slice(0, 18) || 'Host';
  const safeAvatar = normalizeSkillAvatarId(hostAvatarId, hostGender, 'intermediate');
  const usedNames: string[] = [cleanName];

  const buildBotSeat = (seatIndex: 1 | 2 | 3): MultiplayerSeat => {
    const pref = initialBotPreferences?.[seatIndex];
    if (pref && pref.name.trim()) {
      const prefName = pref.name.trim().slice(0, 18);
      if (!usedNames.some((u) => normalizePlayerNameForMatch(u) === normalizePlayerNameForMatch(prefName))) {
        usedNames.push(prefName);
        const prefGender: PlayerGender = pref.gender === 'female' ? 'female' : 'male';
        return {
          seatIndex,
          teamId: seatIndex % 2 === 0 ? 'team1' : 'team2',
          uid: '',
          name: prefName,
          gender: prefGender,
          avatarId: normalizeSkillAvatarId(pref.avatarId, prefGender, pref.botSkill),
          isBot: true,
          botSkill: pref.botSkill,
          ready: true,
          ...(pref.expectedHuman
            ? { expectedPlayerName: prefName, expectedHuman: true }
            : {}),
        };
      }
    }
    const fallback = getFallbackBotSeat(seatIndex, lang, 'intermediate', usedNames);
    usedNames.push(fallback.name);
    return fallback;
  };

  return [
    {
      seatIndex: 0,
      teamId: 'team1',
      uid: hostUid,
      name: cleanName,
      gender: hostGender,
      avatarId: safeAvatar,
      isBot: false,
      botSkill: 'intermediate',
      ready: true,
      expectedPlayerName: cleanName,
      expectedHuman: true,
    },
    buildBotSeat(1),
    buildBotSeat(2),
    buildBotSeat(3),
  ];
}

/**
 * Rotates seats 1, 2, 3 around seat 0 so players at the table switch partners and teams in 1 tap.
 * (Team 1 = seats 0 & 2; Team 2 = seats 1 & 3)
 */
export function rotateLobbyPartnerSeats(seats: readonly MultiplayerSeat[]): MultiplayerSeat[] {
  if (seats.length !== 4) return seats.map((s) => ({ ...s }));
  const s0 = { ...seats[0], seatIndex: 0 as const, teamId: 'team1' as TeamId };
  const s1 = { ...seats[2], seatIndex: 1 as const, teamId: 'team2' as TeamId };
  const s2 = { ...seats[3], seatIndex: 2 as const, teamId: 'team1' as TeamId };
  const s3 = { ...seats[1], seatIndex: 3 as const, teamId: 'team2' as TeamId };
  return [s0, s1, s2, s3];
}

export function computeMemberUids(hostUid: string, seats: readonly MultiplayerSeat[]): string[] {
  const unique = new Set<string>();
  unique.add(hostUid);
  for (const s of seats) {
    if (!s.isBot && s.uid && s.uid.trim()) {
      unique.add(s.uid.trim());
    }
  }
  return Array.from(unique).slice(0, 4);
}

export function claimSeatInRoom(
  seats: readonly MultiplayerSeat[],
  hostUid: string,
  uid: string,
  playerName: string,
  gender: PlayerGender,
  avatarId: string,
  preferredSeatIndex?: 0 | 1 | 2 | 3,
  lang: Language = 'en',
  options?: { useExpectedIdentity?: boolean }
): { seats: MultiplayerSeat[]; memberUids: string[]; seatIndex: 0 | 1 | 2 | 3 } | null {
  const cleanName = playerName.trim().slice(0, 18) || 'Player';
  const cleanNorm = normalizePlayerNameForMatch(cleanName);
  const safeAvatar = normalizeSkillAvatarId(avatarId, gender, 'intermediate');
  const nextSeats: MultiplayerSeat[] = seats.map((s) => ({ ...s }));

  const currentIdx = nextSeats.findIndex((s) => !s.isBot && s.uid === uid);

  let targetIdx: number = -1;
  if (preferredSeatIndex !== undefined) {
    const target = nextSeats[preferredSeatIndex];
    if (!target) return null;
    if (target.isBot || target.uid === uid) {
      targetIdx = preferredSeatIndex;
    } else {
      return null;
    }
  } else if (currentIdx >= 0) {
    targetIdx = currentIdx;
  } else {
    // 1. First, automatically match an open reserved human seat whose expected name matches the joining friend
    const expectedMatchIdx = nextSeats.findIndex(
      (s) =>
        s.isBot &&
        s.expectedPlayerName &&
        normalizePlayerNameForMatch(s.expectedPlayerName) === cleanNorm
    );
    if (expectedMatchIdx >= 0) {
      targetIdx = expectedMatchIdx;
    } else {
      // 2. Next, check any open bot seat whose roster name matches the joining friend
      const rosterMatchIdx = nextSeats.findIndex(
        (s) => s.isBot && normalizePlayerNameForMatch(s.name) === cleanNorm
      );
      if (rosterMatchIdx >= 0) {
        targetIdx = rosterMatchIdx;
      } else {
        // 3. Fallback: prefer partner seat (2) then opponents (1, 3)
        const joinOrder: (0 | 1 | 2 | 3)[] = [2, 1, 3, 0];
        for (const candidate of joinOrder) {
          if (nextSeats[candidate]?.isBot) {
            targetIdx = candidate;
            break;
          }
        }
      }
    }
  }

  if (targetIdx < 0) return null;

  const targetSeat = nextSeats[targetIdx];
  const matchedExpected =
    Boolean(targetSeat.expectedPlayerName) &&
    (options?.useExpectedIdentity === true ||
      normalizePlayerNameForMatch(targetSeat.expectedPlayerName!) === cleanNorm);
  const finalName = matchedExpected ? targetSeat.expectedPlayerName! : cleanName;
  const finalNorm = normalizePlayerNameForMatch(finalName);

  // Prevent two different human players from sitting with the exact same name (especially across teams)
  const dupHuman = nextSeats.find(
    (s) => !s.isBot && s.uid !== uid && normalizePlayerNameForMatch(s.name) === finalNorm
  );
  if (dupHuman) {
    throw new Error('DUPLICATE_PLAYER_NAME');
  }

  if (currentIdx >= 0 && currentIdx !== targetIdx) {
    const prevSeat = nextSeats[currentIdx];
    const usedByOthers = nextSeats
      .filter((_, i) => i !== currentIdx)
      .map((s) => s.name)
      .concat([finalName]);
    if (
      prevSeat.expectedHuman &&
      prevSeat.expectedPlayerName &&
      normalizePlayerNameForMatch(prevSeat.expectedPlayerName) !== finalNorm
    ) {
      nextSeats[currentIdx] = {
        ...prevSeat,
        uid: '',
        name: prevSeat.expectedPlayerName,
        isBot: true,
        ready: true,
      };
    } else {
      nextSeats[currentIdx] = getFallbackBotSeat(
        currentIdx as 0 | 1 | 2 | 3,
        lang,
        'intermediate',
        usedByOthers
      );
    }
  }

  nextSeats[targetIdx] = {
    seatIndex: targetIdx as 0 | 1 | 2 | 3,
    teamId: targetIdx % 2 === 0 ? 'team1' : 'team2',
    uid,
    name: finalName,
    gender: matchedExpected && options?.useExpectedIdentity ? targetSeat.gender : gender,
    avatarId:
      matchedExpected && options?.useExpectedIdentity
        ? normalizeSkillAvatarId(targetSeat.avatarId, targetSeat.gender, 'intermediate')
        : safeAvatar,
    isBot: false,
    botSkill: 'intermediate',
    ready: true,
    ...(targetSeat.expectedPlayerName
      ? {
          expectedPlayerName: targetSeat.expectedPlayerName,
          expectedHuman: Boolean(targetSeat.expectedHuman),
        }
      : {}),
  };

  // Ensure no bot seat at the table shares the joining human's name
  for (let i = 0; i < nextSeats.length; i++) {
    if (
      i !== targetIdx &&
      nextSeats[i].isBot &&
      normalizePlayerNameForMatch(nextSeats[i].name) === finalNorm
    ) {
      const usedNames = nextSeats.filter((_, idx) => idx !== i).map((s) => s.name);
      nextSeats[i] = getFallbackBotSeat(i as 0 | 1 | 2 | 3, lang, nextSeats[i].botSkill, usedNames);
    }
  }

  return {
    seats: nextSeats,
    memberUids: computeMemberUids(hostUid, nextSeats),
    seatIndex: targetIdx as 0 | 1 | 2 | 3,
  };
}

export function releaseSeatInRoom(
  seats: readonly MultiplayerSeat[],
  hostUid: string,
  uid: string,
  lang: Language = 'en'
): { seats: MultiplayerSeat[]; memberUids: string[] } {
  const nextSeats = seats.map((s) => {
    if (!s.isBot && s.uid === uid && uid !== hostUid) {
      if (s.expectedHuman && s.expectedPlayerName) {
        return {
          ...s,
          uid: '',
          name: s.expectedPlayerName,
          isBot: true,
          ready: true,
        };
      }
      return getFallbackBotSeat(s.seatIndex, lang);
    }
    return { ...s };
  });
  return {
    seats: nextSeats,
    memberUids: computeMemberUids(hostUid, nextSeats),
  };
}

export function buildMultiplayerRoundState(
  room: Pick<MultiplayerRoomDoc, 'seats' | 'team1Name' | 'team2Name'>,
  _language: Language,
  roundNumber = 1,
  carryover?: {
    teamScores: Record<TeamId, number>;
    roundHistory: GameState['roundHistory'];
    starterIndex: number;
    round1StarterIndex?: number;
    maxRounds?: number;
  }
): GameState {
  const seat0 = room.seats[0];
  const seat1 = room.seats[1];
  const seat2 = room.seats[2];
  const seat3 = room.seats[3];

  const teamScores: Record<TeamId, number> = carryover?.teamScores ?? { team1: 0, team2: 0 };
  const roundHistory = carryover?.roundHistory ?? [];
  const starterIndex = carryover?.starterIndex ?? 0;

  const resolvedTeam1Name = resolveTeamDisplayName(
    room.team1Name,
    { name: seat0.name, isHuman: !seat0.isBot },
    { name: seat2.name, isHuman: !seat2.isBot },
    'Team 1'
  );
  const resolvedTeam2Name = resolveTeamDisplayName(
    room.team2Name,
    { name: seat1.name, isHuman: !seat1.isBot },
    { name: seat3.name, isHuman: !seat3.isBot },
    'Team 2'
  );

  const base = createInitialRoundState(
    roundNumber,
    teamScores,
    roundHistory,
    starterIndex,
    [seat1.name, seat2.name, seat3.name],
    {
      name: seat0.name,
      gender: seat0.gender,
      avatarId: seat0.avatarId,
    },
    {},
    [],
    {
      team1: resolvedTeam1Name,
      team2: resolvedTeam2Name,
    }
  );

  if (carryover?.round1StarterIndex !== undefined) {
    base.firstRoundStarterIndex = carryover.round1StarterIndex;
  }
  if (carryover?.maxRounds !== undefined) {
    base.maxRounds = carryover.maxRounds;
  }

  // Sync exact isHuman flags, avatars, genders, and bot skills from room seats
  base.players = base.players.map((p, idx) => {
    const seat = room.seats[idx];
    if (!seat) return p;
    return {
      ...p,
      name: seat.name,
      isHuman: !seat.isBot,
      gender: seat.gender,
      avatarId: seat.avatarId,
      skillLevel: seat.botSkill,
    };
  });

  return stripUndefinedDeep(base);
}

/**
 * Resolves authoritative lobby team names for a 4-seat multiplayer room:
 * - If BOTH seats on a team are pure AI bots (`isBot && !expectedHuman`), the team name
 *   ALWAYS matches the two bot players seated on that team (e.g. "Prince & Whitney").
 * - If either seat is a joined human OR reserved for an invited friend (`expectedHuman`),
 *   preserves the custom team name.
 */
export function resolveLobbyTeamNames(
  seats: readonly MultiplayerSeat[],
  rawTeam1Name: string,
  rawTeam2Name: string
): { team1Name: string; team2Name: string } {
  const s0 = seats[0];
  const s1 = seats[1];
  const s2 = seats[2];
  const s3 = seats[3];

  const t1AllBots = Boolean(s0?.isBot && !s0.expectedHuman && s2?.isBot && !s2.expectedHuman);
  const t2AllBots = Boolean(s1?.isBot && !s1.expectedHuman && s3?.isBot && !s3.expectedHuman);

  const team1Name = t1AllBots
    ? resolveBotPairTeamName(s0.name, s2.name)
    : rawTeam1Name.trim().slice(0, 24) || 'Team 1';
  const team2Name = t2AllBots
    ? resolveBotPairTeamName(s1.name, s3.name)
    : rawTeam2Name.trim().slice(0, 24) || 'Team 2';

  return { team1Name, team2Name };
}

/* ============================================================================
 * Local Session & Recent Tournaments Helpers
 * ========================================================================== */

export function loadActiveMultiplayerSession(): ActiveMultiplayerSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_ACTIVE_MP_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveMultiplayerSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      isValidRoomCodeClient(parsed.roomCode) &&
      typeof parsed.uid === 'string' &&
      typeof parsed.seatIndex === 'number' &&
      parsed.seatIndex >= 0 &&
      parsed.seatIndex <= 3
    ) {
      return {
        roomCode: parsed.roomCode,
        uid: parsed.uid,
        seatIndex: parsed.seatIndex as 0 | 1 | 2 | 3,
        playerName: typeof parsed.playerName === 'string' ? parsed.playerName : 'Player',
        tournamentId: typeof parsed.tournamentId === 'string' ? parsed.tournamentId : '',
        tournamentName: typeof parsed.tournamentName === 'string' ? parsed.tournamentName : '',
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function saveActiveMultiplayerSession(session: ActiveMultiplayerSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(STORAGE_ACTIVE_MP_SESSION_KEY);
    } else {
      window.localStorage.setItem(STORAGE_ACTIVE_MP_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

export function clearActiveMultiplayerSession(): void {
  saveActiveMultiplayerSession(null);
}

export function loadRecentTournaments(): RecentTournamentEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_RECENT_TOURNAMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is RecentTournamentEntry =>
          Boolean(x) &&
          typeof x.tournamentId === 'string' &&
          typeof x.name === 'string' &&
          typeof x.matchesRecorded === 'number'
      )
      .sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0))
      .slice(0, 12);
  } catch {
    return [];
  }
}

export function rememberRecentTournament(entry: RecentTournamentEntry): RecentTournamentEntry[] {
  const existing = loadRecentTournaments().filter((e) => e.tournamentId !== entry.tournamentId);
  const next = [entry, ...existing].slice(0, 12);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_RECENT_TOURNAMENTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

/* ============================================================================
 * Firebase Auth & Firestore Operations
 * ========================================================================== */

export async function ensureMultiplayerAuth(): Promise<string> {
  if (auth.currentUser?.uid) {
    return auth.currentUser.uid;
  }
  try {
    const cred = await signInAnonymously(auth);
    return cred.user.uid;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';
    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/admin-restricted-operation' ||
      code === 'auth/configuration-not-found'
    ) {
      throw new AnonymousAuthDisabledError();
    }
    throw err;
  }
}

export async function createMultiplayerRoom(params: {
  hostName: string;
  hostGender: PlayerGender;
  hostAvatarId: string;
  team1Name: string;
  team2Name: string;
  tournamentName?: string;
  initialBotPreferences?: Partial<Record<1 | 2 | 3, InitialBotSeatPreference>>;
  lang: Language;
}): Promise<{ room: MultiplayerRoomDoc; session: ActiveMultiplayerSession }> {
  const hostUid = await ensureMultiplayerAuth();
  const cleanTeam1 = params.team1Name.trim().slice(0, 24) || 'Team 1';
  const cleanTeam2 = params.team2Name.trim().slice(0, 24) || 'Team 2';
  const cleanTournamentName = (params.tournamentName || '').trim().slice(0, 32);
  const tournamentId = cleanTournamentName ? slugifyTournamentName(cleanTournamentName) : '';
  const seats = createInitialRoomSeats(
    hostUid,
    params.hostName,
    params.hostGender,
    params.hostAvatarId,
    params.lang,
    params.initialBotPreferences
  );
  const syncedTeamNames = resolveLobbyTeamNames(seats, cleanTeam1, cleanTeam2);
  const memberUids = [hostUid];

  for (let attempt = 0; attempt < 5; attempt++) {
    const roomCode = generateRoomCode(4);
    const path = `rooms/${roomCode}`;
    try {
      const ref = doc(db, 'rooms', roomCode);
      const existing = await getDoc(ref);
      if (existing.exists()) continue;

      const payload: MultiplayerRoomDoc = {
        roomCode,
        hostUid,
        status: 'LOBBY',
        hostActive: true,
        team1Name: syncedTeamNames.team1Name,
        team2Name: syncedTeamNames.team2Name,
        tournamentId,
        tournamentName: tournamentId ? cleanTournamentName : '',
        seats,
        memberUids,
        gameVersion: 0,
        state: null,
        pendingGoOutRequest: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, stripUndefinedDeep(payload));

      const session: ActiveMultiplayerSession = {
        roomCode,
        uid: hostUid,
        seatIndex: 0,
        playerName: seats[0].name,
        tournamentId,
        tournamentName: tournamentId ? cleanTournamentName : '',
      };
      saveActiveMultiplayerSession(session);
      if (tournamentId && cleanTournamentName) {
        rememberRecentTournament({
          tournamentId,
          name: cleanTournamentName,
          matchesRecorded: 0,
          lastPlayedAt: Date.now(),
        });
      }
      return { room: payload, session };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  throw new Error('Unable to generate an available room code. Please try again.');
}

export async function previewMultiplayerRoom(roomCode: string): Promise<MultiplayerRoomDoc> {
  await ensureMultiplayerAuth();
  const code = normalizeRoomCode(roomCode);
  if (!isValidRoomCodeClient(code)) {
    throw new Error('INVALID_ROOM_CODE');
  }
  const path = `rooms/${code}`;
  try {
    const snap = await getDoc(doc(db, 'rooms', code));
    if (!snap.exists()) {
      throw new Error('ROOM_NOT_FOUND');
    }
    const data = snap.data() as MultiplayerRoomDoc;
    if (data.status === 'CANCELLED') {
      throw new Error('ROOM_CANCELLED');
    }
    return data;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'INVALID_ROOM_CODE' ||
        error.message === 'ROOM_NOT_FOUND' ||
        error.message === 'ROOM_CANCELLED')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function joinMultiplayerRoom(params: {
  roomCode: string;
  playerName: string;
  gender: PlayerGender;
  avatarId: string;
  preferredSeatIndex?: 0 | 1 | 2 | 3;
  useExpectedIdentity?: boolean;
  lang: Language;
}): Promise<{ room: MultiplayerRoomDoc; session: ActiveMultiplayerSession }> {
  const uid = await ensureMultiplayerAuth();
  const code = normalizeRoomCode(params.roomCode);
  if (!isValidRoomCodeClient(code)) {
    throw new Error('INVALID_ROOM_CODE');
  }
  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);

  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('ROOM_NOT_FOUND');
      }
      const data = snap.data() as MultiplayerRoomDoc;

      if (data.status === 'CANCELLED') {
        throw new Error('ROOM_CANCELLED');
      }

      // Instant reconnect if this user is already seated in this room
      const existingSeat = data.seats.find((s) => !s.isBot && s.uid === uid);
      if (existingSeat) {
        const isHostUser = uid === data.hostUid;
        if (!isHostUser && (data.status === 'PAUSED' || !isRoomReactivatedForGuest(data))) {
          throw new Error('WAITING_FOR_HOST_RESUME');
        }
        // If the host rejoins their own paused table via room code, reactivate it immediately
        if (isHostUser && (data.status === 'PAUSED' || data.hostActive === false)) {
          const nextStatus: RoomStatus = data.state ? 'PLAYING' : 'LOBBY';
          tx.update(ref, {
            status: nextStatus,
            hostActive: true,
            updatedAt: serverTimestamp(),
          });
          return {
            room: {
              ...data,
              status: nextStatus,
              hostActive: true,
            },
            seatIndex: existingSeat.seatIndex,
          };
        }
        // If reconnecting while still in LOBBY and player updated their name/avatar, sync it
        const incomingCleanName = params.playerName.trim().slice(0, 18);
        const incomingAvatar = normalizeSkillAvatarId(params.avatarId, params.gender, 'intermediate');
        if (
          data.status === 'LOBBY' &&
          incomingCleanName &&
          (existingSeat.name !== incomingCleanName ||
            existingSeat.gender !== params.gender ||
            existingSeat.avatarId !== incomingAvatar)
        ) {
          const updatedSeats = data.seats.map((s) =>
            s.seatIndex === existingSeat.seatIndex
              ? {
                  ...s,
                  name: incomingCleanName,
                  gender: params.gender,
                  avatarId: incomingAvatar,
                }
              : s
          );
          tx.update(ref, {
            seats: stripUndefinedDeep(updatedSeats),
            memberUids: computeMemberUids(data.hostUid, updatedSeats),
            updatedAt: serverTimestamp(),
          });
          return {
            room: { ...data, seats: updatedSeats },
            seatIndex: existingSeat.seatIndex,
          };
        }
        return {
          room: data,
          seatIndex: existingSeat.seatIndex,
        };
      }

      // Returning guest whose auth UID changed (e.g. iOS Safari/PWA relaunch) reclaims their
      // non-host human seat via the table code once the host has the match live.
      if (data.status === 'PLAYING' || data.status === 'PAUSED') {
        const reclaimMatch = findReclaimableHumanSeat(
          data.seats,
          data.hostUid,
          uid,
          params.playerName,
          params.preferredSeatIndex
        );
        if (reclaimMatch && reclaimMatch.kind === 'reclaim_seat') {
          if (data.status === 'PAUSED' || !isRoomReactivatedForGuest(data)) {
            throw new Error('WAITING_FOR_HOST_RESUME');
          }
          const reclaimed = applySeatReclaimInRoom(
            data.seats,
            data.hostUid,
            reclaimMatch.seatIndex,
            uid
          );
          if (reclaimed) {
            tx.update(ref, {
              seats: stripUndefinedDeep(reclaimed.seats),
              memberUids: reclaimed.memberUids,
              updatedAt: serverTimestamp(),
            });
            return {
              room: {
                ...data,
                seats: reclaimed.seats,
                memberUids: reclaimed.memberUids,
              },
              seatIndex: reclaimMatch.seatIndex,
            };
          }
        }
      }

      if (data.status !== 'LOBBY') {
        throw new Error('ROOM_ALREADY_STARTED');
      }

      const claimed = claimSeatInRoom(
        data.seats,
        data.hostUid,
        uid,
        params.playerName,
        params.gender,
        params.avatarId,
        params.preferredSeatIndex,
        params.lang,
        { useExpectedIdentity: params.useExpectedIdentity }
      );
      if (!claimed) {
        throw new Error('ROOM_FULL');
      }

      tx.update(ref, {
        seats: stripUndefinedDeep(claimed.seats),
        memberUids: claimed.memberUids,
        updatedAt: serverTimestamp(),
      });

      return {
        room: {
          ...data,
          seats: claimed.seats,
          memberUids: claimed.memberUids,
        },
        seatIndex: claimed.seatIndex,
      };
    });

    const session: ActiveMultiplayerSession = {
      roomCode: code,
      uid,
      seatIndex: result.seatIndex,
      playerName: result.room.seats[result.seatIndex]?.name || params.playerName.trim().slice(0, 18),
      tournamentId: result.room.tournamentId || '',
      tournamentName: result.room.tournamentName || '',
    };
    saveActiveMultiplayerSession(session);
    if (session.tournamentId && session.tournamentName) {
      rememberRecentTournament({
        tournamentId: session.tournamentId,
        name: session.tournamentName,
        matchesRecorded: 0,
        lastPlayedAt: Date.now(),
      });
    }
    return { room: result.room, session };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'ROOM_NOT_FOUND' ||
        error.message === 'ROOM_ALREADY_STARTED' ||
        error.message === 'ROOM_FULL' ||
        error.message === 'ROOM_CANCELLED' ||
        error.message === 'WAITING_FOR_HOST_RESUME' ||
        error.message === 'DUPLICATE_PLAYER_NAME')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function switchRoomSeat(params: {
  roomCode: string;
  seatIndex: 0 | 1 | 2 | 3;
  playerName: string;
  gender: PlayerGender;
  avatarId: string;
  lang: Language;
}): Promise<0 | 1 | 2 | 3> {
  const uid = await ensureMultiplayerAuth();
  const code = normalizeRoomCode(params.roomCode);
  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);

  try {
    const newSeat = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('ROOM_NOT_FOUND');
      const data = snap.data() as MultiplayerRoomDoc;
      if (data.status !== 'LOBBY') throw new Error('ROOM_ALREADY_STARTED');

      const claimed = claimSeatInRoom(
        data.seats,
        data.hostUid,
        uid,
        params.playerName,
        params.gender,
        params.avatarId,
        params.seatIndex,
        params.lang
      );
      if (!claimed) throw new Error('SEAT_TAKEN');

      tx.update(ref, {
        seats: stripUndefinedDeep(claimed.seats),
        memberUids: claimed.memberUids,
        updatedAt: serverTimestamp(),
      });
      return claimed.seatIndex;
    });

    const cur = loadActiveMultiplayerSession();
    if (cur && cur.roomCode === code) {
      saveActiveMultiplayerSession({ ...cur, seatIndex: newSeat });
    }
    return newSeat;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'ROOM_NOT_FOUND' ||
        error.message === 'ROOM_ALREADY_STARTED' ||
        error.message === 'SEAT_TAKEN')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRoomLobbySettings(
  roomCode: string,
  patch: {
    team1Name?: string;
    team2Name?: string;
    tournamentName?: string;
    seats?: MultiplayerSeat[];
  }
): Promise<void> {
  const code = normalizeRoomCode(roomCode);
  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.team1Name !== undefined) {
    payload.team1Name = patch.team1Name.trim().slice(0, 24) || 'Team 1';
  }
  if (patch.team2Name !== undefined) {
    payload.team2Name = patch.team2Name.trim().slice(0, 24) || 'Team 2';
  }
  if (patch.tournamentName !== undefined) {
    const clean = patch.tournamentName.trim().slice(0, 32);
    const slug = clean ? slugifyTournamentName(clean) : '';
    payload.tournamentId = slug;
    payload.tournamentName = slug ? clean : '';
  }
  if (patch.seats !== undefined) {
    payload.seats = stripUndefinedDeep(patch.seats);
  }
  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveMultiplayerRoom(roomCode: string, lang: Language = 'en'): Promise<void> {
  const uid = auth.currentUser?.uid;
  const code = normalizeRoomCode(roomCode);
  saveActiveMultiplayerSession(null);
  if (!uid || !isValidRoomCodeClient(code)) return;

  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as MultiplayerRoomDoc;
      if (data.status !== 'LOBBY' || uid === data.hostUid) return;
      const released = releaseSeatInRoom(data.seats, data.hostUid, uid, lang);
      tx.update(ref, {
        seats: stripUndefinedDeep(released.seats),
        memberUids: released.memberUids,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    // Non-fatal on leave
    console.warn('Could not release lobby seat cleanly:', error);
  }
}

export async function startMultiplayerMatch(
  room: MultiplayerRoomDoc,
  lang: Language
): Promise<GameState> {
  const dupCheck = validateTableLineupNoDuplicates(
    [room.seats[0]?.name ?? '', room.seats[2]?.name ?? ''],
    [room.seats[1]?.name ?? '', room.seats[3]?.name ?? '']
  );
  if (!dupCheck.ok) {
    throw new Error('DUPLICATE_PLAYER_NAME');
  }
  const path = `rooms/${room.roomCode}`;
  const initialState = buildMultiplayerRoundState(room, lang, 1);
  const syncedTeam1Name = (initialState.teamNames?.team1 || room.team1Name).trim().slice(0, 24) || 'Team 1';
  const syncedTeam2Name = (initialState.teamNames?.team2 || room.team2Name).trim().slice(0, 24) || 'Team 2';
  try {
    await updateDoc(doc(db, 'rooms', room.roomCode), {
      status: 'PLAYING',
      hostActive: true,
      team1Name: syncedTeam1Name,
      team2Name: syncedTeam2Name,
      gameVersion: 1,
      state: stripUndefinedDeep(initialState),
      pendingGoOutRequest: null,
      updatedAt: serverTimestamp(),
    });
    return initialState;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pauseMultiplayerRoom(roomCode: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  const code = normalizeRoomCode(roomCode);
  if (!uid || !isValidRoomCodeClient(code)) return;
  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as MultiplayerRoomDoc;
      if (data.hostUid !== uid) return;
      if (data.status === 'FINISHED' || data.status === 'CANCELLED') return;
      const nextStatus: RoomStatus = data.state ? 'PAUSED' : 'LOBBY';
      tx.update(ref, {
        status: nextStatus,
        hostActive: false,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resumeMultiplayerRoom(
  roomCode: string,
  otherHostedCodesToPause: readonly string[] = []
): Promise<{ room: MultiplayerRoomDoc; session: ActiveMultiplayerSession }> {
  const uid = await ensureMultiplayerAuth();
  const code = normalizeRoomCode(roomCode);
  if (!isValidRoomCodeClient(code)) {
    throw new Error('INVALID_ROOM_CODE');
  }
  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);

  try {
    const resumedRoom = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('ROOM_NOT_FOUND');
      const data = snap.data() as MultiplayerRoomDoc;
      if (data.status === 'CANCELLED') throw new Error('ROOM_CANCELLED');
      if (data.status === 'FINISHED') throw new Error('ROOM_ALREADY_FINISHED');
      if (data.hostUid !== uid) throw new Error('NOT_ROOM_HOST');

      const nextStatus: RoomStatus = data.state ? 'PLAYING' : 'LOBBY';
      tx.update(ref, {
        status: nextStatus,
        hostActive: true,
        updatedAt: serverTimestamp(),
      });

      return {
        ...data,
        status: nextStatus,
        hostActive: true,
      };
    });

    // Pause any other active rooms hosted by this user so guests only see the reactivated match highlighted
    const others = otherHostedCodesToPause
      .map((c) => normalizeRoomCode(c))
      .filter((c) => c && c !== code);
    if (others.length > 0) {
      void Promise.all(
        others.map((otherCode) =>
          pauseMultiplayerRoom(otherCode).catch((err) =>
            console.warn('Could not pause secondary hosted room:', otherCode, err)
          )
        )
      );
    }

    const hostSeat = resumedRoom.seats.find((s) => !s.isBot && s.uid === uid);
    const seatIndex: 0 | 1 | 2 | 3 = hostSeat ? hostSeat.seatIndex : 0;
    const session: ActiveMultiplayerSession = {
      roomCode: code,
      uid,
      seatIndex,
      playerName: resumedRoom.seats[seatIndex]?.name || 'Host',
      tournamentId: resumedRoom.tournamentId || '',
      tournamentName: resumedRoom.tournamentName || '',
    };
    saveActiveMultiplayerSession(session);
    return { room: resumedRoom, session };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'ROOM_NOT_FOUND' ||
        error.message === 'ROOM_CANCELLED' ||
        error.message === 'ROOM_ALREADY_FINISHED' ||
        error.message === 'NOT_ROOM_HOST')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelMultiplayerRoom(roomCode: string): Promise<void> {
  const uid = await ensureMultiplayerAuth();
  const code = normalizeRoomCode(roomCode);
  if (!isValidRoomCodeClient(code)) return;
  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as MultiplayerRoomDoc;
      if (data.hostUid !== uid) throw new Error('NOT_ROOM_HOST');
      if (data.status === 'FINISHED' || data.status === 'CANCELLED') return;
      tx.update(ref, {
        status: 'CANCELLED',
        hostActive: false,
        updatedAt: serverTimestamp(),
      });
    });
    const cur = loadActiveMultiplayerSession();
    if (cur && cur.roomCode === code) {
      clearActiveMultiplayerSession();
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'NOT_ROOM_HOST') {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToMyInProgressRooms(
  onRooms: (rooms: MultiplayerRoomDoc[], viewerUid: string) => void,
  onError?: (err: Error) => void
): () => void {
  let cancelled = false;
  let unsubSnapshot: (() => void) | null = null;

  void ensureMultiplayerAuth()
    .then((uid) => {
      if (cancelled) return;
      const q = query(
        collection(db, 'rooms'),
        where('memberUids', 'array-contains', uid),
        limit(50)
      );
      unsubSnapshot = onSnapshot(
        q,
        (snap) => {
          const all = snap.docs.map((d) => d.data() as MultiplayerRoomDoc);
          onRooms(sortInProgressRooms(all, uid), uid);
        },
        (error) => {
          console.error('In-progress rooms listener error:', error);
          if (onError) {
            onError(error instanceof Error ? error : new Error(String(error)));
          } else {
            handleFirestoreError(error, OperationType.LIST, 'rooms');
          }
        }
      );
    })
    .catch((err) => {
      if (cancelled) return;
      if (onError) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    });

  return () => {
    cancelled = true;
    if (unsubSnapshot) {
      unsubSnapshot();
      unsubSnapshot = null;
    }
  };
}

export async function rejoinOrResumeMultiplayerRoom(params: {
  roomCode: string;
  playerName: string;
  gender: PlayerGender;
  avatarId: string;
  preferredSeatIndex?: 0 | 1 | 2 | 3;
  lang: Language;
}): Promise<{ room: MultiplayerRoomDoc; session: ActiveMultiplayerSession }> {
  const uid = await ensureMultiplayerAuth();
  const code = normalizeRoomCode(params.roomCode);
  if (!isValidRoomCodeClient(code)) {
    throw new Error('INVALID_ROOM_CODE');
  }
  const latest = await previewMultiplayerRoom(code);
  if (latest.status === 'FINISHED') {
    throw new Error('ROOM_ALREADY_FINISHED');
  }
  if (latest.hostUid === uid) {
    return resumeMultiplayerRoom(code);
  }
  return joinMultiplayerRoom({
    roomCode: code,
    playerName: params.playerName,
    gender: params.gender,
    avatarId: params.avatarId,
    preferredSeatIndex: params.preferredSeatIndex,
    lang: params.lang,
  });
}

export async function pushRoomGameState(
  roomCode: string,
  nextState: GameState,
  pendingGoOutRequest: PendingGoOutRequest | null = null
): Promise<void> {
  const code = normalizeRoomCode(roomCode);
  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);
  const cleanState = stripUndefinedDeep(nextState);
  const cleanReq = pendingGoOutRequest ? stripUndefinedDeep(pendingGoOutRequest) : null;
  const nextStatus: RoomStatus = nextState.status === 'GAME_OVER' ? 'FINISHED' : 'PLAYING';

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('ROOM_NOT_FOUND');
      }
      const data = snap.data() as MultiplayerRoomDoc;
      if (data.status === 'PAUSED') {
        throw new Error('ROOM_PAUSED');
      }
      if (data.status === 'CANCELLED') {
        throw new Error('ROOM_CANCELLED');
      }
      if (data.status !== 'PLAYING') {
        return;
      }
      tx.update(ref, {
        status: nextStatus,
        gameVersion: (typeof data.gameVersion === 'number' ? data.gameVersion : 0) + 1,
        state: cleanState,
        pendingGoOutRequest: cleanReq,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'ROOM_NOT_FOUND' ||
        error.message === 'ROOM_PAUSED' ||
        error.message === 'ROOM_CANCELLED')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendRoomReaction(params: {
  roomCode: string;
  reactionKey: TableReactionKey;
  seatIndex: 0 | 1 | 2 | 3;
  senderName: string;
  targetName?: string | null;
  cardRank?: string | null;
}): Promise<RoomReaction | null> {
  const uid = auth.currentUser?.uid;
  const code = normalizeRoomCode(params.roomCode);
  if (!uid || !isValidRoomCodeClient(code)) return null;
  const cleanName = params.senderName.trim().slice(0, 18) || 'Player';
  const cleanTarget = params.targetName?.trim().slice(0, 18) || '';
  const cleanCardRank = params.cardRank?.trim().slice(0, 2) || '';
  const reaction: RoomReaction = {
    id: `rx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    reactionKey: params.reactionKey,
    senderUid: uid,
    senderSeatIndex: params.seatIndex,
    senderName: cleanName,
    ...(cleanTarget ? { targetName: cleanTarget } : {}),
    ...(cleanCardRank ? { cardRank: cleanCardRank } : {}),
    sentAtMs: Date.now(),
  };
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      lastReaction: reaction,
      updatedAt: serverTimestamp(),
    });
    return reaction;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/* ============================================================================
 * Synced Multi-Human Cut-22 & Cut-for-First-Player Reducers + Transactions
 * ========================================================================== */

export function createInitialMpFirstPlayerCutState(): MultiplayerFirstPlayerCutState {
  return {
    stage: 'AWAITING_CUTS',
    attemptNumber: 1,
    activeContenders: [0, 1, 2, 3],
    submissions: {},
    usedCardIdsByPlayer: {},
    lastRevealedByPlayer: {},
    latestAttempt: null,
  };
}

export function applyMultiplayerShuffleDeck(
  state: GameState,
  seatIndex: 0 | 1 | 2 | 3
): GameState {
  if (state.status !== 'CUT_DECK' || (state.cutResults && state.cutResults.length === 4)) {
    return state;
  }
  const next = structuredClone(state) as GameState;
  const player = next.players[seatIndex];
  if (!player) return state;
  player.personalDeck = shufflePersonalDeck(player.personalDeck);
  return stripUndefinedDeep(next);
}

export function applyMultiplayerCut22Submission(
  state: GameState,
  seatIndex: 0 | 1 | 2 | 3,
  cutCount: number
): GameState {
  if (state.status !== 'CUT_DECK' || (state.cutResults && state.cutResults.length === 4)) {
    return state;
  }
  const next = structuredClone(state) as GameState;
  const submissions: Record<string, number> = { ...(next.mpCut22Submissions ?? {}) };
  const clamped = Math.max(10, Math.min(34, Math.round(cutCount)));
  submissions[String(seatIndex)] = clamped;
  next.mpCut22Submissions = submissions;

  const humanSeatIndices = next.players
    .map((p, idx) => (p.isHuman ? idx : -1))
    .filter((idx) => idx >= 0);

  const allHumansSubmitted =
    humanSeatIndices.length > 0 &&
    humanSeatIndices.every((idx) => typeof submissions[String(idx)] === 'number');

  if (!allHumansSubmitted) {
    return stripUndefinedDeep(next);
  }

  const numericMap: Record<number, number> = {};
  for (const [k, v] of Object.entries(submissions)) {
    const idx = Number(k);
    if (Number.isInteger(idx) && idx >= 0 && idx <= 3 && typeof v === 'number') {
      numericMap[idx] = v;
    }
  }

  const resolved = resolveCutPhase(next, numericMap);
  resolved.mpCut22Submissions = submissions;
  if (resolved.roundNumber === 1) {
    resolved.mpFirstPlayerCut = createInitialMpFirstPlayerCutState();
  } else {
    resolved.mpFirstPlayerCut = null;
  }
  return stripUndefinedDeep(resolved);
}

export function applyMultiplayerFirstPlayerCutSubmission(
  state: GameState,
  seatIndex: 0 | 1 | 2 | 3,
  cutIndex: number,
  rng?: () => number
): GameState {
  if (
    state.status !== 'CUT_DECK' ||
    state.roundNumber !== 1 ||
    !state.cutResults ||
    state.cutResults.length !== 4
  ) {
    return state;
  }

  const next = structuredClone(state) as GameState;
  const fp: MultiplayerFirstPlayerCutState = next.mpFirstPlayerCut
    ? structuredClone(next.mpFirstPlayerCut)
    : createInitialMpFirstPlayerCutState();

  if (fp.stage === 'RESOLVED') {
    return state;
  }

  const submissions: Record<string, number> = { ...(fp.submissions ?? {}) };
  if (fp.activeContenders.includes(seatIndex) && next.players[seatIndex]?.isHuman) {
    const deckLen = Math.max(1, next.players[seatIndex].personalDeck.length);
    const clampedIdx = Math.max(0, Math.min(deckLen - 1, Math.trunc(cutIndex)));
    submissions[String(seatIndex)] = clampedIdx;
  }
  fp.submissions = submissions;

  const humanContenders = fp.activeContenders.filter((idx) => next.players[idx]?.isHuman);
  const allHumanContendersReady = humanContenders.every(
    (idx) => typeof submissions[String(idx)] === 'number'
  );

  if (!allHumanContendersReady) {
    next.mpFirstPlayerCut = fp;
    return stripUndefinedDeep(next);
  }

  const cutIndicesByPlayer: Record<number, number> = {};
  for (const idx of humanContenders) {
    const submitted = submissions[String(idx)];
    if (typeof submitted === 'number') {
      cutIndicesByPlayer[idx] = submitted;
    }
  }

  const usedByNum: Record<number, string[]> = {};
  for (const [k, ids] of Object.entries(fp.usedCardIdsByPlayer ?? {})) {
    const num = Number(k);
    if (Number.isInteger(num)) {
      usedByNum[num] = [...ids];
    }
  }

  const result = resolveFirstPlayerCutAttempt({
    personalDecks: next.players.map((p) => p.personalDeck),
    activeIndices: fp.activeContenders,
    cutIndicesByPlayer,
    attemptNumber: fp.attemptNumber,
    usedCardIdsByPlayer: usedByNum,
    rng,
  });

  const nextUsed: Record<string, string[]> = { ...(fp.usedCardIdsByPlayer ?? {}) };
  const nextRevealed: Record<string, Card> = { ...(fp.lastRevealedByPlayer ?? {}) };
  for (const d of result.draws) {
    const key = String(d.playerIndex);
    nextUsed[key] = [...(nextUsed[key] ?? []), d.card.id];
    nextRevealed[key] = d.card;
  }

  fp.usedCardIdsByPlayer = nextUsed;
  fp.lastRevealedByPlayer = nextRevealed;
  fp.latestAttempt = result;
  fp.submissions = {};

  if (result.status === 'tie') {
    fp.stage = 'TIE_BREAK';
    fp.attemptNumber = fp.attemptNumber + 1;
    fp.activeContenders = result.tiedIndices;
  } else {
    fp.stage = 'RESOLVED';
    fp.activeContenders = [];
  }

  next.mpFirstPlayerCut = fp;
  return stripUndefinedDeep(next);
}

export function applyMultiplayerStartRoundAfterCut(
  state: GameState,
  winnerPlayerIndex?: number
): GameState {
  if (state.status !== 'CUT_DECK' || !state.cutResults || state.cutResults.length !== 4) {
    return state;
  }
  const next = structuredClone(state) as GameState;
  if (next.roundNumber === 1) {
    const resolvedWinner =
      next.mpFirstPlayerCut?.latestAttempt?.status === 'winner' &&
      typeof next.mpFirstPlayerCut.latestAttempt.winnerIndex === 'number'
        ? next.mpFirstPlayerCut.latestAttempt.winnerIndex
        : typeof winnerPlayerIndex === 'number'
          ? winnerPlayerIndex
          : 0;
    const safeWinner = ((Math.trunc(resolvedWinner) % 4) + 4) % 4;
    const starterName = next.players[safeWinner]?.name ?? next.players[0]?.name ?? 'Player';
    next.status = 'PLAYING';
    next.currentPlayerIndex = safeWinner;
    next.dealerOffset = safeWinner;
    next.firstRoundStarterIndex = safeWinner;
    next.lastActionText = `Round 1 started! ${starterName} won the high-card cut and plays first.`;
    next.lastActionTextFr = `Manche 1 commencée ! ${starterName} a gagné la coupe et commence la partie.`;
    return stripUndefinedDeep(next);
  }
  next.status = 'PLAYING';
  return stripUndefinedDeep(next);
}

async function mutateRoomGameStateAtomic(
  roomCode: string,
  mutator: (currentState: GameState) => GameState
): Promise<GameState | null> {
  const code = normalizeRoomCode(roomCode);
  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);
  let resultingState: GameState | null = null;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as MultiplayerRoomDoc;
      if (data.status !== 'PLAYING' || !data.state) return;
      const updated = mutator(data.state);
      resultingState = updated;
      const cleanState = stripUndefinedDeep(updated);
      const nextStatus: RoomStatus = updated.status === 'GAME_OVER' ? 'FINISHED' : 'PLAYING';
      tx.update(ref, {
        status: nextStatus,
        gameVersion: (typeof data.gameVersion === 'number' ? data.gameVersion : 0) + 1,
        state: cleanState,
        updatedAt: serverTimestamp(),
      });
    });
    return resultingState;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function shuffleMultiplayerPersonalDeck(
  roomCode: string,
  seatIndex: 0 | 1 | 2 | 3
): Promise<GameState | null> {
  return mutateRoomGameStateAtomic(roomCode, (current) =>
    applyMultiplayerShuffleDeck(current, seatIndex)
  );
}

export async function submitMultiplayerCut22(
  roomCode: string,
  seatIndex: 0 | 1 | 2 | 3,
  cutCount: number
): Promise<GameState | null> {
  return mutateRoomGameStateAtomic(roomCode, (current) =>
    applyMultiplayerCut22Submission(current, seatIndex, cutCount)
  );
}

export async function submitMultiplayerFirstPlayerCut(
  roomCode: string,
  seatIndex: 0 | 1 | 2 | 3,
  cutIndex: number
): Promise<GameState | null> {
  return mutateRoomGameStateAtomic(roomCode, (current) =>
    applyMultiplayerFirstPlayerCutSubmission(current, seatIndex, cutIndex)
  );
}

export async function startMultiplayerRoundAfterCut(
  roomCode: string,
  winnerPlayerIndex?: number
): Promise<GameState | null> {
  return mutateRoomGameStateAtomic(roomCode, (current) =>
    applyMultiplayerStartRoundAfterCut(current, winnerPlayerIndex)
  );
}

export function subscribeToRoom(
  roomCode: string,
  onRoom: (room: MultiplayerRoomDoc | null) => void,
  onError?: (err: Error) => void
): () => void {
  const code = normalizeRoomCode(roomCode);
  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
        return;
      }
      onRoom(snap.data() as MultiplayerRoomDoc);
    },
    (error) => {
      console.error('Room listener error:', error);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

/* ============================================================================
 * Shared Multi-Session Tournament Standings
 * ========================================================================== */

export async function loadSharedTournament(
  rawNameOrSlug: string
): Promise<MultiplayerTournamentDoc | null> {
  const slug = slugifyTournamentName(rawNameOrSlug);
  if (!slug) return null;
  await ensureMultiplayerAuth();
  const path = `tournaments/${slug}`;
  try {
    const snap = await getDoc(doc(db, 'tournaments', slug));
    if (!snap.exists()) return null;
    const data = snap.data() as MultiplayerTournamentDoc;
    rememberRecentTournament({
      tournamentId: data.tournamentId,
      name: data.name,
      matchesRecorded: data.matchesRecorded || 0,
      lastPlayedAt: Date.now(),
    });
    return data;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function recordMatchToSharedTournament(params: {
  tournamentId: string;
  tournamentName: string;
  matchId: string;
  game: GameState;
  customPlayers?: readonly SavedCustomPlayer[];
}): Promise<MultiplayerTournamentDoc | null> {
  const slug = slugifyTournamentName(params.tournamentId || params.tournamentName);
  if (!slug || params.game.status !== 'GAME_OVER') return null;

  const uid = await ensureMultiplayerAuth();
  const displayName = (params.tournamentName || slug).trim().slice(0, 32);
  const safeMatchId = params.matchId.trim().slice(0, 48);
  const path = `tournaments/${slug}`;
  const ref = doc(db, 'tournaments', slug);

  try {
    const saved = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        const nextStats = stripUndefinedDeep(
          recordMultiplayerMatchOnLeagueStats(null, params.game, params.customPlayers || [])
        );
        const docData: MultiplayerTournamentDoc = {
          tournamentId: slug,
          name: displayName,
          ownerUid: uid,
          matchesRecorded: 1,
          recordedMatchIds: [safeMatchId],
          stats: nextStats,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        tx.set(ref, docData);
        return docData;
      }

      const existing = snap.data() as MultiplayerTournamentDoc;
      const prevIds = Array.isArray(existing.recordedMatchIds) ? existing.recordedMatchIds : [];
      if (prevIds.includes(safeMatchId)) {
        return existing;
      }

      const nextStats = stripUndefinedDeep(
        recordMultiplayerMatchOnLeagueStats(existing.stats, params.game, params.customPlayers || [])
      );
      const nextIds = [...prevIds, safeMatchId].slice(-200);
      const nextCount = (existing.matchesRecorded || 0) + 1;

      tx.update(ref, {
        name: existing.name || displayName,
        matchesRecorded: nextCount,
        recordedMatchIds: nextIds,
        stats: nextStats,
        updatedAt: serverTimestamp(),
      });

      return {
        ...existing,
        matchesRecorded: nextCount,
        recordedMatchIds: nextIds,
        stats: nextStats,
      };
    });

    rememberRecentTournament({
      tournamentId: slug,
      name: saved.name,
      matchesRecorded: saved.matchesRecorded,
      lastPlayedAt: Date.now(),
    });
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
