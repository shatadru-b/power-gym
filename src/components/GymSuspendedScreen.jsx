import { useAuth } from '../context/AuthContext';
import { FiAlertTriangle } from 'react-icons/fi';
import './GymSuspendedScreen.css';

/**
 * Full-screen blocking overlay when a gym's SaaS status is 'suspended' or 'deleted'.
 * Admins see billing prompt. Members see "gym offline" message.
 */
export default function GymSuspendedScreen({ gymName, role }) {
  const { logout } = useAuth();

  const isAdmin = role === 'admin' || role === 'owner';

  return (
    <div className="gym-suspended-screen">
      <div className="gym-suspended-card">
        <div className="gym-suspended-icon">
          <FiAlertTriangle />
        </div>
        <h1 className="gym-suspended-title">
          {isAdmin ? 'Subscription Expired' : 'Gym Offline'}
        </h1>
        <p className="gym-suspended-message">
          {isAdmin
            ? `${gymName || 'Your gym'}'s subscription has expired. Please contact the platform administrator to restore access.`
            : `${gymName || 'Your gym'}'s services are currently unavailable. Please contact your gym's front desk for more information.`}
        </p>
        <button className="gym-suspended-logout-btn" onClick={logout}>
          Sign Out
        </button>
      </div>
    </div>
  );
}
