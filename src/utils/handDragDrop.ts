import { Card, Meld, Rank } from '../types/canasta';
import { canAddCardsToMeld, isThreeCard, isWildCard } from '../engine/canastaRules';
import type { HandLayoutMode } from './handDisplay';

export type HandDropTarget =
  | { kind: 'meld'; meldId: string }
  | { kind: 'my_melds' }
  | { kind: 'discard' }
  | { kind: 'hand_rank'; rank: Rank };

export interface DropHitCandidate {
  meldId?: string | null;
  dropZone?: string | null;
  handDropRank?: string | null;
}

/**
 * Decides whether a pointer movement should initiate a card drag instead of a tap
 * or horizontal hand-fan scroll on touch devices.
 */
export function shouldStartCardDrag(params: {
  dx: number;
  dy: number;
  isWild: boolean;
  pointerType: string;
  layoutMode: HandLayoutMode;
}): boolean {
  const { dx, dy, isWild, pointerType, layoutMode } = params;
  const dist = Math.hypot(dx, dy);

  // Mouse/pen pointers and wild cards (which also support horizontal in-hand pairing) activate promptly
  if (pointerType === 'mouse' || pointerType === 'pen' || isWild) {
    return dist >= 10;
  }

  // Touch on 1-row scrollable hand fan: require a clear upward pull toward the table
  // so left/right swipes always scroll the fan smoothly without accidental grabs.
  if (layoutMode === 'fan') {
    return dy <= -16 && Math.abs(dy) >= Math.abs(dx) * 1.1;
  }

  // Touch on 2-row non-scrolling hand: upward/diagonal lift activates easily while preserving quick taps
  return dy <= -12 && Math.abs(dy) >= Math.abs(dx) * 0.75;
}

/**
 * Resolves which hand card IDs are picked up when dragging a card:
 * - Dragging a card that is already part of the current selection drags the entire selected group.
 * - Dragging an unselected card drags just that single card.
 */
export function resolveDraggedCardIds(
  draggedCardId: string,
  selectedIds: readonly string[],
  activeHandIds: readonly string[]
): string[] {
  const activeSet = new Set(activeHandIds);
  if (!activeSet.has(draggedCardId)) return [];

  if (selectedIds.includes(draggedCardId)) {
    const validSelected = selectedIds.filter((id) => activeSet.has(id));
    if (validSelected.length > 0) return validSelected;
  }
  return [draggedCardId];
}

/**
 * Picks the highest-priority drop target from elements under the pointer.
 * Priority: specific team meld > discard pile > team melds board > in-hand rank pairing (wild only).
 */
export function resolveHandDropTarget(
  hits: readonly DropHitCandidate[],
  allowHandRank: boolean
): HandDropTarget | null {
  let foundMeldId: string | null = null;
  let foundDiscard = false;
  let foundMyMelds = false;
  let foundHandRank: Rank | null = null;

  for (const hit of hits) {
    if (!foundMeldId && hit.meldId) {
      foundMeldId = hit.meldId;
    }
    if (!foundDiscard && hit.dropZone === 'discard') {
      foundDiscard = true;
    }
    if (!foundMyMelds && hit.dropZone === 'my-melds') {
      foundMyMelds = true;
    }
    if (allowHandRank && !foundHandRank && hit.handDropRank) {
      foundHandRank = hit.handDropRank as Rank;
    }
  }

  if (foundMeldId) return { kind: 'meld', meldId: foundMeldId };
  if (foundDiscard) return { kind: 'discard' };
  if (foundMyMelds) return { kind: 'my_melds' };
  if (foundHandRank) return { kind: 'hand_rank', rank: foundHandRank };
  return null;
}

/**
 * Evaluates whether the currently dragged card(s) can legally drop on a hovered table target,
 * and resolves forgiving auto-extend when a player drops 1–2 matching cards onto their melds board.
 */
export function evaluateHandDropTarget(params: {
  target: HandDropTarget | null;
  draggedCards: readonly Card[];
  teamMelds: readonly Meld[];
  humanHasOpened: boolean;
  inFoot: boolean;
  activeHandCount: number;
}): { allowed: boolean; autoExtendMeldId?: string } {
  const { target, draggedCards, teamMelds, humanHasOpened, inFoot, activeHandCount } = params;
  if (!target || draggedCards.length === 0) return { allowed: false };

  if (target.kind === 'discard') {
    const canDiscardCount = draggedCards.length === 1;
    const avoidsLastFootCard = !inFoot || activeHandCount > 1;
    return { allowed: canDiscardCount && avoidsLastFootCard };
  }

  if (target.kind === 'meld') {
    if (!humanHasOpened) return { allowed: false };
    const meld = teamMelds.find((m) => m.id === target.meldId);
    if (!meld) return { allowed: false };
    return { allowed: canAddCardsToMeld([...draggedCards], meld) };
  }

  if (target.kind === 'my_melds') {
    if (draggedCards.some(isThreeCard)) return { allowed: false };

    // Forgiving drop: if player already opened and drags 1–2 cards onto their melds board,
    // automatically match an existing compatible meld (preferring an in-progress meld < 7 cards).
    if (humanHasOpened && draggedCards.length < 3) {
      const compatible = teamMelds.filter((m) => canAddCardsToMeld([...draggedCards], m));
      if (compatible.length > 0) {
        const preferred = compatible.find((m) => m.cards.length < 7) ?? compatible[0];
        return { allowed: true, autoExtendMeldId: preferred.id };
      }
    }

    // New meld or opening group (or pair + wild builder)
    return { allowed: draggedCards.length >= 2 };
  }

  if (target.kind === 'hand_rank') {
    const singleWild = draggedCards.length === 1 && isWildCard(draggedCards[0]);
    return { allowed: singleWild && target.rank !== '3' };
  }

  return { allowed: false };
}
