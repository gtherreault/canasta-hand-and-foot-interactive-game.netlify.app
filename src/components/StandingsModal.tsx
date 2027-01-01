import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Cloud,
  Download,
  Image as ImageIcon,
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
import {
  MatchLogEntry,
  MatchLogMode,
  buildMatchLogReportHtml,
  deleteMatchLogEntryLocal,
  loadMatchLogs,
  matchLogEntryToScorecardInput,
  mergeMatchLogs,
  sanitizeMatchLogEntry,
  saveMatchLogs,
} from '../data/matchLog';
import { TableFeltThemeId } from '../data/tableThemes';
import { shareOrDownloadScorecard } from '../utils/scorecardImage';
import { PlayerRosterEntry } from '../data/players';
import { SavedTeamName } from '../data/savedTeams';
import {
  ActiveCupMatchContext,
  CupLeagueSeason,
  buildCupLeagueReportHtml,
} from '../data/cupLeague';
import { CanastaCupLeaguePanel } from './CanastaCupLeaguePanel';
import { computeHumanStarRank } from '../data/humanRanking';
import { HumanStarRankBadge } from './HumanStarRankBadge';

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
  initialTab?: 'standings' | 'cupLeague' | 'log';
  initialTournamentSlug?: string | null;
  feltThemeId?: TableFeltThemeId;
  isCloudSignedIn?: boolean;
  cupLeagues?: readonly CupLeagueSeason[];
  savedTeamNames?: readonly SavedTeamName[];
  availableRoster?: readonly PlayerRosterEntry[];
  onSaveCupLeague?: (league: CupLeagueSeason) => void;
  onDeleteCupLeague?: (leagueId: string) => void;
  onPlaySoloCupMatch?: (ctx: ActiveCupMatchContext) => void;
  onPlayMultiplayerCupMatch?: (ctx: ActiveCupMatchContext) => void;
  onPlayPassAndPlayCupMatch?: (ctx: ActiveCupMatchContext) => void;
  onDeleteCloudMatchLog?: (matchId: string) => void;
  onClearHumanCareerStats?: () => void;
  onFullFreshStart?: (options?: { includeHumanProfiles?: boolean }) => Promise<void> | void;
  onClose: () => void;
}

export const StandingsModal: React.FC<StandingsModalProps> = ({
  open,
  lang,
  currentHumanName,
  initialTab,
  initialTournamentSlug,
  feltThemeId = 'emerald',
  isCloudSignedIn = false,
  cupLeagues = [],
  savedTeamNames = [],
  availableRoster = [],
  onSaveCupLeague,
  onDeleteCupLeague,
  onPlaySoloCupMatch,
  onPlayMultiplayerCupMatch,
  onPlayPassAndPlayCupMatch,
  onDeleteCloudMatchLog,
  onClearHumanCareerStats,
  onFullFreshStart,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'standings' | 'cupLeague' | 'log'>(
    initialTab ?? 'standings'
  );
  const [selectedCupLeagueId, setSelectedCupLeagueId] = useState<string | null>(null);
  const [selectedLeague, setSelectedLeague] = useState<HumanLeagueId | null>(null);
  const [storeState, setStoreState] = useState<HumanStandingsStore>(() =>
    loadHumanStandingsStore()
  );
  const [matchLogs, setMatchLogs] = useState<MatchLogEntry[]>(() => loadMatchLogs());
  const [logModeFilter, setLogModeFilter] = useState<'all' | MatchLogMode>('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [sharingLogId, setSharingLogId] = useState<string | null>(null);
  const [selectedHuman, setSelectedHuman] = useState<string>(currentHumanName || 'You');
  const [confirmClearOpen, setConfirmClearOpen] = useState<boolean>(false);
  const [confirmFreshStartOpen, setConfirmFreshStartOpen] = useState<boolean>(false);
  const [freshStartBusy, setFreshStartBusy] = useState<boolean>(false);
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
      setMatchLogs(loadMatchLogs());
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
        setActiveTab('standings');
        setTournamentQuery(initialTournamentSlug);
        void handleLoadTournament(initialTournamentSlug);
      } else {
        setActiveTournament(null);
        if (initialTab) {
          setActiveTab(initialTab);
        }
      }
    }
  }, [open, currentHumanName, initialTab, initialTournamentSlug, handleLoadTournament]);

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

  const selectedHumanStarRank = useMemo(
    () => computeHumanStarRank(storeState, selectedHuman),
    [storeState, selectedHuman]
  );

  const filteredMatchLogs = useMemo(() => {
    if (logModeFilter === 'all') return matchLogs;
    return matchLogs.filter((entry) => entry.mode === logModeFilter);
  }, [matchLogs, logModeFilter]);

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
      const bundle = {
        ...storeState,
        matchLogs,
      };
      const dataStr =
        'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(bundle, null, 2));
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
        const parsed = JSON.parse(ev.target?.result as string) as Partial<HumanStandingsStore> & {
          matchLogs?: unknown[];
        };
        if (parsed && typeof parsed === 'object') {
          const { store } = sanitizeHumanStandingsStore(parsed);
          saveHumanStandingsStore(store);
          setStoreState(store);
          if (Array.isArray(parsed.matchLogs)) {
            const importedLogs = parsed.matchLogs
              .map((item) => sanitizeMatchLogEntry(item))
              .filter((item): item is MatchLogEntry => item !== null);
            const merged = mergeMatchLogs(loadMatchLogs(), importedLogs);
            saveMatchLogs(merged);
            setMatchLogs(merged);
          }
          flashNotice(
            fr
              ? 'Sauvegarde restaurée avec succès (classements et journal des parties).'
              : 'Backup restored (standings and match log).'
          );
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
    setMatchLogs([]);
    setExpandedLogId(null);
    sortedTeamsRef.current = [];
    sortedPlayersRef.current = [];
    setSelectedHuman(currentHumanName?.trim() || 'You');
    setConfirmClearOpen(false);
    onClearHumanCareerStats?.();
    flashNotice(
      fr
        ? 'Statistiques et journal des parties humaines effacés (les statistiques des bots IA sont intactes).'
        : 'Human standings and match log cleared (AI Bot Training stats remain untouched).'
    );
  };

  const handleDeleteMatchLogEntry = (matchId: string) => {
    const next = deleteMatchLogEntryLocal(matchId);
    setMatchLogs(next);
    if (expandedLogId === matchId) setExpandedLogId(null);
    onDeleteCloudMatchLog?.(matchId);
    flashNotice(fr ? 'Entrée supprimée du journal.' : 'Match removed from log.');
  };

  const handleSharePastScorecard = async (entry: MatchLogEntry) => {
    if (sharingLogId) return;
    setSharingLogId(entry.id);
    try {
      const result = await shareOrDownloadScorecard(
        matchLogEntryToScorecardInput(entry, lang, feltThemeId)
      );
      flashNotice(
        result === 'shared'
          ? fr
            ? 'Feuille de pointage partagée!'
            : 'Scorecard shared!'
          : fr
            ? 'Feuille de pointage enregistrée (PNG).'
            : 'Scorecard saved as PNG.'
      );
    } catch {
      flashNotice(
        fr ? 'Impossible de générer la feuille de pointage.' : 'Could not generate scorecard image.'
      );
    } finally {
      setSharingLogId(null);
    }
  };

  const handlePrint = () => {
    if (activeTab === 'cupLeague') {
      const target =
        cupLeagues.find((l) => l.id === selectedCupLeagueId) ?? cupLeagues[0] ?? null;
      if (target) {
        openAndPrintReportHtml(buildCupLeagueReportHtml(target, lang));
        return;
      }
    }
    if (activeTab === 'log') {
      const filterLabel =
        logModeFilter === 'all'
          ? fr
            ? 'Toutes les parties'
            : 'All Games'
          : logModeFilter === 'solo'
            ? fr
              ? 'Solo vs IA'
              : 'Solo vs AI'
            : logModeFilter === 'multiplayer'
              ? fr
                ? 'Multijoueur'
                : 'Multiplayer'
              : fr
                ? 'Tournois'
                : 'Tournaments';
      const html = buildMatchLogReportHtml(filteredMatchLogs, lang, filterLabel);
      openAndPrintReportHtml(html);
      return;
    }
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
        <div className="px-3 sm:px-4 py-2.5 sm:py-3.5 border-b border-white/10 flex items-center justify-between gap-2 bg-slate-950/75">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            {selectedLeague || activeTournament ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedLeague(null);
                  setActiveTournament(null);
                }}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-amber-300 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                aria-label={fr ? 'Retour aux ligues' : 'Back to leagues'}
              >
                <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            ) : (
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                <Trophy className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-[15px] sm:text-lg font-extrabold text-white truncate">
                {activeTournament ? (
                  activeTournament.name
                ) : selectedLeague ? (
                  leagueMeta[selectedLeague][fr ? 'fr' : 'en']
                ) : (
                  <>
                    <span className="sm:hidden">
                      {fr ? 'Classements' : 'Standings'}
                    </span>
                    <span className="hidden sm:inline">
                      {fr ? 'Classements Humain vs IA & Amis' : 'Human vs AI & Friends Standings'}
                    </span>
                  </>
                )}
              </h2>
              <p className="hidden sm:block text-[11px] text-slate-300 truncate">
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

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              className="sm:hidden w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0"
              title={
                isCloudSignedIn
                  ? fr
                    ? 'Synchronisé dans le nuage'
                    : 'Synced to Cloud Save'
                  : fr
                    ? 'Sauvegardé sur cet appareil'
                    : 'Saved on this device'
              }
              aria-label={
                isCloudSignedIn
                  ? fr
                    ? 'Synchronisé dans le nuage'
                    : 'Synced to Cloud Save'
                  : fr
                    ? 'Sauvegardé sur cet appareil'
                    : 'Saved on this device'
              }
            >
              <Cloud className={`w-3.5 h-3.5 ${isCloudSignedIn ? 'text-emerald-400' : 'text-slate-400'}`} />
            </span>
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[34px] px-2.5 sm:px-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title={fr ? 'Imprimer / Rapport PDF' : 'Print / PDF Report'}
              aria-label={fr ? 'Imprimer / PDF' : 'Print / PDF'}
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">PDF</span>
              <span className="hidden sm:inline">{fr ? 'Imprimer / PDF' : 'Print / PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[34px] min-h-[34px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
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

        {/* Primary View Tabs: Canasta Cup League | Standings | Match Log */}
        {selectedLeague === null && activeTournament === null && (
          <div className="px-3 sm:px-4 py-1.5 sm:py-2 border-b border-white/10 bg-slate-950/60 flex items-center justify-between gap-2">
            <div className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex rounded-xl bg-slate-900 border border-white/10 p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab('cupLeague')}
                className={`min-h-[32px] sm:min-h-[34px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  activeTab === 'cupLeague'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Trophy className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">
                  {fr ? 'Ligues' : 'Leagues'}
                  {cupLeagues.length > 0 ? ` (${cupLeagues.length})` : ''}
                </span>
                <span className="hidden sm:inline">
                  {fr ? 'Ligue Coupe Canasta' : 'Canasta Cup League'}
                  {cupLeagues.length > 0 ? ` (${cupLeagues.length})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('standings')}
                className={`min-h-[32px] sm:min-h-[34px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  activeTab === 'standings'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">{fr ? 'Carrière' : 'Career'}</span>
                <span className="hidden sm:inline">{fr ? 'Stats Carrière' : 'Career Stats'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMatchLogs(loadMatchLogs());
                  setActiveTab('log');
                }}
                className={`min-h-[32px] sm:min-h-[34px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  activeTab === 'log'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">
                  {fr ? 'Journal' : 'Log'} ({matchLogs.length})
                </span>
                <span className="hidden sm:inline">
                  {fr ? 'Journal' : 'Match Log'} ({matchLogs.length})
                </span>
              </button>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 shrink-0">
              <Cloud className={`w-3.5 h-3.5 ${isCloudSignedIn ? 'text-emerald-400' : 'text-slate-500'}`} />
              <span>
                {isCloudSignedIn
                  ? fr
                    ? 'Synchronisé dans le nuage'
                    : 'Synced to Cloud Save'
                  : fr
                    ? 'Sauvegardé sur cet appareil'
                    : 'Saved on this device'}
              </span>
            </div>
          </div>
        )}

        {/* Body */}
        {activeTab === 'cupLeague' && selectedLeague === null && activeTournament === null ? (
          <CanastaCupLeaguePanel
            lang={lang}
            leagues={cupLeagues}
            selectedLeagueId={selectedCupLeagueId}
            onSelectLeagueId={setSelectedCupLeagueId}
            savedTeamNames={savedTeamNames}
            availableRoster={availableRoster}
            currentHumanName={currentHumanName}
            onSaveLeague={(lg) => onSaveCupLeague?.(lg)}
            onDeleteLeague={(id) => onDeleteCupLeague?.(id)}
            onPlaySoloCupMatch={(ctx) => onPlaySoloCupMatch?.(ctx)}
            onPlayMultiplayerCupMatch={(ctx) => onPlayMultiplayerCupMatch?.(ctx)}
            onPlayPassAndPlayCupMatch={
              onPlayPassAndPlayCupMatch ? (ctx) => onPlayPassAndPlayCupMatch(ctx) : undefined
            }
            onNotify={flashNotice}
          />
        ) : activeTab === 'log' && selectedLeague === null && activeTournament === null ? (
          <div className="p-4 overflow-y-auto flex-1 space-y-3.5">
            {/* Mode Filter Bar */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'all' as const, en: 'All Games', fr: 'Toutes' },
                    { id: 'solo' as const, en: 'Solo vs AI', fr: 'Solo vs IA' },
                    { id: 'multiplayer' as const, en: 'Multiplayer', fr: 'Multijoueur' },
                    { id: 'tournament' as const, en: 'Tournaments', fr: 'Tournois' },
                  ] as const
                ).map((tab) => {
                  const count =
                    tab.id === 'all'
                      ? matchLogs.length
                      : matchLogs.filter((m) => m.mode === tab.id).length;
                  const active = logModeFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLogModeFilter(tab.id)}
                      className={`min-h-[32px] px-3 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                          : 'bg-slate-950/70 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {fr ? tab.fr : tab.en} ({count})
                    </button>
                  );
                })}
              </div>
              <div className="text-[11px] text-slate-400">
                {fr
                  ? 'Cliquez sur une partie pour voir chaque manche ou partager sa feuille de pointage.'
                  : 'Tap any match for full round details or to re-share its scorecard image.'}
              </div>
            </div>

            {filteredMatchLogs.length === 0 ? (
              <div className="rounded-2xl bg-slate-950/70 border border-white/10 p-8 text-center space-y-2">
                <ClipboardList className="w-8 h-8 text-slate-500 mx-auto" />
                <div className="text-sm font-extrabold text-slate-200">
                  {fr ? 'Aucune partie enregistrée dans ce filtre' : 'No completed matches logged here yet'}
                </div>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  {fr
                    ? 'Chaque partie terminée (Solo vs IA, Multijoueur entre amis ou Tournoi) est automatiquement enregistrée avec tous les pointages, Canastas, Coupes 22 et détails de manches.'
                    : 'Every finished match (Solo vs AI, Friends Multiplayer, or Tournament) is automatically saved here with full scores, Canastas, Cut-22 bonuses, and round-by-round details.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredMatchLogs.map((entry) => {
                  const isExpanded = expandedLogId === entry.id;
                  const dateLabel = new Date(entry.playedAtMs).toLocaleString(
                    fr ? 'fr-CA' : 'en-CA',
                    {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    }
                  );
                  const modeBadgeText =
                    entry.mode === 'tournament'
                      ? `${fr ? 'Tournoi' : 'Tournament'}${entry.tournamentName ? ` · ${entry.tournamentName}` : ''}`
                      : entry.mode === 'multiplayer'
                        ? `${fr ? 'Multijoueur' : 'Multiplayer'}${entry.roomCode ? ` · ${entry.roomCode}` : ''}`
                        : `Solo · ${leagueMeta[entry.leagueId][fr ? 'shortFr' : 'shortEn']}`;
                  const modeBadgeClass =
                    entry.mode === 'tournament'
                      ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                      : entry.mode === 'multiplayer'
                        ? 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200'
                        : 'bg-purple-500/20 border-purple-400/45 text-purple-200';
                  const outcomeLabel =
                    entry.winnerTeamId === 'tie'
                      ? fr
                        ? 'NUL'
                        : 'TIE'
                      : entry.myWon
                        ? fr
                          ? 'VICTOIRE'
                          : 'WIN'
                        : fr
                          ? 'DÉFAITE'
                          : 'LOSS';
                  const outcomeClass =
                    entry.winnerTeamId === 'tie'
                      ? 'bg-slate-600/40 border-slate-400/40 text-slate-200'
                      : entry.myWon
                        ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                        : 'bg-rose-500/20 border-rose-400/45 text-rose-200';

                  return (
                    <div
                      key={entry.id}
                      className="rounded-2xl bg-slate-950/80 border border-white/10 overflow-hidden shadow-md"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedLogId(isExpanded ? null : entry.id)}
                        className="w-full p-3.5 text-left hover:bg-white/[0.03] transition-colors cursor-pointer space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[10px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-md border ${outcomeClass}`}
                            >
                              {outcomeLabel}
                            </span>
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${modeBadgeClass}`}
                            >
                              {modeBadgeText}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-400">
                              {entry.roundsPlayed} {fr ? 'manches' : 'rounds'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <span>{dateLabel}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-amber-300" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div
                            className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${
                              entry.winnerTeamId === 'team1'
                                ? 'bg-amber-500/10 border-amber-400/45'
                                : 'bg-slate-900/80 border-white/10'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-orange-300 truncate">
                                {entry.winnerTeamId === 'team1' ? '🏆 ' : ''}
                                {entry.team1Name}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">
                                ♦ {entry.team1Pure} {fr ? 'Pur.' : 'Pure'} · ♠ {entry.team1Impure}{' '}
                                {fr ? 'Imp.' : 'Imp'}
                                {entry.team1Cut22 > 0 ? ` · 22×${entry.team1Cut22}` : ''}
                                {entry.team1Classiques > 0 ? ` · ★${entry.team1Classiques}` : ''}
                              </div>
                            </div>
                            <div className="text-base font-extrabold font-mono-num text-white shrink-0">
                              {entry.team1Score.toLocaleString()}
                            </div>
                          </div>

                          <div
                            className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${
                              entry.winnerTeamId === 'team2'
                                ? 'bg-amber-500/10 border-amber-400/45'
                                : 'bg-slate-900/80 border-white/10'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-purple-300 truncate">
                                {entry.winnerTeamId === 'team2' ? '🏆 ' : ''}
                                {entry.team2Name}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">
                                ♦ {entry.team2Pure} {fr ? 'Pur.' : 'Pure'} · ♠ {entry.team2Impure}{' '}
                                {fr ? 'Imp.' : 'Imp'}
                                {entry.team2Cut22 > 0 ? ` · 22×${entry.team2Cut22}` : ''}
                                {entry.team2Classiques > 0 ? ` · ★${entry.team2Classiques}` : ''}
                              </div>
                            </div>
                            <div className="text-base font-extrabold font-mono-num text-white shrink-0">
                              {entry.team2Score.toLocaleString()}
                            </div>
                          </div>
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-3.5 pb-3.5 pt-2 border-t border-white/10 bg-slate-900/60 space-y-3">
                          {/* Players Roster */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {entry.players.map((pl, idx) => (
                              <div
                                key={`${entry.id}_pl_${idx}`}
                                className="rounded-lg bg-slate-950/80 border border-white/10 px-2.5 py-1.5 text-[11px]"
                              >
                                <div className="font-extrabold text-white truncate">{pl.name}</div>
                                <div className="text-[10px] text-slate-400">
                                  {pl.isHuman ? (fr ? 'Humain' : 'Human') : pl.skillLevel} ·{' '}
                                  {pl.teamId === 'team1' ? 'T1' : 'T2'}
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Round-by-Round Table */}
                          <div className="rounded-xl bg-slate-950/85 border border-white/10 overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[480px] text-[11px] font-mono-num">
                              <thead>
                                <tr className="border-b border-white/10 text-[10px] uppercase text-slate-400 font-sans">
                                  <th className="py-2 px-2.5">{fr ? 'Manche' : 'Round'}</th>
                                  <th className="py-2 px-2.5">{fr ? 'Sortie' : 'Went Out'}</th>
                                  <th className="py-2 px-2.5 text-right text-orange-300">
                                    {fr ? 'Équipe 1' : 'Team 1'}
                                  </th>
                                  <th className="py-2 px-2.5 text-right text-purple-300">
                                    {fr ? 'Équipe 2' : 'Team 2'}
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/5">
                                {entry.rounds.map((r) => (
                                  <tr key={`${entry.id}_r_${r.roundNumber}`}>
                                    <td className="py-2 px-2.5 font-sans font-bold text-slate-200">
                                      R{r.roundNumber}
                                      {r.cut22Players.length > 0 && (
                                        <span className="ml-1.5 text-[10px] text-indigo-300">
                                          22: {r.cut22Players.join(', ')}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2 px-2.5 font-sans text-slate-300">
                                      {r.wentOutPlayerName}
                                      {r.finishReason === 'decks_exhausted'
                                        ? fr
                                          ? ' (pioches vides)'
                                          : ' (decks empty)'
                                        : ''}
                                    </td>
                                    <td className="py-2 px-2.5 text-right">
                                      <div
                                        className={
                                          r.team1.roundTotal >= 0
                                            ? 'font-extrabold text-emerald-300'
                                            : 'font-extrabold text-rose-300'
                                        }
                                      >
                                        {r.team1.roundTotal >= 0 ? '+' : ''}
                                        {r.team1.roundTotal.toLocaleString()}
                                      </div>
                                      <div className="text-[10px] text-slate-400">
                                        ♦{r.team1.pureCount} ♠{r.team1.impureCount}
                                        {r.team1.isClassique ? ' ★' : ''}
                                      </div>
                                    </td>
                                    <td className="py-2 px-2.5 text-right">
                                      <div
                                        className={
                                          r.team2.roundTotal >= 0
                                            ? 'font-extrabold text-emerald-300'
                                            : 'font-extrabold text-rose-300'
                                        }
                                      >
                                        {r.team2.roundTotal >= 0 ? '+' : ''}
                                        {r.team2.roundTotal.toLocaleString()}
                                      </div>
                                      <div className="text-[10px] text-slate-400">
                                        ♦{r.team2.pureCount} ♠{r.team2.impureCount}
                                        {r.team2.isClassique ? ' ★' : ''}
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {/* Card Action Bar */}
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <button
                              type="button"
                              disabled={sharingLogId === entry.id}
                              onClick={() => void handleSharePastScorecard(entry)}
                              className="min-h-[34px] px-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>
                                {sharingLogId === entry.id
                                  ? fr
                                    ? 'Préparation...'
                                    : 'Preparing...'
                                  : fr
                                    ? 'Partager Feuille de Pointage'
                                    : 'Share Scorecard Image'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMatchLogEntry(entry.id)}
                              className="min-h-[34px] px-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{fr ? 'Supprimer' : 'Delete'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : selectedLeague === null && activeTournament === null ? (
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

              <HumanStarRankBadge
                rank={selectedHumanStarRank}
                lang={lang}
                size="md"
              />

              <div className="rounded-xl bg-slate-950/80 border border-white/10 overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[740px]">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400">
                      <th className="py-2.5 px-3 font-extrabold">
                        {fr ? 'Niveau IA' : 'Opponent Level'}
                      </th>
                      <th className="py-2.5 px-2 text-right font-extrabold">GP</th>
                      <th className="py-2.5 px-2 text-right font-extrabold">{fr ? 'V' : 'W'}</th>
                      <th className="py-2.5 px-2 text-right font-extrabold text-teal-300">{fr ? 'VP' : 'OTW'}</th>
                      <th className="py-2.5 px-2 text-right font-extrabold">{fr ? 'D' : 'L'}</th>
                      <th className="py-2.5 px-2 text-right font-extrabold text-amber-200">{fr ? 'DP' : 'OTL'}</th>
                      <th className="py-2.5 px-2 text-right font-extrabold text-amber-300">PTS</th>
                      <th className="py-2.5 px-2 text-right font-extrabold">
                        {fr ? '% Vic.' : 'Win %'}
                      </th>
                      <th className="py-2.5 px-2 text-right font-extrabold">
                        {fr ? 'Moy. Pts' : 'Avg Pts'}
                      </th>
                      <th className="py-2.5 px-2 text-right font-extrabold">
                        {fr ? 'Coupes 22' : 'Cut 22'}
                      </th>
                      <th className="py-2.5 px-2 text-right font-extrabold">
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
                          <td className="py-2.5 px-2 text-right text-slate-200">
                            {played ? row.matchesPlayed : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right text-emerald-300 font-bold">
                            {played ? row.matchesRegWon : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right text-teal-300 font-bold">
                            {played ? row.matchesOTWon : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right text-rose-300">
                            {played ? row.matchesRegLost : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right text-amber-200">
                            {played ? row.matchesOTLost : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-black text-amber-300">
                            {played ? row.hockeyPts : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-extrabold text-emerald-300">
                            {played ? `${row.winRate}%` : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right text-purple-300">
                            {played ? row.avgPointsPerMatch.toLocaleString() : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right text-indigo-300">
                            {played ? row.cut22Count : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right text-amber-200">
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
                      <td className="py-2.5 px-2 text-right text-white">
                        {comparison.overall.matchesPlayed}
                      </td>
                      <td className="py-2.5 px-2 text-right text-emerald-300">
                        {comparison.overall.matchesRegWon}
                      </td>
                      <td className="py-2.5 px-2 text-right text-teal-300">
                        {comparison.overall.matchesOTWon}
                      </td>
                      <td className="py-2.5 px-2 text-right text-rose-300">
                        {comparison.overall.matchesRegLost}
                      </td>
                      <td className="py-2.5 px-2 text-right text-amber-200">
                        {comparison.overall.matchesOTLost}
                      </td>
                      <td className="py-2.5 px-2 text-right font-black text-amber-300">
                        {comparison.overall.hockeyPts}
                      </td>
                      <td className="py-2.5 px-2 text-right text-emerald-300">
                        {comparison.overall.matchesPlayed > 0
                          ? `${comparison.overall.winRate}%`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right text-purple-200">
                        {comparison.overall.matchesPlayed > 0
                          ? comparison.overall.avgPointsPerMatch.toLocaleString()
                          : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right text-indigo-200">
                        {comparison.overall.cut22Count}
                      </td>
                      <td className="py-2.5 px-2 text-right text-amber-300">
                        {comparison.overall.canastasPure} / {comparison.overall.canastasImpure}
                      </td>
                      <td className="py-2.5 px-3 text-right text-sky-200">
                        {comparison.overall.footOpensCount} / {comparison.overall.footBonuses}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="text-[11px] text-slate-400">
                {fr
                  ? 'Barème LNH : V (≤4 manches) = 2 pts · VP (manche 5+) = 2 pts · DP = 1 pt · D = 0 pt'
                  : 'NHL Standings: W (≤4 rounds) = 2 pts · OTW (Round 5+) = 2 pts · OTL = 1 pt · L = 0 pts'}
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
                      onClick={() => {
                        setConfirmClearOpen(true);
                        setConfirmFreshStartOpen(false);
                      }}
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
                  {onFullFreshStart && !confirmFreshStartOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmFreshStartOpen(true);
                        setConfirmClearOpen(false);
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{fr ? 'Nouveau Départ' : 'Start Fresh'}</span>
                    </button>
                  )}
                  {onFullFreshStart && confirmFreshStartOpen && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={freshStartBusy}
                        onClick={async () => {
                          setFreshStartBusy(true);
                          try {
                            await onFullFreshStart({ includeHumanProfiles: false });
                            const empty = createEmptyHumanStandingsStore();
                            saveHumanStandingsStore(empty);
                            setStoreState(empty);
                            setMatchLogs([]);
                            setSelectedLeague(null);
                            setActiveTournament(null);
                            setConfirmFreshStartOpen(false);
                            flashNotice(
                              fr
                                ? 'Nouveau départ terminé : stats, historiques, ligues et anciennes équipes bots réinitialisés.'
                                : 'Fresh start complete: all stats, match logs, Cup Leagues, and old bot teams cleared.'
                            );
                          } finally {
                            setFreshStartBusy(false);
                          }
                        }}
                        className="min-h-[34px] px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {freshStartBusy
                            ? fr
                              ? 'Réinitialisation...'
                              : 'Resetting...'
                            : fr
                              ? 'Confirmer Nouveau Départ'
                              : 'Confirm Fresh Start'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={freshStartBusy}
                        onClick={() => setConfirmFreshStartOpen(false)}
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
              {confirmFreshStartOpen && (
                <div className="rounded-xl px-3 py-2 bg-amber-500/10 border border-amber-400/35 text-[11px] text-amber-100 font-semibold">
                  {fr
                    ? 'Efface toutes les statistiques, historiques de matchs, Ligues Coupe Canasta, stats des bots IA et anciennes équipes bots (local et Cloud Save), tout en conservant vos joueurs humains.'
                    : 'Clears all standings, match logs, Cup Leagues, AI bot training stats, and old saved bot teams (locally and in Cloud Save), while keeping your Human players.'}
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
