// src/pages/PredictionPage.jsx
import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import ReligionPicker from '../components/ReligionPicker';
import StatCard from '../components/StatCard';
import YearlyTrendBarChart from '../components/YearlyTrendBarChart';
import { AdminAnimatedNumber } from './admin/AdminDashboardView';
import {
  IconTrendingUp,
  IconCalendar,
  IconBarChart,
  IconFilter,
  IconRotateCcw,
  IconInfo,
  IconUsers,
  IconLandmark
} from '../components/Icons';
import {
  getForecastSeries,
  getAvailableYears,
  getProvincesList,
  formatNumber,
  formatPercent,
  formatCompact,
  getIsDataLoaded
} from '../services/dataService';
import { RELIGIONS, WILAYAH_LIST } from '../data/religionConfig';

const PredictionPage = ({ navigate, isEntranceReady = true }) => {
  // Filter States
  const [selectedAgama, setSelectedAgama] = useState('all'); // 'all' | religion id
  const [selectedWilayah, setSelectedWilayah] = useState('Semua'); // 'Semua' | wilayah group | province name
  const [metric, setMetric] = useState('pemeluk'); // 'pemeluk' | 'rumahIbadah'
  const [horizonYears, setHorizonYears] = useState(3);
  const [statHoverTicks, setStatHoverTicks] = useState([0, 0, 0]);
  const pageRootRef = useRef(null);
  const latestAvailableYear = getAvailableYears()[0] ?? null;

  const bumpStatTick = (idx) => {
    setStatHoverTicks((prev) => prev.map((v, i) => (i === idx ? v + 1 : v)));
  };

  // Target years based on horizon
  const targetYears = useMemo(() => {
    return latestAvailableYear
      ? Array.from({ length: horizonYears }, (_, index) => latestAvailableYear + index + 1)
      : [];
  }, [horizonYears, latestAvailableYear]);

  // Province list for dropdown
  const provincesList = useMemo(() => {
    return getProvincesList();
  }, []);

  // Religion configuration
  const currentReligionConfig = useMemo(() => {
    if (selectedAgama === 'all') {
      return {
        id: 'all',
        name: 'Semua Agama',
        shortName: 'Nasional',
        rumahIbadahName: 'Rumah Ibadah',
        color: '#059669',
        colorLight: '#ecfdf5'
      };
    }
    return (
      RELIGIONS.find((r) => r.id === selectedAgama) || {
        id: selectedAgama,
        name: 'Agama',
        shortName: 'Agama',
        rumahIbadahName: 'Rumah Ibadah',
        color: '#059669',
        colorLight: '#ecfdf5'
      }
    );
  }, [selectedAgama]);

  // Forecast data using service
  const forecastData = useMemo(() => {
    try {
      return getForecastSeries({
        agamaId: selectedAgama,
        wilayah: selectedWilayah,
        metric,
        targetYears
      });
    } catch (err) {
      console.error('getForecastSeries error:', err);
      return null;
    }
  }, [selectedAgama, selectedWilayah, metric, targetYears]);

  // Reset filter helper
  const handleResetFilters = () => {
    setSelectedAgama('all');
    setSelectedWilayah('Semua');
    setMetric('pemeluk');
    setHorizonYears(3);
  };

  const handleMetricChange = useCallback((m) => setMetric(m), []);

  const isDataReady = getIsDataLoaded() || (forecastData && forecastData.fullSeries.length > 0);

  // Scroll reveal sections cleanly on Prediction page
  useEffect(() => {
    if (!isDataReady) return undefined;
    const root = pageRootRef.current;
    if (!root) return undefined;
    const targets = Array.from(root.querySelectorAll('.pred-reveal-section'));
    if (targets.length === 0) return undefined;

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof window.IntersectionObserver !== 'function') {
      targets.forEach((el) => el.classList.add('is-revealed'));
      return undefined;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06, rootMargin: '0px 0px -24px 0px' }
    );

    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        el.classList.add('is-revealed');
      } else {
        observer.observe(el);
      }
    });

    return () => observer.disconnect();
  }, [isDataReady]);

  if (!isDataReady) {
    return (
      <div className="container" style={{ padding: '60px 0', textAlign: 'center' }}>
        <div style={{
          width: '40px',
          height: '40px',
          border: '4px solid #e2e8f0',
          borderTopColor: '#059669',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
          margin: '0 auto 16px'
        }} />
        <p style={{ color: '#64748b', fontSize: '0.95rem', fontWeight: 600 }}>
          Memuat data deret historis dan memproses proyeksi...
        </p>
      </div>
    );
  }

  const { fullSeries = [], historicalSeries = [], predictionSeries = [], stats = {} } = forecastData || {};
  const lastTargetYear = targetYears[targetYears.length - 1] ?? null;
  const firstHistoricalYear = historicalSeries[0]?.tahun ?? null;
  const baseYear = stats.baseYear;
  const hasPrediction = predictionSeries.length > 0;
  const predictionRange = targetYears.length
    ? `${targetYears[0]}–${lastTargetYear}`
    : 'belum tersedia';
  const unitLabel = metric === 'pemeluk' ? 'Jiwa' : `Unit ${currentReligionConfig.rumahIbadahName}`;

  return (
    <div
      ref={pageRootRef}
      className={`dashboard-page-container prediction-public-page ${isEntranceReady ? 'is-pred-entered' : 'is-pred-waiting'} container`}
      style={{ paddingBottom: '70px' }}
    >
      {/* 1. Header Section */}
      <section className="section-header-kemenag pred-hero-header" style={{ marginTop: '24px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              className="pred-hero-icon-box"
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(5, 150, 105, 0.25)',
                flexShrink: 0
              }}
            >
              <IconTrendingUp size={24} color="#ffffff" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h1 style={{
                  fontSize: '1.65rem',
                  fontWeight: 800,
                  color: 'var(--kemenag-dark, #073b2a)',
                  letterSpacing: '-0.02em',
                  margin: 0
                }}>
                  Prediksi Jumlah Pemeluk & Rumah Ibadah
                </h1>
                <span className="pred-ols-pill" style={{
                  background: '#fef3c7',
                  color: '#92400e',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  padding: '3px 9px',
                  borderRadius: '9999px',
                  border: '1px solid #fde68a'
                }}>
                  Regresi Linear ({predictionRange})
                </span>
              </div>
            </div>
          </div>

          {/* Quick Indicator Badge */}
          <div
            className="pred-quick-indicator"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              padding: '6px 14px',
              borderRadius: '10px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
              fontSize: '0.8rem',
              color: '#334155'
            }}
          >
            <span className="pred-live-dot" />
            <span>Wilayah: <strong>{selectedWilayah === 'Semua' ? 'Nasional' : selectedWilayah}</strong></span>
            <span style={{ color: '#cbd5e1' }}>&bull;</span>
            <span>Horizon: <strong>+{horizonYears} Tahun</strong></span>
          </div>
        </div>
      </section>

      {/* 2. Filter Controls Section */}
      <section className="pred-filter-section" style={{ marginBottom: '24px' }}>
        {/* Religion Picker */}
        <div style={{ marginBottom: '16px' }}>
          <ReligionPicker
            selectedAgama={selectedAgama}
            onSelect={(id) => setSelectedAgama(id)}
            includeAllOption={true}
          />
        </div>

        {/* Detailed Controls Toolbar */}
        <div className="card-kemenag pred-toolbar-card" style={{ padding: '16px 20px', borderRadius: '12px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px'
          }}>
            {/* Filter Wilayah */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontSize: '0.84rem', fontWeight: 700 }}>
                <IconFilter size={15} color="#059669" />
                <span>Provinsi:</span>
              </div>
              <select
                value={selectedWilayah}
                onChange={(e) => setSelectedWilayah(e.target.value)}
                className="pred-filter-select"
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  color: '#0f172a',
                  cursor: 'pointer',
                  minWidth: '220px',
                  outline: 'none'
                }}
              >
                <option value="Semua">Semua Provinsi (Nasional)</option>
                <optgroup label="Gugus Wilayah">
                  {WILAYAH_LIST.map((w) => (
                    <option key={w} value={w}>Gugus {w}</option>
                  ))}
                </optgroup>
                <optgroup label="Provinsi (34 Provinsi)">
                  {provincesList.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </optgroup>
              </select>
            </div>

            {/* Metrik Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#475569' }}>
                Tampilkan Berdasarkan:
              </span>
              <div
                className={`pred-seg-switch ${metric === 'rumahIbadah' ? 'is-second' : ''}`}
                style={{ '--seg-accent': currentReligionConfig.color }}
              >
                <span className="pred-seg-thumb" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setMetric('pemeluk')}
                  className={`pred-seg-btn ${metric === 'pemeluk' ? 'is-active' : ''}`}
                >
                  <IconUsers size={14} />
                  <span>Pemeluk (Jiwa)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMetric('rumahIbadah')}
                  className={`pred-seg-btn ${metric === 'rumahIbadah' ? 'is-active' : ''}`}
                >
                  <IconLandmark size={14} />
                  <span>Rumah Ibadah (Unit)</span>
                </button>
              </div>
            </div>

            {/* Horizon Proyeksi Picker */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#475569' }}>
                Periode:
              </span>
              <div className="pred-horizon-switch" data-horizon={horizonYears}>
                <span className="pred-horizon-thumb" aria-hidden="true" />
                {[1, 2, 3].map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setHorizonYears(yr)}
                    className={`pred-horizon-btn ${horizonYears === yr ? 'is-active' : ''}`}
                  >
                    {yr} Tahun ({latestAvailableYear ? latestAvailableYear + yr : '—'})
                  </button>
                ))}
              </div>

              {/* Reset Button */}
              <button
                type="button"
                onClick={handleResetFilters}
                title="Kembalikan semua filter ke awal"
                className="pred-reset-btn"
              >
                <IconRotateCcw size={13} />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Main Chart Section */}
      <section className="pred-main-chart-section" style={{ marginBottom: '24px' }}>
        <div className="card-kemenag pred-main-chart-card" style={{ padding: '24px' }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '18px'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '1.18rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  Tren Historis {historicalSeries.length ? `(${historicalSeries[0].tahun}–${historicalSeries[historicalSeries.length - 1].tahun})` : ''} & Proyeksi ({predictionRange})
                </h3>
              </div>
              <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '4px 0 0 0' }}>
                Agama: <strong>{currentReligionConfig.name}</strong> &bull; Wilayah: <strong>{selectedWilayah === 'Semua' ? 'Nasional' : selectedWilayah}</strong> &bull; Metrik: <strong>{metric === 'pemeluk' ? 'Pemeluk Agama' : 'Fasilitas Rumah Ibadah'}</strong>
              </p>
            </div>

            {/* Catatan Proyeksi Kemenag */}
            <div style={{
              background: '#f8fafc',
              border: '1px dashed #cbd5e1',
              borderRadius: '8px',
              padding: '6px 12px',
              fontSize: '0.76rem',
              color: '#475569',
              maxWidth: '380px'
            }}>
              💡 <em>Proyeksi dihitung dari data historis yang tersedia menggunakan regresi linear sederhana, bukan data resmi.</em>
            </div>
          </div>

          {/* Interactive Bar Chart */}
          {historicalSeries.length ? (
            <YearlyTrendBarChart
              data={fullSeries}
              selectedYear={lastTargetYear}
              religionColor={currentReligionConfig.color}
              religionColorLight={currentReligionConfig.colorLight}
              religionName={currentReligionConfig.name}
              rumahIbadahName={currentReligionConfig.rumahIbadahName}
              selectedProvinsi={selectedWilayah === 'Semua' ? 'Nasional' : selectedWilayah}
              controlledMetric={metric}
              onMetricChange={handleMetricChange}
              showMetricSwitcher={false}
              showPredictionLegend={true}
            />
          ) : (
            <p style={{ color: '#64748b', textAlign: 'center', padding: '32px 12px' }}>
              Tidak ada data historis untuk kombinasi filter yang dipilih.
            </p>
          )}
        </div>
      </section>

      {/* 4. Stat Summary Cards */}
      <section className="pred-reveal-section" style={{ marginBottom: '28px' }}>
        <div
          className="pred-stats-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '16px'
          }}
        >
          {/* Card 1: Nilai Tahun Terakhir Proyeksi */}
          <StatCard
            className="pred-stat-card"
            onMouseEnter={() => bumpStatTick(0)}
            title={lastTargetYear ? `Proyeksi Akhir Tahun ${lastTargetYear}` : 'Proyeksi'}
            value={
              <AdminAnimatedNumber
                value={hasPrediction ? Number(stats.lastPredictionValue) : null}
                isReady={hasPrediction && stats.lastPredictionValue !== null}
                fallback="Data tidak tersedia"
                formatter={(v) => formatNumber(Math.round(v))}
                replayKey={statHoverTicks[0]}
              />
            }
            subvalue={hasPrediction ? `${formatCompact(stats.lastPredictionValue)} ${unitLabel}` : 'Belum ada data historis yang cukup'}
            growth={hasPrediction ? fullSeries.find((d) => d.tahun === lastTargetYear)?.growthPercent : null}
            growthLabel={hasPrediction ? `vs tahun ${lastTargetYear - 1}` : 'Diperlukan minimal dua tahun data'}
            icon={<IconCalendar size={22} />}
            accentColor={currentReligionConfig.color}
            badgeText={`Horizon ${horizonYears} Thn`}
          />

          {/* Card 2: Cumulative difference from latest historical baseline */}
          <StatCard
            className="pred-stat-card"
            onMouseEnter={() => bumpStatTick(1)}
            title={`Pertumbuhan Kumulatif vs ${baseYear ?? 'baseline'}`}
            value={
              <AdminAnimatedNumber
                value={hasPrediction && stats.diffFromBase !== null ? Number(stats.diffFromBase) : null}
                isReady={hasPrediction && stats.diffFromBase !== null}
                fallback="Data tidak tersedia"
                formatter={(v) => {
                  const n = Math.round(v);
                  return `${n >= 0 ? '+' : ''}${formatNumber(n)}`;
                }}
                replayKey={statHoverTicks[1]}
              />
            }
            subvalue={hasPrediction && stats.percentFromBase !== null
              ? `${stats.percentFromBase >= 0 ? '+' : ''}${stats.percentFromBase.toFixed(2)}% dari baseline ${baseYear}`
              : 'Belum ada data proyeksi'}
            growth={hasPrediction ? stats.percentFromBase : null}
            growthLabel={hasPrediction ? `total pertumbuhan ${horizonYears} tahun` : 'Diperlukan minimal dua tahun data'}
            icon={<IconTrendingUp size={22} />}
            accentColor={stats.diffFromBase !== null && stats.diffFromBase >= 0 ? '#059669' : '#dc2626'}
            badgeText={baseYear ? `Baseline ${baseYear}` : 'Baseline belum tersedia'}
          />

          {/* Card 3: Rata-rata Pertumbuhan Tahunan */}
          <StatCard
            className="pred-stat-card"
            onMouseEnter={() => bumpStatTick(2)}
            title="Laju Tren Rata-rata Tahunan"
            value={
              <AdminAnimatedNumber
                value={stats.averageAnnualChange !== null ? Number(stats.averageAnnualChange) : null}
                isReady={stats.averageAnnualChange !== null}
                fallback="Data tidak tersedia"
                formatter={(v) => {
                  const n = Math.round(v);
                  return `${n >= 0 ? '+' : ''}${formatNumber(n)} / thn`;
                }}
                replayKey={statHoverTicks[2]}
              />
            }
            subvalue={stats.averageGrowthRate === null
              ? 'Belum ada data historis yang cukup'
              : `${stats.averageGrowthRate.toFixed(2)}% YoY per tahun`}
            growth={stats.averageGrowthRate}
            growthLabel="slope Ordinary Least Squares (OLS)"
            icon={<IconBarChart size={22} />}
            accentColor="#2563eb"
            badgeText={historicalSeries.length ? `Tren ${historicalSeries[0].tahun}–${baseYear}` : 'Data historis kosong'}
          />
        </div>
      </section>

      {/* 5. Detailed Data Table */}
      <section className="pred-reveal-section" style={{ marginBottom: '28px' }}>
        <div className="card-kemenag pred-table-card" style={{ padding: '24px', overflowX: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Tabel Rincian Deret Historis & Proyeksi
              </h4>
              <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '2px 0 0 0' }}>
                Perbandingan data historis yang tersedia dan hasil model regresi ({predictionRange}).
              </p>
            </div>
            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
              Satuan: <strong>{unitLabel}</strong>
            </span>
          </div>

          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            textAlign: 'left',
            fontSize: '0.85rem'
          }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569' }}>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Tahun</th>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Status Data</th>
                <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'right' }}>Jumlah ({metric === 'pemeluk' ? 'Jiwa' : 'Unit'})</th>
                <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'right' }}>Perubahan Tahunan (YoY)</th>
                <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'right' }}>Selisih vs Thn Sebelumnya</th>
                <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'right' }}>Selisih vs Baseline {baseYear ?? '—'}</th>
              </tr>
            </thead>
            <tbody key={`${selectedAgama}-${selectedWilayah}-${metric}-${horizonYears}`}>
              {!fullSeries.length && (
                <tr>
                  <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                    Data tidak tersedia untuk kombinasi filter yang dipilih.
                  </td>
                </tr>
              )}
              {fullSeries.map((row, rowIdx) => {
                const isPred = row.isPrediction;
                const isBaseline = row.tahun === baseYear;

                return (
                  <tr
                    key={row.tahun}
                    className={`pred-table-row ${isPred ? 'is-pred' : ''} ${isBaseline ? 'is-baseline' : ''}`}
                    style={{
                      '--pred-row-idx': rowIdx,
                      borderBottom: '1px solid #f1f5f9',
                      background: isBaseline ? '#f0fdf4' : (isPred ? '#fffbeb' : '#ffffff')
                    }}
                  >
                    {/* Tahun */}
                    <td style={{ padding: '12px 14px', fontWeight: 800, color: '#0f172a' }}>
                      {row.tahun}
                    </td>

                    {/* Status Data */}
                    <td style={{ padding: '12px 14px' }}>
                      {isPred ? (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          background: '#fef3c7',
                          color: '#92400e',
                          padding: '3px 9px',
                          borderRadius: '6px',
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          border: '1px dashed #f59e0b'
                        }}>
                          <span className="pred-status-dot-proj" style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#d97706' }} />
                          Proyeksi
                        </span>
                      ) : (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          background: isBaseline ? '#dcfce7' : '#ecfdf5',
                          color: '#065f46',
                          padding: '3px 9px',
                          borderRadius: '6px',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          border: '1px solid #a7f3d0'
                        }}>
                          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#059669' }} />
                          {isBaseline ? 'Data Resmi (Baseline)' : 'Data Resmi'}
                        </span>
                      )}
                    </td>

                    {/* Jumlah Nilai */}
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>
                      {formatNumber(row.nilai)}
                    </td>

                    {/* Perubahan Tahunan (%) */}
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      {row.tahun === firstHistoricalYear ? (
                        <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '0.78rem' }}>Titik Awal (0%)</span>
                      ) : (
                        <span style={{
                          fontWeight: 700,
                          color: row.growthPercent >= 0 ? '#059669' : '#dc2626'
                        }}>
                          {formatPercent(row.growthPercent)}
                        </span>
                      )}
                    </td>

                    {/* Selisih Tahunan */}
                    <td style={{ padding: '12px 14px', textAlign: 'right', color: '#475569', fontWeight: 600 }}>
                      {row.tahun === firstHistoricalYear ? (
                        <span style={{ color: '#94a3b8' }}>-</span>
                      ) : (
                        <span>{row.change >= 0 ? `+${formatNumber(row.change)}` : formatNumber(row.change)}</span>
                      )}
                    </td>

                    {/* Selisih vs latest historical baseline */}
                    <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700 }}>
                      {isPred ? (
                        <span style={{ color: row.diffFromBase >= 0 ? '#b45309' : '#dc2626' }}>
                          {row.diffFromBase >= 0 ? `+${formatNumber(row.diffFromBase)}` : formatNumber(row.diffFromBase)}
                          <span style={{ fontSize: '0.74rem', marginLeft: '4px', fontWeight: 600 }}>
                            {row.percentFromBase === null ? '(persentase tidak tersedia)' : `(${row.percentFromBase >= 0 ? '+' : ''}${row.percentFromBase.toFixed(2)}%)`}
                          </span>
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>
                          {isBaseline ? 'Titik Acuan' : 'Historis'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 6. Catatan Metodologi & Batasan */}
      <section className="pred-reveal-section">
        <div
          className="pred-methodology-box"
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderLeft: '5px solid #059669',
            borderRadius: '10px',
            padding: '20px 24px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <IconInfo size={18} color="#059669" />
            <h4 style={{ fontSize: '0.98rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
              Catatan Metodologi & Keterbatasan Proyeksi
            </h4>
          </div>
          <div style={{ fontSize: '0.85rem', color: '#475569', lineHeight: 1.65 }}>
            <p style={{ margin: '0 0 6px 0' }}>
              1. <strong>Metode Matematis:</strong> Proyeksi dihitung menggunakan metode <em>Regresi Linear Sederhana</em> (Ordinary Least Squares) berdasarkan data historis backend yang tersedia. Proyeksi hanya ditampilkan jika tersedia setidaknya dua tahun data.
            </p>
            <p style={{ margin: '0 0 6px 0' }}>
              2. <strong>Asumsi Tren Konstan:</strong> Model memproyeksikan laju pertumbuhan rata-rata masa lampau ke depan dengan asumsi bahwa tren kenaikan atau penurunan berlanjut secara linear tanpa gangguan dinamika makro.
            </p>
            <p style={{ margin: '0 0 6px 0' }}>
              3. <strong>Bukan Data Resmi:</strong> Seluruh angka bertanda <span style={{ color: '#b45309', fontWeight: 700 }}>Proyeksi</span> merupakan estimasi matematis untuk keperluan studi, simulasi tren, dan pemetaan akademis semata. Angka ini <strong>bukan merupakan data sensus resmi Kementerian Agama ataupun ketetapan kebijakan pemerintah yang mengikat</strong>.
            </p>
            <p style={{ margin: 0 }}>
              4. <strong>Faktor Eksternal:</strong> Realisasi data di masa mendatang dapat mengalami deviasi akibat dinamika demografi, migrasi penduduk antar-daerah, pemekaran wilayah administratif, serta kebijakan pembangunan sarana ibadah baru.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

export default PredictionPage;
