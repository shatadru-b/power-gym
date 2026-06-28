import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGym } from '../../context/GymContext';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../services/firebase';
import {
  collection,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  FiArrowLeft,
  FiPlus,
  FiX,
  FiEdit3,
  FiTrash2,
  FiMapPin,
} from 'react-icons/fi';
import './BranchesPage.css';

const EMPTY_FORM = {
  name: '',
  address: '',
  maxCapacity: 100,
};

export default function BranchesPage() {
  const { gymId } = useGym();
  const { isOwnerOrAbove } = useAuth();
  const navigate = useNavigate();

  const canManageBranches = isOwnerOrAbove();

  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const branchesRef = collection(db, 'gyms', gymId, 'branches');

  const fetchBranches = async () => {
    try {
      const snap = await getDocs(branchesRef);
      setBranches(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error('[Branches] Error fetching:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!gymId) return;
    fetchBranches();
  }, [gymId]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const openAddForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setErrorMsg(null);
    setShowForm(true);
  };

  const openEditForm = (b) => {
    setForm({
      name: b.name,
      address: b.address || '',
      maxCapacity: b.maxCapacity || 100,
    });
    setEditingId(b.id);
    setErrorMsg(null);
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;

    setSubmitting(true);

    try {
      const data = {
        name: form.name.trim(),
        address: form.address.trim(),
        maxCapacity: Number(form.maxCapacity),
      };

      if (editingId) {
        await updateDoc(doc(db, 'gyms', gymId, 'branches', editingId), data);
      } else {
        data.currentOccupancy = 0;
        const newRef = doc(branchesRef);
        await setDoc(newRef, data);
      }

      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      setErrorMsg(null);
      await fetchBranches();
    } catch (err) {
      console.error('[Branches] Error saving:', err);
      setErrorMsg(err.message || 'An error occurred while saving.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (branchId) => {
    try {
      await deleteDoc(doc(db, 'gyms', gymId, 'branches', branchId));
      setBranches((prev) => prev.filter((b) => b.id !== branchId));
    } catch (err) {
      console.error('[Branches] Error deleting:', err);
    }
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="branches-loading">
          <div className="loader" />
          <span>Loading branches...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <button className="branches-back" onClick={() => navigate('/admin/more')}>
        <FiArrowLeft />
        Back
      </button>

      <div className="branches-header">
        <h1 className="branches-title">Branches</h1>
        {canManageBranches && (
          <button className="gradient-btn add-branch-btn" onClick={openAddForm}>
            <FiPlus />
            Add Branch
          </button>
        )}
      </div>

      {/* Branch List */}
      {branches.length === 0 ? (
        <div className="branches-empty">
          <FiMapPin />
          <p>No branches yet</p>
        </div>
      ) : (
        <div className="branch-list">
          {branches.map((branch) => (
            <div key={branch.id} className="glass-card branch-card">
              <div className="branch-card-top">
                <div>
                  <div className="branch-card-name">{branch.name}</div>
                  <div className="branch-card-address">
                    {branch.address || 'No address set'}
                  </div>
                </div>
                {canManageBranches && (
                  <div className="branch-card-actions">
                    <button
                      className="branch-action-btn edit"
                      onClick={() => openEditForm(branch)}
                      aria-label="Edit branch"
                    >
                      <FiEdit3 />
                    </button>
                    <button
                      className="branch-action-btn delete"
                      onClick={() => handleDelete(branch.id)}
                      aria-label="Delete branch"
                    >
                      <FiTrash2 />
                    </button>
                  </div>
                )}
              </div>
              <div className="branch-card-stats">
                <div className="branch-stat">
                  <span className="branch-stat-value">
                    {branch.currentOccupancy || 0}
                  </span>
                  <span className="branch-stat-label">Current</span>
                </div>
                <div className="branch-stat">
                  <span className="branch-stat-value">
                    {branch.maxCapacity || 0}
                  </span>
                  <span className="branch-stat-label">Max Capacity</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Form Modal */}
      {showForm && (
        <div className="branch-form-overlay" onClick={() => setShowForm(false)}>
          <div
            className="branch-form-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="branch-form-header">
              <h2 style={{ marginBottom: '16px' }}>
                {editingId ? 'Edit Branch' : 'Add New Branch'}
              </h2>
              <button
                className="branch-form-close"
                onClick={() => setShowForm(false)}
              >
                <FiX />
              </button>
            </div>

            {errorMsg && (
              <div style={{ color: '#ff4d4d', background: 'rgba(255, 77, 77, 0.1)', padding: '12px', borderRadius: '8px', marginBottom: '16px' }}>
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Branch Name</label>
                <input
                  type="text"
                  name="name"
                  className="form-input"
                  placeholder="e.g. Downtown"
                  value={form.name}
                  onChange={handleChange}
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label>Address</label>
                <input
                  type="text"
                  name="address"
                  className="form-input"
                  placeholder="123 Main Street"
                  value={form.address}
                  onChange={handleChange}
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label>Max Capacity</label>
                <input
                  type="number"
                  name="maxCapacity"
                  className="form-input"
                  min="1"
                  max="1000"
                  value={form.maxCapacity}
                  onChange={handleChange}
                  disabled={submitting}
                />
              </div>

              <div className="branch-form-actions">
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
                    ? 'Update Branch'
                    : 'Create Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
