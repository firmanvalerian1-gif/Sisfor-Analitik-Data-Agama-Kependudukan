// src/pages/admin/PimpinanDashboardHomeView.jsx
// Tampilan utama "Dashboard Pimpinan". Seluruh angka diambil dari endpoint
// /api/admin/pimpinan/laporan-statistik (sumber agregasi tunggal yang sama
// dengan Web Publik, Panel Admin, Laporan Statistik, dan Visualisasi Data).
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { adminService } from '../../services/adminService';
import { AdminAnimatedNumber } from './AdminDashboardView';
import { downloadCsvContent } from '../../services/dataService';
import {
  Users,
  Building2,
  Calendar,
  MapPin,
  BarChart2,
  ArrowRight,
  ChevronDown,
  Scale,
  TrendingUp,
  X,
  AlertCircle,
  Landmark,
  LayoutGrid,
  List,
  Download,
  Clock,
  Settings,
  Lightbulb
} from 'lucide-react';
import indonesiaSvgPaths from '../../data/indonesiaSvgPaths.json';
import { PROVINCES_GEO } from '../../data/provinceGeo';
import {
  RegionalBarChart,
  ScatterPlotChart,
  PimpinanLeafletMap,
  PimpinanReligionTrendChart,
  PimpinanPredictionTrendChart,
  usePimpinanMapZoom,
  formatDecId
} from './PimpinanCharts';

const AGAMA_COLORS = {
  Islam: '#0B5D45',
  Kristen: '#34D3A0',
  Katolik: '#FBBF24',
  Hindu: '#F97316',
  Buddha: '#A855F7',
  Konghucu: '#9CA3AF'
};

const MAP_TIERS = [
  { label: '≥ 40.000', color: '#1d4ed8' },
  { label: '15.000 – 39.999', color: '#2563eb' },
  { label: '5.000 – 14.999', color: '#3b82f6' },
  { label: '2.000 – 4.999', color: '#60a5fa' },
  { label: '< 2.000', color: '#93c5fd' }
];

function getMapColor(count) {
  const v = Number(count) || 0;
  if (v > 10000) return MAP_TIERS[0].color;
  if (v >= 5001) return MAP_TIERS[1].color;
  if (v >= 1001) return MAP_TIERS[2].color;
  if (v >= 501) return MAP_TIERS[3].color;
  return MAP_TIERS[4].color;
}

function growthText(value) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  const arrow = n >= 0 ? '▲' : '▼';
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${arrow} ${sign}${formatDecId(Math.abs(n), 2)}% dari tahun lalu`;
}

function classifyActivityTone(desc) {
  const text = String(desc || '').toLowerCase();
  if (
    text.includes('gagal') ||
    text.includes('blokir') ||
    text.includes('hapus') ||
    text.includes('error')
  ) {
    return 'danger';
  }
  if (text.includes('keluar') || text.includes('logout')) {
    return 'neutral';
  }
  return 'success';
}

function formatLogTime(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export default function PimpinanDashboardHomeView({
  user,
  prefs,
  selectedYear: parentYear,
  onYearChange,
  selectedWilayah: parentWilayah,
  onWilayahChange,
  onNavigate,
  onOpenAccountSettings,
  syncTick = 0
}) {
  const [selectedYear, setSelectedYear] = useState(parentYear ? String(parentYear) : '');
  const [selectedWilayah, setSelectedWilayah] = useState(parentWilayah || 'Nasional');
  const [mapHighlight, setMapHighlight] = useState('');
  const [metricFilter, setMetricFilter] = useState('both'); // 'both' | 'penduduk' | 'rumah'
  const [heatmapAgama, setHeatmapAgama] = useState('Semua');
  const [forecastHorizon, setForecastHorizon] = useState(5);
  const [focusPredYear, setFocusPredYear] = useState(2026);
  const [hoveredWorship, setHoveredWorship] = useState(null);
  const [pinnedWorship, setPinnedWorship] = useState(null);
  const [recentLogs, setRecentLogs] = useState([]);
  const [activeLogId, setActiveLogId] = useState(null);

  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [hoveredAgama, setHoveredAgama] = useState(null);
  const [pinnedAgama, setPinnedAgama] = useState(null);
  const [hoveredProv, setHoveredProv] = useState(null);
  const [tipPos, setTipPos] = useState({ x: 0, y: 0 });
  const [showDetail, setShowDetail] = useState(false);
  const [kpiHoverTicks, setKpiHoverTicks] = useState([0, 0, 0, 0]);
  const [donutSweep, setDonutSweep] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 1
      : 0
  );
  const mapZoom = usePimpinanMapZoom();
  const rootRef = useRef(null);

  const bumpKpiTick = (idx) => {
    setKpiHoverTicks((prev) => prev.map((v, i) => (i === idx ? v + 1 : v)));
  };

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      setLoadError(null);
      try {
        const res = await adminService.getPimpinanLaporanStatistik({
          tahun: selectedYear,
          wilayah: selectedWilayah,
          mapTahun: selectedYear
        });
        if (cancelled) return;
        if (res.success && res.data) {
          setData(res.data);
          if (!selectedYear && res.data.selectedYear) {
            setSelectedYear(String(res.data.selectedYear));
          }
        } else {
          setLoadError('Gagal memuat data dashboard dari server.');
        }
      } catch (err) {
        if (!cancelled) setLoadError(err.message || 'Gagal terhubung ke server.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [selectedYear, selectedWilayah, syncTick]);

  useEffect(() => {
    let cancelled = false;
    adminService
      .getLogs({ page: 1, limit: 6 })
      .then((res) => {
        if (!cancelled && res?.success && Array.isArray(res.data)) {
          setRecentLogs(res.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [syncTick]);

  const navigateToView = (viewKey) => {
    if (onNavigate) {
      onNavigate(viewKey);
    } else if (viewKey === 'pengaturan-akun' && onOpenAccountSettings) {
      onOpenAccountSettings();
    }
  };

  const handleYear = (yr) => {
    setSelectedYear(yr);
    if (onYearChange) onYearChange(yr);
  };

  const handleWilayah = (w) => {
    setSelectedWilayah(w);
    if (onWilayahChange) onWilayahChange(w);
  };

  const availableYears = data?.availableYears?.length ? data.availableYears : [];
  const summary = data?.summary || null;
  const agamaList = useMemo(() => {
    const filtered = (data?.agamaDistribution || []).filter((a) => a.agama !== 'Lainnya');
    return filtered.reduce(
      (acc, item) => {
        const pct = Number(item.percentage) || 0;
        acc.items.push({ ...item, pct, prevPct: acc.running });
        acc.running += pct;
        return acc;
      },
      { items: [], running: 0 }
    ).items;
  }, [data]);

  useEffect(() => {
    if (agamaList.length === 0) return undefined;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      const t = window.setTimeout(() => setDonutSweep(1), 16);
      return () => window.clearTimeout(t);
    }

    let rafId;
    const duration = 920;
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
  }, [agamaList.length, selectedYear, selectedWilayah]);

  const allProvinces = data?.allMapProvinces || [];
  const provinceByName = useMemo(() => {
    const m = {};
    for (const p of allProvinces) m[p.provinsi] = p;
    return m;
  }, [allProvinces]);

  const topAgama = agamaList[0] || null;
  const activeAgama = hoveredAgama || pinnedAgama;
  const centerAgama = activeAgama || topAgama;
  const rasioNumeric =
    summary?.totalPenduduk && summary?.totalRumahIbadah && Number(summary.totalRumahIbadah) > 0
      ? Math.round(Number(summary.totalPenduduk) / Number(summary.totalRumahIbadah))
      : null;
  const wilayahName =
    selectedWilayah === 'Nasional'
      ? null
      : PROVINCES_GEO.find((p) => String(p.id) === String(selectedWilayah))?.name || null;

  const worshipStats = useMemo(() => {
    const list = data?.worshipHouseStats || [];
    return list.reduce(
      (acc, item) => {
        const pct = Number(item.percentage) || 0;
        acc.items.push({ ...item, pct, prevPct: acc.running });
        acc.running += pct;
        return acc;
      },
      { items: [], running: 0 }
    ).items;
  }, [data]);
  const activeWorship = hoveredWorship || pinnedWorship;

  const trendSeries = data?.religionTrendSeries || [];
  const provinceTableData = data?.provinceTableData || [];
  const historicalSeries = useMemo(() => data?.historicalSeries || [], [data]);
  const forecastSeriesAll = useMemo(() => data?.forecastSeries || [], [data]);
  const forecastSeries = useMemo(
    () => forecastSeriesAll.slice(0, forecastHorizon),
    [forecastSeriesAll, forecastHorizon]
  );

  const activePredPoint = useMemo(() => {
    return (
      forecastSeries.find((p) => Number(p.tahun) === Number(focusPredYear)) ||
      forecastSeries[0] ||
      historicalSeries[historicalSeries.length - 1] ||
      null
    );
  }, [forecastSeries, historicalSeries, focusPredYear]);

  const predGrowthMetrics = useMemo(() => {
    if (historicalSeries.length < 2 || !forecastSeries.length) {
      return { avgPendGrowth: 0, avgRumahGrowth: 0 };
    }
    const firstHist = historicalSeries[0];
    const lastHist = historicalSeries[historicalSeries.length - 1];
    const yearsSpan = Math.max(1, lastHist.tahun - firstHist.tahun);
    const histPendGrowth =
      firstHist.penduduk > 0
        ? (((lastHist.penduduk - firstHist.penduduk) / firstHist.penduduk) * 100) / yearsSpan
        : 0;
    const nextRumahGrowth = activePredPoint?.rumahGrowth ?? 0;
    return {
      avgPendGrowth: Number(histPendGrowth.toFixed(2)),
      avgRumahGrowth: Number(Number(nextRumahGrowth).toFixed(2))
    };
  }, [historicalSeries, forecastSeries, activePredPoint]);

  const handleDownloadProvSummary = () => {
    if (!provinceTableData.length) return;
    const yrLabel = data?.selectedYear || selectedYear || '';
    const headers = [
      'No',
      'Kode Wilayah',
      'Provinsi',
      'Gugus Wilayah',
      'Tahun',
      'Total Penduduk (Jiwa)',
      'Jumlah Rumah Ibadah (Unit)',
      'Rasio (Jiwa/Rumah Ibadah)'
    ];
    const rows = provinceTableData.map((row) => [
      row.no,
      `"${row.kode_wilayah}"`,
      `"${row.provinsi}"`,
      `"${row.gugus_wilayah || ''}"`,
      yrLabel,
      row.totalPenduduk,
      row.totalRumahIbadah,
      `"${row.rasioFormatted}"`
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadCsvContent(`Laporan_Statistik_Provinsi_${yrLabel}.csv`, csvContent);
  };

  const pendudukGrowth = growthText(summary?.pendudukGrowth);
  const rumahGrowth = growthText(summary?.rumahGrowth);

  return (
    <div ref={rootRef} className="pimpinan-home-container pimpinan-home-animated">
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

      {/* ===================== HEADER ===================== */}
      <header className="pimpinan-top-header">
        <div className="pimpinan-title-row">
          <div className="pimpinan-home-icon-badge">
            <BarChart2 size={22} color="#064E3B" />
          </div>
          <div>
            <h1 className="pimpinan-header-title">Dashboard Pimpinan</h1>
            <p className="pimpinan-header-subtitle">
              Ringkasan informasi strategis tentang kependudukan, agama dan rumah ibadah di Indonesia
            </p>
          </div>
        </div>

        <div className="pimpinan-top-controls">
          <div className="pimpinan-select-filter pimpinan-pill-filter">
            <Calendar size={15} color="#064E3B" />
            <span>Tahun:</span>
            <select
              value={selectedYear}
              onChange={(e) => handleYear(e.target.value)}
              aria-label="Pilih Tahun"
              disabled={!availableYears.length}
            >
              {!availableYears.length && <option value="">...</option>}
              {availableYears.map((yr) => (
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
              onChange={(e) => handleWilayah(e.target.value)}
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

      {/* ===================== 4 KPI ===================== */}
      <section className="pimpinan-stats-grid">
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(0)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Users size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">
              {wilayahName ? `Total Penduduk ${wilayahName}` : 'Total Penduduk Indonesia'}
            </span>
            <span className="pimpinan-stat-value">
              {isLoading && !summary ? '...' : (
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
            {pendudukGrowth && (
              <span
                className="pimpinan-stat-growth positive"
                title={`Total aktual database: ${Number(summary?.totalPenduduk || 0).toLocaleString('id-ID')} Jiwa`}
              >
                {pendudukGrowth}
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

        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(1)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Building2 size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">Total Rumah Ibadah</span>
            <span className="pimpinan-stat-value">
              {isLoading && !summary ? '...' : (
                <AdminAnimatedNumber
                  value={summary?.totalRumahIbadah !== undefined ? Number(summary.totalRumahIbadah) : null}
                  isReady={summary?.totalRumahIbadah !== undefined}
                  fallback={summary?.totalRumahIbadahFormatted || '-'}
                  formatter={(v) => `${Math.round(v).toLocaleString('id-ID')} Unit`}
                  replayKey={kpiHoverTicks[1]}
                />
              )}
            </span>
            {rumahGrowth && <span className="pimpinan-stat-growth positive">{rumahGrowth}</span>}
          </div>
          <svg className="pimpinan-card-watermark-svg" viewBox="0 0 72 56" fill="none" aria-hidden="true">
            <path d="M36 8C24 14 20 22 20 30H52C52 22 48 14 36 8Z" fill="#CBD5E1" fillOpacity="0.42" />
            <rect x="16" y="30" width="40" height="22" rx="2" fill="#CBD5E1" fillOpacity="0.42" />
            <rect x="58" y="14" width="6" height="38" rx="1" fill="#94A3B8" fillOpacity="0.35" />
          </svg>
        </div>

        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(2)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Scale size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span
              className="pimpinan-stat-label"
              title="Rasio = total penduduk dibagi total rumah ibadah pada tahun dan wilayah terpilih."
            >
              Rasio Kecukupan Rumah Ibadah
            </span>
            <span className="pimpinan-stat-value">
              {isLoading && !summary ? '...' : (
                <AdminAnimatedNumber
                  value={rasioNumeric}
                  isReady={rasioNumeric !== null}
                  fallback={summary?.rasioKecukupanFormatted || '-'}
                  formatter={(v) => `1 : ${Math.round(v).toLocaleString('id-ID')}`}
                  replayKey={kpiHoverTicks[2]}
                />
              )}
            </span>
          </div>
          <svg className="pimpinan-card-watermark-svg" viewBox="0 0 64 56" fill="none" aria-hidden="true">
            <line x1="32" y1="8" x2="32" y2="48" stroke="#CBD5E1" strokeWidth="3.5" strokeOpacity="0.5" />
            <line x1="14" y1="18" x2="50" y2="18" stroke="#CBD5E1" strokeWidth="3" strokeOpacity="0.5" />
            <path d="M14 18L8 32H20L14 18Z" fill="#CBD5E1" fillOpacity="0.45" />
            <path d="M50 18L44 32H56L50 18Z" fill="#CBD5E1" fillOpacity="0.45" />
            <rect x="22" y="46" width="20" height="4" rx="2" fill="#CBD5E1" fillOpacity="0.5" />
          </svg>
        </div>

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
              {isLoading && !topAgama
                ? '...'
                : topAgama ? (
                  <AdminAnimatedNumber
                    value={Number(topAgama.percentage)}
                    isReady={Boolean(topAgama)}
                    fallback="-"
                    formatter={(v) => `${topAgama.agama} (${formatDecId(v, 1)}%)`}
                    replayKey={kpiHoverTicks[3]}
                  />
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

      {/* ===================== ROW 2 ===================== */}
      <section className="pimpinan-home-two-cols">
        {/* Distribusi Penduduk Berdasarkan Agama */}
        <div className="pimpinan-panel-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <BarChart2 size={17} color="#FFFFFF" />
              <span>Distribusi Penduduk Berdasarkan Agama</span>
            </div>
            <button type="button" className="pimpinan-header-link-btn" onClick={() => setShowDetail(true)}>
              <span>Lihat Detail</span>
              <ArrowRight size={13} />
            </button>
          </div>
          <div className="pimpinan-panel-body">
            <div className="pimpinan-home-donut-row">
              <div className="pimpinan-home-donut-box">
                <svg width="168" height="168" viewBox="0 0 42 42" style={{ overflow: 'visible' }}>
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
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#E2E8F0" strokeWidth="6.4" />
                  {agamaList.map((seg) => {
                    const drawnPct = Math.max(0, Math.min(seg.pct, donutSweep * 100 - seg.prevPct));
                    const isFocused = activeAgama?.agama === seg.agama;
                    const isDimmed = Boolean(activeAgama) && !isFocused;
                    return (
                      <circle
                        key={seg.agama}
                        cx="21"
                        cy="21"
                        r="15.915"
                        fill="transparent"
                        stroke={AGAMA_COLORS[seg.agama === 'Kristen Katolik' ? 'Katolik' : seg.agama] || '#059669'}
                        strokeWidth={isFocused ? '7.8' : '6.4'}
                        strokeDasharray={`${drawnPct} ${Math.max(0, 100 - drawnPct)}`}
                        strokeDashoffset={100 - seg.prevPct + 25}
                        className={`pimp-home-donut-slice ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                        onMouseEnter={() => setHoveredAgama(seg)}
                        onMouseLeave={() => setHoveredAgama(null)}
                        onClick={() =>
                          setPinnedAgama((prev) => (prev?.agama === seg.agama ? null : seg))
                        }
                      />
                    );
                  })}
                </svg>
                <div key={centerAgama?.agama || 'empty'} className="pimpinan-vis-donut-center pimp-donut-center-anim">
                  <span
                    className="vis-center-big"
                    style={{
                      fontSize: '1.45rem',
                      color: centerAgama ? AGAMA_COLORS[centerAgama.agama === 'Kristen Katolik' ? 'Katolik' : centerAgama.agama] || '#064E3B' : '#064E3B'
                    }}
                  >
                    {centerAgama
                      ? `${formatDecId(centerAgama.pct * donutSweep, 1)}%`
                      : '-'}
                  </span>
                  <span className="vis-center-sub">{centerAgama?.agama || ''}</span>
                </div>
              </div>

              <div className="pimpinan-home-legend">
                {agamaList.map((item, idx) => {
                  const isFocused = activeAgama?.agama === item.agama;
                  const isDimmed = Boolean(activeAgama) && !isFocused;
                  const col = AGAMA_COLORS[item.agama] || '#059669';
                  return (
                    <div
                      key={item.agama}
                      style={{ '--leg-idx': idx, '--leg-color': col }}
                      className={`pimpinan-vis-legend-row pimp-home-legend-row ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                      onMouseEnter={() => setHoveredAgama(item)}
                      onMouseLeave={() => setHoveredAgama(null)}
                      onClick={() =>
                        setPinnedAgama((prev) => (prev?.agama === item.agama ? null : item))
                      }
                      title={`${item.agama}: ${Number(item.total || 0).toLocaleString('id-ID')} Jiwa`}
                    >
                      <div className="pimp-home-legend-top">
                        <div className="vis-legend-left">
                          <span
                            className="vis-legend-dot"
                            style={{ backgroundColor: col }}
                          />
                          <span className="vis-legend-label">{item.agama}</span>
                        </div>
                        <span className="vis-legend-pct">{formatDecId(item.percentage, 1)}%</span>
                      </div>
                      <span className="pimp-home-legend-bar" aria-hidden="true">
                        <span
                          className="pimp-home-legend-bar-fill"
                          style={{
                            width: `${Math.max(item.pct > 0 ? 2 : 0, item.pct * donutSweep)}%`,
                            backgroundColor: col
                          }}
                        />
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Peta Persebaran Rumah Ibadah */}
        <div className="pimpinan-panel-card pimpinan-map-panel-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <MapPin size={17} color="#FFFFFF" />
              <span>Peta Persebaran Rumah Ibadah</span>
            </div>
            <div className="pimpinan-vis-pill-select">
              <select
                value={mapHighlight}
                onChange={(e) => setMapHighlight(e.target.value)}
                aria-label="Sorot Provinsi pada Peta"
              >
                <option value="">Seluruh Indonesia</option>
                {PROVINCES_GEO.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="pimpinan-panel-body">
            <div className="pimpinan-home-map-row">
              <PimpinanLeafletMap
                provincesData={allProvinces}
                mode="rumahIbadah"
                colorPalette="frontend"
                selectedProvinsi={mapHighlight || (selectedWilayah !== 'Nasional' ? selectedWilayah : '')}
                year={data?.selectedYear || selectedYear}
                height={240}
                modalTitle={`Peta Geografis Persebaran Rumah Ibadah Indonesia (Tahun ${data?.selectedYear || selectedYear})`}
                onSelectProvince={(stats) => {
                  if (stats?.provinsi) {
                    setMapHighlight((prev) => (prev === stats.provinsi ? '' : stats.provinsi));
                  }
                }}
              />

              <div className="pimpinan-home-map-legend">
                <div className="vis-map-legend-title">Jumlah Rumah Ibadah</div>
                {MAP_TIERS.map((t) => (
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

      {/* ===================== ROW 3 ===================== */}
      <section className="pimpinan-home-two-cols pimpinan-home-two-cols-equal">
        {/* Perbandingan Antarwilayah */}
        <div className="pimpinan-panel-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <BarChart2 size={17} color="#FFFFFF" />
              <span>Perbandingan Antarwilayah</span>
            </div>
            <div className="pimpinan-vis-toggle-pills">
              <button
                type="button"
                className={`vis-toggle-pill ${metricFilter !== 'rumah' ? 'active' : ''}`}
                onClick={() => setMetricFilter((p) => (p === 'penduduk' ? 'both' : 'penduduk'))}
              >
                Penduduk
              </button>
              <button
                type="button"
                className={`vis-toggle-pill ${metricFilter === 'rumah' ? 'active' : ''}`}
                onClick={() => setMetricFilter((p) => (p === 'rumah' ? 'both' : 'rumah'))}
              >
                Rumah Ibadah
              </button>
            </div>
          </div>
          <div className="pimpinan-panel-body">
            <div className="pimpinan-chart-legend" style={{ marginBottom: 10, gap: 16, justifyContent: 'center' }}>
              <div className="legend-key">
                <span className="key-dot key-dot-dark" />
                <span>Penduduk (Juta)</span>
              </div>
              <div className="legend-key">
                <span className="key-dot" style={{ background: '#6EE7B7' }} />
                <span>Rumah Ibadah (Ribu)</span>
              </div>
            </div>
            <RegionalBarChart data={data?.regionalComparison || []} metric={metricFilter} height={235} />
          </div>
        </div>

        {/* Hubungan Penduduk dan Rumah Ibadah */}
        <div className="pimpinan-panel-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <TrendingUp size={17} color="#FFFFFF" />
              <span>Hubungan Penduduk dan Rumah Ibadah</span>
            </div>
            <button
              type="button"
              className="pimpinan-header-link-btn"
              onClick={() => navigateToView('visualisasi-data')}
            >
              <span>Visualisasi Data</span>
              <ArrowRight size={13} />
            </button>
          </div>
          <div className="pimpinan-panel-body" style={{ paddingTop: 12 }}>
            <ScatterPlotChart points={data?.scatterPoints || []} korelasi={data?.korelasi ?? null} />
          </div>
        </div>
      </section>

      {/* ===================== ROW 4: LAPORAN STATISTIK (TREN AGAMA) & VISUALISASI DATA (KOMPOSISI RUMAH IBADAH) ===================== */}
      <section className="pimpinan-home-two-cols pimpinan-home-two-cols-equal">
        {/* Laporan Statistik: Tren Jumlah Penduduk Berdasarkan Agama */}
        <div className="pimpinan-panel-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <BarChart2 size={17} color="#FFFFFF" />
              <span>Tren Penduduk Berdasarkan Agama</span>
            </div>
            <button
              type="button"
              className="pimpinan-header-link-btn"
              onClick={() => navigateToView('laporan-statistik')}
            >
              <span>Laporan Statistik</span>
              <ArrowRight size={13} />
            </button>
          </div>
          <div className="pimpinan-panel-body">
            <PimpinanReligionTrendChart
              trendSeries={trendSeries}
              selectedWilayah={selectedWilayah}
              selectedYear={data?.selectedYear || selectedYear}
            />
          </div>
        </div>

        {/* Visualisasi Data: Komposisi Rumah Ibadah */}
        <div className="pimpinan-panel-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <Landmark size={17} color="#FFFFFF" />
              <span>Statistik &amp; Komposisi Rumah Ibadah</span>
            </div>
            <button
              type="button"
              className="pimpinan-header-link-btn"
              onClick={() => navigateToView('visualisasi-data')}
            >
              <span>Lihat Detail</span>
              <ArrowRight size={13} />
            </button>
          </div>
          <div className="pimpinan-panel-body">
            <div className="pimpinan-worship-donut-layout">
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
                          ? `Gereja Protestan: ${Number(item.protestanTotal || 0).toLocaleString('id-ID')} | Gereja Katolik: ${Number(item.katolikTotal || 0).toLocaleString('id-ID')}`
                          : `${item.jenis}: ${Number(item.total || 0).toLocaleString('id-ID')} Unit`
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
      </section>

      {/* ===================== ROW 5: HEATMAP PERSEBARAN AGAMA & RINGKASAN STATISTIK PER PROVINSI ===================== */}
      <section className="pimpinan-home-two-cols pimpinan-home-two-cols-equal">
        {/* Visualisasi Data: Heatmap Persebaran Agama */}
        <div className="pimpinan-panel-card pimpinan-map-panel-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <LayoutGrid size={17} color="#FFFFFF" />
              <span>Heatmap Persebaran Agama</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div className="pimpinan-vis-pill-select">
                <span>Agama:</span>
                <select
                  value={heatmapAgama}
                  onChange={(e) => setHeatmapAgama(e.target.value)}
                  aria-label="Filter Agama Heatmap Dashboard"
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
              <button
                type="button"
                className="pimpinan-header-link-btn"
                onClick={() => navigateToView('visualisasi-data')}
              >
                <span>Detail</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
          <div className="pimpinan-panel-body">
            <div className="pimpinan-heatmap-scale-bar">
              <span>Rendah</span>
              <div className="heatmap-gradient-strip" />
              <span>Tinggi</span>
            </div>
            <PimpinanLeafletMap
              provincesData={allProvinces}
              mode="heatmap"
              selectedAgama={heatmapAgama}
              selectedProvinsi={selectedWilayah !== 'Nasional' ? selectedWilayah : ''}
              year={data?.selectedYear || selectedYear}
              height={225}
              modalTitle={`Heatmap Persebaran Agama (${heatmapAgama}) di Indonesia — Tahun ${data?.selectedYear || selectedYear}`}
            />
          </div>
        </div>

        {/* Laporan Statistik: Ringkasan Statistik per Provinsi */}
        <div className="pimpinan-panel-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <List size={17} color="#FFFFFF" />
              <span>Ringkasan Statistik per Provinsi</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className="pimpinan-btn-download-white"
                onClick={handleDownloadProvSummary}
                disabled={!provinceTableData.length}
                title="Unduh CSV Laporan Provinsi"
              >
                <Download size={13} />
                <span>Unduh CSV</span>
              </button>
              <button
                type="button"
                className="pimpinan-header-link-btn"
                onClick={() => navigateToView('laporan-statistik')}
              >
                <span>Lihat Semua</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
          <div className="pimpinan-panel-body" style={{ padding: 0 }}>
            <div className="pimpinan-prov-table-wrap">
              <table className="pimpinan-prov-summary-table">
                <thead>
                  <tr>
                    <th style={{ width: '42px', textAlign: 'center' }}>No</th>
                    <th>Provinsi</th>
                    <th style={{ textAlign: 'right' }}>Penduduk</th>
                    <th style={{ textAlign: 'right' }}>Rumah Ibadah</th>
                    <th style={{ textAlign: 'center' }}>Rasio</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '24px', color: '#64748B' }}>
                        Memuat ringkasan provinsi...
                      </td>
                    </tr>
                  ) : provinceTableData.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '24px', color: '#94A3B8' }}>
                        Tidak ada data provinsi untuk filter terpilih.
                      </td>
                    </tr>
                  ) : (
                    provinceTableData.slice(0, 5).map((row) => (
                      <tr key={row.kode_wilayah}>
                        <td style={{ textAlign: 'center', fontWeight: 600 }}>{row.no}</td>
                        <td style={{ fontWeight: 700, color: '#0F172A' }}>{row.provinsi}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                          {Number(row.totalPenduduk || 0).toLocaleString('id-ID')}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                          {Number(row.totalRumahIbadah || 0).toLocaleString('id-ID')}
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: 700, color: '#064E3B', fontVariantNumeric: 'tabular-nums' }}>
                          {row.rasioFormatted}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== ROW 6: ANALISIS & PREDIKSI TREN (2021–2030) ===================== */}
      <section className="pimpinan-pred-main-panel" style={{ marginBottom: '18px' }}>
        <div className="pimpinan-panel-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <TrendingUp size={17} color="#FFFFFF" />
              <span>Analisis &amp; Prediksi Tren Penduduk dan Rumah Ibadah</span>
            </div>
            <div className="pimpinan-pred-header-controls">
              <div className="pimpinan-vis-pill-select">
                <select
                  value={forecastHorizon}
                  onChange={(e) => setForecastHorizon(Number(e.target.value))}
                  aria-label="Pilih Horizon Prediksi Dashboard"
                >
                  <option value={5}>Prediksi 5 Tahun ke Depan</option>
                  <option value={3}>Prediksi 3 Tahun ke Depan</option>
                </select>
              </div>
              <button
                type="button"
                className="pimpinan-header-link-btn"
                onClick={() => navigateToView('analisis-prediksi')}
              >
                <span>Lihat Detail</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>

          <div className="pimpinan-panel-body" style={{ padding: '16px 22px 18px' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px',
                marginBottom: '14px',
                padding: '10px 14px',
                borderRadius: '10px',
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', color: '#334155' }}>
                <Lightbulb size={16} color="#064E3B" />
                <span>
                  Pertumbuhan historis penduduk{' '}
                  <strong style={{ color: '#064E3B' }}>
                    {predGrowthMetrics.avgPendGrowth >= 0 ? '+' : ''}
                    {formatDecId(predGrowthMetrics.avgPendGrowth, 2)}%/thn
                  </strong>{' '}
                  &amp; rumah ibadah{' '}
                  <strong style={{ color: '#047857' }}>
                    {predGrowthMetrics.avgRumahGrowth >= 0 ? '+' : ''}
                    {formatDecId(predGrowthMetrics.avgRumahGrowth, 2)}%/thn
                  </strong>
                </span>
              </div>
              {activePredPoint && (
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#064E3B' }}>
                  Target {activePredPoint.tahun}: {Number(activePredPoint.penduduk || 0).toLocaleString('id-ID')} Jiwa •{' '}
                  {Number(activePredPoint.rumahIbadah || 0).toLocaleString('id-ID')} Unit (1 : {activePredPoint.rasio || '-'})
                </div>
              )}
            </div>

            <PimpinanPredictionTrendChart
              historicalSeries={historicalSeries}
              forecastSeries={forecastSeries}
              selectedWilayah={selectedWilayah}
              forecastHorizon={forecastHorizon}
              focusPredYear={focusPredYear}
              onFocusYearChange={setFocusPredYear}
            />
          </div>
        </div>
      </section>

      {/* ===================== ROW 7: PENGATURAN AKUN & AKTIVITAS TERAKHIR (SESUAI POLA ADMIN DASHBOARD) ===================== */}
      <section className="pimpinan-home-two-cols pimpinan-home-two-cols-equal">
        {/* Pengaturan Akun */}
        <div className="pimpinan-panel-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <Settings size={17} color="#FFFFFF" />
              <span>Pengaturan Akun</span>
            </div>
            <button
              type="button"
              className="pimpinan-header-link-btn"
              onClick={() => navigateToView('pengaturan-akun')}
            >
              <span>Kelola Akun</span>
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="pimpinan-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="admin-dash-account-header">
              <div className="admin-dash-avatar">
                {(user?.nama_lengkap || user?.username || 'P').charAt(0).toUpperCase()}
              </div>
              <div className="admin-dash-account-info">
                <div className="admin-dash-account-name">
                  {user?.nama_lengkap || user?.username || 'Pimpinan'}
                </div>
                <div className="admin-dash-account-meta">
                  Peran: {user?.role === 'pimpinan' ? 'Pimpinan' : 'Administrator'}
                </div>
              </div>
            </div>

            <table className="admin-exec-report-table admin-dash-compact-table">
              <tbody>
                <tr>
                  <td className="admin-dash-row-label">Tema Tampilan</td>
                  <td className="admin-dash-row-count">{prefs?.tema === 'gelap' ? 'Mode Gelap' : 'Mode Terang'}</td>
                </tr>
                <tr>
                  <td className="admin-dash-row-label">Bahasa Antarmuka</td>
                  <td className="admin-dash-row-count">{prefs?.bahasa === 'en' ? 'English' : 'Indonesia'}</td>
                </tr>
                <tr>
                  <td className="admin-dash-row-label">Baris per Halaman</td>
                  <td className="admin-dash-row-count">{prefs?.perHalaman || 10} baris</td>
                </tr>
              </tbody>
            </table>

            <div className="admin-dash-footer-action">
              <button
                type="button"
                className="admin-btn-unduh-pill"
                onClick={() => navigateToView('pengaturan-akun')}
              >
                <Settings size={13} />
                <span>Buka Pengaturan Akun</span>
              </button>
            </div>
          </div>
        </div>

        {/* Log Aktivitas: Aktivitas Terakhir */}
        <div className="pimpinan-panel-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <Clock size={17} color="#FFFFFF" />
              <span>Log Aktivitas Terakhir</span>
              <span
                className="admin-live-pill"
                style={{ background: 'rgba(255,255,255,0.16)', color: '#ECFDF5', borderColor: 'rgba(255,255,255,0.28)' }}
                title="Pemantauan log aktivitas aktif"
              >
                <span className="admin-live-dot" style={{ background: '#34D399' }} />
                Live
              </span>
            </div>
            <button
              type="button"
              className="pimpinan-header-link-btn"
              onClick={() => navigateToView('log-aktivitas')}
            >
              <span>Lihat Semua</span>
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="pimpinan-panel-body">
            {recentLogs.length === 0 ? (
              <p className="empty-text">Belum ada aktivitas tercatat.</p>
            ) : (
              <div className="admin-activity-timeline">
                {recentLogs.slice(0, 6).map((log, idx) => {
                  const tone = classifyActivityTone(log.deskripsi);
                  const isSelected = activeLogId === log.id;
                  return (
                    <div
                      key={log.id}
                      role="button"
                      tabIndex={0}
                      data-tone={tone}
                      className={`admin-timeline-item${isSelected ? ' is-selected' : ''}`}
                      style={{ '--admin-item-idx': idx }}
                      onClick={() => setActiveLogId((prev) => (prev === log.id ? null : log.id))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveLogId((prev) => (prev === log.id ? null : log.id));
                        }
                      }}
                    >
                      <span className="admin-timeline-dot" />
                      <div className="admin-timeline-content">
                        <div className="admin-timeline-title-row">
                          <span className="admin-timeline-title">{log.deskripsi}</span>
                          {idx === 0 && <span className="admin-timeline-latest-tag">Terbaru</span>}
                        </div>
                        <div className="admin-timeline-meta">
                          <span>{formatLogTime(log.created_at)}</span>
                          <span>•</span>
                          <span className="admin-timeline-actor">Oleh {log.username}</span>
                          {isSelected && (
                            <button
                              type="button"
                              className="admin-timeline-jump"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigateToView('log-aktivitas');
                              }}
                            >
                              Buka Log →
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ===================== MODAL DETAIL AGAMA ===================== */}
      {showDetail && (
        <div className="pimpinan-modal-overlay" onClick={() => setShowDetail(false)}>
          <div className="pimpinan-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="pimpinan-modal-header">
              <div>
                <h3 className="pimpinan-modal-title">
                  Rincian Distribusi Penduduk Berdasarkan Agama (Tahun {data?.selectedYear || selectedYear})
                </h3>
                <p className="pimpinan-modal-subtitle">
                  Total Penduduk: {Number(summary?.totalPenduduk || 0).toLocaleString('id-ID')} Jiwa
                  {wilayahName ? ` • ${wilayahName}` : ' • Nasional'}
                </p>
              </div>
              <button type="button" className="pimpinan-modal-close" onClick={() => setShowDetail(false)}>
                <X size={20} />
              </button>
            </div>
            <table className="pimpinan-prov-summary-table">
              <thead>
                <tr>
                  <th>Agama</th>
                  <th style={{ textAlign: 'right' }}>Jumlah Pemeluk (Jiwa)</th>
                  <th style={{ textAlign: 'right' }}>Persentase</th>
                </tr>
              </thead>
              <tbody>
                {(data?.agamaDistribution || []).map((ag) => (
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
          </div>
        </div>
      )}
    </div>
  );
}
