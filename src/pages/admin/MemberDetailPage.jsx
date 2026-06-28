import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useGym } from '../../context/GymContext';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../services/firebase';
import {
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  Timestamp,
  arrayUnion,
} from 'firebase/firestore';
import {
  FiArrowLeft,
  FiEdit3,
  FiX,
  FiSave,
  FiCalendar,
  FiAlertCircle,
  FiUser,
  FiTrash2,
  FiPause,
  FiPlay,
  FiMessageSquare,
  FiSend,
  FiSlash,
} from 'react-icons/fi';
import './MemberDetailPage.css';

/*
 * TODO (#2): Firebase Auth accounts cannot be deleted client-side.
 * Deploy a Cloud Function (e.g. onDocumentDeleted on users/{uid})
 * that calls admin.auth().deleteUser(uid) to clean up the Auth account.
 */

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function getStatusClass(status) {
  if (status === 'active') return 'success';
  if (status === 'paused') return 'warning';
  if (status === 'frozen') return 'warning';
  return 'danger';
}

function formatDate(timestamp) {
  if (!timestamp) return '—';
  const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function toInputDate(timestamp) {
  if (!timestamp) return '';
  const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return d.toISOString().split('T')[0];
}

export default function MemberDetailPage() {
  const { memberId } = useParams();
  const { gymId } = useGym();
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();

  const [member, setMember] = useState(null);
  const [branches, setBranches] = useState([]);
  const [checkins, setCheckins] = useState([]);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  // #17 — Admin Notes
  const [noteText, setNoteText] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  // #18 — Freeze Membership
  const [freezing, setFreezing] = useState(false);
  const [frozenUntilInput, setFrozenUntilInput] = useState('');
  const [showFreezeForm, setShowFreezeForm] = useState(false);

  useEffect(() => {
    if (!memberId) return;
    // Superusers have no gymId in context (global), but the member's own
    // gymId is fetched from the member document and used as targetGymId.
    if (!gymId && currentUser?.role !== 'superuser') return;

    const fetchData = async () => {
      try {
        // Fetch member first to get their actual gymId (needed for superusers)
        const memberSnap = await getDoc(doc(db, 'users', memberId));
        if (!memberSnap.exists()) {
          setLoading(false);
          return;
        }

        const data = { uid: memberSnap.id, ...memberSnap.data() };
        
        const targetRole = (data.role || 'member').toLowerCase();
        const currentUserRole = (currentUser?.role || '').toLowerCase();
        
        const roleHierarchy = {
          'member': 1,
          'admin': 2,
          'owner': 3,
          'superuser': 4
        };

        const currentUserRoleVal = roleHierarchy[currentUserRole] || 0;
        const targetUserRoleVal = roleHierarchy[targetRole] || 1;

        if (currentUserRole !== 'superuser' && targetUserRoleVal >= currentUserRoleVal) {
          if (currentUserRole === 'superuser') {
            navigate('/superuser/users');
          } else {
            navigate('/admin/members');
          }
          return;
        }

        const targetGymId = data.gymId || gymId;

        setMember(data);
        setEditForm({
          role: data.role || 'member',
          membershipTier: data.membershipTier || 'basic',
          membershipStatus: data.membershipStatus || 'active',
          membershipExpiry: toInputDate(data.membershipExpiry),
          branchId: data.branchId || '',
        });

        try {
          const branchesSnap = await getDocs(collection(db, 'gyms', targetGymId, 'branches'));
          setBranches(branchesSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
        } catch (subErr) {
          console.error('[MemberDetail] Error fetching branches:', subErr);
        }

        try {
          const checkinsSnap = await getDocs(
            query(
              collection(db, 'checkins'),
              where('userId', '==', memberId),
              where('gymId', '==', targetGymId),
              orderBy('timestamp', 'desc'),
              limit(10)
            )
          );
          setCheckins(checkinsSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
        } catch (subErr) {
          console.error('[MemberDetail] Error fetching checkins (likely missing index):', subErr);
        }
      } catch (err) {
        console.error('[MemberDetail] Error fetching data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [memberId, gymId]);

  const handleEditChange = (e) => {
    const { name, value } = e.target;
    setEditForm((prev) => ({ ...prev, [name]: value }));
    setError('');
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');

    try {
      const updates = {
        role: editForm.role,
        membershipTier: editForm.membershipTier,
        membershipStatus: editForm.membershipStatus,
        branchId: editForm.branchId,
      };

      if (editForm.membershipExpiry) {
        updates.membershipExpiry = Timestamp.fromDate(
          new Date(editForm.membershipExpiry + 'T23:59:59')
        );
      }

      await updateDoc(doc(db, 'users', memberId), updates);

      setMember((prev) => ({
        ...prev,
        ...updates,
      }));
      setEditing(false);
    } catch (err) {
      console.error('[MemberDetail] Error saving:', err);
      setError('Failed to save changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // #2 — Delete with cascade: remove related checkins, bookings, orders
  const handleDelete = async () => {
    if (
      !window.confirm(
        `Are you sure you want to delete ${member.displayName}? This will revoke their access and remove all related data (check-ins, bookings, orders). This action cannot be undone.`
      )
    ) {
      return;
    }

    // Double-confirm for safety
    if (
      !window.confirm(
        `FINAL CONFIRMATION: Permanently delete ${member.displayName} and all their data?`
      )
    ) {
      return;
    }

    setDeleting(true);
    setError('');

    try {
      // Delete related checkins
      const checkinsSnap = await getDocs(
        query(collection(db, 'checkins'), where('userId', '==', memberId))
      );
      const checkinDeletes = checkinsSnap.docs.map((d) =>
        deleteDoc(doc(db, 'checkins', d.id))
      );

      // Delete related bookings
      const bookingsSnap = await getDocs(
        query(collection(db, 'bookings'), where('userId', '==', memberId))
      );
      const bookingDeletes = bookingsSnap.docs.map((d) =>
        deleteDoc(doc(db, 'bookings', d.id))
      );

      // Delete related orders
      const ordersSnap = await getDocs(
        query(collection(db, 'orders'), where('userId', '==', memberId))
      );
      const orderDeletes = ordersSnap.docs.map((d) =>
        deleteDoc(doc(db, 'orders', d.id))
      );

      // Run all cascade deletes then the user doc
      await Promise.all([...checkinDeletes, ...bookingDeletes, ...orderDeletes]);
      await deleteDoc(doc(db, 'users', memberId));

      if (window.history.length > 2) {
        navigate(-1);
      } else if (currentUser?.role === 'superuser') {
        navigate('/superuser/users');
      } else {
        navigate('/admin/members');
      }
    } catch (err) {
      console.error('[MemberDetail] Error deleting member:', err);
      setError('Failed to delete member. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  // #17 — Add admin note
  const handleAddNote = async () => {
    if (!noteText.trim()) return;
    setAddingNote(true);
    setError('');

    try {
      const newNote = {
        text: noteText.trim(),
        createdAt: new Date().toISOString(),
        createdBy: currentUser?.email || currentUser?.displayName || 'admin',
      };

      await updateDoc(doc(db, 'users', memberId), {
        adminNotes: arrayUnion(newNote),
      });

      setMember((prev) => ({
        ...prev,
        adminNotes: [...(prev.adminNotes || []), newNote],
      }));
      setNoteText('');
    } catch (err) {
      console.error('[MemberDetail] Error adding note:', err);
      setError('Failed to add note.');
    } finally {
      setAddingNote(false);
    }
  };

  // #18 — Freeze membership
  const handleFreeze = async () => {
    setFreezing(true);
    setError('');

    try {
      const updates = {
        membershipStatus: 'frozen',
        frozenAt: Timestamp.fromDate(new Date()),
      };
      if (frozenUntilInput) {
        updates.frozenUntil = Timestamp.fromDate(
          new Date(frozenUntilInput + 'T23:59:59')
        );
      } else {
        updates.frozenUntil = null;
      }

      await updateDoc(doc(db, 'users', memberId), updates);
      setMember((prev) => ({ ...prev, ...updates }));
      setShowFreezeForm(false);
      setFrozenUntilInput('');
    } catch (err) {
      console.error('[MemberDetail] Error freezing:', err);
      setError('Failed to freeze membership.');
    } finally {
      setFreezing(false);
    }
  };

  // #18 — Unfreeze membership
  const handleUnfreeze = async () => {
    setFreezing(true);
    setError('');

    try {
      const updates = {
        membershipStatus: 'active',
        frozenAt: null,
        frozenUntil: null,
      };
      await updateDoc(doc(db, 'users', memberId), updates);
      setMember((prev) => ({ ...prev, ...updates }));
    } catch (err) {
      console.error('[MemberDetail] Error unfreezing:', err);
      setError('Failed to unfreeze membership.');
    } finally {
      setFreezing(false);
    }
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="detail-loading">
          <div className="loader" />
          <span>Loading member...</span>
        </div>
      </div>
    );
  }

  const handleBack = () => {
    if (window.history.length > 2) {
      navigate(-1);
    } else if (currentUser?.role === 'superuser') {
      navigate('/superuser/users');
    } else {
      navigate('/admin/members');
    }
  };

  if (!member) {
    return (
      <div className="page-container">
        <button className="detail-back" onClick={handleBack}>
          <FiArrowLeft />
          Back to Members
        </button>
        <div className="detail-not-found">
          <FiUser />
          <p>Member not found</p>
        </div>
      </div>
    );
  }

  const branchName =
    branches.find((b) => b.id === member.branchId)?.name || member.branchId || '—';

  const canDelete =
    currentUser.uid !== memberId &&
    (currentUser.role === 'superuser' ||
      (currentUser.role === 'owner' && ['admin', 'member'].includes(member.role)) ||
      (currentUser.role === 'admin' && member.role === 'member'));

  // #17 — Sort notes by date (newest first)
  const sortedNotes = [...(member.adminNotes || [])].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );

  const canEdit = 
    currentUser.role === 'superuser' ||
    (currentUser.role === 'owner' && ['admin', 'member'].includes(member.role)) ||
    (currentUser.role === 'admin' && member.role === 'member');

  return (
    <div className="page-container">
      <button className="detail-back" onClick={handleBack}>
        <FiArrowLeft />
        Back to Members
      </button>

      {/* Profile Header */}
      <div className="detail-profile">
        <div className="detail-avatar">
          {member.photoURL ? (
            <img src={member.photoURL} alt={member.displayName} />
          ) : (
            getInitials(member.displayName)
          )}
        </div>
        <div className="detail-name">{member.displayName || 'Unknown'}</div>
        <div className="detail-email">{member.email}</div>
        <div className="detail-badges">
          {member.role !== 'member' ? (
            <span
              className={`pill-badge ${
                member.role === 'owner' ? 'warning' : 'success'
              }`}
            >
              {member.role ? member.role.toUpperCase() : 'MEMBER'}
            </span>
          ) : (
            <>
              <span
                className={`pill-badge ${
                  member.membershipTier === 'premium' ? '' : 'success'
                }`}
              >
                {member.membershipTier || 'basic'}
              </span>
              <span
                className={`pill-badge ${getStatusClass(member.membershipStatus)}`}
              >
                {member.membershipStatus || 'active'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Edit Toggle */}
      {canEdit && (
        <div className="detail-edit-toggle">
          <button
            className={`edit-toggle-btn ${editing ? 'editing' : 'view'}`}
            onClick={() => {
              setEditing(!editing);
              setError('');
            }}
          >
            {editing ? <FiX /> : <FiEdit3 />}
            {editing ? 'Cancel' : 'Edit'}
          </button>
        </div>
      )}

      {error && (
        <div className="form-error">
          <FiAlertCircle />
          {error}
        </div>
      )}

      {/* View Mode */}
      {!editing && (
        <div className="glass-card detail-info">
          <div className="info-grid">
            <div className="info-item">
              <span className="info-label">Role</span>
              <span className="info-value">{member.role || '—'}</span>
            </div>
            <div className="info-item">
              <span className="info-label">Tier</span>
              <span className="info-value">{member.membershipTier || '—'}</span>
            </div>
            <div className="info-item">
              <span className="info-label">Status</span>
              <span className="info-value">{member.membershipStatus || '—'}</span>
            </div>
            <div className="info-item">
              <span className="info-label">Expiry</span>
              <span className="info-value">{formatDate(member.membershipExpiry)}</span>
            </div>
            <div className="info-item">
              <span className="info-label">Branch</span>
              <span className="info-value">{branchName}</span>
            </div>
            <div className="info-item">
              <span className="info-label">Streak</span>
              <span className="info-value">{member.streakDays || 0} days</span>
            </div>
            <div className="info-item">
              <span className="info-label">Joined</span>
              <span className="info-value">{formatDate(member.joinedAt)}</span>
            </div>
            {member.membershipStatus === 'frozen' && (
              <>
                <div className="info-item">
                  <span className="info-label">Frozen At</span>
                  <span className="info-value">{formatDate(member.frozenAt)}</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Frozen Until</span>
                  <span className="info-value">{formatDate(member.frozenUntil)}</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Edit Mode */}
      {editing && (
        <div className="glass-card detail-edit-form">
          {(currentUser.role === 'superuser' || currentUser.role === 'owner') && (
            <div className="form-group">
              <label>Role</label>
              <select
                name="role"
                className="form-input"
                value={editForm.role}
                onChange={handleEditChange}
                disabled={saving || (currentUser.role === 'owner' && member.role === 'owner')}
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
                {currentUser.role === 'superuser' && <option value="owner">Owner</option>}
                {currentUser.role === 'superuser' && <option value="superuser">Superuser</option>}
              </select>
            </div>
          )}
          
          <div className="form-group">
            <label>Membership Tier</label>
            <select
              name="membershipTier"
              className="form-input"
              value={editForm.membershipTier}
              onChange={handleEditChange}
              disabled={saving}
            >
              <option value="basic">Basic</option>
              <option value="premium">Premium</option>
            </select>
          </div>

          <div className="form-group">
            <label>Status</label>
            <select
              name="membershipStatus"
              className="form-input"
              value={editForm.membershipStatus}
              onChange={handleEditChange}
              disabled={saving}
            >
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="frozen">Frozen</option>
              <option value="expired">Expired</option>
              {(currentUser.role === 'owner' || currentUser.role === 'superuser') ? (
                <>
                  <option value="suspended">Suspended</option>
                  <option value="banned">Banned</option>
                </>
              ) : (
                <>
                  <option value="suspended" disabled>Suspended</option>
                  <option value="banned" disabled>Banned</option>
                </>
              )}
            </select>
          </div>

          <div className="form-group">
            <label>Expiry Date</label>
            <input
              type="date"
              name="membershipExpiry"
              className="form-input"
              value={editForm.membershipExpiry}
              onChange={handleEditChange}
              disabled={saving}
            />
          </div>

          <div className="form-group">
            <label>Branch</label>
            <select
              name="branchId"
              className="form-input"
              value={editForm.branchId}
              onChange={handleEditChange}
              disabled={saving}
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

          <div className="detail-save-actions">
            <button
              className="gradient-btn"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? 'Saving...' : <><FiSave /> Save Changes</>}
            </button>
          </div>
        </div>
      )}

      {/* #18 — Freeze / Unfreeze Membership */}
      {canEdit && !editing && (
        <div className="freeze-section">
          {member.membershipStatus === 'frozen' ? (
            <button
              className="gradient-btn unfreeze-btn"
              onClick={handleUnfreeze}
              disabled={freezing}
            >
              <FiPlay />
              {freezing ? 'Unfreezing...' : 'Unfreeze Membership'}
            </button>
          ) : member.membershipStatus === 'active' ? (
            <>
              {!showFreezeForm ? (
                <button
                  className="freeze-btn"
                  onClick={() => setShowFreezeForm(true)}
                >
                  <FiPause />
                  Freeze Membership
                </button>
              ) : (
                <div className="glass-card freeze-form">
                  <div className="form-group">
                    <label>Freeze Until (optional)</label>
                    <input
                      type="date"
                      className="form-input"
                      value={frozenUntilInput}
                      onChange={(e) => setFrozenUntilInput(e.target.value)}
                      disabled={freezing}
                    />
                  </div>
                  <div className="freeze-form-actions">
                    <button
                      className="gradient-btn-outline"
                      onClick={() => setShowFreezeForm(false)}
                      disabled={freezing}
                      style={{ padding: '12px 20px' }}
                    >
                      Cancel
                    </button>
                    <button
                      className="freeze-confirm-btn"
                      onClick={handleFreeze}
                      disabled={freezing}
                    >
                      <FiPause />
                      {freezing ? 'Freezing...' : 'Confirm Freeze'}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* Attendance History */}
      <div className="attendance-section">
        <h3 className="section-title">Attendance History</h3>
        {checkins.length === 0 ? (
          <div className="glass-card attendance-empty">
            <FiCalendar />
            <p>No check-in history</p>
          </div>
        ) : (
          <div className="attendance-list">
            {checkins.map((checkin) => {
              const ts = checkin.timestamp?.toDate
                ? checkin.timestamp.toDate()
                : null;
              return (
                <div key={checkin.id} className="glass-card attendance-item">
                  <span className="attendance-date">
                    {checkin.date || (ts ? ts.toLocaleDateString() : '—')}
                  </span>
                  <span className="attendance-time">
                    {ts
                      ? ts.toLocaleTimeString('en-US', {
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: true,
                        })
                      : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* #17 — Admin Notes */}
      <div className="notes-section">
        <h3 className="section-title">
          <FiMessageSquare style={{ marginRight: 6, verticalAlign: 'middle' }} />
          Admin Notes
        </h3>
        <div className="note-input-row">
          <input
            type="text"
            className="form-input"
            placeholder="Add a note..."
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            disabled={addingNote}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddNote();
            }}
          />
          <button
            className="gradient-btn note-send-btn"
            onClick={handleAddNote}
            disabled={addingNote || !noteText.trim()}
          >
            <FiSend />
          </button>
        </div>
        {sortedNotes.length === 0 ? (
          <div className="notes-empty">No notes yet</div>
        ) : (
          <div className="notes-list">
            {sortedNotes.map((note, idx) => (
              <div key={idx} className="glass-card note-card">
                <div className="note-text">{note.text}</div>
                <div className="note-meta">
                  <span>{note.createdBy}</span>
                  <span>
                    {new Date(note.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ban / Delete Member */}
      {canDelete && (
        <div className="delete-section">
          <div className="delete-section-title">Danger Zone</div>

          {/* #6 — Ban Member (restricted to owner/superuser per #11) */}
          {member.membershipStatus !== 'banned' &&
            (currentUser.role === 'owner' || currentUser.role === 'superuser') && (
            <>
              <div className="delete-section-desc">
                Banning this member will permanently lock them out of the app. They will see a
                "BANNED" screen and cannot access any features.
              </div>
              <button
                className="delete-btn"
                style={{ background: 'rgba(239, 68, 68, 0.08)', color: '#ef4444', marginBottom: '16px' }}
                onClick={async () => {
                  if (!window.confirm(`Are you sure you want to BAN ${member.displayName}? They will be permanently locked out of the app.`)) return;
                  try {
                    await updateDoc(doc(db, 'users', memberId), { membershipStatus: 'banned' });
                    setMember((prev) => ({ ...prev, membershipStatus: 'banned' }));
                  } catch (err) {
                    console.error('[MemberDetail] Error banning member:', err);
                    setError('Failed to ban member.');
                  }
                }}
              >
                <FiSlash />
                Ban Member
              </button>
            </>
          )}

          {member.membershipStatus === 'banned' &&
            (currentUser.role === 'owner' || currentUser.role === 'superuser') && (
            <button
              className="gradient-btn"
              style={{ width: '100%', marginBottom: '16px' }}
              onClick={async () => {
                try {
                  await updateDoc(doc(db, 'users', memberId), { membershipStatus: 'active' });
                  setMember((prev) => ({ ...prev, membershipStatus: 'active' }));
                } catch (err) {
                  console.error('[MemberDetail] Error unbanning member:', err);
                  setError('Failed to unban member.');
                }
              }}
            >
              Unban Member
            </button>
          )}

          <div className="delete-section-desc">
            Deleting this user will revoke their access to the app and remove all related data (check-ins, bookings, orders). This action cannot be undone.
            <br />
            <em style={{ fontSize: '0.75rem', color: 'var(--text-light)' }}>
              Note: The Firebase Auth account must be cleaned up via a Cloud Function.
            </em>
          </div>
          <button
            className="delete-btn"
            onClick={handleDelete}
            disabled={deleting}
          >
            <FiTrash2 />
            {deleting ? 'Deleting...' : 'Delete User'}
          </button>
        </div>
      )}
    </div>
  );
}
