export type IosShortcutMode = 'safari' | 'standalone';

const LAUNCH_PARAM = 'launch';
const SAFARI_VALUE = 'safari';
const STANDALONE_MANIFEST_HREF = '/manifest.webmanifest';
const BROWSER_MANIFEST_HREF = '/manifest-browser.webmanifest';

export function parseShortcutModeFromSearch(search: string): IosShortcutMode {
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    return params.get(LAUNCH_PARAM)?.toLowerCase() === SAFARI_VALUE ? 'safari' : 'standalone';
  } catch {
    return 'standalone';
  }
}

export function buildShortcutModeUrl(currentHref: string, mode: IosShortcutMode): string {
  try {
    const url = new URL(currentHref);
    if (mode === 'safari') {
      url.searchParams.set(LAUNCH_PARAM, SAFARI_VALUE);
    } else {
      url.searchParams.delete(LAUNCH_PARAM);
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return mode === 'safari' ? '/?launch=safari' : '/';
  }
}

export function getActiveIosShortcutMode(): IosShortcutMode {
  if (typeof window === 'undefined') return 'standalone';
  return parseShortcutModeFromSearch(window.location.search);
}

/**
 * Updates live document metadata and URL so that tapping iOS Share -> Add to Home Screen
 * creates either a normal Safari bookmark shortcut (display: "browser", no standalone webclip)
 * or a full-screen standalone PWA shortcut (display: "standalone").
 */
export function applyIosShortcutMode(mode: IosShortcutMode): IosShortcutMode {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return mode;
  }

  const head = document.head;
  const existingAppleCapable = head.querySelector('meta[name="apple-mobile-web-app-capable"]');

  if (mode === 'safari') {
    if (existingAppleCapable) {
      existingAppleCapable.remove();
    }
  } else {
    if (!existingAppleCapable) {
      const meta = document.createElement('meta');
      meta.setAttribute('name', 'apple-mobile-web-app-capable');
      meta.setAttribute('content', 'yes');
      head.appendChild(meta);
    } else {
      existingAppleCapable.setAttribute('content', 'yes');
    }
  }

  const desiredManifestHref =
    mode === 'safari' ? BROWSER_MANIFEST_HREF : STANDALONE_MANIFEST_HREF;
  const manifestLink = head.querySelector('link[rel="manifest"]');
  if (manifestLink) {
    manifestLink.setAttribute('href', desiredManifestHref);
  } else {
    const link = document.createElement('link');
    link.setAttribute('rel', 'manifest');
    link.setAttribute('href', desiredManifestHref);
    head.appendChild(link);
  }

  const nextPath = buildShortcutModeUrl(window.location.href, mode);
  const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextPath !== currentPath && typeof window.history?.replaceState === 'function') {
    try {
      window.history.replaceState(window.history.state, '', nextPath);
    } catch {
      // ignore history errors in sandboxed webviews
    }
  }

  return mode;
}
