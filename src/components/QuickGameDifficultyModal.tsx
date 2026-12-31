import React from 'react';
import { Crown, Shield, Sparkles, Star, Trophy, X, Zap } from 'lucide-react';
import { BotSkillLevel, Language } from '../types/canasta';
import {
  CupLeagueSeason,
  QUICK_LEAGUE_DIFFICULTIES,
  computeHockeyStandings,
  findQuickLeagueForDifficulty,
  getNextHumanCupMatchContext,
  getQuickDifficultyLabel,
} from '../data/cupLeague';

export interface QuickGameDifficultyModalProps {
  lang: Language;
  leagues: readonly CupLeagueSeason[];
  lastDifficulty: BotSkillLevel;
  onSelectDifficulty: (level: BotSkillLevel) => void;
  onOpenStandings: (level: BotSkillLevel) => void;
  onClose: () => void;
}

const LEVEL_META: Record<
  BotSkillLevel,
  {
    stars: number;
    accentCard: string;
    accentStar: string;
    accentBadge: string;
    descEn: string;
    descFr: string;
  }
> = {
  beginner: {
    stars: 1,
    accentCard: 'border-emerald-400/45 bg-emerald-950/35 hover:bg-emerald-900/45 hover:border-emerald-300/80',
    accentStar: 'text-emerald-300',
    accentBadge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    descEn: 'Relaxed pace · Ideal to learn & warm up',
    descFr: 'Rythme détendu · Idéal pour débuter',
  },
  intermediate: {
    stars: 2,
    accentCard: 'border-sky-400/45 bg-sky-950/35 hover:bg-sky-900/45 hover:border-sky-300/80',
    accentStar: 'text-sky-300',
    accentBadge: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    descEn: 'Balanced strategy & steady Canastas',
    descFr: 'Stratégie équilibrée et jeu solide',
  },
  expert: {
    stars: 3,
    accentCard: 'border-purple-400/45 bg-purple-950/35 hover:bg-purple-900/45 hover:border-purple-300/80',
    accentStar: 'text-purple-300',
    accentBadge: 'bg-purple-500/20 text-purple-200 border-purple-400/40',
    descEn: 'Sharp Pure-first play & tight defense',
    descFr: 'Priorité Pures (+500) et défense serrée',
  },
  guru: {
    stars: 4,
    accentCard: 'border-amber-400/50 bg-amber-950/35 hover:bg-amber-900/45 hover:border-amber-300/85',
    accentStar: 'text-amber-300',
    accentBadge: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
    descEn: 'Master AI · Full table reading & timing',
    descFr: 'IA Maître · Lecture complète de la table',
  },
};

export const QuickGameDifficultyModal: React.FC<QuickGameDifficultyModalProps> = ({
  lang,
  leagues,
  lastDifficulty,
  onSelectDifficulty,
  onOpenStandings,
  onClose,
}) => {
  const fr = lang === 'fr';

  const getStatusLine = (level: BotSkillLevel): string => {
    const active = findQuickLeagueForDifficulty(leagues, level, { includeCompleted: false });
    if (!active) {
      const completed = findQuickLeagueForDifficulty(leagues, level, { includeCompleted: true });
      if (completed) {
        return fr ? 'Terminée · Rejouer' : 'Complete · New Season';
      }
      return fr ? 'Nouveau · 12 matchs' : 'New · 12 Games';
    }

    const standings = computeHockeyStandings(active);
    const humanRow = standings.find((r) => r.team.type === 'human');
    const nextMatch = getNextHumanCupMatchContext(active, lang);

    if (active.status === 'PLAYOFFS') {
      return humanRow
        ? fr
          ? `Séries 3 de 5 · #${humanRow.rank} (${humanRow.w}V-${humanRow.l}D)`
          : `Playoffs Bo5 · #${humanRow.rank} (${humanRow.w}W-${humanRow.l}L)`
        : fr
          ? 'Séries 3 de 5 en cours'
          : 'Playoffs · Best of 5';
    }

    if (humanRow && humanRow.gp > 0) {
      return fr
        ? `${humanRow.gp}/${active.matchesPerTeam} joués · #${humanRow.rank} (${humanRow.w}V-${humanRow.l}D)`
        : `${humanRow.gp}/${active.matchesPerTeam} played · #${humanRow.rank} (${humanRow.w}W-${humanRow.l}L)`;
    }

    if (nextMatch) {
      return fr
        ? `${nextMatch.label}/${active.matchesPerTeam} · Prêt`
        : `${nextMatch.label}/${active.matchesPerTeam} · Ready`;
    }

    return fr ? '8 équipes · 12 matchs' : '8 Teams · 12 Games';
  };

  const renderLevelIcon = (level: BotSkillLevel) => {
    switch (level) {
      case 'beginner':
        return <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />;
      case 'intermediate':
        return <Shield className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />;
      case 'expert':
        return <Zap className="w-4 h-4 text-purple-300 shrink-0" aria-hidden="true" />;
      case 'guru':
        return <Crown className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center px-3.5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)]"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        data-testid="quick-game-difficulty-modal"
        aria-label={fr ? 'Partie Rapide — Choisir le Niveau' : 'Quick Game — Choose Difficulty'}
        className="w-full max-w-md rounded-2xl bg-slate-900 border border-emerald-400/45 shadow-2xl overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 bg-slate-950/80 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-300 shrink-0 fill-emerald-300/30" aria-hidden="true" />
              <span>{fr ? 'Partie Rapide — Niveau IA' : 'Quick Game — AI Level'}</span>
            </h2>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
              {fr
                ? 'Chaque niveau a son propre classement rapide (8 équipes · 12 matchs · Top 4, 3 de 5).'
                : 'Each level tracks its own Quick Standings (8 teams · 12 games · Top 4, Best of 5).'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={fr ? 'Fermer' : 'Close'}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4 Difficulty Cards (2x2 Grid) */}
        <div className="p-3.5 grid grid-cols-2 gap-2.5">
          {QUICK_LEAGUE_DIFFICULTIES.map((level) => {
            const meta = LEVEL_META[level];
            const isLast = level === lastDifficulty;
            const label = getQuickDifficultyLabel(level, lang);
            const statusLine = getStatusLine(level);

            return (
              <button
                key={level}
                type="button"
                data-testid={`quick-level-${level}`}
                onClick={() => onSelectDifficulty(level)}
                className={`relative rounded-xl border p-3 text-left flex flex-col justify-between gap-2 transition-all cursor-pointer active:scale-[0.98] ${meta.accentCard} ${
                  isLast ? 'ring-1 ring-white/40 shadow-md' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {renderLevelIcon(level)}
                      <span className="text-sm font-extrabold text-white truncate">{label}</span>
                    </div>
                    {isLast && (
                      <span
                        className={`text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md border shrink-0 ${meta.accentBadge}`}
                      >
                        {fr ? 'Récent' : 'Last'}
                      </span>
                    )}
                  </div>

                  {/* Star rating */}
                  <div className="flex items-center gap-0.5" aria-hidden="true">
                    {Array.from({ length: 4 }, (_, i) => (
                      <Star
                        key={i}
                        className={`w-3 h-3 ${
                          i < meta.stars ? `${meta.accentStar} fill-current` : 'text-slate-600'
                        }`}
                      />
                    ))}
                  </div>

                  <p className="text-[11px] text-slate-200/90 leading-snug">
                    {fr ? meta.descFr : meta.descEn}
                  </p>
                </div>

                {/* Live Quick Standings Progress Line */}
                <div className="pt-1.5 border-t border-white/10 text-[10.5px] font-mono-num font-bold text-white/90 truncate">
                  {statusLine}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-3.5 py-3 border-t border-white/10 bg-slate-950/70 flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="quick-modal-standings-btn"
            onClick={() => onOpenStandings(lastDifficulty)}
            className="min-h-[38px] px-3 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
            <span>{fr ? 'Classements Rapides' : 'Quick Standings'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-bold cursor-pointer transition-colors"
          >
            {fr ? 'Annuler' : 'Cancel'}
          </button>
        </div>
      </section>
    </div>
  );
};
