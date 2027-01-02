import { GameState, Language, TeamId } from '../types/canasta';

export type BotSpeedMode = 'slow' | 'normal' | 'fast';

export const BOT_SPEED_STORAGE_KEY = 'canasta_bot_speed_v1';

export const BOT_SPEED_MODES: readonly BotSpeedMode[] = ['slow', 'normal', 'fast'];

export const BOT_SPEED_DELAY_MS: Record<BotSpeedMode, number> = {
  slow: 2900,
  normal: 1800,
  fast: 950,
};

export const BOT_HIGHLIGHT_DURATION_MS: Record<BotSpeedMode, number> = {
  slow: 2600,
  normal: 1900,
  fast: 1100,
};

export function isBotSpeedMode(value: unknown): value is BotSpeedMode {
  return value === 'slow' || value === 'normal' || value === 'fast';
}

export function loadSavedBotSpeed(): BotSpeedMode {
  try {
    const raw = window.localStorage.getItem(BOT_SPEED_STORAGE_KEY);
    return isBotSpeedMode(raw) ? raw : 'normal';
  } catch {
    return 'normal';
  }
}

export function saveBotSpeed(mode: BotSpeedMode): void {
  try {
    window.localStorage.setItem(BOT_SPEED_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function cycleBotSpeed(current: BotSpeedMode): BotSpeedMode {
  if (current === 'slow') return 'normal';
  if (current === 'normal') return 'fast';
  return 'slow';
}

export function getBotSpeedLabel(mode: BotSpeedMode, lang: Language): string {
  const fr = lang === 'fr';
  if (mode === 'fast') return fr ? 'Rapide' : 'Fast';
  if (mode === 'slow') return fr ? 'Lent' : 'Slow';
  return 'Normal';
}

export function getBotSpeedShortLabel(mode: BotSpeedMode, lang: Language): string {
  const fr = lang === 'fr';
  if (mode === 'fast') return fr ? 'Rap.' : 'Fast';
  if (mode === 'slow') return fr ? 'Lent' : 'Slow';
  return 'Norm';
}

export interface BotTurnVisualHighlight {
  key: number;
  actorName: string;
  teamId: TeamId;
  /** Meld IDs created or extended during this bot turn, mapped to number of newly added cards */
  highlightedMeldDeltas: Record<string, number>;
  /** Card ID newly placed on top of the discard pile during this bot turn (if any) */
  highlightedDiscardCardId: string | null;
}

/**
 * Pure diff between before/after GameState of a bot turn to detect exactly which melds
 * were created/extended and which card was newly placed on the discard pile.
 */
export function diffBotTurnHighlights(
  prevState: GameState,
  nextState: GameState,
  nowKey: number = Date.now()
): BotTurnVisualHighlight | null {
  const actor = prevState.players[prevState.currentPlayerIndex];
  if (!actor || actor.isHuman) return null;

  const teamId = actor.teamId;
  const prevMelds = prevState.teamMelds[teamId] ?? [];
  const nextMelds = nextState.teamMelds[teamId] ?? [];

  const prevCountById = new Map<string, number>();
  for (const m of prevMelds) {
    prevCountById.set(m.id, m.cards.length);
  }

  const highlightedMeldDeltas: Record<string, number> = {};
  for (const m of nextMelds) {
    const prevLen = prevCountById.get(m.id) ?? 0;
    if (m.cards.length > prevLen) {
      highlightedMeldDeltas[m.id] = m.cards.length - prevLen;
    }
  }

  const prevTop = prevState.discardPile[prevState.discardPile.length - 1];
  const nextTop = nextState.discardPile[nextState.discardPile.length - 1];
  const highlightedDiscardCardId =
    nextTop && nextTop.id !== prevTop?.id ? nextTop.id : null;

  if (Object.keys(highlightedMeldDeltas).length === 0 && !highlightedDiscardCardId) {
    return null;
  }

  return {
    key: nowKey,
    actorName: actor.name,
    teamId,
    highlightedMeldDeltas,
    highlightedDiscardCardId,
  };
}
