export interface MeldBoardDensity {
  /** True when the board automatically compacts its team header to give more vertical room to melds. */
  autoCompactHeader: boolean;
  /** True when in-progress meld tiles should use compact height (34px) and 5-column mobile grid. */
  useDenseInProgressGrid: boolean;
  /** True when MeldGroup should render its compact tile height variant. */
  useCompactMeldTiles: boolean;
}

export const AUTO_COMPACT_HEADER_MELD_THRESHOLD = 6;
export const DENSE_IN_PROGRESS_MELD_THRESHOLD = 5;

/**
 * Determines adaptive late-round density for a team's meld board so more melds stay visible
 * on portrait iPhone screens without sacrificing clarity early in the round.
 */
export function computeMeldBoardDensity(params: {
  totalMelds: number;
  completedCount: number;
  inProgressCount: number;
  compactMode: boolean;
}): MeldBoardDensity {
  const { totalMelds, inProgressCount, compactMode } = params;
  const autoCompactHeader = totalMelds >= AUTO_COMPACT_HEADER_MELD_THRESHOLD;
  const useDenseInProgressGrid =
    !compactMode &&
    (totalMelds >= AUTO_COMPACT_HEADER_MELD_THRESHOLD ||
      inProgressCount >= DENSE_IN_PROGRESS_MELD_THRESHOLD);
  const useCompactMeldTiles = compactMode || useDenseInProgressGrid;

  return {
    autoCompactHeader,
    useDenseInProgressGrid,
    useCompactMeldTiles,
  };
}

export interface VerticalBounds {
  top: number;
  bottom: number;
}

/**
 * Counts how many meld tiles are meaningfully hidden below the visible bottom edge
 * of the scrollable melds viewport.
 * A tile is counted as hidden if more than `clipTolerancePx` (default 8px) of its bottom extends
 * past the viewport bottom.
 */
export function countHiddenMeldsBelow(
  containerBottom: number,
  itemBounds: readonly VerticalBounds[],
  clipTolerancePx = 8
): number {
  let hidden = 0;
  for (const item of itemBounds) {
    if (item.bottom > containerBottom + clipTolerancePx) {
      hidden += 1;
    }
  }
  return hidden;
}
