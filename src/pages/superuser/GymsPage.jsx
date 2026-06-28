import { useState, useEffect } from 'react';
import {
  collection,
  getDocs,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { FiGrid, FiPlus, FiToggleLeft, FiToggleRight, FiEdit2, FiTrash2, FiAlertTriangle } from 'react-icons/fi';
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
  const [gyms, setGyms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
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
      setGyms(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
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

  const toggleFeature = async (gymId, feature, currentValue) => {
    try {
      const gymRef = doc(db, 'gyms', gymId);
      await updateDoc(gymRef, {
        [`features.${feature}`]: !currentValue,
      });
      setGyms((prev) =>
        prev.map((g) =>
          g.id === gymId
            ? {
                ...g,
                features: { ...g.features, [feature]: !currentValue },
              }
            : g
        )
      );
    } catch (err) {
      console.error('Error toggling feature:', err);
    }
  };

  const handleDeleteGym = async (gymId, gymName) => {
    if (!window.confirm(`Are you sure you want to delete ${gymName}? All gym data including branches will become orphaned. This action cannot be undone.`)) return;
    try {
      await deleteDoc(doc(db, 'gyms', gymId));
      await logAudit('gym_deleted', `Deleted gym: ${gymName} (${gymId})`, user?.email);
      setGyms((prev) => prev.filter((g) => g.id !== gymId));
    } catch (err) {
      console.error('Error deleting gym:', err);
    }
  };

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

      {/* Gym List */}
      {loading ? (
        <div className="empty-state">Loading gyms...</div>
      ) : gyms.length === 0 ? (
        <div className="empty-state">No gyms created yet</div>
      ) : (
        <div className="gyms-list">
          {gyms.map((g, index) => (
            <div
              key={g.id}
              className="gym-card glass-card"
              style={{ animationDelay: `${index * 0.08}s` }}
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
                <button
                  className="gym-delete-btn"
                  onClick={() => handleDeleteGym(g.id, g.name)}
                  title="Delete gym"
                >
                  <FiTrash2 size={14} />
                </button>
              </div>

              {/* Gym Status Control */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '12px',
                padding: '8px 12px',
                borderRadius: 'var(--radius-md, 12px)',
                background: g.status === 'suspended' ? 'rgba(239,68,68,0.08)'
                  : g.status === 'grace_period' ? 'rgba(245,158,11,0.08)'
                  : g.status === 'deleted' ? 'rgba(107,114,128,0.08)'
                  : 'rgba(34,197,94,0.08)',
              }}>
                {(g.status === 'suspended' || g.status === 'grace_period') && <FiAlertTriangle size={14} />}
                <select
                  className="form-input"
                  value={g.status || 'active'}
                  onChange={async (e) => {
                    const newStatus = e.target.value;
                    try {
                      const gymRef = doc(db, 'gyms', g.id);
                      await updateDoc(gymRef, { status: newStatus });
                      await logAudit('gym_status_changed', `Changed ${g.name} status to ${newStatus}`, user?.email);
                      setGyms((prev) =>
                        prev.map((gym) =>
                          gym.id === g.id ? { ...gym, status: newStatus } : gym
                        )
                      );
                    } catch (err) {
                      console.error('Error updating gym status:', err);
                    }
                  }}
                  style={{
                    flex: 1,
                    padding: '6px 10px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    background: 'transparent',
                    border: 'none',
                    color: g.status === 'suspended' ? '#ef4444'
                      : g.status === 'grace_period' ? '#d97706'
                      : g.status === 'deleted' ? '#6b7280'
                      : '#22c55e',
                  }}
                >
                  <option value="active">✅ Active</option>
                  <option value="grace_period">⚠️ Grace Period</option>
                  <option value="suspended">🚫 Suspended</option>
                  <option value="deleted">🗑️ Deleted</option>
                </select>
              </div>
              <div className="gym-features">
                <div
                  className="feature-toggle"
                  onClick={() =>
                    toggleFeature(g.id, 'paymentsEnabled', g.features?.paymentsEnabled)
                  }
                >
                  {g.features?.paymentsEnabled ? (
                    <FiToggleRight size={20} className="toggle-on" />
                  ) : (
                    <FiToggleLeft size={20} className="toggle-off" />
                  )}
                  <span>Payments</span>
                </div>
                <div
                  className="feature-toggle"
                  onClick={() =>
                    toggleFeature(g.id, 'pushNotifications', g.features?.pushNotifications)
                  }
                >
                  {g.features?.pushNotifications ? (
                    <FiToggleRight size={20} className="toggle-on" />
                  ) : (
                    <FiToggleLeft size={20} className="toggle-off" />
                  )}
                  <span>Push Notifs</span>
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
