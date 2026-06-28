/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithCredential,
  GoogleAuthProvider,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
} from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc, serverTimestamp, collection, query, where, limit, getDocs } from 'firebase/firestore';
import { auth, db, GYM_ID } from '../services/firebase';
import { Capacitor } from '@capacitor/core';

const AuthContext = createContext(null);

/**
 * Check whether at least one superuser exists in the users collection.
 */
async function superuserExists() {
  const q = query(collection(db, 'users'), where('role', '==', 'superuser'), limit(1));
  const snap = await getDocs(q);
  return !snap.empty;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // #34: Session timeout
  useEffect(() => {
    if (!user) return;
    let timeoutId;
    const resetTimer = () => {
      clearTimeout(timeoutId);
      // 30 mins = 30 * 60 * 1000
      timeoutId = setTimeout(() => {
        console.log('[AuthContext] Session timeout due to inactivity. Logging out.');
        signOut(auth);
      }, 30 * 60 * 1000);
    };

    const events = ['mousemove', 'keydown', 'touchstart', 'scroll', 'click'];
    events.forEach(e => window.addEventListener(e, resetTimer));
    resetTimer();

    return () => {
      clearTimeout(timeoutId);
      events.forEach(e => window.removeEventListener(e, resetTimer));
    };
  }, [user]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const userSnap = await getDoc(userRef);

        if (userSnap.exists()) {
          const data = userSnap.data();
          console.error("USER DATA DUMP:", JSON.stringify(data));
          if (data.role) {
            data.role = data.role.toLowerCase();
          }

          // Bootstrap: if this user's role is NOT superuser and no superuser
          // exists anywhere in the database, promote this user to superuser.
          // This handles the very first login after a fresh deployment or
          // when legacy user docs exist from earlier testing.
          if (data.role !== 'superuser') {
            try {
              const hasSuperuser = await superuserExists();
              if (!hasSuperuser) {
                const promoted = {
                  role: 'superuser',
                  gymId: 'global',
                  displayName: data.displayName || firebaseUser.displayName || firebaseUser.email.split('@')[0],
                  email: firebaseUser.email,
                };
                await updateDoc(userRef, promoted);
                setUser({
                  uid: firebaseUser.uid,
                  email: firebaseUser.email,
                  photoURL: firebaseUser.photoURL,
                  ...data,
                  ...promoted,
                });
                setLoading(false);
                return;
              }
            } catch (err) {
              console.error('[AuthContext] Error during superuser bootstrap check:', err);
            }
          }

          // #14: Email Verification
          if (!firebaseUser.emailVerified && data.role !== 'superuser') {
            sendEmailVerification(firebaseUser).catch(err => {
              if (err.code !== 'auth/too-many-requests') {
                console.error('[AuthContext] Error sending verification email:', err);
              }
            });
            console.log('[AuthContext] Verification email sent to:', firebaseUser.email);
          }

          setUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            emailVerified: firebaseUser.emailVerified,
            photoURL: firebaseUser.photoURL,
            ...data,
          });
        } else {
          // User exists in Firebase Auth but has no Firestore profile.
          // If no users at all exist yet, bootstrap them as superuser.
          // Otherwise deny access (members must be created by admins).
          try {
            const hasSuperuser = await superuserExists();
            if (!hasSuperuser) {
              const superuserData = {
                displayName: firebaseUser.displayName || firebaseUser.email.split('@')[0],
                email: firebaseUser.email,
                role: 'superuser',
                gymId: 'global',
                membershipTier: 'n/a',
                membershipStatus: 'active',
                membershipExpiry: null,
                branchId: null,
                streakDays: 0,
                joinedAt: serverTimestamp(),
              };
              await setDoc(userRef, superuserData);
              setUser({
                uid: firebaseUser.uid,
                email: firebaseUser.email,
                photoURL: firebaseUser.photoURL,
                ...superuserData,
              });
            } else {
              setUser(null);
            }
          } catch (err) {
            console.error('[AuthContext] Error checking/bootstrapping superuser:', err);
            setUser(null);
          }
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  /**
   * Email/password login for all roles.
   * After Firebase Auth sign-in, the onAuthStateChanged listener
   * loads the user's Firestore profile (which must exist).
   */
  const login = (email, password) =>
    signInWithEmailAndPassword(auth, email, password);

  /**
   * Native Google Sign-In (Capacitor) or web popup fallback.
   * Only works if the user already has a Firestore profile (admin-created).
   */
  const loginWithGoogle = async () => {
    if (Capacitor.isNativePlatform()) {
      const { FirebaseAuthentication } = await import(
        '@capacitor-firebase/authentication'
      );
      const result = await FirebaseAuthentication.signInWithGoogle();

      if (result.credential) {
        const credential = GoogleAuthProvider.credential(
          result.credential.idToken
        );
        await signInWithCredential(auth, credential);
      }
      return result;
    } else {
      const { signInWithPopup } = await import('firebase/auth');
      const { googleProvider } = await import('../services/firebase');
      const result = await signInWithPopup(auth, googleProvider);
      return result;
    }
  };

  const logout = async () => {
    if (Capacitor.isNativePlatform()) {
      try {
        const { FirebaseAuthentication } = await import(
          '@capacitor-firebase/authentication'
        );
        await FirebaseAuthentication.signOut();
      } catch {
        // ignore native signout errors
      }
    }
    return signOut(auth);
  };

  /**
   * Check if user has a specific role or higher in the hierarchy.
   * Hierarchy: superuser > owner > admin > member
   */
  const hasRole = (requiredRole) => {
    if (!user || !user.role) return false;
    const hierarchy = ['member', 'admin', 'owner', 'superuser'];
    const userLevel = hierarchy.indexOf(user.role);
    const requiredLevel = hierarchy.indexOf(requiredRole);
    return userLevel >= requiredLevel;
  };

  /**
   * Check if user is admin or higher (admin, owner, superuser).
   */
  const isAdminOrAbove = () => hasRole('admin');

  /**
   * Check if user is owner or higher (owner, superuser).
   */
  const isOwnerOrAbove = () => hasRole('owner');

  const sendPasswordReset = async (emailAddr) => {
    const trimmed = emailAddr.trim();
    // actionCodeSettings tells Firebase where to redirect users
    // after they click the reset link in their email.
    const actionCodeSettings = {
      url: window.location.origin + '/login',
      handleCodeInApp: false,          // use Firebase's default handler page
    };
    console.log('[AuthContext] Sending password reset email to:', trimmed);
    console.log('[AuthContext] actionCodeSettings:', actionCodeSettings);
    try {
      await sendPasswordResetEmail(auth, trimmed, actionCodeSettings);
      console.log('[AuthContext] ✅ sendPasswordResetEmail succeeded for:', trimmed);
    } catch (err) {
      console.error('[AuthContext] ❌ sendPasswordResetEmail failed:', err.code, err.message);
      throw err;
    }
  };

  const updateUserData = (updatedFields) => {
    const fields = { ...updatedFields };
    if (fields.role) {
      fields.role = fields.role.toLowerCase();
    }
    setUser((prev) => (prev ? { ...prev, ...fields } : null));
  };

  const value = {
    user,
    loading,
    login,
    loginWithGoogle,
    logout,
    hasRole,
    isAdminOrAbove,
    isOwnerOrAbove,
    sendPasswordReset,
    updateUserData,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Custom hook — must be used inside <AuthProvider>.
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
