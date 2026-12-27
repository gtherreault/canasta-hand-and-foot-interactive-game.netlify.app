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
    '/users/{userId}/matchLogs/{matchId}',
    '/users/{userId}/cupLeagues/{leagueId}',
    '/rooms/{roomCode}',
    '/tournaments/{tournamentId}',
    '/feedback/{feedbackId}',
    '/appRatings/{voterUid}',
    '/appStats/{statId}',
  ]);

  assert.match(rulesSource, /function isValidUserProfile/);
  assert.match(rulesSource, /function isValidHumanPlayer/);
  assert.match(rulesSource, /function isValidSavedTeamName/);
  assert.match(rulesSource, /function isValidBotNameOverride/);
  assert.match(rulesSource, /function isValidMatchLog/);
  assert.match(rulesSource, /function isValidCupLeagueSeason/);
  assert.match(rulesSource, /function isValidRoom/);
  assert.match(rulesSource, /function isValidTournament/);
  assert.match(rulesSource, /function isValidFeedback/);
  assert.match(rulesSource, /function isValidAppRating\(/);
  assert.match(rulesSource, /function isValidAppRatingSummary\(/);
  assert.match(rulesSource, /function isAppAdmin\(\)/);

  // Every user subcollection allow list enforces resource.data.ownerId == request.auth.uid
  const listMatches = rulesSource.match(/allow list: if isVerifiedOwner\(userId\)[\s\S]*?resource\.data\.ownerId == request\.auth\.uid/g);
  assert.equal(listMatches?.length, 5);

  // /users, /tournaments, and /appStats forbid collection scraping via list
  const denyListMatches = rulesSource.match(/allow list: if false;/g);
  assert.equal(denyListMatches?.length, 3);

  // /rooms enforces member-scoped list queries so users only see their own seated games
  assert.match(
    rulesSource,
    /match \/rooms\/\{roomCode\}[\s\S]*?allow list: if isSignedIn\(\) && request\.auth\.uid in resource\.data\.memberUids;/
  );

  // /feedback restricts read/list/update/delete strictly to isAppAdmin()
  assert.match(rulesSource, /match \/feedback\/\{feedbackId\}[\s\S]*?allow get: if isAppAdmin\(\)/);
  assert.match(rulesSource, /match \/feedback\/\{feedbackId\}[\s\S]*?allow list: if isAppAdmin\(\);/);

  // /appRatings restricts list/delete to admin and enforces atomic /appStats/ratings updates
  assert.match(rulesSource, /match \/appRatings\/\{voterUid\}[\s\S]*?allow list: if isAppAdmin\(\);/);
  assert.match(rulesSource, /match \/appStats\/\{statId\}[\s\S]*?statId == 'ratings'/);
});

test('firestore.rules enforces Dirty Dozen schema bounds synchronized with firebase-blueprint.json', () => {
  const hpProps = blueprint.entities.HumanPlayer.properties;
  const stProps = blueprint.entities.SavedTeamName.properties;
  const boProps = blueprint.entities.BotNameOverride.properties;
  const mlProps = blueprint.entities.MatchLog.properties;
  const rmProps = blueprint.entities.MultiplayerRoom.properties;
  const tnProps = blueprint.entities.MultiplayerTournament.properties;
  const fbProps = blueprint.entities.PlayerFeedback.properties;

  assert.match(rulesSource, new RegExp(`data\\.name\\.size\\(\\)\\s*<=\\s*${hpProps.name.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.name\\.size\\(\\)\\s*<=\\s*${stProps.name.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.customName\\.size\\(\\)\\s*<=\\s*${boProps.customName.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.team1Name\\.size\\(\\)\\s*<=\\s*${mlProps.team1Name.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.team1Name\\.size\\(\\)\\s*<=\\s*${rmProps.team1Name.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.tournamentName\\.size\\(\\)\\s*<=\\s*${rmProps.tournamentName.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.name\\.size\\(\\)\\s*<=\\s*${tnProps.name.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.name\\.size\\(\\)\\s*<=\\s*${fbProps.name.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.email\\.size\\(\\)\\s*<=\\s*${fbProps.email.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.country\\.size\\(\\)\\s*<=\\s*${fbProps.country.maxLength}`));
  assert.match(rulesSource, new RegExp(`data\\.message\\.size\\(\\)\\s*<=\\s*${fbProps.message.maxLength}`));
  assert.match(rulesSource, /data\.botId\.matches\('\^bot_\(\[0-9\]\|1\[0-5\]\)\$'\)/);
  assert.match(rulesSource, /match \/matchLogs\/\{matchId\}[\s\S]*?allow update: if false;/);
  assert.match(rulesSource, /existing\(\)\.status != 'FINISHED'/);
  assert.match(rulesSource, /existing\(\)\.status != 'CANCELLED'/);
  assert.match(rulesSource, /data\.status == 'PAUSED'/);
  assert.match(rulesSource, /\(!\('hostActive' in data\) \|\| data\.hostActive is bool\)/);
  assert.match(rulesSource, /function isValidRoomReaction\(rx\)/);
  assert.match(rulesSource, /incoming\(\)\.lastReaction\.senderUid == request\.auth\.uid/);
  assert.match(rulesSource, /incoming\(\)\.gameVersion == existing\(\)\.gameVersion \+ 1/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  const clProps = blueprint.entities.CupLeagueSeason.properties;
  assert.match(rulesSource, new RegExp(`data\\.name\\.size\\(\\)\\s*<=\\s*${clProps.name.maxLength}`));
  assert.match(rulesSource, /match \/cupLeagues\/\{leagueId\}[\s\S]*?existing\(\)\.status != 'COMPLETED'/);
  assert.match(rulesSource, /data\.teams\.size\(\)\s*>=\s*2[\s\S]*?data\.teams\.size\(\)\s*<=\s*8/);
  assert.match(rulesSource, /data\.regularFixtures\.size\(\)\s*<=\s*120/);
  assert.match(rulesSource, /data\.playoffSeries\.size\(\)\s*<=\s*8/);
  assert.match(rulesSource, /data\.memberNames\.size\(\)\s*<=\s*2/);
  assert.match(rulesSource, /data\.hearts is int[\s\S]*?data\.hearts >= 1[\s\S]*?data\.hearts <= 5/);
  assert.match(rulesSource, /function isValidAppRatingClicks\(/);
  assert.match(rulesSource, /incoming\(\)\.totalClicks == existing\(\)\.totalClicks \+ 1/);
  assert.match(rulesSource, /data\.country is string && data\.country\.size\(\) <= 64/);
  assert.match(rulesSource, /data\.totalHearts >= data\.totalVotes[\s\S]*?data\.totalHearts <= data\.totalVotes \* 5/);
  assert.match(rulesSource, /existsAfter\(\/databases\/\$\(database\)\/documents\/appStats\/ratings\)/);
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(/);
});
