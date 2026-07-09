import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import app, { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import {
  doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  collection, query, where, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import {
  FiArrowLeft, FiUsers, FiMapPin, FiCreditCard, FiPackage,
  FiBookOpen, FiSettings, FiPlus, FiEdit3, FiTrash2, FiSave,
  FiX, FiToggleLeft, FiToggleRight, FiShield, FiAlertTriangle,
  FiUserPlus, FiImage, FiChevronDown, FiActivity,
} from 'react-icons/fi';
import './SuperuserGymDetailPage.css';

// ── Audit helper ──
async function logAudit(action, detail, performedBy) {
  try {
    await addDoc(collection(db, 'audit_log'), {
      action, detail, performedBy, timestamp: serverTimestamp(),
    });
  } catch (err) { console.error('[Audit] Failed:', err); }
}

// ── Tabs ──
const TABS = [
  { id: 'overview', label: 'Overview', icon: FiActivity },
  { id: 'staff', label: 'Staff', icon: FiShield },
  { id: 'members', label: 'Members', icon: FiUsers },
  { id: 'branches', label: 'Branches', icon: FiMapPin },
  { id: 'plans', label: 'Plans', icon: FiCreditCard },
  { id: 'products', label: 'Products', icon: FiPackage },
  { id: 'classes', label: 'Classes', icon: FiBookOpen },
  { id: 'settings', label: 'Settings', icon: FiSettings },
];

function calculateExpiry(months) {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return Timestamp.fromDate(d);
}

function formatDate(timestamp) {
  if (!timestamp) return '—';
  const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function SuperuserGymDetailPage() {
  const { gymId } = useParams();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();

  const [gym, setGym] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  // Shared data
  const [users, setUsers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [plans, setPlans] = useState([]);
  const [products, setProducts] = useState([]);
  const [classes, setClasses] = useState([]);

  // ── Fetch all data ──
  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const gymSnap = await getDoc(doc(db, 'gyms', gymId));
      if (!gymSnap.exists()) { navigate('/superuser/gyms'); return; }
      setGym({ id: gymSnap.id, ...gymSnap.data() });

      const usersSnap = await getDocs(query(collection(db, 'users'), where('gymId', '==', gymId)));
      setUsers(usersSnap.docs.map(d => ({ id: d.id, ...d.data() })));

      const branchesSnap = await getDocs(collection(db, 'gyms', gymId, 'branches'));
      setBranches(branchesSnap.docs.map(d => ({ id: d.id, ...d.data() })));

      const plansSnap = await getDocs(query(collection(db, 'subscriptionPlans'), where('gymId', '==', gymId)));
      setPlans(plansSnap.docs.map(d => ({ id: d.id, ...d.data() })));

      const productsSnap = await getDocs(query(collection(db, 'products'), where('gymId', '==', gymId)));
      setProducts(productsSnap.docs.map(d => ({ id: d.id, ...d.data() })));

      const classesSnap = await getDocs(query(collection(db, 'classes'), where('gymId', '==', gymId)));
      setClasses(classesSnap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error('[GymDetail] Error:', err);
    } finally {
      setLoading(false);
    }
  }, [gymId, navigate]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  if (loading) {
    return (
      <div className="page-container">
        <div className="empty-state">Loading gym details...</div>
      </div>
    );
  }

  if (!gym) return null;

  const staff = users.filter(u => u.role === 'owner' || u.role === 'admin');
  const members = users.filter(u => u.role === 'member');

  return (
    <div className="page-container su-gym-detail">
      {/* Header */}
      <button className="su-gd-back" onClick={() => navigate('/superuser/gyms')}>
        <FiArrowLeft /> Back to Gyms
      </button>

      <div className="su-gd-header">
        <div
          className="su-gd-color-dot"
          style={{
            background: `linear-gradient(135deg, ${gym.theme?.accentStart || '#FF6B4A'}, ${gym.theme?.accentEnd || '#FF3366'})`,
          }}
        />
        <div>
          <h1 className="su-gd-name">{gym.name}</h1>
          <span className="su-gd-id">{gym.id}</span>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="su-gd-tabs">
        {TABS.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              className={`su-gd-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="su-gd-content">
        {activeTab === 'overview' && (
          <OverviewTab gym={gym} setGym={setGym} staff={staff} members={members}
            branches={branches} plans={plans} classes={classes} currentUser={currentUser} />
        )}
        {activeTab === 'staff' && (
          <StaffTab gymId={gymId} staff={staff} onRefresh={fetchAll} currentUser={currentUser} />
        )}
        {activeTab === 'members' && (
          <MembersTab gymId={gymId} members={members} branches={branches} onRefresh={fetchAll} currentUser={currentUser} />
        )}
        {activeTab === 'branches' && (
          <BranchesTab gymId={gymId} branches={branches} onRefresh={fetchAll} currentUser={currentUser} />
        )}
        {activeTab === 'plans' && (
          <PlansTab gymId={gymId} plans={plans} onRefresh={fetchAll} currentUser={currentUser} />
        )}
        {activeTab === 'products' && (
          <ProductsTab gymId={gymId} products={products} onRefresh={fetchAll} currentUser={currentUser} />
        )}
        {activeTab === 'classes' && (
          <ClassesTab gymId={gymId} classes={classes} branches={branches} onRefresh={fetchAll} currentUser={currentUser} />
        )}
        {activeTab === 'settings' && (
          <SettingsTab gym={gym} setGym={setGym} currentUser={currentUser} />
        )}
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// TAB: Overview
// ═════════════════════════════════════════════════════════════
function OverviewTab({ gym, setGym, staff, members, branches, plans, classes, currentUser }) {
  const handleStatusChange = async (newStatus) => {
    try {
      await updateDoc(doc(db, 'gyms', gym.id), { status: newStatus });
      await logAudit('gym_status_changed', `Changed ${gym.name} status to ${newStatus}`, currentUser?.email);
      setGym(prev => ({ ...prev, status: newStatus }));
    } catch (err) { console.error('Error updating status:', err); }
  };

  const statusColor = {
    active: '#22c55e', grace_period: '#f59e0b', suspended: '#ef4444', deleted: 'var(--text-light)',
  };

  return (
    <div className="su-gd-overview">
      {/* Status Card */}
      <div className="glass-card su-gd-status-card">
        <h3 className="su-gd-section-title">Gym Status</h3>
        <select
          className="form-input su-gd-status-select"
          value={gym.status || 'active'}
          onChange={(e) => handleStatusChange(e.target.value)}
          style={{ color: statusColor[gym.status || 'active'] }}
        >
          <option value="active">✅ Active</option>
          <option value="grace_period">⚠️ Grace Period</option>
          <option value="suspended">🚫 Suspended</option>
          <option value="deleted">🗑️ Deleted</option>
        </select>
      </div>

      {/* Stat Grid */}
      <div className="su-gd-stat-grid">
        <div className="su-gd-mini-stat glass-card">
          <span className="su-gd-mini-val">{staff.length}</span>
          <span className="su-gd-mini-label">Staff</span>
        </div>
        <div className="su-gd-mini-stat glass-card">
          <span className="su-gd-mini-val">{members.length}</span>
          <span className="su-gd-mini-label">Members</span>
        </div>
        <div className="su-gd-mini-stat glass-card">
          <span className="su-gd-mini-val">{branches.length}</span>
          <span className="su-gd-mini-label">Branches</span>
        </div>
        <div className="su-gd-mini-stat glass-card">
          <span className="su-gd-mini-val">{plans.length}</span>
          <span className="su-gd-mini-label">Plans</span>
        </div>
        <div className="su-gd-mini-stat glass-card">
          <span className="su-gd-mini-val">{classes.length}</span>
          <span className="su-gd-mini-label">Classes</span>
        </div>
        <div className="su-gd-mini-stat glass-card">
          <span className="su-gd-mini-val">{members.filter(m => m.membershipStatus === 'active').length}</span>
          <span className="su-gd-mini-label">Active</span>
        </div>
      </div>

      {/* Contact Info */}
      <div className="glass-card">
        <h3 className="su-gd-section-title">Contact</h3>
        <p className="su-gd-info-row">📧 {gym.contact?.email || '—'}</p>
        <p className="su-gd-info-row">📱 {gym.contact?.phone || '—'}</p>
        <p className="su-gd-info-row">📅 Created: {formatDate(gym.createdAt)}</p>
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// TAB: Staff (Owners & Admins)
// ═════════════════════════════════════════════════════════════
function StaffTab({ gymId, staff, onRefresh, currentUser }) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ displayName: '', email: '', password: '', role: 'admin' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.displayName || !form.email || !form.password) { setError('All fields required'); return; }
    setSaving(true);
    let secondaryApp = null;
    try {
      secondaryApp = initializeApp(app.options, 'su_staff_create');
      const secondaryAuth = getAuth(secondaryApp);
      const cred = await createUserWithEmailAndPassword(secondaryAuth, form.email.trim(), form.password);
      await setDoc(doc(db, 'users', cred.user.uid), {
        displayName: form.displayName.trim(),
        email: form.email.trim(),
        role: form.role,
        gymId,
        membershipTier: 'n/a',
        membershipStatus: 'active',
        membershipExpiry: null,
        branchId: null,
        streakDays: 0,
        joinedAt: serverTimestamp(),
        photoURL: null,
        fcmToken: null,
      });
      await logAudit('staff_created', `Created ${form.role} ${form.displayName.trim()} for gym ${gymId}`, currentUser?.email);
      setShowForm(false);
      setForm({ displayName: '', email: '', password: '', role: 'admin' });
      onRefresh();
    } catch (err) {
      setError(err.code === 'auth/email-already-in-use' ? 'Email already in use' : 'Failed to create user');
    } finally {
      if (secondaryApp) { try { await deleteApp(secondaryApp); } catch {} }
      setSaving(false);
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
      await logAudit('role_changed', `Changed user ${userId} role to ${newRole} in gym ${gymId}`, currentUser?.email);
      onRefresh();
    } catch (err) { console.error('Error:', err); }
  };

  const handleDelete = async (userId, name) => {
    if (!window.confirm(`Delete staff member ${name}? This cannot be undone.`)) return;
    try {
      await deleteDoc(doc(db, 'users', userId));
      await logAudit('staff_deleted', `Deleted staff ${name} (${userId}) from gym ${gymId}`, currentUser?.email);
      onRefresh();
    } catch (err) { console.error('Error:', err); }
  };

  return (
    <div>
      <div className="su-gd-tab-header">
        <h3 className="su-gd-section-title">Owners & Admins ({staff.length})</h3>
        <button className="gradient-btn su-gd-add-btn" onClick={() => setShowForm(!showForm)}>
          <FiPlus size={14} /> Add Staff
        </button>
      </div>

      {showForm && (
        <form className="glass-card su-gd-inline-form" onSubmit={handleCreate}>
          <div className="su-gd-form-grid">
            <input className="form-input" placeholder="Display Name" value={form.displayName}
              onChange={e => setForm({ ...form, displayName: e.target.value })} required />
            <input className="form-input" type="email" placeholder="Email" value={form.email}
              onChange={e => setForm({ ...form, email: e.target.value })} required />
            <input className="form-input" type="password" placeholder="Password (min 6)" value={form.password}
              onChange={e => setForm({ ...form, password: e.target.value })} required minLength={6} />
            <select className="form-input" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
              <option value="owner">Owner</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          {error && <div className="form-error">{error}</div>}
          <div className="su-gd-form-actions">
            <button type="button" className="gradient-btn-outline" onClick={() => setShowForm(false)}>Cancel</button>
            <button type="submit" className="gradient-btn" disabled={saving}>{saving ? 'Creating...' : 'Create Staff'}</button>
          </div>
        </form>
      )}

      {staff.length === 0 ? (
        <div className="empty-state">No staff members yet</div>
      ) : (
        <div className="su-gd-user-list">
          {staff.map(u => (
            <div key={u.id} className="su-gd-user-row glass-card">
              <div className="su-gd-user-avatar">{(u.displayName || 'U')[0].toUpperCase()}</div>
              <div className="su-gd-user-info">
                <div className="su-gd-user-name">{u.displayName || 'Unknown'}</div>
                <div className="su-gd-user-email">{u.email}</div>
              </div>
              <select className="form-input su-gd-role-select" value={u.role}
                onChange={e => handleRoleChange(u.id, e.target.value)}>
                <option value="owner">Owner</option>
                <option value="admin">Admin</option>
                <option value="member">Member</option>
              </select>
              <button className="su-gd-delete-btn" onClick={() => handleDelete(u.id, u.displayName)} title="Delete">
                <FiTrash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// TAB: Members
// ═════════════════════════════════════════════════════════════
function MembersTab({ gymId, members, branches, onRefresh, currentUser }) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    displayName: '', email: '', password: '', membershipTier: 'basic', branchId: '', duration: 1,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (branches.length > 0 && !form.branchId) {
      setForm(prev => ({ ...prev, branchId: branches[0].id }));
    }
  }, [branches]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.displayName || !form.email || !form.password) { setError('All fields required'); return; }
    setSaving(true);
    let secondaryApp = null;
    try {
      secondaryApp = initializeApp(app.options, 'su_member_create');
      const secondaryAuth = getAuth(secondaryApp);
      const cred = await createUserWithEmailAndPassword(secondaryAuth, form.email.trim(), form.password);
      await setDoc(doc(db, 'users', cred.user.uid), {
        displayName: form.displayName.trim(),
        email: form.email.trim(),
        role: 'member',
        gymId,
        membershipTier: form.membershipTier,
        membershipStatus: 'active',
        membershipExpiry: calculateExpiry(Number(form.duration)),
        branchId: form.branchId || null,
        streakDays: 0,
        joinedAt: serverTimestamp(),
        photoURL: null,
        fcmToken: null,
      });
      await logAudit('member_created', `Added member ${form.displayName.trim()} to gym ${gymId}`, currentUser?.email);
      setShowForm(false);
      setForm({ displayName: '', email: '', password: '', membershipTier: 'basic', branchId: branches[0]?.id || '', duration: 1 });
      onRefresh();
    } catch (err) {
      setError(err.code === 'auth/email-already-in-use' ? 'Email already in use' : 'Failed to create member');
    } finally {
      if (secondaryApp) { try { await deleteApp(secondaryApp); } catch {} }
      setSaving(false);
    }
  };

  const startEdit = (m) => {
    setEditingId(m.id);
    setEditForm({
      membershipTier: m.membershipTier || 'basic',
      membershipStatus: m.membershipStatus || 'active',
      branchId: m.branchId || '',
      role: m.role || 'member',
    });
  };

  const saveEdit = async (userId) => {
    try {
      await updateDoc(doc(db, 'users', userId), editForm);
      await logAudit('member_updated', `Updated member ${userId} in gym ${gymId}: ${JSON.stringify(editForm)}`, currentUser?.email);
      setEditingId(null);
      onRefresh();
    } catch (err) { console.error('Error:', err); }
  };

  const handleDelete = async (userId, name) => {
    if (!window.confirm(`Delete member ${name}?`)) return;
    try {
      // Also delete related checkins, bookings, orders
      const checkins = await getDocs(query(collection(db, 'checkins'), where('userId', '==', userId)));
      const bookings = await getDocs(query(collection(db, 'bookings'), where('userId', '==', userId)));
      const orders = await getDocs(query(collection(db, 'orders'), where('userId', '==', userId)));
      const deletes = [
        ...checkins.docs.map(d => deleteDoc(doc(db, 'checkins', d.id))),
        ...bookings.docs.map(d => deleteDoc(doc(db, 'bookings', d.id))),
        ...orders.docs.map(d => deleteDoc(doc(db, 'orders', d.id))),
      ];
      await Promise.all(deletes);
      await deleteDoc(doc(db, 'users', userId));
      await logAudit('member_deleted', `Deleted member ${name} (${userId}) from gym ${gymId}`, currentUser?.email);
      onRefresh();
    } catch (err) { console.error('Error:', err); }
  };

  const filteredMembers = members.filter(m =>
    (m.displayName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (m.email || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const statusColors = {
    active: '#22c55e', paused: '#f59e0b', frozen: '#3b82f6',
    banned: '#ef4444', suspended: '#ef4444', expired: 'var(--text-light)',
  };

  return (
    <div>
      <div className="su-gd-tab-header">
        <h3 className="su-gd-section-title">Members ({members.length})</h3>
        <button className="gradient-btn su-gd-add-btn" onClick={() => setShowForm(!showForm)}>
          <FiUserPlus size={14} /> Add Member
        </button>
      </div>

      {showForm && (
        <form className="glass-card su-gd-inline-form" onSubmit={handleCreate}>
          <div className="su-gd-form-grid">
            <input className="form-input" placeholder="Display Name" value={form.displayName}
              onChange={e => setForm({ ...form, displayName: e.target.value })} required />
            <input className="form-input" type="email" placeholder="Email" value={form.email}
              onChange={e => setForm({ ...form, email: e.target.value })} required />
            <input className="form-input" type="password" placeholder="Password (min 6)" value={form.password}
              onChange={e => setForm({ ...form, password: e.target.value })} required minLength={6} />
            <select className="form-input" value={form.membershipTier}
              onChange={e => setForm({ ...form, membershipTier: e.target.value })}>
              <option value="basic">Basic</option>
              <option value="premium">Premium</option>
            </select>
            <select className="form-input" value={form.branchId}
              onChange={e => setForm({ ...form, branchId: e.target.value })}>
              {branches.length === 0 && <option value="">No branches</option>}
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select className="form-input" value={form.duration}
              onChange={e => setForm({ ...form, duration: e.target.value })}>
              <option value={1}>1 Month</option>
              <option value={3}>3 Months</option>
              <option value={6}>6 Months</option>
              <option value={12}>1 Year</option>
            </select>
          </div>
          {error && <div className="form-error">{error}</div>}
          <div className="su-gd-form-actions">
            <button type="button" className="gradient-btn-outline" onClick={() => setShowForm(false)}>Cancel</button>
            <button type="submit" className="gradient-btn" disabled={saving}>{saving ? 'Creating...' : 'Add Member'}</button>
          </div>
        </form>
      )}

      {members.length > 3 && (
        <div className="su-gd-search-bar">
          <input className="form-input" placeholder="Search members..."
            value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
        </div>
      )}

      {filteredMembers.length === 0 ? (
        <div className="empty-state">No members yet</div>
      ) : (
        <div className="su-gd-user-list">
          {filteredMembers.map(m => (
            <div key={m.id} className="su-gd-user-row glass-card">
              <div className="su-gd-user-avatar">{(m.displayName || 'U')[0].toUpperCase()}</div>
              <div className="su-gd-user-info">
                <div className="su-gd-user-name">{m.displayName || 'Unknown'}</div>
                <div className="su-gd-user-email">{m.email}</div>
                {editingId !== m.id && (
                  <div className="su-gd-user-meta">
                    <span className="su-gd-badge" style={{ color: statusColors[m.membershipStatus] || 'var(--text-light)' }}>
                      {m.membershipStatus || 'active'}
                    </span>
                    <span className="su-gd-badge-muted">{m.membershipTier || 'basic'}</span>
                    {m.membershipExpiry && (
                      <span className="su-gd-badge-muted">Exp: {formatDate(m.membershipExpiry)}</span>
                    )}
                  </div>
                )}
              </div>

              {editingId === m.id ? (
                <div className="su-gd-edit-inline">
                  <select className="form-input" value={editForm.membershipStatus}
                    onChange={e => setEditForm({ ...editForm, membershipStatus: e.target.value })}>
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="frozen">Frozen</option>
                    <option value="banned">Banned</option>
                    <option value="suspended">Suspended</option>
                    <option value="expired">Expired</option>
                  </select>
                  <select className="form-input" value={editForm.membershipTier}
                    onChange={e => setEditForm({ ...editForm, membershipTier: e.target.value })}>
                    <option value="basic">Basic</option>
                    <option value="premium">Premium</option>
                  </select>
                  <select className="form-input" value={editForm.branchId}
                    onChange={e => setEditForm({ ...editForm, branchId: e.target.value })}>
                    <option value="">No branch</option>
                    {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                  <select className="form-input" value={editForm.role}
                    onChange={e => setEditForm({ ...editForm, role: e.target.value })}>
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                    <option value="owner">Owner</option>
                  </select>
                  <div className="su-gd-edit-actions">
                    <button className="gradient-btn" onClick={() => saveEdit(m.id)}><FiSave size={14} /> Save</button>
                    <button className="gradient-btn-outline" onClick={() => setEditingId(null)}><FiX size={14} /></button>
                  </div>
                </div>
              ) : (
                <div className="su-gd-row-actions">
                  <button className="su-gd-icon-btn" onClick={() => startEdit(m)} title="Edit"><FiEdit3 size={14} /></button>
                  <button className="su-gd-delete-btn" onClick={() => handleDelete(m.id, m.displayName)} title="Delete"><FiTrash2 size={14} /></button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// TAB: Branches
// ═════════════════════════════════════════════════════════════
function BranchesTab({ gymId, branches, onRefresh, currentUser }) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', address: '', maxCapacity: 100 });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const data = { name: form.name.trim(), address: form.address.trim(), maxCapacity: Number(form.maxCapacity), gymId };
      if (editingId) {
        await updateDoc(doc(db, 'gyms', gymId, 'branches', editingId), data);
        await logAudit('branch_updated', `Updated branch ${form.name.trim()} in gym ${gymId}`, currentUser?.email);
      } else {
        const branchId = form.name.trim().toLowerCase().replace(/\s+/g, '_');
        await setDoc(doc(db, 'gyms', gymId, 'branches', branchId), { ...data, currentOccupancy: 0 });
        await logAudit('branch_created', `Created branch ${form.name.trim()} in gym ${gymId}`, currentUser?.email);
      }
      setShowForm(false);
      setEditingId(null);
      setForm({ name: '', address: '', maxCapacity: 100 });
      onRefresh();
    } catch (err) { console.error('Error:', err); }
    finally { setSaving(false); }
  };

  const handleDelete = async (branchId, name) => {
    if (!window.confirm(`Delete branch ${name}?`)) return;
    try {
      await deleteDoc(doc(db, 'gyms', gymId, 'branches', branchId));
      await logAudit('branch_deleted', `Deleted branch ${name} from gym ${gymId}`, currentUser?.email);
      onRefresh();
    } catch (err) { console.error('Error:', err); }
  };

  const startEdit = (b) => {
    setEditingId(b.id);
    setForm({ name: b.name, address: b.address || '', maxCapacity: b.maxCapacity || 100 });
    setShowForm(true);
  };

  return (
    <div>
      <div className="su-gd-tab-header">
        <h3 className="su-gd-section-title">Branches ({branches.length})</h3>
        <button className="gradient-btn su-gd-add-btn" onClick={() => { setShowForm(!showForm); setEditingId(null); setForm({ name: '', address: '', maxCapacity: 100 }); }}>
          <FiPlus size={14} /> Add Branch
        </button>
      </div>

      {showForm && (
        <form className="glass-card su-gd-inline-form" onSubmit={handleSubmit}>
          <div className="su-gd-form-grid">
            <input className="form-input" placeholder="Branch Name" value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })} required />
            <input className="form-input" placeholder="Address" value={form.address}
              onChange={e => setForm({ ...form, address: e.target.value })} />
            <input className="form-input" type="number" placeholder="Max Capacity" value={form.maxCapacity}
              onChange={e => setForm({ ...form, maxCapacity: e.target.value })} min={1} />
          </div>
          <div className="su-gd-form-actions">
            <button type="button" className="gradient-btn-outline" onClick={() => { setShowForm(false); setEditingId(null); }}>Cancel</button>
            <button type="submit" className="gradient-btn" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Update' : 'Create'}</button>
          </div>
        </form>
      )}

      {branches.length === 0 ? (
        <div className="empty-state">No branches yet</div>
      ) : (
        <div className="su-gd-card-list">
          {branches.map(b => (
            <div key={b.id} className="su-gd-item-card glass-card">
              <div className="su-gd-item-main">
                <FiMapPin size={16} className="su-gd-item-icon" />
                <div>
                  <div className="su-gd-item-title">{b.name}</div>
                  <div className="su-gd-item-sub">{b.address || 'No address'} • Cap: {b.maxCapacity || '—'}</div>
                </div>
              </div>
              <div className="su-gd-row-actions">
                <button className="su-gd-icon-btn" onClick={() => startEdit(b)}><FiEdit3 size={14} /></button>
                <button className="su-gd-delete-btn" onClick={() => handleDelete(b.id, b.name)}><FiTrash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// TAB: Plans
// ═════════════════════════════════════════════════════════════
function PlansTab({ gymId, plans, onRefresh, currentUser }) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', price: '', duration: 'monthly', features: '', isActive: true });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const data = {
        name: form.name.trim(),
        price: Number(form.price),
        duration: form.duration,
        features: form.features.split(',').map(f => f.trim()).filter(Boolean),
        isActive: form.isActive,
        gymId,
      };
      if (editingId) {
        await updateDoc(doc(db, 'subscriptionPlans', editingId), data);
        await logAudit('plan_updated', `Updated plan ${form.name.trim()} in gym ${gymId}`, currentUser?.email);
      } else {
        data.createdAt = serverTimestamp();
        await addDoc(collection(db, 'subscriptionPlans'), data);
        await logAudit('plan_created', `Created plan ${form.name.trim()} in gym ${gymId}`, currentUser?.email);
      }
      setShowForm(false);
      setEditingId(null);
      setForm({ name: '', price: '', duration: 'monthly', features: '', isActive: true });
      onRefresh();
    } catch (err) { console.error('Error:', err); }
    finally { setSaving(false); }
  };

  const toggleActive = async (planId, current) => {
    try {
      await updateDoc(doc(db, 'subscriptionPlans', planId), { isActive: !current });
      onRefresh();
    } catch (err) { console.error('Error:', err); }
  };

  const startEdit = (p) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      price: p.price || '',
      duration: p.duration || 'monthly',
      features: (p.features || []).join(', '),
      isActive: p.isActive !== false,
    });
    setShowForm(true);
  };

  return (
    <div>
      <div className="su-gd-tab-header">
        <h3 className="su-gd-section-title">Subscription Plans ({plans.length})</h3>
        <button className="gradient-btn su-gd-add-btn" onClick={() => { setShowForm(!showForm); setEditingId(null); setForm({ name: '', price: '', duration: 'monthly', features: '', isActive: true }); }}>
          <FiPlus size={14} /> Add Plan
        </button>
      </div>

      {showForm && (
        <form className="glass-card su-gd-inline-form" onSubmit={handleSubmit}>
          <div className="su-gd-form-grid">
            <input className="form-input" placeholder="Plan Name" value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })} required />
            <input className="form-input" type="number" placeholder="Price" value={form.price}
              onChange={e => setForm({ ...form, price: e.target.value })} min={0} />
            <select className="form-input" value={form.duration} onChange={e => setForm({ ...form, duration: e.target.value })}>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </select>
            <input className="form-input" placeholder="Features (comma-separated)" value={form.features}
              onChange={e => setForm({ ...form, features: e.target.value })} />
          </div>
          <div className="su-gd-form-actions">
            <button type="button" className="gradient-btn-outline" onClick={() => { setShowForm(false); setEditingId(null); }}>Cancel</button>
            <button type="submit" className="gradient-btn" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Update' : 'Create'}</button>
          </div>
        </form>
      )}

      {plans.length === 0 ? (
        <div className="empty-state">No plans yet</div>
      ) : (
        <div className="su-gd-card-list">
          {plans.map(p => (
            <div key={p.id} className="su-gd-item-card glass-card">
              <div className="su-gd-item-main">
                <FiCreditCard size={16} className="su-gd-item-icon" />
                <div>
                  <div className="su-gd-item-title">{p.name}</div>
                  <div className="su-gd-item-sub">
                    ${p.price || 0}/{p.duration || 'monthly'}
                    {p.features?.length > 0 && ` • ${p.features.join(', ')}`}
                  </div>
                </div>
              </div>
              <div className="su-gd-row-actions">
                <button className="su-gd-icon-btn" onClick={() => toggleActive(p.id, p.isActive !== false)} title="Toggle active">
                  {p.isActive !== false ? <FiToggleRight size={18} className="toggle-on" /> : <FiToggleLeft size={18} className="toggle-off" />}
                </button>
                <button className="su-gd-icon-btn" onClick={() => startEdit(p)}><FiEdit3 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// TAB: Products
// ═════════════════════════════════════════════════════════════
function ProductsTab({ gymId, products, onRefresh, currentUser }) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', price: '', category: 'supplement', description: '' });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const data = {
        name: form.name.trim(),
        price: Number(form.price),
        category: form.category,
        description: form.description.trim(),
        gymId,
      };
      if (editingId) {
        await updateDoc(doc(db, 'products', editingId), data);
        await logAudit('product_updated', `Updated product ${form.name.trim()} in gym ${gymId}`, currentUser?.email);
      } else {
        data.createdAt = serverTimestamp();
        await addDoc(collection(db, 'products'), data);
        await logAudit('product_created', `Created product ${form.name.trim()} in gym ${gymId}`, currentUser?.email);
      }
      setShowForm(false); setEditingId(null);
      setForm({ name: '', price: '', category: 'supplement', description: '' });
      onRefresh();
    } catch (err) { console.error('Error:', err); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete product ${name}?`)) return;
    try {
      await deleteDoc(doc(db, 'products', id));
      await logAudit('product_deleted', `Deleted product ${name} from gym ${gymId}`, currentUser?.email);
      onRefresh();
    } catch (err) { console.error('Error:', err); }
  };

  const startEdit = (p) => {
    setEditingId(p.id);
    setForm({ name: p.name, price: p.price || '', category: p.category || 'supplement', description: p.description || '' });
    setShowForm(true);
  };

  return (
    <div>
      <div className="su-gd-tab-header">
        <h3 className="su-gd-section-title">Products ({products.length})</h3>
        <button className="gradient-btn su-gd-add-btn" onClick={() => { setShowForm(!showForm); setEditingId(null); setForm({ name: '', price: '', category: 'supplement', description: '' }); }}>
          <FiPlus size={14} /> Add Product
        </button>
      </div>

      {showForm && (
        <form className="glass-card su-gd-inline-form" onSubmit={handleSubmit}>
          <div className="su-gd-form-grid">
            <input className="form-input" placeholder="Product Name" value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })} required />
            <input className="form-input" type="number" placeholder="Price" value={form.price}
              onChange={e => setForm({ ...form, price: e.target.value })} min={0} />
            <select className="form-input" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
              <option value="supplement">Supplement</option>
              <option value="apparel">Apparel</option>
              <option value="equipment">Equipment</option>
              <option value="accessory">Accessory</option>
              <option value="other">Other</option>
            </select>
            <input className="form-input" placeholder="Description" value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="su-gd-form-actions">
            <button type="button" className="gradient-btn-outline" onClick={() => { setShowForm(false); setEditingId(null); }}>Cancel</button>
            <button type="submit" className="gradient-btn" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Update' : 'Create'}</button>
          </div>
        </form>
      )}

      {products.length === 0 ? (
        <div className="empty-state">No products yet</div>
      ) : (
        <div className="su-gd-card-list">
          {products.map(p => (
            <div key={p.id} className="su-gd-item-card glass-card">
              <div className="su-gd-item-main">
                <FiPackage size={16} className="su-gd-item-icon" />
                <div>
                  <div className="su-gd-item-title">{p.name}</div>
                  <div className="su-gd-item-sub">${p.price || 0} • {p.category || 'other'}</div>
                </div>
              </div>
              <div className="su-gd-row-actions">
                <button className="su-gd-icon-btn" onClick={() => startEdit(p)}><FiEdit3 size={14} /></button>
                <button className="su-gd-delete-btn" onClick={() => handleDelete(p.id, p.name)}><FiTrash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// TAB: Classes
// ═════════════════════════════════════════════════════════════
function ClassesTab({ gymId, classes, branches, onRefresh, currentUser }) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', trainer: '', branchId: '', date: '', time: '', duration: 60, capacity: 20, category: 'General' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (branches && branches.length > 0 && !form.branchId && !editingId) {
      setForm(prev => ({ ...prev, branchId: branches[0].id }));
    }
  }, [branches, editingId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.date || !form.time) return;
    setSaving(true);
    try {
      const dateTime = new Date(`${form.date}T${form.time}:00`);
      const data = {
        name: form.name.trim(),
        trainer: form.trainer.trim(),
        branchId: form.branchId,
        date: Timestamp.fromDate(dateTime),
        duration: Number(form.duration),
        capacity: Number(form.capacity),
        category: form.category,
        gymId,
        isActive: true,
      };
      if (editingId) {
        await updateDoc(doc(db, 'classes', editingId), data);
        await logAudit('class_updated', `Updated class ${form.name.trim()} in gym ${gymId}`, currentUser?.email);
      } else {
        data.createdAt = serverTimestamp();
        data.bookedSlots = 0;
        await addDoc(collection(db, 'classes'), data);
        await logAudit('class_created', `Created class ${form.name.trim()} in gym ${gymId}`, currentUser?.email);
      }
      setShowForm(false); setEditingId(null);
      setForm({ name: '', trainer: '', branchId: '', date: '', time: '', duration: 60, capacity: 20, category: 'General' });
      onRefresh();
    } catch (err) { console.error('Error:', err); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete class ${name}?`)) return;
    try {
      await deleteDoc(doc(db, 'classes', id));
      await logAudit('class_deleted', `Deleted class ${name} from gym ${gymId}`, currentUser?.email);
      onRefresh();
    } catch (err) { console.error('Error:', err); }
  };

  const startEdit = (c) => {
    const dateObj = c.date?.toDate ? c.date.toDate() : null;
    setEditingId(c.id);
    setForm({
      name: c.name,
      trainer: c.trainer || '',
      branchId: c.branchId || '',
      date: dateObj ? dateObj.toISOString().split('T')[0] : '',
      time: dateObj ? `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}` : '',
      duration: c.duration || 60,
      capacity: c.capacity || 20,
      category: c.category || 'General'
    });
    setShowForm(true);
  };

  return (
    <div>
      <div className="su-gd-tab-header">
        <h3 className="su-gd-section-title">Classes ({classes.length})</h3>
        <button className="gradient-btn su-gd-add-btn" onClick={() => { setShowForm(!showForm); setEditingId(null); setForm({ name: '', trainer: '', branchId: '', date: '', time: '', duration: 60, capacity: 20, category: 'General' }); }}>
          <FiPlus size={14} /> Add Class
        </button>
      </div>

      {showForm && (
        <form className="glass-card su-gd-inline-form" onSubmit={handleSubmit}>
          <div className="su-gd-form-grid">
            <input className="form-input" placeholder="Class Name" value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })} required />
            <input className="form-input" placeholder="Trainer" value={form.trainer}
              onChange={e => setForm({ ...form, trainer: e.target.value })} />
            <select className="form-input" value={form.branchId} onChange={e => setForm({ ...form, branchId: e.target.value })}>
              <option value="">All branches</option>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <input className="form-input" type="date" value={form.date}
              onChange={e => setForm({ ...form, date: e.target.value })} required />
            <input className="form-input" type="time" value={form.time}
              onChange={e => setForm({ ...form, time: e.target.value })} required />
            <input className="form-input" type="number" placeholder="Duration (min)" value={form.duration}
              onChange={e => setForm({ ...form, duration: e.target.value })} min={15} />
            <input className="form-input" type="number" placeholder="Capacity" value={form.capacity}
              onChange={e => setForm({ ...form, capacity: e.target.value })} min={1} />
            <select className="form-input" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
              <option value="General">General</option>
              <option value="High Intensity">High Intensity</option>
              <option value="Yoga">Yoga</option>
              <option value="Cardio">Cardio</option>
              <option value="Strength">Strength</option>
              <option value="CrossFit">CrossFit</option>
            </select>
          </div>
          <div className="su-gd-form-actions">
            <button type="button" className="gradient-btn-outline" onClick={() => { setShowForm(false); setEditingId(null); }}>Cancel</button>
            <button type="submit" className="gradient-btn" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Update' : 'Create'}</button>
          </div>
        </form>
      )}

      {classes.length === 0 ? (
        <div className="empty-state">No classes yet</div>
      ) : (
        <div className="su-gd-card-list">
          {classes.map(c => (
            <div key={c.id} className="su-gd-item-card glass-card">
              <div className="su-gd-item-main">
                <FiBookOpen size={16} className="su-gd-item-icon" />
                <div>
                  <div className="su-gd-item-title">{c.name}</div>
                  <div className="su-gd-item-sub">
                    {c.trainer || 'No trainer'} • {c.duration || 60}min • Cap: {c.capacity || '—'} • {c.category || 'General'}
                  </div>
                </div>
              </div>
              <div className="su-gd-row-actions">
                <button className="su-gd-icon-btn" onClick={() => startEdit(c)}><FiEdit3 size={14} /></button>
                <button className="su-gd-delete-btn" onClick={() => handleDelete(c.id, c.name)}><FiTrash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════
// TAB: Settings
// ═════════════════════════════════════════════════════════════
function SettingsTab({ gym, setGym, currentUser }) {
  const [form, setForm] = useState({
    name: gym.name || '',
    email: gym.contact?.email || '',
    phone: gym.contact?.phone || '',
    accentStart: gym.theme?.accentStart || '#FF6B4A',
    accentEnd: gym.theme?.accentEnd || '#FF3366',
  });
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');

  const handleFeatureToggle = async (feature, current) => {
    try {
      await updateDoc(doc(db, 'gyms', gym.id), { [`features.${feature}`]: !current });
      setGym(prev => ({ ...prev, features: { ...prev.features, [feature]: !current } }));
      await logAudit('feature_toggled', `Toggled ${feature} to ${!current} for gym ${gym.id}`, currentUser?.email);
    } catch (err) { console.error('Error:', err); }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccess('');
    try {
      await updateDoc(doc(db, 'gyms', gym.id), {
        name: form.name.trim(),
        contact: { email: form.email.trim(), phone: form.phone.trim() },
        theme: { ...gym.theme, accentStart: form.accentStart, accentEnd: form.accentEnd },
      });
      setGym(prev => ({
        ...prev,
        name: form.name.trim(),
        contact: { email: form.email.trim(), phone: form.phone.trim() },
        theme: { ...prev.theme, accentStart: form.accentStart, accentEnd: form.accentEnd },
      }));
      await logAudit('gym_settings_updated', `Updated settings for gym ${gym.id}`, currentUser?.email);
      setSuccess('Settings saved!');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) { console.error('Error:', err); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <h3 className="su-gd-section-title">Gym Settings</h3>

      {/* Feature Toggles */}
      <div className="glass-card su-gd-settings-section">
        <h4 className="su-gd-subsection-title">Feature Flags</h4>
        <div className="su-gd-feature-toggles">
          <div className="su-gd-feature-row" onClick={() => handleFeatureToggle('paymentsEnabled', gym.features?.paymentsEnabled)}>
            {gym.features?.paymentsEnabled ? <FiToggleRight size={22} className="toggle-on" /> : <FiToggleLeft size={22} className="toggle-off" />}
            <span>Payments Enabled</span>
          </div>
          <div className="su-gd-feature-row" onClick={() => handleFeatureToggle('pushNotifications', gym.features?.pushNotifications)}>
            {gym.features?.pushNotifications ? <FiToggleRight size={22} className="toggle-on" /> : <FiToggleLeft size={22} className="toggle-off" />}
            <span>Push Notifications</span>
          </div>
        </div>
      </div>

      {/* Edit Form */}
      <form className="glass-card su-gd-settings-section" onSubmit={handleSave}>
        <h4 className="su-gd-subsection-title">General Information</h4>
        <div className="su-gd-form-grid">
          <div className="form-group">
            <label>Gym Name</label>
            <input className="form-input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Contact Email</label>
            <input className="form-input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Contact Phone</label>
            <input className="form-input" type="tel" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
          </div>
        </div>
        <h4 className="su-gd-subsection-title" style={{ marginTop: '16px' }}>Theme Colors</h4>
        <div className="color-row" style={{ marginBottom: '16px' }}>
          <div className="form-group color-group">
            <label>Accent Start</label>
            <input type="color" className="color-picker" value={form.accentStart} onChange={e => setForm({ ...form, accentStart: e.target.value })} />
          </div>
          <div className="form-group color-group">
            <label>Accent End</label>
            <input type="color" className="color-picker" value={form.accentEnd} onChange={e => setForm({ ...form, accentEnd: e.target.value })} />
          </div>
        </div>
        <div
          className="su-gd-color-preview"
          style={{ background: `linear-gradient(135deg, ${form.accentStart}, ${form.accentEnd})` }}
        />
        {success && <div className="form-success">{success}</div>}
        <button type="submit" className="gradient-btn" disabled={saving} style={{ marginTop: '12px', width: '100%' }}>
          <FiSave size={14} /> {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
}
