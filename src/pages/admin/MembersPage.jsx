import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useGym } from '../../context/GymContext';
import { db } from '../../services/firebase';
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { exportToCsv } from '../../utils/exportCsv';
import { exportToPDF } from '../../utils/exportPdf';
import {
  FiSearch,
  FiUsers,
  FiPlus,
  FiDownload,
  FiChevronLeft,
  FiChevronRight,
} from 'react-icons/fi';
import './MembersPage.css';

const ITEMS_PER_PAGE = 20;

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
  return 'danger';
}

export default function MembersPage() {
  const { user: currentUser } = useAuth();
  const { gymId } = useGym();
  const navigate = useNavigate();

  const [members, setMembers] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!gymId) return;

    const fetchMembers = async () => {
      try {
        const usersRef = collection(db, 'users');
        const q = query(
          usersRef,
          where('gymId', '==', gymId)
        );
        const snap = await getDocs(q);
        const fetched = snap.docs
          .map((d) => ({ uid: d.id, ...d.data() }))
          .filter((u) => u.role !== 'superuser');
        
        // Admin can only see admins and members.
        const finalUsers = fetched.filter(u => {
          if (currentUser?.role === 'admin' && u.role === 'owner') return false;
          return true;
        });

        finalUsers.sort((a, b) =>
          (a.displayName || '').toLowerCase().localeCompare((b.displayName || '').toLowerCase())
        );
        setMembers(finalUsers);
      } catch (err) {
        console.error('[MembersPage] Error fetching members:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchMembers();
  }, [gymId]);

  const filtered = members.filter((m) =>
    (m.displayName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginatedMembers = filtered.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  const handleExport = () => {
    const rows = members.map((m) => ({
      Name: m.displayName || '',
      Email: m.email || '',
      Tier: m.membershipTier || '',
      Status: m.membershipStatus || '',
      Expiry: m.membershipExpiry?.toDate
        ? m.membershipExpiry.toDate().toLocaleDateString()
        : '',
      Joined: m.joinedAt?.toDate
        ? m.joinedAt.toDate().toLocaleDateString()
        : '',
    }));
    exportToCsv('members.csv', rows);
  };

  const handleExportPdf = () => {
    const columns = ['Name', 'Email', 'Tier', 'Status', 'Expiry', 'Joined'];
    const dataRows = members.map((m) => [
      m.displayName || '',
      m.email || '',
      m.membershipTier || '',
      m.membershipStatus || '',
      m.membershipExpiry?.toDate ? m.membershipExpiry.toDate().toLocaleDateString() : '',
      m.joinedAt?.toDate ? m.joinedAt.toDate().toLocaleDateString() : ''
    ]);
    exportToPDF('Power Gym Members', columns, dataRows);
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="members-loading">
          <div className="loader" />
          <span>Loading members...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* Header */}
      <div className="members-header">
        <div className="members-header-left">
          <h1 className="members-title">Members</h1>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="export-btn" onClick={handleExport}>
            <FiDownload /> CSV
          </button>
          <button className="export-btn" onClick={handleExportPdf}>
            <FiDownload /> PDF
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="members-search">
        <FiSearch />
        <input
          type="text"
          className="form-input"
          placeholder="Search by name..."
          value={searchTerm}
          onChange={handleSearchChange}
        />
      </div>

      <div className="member-count">
        {filtered.length} user{filtered.length !== 1 ? 's' : ''}
      </div>

      {/* Member List */}
      {filtered.length === 0 ? (
        <div className="members-empty">
          <FiUsers />
          <p>{searchTerm ? 'No users match your search' : 'No users found'}</p>
        </div>
      ) : (
        <>
          <div className="member-list">
            {paginatedMembers.map((member) => (
              <div
              key={member.uid}
              className="glass-card member-card"
              onClick={() => navigate(`/admin/members/${member.uid}`)}
            >
              <div className="member-avatar">
                {member.photoURL ? (
                  <img src={member.photoURL} alt={member.displayName} />
                ) : (
                  getInitials(member.displayName)
                )}
              </div>
              <div className="member-info">
                <div className="member-name">{member.displayName || 'Unknown'}</div>
                <div className="member-email">{member.email}</div>
              </div>
              <div className="member-badges">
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
                      className={`tier-badge ${
                        member.membershipTier === 'premium' ? 'premium' : ''
                      }`}
                    >
                      {member.membershipTier || 'basic'}
                    </span>
                    <span
                      className={`pill-badge ${getStatusClass(
                        member.membershipStatus
                      )}`}
                    >
                      {member.membershipStatus || 'active'}
                    </span>
                  </>
                )}
              </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="pagination-controls" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '16px', marginTop: '24px' }}>
              <button
                className="gradient-btn-outline"
                style={{ padding: '8px 16px' }}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              >
                <FiChevronLeft /> Prev
              </button>
              <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                Page {currentPage} of {totalPages}
              </span>
              <button
                className="gradient-btn-outline"
                style={{ padding: '8px 16px' }}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
              >
                Next <FiChevronRight />
              </button>
            </div>
          )}
        </>
      )}

      {/* FAB */}
      <button
        className="fab"
        onClick={() => navigate('/admin/members/add')}
        aria-label="Add member"
      >
        <FiPlus />
      </button>
    </div>
  );
}
