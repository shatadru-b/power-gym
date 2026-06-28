import { NavLink } from 'react-router-dom';
import { FiHome, FiCalendar, FiCreditCard, FiUser } from 'react-icons/fi';

export default function NavBar() {
  return (
    <nav className="bottom-nav">
      <NavLink to="/" end className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiHome />
        <span>Home</span>
      </NavLink>
      <NavLink to="/classes" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiCalendar />
        <span>Classes</span>
      </NavLink>
      <NavLink to="/membership" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiCreditCard />
        <span>Membership</span>
      </NavLink>
      <NavLink to="/profile" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
        <FiUser />
        <span>Profile</span>
      </NavLink>
    </nav>
  );
}
