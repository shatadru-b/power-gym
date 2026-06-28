import { useAuth } from '../context/AuthContext';
import { FiSlash } from 'react-icons/fi';
import './BannedScreen.css';

/**
 * Full-screen blocking overlay for banned members.
 * Renders instead of any other route when membershipStatus === 'banned'.
 * Only action available: logout.
 */
export default function BannedScreen() {
  const { logout } = useAuth();

  return (
    <div className="banned-screen">
      <div className="banned-card">
        <div className="banned-icon">
          <FiSlash />
        </div>
        <h1 className="banned-title">Account Banned</h1>
        <p className="banned-message">
          Your account has been permanently suspended due to a policy violation.
          If you believe this is an error, please contact the gym front desk.
        </p>
        <button className="banned-logout-btn" onClick={logout}>
          Sign Out
        </button>
      </div>
    </div>
  );
}
