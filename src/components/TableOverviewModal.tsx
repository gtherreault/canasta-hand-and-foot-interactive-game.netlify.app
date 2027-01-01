import React, { useRef, useState } from 'react';
import { Check, EyeOff, Layers, Lock, Sparkles } from 'lucide-react';
import { Card, GameState, HandSortOrder, Language, Meld, Player, Suit } from '../types/canasta';
import {
  getActivePile,
  getOpeningThreshold,
  hasPlayerOpened,
  isImpureCanasta,
  isPureCanasta,
  isWildCard,
  sortCards,
  sortMeldsAscending,
} from '../engine/canastaRules';
import { PlayingCard } from './PlayingCard';
import { PlayerAvatar } from './PlayerAvatar';
import { COPY } from '../i18n/translations';
import {
  getPlayerNameColorOnLightClass,
  getPlayerNameColorClass,
  resolvePlayerGender,
} from '../data/players';
import { getSeatPerspective } from '../data/multiplayer';
import { resolveTeamDisplayName } from '../data/savedTeams';

interface TableOverviewModalProps {
  game: GameState;
  justDrawnIds: string[];
  selectedIds: string[];
  sortMode: HandSortOrder;
  lang: Language;
  localSeatIndex?: 0 | 1 | 2 | 3;
  onClose: () => void;
}

const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  joker: '🃏',
};

const CardBacksFan: React.FC<{ count: number; maxVisible?: number; isTeam1: boolean }> = ({
  count,
  maxVisible = 11,
  isTeam1,
}) => {
  const visible = Math.min(count, maxVisible);
  if (visible === 0) {
    return <span className="text-[10px] text-slate-500 italic">0</span>;
  }

  return (
    <div className="flex items-center">
      {Array.from({ length: visible }).map((_, idx) => (
        <div
          key={idx}
          className={`w-4 h-6 rounded-[3px] border shadow-sm ${
            idx > 0 ? '-ml-2.5' : ''
          } ${
            isTeam1
              ? 'bg-gradient-to-br from-orange-800 to-slate-900 border-orange-300/70'
              : 'bg-gradient-to-br from-purple-900 to-slate-900 border-purple-300/70'
          }`}
        />
      ))}
      {count > visible && (
        <span className="ml-1.5 text-[10px] font-mono-num font-bold text-slate-700">
          +{count - visible}
        </span>
      )}
    </div>
  );
};

const TableMeldCardsStack: React.FC<{ meld: Meld }> = ({ meld }) => {
  const pure = isPureCanasta(meld);
  const impure = isImpureCanasta(meld);
  const hasWild = meld.cards.some(isWildCard);
  const complete = pure || impure;
  const twosCount = meld.cards.filter((c) => c.rank === '2').length;
  const jokersCount = meld.cards.filter((c) => c.rank === 'JOKER').length;
  const wildLabel = [
    twosCount > 0 ? `2x${twosCount}` : '',
    jokersCount > 0 ? `Jx${jokersCount}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={`rounded-lg border p-1.5 space-y-1 ${
        pure
          ? 'bg-yellow-300 border-yellow-700/65 text-slate-950'
          : impure
            ? 'bg-emerald-400 border-emerald-800/65 text-slate-950'
            : hasWild
              ? 'bg-slate-900/90 border-emerald-400/65 text-emerald-100'
              : 'bg-slate-900/90 border-yellow-300/70 text-yellow-100'
      }`}
    >
      <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono-num">
        <span className={`font-extrabold truncate ${complete ? 'text-slate-950' : 'text-white'}`}>
          {meld.rank}s {wildLabel ? `(${wildLabel})` : ''}
        </span>
        <span
          className={`font-bold shrink-0 ${
            complete ? 'text-slate-900' : hasWild ? 'text-emerald-200' : 'text-yellow-200'
          }`}
        >
          {pure
            ? 'PURE 500'
            : impure
              ? 'IMPURE 300'
              : hasWild
                ? `IMP ${meld.cards.length}/7`
                : `PURE ${meld.cards.length}/7`}
        </span>
      </div>

      {/* Actual cards fanned visibly so everyone sees what cards are on the table */}
      <div className="flex items-center flex-wrap gap-y-1">
        {meld.cards.map((c: Card, i: number) => {
          const isRed = c.suit === 'hearts' || c.suit === 'diamonds';
          const wild = isWildCard(c);
          return (
            <div
              key={c.id}
              className={`w-6 h-8 rounded-[4px] border flex flex-col items-center justify-center leading-none text-[9px] font-bold font-mono-num shadow-sm ${
                i > 0 ? '-ml-2' : ''
              } ${
                wild
                  ? 'bg-amber-100 border-amber-400 text-amber-900'
                  : isRed
                    ? 'bg-[#FCFBF7] border-slate-300 text-red-600'
                    : 'bg-[#FCFBF7] border-slate-300 text-slate-900'
              }`}
            >
              <span>{c.rank === 'JOKER' ? 'J' : c.rank}</span>
              <span className="text-[8px]">
                {c.rank === 'JOKER' ? '🃏' : SUIT_SYMBOL[c.suit]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface TeamPlayerRowProps {
  player: Player;
  roleLabel: string;
  isCurrent: boolean;
  isOpened: boolean;
  isTeam1: boolean;
  fr: boolean;
  handLabel: string;
  footLabel: string;
  faceUpCards?: Card[];
  justDrawnSet?: Set<string>;
  selectedSet?: Set<string>;
}

const TeamPlayerRow: React.FC<TeamPlayerRowProps> = ({
  player,
  roleLabel,
  isCurrent,
  isOpened,
  isTeam1,
  fr,
  handLabel,
  footLabel,
  faceUpCards,
  justDrawnSet,
  selectedSet,
}) => {
  const activeCount = getActivePile(player).length;
  const footWaiting = !player.inFoot ? player.foot.length : 0;
  const nameColor = getPlayerNameColorOnLightClass(resolvePlayerGender(player), isCurrent);

  const rowTone = isCurrent
    ? 'bg-emerald-50/95 border-emerald-600 ring-1 ring-emerald-500 shadow-sm'
    : isOpened
      ? isTeam1
        ? 'bg-orange-300/75 border-orange-500/80'
        : 'bg-purple-300/75 border-purple-500/80'
      : isTeam1
        ? 'bg-white/75 border-orange-300/90'
        : 'bg-white/75 border-purple-300/90';

  const counterClass = isOpened
    ? isTeam1
      ? 'px-1.5 py-0.5 rounded bg-orange-700 text-white font-extrabold'
      : 'px-1.5 py-0.5 rounded bg-purple-700 text-white font-extrabold'
    : 'font-extrabold text-slate-900';

  return (
    <div
      data-table-player-id={player.id}
      className={`rounded-xl border p-2.5 space-y-2 transition-all ${rowTone}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <PlayerAvatar player={player} size="sm" active={isCurrent} />
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span className={`font-extrabold truncate ${nameColor}`}>{player.name}</span>
              <span className="text-[10px] font-bold text-slate-600 shrink-0">{roleLabel}</span>
              {isCurrent && (
                <span className="text-[9px] font-extrabold uppercase tracking-wide text-emerald-800 shrink-0">
                  {fr ? 'TOUR' : 'TURN'}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono-num text-slate-700 mt-0.5">
              <span>
                {fr ? 'Pioche' : 'Deck'}:{' '}
                <strong className="text-slate-950">{player.personalDeck.length}</strong>
              </span>
              <span className="inline-flex items-center gap-0.5 font-bold">
                {isOpened ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-700 shrink-0" />
                    <span className="text-emerald-800">{fr ? 'Ouvert' : 'Opened'}</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-2.5 h-2.5 text-amber-800 shrink-0" />
                    <span className="text-amber-900">{fr ? 'Non ouvert' : 'Not opened'}</span>
                  </>
                )}
              </span>
              {footWaiting > 0 ? (
                <span className="text-amber-800 font-bold">
                  {footLabel}: {footWaiting}
                </span>
              ) : (
                <span className="text-emerald-800 font-bold">
                  {fr ? 'Sur son Pied' : 'In Foot'}
                </span>
              )}
              {player.bonusEarned && (
                <span className="text-amber-700 font-extrabold">+100</span>
              )}
            </div>
          </div>
        </div>

        <span className={`font-mono-num text-[11px] shrink-0 ${counterClass}`}>
          {player.inFoot ? footLabel : handLabel}: {activeCount}
        </span>
      </div>

      {/* Cards Row: Face-Up Hand for Human Player, Card-Backs Fan for Bots */}
      {faceUpCards ? (
        <div className="space-y-1">
          {justDrawnSet && justDrawnSet.size > 0 && (
            <div className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800">
              <Sparkles className="w-3 h-3" />
              {justDrawnSet.size} {fr ? 'pigées' : 'just drawn'}
            </div>
          )}
          <div className="flex items-end overflow-x-auto no-scrollbar pt-3 pb-0.5 px-0.5">
            {faceUpCards.map((c, idx) => (
              <PlayingCard
                key={c.id}
                card={c}
                size="sm"
                overlap={idx > 0}
                selected={selectedSet?.has(c.id)}
                justDrawn={justDrawnSet?.has(c.id)}
              />
            ))}
          </div>
        </div>
      ) : (
        <CardBacksFan count={activeCount} isTeam1={isTeam1} />
      )}
    </div>
  );
};

export const TableOverviewModal: React.FC<TableOverviewModalProps> = ({
  game,
  justDrawnIds,
  selectedIds,
  sortMode,
  lang,
  localSeatIndex = 0,
  onClose,
}) => {
  const t = COPY[lang];
  const fr = lang === 'fr';
  const [viewTab, setViewTab] = useState<'both' | 'team1' | 'team2'>('both');
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const opposingMeldsLabel = lang === 'en' ? 'Opposing Melds' : t.oppMelds;
  const handleSelectTab = (next: 'both' | 'team1' | 'team2') => {
    setViewTab(next);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };
  const perspective = getSeatPerspective(localSeatIndex);
  const myTeamId = perspective.myTeamId;
  const oppTeamId = perspective.oppTeamId;
  const you = game.players[perspective.mySeatIndex];
  const west = game.players[perspective.leftOppSeatIndex];
  const north = game.players[perspective.partnerSeatIndex];
  const east = game.players[perspective.rightOppSeatIndex];
  const topDiscard = game.discardPile[game.discardPile.length - 1];
  const currentPlayer = game.players[game.currentPlayerIndex];
  const currentId = currentPlayer?.id;
  const currentPlayerLabel = currentPlayer?.name ?? '—';
  const lastDiscardName = game.lastDiscardedBy ?? '—';
  const lastDiscardPlayer = game.players.find((pl) => pl.name === game.lastDiscardedBy);
  const lastDiscardColor = lastDiscardPlayer
    ? getPlayerNameColorClass(
        resolvePlayerGender(lastDiscardPlayer),
        lastDiscardPlayer.id === currentId
      )
    : 'text-amber-200';
  const justDrawnSet = new Set(justDrawnIds);
  const selectedSet = new Set(selectedIds);
  const youCards = sortCards(getActivePile(you), sortMode);
  const sortedTeam1Melds = sortMeldsAscending(game.teamMelds[myTeamId]);
  const sortedTeam2Melds = sortMeldsAscending(game.teamMelds[oppTeamId]);

  const team1PureCount = sortedTeam1Melds.filter(isPureCanasta).length;
  const team1ImpureCount = sortedTeam1Melds.filter(isImpureCanasta).length;
  const team2PureCount = sortedTeam2Melds.filter(isPureCanasta).length;
  const team2ImpureCount = sortedTeam2Melds.filter(isImpureCanasta).length;

  const team1Threshold = getOpeningThreshold(game.teamScores[myTeamId]);
  const team2Threshold = getOpeningThreshold(game.teamScores[oppTeamId]);
  const youOpened = hasPlayerOpened(game, you);
  const northOpened = hasPlayerOpened(game, north);
  const westOpened = hasPlayerOpened(game, west);
  const eastOpened = hasPlayerOpened(game, east);
  const team1OpenedCount = (youOpened ? 1 : 0) + (northOpened ? 1 : 0);
  const team2OpenedCount = (westOpened ? 1 : 0) + (eastOpened ? 1 : 0);

  const team1Title = resolveTeamDisplayName(game.teamNames?.[myTeamId], you, north);
  const team2Title = resolveTeamDisplayName(game.teamNames?.[oppTeamId], west, east);

  const team1Active = currentId === you.id || currentId === north.id;
  const team2Active = currentId === west.id || currentId === east.id;

  return (
    <div
      className="fixed inset-0 z-50 felt-table flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={fr ? 'Vue complète de la table' : 'Full Table View'}
    >
      {/* Top Toggle Header */}
      <header className="shrink-0 bg-slate-950/90 backdrop-blur-md border-b border-white/15 px-3 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
              {fr ? 'Vue complète de la table' : 'Full Table View'}
            </h2>
            <p className="text-[11px] font-mono-num text-amber-300 font-bold">
              {fr ? `Manche ${game.roundNumber}/4` : `Round ${game.roundNumber}/4`}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-lg cursor-pointer shrink-0"
          >
            <EyeOff className="w-4 h-4" />
            {fr ? 'Fermer vue table' : 'Hide Table View'}
          </button>
        </div>
      </header>

      {/* Pinned Team View Switcher: Both | Our Melds | Opposing Melds */}
      <div className="shrink-0 bg-slate-950/80 border-b border-white/10 px-3 py-1.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <div
            role="group"
            aria-label={fr ? 'Filtrer les équipes affichées' : 'Filter displayed teams'}
            data-testid="table-view-switcher"
            className="flex items-center gap-1 p-0.5 bg-slate-900/95 rounded-xl border border-white/15 w-full sm:w-auto"
          >
            <button
              type="button"
              aria-pressed={viewTab === 'both'}
              onClick={() => handleSelectTab('both')}
              className={`flex-1 sm:flex-initial min-h-[36px] sm:min-h-[34px] px-2.5 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                viewTab === 'both'
                  ? 'bg-emerald-400 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.bothMelds}
            </button>
            <button
              type="button"
              aria-pressed={viewTab === 'team1'}
              onClick={() => handleSelectTab('team1')}
              className={`flex-1 sm:flex-initial min-h-[36px] sm:min-h-[34px] px-2.5 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                viewTab === 'team1'
                  ? 'bg-orange-300 text-slate-950 shadow-sm'
                  : 'text-orange-200/85 hover:text-orange-100'
              }`}
            >
              {t.yourMelds} ({sortedTeam1Melds.length})
            </button>
            <button
              type="button"
              aria-pressed={viewTab === 'team2'}
              onClick={() => handleSelectTab('team2')}
              className={`flex-1 sm:flex-initial min-h-[36px] sm:min-h-[34px] px-2.5 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                viewTab === 'team2'
                  ? 'bg-purple-300 text-slate-950 shadow-sm'
                  : 'text-purple-200/85 hover:text-purple-100'
              }`}
            >
              {opposingMeldsLabel} ({sortedTeam2Melds.length})
            </button>
          </div>
        </div>
      </div>

      {/* Unified Table Felt Surface: Shared Center Piles Strip + Linked Team Box(es) */}
      <div ref={scrollContainerRef} className="flex-1 min-h-0 overflow-y-auto px-3 py-3">
        <div className="max-w-6xl mx-auto space-y-3">
          {/* Compact Shared Table Info: Personal Decks Total, Top Discard, Active Turn */}
          <div className="rounded-2xl bg-slate-950/70 border border-white/15 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-12 rounded-lg bg-gradient-to-br from-sky-800 to-slate-900 border-2 border-slate-200/80 flex items-center justify-center shadow shrink-0">
                <Layers className="w-4 h-4 text-sky-200" />
              </div>
              <div className="text-xs font-mono-num leading-tight">
                <div className="text-slate-400 font-sans font-bold">
                  {fr ? 'Paquets personnels' : 'Personal Decks'}
                </div>
                <div className="text-emerald-300 font-extrabold">
                  {game.players.reduce((s, p) => s + p.personalDeck.length, 0)}{' '}
                  {fr ? 'cartes' : 'cards'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {topDiscard ? (
                <PlayingCard card={topDiscard} size="sm" />
              ) : (
                <div className="w-10 h-14 rounded-lg border border-dashed border-slate-600 flex items-center justify-center text-xs text-slate-500">
                  0
                </div>
              )}
              <div className="text-xs font-mono-num leading-tight">
                <div className="text-slate-400 font-sans font-bold">{t.discard}</div>
                <div className="text-amber-300 font-extrabold">
                  {game.discardPile.length} {t.cardsWord}
                </div>
                <div className="text-[10px] font-sans text-slate-300">
                  {t.lastDiscardedBy}{' '}
                  <strong className={lastDiscardColor}>{lastDiscardName}</strong>
                </div>
                {game.pileBlocked && (
                  <div className="text-[10px] font-bold text-rose-400">{t.blocked}</div>
                )}
              </div>
            </div>

            <div className="text-xs leading-tight text-right">
              <div className="text-[10px] text-slate-400 font-semibold">{t.nowPlaying}</div>
              <div className="text-sm font-extrabold text-emerald-400">{currentPlayerLabel}</div>
            </div>
          </div>

          {/* Unified Team Columns: Both (Side-by-Side) or Single-Team Focus without scrolling */}
          <div
            className={`grid gap-3 items-stretch ${
              viewTab === 'both' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {/* LEFT UNIFIED BOX: TEAM 1 (Human + Partner Bot + Team 1 Canastas & Melds) */}
            {(viewTab === 'both' || viewTab === 'team1') && (
            <section
              data-testid="table-team-box-team1"
              className={`rounded-2xl border-2 flex flex-col overflow-hidden ${
                sortedTeam1Melds.length > 0
                  ? 'bg-orange-200/95 border-orange-500 shadow-md'
                  : 'bg-orange-100/95 border-orange-300 shadow-sm'
              } ${team1Active ? 'ring-2 ring-emerald-400/80' : ''}`}
            >
              {/* Team 1 Header */}
              <div className="px-3 py-2.5 bg-orange-200/70 border-b border-orange-400/60 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-orange-950 truncate">{team1Title}</h3>
                  <div className="flex flex-wrap items-baseline gap-1.5 font-mono-num mt-0.5">
                    <span
                      data-testid="table-team-score-team1"
                      className="text-xs sm:text-sm font-black text-slate-950"
                    >
                      {game.teamScores[myTeamId].toLocaleString()} pts
                    </span>
                    <span className="text-[11px] font-bold text-orange-900">
                      ·{' '}
                      {team1OpenedCount > 0
                        ? fr
                          ? `Ouvert (${team1OpenedCount}/2)${team1OpenedCount === 2 ? ' ✓' : ''}`
                          : `Opened (${team1OpenedCount}/2)${team1OpenedCount === 2 ? ' ✓' : ''}`
                        : `${t.threshold}: ${team1Threshold}`}
                    </span>
                  </div>
                </div>
                <span className="font-mono-num text-[11px] font-extrabold px-2 py-1 rounded-lg bg-orange-700 text-white shadow-xs shrink-0">
                  P:{team1PureCount}/3 · I:{team1ImpureCount}/3
                </span>
              </div>

              {/* Team 1 Players (You + Partner Bot) */}
              <div className="p-2.5 space-y-2 border-b border-orange-400/50">
                <TeamPlayerRow
                  player={you}
                  roleLabel={fr ? '(Vous)' : '(You)'}
                  isCurrent={currentId === you.id}
                  isOpened={youOpened}
                  isTeam1
                  fr={fr}
                  handLabel={t.handLabel}
                  footLabel={t.footLabel}
                  faceUpCards={youCards}
                  justDrawnSet={justDrawnSet}
                  selectedSet={selectedSet}
                />
                <TeamPlayerRow
                  player={north}
                  roleLabel={fr ? '(Partenaire)' : '(Partner)'}
                  isCurrent={currentId === north.id}
                  isOpened={northOpened}
                  isTeam1
                  fr={fr}
                  handLabel={t.handLabel}
                  footLabel={t.footLabel}
                />
              </div>

              {/* Team 1 Canastas & Melds (Directly Linked Inside Team 1 Box) */}
              <div className="p-2.5 space-y-2 flex-1" data-testid="table-team-melds-team1">
                <div className="flex items-center justify-between text-[11px] font-extrabold text-orange-950">
                  <span>
                    {fr ? 'Canastas et jeux' : 'Canastas & Melds'} ({sortedTeam1Melds.length})
                  </span>
                </div>
                {sortedTeam1Melds.length === 0 ? (
                  <div className="text-xs font-semibold text-orange-950/75 py-5 text-center border border-dashed border-orange-400/80 bg-white/45 rounded-xl">
                    {fr ? 'Aucun jeu sur la table' : 'No melds on table yet'}
                  </div>
                ) : (
                  <div
                    className={`grid gap-2 ${
                      viewTab === 'team1'
                        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                        : 'grid-cols-1 sm:grid-cols-2'
                    }`}
                  >
                    {sortedTeam1Melds.map((m) => (
                      <TableMeldCardsStack key={m.id} meld={m} />
                    ))}
                  </div>
                )}
              </div>
            </section>
            )}

            {/* RIGHT UNIFIED BOX: TEAM 2 (2 Opponent Bots + Team 2 Canastas & Melds) */}
            {(viewTab === 'both' || viewTab === 'team2') && (
            <section
              data-testid="table-team-box-team2"
              className={`rounded-2xl border-2 flex flex-col overflow-hidden ${
                sortedTeam2Melds.length > 0
                  ? 'bg-purple-200/95 border-purple-500 shadow-md'
                  : 'bg-purple-100/95 border-purple-300 shadow-sm'
              } ${team2Active ? 'ring-2 ring-emerald-400/80' : ''}`}
            >
              {/* Team 2 Header */}
              <div className="px-3 py-2.5 bg-purple-200/70 border-b border-purple-400/60 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-purple-950 truncate">{team2Title}</h3>
                  <div className="flex flex-wrap items-baseline gap-1.5 font-mono-num mt-0.5">
                    <span
                      data-testid="table-team-score-team2"
                      className="text-xs sm:text-sm font-black text-slate-950"
                    >
                      {game.teamScores[oppTeamId].toLocaleString()} pts
                    </span>
                    <span className="text-[11px] font-bold text-purple-900">
                      ·{' '}
                      {team2OpenedCount > 0
                        ? fr
                          ? `Ouvert (${team2OpenedCount}/2)${team2OpenedCount === 2 ? ' ✓' : ''}`
                          : `Opened (${team2OpenedCount}/2)${team2OpenedCount === 2 ? ' ✓' : ''}`
                        : `${t.threshold}: ${team2Threshold}`}
                    </span>
                  </div>
                </div>
                <span className="font-mono-num text-[11px] font-extrabold px-2 py-1 rounded-lg bg-purple-700 text-white shadow-xs shrink-0">
                  P:{team2PureCount}/3 · I:{team2ImpureCount}/3
                </span>
              </div>

              {/* Team 2 Players (Opponents) */}
              <div className="p-2.5 space-y-2 border-b border-purple-400/50">
                <TeamPlayerRow
                  player={west}
                  roleLabel={west.isHuman ? (fr ? '(Humain)' : '(Human)') : '(Bot 1)'}
                  isCurrent={currentId === west.id}
                  isOpened={westOpened}
                  isTeam1={false}
                  fr={fr}
                  handLabel={t.handLabel}
                  footLabel={t.footLabel}
                />
                <TeamPlayerRow
                  player={east}
                  roleLabel={east.isHuman ? (fr ? '(Humain)' : '(Human)') : '(Bot 2)'}
                  isCurrent={currentId === east.id}
                  isOpened={eastOpened}
                  isTeam1={false}
                  fr={fr}
                  handLabel={t.handLabel}
                  footLabel={t.footLabel}
                />
              </div>

              {/* Team 2 Canastas & Melds (Directly Linked Inside Team 2 Box) */}
              <div className="p-2.5 space-y-2 flex-1" data-testid="table-team-melds-team2">
                <div className="flex items-center justify-between text-[11px] font-extrabold text-purple-950">
                  <span>
                    {fr ? 'Canastas et jeux' : 'Canastas & Melds'} ({sortedTeam2Melds.length})
                  </span>
                </div>
                {sortedTeam2Melds.length === 0 ? (
                  <div className="text-xs font-semibold text-purple-950/75 py-5 text-center border border-dashed border-purple-400/80 bg-white/45 rounded-xl">
                    {fr ? 'Aucun jeu sur la table' : 'No melds on table yet'}
                  </div>
                ) : (
                  <div
                    className={`grid gap-2 ${
                      viewTab === 'team2'
                        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                        : 'grid-cols-1 sm:grid-cols-2'
                    }`}
                  >
                    {sortedTeam2Melds.map((m) => (
                      <TableMeldCardsStack key={m.id} meld={m} />
                    ))}
                  </div>
                )}
              </div>
            </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
