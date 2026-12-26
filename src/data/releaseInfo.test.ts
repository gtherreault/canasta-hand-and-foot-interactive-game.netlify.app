import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatBuildCode,
  formatTodayShortDate,
  loadReleaseInfo,
  normalizeReleaseInfo,
  resetReleaseInfoOverride,
  saveReleaseInfoOverride,
} from './releaseInfo';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

test('formatBuildCode pads build numbers to 3 digits starting at 001', () => {
  assert.equal(formatBuildCode(0), '001');
  assert.equal(formatBuildCode(1), '001');
  assert.equal(formatBuildCode(7), '007');
  assert.equal(formatBuildCode(42), '042');
  assert.equal(formatBuildCode(125), '125');
  assert.equal(formatBuildCode(1024), '1024');
});

test('formatTodayShortDate formats DD/MM/YY cleanly', () => {
  const d = new Date(2026, 11, 25); // Dec 25, 2026
  assert.equal(formatTodayShortDate(d), '25/12/26');
});

test('saveReleaseInfoOverride persists edits and advances when a newer build ships', () => {
  const storage = createMemoryStorage();
  (globalThis as unknown as { window: { localStorage: ReturnType<typeof createMemoryStorage> } }).window = {
    localStorage: storage,
  };

  const baseBuild1 = { version: 'v1.05', buildNumber: 1, date: '25/12/26' };
  const saved = saveReleaseInfoOverride(
    { version: 'v1.05', buildNumber: 1, date: '26/12/26' },
    baseBuild1
  );
  assert.deepEqual(saved, { version: 'v1.05', buildNumber: 1, date: '26/12/26' });
  assert.deepEqual(loadReleaseInfo(baseBuild1), {
    version: 'v1.05',
    buildNumber: 1,
    date: '26/12/26',
  });

  // When a newer build (Build 002) ships, buildNumber advances automatically while preserving custom date
  const baseBuild2 = { version: 'v1.05', buildNumber: 2, date: '25/12/26' };
  assert.deepEqual(loadReleaseInfo(baseBuild2), {
    version: 'v1.05',
    buildNumber: 2,
    date: '26/12/26',
  });

  // Reset restores defaults
  assert.deepEqual(resetReleaseInfoOverride(baseBuild2), baseBuild2);
  assert.deepEqual(loadReleaseInfo(baseBuild2), baseBuild2);
});

test('normalizeReleaseInfo falls back cleanly on blank inputs', () => {
  const fallback = { version: 'v1.05', buildNumber: 3, date: '25/12/26' };
  assert.deepEqual(normalizeReleaseInfo({ version: '  ', buildNumber: 0, date: '' }, fallback), fallback);
});
