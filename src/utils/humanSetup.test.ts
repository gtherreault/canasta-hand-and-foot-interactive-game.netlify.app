import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDefaultFallbackHumanName,
  isPlaceholderHumanName,
  resolveEffectiveHumanName,
  restoreInitialHumanSetup,
} from './humanSetup';

test('Fresh start with empty storage defaults to Jimmy (matching Jimmy avatar), never Player 1', () => {
  const { setup, explicitlySaved } = restoreInitialHumanSetup({
    rawStoredPlayer: null,
    savedCustomPlayers: [],
    savedPhotos: {},
  });

  assert.equal(setup.name, getDefaultFallbackHumanName());
  assert.equal(setup.name, 'Jimmy');
  assert.equal(isPlaceholderHumanName(setup.name), false);
  assert.equal(explicitlySaved, false);
});

test('Restores built-in selected avatar (e.g. Jimmy or Dolly) across reloads instead of wiping to Player 1', () => {
  const { setup, explicitlySaved } = restoreInitialHumanSetup({
    rawStoredPlayer: JSON.stringify({
      name: 'Jimmy',
      gender: 'male',
      avatarId: '/assets/aistudio/IMG_1188_f59a820d.png',
    }),
    savedCustomPlayers: [],
    savedPhotos: {},
  });

  assert.equal(setup.name, 'Jimmy');
  assert.equal(setup.gender, 'male');
  assert.equal(explicitlySaved, true);

  const dollyRestore = restoreInitialHumanSetup({
    rawStoredPlayer: JSON.stringify({
      name: 'Dolly',
      gender: 'female',
      avatarId: '/assets/aistudio/IMG_1187_e156c16a.png',
    }),
    savedCustomPlayers: [],
    savedPhotos: {},
  });
  assert.equal(dollyRestore.setup.name, 'Dolly');
  assert.equal(dollyRestore.setup.gender, 'female');
  assert.equal(dollyRestore.explicitlySaved, true);
});

test('Restores custom human profile from storage or custom player list across updates', () => {
  const customPlayers = [
    {
      id: 'cp_gilles',
      name: 'Gilles',
      gender: 'male' as const,
      skillLevel: 'guru' as const,
      defaultAvatarId: '/assets/aistudio/IMG_1188_f59a820d.png',
      isHumanProfile: true,
    },
  ];

  // Even if STORAGE_PLAYER_KEY was wiped to "Player 1", recovers saved custom human Gilles
  const recovered = restoreInitialHumanSetup({
    rawStoredPlayer: JSON.stringify({ name: 'Player 1', gender: 'male' }),
    savedCustomPlayers: customPlayers,
    savedPhotos: {},
  });
  assert.equal(recovered.setup.name, 'Gilles');
  assert.equal(recovered.explicitlySaved, true);
});

test('Discards retired Freddie or placeholder Player 1 / Joueur 1 names cleanly', () => {
  assert.equal(resolveEffectiveHumanName(''), 'Jimmy');
  assert.equal(resolveEffectiveHumanName('Player 1'), 'Jimmy');
  assert.equal(resolveEffectiveHumanName('Joueur 1'), 'Jimmy');
  assert.equal(resolveEffectiveHumanName('Freddie'), 'Jimmy');
  assert.equal(resolveEffectiveHumanName('Gilles'), 'Gilles');
});
