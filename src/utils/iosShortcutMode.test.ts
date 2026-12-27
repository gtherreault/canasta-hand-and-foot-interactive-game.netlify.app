import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildShortcutModeUrl, parseShortcutModeFromSearch } from './iosShortcutMode';

describe('iosShortcutMode helpers', () => {
  it('parses launch=safari vs standalone default from search string', () => {
    assert.equal(parseShortcutModeFromSearch(''), 'standalone');
    assert.equal(parseShortcutModeFromSearch('?lang=fr'), 'standalone');
    assert.equal(parseShortcutModeFromSearch('?launch=safari'), 'safari');
    assert.equal(parseShortcutModeFromSearch('?lang=fr&launch=safari'), 'safari');
    assert.equal(parseShortcutModeFromSearch('launch=SAFARI'), 'safari');
  });

  it('builds clean relative URLs toggling launch=safari while preserving other params and hash', () => {
    assert.equal(
      buildShortcutModeUrl('https://canasta.netlify.app/', 'safari'),
      '/?launch=safari'
    );
    assert.equal(
      buildShortcutModeUrl('https://canasta.netlify.app/?lang=fr#table', 'safari'),
      '/?lang=fr&launch=safari#table'
    );
    assert.equal(
      buildShortcutModeUrl('https://canasta.netlify.app/?lang=fr&launch=safari#table', 'standalone'),
      '/?lang=fr#table'
    );
    assert.equal(
      buildShortcutModeUrl('https://canasta.netlify.app/?launch=safari', 'standalone'),
      '/'
    );
  });
});
