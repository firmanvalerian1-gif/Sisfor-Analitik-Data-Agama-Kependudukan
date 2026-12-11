// src/pages/admin/AdminLayout.jsx
import { useState, useEffect } from 'react';
import {
  LayoutDashboard, Users, Building2, UploadCloud, Database,
  UserCog, FileBarChart, History, Settings,
  LogOut, Menu, X, MessageSquare
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import garudaRiImg from '../../assets/garuda-hd-clean.png';

import AdminDashboardView from './AdminDashboardView';
import AdminPendudukView from './AdminPendudukView';
import AdminRumahIbadahView from './AdminRumahIbadahView';
import AdminImportCsvView from './AdminImportCsvView';
import AdminMasterDataView from './AdminMasterDataView';
import AdminUsersView from './AdminUsersView';
import AdminReportsView from './AdminReportsView';
import AdminLogsView from './AdminLogsView';
import AdminKritikSaranView from './AdminKritikSaranView';
import PimpinanPengaturanAkunView from './PimpinanPengaturanAkunView';

export default function AdminLayout({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [prefs, setPrefs] = useState({ bahasa: 'id', tema: 'terang', perHalaman: 10 });
  const [profileInfo, setProfileInfo] = useState(null);

  const viewUser = profileInfo ? { ...user, nama_lengkap: profileInfo.nama_lengkap } : user;

  useEffect(() => {
    let cancelled = false;
    adminService
      .getProfile()
      .then((res) => {
        if (cancelled || !res.success || !res.data) return;
        setProfileInfo(res.data);
        if (res.data.preferensi) {
          setPrefs(res.data.preferensi);
        }
      })
      .catch((err) => console.error('Gagal memuat preferensi akun admin:', err));
    return () => {
      cancelled = true;
    };
  }, []);

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'penduduk', label: 'Data Penduduk', icon: Users },
    { id: 'rumah-ibadah', label: 'Data Rumah Ibadah', icon: Building2 },
    { id: 'import', label: 'Import Data (CSV)', icon: UploadCloud },
    { id: 'master', label: 'Master Data', icon: Database },
    { id: 'users', label: 'Pengguna', icon: UserCog },
    { id: 'reports', label: 'Laporan', icon: FileBarChart },
    { id: 'kritik-saran', label: 'Kritik dan Saran', icon: MessageSquare },
    { id: 'logs', label: 'Log Aktivitas', icon: History },
    { id: 'pengaturan-akun', label: 'Pengaturan Akun', icon: Settings }
  ];

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setIsSidebarOpen(false); // close mobile sidebar
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const renderActiveView = () => {
    switch (activeTab) {
      case 'dashboard':
        return <AdminDashboardView setActiveTab={setActiveTab} user={viewUser} prefs={prefs} />;
      case 'penduduk':
        return <AdminPendudukView defaultLimit={prefs.perHalaman} />;
      case 'rumah-ibadah':
        return <AdminRumahIbadahView defaultLimit={prefs.perHalaman} />;
      case 'import':
        return <AdminImportCsvView />;
      case 'master':
        return <AdminMasterDataView />;
      case 'users':
        return <AdminUsersView currentUser={viewUser} />;
      case 'reports':
        return <AdminReportsView />;
      case 'kritik-saran':
        return <AdminKritikSaranView />;
      case 'logs':
        return <AdminLogsView defaultLimit={prefs.perHalaman} />;
      case 'pengaturan-akun':
        return (
          <PimpinanPengaturanAkunView
            user={viewUser}
            prefs={prefs}
            onPrefsSaved={setPrefs}
            onProfileSaved={setProfileInfo}
          />
        );
      default:
        return <AdminDashboardView setActiveTab={setActiveTab} user={viewUser} prefs={prefs} />;
    }
  };

  const activeMenu = menuItems.find(m => m.id === activeTab);

  return (
    <div className={`admin-shell ${prefs.tema === 'gelap' ? 'theme-dark' : ''}`}>
      {/* Mobile Backdrop */}
      {isSidebarOpen && (
        <div
          className="admin-sidebar-backdrop"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside className={`admin-sidebar ${isSidebarOpen ? 'open' : ''}`}>
        {/* Brand Header (Garuda & Judul sesuai ukuran Pimpinan) */}
        <div className="admin-brand-header admin-brand-garuda-header">
          <button
            type="button"
            className="mobile-close-sidebar admin-mobile-close-abs"
            onClick={() => setIsSidebarOpen(false)}
          >
            <X size={20} />
          </button>
          <img
            src={garudaRiImg}
            alt="Garuda Pancasila"
            className="admin-sidebar-garuda"
          />
          <div className="admin-brand-titles">
            <span className="admin-brand-main-title">
              Sistem Informasi
              <br />
              Analitik Data
              <br />
              Kependudukan
            </span>
            <span className="admin-brand-sub-title">
              Berdasarkan Agama dan Rumah Ibadah di Indonesia
            </span>
          </div>
        </div>

        {/* Navigation List */}
        <nav className="admin-nav-list">
          <div className="nav-group-label">MENU UTAMA</div>
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`admin-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => handleTabChange(item.id)}
              >
                <Icon size={18} className="nav-item-icon" />
                <span className="nav-item-label">{item.label}</span>
                {isActive && <div className="active-pill-dot" />}
              </button>
            );
          })}

          <button
            type="button"
            className="admin-nav-item logout-btn"
            onClick={onLogout}
            title="Keluar dari Panel Admin"
          >
            <LogOut size={18} className="nav-item-icon" />
            <span className="nav-item-label">Logout</span>
          </button>
        </nav>

        {/* Sidebar Footer info */}
        <div
          className="admin-sidebar-footer"
          role="button"
          tabIndex={0}
          title="Buka Pengaturan Akun"
          onClick={() => handleTabChange('pengaturan-akun')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleTabChange('pengaturan-akun');
            }
          }}
          style={{ cursor: 'pointer' }}
        >
          <div className="admin-user-card">
            <div className="user-avatar-badge">
              {(viewUser?.nama_lengkap || viewUser?.username || 'A').charAt(0).toUpperCase()}
            </div>
            <div className="user-details-truncate">
              <span className="user-name-title">{viewUser?.nama_lengkap || viewUser?.username}</span>
              <span className="user-role-tag">{viewUser?.role || 'admin'}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="admin-main-wrap">
        {/* Top Header Bar */}
        <header className="admin-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn-toggle-sidebar"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              aria-label="Toggle Navigation"
            >
              <Menu size={20} />
            </button>
            <div className="breadcrumb-box">
              <span className="breadcrumb-root">Admin</span>
              <span className="breadcrumb-sep">/</span>
              <span className="breadcrumb-current">{activeMenu?.label || 'Dashboard'}</span>
            </div>
          </div>

          <div className="topbar-right" />
        </header>

        {/* View Component Body */}
        <main className="admin-page-body">
          {renderActiveView()}
        </main>
      </div>
    </div>
  );
}
