import { BotSkillLevel } from '../types/canasta';
import { FIXED_DEFAULT_PROFILES, getEffectiveDefaultProfiles } from './players';

export type SavedTeamCategory = 'human' | 'bot';

export interface SavedTeamName {
  id: string;
  name: string;
  category: SavedTeamCategory;
  /** Up to 2 associated player names (human or bot) remembered with this team */
  memberNames: string[];
}

export interface BuiltinBotTeamSlot {
  readonly id: string;
  readonly skillLevel: BotSkillLevel;
  /** Male bot slot index in FIXED_DEFAULT_PROFILES */
  readonly slot1: number;
  /** Female bot slot index in FIXED_DEFAULT_PROFILES */
  readonly slot2: number;
}

export interface BuiltinBotTeamDefinition extends BuiltinBotTeamSlot {
  name: string;
  memberNames: [string, string];
}

export const STORAGE_SAVED_TEAM_NAMES_KEY = 'canasta_iphone_saved_team_names_v1';

export const MAX_TEAM_NAME_LENGTH = 24;
export const MAX_TEAM_MEMBER_NAME_LENGTH = 18;
export const MAX_TEAM_MEMBERS = 2;

/**
 * Formats a combined pair team name ("Player 1 & Player 2"), used for
 * default Bot teams and Human + Bot teams.
 */
export function buildCombinedPairTeamName(name1: string, name2: string): string {
  const a = name1.trim();
  const b = name2.trim();
  if (!a && !b) return '';
  if (!a) return b.slice(0, MAX_TEAM_NAME_LENGTH);
  if (!b) return a.slice(0, MAX_TEAM_NAME_LENGTH);
  return `${a} & ${b}`.slice(0, MAX_TEAM_NAME_LENGTH);
}

/**
 * 8 built-in Bot Teams: exactly 2 per skill level, always 1 Male + 1 Female.
 * - Guru: Jimmy & Dolly, Jim & Janis
 * - Expert: Michael & Whitney, Prince & Amy
 * - Intermediate: Hank & Tina, Louis & Aretha
 * - Beginner: Ray & Edith, John & Nina
 */
export const BUILTIN_BOT_TEAM_SLOTS: readonly BuiltinBotTeamSlot[] = [
  { id: 'team_guru_1', skillLevel: 'guru', slot1: 0, slot2: 3 },
  { id: 'team_guru_2', skillLevel: 'guru', slot1: 1, slot2: 2 },
  { id: 'team_expert_1', skillLevel: 'expert', slot1: 4, slot2: 7 },
  { id: 'team_expert_2', skillLevel: 'expert', slot1: 5, slot2: 6 },
  { id: 'team_inter_1', skillLevel: 'intermediate', slot1: 8, slot2: 10 },
  { id: 'team_inter_2', skillLevel: 'intermediate', slot1: 9, slot2: 11 },
  { id: 'team_beg_1', skillLevel: 'beginner', slot1: 12, slot2: 14 },
  { id: 'team_beg_2', skillLevel: 'beginner', slot1: 13, slot2: 15 },
];

export const BUILTIN_BOT_TEAMS: readonly BuiltinBotTeamDefinition[] = BUILTIN_BOT_TEAM_SLOTS.map(
  (cfg) => {
    const p1 = FIXED_DEFAULT_PROFILES[cfg.slot1];
    const p2 = FIXED_DEFAULT_PROFILES[cfg.slot2];
    return {
      ...cfg,
      name: buildCombinedPairTeamName(p1.name, p2.name),
      memberNames: [p1.name, p2.name] as [string, string],
    };
  }
);

export const BUILTIN_BOT_TEAM_PRESETS: readonly string[] = BUILTIN_BOT_TEAMS.map((t) => t.name);

/**
 * Legacy novelty bot team names replaced by "<Male> & <Female>" default bot teams.
 * Used to seamlessly migrate old localStorage defaults without touching custom user teams.
 */
export const LEGACY_NOVELTY_BOT_TEAM_NAMES: readonly string[] = [
  'The Wild Card Wizards',
  'Natural Born Melderz',
  'Meld & Mild',
  'Red Three Regrets',
  'The Frozen Piles',
  'Dirty Canasta Dudes',
  'The Clean Sweeps',
  "Joker's Wildest",
  'Queen Bees & Red Threes',
  'Meld Maidens',
  'Foot Loose & Clueless',
  'Wait, Whose Turn Is It?',
  'Grand Guru Council',
  'The Mystic Oracles',
  'Freddie & Dolly',
];

const LEGACY_NOVELTY_BOT_TEAM_NORMS = new Set(
  LEGACY_NOVELTY_BOT_TEAM_NAMES.map((n) => n.trim().toLowerCase())
);

export function isLegacyNoveltyBotTeamName(name: string): boolean {
  const norm = name.trim().toLowerCase();
  return Boolean(norm) && LEGACY_NOVELTY_BOT_TEAM_NORMS.has(norm);
}

/**
 * Returns the 8 built-in Male + Female Bot Teams reflecting any active bot avatar renames.
 */
export function getEffectiveBuiltinBotTeams(): BuiltinBotTeamDefinition[] {
  const profiles = getEffectiveDefaultProfiles();
  return BUILTIN_BOT_TEAM_SLOTS.map((cfg) => {
    const p1 = profiles[cfg.slot1] ?? FIXED_DEFAULT_PROFILES[cfg.slot1];
    const p2 = profiles[cfg.slot2] ?? FIXED_DEFAULT_PROFILES[cfg.slot2];
    return {
      ...cfg,
      name: buildCombinedPairTeamName(p1.name, p2.name),
      memberNames: [p1.name, p2.name] as [string, string],
    };
  });
}

export function findBuiltinBotTeamByName(rawName: string): BuiltinBotTeamDefinition | undefined {
  const norm = rawName.trim().toLowerCase();
  if (!norm) return undefined;
  const effective = getEffectiveBuiltinBotTeams();
  return (
    effective.find((t) => t.name.trim().toLowerCase() === norm) ??
    BUILTIN_BOT_TEAMS.find((t) => t.name.trim().toLowerCase() === norm)
  );
}

export function findBuiltinBotTeamByMembers(
  member1: string,
  member2: string
): BuiltinBotTeamDefinition | undefined {
  const a = member1.trim().toLowerCase();
  const b = member2.trim().toLowerCase();
  if (!a || !b || a === b) return undefined;
  const effective = getEffectiveBuiltinBotTeams();
  return effective.find((t) => {
    const m1 = t.memberNames[0].trim().toLowerCase();
    const m2 = t.memberNames[1].trim().toLowerCase();
    return (m1 === a && m2 === b) || (m1 === b && m2 === a);
  });
}

/**
 * 8 Balanced Mixed-Skill Bot Teams (1 Male + 1 Female each, all 16 bots used once):
 * Snake-drafted strongest + weakest so every team has nearly equal combined strength (~61%–66%):
 * - 4 Guru + Beginner pairs: Jimmy & Nina, John & Janis, Jim & Edith, Ray & Dolly
 * - 4 Expert + Intermediate pairs: Michael & Aretha, Louis & Amy, Prince & Tina, Hank & Whitney
 */
export const BALANCED_BOT_TEAM_SLOTS: readonly {
  readonly id: string;
  readonly slot1: number;
  readonly slot2: number;
}[] = [
  { id: 'bal_team_1', slot1: 0, slot2: 15 },
  { id: 'bal_team_2', slot1: 13, slot2: 2 },
  { id: 'bal_team_3', slot1: 1, slot2: 14 },
  { id: 'bal_team_4', slot1: 12, slot2: 3 },
  { id: 'bal_team_5', slot1: 4, slot2: 11 },
  { id: 'bal_team_6', slot1: 9, slot2: 6 },
  { id: 'bal_team_7', slot1: 5, slot2: 10 },
  { id: 'bal_team_8', slot1: 8, slot2: 7 },
];

const SLOT_SKILL_RATING_PCT: readonly number[] = [
  94, 91, 93, 89,
  79, 76, 77, 74,
  57, 53, 55, 51,
  34, 30, 32, 28,
];

const SKILL_TIER_ORDER: Record<BotSkillLevel, number> = {
  guru: 0,
  expert: 1,
  intermediate: 2,
  beginner: 3,
};

const SKILL_TIER_LABEL: Record<BotSkillLevel, string> = {
  guru: 'Guru',
  expert: 'Expert',
  intermediate: 'Intermediate',
  beginner: 'Beginner',
};

const BALANCED_SKILL_COMBO_SET = new Set<string>([
  'Guru + Beginner',
  'Expert + Intermediate',
]);

export interface AllBotComboTeamDefinition {
  id: string;
  name: string;
  slot1: number;
  slot2: number;
  memberNames: [string, string];
  skill1: BotSkillLevel;
  skill2: BotSkillLevel;
  skillComboLabel: string;
  /** True for cross-tier balanced pairings (Guru + Beginner or Expert + Intermediate) */
  isBalanced: boolean;
  isMixedGender: boolean;
  avgSkillPct: number;
}

function formatComboLabel(a: BotSkillLevel, b: BotSkillLevel): string {
  return SKILL_TIER_ORDER[a] <= SKILL_TIER_ORDER[b]
    ? `${SKILL_TIER_LABEL[a]} + ${SKILL_TIER_LABEL[b]}`
    : `${SKILL_TIER_LABEL[b]} + ${SKILL_TIER_LABEL[a]}`;
}

function buildComboDefinition(
  id: string,
  slot1: number,
  slot2: number,
  profiles: ReturnType<typeof getEffectiveDefaultProfiles>
): AllBotComboTeamDefinition {
  const p1 = profiles[slot1] ?? FIXED_DEFAULT_PROFILES[slot1];
  const p2 = profiles[slot2] ?? FIXED_DEFAULT_PROFILES[slot2];
  const skillComboLabel = formatComboLabel(p1.skillLevel, p2.skillLevel);
  const r1 = SLOT_SKILL_RATING_PCT[slot1] ?? 55;
  const r2 = SLOT_SKILL_RATING_PCT[slot2] ?? 55;
  return {
    id,
    name: buildCombinedPairTeamName(p1.name, p2.name),
    slot1,
    slot2,
    memberNames: [p1.name, p2.name],
    skill1: p1.skillLevel,
    skill2: p2.skillLevel,
    skillComboLabel,
    isBalanced: BALANCED_SKILL_COMBO_SET.has(skillComboLabel),
    isMixedGender: p1.gender !== p2.gender,
    avgSkillPct: Math.round((r1 + r2) / 2),
  };
}

/**
 * Returns the 8 Balanced Mixed-Skill Bot Teams (4 Guru+Beginner & 4 Expert+Intermediate,
 * 1 Male + 1 Female each) reflecting any active bot avatar renames.
 */
export function getEffectiveBalancedBotTeams(): AllBotComboTeamDefinition[] {
  const profiles = getEffectiveDefaultProfiles();
  return BALANCED_BOT_TEAM_SLOTS.map((cfg) =>
    buildComboDefinition(cfg.id, cfg.slot1, cfg.slot2, profiles)
  );
}

/**
 * Dynamically generates all C(16, 2) = 120 unique 2-bot team combinations from the 16 AI bots,
 * reflecting any custom bot renames.
 */
export function getAll120BotTeamCombinations(): AllBotComboTeamDefinition[] {
  const profiles = getEffectiveDefaultProfiles();
  const combos: AllBotComboTeamDefinition[] = [];
  for (let i = 0; i < profiles.length; i++) {
    for (let j = i + 1; j < profiles.length; j++) {
      combos.push(buildComboDefinition(`combo_${i}_${j}`, i, j, profiles));
    }
  }
  return combos;
}

/**
 * Finds a bot pair from the 8 built-in teams or any of the 120 unique 2-bot combinations
 * by team name (e.g., "Jimmy & Nina" or "Nina & Jimmy").
 */
export function findAnyBotComboTeamByName(rawName: string): AllBotComboTeamDefinition | undefined {
  const norm = rawName.trim().toLowerCase();
  if (!norm) return undefined;
  const allCombos = getAll120BotTeamCombinations();
  const direct = allCombos.find((c) => c.name.trim().toLowerCase() === norm);
  if (direct) return direct;
  const parts = rawName.split('&').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (parts.length === 2 && parts[0] !== parts[1]) {
    return allCombos.find((c) => {
      const m1 = c.memberNames[0].trim().toLowerCase();
      const m2 = c.memberNames[1].trim().toLowerCase();
      return (m1 === parts[0] && m2 === parts[1]) || (m1 === parts[1] && m2 === parts[0]);
    });
  }
  return undefined;
}

/**
 * Canonical team name for an all-bot pair: uses the built-in "<Male> & <Female>"
 * order if the two bots form one of the 8 built-in bot teams, otherwise "<Bot1> & <Bot2>".
 */
export function resolveBotPairTeamName(bot1: string, bot2: string): string {
  const builtin = findBuiltinBotTeamByMembers(bot1, bot2);
  if (builtin) return builtin.name;
  return buildCombinedPairTeamName(bot1, bot2) || BUILTIN_BOT_TEAM_PRESETS[0];
}

/**
 * Resolves the authoritative display name for a 2-player team:
 * - If BOTH players are AI bots (`!p1.isHuman && !p2.isHuman`), the team name ALWAYS
 *   matches the actual two bots playing on that team (e.g. "Prince & Whitney").
 * - If at least one player is human, preserves the custom team name (falling back to
 *   the combined player names or optional fallback label).
 */
export function resolveTeamDisplayName(
  rawTeamName: string | undefined,
  p1?: { name: string; isHuman?: boolean } | null,
  p2?: { name: string; isHuman?: boolean } | null,
  fallbackLabel = ''
): string {
  const p1Name = p1?.name?.trim() ?? '';
  const p2Name = p2?.name?.trim() ?? '';
  if (p1 && p2 && !p1.isHuman && !p2.isHuman && (p1Name || p2Name)) {
    return resolveBotPairTeamName(p1Name, p2Name);
  }
  const cleanRaw = (rawTeamName ?? '').trim();
  if (cleanRaw) return cleanRaw;
  const combined = buildCombinedPairTeamName(p1Name, p2Name);
  return combined || fallbackLabel;
}

/**
 * Suggests a default team name based on team composition:
 * - 2 Human players -> '' (humans create their own distinctive team name)
 * - 1 Human + 1 Bot -> "<Human> & <Bot>"
 * - 2 Bots -> matching built-in "<Male> & <Female>" pair name, or "<Bot1> & <Bot2>"
 */
export function suggestDefaultTeamName(
  members: readonly string[],
  humanPlayerNames: readonly string[]
): string {
  const clean = sanitizeTeamMemberNames(members);
  if (clean.length < 2) return '';
  const [p1, p2] = clean;
  const humanNorms = new Set(
    humanPlayerNames.map((n) => n.trim().toLowerCase()).filter(Boolean)
  );
  const p1IsHuman = humanNorms.has(p1.toLowerCase());
  const p2IsHuman = humanNorms.has(p2.toLowerCase());

  if (p1IsHuman && p2IsHuman) {
    return '';
  }
  if (p1IsHuman && !p2IsHuman) {
    return buildCombinedPairTeamName(p1, p2);
  }
  if (!p1IsHuman && p2IsHuman) {
    return buildCombinedPairTeamName(p2, p1);
  }
  return resolveBotPairTeamName(p1, p2);
}

export function sanitizeFirestoreSafeId(rawId: string, prefix: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  const base = cleaned || `${prefix}_${Date.now()}`;
  const withPrefix = /^[a-zA-Z0-9_-]+$/.test(base) ? base : `${prefix}_${Date.now()}`;
  return withPrefix.slice(0, 128);
}

/**
 * Sanitizes up to 2 distinct player names (human or bot) associated with a team.
 */
export function sanitizeTeamMemberNames(rawMembers?: readonly unknown[]): string[] {
  if (!Array.isArray(rawMembers)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of rawMembers) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, MAX_TEAM_MEMBER_NAME_LENGTH);
    if (!clean) continue;
    const norm = clean.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(clean);
    if (out.length >= MAX_TEAM_MEMBERS) break;
  }
  return out;
}

export function loadSavedTeamNames(): SavedTeamName[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_SAVED_TEAM_NAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: SavedTeamName[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Partial<SavedTeamName>;
      const name =
        typeof obj.name === 'string' ? obj.name.trim().slice(0, MAX_TEAM_NAME_LENGTH) : '';
      const category: SavedTeamCategory = obj.category === 'bot' ? 'bot' : 'human';
      if (!name) continue;
      // Auto-heal: built-in bot team names must never be overridden with mismatched rosters
      if (category === 'bot' && findBuiltinBotTeamByName(name)) continue;
      const dedupeKey = `${category}__${name.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const id =
        typeof obj.id === 'string' && obj.id.trim()
          ? sanitizeFirestoreSafeId(obj.id.trim(), `team_${category}`)
          : sanitizeFirestoreSafeId(`team_${category}_${name.toLowerCase()}`, `team_${category}`);
      const memberNames = sanitizeTeamMemberNames(obj.memberNames);
      out.push({ id, name, category, memberNames });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveSavedTeamNames(list: readonly SavedTeamName[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_SAVED_TEAM_NAMES_KEY, JSON.stringify(list));
    }
  } catch {
    // ignore quota errors
  }
}

export interface AddSavedTeamResult {
  ok: boolean;
  reason?: 'empty_name' | 'duplicate_name';
  entry?: SavedTeamName;
  nextList: SavedTeamName[];
}

export function addSavedTeamName(
  list: readonly SavedTeamName[],
  rawName: string,
  category: SavedTeamCategory,
  memberNames: readonly string[] = []
): AddSavedTeamResult {
  const cleanName = rawName.trim().slice(0, MAX_TEAM_NAME_LENGTH);
  if (!cleanName) {
    return { ok: false, reason: 'empty_name', nextList: [...list] };
  }
  const norm = cleanName.toLowerCase();
  const existsInSaved = list.some(
    (t) => t.category === category && t.name.trim().toLowerCase() === norm
  );
  const existsInBuiltinBot =
    category === 'bot' &&
    getEffectiveBuiltinBotTeams().some((preset) => preset.name.trim().toLowerCase() === norm);

  if (existsInSaved || existsInBuiltinBot) {
    return { ok: false, reason: 'duplicate_name', nextList: [...list] };
  }

  const slug = norm.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32) || 'custom';
  const entry: SavedTeamName = {
    id: sanitizeFirestoreSafeId(`team_${category}_${slug}_${Date.now()}`, `team_${category}`),
    name: cleanName,
    category,
    memberNames: sanitizeTeamMemberNames(memberNames),
  };
  return {
    ok: true,
    entry,
    nextList: [entry, ...list],
  };
}

export interface UpsertSavedTeamResult {
  ok: boolean;
  created: boolean;
  reason?: 'empty_name';
  entry?: SavedTeamName;
  nextList: SavedTeamName[];
}

/**
 * Creates a new saved team (Human or Bot) or updates an existing saved team's
 * associated roster (`memberNames`) so players stay linked to that team for future use.
 * Also supports saving a custom roster onto a built-in Bot team name when explicitly requested.
 */
export function upsertSavedTeamWithMembers(
  list: readonly SavedTeamName[],
  rawName: string,
  category: SavedTeamCategory,
  memberNames: readonly string[]
): UpsertSavedTeamResult {
  const cleanName = rawName.trim().slice(0, MAX_TEAM_NAME_LENGTH);
  if (!cleanName) {
    return { ok: false, created: false, reason: 'empty_name', nextList: [...list] };
  }
  const cleanMembers = sanitizeTeamMemberNames(memberNames);

  // Never allow a built-in bot team (e.g. "Jim & Janis") to be overwritten with mismatched bots
  if (category === 'bot') {
    const builtin = findBuiltinBotTeamByName(cleanName);
    if (builtin) {
      const cleanedList = list.filter(
        (t) => !(t.category === 'bot' && t.name.trim().toLowerCase() === builtin.name.toLowerCase())
      );
      return {
        ok: true,
        created: false,
        entry: {
          id: builtin.id,
          name: builtin.name,
          category: 'bot',
          memberNames: [...builtin.memberNames],
        },
        nextList: cleanedList,
      };
    }
  }

  const norm = cleanName.toLowerCase();
  const existing = list.find(
    (t) => t.category === category && t.name.trim().toLowerCase() === norm
  );
  if (existing) {
    const updated: SavedTeamName = {
      ...existing,
      name: cleanName,
      memberNames: cleanMembers,
    };
    return {
      ok: true,
      created: false,
      entry: updated,
      nextList: list.map((t) => (t.id === existing.id ? updated : t)),
    };
  }

  const slug = norm.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32) || 'custom';
  const entry: SavedTeamName = {
    id: sanitizeFirestoreSafeId(`team_${category}_${slug}_${Date.now()}`, `team_${category}`),
    name: cleanName,
    category,
    memberNames: cleanMembers,
  };
  return {
    ok: true,
    created: true,
    entry,
    nextList: [entry, ...list],
  };
}

export interface UpdateSavedTeamResult {
  ok: boolean;
  reason?: 'empty_name' | 'not_found' | 'duplicate_name';
  entry?: SavedTeamName;
  nextList: SavedTeamName[];
}

export function updateSavedTeamById(
  list: readonly SavedTeamName[],
  teamId: string,
  rawName: string,
  memberNames: readonly string[]
): UpdateSavedTeamResult {
  const existing = list.find((t) => t.id === teamId);
  if (!existing) {
    return { ok: false, reason: 'not_found', nextList: [...list] };
  }
  const cleanName = rawName.trim().slice(0, MAX_TEAM_NAME_LENGTH);
  if (!cleanName) {
    return { ok: false, reason: 'empty_name', nextList: [...list] };
  }
  const norm = cleanName.toLowerCase();
  const conflict = list.find(
    (t) => t.id !== teamId && t.category === existing.category && t.name.trim().toLowerCase() === norm
  );
  if (conflict) {
    return { ok: false, reason: 'duplicate_name', nextList: [...list] };
  }
  const updated: SavedTeamName = {
    ...existing,
    name: cleanName,
    memberNames: sanitizeTeamMemberNames(memberNames),
  };
  return {
    ok: true,
    entry: updated,
    nextList: list.map((t) => (t.id === teamId ? updated : t)),
  };
}

export function findSavedTeamByName(
  list: readonly SavedTeamName[],
  name: string,
  category?: SavedTeamCategory
): SavedTeamName | undefined {
  const norm = name.trim().toLowerCase();
  if (!norm) return undefined;
  return list.find(
    (t) =>
      t.name.trim().toLowerCase() === norm &&
      (category === undefined || t.category === category)
  );
}

export function renamePlayerInSavedTeams(
  list: readonly SavedTeamName[],
  oldName: string,
  newName: string
): { changedTeams: SavedTeamName[]; nextList: SavedTeamName[] } {
  const oldNorm = oldName.trim().toLowerCase();
  const cleanNew = newName.trim().slice(0, MAX_TEAM_MEMBER_NAME_LENGTH);
  if (!oldNorm || !cleanNew || oldNorm === cleanNew.toLowerCase()) {
    return { changedTeams: [], nextList: [...list] };
  }
  const changedTeams: SavedTeamName[] = [];
  const nextList = list.map((team) => {
    if (!team.memberNames.some((m) => m.trim().toLowerCase() === oldNorm)) {
      return team;
    }
    const updatedMembers = sanitizeTeamMemberNames(
      team.memberNames.map((m) => (m.trim().toLowerCase() === oldNorm ? cleanNew : m))
    );
    const updated: SavedTeamName = { ...team, memberNames: updatedMembers };
    changedTeams.push(updated);
    return updated;
  });
  return { changedTeams, nextList };
}

export function removePlayerFromSavedTeams(
  list: readonly SavedTeamName[],
  playerName: string
): { changedTeams: SavedTeamName[]; nextList: SavedTeamName[] } {
  const norm = playerName.trim().toLowerCase();
  if (!norm) return { changedTeams: [], nextList: [...list] };
  const changedTeams: SavedTeamName[] = [];
  const nextList = list.map((team) => {
    if (!team.memberNames.some((m) => m.trim().toLowerCase() === norm)) {
      return team;
    }
    const updated: SavedTeamName = {
      ...team,
      memberNames: team.memberNames.filter((m) => m.trim().toLowerCase() !== norm),
    };
    changedTeams.push(updated);
    return updated;
  });
  return { changedTeams, nextList };
}

export function removeSavedTeamName(
  list: readonly SavedTeamName[],
  id: string
): { removed?: SavedTeamName; nextList: SavedTeamName[] } {
  const removed = list.find((t) => t.id === id);
  if (!removed) return { nextList: [...list] };
  return {
    removed,
    nextList: list.filter((t) => t.id !== id),
  };
}

export function getSavedHumanTeamNames(list: readonly SavedTeamName[]): SavedTeamName[] {
  return list.filter((t) => t.category === 'human');
}

export function getSavedBotTeamNames(list: readonly SavedTeamName[]): SavedTeamName[] {
  return list.filter((t) => t.category === 'bot');
}

export function getAllBotTeamNameOptions(list: readonly SavedTeamName[]): string[] {
  const customBots = getSavedBotTeamNames(list).map((t) => t.name);
  const seen = new Set(customBots.map((n) => n.toLowerCase()));
  const builtins = getEffectiveBuiltinBotTeams()
    .map((t) => t.name)
    .filter((p) => !seen.has(p.toLowerCase()));
  return [...customBots, ...builtins];
}

export interface LineupDuplicateCheckResult {
  ok: boolean;
  /** Player names appearing more than once in the game (including across both teams) */
  duplicateNames: string[];
  /** Player names specifically found on BOTH Team 1 and Team 2 */
  crossTeamConflicts: string[];
}

/**
 * Verifies that no player (human or bot) plays on both teams at the same time
 * or occupies two seats in the same match.
 */
export function validateTableLineupNoDuplicates(
  team1Players: readonly string[],
  team2Players: readonly string[]
): LineupDuplicateCheckResult {
  const t1Norms = new Map<string, string>();
  const duplicates = new Set<string>();
  const crossTeam = new Set<string>();

  for (const raw of team1Players) {
    const clean = raw.trim();
    if (!clean) continue;
    const norm = clean.toLowerCase();
    if (t1Norms.has(norm)) {
      duplicates.add(clean);
    } else {
      t1Norms.set(norm, clean);
    }
  }

  const t2Norms = new Set<string>();
  for (const raw of team2Players) {
    const clean = raw.trim();
    if (!clean) continue;
    const norm = clean.toLowerCase();
    if (t1Norms.has(norm)) {
      duplicates.add(t1Norms.get(norm) ?? clean);
      crossTeam.add(t1Norms.get(norm) ?? clean);
    }
    if (t2Norms.has(norm)) {
      duplicates.add(clean);
    } else {
      t2Norms.add(norm);
    }
  }

  return {
    ok: duplicates.size === 0,
    duplicateNames: Array.from(duplicates),
    crossTeamConflicts: Array.from(crossTeam),
  };
}

export interface ResolveSavedTeamSelectionParams {
  targetTeam: 'team1' | 'team2';
  savedMembers: readonly string[];
  currentHumanName: string;
  /** [opp1 (team2), partner (team1), opp2 (team2)] */
  currentBots: readonly [string, string, string];
  /** All known players available at the table */
  availableRosterNames: readonly string[];
  /** Names of saved human profiles (preferred for the Play As seat when selecting Team 1) */
  humanProfileNames: readonly string[];
}

export interface ResolveSavedTeamSelectionResult {
  nextHumanName: string;
  nextBots: [string, string, string];
  /** Players that conflicted with the opposing team and were cleanly swapped or substituted */
  conflictNotices: {
    playerName: string;
    action: 'moved_from_team2' | 'skipped_already_on_team1';
    replacementName?: string;
  }[];
}

/**
 * Applies a saved team's associated players to either Team 1 or Team 2 while strictly
 * preventing any player (human or bot) from playing on both teams at once.
 */
export function resolveSavedTeamLineupSelection(
  params: ResolveSavedTeamSelectionParams
): ResolveSavedTeamSelectionResult {
  const {
    targetTeam,
    savedMembers,
    currentHumanName,
    currentBots,
    availableRosterNames,
    humanProfileNames,
  } = params;

  const rosterLookup = new Map<string, string>();
  for (const name of availableRosterNames) {
    const clean = name.trim();
    if (clean && !rosterLookup.has(clean.toLowerCase())) {
      rosterLookup.set(clean.toLowerCase(), clean);
    }
  }
  const humanSet = new Set(humanProfileNames.map((n) => n.trim().toLowerCase()).filter(Boolean));

  const validSaved = sanitizeTeamMemberNames(savedMembers)
    .map((m) => rosterLookup.get(m.toLowerCase()))
    .filter((m): m is string => Boolean(m));

  const conflictNotices: ResolveSavedTeamSelectionResult['conflictNotices'] = [];

  let nextHuman = currentHumanName.trim();
  let opp1 = currentBots[0];
  let partner = currentBots[1];
  let opp2 = currentBots[2];

  const pickReplacement = (usedNorms: Set<string>, preferred?: string): string => {
    if (preferred && preferred.trim() && !usedNorms.has(preferred.trim().toLowerCase())) {
      const canonical = rosterLookup.get(preferred.trim().toLowerCase()) ?? preferred.trim();
      usedNorms.add(canonical.toLowerCase());
      return canonical;
    }
    for (const candidate of availableRosterNames) {
      const clean = candidate.trim();
      if (clean && !usedNorms.has(clean.toLowerCase())) {
        usedNorms.add(clean.toLowerCase());
        return clean;
      }
    }
    return preferred ?? currentBots[0];
  };

  if (validSaved.length === 0) {
    return {
      nextHumanName: nextHuman,
      nextBots: [opp1, partner, opp2],
      conflictNotices,
    };
  }

  if (targetTeam === 'team1') {
    const prevHuman = nextHuman;
    const prevPartner = partner;

    // Decide which saved member takes Seat 0 (Play As) vs Seat 2 (Partner)
    const humanIdx = validSaved.findIndex((m) => humanSet.has(m.toLowerCase()));
    if (validSaved.length === 2) {
      if (humanIdx === 1) {
        nextHuman = validSaved[1];
        partner = validSaved[0];
      } else if (humanIdx === 0) {
        nextHuman = validSaved[0];
        partner = validSaved[1];
      } else {
        // Neither saved member is a human profile — keep current human if not conflicting, or assign partner
        partner = validSaved.find((m) => m.toLowerCase() !== nextHuman.toLowerCase()) ?? validSaved[0];
      }
    } else if (validSaved.length === 1) {
      const only = validSaved[0];
      if (humanSet.has(only.toLowerCase())) {
        nextHuman = only;
      } else if (only.toLowerCase() !== nextHuman.toLowerCase()) {
        partner = only;
      }
    }

    // Ensure Team 1 itself has two distinct players
    const team1Norms = new Set<string>();
    if (nextHuman) team1Norms.add(nextHuman.toLowerCase());
    if (!partner || team1Norms.has(partner.toLowerCase())) {
      partner = pickReplacement(team1Norms, prevPartner);
    } else {
      team1Norms.add(partner.toLowerCase());
    }

    // Check Team 2 seats for cross-team conflicts and cleanly swap/substitute displaced players
    const usedNorms = new Set<string>(team1Norms);
    const displacedPool = [prevPartner, prevHuman].filter(
      (n) => n && n.trim() && !usedNorms.has(n.trim().toLowerCase())
    );

    if (opp1 && usedNorms.has(opp1.toLowerCase())) {
      const conflicted = opp1;
      const replacement = pickReplacement(usedNorms, displacedPool.shift());
      opp1 = replacement;
      conflictNotices.push({
        playerName: conflicted,
        action: 'moved_from_team2',
        replacementName: replacement,
      });
    } else if (opp1) {
      usedNorms.add(opp1.toLowerCase());
    }

    if (opp2 && usedNorms.has(opp2.toLowerCase())) {
      const conflicted = opp2;
      const replacement = pickReplacement(usedNorms, displacedPool.shift());
      opp2 = replacement;
      conflictNotices.push({
        playerName: conflicted,
        action: 'moved_from_team2',
        replacementName: replacement,
      });
    } else if (opp2) {
      usedNorms.add(opp2.toLowerCase());
    }

    return {
      nextHumanName: nextHuman,
      nextBots: [opp1, partner, opp2],
      conflictNotices,
    };
  }

  // targetTeam === 'team2': Team 1 stays intact; never let Team 2 steal or duplicate a Team 1 player!
  const usedNorms = new Set<string>();
  if (nextHuman) usedNorms.add(nextHuman.toLowerCase());
  if (partner) usedNorms.add(partner.toLowerCase());

  const resolvedTeam2: string[] = [];
  for (const desired of validSaved) {
    if (usedNorms.has(desired.toLowerCase())) {
      const fallback = pickReplacement(
        usedNorms,
        resolvedTeam2.length === 0 ? opp1 : opp2
      );
      resolvedTeam2.push(fallback);
      conflictNotices.push({
        playerName: desired,
        action: 'skipped_already_on_team1',
        replacementName: fallback,
      });
    } else {
      usedNorms.add(desired.toLowerCase());
      resolvedTeam2.push(desired);
    }
  }

  while (resolvedTeam2.length < 2) {
    const existingCandidate = resolvedTeam2.length === 0 ? opp1 : opp2;
    resolvedTeam2.push(pickReplacement(usedNorms, existingCandidate));
  }

  return {
    nextHumanName: nextHuman,
    nextBots: [resolvedTeam2[0], partner, resolvedTeam2[1]],
    conflictNotices,
  };
}
