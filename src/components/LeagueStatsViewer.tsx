import React, { useMemo, useState } from 'react';
import { ArrowUpDown, BarChart3, Users } from 'lucide-react';
import { Language } from '../types/canasta';
import { PlayerAvatar } from './PlayerAvatar';
import {
  getPlayerNameColorClass,
  getSkillBadgeClasses,
  resolvePlayerGender,
} from '../data/players';
import {
  LeagueStats,
  PlayerStatRecord,
  SKILL_COMBO_ORDER,
  TeamStatRecord,
  compareHockeyStandingsDesc,
  getHockeyStandingStats,
  parseTeamDisplayName,
  resolveTeamSkillComboLabel,
} from '../data/botLeague';
import { buildLeagueReportHtml, openAndPrintReportHtml } from '../data/reportHtml';
import {
  ComboSummarySortDir,
  ComboSummarySortKey,
  DEFAULT_COMBO_SORT_DIR,
  DEFAULT_COMBO_SORT_KEY,
  getNextComboSortState,
  sortComboSummaryRows,
} from '../utils/comboSummarySort';

export type PlayerSortKey =
  | 'hockeyPts'
  | 'name'
  | 'matches'
  | 'rounds'
  | 'canastasPure'
  | 'canastasImpure'
  | 'firstCanasta'
  | 'lastCanasta'
  | 'roundsEnded'
  | 'footOpens'
  | 'footBonuses'
  | 'cut22'
  | 'points';

export type TeamSortKey =
  | 'hockeyPts'
  | 'name'
  | 'player1'
  | 'player2'
  | 'matches'
  | 'rounds'
  | 'canastasPure'
  | 'canastasImpure'
  | 'firstCanasta'
  | 'lastCanasta'
  | 'roundsEnded'
  | 'footOpens'
  | 'footBonuses'
  | 'cut22'
  | 'points';

export function printLeagueReportHtml(
  title: string,
  subtitle: string,
  teamList: TeamStatRecord[],
  playerList: PlayerStatRecord[],
  lang: Language = 'en'
): void {
  const html = buildLeagueReportHtml(title, subtitle, teamList, playerList, lang);
  openAndPrintReportHtml(html);
}

interface LeagueStatsViewerProps {
  leagueData: LeagueStats<string>;
  lang: Language;
  emptyTeamsMessage: string;
  emptyPlayersMessage: string;
  onSortedChange?: (teams: TeamStatRecord[], players: PlayerStatRecord[]) => void;
}

export const LeagueStatsViewer: React.FC<LeagueStatsViewerProps> = ({
  leagueData,
  lang,
  emptyTeamsMessage,
  emptyPlayersMessage,
  onSortedChange,
}) => {
  const fr = lang === 'fr';
  const [activeTab, setActiveTab] = useState<'teams' | 'players'>(
    leagueData.leagueId === 'all_combos' || leagueData.leagueId === 'balanced_teams'
      ? 'teams'
      : 'players'
  );
  const [playerSortKey, setPlayerSortKey] = useState<PlayerSortKey>('hockeyPts');
  const [playerSortDir, setPlayerSortDir] = useState<'asc' | 'desc'>('desc');
  const [teamSortKey, setTeamSortKey] = useState<TeamSortKey>('hockeyPts');
  const [teamSortDir, setTeamSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedCombo, setSelectedCombo] = useState<string>('all');
  const [comboSortKey, setComboSortKey] = useState<ComboSummarySortKey>(DEFAULT_COMBO_SORT_KEY);
  const [comboSortDir, setComboSortDir] = useState<ComboSummarySortDir>(DEFAULT_COMBO_SORT_DIR);

  React.useEffect(() => {
    setSelectedCombo('all');
    setComboSortKey(DEFAULT_COMBO_SORT_KEY);
    setComboSortDir(DEFAULT_COMBO_SORT_DIR);
    if (leagueData.leagueId === 'all_combos' || leagueData.leagueId === 'balanced_teams') {
      setActiveTab('teams');
    }
  }, [leagueData.leagueId]);

  const handleComboSort = (clickedKey: ComboSummarySortKey) => {
    const next = getNextComboSortState(comboSortKey, comboSortDir, clickedKey);
    setComboSortKey(next.key);
    setComboSortDir(next.dir);
  };

  const teamList = useMemo(() => {
    const raw = Object.values(leagueData.teams || {});
    return raw
      .map((tm) => {
        const parsed = parseTeamDisplayName(tm.teamName, tm.player1Name, tm.player2Name);
        return {
          ...tm,
          teamName: parsed.teamName,
          player1Name: parsed.player1,
          player2Name: parsed.player2,
        };
      })
      .sort((a, b) => {
        if (teamSortKey === 'hockeyPts') {
          const cmp = compareHockeyStandingsDesc(a, b);
          return teamSortDir === 'desc' ? cmp : -cmp;
        }
        if (teamSortKey === 'name') {
          return teamSortDir === 'asc'
            ? a.teamName.localeCompare(b.teamName)
            : b.teamName.localeCompare(a.teamName);
        }
        if (teamSortKey === 'player1') {
          return teamSortDir === 'asc'
            ? (a.player1Name ?? '').localeCompare(b.player1Name ?? '')
            : (b.player1Name ?? '').localeCompare(a.player1Name ?? '');
        }
        if (teamSortKey === 'player2') {
          return teamSortDir === 'asc'
            ? (a.player2Name ?? '').localeCompare(b.player2Name ?? '')
            : (b.player2Name ?? '').localeCompare(a.player2Name ?? '');
        }
        const getVal = (item: TeamStatRecord): number => {
          switch (teamSortKey) {
            case 'matches':
              return item.matchesPlayed > 0 ? item.matchesWon / item.matchesPlayed : 0;
            case 'rounds':
              return item.roundsPlayed > 0 ? item.roundsWon / item.roundsPlayed : 0;
            case 'canastasPure':
              return item.canastasPure;
            case 'canastasImpure':
              return item.canastasImpure;
            case 'firstCanasta':
              return item.firstCanastaOpens;
            case 'lastCanasta':
              return item.lastCanastaCloses;
            case 'roundsEnded':
              return item.roundsEndedCount;
            case 'footOpens':
              return item.footOpensCount;
            case 'footBonuses':
              return item.footBonuses;
            case 'cut22':
              return item.cut22Count;
            case 'points':
            default:
              return item.totalPoints;
          }
        };
        const diff = getVal(a) - getVal(b);
        return teamSortDir === 'asc' ? diff : -diff;
      });
  }, [leagueData.teams, teamSortKey, teamSortDir]);

  const playerList = useMemo(() => {
    const raw = Object.values(leagueData.players || {});
    return [...raw].sort((a, b) => {
      if (playerSortKey === 'hockeyPts') {
        const cmp = compareHockeyStandingsDesc(a, b);
        return playerSortDir === 'desc' ? cmp : -cmp;
      }
      if (playerSortKey === 'name') {
        return playerSortDir === 'asc'
          ? a.name.localeCompare(b.name)
          : b.name.localeCompare(a.name);
      }
      const getVal = (item: PlayerStatRecord): number => {
        switch (playerSortKey) {
          case 'matches':
            return item.matchesPlayed > 0 ? item.matchesWon / item.matchesPlayed : 0;
          case 'rounds':
            return item.roundsPlayed > 0 ? item.roundsWon / item.roundsPlayed : 0;
          case 'canastasPure':
            return item.canastasPure;
          case 'canastasImpure':
            return item.canastasImpure;
          case 'firstCanasta':
            return item.firstCanastaOpens;
          case 'lastCanasta':
            return item.lastCanastaCloses;
          case 'roundsEnded':
            return item.roundsEndedCount;
          case 'footOpens':
            return item.footOpensCount;
          case 'footBonuses':
            return item.footBonuses;
          case 'cut22':
            return item.cut22Count;
          case 'points':
          default:
            return item.totalPoints;
        }
      };
      const diff = getVal(a) - getVal(b);
      return playerSortDir === 'asc' ? diff : -diff;
    });
  }, [leagueData.players, playerSortKey, playerSortDir]);

  React.useEffect(() => {
    onSortedChange?.(teamList, playerList);
  }, [teamList, playerList, onSortedChange]);

  const comboSummaryRows = useMemo(() => {
    const rows = SKILL_COMBO_ORDER.map((comboLabel) => {
      const group = teamList.filter((t) => resolveTeamSkillComboLabel(t) === comboLabel);
      const matchesPlayed = group.reduce((s, t) => s + t.matchesPlayed, 0);
      const matchesWon = group.reduce((s, t) => s + t.matchesWon, 0);
      const matchesOTWon = group.reduce((s, t) => s + (t.matchesOTWon ?? 0), 0);
      const matchesOTLost = group.reduce((s, t) => s + (t.matchesOTLost ?? 0), 0);
      const hockey = getHockeyStandingStats({
        matchesPlayed,
        matchesWon,
        matchesOTWon,
        matchesOTLost,
      });
      const roundsPlayed = group.reduce((s, t) => s + t.roundsPlayed, 0);
      const roundsWon = group.reduce((s, t) => s + t.roundsWon, 0);
      const totalPoints = group.reduce((s, t) => s + t.totalPoints, 0);
      const canastasPure = group.reduce((s, t) => s + t.canastasPure, 0);
      const canastasImpure = group.reduce((s, t) => s + t.canastasImpure, 0);
      return {
        comboLabel,
        pairingsCount: group.length,
        matchesPlayed,
        matchesWon,
        hockey,
        winRate: hockey.winRate,
        roundsPlayed,
        roundsWon,
        roundWinRate: roundsPlayed > 0 ? Math.round((roundsWon / roundsPlayed) * 100) : 0,
        avgPoints: matchesPlayed > 0 ? Math.round(totalPoints / matchesPlayed) : 0,
        canastasPure,
        canastasImpure,
      };
    }).filter((r) => r.pairingsCount > 0);

    return sortComboSummaryRows(rows, comboSortKey, comboSortDir);
  }, [teamList, comboSortKey, comboSortDir]);

  const hasSkillCombos = comboSummaryRows.length >= 2;

  const displayedTeams = useMemo(() => {
    if (!hasSkillCombos || selectedCombo === 'all') return teamList;
    return teamList.filter((t) => resolveTeamSkillComboLabel(t) === selectedCombo);
  }, [teamList, hasSkillCombos, selectedCombo]);

  const activeDir = activeTab === 'players' ? playerSortDir : teamSortDir;

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 bg-slate-900/90 shrink-0 flex-wrap">
        <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-950 border border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab('players')}
            className={`min-h-[34px] px-3.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'players'
                ? 'bg-emerald-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            {fr ? 'Statistiques Joueurs' : 'Player Statistics'} ({playerList.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('teams')}
            className={`min-h-[34px] px-3.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'teams'
                ? 'bg-emerald-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            {fr ? 'Statistiques Équipes' : 'Team Statistics'} ({teamList.length})
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-300 flex-wrap">
          {activeTab === 'teams' && hasSkillCombos && (
            <select
              value={selectedCombo}
              onChange={(e) => setSelectedCombo(e.target.value)}
              aria-label={fr ? 'Filtrer par combinaison de niveaux' : 'Filter by team level combo'}
              className="bg-slate-950 border border-violet-400/40 rounded-lg px-2 py-1 text-xs text-violet-200 font-bold focus:outline-none"
            >
              <option value="all">
                {fr ? `Toutes combinaisons (${teamList.length})` : `All Combos (${teamList.length})`}
              </option>
              {SKILL_COMBO_ORDER.map((comboLabel) => {
                const count = teamList.filter((t) => resolveTeamSkillComboLabel(t) === comboLabel).length;
                if (count === 0) return null;
                return (
                  <option key={comboLabel} value={comboLabel}>
                    {comboLabel} ({count})
                  </option>
                );
              })}
            </select>
          )}
          <ArrowUpDown className="w-3.5 h-3.5 text-amber-400" />
          <span className="font-bold">{fr ? 'Trier par :' : 'Sort by:'}</span>
          {activeTab === 'players' ? (
            <select
              value={playerSortKey}
              onChange={(e) => {
                setPlayerSortKey(e.target.value as PlayerSortKey);
                setPlayerSortDir('desc');
              }}
              aria-label={fr ? 'Trier les joueurs' : 'Sort players'}
              className="bg-slate-950 border border-white/20 rounded-lg px-2 py-1 text-xs text-amber-300 font-bold focus:outline-none"
            >
              <option value="hockeyPts">{fr ? 'Points LNH (PTS)' : 'NHL Standings (PTS)'}</option>
              <option value="points">{fr ? 'Points Cartes (Total)' : 'Card Points (Total)'}</option>
              <option value="matches">{fr ? 'Taux de Victoire (Matchs)' : 'Win Rate (Matches)'}</option>
              <option value="rounds">{fr ? 'Manches Gagnées' : 'Rounds Won'}</option>
              <option value="canastasPure">{fr ? 'Canastas Pures' : 'Pure Canastas'}</option>
              <option value="canastasImpure">{fr ? 'Canastas Impures' : 'Impure Canastas'}</option>
              <option value="firstCanasta">{fr ? 'Premières Canastas' : 'First Canastas'}</option>
              <option value="lastCanasta">{fr ? 'Dernières Canastas' : 'Last Canastas'}</option>
              <option value="roundsEnded">{fr ? 'Fin de Manches' : 'Rounds Ended'}</option>
              <option value="footOpens">{fr ? 'Ouvertures de Pied' : 'Foot Opens'}</option>
              <option value="footBonuses">{fr ? 'Bonus de Pied' : 'Foot Bonuses'}</option>
              <option value="cut22">{fr ? 'Coupes 22' : 'Cut 22'}</option>
              <option value="name">{fr ? 'Nom du Joueur' : 'Player Name'}</option>
            </select>
          ) : (
            <select
              value={teamSortKey}
              onChange={(e) => {
                setTeamSortKey(e.target.value as TeamSortKey);
                setTeamSortDir('desc');
              }}
              aria-label={fr ? 'Trier les équipes' : 'Sort teams'}
              className="bg-slate-950 border border-white/20 rounded-lg px-2 py-1 text-xs text-amber-300 font-bold focus:outline-none"
            >
              <option value="hockeyPts">{fr ? 'Points LNH (PTS)' : 'NHL Standings (PTS)'}</option>
              <option value="points">{fr ? 'Points Cartes (Total)' : 'Card Points (Total)'}</option>
              <option value="matches">{fr ? 'Taux de Victoire' : 'Win Rate'}</option>
              <option value="rounds">{fr ? 'Manches Gagnées' : 'Rounds Won'}</option>
              <option value="canastasPure">{fr ? 'Canastas Pures' : 'Pure Canastas'}</option>
              <option value="canastasImpure">{fr ? 'Canastas Impures' : 'Impure Canastas'}</option>
              <option value="player1">{fr ? 'Joueur 1' : 'Player 1'}</option>
              <option value="player2">{fr ? 'Joueur 2' : 'Player 2'}</option>
              <option value="name">{fr ? "Nom de l'équipe" : 'Team Name'}</option>
            </select>
          )}
          <button
            type="button"
            onClick={() =>
              activeTab === 'players'
                ? setPlayerSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
                : setTeamSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
            }
            className="px-2 py-1 rounded-lg bg-slate-950 border border-white/20 text-amber-300 font-bold text-[11px] cursor-pointer"
            title={fr ? "Inverser l'ordre de tri" : 'Toggle sort direction'}
          >
            {activeDir === 'desc' ? 'DESC ↓' : 'ASC ↑'}
          </button>
        </div>
      </div>

      <div className="px-4 py-1.5 border-b border-white/5 bg-slate-950/70 text-[10.5px] text-slate-400 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <span>
          {fr
            ? 'Barème LNH : V (≤4M) = 2 pts · VP (M5+) = 2 pts · DP = 1 pt · D = 0 pt'
            : 'NHL Standings: W (≤4 Rd) = 2 pts · OTW (Rd 5+) = 2 pts · OTL = 1 pt · L = 0 pts'}
        </span>
      </div>

      <div className="p-3 sm:p-4 overflow-y-auto flex-1 space-y-2.5">
        {activeTab === 'teams' ? (
          teamList.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm">{emptyTeamsMessage}</div>
          ) : (
            <div className="space-y-3">
              {hasSkillCombos && (
                <div className="rounded-xl p-3 bg-slate-950/90 border border-violet-400/30 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-[11px] font-extrabold text-violet-300 uppercase tracking-wider">
                      {fr
                        ? 'Résumé par Combinaison de Niveaux (cliquez pour filtrer)'
                        : 'Performance by Team Level Combination (click row to filter)'}
                    </div>
                    {selectedCombo !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setSelectedCombo('all')}
                        className="text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                      >
                        {fr ? 'Afficher toutes (120)' : `Show all (${teamList.length})`}
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table
                      className="w-full text-[11px] border-collapse"
                      data-testid="combo-summary-table"
                    >
                      <thead>
                        <tr className="text-slate-400 border-b border-white/10">
                          {(
                            [
                              {
                                key: 'comboLabel',
                                label: fr ? 'Combinaison' : 'Team Combo',
                                align: 'left',
                                pad: 'pr-2',
                              },
                              {
                                key: 'pairingsCount',
                                label: fr ? 'Paires' : 'Pairs',
                                align: 'center',
                                pad: 'px-1.5',
                              },
                              { key: 'gp', label: 'GP', align: 'right', pad: 'px-1.5' },
                              { key: 'w', label: fr ? 'V' : 'W', align: 'right', pad: 'px-1.5' },
                              { key: 'otw', label: fr ? 'VP' : 'OTW', align: 'right', pad: 'px-1.5' },
                              { key: 'l', label: fr ? 'D' : 'L', align: 'right', pad: 'px-1.5' },
                              { key: 'otl', label: fr ? 'DP' : 'OTL', align: 'right', pad: 'px-1.5' },
                              { key: 'pts', label: 'PTS', align: 'right', pad: 'px-1.5' },
                              {
                                key: 'winRate',
                                label: fr ? '% Vic.' : 'Win %',
                                align: 'right',
                                pad: 'px-1.5',
                              },
                              {
                                key: 'avgPoints',
                                label: fr ? 'Score Moy.' : 'Avg Score',
                                align: 'right',
                                pad: 'pl-1.5',
                              },
                            ] as const
                          ).map((col) => {
                            const isActive = comboSortKey === col.key;
                            const ariaSort = isActive
                              ? comboSortDir === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : 'none';
                            const justifyClass =
                              col.align === 'left'
                                ? 'justify-start text-left'
                                : col.align === 'center'
                                  ? 'justify-center text-center'
                                  : 'justify-end text-right';
                            return (
                              <th
                                key={col.key}
                                scope="col"
                                aria-sort={ariaSort}
                                className={`${col.pad} py-1 font-bold whitespace-nowrap`}
                              >
                                <button
                                  type="button"
                                  data-testid={`combo-sort-${col.key}`}
                                  onClick={() => handleComboSort(col.key)}
                                  title={
                                    fr
                                      ? `Trier par ${col.label}`
                                      : `Sort by ${col.label}`
                                  }
                                  className={`w-full min-h-[32px] inline-flex items-center gap-0.5 cursor-pointer select-none transition-colors rounded px-1 -mx-1 ${justifyClass} ${
                                    isActive
                                      ? 'text-amber-300 font-black bg-amber-400/10'
                                      : col.key === 'pts'
                                        ? 'text-amber-300/80 hover:text-amber-200 hover:bg-white/5'
                                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                                  }`}
                                >
                                  <span>{col.label}</span>
                                  <span
                                    aria-hidden="true"
                                    className={`text-[10px] leading-none ${
                                      isActive ? 'text-amber-300 opacity-100' : 'opacity-40'
                                    }`}
                                  >
                                    {isActive ? (comboSortDir === 'desc' ? '↓' : '↑') : '↕'}
                                  </span>
                                </button>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {comboSummaryRows.map((row) => {
                          const isSelected = selectedCombo === row.comboLabel;
                          return (
                            <tr
                              key={row.comboLabel}
                              onClick={() =>
                                setSelectedCombo((prev) =>
                                  prev === row.comboLabel ? 'all' : row.comboLabel
                                )
                              }
                              className={`border-b border-white/5 cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-violet-500/25 text-white'
                                  : 'hover:bg-white/5 text-slate-200'
                              }`}
                            >
                              <td className="py-1.5 pr-2 font-extrabold whitespace-nowrap">
                                {row.comboLabel}
                              </td>
                              <td className="text-center px-1.5 py-1.5 font-mono-num text-slate-400">
                                {row.pairingsCount}
                              </td>
                              <td className="text-right px-1.5 py-1.5 font-mono-num text-slate-300">
                                {row.hockey.gp.toLocaleString()}
                              </td>
                              <td className="text-right px-1.5 py-1.5 font-mono-num text-emerald-300">
                                {row.hockey.w.toLocaleString()}
                              </td>
                              <td className="text-right px-1.5 py-1.5 font-mono-num text-teal-300">
                                {row.hockey.otw.toLocaleString()}
                              </td>
                              <td className="text-right px-1.5 py-1.5 font-mono-num text-rose-300">
                                {row.hockey.l.toLocaleString()}
                              </td>
                              <td className="text-right px-1.5 py-1.5 font-mono-num text-amber-200">
                                {row.hockey.otl.toLocaleString()}
                              </td>
                              <td className="text-right px-1.5 py-1.5 font-mono-num font-black text-amber-300">
                                {row.hockey.pts.toLocaleString()}
                              </td>
                              <td className="text-right px-1.5 py-1.5 font-mono-num font-extrabold text-emerald-300">
                                {row.winRate}%
                              </td>
                              <td className="text-right pl-1.5 py-1.5 font-mono-num font-extrabold text-purple-300">
                                {row.avgPoints.toLocaleString()}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {displayedTeams.map((team, idx) => {
                const hockey = getHockeyStandingStats(team);
                const winRate = hockey.winRate;
                const roundWinRate =
                  team.roundsPlayed > 0
                    ? Math.round((team.roundsWon / team.roundsPlayed) * 100)
                    : 0;
                const avgPoints =
                  team.matchesPlayed > 0
                    ? Math.round(team.totalPoints / team.matchesPlayed)
                    : 0;
                return (
                  <div
                    key={`team_${idx}_${team.teamName}`}
                    className="rounded-xl p-3 bg-slate-950/80 border border-white/10 flex flex-col gap-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-xl font-mono-num text-xs font-extrabold flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                                ? 'bg-slate-300 text-slate-950'
                                : idx === 2
                                  ? 'bg-amber-700 text-white'
                                  : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          #{idx + 1}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-extrabold text-white">{team.teamName}</span>
                            {(() => {
                              const comboTag = resolveTeamSkillComboLabel(team);
                              return comboTag && comboTag !== team.teamName ? (
                                <span className="px-1.5 py-0.5 rounded bg-violet-500/20 border border-violet-400/35 text-violet-200 text-[10px] font-bold">
                                  {comboTag}
                                </span>
                              ) : null;
                            })()}
                            <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/40 text-amber-300 font-mono-num text-[11px] font-black">
                              {hockey.pts.toLocaleString()} PTS
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num mt-0.5">
                            <span className="text-slate-400">
                              <strong className="text-white">{hockey.gp.toLocaleString()}</strong> GP
                            </span>
                            <span className="text-emerald-300">
                              <strong>{hockey.w.toLocaleString()}</strong> {fr ? 'V' : 'W'}
                            </span>
                            <span className="text-teal-300">
                              <strong>{hockey.otw.toLocaleString()}</strong> {fr ? 'VP' : 'OTW'}
                            </span>
                            <span className="text-rose-300">
                              <strong>{hockey.l.toLocaleString()}</strong> {fr ? 'D' : 'L'}
                            </span>
                            <span className="text-amber-200">
                              <strong>{hockey.otl.toLocaleString()}</strong> {fr ? 'DP' : 'OTL'}
                            </span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-400">
                              {winRate}% · {team.roundsWon}/{team.roundsPlayed} {fr ? 'manches' : 'rounds'} ({roundWinRate}%)
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 bg-slate-900/60 rounded-lg px-3 py-1.5 border border-white/5 shrink-0">
                        <div className="flex items-center gap-1.5">
                          <PlayerAvatar name={team.player1Name ?? 'Player 1'} size="sm" />
                          <span
                            className={`text-xs font-extrabold ${getPlayerNameColorClass(
                              resolvePlayerGender(team.player1Name ?? 'Player 1'),
                              false
                            )}`}
                          >
                            {team.player1Name}
                          </span>
                        </div>
                        <span className="text-slate-600 font-bold">&amp;</span>
                        <div className="flex items-center gap-1.5">
                          <PlayerAvatar name={team.player2Name ?? 'Player 2'} size="sm" />
                          <span
                            className={`text-xs font-extrabold ${getPlayerNameColorClass(
                              resolvePlayerGender(team.player2Name ?? 'Player 2'),
                              false
                            )}`}
                          >
                            {team.player2Name}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-slate-900/90 rounded-lg px-3 py-1.5 border border-white/5 overflow-x-auto no-scrollbar">
                      <div className="text-center px-2 border-r border-white/10 shrink-0">
                        <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                          {fr ? 'Fins' : 'Rounds Out'}
                        </div>
                        <div className="text-xs font-mono-num font-extrabold text-rose-300">
                          {team.roundsEndedCount.toLocaleString()}
                        </div>
                      </div>

                      <div className="text-center px-2 border-r border-white/10 shrink-0">
                        <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                          {fr ? 'Coupes 22' : 'Cut 22'}
                        </div>
                        <div className="text-xs font-mono-num font-extrabold text-indigo-300">
                          {team.cut22Count.toLocaleString()}
                        </div>
                      </div>

                      <div className="flex flex-col items-center border-r border-white/10 pr-2.5 shrink-0">
                        <div className="text-[8px] text-amber-300 uppercase tracking-wider font-extrabold mb-0.5">
                          Canasta
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="text-center px-1.5 border-r border-white/10 shrink-0">
                            <div className="text-[8px] text-slate-400 uppercase tracking-wider">Pure</div>
                            <div className="text-xs font-mono-num font-extrabold text-amber-300">
                              {team.canastasPure.toLocaleString()}
                            </div>
                          </div>
                          <div className="text-center px-1.5 border-r border-white/10 shrink-0">
                            <div className="text-[8px] text-slate-400 uppercase tracking-wider">Impure</div>
                            <div className="text-xs font-mono-num font-extrabold text-yellow-300">
                              {team.canastasImpure.toLocaleString()}
                            </div>
                          </div>
                          <div className="text-center px-1.5 border-r border-white/10 shrink-0">
                            <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                              {fr ? '1ères' : '1st'}
                            </div>
                            <div className="text-xs font-mono-num font-extrabold text-emerald-300">
                              {team.firstCanastaOpens.toLocaleString()}
                            </div>
                          </div>
                          <div className="text-center px-1.5 shrink-0">
                            <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                              {fr ? 'Dern.' : 'Last'}
                            </div>
                            <div className="text-xs font-mono-num font-extrabold text-teal-300">
                              {team.lastCanastaCloses.toLocaleString()}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-center border-r border-white/10 px-2.5 shrink-0">
                        <div className="text-[8px] text-sky-300 uppercase tracking-wider font-extrabold mb-0.5">
                          Foot
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="text-center px-1.5 border-r border-white/10 shrink-0">
                            <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                              {fr ? 'Ouvert' : 'Opens'}
                            </div>
                            <div className="text-xs font-mono-num font-extrabold text-sky-300">
                              {team.footOpensCount.toLocaleString()}
                            </div>
                          </div>
                          <div className="text-center px-1.5 shrink-0">
                            <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                              {fr ? 'Bonus' : 'Bon.'}
                            </div>
                            <div className="text-xs font-mono-num font-extrabold text-amber-200">
                              {team.footBonuses.toLocaleString()}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-center pl-2 shrink-0">
                        <div className="text-[8px] text-purple-300 uppercase tracking-wider font-extrabold mb-0.5">
                          Points
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="text-center px-1.5 border-r border-white/10 shrink-0">
                            <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                              {fr ? 'Moy.' : 'Avg'}
                            </div>
                            <div className="text-xs font-mono-num font-extrabold text-purple-200">
                              {avgPoints.toLocaleString()}
                            </div>
                          </div>
                          <div className="text-center px-1.5 shrink-0">
                            <div className="text-[8px] text-slate-400 uppercase tracking-wider">Total</div>
                            <div className="text-xs font-mono-num font-extrabold text-purple-300">
                              {team.totalPoints.toLocaleString()}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              </div>
            </div>
          )
        ) : playerList.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-sm">{emptyPlayersMessage}</div>
        ) : (
          <div className="space-y-2.5">
            {playerList.map((pl, idx) => {
              const hockey = getHockeyStandingStats(pl);
              const winRate = hockey.winRate;
              const roundWinRate =
                pl.roundsPlayed > 0
                  ? Math.round((pl.roundsWon / pl.roundsPlayed) * 100)
                  : 0;
              const avgPoints =
                pl.matchesPlayed > 0
                  ? Math.round(pl.totalPoints / pl.matchesPlayed)
                  : 0;
              const nameColor = getPlayerNameColorClass(pl.gender, false);
              return (
                <div
                  key={`player_${idx}_${pl.name}`}
                  className="rounded-xl p-3 bg-slate-950/80 border border-white/10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg font-mono-num text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-amber-400 text-slate-950'
                          : idx === 1
                            ? 'bg-slate-300 text-slate-950'
                            : idx === 2
                              ? 'bg-amber-700 text-white'
                              : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      #{idx + 1}
                    </div>
                    <PlayerAvatar
                      name={pl.name}
                      gender={pl.gender}
                      skillLevel={pl.skillLevel}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-sm font-extrabold truncate ${nameColor}`}>
                          {pl.name}
                        </span>
                        <span
                          className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded border ${
                            pl.isHuman
                              ? 'bg-emerald-400/20 border-emerald-400/50 text-emerald-200'
                              : getSkillBadgeClasses(pl.skillLevel)
                          }`}
                        >
                          {pl.isHuman ? (fr ? 'HUMAIN' : 'HUMAN') : pl.skillLevel.toUpperCase()}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/40 text-amber-300 font-mono-num text-[10.5px] font-black">
                          {hockey.pts.toLocaleString()} PTS
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num mt-0.5">
                        <span className="text-slate-400">
                          <strong className="text-white">{hockey.gp.toLocaleString()}</strong> GP
                        </span>
                        <span className="text-emerald-300">
                          <strong>{hockey.w.toLocaleString()}</strong> {fr ? 'V' : 'W'}
                        </span>
                        <span className="text-teal-300">
                          <strong>{hockey.otw.toLocaleString()}</strong> {fr ? 'VP' : 'OTW'}
                        </span>
                        <span className="text-rose-300">
                          <strong>{hockey.l.toLocaleString()}</strong> {fr ? 'D' : 'L'}
                        </span>
                        <span className="text-amber-200">
                          <strong>{hockey.otl.toLocaleString()}</strong> {fr ? 'DP' : 'OTL'}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-400">
                          {winRate}% · {pl.roundsWon}/{pl.roundsPlayed} {fr ? 'manches' : 'rounds'} ({roundWinRate}%)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 bg-slate-900/90 rounded-lg px-2 py-1.5 border border-white/5 shrink-0 overflow-x-auto no-scrollbar">
                    <div className="text-center px-1.5 border-r border-white/10 shrink-0">
                      <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                        {fr ? 'Fins' : 'Rounds Out'}
                      </div>
                      <div className="text-[11px] font-mono-num font-extrabold text-rose-300">
                        {pl.roundsEndedCount.toLocaleString()}
                      </div>
                    </div>

                    <div className="text-center px-1.5 border-r border-white/10 shrink-0">
                      <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                        {fr ? 'Coupes 22' : 'Cut 22'}
                      </div>
                      <div className="text-[11px] font-mono-num font-extrabold text-indigo-300">
                        {pl.cut22Count.toLocaleString()}
                      </div>
                    </div>

                    <div className="flex flex-col items-center border-r border-white/10 px-1.5 shrink-0">
                      <div className="text-[8px] text-amber-300 uppercase tracking-wider font-extrabold mb-0.5">
                        Canasta
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="text-center px-1 border-r border-white/10 shrink-0">
                          <div className="text-[8px] text-slate-400 uppercase tracking-wider">Pure</div>
                          <div className="text-[11px] font-mono-num font-extrabold text-amber-300">
                            {pl.canastasPure.toLocaleString()}
                          </div>
                        </div>
                        <div className="text-center px-1 border-r border-white/10 shrink-0">
                          <div className="text-[8px] text-slate-400 uppercase tracking-wider">Impure</div>
                          <div className="text-[11px] font-mono-num font-extrabold text-yellow-300">
                            {pl.canastasImpure.toLocaleString()}
                          </div>
                        </div>
                        <div className="text-center px-1 border-r border-white/10 shrink-0">
                          <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                            {fr ? '1ères' : '1st'}
                          </div>
                          <div className="text-[11px] font-mono-num font-extrabold text-emerald-300">
                            {pl.firstCanastaOpens.toLocaleString()}
                          </div>
                        </div>
                        <div className="text-center px-1 shrink-0">
                          <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                            {fr ? 'Dern.' : 'Last'}
                          </div>
                          <div className="text-[11px] font-mono-num font-extrabold text-teal-300">
                            {pl.lastCanastaCloses.toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-center border-r border-white/10 px-1.5 mx-0.5 shrink-0">
                      <div className="text-[8px] text-sky-300 uppercase tracking-wider font-extrabold mb-0.5">
                        Foot
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="text-center px-1 border-r border-white/10 shrink-0">
                          <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                            {fr ? 'Ouvert' : 'Opens'}
                          </div>
                          <div className="text-[11px] font-mono-num font-extrabold text-sky-300">
                            {pl.footOpensCount.toLocaleString()}
                          </div>
                        </div>
                        <div className="text-center px-1 shrink-0">
                          <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                            {fr ? 'Bonus' : 'Bon.'}
                          </div>
                          <div className="text-[11px] font-mono-num font-extrabold text-amber-200">
                            {pl.footBonuses.toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-center pl-1.5 shrink-0">
                      <div className="text-[8px] text-purple-300 uppercase tracking-wider font-extrabold mb-0.5">
                        Points
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="text-center px-1 border-r border-white/10 shrink-0">
                          <div className="text-[8px] text-slate-400 uppercase tracking-wider">
                            {fr ? 'Moy.' : 'Avg'}
                          </div>
                          <div className="text-[11px] font-mono-num font-extrabold text-purple-200">
                            {avgPoints.toLocaleString()}
                          </div>
                        </div>
                        <div className="text-center px-1 shrink-0">
                          <div className="text-[8px] text-slate-400 uppercase tracking-wider">Total</div>
                          <div className="text-[11px] font-mono-num font-extrabold text-purple-300">
                            {pl.totalPoints.toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
