import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRatingDelta,
  clampHeartRating,
  computeAverageHearts,
  computeCountryBreakdown,
  computeHeartDistribution,
  formatAverageHearts,
  formatCountryWithFlag,
  getCountryFlag,
  getHeartRatingLabel,
  inferCountryFromTimezone,
  isValidHeartCount,
  sanitizeRatingCountry,
} from './appRatingMath';

test('clampHeartRating bounds and rounds ratings strictly into 1..5', () => {
  assert.equal(clampHeartRating(0), 1);
  assert.equal(clampHeartRating(-10), 1);
  assert.equal(clampHeartRating(1.4), 1);
  assert.equal(clampHeartRating(2.6), 3);
  assert.equal(clampHeartRating(5), 5);
  assert.equal(clampHeartRating(99), 5);
  assert.equal(clampHeartRating(Number.NaN), 5);
});

test('isValidHeartCount validates integer heart counts 1..5 only', () => {
  assert.equal(isValidHeartCount(1), true);
  assert.equal(isValidHeartCount(5), true);
  assert.equal(isValidHeartCount(0), false);
  assert.equal(isValidHeartCount(6), false);
  assert.equal(isValidHeartCount(3.5), false);
  assert.equal(isValidHeartCount('5'), false);
  assert.equal(isValidHeartCount(null), false);
});

test('applyRatingDelta computes atomic first vote and vote update totals accurately', () => {
  const first = applyRatingDelta(null, null, 5);
  assert.deepEqual(first, { totalVotes: 1, totalHearts: 5 });

  const second = applyRatingDelta(first, null, 4);
  assert.deepEqual(second, { totalVotes: 2, totalHearts: 9 });

  const changed = applyRatingDelta(second, 4, 5);
  assert.deepEqual(changed, { totalVotes: 2, totalHearts: 10 });

  const lowered = applyRatingDelta(changed, 5, 3);
  assert.deepEqual(lowered, { totalVotes: 2, totalHearts: 8 });
});

test('computeAverageHearts and formatAverageHearts format English and French decimals cleanly', () => {
  assert.equal(computeAverageHearts(null), null);
  assert.equal(computeAverageHearts({ totalVotes: 0, totalHearts: 0 }), null);

  const avg = computeAverageHearts({ totalVotes: 4, totalHearts: 19 });
  assert.equal(avg, 4.75);
  assert.equal(formatAverageHearts(avg!, 'en'), '4.8');
  assert.equal(formatAverageHearts(avg!, 'fr'), '4,8');
});

test('getHeartRatingLabel returns bilingual EN/FR appreciation labels', () => {
  assert.equal(getHeartRatingLabel(5, 'en'), 'Love it!');
  assert.equal(getHeartRatingLabel(5, 'fr'), "J'adore !");
  assert.equal(getHeartRatingLabel(4, 'fr'), 'Super !');
  assert.equal(getHeartRatingLabel(1, 'en'), 'Needs work');
});

test('inferCountryFromTimezone and sanitizeRatingCountry handle common zones and bounds', () => {
  assert.equal(inferCountryFromTimezone('America/Toronto'), 'Canada');
  assert.equal(inferCountryFromTimezone('America/Montreal'), 'Canada');
  assert.equal(inferCountryFromTimezone('Europe/Paris'), 'France');
  assert.equal(inferCountryFromTimezone('America/New_York'), 'United States');
  assert.equal(inferCountryFromTimezone('Unknown/Zone'), '');
  assert.equal(sanitizeRatingCountry('  Canada  '), 'Canada');
  assert.equal(sanitizeRatingCountry('A'.repeat(100)).length, 64);
});

test('getCountryFlag and formatCountryWithFlag resolve EN, FR, custom, and fallback flags', () => {
  assert.equal(getCountryFlag('Canada'), '🇨🇦');
  assert.equal(getCountryFlag('France'), '🇫🇷');
  assert.equal(getCountryFlag('Ireland'), '🇮🇪');
  assert.equal(getCountryFlag('Belgique'), '🇧🇪');
  assert.equal(getCountryFlag(''), '🌐');
  assert.equal(getCountryFlag('Atlantis'), '🌐');
  assert.equal(formatCountryWithFlag('Canada'), '🇨🇦 Canada');
  assert.equal(formatCountryWithFlag('', 'Non précisé'), '🌐 Non précisé');
});

test('computeHeartDistribution and computeCountryBreakdown aggregate votes accurately', () => {
  const sample = [
    { hearts: 5 as const, country: 'Canada' },
    { hearts: 5 as const, country: 'Canada' },
    { hearts: 4 as const, country: 'France' },
    { hearts: 3 as const, country: '' },
  ];

  const dist = computeHeartDistribution(sample);
  assert.deepEqual(dist, [
    { hearts: 5, count: 2, percentage: 50 },
    { hearts: 4, count: 1, percentage: 25 },
    { hearts: 3, count: 1, percentage: 25 },
    { hearts: 2, count: 0, percentage: 0 },
    { hearts: 1, count: 0, percentage: 0 },
  ]);

  const byCountry = computeCountryBreakdown(sample);
  assert.deepEqual(byCountry, [
    { country: 'Canada', votes: 2, averageHearts: 5 },
    { country: 'France', votes: 1, averageHearts: 4 },
    { country: '', votes: 1, averageHearts: 3 },
  ]);
});
