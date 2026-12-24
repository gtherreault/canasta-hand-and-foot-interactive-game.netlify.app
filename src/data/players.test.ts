import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXED_DEFAULT_PROFILES,
  SKILL_LEVEL_ORDER,
  getAvatarCardTheme,
  getDefaultProfileByName,
  getDefaultProfilesForLanguage,
  normalizeSkillAvatarId,
  removeCustomPlayerFromList,
  renameBotInOverrides,
  setActiveBotNameOverrides,
  updateCustomPlayerInList,
} from './players';
import { SavedCustomPlayer } from '../types/canasta';

test('FIXED_DEFAULT_PROFILES contains 16 unique bots ordered Guru -> Expert -> Intermediate -> Beginner', () => {
  assert.equal(FIXED_DEFAULT_PROFILES.length, 16);
  const urls = new Set(FIXED_DEFAULT_PROFILES.map((p) => p.defaultAvatarId));
  const names = new Set(FIXED_DEFAULT_PROFILES.map((p) => p.name));
  assert.equal(urls.size, 16);
  assert.equal(names.size, 16);

  // Verify exact order of tiers: 4 guru, 4 expert, 4 intermediate, 4 beginner
  const expectedTierOrder = [
    'guru', 'guru', 'guru', 'guru',
    'expert', 'expert', 'expert', 'expert',
    'intermediate', 'intermediate', 'intermediate', 'intermediate',
    'beginner', 'beginner', 'beginner', 'beginner',
  ];
  assert.deepEqual(
    FIXED_DEFAULT_PROFILES.map((p) => p.skillLevel),
    expectedTierOrder
  );

  // Verify 2 male + 2 female per tier
  for (const tier of SKILL_LEVEL_ORDER) {
    const group = FIXED_DEFAULT_PROFILES.filter((p) => p.skillLevel === tier);
    assert.equal(group.length, 4);
    assert.equal(group.filter((p) => p.gender === 'male').length, 2);
    assert.equal(group.filter((p) => p.gender === 'female').length, 2);
  }
});

test('Every avatar image file matches its visually verified rank and sex', () => {
  const verifiedGroundTruth: Record<string, { skillLevel: string; gender: string }> = {
    '/assets/aistudio/IMG_1188_f59a820d.png': { skillLevel: 'guru', gender: 'male' },
    '/assets/aistudio/IMG_1179_58e4af36.png': { skillLevel: 'guru', gender: 'male' },
    '/assets/aistudio/IMG_1180_a5745fba.png': { skillLevel: 'guru', gender: 'female' },
    '/assets/aistudio/IMG_1187_e156c16a.png': { skillLevel: 'guru', gender: 'female' },
    '/assets/aistudio/IMG_1190_357ddcc0.png': { skillLevel: 'expert', gender: 'male' },
    '/assets/aistudio/IMG_1182_df4ccabb.png': { skillLevel: 'expert', gender: 'male' },
    '/assets/aistudio/IMG_1189_fbcc2377.png': { skillLevel: 'expert', gender: 'female' },
    '/assets/aistudio/IMG_1181_e60c0681.png': { skillLevel: 'expert', gender: 'female' },
    '/assets/aistudio/IMG_1178_ee77d01d.png': { skillLevel: 'intermediate', gender: 'male' },
    '/assets/aistudio/IMG_1186_1a2d21c9.png': { skillLevel: 'intermediate', gender: 'male' },
    '/assets/aistudio/IMG_1193_ba441a5a.png': { skillLevel: 'intermediate', gender: 'female' },
    '/assets/aistudio/IMG_1185_33612f22.png': { skillLevel: 'intermediate', gender: 'female' },
    '/assets/aistudio/IMG_1184_fa959990.png': { skillLevel: 'beginner', gender: 'male' },
    '/assets/aistudio/IMG_1192_dacf2715.png': { skillLevel: 'beginner', gender: 'male' },
    '/assets/aistudio/IMG_1183_2279181d.png': { skillLevel: 'beginner', gender: 'female' },
    '/assets/aistudio/IMG_1191_faa3c2ad.png': { skillLevel: 'beginner', gender: 'female' },
  };

  for (const profile of FIXED_DEFAULT_PROFILES) {
    const expected = verifiedGroundTruth[profile.defaultAvatarId];
    assert.ok(expected, `Unexpected avatar URL: ${profile.defaultAvatarId}`);
    assert.equal(profile.skillLevel, expected.skillLevel, `Rank mismatch for ${profile.name}`);
    assert.equal(profile.gender, expected.gender, `Gender mismatch for ${profile.name}`);
  }
});

test('getAvatarCardTheme returns level- and sex-specific card themes', () => {
  const guruMale = getAvatarCardTheme('guru', 'male');
  const guruFemale = getAvatarCardTheme('guru', 'female');
  const begMale = getAvatarCardTheme('beginner', 'male');
  assert.notEqual(guruMale.cardSurface, guruFemale.cardSurface);
  assert.notEqual(guruMale.sexBadge, guruFemale.sexBadge);
  assert.notEqual(guruMale.cardSurface, begMale.cardSurface);
});

test('normalizeSkillAvatarId preserves any of the 16 custom avatar URLs', () => {
  for (const profile of FIXED_DEFAULT_PROFILES) {
    assert.equal(
      normalizeSkillAvatarId(profile.defaultAvatarId, profile.gender, profile.skillLevel),
      profile.defaultAvatarId
    );
  }
});

test('normalizeSkillAvatarId maps legacy skill IDs to one of the 16 avatars', () => {
  const mapped = normalizeSkillAvatarId('inter_male', 'male', 'intermediate');
  assert.ok(mapped.startsWith('/assets/aistudio/'));
  const fallback = normalizeSkillAvatarId('unknown_id', 'female', 'guru');
  assert.equal(fallback, FIXED_DEFAULT_PROFILES[2].defaultAvatarId);
});

test('getDefaultProfileByName preserves custom human player selected 16-avatar image', () => {
  const chosenUrl = FIXED_DEFAULT_PROFILES[7].defaultAvatarId;
  const customPlayers: SavedCustomPlayer[] = [
    {
      id: 'cp_1',
      name: 'Taylor',
      gender: 'female',
      skillLevel: 'expert',
      defaultAvatarId: chosenUrl,
      isHumanProfile: true,
    },
  ];
  const prof = getDefaultProfileByName('Taylor', customPlayers);
  assert.ok(prof);
  assert.equal(prof.defaultAvatarId, chosenUrl);
  assert.equal(prof.isHumanProfile, true);
});

test('updateCustomPlayerInList updates name, gender, and avatar while preventing duplicates', () => {
  const avatarA = FIXED_DEFAULT_PROFILES[0].defaultAvatarId;
  const avatarB = FIXED_DEFAULT_PROFILES[6].defaultAvatarId;
  const initial: SavedCustomPlayer[] = [
    {
      id: 'cp_1',
      name: 'Alex',
      gender: 'male',
      skillLevel: 'guru',
      defaultAvatarId: avatarA,
      isHumanProfile: true,
    },
    {
      id: 'cp_2',
      name: 'Jordan',
      gender: 'female',
      skillLevel: 'expert',
      defaultAvatarId: avatarB,
      isHumanProfile: true,
    },
  ];

  const res1 = updateCustomPlayerInList(initial, 'cp_1', {
    name: 'Alex Pro',
    gender: 'male',
    defaultAvatarId: avatarB,
    skillLevel: 'expert',
  });
  assert.equal(res1.ok, true);
  assert.equal(res1.updated?.name, 'Alex Pro');
  assert.equal(res1.updated?.defaultAvatarId, avatarB);
  assert.equal(res1.previous?.name, 'Alex');

  const resSameName = updateCustomPlayerInList(initial, 'cp_1', {
    name: 'Alex',
    gender: 'female',
    defaultAvatarId: avatarB,
    skillLevel: 'beginner',
  });
  assert.equal(resSameName.ok, true);
  assert.equal(resSameName.updated?.gender, 'female');

  const resDupCustom = updateCustomPlayerInList(initial, 'cp_1', {
    name: 'jordan',
    gender: 'male',
    defaultAvatarId: avatarA,
    skillLevel: 'guru',
  });
  assert.equal(resDupCustom.ok, false);
  assert.equal(resDupCustom.reason, 'duplicate_name');

  const resDupBot = updateCustomPlayerInList(initial, 'cp_1', {
    name: FIXED_DEFAULT_PROFILES[0].name,
    gender: 'male',
    defaultAvatarId: avatarA,
    skillLevel: 'guru',
  });
  assert.equal(resDupBot.ok, false);
  assert.equal(resDupBot.reason, 'duplicate_name');

  const resEmpty = updateCustomPlayerInList(initial, 'cp_1', {
    name: '   ',
    gender: 'male',
    defaultAvatarId: avatarA,
    skillLevel: 'guru',
  });
  assert.equal(resEmpty.ok, false);
  assert.equal(resEmpty.reason, 'empty_name');
});

test('removeCustomPlayerFromList deletes the specified player cleanly', () => {
  const initial: SavedCustomPlayer[] = [
    {
      id: 'cp_1',
      name: 'Alex',
      gender: 'male',
      skillLevel: 'guru',
      defaultAvatarId: FIXED_DEFAULT_PROFILES[0].defaultAvatarId,
      isHumanProfile: true,
    },
    {
      id: 'cp_2',
      name: 'Jordan',
      gender: 'female',
      skillLevel: 'expert',
      defaultAvatarId: FIXED_DEFAULT_PROFILES[2].defaultAvatarId,
      isHumanProfile: true,
    },
  ];

  const { removed, nextList } = removeCustomPlayerFromList(initial, 'cp_1');
  assert.equal(removed?.name, 'Alex');
  assert.equal(nextList.length, 1);
  assert.equal(nextList[0].id, 'cp_2');
});

test('renameBotInOverrides updates avatar name, rejects duplicates/empty, and reflects in lookups', () => {
  const customPlayers: SavedCustomPlayer[] = [
    {
      id: 'cp_1',
      name: 'Taylor',
      gender: 'female',
      skillLevel: 'expert',
      defaultAvatarId: FIXED_DEFAULT_PROFILES[7].defaultAvatarId,
      isHumanProfile: true,
    },
  ];

  // Valid rename
  const r1 = renameBotInOverrides({}, 'bot_0', 'Chef Grandguru', customPlayers);
  assert.equal(r1.ok, true);
  assert.equal(r1.previousName, FIXED_DEFAULT_PROFILES[0].name);
  assert.equal(r1.updatedName, 'Chef Grandguru');
  assert.equal(r1.nextOverrides.bot_0, 'Chef Grandguru');

  // Empty name rejected
  const rEmpty = renameBotInOverrides(r1.nextOverrides, 'bot_0', '   ', customPlayers);
  assert.equal(rEmpty.ok, false);
  assert.equal(rEmpty.reason, 'empty_name');

  // Colliding with another bot rejected
  const rDupBot = renameBotInOverrides(
    r1.nextOverrides,
    'bot_0',
    FIXED_DEFAULT_PROFILES[1].name,
    customPlayers
  );
  assert.equal(rDupBot.ok, false);
  assert.equal(rDupBot.reason, 'duplicate_name');

  // Colliding with a custom human player rejected
  const rDupHuman = renameBotInOverrides(r1.nextOverrides, 'bot_0', 'taylor', customPlayers);
  assert.equal(rDupHuman.ok, false);
  assert.equal(rDupHuman.reason, 'duplicate_name');

  // Active override reflects in getDefaultProfilesForLanguage & getDefaultProfileByName
  setActiveBotNameOverrides(r1.nextOverrides);
  assert.equal(getDefaultProfilesForLanguage('en')[0].name, 'Chef Grandguru');
  assert.equal(getDefaultProfileByName('Chef Grandguru')?.id, 'bot_0');

  // Renaming back to original clears override cleanly
  const rReset = renameBotInOverrides(
    r1.nextOverrides,
    'bot_0',
    FIXED_DEFAULT_PROFILES[0].name,
    customPlayers
  );
  assert.equal(rReset.ok, true);
  assert.equal(rReset.nextOverrides.bot_0, undefined);

  // Clean up module state after test
  setActiveBotNameOverrides({});
});
