import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FRESH_START_EPOCH,
  FRESH_START_GAME_AND_STATS_KEYS,
  FRESH_START_HUMAN_PROFILE_KEYS,
  STORAGE_FRESH_START_EPOCH_KEY,
  StorageLike,
  executeLocalFreshStart,
  hasCompletedCloudFreshStartForUid,
  hasLegacyNoveltyTeamReference,
  markCloudFreshStartCompletedForUid,
  runAutomaticFreshStartMigrationIfNeeded,
} from './freshStart';
import { STORAGE_SAVED_TEAM_NAMES_KEY } from './savedTeams';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  dump: () => Record<string, string>;
} {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

test('hasLegacyNoveltyTeamReference catches retired bot novelty names and formatted labels', () => {
  assert.equal(hasLegacyNoveltyTeamReference('The Wild Card Wizards'), true);
  assert.equal(hasLegacyNoveltyTeamReference('The Wild Card Wizards (Freddie & Dolly)'), true);
  assert.equal(hasLegacyNoveltyTeamReference('Grand Guru Council'), true);
  assert.equal(hasLegacyNoveltyTeamReference('Meld & Mild'), true);
  assert.equal(hasLegacyNoveltyTeamReference('Freddie & Dolly'), true);
  assert.equal(hasLegacyNoveltyTeamReference('Jim & Janis'), false);
  assert.equal(hasLegacyNoveltyTeamReference('Jimmy & Dolly'), false);
  assert.equal(hasLegacyNoveltyTeamReference('Rimouski Oceanic'), false);
  assert.equal(hasLegacyNoveltyTeamReference(''), false);
  assert.equal(hasLegacyNoveltyTeamReference(null), false);
});

test('runAutomaticFreshStartMigrationIfNeeded wipes legacy game/stats/bot keys once and keeps custom Human teams', () => {
  const savedTeamsPayload = JSON.stringify([
    {
      id: 'team_bot_legacy',
      name: 'The Wild Card Wizards',
      category: 'bot',
      members: ['Freddie', 'Dolly'],
      createdAt: 1000,
    },
    {
      id: 'team_bot_custom',
      name: 'Old Bot Squad',
      category: 'bot',
      members: ['Jimmy', 'Janis'],
      createdAt: 1001,
    },
    {
      id: 'team_human_custom',
      name: 'Rimouski Aces',
      category: 'human',
      members: ['Gillis', 'Sophie'],
      createdAt: 1002,
    },
  ]);

  const seed: Record<string, string> = {
    canasta_iphone_player_v1: JSON.stringify({ name: 'Gillis', gender: 'male' }),
    canasta_iphone_custom_players_v1: JSON.stringify([{ id: 'h1', name: 'Gillis' }]),
    [STORAGE_SAVED_TEAM_NAMES_KEY]: savedTeamsPayload,
  };
  for (const key of FRESH_START_GAME_AND_STATS_KEYS) {
    seed[key] = JSON.stringify({ legacy: true });
  }

  const storage = createMemoryStorage(seed);

  // First boot performs the migration
  const didMigrate = runAutomaticFreshStartMigrationIfNeeded(storage);
  assert.equal(didMigrate, true);
  assert.equal(storage.getItem(STORAGE_FRESH_START_EPOCH_KEY), FRESH_START_EPOCH);

  // All 14 legacy game/stats/standings/league/bot keys are cleared
  for (const key of FRESH_START_GAME_AND_STATS_KEYS) {
    assert.equal(storage.getItem(key), null, `expected ${key} to be cleared`);
  }

  // Human profile and custom Human team survive automatic fresh start
  assert.ok(storage.getItem('canasta_iphone_player_v1'));
  assert.ok(storage.getItem('canasta_iphone_custom_players_v1'));
  const remainingTeams = JSON.parse(storage.getItem(STORAGE_SAVED_TEAM_NAMES_KEY) || '[]');
  assert.equal(remainingTeams.length, 1);
  assert.equal(remainingTeams[0].name, 'Rimouski Aces');

  // Subsequent boot does NOT re-wipe new matches/stats created after Fresh Start
  storage.setItem('canasta_iphone_stats_v1', JSON.stringify({ gamesPlayed: 2, gamesWon: 1, bestScore: 15200 }));
  const secondBoot = runAutomaticFreshStartMigrationIfNeeded(storage);
  assert.equal(secondBoot, false);
  assert.ok(storage.getItem('canasta_iphone_stats_v1'));
});

test('executeLocalFreshStart with includeHumanProfiles clears human profiles and custom teams too', () => {
  const seed: Record<string, string> = {};
  for (const key of FRESH_START_GAME_AND_STATS_KEYS) {
    seed[key] = '1';
  }
  for (const key of FRESH_START_HUMAN_PROFILE_KEYS) {
    seed[key] = '1';
  }
  const storage = createMemoryStorage(seed);

  const result = executeLocalFreshStart(storage, { includeHumanProfiles: true });
  assert.equal(
    result.clearedKeys,
    FRESH_START_GAME_AND_STATS_KEYS.length + FRESH_START_HUMAN_PROFILE_KEYS.length
  );
  for (const key of FRESH_START_HUMAN_PROFILE_KEYS) {
    assert.equal(storage.getItem(key), null, `expected ${key} to be cleared`);
  }
  assert.equal(storage.getItem(STORAGE_FRESH_START_EPOCH_KEY), FRESH_START_EPOCH);
});

test('cloud fresh-start marker tracks completion per UID cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(hasCompletedCloudFreshStartForUid('uid_123', storage), false);
  markCloudFreshStartCompletedForUid('uid_123', storage);
  assert.equal(hasCompletedCloudFreshStartForUid('uid_123', storage), true);
  assert.equal(hasCompletedCloudFreshStartForUid('uid_other', storage), false);
});
