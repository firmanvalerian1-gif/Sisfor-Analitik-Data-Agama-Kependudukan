// src/pages/admin/PimpinanAnalisisPrediksiView.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { adminService } from '../../services/adminService';
import { AdminAnimatedNumber } from './AdminDashboardView';
import { downloadCsvContent } from '../../services/dataService';
import { generatePimpinanPrediksiPdf } from '../../utils/adminReportPdf';
import garudaRiImg from '../../assets/garuda-hd-clean.png';
import {
  Users,
  Home,
  Calendar,
  MapPin,
  BarChart2,
  TrendingUp,
  Download,
  Lightbulb,
  Target,
  ShieldCheck,
  ChevronDown,
  AlertCircle
} from 'lucide-react';
import { PROVINCES_GEO } from '../../data/provinceGeo';

function formatDecId(val, digits = 2) {
  return Number(val || 0).toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

export default function PimpinanAnalisisPrediksiView({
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
  const [forecastHorizon, setForecastHorizon] = useState(5); // 5 years ahead (2026-2030) or 3 (2026-2028)
  const [focusPredYear, setFocusPredYear] = useState(2026);
  const [hoveredYear, setHoveredYear] = useState(null);
  const [hoveredSeries, setHoveredSeries] = useState(null); // 'penduduk' | 'rumah' | null
  const [kpiHoverTicks, setKpiHoverTicks] = useState([0, 0, 0]);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const bumpKpiTick = (idx) => {
    setKpiHoverTicks((prev) => prev.map((v, i) => (i === idx ? v + 1 : v)));
  };

  const [predData, setPredData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const loadPredictionData = async (yr, wil) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await adminService.getPimpinanLaporanStatistik({
        tahun: yr,
        wilayah: wil
      });
      if (res.success && res.data) {
        setPredData(res.data);
      } else {
        setLoadError('Gagal memuat data analisis & prediksi dari server.');
      }
    } catch (err) {
      console.error('Error loading analisis & prediksi:', err);
      setLoadError(err.message || 'Gagal terhubung ke server.');
    } finally {
      setIsLoading(false);
    }
  };

  const exportMenuRef = useRef(null);
  const chartSvgRef = useRef(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadPredictionData(selectedYear, selectedWilayah);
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

  const availableYears = predData?.availableYears?.length
    ? predData.availableYears
    : [2026, 2025, 2024, 2023, 2022, 2021];

  const historicalSeries = predData?.historicalSeries || [];
  const forecastSeriesAll = predData?.forecastSeries || [];
  const forecastSeries = useMemo(
    () => forecastSeriesAll.slice(0, forecastHorizon),
    [forecastSeriesAll, forecastHorizon]
  );

  const chartSeries = useMemo(
    () => [...historicalSeries, ...forecastSeries],
    [historicalSeries, forecastSeries]
  );

  // Target prediction KPI card point (defaults to 2026, or whichever forecast year user clicks)
  const activePredPoint = useMemo(() => {
    return (
      forecastSeries.find((p) => Number(p.tahun) === Number(focusPredYear)) ||
      forecastSeries[0] ||
      historicalSeries[historicalSeries.length - 1] ||
      null
    );
  }, [forecastSeries, historicalSeries, focusPredYear]);

  const lastPredPoint = forecastSeries[forecastSeries.length - 1] || activePredPoint;

  // Compute average annual growth rates across the series (preserve negative trends)
  const growthMetrics = useMemo(() => {
    if (historicalSeries.length < 2 || !forecastSeries.length) {
      return { avgPendGrowth: null, avgRumahGrowth: null };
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

  const ratioStabilityLabel = useMemo(() => {
    const lastHistRatio = historicalSeries[historicalSeries.length - 1]?.rasio;
    const targetPredRatio = lastPredPoint?.rasio;
    if (!targetPredRatio) return 'Belum Tersedia';
    if (!lastHistRatio) return 'Proyeksi Rasio';
    const pctDiff = ((targetPredRatio - lastHistRatio) / lastHistRatio) * 100;
    if (Math.abs(pctDiff) <= 10) return 'Rasio Tetap Stabil';
    return pctDiff > 10 ? 'Beban Rasio Meningkat' : 'Rasio Lebih Ideal';
  }, [historicalSeries, lastPredPoint]);

  const wilayahLabel =
    selectedWilayah === 'Nasional'
      ? 'Indonesia'
      : PROVINCES_GEO.find((p) => String(p.id) === String(selectedWilayah))?.name || 'Wilayah';

  const formatCompactPenduduk = (num) => {
    const val = Number(num || 0);
    if (val >= 1_000_000) {
      return `${formatDecId(val / 1_000_000, 2)} Juta Jiwa`;
    }
    return `${val.toLocaleString('id-ID')} Jiwa`;
  };

  // Export CSV for Analisis & Prediksi
  const handleExportCsv = () => {
    setShowExportMenu(false);
    if (!chartSeries.length) return;
    const headers = [
      'Tahun',
      'Kategori Data',
      'Wilayah',
      'Jumlah Penduduk (Jiwa)',
      'Penduduk (Juta Jiwa)',
      'Jumlah Rumah Ibadah (Unit)',
      'Rumah Ibadah (Ribu Unit)',
      'Rasio Kecukupan (Jiwa/Unit)'
    ];
    const rows = chartSeries.map((pt) => [
      pt.tahun,
      `"${pt.isForecast ? 'Prediksi Regresi Linier' : 'Data Aktual Database'}"`,
      `"${wilayahLabel}"`,
      pt.penduduk,
      `"${formatDecId(pt.pendudukJuta, 2)}"`,
      pt.rumahIbadah,
      `"${formatDecId(pt.rumahRibu, 2)}"`,
      `"1 : ${pt.rasio || '-'}"`
    ]);

    const startYr = chartSeries[0]?.tahun || 2021;
    const endYr = chartSeries[chartSeries.length - 1]?.tahun || 2030;
    const safeWilayah = String(wilayahLabel || 'Indonesia').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadCsvContent(`Analisis_Prediksi_${safeWilayah}_${startYr}_${endYr}.csv`, csvContent);
  };

  const handlePrint = async () => {
    setShowExportMenu(false);
    if (isExportingPdf || !chartSeries.length) return;
    setIsExportingPdf(true);
    try {
      await generatePimpinanPrediksiPdf({
        wilayahLabel,
        forecastHorizon,
        chartSeries,
        growthMetrics,
        activePredPoint,
        lastPredPoint,
        chartSvgNode: chartSvgRef.current,
        logoSrc: garudaRiImg
      });
    } catch (err) {
      console.error('Export PDF Analisis & Prediksi error:', err);
      setLoadError(err?.message || 'Gagal mengunduh PDF Analisis & Prediksi.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Chart coordinate scaling (maps 10 points cleanly across SVG 900 x 210)
  const SVG_W = 900;
  const SVG_H = 215;
  const PAD_L = 42;
  const PAD_R = 38;
  const totalPts = Math.max(2, chartSeries.length);
  const getX = (idx) => PAD_L + (idx * (SVG_W - PAD_L - PAD_R)) / (totalPts - 1);

  // Dynamic Y mapping so upper line (Penduduk) sits cleanly in the upper band (y: 36..62)
  // and lower line (Rumah Ibadah) sits cleanly in the lower band (y: 112..142)
  const pendValues = chartSeries.map((p) => Number(p.pendudukJuta) || 0);
  const rumValues = chartSeries.map((p) => Number(p.rumahRibu) || 0);
  const minPend = Math.min(...pendValues, 0);
  const maxPend = Math.max(...pendValues, 1);
  const minRum = Math.min(...rumValues, 0);
  const maxRum = Math.max(...rumValues, 1);

  const getPendY = (val) => {
    const span = Math.max(0.01, maxPend - minPend);
    const norm = (Number(val) - minPend) / span;
    return 62 - norm * 26; // y from 62 up to 36
  };

  const getRumY = (val) => {
    const span = Math.max(0.01, maxRum - minRum);
    const norm = (Number(val) - minRum) / span;
    return 140 - norm * 26; // y from 140 up to 114
  };

  // Divider X between last historical year (2025) and first forecast year (2026)
  const lastHistIdx = Math.max(0, historicalSeries.length - 1);
  const dividerX =
    forecastSeries.length > 0
      ? (getX(lastHistIdx) + getX(lastHistIdx + 1)) / 2
      : SVG_W - PAD_R;

  return (
    <div className="pimpinan-prediksi-container pimp-pred-animated">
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
          TOP HEADER BAR (ANALISIS & PREDIKSI)
          ======================================================== */}
      <header className="pimpinan-top-header">
        <div className="pimpinan-title-row">
          <div className="pimpinan-home-icon-badge">
            <TrendingUp size={22} color="#064E3B" />
          </div>
          <div>
            <h1 className="pimpinan-header-title">Analisis &amp; Prediksi</h1>
            <p className="pimpinan-header-subtitle">
              Prediksi dan analisis mendalam untuk mendukung pengambilan keputusan strategis
            </p>
          </div>
        </div>

        <div className="pimpinan-top-controls">
          <div className="pimpinan-select-filter pimpinan-pill-filter">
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

          <div className="pimpinan-select-filter pimpinan-pill-filter">
            <MapPin size={15} color="#064E3B" />
            <span>Wilayah:</span>
            <select
              value={selectedWilayah}
              onChange={(e) => handleWilayahChange(e.target.value)}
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

      {/* ========================================================
          ROW 1: 3 PREDICTION KPI CARDS
          ======================================================== */}
      <section className="pimpinan-pred-kpi-grid">
        {/* Card 1: Prediksi Penduduk Indonesia */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(0)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Users size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">
              Prediksi Penduduk {wilayahLabel}
              <br />
              (Tahun {activePredPoint?.tahun || 2026})
            </span>
            <span className="pimpinan-stat-value">
              {isLoading ? '...' : (
                <AdminAnimatedNumber
                  value={activePredPoint?.penduduk !== undefined ? Number(activePredPoint.penduduk) : null}
                  isReady={activePredPoint?.penduduk !== undefined}
                  fallback={formatCompactPenduduk(activePredPoint?.penduduk)}
                  formatter={(v) => formatCompactPenduduk(Math.round(v))}
                  replayKey={kpiHoverTicks[0]}
                />
              )}
            </span>
            <span className={`pimpinan-stat-growth ${growthMetrics.avgPendGrowth < 0 ? 'negative' : 'positive'}`}>
              {growthMetrics.avgPendGrowth < 0 ? '▼ -' : '▲ +'}{formatDecId(Math.abs(growthMetrics.avgPendGrowth), 2)}% dari tahun sebelumnya
            </span>
          </div>
          {/* Soft rising area sparkline watermark */}
          <svg className="pimpinan-pred-spark-watermark" viewBox="0 0 90 54" fill="none" aria-hidden="true">
            <path
              d="M4 46L22 34L40 37L62 18L86 8V52H4V46Z"
              fill="#CBD5E1"
              fillOpacity="0.42"
            />
            <path
              d="M4 46L22 34L40 37L62 18L86 8"
              stroke="#94A3B8"
              strokeWidth="2"
              strokeOpacity="0.45"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Card 2: Prediksi Rumah Ibadah */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(1)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Home size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">
              Prediksi Rumah Ibadah
              <br />
              (Tahun {activePredPoint?.tahun || 2026})
            </span>
            <span className="pimpinan-stat-value">
              {isLoading ? '...' : (
                <AdminAnimatedNumber
                  value={activePredPoint?.rumahIbadah !== undefined ? Number(activePredPoint.rumahIbadah) : null}
                  isReady={activePredPoint?.rumahIbadah !== undefined}
                  fallback={`${Number(activePredPoint?.rumahIbadah || 0).toLocaleString('id-ID')} Unit`}
                  formatter={(v) => `${Math.round(v).toLocaleString('id-ID')} Unit`}
                  replayKey={kpiHoverTicks[1]}
                />
              )}
            </span>
            <span className={`pimpinan-stat-growth ${growthMetrics.avgRumahGrowth < 0 ? 'negative' : 'positive'}`}>
              {growthMetrics.avgRumahGrowth < 0 ? '▼ -' : '▲ +'}{formatDecId(Math.abs(growthMetrics.avgRumahGrowth), 2)}% dari tahun sebelumnya
            </span>
          </div>
          <svg className="pimpinan-pred-spark-watermark" viewBox="0 0 90 54" fill="none" aria-hidden="true">
            <path
              d="M4 48L24 36L44 38L66 20L86 10V52H4V48Z"
              fill="#CBD5E1"
              fillOpacity="0.42"
            />
            <path
              d="M4 48L24 36L44 38L66 20L86 10"
              stroke="#94A3B8"
              strokeWidth="2"
              strokeOpacity="0.45"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Card 3: Rasio Kecukupan Rumah Ibadah */}
        <div
          className="pimpinan-stat-card pimpinan-stat-card-watermark"
          onMouseEnter={() => bumpKpiTick(2)}
        >
          <div className="pimpinan-stat-icon-wrapper">
            <Target size={24} color="#FFFFFF" />
          </div>
          <div className="pimpinan-stat-info" style={{ position: 'relative', zIndex: 2 }}>
            <span className="pimpinan-stat-label">Rasio Kecukupan Rumah Ibadah</span>
            <span className="pimpinan-stat-value">
              {isLoading ? '...' : (
                <AdminAnimatedNumber
                  value={activePredPoint?.rasio !== undefined && activePredPoint?.rasio !== null ? Number(activePredPoint.rasio) : null}
                  isReady={Boolean(activePredPoint?.rasio)}
                  fallback="-"
                  formatter={(v) => `1 : ${Math.round(v).toLocaleString('id-ID')}`}
                  replayKey={kpiHoverTicks[2]}
                />
              )}
            </span>
            <div className="pimpinan-status-badge-wrap">
              <span className="pimpinan-status-pill">Dalam Batas Normal</span>
            </div>
          </div>
          <svg className="pimpinan-pred-spark-watermark" viewBox="0 0 76 54" fill="none" aria-hidden="true">
            <rect x="8" y="34" width="10" height="18" rx="2" fill="#CBD5E1" fillOpacity="0.42" />
            <rect x="24" y="26" width="10" height="26" rx="2" fill="#CBD5E1" fillOpacity="0.42" />
            <rect x="40" y="18" width="10" height="34" rx="2" fill="#CBD5E1" fillOpacity="0.42" />
            <rect x="56" y="10" width="10" height="42" rx="2" fill="#CBD5E1" fillOpacity="0.42" />
          </svg>
        </div>
      </section>

      {/* ========================================================
          ROW 2: PREDIKSI TREN PENDUDUK DAN RUMAH IBADAH (2021-2030)
          ======================================================== */}
      <section className="pimpinan-pred-main-panel">
        <div className="pimpinan-panel-card pimp-pred-chart-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <BarChart2 size={18} color="#FFFFFF" />
              <span>Prediksi Tren Penduduk dan Rumah Ibadah</span>
            </div>

            <div className="pimpinan-pred-header-controls">
              <span className="pimpinan-pred-badge-pill">5 Tahun Terakhir</span>
              <div className="pimpinan-vis-pill-select">
                <select
                  value={forecastHorizon}
                  onChange={(e) => setForecastHorizon(Number(e.target.value))}
                  aria-label="Pilih Rentang Tahun Prediksi"
                >
                  <option value={5}>Prediksi 5 Tahun ke Depan</option>
                  <option value={3}>Prediksi 3 Tahun ke Depan</option>
                </select>
              </div>
            </div>
          </div>

          <div className="pimpinan-panel-body" style={{ position: 'relative', padding: '16px 22px 18px' }}>
            {/* Top Legend & Unduh Grafik Button */}
            <div className="pimpinan-pred-subbar">
              <div className="pimpinan-chart-legend" style={{ margin: 0, gap: '14px' }}>
                <div
                  className={`legend-key pimp-pred-leg-btn ${hoveredSeries === 'penduduk' ? 'is-focused' : ''} ${hoveredSeries === 'rumah' ? 'is-dimmed' : ''}`}
                  onMouseEnter={() => setHoveredSeries('penduduk')}
                  onMouseLeave={() => setHoveredSeries(null)}
                >
                  <span className="key-dot" style={{ background: '#064E3B' }} />
                  <span>Penduduk (Juta Jiwa)</span>
                </div>
                <div
                  className={`legend-key pimp-pred-leg-btn ${hoveredSeries === 'rumah' ? 'is-focused' : ''} ${hoveredSeries === 'penduduk' ? 'is-dimmed' : ''}`}
                  onMouseEnter={() => setHoveredSeries('rumah')}
                  onMouseLeave={() => setHoveredSeries(null)}
                >
                  <span className="key-dot" style={{ background: '#6EE7B7' }} />
                  <span>Rumah Ibadah (Ribu Unit)</span>
                </div>
              </div>

              <div ref={exportMenuRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="pimpinan-pred-download-btn pimp-pred-dl-btn"
                  disabled={isExportingPdf}
                  onClick={() => setShowExportMenu((prev) => !prev)}
                >
                  <Download size={14} />
                  <span>{isExportingPdf ? 'Mengunduh PDF...' : 'Unduh Grafik'}</span>
                  <ChevronDown size={14} />
                </button>
                {showExportMenu && (
                  <div
                    className="pimpinan-vis-export-dropdown pimp-vis-dropdown-anim"
                    style={{ top: 'calc(100% + 6px)', bottom: 'auto' }}
                  >
                    <button type="button" onClick={handleExportCsv} disabled={!chartSeries.length}>
                      Unduh Data Prediksi (.CSV)
                    </button>
                    <button type="button" onClick={handlePrint} disabled={isExportingPdf || !chartSeries.length}>
                      {isExportingPdf ? 'Menyusun PDF...' : 'Cetak / Simpan PDF Grafik'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 10-Year Trend SVG Chart */}
            <div className="pimpinan-pred-chart-box">
              <div className="pimpinan-bars-scale-y" style={{ height: '190px', paddingBottom: '22px' }}>
                {(selectedWilayah === 'Nasional'
                  ? [300, 250, 200, 150, 100, 50, 0]
                  : (() => {
                      const top = Math.max(6, Math.ceil((maxPend * 1.15) / 6) * 6);
                      return [0, 1, 2, 3, 4, 5, 6].map((i) => Math.round((top * (6 - i)) / 6));
                    })()
                ).map((tick, idx) => (
                  <span key={`pred-y-${idx}`}>{tick}</span>
                ))}
              </div>

              <div className="pimpinan-pred-svg-container">
                <svg
                  ref={chartSvgRef}
                  key={`${selectedYear}-${selectedWilayah}-${forecastHorizon}-${chartSeries.length}`}
                  viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                  className="pimpinan-pred-svg"
                  preserveAspectRatio="none"
                >
                  {/* Shaded Forecast Zone (2026 - 2030) */}
                  {forecastSeries.length > 0 && (
                    <>
                      <rect
                        x={dividerX}
                        y="10"
                        width={SVG_W - dividerX - 10}
                        height="170"
                        fill="#ECFDF5"
                        fillOpacity="0.85"
                        className="pimp-pred-forecast-zone"
                      />
                      <line
                        x1={dividerX}
                        y1="10"
                        x2={dividerX}
                        y2="180"
                        stroke="#94A3B8"
                        strokeWidth="1.2"
                        strokeDasharray="4 4"
                        pathLength="100"
                        className="pimp-pred-divider"
                      />
                    </>
                  )}

                  {/* Horizontal Grid Lines */}
                  {[20, 47, 74, 101, 128, 155, 180].map((gy) => (
                    <line
                      key={gy}
                      x1="0"
                      y1={gy}
                      x2={SVG_W}
                      y2={gy}
                      stroke="#E2E8F0"
                      strokeWidth="0.8"
                    />
                  ))}

                  {/* Vertical guide highlight on focused/hovered year */}
                  {(hoveredYear || focusPredYear) && chartSeries.some((p) => Number(p.tahun) === Number(hoveredYear || focusPredYear)) && (() => {
                    const targetYr = hoveredYear || focusPredYear;
                    const tIdx = chartSeries.findIndex((p) => Number(p.tahun) === Number(targetYr));
                    if (tIdx < 0) return null;
                    const gx = getX(tIdx);
                    return (
                      <line
                        x1={gx}
                        y1="14"
                        x2={gx}
                        y2="178"
                        stroke="#059669"
                        strokeWidth="1.2"
                        strokeDasharray="2 3"
                        strokeOpacity={hoveredYear ? '0.5' : '0.28'}
                      />
                    );
                  })()}

                  {/* Line 1: Penduduk (Juta Jiwa) */}
                  {chartSeries.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#064E3B"
                      strokeWidth={hoveredSeries === 'penduduk' ? '3.2' : '2.4'}
                      pathLength="100"
                      className={`pimp-pred-line ${hoveredSeries === 'rumah' ? 'is-dimmed' : ''}`}
                      style={{ '--pred-line-delay': '0.18s' }}
                      points={chartSeries
                        .map((pt, idx) => `${getX(idx)},${getPendY(pt.pendudukJuta)}`)
                        .join(' ')}
                    />
                  )}

                  {/* Line 2: Rumah Ibadah (Ribu Unit) */}
                  {chartSeries.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#6EE7B7"
                      strokeWidth={hoveredSeries === 'rumah' ? '3.2' : '2.4'}
                      pathLength="100"
                      className={`pimp-pred-line ${hoveredSeries === 'penduduk' ? 'is-dimmed' : ''}`}
                      style={{ '--pred-line-delay': '0.3s' }}
                      points={chartSeries
                        .map((pt, idx) => `${getX(idx)},${getRumY(pt.rumahRibu)}`)
                        .join(' ')}
                    />
                  )}

                  {/* Points & Labels */}
                  {chartSeries.map((pt, idx) => {
                    const x = getX(idx);
                    const yPend = getPendY(pt.pendudukJuta);
                    const yRum = getRumY(pt.rumahRibu);
                    const isFocused = Number(pt.tahun) === Number(focusPredYear);
                    const isHovered = Number(pt.tahun) === Number(hoveredYear);

                    return (
                      <g
                        key={pt.tahun}
                        className="pimp-pred-pt-group"
                        style={{
                          cursor: pt.isForecast ? 'pointer' : 'default',
                          '--pt-idx': idx
                        }}
                        onMouseEnter={() => setHoveredYear(pt.tahun)}
                        onMouseLeave={() => setHoveredYear(null)}
                        onClick={() => {
                          if (pt.isForecast) setFocusPredYear(pt.tahun);
                        }}
                      >
                        {/* Pulse halo ring on active forecast focus year */}
                        {isFocused && pt.isForecast && (
                          <>
                            <circle
                              cx={x}
                              cy={yPend}
                              r="9"
                              fill="none"
                              stroke="#064E3B"
                              strokeWidth="1.2"
                              className="pimp-pred-focus-ring"
                            />
                            <circle
                              cx={x}
                              cy={yRum}
                              r="9"
                              fill="none"
                              stroke="#10B981"
                              strokeWidth="1.2"
                              className="pimp-pred-focus-ring"
                            />
                          </>
                        )}

                        {/* Penduduk Point & Value Label Above */}
                        <circle
                          cx={x}
                          cy={yPend}
                          r={isFocused || isHovered ? '5.6' : '4.2'}
                          fill="#064E3B"
                          stroke="#FFFFFF"
                          strokeWidth="1.4"
                          className={`pimp-pred-dot ${hoveredSeries === 'rumah' ? 'is-dimmed' : ''}`}
                        />
                        <text
                          x={x}
                          y={yPend - 10}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill={isFocused || isHovered ? '#064E3B' : '#0F172A'}
                          opacity={hoveredSeries === 'rumah' ? 0.3 : 1}
                        >
                          {formatDecId(pt.pendudukJuta, 2)}
                        </text>

                        {/* Rumah Ibadah Point & Value Label Below */}
                        <circle
                          cx={x}
                          cy={yRum}
                          r={isFocused || isHovered ? '5.6' : '4.2'}
                          fill="#34D399"
                          stroke="#FFFFFF"
                          strokeWidth="1.4"
                          className={`pimp-pred-dot ${hoveredSeries === 'penduduk' ? 'is-dimmed' : ''}`}
                        />
                        <text
                          x={x}
                          y={yRum + 17}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill={isFocused || isHovered ? '#047857' : '#0F172A'}
                          opacity={hoveredSeries === 'penduduk' ? 0.3 : 1}
                        >
                          {formatDecId(pt.rumahRibu, 2)}
                        </text>

                        {/* Year Label on X-Axis */}
                        <text
                          x={x}
                          y="200"
                          textAnchor="middle"
                          fontSize="11.5"
                          fontWeight={isFocused || pt.isForecast ? '700' : '600'}
                          fill={isFocused ? '#059669' : (pt.isForecast ? '#064E3B' : '#334155')}
                        >
                          {pt.tahun}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Bottom-Left Aktual vs Prediksi Pill */}
            <div className="pimpinan-pred-bottom-legend">
              <div className="pred-legend-pill">
                <span className="legend-item-dot">
                  <span className="key-dot" style={{ background: '#064E3B' }} />
                  <span>Data Aktual (2021–2025)</span>
                </span>
                <span className="legend-item-dot">
                  <span className="key-dot" style={{ background: '#6EE7B7' }} />
                  <span>
                    Prediksi Regresi Linier (2026–{2025 + forecastHorizon}) • Klik tahun proyeksi untuk sorot KPI
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          ROW 3: INSIGHT ANALISIS + RINGKASAN PROYEKSI
          ======================================================== */}
      <section className="pimpinan-pred-bottom-grid">
        {/* Left: Insight Analisis */}
        <div className="pimpinan-panel-card pimp-pred-insight-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <Lightbulb size={17} color="#FFFFFF" />
              <span>Insight Analisis</span>
            </div>
          </div>
          <div className="pimpinan-panel-body">
            <div className="pimpinan-pred-insight-body">
              <div className="pimpinan-pred-bulb-circle">
                <Lightbulb size={32} color="#064E3B" />
              </div>
              <p className="pimpinan-pred-insight-desc">
                {growthMetrics.avgPendGrowth === null || growthMetrics.avgRumahGrowth === null ? (
                  <>Data historis database belum mencukupi untuk menghitung proyeksi pertumbuhan wilayah ini.</>
                ) : (
                  <>
                    Berdasarkan tren historis database (2021–2025), jumlah penduduk {wilayahLabel} diprediksi{' '}
                    {growthMetrics.avgPendGrowth < 0 ? 'mengalami penurunan' : 'akan terus meningkat'} dengan
                    rata-rata perubahan sekitar{' '}
                    <strong>
                      {growthMetrics.avgPendGrowth > 0 ? '+' : ''}
                      {formatDecId(growthMetrics.avgPendGrowth, 2)}% per tahun
                    </strong>
                    , seiring dengan{' '}
                    {growthMetrics.avgRumahGrowth < 0
                      ? 'perubahan jumlah rumah ibadah sebesar '
                      : 'bertambahnya jumlah rumah ibadah sebesar '}
                    <strong>
                      {growthMetrics.avgRumahGrowth > 0 ? '+' : ''}
                      {formatDecId(growthMetrics.avgRumahGrowth, 2)}% per tahun
                    </strong>{' '}
                    di seluruh wilayah.
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Ringkasan Proyeksi */}
        <div className="pimpinan-panel-card pimp-pred-summary-card">
          <div className="pimpinan-panel-header">
            <div className="pimpinan-panel-title">
              <BarChart2 size={17} color="#FFFFFF" />
              <span>Ringkasan Proyeksi</span>
            </div>
          </div>
          <div className="pimpinan-panel-body">
            <div className="pimpinan-pred-summary-cols">
              {/* Col 1: Pertumbuhan Penduduk */}
              <div className="pred-summary-col pimp-pred-sum-col" style={{ '--sum-idx': 0 }}>
                <div className="pred-summary-icon">
                  <Users size={24} color="#064E3B" />
                </div>
                <div className="pred-summary-info">
                  <span className="pred-summary-tag">
                    {growthMetrics.avgPendGrowth === null
                      ? 'Belum Tersedia'
                      : growthMetrics.avgPendGrowth < 0
                        ? 'Menurun'
                        : 'Meningkat'}
                  </span>
                  <strong className="pred-summary-val">
                    {growthMetrics.avgPendGrowth === null ? (
                      '-'
                    ) : (
                      <>
                        {growthMetrics.avgPendGrowth < 0 ? '-' : '+'}
                        <AdminAnimatedNumber
                          value={Math.abs(growthMetrics.avgPendGrowth)}
                          isReady={!isLoading}
                          fallback={formatDecId(Math.abs(growthMetrics.avgPendGrowth), 2)}
                          formatter={(v) => `${formatDecId(v, 2)}%`}
                        />
                      </>
                    )}
                  </strong>
                  <span className="pred-summary-sub">Pertumbuhan Penduduk</span>
                </div>
              </div>

              {/* Col 2: Pertumbuhan Rumah Ibadah */}
              <div className="pred-summary-col pimp-pred-sum-col" style={{ '--sum-idx': 1 }}>
                <div className="pred-summary-icon">
                  <Home size={24} color="#064E3B" />
                </div>
                <div className="pred-summary-info">
                  <span className="pred-summary-tag">
                    {growthMetrics.avgRumahGrowth === null
                      ? 'Belum Tersedia'
                      : growthMetrics.avgRumahGrowth < 0
                        ? 'Menurun'
                        : 'Meningkat'}
                  </span>
                  <strong className="pred-summary-val">
                    {growthMetrics.avgRumahGrowth === null ? (
                      '-'
                    ) : (
                      <>
                        {growthMetrics.avgRumahGrowth < 0 ? '-' : '+'}
                        <AdminAnimatedNumber
                          value={Math.abs(growthMetrics.avgRumahGrowth)}
                          isReady={!isLoading}
                          fallback={formatDecId(Math.abs(growthMetrics.avgRumahGrowth), 2)}
                          formatter={(v) => `${formatDecId(v, 2)}%`}
                        />
                      </>
                    )}
                  </strong>
                  <span className="pred-summary-sub">Pertumbuhan Rumah Ibadah</span>
                </div>
              </div>

              {/* Col 3: Rasio Kecukupan */}
              <div className="pred-summary-col pimp-pred-sum-col" style={{ '--sum-idx': 2 }}>
                <div className="pred-summary-icon">
                  <ShieldCheck size={24} color="#064E3B" />
                </div>
                <div className="pred-summary-info">
                  <span className="pred-summary-tag">{ratioStabilityLabel}</span>
                  <strong className="pred-summary-val">
                    {lastPredPoint?.rasio ? (
                      <AdminAnimatedNumber
                        value={Number(lastPredPoint.rasio)}
                        isReady={!isLoading}
                        fallback={`1 : ${Number(lastPredPoint.rasio).toLocaleString('id-ID')}`}
                        formatter={(v) => `1 : ${Math.round(v).toLocaleString('id-ID')}`}
                      />
                    ) : (
                      '-'
                    )}
                  </strong>
                  <span className="pred-summary-sub">
                    {lastPredPoint?.tahun ? `di Tahun ${lastPredPoint.tahun}` : 'Belum ada proyeksi'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
