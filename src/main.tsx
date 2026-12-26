import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary';
import {checkForLiveAppUpdate} from './utils/pwaUpdate';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  let reloadingForSwUpdate = false;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloadingForSwUpdate) return;
    reloadingForSwUpdate = true;
    window.location.reload();
  });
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
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
