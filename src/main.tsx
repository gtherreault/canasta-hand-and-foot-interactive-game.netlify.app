import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary';
import {
  checkForLiveAppUpdate,
  cleanupReloadQueryParam,
  forceRefreshInstalledApp,
  isUpdateReloadPending,
  reloadWithCacheBust,
} from './utils/pwaUpdate';
import { runAutomaticFreshStartMigrationIfNeeded } from './data/freshStart';
import { loadBotNameOverrides, setActiveBotNameOverrides } from './data/players';
import './index.css';

if (typeof window !== 'undefined') {
  cleanupReloadQueryParam();
  // One-time clean-slate reset of legacy bot team names and pre-reset stats before App mounts
  if (runAutomaticFreshStartMigrationIfNeeded()) {
    setActiveBotNameOverrides(loadBotNameOverrides());
  }

  // Recover automatically once if a stale cached HTML tries to import a deleted Vite chunk
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    void forceRefreshInstalledApp({oncePerSessionKey: 'vite_preload_error'});
  });

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || isUpdateReloadPending()) return;
      reloadWithCacheBust('sw');
    });
  }
}

let activeSwRegistration: ServiceWorkerRegistration | undefined;

function triggerAppUpdateChecks(): void {
  if (activeSwRegistration) {
    void activeSwRegistration.update().catch(() => {
      // Ignore transient offline update check errors
    });
  }
  void checkForLiveAppUpdate();
}

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    activeSwRegistration = registration;
    triggerAppUpdateChecks();
  },
});

if (typeof window !== 'undefined') {
  // Check immediately on boot (critical for iOS Home Screen standalone shortcuts)
  void checkForLiveAppUpdate();

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        triggerAppUpdateChecks();
      }
    });
  }
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      triggerAppUpdateChecks();
    }
  });
  window.addEventListener('focus', () => {
    triggerAppUpdateChecks();
  });
  window.addEventListener('online', () => {
    triggerAppUpdateChecks();
  });

  // Signal to the inline index.html watchdog that the JS bundle loaded cleanly
  window.__CANASTA_BOOTED__ = true;
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
