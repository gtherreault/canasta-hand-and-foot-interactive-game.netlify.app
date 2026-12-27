const RELOADED_BUILD_STORAGE_KEY = 'canasta_reloaded_for_build_id';
const SESSION_RECOVERY_PREFIX = 'canasta_recovery_once_';
const CACHE_BUST_PARAM = '_r';
const MIN_CHECK_INTERVAL_MS = 10_000;

let lastCheckTimestamp = 0;
let reloadInProgress = false;

interface RemoteVersionPayload {
  buildId?: string;
  version?: string;
  buildNumber?: number;
  date?: string;
}

export function getCurrentBuildId(): string {
  return typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev';
}

export function isUpdateReloadPending(): boolean {
  return reloadInProgress;
}

export function isJsonContentType(contentType: string | null | undefined): boolean {
  if (!contentType) return false;
  return /\bapplication\/json\b|\+json\b/i.test(contentType);
}

export function shouldTriggerLiveUpdate(
  currentBuildId: string,
  remoteBuildId: string,
  alreadyReloadedFor: string | null,
  force = false
): boolean {
  const cur = currentBuildId.trim();
  const rem = remoteBuildId.trim();
  if (!cur || cur === 'dev' || !rem || cur === rem) {
    return false;
  }
  if (!force && alreadyReloadedFor === rem) {
    return false;
  }
  return true;
}

export function buildCacheBustedUrl(currentHref: string, token: string | number): string {
  try {
    const url = new URL(currentHref);
    const cleanToken = String(token)
      .replace(/[^a-zA-Z0-9._-]/g, '')
      .slice(0, 48);
    url.searchParams.set(CACHE_BUST_PARAM, cleanToken || String(Date.now()));
    return url.toString();
  } catch {
    return currentHref;
  }
}

export function stripCacheBustParam(currentHref: string): string | null {
  try {
    const url = new URL(currentHref);
    if (!url.searchParams.has(CACHE_BUST_PARAM)) {
      return null;
    }
    url.searchParams.delete(CACHE_BUST_PARAM);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function cleanupReloadQueryParam(): void {
  if (typeof window === 'undefined') return;
  const cleanedPath = stripCacheBustParam(window.location.href);
  if (cleanedPath && typeof window.history?.replaceState === 'function') {
    try {
      window.history.replaceState(window.history.state, '', cleanedPath);
    } catch {
      // Ignore history restrictions in sandboxed webviews
    }
  }
}

export async function clearAppCachesAndWorkers(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs.map(async (reg) => {
          try {
            await reg.unregister();
          } catch {
            // ignore
          }
        })
      );
    }
  } catch {
    // ignore
  }
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key).catch(() => false)));
    }
  } catch {
    // ignore
  }
}

export function reloadWithCacheBust(token?: string | number): void {
  if (typeof window === 'undefined' || reloadInProgress) return;
  reloadInProgress = true;
  const nextUrl = buildCacheBustedUrl(window.location.href, token ?? Date.now());
  try {
    window.location.replace(nextUrl);
  } catch {
    window.location.reload();
  }
}

export async function checkForLiveAppUpdate(options?: {
  force?: boolean;
}): Promise<'updated' | 'up-to-date' | 'offline' | 'skipped'> {
  if (typeof window === 'undefined' || reloadInProgress) return 'skipped';
  if (import.meta.env.DEV) return 'skipped';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';

  const now = Date.now();
  if (!options?.force && now - lastCheckTimestamp < MIN_CHECK_INTERVAL_MS) {
    return 'skipped';
  }
  lastCheckTimestamp = now;

  const currentBuildId = getCurrentBuildId();
  if (!currentBuildId || currentBuildId === 'dev') return 'skipped';

  try {
    const res = await fetch(`/version.json?t=${now}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (!res.ok || res.redirected || !isJsonContentType(res.headers.get('content-type'))) {
      return 'skipped';
    }
    const data = (await res.json()) as RemoteVersionPayload;
    const remoteBuildId = typeof data?.buildId === 'string' ? data.buildId.trim() : '';

    let alreadyReloadedFor: string | null = null;
    try {
      alreadyReloadedFor = window.sessionStorage.getItem(RELOADED_BUILD_STORAGE_KEY);
    } catch {
      // ignore sessionStorage restrictions
    }

    if (!shouldTriggerLiveUpdate(currentBuildId, remoteBuildId, alreadyReloadedFor, options?.force)) {
      return remoteBuildId === currentBuildId ? 'up-to-date' : 'skipped';
    }

    try {
      window.sessionStorage.setItem(RELOADED_BUILD_STORAGE_KEY, remoteBuildId);
    } catch {
      // ignore sessionStorage restrictions
    }

    await clearAppCachesAndWorkers();
    reloadWithCacheBust(remoteBuildId);
    return 'updated';
  } catch {
    return 'skipped';
  }
}

export async function forceRefreshInstalledApp(options?: {
  oncePerSessionKey?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || reloadInProgress) return false;

  if (options?.oncePerSessionKey) {
    const key = `${SESSION_RECOVERY_PREFIX}${options.oncePerSessionKey}`;
    try {
      if (window.sessionStorage.getItem(key) === '1') {
        return false;
      }
      window.sessionStorage.setItem(key, '1');
    } catch {
      // ignore sessionStorage restrictions
    }
  }

  try {
    window.sessionStorage.removeItem(RELOADED_BUILD_STORAGE_KEY);
  } catch {
    // ignore
  }
  await clearAppCachesAndWorkers();
  reloadWithCacheBust(Date.now());
  return true;
}
