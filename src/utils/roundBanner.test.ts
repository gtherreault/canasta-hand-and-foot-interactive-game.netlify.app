import test from 'node:test';
import assert from 'node:assert/strict';
import { RoundRecord } from '../types/canasta';
import {
  buildRoundBannerScores,
  computeBannerItemDelayMs,
  formatSignedRoundPoints,
} from './roundBanner';

function makeRoundRecord(team1Total: number, team2Total: number): RoundRecord {
  const blank = {
    bonusCount: 0,
    bonusPoints: 0,
    pureCount: 0,
    purePoints: 0,
    impureCount: 0,
    impurePoints: 0,
    meldedCardsPoints: 0,
    unmeldedPenaltyPoints: 0,
    cartesPoints: 0,
    sortiePoints: 0,
    isClassique: false,
  };
  return {
    roundNumber: 1,
    winnerTeamId: team1Total >= team2Total ? 'team1' : 'team2',
    wentOutPlayerName: 'Jimmy',
    wentOutTeamId: 'team1',
    team1: { ...blank, teamId: 'team1', roundTotal: team1Total, cumulativeTotal: team1Total },
    team2: { ...blank, teamId: 'team2', roundTotal: team2Total, cumulativeTotal: team2Total },
  };
}

test('formatSignedRoundPoints formats positive, negative, and zero deltas cleanly', () => {
  assert.equal(formatSignedRoundPoints(1420), '+1,420');
  assert.equal(formatSignedRoundPoints(-150), '-150');
  assert.equal(formatSignedRoundPoints(0), '0');
  assert.equal(formatSignedRoundPoints(Number.NaN), '0');
});

test('buildRoundBannerScores aligns team perspective for team1 and team2 and identifies round winner', () => {
  const record = makeRoundRecord(1650, 890);

  const asTeam1 = buildRoundBannerScores({
    roundRecord: record,
    teamScores: { team1: 1650, team2: 890 },
    myTeamId: 'team1',
    youLabel: 'Jimmy & Dolly',
    oppLabel: 'Jim & Janis',
  });
  assert.equal(asTeam1.youRoundDelta, 1650);
  assert.equal(asTeam1.oppRoundDelta, 890);
  assert.equal(asTeam1.youTotal, 1650);
  assert.equal(asTeam1.oppTotal, 890);
  assert.equal(asTeam1.roundWinner, 'you');

  const asTeam2 = buildRoundBannerScores({
    roundRecord: record,
    teamScores: { team1: 1650, team2: 890 },
    myTeamId: 'team2',
    youLabel: 'Jim & Janis',
    oppLabel: 'Jimmy & Dolly',
  });
  assert.equal(asTeam2.youRoundDelta, 890);
  assert.equal(asTeam2.oppRoundDelta, 1650);
  assert.equal(asTeam2.youTotal, 890);
  assert.equal(asTeam2.oppTotal, 1650);
  assert.equal(asTeam2.roundWinner, 'opp');

  const tied = buildRoundBannerScores({
    roundRecord: makeRoundRecord(500, 500),
    teamScores: { team1: 1500, team2: 1200 },
    myTeamId: 'team1',
    youLabel: 'Us',
    oppLabel: 'Them',
  });
  assert.equal(tied.roundWinner, 'tie');
});

test('computeBannerItemDelayMs produces smooth staggered delays capped at max index', () => {
  assert.equal(computeBannerItemDelayMs(0), 70);
  assert.equal(computeBannerItemDelayMs(1), 125);
  assert.equal(computeBannerItemDelayMs(2), 180);
  assert.equal(computeBannerItemDelayMs(20), 70 + 8 * 55);
  assert.equal(computeBannerItemDelayMs(-3), 70);
});
