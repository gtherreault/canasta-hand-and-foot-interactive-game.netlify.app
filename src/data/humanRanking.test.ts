import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HumanLeagueId, HumanVsAiTierRow } from './botLeague';
import {
  BASE_RATING_POINTS,
  computeHumanStarRankFromTiers,
  formatStarRankTooltip,
} from './humanRanking';

function makeTier(
  leagueId: HumanLeagueId,
  matchesWon: number,
  matchesLost: number,
  roundsWon = matchesWon * 3 + matchesLost,
  roundsPlayed = (matchesWon + matchesLost) * 4
): HumanVsAiTierRow {
  const matchesPlayed = matchesWon + matchesLost;
  return {
    leagueId,
    matchesPlayed,
    matchesWon,
    matchesLost,
    matchesRegWon: matchesWon,
    matchesOTWon: 0,
    matchesRegLost: matchesLost,
    matchesOTLost: 0,
    hockeyPts: matchesWon * 2,
    winRate: matchesPlayed > 0 ? Math.round((matchesWon / matchesPlayed) * 100) : 0,
    roundsPlayed,
    roundsWon,
    roundWinRate: roundsPlayed > 0 ? Math.round((roundsWon / roundsPlayed) * 100) : 0,
    avgPointsPerMatch: 6500,
    canastasPure: matchesWon * 2,
    canastasImpure: matchesWon * 3,
    firstCanastaOpens: matchesWon,
    lastCanastaCloses: matchesWon,
    footOpensCount: matchesPlayed * 2,
    footBonuses: matchesWon,
    cut22Count: 0,
    roundsEndedCount: matchesWon,
    totalPoints: matchesPlayed * 6500,
  };
}

describe('humanRanking 1-5 star system', () => {
  it('starts a brand-new player at 1 star (Rookie) at 1000 RP with clear progress to 2 stars', () => {
    const rank = computeHumanStarRankFromTiers('Gilles', []);
    assert.equal(rank.stars, 1);
    assert.equal(rank.ratingPoints, BASE_RATING_POINTS);
    assert.equal(rank.tierLabelEn, 'Rookie');
    assert.equal(rank.pointsToNextStar, 50);
    assert.equal(rank.matchesPlayed, 0);
  });

  it('promotes player up through 2, 3, 4, and 5 stars as wins accumulate', () => {
    const twoStar = computeHumanStarRankFromTiers('Gilles', [makeTier('intermediate', 1, 0)]);
    assert.equal(twoStar.stars, 2);
    assert.equal(twoStar.tierLabelEn, 'Club Player');

    const threeStar = computeHumanStarRankFromTiers('Gilles', [makeTier('intermediate', 4, 0)]);
    assert.equal(threeStar.stars, 3);
    assert.equal(threeStar.tierLabelEn, 'Strategist');

    const fourStar = computeHumanStarRankFromTiers('Gilles', [
      makeTier('expert', 5, 1),
      makeTier('intermediate', 2, 0),
    ]);
    assert.equal(fourStar.stars, 4);
    assert.equal(fourStar.tierLabelEn, 'Canasta Master');

    const fiveStar = computeHumanStarRankFromTiers('Gilles', [makeTier('guru', 8, 1)]);
    assert.equal(fiveStar.stars, 5);
    assert.equal(fiveStar.tierLabelEn, 'Grand Champion');
    assert.equal(fiveStar.progressPercent, 100);
    assert.equal(fiveStar.pointsToNextStar, 0);
  });

  it('demotes player down when losses pile up', () => {
    const afterWins = computeHumanStarRankFromTiers('Johanne', [makeTier('intermediate', 4, 0)]);
    assert.equal(afterWins.stars, 3);

    const afterLosses = computeHumanStarRankFromTiers('Johanne', [makeTier('intermediate', 4, 5)]);
    assert.ok(afterLosses.ratingPoints < afterWins.ratingPoints);
    assert.equal(afterLosses.stars, 1);
  });

  it('rewards beating Guru opponents more than Beginner opponents for the same W-L record', () => {
    const vsBeg = computeHumanStarRankFromTiers('Alex', [makeTier('beginner', 5, 1)]);
    const vsGuru = computeHumanStarRankFromTiers('Alex', [makeTier('guru', 5, 1)]);
    assert.ok(vsGuru.ratingPoints > vsBeg.ratingPoints);
    assert.ok(vsGuru.stars > vsBeg.stars);
  });

  it('formats bilingual EN and FR rank tooltips cleanly', () => {
    const rank = computeHumanStarRankFromTiers('Gilles', [makeTier('expert', 3, 1)]);
    const en = formatStarRankTooltip(rank, 'en');
    const fr = formatStarRankTooltip(rank, 'fr');
    assert.match(en, /\/5★/);
    assert.match(en, /3W–1L/);
    assert.match(fr, /3V–1D/);
  });
});
