import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMatchLogEntryFromGame,
  buildMatchLogReportHtml,
  formatTeamLabelWithRoster,
  matchLogEntryToScorecardInput,
  mergeMatchLogs,
  recordMatchLogIntoStandings,
  sanitizeMatchLogEntry,
} from './matchLog';
import { createEmptyHumanStandingsStore } from './botLeague';
import { GameState } from '../types/canasta';

function makeSampleFinishedGame(overrides?: Partial<GameState>): GameState {
  return {
    status: 'GAME_OVER',
    roundNumber: 3,
    maxRounds: 4,
    targetScore: 10000,
    players: [
      {
        id: 'p0',
        name: 'Gilles',
        gender: 'male',
        skillLevel: 'guru',
        teamId: 'team1',
        isHuman: true,
        hand: [],
        foot: [],
        personalDeck: [],
        inFoot: true,
        bonusEarned: false,
      },
      {
        id: 'p1',
        name: 'Freddie',
        gender: 'male',
        skillLevel: 'guru',
        teamId: 'team2',
        isHuman: false,
        hand: [],
        foot: [],
        personalDeck: [],
        inFoot: true,
        bonusEarned: true,
      },
      {
        id: 'p2',
        name: 'Janis',
        gender: 'female',
        skillLevel: 'guru',
        teamId: 'team1',
        isHuman: false,
        hand: [],
        foot: [],
        personalDeck: [],
        inFoot: true,
        bonusEarned: false,
      },
      {
        id: 'p3',
        name: 'Dolly',
        gender: 'female',
        skillLevel: 'guru',
        teamId: 'team2',
        isHuman: false,
        hand: [],
        foot: [],
        personalDeck: [],
        inFoot: true,
        bonusEarned: false,
      },
    ],
    currentPlayerIndex: 0,
    turnPhase: 'DRAW',
    discardPile: [],
    pileBlocked: false,
    teamOpened: { team1: true, team2: true },
    teamMelds: { team1: [], team2: [] },
    teamScores: { team1: 9315, team2: 11550 },
    teamNames: {
      team1: 'Gilles & Janis',
      team2: 'The Wild Card Wizards',
    },
    roundHistory: [
      {
        roundNumber: 1,
        winnerTeamId: 'team2',
        wentOutPlayerName: 'Dolly',
        finishReason: 'went_out',
        cut22Players: ['Gilles'],
        footOpenedPlayers: ['Gilles', 'Janis', 'Freddie', 'Dolly'],
        team1: {
          teamId: 'team1',
          pureCount: 2,
          purePoints: 1000,
          impureCount: 3,
          impurePoints: 900,
          bonusCount: 1,
          bonusPoints: 100,
          meldedCardsPoints: 1070,
          unmeldedPenaltyPoints: 100,
          cartesPoints: 970,
          sortiePoints: 0,
          isClassique: false,
          roundTotal: 2970,
          cumulativeTotal: 2970,
        },
        team2: {
          teamId: 'team2',
          pureCount: 3,
          purePoints: 1500,
          impureCount: 5,
          impurePoints: 1500,
          bonusCount: 0,
          bonusPoints: 0,
          meldedCardsPoints: 950,
          unmeldedPenaltyPoints: 0,
          cartesPoints: 950,
          sortiePoints: 100,
          isClassique: true,
          roundTotal: 4050,
          cumulativeTotal: 4050,
        },
      },
      {
        roundNumber: 2,
        winnerTeamId: 'team1',
        wentOutPlayerName: 'Janis',
        finishReason: 'went_out',
        cut22Players: [],
        footOpenedPlayers: ['Gilles', 'Janis', 'Freddie', 'Dolly'],
        team1: {
          teamId: 'team1',
          pureCount: 3,
          purePoints: 1500,
          impureCount: 4,
          impurePoints: 1200,
          bonusCount: 0,
          bonusPoints: 0,
          meldedCardsPoints: 985,
          unmeldedPenaltyPoints: 0,
          cartesPoints: 985,
          sortiePoints: 100,
          isClassique: true,
          roundTotal: 3785,
          cumulativeTotal: 6755,
        },
        team2: {
          teamId: 'team2',
          pureCount: 3,
          purePoints: 1500,
          impureCount: 4,
          impurePoints: 1200,
          bonusCount: 0,
          bonusPoints: 0,
          meldedCardsPoints: 985,
          unmeldedPenaltyPoints: 100,
          cartesPoints: 885,
          sortiePoints: 0,
          isClassique: false,
          roundTotal: 3585,
          cumulativeTotal: 7635,
        },
      },
      {
        roundNumber: 3,
        winnerTeamId: 'team2',
        wentOutPlayerName: 'Freddie',
        finishReason: 'went_out',
        cut22Players: ['Freddie'],
        footOpenedPlayers: ['Gilles', 'Janis', 'Freddie', 'Dolly'],
        team1: {
          teamId: 'team1',
          pureCount: 2,
          purePoints: 1000,
          impureCount: 3,
          impurePoints: 900,
          bonusCount: 0,
          bonusPoints: 0,
          meldedCardsPoints: 860,
          unmeldedPenaltyPoints: 200,
          cartesPoints: 660,
          sortiePoints: 0,
          isClassique: false,
          roundTotal: 2560,
          cumulativeTotal: 9315,
        },
        team2: {
          teamId: 'team2',
          pureCount: 3,
          purePoints: 1500,
          impureCount: 5,
          impurePoints: 1500,
          bonusCount: 1,
          bonusPoints: 100,
          meldedCardsPoints: 715,
          unmeldedPenaltyPoints: 0,
          cartesPoints: 715,
          sortiePoints: 100,
          isClassique: true,
          roundTotal: 3915,
          cumulativeTotal: 11550,
        },
      },
    ],
    lastActionText: 'Freddie went out!',
    lastActionTextFr: 'Freddie a terminé!',
    ...overrides,
  };
}

test('formatTeamLabelWithRoster prevents duplicate roster names while keeping custom team labels', () => {
  assert.equal(formatTeamLabelWithRoster('Gilles & Janis', 'Gilles', 'Janis'), 'Gilles & Janis');
  assert.equal(formatTeamLabelWithRoster('Janis & Gilles', 'Gilles', 'Janis'), 'Janis & Gilles');
  assert.equal(
    formatTeamLabelWithRoster('The Wild Card Wizards', 'Freddie', 'Dolly'),
    'The Wild Card Wizards (Freddie & Dolly)'
  );
  assert.equal(
    formatTeamLabelWithRoster('The Wild Card Wizards (Freddie & Dolly)', 'Freddie', 'Dolly'),
    'The Wild Card Wizards (Freddie & Dolly)'
  );
  assert.equal(formatTeamLabelWithRoster('', 'Gilles', 'Janis'), 'Gilles & Janis');
});

test('buildMatchLogEntryFromGame captures complete solo, multiplayer, and tournament match details', () => {
  const game = makeSampleFinishedGame();
  const soloEntry = buildMatchLogEntryFromGame({
    game,
    myTeamId: 'team1',
    isMultiplayer: false,
    playedAtMs: 1735100000000,
  });

  assert.ok(soloEntry);
  assert.equal(soloEntry.mode, 'solo');
  assert.equal(soloEntry.leagueId, 'guru');
  assert.equal(soloEntry.team1Name, 'Gilles & Janis');
  assert.equal(soloEntry.team2Name, 'The Wild Card Wizards (Freddie & Dolly)');
  assert.equal(soloEntry.team1Score, 9315);
  assert.equal(soloEntry.team2Score, 11550);
  assert.equal(soloEntry.team1Pure, 7);
  assert.equal(soloEntry.team1Impure, 10);
  assert.equal(soloEntry.team2Pure, 9);
  assert.equal(soloEntry.team2Impure, 14);
  assert.equal(soloEntry.team1Cut22, 1);
  assert.equal(soloEntry.team2Cut22, 1);
  assert.equal(soloEntry.team1Classiques, 1);
  assert.equal(soloEntry.team2Classiques, 2);
  assert.equal(soloEntry.winnerTeamId, 'team2');
  assert.equal(soloEntry.myWon, false);
  assert.equal(soloEntry.roundsPlayed, 3);
  assert.equal(soloEntry.players.length, 4);

  const mpTournamentEntry = buildMatchLogEntryFromGame({
    game,
    myTeamId: 'team2',
    isMultiplayer: true,
    roomCode: 'K7M4',
    tournamentId: 'rimouski-2026',
    tournamentName: 'Rimouski 2026',
    playedAtMs: 1735200000000,
  });

  assert.ok(mpTournamentEntry);
  assert.equal(mpTournamentEntry.mode, 'tournament');
  assert.equal(mpTournamentEntry.leagueId, 'multiplayer');
  assert.equal(mpTournamentEntry.roomCode, 'K7M4');
  assert.equal(mpTournamentEntry.tournamentName, 'Rimouski 2026');
  assert.equal(mpTournamentEntry.myWon, true);

  // Round-trip sanitize + scorecard conversion + HTML report
  const sanitized = sanitizeMatchLogEntry(mpTournamentEntry);
  assert.deepEqual(sanitized, mpTournamentEntry);

  const scorecard = matchLogEntryToScorecardInput(mpTournamentEntry, 'en', 'navy');
  assert.equal(scorecard.team1Score, 11550);
  assert.equal(scorecard.team2Score, 9315);
  assert.equal(scorecard.tournamentName, 'Rimouski 2026');

  const merged = mergeMatchLogs([soloEntry], [mpTournamentEntry, soloEntry]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, mpTournamentEntry.id);

  const html = buildMatchLogReportHtml(merged, 'en', 'All Games');
  assert.ok(html.includes('The Wild Card Wizards'));
  assert.ok(html.includes('Rimouski 2026'));
});

test('recordMatchLogIntoStandings accurately folds multi-round Cut-22 and Canasta stats into standings', () => {
  const game = makeSampleFinishedGame();
  const entry = buildMatchLogEntryFromGame({ game, myTeamId: 'team1', playedAtMs: 1735100000000 })!;
  const store = recordMatchLogIntoStandings(createEmptyHumanStandingsStore(), entry);

  assert.equal(store.guru.players['Gilles'].matchesPlayed, 1);
  assert.equal(store.guru.players['Gilles'].matchesWon, 0);
  assert.equal(store.guru.players['Gilles'].canastasPure, 7);
  assert.equal(store.guru.players['Gilles'].canastasImpure, 10);
  assert.equal(store.guru.players['Gilles'].cut22Count, 1);
  assert.equal(store.guru.players['Freddie'].matchesWon, 1);
  assert.equal(store.guru.players['Freddie'].cut22Count, 1);
});
