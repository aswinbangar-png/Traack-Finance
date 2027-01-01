import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import { getMessaging, isSupported, getToken, type Messaging } from 'firebase/messaging';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined,
};

export const MEMBER_AUTH_DOMAIN =
  (import.meta.env.VITE_MEMBER_AUTH_DOMAIN as string | undefined) || 'member.traack.app';

export const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId &&
    !firebaseConfig.apiKey.includes('your_firebase_api_key'),
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;
let messaging: Messaging | null = null;
let initError = '';

if (isFirebaseConfigured) {
  try {
    app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    auth = getAuth(app);
    try {
      db = initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      db = getFirestore(app);
    }
    try {
      storage = getStorage(app);
    } catch {
      storage = null;
    }
    isSupported()
      .then((ok) => {
        if (ok && app) {
          try {
            messaging = getMessaging(app);
          } catch {
            messaging = null;
          }
        }
      })
      .catch(() => {});
  } catch (err) {
    initError = err instanceof Error ? err.message : 'Firebase initialization failed';
  }
}

export { app, auth, db, storage, messaging, initError };

export function getFirebaseProjectLabel(): string {
  return firebaseConfig.projectId || 'Not configured';
}

/** Create a short-lived secondary Firebase app so admins can provision member accounts without logging themselves out */
export async function withSecondaryAuth<T>(fn: (secAuth: Auth) => Promise<T>): Promise<T> {
  if (!isFirebaseConfigured) throw new Error('Firebase is not configured.');
  const secName = `traack-sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const secApp = initializeApp(firebaseConfig, secName);
  try {
    const secAuth = getAuth(secApp);
    return await fn(secAuth);
  } finally {
    try {
      await deleteApp(secApp);
    } catch {
      // ignore cleanup errors
    }
  }
}

export async function requestFcmToken(): Promise<{ token?: string; error?: string }> {
  if (!isFirebaseConfigured || !messaging) {
    return { error: 'Push notifications require HTTPS and configured Firebase Cloud Messaging.' };
  }
  if (!VAPID_KEY) {
    return { error: 'Set VITE_FIREBASE_VAPID_KEY in environment variables to enable web push tokens.' };
  }
  if (typeof Notification === 'undefined') {
    return { error: 'This browser does not support desktop/web notifications.' };
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    return { error: 'Notification permission was denied in browser settings.' };
  }
  try {
    const registration = await navigator.serviceWorker?.register('/firebase-messaging-sw.js');
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    return { token };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Failed to register push token.' };
  }
}
