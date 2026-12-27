import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BotSkillLevel, PlayerGender, SavedCustomPlayer } from '../types/canasta';
import { normalizeSkillAvatarId } from './players';
import {
  MAX_TEAM_NAME_LENGTH,
  SavedTeamCategory,
  SavedTeamName,
  sanitizeFirestoreSafeId,
  sanitizeTeamMemberNames,
} from './savedTeams';
import { MatchLogEntry, mergeMatchLogs, sanitizeMatchLogEntry } from './matchLog';
import {
  CupLeagueSeason,
  mergeCupLeagues,
  sanitizeCupLeagueSeason,
} from './cupLeague';
import {
  FRESH_START_CLOUD_CUTOFF_MS,
  hasLegacyNoveltyTeamReference,
} from './freshStart';
import { OperationType, db, handleFirestoreError } from '../firebase';

const MAX_PLAYER_NAME_LENGTH = 18;
const MAX_AVATAR_ID_LENGTH = 200;
const BOT_ID_PATTERN = /^bot_([0-9]|1[0-5])$/;

function sanitizePlayerDocId(id: string): string {
  return sanitizeFirestoreSafeId(id, 'hp');
}

function sanitizeTeamDocId(id: string, category: SavedTeamCategory): string {
  return sanitizeFirestoreSafeId(id, `team_${category}`);
}

export async function ensureUserProfileDoc(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertCloudHumanPlayer(
  uid: string,
  player: SavedCustomPlayer
): Promise<void> {
  const safeId = sanitizePlayerDocId(player.id);
  const path = `users/${uid}/humanPlayers/${safeId}`;
  const cleanName = player.name.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
  if (!cleanName) return;

  const gender: PlayerGender = player.gender === 'female' ? 'female' : 'male';
  const skillLevel: BotSkillLevel =
    player.skillLevel === 'beginner' ||
    player.skillLevel === 'expert' ||
    player.skillLevel === 'guru'
      ? player.skillLevel
      : 'intermediate';
  const defaultAvatarId = normalizeSkillAvatarId(player.defaultAvatarId, gender, skillLevel).slice(
    0,
    MAX_AVATAR_ID_LENGTH
  );

  const isHumanProfile = player.isHumanProfile === true;

  try {
    await ensureUserProfileDoc(uid);
    const ref = doc(db, 'users', uid, 'humanPlayers', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: cleanName,
        gender,
        skillLevel,
        defaultAvatarId,
        isHumanProfile,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        name: cleanName,
        gender,
        skillLevel,
        defaultAvatarId,
        isHumanProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudHumanPlayer(uid: string, playerId: string): Promise<void> {
  const safeId = sanitizePlayerDocId(playerId);
  const path = `users/${uid}/humanPlayers/${safeId}`;
  try {
    await ensureUserProfileDoc(uid);
    await deleteDoc(doc(db, 'users', uid, 'humanPlayers', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCloudSavedTeam(uid: string, team: SavedTeamName): Promise<void> {
  const safeId = sanitizeTeamDocId(team.id, team.category);
  const path = `users/${uid}/savedTeams/${safeId}`;
  const cleanName = team.name.trim().slice(0, MAX_TEAM_NAME_LENGTH);
  if (!cleanName) return;
  const category: SavedTeamCategory = team.category === 'bot' ? 'bot' : 'human';
  const memberNames = sanitizeTeamMemberNames(team.memberNames);

  try {
    await ensureUserProfileDoc(uid);
    const ref = doc(db, 'users', uid, 'savedTeams', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: cleanName,
        memberNames,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        name: cleanName,
        category,
        memberNames,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudSavedTeam(
  uid: string,
  teamId: string,
  category: SavedTeamCategory = 'human'
): Promise<void> {
  const safeId = sanitizeTeamDocId(teamId, category);
  const path = `users/${uid}/savedTeams/${safeId}`;
  try {
    await ensureUserProfileDoc(uid);
    await deleteDoc(doc(db, 'users', uid, 'savedTeams', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCloudBotOverride(
  uid: string,
  botId: string,
  customName: string
): Promise<void> {
  if (!BOT_ID_PATTERN.test(botId)) return;
  const cleanName = customName.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
  if (!cleanName) return;
  const path = `users/${uid}/botOverrides/${botId}`;

  try {
    await ensureUserProfileDoc(uid);
    const ref = doc(db, 'users', uid, 'botOverrides', botId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        customName: cleanName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        botId,
        customName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudBotOverride(uid: string, botId: string): Promise<void> {
  if (!BOT_ID_PATTERN.test(botId)) return;
  const path = `users/${uid}/botOverrides/${botId}`;
  try {
    await ensureUserProfileDoc(uid);
    await deleteDoc(doc(db, 'users', uid, 'botOverrides', botId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface MergedCloudRoster {
  humanPlayers: SavedCustomPlayer[];
  savedTeams: SavedTeamName[];
  botOverrides: Record<string, string>;
}

/**
 * Loads the signed-in user's saved Human players, saved Human/Bot team names,
 * and custom AI bot renames from Firestore, merges any local-only records up to
 * Firestore once, and returns the unified persistent roster.
 */
export async function loadAndMergeCloudRoster(
  uid: string,
  localHumanPlayers: readonly SavedCustomPlayer[],
  localSavedTeams: readonly SavedTeamName[],
  localBotOverrides: Record<string, string>
): Promise<MergedCloudRoster> {
  await ensureUserProfileDoc(uid);

  // 1. Load Human Players
  const playersPath = `users/${uid}/humanPlayers`;
  let cloudPlayers: SavedCustomPlayer[] = [];
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'humanPlayers'), where('ownerId', '==', uid), limit(100))
    );
    cloudPlayers = snap.docs
      .map((d) => {
        const data = d.data();
        const name = typeof data.name === 'string' ? data.name.trim().slice(0, MAX_PLAYER_NAME_LENGTH) : '';
        if (!name) return null;
        const gender: PlayerGender = data.gender === 'female' ? 'female' : 'male';
        const skillLevel: BotSkillLevel =
          data.skillLevel === 'beginner' ||
          data.skillLevel === 'expert' ||
          data.skillLevel === 'guru'
            ? data.skillLevel
            : 'intermediate';
        return {
          id: d.id,
          name,
          gender,
          skillLevel,
          defaultAvatarId: normalizeSkillAvatarId(
            typeof data.defaultAvatarId === 'string' ? data.defaultAvatarId : undefined,
            gender,
            skillLevel
          ),
          isHumanProfile: data.isHumanProfile !== false,
        } as SavedCustomPlayer;
      })
      .filter((p): p is SavedCustomPlayer => p !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, playersPath);
  }

  // Merge local custom players (both Human and Custom Bot) not yet in cloud
  const mergedPlayers: SavedCustomPlayer[] = [...cloudPlayers];
  const seenPlayerNames = new Set(mergedPlayers.map((p) => p.name.trim().toLowerCase()));
  for (const local of localHumanPlayers) {
    const norm = local.name.trim().toLowerCase();
    if (!norm || seenPlayerNames.has(norm)) continue;
    const normalized: SavedCustomPlayer = {
      ...local,
      id: sanitizePlayerDocId(local.id),
      isHumanProfile: local.isHumanProfile === true,
    };
    seenPlayerNames.add(norm);
    mergedPlayers.push(normalized);
    await upsertCloudHumanPlayer(uid, normalized);
  }

  // 2. Load Saved Teams (Human + Bot) including associated memberNames
  const teamsPath = `users/${uid}/savedTeams`;
  let cloudTeams: SavedTeamName[] = [];
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'savedTeams'), where('ownerId', '==', uid), limit(100))
    );
    cloudTeams = snap.docs
      .map((d) => {
        const data = d.data();
        const name = typeof data.name === 'string' ? data.name.trim().slice(0, MAX_TEAM_NAME_LENGTH) : '';
        if (!name) return null;
        const category: SavedTeamCategory = data.category === 'bot' ? 'bot' : 'human';
        const memberNames = sanitizeTeamMemberNames(
          Array.isArray(data.memberNames) ? data.memberNames : []
        );
        return {
          id: d.id,
          name,
          category,
          memberNames,
        } as SavedTeamName;
      })
      .filter((t): t is SavedTeamName => t !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, teamsPath);
  }

  const mergedTeams: SavedTeamName[] = [...cloudTeams];
  const teamIndexByKey = new Map<string, number>();
  mergedTeams.forEach((t, idx) => {
    teamIndexByKey.set(`${t.category}__${t.name.trim().toLowerCase()}`, idx);
  });
  for (const local of localSavedTeams) {
    const key = `${local.category}__${local.name.trim().toLowerCase()}`;
    const existingIdx = teamIndexByKey.get(key);
    const cleanMembers = sanitizeTeamMemberNames(local.memberNames);
    if (existingIdx !== undefined) {
      // Backfill local memberNames to cloud if cloud team has none saved yet
      const existingTeam = mergedTeams[existingIdx];
      if (existingTeam.memberNames.length === 0 && cleanMembers.length > 0) {
        const updatedTeam: SavedTeamName = { ...existingTeam, memberNames: cleanMembers };
        mergedTeams[existingIdx] = updatedTeam;
        await upsertCloudSavedTeam(uid, updatedTeam);
      }
      continue;
    }
    const normalized: SavedTeamName = {
      ...local,
      id: sanitizeTeamDocId(local.id, local.category),
      memberNames: cleanMembers,
    };
    teamIndexByKey.set(key, mergedTeams.length);
    mergedTeams.push(normalized);
    await upsertCloudSavedTeam(uid, normalized);
  }

  // 3. Load Bot Name Overrides
  const overridesPath = `users/${uid}/botOverrides`;
  const mergedOverrides: Record<string, string> = {};
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'botOverrides'), where('ownerId', '==', uid), limit(20))
    );
    for (const d of snap.docs) {
      const data = d.data();
      if (BOT_ID_PATTERN.test(d.id) && typeof data.customName === 'string' && data.customName.trim()) {
        mergedOverrides[d.id] = data.customName.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, overridesPath);
  }

  for (const [botId, customName] of Object.entries(localBotOverrides)) {
    if (!BOT_ID_PATTERN.test(botId) || !customName.trim()) continue;
    if (!mergedOverrides[botId]) {
      const clean = customName.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
      mergedOverrides[botId] = clean;
      await upsertCloudBotOverride(uid, botId, clean);
    }
  }

  return {
    humanPlayers: mergedPlayers,
    savedTeams: mergedTeams,
    botOverrides: mergedOverrides,
  };
}

function sanitizeMatchLogDocId(id: string): string {
  return sanitizeFirestoreSafeId(id, 'ml');
}

export async function upsertCloudMatchLog(uid: string, entry: MatchLogEntry): Promise<void> {
  const clean = sanitizeMatchLogEntry(entry);
  if (!clean) return;
  const safeId = sanitizeMatchLogDocId(clean.id);
  const path = `users/${uid}/matchLogs/${safeId}`;

  try {
    await ensureUserProfileDoc(uid);
    const ref = doc(db, 'users', uid, 'matchLogs', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) return; // Immutable append-only log already saved

    await setDoc(ref, {
      ownerId: uid,
      matchId: safeId,
      playedAtMs: clean.playedAtMs,
      mode: clean.mode,
      leagueId: clean.leagueId,
      roomCode: clean.roomCode,
      tournamentId: clean.tournamentId,
      tournamentName: clean.tournamentName,
      myTeamId: clean.myTeamId,
      winnerTeamId: clean.winnerTeamId,
      myWon: clean.myWon,
      roundsPlayed: clean.roundsPlayed,
      maxRounds: clean.maxRounds,
      team1Name: clean.team1Name,
      team2Name: clean.team2Name,
      team1Score: clean.team1Score,
      team2Score: clean.team2Score,
      team1Pure: clean.team1Pure,
      team1Impure: clean.team1Impure,
      team1Cut22: clean.team1Cut22,
      team1Sorties: clean.team1Sorties,
      team1Classiques: clean.team1Classiques,
      team2Pure: clean.team2Pure,
      team2Impure: clean.team2Impure,
      team2Cut22: clean.team2Cut22,
      team2Sorties: clean.team2Sorties,
      team2Classiques: clean.team2Classiques,
      players: clean.players,
      rounds: clean.rounds,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudMatchLog(uid: string, matchId: string): Promise<void> {
  const safeId = sanitizeMatchLogDocId(matchId);
  const path = `users/${uid}/matchLogs/${safeId}`;
  try {
    await ensureUserProfileDoc(uid);
    await deleteDoc(doc(db, 'users', uid, 'matchLogs', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllCloudMatchLogs(uid: string): Promise<void> {
  const path = `users/${uid}/matchLogs`;
  try {
    await ensureUserProfileDoc(uid);
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'matchLogs'), where('ownerId', '==', uid), limit(250))
    );
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadAndMergeCloudMatchLogs(
  uid: string,
  localLogs: readonly MatchLogEntry[]
): Promise<{ mergedLogs: MatchLogEntry[]; cloudOnlyLogs: MatchLogEntry[] }> {
  await ensureUserProfileDoc(uid);
  const path = `users/${uid}/matchLogs`;
  let cloudLogs: MatchLogEntry[] = [];
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'matchLogs'), where('ownerId', '==', uid), limit(200))
    );
    cloudLogs = snap.docs
      .map((d) => {
        const data = d.data();
        return sanitizeMatchLogEntry({
          ...data,
          id: typeof data.matchId === 'string' && data.matchId ? data.matchId : d.id,
        });
      })
      .filter((item): item is MatchLogEntry => item !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  const localIds = new Set(localLogs.map((l) => l.id));
  const cloudIds = new Set(cloudLogs.map((c) => c.id));
  const cloudOnlyLogs = cloudLogs.filter((c) => !localIds.has(c.id));

  // Push any local-only logs up to Firestore so they persist across devices/updates
  const localOnly = localLogs.filter((l) => !cloudIds.has(l.id));
  for (const item of localOnly) {
    await upsertCloudMatchLog(uid, item);
  }

  return {
    mergedLogs: mergeMatchLogs(localLogs, cloudLogs),
    cloudOnlyLogs,
  };
}

function sanitizeCupLeagueDocId(id: string): string {
  return sanitizeFirestoreSafeId(id, 'cup');
}

export async function upsertCloudCupLeague(
  uid: string,
  league: CupLeagueSeason
): Promise<void> {
  const clean = sanitizeCupLeagueSeason(league);
  if (!clean) return;
  const safeId = sanitizeCupLeagueDocId(clean.id);
  const path = `users/${uid}/cupLeagues/${safeId}`;

  try {
    await ensureUserProfileDoc(uid);
    const ref = doc(db, 'users', uid, 'cupLeagues', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingData = snap.data();
      if (existingData?.status === 'COMPLETED') {
        return; // Terminal completed season is locked in Firestore
      }
      await updateDoc(ref, {
        name: clean.name,
        status: clean.status,
        updatedAtMs: clean.updatedAtMs,
        regularFixtures: clean.regularFixtures,
        playoffSeries: clean.playoffSeries,
        championTeamId: clean.championTeamId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        leagueId: safeId,
        name: clean.name,
        status: clean.status,
        createdAtMs: clean.createdAtMs,
        updatedAtMs: clean.updatedAtMs,
        matchesPerTeam: clean.matchesPerTeam,
        playoffTeamCount: clean.playoffTeamCount,
        playoffBestOf: clean.playoffBestOf,
        teams: clean.teams,
        regularFixtures: clean.regularFixtures,
        playoffSeries: clean.playoffSeries,
        championTeamId: clean.championTeamId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudCupLeague(uid: string, leagueId: string): Promise<void> {
  const safeId = sanitizeCupLeagueDocId(leagueId);
  const path = `users/${uid}/cupLeagues/${safeId}`;
  try {
    await ensureUserProfileDoc(uid);
    await deleteDoc(doc(db, 'users', uid, 'cupLeagues', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadAndMergeCloudCupLeagues(
  uid: string,
  localLeagues: readonly CupLeagueSeason[]
): Promise<CupLeagueSeason[]> {
  await ensureUserProfileDoc(uid);
  const path = `users/${uid}/cupLeagues`;
  let cloudLeagues: CupLeagueSeason[] = [];
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'cupLeagues'), where('ownerId', '==', uid), limit(30))
    );
    cloudLeagues = snap.docs
      .map((d) => {
        const data = d.data();
        return sanitizeCupLeagueSeason({
          ...data,
          id: typeof data.leagueId === 'string' && data.leagueId ? data.leagueId : d.id,
        });
      })
      .filter((item): item is CupLeagueSeason => item !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  const cloudById = new Map(cloudLeagues.map((c) => [c.id, c]));
  for (const local of localLeagues) {
    const remote = cloudById.get(local.id);
    if (!remote || (local.updatedAtMs > remote.updatedAtMs && remote.status !== 'COMPLETED')) {
      await upsertCloudCupLeague(uid, local);
    }
  }

  return mergeCupLeagues(localLeagues, cloudLeagues);
}

function readTimestampMs(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    try {
      const ms = (val as { toMillis: () => number }).toMillis();
      return Number.isFinite(ms) ? ms : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * One-time cleanup of pre-reset Cloud Save data (match logs, Cup Leagues, old bot teams,
 * and old bot renames created before FRESH_START_CLOUD_CUTOFF_MS, plus any legacy novelty bot teams)
 * so stale data never syncs back onto any device after starting fresh.
 */
export async function purgeLegacyCloudDataBeforeFreshStart(uid: string): Promise<void> {
  await ensureUserProfileDoc(uid);

  // 1. Delete pre-reset match logs or match logs referencing legacy novelty bot teams
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'matchLogs'), where('ownerId', '==', uid), limit(250))
    );
    const toDelete = snap.docs.filter((d) => {
      const data = d.data();
      const playedAtMs = readTimestampMs(data.playedAtMs) ?? readTimestampMs(data.createdAt);
      const isBeforeCutoff = playedAtMs === null || playedAtMs < FRESH_START_CLOUD_CUTOFF_MS;
      const hasLegacyTeam =
        hasLegacyNoveltyTeamReference(typeof data.team1Name === 'string' ? data.team1Name : '') ||
        hasLegacyNoveltyTeamReference(typeof data.team2Name === 'string' ? data.team2Name : '');
      return isBeforeCutoff || hasLegacyTeam;
    });
    await Promise.all(toDelete.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/matchLogs`);
  }

  // 2. Delete pre-reset Cup League seasons or seasons containing legacy novelty bot teams
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'cupLeagues'), where('ownerId', '==', uid), limit(50))
    );
    const toDelete = snap.docs.filter((d) => {
      const data = d.data();
      const createdAtMs = readTimestampMs(data.createdAtMs) ?? readTimestampMs(data.createdAt);
      const isBeforeCutoff = createdAtMs === null || createdAtMs < FRESH_START_CLOUD_CUTOFF_MS;
      const teamsArr = Array.isArray(data.teams) ? data.teams : [];
      const hasLegacyTeam = teamsArr.some(
        (t) =>
          t &&
          typeof t === 'object' &&
          hasLegacyNoveltyTeamReference(typeof (t as { name?: unknown }).name === 'string' ? (t as { name: string }).name : '')
      );
      return isBeforeCutoff || hasLegacyTeam;
    });
    await Promise.all(toDelete.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/cupLeagues`);
  }

  // 3. Delete pre-reset saved bot teams or any saved team with a legacy novelty bot team name
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'savedTeams'), where('ownerId', '==', uid), limit(100))
    );
    const toDelete = snap.docs.filter((d) => {
      const data = d.data();
      const name = typeof data.name === 'string' ? data.name : '';
      const category = data.category === 'bot' ? 'bot' : 'human';
      if (hasLegacyNoveltyTeamReference(name)) return true;
      if (category === 'bot') {
        const createdAtMs = readTimestampMs(data.createdAt);
        return createdAtMs === null || createdAtMs < FRESH_START_CLOUD_CUTOFF_MS;
      }
      return false;
    });
    await Promise.all(toDelete.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/savedTeams`);
  }

  // 4. Delete pre-reset bot name overrides
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'botOverrides'), where('ownerId', '==', uid), limit(20))
    );
    const toDelete = snap.docs.filter((d) => {
      const createdAtMs = readTimestampMs(d.data().createdAt);
      return createdAtMs === null || createdAtMs < FRESH_START_CLOUD_CUTOFF_MS;
    });
    await Promise.all(toDelete.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/botOverrides`);
  }
}

/**
 * Unconditionally clears Cloud Save game data for a manual Fresh Start.
 * Always deletes match logs, Cup Leagues, bot overrides, and saved bot teams.
 * When `includeHumanProfiles` is true, also deletes custom human players and human teams.
 */
export async function clearAllCloudFreshStartData(
  uid: string,
  options?: { includeHumanProfiles?: boolean }
): Promise<void> {
  await ensureUserProfileDoc(uid);

  await clearAllCloudMatchLogs(uid);

  try {
    const cupSnap = await getDocs(
      query(collection(db, 'users', uid, 'cupLeagues'), where('ownerId', '==', uid), limit(50))
    );
    await Promise.all(cupSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/cupLeagues`);
  }

  try {
    const overrideSnap = await getDocs(
      query(collection(db, 'users', uid, 'botOverrides'), where('ownerId', '==', uid), limit(20))
    );
    await Promise.all(overrideSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/botOverrides`);
  }

  try {
    const teamsSnap = await getDocs(
      query(collection(db, 'users', uid, 'savedTeams'), where('ownerId', '==', uid), limit(100))
    );
    const toDelete = options?.includeHumanProfiles
      ? teamsSnap.docs
      : teamsSnap.docs.filter((d) => d.data().category === 'bot');
    await Promise.all(toDelete.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/savedTeams`);
  }

  if (options?.includeHumanProfiles) {
    try {
      const playersSnap = await getDocs(
        query(collection(db, 'users', uid, 'humanPlayers'), where('ownerId', '==', uid), limit(100))
      );
      await Promise.all(playersSnap.docs.map((d) => deleteDoc(d.ref)));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/humanPlayers`);
    }
  }
}


