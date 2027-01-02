import { HockeyStandingStats } from '../data/botLeague';

export type ComboSummarySortKey =
  | 'comboLabel'
  | 'pairingsCount'
  | 'gp'
  | 'w'
  | 'otw'
  | 'l'
  | 'otl'
  | 'pts'
  | 'winRate'
  | 'avgPoints';

export type ComboSummarySortDir = 'asc' | 'desc';

export interface ComboSummaryRow {
  comboLabel: string;
  pairingsCount: number;
  matchesPlayed: number;
  matchesWon: number;
  hockey: HockeyStandingStats;
  winRate: number;
  roundsPlayed: number;
  roundsWon: number;
  roundWinRate: number;
  avgPoints: number;
  canastasPure: number;
  canastasImpure: number;
}

export const DEFAULT_COMBO_SORT_KEY: ComboSummarySortKey = 'pts';
export const DEFAULT_COMBO_SORT_DIR: ComboSummarySortDir = 'desc';

export function getNextComboSortState(
  currentKey: ComboSummarySortKey,
  currentDir: ComboSummarySortDir,
  clickedKey: ComboSummarySortKey
): { key: ComboSummarySortKey; dir: ComboSummarySortDir } {
  if (clickedKey === currentKey) {
    return {
      key: clickedKey,
      dir: currentDir === 'desc' ? 'asc' : 'desc',
    };
  }
  return {
    key: clickedKey,
    dir: clickedKey === 'comboLabel' ? 'asc' : 'desc',
  };
}

function getNumericColumnValue(row: ComboSummaryRow, key: Exclude<ComboSummarySortKey, 'comboLabel'>): number {
  switch (key) {
    case 'pairingsCount':
      return row.pairingsCount;
    case 'gp':
      return row.hockey.gp;
    case 'w':
      return row.hockey.w;
    case 'otw':
      return row.hockey.otw;
    case 'l':
      return row.hockey.l;
    case 'otl':
      return row.hockey.otl;
    case 'pts':
      return row.hockey.pts;
    case 'winRate':
      return row.winRate;
    case 'avgPoints':
      return row.avgPoints;
  }
}

export function sortComboSummaryRows<T extends ComboSummaryRow>(
  rows: readonly T[],
  sortKey: ComboSummarySortKey = DEFAULT_COMBO_SORT_KEY,
  sortDir: ComboSummarySortDir = DEFAULT_COMBO_SORT_DIR
): T[] {
  const dirMult = sortDir === 'asc' ? 1 : -1;

  return [...rows].sort((a, b) => {
    if (sortKey === 'comboLabel') {
      const labelCmp = a.comboLabel.localeCompare(b.comboLabel);
      if (labelCmp !== 0) return labelCmp * dirMult;
    } else {
      const diff = getNumericColumnValue(a, sortKey) - getNumericColumnValue(b, sortKey);
      if (diff !== 0) return diff * dirMult;

      if (sortKey === 'winRate') {
        const exactA = a.hockey.gp > 0 ? a.hockey.totalWins / a.hockey.gp : 0;
        const exactB = b.hockey.gp > 0 ? b.hockey.totalWins / b.hockey.gp : 0;
        if (exactA !== exactB) return (exactA - exactB) * dirMult;
      }
    }

    // Deterministic tie-breakers: PTS desc -> PTS% desc -> Avg Score desc -> Label asc
    if (b.hockey.pts !== a.hockey.pts) return b.hockey.pts - a.hockey.pts;
    if (b.hockey.ptsPct !== a.hockey.ptsPct) return b.hockey.ptsPct - a.hockey.ptsPct;
    if (b.avgPoints !== a.avgPoints) return b.avgPoints - a.avgPoints;
    return a.comboLabel.localeCompare(b.comboLabel);
  });
}
