import type { GameStatus, Language, TableActionEvent, TeamId, TurnPhase } from '../types/canasta';

export interface LocalTableNotice {
  id: string;
  text: string;
  kind?: 'info' | 'alert';
  createdAt: number;
}

export type NotificationBadgeType =
  | TableActionEvent['type']
  | 'play'
  | 'notice'
  | 'alert';

export interface NotificationFeedItem {
  id: string;
  text: string;
  type: NotificationBadgeType;
  teamId?: TeamId;
  /** Whether this entry counts toward the bell unread badge. */
  trackUnread: boolean;
}

/**
 * Builds the unified notification list shown inside the Notification Bell modal:
 * 1. Latest play-by-play line (if distinct from the newest logged action)
 * 2. Local gameplay notices (save status, move feedback, bot speed changes)
 * 3. Round table actions (opens, Pure/Impure Canastas, Foot pickups, reshuffles, etc.)
 */
export function buildNotificationFeed(params: {
  actionLog: TableActionEvent[];
  localNotices: LocalTableNotice[];
  lastPlayText: string;
  lang: Language;
}): NotificationFeedItem[] {
  const { actionLog, localNotices, lastPlayText, lang } = params;
  const fr = lang === 'fr';
  const items: NotificationFeedItem[] = [];

  const newestAction = actionLog[0];
  const newestActionText = newestAction
    ? (fr ? newestAction.textFr : newestAction.textEn).trim()
    : '';
  const trimmedLastPlay = lastPlayText.trim();

  // Include the latest play-by-play line at the top unless it duplicates the newest table action
  if (
    trimmedLastPlay &&
    trimmedLastPlay.toLowerCase() !== newestActionText.toLowerCase()
  ) {
    items.push({
      id: `latest-play:${trimmedLastPlay}`,
      text: trimmedLastPlay,
      type: 'play',
      trackUnread: false,
    });
  }

  // Interleave recent local notices (newest first) ahead of older action log items
  for (const notice of localNotices) {
    const clean = notice.text.trim();
    if (!clean) continue;
    items.push({
      id: notice.id,
      text: clean,
      type: notice.kind === 'alert' ? 'alert' : 'notice',
      trackUnread: true,
    });
  }

  for (const ev of actionLog) {
    const text = (fr ? ev.textFr : ev.textEn).trim();
    if (!text) continue;
    items.push({
      id: ev.id,
      text,
      type: ev.type,
      teamId: ev.teamId,
      trackUnread: true,
    });
  }

  return items;
}

/**
 * Counts unread notifications across both game actionLog events and local gameplay notices.
 */
export function countUnreadNotifications(
  actionLog: TableActionEvent[],
  localNotices: LocalTableNotice[],
  seenIds: ReadonlySet<string>
): number {
  let unread = 0;
  for (const ev of actionLog) {
    if (!seenIds.has(ev.id)) unread += 1;
  }
  for (const notice of localNotices) {
    if (!seenIds.has(notice.id)) unread += 1;
  }
  return unread;
}

export type RightPileSlotMode =
  | 'meld'
  | 'keep_last_foot'
  | 'discard'
  | 'pile';

/**
 * Determines which visual mode the Discard pile slot (to the right of Deck) displays.
 * Replaces the old popup Meld/Discard action strip so screen space stays constant.
 */
export function resolveRightPileSlotMode(params: {
  isHumanTurn: boolean;
  turnPhase: TurnPhase;
  selectedCount: number;
  showMeldBtn: boolean;
  humanAtLastFootCard: boolean;
}): RightPileSlotMode {
  const { isHumanTurn, turnPhase, selectedCount, showMeldBtn, humanAtLastFootCard } = params;
  if (!isHumanTurn || turnPhase !== 'PLAY') return 'pile';
  if (showMeldBtn) return 'meld';
  if (humanAtLastFootCard) return 'keep_last_foot';
  if (selectedCount === 1) return 'discard';
  return 'pile';
}

export type DiscardPileTapAction =
  | 'meld_selected'
  | 'keep_last_foot'
  | 'discard_selected'
  | 'prompt_select_one'
  | 'take_pile'
  | 'noop';

/**
 * Determines what tapping the Discard / Action pile beside the Deck pile should do.
 */
export function resolveDiscardPileTapAction(params: {
  isHumanTurn: boolean;
  turnPhase: TurnPhase;
  selectedCount: number;
  showMeldBtn?: boolean;
  humanAtLastFootCard: boolean;
}): DiscardPileTapAction {
  const { isHumanTurn, turnPhase, selectedCount, showMeldBtn = false, humanAtLastFootCard } = params;
  if (!isHumanTurn) return 'noop';
  if (turnPhase === 'DRAW') return 'take_pile';
  if (showMeldBtn) return 'meld_selected';
  if (humanAtLastFootCard) return 'keep_last_foot';
  if (selectedCount === 1) return 'discard_selected';
  return 'prompt_select_one';
}

export interface DeckTurnFlashState {
  active: boolean;
  mode: 'draw' | 'idle';
}

/**
 * Controls the flashing "Draw / 2 Cards" prompt on the player's Deck pile.
 * Flashes only during the human player's DRAW phase; once cards are drawn,
 * stops flashing and displays calm "Deck".
 */
export function getDeckTurnFlashState(params: {
  status: GameStatus;
  isHumanTurn: boolean;
  turnPhase: TurnPhase;
}): DeckTurnFlashState {
  if (params.status === 'PLAYING' && params.isHumanTurn && params.turnPhase === 'DRAW') {
    return { active: true, mode: 'draw' };
  }
  return { active: false, mode: 'idle' };
}
