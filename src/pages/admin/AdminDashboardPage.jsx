import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useGym } from '../../context/GymContext';
import { db } from '../../services/firebase';
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  limit,
  Timestamp,
} from 'firebase/firestore';
import {
  FiActivity,
  FiUsers,
  FiAlertTriangle,
  FiCalendar,
  FiUserPlus,
  FiBookOpen,
  FiBell,
  FiClock,
} from 'react-icons/fi';
import './AdminDashboardPage.css';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function getFirstName(name) {
  if (!name) return 'Admin';
  return name.split(' ')[0];
}

function getTodayString() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getInitials(name) {
  if (!name) return 'A';
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const { gymId } = useGym();
  const navigate = useNavigate();

  const [stats, setStats] = useState({
    todayCheckins: 0,
    activeMembers: 0,
    expiringMemberships: 0,
    todayClasses: 0,
  });
  const [recentCheckins, setRecentCheckins] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!gymId) return;

    const fetchDashboardData = async () => {
      try {
        const todayStr = getTodayString();
        const now = new Date();
        const sevenDaysFromNow = new Date();
        sevenDaysFromNow.setDate(now.getDate() + 7);

        const todayStart = new Date(now);
        todayStart.setHours(0, 0, 0, 0);
        const todayEnd = new Date(now);
        todayEnd.setHours(23, 59, 59, 999);

        const usersRef = collection(db, 'users');
        const checkinsRef = collection(db, 'checkins');
        const classesRef = collection(db, 'classes');

        const checkinsPromise = getDocs(query(checkinsRef, where('gymId', '==', gymId)));
        const usersPromise = getDocs(query(usersRef, where('gymId', '==', gymId)));
        const classesPromise = getDocs(query(classesRef, where('gymId', '==', gymId)));

        const [
          checkinsSnap,
          usersSnap,
          classesSnap,
        ] = await Promise.all([checkinsPromise, usersPromise, classesPromise]);

        const allCheckins = checkinsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const allUsers = usersSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const allClasses = classesSnap.docs.map(d => ({ id: d.id, ...d.data() }));

        const todayCheckins = allCheckins.filter(c => c.date === todayStr);
        
        const activeMembers = allUsers.filter(u => u.role === 'member' && u.membershipStatus === 'active');
        
        const expiringMemberships = allUsers.filter(u => {
          if (u.role !== 'member' || !u.membershipExpiry) return false;
          const expiryTime = u.membershipExpiry.toDate ? u.membershipExpiry.toDate().getTime() : new Date(u.membershipExpiry).getTime();
          return expiryTime >= now.getTime() && expiryTime <= sevenDaysFromNow.getTime();
        });

        const todayClasses = allClasses.filter(c => {
          if (!c.isActive || !c.date) return false;
          const classTime = c.date.toDate ? c.date.toDate().getTime() : new Date(c.date).getTime();
          return classTime >= todayStart.getTime() && classTime <= todayEnd.getTime();
        });

        const recentCheckinsSorted = [...allCheckins].sort((a, b) => {
          const timeA = a.checkInTime?.toDate ? a.checkInTime.toDate().getTime() : 0;
          const timeB = b.checkInTime?.toDate ? b.checkInTime.toDate().getTime() : 0;
          return timeB - timeA;
        }).slice(0, 5);

        setStats({
          todayCheckins: todayCheckins.length,
          activeMembers: activeMembers.length,
          expiringMemberships: expiringMemberships.length,
          todayClasses: todayClasses.length,
        });

        const userIdsToFetch = [...new Set(recentCheckinsSorted.map(c => c.userId))].filter(Boolean);
        const usersMap = {};
        if (userIdsToFetch.length > 0) {
          try {
            const checkinUsersSnap = await getDocs(
              query(collection(db, 'users'), where('__name__', 'in', userIdsToFetch))
            );
            checkinUsersSnap.forEach(u => {
              usersMap[u.id] = u.data();
            });
          } catch (e) {
            console.error('Failed to fetch user details for checkins', e);
          }
        }

        setRecentCheckins(
          recentCheckinsSorted.map((c) => ({
            ...c,
            userName: usersMap[c.userId]?.displayName || c.userId || 'Member',
          }))
        );
      } catch (err) {
        console.error('[AdminDashboard] Error fetching data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [gymId]);

  if (loading) {
    return (
      <div className="page-container">
        <div className="admin-loading">
          <div className="loader" />
          <span>Loading dashboard...</span>
        </div>
      </div>
    );
  }

  const initials = getInitials(user?.displayName);

  return (
    <div className="page-container">
      {/* Header */}
      <div className="admin-header">
        <div className="admin-greeting">
          <h2>{getGreeting()}, {getFirstName(user?.displayName)}</h2>
          <p>Here's your gym overview</p>
        </div>
        <div className="admin-avatar">{initials}</div>
      </div>

      {/* Stat Grid */}
      <div className="stat-grid">
        <div className="glass-card stat-card">
          <div className="stat-icon checkins">
            <FiActivity />
          </div>
          <div className="stat-value">{stats.todayCheckins}</div>
          <div className="stat-label">Today's Check-ins</div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-icon members">
            <FiUsers />
          </div>
          <div className="stat-value">{stats.activeMembers}</div>
          <div className="stat-label">Active Members</div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-icon expiring">
            <FiAlertTriangle />
          </div>
          <div className="stat-value">{stats.expiringMemberships}</div>
          <div className="stat-label">Expiring Soon</div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-icon classes">
            <FiCalendar />
          </div>
          <div className="stat-value">{stats.todayClasses}</div>
          <div className="stat-label">Classes Today</div>
        </div>
      </div>

      {/* Quick Actions */}
      <h3 className="section-title">Quick Actions</h3>
      <div className="quick-actions">
        <div className="action-btn" onClick={() => navigate('/admin/members/add')}>
          <div className="action-icon">
            <FiUserPlus />
          </div>
          <span className="action-label">Add Member</span>
        </div>
        <div className="action-btn" onClick={() => navigate('/admin/classes')}>
          <div className="action-icon">
            <FiBookOpen />
          </div>
          <span className="action-label">Add Class</span>
        </div>
        <div className="action-btn" onClick={() => navigate('/admin/announcements')}>
          <div className="action-icon">
            <FiBell />
          </div>
          <span className="action-label">Announce</span>
        </div>
        {/* TODO (#6): Add QR Scanner action button here when implemented */}
      </div>

      {/* Recent Check-ins */}
      <div className="recent-checkins">
        <h3 className="section-title">Recent Check-ins</h3>
        {recentCheckins.length === 0 ? (
          <div className="glass-card empty-checkins">
            <FiClock />
            <p>No check-ins yet today</p>
          </div>
        ) : (
          <div className="checkin-list">
            {recentCheckins.map((checkin) => {
              const ts = checkin.checkInTime?.toDate
                ? checkin.checkInTime.toDate()
                : null;
              return (
                <div key={checkin.id} className="glass-card checkin-item">
                  <div className="checkin-avatar">
                    {getInitials(checkin.userName)}
                  </div>
                  <div className="checkin-info">
                    <div className="checkin-name">
                      {checkin.userName || 'Member'}
                    </div>
                    <div className="checkin-time">
                      {ts
                        ? ts.toLocaleString('en-US', {
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true,
                          })
                        : checkin.date || '—'}
                    </div>
                  </div>
                  <span className="pill-badge success checkin-badge">
                    Checked In
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
