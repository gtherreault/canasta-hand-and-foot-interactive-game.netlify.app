import test from 'node:test';
import assert from 'node:assert/strict';
import { getHockeyStandingStats } from '../data/botLeague';
import {
  ComboSummaryRow,
  DEFAULT_COMBO_SORT_DIR,
  DEFAULT_COMBO_SORT_KEY,
  getNextComboSortState,
  sortComboSummaryRows,
} from './comboSummarySort';

function makeRow(
  comboLabel: string,
  pairingsCount: number,
  gp: number,
  w: number,
  otw: number,
  otl: number,
  avgPoints: number
): ComboSummaryRow {
  const hockey = getHockeyStandingStats({
    matchesPlayed: gp,
    matchesWon: w + otw,
    matchesOTWon: otw,
    matchesOTLost: otl,
  });
  return {
    comboLabel,
    pairingsCount,
    matchesPlayed: gp,
    matchesWon: w + otw,
    hockey,
    winRate: hockey.winRate,
    roundsPlayed: gp * 4,
    roundsWon: (w + otw) * 2,
    roundWinRate: 50,
    avgPoints,
    canastasPure: 100,
    canastasImpure: 50,
  };
}

const SAMPLE_ROWS: ComboSummaryRow[] = [
  makeRow('Guru + Guru', 6, 6150, 2634, 1623, 695, 10460), // 9,209 PTS, 69%
  makeRow('Expert + Guru', 16, 16400, 187, 9507, 6543, 6815), // 25,931 PTS, 59%
  makeRow('Beginner + Beginner', 6, 6150, 8, 2891, 3131, 5251), // 8,929 PTS, 47%
  makeRow('Expert + Intermediate', 16, 16400, 1018, 7633, 6090, 8237), // 23,392 PTS, 53%
];

test('default sort orders rows by PTS descending even when a smaller-pairs combo has higher Win %', () => {
  assert.equal(DEFAULT_COMBO_SORT_KEY, 'pts');
  assert.equal(DEFAULT_COMBO_SORT_DIR, 'desc');

  const sorted = sortComboSummaryRows(SAMPLE_ROWS);
  assert.deepEqual(
    sorted.map((r) => r.comboLabel),
    ['Expert + Guru', 'Expert + Intermediate', 'Guru + Guru', 'Beginner + Beginner']
  );
  assert.deepEqual(
    sorted.map((r) => r.hockey.pts),
    [25931, 23392, 9209, 8929]
  );
});

test('sorting by Win %, Avg Score, W, OTW, L, OTL, GP, Pairs, and Combo Label works in both directions', () => {
  const byWinDesc = sortComboSummaryRows(SAMPLE_ROWS, 'winRate', 'desc');
  assert.equal(byWinDesc[0].comboLabel, 'Guru + Guru');
  assert.equal(byWinDesc[byWinDesc.length - 1].comboLabel, 'Beginner + Beginner');

  const byWinAsc = sortComboSummaryRows(SAMPLE_ROWS, 'winRate', 'asc');
  assert.equal(byWinAsc[0].comboLabel, 'Beginner + Beginner');

  const byAvgDesc = sortComboSummaryRows(SAMPLE_ROWS, 'avgPoints', 'desc');
  assert.equal(byAvgDesc[0].comboLabel, 'Guru + Guru');
  assert.equal(byAvgDesc[1].comboLabel, 'Expert + Intermediate');

  const byWDesc = sortComboSummaryRows(SAMPLE_ROWS, 'w', 'desc');
  assert.equal(byWDesc[0].comboLabel, 'Guru + Guru');

  const byOtwDesc = sortComboSummaryRows(SAMPLE_ROWS, 'otw', 'desc');
  assert.equal(byOtwDesc[0].comboLabel, 'Expert + Guru');

  const byLDesc = sortComboSummaryRows(SAMPLE_ROWS, 'l', 'desc');
  assert.equal(byLDesc[0].comboLabel, 'Expert + Intermediate');

  const byOtlDesc = sortComboSummaryRows(SAMPLE_ROWS, 'otl', 'desc');
  assert.equal(byOtlDesc[0].comboLabel, 'Expert + Guru');

  const byLabelAsc = sortComboSummaryRows(SAMPLE_ROWS, 'comboLabel', 'asc');
  assert.equal(byLabelAsc[0].comboLabel, 'Beginner + Beginner');
  assert.equal(byLabelAsc[byLabelAsc.length - 1].comboLabel, 'Guru + Guru');

  const byLabelDesc = sortComboSummaryRows(SAMPLE_ROWS, 'comboLabel', 'desc');
  assert.equal(byLabelDesc[0].comboLabel, 'Guru + Guru');
});

test('getNextComboSortState toggles active column and picks sensible defaults on column switch', () => {
  assert.deepEqual(getNextComboSortState('pts', 'desc', 'pts'), { key: 'pts', dir: 'asc' });
  assert.deepEqual(getNextComboSortState('pts', 'asc', 'pts'), { key: 'pts', dir: 'desc' });
  assert.deepEqual(getNextComboSortState('pts', 'asc', 'winRate'), { key: 'winRate', dir: 'desc' });
  assert.deepEqual(getNextComboSortState('pts', 'desc', 'comboLabel'), { key: 'comboLabel', dir: 'asc' });
});
