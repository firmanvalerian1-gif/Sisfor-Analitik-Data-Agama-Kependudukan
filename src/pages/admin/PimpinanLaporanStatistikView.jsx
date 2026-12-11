// src/pages/admin/PimpinanLaporanStatistikView.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { adminService } from '../../services/adminService';
import { AdminAnimatedNumber } from './AdminDashboardView';
import { downloadCsvContent } from '../../services/dataService';
import { generatePimpinanLaporanStatistikPdf } from '../../utils/adminReportPdf';
import garudaRiImg from '../../assets/garuda-hd-clean.png';
import {
  Users,
  Building2,
  Calendar,
  MapPin,
  BarChart2,
  Download,
  Eye,
  ArrowRight,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  List,
  Landmark,
  AlertCircle
} from 'lucide-react';
import indonesiaSvgPaths from '../../data/indonesiaSvgPaths.json';
import { PROVINCES_GEO } from '../../data/provinceGeo';
import {
  PimpinanLeafletMap,
  usePimpinanMapZoom
} from './PimpinanCharts';

const AGAMA_COLORS = {
  Islam: '#065F46',
  Kristen: '#0284C7',
  Katolik: '#10B981',
  Hindu: '#F59E0B',
  Buddha: '#EC4899',
  Konghucu: '#4F46E5'
};

const TREND_SERIES_CONFIG = [
  { key: 'Islam', label: 'Islam', color: '#064E3B' },
  { key: 'Kristen', label: 'Kristen', color: '#0284C7' },
  { key: 'Katolik', label: 'Katolik', color: '#10B981' },
  { key: 'Hindu', label: 'Hindu', color: '#F59E0B' },
  { key: 'Buddha', label: 'Buddha', color: '#38BDF8' },
  { key: 'Konghucu', label: 'Konghucu', color: '#4F46E5' }
];

const MAP_COLOR_TIERS = [
  { label: '> 75%', min: 75, color: '#064E3B' },
  { label: '50% – 75%', min: 50, color: '#059669' },
  { label: '25% – 50%', min: 25, color: '#10B981' },
  { label: '10% – 25%', min: 10, color: '#34D399' },
  { label: '< 10%', min: 0, color: '#6EE7B7' }
];

function getMapColorForPct(pct) {
  const val = Number(pct) || 0;
  if (val > 95) return '#22C55E';
  if (val >= 80) return '#3B82F6';
  if (val >= 60) return '#FACC15';
  if (val >= 40) return '#FB923C';
  return '#A855F7';
}

function formatDecId(val, digits = 1) {
  return Number(val || 0).toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

export default function PimpinanLaporanStatistikView({
  perHalaman,
  user,
  selectedYear: parentYear,
  onYearChange,
  selectedWilayah: parentWilayah,
  onWilayahChange,
  onOpenAccountSettings,
  syncTick = 0
}) {
  const [selectedYear, setSelectedYear] = useState(parentYear || '2025');
  const [selectedWilayah, setSelectedWilayah] = useState(parentWilayah || 'Nasional');
  const [mapProvinsi, setMapProvinsi] = useState('Semua Provinsi');
  const [mapYear, setMapYear] = useState(parentYear || '2025');
  const [mapAgama, setMapAgama] = useState('Islam');

  const [reportData, setReportData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  // Interactive states
  const [hoveredYearPoint, setHoveredYearPoint] = useState(null);
  const [hoveredTrendAgama, setHoveredTrendAgama] = useState(null);
  const [pinnedTrendAgama, setPinnedTrendAgama] = useState(null);
  const [hoveredMiniAgama, setHoveredMiniAgama] = useState(null);
  const [hoveredWorship, setHoveredWorship] = useState(null);
  const [pinnedWorship, setPinnedWorship] = useState(null);
  const [kpiHoverTicks, setKpiHoverTicks] = useState([0, 0, 0]);
  const [donutSweep, setDonutSweep] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 1
      : 0
  );
  const [hoveredMapProv, setHoveredMapProv] = useState(null);
  const [mapTooltipPos, setMapTooltipPos] = useState({ x: 0, y: 0 });
  const [tablePage, setTablePage] = useState(1);
  const [detailProvinceModal, setDetailProvinceModal] = useState(null);
  const [showTrendDetailModal, setShowTrendDetailModal] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const exportMenuRef = useRef(null);
  const mapZoom = usePimpinanMapZoom();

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

  const loadLaporanData = async (yr, wil, mYr, mProv) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await adminService.getPimpinanLaporanStatistik({
        tahun: yr,
        wilayah: wil,
        mapTahun: mYr,
        mapProvinsi: mProv
      });
      if (res.success && res.data) {
        setReportData(res.data);
        if (!yr && res.data.selectedYear) {
          const defaultYr = String(res.data.selectedYear);
          setSelectedYear(defaultYr);
          setMapYear(defaultYr);
        }
      } else {
        setLoadError('Gagal memuat data laporan statistik dari server.');
      }
    } catch (err) {
      console.error('Error loading pimpinan laporan statistik:', err);
      setLoadError(err.message || 'Gagal terhubung ke server.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadLaporanData(selectedYear, selectedWilayah, mapYear, mapProvinsi);
    })();
    return () => {
      active = false;
    };
  }, [selectedYear, selectedWilayah, mapYear, mapProvinsi, syncTick]);

  const handleTopYearChange = (yr) => {
    setSelectedYear(yr);
    setMapYear(yr);
    if (onYearChange) onYearChange(yr);
  };

  const handleTopWilayahChange = (wil) => {
    setSelectedWilayah(wil);
    setTablePage(1);
    if (onWilayahChange) onWilayahChange(wil);
  };

  const availableYears = reportData?.availableYears?.length
    ? reportData.availableYears
    : [2026, 2025, 2024, 2023, 2022, 2021];

  const summary = reportData?.summary || null;
  const agamaList = useMemo(() => {
    const filtered = (reportData?.agamaDistribution || []).filter((a) => a.agama !== 'Lainnya');
    return filtered.reduce(
      (acc, item) => {
        const pct = Number(item.percentage) || 0;
        acc.items.push({ ...item, pct, prevPct: acc.running });
        acc.running += pct;
        return acc;
      },
      { items: [], running: 0 }
    ).items;
  }, [reportData]);
  const worshipStats = useMemo(() => {
    const list = reportData?.worshipHouseStats || [];
    return list.reduce(
      (acc, item) => {
        const pct = Number(item.percentage) || 0;
        acc.items.push({ ...item, pct, prevPct: acc.running });
        acc.running += pct;
        return acc;
      },
      { items: [], running: 0 }
    ).items;
  }, [reportData]);

  useEffect(() => {
    if (isLoading || (agamaList.length === 0 && worshipStats.length === 0)) return undefined;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      const t = window.setTimeout(() => setDonutSweep(1), 16);
      return () => window.clearTimeout(t);
    }

    let rafId;
    const duration = 900;
    const startTime = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDonutSweep(eased);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isLoading, agamaList.length, worshipStats.length, selectedYear, selectedWilayah]);

  const rasioNumeric =
    summary?.totalPenduduk && summary?.totalRumahIbadah && Number(summary.totalRumahIbadah) > 0
      ? Math.round(Number(summary.totalPenduduk) / Number(summary.totalRumahIbadah))
      : null;
  const activeWorship = hoveredWorship || pinnedWorship;
  const focusedTrendAgama = hoveredTrendAgama || pinnedTrendAgama;
  const trendSeries = reportData?.religionTrendSeries || [];
  const allMapProvinces = reportData?.allMapProvinces || [];
  const provinceTableData = reportData?.provinceTableData || [];

  // Map lookup by province name
  const provinceMapByName = useMemo(() => {
    const map = {};
    for (const p of allMapProvinces) {
      map[p.provinsi] = p;
    }
    return map;
  }, [allMapProvinces]);

  // Pagination for Ringkasan Statistik per Provinsi
  const totalPages = Math.max(1, Math.ceil(provinceTableData.length / ROWS_PER_PAGE));
  const paginatedProvinces = useMemo(() => {
    const start = (tablePage - 1) * ROWS_PER_PAGE;
    return provinceTableData.slice(start, start + ROWS_PER_PAGE);
  }, [provinceTableData, tablePage]);

  // CSV & PDF Download for Ringkasan Statistik per Provinsi
  const handleDownloadLaporan = () => {
    setShowExportMenu(false);
    if (!provinceTableData.length) return;
    const headers = [
      'No',
      'Kode Wilayah',
      'Provinsi',
      'Gugus Wilayah',
      'Tahun',
      'Total Penduduk (Jiwa)',
      'Jumlah Rumah Ibadah (Unit)',
      'Rasio (Jiwa/Rumah Ibadah)',
      'Islam (%)',
      'Kristen (%)',
      'Katolik (%)',
      'Hindu (%)',
      'Buddha (%)',
      'Konghucu (%)'
    ];
    const rows = provinceTableData.map((row) => [
      row.no,
      `"${row.kode_wilayah}"`,
      `"${row.provinsi}"`,
      `"${row.gugus_wilayah || ''}"`,
      selectedYear,
      row.totalPenduduk,
      row.totalRumahIbadah,
      `"${row.rasioFormatted}"`,
      row.agamaPercentages?.Islam ?? 0,
      row.agamaPercentages?.Kristen ?? 0,
      row.agamaPercentages?.Katolik ?? 0,
      row.agamaPercentages?.Hindu ?? 0,
      row.agamaPercentages?.Buddha ?? 0,
      row.agamaPercentages?.Konghucu ?? 0
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadCsvContent(`Laporan_Statistik_Provinsi_${selectedYear}.csv`, csvContent);
  };

  const handleDownloadPdfLaporan = async () => {
    setShowExportMenu(false);
    if (isExportingPdf || !provinceTableData.length) return;
    setIsExportingPdf(true);
    try {
      const wilayahLabel =
        selectedWilayah === 'Nasional'
          ? 'Indonesia'
          : PROVINCES_GEO.find((p) => String(p.id) === String(selectedWilayah))?.name || 'Wilayah';
      await generatePimpinanLaporanStatistikPdf({
        selectedYear,
        wilayahLabel,
        summary,
        agamaList,
        worshipStats,
        provinceTableData,
        logoSrc: garudaRiImg
      });
    } catch (err) {
      console.error('Export PDF Laporan Statistik error:', err);
      setLoadError(err?.message || 'Gagal mengunduh PDF Laporan Statistik.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const trendScaleMax = useMemo(() => {
    if (selectedWilayah === 'Nasional' || !trendSeries.length) return 250;
    const vals = trendSeries.flatMap((pt) => [
      Number(pt.IslamJuta) || 0,
      Number(pt.KristenJuta) || 0,
      Number(pt.KatolikJuta) || 0,
      Number(pt.HinduJuta) || 0,
      Number(pt.BuddhaJuta) || 0,
      Number(pt.KonghucuJuta) || 0
    ]);
    const peak = Math.max(0, ...vals);
    if (peak <= 1) return 1;
    if (peak <= 5) return 5;
    if (peak <= 10) return 10;
    if (peak <= 25) return 25;
    if (peak <= 50) return 50;
    if (peak <= 100) return 100;
    return Math.ceil(peak / 50) * 50;
  }, [selectedWilayah, trendSeries]);

  const trendYTicks = useMemo(() => {
    const ticks = [];
    for (let i = 5; i >= 0; i--) {
      const val = (trendScaleMax * i) / 5;
      ticks.push(Number.isInteger(val) ? String(val) : val.toFixed(1).replace('.', ','));
    }
    return ticks;
  }, [trendScaleMax]);

  // Visual Y coordinate helper for the multi-line religion chart:
  // Maps national values cleanly while scaling linearly when filtered to a province
  const getChartY = (jutaVal, idxInMinor = 0) => {
    const val = Math.max(0, Number(jutaVal) || 0);
    if (selectedWilayah !== 'Nasional') {
      const ratio = Math.min(1, val / Math.max(0.1, trendScaleMax));
      return 152 - ratio * 130;
    }
    // SVG height = 175, top = 15, bottom = 155 (usable height = 140)
    if (val >= 40) {
      // Map 40..260 Juta to y = 110..18
      const ratio = Math.min(1, (val - 40) / 220);
      return 110 - ratio * 90;
    }
    // For smaller populations (0..25 Juta), spread cleanly between y = 114 and y = 150
    if (val >= 12) return 114; // Kristen (~18.47 Juta)
    if (val >= 6) return 126;  // Katolik (~8.14 Juta)
    if (val >= 3) return 135;  // Hindu (~4.78 Juta)
    if (val >= 1) return 143;  // Buddha (~1.99 Juta)
    return 150 - idxInMinor;   // Konghucu (~0.08 Juta)
  };

  const handleMapMouseMove = (e, provPath) => {
    const svgEl = e.currentTarget.closest('.pimpinan-map-canvas-wrap');
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const provStats = provinceMapByName[provPath.name];
    setMapTooltipPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    });
    setHoveredMapProv(
      provStats || {
        provinsi: provPath.name,
        totalPenduduk: 0,
        totalRumahIbadah: 0,
        rasioFormatted: '-',
        agamaPercentages: { Islam: 0 }
      }
    );
  };

  return (
    <div className="pimpinan-laporan-container pimpinan-laporan-animated">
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
          TOP HEADER BAR (LAPORAN STATISTIK)
          ======================================================== */}
      <header className="pimpinan-top-header">
        <div className="pimpinan-title-row">
          <div className="pimpinan-home-icon-badge">
            <BarChart2 size={22} color="#064E3B" />
          </div>
          <div>
            <h1 className="pimpinan-header-title">Laporan Statistik</h1>
            <p className="pimpinan-header-subtitle">
              Analisis data kependudukan berdasarkan agama dan rumah ibadah di Indonesia
            </p>
          </div>
        </div>

        <div className="pimpinan-top-controls">
          {/* Date Range / Year Filter */}
          <div className="pimpinan-select-filter">
            <Calendar size={15} color="#064E3B" />
            <select
              value={selectedYear}
              onChange={(e) => handleTopYearChange(e.target.value)}
              aria-label="Pilih Periode Tahun"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  1 Jan {yr} - 31 Des {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Wilayah / Provinsi Filter */}
          <div className="pimpinan-select-filter">
            <MapPin size={15} color="#064E3B" />
            <select
              value={selectedWilayah}
              onChange={(e) => handleTopWilayahChange(e.target.value)}
              aria-label="Pilih Wilayah"
            >
              <option value="Nasional">Seluruh Indonesia</option>
              {PROVINCES_GEO.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* User Profile Pill */}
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
            <div className="pimpinan-user-avatar" style={{ background: '#064E3B' }}>
              <Users size={15} color="#FFFFFF" />
            </div>
            <div className="pimpinan-user-meta">
              <span className="pimpinan-user-name">
                {user?.nama_lengkap || user?.username || 'Pimpinan'}
              </span>
              <span className="pimpinan-user-role">
                {user?.role === 'pimpinan' ? 'Pimpinan' : 'Administrator'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* ========================================================
          ROW 1: 4 SUMMARY KPI CARDS
          ======================================================== */}
      <section className="pimpinan-stats-grid">
        {/* Card 1: Total Penduduk Indonesia */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(0)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Users size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">Total Penduduk Indonesia</span>
            <span className="pimpinan-stat-value">
              {isLoading ? '...' : (
                <AdminAnimatedNumber
                  value={summary?.totalPenduduk !== undefined ? Number(summary.totalPenduduk) : null}
                  isReady={summary?.totalPenduduk !== undefined}
                  fallback={summary?.totalPendudukFormatted || '-'}
                  formatter={(v) =>
                    v >= 1_000_000
                      ? `${formatDecId(v / 1_000_000, 2)} Juta Jiwa`
                      : `${Math.round(v).toLocaleString('id-ID')} Jiwa`
                  }
                  replayKey={kpiHoverTicks[0]}
                />
              )}
            </span>
            {summary && !isLoading && (
              <span
                className={`pimpinan-stat-growth ${summary.pendudukGrowth !== null && Number(summary.pendudukGrowth) < 0 ? 'negative' : 'positive'}`}
                title={`Total aktual database: ${Number(summary.totalPenduduk || 0).toLocaleString('id-ID')} Jiwa`}
              >
                {summary.pendudukGrowth !== null
                  ? `${Number(summary.pendudukGrowth) < 0 ? '↓ -' : '↑ '}${formatDecId(Math.abs(summary.pendudukGrowth), 2)}% dari tahun lalu`
                  : `Data Tahun ${selectedYear}`}
              </span>
            )}
          </div>
          {/* Watermark People Silhouette */}
          <svg
            className="pimpinan-card-watermark-svg"
            viewBox="0 0 64 56"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="20" cy="14" r="6" fill="#CBD5E1" fillOpacity="0.45" />
            <path d="M12 28C12 23.5 15.5 21 20 21C24.5 21 28 23.5 28 28V48H12V28Z" fill="#CBD5E1" fillOpacity="0.45" />
            <circle cx="34" cy="11" r="6.5" fill="#94A3B8" fillOpacity="0.38" />
            <path d="M25 26C25 21 29 18.5 34 18.5C39 18.5 43 21 43 26V48H25V26Z" fill="#94A3B8" fillOpacity="0.38" />
            <circle cx="48" cy="14" r="6" fill="#CBD5E1" fillOpacity="0.45" />
            <path d="M40 28C40 23.5 43.5 21 48 21C52.5 21 56 23.5 56 28V48H40V28Z" fill="#CBD5E1" fillOpacity="0.45" />
          </svg>
        </div>

        {/* Card 2: Jumlah Rumah Ibadah */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(1)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Landmark size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">Jumlah Rumah Ibadah</span>
            <span className="pimpinan-stat-value">
              {isLoading ? '...' : (
                <AdminAnimatedNumber
                  value={summary?.totalRumahIbadah !== undefined ? Number(summary.totalRumahIbadah) : null}
                  isReady={summary?.totalRumahIbadah !== undefined}
                  fallback={summary?.totalRumahIbadahFormatted || '-'}
                  formatter={(v) => `${Math.round(v).toLocaleString('id-ID')} Unit`}
                  replayKey={kpiHoverTicks[1]}
                />
              )}
            </span>
            {summary && !isLoading && (
              <span className={`pimpinan-stat-growth ${summary.rumahGrowth !== null && Number(summary.rumahGrowth) < 0 ? 'negative' : 'positive'}`}>
                {summary.rumahGrowth !== null
                  ? `${Number(summary.rumahGrowth) < 0 ? '↓ -' : '↑ '}${formatDecId(Math.abs(summary.rumahGrowth), 2)}% dari tahun lalu`
                  : `Data Tahun ${selectedYear}`}
              </span>
            )}
          </div>
          {/* Watermark Mosque Silhouette */}
          <svg
            className="pimpinan-card-watermark-svg"
            viewBox="0 0 72 56"
            fill="none"
            aria-hidden="true"
          >
            <path d="M36 8C24 14 20 22 20 30H52C52 22 48 14 36 8Z" fill="#CBD5E1" fillOpacity="0.45" />
            <rect x="16" y="30" width="40" height="22" rx="2" fill="#CBD5E1" fillOpacity="0.45" />
            <rect x="58" y="14" width="6" height="38" rx="1" fill="#94A3B8" fillOpacity="0.38" />
            <path d="M61 8L57 14H65L61 8Z" fill="#94A3B8" fillOpacity="0.38" />
            <path d="M31 52V40C31 37 33.2 35 36 35C38.8 35 41 37 41 40V52H31Z" fill="#FFFFFF" fillOpacity="0.7" />
          </svg>
        </div>

        {/* Card 3: Distribusi Penduduk per Agama */}
        <div className="pimpinan-stat-card pimpinan-card-donut">
          <div className="pimpinan-stat-header-sub">
            <span>Distribusi Penduduk per Agama</span>
          </div>
          <div className="pimpinan-donut-container">
            {isLoading ? (
              <div style={{ textAlign: 'center', padding: '14px 0', color: '#64748B', fontSize: '0.8rem' }}>
                Memuat...
              </div>
            ) : (
              <>
                <div className="pimpinan-donut-svg-wrap">
                  <svg width="78" height="78" viewBox="0 0 42 42" className="pimpinan-donut-circle">
                    <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#E2E8F0" strokeWidth="6.2" />
                    {agamaList.map((seg) => {
                      const drawnPct = Math.max(0, Math.min(seg.pct, donutSweep * 100 - seg.prevPct));
                      const isFocused = hoveredMiniAgama === seg.agama;
                      const isDimmed = hoveredMiniAgama !== null && !isFocused;
                      return (
                        <circle
                          key={seg.agama}
                          cx="21"
                          cy="21"
                          r="15.915"
                          fill="transparent"
                          stroke={AGAMA_COLORS[seg.agama] || '#059669'}
                          strokeWidth={isFocused ? '7.6' : '6.2'}
                          strokeDasharray={`${drawnPct} ${Math.max(0, 100 - drawnPct)}`}
                          strokeDashoffset={100 - seg.prevPct + 25}
                          className={`pimp-lap-mini-slice ${isDimmed ? 'is-dimmed' : ''}`}
                          onMouseEnter={() => setHoveredMiniAgama(seg.agama)}
                          onMouseLeave={() => setHoveredMiniAgama(null)}
                        />
                      );
                    })}
                  </svg>
                </div>

                <div className="pimpinan-donut-legend">
                  {agamaList.slice(0, 6).map((item) => {
                    const isFocused = hoveredMiniAgama === item.agama;
                    const isDimmed = hoveredMiniAgama !== null && !isFocused;
                    return (
                      <div
                        key={item.agama}
                        className={`pimpinan-legend-item pimp-lap-mini-leg ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                        onMouseEnter={() => setHoveredMiniAgama(item.agama)}
                        onMouseLeave={() => setHoveredMiniAgama(null)}
                        title={`${item.agama}: ${Number(item.total || 0).toLocaleString('id-ID')} Jiwa`}
                      >
                        <span
                          className="legend-dot"
                          style={{ backgroundColor: AGAMA_COLORS[item.agama] || '#059669' }}
                        />
                        <span className="legend-name">{item.agama}</span>
                        <span className="legend-pct">{formatDecId(item.percentage, 1)}%</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Card 4: Rasio Kecukupan Rumah Ibadah */}
        <div
          className="pimpinan-stat-card"
          onMouseEnter={() => bumpKpiTick(2)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Building2 size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info">
            <span className="pimpinan-stat-label">Rasio Kecukupan Rumah Ibadah</span>
            <span className="pimpinan-stat-value">
              {isLoading ? '...' : (
                <AdminAnimatedNumber
                  value={rasioNumeric}
                  isReady={rasioNumeric !== null}
                  fallback={summary?.rasioKecukupanFormatted || '-'}
                  formatter={(v) => `1 : ${Math.round(v).toLocaleString('id-ID')}`}
                  replayKey={kpiHoverTicks[2]}
                />
              )}
            </span>
            <div className="pimpinan-status-badge-wrap">
              <span className="pimpinan-status-pill">
                {summary?.statusKecukupan || 'Dalam Batas Normal'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          ROW 2: TREN PENDUDUK BERDASARKAN AGAMA + PETA SEBARAN
          ======================================================== */}
      <section className="pimpinan-charts-grid pimpinan-laporan-row2-grid">
        {/* Left Panel: Tren Jumlah Penduduk Berdasarkan Agama */}
        <div className="pimpinan-panel-card pimp-lap-trend-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <BarChart2 size={18} color="#FFFFFF" />
              <span>Tren Jumlah Penduduk Berdasarkan Agama</span>
            </div>
            <button
              type="button"
              className="pimpinan-header-link-btn"
              onClick={() => setShowTrendDetailModal(true)}
            >
              <span>Lihat Detail</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="pimpinan-panel-body">
            {/* 6-Religion Interactive Legend */}
            <div className="pimpinan-chart-legend pimp-lap-trend-legend">
              {TREND_SERIES_CONFIG.map((cfg) => {
                const isFocused = focusedTrendAgama === cfg.key;
                const isDimmed = focusedTrendAgama !== null && !isFocused;
                return (
                  <button
                    key={cfg.key}
                    type="button"
                    style={{ '--leg-color': cfg.color }}
                    className={`legend-key pimp-lap-trend-leg ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                    onMouseEnter={() => setHoveredTrendAgama(cfg.key)}
                    onMouseLeave={() => setHoveredTrendAgama(null)}
                    onClick={() => setPinnedTrendAgama((prev) => (prev === cfg.key ? null : cfg.key))}
                    title={`Hover atau klik untuk menyorot tren ${cfg.label}`}
                  >
                    <span className="key-dot" style={{ backgroundColor: cfg.color }} />
                    <span>{cfg.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Multi-line Chart SVG */}
            <div className="pimpinan-trend-chart-wrap" style={{ position: 'relative' }}>
              <div className="pimpinan-y-axis-title">Juta Jiwa</div>
              <div className="pimpinan-bars-scale-y" style={{ height: '165px', paddingBottom: '18px' }}>
                {trendYTicks.map((tickLabel, idx) => (
                  <span key={`y-tick-${idx}`}>{tickLabel}</span>
                ))}
              </div>

              <div
                className="pimpinan-line-points-canvas"
                style={{ position: 'relative', height: '185px' }}
                onMouseLeave={() => setHoveredYearPoint(null)}
              >
                <svg
                  key={`${selectedYear}-${selectedWilayah}-${trendSeries.length}`}
                  viewBox="0 0 380 165"
                  className="pimpinan-line-svg pimp-lap-trend-svg"
                  style={{ height: '160px' }}
                  preserveAspectRatio="none"
                >
                  <defs>
                    {TREND_SERIES_CONFIG.map((cfg) => (
                      <linearGradient
                        key={`grad-${cfg.key}`}
                        id={`pimpTrendArea-${cfg.key}`}
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="0%" stopColor={cfg.color} stopOpacity="0.22" />
                        <stop offset="100%" stopColor={cfg.color} stopOpacity="0.01" />
                      </linearGradient>
                    ))}
                  </defs>

                  {/* Horizontal Grid Lines */}
                  {[22, 48, 74, 100, 126, 152].map((gy) => (
                    <line
                      key={gy}
                      x1="0"
                      y1={gy}
                      x2="380"
                      y2={gy}
                      stroke="#F1F5F9"
                      strokeWidth="1"
                    />
                  ))}

                  {/* Shaded vertical band & guide line for hovered year */}
                  {hoveredYearPoint && trendSeries.length > 0 && (() => {
                    const hIdx = trendSeries.findIndex((p) => String(p.tahun) === String(hoveredYearPoint.tahun));
                    if (hIdx < 0) return null;
                    const stepX = (380 - 66) / Math.max(1, trendSeries.length - 1);
                    const hx = 33 + hIdx * stepX;
                    return (
                      <g className="pimp-lap-hover-guide">
                        <rect
                          x={hx - stepX * 0.32}
                          y="10"
                          width={stepX * 0.64}
                          height="146"
                          rx="6"
                          fill="#10B981"
                          fillOpacity="0.07"
                        />
                        <line
                          x1={hx}
                          y1="14"
                          x2={hx}
                          y2="156"
                          stroke="#059669"
                          strokeWidth="1.2"
                          strokeDasharray="3 3"
                          strokeOpacity="0.55"
                        />
                      </g>
                    );
                  })()}

                  {/* Soft Area Fill under Active Religion (or Islam by default) */}
                  {trendSeries.length > 1 && (() => {
                    const activeKey = focusedTrendAgama || 'Islam';
                    const activeIdx = TREND_SERIES_CONFIG.findIndex((c) => c.key === activeKey);
                    if (activeIdx < 0) return null;
                    const firstX = 33;
                    const lastX = 33 + (trendSeries.length - 1) * ((380 - 66) / Math.max(1, trendSeries.length - 1));
                    const linePts = trendSeries
                      .map((pt, idx) => {
                        const x = 33 + idx * ((380 - 66) / Math.max(1, trendSeries.length - 1));
                        const y = getChartY(pt[`${activeKey}Juta`], activeIdx);
                        return `${x},${y}`;
                      })
                      .join(' ');
                    return (
                      <polygon
                        key={`area-${activeKey}`}
                        points={`${firstX},152 ${linePts} ${lastX},152`}
                        fill={`url(#pimpTrendArea-${activeKey})`}
                        className="pimp-lap-trend-area"
                      />
                    );
                  })()}

                  {/* Lines & Points for each of the 6 religions */}
                  {TREND_SERIES_CONFIG.map((cfg, rIdx) => {
                    if (!trendSeries.length) return null;
                    const points = trendSeries
                      .map((pt, idx) => {
                        const x = 33 + idx * ((380 - 66) / Math.max(1, trendSeries.length - 1));
                        const y = getChartY(pt[`${cfg.key}Juta`], rIdx);
                        return `${x},${y}`;
                      })
                      .join(' ');
                    const isFocused = focusedTrendAgama === cfg.key;
                    const isDimmed = focusedTrendAgama !== null && !isFocused;

                    return (
                      <g
                        key={cfg.key}
                        className={`pimp-lap-series-group ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                      >
                        <polyline
                          fill="none"
                          stroke={cfg.color}
                          strokeWidth={isFocused ? '3' : (cfg.key === 'Islam' ? '2.4' : '1.9')}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={points}
                          pathLength="100"
                          className="pimp-lap-trend-line"
                          style={{ '--series-idx': rIdx }}
                        />
                        {trendSeries.map((pt, idx) => {
                          const x = 33 + idx * ((380 - 66) / Math.max(1, trendSeries.length - 1));
                          const y = getChartY(pt[`${cfg.key}Juta`], rIdx);
                          const isYearHovered = hoveredYearPoint && String(hoveredYearPoint.tahun) === String(pt.tahun);
                          return (
                            <g key={`${cfg.key}-${pt.tahun}`}>
                              {isYearHovered && !isDimmed && (
                                <circle
                                  cx={x}
                                  cy={y}
                                  r="8.5"
                                  fill="none"
                                  stroke={cfg.color}
                                  strokeWidth="1.2"
                                  className="pimp-lap-dot-halo"
                                />
                              )}
                              <circle
                                cx={x}
                                cy={y}
                                r={isFocused || isYearHovered ? '5.2' : '4'}
                                fill={cfg.color}
                                stroke="#FFFFFF"
                                strokeWidth="1.3"
                                className="pimp-lap-trend-dot"
                                style={{
                                  cursor: 'pointer',
                                  '--series-idx': rIdx,
                                  '--dot-idx': idx
                                }}
                                onMouseEnter={() => setHoveredYearPoint(pt)}
                              />
                            </g>
                          );
                        })}
                      </g>
                    );
                  })}

                  {/* Full-column interactive hover zones across years */}
                  {trendSeries.length > 0 && trendSeries.map((pt, idx) => {
                    const stepX = (380 - 66) / Math.max(1, trendSeries.length - 1);
                    const cx = 33 + idx * stepX;
                    return (
                      <rect
                        key={`hit-${pt.tahun}`}
                        x={Math.max(0, cx - stepX / 2)}
                        y="0"
                        width={stepX}
                        height="165"
                        fill="transparent"
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredYearPoint(pt)}
                      />
                    );
                  })}
                </svg>

                {/* X-Axis Years */}
                <div className="pimpinan-line-x-axis" style={{ padding: '4px 18px 0' }}>
                  {trendSeries.map((pt) => {
                    const isHovered = hoveredYearPoint && String(hoveredYearPoint.tahun) === String(pt.tahun);
                    return (
                      <span
                        key={pt.tahun}
                        onMouseEnter={() => setHoveredYearPoint(pt)}
                        className={`pimp-lap-x-year ${isHovered ? 'is-hovered' : ''}`}
                        style={{
                          cursor: 'pointer',
                          color: isHovered ? '#064E3B' : undefined,
                          fontWeight: isHovered || String(pt.tahun) === String(selectedYear) ? 800 : 600
                        }}
                      >
                        {pt.tahun}
                      </span>
                    );
                  })}
                </div>

                {/* Floating Year Tooltip */}
                {hoveredYearPoint && (
                  <div className="pimpinan-trend-tooltip pimp-lap-tooltip-anim">
                    <div className="pimpinan-trend-tooltip-title">
                      Tahun {hoveredYearPoint.tahun} (Total: {hoveredYearPoint.totalJuta.toLocaleString('id-ID')} Juta)
                    </div>
                    <div className="pimpinan-trend-tooltip-grid">
                      {TREND_SERIES_CONFIG.map((cfg) => {
                        const isRowHighlighted = focusedTrendAgama === cfg.key;
                        return (
                          <div
                            key={cfg.key}
                            className="pimpinan-trend-tooltip-row"
                            style={{
                              opacity: focusedTrendAgama && !isRowHighlighted ? 0.52 : 1,
                              fontWeight: isRowHighlighted ? 700 : 500
                            }}
                          >
                            <span className="key-dot" style={{ backgroundColor: cfg.color }} />
                            <span>{cfg.label}:</span>
                            <strong>{Number(hoveredYearPoint[cfg.key] || 0).toLocaleString('id-ID')} Jiwa</strong>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Panel: Sebaran Penduduk per Agama di Indonesia (NO animation per user request) */}
        <div className="pimpinan-panel-card pimp-static-map-panel">
          <div className="pimpinan-panel-header pimpinan-map-header-bar">
            <div className="pimpinan-panel-title">
              <MapPin size={16} color="#FFFFFF" />
              <span>Sebaran Penduduk per Agama di Indonesia</span>
            </div>
            <div className="pimpinan-panel-header-filters">
              <div className="pimpinan-header-select-group">
                <span>Provinsi</span>
                <select
                  className="select-map-provinsi"
                  value={mapProvinsi}
                  onChange={(e) => setMapProvinsi(e.target.value)}
                  aria-label="Filter Provinsi Peta"
                >
                  <option value="Semua Provinsi">Semua Provinsi</option>
                  {PROVINCES_GEO.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="pimpinan-header-select-group">
                <span>Tahun</span>
                <select
                  className="select-map-tahun"
                  value={mapYear}
                  onChange={(e) => setMapYear(e.target.value)}
                  aria-label="Filter Tahun Peta"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="pimpinan-panel-body">
            <div className="pimpinan-map-panel-layout">
              <PimpinanLeafletMap
                provincesData={allMapProvinces}
                mode="agamaPct"
                selectedAgama={mapAgama}
                selectedProvinsi={mapProvinsi !== 'Semua Provinsi' ? mapProvinsi : (selectedWilayah !== 'Nasional' ? selectedWilayah : '')}
                year={mapYear}
                height={245}
                modalTitle={`Sebaran Penduduk Pemeluk ${mapAgama} di Indonesia (Tahun ${mapYear})`}
                onSelectProvince={(pStats) => {
                  if (pStats) setDetailProvinceModal(pStats);
                }}
              />

              {/* Legend Box Right */}
              <div className="pimpinan-map-legend-box">
                <div className="pimpinan-map-legend-header">
                  <span>Persentase {mapAgama}</span>
                  <select
                    value={mapAgama}
                    onChange={(e) => setMapAgama(e.target.value)}
                    className="pimpinan-map-agama-mini-select"
                    title="Ubah agama yang ditampilkan pada peta"
                  >
                    {['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'].map((ag) => (
                      <option key={ag} value={ag}>
                        {ag}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="pimpinan-map-legend-tiers">
                  {MAP_COLOR_TIERS.map((tier) => (
                    <div key={tier.label} className="pimpinan-map-tier-row">
                      <span
                        className="pimpinan-map-tier-dot"
                        style={{ backgroundColor: tier.color }}
                      />
                      <span className="pimpinan-map-tier-label">{tier.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          ROW 3: STATISTIK RUMAH IBADAH + RINGKASAN PER PROVINSI
          ======================================================== */}
      <section className="pimpinan-laporan-bottom-grid">
        {/* Bottom Left: Statistik Rumah Ibadah */}
        <div className="pimpinan-panel-card pimp-lap-worship-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <Landmark size={18} color="#FFFFFF" />
              <span>Statistik Rumah Ibadah</span>
            </div>
          </div>

          <div className="pimpinan-panel-body">
            <div className="pimpinan-worship-donut-layout">
              {/* Large Donut with Center Total */}
              <div className="pimpinan-worship-donut-box">
                <svg width="152" height="152" viewBox="0 0 42 42" style={{ overflow: 'visible' }}>
                  <circle
                    cx="21"
                    cy="21"
                    r="19.6"
                    fill="transparent"
                    stroke="rgba(6, 78, 59, 0.14)"
                    strokeWidth="0.4"
                    strokeDasharray="1.8 1.8"
                    className="pimp-donut-orbit"
                  />
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#E2E8F0" strokeWidth="5.8" />
                  {worshipStats.map((seg) => {
                    const drawnPct = Math.max(0, Math.min(seg.pct, donutSweep * 100 - seg.prevPct));
                    const isFocused = activeWorship?.jenis === seg.jenis;
                    const isDimmed = Boolean(activeWorship) && !isFocused;
                    return (
                      <circle
                        key={seg.jenis}
                        cx="21"
                        cy="21"
                        r="15.915"
                        fill="transparent"
                        stroke={seg.color}
                        strokeWidth={isFocused ? '7.2' : '5.8'}
                        strokeDasharray={`${drawnPct} ${Math.max(0, 100 - drawnPct)}`}
                        strokeDashoffset={100 - seg.prevPct + 25}
                        className={`pimp-lap-worship-slice ${isDimmed ? 'is-dimmed' : ''}`}
                        onMouseEnter={() => setHoveredWorship(seg)}
                        onMouseLeave={() => setHoveredWorship(null)}
                        onClick={() =>
                          setPinnedWorship((prev) => (prev?.jenis === seg.jenis ? null : seg))
                        }
                      />
                    );
                  })}
                </svg>
                <div
                  key={activeWorship?.jenis || 'total'}
                  className="pimpinan-worship-donut-center pimp-donut-center-anim"
                >
                  {activeWorship ? (
                    <>
                      <span
                        className="worship-center-val"
                        style={{ color: activeWorship.color, fontSize: '1.05rem' }}
                      >
                        {formatDecId(activeWorship.percentage, 1)}%
                      </span>
                      <span className="worship-center-unit" style={{ fontWeight: 700, color: '#0F172A' }}>
                        {activeWorship.jenis}
                      </span>
                      <span style={{ fontSize: '0.64rem', color: '#64748B' }}>
                        {Number(activeWorship.total || 0).toLocaleString('id-ID')} Unit
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="worship-center-val">
                        {Math.round(Number(summary?.totalRumahIbadah || 0) * donutSweep).toLocaleString('id-ID')}
                      </span>
                      <span className="worship-center-unit">Unit</span>
                    </>
                  )}
                </div>
              </div>

              {/* 5-Row Worship House Legend */}
              <div className="pimpinan-worship-legend-list">
                {worshipStats.map((item) => {
                  const isFocused = activeWorship?.jenis === item.jenis;
                  const isDimmed = Boolean(activeWorship) && !isFocused;
                  return (
                    <div
                      key={item.jenis}
                      style={{ '--leg-color': item.color }}
                      className={`pimpinan-worship-legend-row pimp-lap-worship-row ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                      onMouseEnter={() => setHoveredWorship(item)}
                      onMouseLeave={() => setHoveredWorship(null)}
                      onClick={() =>
                        setPinnedWorship((prev) => (prev?.jenis === item.jenis ? null : item))
                      }
                      title={
                        item.jenis === 'Gereja'
                          ? `Gereja Protestan: ${Number(item.protestanTotal || 0).toLocaleString('id-ID')} Unit | Gereja Katolik: ${Number(item.katolikTotal || 0).toLocaleString('id-ID')} Unit`
                          : `${item.jenis} (${item.agama}): ${Number(item.total || 0).toLocaleString('id-ID')} Unit`
                      }
                    >
                      <div className="worship-legend-left">
                        <span
                          className="worship-legend-dot"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="worship-legend-name">{item.jenis}</span>
                      </div>
                      <span className="worship-legend-val">
                        {Number(item.total || 0).toLocaleString('id-ID')} ({formatDecId(item.percentage, 1)}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Right: Ringkasan Statistik per Provinsi */}
        <div className="pimpinan-panel-card pimp-lap-table-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <List size={18} color="#FFFFFF" />
              <span>Ringkasan Statistik per Provinsi</span>
            </div>
            <div ref={exportMenuRef} className="pimp-lap-export-wrap" style={{ position: 'relative' }}>
              <button
                type="button"
                className="pimpinan-btn-download-white pimp-lap-download-btn"
                disabled={isExportingPdf}
                onClick={() => setShowExportMenu((prev) => !prev)}
              >
                <Download size={14} />
                <span>{isExportingPdf ? 'Menyiapkan PDF...' : 'Unduh Laporan'}</span>
                <ChevronDown size={13} />
              </button>
              {showExportMenu && (
                <div className="pimpinan-vis-export-dropdown pimp-vis-dropdown-anim">
                  <button type="button" onClick={handleDownloadLaporan}>
                    Unduh Ringkasan (.CSV)
                  </button>
                  <button type="button" onClick={handleDownloadPdfLaporan} disabled={isExportingPdf}>
                    Cetak / Simpan PDF Laporan
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="pimpinan-panel-body" style={{ padding: '0' }}>
            <div className="pimpinan-prov-table-wrap">
              <table className="pimpinan-prov-summary-table">
                <thead>
                  <tr>
                    <th style={{ width: '48px', textAlign: 'center' }}>No</th>
                    <th>Provinsi</th>
                    <th style={{ textAlign: 'center' }}>Total Penduduk</th>
                    <th style={{ textAlign: 'center' }}>Jumlah Rumah Ibadah</th>
                    <th style={{ textAlign: 'center' }}>Rasio (Jiwa/Rumah Ibadah)</th>
                    <th style={{ width: '72px', textAlign: 'center' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody key={`${tablePage}-${selectedYear}-${selectedWilayah}`}>
                  {isLoading ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: '#64748B' }}>
                        Memuat ringkasan provinsi...
                      </td>
                    </tr>
                  ) : paginatedProvinces.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: '#94A3B8' }}>
                        Tidak ada data provinsi untuk filter terpilih.
                      </td>
                    </tr>
                  ) : (
                    paginatedProvinces.map((row, rowIdx) => (
                      <tr
                        key={row.kode_wilayah}
                        className="pimp-lap-table-row"
                        style={{ '--row-idx': rowIdx }}
                      >
                        <td style={{ textAlign: 'center', fontWeight: 600 }}>{row.no}</td>
                        <td style={{ fontWeight: 700, color: '#0F172A' }}>{row.provinsi}</td>
                        <td style={{ textAlign: 'center', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                          {Number(row.totalPenduduk || 0).toLocaleString('id-ID')}
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                          {Number(row.totalRumahIbadah || 0).toLocaleString('id-ID')}
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: 700, color: '#064E3B', fontVariantNumeric: 'tabular-nums' }}>
                          {row.rasioFormatted}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className="pimpinan-btn-eye-action pimp-lap-eye-btn"
                            onClick={() => setDetailProvinceModal(row)}
                            title={`Lihat detail statistik Provinsi ${row.provinsi}`}
                          >
                            <Eye size={15} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {/* Table Pagination */}
              {provinceTableData.length > ROWS_PER_PAGE && (
                <div className="pimpinan-table-pagination" style={{ padding: '10px 18px' }}>
                  <span className="pagination-info">
                    Menampilkan {(tablePage - 1) * ROWS_PER_PAGE + 1}–
                    {Math.min(tablePage * ROWS_PER_PAGE, provinceTableData.length)} dari{' '}
                    {provinceTableData.length} provinsi (Tahun {selectedYear})
                  </span>
                  <div className="pagination-pages">
                    <button
                      type="button"
                      className="page-nav-btn"
                      disabled={tablePage <= 1}
                      onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        className={`page-btn ${tablePage === pageNum ? 'active' : ''}`}
                        onClick={() => setTablePage(pageNum)}
                      >
                        {pageNum}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="page-nav-btn"
                      disabled={tablePage >= totalPages}
                      onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))}
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          MODAL 1: DETAIL STATISTIK PROVINSI (EYE ACTION BUTTON)
          ======================================================== */}
      {detailProvinceModal && (
        <div
          className="pimpinan-modal-overlay"
          onClick={() => setDetailProvinceModal(null)}
        >
          <div
            className="pimpinan-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pimpinan-modal-header">
              <div>
                <h3 className="pimpinan-modal-title">
                  Detail Statistik Provinsi {detailProvinceModal.provinsi}
                </h3>
                <p className="pimpinan-modal-subtitle">
                  Kode Wilayah: {detailProvinceModal.kode_wilayah} • Gugus Wilayah:{' '}
                  {detailProvinceModal.gugus_wilayah || '-'} • Tahun {selectedYear}
                </p>
              </div>
              <button
                type="button"
                className="pimpinan-modal-close"
                onClick={() => setDetailProvinceModal(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="pimpinan-modal-kpi-row">
              <div className="pimpinan-modal-kpi-box">
                <span>Total Penduduk</span>
                <strong>{Number(detailProvinceModal.totalPenduduk || 0).toLocaleString('id-ID')} Jiwa</strong>
              </div>
              <div className="pimpinan-modal-kpi-box">
                <span>Total Rumah Ibadah</span>
                <strong>{Number(detailProvinceModal.totalRumahIbadah || 0).toLocaleString('id-ID')} Unit</strong>
              </div>
              <div className="pimpinan-modal-kpi-box">
                <span>Rasio Kecukupan</span>
                <strong>{detailProvinceModal.rasioFormatted}</strong>
              </div>
            </div>

            <div className="pimpinan-modal-table-scroll" style={{ marginTop: '12px' }}>
              <table className="pimpinan-prov-summary-table">
                <thead>
                  <tr>
                    <th>Agama</th>
                    <th style={{ textAlign: 'right' }}>Jumlah Pemeluk</th>
                    <th style={{ textAlign: 'right' }}>Persentase</th>
                    <th style={{ textAlign: 'right' }}>Rumah Ibadah</th>
                    <th style={{ textAlign: 'center' }}>Rasio (Jiwa/Unit)</th>
                  </tr>
                </thead>
                <tbody>
                  {(detailProvinceModal.detailAgama || []).map((ag) => (
                    <tr key={ag.agama}>
                      <td style={{ fontWeight: 700 }}>
                        <span
                          className="legend-dot"
                          style={{
                            backgroundColor: AGAMA_COLORS[ag.agama] || '#059669',
                            display: 'inline-block',
                            marginRight: '8px'
                          }}
                        />
                        {ag.agama}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {Number(ag.penduduk || 0).toLocaleString('id-ID')}
                      </td>
                      <td style={{ textAlign: 'right' }}>{formatDecId(ag.percentage, 1)}%</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {Number(ag.rumahIbadah || 0).toLocaleString('id-ID')} Unit
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 700, color: '#064E3B' }}>
                        {ag.rasio > 0 ? `1 : ${ag.rasio.toLocaleString('id-ID')}` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 2: DETAIL TREN PENDUDUK BERDASARKAN AGAMA (2021-2025)
          ======================================================== */}
      {showTrendDetailModal && (
        <div
          className="pimpinan-modal-overlay pimp-vis-modal-overlay"
          onClick={() => setShowTrendDetailModal(false)}
        >
          <div
            className="pimpinan-modal-card pimp-vis-modal-card"
            style={{ maxWidth: '820px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pimpinan-modal-header">
              <div>
                <h3 className="pimpinan-modal-title">
                  Tabel Detail Tren Jumlah Penduduk Berdasarkan Agama (2021–2025)
                </h3>
                <p className="pimpinan-modal-subtitle">
                  Data Historis Aktual dari Database MySQL ({selectedWilayah === 'Nasional' ? 'Seluruh Indonesia' : `Kode Wilayah ${selectedWilayah}`})
                </p>
              </div>
              <button
                type="button"
                className="pimpinan-modal-close"
                onClick={() => setShowTrendDetailModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="pimpinan-modal-table-scroll is-trend-scroll">
              <table className="pimpinan-prov-summary-table">
                <thead>
                  <tr>
                    <th>Tahun</th>
                    <th style={{ textAlign: 'right' }}>Islam</th>
                    <th style={{ textAlign: 'right' }}>Kristen</th>
                    <th style={{ textAlign: 'right' }}>Katolik</th>
                    <th style={{ textAlign: 'right' }}>Hindu</th>
                    <th style={{ textAlign: 'right' }}>Buddha</th>
                    <th style={{ textAlign: 'right' }}>Konghucu</th>
                    <th style={{ textAlign: 'right' }}>Total Penduduk</th>
                  </tr>
                </thead>
                <tbody>
                  {trendSeries.map((row, idx) => (
                    <tr
                      key={row.tahun}
                      className="pimp-lap-table-row"
                      style={{ '--row-idx': idx }}
                    >
                      <td style={{ fontWeight: 800, color: '#064E3B' }}>{row.tahun}</td>
                      <td style={{ textAlign: 'right' }}>{Number(row.Islam || 0).toLocaleString('id-ID')}</td>
                      <td style={{ textAlign: 'right' }}>{Number(row.Kristen || 0).toLocaleString('id-ID')}</td>
                      <td style={{ textAlign: 'right' }}>{Number(row.Katolik || 0).toLocaleString('id-ID')}</td>
                      <td style={{ textAlign: 'right' }}>{Number(row.Hindu || 0).toLocaleString('id-ID')}</td>
                      <td style={{ textAlign: 'right' }}>{Number(row.Buddha || 0).toLocaleString('id-ID')}</td>
                      <td style={{ textAlign: 'right' }}>{Number(row.Konghucu || 0).toLocaleString('id-ID')}</td>
                      <td style={{ textAlign: 'right', fontWeight: 800 }}>
                        {Number(row.total || 0).toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
