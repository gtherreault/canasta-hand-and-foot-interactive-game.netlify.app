import React, { useEffect, useRef, useState } from 'react';
import {
  Scissors,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Shuffle,
  Crown,
  RotateCw,
  Clock,
} from 'lucide-react';
import {
  Card,
  Language,
  MultiplayerFirstPlayerCutState,
  Player,
  PlayerCutInfo,
} from '../types/canasta';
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
  localSeatIndex?: 0 | 1 | 2 | 3;
  isMultiplayer?: boolean;
  isPassAndPlay?: boolean;
  mpCut22Submissions?: Record<string, number>;
  mpFirstPlayerCut?: MultiplayerFirstPlayerCutState | null;
  onSubmitMpFirstPlayerCut?: (cutIndex: number) => void;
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
  localSeatIndex = 0,
  isMultiplayer = false,
  isPassAndPlay = false,
  mpCut22Submissions,
  mpFirstPlayerCut,
  onSubmitMpFirstPlayerCut,
}) => {
  const fr = lang === 'fr';
  const mySeat = localSeatIndex;
  const [cutGuess, setCutGuess] = useState<number>(() => 15 + Math.floor(Math.random() * 14));
  const [shuffleCount, setShuffleCount] = useState(0);
  const [isReady, setIsReady] = useState(false);

  // Round 1 Cut-for-First-Player local state (used directly in solo; only `inFirstPlayerCut` + slider used in multiplayer)
  const [inFirstPlayerCut, setInFirstPlayerCut] = useState(false);
  const [activeContenders, setActiveContenders] = useState<number[]>([0, 1, 2, 3]);
  const [humanPileCutPos, setHumanPileCutPos] = useState<number>(20);
  const [latestCutAttempt, setLatestCutAttempt] = useState<FirstPlayerCutAttemptResult | null>(
    null
  );
  const [usedCardIdsByPlayer, setUsedCardIdsByPlayer] = useState<Record<number, string[]>>({});
  const [lastRevealedByPlayer, setLastRevealedByPlayer] = useState<Record<number, Card>>({});
  const lastSoundAttemptRef = useRef<number>(0);

  useEffect(() => {
    setShuffleCount(0);
    setIsReady(false);
    setCutGuess(15 + Math.floor(Math.random() * 14));
    setInFirstPlayerCut(false);
    setActiveContenders([0, 1, 2, 3]);
    setLatestCutAttempt(null);
    setUsedCardIdsByPlayer({});
    setLastRevealedByPlayer({});
    lastSoundAttemptRef.current = 0;
  }, [roundNumber]);

  const humanDeckLen = Math.max(1, players?.[mySeat]?.personalDeck?.length ?? personalDeckCount);

  useEffect(() => {
    if (!isPassAndPlay) return;
    setShuffleCount(0);
    setIsReady(false);
    setCutGuess(15 + Math.floor(Math.random() * 14));
  }, [isPassAndPlay, mySeat]);

  useEffect(() => {
    if (inFirstPlayerCut) {
      setHumanPileCutPos(Math.max(1, Math.min(humanDeckLen, Math.floor(humanDeckLen / 2))));
    }
  }, [inFirstPlayerCut, humanDeckLen, mySeat]);

  // Play win/tie audio on all phones in multiplayer when a synced first-player cut attempt resolves
  useEffect(() => {
    if (!isMultiplayer || !mpFirstPlayerCut?.latestAttempt) return;
    const attemptNum = mpFirstPlayerCut.latestAttempt.attemptNumber;
    if (attemptNum <= lastSoundAttemptRef.current) return;
    lastSoundAttemptRef.current = attemptNum;
    if (mpFirstPlayerCut.latestAttempt.status === 'tie') {
      if (mpFirstPlayerCut.activeContenders.includes(mySeat)) {
        setHumanPileCutPos((prev) => ((prev + 7) % humanDeckLen) + 1);
      }
      onFirstPlayerCutSound?.('tie');
    } else if (mpFirstPlayerCut.latestAttempt.status === 'winner') {
      onFirstPlayerCutSound?.('win');
    }
  }, [isMultiplayer, mpFirstPlayerCut, mySeat, humanDeckLen, onFirstPlayerCutSound]);

  const deckRatioPercent = Math.round((cutGuess / Math.max(1, personalDeckCount)) * 100);
  const hasCut = Boolean(cutResults && cutResults.length === 4);
  const isRound1 = roundNumber === 1;

  // Multiplayer Cut-22 tracking
  const myCut22Submitted = isMultiplayer && typeof mpCut22Submissions?.[String(mySeat)] === 'number';
  const waitingCut22Players = isMultiplayer
    ? (players ?? []).filter(
        (p, idx) => p.isHuman && typeof mpCut22Submissions?.[String(idx)] !== 'number'
      )
    : [];

  // Unified First-Player Cut view state (synced in multiplayer, local in solo)
  const effectiveActiveContenders = isMultiplayer
    ? (mpFirstPlayerCut?.activeContenders ?? [0, 1, 2, 3])
    : activeContenders;
  const effectiveLatestAttempt: FirstPlayerCutAttemptResult | null = isMultiplayer
    ? (mpFirstPlayerCut?.latestAttempt ?? null)
    : latestCutAttempt;
  const effectiveSubmissions: Record<string, number> = isMultiplayer
    ? (mpFirstPlayerCut?.submissions ?? {})
    : {};
  const effectiveLastRevealed: Record<number, Card> = isMultiplayer
    ? Object.fromEntries(
        Object.entries(mpFirstPlayerCut?.lastRevealedByPlayer ?? {}).map(([k, v]) => [Number(k), v])
      )
    : lastRevealedByPlayer;

  const myFirstCutSubmitted =
    isMultiplayer && typeof effectiveSubmissions[String(mySeat)] === 'number';
  const waitingFirstCutPlayers = isMultiplayer
    ? effectiveActiveContenders
        .map((idx) => ({ idx, player: players?.[idx] }))
        .filter(
          (entry): entry is { idx: number; player: Player } =>
            Boolean(entry.player && entry.player.isHuman) &&
            typeof effectiveSubmissions[String(entry.idx)] !== 'number'
        )
    : [];
  const otherFriendsStartedFirstCut =
    isMultiplayer &&
    Boolean(
      mpFirstPlayerCut &&
        (Object.keys(mpFirstPlayerCut.submissions ?? {}).length > 0 ||
          mpFirstPlayerCut.latestAttempt !== null)
    );

  const handleShuffleClick = () => {
    onShuffleDeck();
    setShuffleCount((c) => c + 1);
  };

  const handleEnterFirstPlayerCut = () => {
    setInFirstPlayerCut(true);
    if (!isMultiplayer) {
      setActiveContenders([0, 1, 2, 3]);
      setLatestCutAttempt(null);
      setUsedCardIdsByPlayer({});
      setLastRevealedByPlayer({});
    }
    onFirstPlayerCutSound?.('cut');
  };

  const handlePerformFirstPlayerCut = () => {
    if (!players || players.length !== 4) return;
    const cutIdx = Math.max(0, Math.min(humanDeckLen - 1, humanPileCutPos - 1));

    if (isMultiplayer && onSubmitMpFirstPlayerCut) {
      onFirstPlayerCutSound?.('cut');
      onSubmitMpFirstPlayerCut(cutIdx);
      return;
    }

    const decks = players.map((p) => p.personalDeck);
    const attemptNumber = (latestCutAttempt?.attemptNumber ?? 0) + 1;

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
      if (result.tiedIndices.includes(mySeat)) {
        setHumanPileCutPos((prev) => ((prev + 7) % humanDeckLen) + 1);
      }
      onFirstPlayerCutSound?.('tie');
    } else {
      setActiveContenders([]);
      onFirstPlayerCutSound?.('win');
    }
  };

  const seatLabel = (idx: number): string => {
    const rel = (idx - mySeat + 4) % 4;
    if (rel === 0) return fr ? 'Vous' : 'You';
    if (rel === 1) return fr ? 'À gauche' : 'Left';
    if (rel === 2) return fr ? 'Partenaire' : 'Partner';
    return fr ? 'À droite' : 'Right';
  };

  const hasWinner =
    effectiveLatestAttempt?.status === 'winner' && effectiveLatestAttempt.winnerIndex !== null;
  const isTie = effectiveLatestAttempt?.status === 'tie';
  const humanInContention = effectiveActiveContenders.includes(mySeat);
  const noHumanInContention =
    isMultiplayer &&
    effectiveActiveContenders.length > 0 &&
    effectiveActiveContenders.every((idx) => !players?.[idx]?.isHuman);

  const winnerIndex = hasWinner ? effectiveLatestAttempt!.winnerIndex! : null;
  const winnerPlayer = winnerIndex !== null && players ? players[winnerIndex] : null;
  const winnerDraw =
    winnerIndex !== null
      ? effectiveLatestAttempt?.draws.find((d) => d.playerIndex === winnerIndex) ?? null
      : null;

  const starterOrder =
    winnerIndex !== null ? getMatchStarterOrder(winnerIndex, maxRounds) : [];

  const roundStarterPlayer = players?.[roundStarterIndex];
  const prevRoundStarterPlayer = players?.[(roundStarterIndex + 3) % 4];

  // Rotate display seats starting from local player so "You" is always first
  const orderedSeatIndices = [
    mySeat,
    (mySeat + 1) % 4,
    (mySeat + 2) % 4,
    (mySeat + 3) % 4,
  ];
  const orderedCutResults = cutResults
    ? orderedSeatIndices
        .map((seatIdx) => {
          const seatPlayer = players?.[seatIdx];
          return seatPlayer ? cutResults.find((r) => r.playerId === seatPlayer.id) : cutResults[seatIdx];
        })
        .filter((r): r is PlayerCutInfo => Boolean(r))
    : [];

  const renderFooter = () => {
    if (!hasCut && myCut22Submitted) {
      return null;
    }

    if (!hasCut && !isReady) {
      return (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleShuffleClick}
            className="w-full min-h-[46px] sm:min-h-[50px] rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.98] border border-slate-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-all"
          >
            <Shuffle className="w-4 h-4 text-sky-300 shrink-0" />
            <span className="truncate">{fr ? 'Brasser' : 'Shuffle Deck'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsReady(true)}
            className="w-full min-h-[46px] sm:min-h-[50px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-lg cursor-pointer transition-all"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{fr ? 'Prêt à jouer' : 'Confirm Ready'}</span>
          </button>
        </div>
      );
    }

    if (!hasCut) {
      return (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleShuffleClick}
            className="min-h-[46px] sm:min-h-[50px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.98] border border-slate-600 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all shrink-0"
          >
            <Shuffle className="w-4 h-4 text-sky-300" />
            {fr ? 'Brasser' : 'Shuffle'}
          </button>
          <button
            type="button"
            onClick={() => onPerformCut(cutGuess)}
            className="flex-1 min-h-[46px] sm:min-h-[50px] rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
          >
            <Scissors className="w-5 h-5 shrink-0" />
            {fr ? 'Couper le paquet' : 'Cut Deck'}
          </button>
        </div>
      );
    }

    if (!inFirstPlayerCut) {
      if (isRound1) {
        return (
          <div className="space-y-1.5">
            {otherFriendsStartedFirstCut && (
              <p className="text-center text-[11px] font-semibold text-amber-300">
                {fr
                  ? 'Vos amis coupent déjà pour le premier joueur — rejoignez-les !'
                  : 'Friends are already cutting for first player — jump in!'}
              </p>
            )}
            <button
              type="button"
              onClick={handleEnterFirstPlayerCut}
              className="w-full min-h-[46px] sm:min-h-[50px] rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
            >
              <Crown className="w-5 h-5 shrink-0" />
              {fr ? 'Couper pour le premier joueur' : 'Cut for First Player'}
              <ArrowRight className="w-5 h-5 shrink-0" />
            </button>
          </div>
        );
      }

      return (
        <button
          type="button"
          onClick={() => onStartRound()}
          className="w-full min-h-[46px] sm:min-h-[50px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
        >
          {fr ? 'Commencer la manche' : 'Start Round'}
          <ArrowRight className="w-5 h-5 shrink-0" />
        </button>
      );
    }

    if (hasWinner && winnerPlayer && winnerDraw && players) {
      return (
        <button
          type="button"
          onClick={() => onStartRound(winnerIndex ?? 0)}
          className="w-full min-h-[46px] sm:min-h-[50px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
        >
          {fr ? 'Commencer la manche 1' : 'Start Round 1'}
          <ArrowRight className="w-5 h-5 shrink-0" />
        </button>
      );
    }

    if (isMultiplayer && myFirstCutSubmitted) {
      return null;
    }

    if (isMultiplayer && !humanInContention && !noHumanInContention) {
      return null;
    }

    return (
      <button
        type="button"
        data-testid="first-player-cut-action-btn"
        onClick={handlePerformFirstPlayerCut}
        className="w-full min-h-[46px] sm:min-h-[50px] rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
      >
        <Scissors className="w-5 h-5 shrink-0" />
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
    );
  };

  const footerContent = renderFooter();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm pt-[calc(env(safe-area-inset-top)+0.5rem)] px-0 pb-0 sm:p-4"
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
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-slate-700/80 text-slate-100 shadow-2xl flex flex-col max-h-full sm:max-h-[92dvh] overflow-hidden">
        {/* Pinned Compact Header */}
        <div className="shrink-0 px-4 pt-3.5 pb-2 sm:px-5 sm:pt-4 sm:pb-2.5 flex items-start justify-between gap-3 border-b border-white/10 bg-slate-900">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-bold text-amber-400">
              {inFirstPlayerCut
                ? isTie
                  ? fr
                    ? `Manche ${roundNumber} / ${maxRounds} · Bris d’égalité #${(effectiveLatestAttempt?.attemptNumber ?? 1) + 1}`
                    : `Round ${roundNumber} / ${maxRounds} · Tie-Breaker #${(effectiveLatestAttempt?.attemptNumber ?? 1) + 1}`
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
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight mt-0.5">
              {inFirstPlayerCut
                ? fr
                  ? 'Couper pour commencer'
                  : 'Cut for First Player'
                : !hasCut && !isReady && !myCut22Submitted
                  ? fr
                    ? 'Brasser votre paquet'
                    : 'Shuffle Your Deck'
                  : fr
                    ? 'Couper 22 cartes'
                    : 'Cut 22 Cards'}
            </h2>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            {inFirstPlayerCut ? (
              <Crown className="w-4 h-4 sm:w-5 sm:h-5" />
            ) : !hasCut && !isReady && !myCut22Submitted ? (
              <Shuffle className="w-4 h-4 sm:w-5 sm:h-5" />
            ) : (
              <Scissors className="w-4 h-4 sm:w-5 sm:h-5" />
            )}
          </div>
        </div>

        {/* Scrollable Middle Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-2.5 sm:px-5 sm:py-3.5 space-y-2.5 sm:space-y-3.5">
          {isPassAndPlay &&
            players?.[mySeat] &&
            ((!hasCut && !myCut22Submitted) ||
              (inFirstPlayerCut && !hasWinner && humanInContention)) && (
              <div className="rounded-xl bg-amber-400/15 border border-amber-400/50 px-3 py-2 flex items-center gap-2.5">
                <PlayerAvatar player={players[mySeat]} size="xs" active />
                <div className="min-w-0 flex-1 text-left">
                  <div className="text-[10.5px] font-bold text-amber-200/90">
                    {fr ? 'Passer & Jouer · À couper maintenant' : 'Pass & Play · Cutting Now'}
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                    {fr
                      ? `C’est au tour de ${players[mySeat].name}`
                      : `${players[mySeat].name}'s turn to cut`}
                  </div>
                </div>
              </div>
            )}

          <p className="text-[11.5px] sm:text-xs text-slate-300 leading-snug">
            {inFirstPlayerCut
              ? fr
                ? 'Chaque joueur coupe une carte : la plus haute commence. En cas d’égalité exacte, seuls les joueurs à égalité recoupent.'
                : 'Each player cuts a card — highest card starts Round 1. If players tie on the exact same card, only tied players cut again.'
              : !hasCut && !isReady && !myCut22Submitted
                ? fr
                  ? 'Les 5 paquets sont séparés en 4 paquets personnels équilibrés. Brassez votre paquet autant de fois que vous le voulez avant de confirmer.'
                  : 'All 5 decks are split into 4 balanced personal decks. Shuffle your personal deck as many times as you like, then confirm when ready.'
                : fr
                  ? 'Coupez exactement 22 cartes (+100 pts) : 11 vont à votre gauche (Main), 11 deviennent votre Pied, et le reste est votre pioche.'
                  : 'Cut exactly 22 cards for +100 bonus: left 11 goes left (Hand), right 11 becomes your Foot, and you keep the rest as your draw pile.'}
          </p>

          {!hasCut && myCut22Submitted ? (
            /* Multiplayer waiting view after this player submitted their Cut-22 */
            <div className="rounded-2xl bg-emerald-950/60 border border-emerald-400/45 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-200">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <span>
                  {fr
                    ? 'Votre coupe de 22 cartes est enregistrée !'
                    : 'Your 22-card cut is locked in!'}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                {waitingCut22Players.length > 0
                  ? fr
                    ? `En attente de la coupe de : ${waitingCut22Players.map((p) => p.name).join(', ')}...`
                    : `Waiting for ${waitingCut22Players.map((p) => p.name).join(', ')} to cut their deck...`
                  : fr
                    ? 'Finalisation de la distribution...'
                    : 'Finalizing the deal...'}
              </p>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {orderedSeatIndices.map((seatIdx) => {
                  const pl = players?.[seatIdx];
                  if (!pl) return null;
                  const done =
                    !pl.isHuman || typeof mpCut22Submissions?.[String(seatIdx)] === 'number';
                  return (
                    <div
                      key={pl.id}
                      className={`rounded-xl px-2.5 py-2 border flex items-center justify-between gap-2 text-xs ${
                        done
                          ? 'bg-emerald-950/50 border-emerald-500/40'
                          : 'bg-slate-900/90 border-amber-400/35'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <PlayerAvatar player={pl} name={pl.name} teamId={pl.teamId} size="xs" />
                        <span
                          className={`truncate font-bold ${getPlayerNameColorClass(
                            resolvePlayerGender(pl),
                            seatIdx === mySeat
                          )}`}
                        >
                          {pl.name}
                        </span>
                      </div>
                      {done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-300 animate-pulse shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : !hasCut && !isReady ? (
            <div className="rounded-2xl bg-slate-950/75 border border-white/10 p-3.5 space-y-2.5">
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
                {botNames.map((otherName) => {
                  const otherIdx = players?.findIndex((p) => p.name === otherName) ?? -1;
                  const otherPlayer = otherIdx >= 0 ? players?.[otherIdx] : undefined;
                  const otherDone =
                    !isMultiplayer ||
                    !otherPlayer?.isHuman ||
                    typeof mpCut22Submissions?.[String(otherIdx)] === 'number';
                  return (
                    <div
                      key={otherName}
                      className="rounded-xl bg-slate-900/90 border border-white/10 px-2 py-1.5 flex items-center justify-between gap-1.5"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <PlayerAvatar player={otherPlayer} name={otherName} size="xs" />
                        <span
                          className={`truncate font-bold ${getPlayerNameColorClass(
                            resolvePlayerGender(otherPlayer ?? otherName),
                            false
                          )}`}
                        >
                          {otherName}
                        </span>
                      </div>
                      {otherDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : !hasCut ? (
            /* Visual personal deck proportional cut indicator */
            <div className="rounded-2xl bg-slate-950/75 border border-white/10 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span>{fr ? 'Votre paquet personnel' : 'Your Personal Deck'}</span>
                <span className="font-mono-num text-emerald-300">
                  {personalDeckCount} {fr ? 'cartes' : 'cards'}
                </span>
              </div>

              <div className="relative h-10 rounded-xl bg-slate-800 border border-slate-700 overflow-hidden flex">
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

              <div className="space-y-1">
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
          ) : !inFirstPlayerCut ? (
            <div className="space-y-2.5">
              <div className="space-y-1.5">
                {orderedCutResults.map((res) => {
                  const diff = res.cutCount - 22;
                  const matchedIdx = players?.findIndex((p) => p.id === res.playerId) ?? -1;
                  const matchedPlayer = matchedIdx >= 0 ? players?.[matchedIdx] : undefined;
                  const isSelf = matchedIdx === mySeat;
                  const nameColor = getPlayerNameColorClass(
                    resolvePlayerGender(matchedPlayer ?? res.playerName),
                    isSelf
                  );
                  return (
                    <div
                      key={res.playerId}
                      className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${
                        res.bonusEarned
                          ? 'bg-amber-500/15 border-amber-400/60'
                          : 'bg-slate-800/70 border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar
                          player={matchedPlayer}
                          name={res.playerName}
                          teamId={res.teamId}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-xs sm:text-sm font-bold truncate ${nameColor}`}>
                              {res.playerName}
                            </span>
                            {res.bonusEarned && (
                              <span className="inline-flex items-center gap-0.5 text-[10.5px] font-extrabold text-amber-300 shrink-0">
                                <Sparkles className="w-3 h-3" />
                                +100!
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-slate-400 leading-tight">
                            {diff === 0
                              ? fr
                                ? 'Exactement 22 ! Deux piles de 11 parfaites.'
                                : 'Exact 22! Two perfect piles of 11.'
                              : diff < 0
                                ? fr
                                  ? `Manquait ${Math.abs(diff)} — complété du paquet.`
                                  : `${Math.abs(diff)} short — pulled from personal deck.`
                                : fr
                                  ? `${diff} en trop — remis sur le paquet.`
                                  : `${diff} extra — returned to personal deck.`}
                          </div>
                        </div>
                      </div>

                      <div className="text-right font-mono-num shrink-0">
                        <span
                          className={`text-sm sm:text-base font-extrabold ${
                            res.bonusEarned ? 'text-amber-300' : 'text-white'
                          }`}
                        >
                          {res.cutCount}
                        </span>
                        <div className="text-[9.5px] text-slate-400">11 + 11</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/40 px-3 py-2 flex items-center gap-2 text-[11px] text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  {fr
                    ? 'Pile gauche (11) → joueur à gauche (Main) · Pile droite (11) → votre Pied.'
                    : 'Left pile (11) → player on left (Hand) · Right pile (11) → your Foot.'}
                </span>
              </div>

              {!isRound1 && roundStarterPlayer && (
                <div className="rounded-xl bg-slate-800/80 border border-amber-400/35 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <RotateCw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="text-slate-300 truncate">
                      {fr ? 'Commence (à gauche' : 'Starts (left of'}{' '}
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
                        roundStarterIndex === mySeat
                      )}`}
                    >
                      {roundStarterPlayer.name}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* STEP 3 (Round 1 only): Cut for First Player */
            <div className="space-y-2.5">
              {/* Quiet rank order guide */}
              <div className="text-[10.5px] sm:text-[11px] text-slate-400 flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
                <span>{fr ? 'Ordre :' : 'Strength:'}</span>
                <span className="font-mono-num text-slate-300 font-semibold">
                  Joker &gt; 2 &gt; A &gt; K–J &gt; 10–8 &gt; 7–3
                </span>
              </div>

              {/* 2x2 Player Table Cut Cards */}
              <div className="grid grid-cols-2 gap-2" data-testid="first-player-cut-grid">
                {orderedSeatIndices.map((idx) => {
                  const pl = players?.[idx];
                  if (!pl) return null;
                  const currentDraw = effectiveLatestAttempt?.draws.find(
                    (d) => d.playerIndex === idx
                  );
                  const fallbackCard = effectiveLastRevealed[idx];
                  const shownCard = currentDraw?.card ?? fallbackCard ?? null;
                  const isWinnerTile = winnerIndex === idx;
                  const isTiedTile = isTie && effectiveActiveContenders.includes(idx);
                  const isEliminated =
                    Boolean(effectiveLatestAttempt) &&
                    !isWinnerTile &&
                    !effectiveActiveContenders.includes(idx);
                  const seatSubmittedNow =
                    isMultiplayer &&
                    !hasWinner &&
                    effectiveActiveContenders.includes(idx) &&
                    (!pl.isHuman || typeof effectiveSubmissions[String(idx)] === 'number');
                  const seatWaitingNow =
                    isMultiplayer &&
                    !hasWinner &&
                    effectiveActiveContenders.includes(idx) &&
                    pl.isHuman &&
                    typeof effectiveSubmissions[String(idx)] !== 'number';

                  const nameColor = getPlayerNameColorClass(
                    resolvePlayerGender(pl),
                    idx === mySeat
                  );

                  return (
                    <div
                      key={pl.id}
                      data-player-cut-seat={idx}
                      className={`rounded-xl p-2 sm:p-2.5 border flex items-center justify-between gap-1.5 transition-all ${
                        isWinnerTile
                          ? 'bg-emerald-950/75 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.22)]'
                          : isTiedTile
                            ? 'bg-amber-950/50 border-amber-400/80'
                            : isEliminated
                              ? 'bg-slate-950/60 border-white/5 opacity-55'
                              : seatSubmittedNow
                                ? 'bg-emerald-950/35 border-emerald-500/45'
                                : 'bg-slate-800/75 border-white/10'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <PlayerAvatar
                            player={pl}
                            name={pl.name}
                            teamId={pl.teamId}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <div className={`text-xs font-bold truncate ${nameColor}`}>
                              {pl.name}
                            </div>
                            <div className="text-[9.5px] text-slate-400 leading-tight">
                              {seatLabel(idx)} · {pl.personalDeck.length}
                            </div>
                          </div>
                        </div>

                        <div className="text-[10.5px] font-bold leading-tight">
                          {isWinnerTile ? (
                            <span className="text-emerald-300">
                              {fr ? 'Commence !' : 'Starts First!'}
                            </span>
                          ) : seatSubmittedNow ? (
                            <span className="text-emerald-300">
                              {fr ? 'Coupe prête ✓' : 'Cut ready ✓'}
                            </span>
                          ) : seatWaitingNow ? (
                            <span className="text-amber-300">
                              {isTiedTile
                                ? fr
                                  ? 'Égalité · Recoupe...'
                                  : 'Tied · Cutting...'
                                : fr
                                  ? 'À couper...'
                                  : 'Waiting to cut...'}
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
                            <PlayingCard card={shownCard} size="sm" dimmed={isEliminated} />
                          </div>
                        ) : (
                          <div
                            aria-label={fr ? 'Pile face cachée' : 'Face-down deck pile'}
                            className="w-10 h-14 rounded-lg bg-gradient-to-br from-emerald-900 via-emerald-950 to-slate-950 border-2 border-amber-400/45 shadow-md flex flex-col items-center justify-center"
                          >
                            <div className="w-6 h-9 rounded border border-amber-300/30 flex items-center justify-center text-amber-300/80 text-xs font-serif">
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
              {isTie && effectiveLatestAttempt && players && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-400/50 px-3 py-2 text-[11.5px] text-amber-100 leading-snug">
                  <span className="font-extrabold text-amber-300">
                    {fr
                      ? `Égalité sur ${effectiveLatestAttempt.highestRank} ! `
                      : `Tie on ${effectiveLatestAttempt.highestRank}! `}
                  </span>
                  {effectiveActiveContenders.map((i) => players[i]?.name).join(' & ')}{' '}
                  {fr
                    ? 'ont coupé la même carte — ils recoupent pour départager.'
                    : 'cut the exact same card — only they cut again.'}
                </div>
              )}

              {/* Winner Summary + 4-Round Rotation Preview */}
              {hasWinner && winnerPlayer && winnerDraw && players ? (
                <div className="rounded-xl bg-emerald-950/70 border border-emerald-400/60 px-3.5 py-2.5 space-y-1">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-emerald-200">
                    <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>
                      {fr
                        ? `${winnerPlayer.name} gagne avec ${formatCutCardName(winnerDraw.card)} et commence la manche 1 !`
                        : `${winnerPlayer.name} wins with ${formatCutCardName(winnerDraw.card)} and starts Round 1!`}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-emerald-100/80 leading-snug">
                    <span className="font-semibold text-emerald-300">
                      {fr ? 'Ordre des manches (vers la gauche) : ' : 'Round order (to the left): '}
                    </span>
                    {starterOrder
                      .map((seatIdx, rIdx) => `R${rIdx + 1}: ${players[seatIdx]?.name ?? ''}`)
                      .join(' → ')}
                  </div>
                </div>
              ) : isMultiplayer && myFirstCutSubmitted ? (
                <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/45 px-3.5 py-3 text-center space-y-1">
                  <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>{fr ? 'Votre carte est choisie !' : 'Your cut is locked in!'}</span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    {waitingFirstCutPlayers.length > 0
                      ? fr
                        ? `En attente de ${waitingFirstCutPlayers.map((e) => e.player.name).join(' & ')}...`
                        : `Waiting for ${waitingFirstCutPlayers.map((e) => e.player.name).join(' & ')} to cut...`
                      : fr
                        ? 'Révélation des cartes...'
                        : 'Revealing cards...'}
                  </p>
                </div>
              ) : isMultiplayer && !humanInContention && !noHumanInContention ? (
                <div className="rounded-xl bg-slate-800/80 border border-amber-400/40 px-3.5 py-3 text-center space-y-1">
                  <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-amber-200">
                    <Clock className="w-4 h-4 text-amber-300 animate-pulse" />
                    <span>{fr ? 'Bris d’égalité en cours' : 'Tie-Breaker in Progress'}</span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    {fr
                      ? `En attente de ${waitingFirstCutPlayers.map((e) => e.player.name).join(' & ')} pour recouper...`
                      : `Waiting for ${waitingFirstCutPlayers.map((e) => e.player.name).join(' & ')} to cut again...`}
                  </p>
                </div>
              ) : humanInContention ? (
                <div className="rounded-xl bg-slate-950/80 border border-white/10 p-2.5 sm:p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                    <span>
                      {fr ? 'Choisir où couper votre pile' : 'Choose where to cut your pile'}
                    </span>
                    <span className="font-mono-num text-amber-300">
                      {fr ? 'Carte' : 'Card'} #{humanPileCutPos} / {humanDeckLen}
                    </span>
                  </div>

                  <div className="relative h-6 sm:h-7 rounded-lg bg-slate-800 border border-slate-700 overflow-hidden flex">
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
                      fr ? 'Position de coupe dans votre pile' : 'Cut position in your personal pile'
                    }
                    className="w-full h-3 accent-amber-400 cursor-pointer"
                  />
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Always-Visible Pinned Action Footer (never requires scrolling on iPhone!) */}
        {footerContent && (
          <div
            data-testid="cut-deck-pinned-footer"
            className="shrink-0 border-t border-white/10 bg-slate-900/95 px-4 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+0.85rem)] sm:px-5 sm:py-3.5"
          >
            {footerContent}
          </div>
        )}
      </div>
    </div>
  );
};

