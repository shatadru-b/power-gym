/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from './AuthContext';

const GymContext = createContext(null);

const DEFAULT_THEME = {
  accentStart: '#FF6B4A',
  accentEnd: '#FF3366',
  bgGradient: 'linear-gradient(135deg, #e0e5f1 0%, #d0daf0 25%, #e0d0e8 65%, #f0dff0 100%)',
};

const DEFAULT_GYM = {
  gymId: null,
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
  const { user } = useAuth();
  const [gym, setGym] = useState(DEFAULT_GYM);
  const [gymLoading, setGymLoading] = useState(true);

  // Determine the current gymId from the authenticated user's profile.
  // Superusers have 'global' gymId, which doesn't match a specific gym document
  // but allows them to bypass gym-specific constraints.
  const gymId = user?.gymId && user.gymId !== 'global' ? user.gymId : null;

  useEffect(() => {
    if (!gymId) {
      setGym(DEFAULT_GYM);
      applyTheme(DEFAULT_THEME);
      setGymLoading(false);
      return;
    }

    setGymLoading(true);
    const gymRef = doc(db, 'gyms', gymId);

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
  }, [gymId]);

  const gymStatus = gym?.status || 'active';
  const value = { gym, gymLoading, gymId, gymStatus };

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
