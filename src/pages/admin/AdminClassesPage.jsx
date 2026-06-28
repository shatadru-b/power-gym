import { useState, useEffect } from 'react';
import { useGym } from '../../context/GymContext';
import { db } from '../../services/firebase';
import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  addDoc,
  updateDoc,
  doc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import {
  FiPlus,
  FiX,
  FiEdit3,
  FiTrash2,
  FiClock,
  FiUsers,
  FiMapPin,
  FiCalendar,
} from 'react-icons/fi';
import './AdminClassesPage.css';

const CLASS_COLORS = [
  '#FF6B4A', '#FF3366', '#6366F1', '#0EA5E9',
  '#8B5CF6', '#EC4899', '#14B8A6',
];

const CATEGORIES = [
  'Strength', 'Cardio', 'HIIT', 'Yoga', 'Pilates',
  'CrossFit', 'Boxing', 'Spinning', 'Dance', 'Other',
];

const EMPTY_FORM = {
  name: '',
  trainer: '',
  category: 'Strength',
  date: '',
  time: '',
  duration: 60,
  capacity: 20,
  branchId: '',
  repeat: 'none',
  repeatUntil: '',
};

export default function AdminClassesPage() {
  const { gymId } = useGym();

  const [classes, setClasses] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    if (!gymId) return;

    try {
      // Fetch classes and branches independently to prevent one failing the other
      const classesPromise = getDocs(
        query(collection(db, 'classes'), where('gymId', '==', gymId))
      );
      const branchesPromise = getDocs(collection(db, 'gyms', gymId, 'branches'));

      const [classesSnap, branchesSnap] = await Promise.all([classesPromise, branchesPromise]);

      // Filter and sort client-side to avoid requiring composite indexes
      let loadedClasses = classesSnap.docs
        .map((d) => ({
          id: d.id,
          ...d.data(),
        }))
        .filter((cls) => cls.isActive === true);

      loadedClasses.sort((a, b) => {
        const dateA = a.date?.toDate ? a.date.toDate().getTime() : 0;
        const dateB = b.date?.toDate ? b.date.toDate().getTime() : 0;
        return dateB - dateA; // descending
      });

      setClasses(loadedClasses);

      const branchList = branchesSnap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));
      setBranches(branchList);

      if (branchList.length > 0 && !form.branchId) {
        setForm((prev) => ({ ...prev, branchId: branchList[0].id }));
      }
    } catch (err) {
      console.error('[AdminClasses] Error fetching:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [gymId]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const openAddForm = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      branchId: branches.length > 0 ? branches[0].id : '',
    });
    setShowForm(true);
  };

  const openEditForm = (cls) => {
    const dateObj = cls.date?.toDate ? cls.date.toDate() : null;
    setEditingId(cls.id);
    setForm({
      name: cls.name || '',
      trainer: cls.trainer || '',
      category: cls.category || 'Strength',
      date: dateObj ? dateObj.toISOString().split('T')[0] : '',
      time: dateObj
        ? `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}`
        : '',
      duration: cls.duration || 60,
      capacity: cls.capacity || 20,
      branchId: cls.branchId || '',
    });
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.date || !form.time) return;

    setSubmitting(true);

    try {
      const dateTime = new Date(`${form.date}T${form.time}:00`);

      const classData = {
        name: form.name.trim(),
        trainer: form.trainer.trim(),
        category: form.category,
        date: Timestamp.fromDate(dateTime),
        duration: Number(form.duration),
        capacity: Number(form.capacity),
        branchId: form.branchId,
        gymId,
        isActive: true,
      };

      if (editingId) {
        await updateDoc(doc(db, 'classes', editingId), classData);
      } else {
        const createOccurrence = async (date) => {
          const docData = { ...classData, date: Timestamp.fromDate(date), bookedSlots: 0, createdAt: serverTimestamp() };
          await addDoc(collection(db, 'classes'), docData);
        };

        await createOccurrence(dateTime);
        let occurrences = 1;

        if (form.repeat !== 'none' && form.repeatUntil) {
          const endDate = new Date(`${form.repeatUntil}T23:59:59`);
          let nextDate = new Date(dateTime);

          while (occurrences < 52) {
            if (form.repeat === 'daily') {
              nextDate.setDate(nextDate.getDate() + 1);
            } else if (form.repeat === 'weekly') {
              nextDate.setDate(nextDate.getDate() + 7);
            } else if (form.repeat === 'monthly') {
              nextDate.setMonth(nextDate.getMonth() + 1);
            }
            
            if (nextDate > endDate) break;
            
            await createOccurrence(new Date(nextDate));
            occurrences++;
          }
        }
      }

      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await fetchData();
    } catch (err) {
      console.error('[AdminClasses] Error saving class:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (classId) => {
    try {
      await updateDoc(doc(db, 'classes', classId), { isActive: false });
      setClasses((prev) => prev.filter((c) => c.id !== classId));
    } catch (err) {
      console.error('[AdminClasses] Error deleting class:', err);
    }
  };

  const getBranchName = (branchId) =>
    branches.find((b) => b.id === branchId)?.name || branchId || '—';

  if (loading) {
    return (
      <div className="page-container">
        <div className="admin-classes-loading">
          <div className="loader" />
          <span>Loading classes...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* Header */}
      <div className="admin-classes-header">
        <h1 className="admin-classes-title">Classes</h1>
        <button className="gradient-btn add-class-btn" onClick={openAddForm}>
          <FiPlus />
          Add Class
        </button>
      </div>

      {/* Class List */}
      {classes.length === 0 ? (
        <div className="admin-classes-empty">
          <FiCalendar />
          <p>No classes scheduled</p>
        </div>
      ) : (
        <div className="admin-class-list">
          {classes.map((cls, idx) => {
            const dateObj = cls.date?.toDate ? cls.date.toDate() : null;
            const colorIdx = idx % CLASS_COLORS.length;

            return (
              <div key={cls.id} className="glass-card admin-class-card">
                <div className="class-card-top">
                  <div className="class-card-left">
                    <div
                      className="class-card-icon"
                      style={{ background: CLASS_COLORS[colorIdx] }}
                    >
                      {cls.name ? cls.name.charAt(0) : '?'}
                    </div>
                    <div>
                      <div className="class-card-name">{cls.name}</div>
                      <div className="class-card-trainer">{cls.trainer || 'No trainer'}</div>
                    </div>
                  </div>
                  {cls.category && (
                    <span className="class-card-category">{cls.category}</span>
                  )}
                </div>

                <div className="class-card-meta">
                  <span>
                    <FiCalendar size={13} />
                    {dateObj
                      ? dateObj.toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })
                      : '—'}
                  </span>
                  <span>
                    <FiClock size={13} />
                    {dateObj
                      ? dateObj.toLocaleTimeString('en-US', {
                          hour: 'numeric',
                          minute: '2-digit',
                        })
                      : '—'}{' '}
                    · {cls.duration || 60}min
                  </span>
                  <span>
                    <FiMapPin size={13} />
                    {getBranchName(cls.branchId)}
                  </span>
                </div>

                <div className="class-card-bottom">
                  <span className="class-card-slots">
                    <FiUsers size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                    {cls.bookedSlots || 0}/{cls.capacity || 20} booked
                  </span>
                  <div className="class-card-actions">
                    <button
                      className="class-action-btn edit"
                      onClick={() => openEditForm(cls)}
                      aria-label="Edit class"
                    >
                      <FiEdit3 />
                    </button>
                    <button
                      className="class-action-btn delete"
                      onClick={() => handleDelete(cls.id)}
                      aria-label="Delete class"
                    >
                      <FiTrash2 />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Form Modal */}
      {showForm && (
        <div className="class-form-overlay" onClick={() => setShowForm(false)}>
          <div className="class-form-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="class-form-header">
              <h3>{editingId ? 'Edit Class' : 'Add New Class'}</h3>
              <button
                className="class-form-close"
                onClick={() => setShowForm(false)}
              >
                <FiX />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Class Name</label>
                <input
                  type="text"
                  name="name"
                  className="form-input"
                  placeholder="e.g. Morning HIIT"
                  value={form.name}
                  onChange={handleChange}
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label>Trainer</label>
                <input
                  type="text"
                  name="trainer"
                  className="form-input"
                  placeholder="Trainer name"
                  value={form.trainer}
                  onChange={handleChange}
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label>Category</label>
                <select
                  name="category"
                  className="form-input"
                  value={form.category}
                  onChange={handleChange}
                  disabled={submitting}
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="class-form-row">
                <div className="form-group">
                  <label>Date</label>
                  <input
                    type="date"
                    name="date"
                    className="form-input"
                    value={form.date}
                    onChange={handleChange}
                    disabled={submitting}
                  />
                </div>
                <div className="form-group">
                  <label>Time</label>
                  <input
                    type="time"
                    name="time"
                    className="form-input"
                    value={form.time}
                    onChange={handleChange}
                    disabled={submitting}
                  />
                </div>
              </div>

              {!editingId && (
                <div className="class-form-row">
                  <div className="form-group">
                    <label>Repeat</label>
                    <select
                      name="repeat"
                      className="form-input"
                      value={form.repeat}
                      onChange={handleChange}
                      disabled={submitting}
                    >
                      <option value="none">None</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                  {form.repeat !== 'none' && (
                    <div className="form-group">
                      <label>Repeat Until</label>
                      <input
                        type="date"
                        name="repeatUntil"
                        className="form-input"
                        value={form.repeatUntil}
                        onChange={handleChange}
                        disabled={submitting}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="class-form-row">
                <div className="form-group">
                  <label>Duration (min)</label>
                  <input
                    type="number"
                    name="duration"
                    className="form-input"
                    min="15"
                    max="180"
                    value={form.duration}
                    onChange={handleChange}
                    disabled={submitting}
                  />
                </div>
                <div className="form-group">
                  <label>Capacity</label>
                  <input
                    type="number"
                    name="capacity"
                    className="form-input"
                    min="1"
                    max="200"
                    value={form.capacity}
                    onChange={handleChange}
                    disabled={submitting}
                  />
                </div>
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
                    <option value="">No branches</option>
                  )}
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="class-form-actions">
                <button
                  type="button"
                  className="gradient-btn-outline"
                  onClick={() => setShowForm(false)}
                  disabled={submitting}
                  style={{ padding: '14px 24px' }}
                >
                  Cancel
                </button>
                <button type="submit" className="gradient-btn" disabled={submitting}>
                  {submitting
                    ? 'Saving...'
                    : editingId
                    ? 'Update Class'
                    : 'Create Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
