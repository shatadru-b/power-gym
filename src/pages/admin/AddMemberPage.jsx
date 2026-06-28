import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGym } from '../../context/GymContext';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../services/firebase';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import app from '../../services/firebase';
import {
  doc,
  setDoc,
  collection,
  getDocs,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { FiArrowLeft, FiUserPlus, FiAlertCircle, FiCheckCircle, FiUpload, FiUsers } from 'react-icons/fi';
import './AddMemberPage.css';

function calculateExpiry(months) {
  const expiry = new Date();
  expiry.setMonth(expiry.getMonth() + months);
  return Timestamp.fromDate(expiry);
}

const DURATION_OPTIONS = [
  { label: '1 Month', value: 1 },
  { label: '3 Months', value: 3 },
  { label: '6 Months', value: 6 },
  { label: '1 Year', value: 12 },
];

export default function AddMemberPage() {
  const { gymId } = useGym();
  const { user } = useAuth();
  const navigate = useNavigate();

  const currentRole = user?.role || 'member';
  const canAssignRole = (newRole) => {
    if (currentRole === 'superuser') return true;
    if (currentRole === 'owner' && ['owner', 'admin', 'member'].includes(newRole)) return true;
    if (currentRole === 'admin' && ['admin', 'member'].includes(newRole)) return true;
    return false;
  };

  const [form, setForm] = useState({
    displayName: '',
    email: '',
    password: '',
    role: 'member',
    membershipTier: 'basic',
    branchId: '',
    duration: 1,
  });
  const [branches, setBranches] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  const [importMode, setImportMode] = useState('single');
  const [bulkProgress, setBulkProgress] = useState({ total: 0, current: 0, errors: [] });

  useEffect(() => {
    if (!gymId) return;

    const fetchBranches = async () => {
      try {
        const branchesRef = collection(db, 'gyms', gymId, 'branches');
        const snap = await getDocs(branchesRef);
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setBranches(list);
        if (list.length > 0) {
          setForm((prev) => ({ ...prev, branchId: list[0].id }));
        }
      } catch (err) {
        console.error('[AddMember] Error fetching branches:', err);
      }
    };

    fetchBranches();
  }, [gymId]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setError('');
    setSuccess('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!form.displayName.trim()) {
      setError('Display name is required.');
      return;
    }
    if (!form.email.trim()) {
      setError('Email is required.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);

    let secondaryApp = null;
    try {
      secondaryApp = initializeApp(app.options, 'secondary');
      const secondaryAuth = getAuth(secondaryApp);
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        form.email.trim(),
        form.password
      );

      const isMember = form.role === 'member';
      await setDoc(doc(db, 'users', cred.user.uid), {
        displayName: form.displayName.trim(),
        email: form.email.trim(),
        role: form.role,
        gymId,
        membershipTier: isMember ? form.membershipTier : 'n/a',
        membershipStatus: 'active',
        membershipExpiry: isMember ? calculateExpiry(Number(form.duration)) : null,
        branchId: isMember ? form.branchId : null,
        streakDays: 0,
        joinedAt: serverTimestamp(),
        photoURL: null,
        fcmToken: null,
      });

      setSuccess(`${form.role === 'admin' ? 'Admin' : 'Member'} created successfully!`);
      setTimeout(() => navigate('/admin/members'), 1200);
    } catch (err) {
      console.error('[AddMember] Error creating member:', err);
      if (err.code === 'auth/email-already-in-use') {
        setError('This email address is already registered.');
      } else if (err.code === 'auth/invalid-email') {
        setError('Please enter a valid email address.');
      } else if (err.code === 'auth/weak-password') {
        setError('Password is too weak. Use at least 6 characters.');
      } else {
        setError('Failed to create member. Please try again.');
      }
    } finally {
      if (secondaryApp) {
        await deleteApp(secondaryApp);
      }
      setSubmitting(false);
    }
  };

  const handleBulkUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setError('');
    setSuccess('');
    setBulkProgress({ total: 0, current: 0, errors: [] });

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target.result;
      const rows = text.split('\n').map(row => row.trim()).filter(row => row);
      
      // Assume header: name, email, password, role, tier
      const headers = rows.shift().split(',').map(h => h.trim().toLowerCase());
      
      const nameIdx = headers.indexOf('name');
      const emailIdx = headers.indexOf('email');
      const passIdx = headers.indexOf('password');
      const roleIdx = headers.indexOf('role');
      const tierIdx = headers.indexOf('tier');

      if (nameIdx === -1 || emailIdx === -1 || passIdx === -1) {
        setError('CSV must contain name, email, and password columns.');
        return;
      }

      setSubmitting(true);
      setBulkProgress({ total: rows.length, current: 0, errors: [] });
      
      let secondaryApp = null;
      try {
        secondaryApp = initializeApp(app.options, 'secondary');
        const secondaryAuth = getAuth(secondaryApp);
        let errors = [];

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i].split(',').map(c => c.trim());
          const name = row[nameIdx];
          const email = row[emailIdx];
          const password = row[passIdx];
          
          let rawRole = roleIdx !== -1 ? (row[roleIdx] || 'member').toLowerCase() : 'member';
          const role = ['superuser', 'owner', 'admin', 'member'].includes(rawRole) ? rawRole : 'member';
          const tier = tierIdx !== -1 ? (row[tierIdx] || 'basic').toLowerCase() : 'basic';

          if (!name || !email || !password) {
            errors.push(`Row ${i + 2}: Missing required fields.`);
            setBulkProgress(prev => ({ ...prev, current: prev.current + 1 }));
            continue;
          }

          if (!canAssignRole(role)) {
            errors.push(`Row ${i + 2} (${email}): Cannot assign role '${role}' due to your permissions.`);
            setBulkProgress(prev => ({ ...prev, current: prev.current + 1 }));
            continue;
          }

          try {
            const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
            const isMember = role === 'member';
            await setDoc(doc(db, 'users', cred.user.uid), {
              displayName: name,
              email: email,
              role: role,
              gymId,
              membershipTier: isMember ? tier : 'n/a',
              membershipStatus: 'active',
              membershipExpiry: isMember ? calculateExpiry(1) : null,
              branchId: isMember ? (branches[0]?.id || null) : null,
              streakDays: 0,
              joinedAt: serverTimestamp(),
              photoURL: null,
              fcmToken: null,
            });
            setBulkProgress(prev => ({ ...prev, current: prev.current + 1 }));
          } catch (rowErr) {
            errors.push(`Row ${i + 2} (${email}): ${rowErr.message}`);
          }
        }
        
        setBulkProgress(prev => ({ ...prev, errors }));
        if (errors.length === 0) {
          setSuccess(`Successfully imported all ${rows.length} members!`);
        } else {
          setError(`Import completed with ${errors.length} errors.`);
        }
      } catch (err) {
        console.error('[BulkImport] Error:', err);
        setError('Failed during bulk import process.');
      } finally {
        if (secondaryApp) {
          await deleteApp(secondaryApp);
        }
        setSubmitting(false);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="page-container">
      <button className="add-member-back" onClick={() => navigate('/admin/members')}>
        <FiArrowLeft />
        Back to Users
      </button>

      <h1 className="add-member-title">
        Add New {form.role === 'admin' ? 'Staff/Admin' : 'Member'}
      </h1>

      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px' }}>
        <button
          className={`gradient-btn-outline ${importMode === 'single' ? 'active-mode' : ''}`}
          onClick={() => setImportMode('single')}
          style={importMode === 'single' ? { background: 'var(--accent-gradient)', color: '#fff', border: 'none' } : {}}
          disabled={submitting}
        >
          <FiUserPlus /> Single Add
        </button>
        <button
          className={`gradient-btn-outline ${importMode === 'bulk' ? 'active-mode' : ''}`}
          onClick={() => setImportMode('bulk')}
          style={importMode === 'bulk' ? { background: 'var(--accent-gradient)', color: '#fff', border: 'none' } : {}}
          disabled={submitting}
        >
          <FiUsers /> Bulk Import
        </button>
      </div>

      {error && (
        <div className="form-error">
          <FiAlertCircle />
          {error}
        </div>
      )}

      {success && (
        <div className="form-success">
          <FiCheckCircle />
          {success}
        </div>
      )}

      {importMode === 'single' ? (
        <div className="glass-card add-member-form">
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Display Name</label>
              <input
                type="text"
                name="displayName"
                className="form-input"
                placeholder="John Smith"
                value={form.displayName}
                onChange={handleChange}
                disabled={submitting}
              />
            </div>

            <div className="form-group">
              <label>Email Address</label>
              <input
                type="email"
                name="email"
                className="form-input"
                placeholder="john@example.com"
                value={form.email}
                onChange={handleChange}
                disabled={submitting}
              />
            </div>

            <div className="form-group">
              <label>Temporary Password</label>
              <input
                type="password"
                name="password"
                className="form-input"
                placeholder="Min. 6 characters"
                value={form.password}
                onChange={handleChange}
                disabled={submitting}
              />
            </div>

            <div className="form-group">
              <label>Role</label>
              <select
                name="role"
                className="form-input"
                value={form.role}
                onChange={handleChange}
                disabled={submitting}
              >
                {canAssignRole('superuser') && <option value="superuser">Superuser</option>}
                {canAssignRole('owner') && <option value="owner">Owner</option>}
                {canAssignRole('admin') && <option value="admin">Admin</option>}
                {canAssignRole('member') && <option value="member">Member</option>}
              </select>
            </div>

            {form.role === 'member' && (
              <>
                <div className="form-group">
                  <label>Membership Tier</label>
                  <select
                    name="membershipTier"
                    className="form-input"
                    value={form.membershipTier}
                    onChange={handleChange}
                    disabled={submitting}
                  >
                    <option value="basic">Basic</option>
                    <option value="premium">Premium</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Branch</label>
                  <select
                    name="branchId"
                    className="form-input"
                    value={form.branchId}
                    onChange={handleChange}
                    disabled={submitting}
                  >
                    {branches.length === 0 && (
                      <option value="">No branches available</option>
                    )}
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Membership Duration</label>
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
              </>
            )}

            <div className="add-member-actions">
              <button
                type="button"
                className="gradient-btn-outline"
                onClick={() => navigate('/admin/members')}
                disabled={submitting}
              >
                Cancel
              </button>
              <button type="submit" className="gradient-btn" disabled={submitting}>
                {submitting ? (
                  'Creating...'
                ) : (
                  <>
                    <FiUserPlus />
                    Create {form.role === 'admin' ? 'Admin' : 'Member'}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="glass-card bulk-import-section">
          <h3>Bulk Import via CSV</h3>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
            Upload a CSV file with the following headers: <br/>
            <strong>name, email, password, role, tier</strong>
          </p>
          
          <input
            type="file"
            accept=".csv"
            onChange={handleBulkUpload}
            disabled={submitting}
            style={{ marginBottom: '24px' }}
          />

          {submitting && (
            <div style={{ marginBottom: '16px' }}>
              <p>Importing: {bulkProgress.current} / {bulkProgress.total}</p>
            </div>
          )}

          {bulkProgress.errors && bulkProgress.errors.length > 0 && (
            <div className="form-error" style={{ display: 'block' }}>
              <strong>Import Errors:</strong>
              <ul style={{ paddingLeft: '20px', marginTop: '8px' }}>
                {bulkProgress.errors.map((err, i) => <li key={i}>{err}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
