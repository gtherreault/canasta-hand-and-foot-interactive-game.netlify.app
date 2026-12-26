const RELOADED_BUILD_STORAGE_KEY = 'canasta_reloaded_for_build_id';
const MIN_CHECK_INTERVAL_MS = 10_000;

let lastCheckTimestamp = 0;

interface RemoteVersionPayload {
  buildId?: string;
  version?: string;
  buildNumber?: number;
  date?: string;
}

export function getCurrentBuildId(): string {
  return typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev';
}

async function clearAppCachesAndWorkers(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs.map(async (reg) => {
          try {
            await reg.update();
          } catch {
            // ignore
          }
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

export async function checkForLiveAppUpdate(options?: {
  force?: boolean;
}): Promise<'updated' | 'up-to-date' | 'offline' | 'skipped'> {
  if (typeof window === 'undefined') return 'skipped';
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
    if (!res.ok) return 'skipped';
    const data = (await res.json()) as RemoteVersionPayload;
    const remoteBuildId = typeof data?.buildId === 'string' ? data.buildId.trim() : '';
    if (!remoteBuildId || remoteBuildId === currentBuildId) {
      return 'up-to-date';
    }

    // Prevent infinite reload loops if a proxy still serves stale HTML once
    try {
      const alreadyReloadedFor = window.sessionStorage.getItem(RELOADED_BUILD_STORAGE_KEY);
      if (!options?.force && alreadyReloadedFor === remoteBuildId) {
        return 'skipped';
      }
      window.sessionStorage.setItem(RELOADED_BUILD_STORAGE_KEY, remoteBuildId);
    } catch {
      // ignore sessionStorage restrictions
    }

    await clearAppCachesAndWorkers();
    window.location.reload();
    return 'updated';
  } catch {
    return 'skipped';
  }
}

export async function forceRefreshInstalledApp(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(RELOADED_BUILD_STORAGE_KEY);
  } catch {
    // ignore
  }
  await clearAppCachesAndWorkers();
  window.location.reload();
}
