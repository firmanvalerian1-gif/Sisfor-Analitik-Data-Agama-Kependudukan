// src/pages/admin/PimpinanVisualisasiDataView.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { adminService } from '../../services/adminService';
import { AdminAnimatedNumber } from './AdminDashboardView';
import { downloadCsvContent } from '../../services/dataService';
import { generatePimpinanVisualisasiPdf } from '../../utils/adminReportPdf';
import garudaRiImg from '../../assets/garuda-hd-clean.png';
import {
  Users,
  Building2,
  Calendar,
  MapPin,
  BarChart2,
  TrendingUp,
  PieChart,
  LayoutGrid,
  Download,
  ArrowRight,
  Check,
  Lightbulb,
  ChevronDown,
  X,
  Scale,
  Landmark,
  AlertCircle
} from 'lucide-react';
import indonesiaSvgPaths from '../../data/indonesiaSvgPaths.json';
import {
  RegionalBarChart,
  ScatterPlotChart,
  PimpinanLeafletMap,
  usePimpinanMapZoom
} from './PimpinanCharts';
import { PROVINCES_GEO } from '../../data/provinceGeo';

const AGAMA_DONUT_COLORS = {
  Islam: '#064E3B',
  Kristen: '#0284C7',
  Katolik: '#10B981',
  Hindu: '#F59E0B',
  Buddha: '#A855F7',
  Konghucu: '#94A3B8'
};

const WORSHIP_DONUT_COLORS = {
  Masjid: '#064E3B',
  Gereja: '#0EA5E9',
  Pura: '#F59E0B',
  Vihara: '#F97316',
  Klenteng: '#8B5CF6'
};

const WORSHIP_MAP_TIERS = [
  { label: '≥ 40.000', min: 40000, color: '#1d4ed8' },
  { label: '15.000 – 39.999', min: 15000, color: '#2563eb' },
  { label: '5.000 – 14.999', min: 5000, color: '#3b82f6' },
  { label: '2.000 – 4.999', min: 2000, color: '#60a5fa' },
  { label: '< 2.000', min: 0, color: '#93c5fd' }
];

function getWorshipMapColor(count) {
  const val = Number(count) || 0;
  if (val > 10000) return '#22C55E';
  if (val >= 5001) return '#3B82F6';
  if (val >= 1001) return '#FACC15';
  if (val >= 501) return '#FB923C';
  return '#A855F7';
}

function getHeatmapColor(ratio) {
  const r = Math.max(0, Math.min(1, Number(ratio) || 0));
  if (r >= 0.85) return '#EF4444';
  if (r >= 0.65) return '#F97316';
  if (r >= 0.45) return '#FACC15';
  if (r >= 0.25) return '#22C55E';
  if (r >= 0.1) return '#06B6D4';
  return '#3B82F6';
}

function formatDecId(val, digits = 1) {
  return Number(val || 0).toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

function WorshipMiniIcon({ jenis }) {
  switch (jenis) {
    case 'Masjid':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
          <path d="M12 3C7 6 5 10 5 14H19C19 10 17 6 12 3Z" fill="#059669" />
          <rect x="4" y="14" width="16" height="7" rx="1" fill="#064E3B" />
        </svg>
      );
    case 'Gereja':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
          <path d="M12 2V8M9 5H15" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M6 12L12 7L18 12V21H6V12Z" fill="#0EA5E9" />
        </svg>
      );
    case 'Pura':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
          <path d="M8 4L12 2L16 4H8ZM6 9H18L16 6H8L6 9ZM4 14H20L18 11H6L4 14ZM5 21H19V15H5V21Z" fill="#F59E0B" />
        </svg>
      );
    case 'Vihara':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
          <path d="M3 10L12 4L21 10H3ZM5 15H19L17 11H7L5 15ZM6 21H18V16H6V21Z" fill="#EA580C" />
        </svg>
      );
    default:
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
          <path d="M3 8C7 10 17 10 21 8L19 12H5L3 8ZM6 12H18V21H6V12Z" fill="#8B5CF6" />
        </svg>
      );
  }
}

export default function PimpinanVisualisasiDataView({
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
  const [selectedJenisRumah, setSelectedJenisRumah] = useState('Semua');
  const [selectedHeatmapAgama, setSelectedHeatmapAgama] = useState('Semua');
  const [regionalMetricFilter, setRegionalMetricFilter] = useState('both'); // 'both' | 'penduduk' | 'rumah'

  const [visData, setVisData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  // Interactive hover & modal states
  const [hoveredAgama, setHoveredAgama] = useState(null);
  const [pinnedAgama, setPinnedAgama] = useState(null);
  const [hoveredWorship, setHoveredWorship] = useState(null);
  const [pinnedWorship, setPinnedWorship] = useState(null);
  const [kpiHoverTicks, setKpiHoverTicks] = useState([0, 0, 0, 0]);
  const [donutSweep, setDonutSweep] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 1
      : 0
  );
  const [hoveredWorshipMapProv, setHoveredWorshipMapProv] = useState(null);
  const [worshipMapTipPos, setWorshipMapTipPos] = useState({ x: 0, y: 0 });
  const [hoveredHeatmapProv, setHoveredHeatmapProv] = useState(null);
  const [heatmapTipPos, setHeatmapTipPos] = useState({ x: 0, y: 0 });
  const [detailModalType, setDetailModalType] = useState(null); // 'agama' | 'rumah' | null
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const worshipMapZoom = usePimpinanMapZoom();
  const heatmapZoom = usePimpinanMapZoom();

  const bumpKpiTick = (idx) => {
    setKpiHoverTicks((prev) => prev.map((v, i) => (i === idx ? v + 1 : v)));
  };

  const loadVisualisasiData = async (yr, wil) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await adminService.getPimpinanLaporanStatistik({
        tahun: yr,
        wilayah: wil,
        mapTahun: yr
      });
      if (res.success && res.data) {
        setVisData(res.data);
        if (!yr && res.data.selectedYear) {
          setSelectedYear(String(res.data.selectedYear));
        }
      } else {
        setLoadError('Gagal memuat data visualisasi dari server.');
      }
    } catch (err) {
      console.error('Error loading visualisasi data:', err);
      setLoadError(err.message || 'Gagal terhubung ke server.');
    } finally {
      setIsLoading(false);
    }
  };

  const exportMenuRef = useRef(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadVisualisasiData(selectedYear, selectedWilayah);
    })();
    return () => {
      active = false;
    };
  }, [selectedYear, selectedWilayah, syncTick]);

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

  const handleYearChange = (yr) => {
    setSelectedYear(yr);
    if (onYearChange) onYearChange(yr);
  };

  const handleWilayahChange = (wil) => {
    setSelectedWilayah(wil);
    if (onWilayahChange) onWilayahChange(wil);
  };

  const availableYears = visData?.availableYears?.length
    ? visData.availableYears
    : [2026, 2025, 2024, 2023, 2022, 2021];

  const summary = visData?.summary || null;
  const agamaList = useMemo(() => {
    const filtered = (visData?.agamaDistribution || []).filter((a) => a.agama !== 'Lainnya');
    return filtered.reduce(
      (acc, item) => {
        const pct = Number(item.percentage) || 0;
        acc.items.push({ ...item, pct, prevPct: acc.running });
        acc.running += pct;
        return acc;
      },
      { items: [], running: 0 }
    ).items;
  }, [visData]);
  const worshipStats = useMemo(() => {
    const list = visData?.worshipHouseStats || [];
    return list.reduce(
      (acc, item) => {
        const pct = Number(item.percentage) || 0;
        acc.items.push({ ...item, pct, prevPct: acc.running });
        acc.running += pct;
        return acc;
      },
      { items: [], running: 0 }
    ).items;
  }, [visData]);
  const regionalData = visData?.regionalComparison || [];
  const allMapProvinces = visData?.allMapProvinces || [];
  const scatterRaw = visData?.scatterPoints || [];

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
  const topAgama = agamaList[0] || null;
  const focusedAgama = hoveredAgama || pinnedAgama;
  const activeCenterAgama = focusedAgama || topAgama;
  const activeWorship = hoveredWorship || pinnedWorship;

  // Map lookup by province name
  const provinceMapByName = useMemo(() => {
    const map = {};
    for (const p of allMapProvinces) {
      map[p.provinsi] = p;
    }
    return map;
  }, [allMapProvinces]);

  // Max value for Heatmap normalization
  const maxHeatmapValue = useMemo(() => {
    if (!allMapProvinces.length) return 1;
    if (selectedHeatmapAgama === 'Semua') {
      return Math.max(...allMapProvinces.map((p) => Number(p.totalPenduduk) || 0), 1);
    }
    return Math.max(
      ...allMapProvinces.map((p) => Number(p.agamaPenduduk?.[selectedHeatmapAgama]) || 0),
      1
    );
  }, [allMapProvinces, selectedHeatmapAgama]);

  // Export CSV Visualisasi Data
  const handleExportCsv = () => {
    setShowExportMenu(false);
    if (!allMapProvinces.length) return;
    const headers = [
      'Kode Wilayah',
      'Provinsi',
      'Gugus Wilayah',
      'Tahun',
      'Total Penduduk',
      'Total Rumah Ibadah',
      'Rasio',
      'Masjid',
      'Gereja',
      'Pura',
      'Vihara',
      'Klenteng',
      'Islam (%)',
      'Kristen (%)',
      'Katolik (%)',
      'Hindu (%)',
      'Buddha (%)',
      'Konghucu (%)'
    ];
    const rows = allMapProvinces.map((p) => [
      `"${p.kode_wilayah}"`,
      `"${p.provinsi}"`,
      `"${p.gugus_wilayah || ''}"`,
      selectedYear,
      p.totalPenduduk,
      p.totalRumahIbadah,
      `"${p.rasioFormatted}"`,
      p.worshipByJenis?.Masjid ?? 0,
      p.worshipByJenis?.Gereja ?? 0,
      p.worshipByJenis?.Pura ?? 0,
      p.worshipByJenis?.Vihara ?? 0,
      p.worshipByJenis?.Klenteng ?? 0,
      p.agamaPercentages?.Islam ?? 0,
      p.agamaPercentages?.Kristen ?? 0,
      p.agamaPercentages?.Katolik ?? 0,
      p.agamaPercentages?.Hindu ?? 0,
      p.agamaPercentages?.Buddha ?? 0,
      p.agamaPercentages?.Konghucu ?? 0
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadCsvContent(`Visualisasi_Data_Kemenag_${selectedYear}.csv`, csvContent);
  };

  const handlePrintPdf = async () => {
    setShowExportMenu(false);
    if (isExportingPdf || !visData) return;
    setIsExportingPdf(true);
    try {
      const wilayahLabel =
        selectedWilayah === 'Nasional'
          ? 'Seluruh Indonesia'
          : PROVINCES_GEO.find((p) => String(p.id) === String(selectedWilayah))?.name || selectedWilayah;

      await generatePimpinanVisualisasiPdf({
        selectedYear: visData?.selectedYear || selectedYear,
        wilayahLabel,
        summary,
        korelasi: visData?.korelasi ?? null,
        agamaList,
        worshipStats,
        regionalData,
        allMapProvinces,
        selectedHeatmapAgama,
        selectedJenisRumah,
        logoSrc: garudaRiImg
      });
    } catch (err) {
      console.error('Export PDF Visualisasi error:', err);
      setLoadError(err?.message || 'Gagal mengunduh PDF Visualisasi.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="pimpinan-visualisasi-container pimp-vis-animated">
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
          TOP HEADER BAR (VISUALISASI DATA)
          ======================================================== */}
      <header className="pimpinan-top-header">
        <div className="pimpinan-title-row">
          <div className="pimpinan-home-icon-badge">
            <BarChart2 size={22} color="#064E3B" />
          </div>
          <div>
            <h1 className="pimpinan-header-title">Visualisasi Data</h1>
            <p className="pimpinan-header-subtitle">
              Eksplorasi data kependudukan dan rumah ibadah dalam bentuk visual yang interaktif
            </p>
          </div>
        </div>

        <div className="pimpinan-top-controls">
          {/* Tahun Filter */}
          <div className="pimpinan-select-filter">
            <Calendar size={15} color="#064E3B" />
            <span>Tahun:</span>
            <select
              value={selectedYear}
              onChange={(e) => handleYearChange(e.target.value)}
              aria-label="Pilih Tahun"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Wilayah Filter */}
          <div className="pimpinan-select-filter">
            <MapPin size={15} color="#064E3B" />
            <span>Wilayah:</span>
            <select
              value={selectedWilayah}
              onChange={(e) => handleWilayahChange(e.target.value)}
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

          {/* User Profile Badge */}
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
                {user?.nama_lengkap || user?.username || 'Pimpinan'}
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
                  ? `${Number(summary.pendudukGrowth) < 0 ? '▼ -' : '▲ +'}${formatDecId(Math.abs(summary.pendudukGrowth), 2)}% dari tahun lalu`
                  : `Data Tahun ${selectedYear}`}
              </span>
            )}
          </div>
          <svg className="pimpinan-card-watermark-svg" viewBox="0 0 64 56" fill="none" aria-hidden="true">
            <circle cx="20" cy="14" r="6" fill="#CBD5E1" fillOpacity="0.42" />
            <path d="M12 28C12 23.5 15.5 21 20 21C24.5 21 28 23.5 28 28V48H12V28Z" fill="#CBD5E1" fillOpacity="0.42" />
            <circle cx="34" cy="11" r="6.5" fill="#94A3B8" fillOpacity="0.35" />
            <path d="M25 26C25 21 29 18.5 34 18.5C39 18.5 43 21 43 26V48H25V26Z" fill="#94A3B8" fillOpacity="0.35" />
            <circle cx="48" cy="14" r="6" fill="#CBD5E1" fillOpacity="0.42" />
            <path d="M40 28C40 23.5 43.5 21 48 21C52.5 21 56 23.5 56 28V48H40V28Z" fill="#CBD5E1" fillOpacity="0.42" />
          </svg>
        </div>

        {/* Card 2: Jumlah Rumah Ibadah */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(1)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Building2 size={24} color="#FFFFFF" />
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
                  ? `${Number(summary.rumahGrowth) < 0 ? '▼ -' : '▲ +'}${formatDecId(Math.abs(summary.rumahGrowth), 2)}% dari tahun lalu`
                  : `Data Tahun ${selectedYear}`}
              </span>
            )}
          </div>
          <svg className="pimpinan-card-watermark-svg" viewBox="0 0 72 56" fill="none" aria-hidden="true">
            <path d="M36 8C24 14 20 22 20 30H52C52 22 48 14 36 8Z" fill="#CBD5E1" fillOpacity="0.42" />
            <rect x="16" y="30" width="40" height="22" rx="2" fill="#CBD5E1" fillOpacity="0.42" />
            <rect x="58" y="14" width="6" height="38" rx="1" fill="#94A3B8" fillOpacity="0.35" />
          </svg>
        </div>

        {/* Card 3: Rasio Kecukupan Rumah Ibadah */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(2)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Scale size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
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
              <span className="pimpinan-status-pill" style={{ gap: '4px' }}>
                <Check size={12} strokeWidth={3} />
                <span>{summary?.statusKecukupan || 'Dalam Batas Normal'}</span>
              </span>
            </div>
          </div>
          <svg className="pimpinan-card-watermark-svg" viewBox="0 0 64 56" fill="none" aria-hidden="true">
            <line x1="32" y1="8" x2="32" y2="48" stroke="#CBD5E1" strokeWidth="3.5" strokeOpacity="0.5" />
            <line x1="14" y1="18" x2="50" y2="18" stroke="#CBD5E1" strokeWidth="3" strokeOpacity="0.5" />
            <path d="M14 18L8 32H20L14 18Z" fill="#CBD5E1" fillOpacity="0.45" />
            <path d="M50 18L44 32H56L50 18Z" fill="#CBD5E1" fillOpacity="0.45" />
            <rect x="22" y="46" width="20" height="4" rx="2" fill="#CBD5E1" fillOpacity="0.5" />
          </svg>
        </div>

        {/* Card 4: Agama Terbesar */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(3)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path
                d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polygon
                points="16,4 16.9,6.2 19.2,6.4 17.5,7.9 18,10.1 16,8.9 14,10.1 14.5,7.9 12.8,6.4 15.1,6.2"
                fill="#FFFFFF"
              />
            </svg>
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">Agama Terbesar</span>
            <span className="pimpinan-stat-value">
              {isLoading ? '...' : topAgama ? (
                <>
                  {topAgama.agama} (
                  <AdminAnimatedNumber
                    value={agamaList.length > 0 ? Number(topAgama.percentage) : null}
                    isReady={agamaList.length > 0}
                    fallback={`${formatDecId(topAgama.percentage, 1)}%`}
                    formatter={(v) => `${formatDecId(v, 1)}%`}
                    replayKey={kpiHoverTicks[3]}
                  />
                  )
                </>
              ) : '-'}
            </span>
          </div>
          <svg className="pimpinan-card-watermark-svg" viewBox="0 0 72 56" fill="none" aria-hidden="true">
            <path d="M36 8C24 14 20 22 20 30H52C52 22 48 14 36 8Z" fill="#CBD5E1" fillOpacity="0.42" />
            <rect x="16" y="30" width="40" height="22" rx="2" fill="#CBD5E1" fillOpacity="0.42" />
            <rect x="58" y="14" width="6" height="38" rx="1" fill="#94A3B8" fillOpacity="0.35" />
          </svg>
        </div>
      </section>

      {/* ========================================================
          ROW 2: 3 INTERACTIVE VISUAL PANELS
          (Distribusi Agama | Komposisi Rumah Ibadah | Peta Persebaran)
          ======================================================== */}
      <section className="pimpinan-vis-three-cols">
        {/* Panel 1: Distribusi Penduduk Berdasarkan Agama */}
        <div className="pimpinan-panel-card pimp-vis-donut-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <PieChart size={17} color="#FFFFFF" />
              <span>Distribusi Penduduk Berdasarkan Agama</span>
            </div>
            <button
              type="button"
              className="pimpinan-header-link-btn"
              onClick={() => setDetailModalType('agama')}
            >
              <span>Lihat Detail</span>
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="pimpinan-panel-body">
            <div className="pimpinan-vis-donut-row">
              {/* Donut Chart Left */}
              <div className="pimpinan-vis-donut-box">
                <svg width="120" height="120" viewBox="0 0 42 42" style={{ overflow: 'visible' }}>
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
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#E2E8F0" strokeWidth="5.6" />
                  {agamaList.map((seg) => {
                    const drawnPct = Math.max(0, Math.min(seg.pct, donutSweep * 100 - seg.prevPct));
                    const isFocused = focusedAgama?.agama === seg.agama;
                    const isDimmed = Boolean(focusedAgama) && !isFocused;
                    return (
                      <circle
                        key={seg.agama}
                        cx="21"
                        cy="21"
                        r="15.915"
                        fill="transparent"
                        stroke={AGAMA_DONUT_COLORS[seg.agama] || '#059669'}
                        strokeWidth={isFocused ? '6.9' : '5.6'}
                        strokeDasharray={`${drawnPct} ${Math.max(0, 100 - drawnPct)}`}
                        strokeDashoffset={100 - seg.prevPct + 25}
                        className={`pimp-vis-donut-slice ${isDimmed ? 'is-dimmed' : ''}`}
                        onMouseEnter={() => setHoveredAgama(seg)}
                        onMouseLeave={() => setHoveredAgama(null)}
                        onClick={() =>
                          setPinnedAgama((prev) => (prev?.agama === seg.agama ? null : seg))
                        }
                      />
                    );
                  })}
                </svg>
                <div
                  key={activeCenterAgama?.agama || 'empty'}
                  className="pimpinan-vis-donut-center pimp-donut-center-anim"
                >
                  <span
                    className="vis-center-big"
                    style={{
                      color: focusedAgama
                        ? AGAMA_DONUT_COLORS[focusedAgama.agama] || '#064E3B'
                        : undefined
                    }}
                  >
                    {activeCenterAgama
                      ? `${formatDecId(Number(activeCenterAgama.percentage || 0) * donutSweep, 1)}%`
                      : '-'}
                  </span>
                  <span className="vis-center-sub">{activeCenterAgama?.agama || '-'}</span>
                </div>
              </div>

              {/* 6-Religion Legend Right */}
              <div className="pimpinan-vis-legend-col">
                {agamaList.slice(0, 6).map((item) => {
                  const isFocused = focusedAgama?.agama === item.agama;
                  const isDimmed = Boolean(focusedAgama) && !isFocused;
                  const legColor = AGAMA_DONUT_COLORS[item.agama] || '#059669';
                  return (
                    <div
                      key={item.agama}
                      style={{ '--leg-color': legColor }}
                      className={`pimpinan-vis-legend-row pimp-vis-legend-row ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                      onMouseEnter={() => setHoveredAgama(item)}
                      onMouseLeave={() => setHoveredAgama(null)}
                      onClick={() =>
                        setPinnedAgama((prev) => (prev?.agama === item.agama ? null : item))
                      }
                      title={`${item.agama}: ${Number(item.total || 0).toLocaleString('id-ID')} Jiwa`}
                    >
                      <div className="vis-legend-left">
                        <span
                          className="vis-legend-dot"
                          style={{ backgroundColor: legColor }}
                        />
                        <span className="vis-legend-label">{item.agama}</span>
                      </div>
                      <span className="vis-legend-pct">
                        {formatDecId(item.percentage, 1)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Panel 2: Komposisi Rumah Ibadah */}
        <div className="pimpinan-panel-card pimp-vis-worship-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <Landmark size={17} color="#FFFFFF" />
              <span>Komposisi Rumah Ibadah</span>
            </div>
            <button
              type="button"
              className="pimpinan-header-link-btn"
              onClick={() => setDetailModalType('rumah')}
            >
              <span>Lihat Detail</span>
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="pimpinan-panel-body">
            <div className="pimpinan-vis-donut-row">
              {/* Donut Chart Left */}
              <div className="pimpinan-vis-donut-box">
                <svg width="120" height="120" viewBox="0 0 42 42" style={{ overflow: 'visible' }}>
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
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#E2E8F0" strokeWidth="5.6" />
                  {worshipStats.map((seg) => {
                    const drawnPct = Math.max(0, Math.min(seg.pct, donutSweep * 100 - seg.prevPct));
                    const color = WORSHIP_DONUT_COLORS[seg.jenis] || seg.color;
                    const isFocused = activeWorship?.jenis === seg.jenis;
                    const isDimmed = Boolean(activeWorship) && !isFocused;
                    return (
                      <circle
                        key={seg.jenis}
                        cx="21"
                        cy="21"
                        r="15.915"
                        fill="transparent"
                        stroke={color}
                        strokeWidth={isFocused ? '6.9' : '5.6'}
                        strokeDasharray={`${drawnPct} ${Math.max(0, 100 - drawnPct)}`}
                        strokeDashoffset={100 - seg.prevPct + 25}
                        className={`pimp-vis-donut-slice ${isDimmed ? 'is-dimmed' : ''}`}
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
                  className="pimpinan-vis-donut-center pimp-donut-center-anim"
                >
                  <span
                    className="vis-center-big"
                    style={{
                      color: activeWorship
                        ? WORSHIP_DONUT_COLORS[activeWorship.jenis] || activeWorship.color
                        : undefined
                    }}
                  >
                    {activeWorship
                      ? Number(activeWorship.total || 0).toLocaleString('id-ID')
                      : Math.round(Number(summary?.totalRumahIbadah || 0) * donutSweep).toLocaleString('id-ID')}
                  </span>
                  <span className="vis-center-sub">
                    {activeWorship ? `${activeWorship.jenis} (${formatDecId(activeWorship.percentage, 1)}%)` : 'Unit'}
                  </span>
                </div>
              </div>

              {/* 5-Row Worship House Legend Right */}
              <div className="pimpinan-vis-legend-col">
                {worshipStats.map((item) => {
                  const isFocused = activeWorship?.jenis === item.jenis;
                  const isDimmed = Boolean(activeWorship) && !isFocused;
                  const legColor = WORSHIP_DONUT_COLORS[item.jenis] || item.color || '#059669';
                  return (
                    <div
                      key={item.jenis}
                      style={{ '--leg-color': legColor }}
                      className={`pimpinan-vis-legend-row is-worship-row pimp-vis-legend-row ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                      onMouseEnter={() => setHoveredWorship(item)}
                      onMouseLeave={() => setHoveredWorship(null)}
                      onClick={() =>
                        setPinnedWorship((prev) => (prev?.jenis === item.jenis ? null : item))
                      }
                      title={
                        item.jenis === 'Gereja'
                          ? `Gereja Protestan: ${Number(item.protestanTotal || 0).toLocaleString('id-ID')} | Gereja Katolik: ${Number(item.katolikTotal || 0).toLocaleString('id-ID')}`
                          : `${item.jenis}: ${Number(item.total || 0).toLocaleString('id-ID')} Unit`
                      }
                    >
                      <div className="vis-legend-left">
                        <WorshipMiniIcon jenis={item.jenis} />
                        <span className="vis-legend-label">{item.jenis}</span>
                      </div>
                      <span className="vis-legend-count">
                        {Number(item.total || 0).toLocaleString('id-ID')}
                      </span>
                      <span className="vis-legend-pct">
                        {formatDecId(item.percentage, 1)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Panel 3: Persebaran Rumah Ibadah di Indonesia (TANPA animasi sesuai permintaan user) */}
        <div className="pimpinan-panel-card pimp-static-map-panel">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <MapPin size={17} color="#FFFFFF" />
              <span>Persebaran Rumah Ibadah di Indonesia</span>
            </div>
            <div className="pimpinan-vis-pill-select">
              <span>Jenis:</span>
              <select
                value={selectedJenisRumah}
                onChange={(e) => setSelectedJenisRumah(e.target.value)}
                aria-label="Filter Jenis Rumah Ibadah"
              >
                <option value="Semua">Semua</option>
                <option value="Masjid">Masjid</option>
                <option value="Gereja">Gereja</option>
                <option value="Pura">Pura</option>
                <option value="Vihara">Vihara</option>
                <option value="Klenteng">Klenteng</option>
              </select>
            </div>
          </div>

          <div className="pimpinan-panel-body">
            <div className="pimpinan-vis-map-row">
              <PimpinanLeafletMap
                provincesData={allMapProvinces}
                mode="rumahIbadah"
                colorPalette="frontend"
                selectedJenisRumah={selectedJenisRumah}
                selectedProvinsi={selectedWilayah !== 'Nasional' ? selectedWilayah : ''}
                year={selectedYear}
                height={215}
                modalTitle={`Peta Geografis Persebaran Rumah Ibadah (${selectedJenisRumah}) di Indonesia — Tahun ${selectedYear}`}
              />

              <div className="pimpinan-vis-map-legend">
                <div className="vis-map-legend-title">Jumlah Rumah Ibadah</div>
                {WORSHIP_MAP_TIERS.map((t) => (
                  <div key={t.label} className="vis-map-tier-item">
                    <span className="vis-map-tier-dot" style={{ backgroundColor: t.color }} />
                    <span>{t.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          ROW 3A: 2 WIDE ANALYTICAL PANELS
          (Perbandingan Antarwilayah | Hubungan Penduduk & Rumah Ibadah)
          ======================================================== */}
      <section className="pimpinan-home-two-cols pimpinan-home-two-cols-equal">
        {/* Panel 1: Perbandingan Antarwilayah */}
        <div className="pimpinan-panel-card pimp-vis-bar-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <BarChart2 size={17} color="#FFFFFF" />
              <span>Perbandingan Antarwilayah</span>
            </div>
            <div className="pimpinan-vis-toggle-pills">
              <button
                type="button"
                className={`vis-toggle-pill ${regionalMetricFilter !== 'rumah' ? 'active' : ''}`}
                onClick={() =>
                  setRegionalMetricFilter((prev) => (prev === 'penduduk' ? 'both' : 'penduduk'))
                }
              >
                Penduduk
              </button>
              <button
                type="button"
                className={`vis-toggle-pill ${regionalMetricFilter === 'rumah' ? 'active' : ''}`}
                onClick={() =>
                  setRegionalMetricFilter((prev) => (prev === 'rumah' ? 'both' : 'rumah'))
                }
              >
                Rumah Ibadah
              </button>
            </div>
          </div>

          <div className="pimpinan-panel-body">
            <div className="pimpinan-chart-legend" style={{ marginBottom: '10px', gap: '16px' }}>
              <div className="legend-key">
                <span className="key-box key-dark-green" />
                <span>Penduduk (Juta)</span>
              </div>
              <div className="legend-key">
                <span className="key-box key-light-green" />
                <span>Rumah Ibadah (Ribu)</span>
              </div>
            </div>

            <RegionalBarChart data={regionalData} metric={regionalMetricFilter} height={240} />
          </div>
        </div>

        {/* Panel 2: Hubungan Penduduk dan Rumah Ibadah (Scatter Plot) */}
        <div className="pimpinan-panel-card pimp-vis-scatter-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <TrendingUp size={17} color="#FFFFFF" />
              <span>Hubungan Penduduk dan Rumah Ibadah</span>
            </div>
          </div>

          <div className="pimpinan-panel-body" style={{ paddingTop: 12 }}>
            <ScatterPlotChart points={scatterRaw} korelasi={visData?.korelasi ?? null} />
          </div>
        </div>
      </section>

      {/* ========================================================
          ROW 3B: HEATMAP PERSEBARAN AGAMA (FULL WIDTH)
          ======================================================== */}
      <section style={{ marginBottom: '18px' }}>
        <div className="pimpinan-panel-card pimp-static-map-panel">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <LayoutGrid size={17} color="#FFFFFF" />
              <span>Heatmap Persebaran Agama</span>
            </div>
            <div className="pimpinan-vis-pill-select">
              <span>Agama:</span>
              <select
                value={selectedHeatmapAgama}
                onChange={(e) => setSelectedHeatmapAgama(e.target.value)}
                aria-label="Filter Agama Heatmap"
              >
                <option value="Semua">Semua</option>
                <option value="Islam">Islam</option>
                <option value="Kristen">Kristen</option>
                <option value="Katolik">Katolik</option>
                <option value="Hindu">Hindu</option>
                <option value="Buddha">Buddha</option>
                <option value="Konghucu">Konghucu</option>
              </select>
            </div>
          </div>

          <div className="pimpinan-panel-body">
            {/* Gradient Scale Header */}
            <div className="pimpinan-heatmap-scale-bar">
              <span>Rendah</span>
              <div className="heatmap-gradient-strip" />
              <span>Tinggi</span>
            </div>

            <PimpinanLeafletMap
              provincesData={allMapProvinces}
              mode="heatmap"
              selectedAgama={selectedHeatmapAgama}
              selectedProvinsi={selectedWilayah !== 'Nasional' ? selectedWilayah : ''}
              year={selectedYear}
              height={280}
              modalTitle={`Heatmap Persebaran Agama (${selectedHeatmapAgama}) di Indonesia — Tahun ${selectedYear}`}
            />
          </div>
        </div>
      </section>

      {/* ========================================================
          ROW 4: INSIGHT UTAMA & UNDUH LAPORAN VISUALISASI BANNER
          ======================================================== */}
      <section className="pimpinan-vis-insight-banner pimp-vis-insight-card">
        <div className="pimpinan-vis-insight-left">
          <div className="pimpinan-vis-bulb-badge">
            <Lightbulb size={22} color="#D97706" />
          </div>
          <div className="pimpinan-vis-insight-text">
            <h4>Insight Utama</h4>
            <p>
              {topAgama ? (
                <>
                  Mayoritas penduduk {selectedWilayah === 'Nasional' ? 'Indonesia' : 'wilayah terpilih'} beragama{' '}
                  <strong>{topAgama.agama}</strong> dengan{' '}
                  <strong>persentase {formatDecId(topAgama.percentage, 1)}%</strong>, dan tren menunjukkan stabilitas
                  komposisi agama dalam 5 tahun terakhir.
                </>
              ) : (
                'Belum ada data distribusi agama untuk tahun dan wilayah terpilih.'
              )}
            </p>
          </div>
        </div>

        <div ref={exportMenuRef} className="pimpinan-vis-export-wrap" style={{ position: 'relative' }}>
          <button
            type="button"
            className="pimpinan-btn-export-vis pimp-vis-export-btn"
            disabled={isExportingPdf}
            onClick={() => setShowExportMenu((prev) => !prev)}
          >
            <Download size={16} />
            <span>{isExportingPdf ? 'Mengunduh PDF...' : 'Unduh Laporan Visualisasi'}</span>
            <ChevronDown size={15} />
          </button>

          {showExportMenu && (
            <div className="pimpinan-vis-export-dropdown pimp-vis-dropdown-anim">
              <button type="button" onClick={handleExportCsv}>
                Ekspor Data Lengkap (.CSV)
              </button>
              <button type="button" onClick={handlePrintPdf} disabled={isExportingPdf}>
                {isExportingPdf ? 'Menyusun PDF...' : 'Cetak / Simpan PDF Visualisasi'}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ========================================================
          MODAL DETAIL DISTRIBUSI AGAMA / KOMPOSISI RUMAH IBADAH
          ======================================================== */}
      {detailModalType && (
        <div className="pimpinan-modal-overlay pimp-vis-modal-overlay" onClick={() => setDetailModalType(null)}>
          <div className="pimpinan-modal-card pimp-vis-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="pimpinan-modal-header">
              <div>
                <h3 className="pimpinan-modal-title">
                  {detailModalType === 'agama'
                    ? `Rincian Distribusi Penduduk Berdasarkan Agama (Tahun ${selectedYear})`
                    : `Rincian Komposisi Rumah Ibadah Nasional (Tahun ${selectedYear})`}
                </h3>
                <p className="pimpinan-modal-subtitle">
                  Data Aktual Database MySQL • Total Penduduk:{' '}
                  {Number(summary?.totalPenduduk || 0).toLocaleString('id-ID')} Jiwa • Total Rumah Ibadah:{' '}
                  {Number(summary?.totalRumahIbadah || 0).toLocaleString('id-ID')} Unit
                </p>
              </div>
              <button
                type="button"
                className="pimpinan-modal-close"
                onClick={() => setDetailModalType(null)}
              >
                <X size={20} />
              </button>
            </div>

            {detailModalType === 'agama' ? (
              <table className="pimpinan-prov-summary-table">
                <thead>
                  <tr>
                    <th>Agama</th>
                    <th style={{ textAlign: 'right' }}>Jumlah Pemeluk (Jiwa)</th>
                    <th style={{ textAlign: 'right' }}>Persentase</th>
                  </tr>
                </thead>
                <tbody>
                  {agamaList.map((ag) => (
                    <tr key={ag.agama}>
                      <td style={{ fontWeight: 700 }}>{ag.agama}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {Number(ag.total || 0).toLocaleString('id-ID')}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: '#064E3B' }}>
                        {formatDecId(ag.percentage, 1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="pimpinan-prov-summary-table">
                <thead>
                  <tr>
                    <th>Jenis Rumah Ibadah</th>
                    <th>Agama</th>
                    <th style={{ textAlign: 'right' }}>Jumlah Unit</th>
                    <th style={{ textAlign: 'right' }}>Persentase</th>
                  </tr>
                </thead>
                <tbody>
                  {worshipStats.map((w) => (
                    <tr key={w.jenis}>
                      <td style={{ fontWeight: 700 }}>{w.jenis}</td>
                      <td>
                        {w.jenis === 'Gereja'
                          ? `Kristen (${Number(w.protestanTotal || 0).toLocaleString('id-ID')}) & Katolik (${Number(w.katolikTotal || 0).toLocaleString('id-ID')})`
                          : w.agama}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {Number(w.total || 0).toLocaleString('id-ID')} Unit
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: '#064E3B' }}>
                        {formatDecId(w.percentage, 1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
