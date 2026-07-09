import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  collection,
  getDocs,
  doc,
  deleteDoc,
  serverTimestamp,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { FiGrid, FiPlus, FiTrash2, FiUsers, FiChevronRight, FiAlertTriangle, FiSearch } from 'react-icons/fi';
import './GymsPage.css';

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

function GymsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [gyms, setGyms] = useState([]);
  const [gymStats, setGymStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [formData, setFormData] = useState({
    gymId: '',
    name: '',
    email: '',
    phone: '',
    accentStart: '#FF6B4A',
    accentEnd: '#FF3366',
  });
  const [saving, setSaving] = useState(false);

  const fetchGyms = async () => {
    setLoading(true);
    try {
      const snapshot = await getDocs(collection(db, 'gyms'));
      const gymList = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setGyms(gymList);

      // Fetch user counts per gym
      const usersSnap = await getDocs(collection(db, 'users'));
      const stats = {};
      usersSnap.docs.forEach((d) => {
        const data = d.data();
        if (data.gymId && data.gymId !== 'global') {
          if (!stats[data.gymId]) stats[data.gymId] = { members: 0, staff: 0, total: 0 };
          stats[data.gymId].total++;
          if (data.role === 'member') {
            stats[data.gymId].members++;
          } else {
            stats[data.gymId].staff++;
          }
        }
      });
      setGymStats(stats);
    } catch (err) {
      console.error('Error fetching gyms:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGyms();
  }, []);

  const handleCreateGym = async (e) => {
    e.preventDefault();
    if (!formData.gymId.trim() || !formData.name.trim()) return;
    setSaving(true);
    try {
      const gymRef = doc(db, 'gyms', formData.gymId.trim().toLowerCase().replace(/\s+/g, '_'));
      const { setDoc } = await import('firebase/firestore');
      await setDoc(gymRef, {
        gymId: gymRef.id,
        name: formData.name.trim(),
        logo: null,
        status: 'active',
        theme: {
          accentStart: formData.accentStart,
          accentEnd: formData.accentEnd,
          bgGradient:
            'linear-gradient(135deg, #e0e5f1 0%, #d0daf0 25%, #e0d0e8 65%, #f0dff0 100%)',
        },
        features: {
          paymentsEnabled: false,
          pushNotifications: false,
        },
        contact: {
          email: formData.email.trim(),
          phone: formData.phone.trim(),
        },
        createdAt: serverTimestamp(),
      });

      setShowForm(false);
      setFormData({
        gymId: '',
        name: '',
        email: '',
        phone: '',
        accentStart: '#FF6B4A',
        accentEnd: '#FF3366',
      });
      await logAudit('gym_created', `Created gym: ${formData.name.trim()} (${gymRef.id})`, user?.email);
      await fetchGyms();
    } catch (err) {
      console.error('Error creating gym:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGym = async (e, gymId, gymName) => {
    e.stopPropagation();
    if (!window.confirm(`Are you sure you want to delete ${gymName}? All gym data including branches will become orphaned. This action cannot be undone.`)) return;
    try {
      await deleteDoc(doc(db, 'gyms', gymId));
      await logAudit('gym_deleted', `Deleted gym: ${gymName} (${gymId})`, user?.email);
      setGyms((prev) => prev.filter((g) => g.id !== gymId));
    } catch (err) {
      console.error('Error deleting gym:', err);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'active': return '#22c55e';
      case 'grace_period': return '#f59e0b';
      case 'suspended': return '#ef4444';
      case 'deleted': return 'var(--text-light)';
      default: return '#22c55e';
    }
  };

  const getStatusLabel = (status) => {
    switch (status) {
      case 'active': return 'Active';
      case 'grace_period': return 'Grace Period';
      case 'suspended': return 'Suspended';
      case 'deleted': return 'Deleted';
      default: return 'Active';
    }
  };

  const filteredGyms = gyms.filter((g) => {
    const term = searchTerm.toLowerCase();
    return (g.name || '').toLowerCase().includes(term) || (g.id || '').toLowerCase().includes(term);
  });

  return (
    <div className="page-container">
      <div className="su-header">
        <h1 className="su-title">
          <FiGrid /> Gym Tenants
        </h1>
        <button className="gradient-btn su-add-btn" onClick={() => setShowForm(!showForm)}>
          <FiPlus size={16} />
        </button>
      </div>

      {/* Create Gym Form */}
      {showForm && (
        <form className="glass-card su-form" onSubmit={handleCreateGym}>
          <div className="form-group">
            <label>Gym ID (unique slug)</label>
            <input
              className="form-input"
              placeholder="e.g. alpha_fitness"
              value={formData.gymId}
              onChange={(e) => setFormData({ ...formData, gymId: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label>Gym Name</label>
            <input
              className="form-input"
              placeholder="e.g. Alpha Fitness Hub"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label>Contact Email</label>
            <input
              className="form-input"
              type="email"
              placeholder="contact@gym.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label>Phone</label>
            <input
              className="form-input"
              placeholder="+1234567890"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            />
          </div>
          <div className="color-row">
            <div className="form-group color-group">
              <label>Accent Start</label>
              <input
                type="color"
                value={formData.accentStart}
                onChange={(e) => setFormData({ ...formData, accentStart: e.target.value })}
                className="color-picker"
              />
            </div>
            <div className="form-group color-group">
              <label>Accent End</label>
              <input
                type="color"
                value={formData.accentEnd}
                onChange={(e) => setFormData({ ...formData, accentEnd: e.target.value })}
                className="color-picker"
              />
            </div>
          </div>
          <button type="submit" className="gradient-btn" disabled={saving}>
            {saving ? 'Creating...' : 'Create Gym'}
          </button>
        </form>
      )}

      {/* Search */}
      {!loading && gyms.length > 0 && (
        <div className="su-gym-search">
          <FiSearch className="search-icon" />
          <input
            type="text"
            className="form-input"
            placeholder="Search gyms..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ paddingLeft: '42px' }}
          />
        </div>
      )}

      {/* Gym List */}
      {loading ? (
        <div className="empty-state">Loading gyms...</div>
      ) : filteredGyms.length === 0 ? (
        <div className="empty-state">{searchTerm ? 'No gyms match your search' : 'No gyms created yet'}</div>
      ) : (
        <div className="gyms-list">
          {filteredGyms.map((g, index) => (
            <div
              key={g.id}
              className="gym-card glass-card gym-card-clickable"
              style={{ animationDelay: `${index * 0.08}s` }}
              onClick={() => navigate(`/superuser/gyms/${g.id}`)}
            >
              <div className="gym-card-header">
                <div className="gym-header-left">
                  <div
                    className="gym-color-dot"
                    style={{
                      background: `linear-gradient(135deg, ${g.theme?.accentStart || '#FF6B4A'}, ${g.theme?.accentEnd || '#FF3366'})`,
                    }}
                  />
                  <div className="gym-card-info">
                    <h3 className="gym-name">{g.name}</h3>
                    <span className="gym-id">{g.id}</span>
                  </div>
                </div>
                <div className="gym-card-right">
                  <button
                    className="gym-delete-btn"
                    onClick={(e) => handleDeleteGym(e, g.id, g.name)}
                    title="Delete gym"
                  >
                    <FiTrash2 size={14} />
                  </button>
                  <FiChevronRight size={18} className="gym-chevron" />
                </div>
              </div>

              {/* Status + Stats Row */}
              <div className="gym-card-footer">
                <span
                  className="gym-status-badge"
                  style={{
                    color: getStatusColor(g.status || 'active'),
                    background: `${getStatusColor(g.status || 'active')}14`,
                  }}
                >
                  {(g.status === 'suspended' || g.status === 'grace_period') && <FiAlertTriangle size={12} />}
                  {getStatusLabel(g.status || 'active')}
                </span>
                <div className="gym-stat-chips">
                  <span className="gym-stat-chip">
                    <FiUsers size={12} />
                    {gymStats[g.id]?.members || 0} members
                  </span>
                  <span className="gym-stat-chip">
                    {gymStats[g.id]?.staff || 0} staff
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default GymsPage;
