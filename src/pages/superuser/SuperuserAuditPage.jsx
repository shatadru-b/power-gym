import { useState, useEffect } from 'react';
import { collection, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { FiFileText, FiFilter } from 'react-icons/fi';
import './SuperuserAuditPage.css';

const ACTION_ICONS = {
  user_created: '👤',
  user_deleted: '🗑️',
  role_changed: '🔄',
  gym_created: '🏢',
  gym_deleted: '❌',
};

const ACTION_LABELS = {
  user_created: 'User Created',
  user_deleted: 'User Deleted',
  role_changed: 'Role Changed',
  gym_created: 'Gym Created',
  gym_deleted: 'Gym Deleted',
};

function SuperuserAuditPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterAction, setFilterAction] = useState('all');

  useEffect(() => {
    async function fetchLogs() {
      setLoading(true);
      try {
        const q = query(collection(db, 'audit_log'), orderBy('timestamp', 'desc'), limit(100));
        const snap = await getDocs(q);
        setLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error('[AuditPage] Error:', err);
        // Collection might not exist yet
        setLogs([]);
      } finally {
        setLoading(false);
      }
    }
    fetchLogs();
  }, []);

  const filteredLogs = filterAction === 'all'
    ? logs
    : logs.filter((l) => l.action === filterAction);

  const formatTimestamp = (ts) => {
    if (!ts) return '—';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="page-container">
      <div className="su-header">
        <h1 className="su-title">
          <FiFileText /> Audit Log
        </h1>
      </div>

      {/* Filter */}
      <div className="audit-filter glass-card">
        <FiFilter size={14} />
        <select
          className="audit-filter-select"
          value={filterAction}
          onChange={(e) => setFilterAction(e.target.value)}
        >
          <option value="all">All Actions</option>
          <option value="user_created">User Created</option>
          <option value="user_deleted">User Deleted</option>
          <option value="role_changed">Role Changed</option>
          <option value="gym_created">Gym Created</option>
          <option value="gym_deleted">Gym Deleted</option>
        </select>
      </div>

      {/* Timeline */}
      {loading ? (
        <div className="empty-state">Loading audit log...</div>
      ) : filteredLogs.length === 0 ? (
        <div className="empty-state">
          {logs.length === 0 ? 'No audit entries yet. Actions will appear here as they happen.' : 'No matching entries.'}
        </div>
      ) : (
        <div className="audit-timeline">
          {filteredLogs.map((entry, i) => (
            <div
              key={entry.id}
              className="audit-entry glass-card"
              style={{ animationDelay: `${i * 0.04}s` }}
            >
              <div className="audit-icon">{ACTION_ICONS[entry.action] || '📋'}</div>
              <div className="audit-content">
                <div className="audit-action">{ACTION_LABELS[entry.action] || entry.action}</div>
                <div className="audit-detail">{entry.detail || ''}</div>
                <div className="audit-meta">
                  <span className="audit-performer">by {entry.performedBy || 'system'}</span>
                  <span className="audit-time">{formatTimestamp(entry.timestamp)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default SuperuserAuditPage;
