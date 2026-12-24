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
} from './savedTeams';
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
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        name: cleanName,
        gender,
        skillLevel,
        defaultAvatarId,
        isHumanProfile: true,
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

  try {
    await ensureUserProfileDoc(uid);
    const ref = doc(db, 'users', uid, 'savedTeams', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: cleanName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        name: cleanName,
        category,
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
          isHumanProfile: true,
        } as SavedCustomPlayer;
      })
      .filter((p): p is SavedCustomPlayer => p !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, playersPath);
  }

  // Merge local human players not yet in cloud
  const mergedPlayers: SavedCustomPlayer[] = [...cloudPlayers];
  const seenPlayerNames = new Set(mergedPlayers.map((p) => p.name.trim().toLowerCase()));
  for (const local of localHumanPlayers) {
    if (!local.isHumanProfile) continue;
    const norm = local.name.trim().toLowerCase();
    if (!norm || seenPlayerNames.has(norm)) continue;
    const normalized: SavedCustomPlayer = {
      ...local,
      id: sanitizePlayerDocId(local.id),
      isHumanProfile: true,
    };
    seenPlayerNames.add(norm);
    mergedPlayers.push(normalized);
    await upsertCloudHumanPlayer(uid, normalized);
  }

  // 2. Load Saved Teams (Human + Bot)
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
        return {
          id: d.id,
          name,
          category,
        } as SavedTeamName;
      })
      .filter((t): t is SavedTeamName => t !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, teamsPath);
  }

  const mergedTeams: SavedTeamName[] = [...cloudTeams];
  const seenTeamKeys = new Set(
    mergedTeams.map((t) => `${t.category}__${t.name.trim().toLowerCase()}`)
  );
  for (const local of localSavedTeams) {
    const key = `${local.category}__${local.name.trim().toLowerCase()}`;
    if (seenTeamKeys.has(key)) continue;
    const normalized: SavedTeamName = {
      ...local,
      id: sanitizeTeamDocId(local.id, local.category),
    };
    seenTeamKeys.add(key);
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
