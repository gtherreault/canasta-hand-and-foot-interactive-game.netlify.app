import buildInfoJson from './buildInfo.json';

export interface ReleaseInfo {
  version: string;
  buildNumber: number;
  date: string;
}

interface StoredReleaseInfoOverride extends ReleaseInfo {
  baseBuildNumber: number;
}

const RELEASE_INFO_STORAGE_KEY = 'canasta_admin_release_info_v1';

export function formatBuildCode(buildNumber: number): string {
  const safe = Number.isFinite(buildNumber) ? Math.max(1, Math.floor(buildNumber)) : 1;
  return String(safe).padStart(3, '0');
}

export function formatTodayShortDate(now: Date = new Date()): string {
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = String(now.getFullYear() % 100).padStart(2, '0');
  return `${day}/${month}/${year}`;
}

export function getDefaultReleaseInfo(): ReleaseInfo {
  const rawVersion = typeof buildInfoJson.version === 'string' ? buildInfoJson.version.trim() : '';
  const rawDate = typeof buildInfoJson.date === 'string' ? buildInfoJson.date.trim() : '';
  const rawBuild = Number(buildInfoJson.buildNumber);
  return {
    version: rawVersion || 'v1.05',
    buildNumber: Number.isFinite(rawBuild) && rawBuild >= 1 ? Math.floor(rawBuild) : 1,
    date: rawDate || formatTodayShortDate(),
  };
}

export function normalizeReleaseInfo(
  input: Partial<ReleaseInfo>,
  fallback: ReleaseInfo = getDefaultReleaseInfo()
): ReleaseInfo {
  const version = typeof input.version === 'string' && input.version.trim()
    ? input.version.trim().slice(0, 24)
    : fallback.version;
  const parsedBuild = Number(input.buildNumber);
  const buildNumber =
    Number.isFinite(parsedBuild) && parsedBuild >= 1
      ? Math.min(99999, Math.floor(parsedBuild))
      : fallback.buildNumber;
  const date = typeof input.date === 'string' && input.date.trim()
    ? input.date.trim().slice(0, 24)
    : fallback.date;
  return { version, buildNumber, date };
}

export function loadReleaseInfo(defaultInfo: ReleaseInfo = getDefaultReleaseInfo()): ReleaseInfo {
  if (typeof window === 'undefined' || !window.localStorage) {
    return defaultInfo;
  }
  try {
    const raw = window.localStorage.getItem(RELEASE_INFO_STORAGE_KEY);
    if (!raw) return defaultInfo;
    const parsed = JSON.parse(raw) as Partial<StoredReleaseInfoOverride>;
    if (!parsed || typeof parsed !== 'object') return defaultInfo;

    const normalized = normalizeReleaseInfo(parsed, defaultInfo);
    const savedBaseBuild = Number(parsed.baseBuildNumber);
    const hasNewerBuild =
      Number.isFinite(savedBaseBuild) && defaultInfo.buildNumber > savedBaseBuild;
    // If a newer build has shipped since the admin last saved an override,
    // advance both the build number and build date automatically.
    const buildNumber = hasNewerBuild
      ? Math.max(defaultInfo.buildNumber, normalized.buildNumber)
      : normalized.buildNumber;

    return {
      version: normalized.version,
      buildNumber,
      date: hasNewerBuild ? defaultInfo.date : normalized.date,
    };
  } catch {
    return defaultInfo;
  }
}

export function saveReleaseInfoOverride(
  next: Partial<ReleaseInfo>,
  defaultInfo: ReleaseInfo = getDefaultReleaseInfo()
): ReleaseInfo {
  const normalized = normalizeReleaseInfo(next, defaultInfo);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const payload: StoredReleaseInfoOverride = {
        ...normalized,
        baseBuildNumber: defaultInfo.buildNumber,
      };
      window.localStorage.setItem(RELEASE_INFO_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function resetReleaseInfoOverride(
  defaultInfo: ReleaseInfo = getDefaultReleaseInfo()
): ReleaseInfo {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(RELEASE_INFO_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
  return defaultInfo;
}
