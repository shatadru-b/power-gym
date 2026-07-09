import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import app, { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { FiUsers, FiPlus, FiSearch, FiShield, FiTrash2 } from 'react-icons/fi';
import './SuperuserUsersPage.css';

/*
 * TODO (#2): Firebase Auth accounts cannot be deleted client-side.
 * Deploy a Cloud Function (e.g. onDocumentDeleted on users/{uid})
 * that calls admin.auth().deleteUser(uid) to clean up the Auth account.
 */

async function logAudit(action, detail, performedBy) {
  try {
    const { addDoc, collection, serverTimestamp: ts } = await import('firebase/firestore');
    const { db: database } = await import('../../services/firebase');
    await addDoc(collection(database, 'audit_log'), {
      action,
      detail,
      performedBy,
      timestamp: ts(),
    });
  } catch (err) {
    console.error('[Audit] Failed to log:', err);
  }
}

const ROLE_BADGE = {
  superuser: '',
  owner: 'warning',
  admin: 'success',
  member: '',
};

function SuperuserUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [gyms, setGyms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    displayName: '',
    email: '',
    password: '',
    role: 'owner',
    gymId: '',
  });
  const [saving, setSaving] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialRole = searchParams.get('role') || '';
  
  const [filterRole, setFilterRole] = useState(initialRole);
  const [filterGym, setFilterGym] = useState('');
  const [filterBranch, setFilterBranch] = useState('');
  const [branches, setBranches] = useState([]);
  
  const [error, setError] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      setUsers(usersSnap.docs.map((d) => ({ id: d.id, ...d.data() })));

      const gymsSnap = await getDocs(collection(db, 'gyms'));
      setGyms(gymsSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const [formBranches, setFormBranches] = useState([]);

  // Fetch branches for the selected gym filter
  useEffect(() => {
    if (!filterGym || filterGym === 'global') {
      setBranches([]);
      return;
    }
    const fetchBranches = async () => {
      try {
        const branchesSnap = await getDocs(collection(db, 'gyms', filterGym, 'branches'));
        setBranches(branchesSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error('Error fetching branches:', err);
        setBranches([]);
      }
    };
    fetchBranches();
  }, [filterGym]);

  // Fetch branches for the Add User form
  useEffect(() => {
    if (!formData.gymId) {
      setFormBranches([]);
      return;
    }
    const fetchFormBranches = async () => {
      try {
        const branchesSnap = await getDocs(collection(db, 'gyms', formData.gymId, 'branches'));
        setFormBranches(branchesSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error('Error fetching form branches:', err);
        setFormBranches([]);
      }
    };
    fetchFormBranches();
  }, [formData.gymId]);

  const handleGymFilterChange = (gymId) => {
    setFilterGym(gymId);
    setFilterBranch('');
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    if (!formData.email || !formData.password || !formData.displayName) {
      setError('All fields are required');
      return;
    }
    if (formData.role !== 'superuser' && !formData.gymId) {
      setError('Please select a gym');
      return;
    }

    setSaving(true);
    let secondaryApp = null;
    try {
      const emailTrimmed = formData.email.trim();
      secondaryApp = initializeApp(app.options, 'secondary_su');
      const secondaryAuth = getAuth(secondaryApp);
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        emailTrimmed,
        formData.password
      );

      await setDoc(doc(db, 'users', cred.user.uid), {
        displayName: formData.displayName.trim(),
        email: emailTrimmed,
        role: formData.role,
        gymId: formData.role === 'superuser' ? 'global' : formData.gymId,
        membershipTier: 'n/a',
        membershipStatus: 'active',
        membershipExpiry: null,
        branchId: null,
        streakDays: 0,
        joinedAt: serverTimestamp(),
        photoURL: null,
        fcmToken: null,
      });

      setShowForm(false);
      setFormData({
        displayName: '',
        email: '',
        password: '',
        role: 'owner',
        gymId: '',
      });
      await logAudit('user_created', `Created ${formData.role}: ${formData.displayName.trim()} (${formData.email.trim()})`, currentUser?.email);
      await fetchData();
    } catch (err) {
      console.error('Error creating user:', err);
      if (err.code === 'auth/email-already-in-use') {
        setError('Email already in use');
      } else {
        setError('Failed to create user');
      }
    } finally {
      if (secondaryApp) {
        try {
          await deleteApp(secondaryApp);
        } catch (delErr) {
          console.error('Error deleting secondary app:', delErr);
        }
      }
      setSaving(false);
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
      const targetUser = users.find((u) => u.id === userId);
      await logAudit('role_changed', `Changed role of ${targetUser?.displayName || userId} to ${newRole}`, currentUser?.email);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
      );
    } catch (err) {
      console.error('Error updating role:', err);
    }
  };

  // #2 — Delete with cascade: remove related checkins, bookings, orders
  const handleDeleteUser = async (userId, displayName) => {
    if (!window.confirm(`Are you sure you want to delete ${displayName}? This will remove all related data (check-ins, bookings, orders). This action cannot be undone.`)) return;

    try {
      // Delete related checkins
      const checkinsSnap = await getDocs(
        query(collection(db, 'checkins'), where('userId', '==', userId))
      );
      const checkinDeletes = checkinsSnap.docs.map((d) =>
        deleteDoc(doc(db, 'checkins', d.id))
      );

      // Delete related bookings
      const bookingsSnap = await getDocs(
        query(collection(db, 'bookings'), where('userId', '==', userId))
      );
      const bookingDeletes = bookingsSnap.docs.map((d) =>
        deleteDoc(doc(db, 'bookings', d.id))
      );

      // Delete related orders
      const ordersSnap = await getDocs(
        query(collection(db, 'orders'), where('userId', '==', userId))
      );
      const orderDeletes = ordersSnap.docs.map((d) =>
        deleteDoc(doc(db, 'orders', d.id))
      );

      await Promise.all([...checkinDeletes, ...bookingDeletes, ...orderDeletes]);
      await deleteDoc(doc(db, 'users', userId));

      await logAudit('user_deleted', `Deleted user: ${displayName} (${userId})`, currentUser?.email);
      setUsers((prev) => prev.filter((u) => u.id !== userId));
    } catch (err) {
      console.error('Error deleting user:', err);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchSearch = (u.displayName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                        (u.email || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchRole = filterRole ? u.role === filterRole : true;
    const matchGym = filterGym ? u.gymId === filterGym : true;
    const matchBranch = filterBranch ? u.branchId === filterBranch : true;
    
    return matchSearch && matchRole && matchGym && matchBranch;
  });

  return (
    <div className="page-container">
      <div className="su-header">
        <h1 className="su-title">
          <FiUsers /> All Users
        </h1>
        <button className="gradient-btn su-add-btn" onClick={() => setShowForm(!showForm)}>
          <FiPlus size={16} />
        </button>
      </div>

      {/* Create User Form */}
      {showForm && (
        <form className="glass-card su-form" onSubmit={handleCreateUser}>
          <div className="form-group">
            <label>Display Name</label>
            <input
              className="form-input"
              placeholder="Full name"
              value={formData.displayName}
              onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label>Email</label>
            <input
              className="form-input"
              type="email"
              placeholder="user@email.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input
              className="form-input"
              type="password"
              placeholder="Temporary password"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              required
              minLength={6}
            />
          </div>
          <div className="form-group">
            <label>Role</label>
            <select
              className="form-input"
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value })}
            >
              <option value="owner">Owner</option>
              <option value="admin">Admin</option>
              <option value="member">Member</option>
              <option value="superuser">Superuser</option>
            </select>
          </div>
          {formData.role !== 'superuser' && (
            <div className="form-group">
              <label>Assign to Gym</label>
              <select
                className="form-input"
                value={formData.gymId}
                onChange={(e) => setFormData({ ...formData, gymId: e.target.value, branchId: '' })}
                required
              >
                <option value="">Select a gym</option>
                {gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {formData.role !== 'superuser' && formData.gymId && (
            <div className="form-group">
              <label>Assign to Branch</label>
              <select
                className="form-input"
                value={formData.branchId || ''}
                onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
              >
                <option value="">No specific branch (All Branches)</option>
                {formBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name || b.id}
                  </option>
                ))}
              </select>
            </div>
          )}
          {error && <div className="form-error">{error}</div>}
          <button type="submit" className="gradient-btn" disabled={saving}>
            {saving ? 'Creating...' : 'Create User'}
          </button>
        </form>
      )}

      {/* Search */}
      <div className="su-search">
        <FiSearch className="search-icon" />
        <input
          type="text"
          className="form-input"
          placeholder="Search users..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ paddingLeft: '42px' }}
        />
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '12px', padding: '0 24px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <select
          className="form-input"
          value={filterRole}
          onChange={(e) => setFilterRole(e.target.value)}
          style={{ width: 'auto', flex: '1 1 150px' }}
        >
          <option value="">All Roles</option>
          <option value="owner">Owner</option>
          <option value="admin">Admin</option>
          <option value="member">Member</option>
          <option value="superuser">Superuser</option>
        </select>
        
        <select
          className="form-input"
          value={filterGym}
          onChange={(e) => handleGymFilterChange(e.target.value)}
          style={{ width: 'auto', flex: '1 1 150px' }}
        >
          <option value="">All Gyms</option>
          <option value="global">Global (Superusers)</option>
          {gyms.map((g) => (
            <option key={g.id} value={g.id}>{g.name || g.id}</option>
          ))}
        </select>
        
        {filterGym && filterGym !== 'global' && (
          <select
            className="form-input"
            value={filterBranch}
            onChange={(e) => setFilterBranch(e.target.value)}
            style={{ width: 'auto', flex: '1 1 150px' }}
          >
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name || b.id}</option>
            ))}
          </select>
        )}
      </div>

      {/* User List */}
      {loading ? (
        <div className="empty-state">Loading users...</div>
      ) : filteredUsers.length === 0 ? (
        <div className="empty-state">No users found</div>
      ) : (
        <div className="su-users-list">
          {filteredUsers.map((u, index) => (
            <div
              key={u.id}
              className="su-user-card glass-card"
              style={{ animationDelay: `${index * 0.05}s`, cursor: 'pointer' }}
              onClick={() => navigate(`/admin/members/${u.id}`)}
            >
              <div className="su-user-info">
                <div className="su-user-avatar">
                  {(u.displayName || 'U').charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="su-user-name">{u.displayName || 'Unknown'}</div>
                  <div className="su-user-email">{u.email}</div>
                  <div className="su-user-gym">{u.gymId || '—'}</div>
                </div>
              </div>
              <div className="su-user-actions">
                <span className={`pill-badge ${ROLE_BADGE[u.role] || ''}`}>
                  {u.role || 'member'}
                </span>
                {u.id !== currentUser.uid && (
                  <button
                    className="su-delete-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteUser(u.id, u.displayName);
                    }}
                    title="Delete user"
                  >
                    <FiTrash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default SuperuserUsersPage;
