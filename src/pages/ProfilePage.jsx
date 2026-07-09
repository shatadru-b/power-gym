import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, updateDoc, collection, getDocs } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { useGym } from '../context/GymContext';
import { FiLogOut, FiUser, FiMail, FiMapPin, FiEdit, FiLock, FiCheckCircle, FiCreditCard } from 'react-icons/fi';
import './ProfilePage.css';

function ProfilePage() {
  const { user, logout, sendPasswordReset, updateUserData } = useAuth();
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const { gymId } = useGym();
  const navigate = useNavigate();
  const [branchId, setBranchId] = useState(user?.branchId || 'downtown');
  const [branches, setBranches] = useState([]);

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState(null);
  const [editPhone, setEditPhone] = useState(null);
  const [editEmergency, setEditEmergency] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'system');

  const currentEditName = editName !== null ? editName : (user?.displayName || '');
  const currentEditPhone = editPhone !== null ? editPhone : (user?.phone || '');
  const currentEditEmergency = editEmergency !== null ? editEmergency : (user?.emergencyContact || '');

  // Load branches from Firestore subcollection
  useEffect(() => {
    const fetchBranches = async () => {
      const branchesRef = collection(db, 'gyms', gymId, 'branches');
      const snapshot = await getDocs(branchesRef);
      setBranches(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    };
    fetchBranches().catch(() => {});
  }, [gymId]);

  const displayName = user?.displayName || 'Member';
  const email = user?.email || '';
  const initials = displayName
    .split(' ')
    .map((n) => n.charAt(0))
    .join('')
    .toUpperCase()
    .slice(0, 2);
  const photoURL = user?.photoURL || null;
  const memberSince = user?.joinedAt?.toDate
    ? user.joinedAt.toDate().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '—';

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error('Error signing out:', err);
    }
  };

  const handlePasswordReset = useCallback(async () => {
    if (!user?.email || resetLoading) return;
    setResetLoading(true);
    try {
      await sendPasswordReset(user.email);
      setResetSent(true);
      setTimeout(() => setResetSent(false), 4000);
    } catch (err) {
      console.error('Error sending password reset:', err);
    } finally {
      setResetLoading(false);
    }
  }, [user, resetLoading, sendPasswordReset]);

  const handleBranchChange = async (e) => {
    const newBranch = e.target.value;
    setBranchId(newBranch);
    if (user?.uid) {
      try {
        await updateDoc(doc(db, 'users', user.uid), { branchId: newBranch });
      } catch (err) {
        console.error('Error updating branch:', err);
      }
    }
  };

  const handleThemeChange = (e) => {
    const val = e.target.value;
    setTheme(val);
    if (val === 'system') {
      localStorage.removeItem('theme');
      document.documentElement.removeAttribute('data-theme');
    } else {
      localStorage.setItem('theme', val);
      document.documentElement.setAttribute('data-theme', val);
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');
    const finalName = currentEditName.trim();
    const finalPhone = currentEditPhone.trim();
    const finalEmergency = currentEditEmergency.trim();
    if (!finalName) {
      setProfileError('Name is required');
      return;
    }
    try {
      const updates = {
        displayName: finalName,
        phone: finalPhone,
        emergencyContact: finalEmergency,
      };
      await updateDoc(doc(db, 'users', user.uid), updates);
      updateUserData(updates);
      setProfileSuccess('Profile updated successfully!');
      setIsEditingProfile(false);
      setEditName(null);
      setEditPhone(null);
      setEditEmergency(null);
    } catch (err) {
      console.error('Error updating profile:', err);
      setProfileError('Failed to update profile.');
    }
  };

  const handleCancelEdit = () => {
    setIsEditingProfile(false);
    setEditName(null);
    setEditPhone(null);
    setEditEmergency(null);
    setProfileError('');
  };

  return (
    <div className="page-container">
      <h1 className="profile-title">Profile</h1>

      {/* Avatar */}
      <div className="profile-avatar-section">
        <div className="profile-avatar">
          {photoURL ? (
            <img src={photoURL} alt="" className="profile-avatar-img" />
          ) : (
            initials
          )}
        </div>
        <div className="profile-name">{displayName}</div>
        <div className="profile-email">{email}</div>
      </div>

      {/* Account Info */}
      <div className="profile-section">
        <div className="profile-section-title">Account Info</div>
        {isEditingProfile ? (
          <form onSubmit={handleProfileSave} className="glass-card profile-edit-form" style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px' }}>
            <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 500 }}>Name</label>
              <input
                type="text"
                placeholder="Name"
                value={currentEditName}
                onChange={(e) => setEditName(e.target.value)}
                required
                style={{ padding: '8px', borderRadius: '6px', border: 'var(--glass-border)', color: 'var(--text-primary)' }}
              />
            </div>
            <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 500 }}>Phone</label>
              <input
                type="text"
                placeholder="Phone Number"
                value={currentEditPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="form-input"
                style={{ padding: '8px', borderRadius: '6px', border: 'var(--glass-border)', color: 'var(--text-primary)' }}
              />
            </div>
            <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 500 }}>Emergency Contact</label>
              <input
                type="text"
                placeholder="Emergency Contact"
                value={currentEditEmergency}
                onChange={(e) => setEditEmergency(e.target.value)}
                className="form-input"
                style={{ padding: '8px', borderRadius: '6px', border: 'var(--glass-border)', color: 'var(--text-primary)' }}
              />
            </div>
            {profileError && <div style={{ color: 'red', fontSize: '0.85rem' }}>{profileError}</div>}
            <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
              <button type="submit" className="gradient-btn" style={{ padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', border: 'none', color: '#fff' }}>Save Changes</button>
              <button type="button" onClick={handleCancelEdit} style={{ padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', border: 'var(--glass-border)', color: 'var(--text-primary)', background: 'transparent' }}>Cancel</button>
            </div>
          </form>
        ) : (
          <div className="glass-card">
            <div className="profile-row">
              <span className="row-label">
                <FiUser size={16} /> Name
              </span>
              <span className="row-value">{displayName}</span>
            </div>
            <div className="profile-row">
              <span className="row-label">
                <FiMail size={16} /> Email
              </span>
              <span className="row-value">{email}</span>
            </div>
            <div className="profile-row">
              <span className="row-label">
                Phone
              </span>
              <span className="row-value">{user?.phone || '—'}</span>
            </div>
            <div className="profile-row">
              <span className="row-label">
                Emergency Contact
              </span>
              <span className="row-value">{user?.emergencyContact || '—'}</span>
            </div>
            <div className="profile-row">
              <span className="row-label">
                <FiEdit size={16} /> Member Since
              </span>
              <span className="row-value">{memberSince}</span>
            </div>
            {profileSuccess && <div style={{ color: 'green', fontSize: '0.85rem', padding: '8px 16px 0 16px' }}>{profileSuccess}</div>}
            <div style={{ padding: '16px' }}>
              <button onClick={() => setIsEditingProfile(true)} className="gradient-btn-outline" style={{ width: '100%', padding: '8px', borderRadius: '6px', cursor: 'pointer' }}>
                Edit Profile
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Gym Branch */}
      <div className="profile-section">
        <div className="profile-section-title">Gym Branch</div>
        <div className="glass-card">
          <div className="profile-row">
            <span className="row-label">
              <FiMapPin size={16} /> Current Branch
            </span>
            <select
              className="branch-select"
              value={branchId}
              onChange={handleBranchChange}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Quick Links */}
      <div className="profile-section">
        <div className="profile-section-title">Quick Links</div>
        <div className="glass-card">
          <Link to="/membership" className="profile-row profile-link">
            <span className="row-label">
              <FiCreditCard size={16} /> Membership
            </span>
            <span className="row-value">View Plan →</span>
          </Link>
        </div>
      </div>

      {/* Security */}
      <div className="profile-section">
        <div className="profile-section-title">Security</div>
        <div className="glass-card">
          <div className="profile-row">
            <span className="row-label">
              <FiLock size={16} /> Password
            </span>
            <button
              className="password-reset-btn"
              onClick={handlePasswordReset}
              disabled={resetLoading || resetSent}
            >
              {resetSent ? (
                <><FiCheckCircle size={14} /> Email Sent!</>
              ) : resetLoading ? (
                'Sending…'
              ) : (
                'Change Password'
              )}
            </button>
          </div>
          {resetSent && (
            <p className="reset-success-msg">
              Password reset link sent to {user?.email}
            </p>
          )}
        </div>
      </div>

      {/* Preferences */}
      <div className="profile-section">
        <div className="profile-section-title">Preferences</div>
        <div className="glass-card">
          <div className="profile-row" style={{ alignItems: 'center' }}>
            <span className="row-label">Theme</span>
            <select
              className="form-input"
              style={{ width: 'auto', padding: '6px 12px', fontSize: '0.85rem' }}
              value={theme}
              onChange={handleThemeChange}
            >
              <option value="system">System Default</option>
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
            </select>
          </div>
        </div>
      </div>

      {/* App Info */}
      <div className="profile-section">
        <div className="profile-section-title">App Info</div>
        <div className="glass-card">
          <div className="profile-row">
            <span className="row-label">Version</span>
            <span className="row-value">2.0.0</span>
          </div>
        </div>
      </div>

      {/* Sign Out */}
      <button className="signout-btn" onClick={handleLogout}>
        <FiLogOut size={18} /> Sign Out
      </button>
    </div>
  );
}

export default ProfilePage;
