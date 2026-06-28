import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  FiGitBranch,
  FiBell,
  FiCreditCard,
  FiUser,
  FiLogOut,
  FiChevronRight,
  FiSettings,
} from 'react-icons/fi';
import './AdminMorePage.css';

export default function AdminMorePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const showBranches =
    user?.role === 'owner' || user?.role === 'superuser';

  const handleSignOut = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error('[AdminMore] Sign out error:', err);
    }
  };

  const menuItems = [
    ...(showBranches
      ? [
          {
            icon: 'branches',
            iconEl: <FiGitBranch />,
            label: 'Branches',
            desc: 'Manage gym locations',
            path: '/admin/branches',
          },
          {
            icon: 'profile',
            iconEl: <FiSettings />,
            label: 'Gym Settings',
            desc: 'Configure gym details',
            path: '/admin/settings',
          },
        ]
      : []),
    {
      icon: 'announcements',
      iconEl: <FiBell />,
      label: 'Announcements',
      desc: 'Post updates to members',
      path: '/admin/announcements',
    },
    {
      icon: 'plans',
      iconEl: <FiCreditCard />,
      label: 'Subscription Plans',
      desc: 'Manage pricing & tiers',
      path: '/admin/plans',
    },
    {
      icon: 'profile',
      iconEl: <FiUser />,
      label: 'Profile',
      desc: 'View your profile',
      path: '/profile',
    },
  ];

  return (
    <div className="page-container">
      <h1 className="more-title">More</h1>

      <div className="more-menu">
        {menuItems.map((item) => (
          <div
            key={item.path}
            className="glass-card more-item"
            onClick={() => navigate(item.path)}
          >
            <div className={`more-icon ${item.icon}`}>{item.iconEl}</div>
            <div className="more-info">
              <div className="more-label">{item.label}</div>
              <div className="more-desc">{item.desc}</div>
            </div>
            <FiChevronRight className="more-arrow" />
          </div>
        ))}
      </div>

      <div className="more-signout">
        <button className="signout-btn" onClick={handleSignOut}>
          <FiLogOut />
          Sign Out
        </button>
      </div>
    </div>
  );
}
