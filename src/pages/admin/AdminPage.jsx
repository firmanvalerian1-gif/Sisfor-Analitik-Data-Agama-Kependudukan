// src/pages/admin/AdminPage.jsx
import { useState, useEffect, useRef } from 'react';
import { adminService, getUrlAuthRole, setTabAuthRole } from '../../services/adminService';
import AdminLoginPage from './AdminLoginPage';
import AdminLayout from './AdminLayout';
import PimpinanDashboardView from './PimpinanDashboardView';

export default function AdminPage({ navigate }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const currentUserRef = useRef(null);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Check current auth session on mount and when ?role= in URL changes
  useEffect(() => {
    let isMounted = true;
    let lastCheckedRole = getUrlAuthRole() || 'admin';

    async function checkAuth({ silent = false } = {}) {
      if (!silent && isMounted) {
        setIsCheckingAuth(true);
      }
      try {
        const res = await adminService.getMe();
        if (isMounted && res.success && res.user) {
          setTabAuthRole(res.user.role);
          setCurrentUser(res.user);
        } else if (isMounted) {
          setCurrentUser(null);
        }
      } catch {
        // Not logged in or expired session for this role
        if (isMounted) {
          setCurrentUser(null);
        }
      } finally {
        if (!silent && isMounted) {
          setIsCheckingAuth(false);
        }
      }
    }

    const handleAuthExpired = () => {
      if (isMounted) {
        setTabAuthRole(null);
        setCurrentUser(null);
      }
    };

    const handleHashChange = () => {
      const nextRole = getUrlAuthRole();
      if (!nextRole || nextRole === lastCheckedRole) return;
      lastCheckedRole = nextRole;
      const hadUser = Boolean(currentUserRef.current);
      if (hadUser && currentUserRef.current.role !== nextRole) {
        checkAuth({ silent: false });
      } else {
        // On login screen, check silently so role-switch animation isn't interrupted
        checkAuth({ silent: true });
      }
    };

    checkAuth();
    window.addEventListener('kemenag:auth-expired', handleAuthExpired);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      isMounted = false;
      window.removeEventListener('kemenag:auth-expired', handleAuthExpired);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  const handleLoginSuccess = (user) => {
    setTabAuthRole(user?.role || null);
    setCurrentUser(user);
    if (user?.role) {
      const targetPath = `/admin?role=${user.role}`;
      if (getUrlAuthRole() !== user.role) {
        if (navigate) {
          navigate(targetPath);
        } else if (typeof window !== 'undefined') {
          window.location.hash = `#${targetPath}`;
        }
      }
    }
  };

  const handleLogout = async () => {
    try {
      await adminService.logout();
    } catch (e) {
      console.error('Logout error:', e);
    } finally {
      setTabAuthRole(null);
      setCurrentUser(null);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="admin-loading-screen">
        <div className="spinner-green" />
        <p>Memeriksa sesi login...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AdminLoginPage
        onLoginSuccess={handleLoginSuccess}
        navigate={navigate}
      />
    );
  }

  // If user role is 'pimpinan', show executive Pimpinan dashboard
  if (currentUser.role === 'pimpinan') {
    return (
      <PimpinanDashboardView
        user={currentUser}
        onLogout={handleLogout}
        navigate={navigate}
      />
    );
  }

  // If user role is 'admin', show administrator layout
  return (
    <AdminLayout
      user={currentUser}
      onLogout={handleLogout}
      navigate={navigate}
    />
  );
}
