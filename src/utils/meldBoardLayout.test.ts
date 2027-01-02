import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_COMPACT_HEADER_MELD_THRESHOLD,
  computeMeldBoardDensity,
  countHiddenMeldsBelow,
} from './meldBoardLayout';

test('computeMeldBoardDensity keeps spacious layout early in a round', () => {
  const early = computeMeldBoardDensity({
    totalMelds: 4,
    completedCount: 1,
    inProgressCount: 3,
    compactMode: false,
  });
  assert.equal(early.autoCompactHeader, false);
  assert.equal(early.useDenseInProgressGrid, false);
  assert.equal(early.useCompactMeldTiles, false);
});

test('computeMeldBoardDensity auto-compacts header and in-progress tiles at 6+ melds', () => {
  const late = computeMeldBoardDensity({
    totalMelds: AUTO_COMPACT_HEADER_MELD_THRESHOLD,
    completedCount: 3,
    inProgressCount: 3,
    compactMode: false,
  });
  assert.equal(late.autoCompactHeader, true);
  assert.equal(late.useDenseInProgressGrid, true);
  assert.equal(late.useCompactMeldTiles, true);
});

test('computeMeldBoardDensity activates 5-column dense grid when 5+ in-progress melds exist', () => {
  const fiveInProgress = computeMeldBoardDensity({
    totalMelds: 5,
    completedCount: 0,
    inProgressCount: 5,
    compactMode: false,
  });
  assert.equal(fiveInProgress.autoCompactHeader, false);
  assert.equal(fiveInProgress.useDenseInProgressGrid, true);
  assert.equal(fiveInProgress.useCompactMeldTiles, true);
});

test('computeMeldBoardDensity respects side-by-side compactMode without enabling 5-col grid', () => {
  const sideBySide = computeMeldBoardDensity({
    totalMelds: 8,
    completedCount: 4,
    inProgressCount: 4,
    compactMode: true,
  });
  assert.equal(sideBySide.autoCompactHeader, true);
  assert.equal(sideBySide.useDenseInProgressGrid, false);
  assert.equal(sideBySide.useCompactMeldTiles, true);
});

test('countHiddenMeldsBelow counts tiles clipped past the bottom tolerance and ignores visible rows', () => {
  const items = [
    { top: 100, bottom: 130 }, // fully visible
    { top: 136, bottom: 170 }, // fully visible
    { top: 174, bottom: 204 }, // extends 4px past 200 (within 8px tolerance -> visible)
    { top: 174, bottom: 215 }, // extends 15px past 200 -> hidden
    { top: 218, bottom: 252 }, // completely below -> hidden
  ];
  assert.equal(countHiddenMeldsBelow(200, items), 2);
  assert.equal(countHiddenMeldsBelow(260, items), 0);
});
