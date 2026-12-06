// src/pages/admin/AdminPage.jsx
import { useState, useEffect } from 'react';
import { adminService } from '../../services/adminService';
import AdminLoginPage from './AdminLoginPage';
import AdminLayout from './AdminLayout';
import PimpinanDashboardView from './PimpinanDashboardView';

export default function AdminPage({ navigate }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // Check current auth session on mount
  useEffect(() => {
    let isMounted = true;
    async function checkAuth() {
      try {
        const res = await adminService.getMe();
        if (isMounted && res.success && res.user) {
          setCurrentUser(res.user);
        }
      } catch {
        // Not logged in or expired session
        if (isMounted) {
          setCurrentUser(null);
        }
      } finally {
        if (isMounted) {
          setIsCheckingAuth(false);
        }
      }
    }

    const handleAuthExpired = () => {
      if (isMounted) {
        setCurrentUser(null);
      }
    };

    checkAuth();
    window.addEventListener('kemenag:auth-expired', handleAuthExpired);
    return () => {
      isMounted = false;
      window.removeEventListener('kemenag:auth-expired', handleAuthExpired);
    };
  }, []);

  const handleLoginSuccess = (user) => {
    setCurrentUser(user);
  };

  const handleLogout = async () => {
    try {
      await adminService.logout();
    } catch (e) {
      console.error('Logout error:', e);
    } finally {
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
