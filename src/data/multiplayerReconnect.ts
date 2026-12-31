import { GameState } from '../types/canasta';
import {
  ActiveMultiplayerSession,
  MultiplayerSeat,
  computeMemberUids,
  normalizePlayerNameForMatch,
} from './multiplayer';

/**
 * Online multiplayer matches live exclusively in Firestore (`rooms/{roomCode}`).
 * Persisting them into local `STORAGE_GAME_KEY` causes split-brain offline games
 * when players background or relaunch the app on iOS/Android.
 */
export function shouldPersistLocalGame(
  game: GameState | null | undefined,
  hasActiveMultiplayerSession: boolean
): boolean {
  if (hasActiveMultiplayerSession) return false;
  if (!game) return false;
  if (game.status === 'GAME_OVER' || game.status === 'TITLE_MENU') return false;
  return true;
}

/**
 * Protects against legacy/poisoned local snapshots saved during an online room
 * (e.g., from an earlier build before visibilitychange skipped multiplayer).
 * If an active multiplayer session exists and the locally cached game has 2+
 * human seats, refuse to boot it offline so both phones must rejoin the synced
 * Firestore table instead of diverging independently.
 */
export function resolveStartupLocalGame(
  savedLocalGame: GameState | null,
  savedMpSession: ActiveMultiplayerSession | null
): {
  localGame: GameState | null;
  discardedPoisonedMultiplayerCopy: boolean;
} {
  if (!savedLocalGame) {
    return { localGame: null, discardedPoisonedMultiplayerCopy: false };
  }
  const humanCount = Array.isArray(savedLocalGame.players)
    ? savedLocalGame.players.filter((p) => p?.isHuman).length
    : 0;
  if (savedMpSession && humanCount >= 2) {
    return { localGame: null, discardedPoisonedMultiplayerCopy: true };
  }
  return { localGame: savedLocalGame, discardedPoisonedMultiplayerCopy: false };
}

export type ReclaimSeatMatch =
  | { kind: 'existing_uid'; seatIndex: 0 | 1 | 2 | 3 }
  | { kind: 'reclaim_seat'; seatIndex: 0 | 1 | 2 | 3 };

/**
 * Resolves which human seat a player should bind to when rejoining an in-progress
 * multiplayer table by room code:
 * 1. Exact UID match (instant reconnect, host or guest).
 * 2. Explicit preferred non-host human seat tap ("Rejoin as Johanne").
 * 3. Accent/case-insensitive name match against a non-host human seat.
 *
 * Host seats and Bot seats are never reclaimed by another UID mid-match.
 */
export function findReclaimableHumanSeat(
  seats: readonly MultiplayerSeat[],
  hostUid: string,
  uid: string,
  playerName: string,
  preferredSeatIndex?: 0 | 1 | 2 | 3
): ReclaimSeatMatch | null {
  const existingUidSeat = seats.find((s) => !s.isBot && s.uid === uid);
  if (existingUidSeat) {
    return { kind: 'existing_uid', seatIndex: existingUidSeat.seatIndex };
  }

  if (preferredSeatIndex !== undefined) {
    const preferred = seats.find((s) => s.seatIndex === preferredSeatIndex);
    if (preferred && !preferred.isBot && preferred.uid !== hostUid) {
      return { kind: 'reclaim_seat', seatIndex: preferred.seatIndex };
    }
  }

  const normalizedIncoming = normalizePlayerNameForMatch(playerName);
  if (normalizedIncoming) {
    const byName = seats.find(
      (s) =>
        !s.isBot &&
        s.uid !== hostUid &&
        normalizePlayerNameForMatch(s.name) === normalizedIncoming
    );
    if (byName) {
      return { kind: 'reclaim_seat', seatIndex: byName.seatIndex };
    }
  }

  return null;
}

/**
 * Re-binds a non-host human seat in an active room to a returning player's
 * current Firebase Auth UID (e.g. if iOS Safari/PWA rotated their anonymous UID
 * after a hotspot drop or app relaunch), while keeping hostUid and seat identity intact.
 */
export function applySeatReclaimInRoom(
  seats: readonly MultiplayerSeat[],
  hostUid: string,
  seatIndex: 0 | 1 | 2 | 3,
  newUid: string
): { seats: MultiplayerSeat[]; memberUids: string[] } | null {
  const target = seats.find((s) => s.seatIndex === seatIndex);
  if (!target || target.isBot || target.uid === hostUid || !newUid) {
    return null;
  }

  const nextSeats: MultiplayerSeat[] = seats.map((s) =>
    s.seatIndex === seatIndex
      ? {
          ...s,
          uid: newUid,
          ready: true,
        }
      : { ...s }
  );

  return {
    seats: nextSeats,
    memberUids: computeMemberUids(hostUid, nextSeats),
  };
}
