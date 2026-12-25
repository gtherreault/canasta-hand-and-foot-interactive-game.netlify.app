import {
  BotSkillLevel,
  Language,
  Player,
  PlayerGender,
  SavedCustomPlayer,
} from '../types/canasta';

export type SkillAvatarId =
  | 'expert_male'
  | 'inter_male'
  | 'beg_male'
  | 'expert_female'
  | 'inter_female'
  | 'beg_female';

/** Backwards-compatible alias */
export type DefaultPlayerId = SkillAvatarId;

export interface PlayerRosterEntry {
  id: string;
  name: string;
  gender: PlayerGender;
  skillLevel: BotSkillLevel;
  defaultAvatarId: string;
  monogramBg: string;
  isCustom?: boolean;
  isHumanProfile?: boolean;
}

export interface DefaultPlayerProfile extends PlayerRosterEntry {
  slotIndex: number;
}

export const SKILL_LEVEL_ORDER: readonly BotSkillLevel[] = [
  'guru',
  'expert',
  'intermediate',
  'beginner',
] as const;

const FIXED_16_BOTS: readonly {
  slotIndex: number;
  name: string;
  gender: PlayerGender;
  skillLevel: BotSkillLevel;
  avatarUrl: string;
  monogramBg: string;
}[] = [
  // 4 Gurus (2 male, 2 female) — verified against "GURU" badge & portrait
  {
    slotIndex: 0,
    name: 'Jimmy',
    gender: 'male',
    skillLevel: 'guru',
    avatarUrl: '/assets/aistudio/IMG_1188_f59a820d.png',
    monogramBg: 'from-amber-600 to-blue-950',
  },
  {
    slotIndex: 1,
    name: 'Freddie',
    gender: 'male',
    skillLevel: 'guru',
    avatarUrl: '/assets/aistudio/IMG_1179_58e4af36.png',
    monogramBg: 'from-amber-500 to-indigo-950',
  },
  {
    slotIndex: 2,
    name: 'Dolly',
    gender: 'female',
    skillLevel: 'guru',
    avatarUrl: '/assets/aistudio/IMG_1180_a5745fba.png',
    monogramBg: 'from-amber-500 to-pink-950',
  },
  {
    slotIndex: 3,
    name: 'Janis',
    gender: 'female',
    skillLevel: 'guru',
    avatarUrl: '/assets/aistudio/IMG_1187_e156c16a.png',
    monogramBg: 'from-fuchsia-600 to-purple-950',
  },

  // 4 Experts (2 male, 2 female) — verified against "EXPERT" badge & portrait
  {
    slotIndex: 4,
    name: 'Michael',
    gender: 'male',
    skillLevel: 'expert',
    avatarUrl: '/assets/aistudio/IMG_1190_357ddcc0.png',
    monogramBg: 'from-emerald-600 to-blue-950',
  },
  {
    slotIndex: 5,
    name: 'Prince',
    gender: 'male',
    skillLevel: 'expert',
    avatarUrl: '/assets/aistudio/IMG_1182_df4ccabb.png',
    monogramBg: 'from-teal-600 to-blue-950',
  },
  {
    slotIndex: 6,
    name: 'Amy',
    gender: 'female',
    skillLevel: 'expert',
    avatarUrl: '/assets/aistudio/IMG_1189_fbcc2377.png',
    monogramBg: 'from-emerald-600 to-rose-950',
  },
  {
    slotIndex: 7,
    name: 'Whitney',
    gender: 'female',
    skillLevel: 'expert',
    avatarUrl: '/assets/aistudio/IMG_1181_e60c0681.png',
    monogramBg: 'from-pink-600 to-emerald-950',
  },

  // 4 Intermediates (2 male, 2 female) — verified against "INTERMEDIATE" badge & portrait
  {
    slotIndex: 8,
    name: 'Hank',
    gender: 'male',
    skillLevel: 'intermediate',
    avatarUrl: '/assets/aistudio/IMG_1178_ee77d01d.png',
    monogramBg: 'from-sky-600 to-indigo-950',
  },
  {
    slotIndex: 9,
    name: 'Louis',
    gender: 'male',
    skillLevel: 'intermediate',
    avatarUrl: '/assets/aistudio/IMG_1186_1a2d21c9.png',
    monogramBg: 'from-blue-600 to-indigo-950',
  },
  {
    slotIndex: 10,
    name: 'Tina',
    gender: 'female',
    skillLevel: 'intermediate',
    avatarUrl: '/assets/aistudio/IMG_1193_ba441a5a.png',
    monogramBg: 'from-pink-600 to-indigo-950',
  },
  {
    slotIndex: 11,
    name: 'Aretha',
    gender: 'female',
    skillLevel: 'intermediate',
    avatarUrl: '/assets/aistudio/IMG_1185_33612f22.png',
    monogramBg: 'from-rose-600 to-purple-950',
  },

  // 4 Beginners (2 male, 2 female) — verified against "BEGINNER" badge & portrait
  {
    slotIndex: 12,
    name: 'Ray',
    gender: 'male',
    skillLevel: 'beginner',
    avatarUrl: '/assets/aistudio/IMG_1184_fa959990.png',
    monogramBg: 'from-orange-700 to-slate-950',
  },
  {
    slotIndex: 13,
    name: 'John',
    gender: 'male',
    skillLevel: 'beginner',
    avatarUrl: '/assets/aistudio/IMG_1192_dacf2715.png',
    monogramBg: 'from-amber-700 to-blue-950',
  },
  {
    slotIndex: 14,
    name: 'Edith',
    gender: 'female',
    skillLevel: 'beginner',
    avatarUrl: '/assets/aistudio/IMG_1183_2279181d.png',
    monogramBg: 'from-amber-700 to-rose-950',
  },
  {
    slotIndex: 15,
    name: 'Nina',
    gender: 'female',
    skillLevel: 'beginner',
    avatarUrl: '/assets/aistudio/IMG_1191_faa3c2ad.png',
    monogramBg: 'from-rose-700 to-slate-950',
  },
];

export interface AvatarCardTheme {
  cardSurface: string;
  imageFrame: string;
  sexBadge: string;
  levelAccentText: string;
  tierSectionBorder: string;
  tierSectionHeader: string;
}

export function getAvatarCardTheme(
  skillLevel: BotSkillLevel,
  gender: PlayerGender
): AvatarCardTheme {
  const isFemale = gender === 'female';

  const sexBadge = isFemale
    ? 'bg-pink-500/20 text-pink-200 border-pink-400/50'
    : 'bg-sky-500/20 text-sky-200 border-sky-400/50';

  if (skillLevel === 'guru') {
    return {
      cardSurface: isFemale
        ? 'bg-gradient-to-b from-amber-950/45 via-fuchsia-950/35 to-slate-950 border-amber-400/55 hover:border-pink-300/80'
        : 'bg-gradient-to-b from-amber-950/45 via-indigo-950/40 to-slate-950 border-amber-400/55 hover:border-sky-300/80',
      imageFrame: isFemale
        ? 'border-pink-400/60 shadow-pink-500/15'
        : 'border-sky-400/60 shadow-sky-500/15',
      sexBadge,
      levelAccentText: 'text-amber-300',
      tierSectionBorder: 'border-amber-400/35 bg-amber-950/15',
      tierSectionHeader: 'text-amber-300',
    };
  }

  if (skillLevel === 'expert') {
    return {
      cardSurface: isFemale
        ? 'bg-gradient-to-b from-emerald-950/45 via-rose-950/30 to-slate-950 border-emerald-400/50 hover:border-pink-300/75'
        : 'bg-gradient-to-b from-emerald-950/45 via-blue-950/35 to-slate-950 border-emerald-400/50 hover:border-sky-300/75',
      imageFrame: isFemale
        ? 'border-pink-400/55 shadow-pink-500/15'
        : 'border-sky-400/55 shadow-sky-500/15',
      sexBadge,
      levelAccentText: 'text-emerald-300',
      tierSectionBorder: 'border-emerald-400/35 bg-emerald-950/15',
      tierSectionHeader: 'text-emerald-300',
    };
  }

  if (skillLevel === 'intermediate') {
    return {
      cardSurface: isFemale
        ? 'bg-gradient-to-b from-sky-950/40 via-pink-950/30 to-slate-950 border-sky-400/45 hover:border-pink-300/75'
        : 'bg-gradient-to-b from-sky-950/45 via-indigo-950/35 to-slate-950 border-sky-400/45 hover:border-sky-300/75',
      imageFrame: isFemale
        ? 'border-pink-400/50 shadow-pink-500/10'
        : 'border-sky-400/50 shadow-sky-500/10',
      sexBadge,
      levelAccentText: 'text-sky-300',
      tierSectionBorder: 'border-sky-400/35 bg-sky-950/15',
      tierSectionHeader: 'text-sky-300',
    };
  }

  // beginner
  return {
    cardSurface: isFemale
      ? 'bg-gradient-to-b from-orange-950/40 via-rose-950/25 to-slate-950 border-orange-400/40 hover:border-pink-300/70'
      : 'bg-gradient-to-b from-orange-950/40 via-slate-900/60 to-slate-950 border-orange-400/40 hover:border-sky-300/70',
    imageFrame: isFemale
      ? 'border-pink-400/45 shadow-pink-500/10'
      : 'border-sky-400/45 shadow-sky-500/10',
    sexBadge,
    levelAccentText: 'text-orange-300',
    tierSectionBorder: 'border-orange-400/30 bg-orange-950/10',
    tierSectionHeader: 'text-orange-300',
  };
}

const VALID_AVATAR_URLS = new Set(FIXED_16_BOTS.map((b) => b.avatarUrl));

const LEGACY_AVATAR_TO_ASSET: Record<string, string> = {
  guru_male: FIXED_16_BOTS[0].avatarUrl,
  guru_female: FIXED_16_BOTS[2].avatarUrl,
  expert_male: FIXED_16_BOTS[4].avatarUrl,
  expert_female: FIXED_16_BOTS[6].avatarUrl,
  inter_male: FIXED_16_BOTS[8].avatarUrl,
  inter_female: FIXED_16_BOTS[10].avatarUrl,
  beg_male: FIXED_16_BOTS[12].avatarUrl,
  beg_female: FIXED_16_BOTS[14].avatarUrl,
};

export function getSkillAvatarId(
  gender: PlayerGender,
  skillLevel: BotSkillLevel
): string {
  const match = FIXED_16_BOTS.find(
    (b) => b.gender === gender && b.skillLevel === skillLevel
  );
  return match?.avatarUrl ?? FIXED_16_BOTS[0].avatarUrl;
}

export function normalizeSkillAvatarId(
  rawId?: string | null,
  gender: PlayerGender = 'male',
  skillLevel: BotSkillLevel = 'intermediate'
): string {
  if (rawId) {
    const trimmed = rawId.trim();
    if (VALID_AVATAR_URLS.has(trimmed)) {
      return trimmed;
    }
    const mapped = LEGACY_AVATAR_TO_ASSET[trimmed.toLowerCase()];
    if (mapped) return mapped;
  }
  return getSkillAvatarId(gender, skillLevel);
}

export const STORAGE_BOT_NAME_OVERRIDES_KEY = 'canasta_iphone_bot_name_overrides_v1';

export const FIXED_DEFAULT_PROFILES: readonly DefaultPlayerProfile[] = FIXED_16_BOTS.map((b) => ({
  id: `bot_${b.slotIndex}`,
  slotIndex: b.slotIndex,
  name: b.name,
  gender: b.gender,
  skillLevel: b.skillLevel,
  defaultAvatarId: b.avatarUrl,
  monogramBg: b.monogramBg,
}));

const VALID_BOT_IDS = new Set(FIXED_DEFAULT_PROFILES.map((p) => p.id));

export function loadBotNameOverrides(): Record<string, string> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(STORAGE_BOT_NAME_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, string> = {};
    for (const [id, val] of Object.entries(parsed)) {
      if (!VALID_BOT_IDS.has(id) || typeof val !== 'string') continue;
      const trimmed = val.trim().slice(0, 18);
      if (trimmed) clean[id] = trimmed;
    }
    return clean;
  } catch {
    return {};
  }
}

let activeBotNameOverrides: Record<string, string> = loadBotNameOverrides();

export function getActiveBotNameOverrides(): Record<string, string> {
  return { ...activeBotNameOverrides };
}

export function setActiveBotNameOverrides(overrides: Record<string, string>): void {
  activeBotNameOverrides = { ...overrides };
}

export function saveBotNameOverrides(overrides: Record<string, string>): void {
  activeBotNameOverrides = { ...overrides };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_BOT_NAME_OVERRIDES_KEY, JSON.stringify(activeBotNameOverrides));
    }
  } catch {
    // ignore quota errors
  }
}

export function getEffectiveDefaultProfiles(
  overrides: Record<string, string> = activeBotNameOverrides
): DefaultPlayerProfile[] {
  return FIXED_DEFAULT_PROFILES.map((p) => {
    const customName = overrides[p.id]?.trim();
    return customName ? { ...p, name: customName } : { ...p };
  });
}

export interface RenameBotResult {
  ok: boolean;
  reason?: 'empty_name' | 'duplicate_name' | 'not_found';
  previousName?: string;
  updatedName?: string;
  nextOverrides: Record<string, string>;
}

export function renameBotInOverrides(
  overrides: Record<string, string>,
  botId: string,
  rawNewName: string,
  customPlayers: readonly SavedCustomPlayer[] = []
): RenameBotResult {
  const baseProfile = FIXED_DEFAULT_PROFILES.find((p) => p.id === botId);
  if (!baseProfile) {
    return { ok: false, reason: 'not_found', nextOverrides: { ...overrides } };
  }
  const cleanName = rawNewName.trim().slice(0, 18);
  if (!cleanName) {
    return { ok: false, reason: 'empty_name', nextOverrides: { ...overrides } };
  }

  const effectiveProfiles = getEffectiveDefaultProfiles(overrides);
  const currentProfile = effectiveProfiles.find((p) => p.id === botId)!;
  const norm = cleanName.toLowerCase();

  const dupOtherBot = effectiveProfiles.some(
    (p) => p.id !== botId && p.name.trim().toLowerCase() === norm
  );
  const dupCustom = customPlayers.some((cp) => cp.name.trim().toLowerCase() === norm);
  if (dupOtherBot || dupCustom) {
    return { ok: false, reason: 'duplicate_name', nextOverrides: { ...overrides } };
  }

  const nextOverrides = { ...overrides };
  if (cleanName === baseProfile.name) {
    delete nextOverrides[botId];
  } else {
    nextOverrides[botId] = cleanName;
  }

  return {
    ok: true,
    previousName: currentProfile.name,
    updatedName: cleanName,
    nextOverrides,
  };
}

export const FRENCH_DEFAULT_PROFILES: readonly DefaultPlayerProfile[] = FIXED_DEFAULT_PROFILES;
export const ENGLISH_DEFAULT_PROFILES: readonly DefaultPlayerProfile[] = FIXED_DEFAULT_PROFILES;

export const PROFILES_BY_LANGUAGE: Record<Language, readonly DefaultPlayerProfile[]> = {
  en: FIXED_DEFAULT_PROFILES,
  fr: FIXED_DEFAULT_PROFILES,
  es: FIXED_DEFAULT_PROFILES,
  de: FIXED_DEFAULT_PROFILES,
  it: FIXED_DEFAULT_PROFILES,
};

/** Backwards-compatible export referencing the classic roster */
export const DEFAULT_PLAYER_PROFILES = FIXED_DEFAULT_PROFILES;

export function getDefaultProfilesForLanguage(_lang: Language): readonly DefaultPlayerProfile[] {
  return getEffectiveDefaultProfiles();
}

export interface HumanPreset {
  name: string;
  gender: PlayerGender;
}

export const HUMAN_PRESET_PROFILES: readonly HumanPreset[] = [
  { name: 'Ace McSnicker', gender: 'male' },
  { name: 'Sir Bluff-A-Lot', gender: 'male' },
  { name: 'Buster Dealwell', gender: 'male' },
  { name: 'Lucky Loose-Cannon', gender: 'male' },
  { name: 'Dr. Jokerstein', gender: 'male' },
  { name: 'Captain Card Shark', gender: 'male' },
  { name: 'Lady Luck', gender: 'female' },
  { name: 'Baroness Blackjack', gender: 'female' },
  { name: 'Duchess Drawsalot', gender: 'female' },
  { name: 'Princess Pips', gender: 'female' },
  { name: 'Madame Meldmaster', gender: 'female' },
  { name: 'General Joker', gender: 'female' },
];

export function mapBuiltinNameToLanguage(name: string, targetLang: Language): string {
  const norm = name.trim().toLowerCase();
  const effective = getEffectiveDefaultProfiles();
  const match = effective.find((p) => p.name.toLowerCase() === norm);
  if (!match) return name;
  return getDefaultProfilesForLanguage(targetLang)[match.slotIndex]?.name ?? name;
}

export function getDefaultProfileByName(
  name?: string | null,
  customPlayers: readonly SavedCustomPlayer[] = []
): PlayerRosterEntry | undefined {
  if (!name) return undefined;
  const norm = name.trim().toLowerCase();
  const customMatch = customPlayers.find((p) => p.name.trim().toLowerCase() === norm);
  if (customMatch) {
    const skill: BotSkillLevel = customMatch.skillLevel ?? 'intermediate';
    return {
      id: customMatch.id,
      name: customMatch.name,
      gender: customMatch.gender,
      skillLevel: skill,
      defaultAvatarId: normalizeSkillAvatarId(customMatch.defaultAvatarId, customMatch.gender, skill),
      monogramBg:
        customMatch.gender === 'female'
          ? 'from-pink-600 to-rose-900'
          : 'from-sky-700 to-indigo-900',
      isCustom: true,
      isHumanProfile: Boolean(customMatch.isHumanProfile),
    };
  }
  const effective = getEffectiveDefaultProfiles();
  return (
    effective.find((p) => p.name.toLowerCase() === norm || p.id === norm) ??
    FIXED_DEFAULT_PROFILES.find((p) => p.name.toLowerCase() === norm)
  );
}

export function getDefaultProfileById(id?: string | null): DefaultPlayerProfile | undefined {
  if (!id) return undefined;
  const trimmed = id.trim();
  const effective = getEffectiveDefaultProfiles();
  const resolved = VALID_AVATAR_URLS.has(trimmed)
    ? trimmed
    : LEGACY_AVATAR_TO_ASSET[trimmed.toLowerCase()];
  if (!resolved) {
    return effective.find((p) => p.id === trimmed);
  }
  return effective.find((p) => p.defaultAvatarId === resolved);
}

export function getCombinedPlayerRoster(
  lang: Language,
  customPlayers: readonly SavedCustomPlayer[] = []
): PlayerRosterEntry[] {
  const defaults = getDefaultProfilesForLanguage(lang);
  const customEntries: PlayerRosterEntry[] = customPlayers.map((cp) => {
    const skill: BotSkillLevel = cp.skillLevel ?? 'intermediate';
    return {
      id: cp.id,
      name: cp.name,
      gender: cp.gender,
      skillLevel: skill,
      defaultAvatarId: normalizeSkillAvatarId(cp.defaultAvatarId, cp.gender, skill),
      monogramBg:
        cp.gender === 'female'
          ? 'from-pink-600 to-rose-900'
          : 'from-sky-700 to-indigo-900',
      isCustom: true,
      isHumanProfile: Boolean(cp.isHumanProfile),
    };
  });
  // Place Human-tagged players at the very top of the roster, followed by custom AI bots, then defaults
  customEntries.sort((a, b) => (a.isHumanProfile === b.isHumanProfile ? 0 : a.isHumanProfile ? -1 : 1));
  const seen = new Set(customEntries.map((c) => c.name.trim().toLowerCase()));
  const filteredDefaults = defaults.filter((d) => !seen.has(d.name.toLowerCase()));
  return [...customEntries, ...filteredDefaults];
}

export function resolvePlayerGender(
  playerOrName?: Pick<Player, 'name' | 'gender'> | string | null,
  customPlayers: readonly SavedCustomPlayer[] = []
): PlayerGender {
  if (!playerOrName) return 'male';
  if (typeof playerOrName === 'string') {
    return getDefaultProfileByName(playerOrName, customPlayers)?.gender ?? 'male';
  }
  if (playerOrName.gender) return playerOrName.gender;
  return getDefaultProfileByName(playerOrName.name, customPlayers)?.gender ?? 'male';
}

export function resolvePlayerSkill(
  playerOrName?: Pick<Player, 'name' | 'skillLevel'> | string | null,
  customPlayers: readonly SavedCustomPlayer[] = []
): BotSkillLevel {
  if (!playerOrName) return 'intermediate';
  if (typeof playerOrName === 'string') {
    return getDefaultProfileByName(playerOrName, customPlayers)?.skillLevel ?? 'intermediate';
  }
  if (playerOrName.skillLevel) return playerOrName.skillLevel;
  return getDefaultProfileByName(playerOrName.name, customPlayers)?.skillLevel ?? 'intermediate';
}

/**
 * Consistent player name color coding requested by the user:
 * - Green for the current player (active turn player during gameplay, or your own selected player on setup)
 * - Pink for female players
 * - Blue for male players
 */
export function getPlayerNameColorClass(
  gender?: PlayerGender,
  isCurrentPlayer = false
): string {
  if (isCurrentPlayer) return 'text-emerald-400';
  return gender === 'female' ? 'text-pink-400' : 'text-sky-400';
}

export function getPlayerNameColorOnLightClass(
  gender?: PlayerGender,
  isCurrentPlayer = false
): string {
  if (isCurrentPlayer) return 'text-emerald-800';
  return gender === 'female' ? 'text-pink-800' : 'text-blue-800';
}

export function getSkillBadgeClasses(skill: BotSkillLevel): string {
  if (skill === 'guru') {
    return 'bg-amber-500/30 text-amber-200 border-amber-400/60 shadow-sm shadow-amber-400/20';
  }
  if (skill === 'expert') {
    return 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45';
  }
  if (skill === 'intermediate') {
    return 'bg-sky-500/20 text-sky-200 border-sky-400/40';
  }
  return 'bg-slate-700/70 text-slate-200 border-slate-500/45';
}

export function getSkillBadgeOnLightClasses(skill: BotSkillLevel): string {
  if (skill === 'guru') {
    return 'bg-amber-700/20 text-amber-950 border-amber-700/50 font-extrabold';
  }
  if (skill === 'expert') {
    return 'bg-emerald-700/15 text-emerald-950 border-emerald-700/40';
  }
  if (skill === 'intermediate') {
    return 'bg-sky-700/15 text-sky-950 border-sky-700/35';
  }
  return 'bg-slate-900/10 text-slate-800 border-slate-700/30';
}

export interface GenderPronouns {
  pos: 'his' | 'her';
  subj: 'he' | 'she';
  obj: 'him' | 'her';
  frSubj: 'il' | 'elle';
  frSubjCap: 'Il' | 'Elle';
  frE: '' | 'e';
}

export function getPronouns(gender?: PlayerGender): GenderPronouns {
  if (gender === 'female') {
    return {
      pos: 'her',
      subj: 'she',
      obj: 'her',
      frSubj: 'elle',
      frSubjCap: 'Elle',
      frE: 'e',
    };
  }
  return {
    pos: 'his',
    subj: 'he',
    obj: 'him',
    frSubj: 'il',
    frSubjCap: 'Il',
    frE: '',
  };
}

export const STORAGE_PLAYER_PHOTOS_KEY = 'canasta_iphone_player_photos_v1';
export const STORAGE_CUSTOM_PLAYERS_KEY = 'canasta_iphone_custom_players_v1';

export function loadSavedCustomPlayers(): SavedCustomPlayer[] {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_PLAYERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: SavedCustomPlayer[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Partial<SavedCustomPlayer>;
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 18) : '';
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const gender: PlayerGender = obj.gender === 'female' ? 'female' : 'male';
      const skillLevel: BotSkillLevel =
        obj.skillLevel === 'beginner' || obj.skillLevel === 'expert' || obj.skillLevel === 'guru'
          ? obj.skillLevel
          : 'intermediate';
      const defaultAvatarId = normalizeSkillAvatarId(obj.defaultAvatarId, gender, skillLevel);
      out.push({
        id: typeof obj.id === 'string' && obj.id ? obj.id : `cp_${key}`,
        name,
        gender,
        skillLevel,
        defaultAvatarId,
        isHumanProfile: obj.isHumanProfile === true,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveCustomPlayers(players: SavedCustomPlayer[]): void {
  try {
    localStorage.setItem(STORAGE_CUSTOM_PLAYERS_KEY, JSON.stringify(players));
  } catch {
    // ignore quota errors
  }
}

export function normalizePlayerPhotoKey(name: string): string {
  return name.trim().toLowerCase();
}

export function loadSavedPlayerPhotos(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_PLAYER_PHOTOS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.startsWith('data:image/')) {
        clean[normalizePlayerPhotoKey(k)] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getDefaultAvatarIdForPlayer(
  name?: string | null,
  gender?: PlayerGender,
  customPlayers: readonly SavedCustomPlayer[] = [],
  skillLevel: BotSkillLevel = 'intermediate'
): string {
  const prof = getDefaultProfileByName(name, customPlayers);
  if (prof) return prof.defaultAvatarId;
  return getSkillAvatarId(gender === 'female' ? 'female' : 'male', skillLevel);
}

export function savePlayerPhotos(photos: Record<string, string>): boolean {
  try {
    localStorage.setItem(STORAGE_PLAYER_PHOTOS_KEY, JSON.stringify(photos));
    return true;
  } catch {
    return false;
  }
}

export function getSavedPhotoForName(
  photos: Record<string, string>,
  name?: string | null
): string | undefined {
  if (!name) return undefined;
  return photos[normalizePlayerPhotoKey(name)];
}

export interface UpdateCustomPlayerResult {
  ok: boolean;
  reason?: 'empty_name' | 'duplicate_name' | 'not_found';
  nextList: SavedCustomPlayer[];
  previous?: SavedCustomPlayer;
  updated?: SavedCustomPlayer;
}

export function updateCustomPlayerInList(
  players: readonly SavedCustomPlayer[],
  id: string,
  patch: {
    name: string;
    gender: PlayerGender;
    defaultAvatarId: string;
    skillLevel: BotSkillLevel;
    isHumanProfile?: boolean;
  },
  lang: Language = 'en'
): UpdateCustomPlayerResult {
  const cleanName = patch.name.trim().slice(0, 18);
  if (!cleanName) {
    return { ok: false, reason: 'empty_name', nextList: [...players] };
  }
  const existing = players.find((p) => p.id === id);
  if (!existing) {
    return { ok: false, reason: 'not_found', nextList: [...players] };
  }
  const norm = cleanName.toLowerCase();
  const dupCustom = players.some(
    (p) => p.id !== id && p.name.trim().toLowerCase() === norm
  );
  const dupDefault = getDefaultProfilesForLanguage(lang).some(
    (d) => d.name.trim().toLowerCase() === norm
  );
  if (dupCustom || dupDefault) {
    return { ok: false, reason: 'duplicate_name', nextList: [...players] };
  }
  const updated: SavedCustomPlayer = {
    ...existing,
    name: cleanName,
    gender: patch.gender,
    skillLevel: patch.skillLevel,
    defaultAvatarId: normalizeSkillAvatarId(
      patch.defaultAvatarId,
      patch.gender,
      patch.skillLevel
    ),
    isHumanProfile:
      patch.isHumanProfile !== undefined ? patch.isHumanProfile : existing.isHumanProfile,
  };
  const nextList = players.map((p) => (p.id === id ? updated : p));
  return { ok: true, nextList, previous: existing, updated };
}

export function removeCustomPlayerFromList(
  players: readonly SavedCustomPlayer[],
  id: string
): { removed?: SavedCustomPlayer; nextList: SavedCustomPlayer[] } {
  const removed = players.find((p) => p.id === id);
  if (!removed) return { nextList: [...players] };
  return { removed, nextList: players.filter((p) => p.id !== id) };
}

