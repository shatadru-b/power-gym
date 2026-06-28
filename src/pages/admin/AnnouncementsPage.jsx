import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGym } from '../../context/GymContext';
import { db } from '../../services/firebase';
import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  addDoc,
  deleteDoc,
  updateDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  FiArrowLeft,
  FiPlus,
  FiX,
  FiTrash2,
  FiEdit3,
  FiBell,
  FiBookmark,
} from 'react-icons/fi';
import './AnnouncementsPage.css';

export default function AnnouncementsPage() {
  const { gymId } = useGym();
  const navigate = useNavigate();

  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ title: '', body: '', isPinned: false });
  const [submitting, setSubmitting] = useState(false);

  const fetchAnnouncements = async () => {
    if (!gymId) return;

    try {
      const q = query(
        collection(db, 'announcements'),
        where('gymId', '==', gymId),
        orderBy('createdAt', 'desc')
      );
      const snap = await getDocs(q);
      setAnnouncements(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error('[Announcements] Error fetching:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnnouncements();
  }, [gymId]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const openAddForm = () => {
    setEditingId(null);
    setForm({ title: '', body: '', isPinned: false });
    setShowForm(true);
  };

  const openEditForm = (announcement) => {
    setEditingId(announcement.id);
    setForm({
      title: announcement.title || '',
      body: announcement.body || '',
      isPinned: !!announcement.isPinned,
    });
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) return;

    setSubmitting(true);

    try {
      const data = {
        title: form.title.trim(),
        body: form.body.trim(),
        isPinned: form.isPinned,
      };

      if (editingId) {
        await updateDoc(doc(db, 'announcements', editingId), data);
      } else {
        data.gymId = gymId;
        data.createdAt = serverTimestamp();
        await addDoc(collection(db, 'announcements'), data);
      }

      setShowForm(false);
      setEditingId(null);
      setForm({ title: '', body: '', isPinned: false });
      await fetchAnnouncements();
    } catch (err) {
      console.error('[Announcements] Error saving:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this announcement?')) return;
    try {
      await deleteDoc(doc(db, 'announcements', id));
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      console.error('[Announcements] Error deleting:', err);
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '';
    const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="announcements-loading">
          <div className="loader" />
          <span>Loading announcements...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <button
        className="announcements-back"
        onClick={() => navigate('/admin/more')}
      >
        <FiArrowLeft />
        Back
      </button>

      <div className="announcements-header">
        <h1 className="announcements-title">Announcements</h1>
        <button
          className="gradient-btn add-announcement-btn"
          onClick={openAddForm}
        >
          <FiPlus />
          New
        </button>
      </div>

      {/* Announcement List */}
      {announcements.length === 0 ? (
        <div className="announcements-empty">
          <FiBell />
          <p>No announcements yet</p>
        </div>
      ) : (
        <div className="announcement-list">
          {announcements.map((item) => (
            <div key={item.id} className="glass-card announcement-card">
              <div className="announcement-card-header">
                <div className="announcement-card-title">
                  {item.isPinned && (
                    <FiBookmark className="pinned-indicator" />
                  )}
                  {item.title}
                </div>
                <div style={{display: 'flex', gap: '8px'}}>
                  <button
                    className="announcement-edit-btn"
                    style={{ background: 'none', border: 'none', color: 'var(--text-light)', cursor: 'pointer', padding: '4px' }}
                    onClick={() => openEditForm(item)}
                    aria-label="Edit announcement"
                  >
                    <FiEdit3 />
                  </button>
                  <button
                    className="announcement-delete-btn"
                    onClick={() => handleDelete(item.id)}
                    aria-label="Delete announcement"
                  >
                    <FiTrash2 />
                  </button>
                </div>
              </div>
              <div className="announcement-body">{item.body}</div>
              <div className="announcement-date">
                {formatDate(item.createdAt)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Form Modal */}
      {showForm && (
        <div
          className="announcement-form-overlay"
          onClick={() => setShowForm(false)}
        >
          <div
            className="announcement-form-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="announcement-form-header">
              <h3>{editingId ? 'Edit Announcement' : 'New Announcement'}</h3>
              <button
                className="announcement-form-close"
                onClick={() => setShowForm(false)}
              >
                <FiX />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Title</label>
                <input
                  type="text"
                  name="title"
                  className="form-input"
                  placeholder="Announcement title"
                  value={form.title}
                  onChange={handleChange}
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label>Body</label>
                <textarea
                  name="body"
                  className="announcement-textarea"
                  placeholder="Write your announcement..."
                  value={form.body}
                  onChange={handleChange}
                  disabled={submitting}
                  rows={4}
                />
              </div>

              <div className="pin-toggle">
                <button
                  type="button"
                  className={`toggle-switch ${form.isPinned ? 'active' : ''}`}
                  onClick={() =>
                    setForm((prev) => ({ ...prev, isPinned: !prev.isPinned }))
                  }
                  disabled={submitting}
                />
                <span className="pin-toggle-label">Pin announcement</span>
              </div>

              <div className="announcement-form-actions">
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
                  {submitting ? 'Saving...' : editingId ? 'Update Announcement' : 'Post Announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
