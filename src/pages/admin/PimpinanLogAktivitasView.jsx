// src/pages/admin/PimpinanLogAktivitasView.jsx
import React, { useState, useEffect, useRef } from 'react';
import { adminService } from '../../services/adminService';
import { AdminAnimatedNumber } from './AdminDashboardView';
import { downloadCsvContent } from '../../services/dataService';
import { generatePimpinanLogsPdf } from '../../utils/adminReportPdf';
import garudaRiImg from '../../assets/garuda-hd-clean.png';
import {
  Users,
  User,
  Calendar,
  MapPin,
  FileText,
  Settings,
  Clock,
  List,
  Search,
  Download,
  LayoutGrid,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  AlertCircle
} from 'lucide-react';
import { PROVINCES_GEO } from '../../data/provinceGeo';

function formatLogDateTime(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    const secs = String(d.getSeconds()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${mins}:${secs}`;
  } catch {
    return String(dateStr);
  }
}

function getMenuFromEntity(entity, action) {
  const ent = String(entity || '').toLowerCase();
  const act = String(action || '').toUpperCase();
  if (ent === 'penduduk') return act === 'IMPORT_CSV' ? 'Import Data (CSV)' : 'Data Penduduk';
  if (ent === 'rumah_ibadah') return act === 'IMPORT_CSV' ? 'Import Data (CSV)' : 'Data Rumah Ibadah';
  if (ent === 'kritik_saran') return 'Kritik dan Saran';
  if (ent === 'users' || act === 'CHANGE_PASSWORD') return 'Pengaturan Akun';
  if (ent.startsWith('master')) return 'Master Data';
  if (ent === 'laporan') return 'Laporan Statistik';
  if (ent === 'visualisasi') return 'Visualisasi Data';
  if (ent === 'auth') return 'Dashboard';
  return 'Dashboard';
}

function getReadableActivity(log) {
  if (log.deskripsi) return log.deskripsi;
  const act = String(log.action || '').toUpperCase();
  if (act === 'LOGIN') return 'Masuk ke Sistem (Login)';
  if (act === 'LOGOUT') return 'Keluar dari Sistem (Logout)';
  if (act === 'CHANGE_PASSWORD') return 'Mengubah Kata Sandi Akun';
  if (act === 'RESET_PASSWORD') return 'Mereset Kata Sandi melalui PIN Pemulihan';
  if (act === 'UPDATE_RECOVERY_PIN') return 'Memperbarui PIN Pemulihan Akun';
  if (act === 'CREATE') return `Menambah Data ${log.entity || ''}`;
  if (act === 'UPDATE' || act === 'UPDATE_STATUS') return `Memperbarui Data ${log.entity || ''}`;
  if (act === 'DELETE') return `Menghapus Data ${log.entity || ''}`;
  if (act === 'IMPORT_CSV') return `Mengimpor Data CSV ${log.entity || ''}`;
  return log.action || '-';
}

function isFailedAction(action) {
  const act = String(action || '').toUpperCase();
  return (
    act === 'LOGIN_FAILED' ||
    act === 'ACCOUNT_LOCKED' ||
    act === 'LOGIN_LOCKED' ||
    act === 'RESET_PASSWORD_FAILED' ||
    act === 'RECOVERY_LOCKED'
  );
}

export default function PimpinanLogAktivitasView({
  perHalaman,
  user,
  selectedWilayah: parentWilayah,
  onWilayahChange,
  onOpenAccountSettings,
  syncTick = 0
}) {
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [selectedWilayah, setSelectedWilayah] = useState(parentWilayah || 'Nasional');
  const [distinctYears, setDistinctYears] = useState([]);

  // Table Filters
  const [dateRangePreset, setDateRangePreset] = useState('30D');
  const [filterPengguna, setFilterPengguna] = useState('Semua Pengguna');
  const [filterJenis, setFilterJenis] = useState('Semua Jenis');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState({
    totalAktivitas: 0,
    aktivitasPengguna: 0,
    aktivitasSistem: 0,
    aktivitasHariIni: 0,
    minDate: null,
    maxDate: null
  });
  const [kpiHoverTicks, setKpiHoverTicks] = useState([0, 0, 0, 0]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const exportMenuRef = useRef(null);

  useEffect(() => {
    if (!showExportMenu) return undefined;
    const handleClickOutside = (e) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setShowExportMenu(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setShowExportMenu(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showExportMenu]);

  const bumpKpiTick = (idx) => {
    setKpiHoverTicks((prev) => prev.map((v, i) => (i === idx ? v + 1 : v)));
  };

  const ROWS_PER_PAGE = Number(perHalaman) || 5;

  const computeDateBounds = (preset) => {
    if (!preset || preset === 'ALL') return { startDate: undefined, endDate: undefined };
    const now = new Date();
    const toLocalIsoDate = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };
    if (preset === 'TODAY') {
      const today = toLocalIsoDate(now);
      return { startDate: today, endDate: today };
    }
    if (preset === '7D') {
      const past = new Date(now);
      past.setDate(now.getDate() - 7);
      return { startDate: toLocalIsoDate(past), endDate: toLocalIsoDate(now) };
    }
    if (preset === '30D') {
      const past = new Date(now);
      past.setDate(now.getDate() - 30);
      return { startDate: toLocalIsoDate(past), endDate: toLocalIsoDate(now) };
    }
    return { startDate: undefined, endDate: undefined };
  };

  const loadLogsData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const { startDate, endDate } = computeDateBounds(dateRangePreset);
      const res = await adminService.getLogs({
        page,
        limit: ROWS_PER_PAGE,
        tahun: selectedYear !== 'ALL' ? selectedYear : undefined,
        wilayah: selectedWilayah !== 'Nasional' ? selectedWilayah : undefined,
        pengguna: filterPengguna !== 'Semua Pengguna' ? filterPengguna : undefined,
        action: filterJenis !== 'Semua Jenis' ? filterJenis : undefined,
        search: searchQuery.trim() || undefined,
        startDate,
        endDate
      });

      if (res.success) {
        setLogs(res.data || []);
        setTotal(Number(res.total || 0));
        setTotalPages(Math.max(1, Number(res.totalPages || 1)));
        if (res.stats) {
          setStats(res.stats);
        }
        if (Array.isArray(res.distinctYears) && res.distinctYears.length > 0) {
          setDistinctYears(res.distinctYears);
        }
      } else {
        setLoadError('Gagal memuat data log aktivitas dari server.');
      }
    } catch (err) {
      console.error('Error fetching logs in PimpinanLogAktivitasView:', err);
      setLoadError(err.message || 'Gagal terhubung ke server.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadLogsData();
    })();
    return () => {
      active = false;
    };
  }, [page, selectedYear, selectedWilayah, dateRangePreset, filterPengguna, filterJenis, searchQuery, ROWS_PER_PAGE, syncTick]);

  const fetchFilteredExportRows = async () => {
    const { startDate, endDate } = computeDateBounds(dateRangePreset);
    const res = await adminService.getLogs({
      page: 1,
      limit: 10000,
      tahun: selectedYear !== 'ALL' ? selectedYear : undefined,
      wilayah: selectedWilayah !== 'Nasional' ? selectedWilayah : undefined,
      pengguna: filterPengguna !== 'Semua Pengguna' ? filterPengguna : undefined,
      action: filterJenis !== 'Semua Jenis' ? filterJenis : undefined,
      search: searchQuery.trim() || undefined,
      startDate,
      endDate
    });
    return res.data || logs;
  };

  // Export CSV
  const handleExportCsv = async () => {
    setShowExportMenu(false);
    try {
      const exportRows = await fetchFilteredExportRows();
      if (!exportRows.length) return;

      const headers = ['ID', 'Waktu', 'Pengguna', 'Aktivitas', 'Menu', 'IP Address', 'Status'];
      const csvRows = exportRows.map((row) => [
        row.id,
        `"${formatLogDateTime(row.created_at)}"`,
        `"${row.nama_pengguna || row.username || '-'}"`,
        `"${String(getReadableActivity(row)).replace(/"/g, '""')}"`,
        `"${getMenuFromEntity(row.entity, row.action)}"`,
        `"${row.ip_address || '-'}"`,
        `"${isFailedAction(row.action) ? 'Gagal' : 'Berhasil'}"`
      ]);

      const csvContent = '\uFEFF' + [headers.join(','), ...csvRows.map((r) => r.join(','))].join('\n');
      downloadCsvContent(`Log_Aktivitas_Sistem_${new Date().toISOString().slice(0, 10)}.csv`, csvContent);
    } catch (e) {
      console.error('Export logs error:', e);
      setLoadError(e.message || 'Gagal mengekspor data log aktivitas.');
    }
  };

  // Export PDF
  const handleExportPdf = async () => {
    if (isExportingPdf) return;
    setShowExportMenu(false);
    setIsExportingPdf(true);
    try {
      const exportRows = await fetchFilteredExportRows();
      if (!exportRows.length) return;

      const mappedRows = exportRows.map((row) => ({
        waktu: formatLogDateTime(row.created_at),
        pengguna: row.nama_pengguna || row.username || '-',
        aktivitas: getReadableActivity(row),
        menu: getMenuFromEntity(row.entity, row.action),
        ipAddress: row.ip_address || '-',
        status: isFailedAction(row.action) ? 'Gagal' : 'Berhasil'
      }));

      const rangeLabel = dateRangePreset === 'TODAY'
        ? 'Hari Ini'
        : dateRangePreset === '7D'
        ? '7 Hari Terakhir'
        : dateRangePreset === '30D'
        ? '30 Hari Terakhir'
        : 'Semua Waktu';
      const filterSummary = [
        rangeLabel,
        selectedYear === 'ALL' ? 'Semua Tahun' : `Tahun ${selectedYear}`,
        selectedWilayah || 'Nasional',
        filterPengguna,
        filterJenis
      ].join(' • ');

      await generatePimpinanLogsPdf({
        logsRows: mappedRows,
        stats,
        filterSummary,
        logoSrc: garudaRiImg
      });
    } catch (e) {
      console.error('Export PDF logs error:', e);
      setLoadError(e.message || 'Gagal mengekspor PDF log aktivitas.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Compute visible pagination buttons (up to 5 pages around current page)
  const visiblePageNumbers = () => {
    const pages = [];
    const maxButtons = 5;
    let start = Math.max(1, page - 2);
    let end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start + 1 < maxButtons) {
      start = Math.max(1, end - maxButtons + 1);
    }
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  };

  return (
    <div className="pimpinan-log-aktivitas-container pimp-logs-animated">
      {loadError && (
        <div
          role="alert"
          style={{
            margin: '0 0 16px',
            padding: '12px 16px',
            background: '#FEF2F2',
            color: '#B91C1C',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.86rem'
          }}
        >
          <AlertCircle size={16} />
          <span>{loadError}</span>
        </div>
      )}

      {/* ========================================================
          TOP HEADER BAR (LOG AKTIVITAS)
          ======================================================== */}
      <header className="pimpinan-top-header">
        <div className="pimpinan-title-row">
          <div className="pimpinan-home-icon-badge">
            <FileText size={22} color="#064E3B" />
          </div>
          <div>
            <h1 className="pimpinan-header-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span>Log Aktivitas</span>
              <span className="pimp-log-live-badge" title="Pemantauan log sistem aktif">
                <span className="pimp-log-live-dot" />
                Live
              </span>
            </h1>
            <p className="pimpinan-header-subtitle">
              Riwayat aktivitas sistem secara real-time dan terdokumentasi dengan baik
            </p>
          </div>
        </div>

        <div className="pimpinan-top-controls">
          <div className="pimpinan-select-filter pimpinan-pill-filter">
            <Calendar size={15} color="#064E3B" />
            <span>Tahun:</span>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setPage(1);
              }}
              aria-label="Pilih Tahun"
            >
              <option value="ALL">Semua Tahun</option>
              {Array.from(new Set([...distinctYears, new Date().getFullYear(), 2025, 2024, 2023, 2022, 2021]))
                .sort((a, b) => b - a)
                .map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
            </select>
          </div>

          <div className="pimpinan-select-filter pimpinan-pill-filter">
            <MapPin size={15} color="#064E3B" />
            <span>Wilayah:</span>
            <select
              value={selectedWilayah}
              onChange={(e) => {
                setSelectedWilayah(e.target.value);
                setPage(1);
                if (onWilayahChange) onWilayahChange(e.target.value);
              }}
              aria-label="Pilih Wilayah"
            >
              <option value="Nasional">Nasional</option>
              {PROVINCES_GEO.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div
            className="pimpinan-user-badge"
            role="button"
            tabIndex={0}
            title="Buka Pengaturan Akun"
            onClick={() => onOpenAccountSettings && onOpenAccountSettings()}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && onOpenAccountSettings) {
                e.preventDefault();
                onOpenAccountSettings();
              }
            }}
          >
            <div className="pimpinan-user-avatar">
              <Users size={15} color="#064E3B" />
            </div>
            <div className="pimpinan-user-meta">
              <span className="pimpinan-user-name">
                {user?.nama_lengkap || user?.username || 'Pimpinan Analisis'}
              </span>
              <span className="pimpinan-user-role">
                {user?.role === 'pimpinan' ? 'Pimpinan' : 'Administrator'}
              </span>
            </div>
            <ChevronDown size={15} color="#475569" />
          </div>
        </div>
      </header>

      {/* ========================================================
          ROW 1: 4 SUMMARY KPI CARDS (DIRECT FROM MYSQL ACTIVITY_LOGS)
          ======================================================== */}
      <section className="pimpinan-stats-grid">
        {/* Card 1: Total Aktivitas */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(0)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <FileText size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">Total Aktivitas</span>
            <span className="pimpinan-stat-value">
              {isLoading ? '...' : (
                <AdminAnimatedNumber
                  value={Number(stats.totalAktivitas || 0)}
                  isReady={!isLoading}
                  fallback="0"
                  formatter={(v) => Math.round(v).toLocaleString('id-ID')}
                  replayKey={kpiHoverTicks[0]}
                />
              )}
            </span>
          </div>
          <svg className="pimpinan-pred-spark-watermark" viewBox="0 0 90 54" fill="none" aria-hidden="true">
            <path d="M4 46L26 32L48 38L70 18L88 12V52H4V46Z" fill="#CBD5E1" fillOpacity="0.42" />
          </svg>
        </div>

        {/* Card 2: Aktivitas Pengguna */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(1)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Users size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">Aktivitas Pengguna</span>
            <span className="pimpinan-stat-value">
              {isLoading ? '...' : (
                <AdminAnimatedNumber
                  value={Number(stats.aktivitasPengguna || 0)}
                  isReady={!isLoading}
                  fallback="0"
                  formatter={(v) => Math.round(v).toLocaleString('id-ID')}
                  replayKey={kpiHoverTicks[1]}
                />
              )}
            </span>
          </div>
          <svg className="pimpinan-pred-spark-watermark" viewBox="0 0 90 54" fill="none" aria-hidden="true">
            <path d="M4 46L26 32L48 38L70 18L88 12V52H4V46Z" fill="#CBD5E1" fillOpacity="0.42" />
          </svg>
        </div>

        {/* Card 3: Aktivitas Sistem */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark pimp-log-sys-card"
          onMouseEnter={() => bumpKpiTick(2)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Settings size={24} color="#FFFFFF" className="pimp-log-gear-icon" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">Aktivitas Sistem</span>
            <span className="pimpinan-stat-value">
              {isLoading ? '...' : (
                <AdminAnimatedNumber
                  value={Number(stats.aktivitasSistem || 0)}
                  isReady={!isLoading}
                  fallback="0"
                  formatter={(v) => Math.round(v).toLocaleString('id-ID')}
                  replayKey={kpiHoverTicks[2]}
                />
              )}
            </span>
          </div>
          <svg className="pimpinan-pred-spark-watermark" viewBox="0 0 90 54" fill="none" aria-hidden="true">
            <path d="M4 46L26 32L48 38L70 18L88 12V52H4V46Z" fill="#CBD5E1" fillOpacity="0.42" />
          </svg>
        </div>

        {/* Card 4: Aktivitas Hari Ini */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(3)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Calendar size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">Aktivitas Hari Ini</span>
            <span className="pimpinan-stat-value">
              {isLoading ? '...' : (
                <AdminAnimatedNumber
                  value={Number(stats.aktivitasHariIni || 0)}
                  isReady={!isLoading}
                  fallback="0"
                  formatter={(v) => Math.round(v).toLocaleString('id-ID')}
                  replayKey={kpiHoverTicks[3]}
                />
              )}
            </span>
          </div>
          <svg className="pimpinan-pred-spark-watermark" viewBox="0 0 90 54" fill="none" aria-hidden="true">
            <path d="M4 46L26 32L48 38L70 18L88 12V52H4V46Z" fill="#CBD5E1" fillOpacity="0.42" />
          </svg>
        </div>
      </section>

      {/* ========================================================
          ROW 2: FILTER & SEARCH BAR CARD
          ======================================================== */}
      <section className="pimpinan-logs-filter-card pimp-logs-filter-anim">
        {/* 1. Rentang Waktu */}
        <div className="pimpinan-log-filter-item with-divider is-date-col">
          <div className="log-filter-field-col">
            <div className="log-filter-label-row">
              <Calendar size={15} color="#064E3B" className="log-filter-lead-icon" />
              <span className="log-filter-caption">Rentang Waktu</span>
            </div>
            <select
              value={dateRangePreset}
              onChange={(e) => {
                setDateRangePreset(e.target.value);
                setPage(1);
              }}
              className="log-filter-select"
              aria-label="Filter Rentang Waktu"
            >
              <option value="TODAY">Hari Ini</option>
              <option value="7D">7 Hari Terakhir</option>
              <option value="30D">30 Hari Terakhir</option>
              <option value="ALL">Semua Waktu</option>
            </select>
          </div>
        </div>

        {/* 2. Pengguna */}
        <div className="pimpinan-log-filter-item with-divider">
          <div className="log-filter-field-col">
            <div className="log-filter-label-row">
              <User size={15} color="#064E3B" className="log-filter-lead-icon" />
              <span className="log-filter-caption">Pengguna</span>
            </div>
            <select
              value={filterPengguna}
              onChange={(e) => {
                setFilterPengguna(e.target.value);
                setPage(1);
              }}
              className="log-filter-select"
              aria-label="Filter Pengguna"
            >
              <option value="Semua Pengguna">Semua Pengguna</option>
              <option value="Admin">Admin</option>
              <option value="Pimpinan">Pimpinan</option>
            </select>
          </div>
        </div>

        {/* 3. Jenis Aktivitas */}
        <div className="pimpinan-log-filter-item with-divider">
          <div className="log-filter-field-col">
            <div className="log-filter-label-row">
              <List size={15} color="#064E3B" className="log-filter-lead-icon" />
              <span className="log-filter-caption">Jenis Aktivitas</span>
            </div>
            <select
              value={filterJenis}
              onChange={(e) => {
                setFilterJenis(e.target.value);
                setPage(1);
              }}
              className="log-filter-select"
              aria-label="Filter Jenis Aktivitas"
            >
              <option value="Semua Jenis">Semua Jenis</option>
              <option value="AUTENTIKASI">Login &amp; Logout</option>
              <option value="CHANGE_PASSWORD">Ubah Kata Sandi</option>
              <option value="KELOLA_DATA">Kelola Data (Semua Perubahan)</option>
              <option value="CREATE">Tambah Data</option>
              <option value="PERBARUI_DATA">Perbarui Data</option>
              <option value="DELETE">Hapus Data</option>
              <option value="IMPORT_CSV">Impor Data CSV</option>
              <option value="KEAMANAN">Keamanan (Gagal Login / Akun Terkunci)</option>
            </select>
          </div>
        </div>

        {/* 4. Search Input & Export Button */}
        <div className="pimpinan-log-search-actions">
          <div className="log-filter-field-col" style={{ flex: 1 }}>
            <div className="log-filter-label-row">
              <Search size={14} color="#064E3B" className="log-filter-lead-icon" />
              <span className="log-filter-caption">Pencarian</span>
            </div>
            <div className="pimpinan-log-search-row">
              <div className="pimpinan-log-search-box">
                <Search size={15} color="#64748B" style={{ flexShrink: 0 }} />
                <input
                  type="text"
                  placeholder="Cari aktivitas..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div ref={exportMenuRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="pimpinan-log-export-btn pimp-log-export-btn"
                  disabled={isExportingPdf}
                  onClick={() => setShowExportMenu((prev) => !prev)}
                >
                  <Download size={15} />
                  <span>{isExportingPdf ? 'Menyiapkan PDF...' : 'Ekspor'}</span>
                  <ChevronDown size={14} />
                </button>
                {showExportMenu && (
                  <div className="pimpinan-vis-export-dropdown pimp-vis-dropdown-anim">
                    <button type="button" onClick={handleExportCsv}>
                      Unduh Log (.CSV)
                    </button>
                    <button type="button" onClick={handleExportPdf} disabled={isExportingPdf}>
                      Cetak / Simpan PDF Log
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          ROW 3: LOG AKTIVITAS MAIN TABLE CARD
          ======================================================== */}
      <section className="pimpinan-logs-main-card pimp-logs-table-card">
        <div className="pimpinan-logs-table-responsive">
          <table className="pimpinan-logs-full-table">
            <thead>
              <tr>
                <th>
                  <div className="log-th-inner">
                    <Clock size={15} />
                    <span>Waktu</span>
                  </div>
                </th>
                <th>
                  <div className="log-th-inner">
                    <User size={15} />
                    <span>Pengguna</span>
                  </div>
                </th>
                <th>
                  <div className="log-th-inner">
                    <FileText size={15} />
                    <span>Aktivitas</span>
                  </div>
                </th>
                <th>
                  <div className="log-th-inner">
                    <LayoutGrid size={15} />
                    <span>Menu</span>
                  </div>
                </th>
                <th style={{ textAlign: 'center' }}>
                  <div className="log-th-inner" style={{ justifyContent: 'center' }}>
                    <MapPin size={15} />
                    <span>IP Address</span>
                  </div>
                </th>
                <th style={{ textAlign: 'center' }}>
                  <div className="log-th-inner" style={{ justifyContent: 'center' }}>
                    <CheckCircle2 size={15} />
                    <span>Status</span>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody key={`${page}-${selectedYear}-${selectedWilayah}-${dateRangePreset}-${filterPengguna}-${filterJenis}-${searchQuery}-${logs.length}`}>
              {isLoading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: '#64748B' }}>
                    Memuat riwayat aktivitas dari database...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: '#94A3B8' }}>
                    Tidak ada aktivitas yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                logs.map((log, rowIdx) => {
                  const failed = isFailedAction(log.action);
                  return (
                    <tr
                      key={log.id}
                      className={`pimp-log-row ${failed ? 'is-failed-row' : 'is-success-row'}`}
                      style={{ '--row-idx': rowIdx }}
                    >
                      <td className="log-td-time">{formatLogDateTime(log.created_at)}</td>
                      <td className="log-td-user">{log.nama_pengguna || log.username || '-'}</td>
                      <td className="log-td-activity">{getReadableActivity(log)}</td>
                      <td className="log-td-menu">{getMenuFromEntity(log.entity, log.action)}</td>
                      <td className="log-td-ip">{log.ip_address || '-'}</td>
                      <td style={{ textAlign: 'center' }}>
                        {failed ? (
                          <span className="log-status-pill failed">
                            <XCircle size={14} />
                            <span>Gagal</span>
                          </span>
                        ) : (
                          <span className="log-status-pill success">
                            <CheckCircle2 size={14} />
                            <span>Berhasil</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer Pagination */}
        <div className="pimpinan-logs-footer-bar">
          <span className="pagination-info">
            Menampilkan {total === 0 ? 0 : (page - 1) * ROWS_PER_PAGE + 1}–
            {Math.min(page * ROWS_PER_PAGE, total)} dari {total.toLocaleString('id-ID')} data
          </span>

          <div className="pagination-pages">
            <button
              type="button"
              className="page-nav-btn"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Halaman Sebelumnya"
            >
              <ChevronLeft size={14} />
            </button>
            {visiblePageNumbers().map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                className={`page-btn ${page === pageNum ? 'active' : ''}`}
                onClick={() => setPage(pageNum)}
              >
                {pageNum}
              </button>
            ))}
            <button
              type="button"
              className="page-nav-btn"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Halaman Berikutnya"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
