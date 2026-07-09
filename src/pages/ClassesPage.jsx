import { useState, useEffect, useMemo } from 'react';
import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  doc,
  updateDoc,
  increment,
  serverTimestamp,
  Timestamp,
  runTransaction,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from '../context/AuthContext';
import { useGym } from '../context/GymContext';
import { FiClock, FiUsers, FiMapPin, FiChevronRight, FiChevronLeft } from 'react-icons/fi';
import './ClassesPage.css';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const CLASS_COLORS = [
  '#FF6B4A',
  '#FF3366',
  '#6366F1',
  '#0EA5E9',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
];

function getDateRange(date) {
  const start = new Date(date);
  const now = new Date();
  
  // If selected date is today, start from NOW to hide past classes
  if (start.toDateString() === now.toDateString()) {
    start.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), 0);
  } else {
    start.setHours(0, 0, 0, 0);
  }
  
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const CATEGORIES = ['All', 'Yoga', 'High Intensity', 'Strength', 'Cardio', 'Flexibility'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const CAL_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function ClassesPage() {
  const { user } = useAuth();
  const { gymId } = useGym();
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [classes, setClasses] = useState([]);
  const [bookings, setBookings] = useState(new Map());
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  // Calendar state
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [monthClasses, setMonthClasses] = useState([]);
  const [monthBookings, setMonthBookings] = useState([]);

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    d.setHours(0, 0, 0, 0);
    return d;
  });

  function isSameDay(a, b) {
    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  }

  useEffect(() => {
    if (!user) return;

    const fetchClasses = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const { start, end } = getDateRange(selectedDate);
        const classesRef = collection(db, 'classes');
        const q = query(
          classesRef,
          where('gymId', '==', gymId)
        );

        const classSnap = await getDocs(q);
        
        // Filter and sort client-side to avoid composite index requirements
        let classList = classSnap.docs
          .map((d) => ({
            id: d.id,
            ...d.data(),
          }))
          .filter(c => c.isActive === true);

        // Filter by date range
        classList = classList.filter(c => {
          if (!c.date) return false;
          const classTime = c.date.toDate ? c.date.toDate().getTime() : new Date(c.date).getTime();
          return classTime >= start.getTime() && classTime < end.getTime();
        });

        // Sort by date ascending
        classList.sort((a, b) => {
          const timeA = a.date.toDate ? a.date.toDate().getTime() : new Date(a.date).getTime();
          const timeB = b.date.toDate ? b.date.toDate().getTime() : new Date(b.date).getTime();
          return timeA - timeB;
        });
        setClasses(classList);

        const bookingsRef = collection(db, 'bookings');
        const bq = query(
          bookingsRef,
          where('userId', '==', user.uid),
          where('gymId', '==', gymId),
          where('status', '==', 'confirmed')
        );
        const bookingSnap = await getDocs(bq);
        const bookingMap = new Map();
        bookingSnap.docs.forEach((d) => {
          bookingMap.set(d.data().classId, { id: d.id, ...d.data() });
        });
        setBookings(bookingMap);
      } catch (err) {
        console.error('Error fetching classes:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchClasses();
  }, [selectedDate, user, gymId]);

  // Fetch all classes and bookings for the calendar month
  useEffect(() => {
    if (!user || !gymId) return;
    const fetchMonthData = async () => {
      try {
        const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
        const monthEnd = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0, 23, 59, 59, 999);

        // Fetch all active classes for this gym
        const classesRef = collection(db, 'classes');
        const cq = query(classesRef, where('gymId', '==', gymId));
        const classSnap = await getDocs(cq);
        const allClasses = classSnap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(c => {
            if (!c.isActive || !c.date) return false;
            const t = c.date.toDate ? c.date.toDate().getTime() : new Date(c.date).getTime();
            return t >= monthStart.getTime() && t <= monthEnd.getTime();
          });
        setMonthClasses(allClasses);

        // Fetch user bookings for this gym (confirmed only)
        const bq = query(
          collection(db, 'bookings'),
          where('userId', '==', user.uid),
          where('gymId', '==', gymId),
          where('status', '==', 'confirmed')
        );
        const bookingSnap = await getDocs(bq);
        const allBookings = bookingSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        setMonthBookings(allBookings);
      } catch (err) {
        console.error('Error fetching month data for calendar:', err);
      }
    };
    fetchMonthData();
  }, [calendarMonth, user, gymId, bookings]); // re-fetch when bookings change

  // Build calendar data: which dates have which status
  const calendarDots = useMemo(() => {
    const now = new Date();
    const dots = {}; // key: 'YYYY-MM-DD' -> Set of statuses

    const bookedClassIds = new Set(monthBookings.map(b => b.classId));

    monthClasses.forEach(c => {
      const classTime = c.date.toDate ? c.date.toDate() : new Date(c.date);
      const key = `${classTime.getFullYear()}-${String(classTime.getMonth() + 1).padStart(2, '0')}-${String(classTime.getDate()).padStart(2, '0')}`;
      if (!dots[key]) dots[key] = new Set();

      if (bookedClassIds.has(c.id)) {
        // This class is booked by the user
        if (classTime < now) {
          dots[key].add('taken');   // green — past booked class = attended
        } else {
          dots[key].add('booked');  // blue — future booked class
        }
      } else {
        // Not booked — available
        const spotsLeft = (c.capacity || 0) - (c.bookedSlots || 0);
        if (spotsLeft > 0 && classTime >= now) {
          dots[key].add('available'); // orange — can still book
        }
      }
    });

    return dots;
  }, [monthClasses, monthBookings]);

  // Calendar grid generation
  const calendarGrid = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    // Leading empty cells
    for (let i = 0; i < firstDay; i++) cells.push(null);
    // Day cells
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [calendarMonth]);

  const handleCalendarPrev = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };
  const handleCalendarNext = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };
  const handleCalendarDateClick = (day) => {
    if (!day) return;
    const d = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day);
    d.setHours(0, 0, 0, 0);
    setSelectedDate(d);
  };

  const handleBook = async (classItem) => {
    if (!user) return;
    // #4/#5 — Block booking for non-active members
    const memberStatus = user?.membershipStatus || 'active';
    if (memberStatus !== 'active') {
      setErrorMsg('Your membership is not active. Please renew to book classes.');
      return;
    }
    setErrorMsg(null);
    try {
      const classRef = doc(db, 'classes', classItem.id);
      const bookingRef = doc(collection(db, 'bookings'));

      await runTransaction(db, async (transaction) => {
        const classDoc = await transaction.get(classRef);
        if (!classDoc.exists()) throw new Error('Class does not exist');
        
        const data = classDoc.data();
        if ((data.bookedSlots || 0) >= (data.capacity || 0)) {
          throw new Error('Class is full');
        }

        transaction.update(classRef, { bookedSlots: increment(1) });
        transaction.set(bookingRef, {
          userId: user.uid,
          gymId,
          classId: classItem.id,
          className: classItem.name,
          classDate: classItem.date,
          status: 'confirmed',
          bookedAt: serverTimestamp(),
        });
      });

      setClasses((prev) =>
        prev.map((c) =>
          c.id === classItem.id
            ? { ...c, bookedSlots: (c.bookedSlots || 0) + 1 }
            : c
        )
      );
      setBookings((prev) => {
        const updated = new Map(prev);
        updated.set(classItem.id, { id: bookingRef.id, status: 'confirmed' });
        return updated;
      });
    } catch (err) {
      console.error('Error booking class:', err);
      setErrorMsg(err.message || 'Failed to book class');
    }
  };

  const handleCancel = async (classItem, bookingId) => {
    try {
      const bookingRef = doc(db, 'bookings', bookingId);
      await updateDoc(bookingRef, { status: 'cancelled' });

      const classRef = doc(db, 'classes', classItem.id);
      await updateDoc(classRef, { bookedSlots: increment(-1) });

      setClasses((prev) =>
        prev.map((c) =>
          c.id === classItem.id
            ? { ...c, bookedSlots: Math.max((c.bookedSlots || 1) - 1, 0) }
            : c
        )
      );
      setBookings((prev) => {
        const updated = new Map(prev);
        updated.delete(classItem.id);
        return updated;
      });
    } catch (err) {
      console.error('Error cancelling booking:', err);
    }
  };

  const filteredClasses = classes.filter(c => selectedCategory === 'All' || c.category === selectedCategory);

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const selectedKey = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`;

  return (
    <div className="page-container">
      <h1 className="classes-title">Class Schedule</h1>

      {errorMsg && (
        <div style={{ color: 'var(--accent-start)', marginBottom: '16px', textAlign: 'center' }}>
          {errorMsg}
        </div>
      )}

      {/* Date Picker Strip */}
      <div className="date-picker">
        {days.map((day, index) => (
          <button
            key={index}
            className={`date-pill ${isSameDay(day, selectedDate) ? 'active' : ''}`}
            onClick={() => setSelectedDate(day)}
          >
            <span className="day-name">{DAY_NAMES[day.getDay()]}</span>
            <span className="day-num">{day.getDate()}</span>
          </button>
        ))}
      </div>

      {/* Category Filter */}
      <div className="category-filter" style={{
        display: 'flex', overflowX: 'auto', gap: '8px', padding: '0 4px 16px 4px', margin: '0 -4px'
      }}>
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            style={{
              padding: '6px 16px',
              borderRadius: '20px',
              border: 'none',
              background: selectedCategory === cat ? 'var(--text-primary)' : 'var(--glass-bg)',
              color: selectedCategory === cat ? 'var(--bg-gradient)' : 'var(--text-secondary)',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              fontWeight: 500,
              fontSize: '0.9rem'
            }}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Class List */}
      {loading ? (
        <div className="empty-state">Loading classes...</div>
      ) : filteredClasses.length === 0 ? (
        <div className="empty-state">No classes found</div>
      ) : (
        <div className="class-list">
          {filteredClasses.map((classItem, index) => {
            const classDate = classItem.date?.toDate ? classItem.date.toDate() : null;
            const endTime = classDate
              ? new Date(classDate.getTime() + (classItem.duration || 60) * 60000)
              : null;
            const spotsLeft = (classItem.capacity || 0) - (classItem.bookedSlots || 0);
            const isFull = spotsLeft <= 0;
            const isLow = spotsLeft > 0 && spotsLeft <= 3;
            const booking = bookings.get(classItem.id);
            const isBooked = !!booking;
            const colorIndex = index % CLASS_COLORS.length;

            return (
              <div
                key={classItem.id}
                className="class-card glass-card"
                style={{ animationDelay: `${index * 0.08}s` }}
              >
                <div className="class-card-body">
                  <div className="class-icon" style={{ background: CLASS_COLORS[colorIndex] }}>
                    {classItem.name.charAt(0)}
                  </div>
                  <div className="class-info">
                    <h3 className="class-name">{classItem.name}</h3>
                    <div className="class-meta">
                      <span className="class-meta-item">
                        <FiClock size={13} />
                        {classDate ? formatTime(classDate) : '--:--'}
                        {endTime ? ` – ${formatTime(endTime)}` : ''}
                      </span>
                      <span className="class-meta-item">
                        <FiUsers size={13} />
                        {classItem.trainer || 'TBA'}
                      </span>
                      {classItem.branchId && (
                        <span className="class-meta-item">
                          <FiMapPin size={13} />
                          {classItem.branchId}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {classItem.category && (
                  <span className={`level-badge ${(classItem.category || '').toLowerCase().replace(/\s+/g, '-')}`}>
                    {classItem.category}
                  </span>
                )}

                <div className="class-card-footer">
                  <span className={`spots-left${isFull ? ' full' : isLow ? ' low' : ''}`}>
                    {isFull ? 'Class Full' : `${spotsLeft} spots left`}
                  </span>

                  {isBooked ? (
                    <div>
                      <button className="booked-btn">Booked ✓</button>
                      <span
                        className="cancel-text"
                        onClick={() => handleCancel(classItem, booking.id)}
                      >
                        Cancel
                      </span>
                    </div>
                  ) : (
                    <button
                      className="book-btn gradient-btn"
                      disabled={isFull || !['active'].includes(user?.membershipStatus || 'active')}
                      onClick={() => handleBook(classItem)}
                      title={!['active'].includes(user?.membershipStatus || 'active') ? 'Membership inactive' : ''}
                    >
                      {!['active'].includes(user?.membershipStatus || 'active')
                        ? 'Membership Inactive'
                        : <>Book Now <FiChevronRight size={14} /></>}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Monthly Calendar ── */}
      <div className="cal-section">
        <div className="cal-header">
          <button className="cal-nav-btn" onClick={handleCalendarPrev}>
            <FiChevronLeft size={18} />
          </button>
          <h2 className="cal-month-title">
            {MONTH_NAMES[calendarMonth.getMonth()]} {calendarMonth.getFullYear()}
          </h2>
          <button className="cal-nav-btn" onClick={handleCalendarNext}>
            <FiChevronRight size={18} />
          </button>
        </div>

        <div className="cal-grid">
          {CAL_DAY_NAMES.map(dn => (
            <div key={dn} className="cal-day-header">{dn}</div>
          ))}
          {calendarGrid.map((day, idx) => {
            if (day === null) return <div key={`e-${idx}`} className="cal-cell cal-empty" />;
            const cellKey = `${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const dotSet = calendarDots[cellKey];
            const isToday = cellKey === todayKey;
            const isSelected = cellKey === selectedKey;
            const statusCount = dotSet ? dotSet.size : 0;
            // For single status, apply glassmorphic circle class; for multi, use generic multi class
            let statusClass = '';
            if (statusCount === 1) {
              if (dotSet.has('booked')) statusClass = ' cal-status-booked';
              else if (dotSet.has('taken')) statusClass = ' cal-status-taken';
              else if (dotSet.has('available')) statusClass = ' cal-status-available';
            } else if (statusCount > 1) {
              statusClass = ' cal-status-multi';
            }
            return (
              <div
                key={cellKey}
                className={`cal-cell${isToday ? ' cal-today' : ''}${isSelected ? ' cal-selected' : ''}${statusClass}`}
                onClick={() => handleCalendarDateClick(day)}
              >
                <span className="cal-day-num">{day}</span>
                {statusCount > 1 && (
                  <div className="cal-dots">
                    {dotSet.has('taken') && <span className="cal-dot cal-dot-taken" />}
                    {dotSet.has('booked') && <span className="cal-dot cal-dot-booked" />}
                    {dotSet.has('available') && <span className="cal-dot cal-dot-available" />}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="cal-legend">
          <span className="cal-legend-item">
            <span className="cal-legend-swatch swatch-booked" /> Booked
          </span>
          <span className="cal-legend-item">
            <span className="cal-legend-swatch swatch-taken" /> Attended
          </span>
          <span className="cal-legend-item">
            <span className="cal-legend-swatch swatch-available" /> Available
          </span>
        </div>
      </div>
    </div>
  );
}

export default ClassesPage;
