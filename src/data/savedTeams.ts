export type SavedTeamCategory = 'human' | 'bot';

export interface SavedTeamName {
  id: string;
  name: string;
  category: SavedTeamCategory;
}

export const STORAGE_SAVED_TEAM_NAMES_KEY = 'canasta_iphone_saved_team_names_v1';

export const BUILTIN_BOT_TEAM_PRESETS: readonly string[] = [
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
];

export const MAX_TEAM_NAME_LENGTH = 24;

export function sanitizeFirestoreSafeId(rawId: string, prefix: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  const base = cleaned || `${prefix}_${Date.now()}`;
  const withPrefix = /^[a-zA-Z0-9_-]+$/.test(base) ? base : `${prefix}_${Date.now()}`;
  return withPrefix.slice(0, 128);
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
      const dedupeKey = `${category}__${name.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const id =
        typeof obj.id === 'string' && obj.id.trim()
          ? sanitizeFirestoreSafeId(obj.id.trim(), `team_${category}`)
          : sanitizeFirestoreSafeId(`team_${category}_${name.toLowerCase()}`, `team_${category}`);
      out.push({ id, name, category });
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
  category: SavedTeamCategory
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
    BUILTIN_BOT_TEAM_PRESETS.some((preset) => preset.trim().toLowerCase() === norm);

  if (existsInSaved || existsInBuiltinBot) {
    return { ok: false, reason: 'duplicate_name', nextList: [...list] };
  }

  const slug = norm.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32) || 'custom';
  const entry: SavedTeamName = {
    id: sanitizeFirestoreSafeId(`team_${category}_${slug}_${Date.now()}`, `team_${category}`),
    name: cleanName,
    category,
  };
  return {
    ok: true,
    entry,
    nextList: [entry, ...list],
  };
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
  const builtins = BUILTIN_BOT_TEAM_PRESETS.filter((p) => !seen.has(p.toLowerCase()));
  return [...customBots, ...builtins];
}
