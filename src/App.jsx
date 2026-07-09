import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GymProvider, useGym } from './context/GymContext';
import MemberNavBar from './components/MemberNavBar';
import AdminNavBar from './components/AdminNavBar';
import SuperuserNavBar from './components/SuperuserNavBar';
import BannedScreen from './components/BannedScreen';
import GymSuspendedScreen from './components/GymSuspendedScreen';
import React, { Suspense, useEffect } from 'react';
import ErrorBoundary from './components/ErrorBoundary';

const LoginPage = React.lazy(() => import('./pages/LoginPage'));
const DashboardPage = React.lazy(() => import('./pages/DashboardPage'));
const CheckInPage = React.lazy(() => import('./pages/CheckInPage'));
const ClassesPage = React.lazy(() => import('./pages/ClassesPage'));
const MembershipPage = React.lazy(() => import('./pages/MembershipPage'));
const ProfilePage = React.lazy(() => import('./pages/ProfilePage'));
const ShopPage = React.lazy(() => import('./pages/ShopPage'));
const OrdersPage = React.lazy(() => import('./pages/OrdersPage'));
const NotFoundPage = React.lazy(() => import('./pages/NotFoundPage'));

const AdminDashboardPage = React.lazy(() => import('./pages/admin/AdminDashboardPage'));
const MembersPage = React.lazy(() => import('./pages/admin/MembersPage'));
const AddMemberPage = React.lazy(() => import('./pages/admin/AddMemberPage'));
const MemberDetailPage = React.lazy(() => import('./pages/admin/MemberDetailPage'));
const AdminClassesPage = React.lazy(() => import('./pages/admin/AdminClassesPage'));
const ProductsPage = React.lazy(() => import('./pages/admin/ProductsPage'));
const AdminMorePage = React.lazy(() => import('./pages/admin/AdminMorePage'));
const BranchesPage = React.lazy(() => import('./pages/admin/BranchesPage'));
const AnnouncementsPage = React.lazy(() => import('./pages/admin/AnnouncementsPage'));
const PlansPage = React.lazy(() => import('./pages/admin/PlansPage'));
const GymSettingsPage = React.lazy(() => import('./pages/admin/GymSettingsPage'));

const GymsPage = React.lazy(() => import('./pages/superuser/GymsPage'));
const SuperuserGymDetailPage = React.lazy(() => import('./pages/superuser/SuperuserGymDetailPage'));
const SuperuserUsersPage = React.lazy(() => import('./pages/superuser/SuperuserUsersPage'));
const SuperuserDashboardPage = React.lazy(() => import('./pages/superuser/SuperuserDashboardPage'));
const SuperuserAuditPage = React.lazy(() => import('./pages/superuser/SuperuserAuditPage'));
const SuperuserSettingsPage = React.lazy(() => import('./pages/superuser/SuperuserSettingsPage'));
import { seedDatabase } from './services/seedData';
import { db } from './services/firebase';

/**
 * Route guard: redirects to /login if not authenticated.
 */
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const { gym, gymStatus } = useGym();

  if (loading) {
    return (
      <div className="page-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div className="glass-card" style={{ textAlign: 'center', padding: '40px' }}>
          <div style={{ fontSize: '2rem', marginBottom: '16px' }}>💪</div>
          <p style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Loading Power Gym...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (location.pathname === '/') {
    if (user.role === 'superuser') return <Navigate to="/superuser" replace />;
    if (user.role === 'owner' || user.role === 'admin') return <Navigate to="/admin" replace />;
  }

  // #6 — Banned member trap: permanent BANNED screen
  if (user.role === 'member' && user.membershipStatus === 'banned') {
    return <BannedScreen />;
  }

  // #1 — Gym SaaS suspended/deleted: block everyone except superuser
  if (user.role !== 'superuser' && (gymStatus === 'suspended' || gymStatus === 'deleted')) {
    return <GymSuspendedScreen gymName={gym?.name} role={user.role} />;
  }

  return (
    <>
      {/* #2 — Grace period: warning banner for admins/owners */}
      {gymStatus === 'grace_period' && (user.role === 'admin' || user.role === 'owner') && (
        <div style={{
          background: 'linear-gradient(135deg, #f59e0b, #d97706)',
          color: '#fff',
          textAlign: 'center',
          padding: '10px 16px',
          fontSize: '0.82rem',
          fontWeight: 600,
          position: 'sticky',
          top: 0,
          zIndex: 999,
        }}>
          ⚠️ Your subscription is past due. Please update billing to avoid service disruption.
        </div>
      )}
      {children}
    </>
  );
}

/**
 * Route guard: requires admin, owner, or superuser role.
 */
function AdminRoute({ children }) {
  const { user, isAdminOrAbove } = useAuth();

  if (!user || !isAdminOrAbove()) {
    return <Navigate to="/" replace />;
  }

  return children;
}

/**
 * Route guard: requires owner or superuser role.
 */
function OwnerRoute({ children }) {
  const { user, isOwnerOrAbove } = useAuth();

  if (!user || !isOwnerOrAbove()) {
    return <Navigate to="/admin" replace />;
  }

  return children;
}

/**
 * Route guard: requires superuser role.
 */
function SuperuserRoute({ children }) {
  const { user } = useAuth();

  if (!user || user.role !== 'superuser') {
    return <Navigate to="/" replace />;
  }

  return children;
}

/**
 * Renders the correct bottom nav based on the user's role.
 */
function RoleBasedNavBar() {
  const { user } = useAuth();
  const location = useLocation();

  if (!user || location.pathname === '/login') return null;

  if (user.role === 'superuser') return <SuperuserNavBar />;
  if (user.role === 'owner' || user.role === 'admin') return <AdminNavBar />;
  return <MemberNavBar />;
}

function AppLayout() {
  return (
    <ErrorBoundary>
      <Suspense fallback={
        <div className="page-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
          <div className="glass-card" style={{ padding: '32px', textAlign: 'center' }}>
            <p style={{ color: 'var(--text-secondary)' }}>Loading...</p>
          </div>
        </div>
      }>
        <Routes>
        {/* Public */}
        <Route path="/login" element={<LoginPage />} />

        {/* Member Routes */}
        <Route path="/" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
        <Route path="/checkin" element={<ProtectedRoute><CheckInPage /></ProtectedRoute>} />
        <Route path="/classes" element={<ProtectedRoute><ClassesPage /></ProtectedRoute>} />
        <Route path="/membership" element={<ProtectedRoute><MembershipPage /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        <Route path="/shop" element={<ProtectedRoute><ShopPage /></ProtectedRoute>} />
        <Route path="/orders" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />

        {/* Admin / Owner Routes */}
        <Route path="/admin" element={<ProtectedRoute><AdminRoute><AdminDashboardPage /></AdminRoute></ProtectedRoute>} />
        <Route path="/admin/members" element={<ProtectedRoute><AdminRoute><MembersPage /></AdminRoute></ProtectedRoute>} />
        <Route path="/admin/members/add" element={<ProtectedRoute><AdminRoute><AddMemberPage /></AdminRoute></ProtectedRoute>} />
        <Route path="/admin/members/:memberId" element={<ProtectedRoute><AdminRoute><MemberDetailPage /></AdminRoute></ProtectedRoute>} />
        <Route path="/admin/classes" element={<ProtectedRoute><AdminRoute><AdminClassesPage /></AdminRoute></ProtectedRoute>} />
        <Route path="/admin/products" element={<ProtectedRoute><AdminRoute><ProductsPage /></AdminRoute></ProtectedRoute>} />
        <Route path="/admin/more" element={<ProtectedRoute><AdminRoute><AdminMorePage /></AdminRoute></ProtectedRoute>} />
        <Route path="/admin/branches" element={<ProtectedRoute><OwnerRoute><BranchesPage /></OwnerRoute></ProtectedRoute>} />
        <Route path="/admin/announcements" element={<ProtectedRoute><AdminRoute><AnnouncementsPage /></AdminRoute></ProtectedRoute>} />
        <Route path="/admin/plans" element={<ProtectedRoute><AdminRoute><PlansPage /></AdminRoute></ProtectedRoute>} />
        <Route path="/admin/settings" element={<ProtectedRoute><OwnerRoute><GymSettingsPage /></OwnerRoute></ProtectedRoute>} />

        {/* Superuser Routes */}
        <Route path="/superuser" element={<ProtectedRoute><SuperuserRoute><SuperuserDashboardPage /></SuperuserRoute></ProtectedRoute>} />
        <Route path="/superuser/gyms" element={<ProtectedRoute><SuperuserRoute><GymsPage /></SuperuserRoute></ProtectedRoute>} />
        <Route path="/superuser/gyms/:gymId" element={<ProtectedRoute><SuperuserRoute><SuperuserGymDetailPage /></SuperuserRoute></ProtectedRoute>} />
        <Route path="/superuser/users" element={<ProtectedRoute><SuperuserRoute><SuperuserUsersPage /></SuperuserRoute></ProtectedRoute>} />
        <Route path="/superuser/audit" element={<ProtectedRoute><SuperuserRoute><SuperuserAuditPage /></SuperuserRoute></ProtectedRoute>} />
        <Route path="/superuser/settings" element={<ProtectedRoute><SuperuserRoute><SuperuserSettingsPage /></SuperuserRoute></ProtectedRoute>} />

        {/* Catch-all */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </Suspense>
      <RoleBasedNavBar />
    </ErrorBoundary>
  );
}

function App() {
  useEffect(() => {
    seedDatabase(db).catch(console.error);
  }, []);

  return (
    <BrowserRouter>
      <AuthProvider>
        <GymProvider>
          <AppLayout />
        </GymProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
