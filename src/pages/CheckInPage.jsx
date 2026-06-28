import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useGym } from '../context/GymContext';
import { FiLogIn, FiLogOut, FiZap } from 'react-icons/fi';
import {
  doc,
  getDoc,
  updateDoc,
  addDoc,
  collection,
  serverTimestamp,
  increment,
  query,
  where,
  orderBy,
  limit,
  getDocs,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import './CheckInPage.css';

export default function CheckInPage() {
  const { user } = useAuth();
  const { gymId } = useGym();
  const [isCheckedIn, setIsCheckedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currentCheckInId, setCurrentCheckInId] = useState(null);
  const [streakDays, setStreakDays] = useState(0);
  const [recentCheckins, setRecentCheckins] = useState([]);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (!user) return;

    const initialize = async () => {
      try {
        const checkinsRef = collection(db, 'checkins');
        const today = new Date().toISOString().split('T')[0];
        const q = query(
          checkinsRef,
          where('userId', '==', user.uid),
          where('date', '==', today)
        );
        const snapshot = await getDocs(q);
        const openCheckin = snapshot.docs.find(d => !d.data().checkOutTime);
        if (openCheckin) {
          setIsCheckedIn(true);
          setCurrentCheckInId(openCheckin.id);
        }

        // Fetch recent checkins
        // Removed orderBy to avoid index requirement. We fetch last 10 by date.
        const recentQ = query(
          checkinsRef,
          where('userId', '==', user.uid),
          limit(10)
        );
        const recentSnap = await getDocs(recentQ);
        const sorted = recentSnap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => {
            const timeA = a.checkInTime?.toMillis ? a.checkInTime.toMillis() : 0;
            const timeB = b.checkInTime?.toMillis ? b.checkInTime.toMillis() : 0;
            return timeB - timeA;
          });
        setRecentCheckins(sorted);

        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          setStreakDays(userSnap.data().streakDays || 0);
        }
      } catch (err) {
        console.error('Error initializing check-in:', err);
      } finally {
        setLoading(false);
      }
    };

    initialize();
  }, [user, gymId]);

  const handleCheckIn = async () => {
    if (!user) return;
    // #4/#5 — Block check-in for non-active members
    const memberStatus = user?.membershipStatus || 'active';
    if (memberStatus !== 'active') {
      setErrorMsg('Your membership is not active. Check-in is blocked.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const branchId = user.branchId || 'downtown';
      const today = new Date().toISOString().split('T')[0];

      // #3 Duplicate Check-In Prevention
      const checkinsRef = collection(db, 'checkins');
      const q = query(
        checkinsRef,
        where('userId', '==', user.uid),
        where('date', '==', today)
      );
      const snapshot = await getDocs(q);
      const openCheckin = snapshot.docs.find(d => !d.data().checkOutTime);
      if (openCheckin) {
        setErrorMsg('Already checked in today.');
        setIsCheckedIn(true);
        setCurrentCheckInId(openCheckin.id);
        setLoading(false);
        return;
      }

      const docRef = await addDoc(collection(db, 'checkins'), {
        userId: user.uid,
        gymId,
        branchId,
        checkInTime: serverTimestamp(),
        checkOutTime: null,
        date: today,
        method: 'manual',
      });

      // Update recent checkins optimistic
      setRecentCheckins(prev => [{
        id: docRef.id,
        userId: user.uid, gymId, branchId, checkInTime: new Date(), checkOutTime: null, date: today, method: 'manual'
      }, ...prev].slice(0, 10));

      setIsCheckedIn(true);
      setCurrentCheckInId(docRef.id);

      // Branch occupancy update is best-effort, don't block check-in
      try {
        const branchRef = doc(db, 'gyms', gymId, 'branches', branchId);
        await updateDoc(branchRef, { currentOccupancy: increment(1) });
      } catch (e) {
        console.warn('Branch occupancy update failed (non-critical):', e);
      }
    } catch (err) {
      console.error('Error checking in:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckOut = async () => {
    if (!user || !currentCheckInId) return;
    setLoading(true);
    try {
      const branchId = user.branchId || 'downtown';

      const checkinRef = doc(db, 'checkins', currentCheckInId);
      await updateDoc(checkinRef, { checkOutTime: serverTimestamp() });

      const savedCheckInId = currentCheckInId;
      setIsCheckedIn(false);
      setCurrentCheckInId(null);
      
      // Update recent checkins optimistic
      setRecentCheckins(prev => prev.map(c => 
        c.id === savedCheckInId ? { ...c, checkOutTime: new Date() } : c
      ));

      // Branch occupancy update is best-effort, don't block check-out
      try {
        const branchRef = doc(db, 'gyms', gymId, 'branches', branchId);
        await updateDoc(branchRef, { currentOccupancy: increment(-1) });
      } catch (e) {
        console.warn('Branch occupancy update failed (non-critical):', e);
      }
    } catch (err) {
      console.error('Error checking out:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = () => {
    if (loading) return;
    if (isCheckedIn) {
      handleCheckOut();
    } else {
      handleCheckIn();
    }
  };

  return (
    <div className="page-container">
      <h1 className="checkin-page-title">Check In</h1>

      <div className="checkin-circle-container">
        <div
          className={`checkin-circle ${isCheckedIn ? 'in' : 'out'} ${loading ? 'loading' : ''}`}
          onClick={handleToggle}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && handleToggle()}
          aria-label={isCheckedIn ? 'Tap to check out' : 'Tap to check in'}
        >
          {isCheckedIn ? (
            <>
              <FiLogOut className="icon" />
              <span className="label">TAP TO<br />CHECK OUT</span>
            </>
          ) : (
            <>
              <FiLogIn className="icon" />
              <span className="label">TAP TO<br />CHECK IN</span>
            </>
          )}
        </div>
      </div>

      <div className="checkin-status">
        <p className={`status-text ${isCheckedIn ? 'active' : ''}`}>
          {isCheckedIn
            ? 'You are currently inside the gym'
            : 'You are not checked in'}
        </p>
      </div>

      <div className="glass-card streak-card">
        <div className="streak-fire">🔥</div>
        <div className="streak-number">{streakDays} Days</div>
        <div className="streak-label">
          <FiZap style={{ verticalAlign: 'middle', marginRight: 4 }} />
          Streak
        </div>
        <div className="streak-sublabel">Keep it up!</div>
      </div>

      {errorMsg && (
        <div style={{ color: 'var(--accent-start)', marginTop: '16px', textAlign: 'center' }}>
          {errorMsg}
        </div>
      )}

      {/* #9 Check-in History */}
      <div className="glass-card" style={{ marginTop: '24px', padding: '24px', animation: 'slideUp 0.3s ease-out' }}>
        <h3 style={{ marginBottom: '16px', color: 'var(--text-primary)' }}>Recent Check-ins</h3>
        {recentCheckins.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)' }}>No recent check-ins.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {recentCheckins.map(c => {
              const inTime = c.checkInTime?.toDate?.() || new Date(c.checkInTime);
              const outTime = c.checkOutTime?.toDate?.() || (c.checkOutTime ? new Date(c.checkOutTime) : null);
              
              let duration = '';
              if (inTime && outTime) {
                const mins = Math.floor((outTime - inTime) / 60000);
                duration = ` (${mins} min)`;
              }

              return (
                <li key={c.id} style={{ 
                  padding: '12px 0', 
                  borderBottom: '1px solid var(--glass-border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  color: 'var(--text-secondary)'
                }}>
                  <span>{inTime.toLocaleDateString()} {inTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  <span>{outTime ? 'Completed' + duration : 'Active'}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
