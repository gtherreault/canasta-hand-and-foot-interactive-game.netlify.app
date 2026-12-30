import { HumanPlayerSetup, SavedCustomPlayer } from '../types/canasta';
import {
  getDefaultProfileByName,
  getEffectiveDefaultProfiles,
  getSavedPhotoForName,
  normalizeSkillAvatarId,
} from '../data/players';

const PLACEHOLDER_PLAYER_NAMES = new Set(['', 'player', 'player 1', 'joueur 1', 'freddie']);

export function isPlaceholderHumanName(rawName?: string | null): boolean {
  const norm = (rawName ?? '').trim().toLowerCase();
  return PLACEHOLDER_PLAYER_NAMES.has(norm);
}

/**
 * Returns the slot-0 default profile ("Jimmy" unless renamed by user),
 * guaranteeing the default seat-0 name always matches Jimmy's avatar rather than "Player 1".
 */
export function getDefaultFallbackHumanProfile(): HumanPlayerSetup {
  const slot0 = getEffectiveDefaultProfiles()[0];
  return {
    name: slot0?.name || 'Jimmy',
    gender: slot0?.gender ?? 'male',
    avatarId: slot0?.defaultAvatarId ?? normalizeSkillAvatarId(undefined, 'male', 'guru'),
    customAvatarDataUrl: undefined,
  };
}

export function getDefaultFallbackHumanName(): string {
  return getDefaultFallbackHumanProfile().name;
}

export function resolveEffectiveHumanName(rawName?: string | null): string {
  const trimmed = (rawName ?? '').trim();
  if (!trimmed || isPlaceholderHumanName(trimmed)) {
    return getDefaultFallbackHumanName();
  }
  return trimmed;
}

export interface RestoredHumanSetupResult {
  setup: HumanPlayerSetup;
  /** True when restored from an explicit saved player choice or custom human profile */
  explicitlySaved: boolean;
}

/**
 * Restores the active human player setup on boot/reload without ever reverting
 * a chosen avatar (like Jimmy) or saved custom player back to "Player 1".
 */
export function restoreInitialHumanSetup(params: {
  rawStoredPlayer: string | null;
  savedCustomPlayers: readonly SavedCustomPlayer[];
  savedPhotos: Record<string, string>;
}): RestoredHumanSetupResult {
  const { rawStoredPlayer, savedCustomPlayers, savedPhotos } = params;

  if (rawStoredPlayer) {
    try {
      const parsed = JSON.parse(rawStoredPlayer) as Partial<HumanPlayerSetup>;
      const rawName = typeof parsed?.name === 'string' ? parsed.name.trim() : '';
      if (rawName && !isPlaceholderHumanName(rawName)) {
        const prof = getDefaultProfileByName(rawName, savedCustomPlayers);
        const displayName = prof?.name ?? rawName;
        const gender = prof?.gender ?? (parsed.gender === 'female' ? 'female' : 'male');
        const storedPhoto =
          getSavedPhotoForName(savedPhotos, displayName) ??
          (parsed.avatarId === 'custom' ? parsed.customAvatarDataUrl : undefined);
        const avatarId = storedPhoto
          ? 'custom'
          : prof?.defaultAvatarId ??
            normalizeSkillAvatarId(parsed.avatarId, gender, 'guru');
        return {
          setup: {
            name: displayName,
            gender,
            avatarId,
            customAvatarDataUrl: storedPhoto,
          },
          explicitlySaved: true,
        };
      }
    } catch {
      // ignore malformed storage JSON
    }
  }

  const customHuman = savedCustomPlayers.find((cp) => cp.isHumanProfile);
  if (customHuman) {
    const photo = getSavedPhotoForName(savedPhotos, customHuman.name);
    return {
      setup: {
        name: customHuman.name,
        gender: customHuman.gender,
        avatarId: photo ? 'custom' : customHuman.defaultAvatarId,
        customAvatarDataUrl: photo,
      },
      explicitlySaved: true,
    };
  }

  const fallback = getDefaultFallbackHumanProfile();
  const fallbackPhoto = getSavedPhotoForName(savedPhotos, fallback.name);
  return {
    setup: {
      ...fallback,
      avatarId: fallbackPhoto ? 'custom' : fallback.avatarId,
      customAvatarDataUrl: fallbackPhoto,
    },
    explicitlySaved: false,
  };
}
