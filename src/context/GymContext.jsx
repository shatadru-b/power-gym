/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, GYM_ID, auth } from '../services/firebase';

const GymContext = createContext(null);

const DEFAULT_THEME = {
  accentStart: '#FF6B4A',
  accentEnd: '#FF3366',
  bgGradient: 'linear-gradient(135deg, #e0e5f1 0%, #d0daf0 25%, #e0d0e8 65%, #f0dff0 100%)',
};

// TODO (#33): Implement multi-tenant runtime switching.
// Currently GYM_ID is hardcoded per build in firebase.js.
const DEFAULT_GYM = {
  gymId: GYM_ID,
  name: 'Power Gym',
  logo: null,
  theme: DEFAULT_THEME,
  features: {
    paymentsEnabled: false,
    pushNotifications: false,
  },
  contact: {
    email: '',
    phone: '',
  },
};

/**
 * Injects CSS custom properties from gym theme config onto the document root.
 * This enables the entire app to re-theme dynamically from Firestore data.
 */
function applyTheme(theme) {
  const root = document.documentElement;
  const t = { ...DEFAULT_THEME, ...theme };

  root.style.setProperty('--accent-start', t.accentStart);
  root.style.setProperty('--accent-end', t.accentEnd);
  root.style.setProperty(
    '--accent-gradient',
    `linear-gradient(135deg, ${t.accentStart} 0%, ${t.accentEnd} 100%)`
  );
  root.style.setProperty('--bg-gradient', t.bgGradient);
}

export function GymProvider({ children }) {
  const [gym, setGym] = useState(DEFAULT_GYM);
  const [gymLoading, setGymLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);

  // Monitor auth state to trigger gym configuration re-subscription
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return unsubscribeAuth;
  }, []);

  useEffect(() => {
    const gymRef = doc(db, 'gyms', GYM_ID);

    const unsubscribe = onSnapshot(
      gymRef,
      (snap) => {
        if (snap.exists()) {
          const data = { gymId: snap.id, ...snap.data() };
          setGym(data);
          applyTheme(data.theme);
        } else {
          setGym(DEFAULT_GYM);
          applyTheme(DEFAULT_THEME);
        }
        setGymLoading(false);
      },
      (error) => {
        console.error('[GymContext] Error loading gym config:', error);
        setGym(DEFAULT_GYM);
        applyTheme(DEFAULT_THEME);
        setGymLoading(false);
      }
    );

    return unsubscribe;
  }, [currentUser]);

  const gymStatus = gym?.status || 'active';
  const value = { gym, gymLoading, gymId: GYM_ID, gymStatus };

  return <GymContext.Provider value={value}>{children}</GymContext.Provider>;
}

/**
 * Hook to access gym config. Must be used inside <GymProvider>.
 */
export function useGym() {
  const context = useContext(GymContext);
  if (!context) {
    throw new Error('useGym must be used within a GymProvider');
  }
  return context;
}
