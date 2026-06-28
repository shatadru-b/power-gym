import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from 'firebase/auth';
import { getStorage, connectStorageEmulator } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAnalytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'demo-key',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'demo-project.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demo-project',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'demo-project.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '000000000000',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:000000000000:web:0000000000000000000000',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();

if (import.meta.env.VITE_USE_EMULATORS === 'true') {
  try {
    connectFirestoreEmulator(db, 'localhost', 8080);
  } catch (e) {
    console.warn('Firestore emulator already connected:', e.message);
  }
  try {
    connectAuthEmulator(auth, 'http://localhost:9099');
  } catch (e) {
    console.warn('Auth emulator already connected:', e.message);
  }
  try {
    connectStorageEmulator(storage, 'localhost', 9199);
  } catch (e) {
    console.warn('Storage emulator already connected:', e.message);
  }
}

/** Firebase App Check — only initialize when reCAPTCHA site key is provided */
if (import.meta.env.VITE_RECAPTCHA_SITE_KEY) {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(import.meta.env.VITE_RECAPTCHA_SITE_KEY),
    isTokenAutoRefreshEnabled: true,
  });
}

/** Firebase Analytics — production only */
export const analytics = import.meta.env.PROD ? getAnalytics(app) : null;

/** The gym tenant ID for this build. Set via VITE_GYM_ID in .env */
export const GYM_ID = import.meta.env.VITE_GYM_ID || 'power_gym_default';

export default app;
