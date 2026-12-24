import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesSource = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf8'));

test('firestore.rules enforces global default-deny catch-all and verified owner gates', () => {
  assert.match(rulesSource, /rules_version\s*=\s*'2';/);
  assert.match(rulesSource, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rulesSource, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rulesSource, /function hasParentUserDoc\(userId\)/);
});

test('firestore.rules covers every collection in firebase-blueprint.json with validation helpers and strict list scoping', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.deepEqual(paths, [
    '/users/{userId}',
    '/users/{userId}/humanPlayers/{playerId}',
    '/users/{userId}/savedTeams/{teamId}',
    '/users/{userId}/botOverrides/{botId}',
  ]);

  assert.match(rulesSource, /function isValidUserProfile/);
  assert.match(rulesSource, /function isValidHumanPlayer/);
  assert.match(rulesSource, /function isValidSavedTeamName/);
  assert.match(rulesSource, /function isValidBotNameOverride/);

  // Every subcollection allow list enforces resource.data.ownerId == request.auth.uid
  const listMatches = rulesSource.match(/allow list: if isVerifiedOwner\(userId\)[\s\S]*?resource\.data\.ownerId == request\.auth\.uid/g);
  assert.equal(listMatches?.length, 3);
});

test('firestore.rules enforces Dirty Dozen schema bounds synchronized with firebase-blueprint.json', () => {
  const hpProps = blueprint.entities.HumanPlayer.properties;
  const stProps = blueprint.entities.SavedTeamName.properties;
  const boProps = blueprint.entities.BotNameOverride.properties;

  assert.match(rulesSource, new RegExp(`data\\.name\\.size\\(\\)\\s*<=\\s*${hpProps.name.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.name\\.size\\(\\)\\s*<=\\s*${stProps.name.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.customName\\.size\\(\\)\\s*<=\\s*${boProps.customName.maxLength}`));
  assert.match(rulesSource, /data\.botId\.matches\('\^bot_\(\[0-9\]\|1\[0-5\]\)\$'\)/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(/);
});
