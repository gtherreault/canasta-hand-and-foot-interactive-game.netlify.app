import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { Language } from '../types/canasta';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { ensureMultiplayerAuth } from './multiplayer';
import {
  AppRatingRecord,
  AppRatingSummary,
  HeartCount,
  applyRatingDelta,
  clampHeartRating,
  inferCountryFromTimezone,
  isValidHeartCount,
  sanitizeRatingCountry,
} from './appRatingMath';

export type {
  AppRatingRecord,
  AppRatingSummary,
  CountryRatingBreakdown,
  HeartCount,
  HeartDistributionRow,
} from './appRatingMath';
export {
  MAX_HEART_RATING,
  MAX_RATING_COUNTRY_LENGTH,
  MIN_HEART_RATING,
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

const LOCAL_USER_RATING_KEY = 'canasta_user_heart_rating_v1';
const LOCAL_SUMMARY_CACHE_KEY = 'canasta_rating_summary_cache_v1';
const LOCAL_CLICKS_CACHE_KEY = 'canasta_rating_clicks_cache_v1';
const LOCAL_PLAYER_COUNTRY_KEY = 'canasta_player_country_v1';
const APP_STATS_RATINGS_DOC_ID = 'ratings';
const APP_STATS_CLICKS_DOC_ID = 'ratingClicks';

let lastClickRecordedAtMs = 0;
const CLICK_THROTTLE_MS = 3000;

export function readLocalUserHeartRating(): HeartCount | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_USER_RATING_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return isValidHeartCount(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLocalUserHeartRating(hearts: HeartCount): void {
  try {
    window.localStorage.setItem(LOCAL_USER_RATING_KEY, String(hearts));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function readSavedPlayerCountry(): string {
  try {
    const saved = window.localStorage.getItem(LOCAL_PLAYER_COUNTRY_KEY);
    if (saved !== null) {
      return sanitizeRatingCountry(saved);
    }
  } catch {
    // Ignore storage failures
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return inferCountryFromTimezone(tz);
  } catch {
    return '';
  }
}

export function savePlayerCountry(country: string): void {
  try {
    window.localStorage.setItem(LOCAL_PLAYER_COUNTRY_KEY, sanitizeRatingCountry(country));
  } catch {
    // Ignore storage failures
  }
}

export function readLocalRatingSummary(): AppRatingSummary | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_SUMMARY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppRatingSummary>;
    if (
      typeof parsed.totalVotes === 'number' &&
      Number.isInteger(parsed.totalVotes) &&
      parsed.totalVotes >= 1 &&
      typeof parsed.totalHearts === 'number' &&
      Number.isInteger(parsed.totalHearts) &&
      parsed.totalHearts >= parsed.totalVotes &&
      parsed.totalHearts <= parsed.totalVotes * 5
    ) {
      return {
        totalVotes: parsed.totalVotes,
        totalHearts: parsed.totalHearts,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLocalRatingSummary(summary: AppRatingSummary): void {
  try {
    window.localStorage.setItem(LOCAL_SUMMARY_CACHE_KEY, JSON.stringify(summary));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function readLocalRatingClicks(): number {
  try {
    const raw = window.localStorage.getItem(LOCAL_CLICKS_CACHE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveLocalRatingClicks(totalClicks: number): void {
  try {
    if (Number.isInteger(totalClicks) && totalClicks >= 0) {
      window.localStorage.setItem(LOCAL_CLICKS_CACHE_KEY, String(totalClicks));
    }
  } catch {
    // Ignore storage failures
  }
}

function parseSummaryDoc(data: Record<string, unknown> | undefined): AppRatingSummary | null {
  if (!data) return null;
  const totalVotes = data.totalVotes;
  const totalHearts = data.totalHearts;
  if (
    typeof totalVotes === 'number' &&
    Number.isInteger(totalVotes) &&
    totalVotes >= 1 &&
    typeof totalHearts === 'number' &&
    Number.isInteger(totalHearts) &&
    totalHearts >= totalVotes &&
    totalHearts <= totalVotes * 5
  ) {
    return { totalVotes, totalHearts };
  }
  return null;
}

function parseClicksDoc(data: Record<string, unknown> | undefined): number {
  if (!data) return 0;
  const totalClicks = data.totalClicks;
  if (typeof totalClicks === 'number' && Number.isInteger(totalClicks) && totalClicks >= 0) {
    return totalClicks;
  }
  return 0;
}

export interface LoadedAppRatingState {
  userHearts: HeartCount | null;
  userCountry: string;
  summary: AppRatingSummary | null;
  totalClicks: number;
}

export async function loadAppRatingState(): Promise<LoadedAppRatingState> {
  const localUser = readLocalUserHeartRating();
  const localCountry = readSavedPlayerCountry();
  const localSummary = readLocalRatingSummary();
  const localClicks = readLocalRatingClicks();

  try {
    const uid = await ensureMultiplayerAuth();
    const summaryRef = doc(db, 'appStats', APP_STATS_RATINGS_DOC_ID);
    const clicksRef = doc(db, 'appStats', APP_STATS_CLICKS_DOC_ID);
    const userRef = doc(db, 'appRatings', uid);

    const [summarySnap, clicksSnap, userSnap] = await Promise.all([
      getDoc(summaryRef),
      getDoc(clicksRef),
      getDoc(userRef),
    ]);

    const cloudSummary = summarySnap.exists()
      ? parseSummaryDoc(summarySnap.data() as Record<string, unknown>)
      : null;
    const cloudClicks = clicksSnap.exists()
      ? parseClicksDoc(clicksSnap.data() as Record<string, unknown>)
      : localClicks;
    const userData = userSnap.exists() ? (userSnap.data() as Record<string, unknown>) : undefined;
    const cloudHeartsRaw = userData?.hearts;
    const cloudUser: HeartCount | null = isValidHeartCount(cloudHeartsRaw) ? cloudHeartsRaw : null;
    const cloudCountry = sanitizeRatingCountry(
      typeof userData?.country === 'string' ? userData.country : ''
    );

    if (cloudSummary) {
      saveLocalRatingSummary(cloudSummary);
    }
    if (cloudClicks > 0) {
      saveLocalRatingClicks(cloudClicks);
    }
    if (cloudUser !== null) {
      saveLocalUserHeartRating(cloudUser);
    }
    if (cloudCountry) {
      savePlayerCountry(cloudCountry);
    }

    return {
      userHearts: cloudUser ?? localUser,
      userCountry: cloudCountry || localCountry,
      summary: cloudSummary ?? localSummary,
      totalClicks: Math.max(cloudClicks, localClicks),
    };
  } catch {
    return {
      userHearts: localUser,
      userCountry: localCountry,
      summary: localSummary,
      totalClicks: localClicks,
    };
  }
}

export async function recordRatingButtonClick(): Promise<number> {
  const now = Date.now();
  const currentLocal = readLocalRatingClicks();
  if (now - lastClickRecordedAtMs < CLICK_THROTTLE_MS) {
    return currentLocal;
  }
  lastClickRecordedAtMs = now;

  try {
    await ensureMultiplayerAuth();
    const clicksRef = doc(db, 'appStats', APP_STATS_CLICKS_DOC_ID);
    const nextTotal = await runTransaction(db, async (tx) => {
      const snap = await tx.get(clicksRef);
      if (!snap.exists()) {
        tx.set(clicksRef, {
          statId: APP_STATS_CLICKS_DOC_ID,
          totalClicks: 1,
          updatedAt: serverTimestamp(),
        });
        return 1;
      }
      const existing = parseClicksDoc(snap.data() as Record<string, unknown>);
      const next = Math.max(1, existing + 1);
      tx.update(clicksRef, {
        totalClicks: next,
        updatedAt: serverTimestamp(),
      });
      return next;
    });
    saveLocalRatingClicks(nextTotal);
    return nextTotal;
  } catch {
    const optimistic = currentLocal + 1;
    saveLocalRatingClicks(optimistic);
    return optimistic;
  }
}

export interface SubmitHeartRatingResult {
  userHearts: HeartCount;
  userCountry: string;
  summary: AppRatingSummary;
  syncedToCloud: boolean;
}

export async function submitUserHeartRating(
  heartsInput: number,
  appLang: Language,
  countryInput?: string
): Promise<SubmitHeartRatingResult> {
  const hearts = clampHeartRating(heartsInput);
  const country = sanitizeRatingCountry(
    countryInput !== undefined ? countryInput : readSavedPlayerCountry()
  );
  const previousLocalUser = readLocalUserHeartRating();
  const previousLocalSummary = readLocalRatingSummary();

  saveLocalUserHeartRating(hearts);
  if (countryInput !== undefined) {
    savePlayerCountry(country);
  }

  try {
    const uid = await ensureMultiplayerAuth();
    const userRef = doc(db, 'appRatings', uid);
    const summaryRef = doc(db, 'appStats', APP_STATS_RATINGS_DOC_ID);

    const nextSummary = await runTransaction(db, async (tx) => {
      const [userSnap, summarySnap] = await Promise.all([tx.get(userRef), tx.get(summaryRef)]);

      const prevCloudHeartsRaw = userSnap.exists() ? userSnap.data()?.hearts : null;
      const prevCloudHearts: HeartCount | null = isValidHeartCount(prevCloudHeartsRaw)
        ? prevCloudHeartsRaw
        : null;

      const existingSummary = summarySnap.exists()
        ? parseSummaryDoc(summarySnap.data() as Record<string, unknown>)
        : null;

      const updatedSummary = applyRatingDelta(existingSummary, prevCloudHearts, hearts);

      if (!userSnap.exists()) {
        tx.set(userRef, {
          voterUid: uid,
          hearts,
          appLang,
          country,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(userRef, {
          hearts,
          appLang,
          country,
          updatedAt: serverTimestamp(),
        });
      }

      if (!summarySnap.exists()) {
        tx.set(summaryRef, {
          statId: APP_STATS_RATINGS_DOC_ID,
          totalVotes: 1,
          totalHearts: hearts,
          updatedAt: serverTimestamp(),
        });
        return { totalVotes: 1, totalHearts: hearts };
      }

      tx.update(summaryRef, {
        totalVotes: updatedSummary.totalVotes,
        totalHearts: updatedSummary.totalHearts,
        updatedAt: serverTimestamp(),
      });

      return updatedSummary;
    });

    saveLocalRatingSummary(nextSummary);
    return {
      userHearts: hearts,
      userCountry: country,
      summary: nextSummary,
      syncedToCloud: true,
    };
  } catch {
    const optimistic = applyRatingDelta(previousLocalSummary, previousLocalUser, hearts);
    saveLocalRatingSummary(optimistic);
    return {
      userHearts: hearts,
      userCountry: country,
      summary: optimistic,
      syncedToCloud: false,
    };
  }
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (ts && typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function listAppRatingsAdmin(maxItems = 250): Promise<AppRatingRecord[]> {
  const path = 'appRatings';
  try {
    const q = query(
      collection(db, path),
      orderBy('updatedAt', 'desc'),
      limit(Math.max(1, Math.min(500, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        voterUid: typeof data.voterUid === 'string' ? data.voterUid : d.id,
        hearts: clampHeartRating(typeof data.hearts === 'number' ? data.hearts : 5),
        appLang:
          data.appLang === 'fr' ||
          data.appLang === 'es' ||
          data.appLang === 'de' ||
          data.appLang === 'it'
            ? data.appLang
            : 'en',
        country: sanitizeRatingCountry(typeof data.country === 'string' ? data.country : ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
