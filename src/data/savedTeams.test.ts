import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_BOT_TEAM_PRESETS,
  MAX_TEAM_NAME_LENGTH,
  SavedTeamName,
  addSavedTeamName,
  getAllBotTeamNameOptions,
  getSavedBotTeamNames,
  getSavedHumanTeamNames,
  removeSavedTeamName,
  sanitizeFirestoreSafeId,
} from './savedTeams';

test('addSavedTeamName adds trimmed human and bot teams and enforces max length', () => {
  const initial: SavedTeamName[] = [];

  const resHuman = addSavedTeamName(initial, '   Team Gilles   ', 'human');
  assert.equal(resHuman.ok, true);
  assert.ok(resHuman.entry);
  assert.equal(resHuman.entry.name, 'Team Gilles');
  assert.equal(resHuman.entry.category, 'human');
  assert.equal(resHuman.nextList.length, 1);

  const longName = 'A Very Very Long Team Name Exceeding Limit';
  const resBot = addSavedTeamName(resHuman.nextList, longName, 'bot');
  assert.equal(resBot.ok, true);
  assert.ok(resBot.entry);
  assert.equal(resBot.entry.name.length, MAX_TEAM_NAME_LENGTH);
  assert.equal(resBot.entry.category, 'bot');
  assert.equal(resBot.nextList.length, 2);

  assert.equal(getSavedHumanTeamNames(resBot.nextList).length, 1);
  assert.equal(getSavedBotTeamNames(resBot.nextList).length, 1);
});

test('addSavedTeamName rejects empty names, case-insensitive duplicates, and built-in bot presets', () => {
  const resEmpty = addSavedTeamName([], '   ', 'human');
  assert.equal(resEmpty.ok, false);
  assert.equal(resEmpty.reason, 'empty_name');

  const res1 = addSavedTeamName([], 'Rimouski Stars', 'human');
  assert.equal(res1.ok, true);

  const resDup = addSavedTeamName(res1.nextList, 'rimouski stars', 'human');
  assert.equal(resDup.ok, false);
  assert.equal(resDup.reason, 'duplicate_name');

  // Same name in the other category IS allowed
  const resOtherCat = addSavedTeamName(res1.nextList, 'Rimouski Stars', 'bot');
  assert.equal(resOtherCat.ok, true);

  // Built-in bot preset cannot be duplicated as a custom bot team
  const builtinSample = BUILTIN_BOT_TEAM_PRESETS[0];
  const resBuiltinDup = addSavedTeamName(resOtherCat.nextList, builtinSample.toUpperCase(), 'bot');
  assert.equal(resBuiltinDup.ok, false);
  assert.equal(resBuiltinDup.reason, 'duplicate_name');
});

test('removeSavedTeamName removes matching id cleanly and preserves others', () => {
  const r1 = addSavedTeamName([], 'Human Alpha', 'human');
  const r2 = addSavedTeamName(r1.nextList, 'Bot Omega', 'bot');
  assert.ok(r1.entry && r2.entry);

  const removed = removeSavedTeamName(r2.nextList, r1.entry.id);
  assert.equal(removed.removed?.name, 'Human Alpha');
  assert.equal(removed.nextList.length, 1);
  assert.equal(removed.nextList[0].name, 'Bot Omega');

  const missing = removeSavedTeamName(removed.nextList, 'does_not_exist');
  assert.equal(missing.removed, undefined);
  assert.equal(missing.nextList.length, 1);
});

test('getAllBotTeamNameOptions lists saved custom bot teams before built-in presets without duplicates', () => {
  const r1 = addSavedTeamName([], 'Rimouski Robots', 'bot');
  const r2 = addSavedTeamName(r1.nextList, 'Human Team Only', 'human');
  const options = getAllBotTeamNameOptions(r2.nextList);

  assert.equal(options[0], 'Rimouski Robots');
  assert.equal(options.includes('Human Team Only'), false);
  assert.equal(options.length, BUILTIN_BOT_TEAM_PRESETS.length + 1);
});

test('sanitizeFirestoreSafeId always produces valid Firestore document IDs matching ^[a-zA-Z0-9_-]+$ <= 128 chars', () => {
  const samples = [
    'team_human_été & soleil / 100%',
    '///...///',
    'a'.repeat(250),
    'normal-id_123',
  ];
  for (const s of samples) {
    const id = sanitizeFirestoreSafeId(s, 'team_human');
    assert.match(id, /^[a-zA-Z0-9_-]+$/);
    assert.ok(id.length >= 1 && id.length <= 128);
  }
});
