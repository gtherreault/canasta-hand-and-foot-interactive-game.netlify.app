import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Printer,
  Search,
  Trash2,
  Trophy,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { GameState, Language, SavedCustomPlayer } from '../types/canasta';
import { COPY } from '../i18n/translations';
import {
  HUMAN_LEAGUE_IDS,
  HumanLeagueId,
  HumanStandingsStore,
  PlayerStatRecord,
  TeamStatRecord,
  computeHumanVsAiComparison,
  createEmptyHumanStandingsStore,
  listHumanPlayersInStore,
  loadHumanStandingsStore,
  recordHumanMatchOnStore,
  sanitizeHumanStandingsStore,
  saveHumanStandingsStore,
} from '../data/botLeague';
import { LeagueStatsViewer, printLeagueReportHtml } from './LeagueStatsViewer';
import { buildHumanStandingsReportHtml, openAndPrintReportHtml } from '../data/reportHtml';
import {
  MultiplayerTournamentDoc,
  RecentTournamentEntry,
  loadRecentTournaments,
  loadSharedTournament,
} from '../data/multiplayer';

export function recordCompletedMatch(
  game: GameState,
  customPlayers: SavedCustomPlayer[],
  options?: { isMultiplayer?: boolean }
) {
  if (game.status !== 'GAME_OVER') return;
  const current = loadHumanStandingsStore();
  const { store } = recordHumanMatchOnStore(current, game, customPlayers, options);
  saveHumanStandingsStore(store);
}

export interface StandingsModalProps {
  open: boolean;
  lang: Language;
  currentHumanName?: string;
  initialTournamentSlug?: string | null;
  onClearHumanCareerStats?: () => void;
  onClose: () => void;
}

export const StandingsModal: React.FC<StandingsModalProps> = ({
  open,
  lang,
  currentHumanName,
  initialTournamentSlug,
  onClearHumanCareerStats,
  onClose,
}) => {
  const [selectedLeague, setSelectedLeague] = useState<HumanLeagueId | null>(null);
  const [storeState, setStoreState] = useState<HumanStandingsStore>(() =>
    loadHumanStandingsStore()
  );
  const [selectedHuman, setSelectedHuman] = useState<string>(currentHumanName || 'You');
  const [confirmClearOpen, setConfirmClearOpen] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [tournamentQuery, setTournamentQuery] = useState('');
  const [activeTournament, setActiveTournament] = useState<MultiplayerTournamentDoc | null>(null);
  const [tournamentLoading, setTournamentLoading] = useState(false);
  const [recentTournaments, setRecentTournaments] = useState<RecentTournamentEntry[]>([]);

  const sortedTeamsRef = useRef<TeamStatRecord[]>([]);
  const sortedPlayersRef = useRef<PlayerStatRecord[]>([]);
  const noticeTimerRef = useRef<number | null>(null);

  const flashNotice = useCallback((message: string) => {
    setStatusNotice(message);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setStatusNotice(null);
      noticeTimerRef.current = null;
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const handleLoadTournament = useCallback(
    async (rawNameOrSlug: string) => {
      const clean = rawNameOrSlug.trim();
      if (!clean) return;
      setTournamentLoading(true);
      try {
        const docData = await loadSharedTournament(clean);
        if (!docData) {
          flashNotice(
            lang === 'fr'
              ? `Aucun tournoi trouvé pour « ${clean} ». Terminez au moins un match dans ce tournoi pour créer son classement.`
              : `No tournament found for "${clean}" yet. Finish at least one match in that tournament to create its leaderboard.`
          );
          return;
        }
        setActiveTournament(docData);
        setSelectedLeague(null);
        setRecentTournaments(loadRecentTournaments());
      } catch {
        flashNotice(
          lang === 'fr'
            ? 'Impossible de charger le tournoi partagé (vérifiez la connexion ou Anonymous Auth).'
            : 'Could not load shared tournament (check connection or Anonymous Auth).'
        );
      } finally {
        setTournamentLoading(false);
      }
    },
    [flashNotice, lang]
  );

  useEffect(() => {
    if (open) {
      const fresh = loadHumanStandingsStore();
      setStoreState(fresh);
      setConfirmClearOpen(false);
      setRecentTournaments(loadRecentTournaments());
      const recorded = listHumanPlayersInStore(fresh);
      if (currentHumanName && currentHumanName.trim()) {
        setSelectedHuman(currentHumanName.trim());
      } else if (recorded.length > 0) {
        setSelectedHuman(recorded[0]);
      } else {
        setSelectedHuman('You');
      }
      if (initialTournamentSlug) {
        setTournamentQuery(initialTournamentSlug);
        void handleLoadTournament(initialTournamentSlug);
      } else {
        setActiveTournament(null);
      }
    }
  }, [open, currentHumanName, initialTournamentSlug, handleLoadTournament]);

  const handleSortedChange = useCallback(
    (teams: TeamStatRecord[], players: PlayerStatRecord[]) => {
      sortedTeamsRef.current = teams;
      sortedPlayersRef.current = players;
    },
    []
  );

  const humanOptions = useMemo(() => {
    const recorded = listHumanPlayersInStore(storeState);
    const activeClean = currentHumanName?.trim();
    if (activeClean && !recorded.some((n) => n.toLowerCase() === activeClean.toLowerCase())) {
      return [activeClean, ...recorded];
    }
    return recorded.length > 0 ? recorded : [activeClean || 'You'];
  }, [storeState, currentHumanName]);

  const comparison = useMemo(
    () => computeHumanVsAiComparison(storeState, selectedHuman),
    [storeState, selectedHuman]
  );

  if (!open) return null;

  const t = COPY[lang];
  const fr = lang === 'fr';

  const leagueMeta: Record<
    HumanLeagueId,
    { en: string; fr: string; shortEn: string; shortFr: string; hintEn: string; hintFr: string; tone: string }
  > = {
    beginner: {
      en: 'vs Beginner Bots',
      fr: 'vs Bots Débutant',
      shortEn: 'vs Beginner',
      shortFr: 'vs Débutant',
      hintEn: '2 Beginner AI opponents',
      hintFr: '2 adversaires IA Débutant',
      tone: 'text-rose-300',
    },
    intermediate: {
      en: 'vs Intermediate Bots',
      fr: 'vs Bots Intermédiaire',
      shortEn: 'vs Intermediate',
      shortFr: 'vs Intermédiaire',
      hintEn: '2 Intermediate AI opponents',
      hintFr: '2 adversaires IA Intermédiaire',
      tone: 'text-emerald-300',
    },
    expert: {
      en: 'vs Expert Bots',
      fr: 'vs Bots Expert',
      shortEn: 'vs Expert',
      shortFr: 'vs Expert',
      hintEn: '2 Expert AI opponents',
      hintFr: '2 adversaires IA Expert',
      tone: 'text-sky-300',
    },
    guru: {
      en: 'vs Guru Bots',
      fr: 'vs Bots Guru',
      shortEn: 'vs Guru',
      shortFr: 'vs Guru',
      hintEn: '2 Guru AI opponents',
      hintFr: '2 adversaires IA Guru',
      tone: 'text-amber-300',
    },
    mixed: {
      en: 'vs Mixed Bots',
      fr: 'vs Bots Mixtes',
      shortEn: 'vs Mixed',
      shortFr: 'vs Mixtes',
      hintEn: '2 AI opponents of different levels',
      hintFr: '2 adversaires IA de niveaux différents',
      tone: 'text-purple-300',
    },
    multiplayer: {
      en: 'Multiplayer (Friends)',
      fr: 'Multijoueur (Amis)',
      shortEn: 'Multiplayer',
      shortFr: 'Multijoueur',
      hintEn: '2–4 player room-code matches played on this device',
      hintFr: 'Parties 2 à 4 joueurs avec code de table',
      tone: 'text-cyan-300',
    },
  };

  const handleExportJson = () => {
    try {
      const dataStr =
        'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(storeState, null, 2));
      const a = document.createElement('a');
      a.setAttribute('href', dataStr);
      a.setAttribute(
        'download',
        `canasta_human_standings_${new Date().toISOString().slice(0, 10)}.json`
      );
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      // ignore
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.readAsText(file, 'UTF-8');
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string) as Partial<HumanStandingsStore>;
        if (parsed && typeof parsed === 'object') {
          const { store } = sanitizeHumanStandingsStore(parsed);
          saveHumanStandingsStore(store);
          setStoreState(store);
        }
      } catch {
        // ignore invalid json
      }
    };
  };

  const handleConfirmClearHumanStandings = () => {
    const fresh = createEmptyHumanStandingsStore();
    saveHumanStandingsStore(fresh);
    setStoreState({ ...fresh });
    sortedTeamsRef.current = [];
    sortedPlayersRef.current = [];
    setSelectedHuman(currentHumanName?.trim() || 'You');
    setConfirmClearOpen(false);
    onClearHumanCareerStats?.();
    flashNotice(
      fr
        ? 'Statistiques des parties humaines effacées (les statistiques des bots IA sont intactes).'
        : 'Human game statistics cleared (AI Bot Training stats remain untouched).'
    );
  };

  const handlePrint = () => {
    if (activeTournament) {
      printLeagueReportHtml(
        `${activeTournament.name} (${activeTournament.matchesRecorded} ${fr ? 'matchs' : 'matches'})`,
        fr ? 'Rapport Classement Tournoi Multijoueur' : 'Shared Multiplayer Tournament Report',
        sortedTeamsRef.current,
        sortedPlayersRef.current,
        lang
      );
      return;
    }
    if (selectedLeague) {
      const title = leagueMeta[selectedLeague][fr ? 'fr' : 'en'];
      printLeagueReportHtml(
        title,
        fr ? 'Rapport Classements Humain vs IA' : 'Human vs AI Standings Report',
        sortedTeamsRef.current,
        sortedPlayersRef.current,
        lang
      );
      return;
    }

    const html = buildHumanStandingsReportHtml(storeState, comparison, lang);
    openAndPrintReportHtml(html);
  };

  const detailLeagueData = selectedLeague ? storeState[selectedLeague] : storeState.beginner;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-5 sm:pt-[calc(env(safe-area-inset-top)+1.25rem)] sm:pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={fr ? 'Classements Humain vs IA' : 'Human vs AI Standings'}
        className="w-full max-w-5xl max-h-full rounded-2xl bg-slate-900 border border-amber-400/40 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 bg-slate-950/75">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedLeague || activeTournament ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedLeague(null);
                  setActiveTournament(null);
                }}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-amber-300 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                aria-label={fr ? 'Retour aux ligues' : 'Back to leagues'}
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                {activeTournament
                  ? activeTournament.name
                  : selectedLeague
                    ? leagueMeta[selectedLeague][fr ? 'fr' : 'en']
                    : fr
                      ? 'Classements Humain vs IA & Amis'
                      : 'Human vs AI & Friends Standings'}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {activeTournament
                  ? fr
                    ? `Tournoi partagé · ${activeTournament.matchesRecorded} partie(s) enregistrée(s)`
                    : `Shared Tournament · ${activeTournament.matchesRecorded} match(es) recorded`
                  : selectedLeague
                    ? leagueMeta[selectedLeague][fr ? 'hintFr' : 'hintEn']
                    : fr
                      ? 'Suivez vos performances réelles contre les bots IA et vos tournois entre amis.'
                      : 'Track your real match results against AI bots and shared multiplayer tournaments.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[34px] px-2.5 sm:px-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title={fr ? 'Imprimer / Rapport PDF' : 'Print / PDF Report'}
              aria-label={fr ? 'Imprimer / PDF' : 'Print / PDF'}
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>{fr ? 'Imprimer / PDF' : 'Print / PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              aria-label={t.closeLabel}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {statusNotice && (
          <div
            role="status"
            className="px-4 py-2 bg-emerald-500/15 border-b border-emerald-400/30 text-emerald-200 text-xs font-bold flex items-center justify-between gap-2"
          >
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-emerald-300 hover:text-white text-xs font-extrabold cursor-pointer"
              aria-label={t.closeLabel}
            >
              ×
            </button>
          </div>
        )}

        {/* Body */}
        {selectedLeague === null && activeTournament === null ? (
          <div className="p-4 overflow-y-auto flex-1 space-y-5">
            {/* Shared Multiplayer Tournament Lookup */}
            <div className="rounded-2xl bg-cyan-950/30 border border-cyan-400/35 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-extrabold text-cyan-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-cyan-300" />
                  {fr ? 'Classement de Tournoi Partagé (Multijoueur)' : 'Shared Tournament Leaderboard (Multiplayer)'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={32}
                  value={tournamentQuery}
                  onChange={(e) => setTournamentQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleLoadTournament(tournamentQuery);
                  }}
                  placeholder={fr ? 'Nom du tournoi (ex. Rimouski 2026)' : 'Tournament name (e.g. Rimouski 2026)'}
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-slate-950 border border-white/15 text-xs font-bold text-white focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  disabled={tournamentLoading || !tournamentQuery.trim()}
                  onClick={() => void handleLoadTournament(tournamentQuery)}
                  className="min-h-[38px] px-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{tournamentLoading ? '...' : fr ? 'Ouvrir' : 'Open'}</span>
                </button>
              </div>
              {recentTournaments.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold text-slate-400">
                    {fr ? 'Vos tournois :' : 'Your tournaments:'}
                  </span>
                  {recentTournaments.slice(0, 6).map((rt) => (
                    <button
                      key={rt.tournamentId}
                      type="button"
                      onClick={() => {
                        setTournamentQuery(rt.name);
                        void handleLoadTournament(rt.tournamentId);
                      }}
                      className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 cursor-pointer"
                    >
                      {rt.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Section 1: Human vs AI Level Comparison Matrix */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-amber-300 uppercase tracking-wider">
                    {fr
                      ? 'Comparaison par Niveau d’Adversaires IA'
                      : 'Performance by AI Opponent Level'}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {fr
                      ? 'Chaque match terminé est classé selon le niveau des 2 bots adverses (totalement séparé du simulateur Admin).'
                      : 'Completed matches are grouped by your 2 opposing AI bots’ level (kept completely separate from Admin bot training).'}
                  </p>
                </div>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <User className="w-3.5 h-3.5 text-emerald-300" />
                  <span>{fr ? 'Joueur :' : 'Player:'}</span>
                  <select
                    value={selectedHuman}
                    onChange={(e) => setSelectedHuman(e.target.value)}
                    aria-label={fr ? 'Choisir le joueur humain' : 'Select human player'}
                    className="min-h-[32px] px-2.5 rounded-lg bg-slate-950 border border-white/20 text-xs font-extrabold text-emerald-200 focus:outline-none focus:border-amber-400"
                  >
                    {humanOptions.map((name) => (
                      <option key={name} value={name} className="bg-slate-950 text-white">
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="rounded-xl bg-slate-950/80 border border-white/10 overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400">
                      <th className="py-2.5 px-3 font-extrabold">
                        {fr ? 'Niveau IA' : 'Opponent Level'}
                      </th>
                      <th className="py-2.5 px-2.5 text-right font-extrabold">
                        {fr ? 'Matchs (V-D)' : 'Matches (W–L)'}
                      </th>
                      <th className="py-2.5 px-2.5 text-right font-extrabold">
                        {fr ? '% Victoires' : 'Win %'}
                      </th>
                      <th className="py-2.5 px-2.5 text-right font-extrabold">
                        {fr ? '% Manches' : 'Rounds %'}
                      </th>
                      <th className="py-2.5 px-2.5 text-right font-extrabold">
                        {fr ? 'Moy. Pts' : 'Avg Pts'}
                      </th>
                      <th className="py-2.5 px-2.5 text-right font-extrabold">
                        {fr ? 'Coupes 22' : 'Cut 22'}
                      </th>
                      <th className="py-2.5 px-2.5 text-right font-extrabold">
                        {fr ? 'Canastas P/I' : 'Canastas P/I'}
                      </th>
                      <th className="py-2.5 px-3 text-right font-extrabold">
                        {fr ? 'Foot O/B' : 'Foot O/B'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs font-mono-num">
                    {comparison.tiers.map((row) => {
                      const id = row.leagueId as HumanLeagueId;
                      const meta = leagueMeta[id];
                      const played = row.matchesPlayed > 0;
                      return (
                        <tr
                          key={id}
                          onClick={() => setSelectedLeague(id)}
                          className="hover:bg-white/5 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3 font-sans">
                            <span className={`font-extrabold ${meta.tone}`}>
                              {meta[fr ? 'shortFr' : 'shortEn']}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 text-right text-slate-200">
                            {played ? `${row.matchesWon}–${row.matchesLost}` : '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-extrabold text-emerald-300">
                            {played ? `${row.winRate}%` : '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-right text-slate-300">
                            {played ? `${row.roundWinRate}%` : '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-right text-purple-300">
                            {played ? row.avgPointsPerMatch.toLocaleString() : '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-right text-indigo-300">
                            {played ? row.cut22Count : '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-right text-amber-200">
                            {played ? `${row.canastasPure} / ${row.canastasImpure}` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-sky-300">
                            {played ? `${row.footOpensCount} / ${row.footBonuses}` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                    {/* Overall Career Total Row */}
                    <tr className="bg-slate-900/90 border-t border-amber-400/30 font-extrabold">
                      <td className="py-2.5 px-3 font-sans text-white">
                        {fr ? 'Total Carrière vs IA' : 'Overall Career vs AI'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-white">
                        {comparison.overall.matchesPlayed > 0
                          ? `${comparison.overall.matchesWon}–${comparison.overall.matchesLost}`
                          : '0–0'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-amber-300">
                        {comparison.overall.matchesPlayed > 0
                          ? `${comparison.overall.winRate}%`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-slate-200">
                        {comparison.overall.roundsPlayed > 0
                          ? `${comparison.overall.roundWinRate}%`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-purple-200">
                        {comparison.overall.matchesPlayed > 0
                          ? comparison.overall.avgPointsPerMatch.toLocaleString()
                          : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-indigo-200">
                        {comparison.overall.cut22Count}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-amber-300">
                        {comparison.overall.canastasPure} / {comparison.overall.canastasImpure}
                      </td>
                      <td className="py-2.5 px-3 text-right text-sky-200">
                        {comparison.overall.footOpensCount} / {comparison.overall.footBonuses}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Section 2: Detailed League Drill-Down Cards */}
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-amber-300 uppercase tracking-wider">
                {fr ? 'Ligues Humain vs IA (Détails)' : 'Human vs AI Leagues (Details)'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {HUMAN_LEAGUE_IDS.map((lig) => {
                  const lData = storeState[lig];
                  const tCount = Object.keys(lData.teams).length;
                  const pCount = Object.keys(lData.players).length;
                  const meta = leagueMeta[lig];
                  return (
                    <button
                      key={lig}
                      type="button"
                      onClick={() => setSelectedLeague(lig)}
                      className="rounded-xl p-3.5 bg-slate-950/80 hover:bg-slate-950 border border-amber-400/25 hover:border-amber-400/70 flex items-center justify-between gap-3 text-left transition-all group shadow-md cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className={`text-sm font-extrabold ${meta.tone} truncate`}>
                          {meta[fr ? 'fr' : 'en']}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {meta[fr ? 'hintFr' : 'hintEn']}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-num mt-1">
                          {tCount} {fr ? 'équipes' : 'teams'} · {pCount} {fr ? 'joueurs' : 'players'}
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-amber-300 group-hover:translate-x-1 transition-transform shrink-0">
                        →
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Human Standings Data Management (Isolated from Admin Bot Training) */}
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="rounded-xl p-3 bg-slate-950/70 border border-white/10 flex items-center justify-between gap-2 flex-wrap">
                <div className="text-[11px] font-bold text-slate-400">
                  {fr ? 'Sauvegarde des classements humains :' : 'Human Standings Backup & Reset:'}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-300" />
                    <span>{fr ? 'Sauvegarder JSON' : 'Backup JSON'}</span>
                  </button>
                  <label className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-emerald-300" />
                    <span>{fr ? 'Restaurer JSON' : 'Restore JSON'}</span>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleImportJson}
                      className="hidden"
                    />
                  </label>
                  {!confirmClearOpen ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClearOpen(true)}
                      className="min-h-[34px] px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{fr ? 'Effacer Stats' : 'Clear Stats'}</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={handleConfirmClearHumanStandings}
                        className="min-h-[34px] px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{fr ? 'Confirmer l’effacement' : 'Confirm Clear'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearOpen(false)}
                        className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer"
                      >
                        {fr ? 'Annuler' : 'Cancel'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {confirmClearOpen && (
                <div className="rounded-xl px-3 py-2 bg-rose-500/10 border border-rose-400/30 text-[11px] text-rose-200 font-semibold">
                  {fr
                    ? 'Ceci effacera toutes les statistiques et classements des parties humaines (les statistiques d’entraînement des bots IA dans Admin ne seront pas touchées).'
                    : 'This will clear all Human vs AI league standings and career stats (Admin AI Bot Training stats will not be affected).'}
                </div>
              )}
            </div>
          </div>
        ) : (
          <LeagueStatsViewer
            leagueData={activeTournament ? activeTournament.stats : detailLeagueData}
            lang={lang}
            emptyTeamsMessage={
              fr
                ? 'Aucun match joué dans cette ligue pour le moment.'
                : 'No completed matches recorded in this league yet.'
            }
            emptyPlayersMessage={
              fr
                ? 'Aucune statistique de joueur enregistrée dans cette ligue.'
                : 'No player statistics recorded in this league yet.'
            }
            onSortedChange={handleSortedChange}
          />
        )}
      </div>
    </div>
  );
};
