import { Language } from '../types/canasta';

export const MIN_HEART_RATING = 1;
export const MAX_HEART_RATING = 5;
export const MAX_RATING_COUNTRY_LENGTH = 64;

export type HeartCount = 1 | 2 | 3 | 4 | 5;

export interface AppRatingSummary {
  totalVotes: number;
  totalHearts: number;
}

export interface AppRatingRecord {
  voterUid: string;
  hearts: HeartCount;
  appLang: Language;
  country: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface HeartDistributionRow {
  hearts: HeartCount;
  count: number;
  percentage: number;
}

export interface CountryRatingBreakdown {
  country: string;
  votes: number;
  averageHearts: number;
}

export function clampHeartRating(value: number): HeartCount {
  if (!Number.isFinite(value)) return 5;
  const rounded = Math.round(value);
  if (rounded <= 1) return 1;
  if (rounded === 2) return 2;
  if (rounded === 3) return 3;
  if (rounded === 4) return 4;
  return 5;
}

export function isValidHeartCount(value: unknown): value is HeartCount {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;
}

export function sanitizeRatingCountry(value: string | null | undefined): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, MAX_RATING_COUNTRY_LENGTH);
}

export function inferCountryFromTimezone(timeZone: string | null | undefined): string {
  if (!timeZone || typeof timeZone !== 'string') return '';
  const tz = timeZone.trim();
  if (
    tz === 'America/Toronto' ||
    tz === 'America/Montreal' ||
    tz === 'America/Vancouver' ||
    tz === 'America/Halifax' ||
    tz === 'America/Winnipeg' ||
    tz === 'America/Edmonton' ||
    tz === 'America/St_Johns' ||
    tz === 'America/Regina' ||
    tz === 'America/Moncton' ||
    tz === 'America/Glace_Bay' ||
    tz === 'America/Goose_Bay' ||
    tz === 'America/Blanc-Sablon' ||
    tz === 'America/Thunder_Bay' ||
    tz === 'America/Whitehorse' ||
    tz === 'America/Yellowknife' ||
    tz === 'America/Iqaluit' ||
    tz.startsWith('Canada/')
  ) {
    return 'Canada';
  }
  if (
    tz === 'America/New_York' ||
    tz === 'America/Chicago' ||
    tz === 'America/Denver' ||
    tz === 'America/Los_Angeles' ||
    tz === 'America/Phoenix' ||
    tz === 'America/Anchorage' ||
    tz === 'America/Detroit' ||
    tz === 'Pacific/Honolulu' ||
    tz.startsWith('US/')
  ) {
    return 'United States';
  }
  if (tz === 'Europe/Paris') return 'France';
  if (tz === 'Europe/London') return 'United Kingdom';
  if (tz === 'Europe/Brussels') return 'Belgium';
  if (tz === 'Europe/Zurich') return 'Switzerland';
  if (tz.startsWith('Australia/')) return 'Australia';
  if (tz === 'Europe/Berlin') return 'Germany';
  if (tz === 'Europe/Madrid') return 'Spain';
  if (tz === 'Europe/Rome') return 'Italy';
  if (tz.startsWith('America/Mexico') || tz === 'America/Monterrey' || tz === 'America/Cancun') {
    return 'Mexico';
  }
  if (tz === 'America/Sao_Paulo' || tz === 'America/Fortaleza' || tz === 'America/Recife') {
    return 'Brazil';
  }
  return '';
}

export function computeAverageHearts(summary: AppRatingSummary | null): number | null {
  if (!summary || !Number.isFinite(summary.totalVotes) || summary.totalVotes <= 0) {
    return null;
  }
  if (!Number.isFinite(summary.totalHearts) || summary.totalHearts <= 0) {
    return null;
  }
  const raw = summary.totalHearts / summary.totalVotes;
  return Math.max(MIN_HEART_RATING, Math.min(MAX_HEART_RATING, raw));
}

export function applyRatingDelta(
  current: AppRatingSummary | null,
  previousHearts: number | null,
  nextHearts: HeartCount
): AppRatingSummary {
  const safeVotes =
    current && Number.isFinite(current.totalVotes) && current.totalVotes > 0
      ? Math.trunc(current.totalVotes)
      : 0;
  const safeHearts =
    current && Number.isFinite(current.totalHearts) && current.totalHearts > 0
      ? Math.trunc(current.totalHearts)
      : 0;

  if (previousHearts === null || !isValidHeartCount(previousHearts)) {
    return {
      totalVotes: safeVotes + 1,
      totalHearts: safeHearts + nextHearts,
    };
  }

  const totalVotes = Math.max(1, safeVotes);
  const adjustedHearts = safeHearts - previousHearts + nextHearts;
  const boundedHearts = Math.max(totalVotes, Math.min(totalVotes * MAX_HEART_RATING, adjustedHearts));
  return {
    totalVotes,
    totalHearts: boundedHearts,
  };
}

export function computeHeartDistribution(
  records: readonly Pick<AppRatingRecord, 'hearts'>[]
): HeartDistributionRow[] {
  const counts: Record<HeartCount, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  for (const rec of records) {
    if (isValidHeartCount(rec.hearts)) {
      counts[rec.hearts] += 1;
      total += 1;
    }
  }
  const levels: readonly HeartCount[] = [5, 4, 3, 2, 1];
  return levels.map((hearts) => ({
    hearts,
    count: counts[hearts],
    percentage: total > 0 ? Math.round((counts[hearts] / total) * 100) : 0,
  }));
}

export function computeCountryBreakdown(
  records: readonly Pick<AppRatingRecord, 'hearts' | 'country'>[]
): CountryRatingBreakdown[] {
  const map = new Map<string, { votes: number; totalHearts: number }>();
  for (const rec of records) {
    if (!isValidHeartCount(rec.hearts)) continue;
    const country = sanitizeRatingCountry(rec.country);
    const entry = map.get(country) ?? { votes: 0, totalHearts: 0 };
    entry.votes += 1;
    entry.totalHearts += rec.hearts;
    map.set(country, entry);
  }
  return Array.from(map.entries())
    .map(([country, stats]) => ({
      country,
      votes: stats.votes,
      averageHearts: stats.totalHearts / stats.votes,
    }))
    .sort((a, b) => {
      // Keep unspecified ('') at the bottom
      if (a.country === '' && b.country !== '') return 1;
      if (b.country === '' && a.country !== '') return -1;
      if (b.votes !== a.votes) return b.votes - a.votes;
      if (b.averageHearts !== a.averageHearts) return b.averageHearts - a.averageHearts;
      return a.country.localeCompare(b.country);
    });
}

export function formatAverageHearts(average: number, lang: Language): string {
  const clamped = Math.max(MIN_HEART_RATING, Math.min(MAX_HEART_RATING, average));
  const fixed = clamped.toFixed(1);
  return lang === 'fr' ? fixed.replace('.', ',') : fixed;
}

export function getHeartRatingLabel(hearts: HeartCount, lang: Language): string {
  if (lang === 'fr') {
    switch (hearts) {
      case 1:
        return 'À améliorer';
      case 2:
        return 'Correct';
      case 3:
        return 'Bien';
      case 4:
        return 'Super !';
      case 5:
        return "J'adore !";
    }
  }
  switch (hearts) {
    case 1:
      return 'Needs work';
    case 2:
      return 'Fair';
    case 3:
      return 'Good';
    case 4:
      return 'Great!';
    case 5:
      return 'Love it!';
  }
}

const COUNTRY_FLAG_MAP: Record<string, string> = {
  canada: '🇨🇦',
  quebec: '🇨🇦',
  'québec': '🇨🇦',
  'united states': '🇺🇸',
  usa: '🇺🇸',
  us: '🇺🇸',
  'états-unis': '🇺🇸',
  'etats-unis': '🇺🇸',
  france: '🇫🇷',
  'united kingdom': '🇬🇧',
  uk: '🇬🇧',
  'royaume-uni': '🇬🇧',
  england: '🇬🇧',
  angleterre: '🇬🇧',
  scotland: '🇬🇧',
  belgium: '🇧🇪',
  belgique: '🇧🇪',
  switzerland: '🇨🇭',
  suisse: '🇨🇭',
  australia: '🇦🇺',
  australie: '🇦🇺',
  germany: '🇩🇪',
  allemagne: '🇩🇪',
  spain: '🇪🇸',
  espagne: '🇪🇸',
  italy: '🇮🇹',
  italie: '🇮🇹',
  mexico: '🇲🇽',
  mexique: '🇲🇽',
  brazil: '🇧🇷',
  'brésil': '🇧🇷',
  bresil: '🇧🇷',
  ireland: '🇮🇪',
  irlande: '🇮🇪',
  portugal: '🇵🇹',
  netherlands: '🇳🇱',
  'pays-bas': '🇳🇱',
  holland: '🇳🇱',
  sweden: '🇸🇪',
  'suède': '🇸🇪',
  suede: '🇸🇪',
  norway: '🇳🇴',
  'norvège': '🇳🇴',
  norvege: '🇳🇴',
  denmark: '🇩🇰',
  danemark: '🇩🇰',
  finland: '🇫🇮',
  finlande: '🇫🇮',
  austria: '🇦🇹',
  autriche: '🇦🇹',
  poland: '🇵🇱',
  pologne: '🇵🇱',
  greece: '🇬🇷',
  'grèce': '🇬🇷',
  grece: '🇬🇷',
  luxembourg: '🇱🇺',
  'new zealand': '🇳🇿',
  'nouvelle-zélande': '🇳🇿',
  'nouvelle-zelande': '🇳🇿',
  japan: '🇯🇵',
  japon: '🇯🇵',
  'south korea': '🇰🇷',
  korea: '🇰🇷',
  'corée du sud': '🇰🇷',
  india: '🇮🇳',
  inde: '🇮🇳',
  china: '🇨🇳',
  chine: '🇨🇳',
  argentina: '🇦🇷',
  argentine: '🇦🇷',
  chile: '🇨🇱',
  chili: '🇨🇱',
  colombia: '🇨🇴',
  colombie: '🇨🇴',
  peru: '🇵🇪',
  'pérou': '🇵🇪',
  'south africa': '🇿🇦',
  'afrique du sud': '🇿🇦',
  morocco: '🇲🇦',
  maroc: '🇲🇦',
  tunisia: '🇹🇳',
  tunisie: '🇹🇳',
  algeria: '🇩🇿',
  'algérie': '🇩🇿',
  haiti: '🇭🇹',
  'haïti': '🇭🇹',
  israel: '🇮🇱',
  'israël': '🇮🇱',
  philippines: '🇵🇭',
  singapore: '🇸🇬',
  singapour: '🇸🇬',
  thailand: '🇹🇭',
  'thaïlande': '🇹🇭',
  vietnam: '🇻🇳',
  ukraine: '🇺🇦',
  romania: '🇷🇴',
  roumanie: '🇷🇴',
  czechia: '🇨🇿',
  'czech republic': '🇨🇿',
  hungary: '🇭🇺',
  hongrie: '🇭🇺',
  croatia: '🇭🇷',
  croatie: '🇭🇷',
  iceland: '🇮🇸',
  islande: '🇮🇸',
  turkey: '🇹🇷',
  turquie: '🇹🇷',
};

export function getCountryFlag(country: string | null | undefined): string {
  const normalized = sanitizeRatingCountry(country).toLowerCase();
  if (!normalized) return '🌐';
  return COUNTRY_FLAG_MAP[normalized] ?? '🌐';
}

export function formatCountryWithFlag(
  country: string | null | undefined,
  unspecifiedLabel = 'Unspecified'
): string {
  const cleaned = sanitizeRatingCountry(country);
  if (!cleaned) return `🌐 ${unspecifiedLabel}`;
  return `${getCountryFlag(cleaned)} ${cleaned}`;
}
