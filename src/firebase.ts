import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  setLogLevel,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const envAuthDomain =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN === 'string' &&
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN.trim()
    ? import.meta.env.VITE_FIREBASE_AUTH_DOMAIN.trim()
    : undefined;

const effectiveAuthDomain = envAuthDomain || firebaseConfig.authDomain;

const app = initializeApp({
  ...firebaseConfig,
  authDomain: effectiveAuthDomain,
});

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function createFirestoreInstance(): Firestore {
  if (typeof window !== 'undefined') {
    // Silence noisy internal SDK transport reconnect console.error logs during iOS sleep/wake
    // or brief mobile Wi-Fi drops; all real app/permission/config errors still report via
    // handleFirestoreError() and testConnection().
    setLogLevel('silent');
    try {
      return initializeFirestore(
        app,
        {
          // Avoid WebChannel streaming failures (code=unavailable) behind Safari/iOS WebKit,
          // cellular proxies, firewalls, and preview iframes.
          experimentalForceLongPolling: true,
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      // Fall back if Firestore was already initialized for this app/database.
    }
  }
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

if (typeof window !== 'undefined') {
  if (isBrowserOffline()) {
    void disableNetwork(db).catch(() => {});
  }
  window.addEventListener('offline', () => {
    void disableNetwork(db).catch(() => {});
  });
  window.addEventListener('online', () => {
    void enableNetwork(db).catch(() => {});
  });
}

export function isSameOriginAuthDomain(): boolean {
  if (typeof window === 'undefined') return false;
  return effectiveAuthDomain.toLowerCase() === window.location.host.toLowerCase();
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(attempt = 0): Promise<void> {
  if (typeof window === 'undefined') return;
  if (isBrowserOffline()) {
    window.addEventListener(
      'online',
      () => {
        void enableNetwork(db)
          .catch(() => {})
          .finally(() => {
            void testConnection(0);
          });
      },
      { once: true }
    );
    return;
  }

  try {
    if (typeof auth.authStateReady === 'function') {
      await auth.authStateReady();
    }
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isOfflineErr =
      message.includes('the client is offline') || message.includes('unavailable');
    if (isOfflineErr && !isBrowserOffline()) {
      if (attempt < 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 2500));
        if (!isBrowserOffline()) {
          await testConnection(attempt + 1);
        }
        return;
      }
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
