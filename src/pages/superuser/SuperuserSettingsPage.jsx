import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { FiSettings, FiLogOut, FiUser, FiMail, FiShield, FiKey } from 'react-icons/fi';
import './SuperuserSettingsPage.css';

function SuperuserSettingsPage() {
  const { user, logout, sendPasswordReset } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'system');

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

  const handleLogout = async () => {
    if (!window.confirm('Are you sure you want to log out?')) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch (err) {
      console.error('[Settings] Logout error:', err);
      setLoggingOut(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setResetLoading(true);
    try {
      await sendPasswordReset(user.email);
      setResetSent(true);
    } catch (err) {
      console.error('[Settings] Password reset error:', err);
      alert('Failed to send reset email. Please try again.');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="page-container">
      <div className="su-header">
        <h1 className="su-title">
          <FiSettings /> Settings
        </h1>
      </div>

      {/* Profile Card */}
      <div className="settings-profile glass-card">
        <div className="settings-avatar">
          {user?.photoURL ? (
            <img src={user.photoURL} alt="" className="settings-avatar-img" />
          ) : (
            <span>{(user?.displayName || 'S').charAt(0).toUpperCase()}</span>
          )}
        </div>
        <div className="settings-user-info">
          <div className="settings-name">{user?.displayName || 'Superuser'}</div>
          <div className="settings-role">
            <FiShield size={12} /> Superuser
          </div>
        </div>
      </div>

      {/* Info Section */}
      <div className="settings-section glass-card">
        <div className="settings-row">
          <FiUser size={16} className="settings-row-icon" />
          <div className="settings-row-content">
            <div className="settings-row-label">Display Name</div>
            <div className="settings-row-value">{user?.displayName || '—'}</div>
          </div>
        </div>
        <div className="settings-divider" />
        <div className="settings-row">
          <FiMail size={16} className="settings-row-icon" />
          <div className="settings-row-content">
            <div className="settings-row-label">Email</div>
            <div className="settings-row-value">{user?.email || '—'}</div>
          </div>
        </div>
        <div className="settings-divider" />
        <div className="settings-row">
          <FiShield size={16} className="settings-row-icon" />
          <div className="settings-row-content">
            <div className="settings-row-label">Role</div>
            <div className="settings-row-value" style={{ textTransform: 'capitalize' }}>{user?.role || '—'}</div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="settings-section glass-card">
        <button
          className="settings-action-btn"
          onClick={handlePasswordReset}
          disabled={resetLoading || resetSent}
        >
          <FiKey size={16} />
          <span>{resetSent ? 'Reset link sent! Check email.' : resetLoading ? 'Sending...' : 'Send Password Reset Email'}</span>
        </button>
      </div>

      {/* Preferences Section */}
      <div className="settings-section glass-card">
        <div className="settings-row" style={{ alignItems: 'center' }}>
          <span className="settings-row-label">Theme</span>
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

      {/* Logout */}
      <button
        className="settings-logout-btn"
        onClick={handleLogout}
        disabled={loggingOut}
      >
        <FiLogOut size={18} />
        <span>{loggingOut ? 'Logging out...' : 'Log Out'}</span>
      </button>

      {/* App Info */}
      <div className="settings-app-info">
        <span>Power Gym Platform</span>
        <span>v1.0.0</span>
      </div>
    </div>
  );
}

export default SuperuserSettingsPage;
