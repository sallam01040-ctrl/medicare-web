import { FirebaseApp, FirebaseOptions, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  browserLocalPersistence,
  getAuth,
  initializeAuth,
  inMemoryPersistence,
} from 'firebase/auth';
import {
  Firestore,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const SECONDARY_APP_NAME = 'medicare-admin-provisioner';

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export function getFirebaseEnvConfig(): FirebaseEnvConfig {
  return {
    apiKey: (import.meta.env.VITE_FIREBASE_API_KEY ?? '').trim(),
    authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim(),
    projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '').trim(),
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '').trim(),
    messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '').trim(),
    appId: (import.meta.env.VITE_FIREBASE_APP_ID ?? '').trim(),
  };
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseEnvConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
}

function toFirebaseOptions(cfg: FirebaseEnvConfig): FirebaseOptions {
  if (!cfg.apiKey || !cfg.authDomain || !cfg.projectId || !cfg.appId) {
    throw new Error(
      'Firebase web configuration is missing. Set VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, and VITE_FIREBASE_APP_ID.',
    );
  }
  return {
    apiKey: cfg.apiKey,
    authDomain: cfg.authDomain,
    projectId: cfg.projectId,
    storageBucket: cfg.storageBucket || undefined,
    messagingSenderId: cfg.messagingSenderId || undefined,
    appId: cfg.appId,
  };
}

let primaryAuthInstance: Auth | null = null;
let primaryDbInstance: Firestore | null = null;
let secondaryAuthInstance: Auth | null = null;

export function getFirebaseApp(): FirebaseApp {
  const existing = getApps().find((a) => a.name === '[DEFAULT]');
  if (existing) return existing;
  return initializeApp(toFirebaseOptions(getFirebaseEnvConfig()));
}

export function getFirebaseAuth(): Auth {
  if (primaryAuthInstance) return primaryAuthInstance;
  const app = getFirebaseApp();
  try {
    primaryAuthInstance = initializeAuth(app, {
      persistence: [browserLocalPersistence, inMemoryPersistence],
    });
  } catch {
    primaryAuthInstance = getAuth(app);
  }
  return primaryAuthInstance;
}

export function getFirebaseDb(): Firestore {
  if (primaryDbInstance) return primaryDbInstance;
  const app = getFirebaseApp();
  try {
    primaryDbInstance = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    try {
      primaryDbInstance = initializeFirestore(app, {
        localCache: memoryLocalCache(),
      });
    } catch {
      primaryDbInstance = getFirestore(app);
    }
  }
  return primaryDbInstance;
}

/**
 * Returns a secondary Firebase Auth instance bound to an isolated FirebaseApp
 * with in-memory persistence so creating another Admin account never signs
 * out the currently authenticated Administrator.
 */
export function getSecondaryFirebaseAuth(): Auth {
  if (secondaryAuthInstance) return secondaryAuthInstance;
  const existing = getApps().find((a) => a.name === SECONDARY_APP_NAME);
  const secondaryApp = existing ?? initializeApp(toFirebaseOptions(getFirebaseEnvConfig()), SECONDARY_APP_NAME);
  try {
    secondaryAuthInstance = initializeAuth(secondaryApp, {
      persistence: inMemoryPersistence,
    });
  } catch {
    secondaryAuthInstance = getAuth(secondaryApp);
  }
  return secondaryAuthInstance;
}

/**
 * Helper for tests or diagnostic cleanup.
 */
export function hasSecondaryFirebaseApp(): boolean {
  return getApps().some((a) => a.name === SECONDARY_APP_NAME || getApp(SECONDARY_APP_NAME) != null);
}
