export type SavedTeamCategory = 'human' | 'bot';

export interface SavedTeamName {
  id: string;
  name: string;
  category: SavedTeamCategory;
  /** Up to 2 associated player names (human or bot) remembered with this team */
  memberNames: string[];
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
export const MAX_TEAM_MEMBER_NAME_LENGTH = 18;
export const MAX_TEAM_MEMBERS = 2;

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
    BUILTIN_BOT_TEAM_PRESETS.some((preset) => preset.trim().toLowerCase() === norm);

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
  const builtins = BUILTIN_BOT_TEAM_PRESETS.filter((p) => !seen.has(p.toLowerCase()));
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
