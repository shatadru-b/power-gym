import { NavLink } from 'react-router-dom';
import { FiHome, FiGrid, FiUsers, FiFileText, FiSettings } from 'react-icons/fi';

export default function SuperuserNavBar() {
  return (
    <nav className="bottom-nav">
      <NavLink to="/superuser" end className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiHome />
        <span>Home</span>
      </NavLink>
      <NavLink to="/superuser/gyms" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiGrid />
        <span>Gyms</span>
      </NavLink>
      <NavLink to="/superuser/users" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiUsers />
        <span>Users</span>
      </NavLink>
      <NavLink to="/superuser/audit" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiFileText />
        <span>Audit</span>
      </NavLink>
      <NavLink to="/superuser/settings" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiSettings />
        <span>Settings</span>
      </NavLink>
    </nav>
  );
}
