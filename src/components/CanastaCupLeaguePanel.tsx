import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Calendar,
  Check,
  ChevronRight,
  FastForward,
  Lock,
  Play,
  Plus,
  Printer,
  Smartphone,
  Trash2,
  Trophy,
  Users,
  Wifi,
} from 'lucide-react';
import { BotSkillLevel, Language } from '../types/canasta';
import { PlayerRosterEntry } from '../data/players';
import { SavedTeamName } from '../data/savedTeams';
import {
  ActiveCupMatchContext,
  CupLeagueDivision,
  CupLeagueSeason,
  CupLeagueTeam,
  CupPlayoffSeries,
  CupPlayoffSeriesBestOf,
  CupRegularFixture,
  QUICK_LEAGUE_DEFAULTS,
  QUICK_LEAGUE_DIFFICULTIES,
  advanceSequentialBotFixtures,
  advanceSequentialBotPlayoffGames,
  buildCupLeagueReportHtml,
  buildDefaultCupTeams,
  computeHockeyStandings,
  createCupLeagueSeason,
  createDefaultQuickGameLeague,
  ensureQuickGameLeagueForDifficulty,
  findQuickLeagueForDifficulty,
  getBlockingMatchdayForBotFixture,
  getCupLeagueDivision,
  getNextHumanCupMatchContext,
  getQuickDifficultyLabel,
  getQuickLeagueDifficulty,
  hasHumanTeamsInLeague,
  isBotFixtureUnlocked,
  isBotPlayoffGameUnlocked,
  isHumanInvolvedFixture,
  isQuickGameLeague,
  isRegularSeasonComplete,
  recordPlayoffGameResult,
  recordRegularFixtureResult,
  saveLastQuickDifficulty,
  simulateBotRegularFixtures,
  simulateRimouskiCupMatch,
  startPlayoffsForLeague,
  validateCupLeagueTeams,
} from '../data/cupLeague';
import { openAndPrintReportHtml } from '../data/reportHtml';

export interface CanastaCupLeaguePanelProps {
  lang: Language;
  leagues: readonly CupLeagueSeason[];
  selectedLeagueId: string | null;
  onSelectLeagueId: (id: string | null) => void;
  savedTeamNames: readonly SavedTeamName[];
  availableRoster: readonly PlayerRosterEntry[];
  currentHumanName?: string;
  onSaveLeague: (league: CupLeagueSeason) => void;
  onDeleteLeague: (leagueId: string) => void;
  onPlaySoloCupMatch: (ctx: ActiveCupMatchContext) => void;
  onPlayMultiplayerCupMatch: (ctx: ActiveCupMatchContext) => void;
  onPlayPassAndPlayCupMatch?: (ctx: ActiveCupMatchContext) => void;
  onNotify?: (msg: string) => void;
}

export const CanastaCupLeaguePanel: React.FC<CanastaCupLeaguePanelProps> = ({
  lang,
  leagues,
  selectedLeagueId,
  onSelectLeagueId,
  savedTeamNames,
  availableRoster,
  currentHumanName,
  onSaveLeague,
  onDeleteLeague,
  onPlaySoloCupMatch,
  onPlayMultiplayerCupMatch,
  onPlayPassAndPlayCupMatch,
  onNotify,
}) => {
  const fr = lang === 'fr';
  const defaultLeagueNameFor = (div: CupLeagueDivision): string => {
    const yr = new Date().getFullYear();
    if (div === 'friends') {
      return fr ? `Championnat Amis ${yr}` : `Friends Championship ${yr}`;
    }
    return fr ? `Ligue Solo Canasta ${yr}` : `Solo Canasta Cup ${yr}`;
  };

  const initialSelectedLeague = selectedLeagueId
    ? leagues.find((l) => l.id === selectedLeagueId) ?? leagues[0] ?? null
    : leagues[0] ?? null;

  const [activeDivision, setActiveDivision] = useState<CupLeagueDivision>(() =>
    initialSelectedLeague ? getCupLeagueDivision(initialSelectedLeague) : 'solo'
  );
  const [creating, setCreating] = useState<boolean>(leagues.length === 0);
  const [subView, setSubView] = useState<'standings' | 'schedule' | 'playoffs'>('standings');
  const [scheduleFilter, setScheduleFilter] = useState<'all' | 'upcoming' | 'completed'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Manual score entry state (keyed by fixtureId or seriesId)
  const [manualScoreKey, setManualScoreKey] = useState<string | null>(null);
  const [manualHomeScore, setManualHomeScore] = useState<string>('');
  const [manualAwayScore, setManualAwayScore] = useState<string>('');

  // League Creation Form state
  const [draftDivision, setDraftDivision] = useState<CupLeagueDivision>('solo');
  const [draftName, setDraftName] = useState<string>(() => defaultLeagueNameFor('solo'));
  const [draftTeamCount, setDraftTeamCount] = useState<2 | 4 | 6 | 8>(QUICK_LEAGUE_DEFAULTS.teamCount);
  const [draftMatchesPerTeam, setDraftMatchesPerTeam] = useState<number>(
    QUICK_LEAGUE_DEFAULTS.matchesPerTeam
  );
  const [draftPlayoffTeams, setDraftPlayoffTeams] = useState<2 | 4>(
    QUICK_LEAGUE_DEFAULTS.playoffTeamCount
  );
  const [draftPlayoffBestOf, setDraftPlayoffBestOf] = useState<CupPlayoffSeriesBestOf>(
    QUICK_LEAGUE_DEFAULTS.playoffBestOf
  );
  const [draftBotBalanceMode, setDraftBotBalanceMode] = useState<'default' | 'balanced'>('default');
  const [draftTeams, setDraftTeams] = useState<CupLeagueTeam[]>(() =>
    buildDefaultCupTeams(
      QUICK_LEAGUE_DEFAULTS.teamCount,
      savedTeamNames,
      availableRoster,
      currentHumanName,
      'solo',
      undefined,
      'default'
    )
  );
  const [draftError, setDraftError] = useState<string | null>(null);

  const soloLeagues = useMemo(
    () => leagues.filter((l) => getCupLeagueDivision(l) === 'solo'),
    [leagues]
  );
  const friendsLeagues = useMemo(
    () => leagues.filter((l) => getCupLeagueDivision(l) === 'friends'),
    [leagues]
  );
  const divisionLeagues = activeDivision === 'friends' ? friendsLeagues : soloLeagues;

  // Sync activeDivision when parent explicitly selects a league (e.g. returning from a match)
  useEffect(() => {
    if (!selectedLeagueId) return;
    const found = leagues.find((l) => l.id === selectedLeagueId);
    if (found) {
      setActiveDivision(getCupLeagueDivision(found));
    }
  }, [selectedLeagueId, leagues]);

  const activeLeague = useMemo(() => {
    if (divisionLeagues.length === 0) return null;
    if (selectedLeagueId) {
      const found = divisionLeagues.find((l) => l.id === selectedLeagueId);
      if (found) return found;
    }
    return divisionLeagues[0];
  }, [divisionLeagues, selectedLeagueId]);

  const standings = useMemo(
    () => (activeLeague ? computeHockeyStandings(activeLeague) : []),
    [activeLeague]
  );

  const teamById = useMemo(() => {
    const map = new Map<string, CupLeagueTeam>();
    if (activeLeague) {
      for (const t of activeLeague.teams) map.set(t.id, t);
    }
    return map;
  }, [activeLeague]);

  const rosterNames = useMemo(
    () => availableRoster.map((r) => r.name.trim()).filter(Boolean),
    [availableRoster]
  );

  const handleSelectDivision = (nextDiv: CupLeagueDivision) => {
    setActiveDivision(nextDiv);
    setConfirmDeleteId(null);
    setManualScoreKey(null);
    setCreating(false);
    const list = nextDiv === 'friends' ? friendsLeagues : soloLeagues;
    onSelectLeagueId(list[0]?.id ?? null);
  };

  const handleCreateQuickGameSeason = (targetDifficulty?: BotSkillLevel) => {
    const level: BotSkillLevel =
      targetDifficulty ?? (activeLeague ? getQuickLeagueDifficulty(activeLeague) : null) ?? 'beginner';
    const existingSameLevelCount = leagues.filter((l) => {
      const d = getQuickLeagueDifficulty(l);
      if (d === level) return true;
      return level === 'beginner' && isQuickGameLeague(l) && d === null;
    }).length;
    const created = createDefaultQuickGameLeague({
      lang,
      savedTeams: savedTeamNames,
      availableRoster,
      currentHumanName,
      difficulty: level,
      seasonNumber: existingSameLevelCount + 1,
    });
    saveLastQuickDifficulty(level);
    onSaveLeague(created);
    setActiveDivision('solo');
    onSelectLeagueId(created.id);
    setCreating(false);
    setSubView('standings');
    onNotify?.(
      fr
        ? `Nouvelle ${created.name} créée (8 équipes · 12 matchs · Top 4, 3 de 5) !`
        : `${created.name} created (8 teams · 12 games · Top 4 Best of 5)!`
    );
  };

  const handleSelectQuickLevel = (level: BotSkillLevel) => {
    saveLastQuickDifficulty(level);
    setConfirmDeleteId(null);
    setManualScoreKey(null);
    setCreating(false);
    setActiveDivision('solo');
    setSubView('standings');

    const existing = findQuickLeagueForDifficulty(leagues, level, { includeCompleted: true });
    if (existing) {
      onSelectLeagueId(existing.id);
      return;
    }

    const ensured = ensureQuickGameLeagueForDifficulty(leagues, level, {
      lang,
      savedTeams: savedTeamNames,
      availableRoster,
      currentHumanName,
    });
    onSaveLeague(ensured.league);
    onSelectLeagueId(ensured.league.id);
  };

  const renderQuickLevelBar = () => {
    if (activeDivision !== 'solo') return null;
    const activeQuickDiff =
      activeLeague && isQuickGameLeague(activeLeague)
        ? getQuickLeagueDifficulty(activeLeague) ?? 'beginner'
        : null;

    const pillStyles: Record<BotSkillLevel, { active: string; idle: string }> = {
      beginner: {
        active: 'bg-emerald-400 text-slate-950 border-emerald-300 shadow-sm',
        idle: 'bg-slate-950/75 text-emerald-200 border-emerald-400/30 hover:bg-emerald-950/60',
      },
      intermediate: {
        active: 'bg-sky-400 text-slate-950 border-sky-300 shadow-sm',
        idle: 'bg-slate-950/75 text-sky-200 border-sky-400/30 hover:bg-sky-950/60',
      },
      expert: {
        active: 'bg-purple-400 text-slate-950 border-purple-300 shadow-sm',
        idle: 'bg-slate-950/75 text-purple-200 border-purple-400/30 hover:bg-purple-950/60',
      },
      guru: {
        active: 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm',
        idle: 'bg-slate-950/75 text-amber-200 border-amber-400/30 hover:bg-amber-950/60',
      },
    };

    return (
      <div
        data-testid="quick-standings-level-bar"
        className="rounded-xl bg-slate-950/65 border border-white/10 p-1.5 sm:p-2 space-y-1 sm:space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2 px-1 text-[10px] sm:text-[10.5px] font-bold text-slate-400">
          <span className="uppercase tracking-wider whitespace-nowrap">
            {fr ? 'Classements Rapides' : 'Quick Standings'}
          </span>
          <span className="font-mono-num text-slate-500 whitespace-nowrap">
            {fr ? '8 éq. · 12 matchs' : '8 Teams · 12 Games'}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
          {QUICK_LEAGUE_DIFFICULTIES.map((level) => {
            const leagueForLevel = findQuickLeagueForDifficulty(leagues, level, {
              includeCompleted: true,
            });
            const isSelected = activeQuickDiff === level;
            const humanRow = leagueForLevel
              ? computeHockeyStandings(leagueForLevel).find((r) => r.team.type === 'human')
              : null;
            const progressTag = !leagueForLevel
              ? fr
                ? 'Nouveau'
                : 'New'
              : leagueForLevel.status === 'COMPLETED'
                ? fr
                  ? 'Coupe ✓'
                  : 'Cup ✓'
                : leagueForLevel.status === 'PLAYOFFS'
                  ? fr
                    ? 'Séries'
                    : 'Playoffs'
                  : `${humanRow?.gp ?? 0}/${leagueForLevel.matchesPerTeam}`;
            const fullLabel = getQuickDifficultyLabel(level, lang);
            const compactLabel =
              level === 'intermediate' ? (fr ? 'Interm.' : 'Interm.') : fullLabel;

            return (
              <button
                key={level}
                type="button"
                data-testid={`standings-quick-level-${level}`}
                onClick={() => handleSelectQuickLevel(level)}
                aria-pressed={isSelected}
                title={fullLabel}
                className={`min-h-[36px] sm:min-h-[40px] px-1 py-1 sm:py-1.5 rounded-lg border text-center flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isSelected ? pillStyles[level].active : pillStyles[level].idle
                }`}
              >
                <span className="text-[11px] sm:text-xs font-extrabold leading-tight sm:hidden">
                  {compactLabel}
                </span>
                <span className="text-[11px] sm:text-xs font-extrabold leading-tight hidden sm:inline">
                  {fullLabel}
                </span>
                <span
                  className={`text-[9.5px] font-mono-num leading-none ${
                    isSelected ? 'text-slate-900/80 font-bold' : 'text-slate-400'
                  }`}
                >
                  {progressTag}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const openCreator = (targetDivision?: CupLeagueDivision) => {
    const div = targetDivision ?? activeDivision;
    const isSolo = div === 'solo';
    const count: 2 | 4 | 6 | 8 = isSolo ? QUICK_LEAGUE_DEFAULTS.teamCount : 4;
    setDraftDivision(div);
    setDraftName(defaultLeagueNameFor(div));
    setDraftTeamCount(count);
    setDraftMatchesPerTeam(isSolo ? QUICK_LEAGUE_DEFAULTS.matchesPerTeam : 6);
    setDraftPlayoffTeams(4);
    setDraftPlayoffBestOf(isSolo ? QUICK_LEAGUE_DEFAULTS.playoffBestOf : 3);
    setDraftBotBalanceMode('default');
    setDraftTeams(
      buildDefaultCupTeams(
        count,
        savedTeamNames,
        availableRoster,
        currentHumanName,
        div,
        undefined,
        'default'
      )
    );
    setDraftError(null);
    setCreating(true);
  };

  const handleChangeDraftDivision = (nextDiv: CupLeagueDivision) => {
    if (nextDiv === draftDivision) return;
    const prevDefault = defaultLeagueNameFor(draftDivision);
    setDraftDivision(nextDiv);
    if (!draftName.trim() || draftName.trim() === prevDefault) {
      setDraftName(defaultLeagueNameFor(nextDiv));
    }
    setDraftTeams(
      buildDefaultCupTeams(
        draftTeamCount,
        savedTeamNames,
        availableRoster,
        currentHumanName,
        nextDiv,
        undefined,
        draftBotBalanceMode
      )
    );
    setDraftError(null);
  };

  const handleChangeDraftTeamCount = (nextCount: 2 | 4 | 6 | 8) => {
    setDraftTeamCount(nextCount);
    if (nextCount < 4) setDraftPlayoffTeams(2);
    setDraftTeams(
      buildDefaultCupTeams(
        nextCount,
        savedTeamNames,
        availableRoster,
        currentHumanName,
        draftDivision,
        undefined,
        draftBotBalanceMode
      )
    );
    setDraftError(null);
  };

  const handleChangeDraftBotBalanceMode = (mode: 'default' | 'balanced') => {
    setDraftBotBalanceMode(mode);
    setDraftTeams(
      buildDefaultCupTeams(
        draftTeamCount,
        savedTeamNames,
        availableRoster,
        currentHumanName,
        draftDivision,
        undefined,
        mode
      )
    );
    setDraftError(null);
  };

  const handleUpdateDraftTeam = (
    idx: number,
    patch: Partial<Pick<CupLeagueTeam, 'name' | 'type'>>
  ) => {
    setDraftTeams((prev) =>
      prev.map((team, i) => {
        if (i !== idx) {
          // In Solo Practice League, only 1 team can be Human
          if (draftDivision === 'solo' && patch.type === 'human' && team.type === 'human') {
            return { ...team, type: 'bot' };
          }
          return team;
        }
        const safeType =
          draftDivision === 'friends'
            ? 'human'
            : patch.type ?? team.type;
        return { ...team, ...patch, type: safeType };
      })
    );
    setDraftError(null);
  };

  const handleAssignDraftPlayer = (teamIdx: number, slot: 0 | 1, newPlayerName: string) => {
    const clean = newPlayerName.trim();
    if (!clean) return;
    setDraftTeams((prev) => {
      const next = prev.map((t) => ({
        ...t,
        players: [t.players[0], t.players[1]] as [string, string],
      }));
      const prevPlayer = next[teamIdx].players[slot];
      const targetNorm = clean.toLowerCase();

      // If chosen player is already assigned somewhere else in this league, cleanly swap them!
      for (let ti = 0; ti < next.length; ti++) {
        for (const sl of [0, 1] as const) {
          if (ti === teamIdx && sl === slot) continue;
          if (next[ti].players[sl].trim().toLowerCase() === targetNorm) {
            next[ti].players[sl] = prevPlayer;
          }
        }
      }
      next[teamIdx].players[slot] = clean;
      return next;
    });
    setDraftError(null);
  };

  const handleApplySavedTeamToDraft = (teamIdx: number, savedTeamId: string) => {
    const found = savedTeamNames.find((st) => st.id === savedTeamId);
    if (!found) return;
    setDraftTeams((prev) => {
      const next = prev.map((t) => ({
        ...t,
        players: [t.players[0], t.players[1]] as [string, string],
      }));
      next[teamIdx].name = found.name;
      // Preserve the division's team type rule (Friends = always human; Solo = slot #0 human / bots elsewhere)
      next[teamIdx].type =
        draftDivision === 'friends'
          ? 'human'
          : teamIdx === 0 && found.category === 'human'
            ? 'human'
            : next[teamIdx].type;

      // Apply up to 2 saved members, swapping cleanly if already used on another team
      found.memberNames.slice(0, 2).forEach((member, slotIdx) => {
        const slot = slotIdx as 0 | 1;
        const clean = member.trim();
        if (!clean) return;
        const prevPlayer = next[teamIdx].players[slot];
        const norm = clean.toLowerCase();
        for (let ti = 0; ti < next.length; ti++) {
          for (const sl of [0, 1] as const) {
            if (ti === teamIdx && sl === slot) continue;
            if (next[ti].players[sl].trim().toLowerCase() === norm) {
              next[ti].players[sl] = prevPlayer;
            }
          }
        }
        next[teamIdx].players[slot] = clean;
      });
      return next;
    });
    setDraftError(null);
  };

  const handleCreateLeague = () => {
    const validation = validateCupLeagueTeams(draftName, draftTeams, draftDivision);
    if (!validation.ok) {
      if (validation.reason === 'empty_league_name') {
        setDraftError(fr ? 'Entrez un nom de ligue ou saison.' : 'Enter a league or season name.');
      } else if (validation.reason === 'duplicate_team_name') {
        setDraftError(
          fr
            ? `Nom d’équipe en double : ${validation.conflictNames?.join(', ')}.`
            : `Duplicate team name: ${validation.conflictNames?.join(', ')}.`
        );
      } else if (validation.reason === 'duplicate_player_across_teams') {
        setDraftError(
          fr
            ? `Chaque joueur ne peut jouer que dans une seule équipe : ${validation.conflictNames?.join(', ')}.`
            : `Each player can only belong to one team in the league: ${validation.conflictNames?.join(', ')}.`
        );
      } else if (validation.reason === 'solo_max_one_human_team') {
        setDraftError(
          fr
            ? 'Une Ligue Solo ne peut contenir qu’une seule équipe humaine (les matchs Humains vs Humains sont séparés dans Championnat Amis).'
            : 'A Solo Practice League can have at most 1 Human team (use Friends Championship for Humans vs Humans).'
        );
      } else if (validation.reason === 'friends_requires_all_human_teams') {
        setDraftError(
          fr
            ? 'Un Championnat Amis est réservé aux équipes humaines uniquement.'
            : 'A Friends Championship is for Human teams only.'
        );
      } else {
        setDraftError(
          fr
            ? 'Vérifiez que chaque équipe a un nom et 2 joueurs assignés.'
            : 'Make sure every team has a name and 2 assigned players.'
        );
      }
      return;
    }

    const created = createCupLeagueSeason({
      name: draftName,
      teams: draftTeams,
      matchesPerTeam: draftMatchesPerTeam,
      playoffTeamCount: draftTeamCount >= 4 ? draftPlayoffTeams : 2,
      playoffBestOf: draftPlayoffBestOf,
    });
    onSaveLeague(created);
    setActiveDivision(getCupLeagueDivision(created));
    onSelectLeagueId(created.id);
    setCreating(false);
    setSubView('standings');
    onNotify?.(
      fr
        ? `Saison « ${created.name} » lancée (${created.regularFixtures.length} matchs au calendrier) !`
        : `Season "${created.name}" created (${created.regularFixtures.length} scheduled matches)!`
    );
  };

  const buildMatchContext = (
    league: CupLeagueSeason,
    stage: 'REGULAR' | 'PLAYOFF',
    fixtureOrSeriesId: string,
    home: CupLeagueTeam,
    away: CupLeagueTeam,
    label: string
  ): ActiveCupMatchContext => {
    const humanNorm = currentHumanName?.trim().toLowerCase() ?? '';
    const userOnAway =
      home.type === 'bot' && away.type === 'human'
        ? true
        : Boolean(
            humanNorm &&
              away.players.some((p) => p.trim().toLowerCase() === humanNorm) &&
              !home.players.some((p) => p.trim().toLowerCase() === humanNorm)
          );

    return {
      leagueId: league.id,
      leagueName: league.name,
      stage,
      fixtureOrSeriesId,
      homeTeamId: home.id,
      awayTeamId: away.id,
      homeTeamName: home.name,
      awayTeamName: away.name,
      homeTeamType: home.type,
      awayTeamType: away.type,
      homePlayers: [home.players[0], home.players[1]],
      awayPlayers: [away.players[0], away.players[1]],
      label,
      localUserOnHome: !userOnAway,
    };
  };

  const handleSimSingleRegularFixture = (fixture: CupRegularFixture) => {
    if (!activeLeague) return;
    if (!isBotFixtureUnlocked(activeLeague, fixture)) return;
    const home = teamById.get(fixture.homeTeamId);
    const away = teamById.get(fixture.awayTeamId);
    if (!home || !away) return;
    const { homeScore, awayScore, overtime, roundsPlayed } = simulateRimouskiCupMatch(home, away, availableRoster, {
      allowTie: false,
    });
    const next = recordRegularFixtureResult(activeLeague, fixture.id, homeScore, awayScore, {
      simulated: true,
      overtime,
      roundsPlayed,
    });
    onSaveLeague(next);
    onNotify?.(
      fr
        ? `Simulé${overtime ? ' (Prol.)' : ''} : ${home.name} ${homeScore.toLocaleString()} – ${awayScore.toLocaleString()} ${away.name}`
        : `Simulated${overtime ? ' (OT)' : ''}: ${home.name} ${homeScore.toLocaleString()} – ${awayScore.toLocaleString()} ${away.name}`
    );
  };

  const handleSimUnlockedBotGames = () => {
    if (!activeLeague) return;
    const hasHumans = hasHumanTeamsInLeague(activeLeague);
    if (hasHumans) {
      const { league: next, simulatedCount } = advanceSequentialBotFixtures(
        activeLeague,
        availableRoster
      );
      if (simulatedCount === 0) {
        onNotify?.(
          fr
            ? 'Jouez d’abord le match humain de la journée en cours pour débloquer les matchs Bot vs Bot.'
            : "Play the current matchday's human game first to unlock Bot vs Bot matches."
        );
        return;
      }
      onSaveLeague(next);
      onNotify?.(
        fr
          ? `${simulatedCount} match(s) Bot vs Bot simulé(s) dans l’ordre du calendrier !`
          : `Simulated ${simulatedCount} Bot vs Bot match(es) in schedule order!`
      );
      return;
    }

    // All-bot league: advance one matchday at a time in sequence
    const nextDay = activeLeague.regularFixtures
      .filter((f) => f.status === 'SCHEDULED')
      .reduce<number | null>((min, f) => (min === null || f.matchday < min ? f.matchday : min), null);
    if (nextDay === null) return;
    const { league: next, simulatedCount } = simulateBotRegularFixtures(
      activeLeague,
      availableRoster,
      nextDay
    );
    if (simulatedCount === 0) return;
    onSaveLeague(next);
    onNotify?.(
      fr
        ? `Journée ${nextDay} simulée (${simulatedCount} matchs Bot vs Bot) !`
        : `Matchday ${nextDay} simulated (${simulatedCount} Bot vs Bot games)!`
    );
  };

  const handleSubmitManualRegularScore = (fixture: CupRegularFixture) => {
    if (!activeLeague) return;
    const hs = Number(manualHomeScore);
    const as = Number(manualAwayScore);
    if (!Number.isFinite(hs) || !Number.isFinite(as) || manualHomeScore.trim() === '' || manualAwayScore.trim() === '') {
      return;
    }
    const recorded = recordRegularFixtureResult(activeLeague, fixture.id, hs, as, {
      simulated: false,
    });
    const { league: next, simulatedCount } = advanceSequentialBotFixtures(
      recorded,
      availableRoster
    );
    onSaveLeague(next);
    setManualScoreKey(null);
    setManualHomeScore('');
    setManualAwayScore('');
    onNotify?.(
      simulatedCount > 0
        ? fr
          ? `Pointage enregistré ! ${simulatedCount} ${simulatedCount === 1 ? 'match Bot vs Bot de la journée simulé' : 'matchs Bot vs Bot de la journée simulés'} automatiquement.`
          : `Score saved! ${simulatedCount} Matchday Bot vs Bot ${simulatedCount === 1 ? 'game' : 'games'} played automatically.`
        : fr
          ? 'Pointage enregistré au classement !'
          : 'Score recorded to league standings!'
    );
  };

  const handleStartPlayoffs = () => {
    if (!activeLeague) return;
    const next = startPlayoffsForLeague(activeLeague);
    onSaveLeague(next);
    setSubView('playoffs');
    onNotify?.(
      fr
        ? 'Séries éliminatoires de la Coupe Canasta lancées !'
        : 'Canasta Cup Playoffs are underway!'
    );
  };

  const handleSimPlayoffGame = (series: CupPlayoffSeries) => {
    if (!activeLeague || !series.highSeedTeamId || !series.lowSeedTeamId) return;
    if (!isBotPlayoffGameUnlocked(activeLeague, series)) return;
    const high = teamById.get(series.highSeedTeamId);
    const low = teamById.get(series.lowSeedTeamId);
    if (!high || !low) return;
    const { homeScore, awayScore } = simulateRimouskiCupMatch(high, low, availableRoster, {
      allowTie: false,
    });
    const next = recordPlayoffGameResult(activeLeague, series.id, homeScore, awayScore, {
      simulated: true,
    });
    onSaveLeague(next);
    onNotify?.(
      fr
        ? `Match #${series.games.length + 1} simulé : ${high.name} ${homeScore.toLocaleString()} – ${awayScore.toLocaleString()} ${low.name}`
        : `Game ${series.games.length + 1} simulated: ${high.name} ${homeScore.toLocaleString()} – ${awayScore.toLocaleString()} ${low.name}`
    );
  };

  const handleSubmitManualPlayoffScore = (series: CupPlayoffSeries) => {
    if (!activeLeague) return;
    const hs = Number(manualHomeScore);
    const as = Number(manualAwayScore);
    if (!Number.isFinite(hs) || !Number.isFinite(as) || manualHomeScore.trim() === '' || manualAwayScore.trim() === '') {
      return;
    }
    const recorded = recordPlayoffGameResult(activeLeague, series.id, hs, as, { simulated: false });
    const { league: next, simulatedCount } = advanceSequentialBotPlayoffGames(
      recorded,
      availableRoster
    );
    onSaveLeague(next);
    setManualScoreKey(null);
    setManualHomeScore('');
    setManualAwayScore('');
    onNotify?.(
      simulatedCount > 0
        ? fr
          ? `Match de série enregistré ! ${simulatedCount} match(s) Bot vs Bot simulé(s) en parallèle.`
          : `Playoff game saved! ${simulatedCount} Bot vs Bot playoff game(s) played in sequence.`
        : fr
          ? 'Match de série enregistré !'
          : 'Playoff game recorded!'
    );
  };

  const renderDivisionTabs = () => (
    <div
      role="tablist"
      aria-label={fr ? 'Division de ligue' : 'League division'}
      className="grid grid-cols-2 gap-1 rounded-xl bg-slate-950 border border-white/10 p-0.5 sm:p-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeDivision === 'solo'}
        onClick={() => handleSelectDivision('solo')}
        className={`min-h-[34px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
          activeDivision === 'solo'
            ? 'bg-amber-400 text-slate-950'
            : 'text-slate-300 hover:text-white hover:bg-white/5'
        }`}
      >
        <Bot className="w-3.5 h-3.5 shrink-0" />
        <span>
          {fr ? 'Solo vs Bots' : 'Solo vs Bots'}
          {soloLeagues.length > 0 ? ` (${soloLeagues.length})` : ''}
        </span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeDivision === 'friends'}
        onClick={() => handleSelectDivision('friends')}
        className={`min-h-[34px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
          activeDivision === 'friends'
            ? 'bg-emerald-400 text-slate-950'
            : 'text-slate-300 hover:text-white hover:bg-white/5'
        }`}
      >
        <Users className="w-3.5 h-3.5 shrink-0" />
        <span>
          {fr ? 'Championnat Amis' : 'Friends League'}
          {friendsLeagues.length > 0 ? ` (${friendsLeagues.length})` : ''}
        </span>
      </button>
    </div>
  );

  // Show Creator Form
  if (creating || leagues.length === 0) {
    const totalScheduled = (draftTeamCount * draftMatchesPerTeam) / 2;
    return (
      <div className="p-4 overflow-y-auto flex-1 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-300" />
              <span>{fr ? 'Nouvelle Ligue Coupe Canasta' : 'New Canasta Cup League'}</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {fr
                ? 'Choisissez entre une Ligue Solo contre les bots pour vous pratiquer ou un Championnat Amis joué à votre rythme.'
                : 'Choose a Solo Practice League against AI bots or a separate Friends Championship played whenever friends are free.'}
            </p>
          </div>
          {leagues.length > 0 && (
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 cursor-pointer"
            >
              {fr ? 'Retour aux Ligues' : 'Back to Leagues'}
            </button>
          )}
        </div>

        {/* League Division Picker (Solo Practice vs Friends Championship) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => handleChangeDraftDivision('solo')}
            className={`text-left rounded-xl p-3.5 border cursor-pointer transition-colors space-y-1 ${
              draftDivision === 'solo'
                ? 'bg-amber-400/15 border-amber-400 text-white'
                : 'bg-slate-950/75 border-white/10 text-slate-300 hover:bg-white/5'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-extrabold">
              <Bot className={`w-4 h-4 shrink-0 ${draftDivision === 'solo' ? 'text-amber-300' : 'text-slate-400'}`} />
              <span>{fr ? 'Ligue Pratique Solo (Humain vs Bots)' : 'Solo Practice League (Human vs Bots)'}</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {fr
                ? '1 équipe humaine + équipes bots. Idéal pour vous pratiquer en solo : les bots jouent en séquence après votre match de la journée.'
                : '1 human team vs AI bot teams. Play solo to sharpen your skills—Bot vs Bot games advance in sequence after your Matchday game.'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleChangeDraftDivision('friends')}
            className={`text-left rounded-xl p-3.5 border cursor-pointer transition-colors space-y-1 ${
              draftDivision === 'friends'
                ? 'bg-emerald-400/15 border-emerald-400 text-white'
                : 'bg-slate-950/75 border-white/10 text-slate-300 hover:bg-white/5'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-extrabold">
              <Users className={`w-4 h-4 shrink-0 ${draftDivision === 'friends' ? 'text-emerald-300' : 'text-slate-400'}`} />
              <span>{fr ? 'Championnat Amis (Humains vs Humains)' : 'Friends Championship (Humans vs Humans)'}</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {fr
                ? 'Toutes les équipes sont humaines. Gardé séparé : les matchs planifiés se jouent dans n’importe quel ordre quand vos amis sont disponibles.'
                : 'All human teams, kept separate from solo play. Scheduled matches can be played over time in any order whenever friends are available.'}
            </p>
          </button>
        </div>

        {draftError && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 px-3.5 py-2.5 text-xs font-bold text-rose-200">
            {draftError}
          </div>
        )}

        {/* Season Settings */}
        <div className="rounded-xl bg-slate-950/75 border border-white/10 p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">
                {fr ? 'Nom de la Ligue / Saison' : 'League / Season Name'}
              </label>
              <input
                type="text"
                maxLength={36}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder={defaultLeagueNameFor(draftDivision)}
                className="w-full min-h-[40px] px-3 rounded-lg bg-slate-900 border border-white/15 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">
                {fr ? 'Nombre d’Équipes' : 'Number of Teams'}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {([2, 4, 6, 8] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => handleChangeDraftTeamCount(cnt)}
                    className={`min-h-[40px] rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                      draftTeamCount === cnt
                        ? 'bg-amber-400 border-amber-300 text-slate-950'
                        : 'bg-slate-900 border-white/15 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {cnt} {fr ? 'Éq.' : 'Teams'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1 border-t border-white/10">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">
                {fr ? 'Matchs par Équipe (Saison)' : 'Regular Season Matches / Team'}
              </label>
              <div className="flex items-center gap-1.5">
                {[3, 6, 9, 12].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDraftMatchesPerTeam(m)}
                    className={`min-h-[36px] px-2.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      draftMatchesPerTeam === m
                        ? 'bg-emerald-400 border-emerald-300 text-slate-950'
                        : 'bg-slate-900 border-white/15 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {m}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={draftMatchesPerTeam}
                  onChange={(e) =>
                    setDraftMatchesPerTeam(
                      Math.max(1, Math.min(20, Number(e.target.value) || 1))
                    )
                  }
                  aria-label={fr ? 'Nombre personnalisé de matchs' : 'Custom matches per team'}
                  className="w-16 min-h-[36px] px-2 rounded-lg bg-slate-900 border border-white/15 text-xs font-mono-num font-bold text-white text-center"
                />
              </div>
              <div className="text-[11px] text-slate-400 font-mono-num">
                {fr
                  ? `${totalScheduled} matchs au total en saison régulière`
                  : `${totalScheduled} total regular-season matches`}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">
                {fr ? 'Équipes en Séries' : 'Playoff Qualifiers'}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setDraftPlayoffTeams(2)}
                  className={`min-h-[36px] px-2 rounded-lg text-xs font-extrabold border cursor-pointer ${
                    draftPlayoffTeams === 2 || draftTeamCount < 4
                      ? 'bg-amber-400 border-amber-300 text-slate-950'
                      : 'bg-slate-900 border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {fr ? 'Top 2 (Finale)' : 'Top 2 (Final)'}
                </button>
                <button
                  type="button"
                  disabled={draftTeamCount < 4}
                  onClick={() => setDraftPlayoffTeams(4)}
                  className={`min-h-[36px] px-2 rounded-lg text-xs font-extrabold border cursor-pointer disabled:opacity-40 ${
                    draftPlayoffTeams === 4 && draftTeamCount >= 4
                      ? 'bg-amber-400 border-amber-300 text-slate-950'
                      : 'bg-slate-900 border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {fr ? 'Top 4 (Demi + Fin.)' : 'Top 4 (Semis)'}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">
                {fr ? 'Format des Séries' : 'Playoff Series Length'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 3, 5] as const).map((bo) => (
                  <button
                    key={bo}
                    type="button"
                    onClick={() => setDraftPlayoffBestOf(bo)}
                    className={`min-h-[36px] px-2 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      draftPlayoffBestOf === bo
                        ? 'bg-amber-400 border-amber-300 text-slate-950'
                        : 'bg-slate-900 border-white/15 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {bo === 1 ? (fr ? '1 Match' : '1 Game') : fr ? `3 de ${bo}` : `Best of ${bo}`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Team Roster Assignment */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h4 className="text-xs font-extrabold text-amber-300">
              {fr
                ? `Équipes & Joueurs Assignés (${draftTeams.length} équipes · aucun doublon entre équipes)`
                : `Teams & Assigned Players (${draftTeams.length} teams · no player on two teams)`}
            </h4>
            {draftDivision === 'solo' && (
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-950 border border-white/15">
                <button
                  type="button"
                  onClick={() => handleChangeDraftBotBalanceMode('default')}
                  className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-extrabold cursor-pointer transition-colors ${
                    draftBotBalanceMode === 'default'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {fr ? 'Bots Même Niveau' : 'Same-Tier Bots'}
                </button>
                <button
                  type="button"
                  data-testid="cup-balanced-bots-preset-btn"
                  onClick={() => handleChangeDraftBotBalanceMode('balanced')}
                  className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-extrabold cursor-pointer transition-colors ${
                    draftBotBalanceMode === 'balanced'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {fr ? 'Bots Équilibrés' : 'Balanced Bots'}
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {draftTeams.map((team, idx) => {
              const filteredSavedForSlot = savedTeamNames.filter((st) =>
                draftDivision === 'friends'
                  ? st.category === 'human'
                  : team.type === 'human'
                    ? st.category === 'human'
                    : st.category === 'bot'
              );
              return (
                <div
                  key={team.id}
                  className="rounded-xl bg-slate-950/75 border border-white/10 p-3 space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono-num font-extrabold text-slate-400 w-5 shrink-0">
                      #{idx + 1}
                    </span>
                    <input
                      type="text"
                      maxLength={24}
                      value={team.name}
                      onChange={(e) => handleUpdateDraftTeam(idx, { name: e.target.value })}
                      className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-lg bg-slate-900 border border-white/15 text-xs font-extrabold text-white focus:outline-none focus:border-amber-400"
                    />
                    {draftDivision === 'friends' ? (
                      <span className="text-[11px] font-bold text-emerald-300 shrink-0 px-1.5">
                        {fr ? 'Humain' : 'Human'}
                      </span>
                    ) : idx === 0 ? (
                      <div className="inline-flex rounded-lg bg-slate-900 border border-white/15 p-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUpdateDraftTeam(idx, { type: 'human' })}
                          className={`min-h-[30px] px-2 rounded-md text-[11px] font-extrabold cursor-pointer ${
                            team.type === 'human'
                              ? 'bg-orange-400 text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {fr ? 'Humain' : 'Human'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateDraftTeam(idx, { type: 'bot' })}
                          className={`min-h-[30px] px-2 rounded-md text-[11px] font-extrabold cursor-pointer ${
                            team.type === 'bot'
                              ? 'bg-purple-400 text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Bot
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] font-bold text-purple-300 shrink-0 px-1.5">
                        Bot
                      </span>
                    )}
                  </div>

                  {filteredSavedForSlot.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {fr ? 'Équipe sauvée :' : 'Saved team:'}
                      </span>
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) handleApplySavedTeamToDraft(idx, e.target.value);
                        }}
                        className="flex-1 min-w-0 min-h-[30px] px-2 rounded-lg bg-slate-900 border border-white/10 text-[11px] font-semibold text-slate-200 cursor-pointer"
                      >
                        <option value="">
                          {fr ? '— Charger une équipe sauvegardée —' : '— Load a saved team —'}
                        </option>
                        {filteredSavedForSlot.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name}
                            {st.memberNames.length > 0 ? ` (${st.memberNames.join(' & ')})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                <div className="grid grid-cols-2 gap-2">
                  {([0, 1] as const).map((slot) => {
                    const currentVal = team.players[slot];
                    return (
                      <div key={slot} className="space-y-1">
                        <span className="text-[10px] font-semibold text-slate-400">
                          {fr ? `Joueur ${slot + 1}` : `Player ${slot + 1}`}
                        </span>
                        <select
                          value={currentVal}
                          onChange={(e) => handleAssignDraftPlayer(idx, slot, e.target.value)}
                          className="w-full min-h-[34px] px-2 rounded-lg bg-slate-900 border border-white/15 text-xs font-bold text-white cursor-pointer"
                        >
                          {!rosterNames.some(
                            (r) => r.toLowerCase() === currentVal.trim().toLowerCase()
                          ) && <option value={currentVal}>{currentVal}</option>}
                          {rosterNames.map((name) => {
                            const assignedTeam = draftTeams.find(
                              (other, oi) =>
                                oi !== idx &&
                                other.players.some(
                                  (p) => p.trim().toLowerCase() === name.toLowerCase()
                                )
                            );
                            return (
                              <option key={name} value={name}>
                                {name}
                                {assignedTeam ? ` (${fr ? 'Éch.' : 'Swap'})` : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    );
                  })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          {leagues.length > 0 && (
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 cursor-pointer"
            >
              {fr ? 'Annuler' : 'Cancel'}
            </button>
          )}
          <button
            type="button"
            onClick={handleCreateLeague}
            className="min-h-[42px] px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow cursor-pointer"
          >
            <Trophy className="w-4 h-4" />
            <span>
              {draftDivision === 'friends'
                ? fr
                  ? 'Lancer le Championnat Amis'
                  : 'Start Friends Championship'
                : fr
                  ? 'Lancer la Ligue Solo'
                  : 'Start Solo Practice League'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // Empty state for the currently selected division (when leagues exist in the other division)
  if (!activeLeague) {
    const isFriendsTab = activeDivision === 'friends';
    return (
      <div className="p-4 overflow-y-auto flex-1 space-y-4">
        {renderDivisionTabs()}
        {renderQuickLevelBar()}
        <div className="rounded-2xl bg-slate-950/75 border border-white/10 p-6 sm:p-8 text-center max-w-xl mx-auto space-y-3">
          <div className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 mx-auto flex items-center justify-center">
            {isFriendsTab ? (
              <Users className="w-5 h-5 text-emerald-300" />
            ) : (
              <Bot className="w-5 h-5 text-amber-300" />
            )}
          </div>
          <h3 className="text-base font-extrabold text-white">
            {isFriendsTab
              ? fr
                ? 'Aucun Championnat Amis pour le moment'
                : 'No Friends Championships Yet'
              : fr
                ? 'Aucune Ligue Pratique Solo pour le moment'
                : 'No Solo Practice Leagues Yet'}
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            {isFriendsTab
              ? fr
                ? 'Les matchs Humains vs Humains sont gardés séparés ici afin que vos amis puissent jouer leurs parties planifiées à leur rythme, quand tout le monde est disponible.'
                : 'Humans vs Humans leagues are kept separate here so friends can schedule a season and play matches over time whenever everyone is available.'
              : fr
                ? 'Créez une Ligue Solo contre les bots pour perfectionner votre jeu avant vos vraies parties entre amis. Les matchs Bot vs Bot avancent en séquence après votre partie.'
                : 'Create a Solo Practice League against AI bots to sharpen your skills for real games with friends. Bot vs Bot games play in sequence after each Matchday.'}
          </p>
          <div className="pt-1 flex items-center justify-center gap-2 flex-wrap">
            {!isFriendsTab && (
              <button
                type="button"
                data-testid="create-quick-league-btn"
                onClick={() => handleCreateQuickGameSeason('beginner')}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                <span>
                  {fr
                    ? 'Ligue Partie Rapide (8 éq. · 12 matchs)'
                    : 'Quick Game League (8 Teams · 12 Games)'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openCreator(activeDivision)}
              className={`min-h-[44px] px-5 rounded-xl font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer ${
                isFriendsTab
                  ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>
                {isFriendsTab
                  ? fr
                    ? 'Créer un Championnat Amis'
                    : 'Create Friends Championship'
                  : fr
                    ? 'Personnaliser une Ligue Solo'
                    : 'Customize Solo League'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Active League Dashboard
  const activeLeagueDivision = getCupLeagueDivision(activeLeague);
  const isFriendsLeague = activeLeagueDivision === 'friends';
  const isActiveQuickLeague = isQuickGameLeague(activeLeague);
  const nextHumanSoloMatch = !isFriendsLeague
    ? getNextHumanCupMatchContext(activeLeague, lang)
    : null;
  const completedRegularCount = activeLeague.regularFixtures.filter(
    (f) => f.status === 'COMPLETED'
  ).length;
  const totalRegularCount = activeLeague.regularFixtures.length;
  const regularDone = isRegularSeasonComplete(activeLeague);
  const championTeam = activeLeague.championTeamId
    ? teamById.get(activeLeague.championTeamId)
    : null;
  const remainingBotVsBot = activeLeague.regularFixtures.filter((f) => {
    if (f.status !== 'SCHEDULED') return false;
    const h = teamById.get(f.homeTeamId);
    const a = teamById.get(f.awayTeamId);
    return h?.type === 'bot' && a?.type === 'bot';
  }).length;
  const leagueHasHumans = hasHumanTeamsInLeague(activeLeague);
  const currentActiveMatchday = activeLeague.regularFixtures
    .filter((f) => f.status === 'SCHEDULED')
    .reduce<number | null>((min, f) => (min === null || f.matchday < min ? f.matchday : min), null);
  const unlockedBotVsBotCount = activeLeague.regularFixtures.filter((f) => {
    if (f.status !== 'SCHEDULED') return false;
    const h = teamById.get(f.homeTeamId);
    const a = teamById.get(f.awayTeamId);
    if (h?.type !== 'bot' || a?.type !== 'bot') return false;
    return isBotFixtureUnlocked(activeLeague, f);
  }).length;

  const filteredFixtures = activeLeague.regularFixtures.filter((f) => {
    if (scheduleFilter === 'upcoming') return f.status === 'SCHEDULED';
    if (scheduleFilter === 'completed') return f.status === 'COMPLETED';
    return true;
  });

  const matchdays = Array.from(new Set(filteredFixtures.map((f) => f.matchday))).sort(
    (a, b) => a - b
  );

  const renderSeriesCard = (series: CupPlayoffSeries) => {
    const high = series.highSeedTeamId ? teamById.get(series.highSeedTeamId) ?? null : null;
    const low = series.lowSeedTeamId ? teamById.get(series.lowSeedTeamId) ?? null : null;
    const isFinal = series.round === 'FINAL';
    const canPlayGame = Boolean(high && low && !series.winnerTeamId);
    const nextGameNumber = series.games.length + 1;
    const winsNeeded = Math.ceil(series.bestOf / 2);
    const manualKey = `po_${series.id}`;
    const isManualOpen = manualScoreKey === manualKey;

    return (
      <div
        key={series.id}
        className={`rounded-xl border p-3.5 space-y-3 ${
          isFinal
            ? 'bg-amber-950/25 border-amber-400/50'
            : 'bg-slate-950/80 border-white/12'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className={`font-extrabold ${isFinal ? 'text-amber-300' : 'text-slate-200'}`}>
            {series.label}
          </span>
          <span className="text-[11px] font-mono-num text-slate-400">
            {series.bestOf === 1
              ? fr
                ? '1 match'
                : 'Single game'
              : fr
                ? `Premier à ${winsNeeded}`
                : `First to ${winsNeeded}`}
          </span>
        </div>

        {/* Two Seed Rows */}
        <div className="space-y-1.5">
          {[
            { team: high, rank: series.highSeedRank, wins: series.highSeedWins },
            { team: low, rank: series.lowSeedRank, wins: series.lowSeedWins },
          ].map((slot, si) => {
            const isWinner = Boolean(slot.team && series.winnerTeamId === slot.team.id);
            return (
              <div
                key={si}
                className={`rounded-lg px-3 py-2 border flex items-center justify-between gap-2 ${
                  isWinner
                    ? 'bg-emerald-500/15 border-emerald-400/50'
                    : 'bg-slate-900/80 border-white/10'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-white truncate">
                    <span className="font-mono-num text-amber-300">
                      {slot.rank ? `#${slot.rank}` : '—'}
                    </span>
                    <span className="truncate">
                      {slot.team ? slot.team.name : fr ? 'À déterminer' : 'TBD'}
                    </span>
                    {isWinner && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                  </div>
                  {slot.team && (
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {slot.team.players.join(' & ')} ·{' '}
                      {slot.team.type === 'human' ? (fr ? 'Humain' : 'Human') : 'Bot'}
                    </div>
                  )}
                </div>
                <div className="font-mono-num text-lg font-black text-white shrink-0 w-7 text-right">
                  {slot.wins}
                </div>
              </div>
            );
          })}
        </div>

        {/* Individual Playoff Game Scores */}
        {series.games.length > 0 && (
          <div className="pt-1 border-t border-white/10 space-y-1">
            {series.games.map((g) => (
              <div
                key={g.gameNumber}
                className="flex items-center justify-between text-[11px] font-mono-num text-slate-300"
              >
                <span className="font-sans text-slate-400">
                  {fr ? `Match ${g.gameNumber}` : `Game ${g.gameNumber}`}
                  {g.simulated ? ` · ${fr ? 'Sim.' : 'Sim'}` : ''}
                </span>
                <span>
                  {g.homeScore.toLocaleString()} – {g.awayScore.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Active Series Controls */}
        {canPlayGame && high && low && (
          <div className="pt-1.5 border-t border-white/10 space-y-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(high.type === 'human' || low.type === 'human') && (
                <>
                  {high.type === 'human' && low.type === 'human' ? (
                    <button
                      type="button"
                      onClick={() =>
                        onPlayMultiplayerCupMatch(
                          buildMatchContext(
                            activeLeague,
                            'PLAYOFF',
                            series.id,
                            high,
                            low,
                            `${series.label} · ${fr ? 'Match' : 'Game'} ${nextGameNumber}`
                          )
                        )
                      }
                      className="min-h-[36px] px-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Wifi className="w-3.5 h-3.5" />
                      <span>
                        {fr ? `Jouer Match ${nextGameNumber} (Amis)` : `Play Game ${nextGameNumber} (Friends)`}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onPlaySoloCupMatch(
                          buildMatchContext(
                            activeLeague,
                            'PLAYOFF',
                            series.id,
                            high,
                            low,
                            `${series.label} · ${fr ? 'Match' : 'Game'} ${nextGameNumber}`
                          )
                        )
                      }
                      className="min-h-[36px] px-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {fr ? `Jouer Match ${nextGameNumber}` : `Play Game ${nextGameNumber}`}
                      </span>
                    </button>
                  )}
                  {high.type === 'human' && low.type === 'human' && onPlayPassAndPlayCupMatch && (
                    <button
                      type="button"
                      onClick={() =>
                        onPlayPassAndPlayCupMatch(
                          buildMatchContext(
                            activeLeague,
                            'PLAYOFF',
                            series.id,
                            high,
                            low,
                            `${series.label} · ${fr ? 'Match' : 'Game'} ${nextGameNumber}`
                          )
                        )
                      }
                      className="min-h-[36px] px-2.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>{fr ? 'Passer & Jouer' : 'Pass & Play'}</span>
                    </button>
                  )}
                </>
              )}

              {high.type === 'bot' && low.type === 'bot' &&
                (isBotPlayoffGameUnlocked(activeLeague, series) ? (
                  <button
                    type="button"
                    onClick={() => handleSimPlayoffGame(series)}
                    className="min-h-[36px] px-3 rounded-lg bg-purple-500/25 hover:bg-purple-500/35 border border-purple-400/45 text-purple-100 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>
                      {fr ? `Simuler Match ${nextGameNumber}` : `Sim Game ${nextGameNumber}`}
                    </span>
                  </button>
                ) : (
                  <span className="min-h-[36px] px-3 rounded-lg bg-slate-900/90 border border-white/10 text-slate-400 text-xs font-bold flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-300/80 shrink-0" />
                    <span>
                      {fr
                        ? `Joue après le Match ${nextGameNumber} humain`
                        : `Plays after Human Game ${nextGameNumber}`}
                    </span>
                  </span>
                ))}

              {(high.type === 'human' ||
                low.type === 'human' ||
                isBotPlayoffGameUnlocked(activeLeague, series)) && (
                <button
                  type="button"
                  onClick={() => {
                    setManualScoreKey(isManualOpen ? null : manualKey);
                    setManualHomeScore('');
                    setManualAwayScore('');
                  }}
                  className="min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer"
                >
                  {fr ? 'Saisir Pointage' : 'Enter Score'}
                </button>
              )}
            </div>

            {isManualOpen && (
              <div className="rounded-lg bg-slate-900 border border-white/15 p-2.5 flex items-center gap-2 flex-wrap">
                <input
                  type="number"
                  placeholder={high.name}
                  value={manualHomeScore}
                  onChange={(e) => setManualHomeScore(e.target.value)}
                  className="w-28 min-h-[34px] px-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-mono-num text-white"
                />
                <span className="text-xs text-slate-400">–</span>
                <input
                  type="number"
                  placeholder={low.name}
                  value={manualAwayScore}
                  onChange={(e) => setManualAwayScore(e.target.value)}
                  className="w-28 min-h-[34px] px-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-mono-num text-white"
                />
                <button
                  type="button"
                  onClick={() => handleSubmitManualPlayoffScore(series)}
                  className="min-h-[34px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  {fr ? 'Enregistrer' : 'Save'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-2.5 sm:p-4 overflow-y-auto flex-1 space-y-2.5 sm:space-y-3.5">
      {/* Division Switcher (Solo Practice vs Friends Championship) */}
      {renderDivisionTabs()}

      {/* 4-Level Quick Game Standings Switcher (Solo Practice) */}
      {renderQuickLevelBar()}

      {/* League Switcher & Action Bar (single compact row on mobile) */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2.5">
        <select
          value={activeLeague.id}
          onChange={(e) => {
            onSelectLeagueId(e.target.value);
            setConfirmDeleteId(null);
          }}
          aria-label={fr ? 'Choisir une ligue Coupe Canasta' : 'Select Canasta Cup League'}
          className="flex-1 min-w-0 sm:flex-none sm:min-w-[210px] sm:max-w-[280px] min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-slate-950 border border-amber-400/40 text-xs sm:text-sm font-extrabold text-amber-200 cursor-pointer truncate"
        >
          {divisionLeagues.map((lg) => (
            <option key={lg.id} value={lg.id} className="bg-slate-950 text-white">
              {lg.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openCreator(activeDivision)}
            className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-400/45 text-emerald-200 text-xs font-extrabold flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            title={
              isFriendsLeague
                ? fr
                  ? 'Nouveau Championnat'
                  : 'New Championship'
                : fr
                  ? 'Nouvelle Ligue Solo'
                  : 'New Solo League'
            }
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">{fr ? 'Nouv.' : 'New'}</span>
            <span className="hidden sm:inline">
              {isFriendsLeague
                ? fr
                  ? 'Nouveau Championnat'
                  : 'New Championship'
                : fr
                  ? 'Nouvelle Ligue Solo'
                  : 'New Solo League'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openAndPrintReportHtml(buildCupLeagueReportHtml(activeLeague, lang))}
            className="min-w-[36px] min-h-[36px] sm:min-h-[38px] px-2 sm:px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            aria-label={fr ? 'Imprimer cette ligue' : 'Print this league'}
            title={fr ? 'Imprimer' : 'Print'}
          >
            <Printer className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="hidden sm:inline">{fr ? 'Imprimer' : 'Print'}</span>
          </button>

          {confirmDeleteId === activeLeague.id ? (
            <button
              type="button"
              onClick={() => {
                onDeleteLeague(activeLeague.id);
                setConfirmDeleteId(null);
              }}
              className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">{fr ? 'Confirmer' : 'Confirm'}</span>
              <span className="hidden sm:inline">
                {fr ? 'Confirmer Suppression' : 'Confirm Delete'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(activeLeague.id)}
              className="min-w-[36px] min-h-[36px] sm:min-h-[38px] px-2 sm:px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              aria-label={fr ? 'Supprimer cette ligue' : 'Delete this league'}
              title={fr ? 'Supprimer' : 'Delete'}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{fr ? 'Supprimer' : 'Delete'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Game League / Next Solo Match Quick-Launch Strip (compact single row) */}
      {!isFriendsLeague && (nextHumanSoloMatch || (isActiveQuickLeague && activeLeague.status === 'COMPLETED')) && (
        <div
          data-testid="cup-next-match-banner"
          className="rounded-xl border border-emerald-400/35 bg-emerald-950/30 px-3 py-2 sm:px-3.5 sm:py-2.5 flex items-center justify-between gap-2.5"
        >
          {nextHumanSoloMatch ? (
            <>
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold text-emerald-200 truncate">
                  <span className="truncate">
                    {isActiveQuickLeague
                      ? fr
                        ? 'Partie Rapide'
                        : 'Quick Game'
                      : fr
                        ? 'Prochain match'
                        : 'Next Match'}
                  </span>
                  <span aria-hidden="true" className="text-emerald-500/60 shrink-0">
                    ·
                  </span>
                  <span className="text-white shrink-0">{nextHumanSoloMatch.label}</span>
                </div>
                <div className="text-xs text-slate-200 truncate">
                  <span className="font-bold text-white">{nextHumanSoloMatch.homeTeamName}</span>
                  <span className="text-slate-400 mx-1">vs</span>
                  <span className="font-bold text-white">{nextHumanSoloMatch.awayTeamName}</span>
                </div>
              </div>
              <button
                type="button"
                data-testid="cup-play-next-match-btn"
                onClick={() => onPlaySoloCupMatch(nextHumanSoloMatch)}
                className="min-h-[34px] sm:min-h-[38px] px-3 sm:px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{fr ? 'Jouer' : 'Play'}</span>
                <span className="hidden sm:inline">{fr ? 'Jouer ce match' : 'Play Next Match'}</span>
              </button>
            </>
          ) : (
            <>
              <div className="min-w-0 text-xs text-emerald-100 truncate">
                <span className="font-extrabold">
                  {fr ? 'Saison Rapide terminée !' : 'Quick Season Complete!'}
                </span>{' '}
                <span className="hidden sm:inline text-slate-300">
                  {fr
                    ? 'Lancez une nouvelle saison 8 équipes · 12 matchs.'
                    : 'Start a fresh 8-team, 12-game season.'}
                </span>
              </div>
              <button
                type="button"
                data-testid="new-quick-season-btn"
                onClick={() => handleCreateQuickGameSeason()}
                className="min-h-[34px] sm:min-h-[38px] px-3 sm:px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{fr ? 'Nouvelle' : 'New Season'}</span>
                <span className="hidden sm:inline">
                  {fr ? 'Nouvelle Saison Rapide' : 'New Quick Season'}
                </span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Season Summary Strip + Sub-view Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-300 border-b border-white/10 pb-2 sm:pb-2.5">
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap text-[11px] sm:text-xs leading-tight">
          <span className={`font-extrabold ${isFriendsLeague ? 'text-emerald-300' : 'text-amber-300'}`}>
            {isFriendsLeague
              ? fr
                ? 'Championnat Amis'
                : 'Friends'
              : isActiveQuickLeague
                ? (() => {
                    const diff = getQuickLeagueDifficulty(activeLeague);
                    return diff ? getQuickDifficultyLabel(diff, lang) : fr ? 'Rapide' : 'Quick';
                  })()
                : fr
                  ? 'Solo'
                  : 'Solo'}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="font-bold text-white">
            {activeLeague.status === 'COMPLETED'
              ? fr
                ? 'Terminée'
                : 'Complete'
              : activeLeague.status === 'PLAYOFFS'
                ? fr
                  ? 'Séries'
                  : 'Playoffs'
                : fr
                  ? 'Régulière'
                  : 'Regular'}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="font-mono-num text-slate-300">
            {completedRegularCount}/{totalRegularCount} {fr ? 'matchs' : 'games'}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="text-slate-400">
            {fr
              ? `Top ${activeLeague.playoffTeamCount} (${activeLeague.playoffBestOf === 1 ? '1m' : `3/${activeLeague.playoffBestOf}`})`
              : `Top ${activeLeague.playoffTeamCount} (Bo${activeLeague.playoffBestOf})`}
          </span>
        </div>

        {/* Sub-view Segmented Control */}
        <div className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex rounded-xl bg-slate-950 border border-white/10 p-0.5">
          <button
            type="button"
            onClick={() => setSubView('standings')}
            className={`min-h-[30px] sm:min-h-[34px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
              subView === 'standings'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {fr ? 'Classement' : 'Standings'}
          </button>
          <button
            type="button"
            onClick={() => setSubView('schedule')}
            className={`min-h-[30px] sm:min-h-[34px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
              subView === 'schedule'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {fr ? 'Calendrier' : 'Schedule'}
          </button>
          <button
            type="button"
            onClick={() => setSubView('playoffs')}
            className={`min-h-[30px] sm:min-h-[34px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
              subView === 'playoffs'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {fr ? 'Séries' : 'Playoffs'}
          </button>
        </div>
      </div>

      {/* Canasta Cup Champion Celebration Banner */}
      {championTeam && (
        <div className="rounded-2xl bg-gradient-to-r from-amber-500/20 via-amber-400/10 to-emerald-500/15 border border-amber-400/60 p-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                {fr ? 'Champions de la Coupe Canasta' : 'Canasta Cup Champions'}
              </div>
              <div className="text-lg font-black text-white leading-tight">
                {championTeam.name}
              </div>
              <div className="text-xs text-amber-100/90">
                {championTeam.players.join(' & ')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openCreator(activeDivision)}
            className="min-h-[38px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
          >
            {fr ? 'Nouvelle Saison' : 'Start Next Season'}
          </button>
        </div>
      )}

      {/* Ready for Playoffs Callout */}
      {activeLeague.status === 'REGULAR_SEASON' && regularDone && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/45 p-3.5 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="text-sm font-extrabold text-emerald-200">
              {fr
                ? 'Saison régulière terminée ! Les séries de la Coupe Canasta sont prêtes.'
                : 'Regular Season Complete! Canasta Cup Playoffs are ready.'}
            </div>
            <div className="text-xs text-emerald-100/80 mt-0.5">
              {fr
                ? `Les ${activeLeague.playoffTeamCount} meilleures équipes au classement s’affrontent pour la Coupe.`
                : `Top ${activeLeague.playoffTeamCount} teams in the standings advance to compete for the Canasta Cup.`}
            </div>
          </div>
          <button
            type="button"
            onClick={handleStartPlayoffs}
            className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Trophy className="w-4 h-4" />
            <span>{fr ? 'Lancer les Séries' : 'Start Canasta Cup Playoffs'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* VIEW 1: HOCKEY LEAGUE STANDINGS TABLE */}
      {subView === 'standings' && (
        <div className="space-y-2.5 sm:space-y-3">
          <div className="rounded-xl bg-slate-950/85 border border-white/10 overflow-x-auto">
            <table className="w-full text-left border-collapse md:min-w-[680px]">
              <thead>
                <tr className="border-b border-white/10 text-[10px] sm:text-[11px] font-extrabold text-slate-400 bg-slate-900/70">
                  <th className="py-2 sm:py-2.5 px-1 sm:px-3 text-center w-6 sm:w-10">RK</th>
                  <th className="py-2 sm:py-2.5 px-1.5 sm:px-3">{fr ? 'Équipe' : 'Team'}</th>
                  <th className="py-2 sm:py-2.5 px-1 sm:px-2 text-right font-mono-num">GP</th>
                  <th className="py-2 sm:py-2.5 px-1 sm:px-2 text-right font-mono-num">{fr ? 'V' : 'W'}</th>
                  <th className="py-2 sm:py-2.5 px-1 sm:px-2 text-right font-mono-num text-teal-300">{fr ? 'VP' : 'OTW'}</th>
                  <th className="py-2 sm:py-2.5 px-1 sm:px-2 text-right font-mono-num">{fr ? 'D' : 'L'}</th>
                  <th className="py-2 sm:py-2.5 px-1 sm:px-2 text-right font-mono-num text-amber-200">{fr ? 'DP' : 'OTL'}</th>
                  <th className="py-2 sm:py-2.5 px-1.5 sm:px-2.5 text-right font-mono-num text-amber-300">PTS</th>
                  <th className="hidden md:table-cell py-2.5 px-2 text-right font-mono-num">PF</th>
                  <th className="hidden md:table-cell py-2.5 px-2 text-right font-mono-num">PA</th>
                  <th className="hidden sm:table-cell py-2 sm:py-2.5 px-1.5 sm:px-2.5 text-right font-mono-num">DIFF</th>
                  <th className="hidden md:table-cell py-2.5 px-2 text-center font-mono-num">STRK</th>
                  <th className="hidden md:table-cell py-2.5 px-3 text-center font-mono-num">L5</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-[11px] sm:text-xs">
                {standings.map((row) => {
                  const showCutoffBelow =
                    row.rank === activeLeague.playoffTeamCount &&
                    standings.length > activeLeague.playoffTeamCount;
                  const diffSign = row.diff > 0 ? '+' : '';
                  const isChamp = activeLeague.championTeamId === row.team.id;
                  return (
                    <React.Fragment key={row.team.id}>
                      <tr className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-1.5 sm:py-2.5 px-1 sm:px-3 text-center font-mono-num font-extrabold text-slate-300">
                          {row.rank}
                        </td>
                        <td className="py-1.5 sm:py-2.5 px-1.5 sm:px-3 max-w-[118px] sm:max-w-none">
                          <div className="flex items-center gap-1 font-extrabold text-white truncate">
                            {isChamp && <Trophy className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300 shrink-0" />}
                            <span className="truncate">{row.team.name}</span>
                          </div>
                          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 flex items-center gap-1 truncate">
                            <span className="truncate hidden sm:inline">
                              {row.team.players.join(' & ')}
                            </span>
                            <span aria-hidden="true" className="hidden sm:inline">·</span>
                            <span
                              className={
                                row.team.type === 'human'
                                  ? 'text-orange-300 font-semibold'
                                  : 'text-purple-300 font-semibold'
                              }
                            >
                              {row.team.type === 'human' ? (fr ? 'Humain' : 'Human') : 'Bot'}
                            </span>
                          </div>
                        </td>
                        <td className="py-1.5 sm:py-2.5 px-1 sm:px-2 text-right font-mono-num tabular-nums text-slate-300">
                          {row.gp}
                        </td>
                        <td className="py-1.5 sm:py-2.5 px-1 sm:px-2 text-right font-mono-num tabular-nums text-emerald-300 font-bold">
                          {row.regW}
                        </td>
                        <td className="py-1.5 sm:py-2.5 px-1 sm:px-2 text-right font-mono-num tabular-nums text-teal-300 font-bold">
                          {row.otW}
                        </td>
                        <td className="py-1.5 sm:py-2.5 px-1 sm:px-2 text-right font-mono-num tabular-nums text-rose-300">
                          {row.l}
                        </td>
                        <td className="py-1.5 sm:py-2.5 px-1 sm:px-2 text-right font-mono-num tabular-nums text-amber-200">
                          {row.otL}
                        </td>
                        <td className="py-1.5 sm:py-2.5 px-1.5 sm:px-2.5 text-right font-mono-num tabular-nums font-black text-amber-300 text-xs sm:text-sm">
                          {row.pts}
                        </td>
                        <td className="hidden md:table-cell py-2.5 px-2 text-right font-mono-num tabular-nums text-slate-300">
                          {row.pf.toLocaleString()}
                        </td>
                        <td className="hidden md:table-cell py-2.5 px-2 text-right font-mono-num tabular-nums text-slate-400">
                          {row.pa.toLocaleString()}
                        </td>
                        <td
                          className={`hidden sm:table-cell py-1.5 sm:py-2.5 px-1.5 sm:px-2.5 text-right font-mono-num tabular-nums font-bold ${
                            row.diff > 0
                              ? 'text-emerald-300'
                              : row.diff < 0
                                ? 'text-rose-300'
                                : 'text-slate-400'
                          }`}
                        >
                          {diffSign}
                          {row.diff.toLocaleString()}
                        </td>
                        <td
                          className={`hidden md:table-cell py-2.5 px-2 text-center font-mono-num tabular-nums font-bold ${
                            row.streak.startsWith('W')
                              ? 'text-emerald-300'
                              : row.streak.startsWith('OTL')
                                ? 'text-amber-200'
                                : row.streak.startsWith('L')
                                  ? 'text-rose-300'
                                  : 'text-slate-400'
                          }`}
                        >
                          {row.streak}
                        </td>
                        <td className="hidden md:table-cell py-2.5 px-3 text-center font-mono-num tabular-nums text-slate-300">
                          {row.last5}
                        </td>
                      </tr>
                      {showCutoffBelow && (
                        <tr>
                          <td
                            colSpan={13}
                            className="py-1.5 px-2.5 sm:px-3 bg-amber-500/10 border-y border-dashed border-amber-400/50 text-[10px] font-extrabold text-amber-300 text-center tracking-wide"
                          >
                            {fr
                              ? `Ligne des séries — Top ${activeLeague.playoffTeamCount} qualifiés`
                              : `Playoff Cutoff — Top ${activeLeague.playoffTeamCount} qualify`}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-slate-400">
            <span>
              {fr
                ? 'Barème LNH : V (≤4M) = 2 pts · VP (M5+) = 2 pts · DP = 1 pt · D = 0 pt · Bris : PTS → V tot. → V rég. → DIFF → PF'
                : 'NHL scoring: W (≤4 Rd) = 2 pts · OTW (Rd 5+) = 2 pts · OTL = 1 pt · L = 0 pts · Tiebreakers: PTS → Wins → RW → DIFF → PF'}
            </span>
            {activeLeague.status === 'REGULAR_SEASON' && (
              <button
                type="button"
                onClick={() => setSubView('schedule')}
                className="text-xs font-extrabold text-emerald-300 hover:text-emerald-200 flex items-center gap-1 cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{fr ? 'Voir le Calendrier & Jouer' : 'View Schedule & Play'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: REGULAR SEASON SCHEDULE */}
      {subView === 'schedule' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex rounded-lg bg-slate-950 border border-white/10 p-0.5">
              {(
                [
                  { id: 'all' as const, en: 'All', fr: 'Tous' },
                  { id: 'upcoming' as const, en: 'Upcoming', fr: 'À jouer' },
                  { id: 'completed' as const, en: 'Completed', fr: 'Terminés' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setScheduleFilter(f.id)}
                  className={`min-h-[32px] px-3 rounded-md text-xs font-bold cursor-pointer ${
                    scheduleFilter === f.id
                      ? 'bg-white/15 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {fr ? f.fr : f.en}
                </button>
              ))}
            </div>

            {isFriendsLeague && activeLeague.status === 'REGULAR_SEASON' && (
              <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-emerald-300/80 shrink-0" />
                <span>
                  {fr
                    ? 'Jouez n’importe quel match planifié dès que vos amis sont disponibles'
                    : 'Play any scheduled match in any order whenever friends are available'}
                </span>
              </span>
            )}

            {!isFriendsLeague &&
              remainingBotVsBot > 0 &&
              activeLeague.status === 'REGULAR_SEASON' &&
              (unlockedBotVsBotCount > 0 ? (
                <button
                  type="button"
                  onClick={handleSimUnlockedBotGames}
                  className="min-h-[36px] px-3 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/45 text-purple-100 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span>
                    {leagueHasHumans
                      ? fr
                        ? `Simuler ${unlockedBotVsBotCount} match(s) Bot débloqué(s)`
                        : `Sim ${unlockedBotVsBotCount} Unlocked Bot Game(s)`
                      : fr
                        ? `Simuler Journée ${currentActiveMatchday ?? 1} (${unlockedBotVsBotCount})`
                        : `Sim Matchday ${currentActiveMatchday ?? 1} (${unlockedBotVsBotCount})`}
                  </span>
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-300/80 shrink-0" />
                  <span>
                    {fr
                      ? 'Les bots jouent automatiquement après le match humain de chaque journée'
                      : "Bots play in sequence after each Matchday's human game"}
                  </span>
                </span>
              ))}
          </div>

          {matchdays.length === 0 ? (
            <div className="rounded-xl bg-slate-950/70 border border-white/10 p-6 text-center text-xs text-slate-400">
              {fr ? 'Aucun match dans ce filtre.' : 'No matches in this filter.'}
            </div>
          ) : (
            <div className="space-y-4">
              {matchdays.map((day) => {
                const dayFixtures = filteredFixtures.filter((f) => f.matchday === day);
                const isCurrentDay =
                  !isFriendsLeague &&
                  day === currentActiveMatchday &&
                  activeLeague.status === 'REGULAR_SEASON';
                return (
                  <div key={day} className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300">
                      <span>{fr ? `Journée ${day}` : `Matchday ${day}`}</span>
                      {isCurrentDay && (
                        <span className="text-[11px] font-bold text-emerald-300">
                          · {fr ? 'En cours' : 'Current'}
                        </span>
                      )}
                    </div>
                    <div className="space-y-2">
                      {dayFixtures.map((fix) => {
                        const home = teamById.get(fix.homeTeamId);
                        const away = teamById.get(fix.awayTeamId);
                        if (!home || !away) return null;
                        const isBotVsBot = home.type === 'bot' && away.type === 'bot';
                        const isHumanVsHuman = home.type === 'human' && away.type === 'human';
                        const botUnlocked = !isBotVsBot || isBotFixtureUnlocked(activeLeague, fix);
                        const blockingDay = isBotVsBot
                          ? getBlockingMatchdayForBotFixture(activeLeague, fix.matchday)
                          : null;
                        const hasUnplayedHumanOnOwnDay =
                          isBotVsBot &&
                          leagueHasHumans &&
                          activeLeague.regularFixtures.some(
                            (other) =>
                              other.matchday === fix.matchday &&
                              other.status === 'SCHEDULED' &&
                              isHumanInvolvedFixture(activeLeague, other)
                          );
                        const lockLabelDay = leagueHasHumans
                          ? hasUnplayedHumanOnOwnDay
                            ? fix.matchday
                            : (blockingDay ?? fix.matchday)
                          : Math.max(1, fix.matchday - 1);
                        const manualKey = `reg_${fix.id}`;
                        const isManualOpen = manualScoreKey === manualKey;

                        return (
                          <div
                            key={fix.id}
                            className="rounded-xl bg-slate-950/80 border border-white/10 p-3 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex-1 min-w-[220px] grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                                <div className="min-w-0">
                                  <div
                                    className={`text-xs font-extrabold truncate ${
                                      fix.winnerTeamId === home.id
                                        ? 'text-emerald-300'
                                        : 'text-white'
                                    }`}
                                  >
                                    {home.name}
                                  </div>
                                  <div className="text-[11px] text-slate-400 truncate">
                                    {home.players.join(' & ')}
                                  </div>
                                </div>

                                <div className="text-center px-2 font-mono-num shrink-0">
                                  {fix.status === 'COMPLETED' ? (
                                    <div className="text-sm font-black text-white">
                                      {(fix.homeScore ?? 0).toLocaleString()} –{' '}
                                      {(fix.awayScore ?? 0).toLocaleString()}
                                    </div>
                                  ) : (
                                    <div className="text-xs font-bold text-slate-400">vs</div>
                                  )}
                                  {fix.simulated && (
                                    <div className="text-[10px] text-purple-300 font-sans">
                                      {fr ? 'Simulé' : 'Simulated'}
                                    </div>
                                  )}
                                </div>

                                <div className="min-w-0 text-right">
                                  <div
                                    className={`text-xs font-extrabold truncate ${
                                      fix.winnerTeamId === away.id
                                        ? 'text-emerald-300'
                                        : 'text-white'
                                    }`}
                                  >
                                    {away.name}
                                  </div>
                                  <div className="text-[11px] text-slate-400 truncate">
                                    {away.players.join(' & ')}
                                  </div>
                                </div>
                              </div>

                              {fix.status === 'SCHEDULED' &&
                                activeLeague.status === 'REGULAR_SEASON' && (
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {isBotVsBot ? (
                                      botUnlocked ? (
                                        <button
                                          type="button"
                                          onClick={() => handleSimSingleRegularFixture(fix)}
                                          className="min-h-[34px] px-3 rounded-lg bg-purple-500/25 hover:bg-purple-500/35 border border-purple-400/45 text-purple-100 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                                        >
                                          <Bot className="w-3.5 h-3.5" />
                                          <span>{fr ? 'Simuler' : 'Sim Match'}</span>
                                        </button>
                                      ) : (
                                        <span className="min-h-[34px] px-3 rounded-lg bg-slate-900/90 border border-white/10 text-slate-400 text-[11px] font-bold flex items-center gap-1.5">
                                          <Lock className="w-3.5 h-3.5 text-amber-300/80 shrink-0" />
                                          <span>
                                            {leagueHasHumans
                                              ? fr
                                                ? `Joue après Journée ${lockLabelDay} (Humain)`
                                                : `Plays after Matchday ${lockLabelDay} human game`
                                              : fr
                                                ? `Joue après Journée ${lockLabelDay}`
                                                : `Plays after Matchday ${lockLabelDay}`}
                                          </span>
                                        </span>
                                      )
                                    ) : isHumanVsHuman ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onPlayMultiplayerCupMatch(
                                            buildMatchContext(
                                              activeLeague,
                                              'REGULAR',
                                              fix.id,
                                              home,
                                              away,
                                              `${fr ? 'Journée' : 'Matchday'} ${fix.matchday}`
                                            )
                                          )
                                        }
                                        className="min-h-[34px] px-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                                      >
                                        <Wifi className="w-3.5 h-3.5" />
                                        <span>{fr ? 'Jouer avec Amis' : 'Play with Friends'}</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onPlaySoloCupMatch(
                                            buildMatchContext(
                                              activeLeague,
                                              'REGULAR',
                                              fix.id,
                                              home,
                                              away,
                                              `${fr ? 'Journée' : 'Matchday'} ${fix.matchday}`
                                            )
                                          )
                                        }
                                        className="min-h-[34px] px-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                                      >
                                        <Play className="w-3.5 h-3.5 fill-current" />
                                        <span>{fr ? 'Jouer' : 'Play Match'}</span>
                                      </button>
                                    )}

                                    {isHumanVsHuman && onPlayPassAndPlayCupMatch && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onPlayPassAndPlayCupMatch(
                                            buildMatchContext(
                                              activeLeague,
                                              'REGULAR',
                                              fix.id,
                                              home,
                                              away,
                                              `${fr ? 'Journée' : 'Matchday'} ${fix.matchday}`
                                            )
                                          )
                                        }
                                        className="min-h-[34px] px-2.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                      >
                                        <Smartphone className="w-3.5 h-3.5" />
                                        <span>{fr ? 'Passer & Jouer' : 'Pass & Play'}</span>
                                      </button>
                                    )}

                                    {botUnlocked && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setManualScoreKey(isManualOpen ? null : manualKey);
                                          setManualHomeScore('');
                                          setManualAwayScore('');
                                        }}
                                        className="min-h-[34px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer"
                                      >
                                        {fr ? 'Pointage' : 'Score'}
                                      </button>
                                    )}
                                  </div>
                                )}
                            </div>

                            {isManualOpen && (
                              <div className="pt-2 border-t border-white/10 flex items-center gap-2 flex-wrap">
                                <input
                                  type="number"
                                  placeholder={home.name}
                                  value={manualHomeScore}
                                  onChange={(e) => setManualHomeScore(e.target.value)}
                                  className="w-32 min-h-[34px] px-2.5 rounded-lg bg-slate-900 border border-white/15 text-xs font-mono-num text-white"
                                />
                                <span className="text-xs text-slate-400">–</span>
                                <input
                                  type="number"
                                  placeholder={away.name}
                                  value={manualAwayScore}
                                  onChange={(e) => setManualAwayScore(e.target.value)}
                                  className="w-32 min-h-[34px] px-2.5 rounded-lg bg-slate-900 border border-white/15 text-xs font-mono-num text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSubmitManualRegularScore(fix)}
                                  className="min-h-[34px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                                >
                                  {fr ? 'Enregistrer' : 'Save Score'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: CANASTA CUP PLAYOFF BRACKET */}
      {subView === 'playoffs' && (
        <div className="space-y-4">
          {activeLeague.status === 'REGULAR_SEASON' ? (
            <div className="rounded-2xl bg-slate-950/75 border border-white/10 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <h4 className="text-sm font-extrabold text-amber-300">
                    {fr
                      ? 'Tableau Projeté des Séries — Coupe Canasta'
                      : 'Projected Canasta Cup Playoff Bracket'}
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {regularDone
                      ? fr
                        ? 'La saison régulière est complète. Lancez les séries éliminatoires maintenant !'
                        : 'Regular season is complete. Launch the Canasta Cup Playoffs now!'
                      : fr
                        ? `Terminez la saison régulière (${completedRegularCount}/${totalRegularCount} matchs) ou démarrez les séries dès maintenant selon le classement actuel.`
                        : `Finish the regular season (${completedRegularCount}/${totalRegularCount} games) or start playoffs early using current standings.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartPlayoffs}
                  disabled={completedRegularCount === 0}
                  className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Trophy className="w-4 h-4" />
                  <span>
                    {regularDone
                      ? fr
                        ? 'Lancer les Séries'
                        : 'Start Playoffs'
                      : fr
                        ? 'Démarrer Séries Maintenant'
                        : 'Start Playoffs Early'}
                  </span>
                </button>
              </div>

              {/* Projected Seed Preview */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeLeague.playoffTeamCount === 4 && standings.length >= 4 ? (
                  <>
                    <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3 space-y-1.5">
                      <div className="text-[11px] font-extrabold text-slate-400">
                        {fr ? 'Demi-finale 1 (#1 vs #4)' : 'Semifinal 1 (#1 vs #4)'}
                      </div>
                      <div className="text-xs font-extrabold text-white">
                        #1 {standings[0].team.name}{' '}
                        <span className="text-slate-400 font-normal">vs</span> #4{' '}
                        {standings[3].team.name}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3 space-y-1.5">
                      <div className="text-[11px] font-extrabold text-slate-400">
                        {fr ? 'Demi-finale 2 (#2 vs #3)' : 'Semifinal 2 (#2 vs #3)'}
                      </div>
                      <div className="text-xs font-extrabold text-white">
                        #2 {standings[1].team.name}{' '}
                        <span className="text-slate-400 font-normal">vs</span> #3{' '}
                        {standings[2].team.name}
                      </div>
                    </div>
                  </>
                ) : (
                  standings.length >= 2 && (
                    <div className="rounded-xl bg-amber-950/20 border border-amber-400/35 p-3 space-y-1.5 sm:col-span-2">
                      <div className="text-[11px] font-extrabold text-amber-300">
                        {fr ? 'Finale de la Coupe Canasta (#1 vs #2)' : 'Canasta Cup Final (#1 vs #2)'}
                      </div>
                      <div className="text-sm font-extrabold text-white">
                        #1 {standings[0].team.name}{' '}
                        <span className="text-slate-400 font-normal">vs</span> #2{' '}
                        {standings[1].team.name}
                      </div>
                    </div>
                  )
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              {/* Semifinals Column */}
              {activeLeague.playoffSeries.some((s) => s.round === 'SEMIFINAL') && (
                <div className="space-y-3">
                  <div className="text-xs font-extrabold text-slate-300">
                    {fr ? 'Demi-finales' : 'Semifinals'}
                  </div>
                  {activeLeague.playoffSeries
                    .filter((s) => s.round === 'SEMIFINAL')
                    .map((s) => renderSeriesCard(s))}
                </div>
              )}

              {/* Canasta Cup Final Column */}
              <div
                className={
                  activeLeague.playoffSeries.some((s) => s.round === 'SEMIFINAL')
                    ? 'space-y-3'
                    : 'lg:col-span-2 max-w-xl mx-auto w-full space-y-3'
                }
              >
                <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>{fr ? 'Finale — Coupe Canasta' : 'Canasta Cup Final'}</span>
                </div>
                {activeLeague.playoffSeries
                  .filter((s) => s.round === 'FINAL')
                  .map((s) => renderSeriesCard(s))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
