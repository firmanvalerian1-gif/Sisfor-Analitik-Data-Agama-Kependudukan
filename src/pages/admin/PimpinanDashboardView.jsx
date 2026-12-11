// src/pages/admin/PimpinanDashboardView.jsx
import React, { useState, useEffect } from 'react';
import { adminService } from '../../services/adminService';
import { subscribeDataUpdate } from '../../services/dataService';
import {
  LayoutDashboard,
  BarChart2, TrendingUp, Clock, CheckCircle,
  UserCog, Menu, X
} from 'lucide-react';
import garudaRiImg from '../../assets/garuda-hd-clean.png';
import indonesiaSvgPaths from '../../data/indonesiaSvgPaths.json';
import PimpinanLaporanStatistikView from './PimpinanLaporanStatistikView';
import PimpinanVisualisasiDataView from './PimpinanVisualisasiDataView';
import PimpinanAnalisisPrediksiView from './PimpinanAnalisisPrediksiView';
import PimpinanLogAktivitasView from './PimpinanLogAktivitasView';
import PimpinanDashboardHomeView from './PimpinanDashboardHomeView';
import PimpinanPengaturanAkunView from './PimpinanPengaturanAkunView';
import { createTranslator } from './pimpinanI18n';

export default function PimpinanDashboardView({ user, onLogout }) {
  const [activeView, setActiveView] = useState('dashboard'); // 'dashboard' | 'laporan-statistik' | 'visualisasi-data' | 'analisis-prediksi' | 'log-aktivitas' | 'pengaturan-akun'
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  // Preferensi akun (tersimpan di MySQL: users.pref_bahasa / pref_tema / pref_per_halaman)
  const [prefs, setPrefs] = useState({ bahasa: 'id', tema: 'terang', perHalaman: 10 });
  const [profileInfo, setProfileInfo] = useState(null);
  const t = createTranslator(prefs.bahasa);
  const viewUser = profileInfo ? { ...user, nama_lengkap: profileInfo.nama_lengkap } : user;

  const handleSelectView = (view) => {
    setActiveView(view);
    setIsSidebarOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const activeNavLabel = {
    'dashboard': t('navDashboard'),
    'laporan-statistik': t('navLaporan'),
    'visualisasi-data': t('navVisualisasi'),
    'analisis-prediksi': t('navAnalisis'),
    'log-aktivitas': t('navLog'),
    'pengaturan-akun': t('navPengaturan')
  }[activeView] || t('navDashboard');

  useEffect(() => {
    let cancelled = false;
    adminService
      .getProfile()
      .then((res) => {
        if (cancelled || !res.success || !res.data) return;
        setProfileInfo(res.data);
        const rawPrefs = res.data.preferensi || {};
        setPrefs({
          tema: rawPrefs.tema || 'terang',
          perHalaman: rawPrefs.perHalaman || 10,
          bahasa: 'id'
        });
      })
      .catch((err) => console.error('Gagal memuat preferensi akun:', err));
    return () => {
      cancelled = true;
    };
  }, []);

  const [selectedYear, setSelectedYear] = useState(null); // null = will be set from API
  const [selectedWilayah, setSelectedWilayah] = useState('Nasional');
  const [dataSyncTick, setDataSyncTick] = useState(0);

  // Auto-refresh Pimpinan data when Admin saves/updates/deletes/imports data in another tab
  useEffect(() => {
    const unsubscribe = subscribeDataUpdate(() => {
      setDataSyncTick((t) => t + 1);
    });
    return () => unsubscribe();
  }, []);

  // Initialize default year from shared laporan-statistik cache once on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await adminService.getPimpinanLaporanStatistik({ wilayah: 'Nasional' });
        if (cancelled || !res.success || !res.data) return;
        if (res.data.availableYears && res.data.availableYears.length > 0) {
          setSelectedYear((prev) => prev || String(res.data.selectedYear || res.data.availableYears[0]));
        }
      } catch (err) {
        console.error('Failed to initialize pimpinan year:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className={`pimpinan-dashboard-root ${prefs.tema === 'gelap' ? 'theme-dark' : ''}`}>
      {isSidebarOpen && (
        <div
          className="pimpinan-sidebar-backdrop"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ========================================================
          SIDEBAR KIRI (DESAIN HIJAU SESUAI GAMBAR ACUAN)
          ======================================================== */}
      <aside className={`pimpinan-sidebar ${isSidebarOpen ? 'open' : ''}`}>
        {/* Top Garuda Branding */}
        <div className="pimpinan-sidebar-brand">
          <button
            type="button"
            className="pimpinan-mobile-close-btn"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Tutup menu navigasi"
          >
            <X size={20} />
          </button>
          <img
            src={garudaRiImg}
            alt="Garuda Pancasila"
            className="pimpinan-sidebar-garuda"
          />
          <div className="pimpinan-sidebar-titles">
            <span className="pimpinan-sidebar-main-title">
              Sistem Informasi
              <br />
              Analitik Data
              <br />
              Kependudukan
            </span>
            <span className="pimpinan-sidebar-sub-title">
              Berdasarkan Agama dan Rumah Ibadah di Indonesia
            </span>
          </div>
        </div>

        {/* Sidebar Menu Navigation */}
        <nav className="pimpinan-sidebar-nav">
          <div className="pimpinan-nav-group-label">{t('navGroupMain')}</div>
          <button
            type="button"
            className={`pimpinan-nav-btn ${activeView === 'dashboard' ? 'active' : ''}`}
            onClick={() => handleSelectView('dashboard')}
          >
            <LayoutDashboard size={18} />
            <span>{t('navDashboard')}</span>
            {activeView === 'dashboard' && <div className="active-pill-dot" />}
          </button>

          <button
            type="button"
            className={`pimpinan-nav-btn ${activeView === 'laporan-statistik' ? 'active' : ''}`}
            onClick={() => handleSelectView('laporan-statistik')}
          >
            <BarChart2 size={18} />
            <span>{t('navLaporan')}</span>
            {activeView === 'laporan-statistik' && <div className="active-pill-dot" />}
          </button>

          <button
            type="button"
            className={`pimpinan-nav-btn ${activeView === 'visualisasi-data' ? 'active' : ''}`}
            onClick={() => handleSelectView('visualisasi-data')}
          >
            <TrendingUp size={18} />
            <span>{t('navVisualisasi')}</span>
            {activeView === 'visualisasi-data' && <div className="active-pill-dot" />}
          </button>

          <button
            type="button"
            className={`pimpinan-nav-btn ${activeView === 'analisis-prediksi' ? 'active' : ''}`}
            onClick={() => handleSelectView('analisis-prediksi')}
          >
            <CheckCircle size={18} />
            <span>{t('navAnalisis')}</span>
            {activeView === 'analisis-prediksi' && <div className="active-pill-dot" />}
          </button>

          <button
            type="button"
            className={`pimpinan-nav-btn ${activeView === 'log-aktivitas' ? 'active' : ''}`}
            onClick={() => handleSelectView('log-aktivitas')}
          >
            <Clock size={18} />
            <span>{t('navLog')}</span>
            {activeView === 'log-aktivitas' && <div className="active-pill-dot" />}
          </button>

          <button
            type="button"
            className={`pimpinan-nav-btn ${activeView === 'pengaturan-akun' ? 'active' : ''}`}
            onClick={() => handleSelectView('pengaturan-akun')}
          >
            <UserCog size={18} />
            <span>{t('navPengaturan')}</span>
            {activeView === 'pengaturan-akun' && <div className="active-pill-dot" />}
          </button>
        </nav>

        {/* Logout Button */}
        <div className="pimpinan-sidebar-footer">
          <button
            type="button"
            className="pimpinan-nav-btn logout-btn"
            onClick={onLogout}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>{t('navLogout')}</span>
          </button>
        </div>

        {/* Bottom Indonesia Map Silhouette in Sidebar */}
        <div className="pimpinan-sidebar-map-bottom" aria-hidden="true">
          <svg viewBox="15 20 550 210" preserveAspectRatio="xMidYMid meet">
            {indonesiaSvgPaths.slice(0, 16).map((item, idx) => (
              <path
                key={`${item.id ?? 'path'}-${idx}`}
                d={item.path}
                fill="rgba(255, 255, 255, 0.15)"
              />
            ))}
          </svg>
        </div>
      </aside>

      {/* ========================================================
          KONTEN UTAMA DASHBOARD PIMPINAN / LAPORAN STATISTIK / VISUALISASI
          ======================================================== */}
      <main className="pimpinan-main-content">
        <div className="pimpinan-mobile-topbar">
          <button
            type="button"
            className="pimpinan-mobile-menu-btn"
            onClick={() => setIsSidebarOpen((prev) => !prev)}
            aria-label="Toggle Menu Pimpinan"
          >
            <Menu size={20} />
          </button>
          <span className="pimpinan-mobile-topbar-title">Pimpinan / {activeNavLabel}</span>
        </div>
        {activeView === 'laporan-statistik' ? (
          <PimpinanLaporanStatistikView
            perHalaman={prefs.perHalaman}
            user={viewUser}
            selectedYear={selectedYear}
            onYearChange={setSelectedYear}
            selectedWilayah={selectedWilayah}
            onWilayahChange={setSelectedWilayah}
            onOpenAccountSettings={() => setActiveView('pengaturan-akun')}
            syncTick={dataSyncTick}
          />
        ) : activeView === 'visualisasi-data' ? (
          <PimpinanVisualisasiDataView
            user={viewUser}
            selectedYear={selectedYear}
            onYearChange={setSelectedYear}
            selectedWilayah={selectedWilayah}
            onWilayahChange={setSelectedWilayah}
            onOpenAccountSettings={() => setActiveView('pengaturan-akun')}
            syncTick={dataSyncTick}
          />
        ) : activeView === 'analisis-prediksi' ? (
          <PimpinanAnalisisPrediksiView
            user={viewUser}
            selectedYear={selectedYear}
            onYearChange={setSelectedYear}
            selectedWilayah={selectedWilayah}
            onWilayahChange={setSelectedWilayah}
            onOpenAccountSettings={() => setActiveView('pengaturan-akun')}
            syncTick={dataSyncTick}
          />
        ) : activeView === 'log-aktivitas' ? (
          <PimpinanLogAktivitasView
            perHalaman={prefs.perHalaman}
            user={viewUser}
            selectedYear={selectedYear}
            onYearChange={setSelectedYear}
            selectedWilayah={selectedWilayah}
            onWilayahChange={setSelectedWilayah}
            onOpenAccountSettings={() => setActiveView('pengaturan-akun')}
            syncTick={dataSyncTick}
          />
        ) : activeView === 'pengaturan-akun' ? (
          <PimpinanPengaturanAkunView
            user={viewUser}
            prefs={prefs}
            onPrefsSaved={setPrefs}
            onProfileSaved={setProfileInfo}
          />
        ) : (
          <PimpinanDashboardHomeView
            user={viewUser}
            prefs={prefs}
            selectedYear={selectedYear}
            onYearChange={setSelectedYear}
            selectedWilayah={selectedWilayah}
            onWilayahChange={setSelectedWilayah}
            onNavigate={handleSelectView}
            onOpenAccountSettings={() => handleSelectView('pengaturan-akun')}
            syncTick={dataSyncTick}
          />
        )}
      </main>

    </div>
  );
}

