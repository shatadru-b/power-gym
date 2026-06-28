import { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { FiHome, FiUsers, FiCalendar, FiShoppingBag, FiMenu } from 'react-icons/fi';
import { collection, query, where, getCountFromServer } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useGym } from '../context/GymContext';

export default function AdminNavBar() {
  const { gymId } = useGym();
  const [checkinCount, setCheckinCount] = useState(0);

  useEffect(() => {
    if (!gymId) return;

    const fetchTodayCheckins = async () => {
      try {
        const todayStr = new Date().toISOString().split('T')[0];
        const q = query(
          collection(db, 'checkins'),
          where('gymId', '==', gymId),
          where('date', '==', todayStr)
        );
        const snapshot = await getCountFromServer(q);
        setCheckinCount(snapshot.data().count);
      } catch (err) {
        console.error('Error fetching checkin count:', err);
      }
    };

    fetchTodayCheckins();
    // Refresh periodically
    const interval = setInterval(fetchTodayCheckins, 60000);
    return () => clearInterval(interval);
  }, [gymId]);

  return (
    <nav className="bottom-nav">
      <NavLink to="/admin" end className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <div style={{ position: 'relative' }}>
          <FiHome />
          {checkinCount > 0 && (
            <span style={{
              position: 'absolute',
              top: '-6px',
              right: '-8px',
              background: 'var(--danger)',
              color: 'white',
              fontSize: '0.6rem',
              fontWeight: 'bold',
              borderRadius: '10px',
              padding: '2px 5px',
              lineHeight: 1
            }}>
              {checkinCount > 99 ? '99+' : checkinCount}
            </span>
          )}
        </div>
        <span>Dashboard</span>
      </NavLink>
      <NavLink to="/admin/members" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiUsers />
        <span>Members</span>
      </NavLink>
      <NavLink to="/admin/classes" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiCalendar />
        <span>Classes</span>
      </NavLink>
      <NavLink to="/admin/products" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiShoppingBag />
        <span>Shop</span>
      </NavLink>
      <NavLink to="/admin/more" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiMenu />
        <span>More</span>
      </NavLink>
    </nav>
  );
}
