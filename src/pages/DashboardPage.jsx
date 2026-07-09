import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGym } from '../context/GymContext';
import { FiUsers, FiArrowRight, FiClock, FiCalendar, FiBell, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { doc, onSnapshot, collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';
import { db } from '../services/firebase';
import './DashboardPage.css';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const CAL_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function getFirstName(name) {
  if (!name) return 'Member';
  return name.split(' ')[0];
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { gym, gymId } = useGym();
  const navigate = useNavigate();
  const [branch, setBranch] = useState({ name: 'Downtown', currentOccupancy: 0 });
  const [upcomingClass, setUpcomingClass] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);

  // Check-in calendar state
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [checkinDates, setCheckinDates] = useState(new Set());

  // Subscribe to branch document for live headcount
  useEffect(() => {
    if (!user || !gymId) return;
    const branchId = user.branchId || 'downtown';
    const branchRef = doc(db, 'gyms', gymId, 'branches', branchId);

    const unsubscribe = onSnapshot(
      branchRef,
      (snap) => {
        if (snap.exists()) {
          setBranch({ id: snap.id, ...snap.data() });
        } else {
          setBranch({ id: branchId, name: 'Downtown', currentOccupancy: 0 });
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [user, gymId]);

  // Fetch next upcoming booked class for this user
  useEffect(() => {
    if (!user || !gymId) return;
    const fetchUpcoming = async () => {
      const bookingsRef = collection(db, 'bookings');
      const now = new Date();
      const q = query(
        bookingsRef,
        where('userId', '==', user.uid),
        where('gymId', '==', gymId),
        where('status', '==', 'confirmed'),
        where('classDate', '>=', now),
        orderBy('classDate'),
        limit(1)
      );
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        setUpcomingClass({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() });
      }
    };
    fetchUpcoming().catch(() => {});
  }, [user, gymId]);

  // Fetch pinned announcements
  useEffect(() => {
    if (!gymId) return;
    const fetchAnnouncements = async () => {
      const announcementsRef = collection(db, 'announcements');
      const q = query(
        announcementsRef,
        where('gymId', '==', gymId),
        orderBy('createdAt', 'desc'),
        limit(3)
      );
      const snapshot = await getDocs(q);
      setAnnouncements(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    };
    fetchAnnouncements().catch(() => {});
  }, [gymId]);

  // Fetch checkins for the calendar month
  useEffect(() => {
    if (!user || !gymId) return;
    const fetchCheckins = async () => {
      try {
        const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
        const monthEnd = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0, 23, 59, 59, 999);
        const checkinsRef = collection(db, 'checkins');
        const q = query(
          checkinsRef,
          where('userId', '==', user.uid),
          where('gymId', '==', gymId)
        );
        const snap = await getDocs(q);
        const dates = new Set();
        snap.docs.forEach(d => {
          const data = d.data();
          const checkInTime = data.checkInTime?.toDate ? data.checkInTime.toDate() : (data.checkInTime ? new Date(data.checkInTime) : null);
          if (checkInTime && checkInTime >= monthStart && checkInTime <= monthEnd) {
            const key = `${checkInTime.getFullYear()}-${String(checkInTime.getMonth() + 1).padStart(2, '0')}-${String(checkInTime.getDate()).padStart(2, '0')}`;
            dates.add(key);
          }
        });
        setCheckinDates(dates);
      } catch (err) {
        console.error('Error fetching checkins for calendar:', err);
      }
    };
    fetchCheckins();
  }, [calendarMonth, user, gymId]);

  // Calendar grid generation
  const calendarGrid = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [calendarMonth]);

  const handleCalendarPrev = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };
  const handleCalendarNext = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  if (loading) {
    return (
      <div className="page-container">
        <div className="dashboard-skeleton">
          <div className="loader" />
        </div>
      </div>
    );
  }

  const occupancy = branch.currentOccupancy || 0;
  const maxCapacity = branch.maxCapacity || 100;
  const displayName = user?.displayName || 'Member';
  const initials = displayName.split(' ').map((n) => n.charAt(0)).join('').toUpperCase().slice(0, 2);
  const circumference = 2 * Math.PI * 54;
  const occupancyRatio = Math.min(occupancy / maxCapacity, 1);
  const strokeDashoffset = circumference * (1 - occupancyRatio);

  const memberStatus = user?.membershipStatus || 'active';
  const isRestricted = ['suspended', 'expired', 'frozen', 'paused'].includes(memberStatus);

  return (
    <div className="page-container">
      {/* #4/#5 — Suspended/Expired Member Banner */}
      {memberStatus === 'suspended' && (
        <div style={{
          background: 'linear-gradient(135deg, #ef4444, #dc2626)',
          color: '#fff',
          textAlign: 'center',
          padding: '12px 16px',
          borderRadius: 'var(--radius-md, 12px)',
          marginBottom: '16px',
          fontSize: '0.85rem',
          fontWeight: 600,
        }}>
          ⛔ Your membership is suspended due to unpaid dues. Please visit the front desk.
        </div>
      )}
      {memberStatus === 'expired' && (
        <div style={{
          background: 'linear-gradient(135deg, #f59e0b, #d97706)',
          color: '#fff',
          textAlign: 'center',
          padding: '12px 16px',
          borderRadius: 'var(--radius-md, 12px)',
          marginBottom: '16px',
          fontSize: '0.85rem',
          fontWeight: 600,
          cursor: 'pointer',
        }}
        onClick={() => navigate('/membership')}
        >
          ⚠️ Your membership has expired. Tap here to renew.
        </div>
      )}

      {/* Header */}
      <div className="dashboard-header">
        <div>
          <div className="greeting">{getGreeting()},</div>
          <h2 className="user-name">{getFirstName(displayName)}</h2>
        </div>
        <div className="avatar" onClick={() => navigate('/profile')}>
          {user?.photoURL ? (
            <img src={user.photoURL} alt="" className="avatar-img" />
          ) : (
            initials
          )}
        </div>
      </div>

      {/* Headcount Card */}
      <div className="glass-card headcount-card">
        <div className="headcount-ring">
          <svg viewBox="0 0 120 120" width="120" height="120">
            <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(0,0,0,0.05)" strokeWidth="8" />
            <circle
              cx="60" cy="60" r="54" fill="none"
              stroke="url(#headcountGrad)" strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              transform="rotate(-90 60 60)"
              style={{ transition: 'stroke-dashoffset 1s ease' }}
            />
            <defs>
              <linearGradient id="headcountGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="var(--accent-start)" />
                <stop offset="100%" stopColor="var(--accent-end)" />
              </linearGradient>
            </defs>
          </svg>
          <div className="headcount-number">{occupancy}</div>
        </div>
        <div className="headcount-meta">
          <div className="headcount-label">
            <FiUsers size={14} /> People Now
          </div>
          <div className="branch-name">{branch.name || 'Downtown'}</div>
        </div>
      </div>

      {/* Membership Card */}
      <div className="glass-card membership-card">
        <div className="membership-info">
          <span className="membership-tier">{user?.membershipTier || 'Standard'}</span>
          <span className="membership-since">Since {user?.joinedAt?.toDate ? user.joinedAt.toDate().getFullYear() : new Date().getFullYear()}</span>
        </div>
        <div className={`membership-badge ${user?.membershipStatus || 'active'}`}>
          <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: 'currentColor', marginRight: 6 }} />
          {user?.membershipStatus || 'Active'}
        </div>
      </div>

      {/* Announcements */}
      {announcements.length > 0 && (
        <div className="announcements-section">
          {announcements.map((a) => (
            <div key={a.id} className="glass-card announcement-card">
              <div className="announcement-header">
                <FiBell size={14} />
                <span className="announcement-title">{a.title}</span>
                {a.isPinned && <span className="pill-badge">Pinned</span>}
              </div>
              <p className="announcement-body">{a.body}</p>
            </div>
          ))}
        </div>
      )}

      {/* Upcoming Class */}
      {upcomingClass ? (
        <div className="glass-card upcoming-card" onClick={() => navigate('/classes')}>
          <div className="upcoming-info">
            <div className="upcoming-icon">
              <FiCalendar />
            </div>
            <div className="upcoming-details">
              <h4>{upcomingClass.className || 'Class'}</h4>
              <p>
                <FiClock size={12} />
                {upcomingClass.classDate?.toDate
                  ? upcomingClass.classDate.toDate().toLocaleString('en-US', {
                      weekday: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                    })
                  : 'Upcoming'}
              </p>
            </div>
          </div>
          <FiArrowRight className="upcoming-arrow" />
        </div>
      ) : (
        <div className="glass-card no-upcoming">
          <FiCalendar style={{ fontSize: '1.2rem', marginBottom: 4, display: 'block', margin: '0 auto 6px' }} />
          No upcoming classes
        </div>
      )}

      {/* ── Check-in Calendar ── */}
      <div className="dash-cal-section">
        <div className="dash-cal-header">
          <button className="dash-cal-nav" onClick={handleCalendarPrev}>
            <FiChevronLeft size={16} />
          </button>
          <h3 className="dash-cal-title">
            {MONTH_NAMES[calendarMonth.getMonth()]} {calendarMonth.getFullYear()}
          </h3>
          <button className="dash-cal-nav" onClick={handleCalendarNext}>
            <FiChevronRight size={16} />
          </button>
        </div>

        <div className="dash-cal-grid">
          {CAL_DAY_NAMES.map(dn => (
            <div key={dn} className="dash-cal-dayname">{dn}</div>
          ))}
          {calendarGrid.map((day, idx) => {
            if (day === null) return <div key={`e-${idx}`} className="dash-cal-cell dash-cal-empty" />;
            const cellKey = `${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const isCheckedIn = checkinDates.has(cellKey);
            const isToday = cellKey === todayKey;
            return (
              <div
                key={cellKey}
                className={`dash-cal-cell${isToday ? ' dash-cal-today' : ''}${isCheckedIn ? ' dash-cal-checkin' : ''}`}
              >
                <span className="dash-cal-num">{day}</span>
              </div>
            );
          })}
        </div>

        <div className="dash-cal-legend">
          <span className="dash-cal-legend-item">
            <span className="dash-cal-legend-swatch" /> Check-in
          </span>
        </div>
      </div>

      {/* CTA Button — disabled for restricted members (#4, #5) */}
      <div className="cta-section">
        <button
          className="gradient-btn"
          onClick={() => navigate('/checkin')}
          disabled={isRestricted}
          style={isRestricted ? { opacity: 0.5, cursor: 'not-allowed' } : {}}
        >
          {isRestricted ? 'ENTRY BLOCKED' : 'TAP TO ENTER'}
          {!isRestricted && <FiArrowRight />}
        </button>
      </div>
    </div>
  );
}
