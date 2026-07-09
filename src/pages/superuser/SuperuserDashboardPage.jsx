import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, getDocs, query, orderBy, limit, where } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { FiHome, FiGrid, FiUsers, FiUserCheck, FiTrendingUp } from 'react-icons/fi';
import './SuperuserDashboardPage.css';

function SuperuserDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ gyms: 0, users: 0, owners: 0, admins: 0, members: 0 });
  const [recentUsers, setRecentUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      setLoading(true);
      try {
        // Fetch all users
        const usersSnap = await getDocs(collection(db, 'users'));
        const allUsers = usersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

        const owners = allUsers.filter((u) => u.role === 'owner').length;
        const admins = allUsers.filter((u) => u.role === 'admin').length;
        const members = allUsers.filter((u) => u.role === 'member').length;

        // Fetch gyms
        const gymsSnap = await getDocs(collection(db, 'gyms'));

        setStats({
          gyms: gymsSnap.size,
          users: allUsers.length,
          owners,
          admins,
          members,
        });

        // Recent signups — sort client-side since joinedAt might be missing on some docs
        const sorted = allUsers
          .filter((u) => u.joinedAt)
          .sort((a, b) => {
            const ta = a.joinedAt?.toDate?.() || new Date(0);
            const tb = b.joinedAt?.toDate?.() || new Date(0);
            return tb - ta;
          })
          .slice(0, 8);
        setRecentUsers(sorted);
      } catch (err) {
        console.error('[SuperuserDashboard] Error:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchStats();
  }, []);

  const formatDate = (timestamp) => {
    if (!timestamp) return '—';
    const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const ROLE_COLORS = {
    superuser: '#a855f7',
    owner: '#f59e0b',
    admin: '#22c55e',
    member: 'var(--text-light)',
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="empty-state">Loading dashboard...</div>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* Header */}
      <div className="su-dash-header">
        <h1 className="su-dash-title">
          <FiHome /> Dashboard
        </h1>
        <span className="su-dash-greeting">
          Hey, {user?.displayName?.split(' ')[0] || 'Boss'}
        </span>
      </div>

      {/* Stat Cards */}
      <div className="su-stat-grid">
        <div 
          className="su-stat-card glass-card" 
          style={{ '--stat-accent': '#FF6B4A', cursor: 'pointer' }}
          onClick={() => navigate('/superuser/gyms')}
        >
          <div className="su-stat-icon"><FiGrid /></div>
          <div className="su-stat-value">{stats.gyms}</div>
          <div className="su-stat-label">Gyms</div>
        </div>
        <div 
          className="su-stat-card glass-card" 
          style={{ '--stat-accent': '#a855f7', cursor: 'pointer' }}
          onClick={() => navigate('/superuser/users')}
        >
          <div className="su-stat-icon"><FiUsers /></div>
          <div className="su-stat-value">{stats.users}</div>
          <div className="su-stat-label">Total Users</div>
        </div>
        <div 
          className="su-stat-card glass-card" 
          style={{ '--stat-accent': '#f59e0b', cursor: 'pointer' }}
          onClick={() => navigate('/superuser/users?role=owner')}
        >
          <div className="su-stat-icon"><FiUserCheck /></div>
          <div className="su-stat-value">{stats.owners}</div>
          <div className="su-stat-label">Owners</div>
        </div>
        <div 
          className="su-stat-card glass-card" 
          style={{ '--stat-accent': '#22c55e', cursor: 'pointer' }}
          onClick={() => navigate('/superuser/users?role=member')}
        >
          <div className="su-stat-icon"><FiTrendingUp /></div>
          <div className="su-stat-value">{stats.members}</div>
          <div className="su-stat-label">Members</div>
        </div>
      </div>

      {/* Role breakdown */}
      <div className="su-role-bar glass-card">
        <h3 className="su-section-title">Role Distribution</h3>
        <div className="su-role-track">
          {stats.owners > 0 && (
            <div
              className="su-role-segment"
              style={{
                flex: stats.owners,
                background: ROLE_COLORS.owner,
              }}
              title={`${stats.owners} owners`}
            />
          )}
          {stats.admins > 0 && (
            <div
              className="su-role-segment"
              style={{
                flex: stats.admins,
                background: ROLE_COLORS.admin,
              }}
              title={`${stats.admins} admins`}
            />
          )}
          {stats.members > 0 && (
            <div
              className="su-role-segment"
              style={{
                flex: stats.members,
                background: ROLE_COLORS.member,
              }}
              title={`${stats.members} members`}
            />
          )}
        </div>
        <div className="su-role-legend">
          <span><span className="legend-dot" style={{ background: ROLE_COLORS.owner }} /> Owners ({stats.owners})</span>
          <span><span className="legend-dot" style={{ background: ROLE_COLORS.admin }} /> Admins ({stats.admins})</span>
          <span><span className="legend-dot" style={{ background: ROLE_COLORS.member }} /> Members ({stats.members})</span>
        </div>
      </div>

      {/* Recent Signups */}
      <div className="su-recent glass-card">
        <h3 className="su-section-title">Recent Signups</h3>
        {recentUsers.length === 0 ? (
          <div className="empty-state" style={{ padding: '20px' }}>No signups yet</div>
        ) : (
          <div className="su-recent-list">
            {recentUsers.map((u, i) => (
              <div key={u.id} className="su-recent-item" style={{ animationDelay: `${i * 0.06}s` }}>
                <div className="su-recent-avatar">
                  {(u.displayName || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="su-recent-info">
                  <div className="su-recent-name">{u.displayName || 'Unknown'}</div>
                  <div className="su-recent-meta">
                    <span className="su-recent-role" style={{ color: ROLE_COLORS[u.role] || 'var(--text-light)' }}>
                      {u.role}
                    </span>
                    <span className="su-recent-date">{formatDate(u.joinedAt)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default SuperuserDashboardPage;
