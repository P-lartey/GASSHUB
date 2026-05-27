import { Platform } from 'react-native';
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { initializeAuth, getReactNativePersistence } from 'firebase/auth';
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';

function env(name) {
  return String(process.env[name] || '').trim();
}

function requireEnv(name) {
  const v = env(name);
  if (!v) {
    throw new Error(
      `Missing ${name}. Copy GassHub/.env.example to GassHub/.env and add your Firebase app keys from the Firebase Console.`
    );
  }
  return v;
}

/**
 * Platform-specific Firebase app options (same project).
 * Keys come from EXPO_PUBLIC_* in `.env` (not committed to git).
 */
const FIREBASE_COMMON = {
  authDomain: requireEnv('EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN'),
  projectId: requireEnv('EXPO_PUBLIC_FIREBASE_PROJECT_ID'),
  storageBucket: requireEnv('EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: requireEnv('EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID'),
  measurementId: '',
};

export const firebaseConfig =
  Platform.OS === 'ios'
    ? {
        ...FIREBASE_COMMON,
        apiKey: requireEnv('EXPO_PUBLIC_FIREBASE_IOS_API_KEY'),
        appId: requireEnv('EXPO_PUBLIC_FIREBASE_IOS_APP_ID'),
      }
    : {
        ...FIREBASE_COMMON,
        apiKey: requireEnv('EXPO_PUBLIC_FIREBASE_ANDROID_API_KEY'),
        appId: requireEnv('EXPO_PUBLIC_FIREBASE_ANDROID_APP_ID'),
      };

const app = initializeApp(firebaseConfig);

const db = getFirestore(app);
const storage = getStorage(app);

let auth;
try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(ReactNativeAsyncStorage),
  });
} catch {
  const { getAuth } = require('firebase/auth');
  auth = getAuth(app);
}

export { db, storage, auth, app };
export default app;
