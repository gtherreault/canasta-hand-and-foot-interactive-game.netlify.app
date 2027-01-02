import React from 'react';
import { Check, ChevronDown, ChevronUp, Lock } from 'lucide-react';
import {
  Card,
  GameState,
  Language,
  Meld,
  Player,
  PlayerHint,
  SavedCustomPlayer,
  TeamId,
} from '../types/canasta';
import {
  canAddCardsToMeld,
  getActivePile,
  hasPlayerOpened,
} from '../engine/canastaRules';
import {
  getPlayerNameColorOnLightClass,
  resolvePlayerGender,
  resolvePlayerSkill,
} from '../data/players';
import { PlayerAvatar } from './PlayerAvatar';
import { MeldGroup } from './MeldGroup';
import { HumanStandingsStore, loadHumanStandingsStore } from '../data/botLeague';
import { computeHumanStarRank } from '../data/humanRanking';
import { HumanStarRankBadge } from './HumanStarRankBadge';
import { computeSeatDealDelayMs } from '../utils/handDisplay';
import type { HandDropTarget } from '../utils/handDragDrop';
import { computeMeldBoardDensity, countHiddenMeldsBelow } from '../utils/meldBoardLayout';

interface TeamBoardCardProps {
  teamId: TeamId;
  teamName: string;
  teamPlayers: [Player, Player];
  activePlayerId?: string;
  game: GameState;
  customPlayers: SavedCustomPlayer[];
  melds: Meld[];
  counts: { pure: number; impure: number };
  teamOpened: boolean;
  teamThreshold: number;
  readyToGoOut: boolean;
  humanHasOpened: boolean;
  isHumanTurn: boolean;
  selectedCards: Card[];
  activeHint: PlayerHint | null;
  onExtendMeld: (meldId: string) => void;
  isMyTeam?: boolean;
  localPlayerId?: string;
  humanStandingsStore?: HumanStandingsStore;
  compactMode: boolean;
  dealingRoundKey?: number | null;
  recentMeldDeltas?: Record<string, number>;
  recentCanastaShimmers?: Record<string, 'pure' | 'impure'>;
  draggedCards?: Card[];
  activeDropTarget?: HandDropTarget | null;
  lang: Language;
  labels: {
    opened: string;
    handLabel: string;
    footLabel: string;
    openPrefix: string;
  };
}

export const TeamBoardCard: React.FC<TeamBoardCardProps> = ({
  teamId,
  teamName,
  teamPlayers,
  activePlayerId,
  game,
  customPlayers,
  melds,
  counts,
  teamOpened,
  teamThreshold,
  readyToGoOut,
  humanHasOpened,
  isHumanTurn,
  selectedCards,
  activeHint,
  onExtendMeld,
  isMyTeam,
  localPlayerId,
  humanStandingsStore,
  compactMode,
  dealingRoundKey = null,
  recentMeldDeltas,
  recentCanastaShimmers,
  draggedCards,
  activeDropTarget = null,
  lang,
  labels,
}) => {
  const fr = lang === 'fr';
  const effectiveStandingsStore = React.useMemo(
    () => humanStandingsStore ?? loadHumanStandingsStore(),
    [humanStandingsStore]
  );
  const isTeam1 = isMyTeam ?? teamId === 'team1';
  const teamHasMelds = melds.length > 0;
  const completedMelds = melds.filter((m) => m.cards.length >= 7);
  const inProgressMelds = melds.filter((m) => m.cards.length < 7);
  const partnerPlayer = isTeam1
    ? teamPlayers.find((p) => (localPlayerId ? p.id !== localPlayerId : !p.isHuman)) ?? teamPlayers[1]
    : undefined;

  const teamHasActiveTurn = teamPlayers.some((p) => p.id === activePlayerId);

  const containerTone = isTeam1
    ? teamHasMelds
      ? 'bg-orange-200/95 border-2 border-orange-500 shadow-md'
      : 'bg-orange-100/95 border-2 border-orange-300 shadow-sm'
    : teamHasMelds
      ? 'bg-purple-200/95 border-2 border-purple-500 shadow-md'
      : 'bg-purple-100/95 border-2 border-purple-300 shadow-sm';

  const headerDividerClass = isTeam1
    ? 'border-b border-orange-400/60'
    : 'border-b border-purple-400/60';

  const openedPlayersCount = teamPlayers.filter((p) => hasPlayerOpened(game, p)).length;

  const statusText =
    openedPlayersCount === 2
      ? `${labels.opened} (2/2) ✓`
      : openedPlayersCount === 1
        ? isTeam1 && humanHasOpened
          ? `${labels.opened} (1/2) ✓`
          : `${labels.opened} (1/2)`
        : `${labels.openPrefix}: ${teamThreshold}`;

  const statusColor =
    openedPlayersCount === 2 || (isTeam1 && humanHasOpened)
      ? 'text-emerald-900'
      : isTeam1
        ? 'text-orange-900'
        : 'text-purple-900';

  const isDraggingForMyBoard = Boolean(
    isTeam1 && isHumanTurn && game.turnPhase === 'PLAY' && draggedCards && draggedCards.length > 0
  );
  const isBoardDropHovered = Boolean(
    isDraggingForMyBoard && activeDropTarget?.kind === 'my_melds'
  );

  const density = computeMeldBoardDensity({
    totalMelds: melds.length,
    completedCount: completedMelds.length,
    inProgressCount: inProgressMelds.length,
    compactMode,
  });

  // Allow player to manually expand the auto-compacted late-round header if they want full avatars/stars
  const [headerExpandedOverride, setHeaderExpandedOverride] = React.useState(false);
  React.useEffect(() => {
    if (!density.autoCompactHeader) {
      setHeaderExpandedOverride(false);
    }
  }, [density.autoCompactHeader]);

  const isHeaderCompact = density.autoCompactHeader && !headerExpandedOverride;

  // Measure how many meld tiles extend past the bottom of the scrollable melds viewport
  const meldScrollRef = React.useRef<HTMLDivElement | null>(null);
  const [hiddenBelowCount, setHiddenBelowCount] = React.useState(0);

  const recomputeHiddenMelds = React.useCallback(() => {
    const el = meldScrollRef.current;
    if (!el || melds.length === 0) {
      setHiddenBelowCount(0);
      return;
    }
    if (el.scrollHeight <= el.clientHeight + 4) {
      setHiddenBelowCount(0);
      return;
    }
    const containerBottom = el.getBoundingClientRect().bottom;
    const nodes = el.querySelectorAll<HTMLElement>('[data-meld-item="true"]');
    const bounds = Array.from(nodes).map((node) => {
      const r = node.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    });
    const nextHidden = countHiddenMeldsBelow(containerBottom, bounds);
    setHiddenBelowCount((prev) => (prev === nextHidden ? prev : nextHidden));
  }, [melds.length]);

  React.useLayoutEffect(() => {
    recomputeHiddenMelds();
    const el = meldScrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => recomputeHiddenMelds());
    observer.observe(el);
    return () => observer.disconnect();
  }, [
    recomputeHiddenMelds,
    completedMelds.length,
    inProgressMelds.length,
    isHeaderCompact,
    compactMode,
  ]);

  const handleScrollMoreMelds = () => {
    const el = meldScrollRef.current;
    if (!el) return;
    const step = Math.max(60, Math.round(el.clientHeight * 0.78));
    el.scrollBy({ top: step, behavior: 'smooth' });
  };

  return (
    <div
      data-testid={`team-board-${teamId}`}
      data-drop-zone={isTeam1 ? 'my-melds' : undefined}
      data-drop-active={isBoardDropHovered ? 'true' : 'false'}
      data-header-compact={isHeaderCompact ? 'true' : 'false'}
      data-dense-melds={density.useDenseInProgressGrid ? 'true' : 'false'}
      className={`relative rounded-2xl transition-all h-full min-h-0 flex flex-col overflow-hidden ${containerTone} ${
        isBoardDropHovered
          ? 'ring-[3px] ring-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.55)]'
          : isDraggingForMyBoard
            ? 'ring-2 ring-emerald-300/75'
            : teamHasActiveTurn
              ? 'ring-2 ring-emerald-400/80'
              : ''
      }`}
    >
      {/* Linked Top Section: Team Header + Both Team Players (auto-compacts at 6+ melds to maximize meld visibility) */}
      <div
        className={`shrink-0 ${
          isHeaderCompact
            ? 'px-2 py-1 space-y-1'
            : compactMode
              ? 'px-1.5 sm:px-2.5 pt-1.5 pb-1.5 space-y-1.5'
              : 'px-2.5 pt-2 pb-2 space-y-1.5'
        } ${isTeam1 ? 'bg-orange-200/60' : 'bg-purple-200/60'} ${headerDividerClass}`}
      >
        {isHeaderCompact ? (
          <>
            {/* Compact Single-Line Team Title + Score + Canasta Tally + Expand Toggle */}
            <div className="flex items-center justify-between gap-1 min-w-0 leading-tight">
              <div className="flex items-baseline gap-1 min-w-0">
                <span
                  className={`font-extrabold truncate text-[10.5px] sm:text-xs ${
                    isTeam1 ? 'text-orange-950' : 'text-purple-950'
                  }`}
                >
                  {teamName} ({melds.length})
                </span>
                <span
                  data-testid={`team-score-${teamId}`}
                  className="font-mono-num text-[10.5px] sm:text-xs font-black text-slate-950 whitespace-nowrap shrink-0"
                >
                  · {game.teamScores[teamId].toLocaleString()}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <span
                  className={`font-mono-num text-[8.5px] sm:text-[9.5px] font-extrabold px-1.5 py-[1px] rounded border shadow-xs ${
                    readyToGoOut
                      ? isTeam1
                        ? 'bg-emerald-700 border-emerald-800 text-white'
                        : 'bg-rose-700 border-rose-800 text-white'
                      : isTeam1
                        ? 'bg-orange-700 border-orange-800 text-white'
                        : 'bg-purple-700 border-purple-800 text-white'
                  }`}
                >
                  P:{counts.pure}/3 · I:{counts.impure}/3{readyToGoOut ? ' ✓' : ''}
                </span>
                <button
                  type="button"
                  data-testid={`team-header-toggle-${teamId}`}
                  onClick={() => setHeaderExpandedOverride(true)}
                  aria-expanded={false}
                  aria-label={fr ? 'Agrandir l’en-tête d’équipe' : 'Expand team header'}
                  title={fr ? 'Afficher les détails joueurs' : 'Show full player cards'}
                  className={`w-[20px] h-[18px] rounded border flex items-center justify-center cursor-pointer transition-colors ${
                    isTeam1
                      ? 'bg-orange-100/90 hover:bg-white border-orange-400/80 text-orange-950'
                      : 'bg-purple-100/90 hover:bg-white border-purple-400/80 text-purple-950'
                  }`}
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Compact Single-Line 2-Player Strip */}
            <div
              className={`grid gap-1 ${compactMode ? 'grid-cols-1' : 'grid-cols-2'}`}
              data-testid={`team-players-${teamId}`}
            >
              {teamPlayers.map((pl) => {
                const isActive = activePlayerId === pl.id;
                const count = getActivePile(pl).length;
                const plGender = resolvePlayerGender(pl, customPlayers);
                const plNameColor = getPlayerNameColorOnLightClass(plGender, isActive);
                const plOpened = hasPlayerOpened(game, pl);
                const isLocalHuman = localPlayerId ? pl.id === localPlayerId : isTeam1 && pl.isHuman;

                const chipTone = isActive
                  ? 'bg-emerald-50/95 border-emerald-600 ring-1 ring-emerald-500 shadow-xs'
                  : plOpened
                    ? isTeam1
                      ? 'bg-orange-300/75 border-orange-500/75'
                      : 'bg-purple-300/75 border-purple-500/75'
                    : isTeam1
                      ? 'bg-white/70 border-orange-300/90'
                      : 'bg-white/70 border-purple-300/90';

                const counterClass = plOpened
                  ? isTeam1
                    ? 'px-1 py-[1px] rounded bg-orange-700 text-white font-extrabold'
                    : 'px-1 py-[1px] rounded bg-purple-700 text-white font-extrabold'
                  : 'font-extrabold text-slate-900';

                return (
                  <div
                    key={pl.id}
                    data-player-id={pl.id}
                    data-player-active={isActive ? 'true' : 'false'}
                    className={`rounded-md px-1.5 h-[22px] border flex items-center justify-between gap-1 min-w-0 ${chipTone}`}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isActive
                            ? 'bg-emerald-600 animate-pulse'
                            : plOpened
                              ? isTeam1
                                ? 'bg-orange-800/70'
                                : 'bg-purple-800/70'
                              : 'bg-slate-400'
                        }`}
                      />
                      <span className={`text-[10px] font-extrabold truncate ${plNameColor}`}>
                        {pl.name}
                      </span>
                      {isActive && (
                        <span className="text-[7.5px] font-black uppercase text-emerald-800 shrink-0">
                          {fr ? 'TOUR' : 'TURN'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        data-testid={`player-pile-status-${pl.id}`}
                        data-in-foot={pl.inFoot ? 'true' : 'false'}
                        className={`text-[8.5px] whitespace-nowrap ${
                          pl.inFoot ? 'text-red-600 font-black' : 'font-bold text-slate-700'
                        }`}
                      >
                        {pl.inFoot ? labels.footLabel : labels.handLabel}
                      </span>
                      <span
                        data-testid={isLocalHuman ? 'opening-points-badge' : undefined}
                        className={`inline-flex items-center gap-0.5 px-1 py-[0.5px] rounded border font-mono-num text-[8px] font-extrabold leading-none ${
                          plOpened
                            ? 'bg-emerald-100/90 border-emerald-600/45 text-emerald-900'
                            : 'bg-amber-200/90 border-amber-600/60 text-amber-950'
                        }`}
                      >
                        {plOpened ? `✓${teamThreshold}` : `${teamThreshold}`}
                      </span>
                      <span className={`font-mono-num text-[9px] leading-none whitespace-nowrap ${counterClass}`}>
                        {count}
                        <span className={plOpened ? 'text-white/80 font-bold' : 'text-slate-500 font-semibold'}>
                          ·{pl.personalDeck?.length ?? 0}
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
        {/* Team Title + Current Points Below Team Name + Opening Status & Pure/Impure Canasta Tally */}
        <div className="space-y-0.5 leading-tight">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <span
              className={`font-extrabold truncate text-[11px] sm:text-xs ${
                isTeam1 ? 'text-orange-950' : 'text-purple-950'
              }`}
            >
              {teamName} ({melds.length})
            </span>
            {density.autoCompactHeader && (
              <button
                type="button"
                data-testid={`team-header-toggle-${teamId}`}
                onClick={() => setHeaderExpandedOverride(false)}
                aria-expanded={true}
                aria-label={fr ? 'Réduire l’en-tête d’équipe' : 'Compact team header'}
                title={fr ? 'Mode compact (plus d’espace pour les étalements)' : 'Compact header (more space for melds)'}
                className={`px-1.5 h-[18px] rounded border flex items-center gap-0.5 text-[9px] font-extrabold cursor-pointer shrink-0 transition-colors ${
                  isTeam1
                    ? 'bg-orange-100/90 hover:bg-white border-orange-400/80 text-orange-950'
                    : 'bg-purple-100/90 hover:bg-white border-purple-400/80 text-purple-950'
                }`}
              >
                <ChevronUp className="w-3 h-3" />
                <span>{fr ? 'Réduire' : 'Compact'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span
                data-testid={`team-score-${teamId}`}
                className="font-mono-num text-xs sm:text-[13px] font-black text-slate-950 whitespace-nowrap"
              >
                {game.teamScores[teamId].toLocaleString()} pts
              </span>
              <span className={`font-mono-num text-[9.5px] sm:text-[10px] font-extrabold whitespace-nowrap ${statusColor}`}>
                · {statusText}
              </span>
            </div>
            <span
              className={`font-mono-num text-[9px] sm:text-[10px] font-extrabold px-1.5 py-0.5 rounded-md border shrink-0 shadow-xs ${
                readyToGoOut
                  ? isTeam1
                    ? 'bg-emerald-700 border-emerald-800 text-white'
                    : 'bg-rose-700 border-rose-800 text-white'
                  : isTeam1
                    ? 'bg-orange-700 border-orange-800 text-white'
                    : 'bg-purple-700 border-purple-800 text-white'
              }`}
            >
              P:{counts.pure}/3 · I:{counts.impure}/3{readyToGoOut ? ' ✓' : ''}
            </span>
          </div>
        </div>

        {/* Linked 2-Player Team Roster (Left Box = Human + Partner Bot, Right Box = 2 Opponent Bots) */}
        <div
          className={`grid gap-1 ${compactMode ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-2'}`}
          data-testid={`team-players-${teamId}`}
        >
          {teamPlayers.map((pl) => {
            const isActive = activePlayerId === pl.id;
            const count = getActivePile(pl).length;
            const plGender = resolvePlayerGender(pl, customPlayers);
            const plSkill = resolvePlayerSkill(pl, customPlayers);
            const plNameColor = getPlayerNameColorOnLightClass(plGender, isActive);
            const plOpened = hasPlayerOpened(game, pl);

            const isLocalHuman = localPlayerId ? pl.id === localPlayerId : isTeam1 && pl.isHuman;
            const roleTag = isLocalHuman
              ? fr
                ? 'VOUS'
                : 'YOU'
              : pl.isHuman
                ? fr
                  ? 'HUMAIN'
                  : 'HUMAN'
                : plSkill === 'guru'
                  ? 'GURU'
                  : plSkill === 'expert'
                    ? 'EXP'
                    : plSkill === 'intermediate'
                      ? 'INT'
                      : 'BEG';

            const rowTone = isActive
              ? isTeam1
                ? 'bg-emerald-50/95 border-emerald-600 ring-1 ring-emerald-500 shadow-sm'
                : 'bg-emerald-50/95 border-emerald-600 ring-1 ring-emerald-500 shadow-sm'
              : plOpened
                ? isTeam1
                  ? 'bg-orange-300/80 border-orange-500/80'
                  : 'bg-purple-300/80 border-purple-500/80'
                : isTeam1
                  ? 'bg-white/70 border-orange-300/90'
                  : 'bg-white/70 border-purple-300/90';

            const counterClass = plOpened
              ? isTeam1
                ? 'px-1 py-0.5 rounded bg-orange-700 text-white font-extrabold'
                : 'px-1 py-0.5 rounded bg-purple-700 text-white font-extrabold'
              : 'font-extrabold text-slate-900';

            const openingBadgeLabel = plOpened
              ? `✓ ${teamThreshold}`
              : compactMode || isActive
                ? `${teamThreshold}`
                : fr
                  ? `Ouv. ${teamThreshold}`
                  : `Open ${teamThreshold}`;

            return (
              <div
                key={pl.id}
                data-player-id={pl.id}
                data-player-active={isActive ? 'true' : 'false'}
                className={`rounded-lg px-1.5 py-1 border transition-all flex items-center gap-1.5 min-w-0 ${rowTone}`}
              >
                <PlayerAvatar player={pl} size="xs" active={isActive} />
                <div className="min-w-0 flex-1 leading-tight">
                  {/* Top Row: Player Name (+ TURN) · Opening Points Badge · Hand·Deck Counter */}
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className={`text-[10.5px] sm:text-xs font-extrabold truncate ${plNameColor}`}>
                        {pl.name}
                      </span>
                      {isActive && (
                        <span className="text-[8px] font-extrabold uppercase tracking-wide text-emerald-800 shrink-0">
                          {fr ? 'TOUR' : 'TURN'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        data-testid={isLocalHuman ? 'opening-points-badge' : undefined}
                        title={
                          plOpened
                            ? fr
                              ? `Ouvert (${teamThreshold} pts)`
                              : `Opened (${teamThreshold} pts)`
                            : fr
                              ? `${teamThreshold} pts requis pour ouvrir`
                              : `${teamThreshold} pts required to open`
                        }
                        className={`inline-flex items-center gap-0.5 px-1 py-[1px] rounded border font-mono-num text-[8.5px] sm:text-[9.5px] font-extrabold leading-none whitespace-nowrap ${
                          plOpened
                            ? 'bg-emerald-100/90 border-emerald-600/45 text-emerald-900'
                            : 'bg-amber-200/90 border-amber-600/60 text-amber-950'
                        }`}
                      >
                        {!plOpened && <Lock className="w-2.5 h-2.5 text-amber-800 shrink-0" />}
                        <span>{openingBadgeLabel}</span>
                      </span>

                      {dealingRoundKey ? (() => {
                        const seatIdx = Math.max(0, game.players.findIndex((p) => p.id === pl.id));
                        const baseDelay = computeSeatDealDelayMs(seatIdx);
                        return (
                          <span
                            key={`${dealingRoundKey}-${pl.id}`}
                            data-testid={`seat-deal-cards-${pl.id}`}
                            aria-hidden="true"
                            className="inline-flex items-center -space-x-1 mr-0.5"
                          >
                            {[0, 1, 2].map((cardStep) => (
                              <span
                                key={cardStep}
                                style={{ animationDelay: `${baseDelay + cardStep * 65}ms` }}
                                className="animate-seat-deal-card inline-block w-[7px] h-[10px] rounded-[2px] bg-[#FCFBF7] border border-slate-400 shadow-xs"
                              />
                            ))}
                          </span>
                        );
                      })() : null}

                      <span
                        style={
                          dealingRoundKey
                            ? {
                                animationDelay: `${computeSeatDealDelayMs(
                                  Math.max(0, game.players.findIndex((p) => p.id === pl.id))
                                )}ms`,
                              }
                            : undefined
                        }
                        className={`font-mono-num text-[9.5px] sm:text-[10.5px] leading-none inline-block whitespace-nowrap tracking-tight ${counterClass} ${
                          dealingRoundKey ? 'animate-seat-deal-pop' : ''
                        }`}
                      >
                        {count}
                        <span className={plOpened ? 'text-white/80 font-bold' : 'text-slate-500 font-semibold'}>
                          ·{pl.personalDeck?.length ?? 0}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Bottom Row: Rank/Role · Hand/Foot Status · Optional +100 Cut Bonus */}
                  <div className="flex items-center justify-between gap-1 text-[9px] text-slate-600 font-semibold leading-none mt-0.5 min-w-0">
                    <div className="flex items-center gap-1 min-w-0 flex-wrap">
                      {pl.isHuman ? (
                        <HumanStarRankBadge
                          rank={computeHumanStarRank(effectiveStandingsStore, pl.name)}
                          lang={lang}
                          size="xs"
                          surface="light"
                        />
                      ) : (
                        <span>{roleTag}</span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
                        {plOpened ? (
                          <Check
                            className="w-2.5 h-2.5 text-emerald-700 shrink-0"
                            aria-label={labels.opened}
                          />
                        ) : (
                          <Lock
                            className="w-2.5 h-2.5 text-amber-700 shrink-0"
                            aria-label={fr ? 'Pas ouvert' : 'Not opened'}
                          />
                        )}
                        <span
                          data-testid={`player-pile-status-${pl.id}`}
                          data-in-foot={pl.inFoot ? 'true' : 'false'}
                          className={pl.inFoot ? 'text-red-600 font-black' : undefined}
                        >
                          {pl.inFoot ? labels.footLabel : labels.handLabel}
                        </span>
                      </span>
                    </div>
                    {pl.bonusEarned && (
                      <span className="font-mono-num text-[8px] font-extrabold text-amber-700 leading-none shrink-0">
                        +100
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
          </>
        )}
      </div>

      {/* Linked Bottom Section: Team Canastas & Melds Body */}
      <div
        className={`flex-1 min-h-0 flex flex-col ${
          compactMode || isHeaderCompact || density.useDenseInProgressGrid
            ? 'p-1.5 sm:p-2 gap-1'
            : 'p-2.5 gap-2'
        }`}
      >
        {/* Personal Opening Reminder when Partner has opened melds on table, but YOU haven't opened yet */}
        {isTeam1 && !humanHasOpened && melds.length > 0 && (
          <div className="shrink-0 rounded-lg bg-amber-100 border border-amber-600/60 px-2 py-1 text-[10px] font-extrabold text-amber-950 flex items-center gap-1.5">
            <Lock className="w-3 h-3 text-amber-800 shrink-0" />
            <span>
              {fr
                ? `${partnerPlayer?.name ?? 'Votre partenaire'} a ouvert — vous devez encore ouvrir avec ${teamThreshold}+ pts (1 Pur + 1 Impur).`
                : `${partnerPlayer?.name ?? 'Your partner'} opened — you still need ${teamThreshold}+ pts (1 Pure + 1 Impure) to open.`}
            </span>
          </div>
        )}

        {/* Independently Scrollable Melds Body with Pinned Bottom Fade + Overflow Pill */}
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            ref={meldScrollRef}
            onScroll={recomputeHiddenMelds}
            className="flex-1 min-h-0 overflow-y-auto pr-0.5 flex flex-col"
          >
          {melds.length === 0 ? (
            <div
              className={`flex-1 min-h-[48px] py-2 ${
                compactMode ? 'text-[11px]' : 'text-xs'
              } flex items-center justify-center font-semibold border border-dashed rounded-lg px-2 text-center transition-colors ${
                isBoardDropHovered
                  ? 'text-emerald-950 border-emerald-600 bg-emerald-100/90 font-extrabold'
                  : isTeam1
                    ? 'text-orange-950/80 border-orange-400/80 bg-white/45'
                    : 'text-purple-950/80 border-purple-400/80 bg-white/45'
              }`}
            >
              {isTeam1
                ? humanHasOpened
                  ? fr
                    ? 'Glissez vos cartes ici pour étaler.'
                    : 'Drag cards here or tap Meld.'
                  : fr
                    ? `Descendez avec ${teamThreshold}+ pts (min. 1 Pur + 1 Impur).`
                    : `Open with ${teamThreshold}+ pts (min. 1 Pure + 1 Impure).`
                : fr
                  ? 'Aucun étalement adverse.'
                  : 'Opponents have not melded yet.'}
            </div>
          ) : (
            <div className="space-y-1.5">
              {completedMelds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {completedMelds.map((meld: Meld) => {
                    const canTapMeld =
                      isTeam1 &&
                      isHumanTurn &&
                      game.turnPhase === 'PLAY' &&
                      selectedCards.length > 0;
                    const extendAllowed =
                      canTapMeld && humanHasOpened && canAddCardsToMeld(selectedCards, meld);
                    const isHintTarget = Boolean(
                      isTeam1 && activeHint?.targetMeldId === meld.id
                    );
                    const dragCompatible = Boolean(
                      isDraggingForMyBoard &&
                        humanHasOpened &&
                        draggedCards &&
                        canAddCardsToMeld(draggedCards, meld)
                    );
                    const dragHovered = Boolean(
                      isDraggingForMyBoard &&
                        activeDropTarget?.kind === 'meld' &&
                        activeDropTarget.meldId === meld.id
                    );

                    return (
                      <MeldGroup
                        key={meld.id}
                        meld={meld}
                        canExtend={extendAllowed}
                        hintHighlight={isHintTarget}
                        recentDelta={recentMeldDeltas?.[meld.id] ?? 0}
                        justCompletedCanasta={recentCanastaShimmers?.[meld.id]}
                        dropMeldId={isTeam1 ? meld.id : undefined}
                        dragDropCompatible={dragCompatible}
                        dragDropHovered={dragHovered}
                        onExtend={canTapMeld ? onExtendMeld : undefined}
                        lang={lang}
                        compact={compactMode}
                      />
                    );
                  })}
                </div>
              )}

              {completedMelds.length > 0 && inProgressMelds.length > 0 && (
                <div
                  data-testid="melds-section-divider"
                  role="separator"
                  className={`h-[1.5px] w-full rounded-full ${
                    isTeam1 ? 'bg-orange-900/20' : 'bg-purple-900/20'
                  }`}
                />
              )}

              {inProgressMelds.length > 0 && (
                <div
                  data-testid={`in-progress-melds-grid-${teamId}`}
                  className={
                    compactMode
                      ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-1'
                      : density.useDenseInProgressGrid
                        ? 'grid grid-cols-5 sm:grid-cols-6 md:grid-cols-8 gap-1'
                        : 'grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5'
                  }
                >
                  {inProgressMelds.map((meld: Meld) => {
                    const canTapMeld =
                      isTeam1 &&
                      isHumanTurn &&
                      game.turnPhase === 'PLAY' &&
                      selectedCards.length > 0;
                    const extendAllowed =
                      canTapMeld && humanHasOpened && canAddCardsToMeld(selectedCards, meld);
                    const isHintTarget = Boolean(
                      isTeam1 && activeHint?.targetMeldId === meld.id
                    );
                    const dragCompatible = Boolean(
                      isDraggingForMyBoard &&
                        humanHasOpened &&
                        draggedCards &&
                        canAddCardsToMeld(draggedCards, meld)
                    );
                    const dragHovered = Boolean(
                      isDraggingForMyBoard &&
                        activeDropTarget?.kind === 'meld' &&
                        activeDropTarget.meldId === meld.id
                    );

                    return (
                      <MeldGroup
                        key={meld.id}
                        meld={meld}
                        canExtend={extendAllowed}
                        hintHighlight={isHintTarget}
                        recentDelta={recentMeldDeltas?.[meld.id] ?? 0}
                        dropMeldId={isTeam1 ? meld.id : undefined}
                        dragDropCompatible={dragCompatible}
                        dragDropHovered={dragHovered}
                        onExtend={canTapMeld ? onExtendMeld : undefined}
                        lang={lang}
                        compact={density.useCompactMeldTiles}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          )}
          </div>

          {isBoardDropHovered && (
            <div
              data-testid="my-melds-drop-hint"
              className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 z-20 rounded-full bg-emerald-600/95 border border-emerald-200 px-3 py-0.5 text-center text-[10px] font-extrabold text-white shadow-lg whitespace-nowrap"
            >
              {fr
                ? `Déposer pour étaler (${draggedCards?.length ?? 1})`
                : `Drop here to Meld (${draggedCards?.length ?? 1})`}
            </div>
          )}

          {!isBoardDropHovered && hiddenBelowCount > 0 && (
            <>
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 bottom-0 h-8 z-10 bg-gradient-to-t ${
                  isTeam1
                    ? 'from-orange-200/95 via-orange-200/65 to-transparent'
                    : 'from-purple-200/95 via-purple-200/65 to-transparent'
                }`}
              />
              <button
                type="button"
                data-testid={`melds-overflow-pill-${teamId}`}
                onClick={handleScrollMoreMelds}
                aria-label={
                  fr
                    ? `Faire défiler pour voir ${hiddenBelowCount} étalement${hiddenBelowCount > 1 ? 's' : ''} de plus`
                    : `Scroll down to view ${hiddenBelowCount} more meld${hiddenBelowCount > 1 ? 's' : ''}`
                }
                className={`absolute bottom-1 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold font-mono-num shadow-sm active:scale-95 transition-all cursor-pointer whitespace-nowrap ${
                  isTeam1
                    ? 'bg-orange-800/95 hover:bg-orange-900 text-white border-orange-300/70'
                    : 'bg-purple-800/95 hover:bg-purple-900 text-white border-purple-300/70'
                }`}
              >
                <ChevronDown className="w-3 h-3 shrink-0" />
                <span>
                  +{hiddenBelowCount} {fr ? 'autres' : 'more'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
