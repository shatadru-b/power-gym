import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGym } from '../../context/GymContext';
import { db } from '../../services/firebase';
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  updateDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  FiArrowLeft,
  FiPlus,
  FiX,
  FiEdit3,
  FiToggleLeft,
  FiToggleRight,
  FiCreditCard,
} from 'react-icons/fi';
import './PlansPage.css';

const DURATION_OPTIONS = [
  { label: 'Monthly', value: 'monthly' },
  { label: 'Quarterly', value: 'quarterly' },
  { label: 'Yearly', value: 'yearly' },
];

const EMPTY_FORM = {
  name: '',
  price: '',
  duration: 'monthly',
  features: '',
  isActive: true,
};

function getDurationLabel(val) {
  const match = DURATION_OPTIONS.find((d) => d.value === val);
  return match ? match.label : val;
}

export default function PlansPage() {
  const { gymId } = useGym();
  const navigate = useNavigate();

  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const fetchPlans = async () => {
    if (!gymId) return;

    try {
      const q = query(
        collection(db, 'subscriptionPlans'),
        where('gymId', '==', gymId)
      );
      const snap = await getDocs(q);
      setPlans(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error('[Plans] Error fetching:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlans();
  }, [gymId]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const openAddForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditForm = (plan) => {
    setEditingId(plan.id);
    setForm({
      name: plan.name || '',
      price: plan.price || '',
      duration: plan.duration || 'monthly',
      features: (plan.features || []).join(', '),
      isActive: plan.isActive !== false,
    });
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.price) return;

    setSubmitting(true);

    try {
      const featuresArray = form.features
        .split(',')
        .map((f) => f.trim())
        .filter(Boolean);

      const planData = {
        name: form.name.trim(),
        price: Number(form.price),
        duration: form.duration,
        features: featuresArray,
        isActive: form.isActive,
        gymId,
      };

      if (editingId) {
        await updateDoc(doc(db, 'subscriptionPlans', editingId), planData);
      } else {
        planData.createdAt = serverTimestamp();
        await addDoc(collection(db, 'subscriptionPlans'), planData);
      }

      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await fetchPlans();
    } catch (err) {
      console.error('[Plans] Error saving:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (plan) => {
    try {
      const newStatus = !plan.isActive;
      await updateDoc(doc(db, 'subscriptionPlans', plan.id), {
        isActive: newStatus,
      });
      setPlans((prev) =>
        prev.map((p) =>
          p.id === plan.id ? { ...p, isActive: newStatus } : p
        )
      );
    } catch (err) {
      console.error('[Plans] Error toggling:', err);
    }
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="plans-loading">
          <div className="loader" />
          <span>Loading plans...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <button className="plans-back" onClick={() => navigate('/admin/more')}>
        <FiArrowLeft />
        Back
      </button>

      <div className="plans-header">
        <h1 className="plans-title">Plans</h1>
        <button className="gradient-btn add-plan-btn" onClick={openAddForm}>
          <FiPlus />
          Add Plan
        </button>
      </div>

      {/* Plan List */}
      {plans.length === 0 ? (
        <div className="plans-empty">
          <FiCreditCard />
          <p>No subscription plans yet</p>
        </div>
      ) : (
        <div className="plan-list">
          {plans.map((plan) => (
            <div key={plan.id} className="glass-card plan-card">
              {!plan.isActive && <div className="plan-inactive-overlay" />}

              <div className="plan-card-header">
                <div>
                  <div className="plan-card-name">{plan.name}</div>
                  <div className="plan-card-duration">
                    {getDurationLabel(plan.duration)}
                  </div>
                </div>
                <div className="plan-card-price">
                  ${plan.price}
                  <span>/{(plan.duration || 'monthly').slice(0, 2)}</span>
                </div>
              </div>

              {plan.features && plan.features.length > 0 && (
                <div className="plan-features">
                  {plan.features.map((feat, i) => (
                    <span key={i} className="plan-feature">
                      {feat}
                    </span>
                  ))}
                </div>
              )}

              <div className="plan-card-footer">
                <span
                  className={`pill-badge ${
                    plan.isActive ? 'success' : 'danger'
                  }`}
                >
                  {plan.isActive ? 'Active' : 'Inactive'}
                </span>
                <div className="plan-card-actions">
                  <button
                    className="plan-action-btn edit"
                    onClick={() => openEditForm(plan)}
                    aria-label="Edit plan"
                  >
                    <FiEdit3 />
                  </button>
                  <button
                    className={`plan-action-btn ${
                      plan.isActive ? 'toggle-inactive' : 'toggle-active'
                    }`}
                    onClick={() => toggleActive(plan)}
                    aria-label={
                      plan.isActive ? 'Deactivate plan' : 'Activate plan'
                    }
                  >
                    {plan.isActive ? <FiToggleRight /> : <FiToggleLeft />}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Form Modal */}
      {showForm && (
        <div className="plan-form-overlay" onClick={() => setShowForm(false)}>
          <div
            className="plan-form-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="plan-form-header">
              <h3>{editingId ? 'Edit Plan' : 'Add New Plan'}</h3>
              <button
                className="plan-form-close"
                onClick={() => setShowForm(false)}
              >
                <FiX />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Plan Name</label>
                <input
                  type="text"
                  name="name"
                  className="form-input"
                  placeholder="e.g. Premium Monthly"
                  value={form.name}
                  onChange={handleChange}
                  disabled={submitting}
                />
              </div>

              <div className="plan-form-row">
                <div className="form-group">
                  <label>Price ($)</label>
                  <input
                    type="number"
                    name="price"
                    className="form-input"
                    min="0"
                    step="0.01"
                    placeholder="29.99"
                    value={form.price}
                    onChange={handleChange}
                    disabled={submitting}
                  />
                </div>
                <div className="form-group">
                  <label>Duration</label>
                  <select
                    name="duration"
                    className="form-input"
                    value={form.duration}
                    onChange={handleChange}
                    disabled={submitting}
                  >
                    {DURATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Features</label>
                <input
                  type="text"
                  name="features"
                  className="form-input"
                  placeholder="Unlimited access, Personal trainer, ..."
                  value={form.features}
                  onChange={handleChange}
                  disabled={submitting}
                />
                <span className="features-hint">
                  Comma-separated list of features
                </span>
              </div>

              <div className="pin-toggle" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className={`toggle-switch ${form.isActive ? 'active' : ''}`}
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      isActive: !prev.isActive,
                    }))
                  }
                  disabled={submitting}
                />
                <span className="pin-toggle-label">
                  {form.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="plan-form-actions">
                <button
                  type="button"
                  className="gradient-btn-outline"
                  onClick={() => setShowForm(false)}
                  disabled={submitting}
                  style={{ padding: '14px 24px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="gradient-btn"
                  disabled={submitting}
                >
                  {submitting
                    ? 'Saving...'
                    : editingId
                    ? 'Update Plan'
                    : 'Create Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
