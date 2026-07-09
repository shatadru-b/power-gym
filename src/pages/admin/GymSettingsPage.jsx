import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGym } from '../../context/GymContext';
import { useAuth } from '../../context/AuthContext';
import { db, storage } from '../../services/firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { FiArrowLeft, FiSave, FiImage, FiAlertCircle } from 'react-icons/fi';
import './GymSettingsPage.css';

export default function GymSettingsPage() {
  const { gymId } = useGym();
  const { user } = useAuth();
  const navigate = useNavigate();

  // Per RBAC matrix: only superusers can edit gym core info; owners get read-only
  const canEdit = user?.role === 'superuser';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [logoFile, setLogoFile] = useState(null);
  const [themePref, setThemePref] = useState(localStorage.getItem('theme') || 'system');

  const handleThemeChange = (e) => {
    const val = e.target.value;
    setThemePref(val);
    if (val === 'system') {
      localStorage.removeItem('theme');
      document.documentElement.removeAttribute('data-theme');
    } else {
      localStorage.setItem('theme', val);
      document.documentElement.setAttribute('data-theme', val);
    }
  };

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    logoURL: '',
    accentColor: '#FF6B4A',
    secondaryColor: '#FF3366',
  });

  useEffect(() => {
    if (!gymId) return;

    const fetchSettings = async () => {
      try {
        const snap = await getDoc(doc(db, 'gyms', gymId));
        if (snap.exists()) {
          const data = snap.data();
          setForm({
            name: data.name || '',
            email: data.email || '',
            phone: data.phone || '',
            logoURL: data.logoURL || '',
            accentColor: data.theme?.accentColor || '#FF6B4A',
            secondaryColor: data.theme?.secondaryColor || '#FF3366',
          });
        }
      } catch (err) {
        console.error('[GymSettings] Fetch error:', err);
        setError('Failed to load settings.');
      } finally {
        setLoading(false);
      }
    };

    fetchSettings();
  }, [gymId]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleLogoChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setLogoFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      let updatedLogoURL = form.logoURL;

      if (logoFile) {
        const storageRef = ref(storage, `gym-logos/${gymId}_${Date.now()}`);
        const snapshot = await uploadBytes(storageRef, logoFile);
        updatedLogoURL = await getDownloadURL(snapshot.ref);
      }

      await updateDoc(doc(db, 'gyms', gymId), {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        logoURL: updatedLogoURL,
        theme: {
          accentColor: form.accentColor,
          secondaryColor: form.secondaryColor,
        },
      });

      setForm((prev) => ({ ...prev, logoURL: updatedLogoURL }));
      setLogoFile(null);
      setSuccess('Settings saved successfully!');
      
      // Update CSS variables globally if desired
      document.documentElement.style.setProperty('--accent-start', form.accentColor);
      document.documentElement.style.setProperty('--accent-end', form.secondaryColor);

    } catch (err) {
      console.error('[GymSettings] Save error:', err);
      setError('Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="settings-loading">
          <div className="loader" />
          <span>Loading settings...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <button className="settings-back" onClick={() => navigate('/admin/more')}>
        <FiArrowLeft />
        Back
      </button>

      <div className="settings-header">
        <h1 className="settings-title">Gym Settings</h1>
      </div>

      <form onSubmit={handleSubmit} className="glass-card settings-form">
        {error && (
          <div className="form-error">
            <FiAlertCircle />
            {error}
          </div>
        )}
        {success && (
          <div className="form-success">
            {success}
          </div>
        )}

        <div className="form-group">
          <label>Gym Name</label>
          <input
            type="text"
            name="name"
            className="form-input"
            value={form.name}
            onChange={handleChange}
            disabled={saving || !canEdit}
          />
        </div>

        <div className="form-group">
          <label>Contact Email</label>
          <input
            type="email"
            name="email"
            className="form-input"
            value={form.email}
            onChange={handleChange}
            disabled={saving || !canEdit}
          />
        </div>

        <div className="form-group">
          <label>Contact Phone</label>
          <input
            type="tel"
            name="phone"
            className="form-input"
            value={form.phone}
            onChange={handleChange}
            disabled={saving || !canEdit}
          />
        </div>

        <div className="form-group">
          <label>Gym Logo</label>
          <div className="logo-upload-container">
            {(form.logoURL || logoFile) ? (
              <img 
                src={logoFile ? URL.createObjectURL(logoFile) : form.logoURL} 
                alt="Gym Logo" 
                className="logo-preview" 
              />
            ) : (
              <div className="logo-placeholder">
                <FiImage size={32} />
              </div>
            )}
            {canEdit && (
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoChange}
                disabled={saving}
                className="logo-file-input"
              />
            )}
          </div>
        </div>

        <div className="color-pickers">
          <div className="form-group">
            <label>Primary Color</label>
            <input
              type="color"
              name="accentColor"
              className="color-input"
              value={form.accentColor}
              onChange={handleChange}
              disabled={saving || !canEdit}
            />
          </div>
          <div className="form-group">
            <label>Secondary Color</label>
            <input
              type="color"
              name="secondaryColor"
              className="color-input"
              value={form.secondaryColor}
              onChange={handleChange}
              disabled={saving || !canEdit}
            />
          </div>
        </div>

        <div className="form-group" style={{ marginTop: '16px' }}>
          <label>App Theme Preference</label>
          <select
            className="form-input"
            value={themePref}
            onChange={handleThemeChange}
          >
            <option value="system">System Default</option>
            <option value="light">Light Mode</option>
            <option value="dark">Dark Mode</option>
          </select>
        </div>

        {!canEdit && (
          <div style={{ textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem', padding: '16px 0' }}>
            Only Superusers can edit gym settings. You have read-only access.
          </div>
        )}

        {canEdit && (
          <button type="submit" className="gradient-btn submit-btn" disabled={saving}>
            <FiSave />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        )}
      </form>
    </div>
  );
}
