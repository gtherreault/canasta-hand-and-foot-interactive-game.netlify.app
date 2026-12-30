import {
  LEGACY_NOVELTY_BOT_TEAM_NAMES,
  STORAGE_SAVED_TEAM_NAMES_KEY,
  SavedTeamName,
  isLegacyNoveltyBotTeamName,
} from './savedTeams';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * One-time clean-slate epoch for migrating away from legacy novelty bot team names
 * and old pre-reset match stats / bot training stats.
 */
export const FRESH_START_EPOCH = 'fresh_start_v2_2026_12_26';
export const STORAGE_FRESH_START_EPOCH_KEY = 'canasta_fresh_start_epoch_v1';
export const STORAGE_CLOUD_FRESH_START_PREFIX = 'canasta_cloud_fresh_start_epoch_v1_';

/**
 * Timestamp cutoff (UTC) separating legacy pre-reset cloud records from brand-new
 * games/leagues/teams created after the Fresh Start release.
 * 2026-12-27T06:15:00.000Z (2026-12-26 22:15 PST)
 */
export const FRESH_START_CLOUD_CUTOFF_MS = Date.UTC(2026, 11, 27, 6, 15, 0);

/** All localStorage keys holding game state, stats, standings, match logs, leagues, or bot setup */
export const FRESH_START_GAME_AND_STATS_KEYS: readonly string[] = [
  'canasta_iphone_active_game_v1',
  'canasta_iphone_stats_v1',
  'canasta_human_standings_v1',
  'canasta_ai_bot_training_v1',
  'canasta_iphone_standings_v1',
  'canasta_iphone_match_logs_v1',
  'canasta_iphone_synced_match_ids_v1',
  'canasta_cup_leagues_v1',
  'canasta_quick_league_opt_out_v1',
  'canasta_iphone_lineup_v1',
  'canasta_iphone_team_names_v1',
  'canasta_iphone_ai_weights_v1',
  'canasta_iphone_bot_name_overrides_v1',
  'canasta_active_mp_session_v1',
  'canasta_recent_tournaments_v1',
];

/** Additional localStorage keys cleared only on a full factory reset (including human profiles) */
export const FRESH_START_HUMAN_PROFILE_KEYS: readonly string[] = [
  'canasta_iphone_player_v1',
  'canasta_iphone_custom_players_v1',
  'canasta_iphone_player_photos_v1',
  STORAGE_SAVED_TEAM_NAMES_KEY,
];

const LEGACY_NOVELTY_NORMS_LOWER = LEGACY_NOVELTY_BOT_TEAM_NAMES.map((n) =>
  n.trim().toLowerCase()
);

/**
 * Checks whether a team name or formatted roster string (e.g. "The Wild Card Wizards (Freddie & Dolly)")
 * matches or starts with any retired legacy novelty bot team name.
 */
export function hasLegacyNoveltyTeamReference(rawName?: string | null): boolean {
  if (!rawName || typeof rawName !== 'string') return false;
  const norm = rawName.trim().toLowerCase();
  if (!norm) return false;
  if (isLegacyNoveltyBotTeamName(norm)) return true;
  const baseBeforeParen = norm.replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (baseBeforeParen && isLegacyNoveltyBotTeamName(baseBeforeParen)) return true;
  return LEGACY_NOVELTY_NORMS_LOWER.some(
    (legacy) => norm === legacy || baseBeforeParen === legacy
  );
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    // ignore storage access errors
  }
  return null;
}

/**
 * Removes saved bot teams (all bot-category entries or legacy novelty names) from saved team storage
 * while keeping the user's custom Human teams intact.
 */
function stripSavedBotTeamsFromStorage(storage: StorageLike): number {
  try {
    const raw = storage.getItem(STORAGE_SAVED_TEAM_NAMES_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      storage.removeItem(STORAGE_SAVED_TEAM_NAMES_KEY);
      return 0;
    }
    const kept = (parsed as Partial<SavedTeamName>[]).filter((item) => {
      if (!item || typeof item !== 'object') return false;
      if (item.category === 'bot') return false;
      if (typeof item.name === 'string' && hasLegacyNoveltyTeamReference(item.name)) return false;
      return true;
    });
    const removedCount = parsed.length - kept.length;
    if (kept.length === 0) {
      storage.removeItem(STORAGE_SAVED_TEAM_NAMES_KEY);
    } else if (removedCount > 0) {
      storage.setItem(STORAGE_SAVED_TEAM_NAMES_KEY, JSON.stringify(kept));
    }
    return Math.max(0, removedCount);
  } catch {
    storage.removeItem(STORAGE_SAVED_TEAM_NAMES_KEY);
    return 0;
  }
}

export interface LocalFreshStartOptions {
  /** Also clear saved Human player profiles, custom Human teams, and player photos */
  includeHumanProfiles?: boolean;
}

export interface LocalFreshStartResult {
  clearedKeys: number;
  removedSavedBotTeams: number;
}

/**
 * Wipes all game stats, standings, match logs, Cup Leagues, active match, AI bot training stats,
 * bot renames, lineup/team-name caches, and old saved bot teams locally.
 */
export function executeLocalFreshStart(
  storageArg?: StorageLike | null,
  options?: LocalFreshStartOptions
): LocalFreshStartResult {
  const storage = storageArg ?? getDefaultStorage();
  if (!storage) return { clearedKeys: 0, removedSavedBotTeams: 0 };

  let clearedKeys = 0;
  for (const key of FRESH_START_GAME_AND_STATS_KEYS) {
    try {
      if (storage.getItem(key) !== null) {
        clearedKeys += 1;
      }
      storage.removeItem(key);
    } catch {
      // ignore
    }
  }

  let removedSavedBotTeams = 0;
  if (options?.includeHumanProfiles) {
    for (const key of FRESH_START_HUMAN_PROFILE_KEYS) {
      try {
        if (storage.getItem(key) !== null) {
          clearedKeys += 1;
        }
        storage.removeItem(key);
      } catch {
        // ignore
      }
    }
  } else {
    removedSavedBotTeams = stripSavedBotTeamsFromStorage(storage);
  }

  try {
    storage.setItem(STORAGE_FRESH_START_EPOCH_KEY, FRESH_START_EPOCH);
  } catch {
    // ignore
  }

  return { clearedKeys, removedSavedBotTeams };
}

/**
 * Runs once per device on startup when upgrading to the Fresh Start epoch so legacy
 * bot team names and old cached stats are wiped cleanly before React initializes state.
 * Never runs a second time on subsequent boots.
 */
export function runAutomaticFreshStartMigrationIfNeeded(
  storageArg?: StorageLike | null
): boolean {
  const storage = storageArg ?? getDefaultStorage();
  if (!storage) return false;
  try {
    const currentEpoch = storage.getItem(STORAGE_FRESH_START_EPOCH_KEY);
    if (currentEpoch === FRESH_START_EPOCH) {
      return false;
    }
    executeLocalFreshStart(storage, { includeHumanProfiles: false });
    return true;
  } catch {
    return false;
  }
}

export function hasCompletedCloudFreshStartForUid(
  uid: string,
  storageArg?: StorageLike | null
): boolean {
  const storage = storageArg ?? getDefaultStorage();
  if (!storage || !uid) return true;
  try {
    return storage.getItem(`${STORAGE_CLOUD_FRESH_START_PREFIX}${uid}`) === FRESH_START_EPOCH;
  } catch {
    return false;
  }
}

export function markCloudFreshStartCompletedForUid(
  uid: string,
  storageArg?: StorageLike | null
): void {
  const storage = storageArg ?? getDefaultStorage();
  if (!storage || !uid) return;
  try {
    storage.setItem(`${STORAGE_CLOUD_FRESH_START_PREFIX}${uid}`, FRESH_START_EPOCH);
  } catch {
    // ignore
  }
}
