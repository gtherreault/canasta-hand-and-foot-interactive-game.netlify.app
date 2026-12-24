import React, { useEffect, useState } from 'react';
import {
  Scissors,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Shuffle,
  Crown,
  RotateCw,
} from 'lucide-react';
import { Card, Language, Player, PlayerCutInfo } from '../types/canasta';
import { PlayerAvatar } from './PlayerAvatar';
import { PlayingCard } from './PlayingCard';
import { getPlayerNameColorClass, resolvePlayerGender } from '../data/players';
import {
  FirstPlayerCutAttemptResult,
  getMatchStarterOrder,
  resolveFirstPlayerCutAttempt,
} from '../engine/firstPlayerCut';

interface CutDeckModalProps {
  roundNumber: number;
  maxRounds: number;
  personalDeckCount: number;
  players?: Player[];
  botNames: string[];
  cutResults?: PlayerCutInfo[];
  roundStarterIndex?: number;
  onShuffleDeck: () => void;
  onPerformCut: (cutCount: number) => void;
  onStartRound: (winnerPlayerIndex?: number) => void;
  onFirstPlayerCutSound?: (kind: 'cut' | 'tie' | 'win') => void;
  lang: Language;
}

const SUIT_SYMBOL: Record<Card['suit'], string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  joker: '★',
};

function formatCutCardName(card: Card): string {
  if (card.rank === 'JOKER') return 'Joker ★';
  return `${card.rank}${SUIT_SYMBOL[card.suit]}`;
}

export const CutDeckModal: React.FC<CutDeckModalProps> = ({
  roundNumber,
  maxRounds,
  personalDeckCount,
  players,
  botNames,
  cutResults,
  roundStarterIndex = 0,
  onShuffleDeck,
  onPerformCut,
  onStartRound,
  onFirstPlayerCutSound,
  lang,
}) => {
  const fr = lang === 'fr';
  const [cutGuess, setCutGuess] = useState<number>(() => 15 + Math.floor(Math.random() * 14));
  const [shuffleCount, setShuffleCount] = useState(0);
  const [isReady, setIsReady] = useState(false);

  // Round 1 Cut-for-First-Player state (shown right after Cut 22 for the Foot)
  const [inFirstPlayerCut, setInFirstPlayerCut] = useState(false);
  const [activeContenders, setActiveContenders] = useState<number[]>([0, 1, 2, 3]);
  const [humanPileCutPos, setHumanPileCutPos] = useState<number>(20);
  const [latestCutAttempt, setLatestCutAttempt] = useState<FirstPlayerCutAttemptResult | null>(
    null
  );
  const [usedCardIdsByPlayer, setUsedCardIdsByPlayer] = useState<Record<number, string[]>>({});
  const [lastRevealedByPlayer, setLastRevealedByPlayer] = useState<Record<number, Card>>({});

  useEffect(() => {
    setShuffleCount(0);
    setIsReady(false);
    setCutGuess(15 + Math.floor(Math.random() * 14));
    setInFirstPlayerCut(false);
    setActiveContenders([0, 1, 2, 3]);
    setLatestCutAttempt(null);
    setUsedCardIdsByPlayer({});
    setLastRevealedByPlayer({});
  }, [roundNumber]);

  const humanDeckLen = Math.max(1, players?.[0]?.personalDeck?.length ?? personalDeckCount);

  useEffect(() => {
    if (inFirstPlayerCut) {
      setHumanPileCutPos(Math.max(1, Math.min(humanDeckLen, Math.floor(humanDeckLen / 2))));
    }
  }, [inFirstPlayerCut, humanDeckLen]);

  const deckRatioPercent = Math.round((cutGuess / Math.max(1, personalDeckCount)) * 100);
  const hasCut = Boolean(cutResults && cutResults.length === 4);
  const isRound1 = roundNumber === 1;

  const handleShuffleClick = () => {
    onShuffleDeck();
    setShuffleCount((c) => c + 1);
  };

  const handleEnterFirstPlayerCut = () => {
    setInFirstPlayerCut(true);
    setActiveContenders([0, 1, 2, 3]);
    setLatestCutAttempt(null);
    setUsedCardIdsByPlayer({});
    setLastRevealedByPlayer({});
    onFirstPlayerCutSound?.('cut');
  };

  const handlePerformFirstPlayerCut = () => {
    if (!players || players.length !== 4) return;
    const decks = players.map((p) => p.personalDeck);
    const attemptNumber = (latestCutAttempt?.attemptNumber ?? 0) + 1;
    const cutIdx = Math.max(0, Math.min(humanDeckLen - 1, humanPileCutPos - 1));

    const result = resolveFirstPlayerCutAttempt({
      personalDecks: decks,
      activeIndices: activeContenders,
      humanCutIndex: cutIdx,
      attemptNumber,
      usedCardIdsByPlayer,
    });

    const nextUsed: Record<number, string[]> = { ...usedCardIdsByPlayer };
    const nextRevealed: Record<number, Card> = { ...lastRevealedByPlayer };
    for (const d of result.draws) {
      nextUsed[d.playerIndex] = [...(nextUsed[d.playerIndex] ?? []), d.card.id];
      nextRevealed[d.playerIndex] = d.card;
    }

    setUsedCardIdsByPlayer(nextUsed);
    setLastRevealedByPlayer(nextRevealed);
    setLatestCutAttempt(result);

    if (result.status === 'tie') {
      setActiveContenders(result.tiedIndices);
      // Shift human cut slider slightly so a repeat tap feels like a fresh spot in the pile
      if (result.tiedIndices.includes(0)) {
        setHumanPileCutPos((prev) => ((prev + 7) % humanDeckLen) + 1);
      }
      onFirstPlayerCutSound?.('tie');
    } else {
      setActiveContenders([]);
      onFirstPlayerCutSound?.('win');
    }
  };

  const seatLabel = (idx: number): string => {
    if (idx === 0) return fr ? 'Vous' : 'You';
    if (idx === 1) return fr ? 'À gauche' : 'Left';
    if (idx === 2) return fr ? 'Partenaire' : 'Partner';
    return fr ? 'À droite' : 'Right';
  };

  const hasWinner = latestCutAttempt?.status === 'winner' && latestCutAttempt.winnerIndex !== null;
  const isTie = latestCutAttempt?.status === 'tie';
  const humanInContention = activeContenders.includes(0);

  const winnerIndex = hasWinner ? latestCutAttempt!.winnerIndex! : null;
  const winnerPlayer = winnerIndex !== null && players ? players[winnerIndex] : null;
  const winnerDraw =
    winnerIndex !== null
      ? latestCutAttempt?.draws.find((d) => d.playerIndex === winnerIndex) ?? null
      : null;

  const starterOrder =
    winnerIndex !== null ? getMatchStarterOrder(winnerIndex, maxRounds) : [];

  const roundStarterPlayer = players?.[roundStarterIndex];
  const prevRoundStarterPlayer = players?.[(roundStarterIndex + 3) % 4];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm pt-[calc(env(safe-area-inset-top)+0.75rem)] px-0 pb-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        inFirstPlayerCut
          ? fr
            ? 'Couper pour le premier joueur'
            : 'Cut for First Player'
          : fr
            ? 'Préparation de la manche'
            : 'Round Deck Setup'
      }
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-slate-700/80 p-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] sm:pb-5 text-slate-100 shadow-2xl space-y-4 max-h-full sm:max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-amber-400">
              {inFirstPlayerCut
                ? isTie
                  ? fr
                    ? `Manche ${roundNumber} / ${maxRounds} · Bris d’égalité #${(latestCutAttempt?.attemptNumber ?? 1) + 1}`
                    : `Round ${roundNumber} / ${maxRounds} · Tie-Breaker #${(latestCutAttempt?.attemptNumber ?? 1) + 1}`
                  : fr
                    ? `Manche ${roundNumber} / ${maxRounds} · Premier joueur`
                    : `Round ${roundNumber} / ${maxRounds} · First Player`
                : roundNumber >= 5
                  ? fr
                    ? `Manche ${roundNumber} / ${maxRounds} · Manche décisive (< 10 000 pts)`
                    : `Round ${roundNumber} / ${maxRounds} · Deciding Round (< 10,000 pts)`
                  : fr
                    ? `Manche ${roundNumber} / ${maxRounds}`
                    : `Round ${roundNumber} / ${maxRounds}`}
            </p>
            <h2 className="font-display text-2xl font-bold text-white mt-0.5">
              {inFirstPlayerCut
                ? fr
                  ? 'Couper pour commencer'
                  : 'Cut for First Player'
                : !hasCut && !isReady
                  ? fr
                    ? 'Brasser votre paquet'
                    : 'Shuffle Your Deck'
                  : fr
                    ? 'Couper 22 cartes'
                    : 'Cut 22 Cards'}
            </h2>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            {inFirstPlayerCut ? (
              <Crown className="w-5 h-5" />
            ) : !hasCut && !isReady ? (
              <Shuffle className="w-5 h-5" />
            ) : (
              <Scissors className="w-5 h-5" />
            )}
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
          {inFirstPlayerCut
            ? fr
              ? 'Chaque joueur coupe une carte dans son paquet : la plus haute commence la partie. Les manches suivantes tournent vers le joueur à gauche. En cas d’égalité exacte, seuls les joueurs à égalité recoupent.'
              : 'Each player cuts a card from their own pile — highest card starts the game. Next rounds rotate to the player on the left. If players tie on the exact same card, only those tied players cut again.'
            : !hasCut && !isReady
              ? fr
                ? 'Les 5 paquets sont séparés en 4 paquets personnels équilibrés (sans cartes identiques collées). Brassez votre propre paquet autant de fois que vous le voulez avant de confirmer.'
                : 'All 5 decks are split into 4 balanced personal decks (spaced so draws avoid identical cards back-to-back). Shuffle your personal deck as many times as you like, then confirm when ready.'
              : fr
                ? 'Coupez exactement 22 cartes (+100 pts) : la pile gauche va à votre gauche (Main), la droite devient votre Pied, et vous gardez le reste comme votre propre pioche.'
                : 'Cut exactly 22 cards for +100 bonus: left 11 goes left (Hand), right 11 becomes your Foot, and you keep the rest as your draw pile.'}
        </p>

        {!hasCut && !isReady ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-950/75 border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span>{fr ? 'Votre paquet personnel' : 'Your Personal Deck'}</span>
                <span className="font-mono-num text-emerald-300">
                  {personalDeckCount} {fr ? 'cartes' : 'cards'}
                  {shuffleCount > 0 && (
                    <span className="text-amber-300 ml-2">
                      ({fr ? 'Brassé' : 'Shuffled'} ×{shuffleCount})
                    </span>
                  )}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px]">
                {botNames.map((botName) => {
                  const botPlayer = players?.find((p) => p.name === botName);
                  return (
                    <div
                      key={botName}
                      className="rounded-xl bg-slate-900/90 border border-white/10 px-2 py-1.5 flex items-center justify-between gap-1.5"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <PlayerAvatar player={botPlayer} name={botName} size="xs" />
                        <span
                          className={`truncate font-bold ${getPlayerNameColorClass(
                            resolvePlayerGender(botPlayer ?? botName),
                            false
                          )}`}
                        >
                          {botName}
                        </span>
                      </div>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleShuffleClick}
                className="w-full min-h-[50px] rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.98] border border-slate-600 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Shuffle className="w-4 h-4 text-sky-300" />
                {fr ? 'Brasser mon paquet' : 'Shuffle My Deck'}
              </button>

              <button
                type="button"
                onClick={() => setIsReady(true)}
                className="w-full min-h-[50px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
              >
                <CheckCircle2 className="w-4 h-4" />
                {fr ? 'Prêt à jouer' : 'Confirm Ready'}
              </button>
            </div>
          </div>
        ) : !hasCut ? (
          <div className="space-y-4">
            {/* Visual personal deck proportional cut indicator */}
            <div className="rounded-2xl bg-slate-950/75 border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span>{fr ? 'Votre paquet personnel' : 'Your Personal Deck'}</span>
                <span className="font-mono-num text-emerald-300">
                  {personalDeckCount} {fr ? 'cartes' : 'cards'}
                </span>
              </div>

              <div className="relative h-12 rounded-xl bg-slate-800 border border-slate-700 overflow-hidden flex">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-amber-400 transition-all duration-75 flex items-center justify-center"
                  style={{ width: `${deckRatioPercent}%` }}
                >
                  <span className="text-[11px] font-extrabold text-slate-950 px-1 truncate">
                    {fr ? 'Coupe' : 'Cut'}
                  </span>
                </div>
                <div className="flex-1 h-full bg-slate-800/90 flex items-center justify-end pr-3 text-[11px] text-slate-400 font-medium">
                  {fr ? 'Reste → Votre pioche' : 'Rest → Your Draw Pile'}
                </div>
              </div>

              <div className="space-y-1.5">
                <input
                  type="range"
                  min={10}
                  max={34}
                  value={cutGuess}
                  onChange={(e) => setCutGuess(Number(e.target.value))}
                  aria-label={fr ? 'Choisir où couper le paquet' : 'Choose where to cut the deck'}
                  className="w-full h-3 accent-amber-400 cursor-pointer"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{fr ? 'Moins de cartes' : 'Fewer cards'}</span>
                  <span className="text-amber-300 font-semibold">
                    {fr ? 'Visez ~1/3 du paquet (22)' : 'Aim for ~1/3 of the deck (22)'}
                  </span>
                  <span>{fr ? 'Plus de cartes' : 'More cards'}</span>
                </div>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={handleShuffleClick}
                className="min-h-[50px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.98] border border-slate-600 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all shrink-0"
              >
                <Shuffle className="w-4 h-4 text-sky-300" />
                {fr ? 'Brasser' : 'Shuffle'}
              </button>
              <button
                type="button"
                onClick={() => onPerformCut(cutGuess)}
                className="flex-1 min-h-[50px] rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-extrabold text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
              >
                <Scissors className="w-5 h-5" />
                {fr ? 'Couper le paquet' : 'Cut Deck'}
              </button>
            </div>
          </div>
        ) : !inFirstPlayerCut ? (
          <div className="space-y-4">
            <div className="space-y-2">
              {cutResults!.map((res) => {
                const diff = res.cutCount - 22;
                const matchedPlayer = players?.find((p) => p.id === res.playerId);
                const nameColor = getPlayerNameColorClass(
                  resolvePlayerGender(matchedPlayer ?? res.playerName),
                  res.playerId === 'p_you'
                );
                return (
                  <div
                    key={res.playerId}
                    className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2.5 ${
                      res.bonusEarned
                        ? 'bg-amber-500/15 border-amber-400/60'
                        : 'bg-slate-800/70 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar
                        player={matchedPlayer}
                        name={res.playerName}
                        teamId={res.teamId}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-sm font-bold truncate ${nameColor}`}>
                            {res.playerName}
                          </span>
                          {res.bonusEarned && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-300 shrink-0">
                              <Sparkles className="w-3.5 h-3.5" />
                              +100!
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {diff === 0
                            ? fr
                              ? 'Exactement 22 ! Deux piles de 11 parfaites.'
                              : 'Exact 22! Two perfect piles of 11.'
                            : diff < 0
                              ? fr
                                ? `Manquait ${Math.abs(diff)} — complété depuis le paquet.`
                                : `${Math.abs(diff)} short — pulled from personal deck.`
                              : fr
                                ? `${diff} en trop — remis sur le paquet.`
                                : `${diff} extra — returned to personal deck.`}
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono-num shrink-0">
                      <span
                        className={`text-base font-extrabold ${
                          res.bonusEarned ? 'text-amber-300' : 'text-white'
                        }`}
                      >
                        {res.cutCount}
                      </span>
                      <div className="text-[10px] text-slate-400">11 + 11</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/40 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {fr
                  ? 'Pile gauche (11) → joueur à gauche (Main) · Pile droite (11) → votre Pied.'
                  : 'Left pile (11) → player on left (Hand) · Right pile (11) → your Foot.'}
              </span>
            </div>

            {!isRound1 && roundStarterPlayer && (
              <div className="rounded-xl bg-slate-800/80 border border-amber-400/35 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <RotateCw className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="text-slate-300 truncate">
                    {fr ? 'Commence cette manche (à gauche' : 'Starts this round (left of'}{' '}
                    {prevRoundStarterPlayer ? prevRoundStarterPlayer.name : ''}):
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <PlayerAvatar
                    player={roundStarterPlayer}
                    name={roundStarterPlayer.name}
                    teamId={roundStarterPlayer.teamId}
                    size="xs"
                  />
                  <span
                    className={`font-extrabold ${getPlayerNameColorClass(
                      resolvePlayerGender(roundStarterPlayer),
                      roundStarterPlayer.id === 'p_you'
                    )}`}
                  >
                    {roundStarterPlayer.name}
                  </span>
                </div>
              </div>
            )}

            {isRound1 ? (
              <button
                type="button"
                onClick={handleEnterFirstPlayerCut}
                className="w-full min-h-[50px] rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-extrabold text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
              >
                <Crown className="w-5 h-5" />
                {fr ? 'Couper pour le premier joueur' : 'Cut for First Player'}
                <ArrowRight className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStartRound()}
                className="w-full min-h-[50px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-extrabold text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
              >
                {fr ? 'Commencer la manche' : 'Start Round'}
                <ArrowRight className="w-5 h-5" />
              </button>
            )}
          </div>
        ) : (
          /* STEP 3 (Round 1 only): Cut for First Player */
          <div className="space-y-4">
            {/* Quiet rank order guide */}
            <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <span>{fr ? 'Ordre des cartes :' : 'Card strength:'}</span>
              <span className="font-mono-num text-slate-300 font-semibold">
                Joker &gt; 2 &gt; A &gt; K–J &gt; 10–8 &gt; 7–3
              </span>
            </div>

            {/* 2x2 Player Table Cut Cards */}
            <div className="grid grid-cols-2 gap-2.5" data-testid="first-player-cut-grid">
              {(players ?? []).map((pl, idx) => {
                const currentDraw = latestCutAttempt?.draws.find((d) => d.playerIndex === idx);
                const fallbackCard = lastRevealedByPlayer[idx];
                const shownCard = currentDraw?.card ?? fallbackCard ?? null;
                const isWinnerTile = winnerIndex === idx;
                const isTiedTile = isTie && activeContenders.includes(idx);
                const isEliminated =
                  Boolean(latestCutAttempt) && !isWinnerTile && !activeContenders.includes(idx);

                const nameColor = getPlayerNameColorClass(
                  resolvePlayerGender(pl),
                  pl.id === 'p_you'
                );

                return (
                  <div
                    key={pl.id}
                    data-player-cut-seat={idx}
                    className={`rounded-xl p-3 border flex items-center justify-between gap-2 transition-all ${
                      isWinnerTile
                        ? 'bg-emerald-950/75 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.22)]'
                        : isTiedTile
                          ? 'bg-amber-950/50 border-amber-400/80'
                          : isEliminated
                            ? 'bg-slate-950/60 border-white/5 opacity-55'
                            : 'bg-slate-800/75 border-white/10'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <PlayerAvatar
                          player={pl}
                          name={pl.name}
                          teamId={pl.teamId}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className={`text-xs sm:text-sm font-bold truncate ${nameColor}`}>
                            {pl.name}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {seatLabel(idx)} · {pl.personalDeck.length}
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] font-bold">
                        {isWinnerTile ? (
                          <span className="text-emerald-300">
                            {fr ? 'Commence !' : 'Starts First!'}
                          </span>
                        ) : isTiedTile ? (
                          <span className="text-amber-300">
                            {fr ? 'Égalité · Recouper' : 'Tied · Cut again'}
                          </span>
                        ) : isEliminated ? (
                          <span className="text-slate-400">{fr ? 'Éliminé' : 'Out'}</span>
                        ) : (
                          <span className="text-slate-400">
                            {fr ? 'Prêt à couper' : 'Ready to cut'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {shownCard ? (
                        <div
                          className={
                            isWinnerTile
                              ? 'rounded-xl ring-2 ring-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.4)]'
                              : isTiedTile
                                ? 'rounded-xl ring-2 ring-amber-400/75'
                                : ''
                          }
                        >
                          <PlayingCard card={shownCard} size="md" dimmed={isEliminated} />
                        </div>
                      ) : (
                        <div
                          aria-label={fr ? 'Pile face cachée' : 'Face-down deck pile'}
                          className="w-12 h-[68px] rounded-xl bg-gradient-to-br from-emerald-900 via-emerald-950 to-slate-950 border-2 border-amber-400/45 shadow-md flex flex-col items-center justify-center gap-1"
                        >
                          <div className="w-7 h-10 rounded-md border border-amber-300/30 flex items-center justify-center text-amber-300/80 text-sm font-serif">
                            ♠
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Tie-Breaker Explanation Banner */}
            {isTie && latestCutAttempt && players && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-400/50 px-3.5 py-2.5 text-xs text-amber-100 leading-relaxed">
                <span className="font-extrabold text-amber-300">
                  {fr
                    ? `Égalité sur ${latestCutAttempt.highestRank} ! `
                    : `Tie on ${latestCutAttempt.highestRank}! `}
                </span>
                {activeContenders.map((i) => players[i]?.name).join(' & ')}{' '}
                {fr
                  ? 'ont coupé la même carte — ils recoupent pour départager.'
                  : 'cut the exact same card — only they cut again.'}
              </div>
            )}

            {/* Winner Summary + 4-Round Rotation Preview */}
            {hasWinner && winnerPlayer && winnerDraw && players ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-emerald-950/70 border border-emerald-400/60 px-4 py-3 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-200">
                    <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>
                      {fr
                        ? `${winnerPlayer.name} gagne avec ${formatCutCardName(winnerDraw.card)} et commence la manche 1 !`
                        : `${winnerPlayer.name} wins with ${formatCutCardName(winnerDraw.card)} and starts Round 1!`}
                    </span>
                  </div>
                  <div className="text-[11px] text-emerald-100/80 leading-relaxed">
                    <span className="font-semibold text-emerald-300">
                      {fr ? 'Ordre des manches (vers la gauche) : ' : 'Round order (to the left): '}
                    </span>
                    {starterOrder
                      .map((seatIdx, rIdx) => `R${rIdx + 1}: ${players[seatIdx]?.name ?? ''}`)
                      .join(' → ')}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onStartRound(winnerIndex ?? 0)}
                  className="w-full min-h-[50px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-extrabold text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
                >
                  {fr ? 'Commencer la manche 1' : 'Start Round 1'}
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            ) : (
              /* Interactive Cut Control */
              <div className="space-y-3">
                {humanInContention && (
                  <div className="rounded-xl bg-slate-950/80 border border-white/10 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                      <span>{fr ? 'Choisir où couper votre pile' : 'Choose where to cut your pile'}</span>
                      <span className="font-mono-num text-amber-300">
                        {fr ? 'Carte' : 'Card'} #{humanPileCutPos} / {humanDeckLen}
                      </span>
                    </div>

                    <div className="relative h-9 rounded-lg bg-slate-800 border border-slate-700 overflow-hidden flex">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-600/80 to-amber-400/90 transition-all duration-75"
                        style={{
                          width: `${Math.max(6, Math.round((humanPileCutPos / humanDeckLen) * 100))}%`,
                        }}
                      />
                      <div className="flex-1 h-full bg-slate-800/90" />
                    </div>

                    <input
                      type="range"
                      min={1}
                      max={humanDeckLen}
                      value={humanPileCutPos}
                      onChange={(e) => setHumanPileCutPos(Number(e.target.value))}
                      aria-label={
                        fr
                          ? 'Position de coupe dans votre pile'
                          : 'Cut position in your personal pile'
                      }
                      className="w-full h-3 accent-amber-400 cursor-pointer"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={handlePerformFirstPlayerCut}
                  className="w-full min-h-[50px] rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-extrabold text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
                >
                  <Scissors className="w-5 h-5" />
                  {isTie
                    ? humanInContention
                      ? fr
                        ? 'Recouper ma pile (Bris d’égalité)'
                        : 'Cut Again (Tie-Breaker)'
                      : fr
                        ? 'Lancer le bris d’égalité'
                        : 'Run Tie-Breaker Cut'
                    : fr
                      ? 'Couper ma pile'
                      : 'Cut My Pile'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
