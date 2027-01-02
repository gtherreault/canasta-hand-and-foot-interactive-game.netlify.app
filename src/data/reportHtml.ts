import { BotSkillLevel, Language } from '../types/canasta';
import {
  HUMAN_LEAGUE_IDS,
  HumanLeagueId,
  HumanStandingsStore,
  HumanVsAiComparison,
  PlayerStatRecord,
  SKILL_COMBO_ORDER,
  TeamStatRecord,
  compareHockeyStandingsDesc,
  getHockeyStandingStats,
  parseTeamDisplayName,
  resolveTeamSkillComboLabel,
} from './botLeague';

export function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const REPORT_BASE_STYLES = `
  @page { size: landscape; margin: 10mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; padding: 18px; color: #111827; background: #ffffff; }
  h1 { font-size: 18px; margin: 0 0 4px 0; color: #0f172a; }
  h2 { font-size: 14px; margin: 18px 0 8px 0; color: #0f172a; border-bottom: 2px solid #e2e8f0; padding-bottom: 4px; }
  h3 { font-size: 12.5px; margin: 14px 0 6px 0; color: #1e293b; }
  p.meta { font-size: 11.5px; color: #475569; margin: 2px 0 12px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; margin-bottom: 14px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: right; font-size: 10.5px; white-space: nowrap; }
  th { background: #f1f5f9; text-align: center; font-weight: 700; color: #0f172a; }
  th.left, td.left { text-align: left; white-space: normal; }
  td.center { text-align: center; }
  td.pct { font-weight: 600; color: #0f766e; }
  tr.total-row td { background: #f8fafc; font-weight: 700; border-top: 2px solid #94a3b8; }
  .empty-note { font-size: 12px; color: #64748b; font-style: italic; margin: 8px 0 14px 0; }
  @media print { body { padding: 6px; } h2 { page-break-after: avoid; } table { page-break-inside: auto; } tr { page-break-inside: avoid; } }
`;

interface UnifiedStatMetrics {
  matchesWon: number;
  matchesPlayed: number;
  matchesOTWon?: number;
  matchesOTLost?: number;
  roundsWon: number;
  roundsPlayed: number;
  roundsEndedCount: number;
  cut22Count: number;
  canastasPure: number;
  canastasImpure: number;
  firstCanastaOpens: number;
  lastCanastaCloses: number;
  footOpensCount: number;
  footBonuses: number;
  totalPoints: number;
}

function pctLabel(won: number, played: number): string {
  if (played <= 0) return '—';
  return `${Math.round((won / played) * 100)}%`;
}

function avgPtsLabel(totalPoints: number, matchesPlayed: number): string {
  if (matchesPlayed <= 0) return '—';
  return Math.round(totalPoints / matchesPlayed).toLocaleString();
}

function renderUnifiedStatHeaderRow1(fr: boolean): string {
  return `
    <th colspan="6">${escapeHtml(fr ? 'Classement LNH' : 'NHL Standings')}</th>
    <th colspan="3">${escapeHtml(fr ? 'Gagnés/Joués' : 'Won/Played')}</th>
    <th rowspan="2">${escapeHtml(fr ? 'Fins' : 'Rounds Out')}</th>
    <th rowspan="2">${escapeHtml(fr ? 'Coupe 22' : 'Cut 22')}</th>
    <th colspan="4">Canasta</th>
    <th colspan="2">Foot</th>
    <th colspan="2">${escapeHtml(fr ? 'Score' : 'Card Score')}</th>
  `;
}

function renderUnifiedStatHeaderRow2(fr: boolean): string {
  return `
    <th>GP</th>
    <th>${escapeHtml(fr ? 'V' : 'W')}</th>
    <th>${escapeHtml(fr ? 'VP' : 'OTW')}</th>
    <th>${escapeHtml(fr ? 'D' : 'L')}</th>
    <th>${escapeHtml(fr ? 'DP' : 'OTL')}</th>
    <th>PTS</th>
    <th>${escapeHtml(fr ? '% Vic.' : 'Win %')}</th>
    <th>${escapeHtml(fr ? 'Manches' : 'Rounds')}</th>
    <th>${escapeHtml(fr ? '% Manches' : 'Round %')}</th>
    <th>Pure</th>
    <th>Impure</th>
    <th>${escapeHtml(fr ? '1ères' : '1st')}</th>
    <th>${escapeHtml(fr ? 'Dern.' : 'Last')}</th>
    <th>${escapeHtml(fr ? 'Ouvert' : 'Opens')}</th>
    <th>${escapeHtml(fr ? 'Bon.' : 'Bon.')}</th>
    <th>${escapeHtml(fr ? 'Moy.' : 'Avg')}</th>
    <th>Total</th>
  `;
}

function renderUnifiedStatCells(m: UnifiedStatMetrics, showDashWhenZero = false): string {
  const empty = showDashWhenZero && m.matchesPlayed === 0;
  const h = getHockeyStandingStats(m);
  return `
    <td>${empty ? '—' : h.gp.toLocaleString()}</td>
    <td>${empty ? '—' : h.w.toLocaleString()}</td>
    <td>${empty ? '—' : h.otw.toLocaleString()}</td>
    <td>${empty ? '—' : h.l.toLocaleString()}</td>
    <td>${empty ? '—' : h.otl.toLocaleString()}</td>
    <td style="font-weight:800;color:#b45309;">${empty ? '—' : h.pts.toLocaleString()}</td>
    <td class="pct">${empty ? '—' : pctLabel(m.matchesWon, m.matchesPlayed)}</td>
    <td>${empty ? '—' : `${m.roundsWon}/${m.roundsPlayed}`}</td>
    <td class="pct">${empty ? '—' : pctLabel(m.roundsWon, m.roundsPlayed)}</td>
    <td>${empty ? '—' : m.roundsEndedCount.toLocaleString()}</td>
    <td>${empty ? '—' : m.cut22Count.toLocaleString()}</td>
    <td>${empty ? '—' : m.canastasPure.toLocaleString()}</td>
    <td>${empty ? '—' : m.canastasImpure.toLocaleString()}</td>
    <td>${empty ? '—' : m.firstCanastaOpens.toLocaleString()}</td>
    <td>${empty ? '—' : m.lastCanastaCloses.toLocaleString()}</td>
    <td>${empty ? '—' : m.footOpensCount.toLocaleString()}</td>
    <td>${empty ? '—' : m.footBonuses.toLocaleString()}</td>
    <td>${empty ? '—' : avgPtsLabel(m.totalPoints, m.matchesPlayed)}</td>
    <td>${empty ? '—' : m.totalPoints.toLocaleString()}</td>
  `;
}

function renderTeamsTableHtml(teamList: readonly TeamStatRecord[], fr: boolean): string {
  if (teamList.length === 0) {
    return `<p class="empty-note">${escapeHtml(
      fr ? 'Aucune statistique d’équipe enregistrée.' : 'No team statistics recorded yet.'
    )}</p>`;
  }

  let html = `<table><thead><tr>
    <th rowspan="2">#</th>
    <th rowspan="2" class="left">${escapeHtml(fr ? 'Équipe' : 'Team')}</th>
    <th rowspan="2" class="left">${escapeHtml(fr ? 'Joueur 1' : 'Player 1')}</th>
    <th rowspan="2" class="left">${escapeHtml(fr ? 'Joueur 2' : 'Player 2')}</th>
    ${renderUnifiedStatHeaderRow1(fr)}
  </tr><tr>
    ${renderUnifiedStatHeaderRow2(fr)}
  </tr></thead><tbody>`;

  teamList.forEach((tm, idx) => {
    const parsed = parseTeamDisplayName(tm.teamName, tm.player1Name, tm.player2Name);
    html += `<tr>
      <td class="center">#${idx + 1}</td>
      <td class="left">${escapeHtml(parsed.teamName)}</td>
      <td class="left">${escapeHtml(parsed.player1)}</td>
      <td class="left">${escapeHtml(parsed.player2)}</td>
      ${renderUnifiedStatCells(tm)}
    </tr>`;
  });

  html += `</tbody></table>`;
  return html;
}

function renderPlayersTableHtml(playerList: readonly PlayerStatRecord[], fr: boolean): string {
  if (playerList.length === 0) {
    return `<p class="empty-note">${escapeHtml(
      fr ? 'Aucune statistique de joueur enregistrée.' : 'No player statistics recorded yet.'
    )}</p>`;
  }

  let html = `<table><thead><tr>
    <th rowspan="2">#</th>
    <th rowspan="2" class="left">${escapeHtml(fr ? 'Joueur' : 'Player')}</th>
    <th rowspan="2">${escapeHtml(fr ? 'Rôle / Niveau' : 'Role / Skill')}</th>
    ${renderUnifiedStatHeaderRow1(fr)}
  </tr><tr>
    ${renderUnifiedStatHeaderRow2(fr)}
  </tr></thead><tbody>`;

  playerList.forEach((pl, idx) => {
    const role = pl.isHuman ? (fr ? 'HUMAIN' : 'HUMAN') : pl.skillLevel.toUpperCase();
    html += `<tr>
      <td class="center">#${idx + 1}</td>
      <td class="left">${escapeHtml(pl.name)} (${escapeHtml(pl.gender)})</td>
      <td class="center">${escapeHtml(role)}</td>
      ${renderUnifiedStatCells(pl)}
    </tr>`;
  });

  html += `</tbody></table>`;
  return html;
}

const BOT_SKILL_ORDER: readonly BotSkillLevel[] = ['guru', 'expert', 'intermediate', 'beginner'];
const BOT_SKILL_LABELS: Record<BotSkillLevel, { en: string; fr: string }> = {
  guru: { en: 'Guru Bots', fr: 'Bots Guru' },
  expert: { en: 'Expert Bots', fr: 'Bots Expert' },
  intermediate: { en: 'Intermediate Bots', fr: 'Bots Intermédiaire' },
  beginner: { en: 'Beginner Bots', fr: 'Bots Débutant' },
};

function sumPlayerMetrics(players: readonly PlayerStatRecord[]): UnifiedStatMetrics {
  return players.reduce<UnifiedStatMetrics>(
    (acc, pl) => ({
      matchesWon: acc.matchesWon + pl.matchesWon,
      matchesPlayed: acc.matchesPlayed + pl.matchesPlayed,
      matchesOTWon: (acc.matchesOTWon ?? 0) + (pl.matchesOTWon ?? 0),
      matchesOTLost: (acc.matchesOTLost ?? 0) + (pl.matchesOTLost ?? 0),
      roundsWon: acc.roundsWon + pl.roundsWon,
      roundsPlayed: acc.roundsPlayed + pl.roundsPlayed,
      roundsEndedCount: acc.roundsEndedCount + pl.roundsEndedCount,
      cut22Count: acc.cut22Count + pl.cut22Count,
      canastasPure: acc.canastasPure + pl.canastasPure,
      canastasImpure: acc.canastasImpure + pl.canastasImpure,
      firstCanastaOpens: acc.firstCanastaOpens + pl.firstCanastaOpens,
      lastCanastaCloses: acc.lastCanastaCloses + pl.lastCanastaCloses,
      footOpensCount: acc.footOpensCount + pl.footOpensCount,
      footBonuses: acc.footBonuses + pl.footBonuses,
      totalPoints: acc.totalPoints + pl.totalPoints,
    }),
    {
      matchesWon: 0,
      matchesPlayed: 0,
      matchesOTWon: 0,
      matchesOTLost: 0,
      roundsWon: 0,
      roundsPlayed: 0,
      roundsEndedCount: 0,
      cut22Count: 0,
      canastasPure: 0,
      canastasImpure: 0,
      firstCanastaOpens: 0,
      lastCanastaCloses: 0,
      footOpensCount: 0,
      footBonuses: 0,
      totalPoints: 0,
    }
  );
}

function renderSkillSummaryTableHtml(playerList: readonly PlayerStatRecord[], fr: boolean): string {
  const nonHumanPlayers = playerList.filter((p) => !p.isHuman);
  const distinctSkills = new Set(nonHumanPlayers.map((p) => p.skillLevel));
  if (nonHumanPlayers.length === 0 || distinctSkills.size < 2) {
    return '';
  }

  let rowsHtml = '';
  for (const skill of BOT_SKILL_ORDER) {
    const group = nonHumanPlayers.filter((p) => p.skillLevel === skill);
    if (group.length === 0) continue;
    const totals = sumPlayerMetrics(group);
    rowsHtml += `<tr>
      <td class="left"><strong>${escapeHtml(BOT_SKILL_LABELS[skill][fr ? 'fr' : 'en'])}</strong></td>
      ${renderUnifiedStatCells(totals, true)}
    </tr>`;
  }

  const overall = sumPlayerMetrics(nonHumanPlayers);
  rowsHtml += `<tr class="total-row">
    <td class="left">${escapeHtml(fr ? 'Total Tous Niveaux IA' : 'Overall All AI Levels')}</td>
    ${renderUnifiedStatCells(overall, false)}
  </tr>`;

  return `
    <h2>${escapeHtml(fr ? 'Performance par Niveau de Bot IA' : 'Performance by AI Skill Level')}</h2>
    <table>
      <thead>
        <tr>
          <th rowspan="2" class="left">${escapeHtml(fr ? 'Niveau IA' : 'Skill Level')}</th>
          ${renderUnifiedStatHeaderRow1(fr)}
        </tr>
        <tr>
          ${renderUnifiedStatHeaderRow2(fr)}
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
}

const SKILL_COMBO_LABELS_FR: Record<string, string> = {
  'Guru + Guru': 'Guru + Guru',
  'Guru + Expert': 'Guru + Expert',
  'Guru + Intermediate': 'Guru + Intermédiaire',
  'Guru + Beginner': 'Guru + Débutant',
  'Expert + Expert': 'Expert + Expert',
  'Expert + Intermediate': 'Expert + Intermédiaire',
  'Expert + Beginner': 'Expert + Débutant',
  'Intermediate + Intermediate': 'Intermédiaire + Intermédiaire',
  'Intermediate + Beginner': 'Intermédiaire + Débutant',
  'Beginner + Beginner': 'Débutant + Débutant',
};

function sumTeamMetrics(teams: readonly TeamStatRecord[]): UnifiedStatMetrics {
  return teams.reduce<UnifiedStatMetrics>(
    (acc, tm) => ({
      matchesWon: acc.matchesWon + tm.matchesWon,
      matchesPlayed: acc.matchesPlayed + tm.matchesPlayed,
      matchesOTWon: (acc.matchesOTWon ?? 0) + (tm.matchesOTWon ?? 0),
      matchesOTLost: (acc.matchesOTLost ?? 0) + (tm.matchesOTLost ?? 0),
      roundsWon: acc.roundsWon + tm.roundsWon,
      roundsPlayed: acc.roundsPlayed + tm.roundsPlayed,
      roundsEndedCount: acc.roundsEndedCount + tm.roundsEndedCount,
      cut22Count: acc.cut22Count + tm.cut22Count,
      canastasPure: acc.canastasPure + tm.canastasPure,
      canastasImpure: acc.canastasImpure + tm.canastasImpure,
      firstCanastaOpens: acc.firstCanastaOpens + tm.firstCanastaOpens,
      lastCanastaCloses: acc.lastCanastaCloses + tm.lastCanastaCloses,
      footOpensCount: acc.footOpensCount + tm.footOpensCount,
      footBonuses: acc.footBonuses + tm.footBonuses,
      totalPoints: acc.totalPoints + tm.totalPoints,
    }),
    {
      matchesWon: 0,
      matchesPlayed: 0,
      matchesOTWon: 0,
      matchesOTLost: 0,
      roundsWon: 0,
      roundsPlayed: 0,
      roundsEndedCount: 0,
      cut22Count: 0,
      canastasPure: 0,
      canastasImpure: 0,
      firstCanastaOpens: 0,
      lastCanastaCloses: 0,
      footOpensCount: 0,
      footBonuses: 0,
      totalPoints: 0,
    }
  );
}

function renderTeamComboSummaryTableHtml(
  teamList: readonly TeamStatRecord[],
  fr: boolean
): string {
  const comboGroups = SKILL_COMBO_ORDER.map((comboLabel) => {
    const group = teamList.filter((tm) => resolveTeamSkillComboLabel(tm) === comboLabel);
    return {
      comboLabel,
      pairingsCount: group.length,
      totals: sumTeamMetrics(group),
    };
  }).filter((g) => g.pairingsCount > 0);

  if (comboGroups.length < 2) {
    return '';
  }

  comboGroups.sort((a, b) => {
    const ha = getHockeyStandingStats(a.totals);
    const hb = getHockeyStandingStats(b.totals);
    if (hb.pts !== ha.pts) return hb.pts - ha.pts;
    if (hb.ptsPct !== ha.ptsPct) return hb.ptsPct - ha.ptsPct;
    const avgA = a.totals.matchesPlayed > 0 ? a.totals.totalPoints / a.totals.matchesPlayed : 0;
    const avgB = b.totals.matchesPlayed > 0 ? b.totals.totalPoints / b.totals.matchesPlayed : 0;
    return avgB - avgA;
  });

  let rowsHtml = '';
  for (const g of comboGroups) {
    const displayLabel = fr ? (SKILL_COMBO_LABELS_FR[g.comboLabel] ?? g.comboLabel) : g.comboLabel;
    rowsHtml += `<tr>
      <td class="left"><strong>${escapeHtml(displayLabel)}</strong></td>
      <td class="center">${g.pairingsCount}</td>
      ${renderUnifiedStatCells(g.totals, true)}
    </tr>`;
  }

  const allComboTeams = teamList.filter((tm) => SKILL_COMBO_ORDER.includes(tm.teamName));
  const overall = sumTeamMetrics(allComboTeams);
  rowsHtml += `<tr class="total-row">
    <td class="left">${escapeHtml(fr ? 'Total Toutes Combinaisons' : 'Overall All Combos')}</td>
    <td class="center">${allComboTeams.length}</td>
    ${renderUnifiedStatCells(overall, false)}
  </tr>`;

  return `
    <h2>${escapeHtml(
      fr ? 'Performance par Combinaison de Niveaux d’Équipe' : 'Performance by Team Level Combination'
    )}</h2>
    <table>
      <thead>
        <tr>
          <th rowspan="2" class="left">${escapeHtml(fr ? 'Combinaison' : 'Team Combo')}</th>
          <th rowspan="2">${escapeHtml(fr ? 'Paires' : 'Pairings')}</th>
          ${renderUnifiedStatHeaderRow1(fr)}
        </tr>
        <tr>
          ${renderUnifiedStatHeaderRow2(fr)}
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
}

export function buildLeagueReportHtml(
  title: string,
  subtitle: string,
  teamList: readonly TeamStatRecord[],
  playerList: readonly PlayerStatRecord[],
  lang: Language = 'en',
  dateLabel: string = new Date().toLocaleDateString()
): string {
  const fr = lang === 'fr';
  const comboSummaryHtml = renderTeamComboSummaryTableHtml(teamList, fr);
  const summaryHtml = renderSkillSummaryTableHtml(playerList, fr);
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Canasta Report - ${escapeHtml(title)}</title>
  <style>${REPORT_BASE_STYLES}</style>
</head>
<body>
  <h1>Canasta Hand &amp; Foot - ${escapeHtml(subtitle)}</h1>
  <p class="meta"><strong>${escapeHtml(fr ? 'Catégorie :' : 'Category:')}</strong> ${escapeHtml(title)} (${escapeHtml(dateLabel)}) &nbsp;|&nbsp; ${escapeHtml(fr ? 'Barème LNH : V (≤4M) = 2 pts · VP (M5+) = 2 pts · DP = 1 pt · D = 0 pt' : 'NHL Standings: W (≤4 Rd) = 2 pts · OTW (Rd 5+) = 2 pts · OTL = 1 pt · L = 0 pts')}</p>
  ${comboSummaryHtml}
  ${summaryHtml}
  <h2>${escapeHtml(fr ? 'Statistiques Équipes' : 'Team Statistics')}</h2>
  ${renderTeamsTableHtml(teamList, fr)}
  <h2>${escapeHtml(fr ? 'Statistiques Joueurs' : 'Player Statistics')}</h2>
  ${renderPlayersTableHtml(playerList, fr)}
</body>
</html>`;
}

const HUMAN_LEAGUE_LABELS: Record<HumanLeagueId, { en: string; fr: string; shortEn: string; shortFr: string }> = {
  beginner: {
    en: 'vs Beginner Bots',
    fr: 'vs Bots Débutant',
    shortEn: 'vs Beginner',
    shortFr: 'vs Débutant',
  },
  intermediate: {
    en: 'vs Intermediate Bots',
    fr: 'vs Bots Intermédiaire',
    shortEn: 'vs Intermediate',
    shortFr: 'vs Intermédiaire',
  },
  expert: {
    en: 'vs Expert Bots',
    fr: 'vs Bots Expert',
    shortEn: 'vs Expert',
    shortFr: 'vs Expert',
  },
  guru: {
    en: 'vs Guru Bots',
    fr: 'vs Bots Guru',
    shortEn: 'vs Guru',
    shortFr: 'vs Guru',
  },
  mixed: {
    en: 'vs Mixed Bots',
    fr: 'vs Bots Mixtes',
    shortEn: 'vs Mixed',
    shortFr: 'vs Mixtes',
  },
  multiplayer: {
    en: 'Multiplayer (Friends)',
    fr: 'Multijoueur (Amis)',
    shortEn: 'Multiplayer',
    shortFr: 'Multijoueur',
  },
};

export function buildHumanStandingsReportHtml(
  store: HumanStandingsStore,
  comparison: HumanVsAiComparison,
  lang: Language = 'en',
  dateLabel: string = new Date().toLocaleDateString()
): string {
  const fr = lang === 'fr';
  const title = fr ? 'Classements Humain vs IA' : 'Human vs AI Standings Report';

  let comparisonRows = '';
  for (const row of comparison.tiers) {
    const id = row.leagueId as HumanLeagueId;
    const label = HUMAN_LEAGUE_LABELS[id][fr ? 'shortFr' : 'shortEn'];
    comparisonRows += `<tr>
      <td class="left"><strong>${escapeHtml(label)}</strong></td>
      ${renderUnifiedStatCells(row, true)}
    </tr>`;
  }

  const ov = comparison.overall;
  comparisonRows += `<tr class="total-row">
    <td class="left">${escapeHtml(fr ? 'Total Carrière vs IA' : 'Overall Career vs AI')}</td>
    ${renderUnifiedStatCells(ov, false)}
  </tr>`;

  let leaguesDetailHtml = '';
  let leaguesWithData = 0;
  for (const id of HUMAN_LEAGUE_IDS) {
    const league = store[id];
    const teams = Object.values(league?.teams || {}).sort(compareHockeyStandingsDesc);
    const players = Object.values(league?.players || {}).sort(compareHockeyStandingsDesc);
    if (teams.length === 0 && players.length === 0) continue;
    leaguesWithData += 1;
    const label = HUMAN_LEAGUE_LABELS[id][fr ? 'fr' : 'en'];
    leaguesDetailHtml += `
      <h2>${escapeHtml(label)}</h2>
      <h3>${escapeHtml(fr ? 'Statistiques Équipes' : 'Team Statistics')}</h3>
      ${renderTeamsTableHtml(teams, fr)}
      <h3>${escapeHtml(fr ? 'Statistiques Joueurs' : 'Player Statistics')}</h3>
      ${renderPlayersTableHtml(players, fr)}
    `;
  }

  if (leaguesWithData === 0) {
    leaguesDetailHtml = `<p class="empty-note">${escapeHtml(
      fr
        ? 'Aucun match complet Humain vs IA enregistré pour le moment.'
        : 'No completed Human vs AI matches recorded yet.'
    )}</p>`;
  }

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Canasta - ${escapeHtml(title)}</title>
  <style>${REPORT_BASE_STYLES}</style>
</head>
<body>
  <h1>Canasta Hand &amp; Foot - ${escapeHtml(title)}</h1>
  <p class="meta"><strong>${escapeHtml(fr ? 'Joueur :' : 'Player:')}</strong> ${escapeHtml(
    comparison.humanName
  )} &nbsp;|&nbsp; <strong>${escapeHtml(fr ? 'Date :' : 'Date:')}</strong> ${escapeHtml(
    dateLabel
  )} &nbsp;|&nbsp; ${escapeHtml(
    fr
      ? 'Barème LNH : V (≤4M) = 2 pts · VP (M5+) = 2 pts · DP = 1 pt · D = 0 pt'
      : 'NHL Standings: W (≤4 Rd) = 2 pts · OTW (Rd 5+) = 2 pts · OTL = 1 pt · L = 0 pts'
  )}</p>
  <h2>${escapeHtml(
    fr ? 'Performance par Niveau d’Adversaires IA' : 'Performance by AI Opponent Level'
  )}</h2>
  <table>
    <thead>
      <tr>
        <th rowspan="2" class="left">${escapeHtml(fr ? 'Niveau IA' : 'Opponent Level')}</th>
        ${renderUnifiedStatHeaderRow1(fr)}
      </tr>
      <tr>
        ${renderUnifiedStatHeaderRow2(fr)}
      </tr>
    </thead>
    <tbody>${comparisonRows}</tbody>
  </table>
  ${leaguesDetailHtml}
</body>
</html>`;
}

/**
 * Opens a clean printable HTML report (suitable for Save as PDF or Print).
 * Prefers a clean print window for mobile Safari Save-to-PDF support, and falls
 * back to an isolated hidden iframe so embedded iframes/popup-blocked browsers
 * still print the formatted white report instead of the dark app overlay.
 */
export function openAndPrintReportHtml(html: string): boolean {
  try {
    const printWindow = typeof window !== 'undefined' ? window.open('', '_blank') : null;
    if (printWindow && printWindow.document) {
      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.focus();
      window.setTimeout(() => {
        try {
          printWindow.print();
        } catch {
          // ignore
        }
      }, 250);
      return true;
    }
  } catch {
    // Fall through to hidden iframe fallback
  }

  try {
    if (typeof document !== 'undefined') {
      const iframe = document.createElement('iframe');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.setAttribute('data-print-report', 'true');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (frameDoc) {
        frameDoc.open();
        frameDoc.write(html);
        frameDoc.close();
        window.setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } catch {
            // ignore
          } finally {
            window.setTimeout(() => {
              iframe.remove();
            }, 1000);
          }
        }, 200);
        return true;
      }
      iframe.remove();
    }
  } catch {
    // ignore
  }

  return false;
}
