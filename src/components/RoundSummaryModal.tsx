import React, { useState } from 'react';
import { Trophy, ArrowRight, ArrowLeft, RotateCcw, BarChart3, LogOut, Share2, Check } from 'lucide-react';
import { Card, Language, RoundRecord, TeamId } from '../types/canasta';
import { getOpeningThreshold, getUnmeldedCardPenalty } from '../engine/canastaRules';
import { COPY } from '../i18n/translations';
import { getPlayerNameColorClass, resolvePlayerGender } from '../data/players';
import { TableFeltThemeId } from '../data/tableThemes';
import { shareOrDownloadScorecard } from '../utils/scorecardImage';
import { computeBannerItemDelayMs } from '../utils/roundBanner';

interface RoundSummaryModalProps {
  isGameOver: boolean;
  roundRecord: RoundRecord;
  roundHistory?: RoundRecord[];
  maxRounds?: number;
  team1Score: number;
  team2Score: number;
  myTeamId?: TeamId;
  youTeamName?: string;
  oppTeamName?: string;
  tournamentName?: string;
  feltThemeId?: TableFeltThemeId;
  waitingForHostMessage?: string | null;
  playAgainLabel?: string;
  onNextRound: () => void;
  onPlayAgain: () => void;
  onBackToTable?: () => void;
  onOpenStats?: () => void;
  onQuit?: () => void;
  lang: Language;
}

const SUIT_SYMBOL: Record<Card['suit'], string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  joker: '🃏',
};

const MiniCardChip: React.FC<{ card: Card }> = ({ card }) => {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const isThree = card.rank === '3';
  const isWild = card.rank === '2' || card.rank === 'JOKER';

  return (
    <span
      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold font-mono-num border ${
        isThree
          ? 'bg-rose-950/90 border-rose-500/70 text-rose-200'
          : isWild
            ? 'bg-amber-100 border-amber-400 text-amber-900'
            : isRed
              ? 'bg-[#FCFBF7] border-slate-300 text-red-600'
              : 'bg-[#FCFBF7] border-slate-300 text-slate-900'
      }`}
    >
      {card.rank === 'JOKER' ? '🃏' : `${card.rank}${SUIT_SYMBOL[card.suit]}`}
    </span>
  );
};

function sumPenalty(cards: Card[]): number {
  return cards.reduce((s, c) => s + getUnmeldedCardPenalty(c), 0);
}

function summarizePenaltyCategories(cards: Card[], fr: boolean): string[] {
  const threes = cards.filter((c) => c.rank === '3');
  const jokers = cards.filter((c) => c.rank === 'JOKER');
  const twos = cards.filter((c) => c.rank === '2');
  const others = cards.filter((c) => c.rank !== '3' && c.rank !== '2' && c.rank !== 'JOKER');

  const parts: string[] = [];
  if (threes.length > 0) {
    parts.push(`${threes.length}× 3 (-${sumPenalty(threes)})`);
  }
  if (jokers.length > 0) {
    parts.push(`${jokers.length}× 🃏 (-${sumPenalty(jokers)})`);
  }
  if (twos.length > 0) {
    parts.push(`${twos.length}× 2 (-${sumPenalty(twos)})`);
  }
  if (others.length > 0) {
    parts.push(
      fr
        ? `${others.length} rég. (-${sumPenalty(others)})`
        : `${others.length} nat. (-${sumPenalty(others)})`
    );
  }
  return parts;
}

export const RoundSummaryModal: React.FC<RoundSummaryModalProps> = ({
  isGameOver,
  roundRecord,
  roundHistory,
  maxRounds = 4,
  team1Score,
  team2Score,
  myTeamId = 'team1',
  youTeamName,
  oppTeamName,
  tournamentName,
  feltThemeId = 'emerald',
  waitingForHostMessage,
  playAgainLabel,
  onNextRound,
  onPlayAgain,
  onBackToTable,
  onOpenStats,
  onQuit,
  lang,
}) => {
  const t = COPY[lang];
  const fr = lang === 'fr';
  const [shareState, setShareState] = useState<'idle' | 'busy' | 'shared' | 'downloaded'>('idle');
  const effectiveMaxRounds = Math.max(maxRounds, roundRecord.roundNumber);
  const enteringFifthRound = !isGameOver && roundRecord.roundNumber === 4 && effectiveMaxRounds >= 5;
  const youTeamLabel = youTeamName || t.youTeam;
  const oppTeamLabel = oppTeamName || t.oppTeam;
  const r1 = myTeamId === 'team2' ? roundRecord.team2 : roundRecord.team1;
  const r2 = myTeamId === 'team2' ? roundRecord.team1 : roundRecord.team2;

  const handleShareScorecard = async () => {
    if (shareState === 'busy') return;
    setShareState('busy');
    try {
      const outcome = await shareOrDownloadScorecard({
        isGameOver,
        roundNumber: roundRecord.roundNumber,
        maxRounds: effectiveMaxRounds,
        myTeamId,
        youTeamName: youTeamLabel,
        oppTeamName: oppTeamLabel,
        team1Score,
        team2Score,
        roundHistory: roundHistory && roundHistory.length > 0 ? roundHistory : [roundRecord],
        tournamentName,
        feltThemeId,
        lang,
      });
      setShareState(outcome);
      window.setTimeout(() => setShareState('idle'), 2600);
    } catch (err) {
      console.error('Could not export scorecard image:', err);
      setShareState('idle');
    }
  };

  const team1WonMatch = team1Score > team2Score;
  const isTie = team1Score === team2Score;

  const rows: {
    label: string;
    v1: string;
    v2: string;
    highlight?: boolean;
    tone?: 'positive' | 'negative';
  }[] = [
    {
      label: t.cut22Label,
      v1: `+${r1.bonusPoints}`,
      v2: `+${r2.bonusPoints}`,
    },
    {
      label: `Pure (×500)`,
      v1: `${r1.pureCount} (+${r1.purePoints})`,
      v2: `${r2.pureCount} (+${r2.purePoints})`,
    },
    {
      label: `Impure (×300)`,
      v1: `${r1.impureCount} (+${r1.impurePoints})`,
      v2: `${r2.impureCount} (+${r2.impurePoints})`,
    },
    {
      label: t.meldedCardsPlus,
      v1: `+${r1.meldedCardsPoints}`,
      v2: `+${r2.meldedCardsPoints}`,
      tone: 'positive',
    },
    {
      label: t.negativePointsLine,
      v1: r1.unmeldedPenaltyPoints > 0 ? `-${r1.unmeldedPenaltyPoints}` : '0',
      v2: r2.unmeldedPenaltyPoints > 0 ? `-${r2.unmeldedPenaltyPoints}` : '0',
      tone: 'negative',
    },
    {
      label: 'Sortie (+100)',
      v1: r1.sortiePoints > 0 ? '+100' : '0',
      v2: r2.sortiePoints > 0 ? '+100' : '0',
    },
    {
      label: t.roundTotalLabel,
      v1: `${r1.roundTotal >= 0 ? '+' : ''}${r1.roundTotal.toLocaleString()}`,
      v2: `${r2.roundTotal >= 0 ? '+' : ''}${r2.roundTotal.toLocaleString()}`,
      highlight: true,
    },
    {
      label: t.cumulativeLabel,
      v1: `${team1Score.toLocaleString()} pts`,
      v2: `${team2Score.toLocaleString()} pts`,
      highlight: true,
    },
  ];

  return (
    <div
      className="animate-round-backdrop-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm pt-[calc(env(safe-area-inset-top)+0.75rem)] px-0 pb-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        data-testid="round-summary-sheet"
        className="animate-round-sheet-slide-in w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-slate-700/80 p-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] sm:pb-5 text-slate-100 shadow-2xl space-y-4 max-h-full sm:max-h-[92dvh] overflow-y-auto"
      >
        <div
          data-testid="round-summary-banner"
          className="animate-round-banner-item flex items-start justify-between gap-3"
          style={{ animationDelay: `${computeBannerItemDelayMs(0, 60, 45)}ms` }}
        >
          <div>
            <p className="text-xs font-bold text-amber-400">
              {`${t.roundLabel} ${roundRecord.roundNumber} / ${effectiveMaxRounds}`}
              {' · '}
              {roundRecord.wentOutPlayerName === '—'
                ? fr
                  ? 'Paquets épuisés'
                  : 'Decks Exhausted'
                : fr
                  ? `Sortie : ${roundRecord.wentOutPlayerName}`
                  : `Out: ${roundRecord.wentOutPlayerName}`}
            </p>
            <h2 className="font-display text-2xl font-bold text-white mt-0.5">
              {isGameOver ? t.matchOverTitle : t.roundSummaryTitle}
            </h2>
          </div>
          {isGameOver && (
            <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Trophy className="w-6 h-6" />
            </div>
          )}
        </div>

        {isGameOver && (
          <div
            className={`animate-round-banner-item p-3.5 rounded-xl border text-sm font-bold ${
              team1WonMatch
                ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                : isTie
                  ? 'bg-slate-800 border-slate-600 text-slate-200'
                  : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
            }`}
            style={{ animationDelay: `${computeBannerItemDelayMs(1, 60, 45)}ms` }}
          >
            {isTie
              ? t.drawMatchLabel
              : `${t.winnerLabel}: ${team1WonMatch ? youTeamLabel : oppTeamLabel} (${Math.max(team1Score, team2Score).toLocaleString()} pts)`}
          </div>
        )}

        {enteringFifthRound && (
          <div
            className="animate-round-banner-item p-3 rounded-xl bg-amber-500/15 border border-amber-400/55 text-xs sm:text-sm font-semibold text-amber-100 leading-relaxed"
            style={{ animationDelay: `${computeBannerItemDelayMs(1, 60, 45)}ms` }}
          >
            <span className="font-extrabold text-amber-300">
              {fr ? '5e manche décisive débloquée ! ' : 'Deciding 5th Round Unlocked! '}
            </span>
            {fr
              ? 'Aucune équipe n’a encore atteint 10 000 pts après 4 manches — une 5e manche est lancée pour terminer la partie.'
              : 'Neither team reached 10,000 pts after 4 rounds — a 5th round is set up to finish the match.'}
          </div>
        )}

        {(r1.isClassique || r2.isClassique) && (
          <div
            className="animate-round-banner-item p-2.5 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-xs font-bold text-emerald-300"
            style={{ animationDelay: `${computeBannerItemDelayMs(1, 60, 45)}ms` }}
          >
            ★ Classique! (3 Pure + 3 Impure + Sortie = 2 500+ pts)
          </div>
        )}

        {/* Exact Scoring Sheet Table with Melded (+) and Negative Points (-) on Separate Lines */}
        <div
          className="animate-round-banner-item rounded-xl border border-slate-700/80 overflow-hidden bg-slate-950/60"
          style={{ animationDelay: `${computeBannerItemDelayMs(2, 60, 45)}ms` }}
        >
          <div className="grid grid-cols-3 bg-slate-800/80 px-3 py-2 text-xs font-bold">
            <span className="text-slate-400">{t.itemCol}</span>
            <span className="text-right text-sky-400 truncate">{youTeamLabel}</span>
            <span className="text-right text-pink-400 truncate">{oppTeamLabel}</span>
          </div>
          <div className="divide-y divide-slate-800/80">
            {rows.map((row, rowIndex) => (
              <div
                key={row.label}
                style={{ animationDelay: `${computeBannerItemDelayMs(rowIndex, 110, 32)}ms` }}
                className={`animate-round-banner-item grid grid-cols-3 px-3 py-2 text-xs sm:text-sm font-mono-num ${
                  row.highlight
                    ? 'bg-slate-800/40 font-bold text-white'
                    : row.tone === 'negative'
                      ? 'bg-rose-950/30 text-rose-300 font-bold'
                      : row.tone === 'positive'
                        ? 'text-emerald-300'
                        : 'text-slate-300'
                }`}
              >
                <span
                  className={`font-sans font-semibold ${
                    row.tone === 'negative'
                      ? 'text-rose-200'
                      : row.tone === 'positive'
                        ? 'text-emerald-200'
                        : 'text-slate-200'
                  }`}
                >
                  {row.label}
                </span>
                <span className="text-right">{row.v1}</span>
                <span className="text-right">{row.v2}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Detailed Per-Player Negative Points Breakdown (Hand & Foot) */}
        {roundRecord.leftoverPlayers && roundRecord.leftoverPlayers.length > 0 && (
          <div className="rounded-xl border border-rose-400/30 bg-slate-950/70 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-rose-300">
                {t.detailedNegativesTitle}
              </div>
              <span className="text-[10px] font-mono-num text-slate-400">
                3s=-100 · 🃏=-50 · 2/A=-20
              </span>
            </div>
            <div className="space-y-2">
              {roundRecord.leftoverPlayers.map((lp) => {
                const totalLeft = lp.hand.length + lp.foot.length;
                const handPenalty = sumPenalty(lp.hand);
                const footPenalty = sumPenalty(lp.foot);
                const unpickedFoot = lp.hand.length > 0 && lp.foot.length > 0;
                const breakdownTags = summarizePenaltyCategories([...lp.hand, ...lp.foot], fr);
                const nameColor = getPlayerNameColorClass(
                  lp.gender ?? resolvePlayerGender(lp.playerName),
                  lp.playerId === 'p_you'
                );

                return (
                  <div
                    key={lp.playerId}
                    className="rounded-lg bg-slate-900/90 border border-white/10 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`truncate ${nameColor}`}>
                          {lp.playerName}
                        </span>
                        {unpickedFoot && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-[9px] font-extrabold text-rose-200 shrink-0">
                            {t.unpickedFoot}
                          </span>
                        )}
                      </div>
                      <span
                        className={`font-mono-num text-[11px] shrink-0 ${
                          totalLeft === 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {totalLeft === 0
                          ? t.emptyZeroPts
                          : `-${lp.penaltyPoints} pts (${totalLeft})`}
                      </span>
                    </div>

                    {breakdownTags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {breakdownTags.map((tag) => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.5 rounded bg-slate-800/90 border border-white/10 text-[10px] font-mono-num text-slate-300"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {lp.hand.length > 0 && (
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                          <span>
                            {`${t.handLabel} (${lp.hand.length} ${t.cardsWord})`}
                          </span>
                          <span className="font-mono-num text-rose-300">-{handPenalty} pts</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          {lp.hand.map((c) => (
                            <MiniCardChip key={c.id} card={c} />
                          ))}
                        </div>
                      </div>
                    )}

                    {lp.foot.length > 0 && (
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                          <span>
                            {`${t.footLabel} (${lp.foot.length} ${t.cardsWord})`}
                          </span>
                          <span className="font-mono-num text-rose-300">-{footPenalty} pts</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          {lp.foot.map((c) => (
                            <MiniCardChip key={c.id} card={c} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!isGameOver && (
          <div className="flex items-center justify-between text-xs text-slate-300 px-1 font-mono-num">
            <span>
              {fr ? 'Prochain seuil :' : 'Next Open:'}{' '}
              <strong className="text-sky-300">{getOpeningThreshold(team1Score)} pts</strong>
            </span>
            <span>
              {fr ? 'Adversaires :' : 'Opponents:'}{' '}
              <strong className="text-pink-300">{getOpeningThreshold(team2Score)} pts</strong>
            </span>
          </div>
        )}

        {/* Shareable Scorecard Action for Facebook Group / Messages */}
        <button
          type="button"
          disabled={shareState === 'busy'}
          onClick={() => void handleShareScorecard()}
          className="w-full min-h-[42px] px-4 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-amber-200 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
        >
          {shareState === 'shared' || shareState === 'downloaded' ? (
            <>
              <Check className="w-4 h-4 text-emerald-300" />
              <span className="text-emerald-200">
                {shareState === 'shared'
                  ? fr
                    ? 'Carte de pointage partagée !'
                    : 'Scorecard Shared!'
                  : fr
                    ? 'Image enregistrée !'
                    : 'Scorecard Image Saved!'}
              </span>
            </>
          ) : (
            <>
              <Share2 className="w-4 h-4 text-amber-300" />
              <span>
                {shareState === 'busy'
                  ? fr
                    ? 'Création de l’image...'
                    : 'Creating Scorecard...'
                  : fr
                    ? 'Partager la carte de pointage (Facebook / Messages)'
                    : 'Share Scorecard Image (Facebook / Messages)'}
              </span>
            </>
          )}
        </button>

        <div className="flex items-center gap-2">
          {onBackToTable && (
            <button
              type="button"
              onClick={onBackToTable}
              className="min-h-[48px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{fr ? 'Table' : 'Table'}</span>
            </button>
          )}
          {isGameOver && onOpenStats && (
            <button
              type="button"
              onClick={onOpenStats}
              className="min-h-[48px] px-3.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0"
            >
              <BarChart3 className="w-4 h-4" />
              <span>{fr ? 'Stats' : 'Stats'}</span>
            </button>
          )}
          {isGameOver && onQuit && (
            <button
              type="button"
              onClick={onQuit}
              className="min-h-[48px] px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-rose-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0"
              title={t.quitBtn}
            >
              <LogOut className="w-4 h-4" />
              <span>{t.quitBtn}</span>
            </button>
          )}
          {!isGameOver && waitingForHostMessage ? (
            <div className="flex-1 min-h-[48px] px-3 rounded-xl bg-slate-800/90 border border-amber-400/35 text-amber-200 font-bold text-xs sm:text-sm flex items-center justify-center text-center">
              {waitingForHostMessage}
            </div>
          ) : (
            <button
              type="button"
              onClick={isGameOver ? onPlayAgain : onNextRound}
              className="flex-1 min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-950/50 cursor-pointer"
            >
              {isGameOver ? (
                <>
                  <RotateCcw className="w-4 h-4" />
                  {playAgainLabel || t.playAgain}
                </>
              ) : (
                <>
                  {enteringFifthRound
                    ? fr
                      ? 'Lancer la 5e manche'
                      : 'Start Round 5'
                    : t.nextRound}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
