import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_BOT_TEAMS,
  BUILTIN_BOT_TEAM_PRESETS,
  MAX_TEAM_NAME_LENGTH,
  SavedTeamName,
  addSavedTeamName,
  findAnyBotComboTeamByName,
  findBuiltinBotTeamByMembers,
  findBuiltinBotTeamByName,
  findSavedTeamByName,
  getAll120BotTeamCombinations,
  getAllBotTeamNameOptions,
  getEffectiveBalancedBotTeams,
  getEffectiveBuiltinBotTeams,
  getSavedBotTeamNames,
  getSavedHumanTeamNames,
  isLegacyNoveltyBotTeamName,
  removePlayerFromSavedTeams,
  removeSavedTeamName,
  renamePlayerInSavedTeams,
  resolveBotPairTeamName,
  resolveSavedTeamLineupSelection,
  resolveTeamDisplayName,
  sanitizeFirestoreSafeId,
  sanitizeTeamMemberNames,
  suggestDefaultTeamName,
  upsertSavedTeamWithMembers,
  validateTableLineupNoDuplicates,
} from './savedTeams';
import {
  FIXED_DEFAULT_PROFILES,
  renameBotInOverrides,
  setActiveBotNameOverrides,
} from './players';

test('addSavedTeamName adds trimmed human and bot teams with associated players and enforces max length', () => {
  const initial: SavedTeamName[] = [];

  const resHuman = addSavedTeamName(initial, '   Team Gilles   ', 'human', ['Gilles', 'Janis']);
  assert.equal(resHuman.ok, true);
  assert.ok(resHuman.entry);
  assert.equal(resHuman.entry.name, 'Team Gilles');
  assert.equal(resHuman.entry.category, 'human');
  assert.deepEqual(resHuman.entry.memberNames, ['Gilles', 'Janis']);
  assert.equal(resHuman.nextList.length, 1);

  const longName = 'A Very Very Long Team Name Exceeding Limit';
  const resBot = addSavedTeamName(resHuman.nextList, longName, 'bot', ['Freddie', 'Dolly', 'Extra']);
  assert.equal(resBot.ok, true);
  assert.ok(resBot.entry);
  assert.equal(resBot.entry.name.length, MAX_TEAM_NAME_LENGTH);
  assert.equal(resBot.entry.category, 'bot');
  assert.deepEqual(resBot.entry.memberNames, ['Freddie', 'Dolly']);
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

test('upsertSavedTeamWithMembers creates new teams and updates associated players on existing teams', () => {
  const r1 = upsertSavedTeamWithMembers([], 'Rimouski Oceanics', 'human', ['Gilles', 'Janis']);
  assert.equal(r1.ok, true);
  assert.equal(r1.created, true);
  assert.deepEqual(r1.entry?.memberNames, ['Gilles', 'Janis']);

  // Updating the same team remembers the new player pairing without duplicating the team
  const r2 = upsertSavedTeamWithMembers(r1.nextList, 'rimouski oceanics', 'human', ['Gilles', 'Dolly']);
  assert.equal(r2.ok, true);
  assert.equal(r2.created, false);
  assert.equal(r2.nextList.length, 1);
  assert.deepEqual(r2.nextList[0].memberNames, ['Gilles', 'Dolly']);

  const found = findSavedTeamByName(r2.nextList, 'Rimouski Oceanics', 'human');
  assert.ok(found);
  assert.deepEqual(found.memberNames, ['Gilles', 'Dolly']);
});

test('sanitizeTeamMemberNames deduplicates case-insensitively and caps at 2 members', () => {
  assert.deepEqual(sanitizeTeamMemberNames(['  Gilles ', 'gilles', 'Janis', 'Freddie']), [
    'Gilles',
    'Janis',
  ]);
});

test('renamePlayerInSavedTeams and removePlayerFromSavedTeams keep team rosters synchronized', () => {
  const r1 = upsertSavedTeamWithMembers([], 'Team A', 'human', ['Gilles', 'Freddie']);
  const r2 = upsertSavedTeamWithMembers(r1.nextList, 'Team B', 'bot', ['Freddie', 'Dolly']);

  const renamed = renamePlayerInSavedTeams(r2.nextList, 'Freddie', 'Fred');
  assert.equal(renamed.changedTeams.length, 2);
  assert.deepEqual(
    findSavedTeamByName(renamed.nextList, 'Team A', 'human')?.memberNames,
    ['Gilles', 'Fred']
  );
  assert.deepEqual(
    findSavedTeamByName(renamed.nextList, 'Team B', 'bot')?.memberNames,
    ['Fred', 'Dolly']
  );

  const removed = removePlayerFromSavedTeams(renamed.nextList, 'Fred');
  assert.equal(removed.changedTeams.length, 2);
  assert.deepEqual(findSavedTeamByName(removed.nextList, 'Team A', 'human')?.memberNames, ['Gilles']);
  assert.deepEqual(findSavedTeamByName(removed.nextList, 'Team B', 'bot')?.memberNames, ['Dolly']);
});

test('validateTableLineupNoDuplicates flags any human or bot player on both teams', () => {
  const okRes = validateTableLineupNoDuplicates(['Gilles', 'Janis'], ['Freddie', 'Dolly']);
  assert.equal(okRes.ok, true);
  assert.deepEqual(okRes.crossTeamConflicts, []);

  const badRes = validateTableLineupNoDuplicates(['Gilles', 'Dolly'], ['Freddie', 'dolly']);
  assert.equal(badRes.ok, false);
  assert.deepEqual(badRes.crossTeamConflicts, ['Dolly']);
});

test('resolveSavedTeamLineupSelection prevents any player from being on both teams at once', () => {
  const roster = ['Gilles', 'Diane', 'Jimmy', 'Freddie', 'Dolly', 'Janis', 'Prince'];

  // Scenario 1: Selecting a saved Team 1 whose partner (Dolly) is currently on Team 2
  // Dolly moves to Team 1 and displaced partner (Janis) swaps cleanly to Team 2.
  const res1 = resolveSavedTeamLineupSelection({
    targetTeam: 'team1',
    savedMembers: ['Gilles', 'Dolly'],
    currentHumanName: 'Gilles',
    currentBots: ['Freddie', 'Janis', 'Dolly'], // [opp1, partner, opp2]
    availableRosterNames: roster,
    humanProfileNames: ['Gilles', 'Diane'],
  });
  assert.equal(res1.nextHumanName, 'Gilles');
  assert.equal(res1.nextBots[1], 'Dolly'); // Partner is now Dolly
  assert.equal(res1.nextBots[0], 'Freddie');
  assert.equal(res1.nextBots[2], 'Janis'); // Displaced Janis swapped cleanly into Team 2
  assert.equal(res1.conflictNotices.length, 1);
  assert.equal(res1.conflictNotices[0].playerName, 'Dolly');
  assert.equal(res1.conflictNotices[0].action, 'moved_from_team2');
  assert.equal(
    validateTableLineupNoDuplicates([res1.nextHumanName, res1.nextBots[1]], [res1.nextBots[0], res1.nextBots[2]]).ok,
    true
  );

  // Scenario 2: Selecting a saved Team 2 whose saved roster includes Janis (currently Team 1 partner)
  // Team 1 stays intact and Team 2 substitutes a non-conflicting player.
  const res2 = resolveSavedTeamLineupSelection({
    targetTeam: 'team2',
    savedMembers: ['Janis', 'Freddie'],
    currentHumanName: 'Gilles',
    currentBots: ['Jimmy', 'Janis', 'Dolly'], // [opp1, partner, opp2]
    availableRosterNames: roster,
    humanProfileNames: ['Gilles', 'Diane'],
  });
  assert.equal(res2.nextHumanName, 'Gilles');
  assert.equal(res2.nextBots[1], 'Janis'); // Team 1 untouched
  assert.ok(res2.nextBots[0] !== 'Janis' && res2.nextBots[2] !== 'Janis');
  assert.ok(res2.nextBots[0] === 'Freddie' || res2.nextBots[2] === 'Freddie');
  assert.equal(res2.conflictNotices.length, 1);
  assert.equal(res2.conflictNotices[0].playerName, 'Janis');
  assert.equal(res2.conflictNotices[0].action, 'skipped_already_on_team1');
  assert.equal(
    validateTableLineupNoDuplicates([res2.nextHumanName, res2.nextBots[1]], [res2.nextBots[0], res2.nextBots[2]]).ok,
    true
  );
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

test('BUILTIN_BOT_TEAMS defines 8 teams (2 per level), each strictly 1 Male + 1 Female named "<Male> & <Female>"', () => {
  assert.equal(BUILTIN_BOT_TEAMS.length, 8);
  assert.deepEqual(BUILTIN_BOT_TEAM_PRESETS, [
    'Jimmy & Dolly',
    'Jim & Janis',
    'Michael & Whitney',
    'Prince & Amy',
    'Hank & Tina',
    'Louis & Aretha',
    'Ray & Edith',
    'John & Nina',
  ]);
  assert.equal(
    FIXED_DEFAULT_PROFILES.some((p) => p.name.toLowerCase() === 'freddie'),
    false,
    'Freddie should no longer exist in default bot roster'
  );

  const countsByLevel = new Map<string, number>();
  const usedSlots = new Set<number>();
  for (const team of BUILTIN_BOT_TEAMS) {
    const p1 = FIXED_DEFAULT_PROFILES[team.slot1];
    const p2 = FIXED_DEFAULT_PROFILES[team.slot2];
    assert.ok(p1 && p2);
    assert.equal(p1.gender, 'male', `${team.name} slot1 must be male`);
    assert.equal(p2.gender, 'female', `${team.name} slot2 must be female`);
    assert.equal(p1.skillLevel, team.skillLevel);
    assert.equal(p2.skillLevel, team.skillLevel);
    assert.equal(team.name, `${p1.name} & ${p2.name}`);
    assert.deepEqual(team.memberNames, [p1.name, p2.name]);
    assert.equal(usedSlots.has(team.slot1), false);
    assert.equal(usedSlots.has(team.slot2), false);
    usedSlots.add(team.slot1);
    usedSlots.add(team.slot2);
    countsByLevel.set(team.skillLevel, (countsByLevel.get(team.skillLevel) ?? 0) + 1);
  }

  assert.equal(usedSlots.size, 16);
  assert.equal(countsByLevel.get('guru'), 2);
  assert.equal(countsByLevel.get('expert'), 2);
  assert.equal(countsByLevel.get('intermediate'), 2);
  assert.equal(countsByLevel.get('beginner'), 2);
});

test('getEffectiveBuiltinBotTeams & lookup helpers reflect renamed bots dynamically', () => {
  try {
    const res = renameBotInOverrides({}, 'bot_1', 'Elvis', []);
    assert.equal(res.ok, true);
    setActiveBotNameOverrides(res.nextOverrides);

    const effective = getEffectiveBuiltinBotTeams();
    const guru2 = effective.find((t) => t.id === 'team_guru_2');
    assert.ok(guru2);
    assert.equal(guru2.name, 'Elvis & Janis');
    assert.deepEqual(guru2.memberNames, ['Elvis', 'Janis']);

    assert.equal(findBuiltinBotTeamByName('Elvis & Janis')?.id, 'team_guru_2');
    assert.equal(findBuiltinBotTeamByMembers('Janis', 'Elvis')?.name, 'Elvis & Janis');
  } finally {
    setActiveBotNameOverrides({});
  }
});

test('suggestDefaultTeamName follows Bot+Bot, Human+Bot, and Human+Human rules', () => {
  const humans = ['Gilles', 'Johanne'];

  // 2 Humans -> empty string so players create their own distinctive team name
  assert.equal(suggestDefaultTeamName(['Gilles', 'Johanne'], humans), '');

  // 1 Human + 1 Bot -> "<Human> & <Bot>" regardless of slot order
  assert.equal(suggestDefaultTeamName(['Gilles', 'Janis'], humans), 'Gilles & Janis');
  assert.equal(suggestDefaultTeamName(['Janis', 'Gilles'], humans), 'Gilles & Janis');

  // 2 Bots -> built-in M+F canonical pair or "<Bot1> & <Bot2>"
  assert.equal(suggestDefaultTeamName(['Janis', 'Jim'], humans), 'Jim & Janis');
  assert.equal(suggestDefaultTeamName(['Dolly', 'Jimmy'], humans), 'Jimmy & Dolly');
  assert.equal(suggestDefaultTeamName(['Jimmy', 'Tina'], humans), 'Jimmy & Tina');

  // Legacy novelty / retired bot team detection
  assert.equal(isLegacyNoveltyBotTeamName('The Wild Card Wizards'), true);
  assert.equal(isLegacyNoveltyBotTeamName('Grand Guru Council'), true);
  assert.equal(isLegacyNoveltyBotTeamName('Freddie & Dolly'), true);
  assert.equal(isLegacyNoveltyBotTeamName('Jim & Janis'), false);
  assert.equal(isLegacyNoveltyBotTeamName('Rimouski Oceanic'), false);
});

test('resolveBotPairTeamName and resolveTeamDisplayName always match all-bot teams to their actual bots while preserving custom human team names', () => {
  // Mixed bot pair (Prince + Whitney) -> "Prince & Whitney" even if stale team name says "Jim & Janis"
  assert.equal(resolveBotPairTeamName('Prince', 'Whitney'), 'Prince & Whitney');
  assert.equal(
    resolveTeamDisplayName(
      'Jim & Janis',
      { name: 'Prince', isHuman: false },
      { name: 'Whitney', isHuman: false }
    ),
    'Prince & Whitney'
  );

  // Built-in bot pair in reverse order normalizes to canonical "<Male> & <Female>"
  assert.equal(
    resolveTeamDisplayName(
      'Stale Name',
      { name: 'Janis', isHuman: false },
      { name: 'Jim', isHuman: false }
    ),
    'Jim & Janis'
  );

  // Human + Human team preserves its custom team name ("Rimouski Oceanic")
  assert.equal(
    resolveTeamDisplayName(
      'Rimouski Oceanic',
      { name: 'Gilles', isHuman: true },
      { name: 'Johanne', isHuman: true }
    ),
    'Rimouski Oceanic'
  );

  // Human + Bot team also preserves its custom team name
  assert.equal(
    resolveTeamDisplayName(
      'Rimouski Oceanic',
      { name: 'Gilles', isHuman: true },
      { name: 'Dolly', isHuman: false }
    ),
    'Rimouski Oceanic'
  );
});

test('upsertSavedTeamWithMembers refuses to corrupt built-in bot team rosters with mismatched bots', () => {
  const res = upsertSavedTeamWithMembers([], 'Jim & Janis', 'bot', ['Prince', 'Whitney']);
  assert.equal(res.ok, true);
  assert.equal(res.created, false);
  assert.equal(res.entry?.name, 'Jim & Janis');
  assert.deepEqual(res.entry?.memberNames, ['Jim', 'Janis']);
  assert.equal(res.nextList.length, 0);
});

test('getAll120BotTeamCombinations generates all C(16,2)=120 unique bot teams, 32 balanced mixes, and 8 balanced M+F pairs', () => {
  const all120 = getAll120BotTeamCombinations();
  assert.equal(all120.length, 120);
  const uniqueIds = new Set(all120.map((c) => c.id));
  assert.equal(uniqueIds.size, 120);

  const balanced32 = all120.filter((c) => c.isBalanced);
  assert.equal(balanced32.length, 32);

  const bal8 = getEffectiveBalancedBotTeams();
  assert.equal(bal8.length, 8);
  const seenSlots = new Set<number>();
  for (const t of bal8) {
    assert.equal(t.isBalanced, true);
    assert.equal(t.isMixedGender, true);
    seenSlots.add(t.slot1);
    seenSlots.add(t.slot2);
  }
  assert.equal(seenSlots.size, 16);

  // Lookup works in either member order
  const foundForward = findAnyBotComboTeamByName('Jimmy & Nina');
  const foundReverse = findAnyBotComboTeamByName('Nina & Jimmy');
  assert.ok(foundForward);
  assert.ok(foundReverse);
  assert.equal(foundForward.id, foundReverse.id);
  assert.equal(foundForward.skillComboLabel, 'Guru + Beginner');
});


