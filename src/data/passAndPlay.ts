import {
  BotSkillLevel,
  GameState,
  Player,
  PlayerGender,
  RoundRecord,
  SavedCustomPlayer,
  TeamId,
} from '../types/canasta';
import { buildBalancedFourPiles } from '../engine/canastaRules';
import { getStarterIndexForRound } from '../engine/firstPlayerCut';
import {
  DEFAULT_PLAYER_PROFILES,
  getDefaultAvatarIdForPlayer,
  getDefaultProfileByName,
  getSavedPhotoForName,
} from './players';
import { resolveTeamDisplayName } from './savedTeams';

export interface PassAndPlaySeatConfig {
  seatIndex: 0 | 1 | 2 | 3;
  teamId: TeamId;
  isHuman: boolean;
  name: string;
  gender: PlayerGender;
  avatarId?: string;
  customAvatarDataUrl?: string;
  skillLevel?: BotSkillLevel;
}

export interface PassAndPlayMatchConfig {
  seats: [
    PassAndPlaySeatConfig,
    PassAndPlaySeatConfig,
    PassAndPlaySeatConfig,
    PassAndPlaySeatConfig,
  ];
  teamNames: Record<TeamId, string>;
}

export function isPassAndPlayGame(
  game: GameState | null | undefined,
  isOnlineMultiplayer: boolean
): boolean {
  if (isOnlineMultiplayer || !game?.players) return false;
  let humanCount = 0;
  for (const p of game.players) {
    if (p.isHuman) humanCount += 1;
  }
  return humanCount >= 2;
}

function normalizeNameKey(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function validatePassAndPlaySeats(
  seats: readonly PassAndPlaySeatConfig[]
): { ok: true } | { ok: false; reason: 'NEED_TWO_HUMANS' | 'EMPTY_NAME' | 'DUPLICATE_NAME'; duplicateName?: string } {
  if (seats.length !== 4) {
    return { ok: false, reason: 'NEED_TWO_HUMANS' };
  }
  const humanCount = seats.filter((s) => s.isHuman).length;
  if (humanCount < 2) {
    return { ok: false, reason: 'NEED_TWO_HUMANS' };
  }
  const seen = new Set<string>();
  for (const seat of seats) {
    const clean = seat.name.trim();
    if (!clean) {
      return { ok: false, reason: 'EMPTY_NAME' };
    }
    const key = normalizeNameKey(clean);
    if (seen.has(key)) {
      return { ok: false, reason: 'DUPLICATE_NAME', duplicateName: clean };
    }
    seen.add(key);
  }
  return { ok: true };
}

export function buildPassAndPlayRoundState(params: {
  config: PassAndPlayMatchConfig;
  roundNumber: number;
  teamScores: Record<TeamId, number>;
  roundHistory: RoundRecord[];
  dealerOffset?: number;
  firstRoundStarterIndex?: number;
  maxRounds?: number;
  savedPhotos?: Record<string, string>;
  customPlayers?: readonly SavedCustomPlayer[];
}): GameState {
  const {
    config,
    roundNumber,
    teamScores,
    roundHistory,
    dealerOffset = 0,
    firstRoundStarterIndex,
    maxRounds,
    savedPhotos = {},
    customPlayers = [],
  } = params;

  const personalDecks = buildBalancedFourPiles();
  const seatIds = ['p_you', 'p_west', 'p_partner', 'p_east'] as const;

  const players: Player[] = config.seats.map((seat, idx) => {
    const cleanName = seat.name.trim() || DEFAULT_PLAYER_PROFILES[idx]?.name || `Player ${idx + 1}`;
    const prof = getDefaultProfileByName(cleanName, customPlayers);
    const gender: PlayerGender = seat.gender ?? prof?.gender ?? 'male';
    const skillLevel: BotSkillLevel = seat.skillLevel ?? prof?.skillLevel ?? 'intermediate';
    const savedPhoto = seat.customAvatarDataUrl ?? getSavedPhotoForName(savedPhotos, cleanName);
    const avatarId = savedPhoto
      ? 'custom'
      : seat.avatarId && seat.avatarId !== 'custom'
        ? seat.avatarId
        : prof?.defaultAvatarId ??
          getDefaultAvatarIdForPlayer(cleanName, gender, customPlayers, skillLevel);

    return {
      id: seatIds[idx],
      name: cleanName,
      gender,
      avatarId,
      customAvatarDataUrl: savedPhoto,
      teamId: idx % 2 === 0 ? 'team1' : 'team2',
      isHuman: Boolean(seat.isHuman),
      skillLevel: seat.isHuman ? undefined : skillLevel,
      hand: [],
      foot: [],
      personalDeck: personalDecks[idx],
      inFoot: false,
      hasOpened: false,
      bonusEarned: false,
    };
  });

  const starterIdx = ((Math.trunc(dealerOffset) % 4) + 4) % 4;
  const resolvedMaxRounds = maxRounds ?? (roundNumber > 4 ? 5 : 4);

  return {
    status: 'CUT_DECK',
    roundNumber,
    maxRounds: resolvedMaxRounds,
    targetScore: 10000,
    players,
    currentPlayerIndex: starterIdx,
    turnPhase: 'DRAW',
    discardPile: [],
    lastDiscardedBy: null,
    pileBlocked: false,
    teamOpened: { team1: false, team2: false },
    teamMelds: { team1: [], team2: [] },
    teamScores: { ...teamScores },
    teamNames: {
      team1: resolveTeamDisplayName(config.teamNames.team1, players[0], players[2]),
      team2: resolveTeamDisplayName(config.teamNames.team2, players[1], players[3]),
    },
    roundHistory: [...roundHistory],
    lastActionText: `Round ${roundNumber} — Each human player cuts 22 cards from their personal deck.`,
    lastActionTextFr: `Manche ${roundNumber} — Chaque joueur humain coupe 22 cartes de son paquet personnel.`,
    dealerOffset: starterIdx,
    firstRoundStarterIndex,
    cutResults: undefined,
    mpCut22Submissions: {},
    mpFirstPlayerCut: null,
  };
}

export function buildNextPassAndPlayRoundState(
  prevGame: GameState,
  savedPhotos: Record<string, string> = {},
  customPlayers: readonly SavedCustomPlayer[] = []
): GameState {
  const nextRoundNum = prevGame.roundNumber + 1;
  const round1Starter = prevGame.firstRoundStarterIndex ?? prevGame.dealerOffset ?? 0;
  const nextStarterIndex = getStarterIndexForRound(round1Starter, nextRoundNum);

  const seats = [0, 1, 2, 3].map((idx) => {
    const p = prevGame.players[idx];
    return {
      seatIndex: idx as 0 | 1 | 2 | 3,
      teamId: (idx % 2 === 0 ? 'team1' : 'team2') as TeamId,
      isHuman: Boolean(p?.isHuman),
      name: p?.name || `Player ${idx + 1}`,
      gender: p?.gender ?? 'male',
      avatarId: p?.avatarId,
      customAvatarDataUrl: p?.customAvatarDataUrl,
      skillLevel: p?.skillLevel,
    };
  }) as PassAndPlayMatchConfig['seats'];

  return buildPassAndPlayRoundState({
    config: {
      seats,
      teamNames: {
        team1: prevGame.teamNames?.team1 || `${seats[0].name} & ${seats[2].name}`,
        team2: prevGame.teamNames?.team2 || `${seats[1].name} & ${seats[3].name}`,
      },
    },
    roundNumber: nextRoundNum,
    teamScores: prevGame.teamScores,
    roundHistory: prevGame.roundHistory,
    dealerOffset: nextStarterIndex,
    firstRoundStarterIndex: round1Starter,
    maxRounds: Math.max(prevGame.maxRounds, nextRoundNum > 4 ? 5 : 4),
    savedPhotos,
    customPlayers,
  });
}

/**
 * Returns the first human seat index (0..3) that has NOT yet submitted a Cut-22 value,
 * or null if all human seats have cut or cutResults are already resolved.
 */
export function getNextPendingCut22HumanSeat(game: GameState | null | undefined): (0 | 1 | 2 | 3) | null {
  if (!game || game.status !== 'CUT_DECK') return null;
  if (game.cutResults && game.cutResults.length === 4) return null;
  const subs = game.mpCut22Submissions ?? {};
  for (let i = 0; i < 4; i += 1) {
    if (game.players[i]?.isHuman && typeof subs[String(i)] !== 'number') {
      return i as 0 | 1 | 2 | 3;
    }
  }
  return null;
}

/**
 * Returns the first human contender seat index (0..3) in Round 1 Cut-for-First-Player
 * that has NOT yet cut their deck, or null if resolved or no human contenders remain.
 */
export function getNextPendingFirstCutHumanSeat(game: GameState | null | undefined): (0 | 1 | 2 | 3) | null {
  if (!game || game.status !== 'CUT_DECK' || game.roundNumber !== 1) return null;
  if (!game.cutResults || game.cutResults.length !== 4) return null;
  const fp = game.mpFirstPlayerCut;
  if (!fp || fp.stage === 'RESOLVED') return null;
  const subs = fp.submissions ?? {};
  for (const idx of fp.activeContenders) {
    if (game.players[idx]?.isHuman && typeof subs[String(idx)] !== 'number') {
      return idx as 0 | 1 | 2 | 3;
    }
  }
  return null;
}

/**
 * Returns the first human seat index in a Pass & Play game (fallback 0).
 */
export function getFirstHumanSeatIndex(game: GameState | null | undefined): 0 | 1 | 2 | 3 {
  if (!game?.players) return 0;
  for (let i = 0; i < 4; i += 1) {
    if (game.players[i]?.isHuman) return i as 0 | 1 | 2 | 3;
  }
  return 0;
}
