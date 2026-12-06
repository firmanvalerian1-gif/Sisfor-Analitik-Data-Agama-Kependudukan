// src/pages/ReligionDetailPage.jsx
import { useState, useMemo } from 'react';
import { RELIGIONS } from '../data/religionConfig';
import ReligionPicker from '../components/ReligionPicker';
import DonutChart from '../components/DonutChart';
import YearlyTrendBarChart from '../components/YearlyTrendBarChart';
import {
  getReligionSummary,
  getYearlyTrend,
  getProvincesList,
  getAvailableYears,
  formatNumber,
  formatCompact,
  exportToCsv
} from '../services/dataService';
import {
  IconUsers,
  IconLandmark,
  IconFilter,
  IconRotateCcw,
  IconDownload,
  getReligionIcon,
  IconTrendingUp
} from '../components/Icons';
import { getReligionImage } from '../utils/religionImages';

// Tipologi colors palette
const TIPOLOGI_COLORS = [
  '#059669',
  '#2563eb',
  '#7c3aed',
  '#ea580c',
  '#0d9488',
  '#dc2626',
  '#3b82f6',
  '#f59e0b',
  '#64748b'
];

const ReligionDetailPage = ({
  slug = 'islam',
  initialProvinsi = 'Semua',
  initialYear,
  navigate
}) => {
  const defaultYear = getAvailableYears()[0] ?? null;
  const parsedInitialYear = Number(initialYear);
  const resolvedInitialYear = Number.isFinite(parsedInitialYear) && parsedInitialYear > 0
    ? parsedInitialYear
    : defaultYear;
  const [selectedProvinsi, setSelectedProvinsi] = useState(initialProvinsi);
  const [selectedYear, setSelectedYear] = useState(resolvedInitialYear);

  const [stagingProvinsi, setStagingProvinsi] = useState(initialProvinsi);
  const [stagingYear, setStagingYear] = useState(resolvedInitialYear);

  const activeReligion = useMemo(() => {
    return RELIGIONS.find((r) => r.slug === slug || r.id === slug) || RELIGIONS[0];
  }, [slug]);

  const provincesList = useMemo(() => getProvincesList(), []);

  const availableYears = useMemo(() => {
    return getAvailableYears();
  }, []);

  // Live Summary from dataService
  const religionSummary = useMemo(() => {
    return getReligionSummary(activeReligion.id, selectedYear, selectedProvinsi);
  }, [activeReligion.id, selectedYear, selectedProvinsi]);

  // Live 5-Year Trend
  const yearlyTrend = useMemo(() => {
    return getYearlyTrend(activeReligion.id, selectedProvinsi);
  }, [activeReligion.id, selectedProvinsi]);

  // Dynamic Tipologi Slices for DonutChart & Grid
  const tipologiData = useMemo(() => {
    const tipMap = religionSummary.tipologi || {};
    const entries = Object.entries(tipMap).filter(([, val]) => val > 0);
    const total = entries.reduce((a, [, val]) => a + val, 0);

    return entries.map(([name, val], idx) => ({
      label: name,
      value: val,
      color: TIPOLOGI_COLORS[idx % TIPOLOGI_COLORS.length],
      percentage: total > 0 ? ((val / total) * 100).toFixed(1) : '0,0'
    }));
  }, [religionSummary]);

  const handleApplyFilter = () => {
    setSelectedProvinsi(stagingProvinsi);
    setSelectedYear(stagingYear);
    const tahunParam = stagingYear != null ? `&tahun=${stagingYear}` : '';
    const url = `#/agama/${activeReligion.slug}?provinsi=${encodeURIComponent(stagingProvinsi)}${tahunParam}`;
    window.history.replaceState(null, '', url);
  };

  const handleResetFilter = () => {
    setStagingProvinsi('Semua');
    setStagingYear(defaultYear);
    setSelectedProvinsi('Semua');
    setSelectedYear(defaultYear);
    const url = `#/agama/${activeReligion.slug}`;
    window.history.replaceState(null, '', url);
  };

  const handleSwitchReligion = (newSlug) => {
    if (newSlug === 'all') {
      if (navigate) navigate('/dashboard');
      else window.location.hash = '#/dashboard';
      return;
    }
    const tahunParam = selectedYear != null ? `&tahun=${selectedYear}` : '';
    if (navigate) {
      navigate(`/agama/${newSlug}?provinsi=${encodeURIComponent(selectedProvinsi)}${tahunParam}`);
    } else {
      window.location.hash = `#/agama/${newSlug}?provinsi=${encodeURIComponent(selectedProvinsi)}${tahunParam}`;
    }
  };

  // CSV Export
  const handleExportCsv = () => {
    const headers = ['Tahun', 'Provinsi', `Pemeluk ${activeReligion.name}`, 'Pertumbuhan YoY (%)', 'Total Fasilitas'];
    const rows = yearlyTrend.map((r) => [
      r.tahun,
      selectedProvinsi,
      r.pemeluk,
      r.yoyGrowthPemeluk ? `${r.yoyGrowthPemeluk.toFixed(2)}%` : 'Baseline',
      r.rumahIbadah
    ]);
    exportToCsv(`rincian-${activeReligion.slug}-${selectedProvinsi}-${selectedYear}`, headers, rows);
  };

  return (
    <div style={{ padding: '28px 0 60px' }}>
      <div className="container">
        {/* 1. Breadcrumbs */}
        <div className="breadcrumb-row">
          <span>Navigasi:</span>
          <a
            href="#/dashboard"
            onClick={(e) => {
              e.preventDefault();
              if (navigate) navigate('/dashboard');
              else window.location.hash = '#/dashboard';
            }}
            style={{ color: '#059669', textDecoration: 'none', fontWeight: 600 }}
          >
            Dashboard Nasional
          </a>
          <span>/</span>
          <span>Klasifikasi Agama</span>
          <span>/</span>
          <span className="breadcrumb-active-tag">
            {activeReligion.name} ({selectedProvinsi})
          </span>
        </div>

        {/* 2. Pilihan Profil Agama */}
        <div style={{ textAlign: 'left', marginBottom: '16px' }}>
          <div className="section-label-kemenag">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            </svg>
            <span>PILIH PROFIL AGAMA</span>
          </div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#0f172a', margin: '4px 0 2px' }}>
            Filter Data Berdasarkan Agama
          </h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-subtle)' }}>
            Klik salah satu untuk melihat rincian data sesuai agama yang dipilih.
          </p>
        </div>

        {/* 7 Religion Cards Selector */}
        <ReligionPicker
          selectedAgama={activeReligion.id}
          onSelect={handleSwitchReligion}
          showSubCount={true}
          includeAllOption={true}
        />

        {/* 3. Header Detail Card with Filter Controls */}
        <div className="card-kemenag" style={{ padding: '28px', marginBottom: '28px', borderTop: `4px solid ${activeReligion.color}` }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '20px', flexWrap: 'wrap' }}>
            {/* Big Religion Icon Box */}
            <div
              style={{
                width: '60px',
                height: '60px',
                borderRadius: '16px',
                overflow: 'hidden',
                flexShrink: 0,
                border: `1.5px solid ${activeReligion.colorBorder}`,
                boxShadow: 'var(--shadow-sm)'
              }}
            >
              {getReligionImage(activeReligion.id) ? (
                <img
                  src={getReligionImage(activeReligion.id)}
                  alt={activeReligion.name}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block'
                  }}
                />
              ) : (
                getReligionIcon(activeReligion.id, { size: 34, color: activeReligion.color })
              )}
            </div>

            <div style={{ flex: '1 1 300px' }}>
              <h2 style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a', margin: '0 0 6px 0' }}>
                Statistik Rumah Ibadah &amp; Pemeluk Agama {activeReligion.name} di Indonesia
              </h2>

              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                {activeReligion.description}
              </p>
            </div>
          </div>

          {/* Filter Row inside card */}
          <div className="filter-row-inside">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#475569' }}>PROVINSI:</span>
              <select
                value={stagingProvinsi}
                onChange={(e) => setStagingProvinsi(e.target.value)}
                className="select-kemenag"
                style={{ minWidth: '220px' }}
              >
                <option value="Semua">Semua Provinsi (Nasional)</option>
                {provincesList.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#475569' }}>TAHUN:</span>
              <select
                value={stagingYear ?? ''}
                onChange={(e) => setStagingYear(Number(e.target.value))}
                className="select-kemenag"
                style={{ minWidth: '180px' }}
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr} {yr === availableYears[0] ? '(Tahun Terbaru)' : (yr === 2021 ? '(Baseline)' : '')}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginLeft: 'auto', flexWrap: 'wrap' }}>
              <button onClick={handleApplyFilter} type="button" className="btn-filter-green">
                <IconFilter size={15} color="#ffffff" />
                <span>Terapkan Filter</span>
              </button>
              <button onClick={handleResetFilter} type="button" className="btn-filter-reset">
                <IconRotateCcw size={15} color="#475569" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>

        {/* 4. 2 KPI Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', marginBottom: '28px' }}>
          {/* KPI 1 */}
          <div className="card-kpi-box" style={{ borderLeft: `5px solid ${activeReligion.color}` }}>
            <div className="kpi-top-row">
              <span className="kpi-title-text">PEMELUK {activeReligion.name.toUpperCase()} TERDATA</span>
              <div className="kpi-icon-pill" style={{ background: activeReligion.colorLight, color: activeReligion.color }}>
                <IconUsers size={20} />
              </div>
            </div>
            <div className="kpi-number-main" style={{ marginBottom: '2px' }}>
              {formatNumber(religionSummary.pemeluk)}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '14px' }}>
              Jiwa Terdata ({selectedProvinsi})
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
              {religionSummary.yoyPemeluk !== null && religionSummary.yoyPemeluk !== undefined ? (
                <span style={{ color: religionSummary.yoyPemeluk >= 0 ? '#059669' : '#dc2626', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <IconTrendingUp size={14} /> {religionSummary.yoyPemeluk >= 0 ? `+${religionSummary.yoyPemeluk.toFixed(2)}%` : `${religionSummary.yoyPemeluk.toFixed(2)}%`} YoY
                </span>
              ) : (
                <span style={{ color: '#64748b', fontWeight: 700 }}>
                  Data pembanding YoY belum tersedia
                </span>
              )}
            </div>
          </div>

          {/* KPI 2 */}
          <div className="card-kpi-box" style={{ borderLeft: `5px solid ${activeReligion.color}` }}>
            <div className="kpi-top-row">
              <span className="kpi-title-text">TOTAL {activeReligion.rumahIbadahName.toUpperCase()} RESMI</span>
              <div className="kpi-icon-pill" style={{ background: activeReligion.colorLight, color: activeReligion.color }}>
                <IconLandmark size={20} />
              </div>
            </div>
            <div className="kpi-number-main" style={{ marginBottom: '2px' }}>
              {formatNumber(religionSummary.rumahIbadah)} Unit
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '14px' }}>
              Fasilitas Terdaftar ({selectedProvinsi})
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
              {religionSummary.fiveYearRumahIbadah !== null && religionSummary.fiveYearRumahIbadah !== undefined ? (
                <span style={{ color: religionSummary.fiveYearRumahIbadah >= 0 ? '#059669' : '#dc2626', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <IconTrendingUp size={14} /> {religionSummary.fiveYearRumahIbadah >= 0 ? `+${religionSummary.fiveYearRumahIbadah.toFixed(2)}%` : `${religionSummary.fiveYearRumahIbadah.toFixed(2)}%`} Pertumbuhan 5 Thn
                </span>
              ) : (
                <span style={{ color: '#64748b', fontWeight: 700 }}>
                  Pertumbuhan 5 tahun belum tersedia
                </span>
              )}
              <span style={{ color: '#94a3b8' }}>Kemenag RI</span>
            </div>
          </div>
        </div>

        {/* 5. Two Visual Cards (Tipologi Donut + Trend Chart) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px', marginBottom: '28px' }}>
          {/* Left Card: Komposisi Tipologi */}
          <div className="card-kemenag" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div>
                <h4 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  Jenis Rumah Ibadah {activeReligion.name}
                </h4>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-subtle)', marginTop: '3px' }}>
                  Persebaran rumah ibadah berdasarkan jenis dan wilayah (Total: {formatNumber(religionSummary.rumahIbadah)} unit)
                </p>
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                <span style={{ background: activeReligion.colorLight, color: activeReligion.color, fontSize: '0.7rem', fontWeight: 700, padding: '3px 8px', borderRadius: '6px' }}>
                  Tahun {selectedYear}
                </span>
              </div>
            </div>

            {/* Donut Chart Component */}
            {tipologiData.length > 0 ? (
              <DonutChart
                data={tipologiData}
                unit="Unit"
                size={220}
                showLegend={false}
              />
            ) : (
              <div style={{ padding: '40px 0', textAlign: 'center', color: '#94a3b8' }}>
                Tidak ada data tipologi pada wilayah/tahun ini.
              </div>
            )}

            {/* Tipologi Grid Boxes */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: '10px',
                marginTop: '18px',
                marginBottom: '14px'
              }}
            >
              {tipologiData.map((item) => (
                <div
                  key={item.label}
                  title={`${item.label}: ${formatNumber(item.value)} unit (${item.percentage}%)`}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderLeft: `4px solid ${item.color}`,
                    borderRadius: '8px',
                    padding: '10px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    minHeight: '74px',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
                    <span
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        background: item.color,
                        flexShrink: 0,
                        marginTop: '5px'
                      }}
                    />
                    <span
                      style={{
                        fontWeight: 700,
                        color: '#1e293b',
                        fontSize: '0.82rem',
                        lineHeight: 1.35,
                        wordBreak: 'break-word',
                        whiteSpace: 'normal'
                      }}
                    >
                      {item.label}
                    </span>
                  </div>
                  <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.92rem', paddingLeft: '16px' }}>
                    {formatNumber(item.value)}{' '}
                    <span style={{ color: '#64748b', fontWeight: 600, fontSize: '0.74rem' }}>
                      ({item.percentage}%)
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
              <span style={{ fontWeight: 700, color: activeReligion.color }}>Total: {formatNumber(religionSummary.rumahIbadah)} Unit</span>
            </div>
          </div>

          {/* Right Card: Tren Pertumbuhan Penduduk Pemeluk */}
          <div className="card-kemenag" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
              <div>
                <h4 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  Tren Pertumbuhan 5 Tahun (2021–2025)
                </h4>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-subtle)', marginTop: '3px' }}>
                  Perkembangan populasi pemeluk {activeReligion.name} di {selectedProvinsi}
                </p>
              </div>

              <span style={{ background: '#f1f5f9', color: '#475569', fontSize: '0.7rem', fontWeight: 700, padding: '3px 8px', borderRadius: '6px' }}>
                Periode 2021–2025
              </span>
            </div>

            {/* Bar Chart Tren Pertumbuhan 5 Tahun */}
            <YearlyTrendBarChart
              data={yearlyTrend}
              selectedYear={selectedYear}
              onSelectYear={(yr) => {
                setSelectedYear(yr);
                setStagingYear(yr);
              }}
              religionColor={activeReligion.color}
              religionColorLight={activeReligion.colorLight}
              religionName={activeReligion.name}
              rumahIbadahName={activeReligion.rumahIbadahName}
              selectedProvinsi={selectedProvinsi}
            />

            {/* Combined Trend Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px', margin: '14px 0 16px' }}>
              {yearlyTrend.map((c) => {
                const isSelected = c.tahun === selectedYear;
                return (
                  <div
                    key={c.tahun}
                    onClick={() => {
                      setSelectedYear(c.tahun);
                      setStagingYear(c.tahun);
                    }}
                    style={{
                      background: isSelected ? activeReligion.colorLight : '#f8fafc',
                      border: `1.5px solid ${isSelected ? activeReligion.color : '#f1f5f9'}`,
                      borderRadius: '10px',
                      padding: '10px 6px',
                      textAlign: 'center',
                      cursor: 'pointer',
                      transition: 'all 150ms ease'
                    }}
                  >
                    <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>{c.tahun}</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a', margin: '2px 0' }}>
                      {formatCompact(c.pemeluk)}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                      {formatNumber(c.rumahIbadah)} Unit
                    </div>
                    <div
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: c.yoyGrowthPemeluk > 0 ? '#059669' : (c.yoyGrowthPemeluk < 0 ? '#dc2626' : '#94a3b8'),
                        marginTop: '3px'
                      }}
                    >
                      {c.yoyGrowthPemeluk ? `${c.yoyGrowthPemeluk > 0 ? '+' : ''}${c.yoyGrowthPemeluk.toFixed(1)}%` : 'Baseline'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 6. Bottom Table Card */}
        <div className="card-kemenag" style={{ padding: '26px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <path d="M3 9h18" />
                  <path d="M3 15h18" />
                  <path d="M9 3v18" />
                </svg>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  Rincian Perkembangan Data {activeReligion.name} (2021&ndash;2025)
                </h3>
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-subtle)', marginTop: '3px' }}>
                Tabel data tahunan wilayah {selectedProvinsi}
              </p>
            </div>

            <button
              onClick={handleExportCsv}
              type="button"
              className="btn-filter-reset"
              style={{ fontSize: '0.82rem', padding: '8px 16px' }}
            >
              <IconDownload size={15} color="#475569" />
              <span>Ekspor CSV</span>
            </button>
          </div>

          {/* Table */}
          <div style={{ width: '100%', overflowX: 'auto' }}>
            <table className="table-kemenag">
              <thead>
                <tr>
                  <th>TAHUN</th>
                  <th>WILAYAH</th>
                  <th>JUMLAH PEMELUK (JIWA)</th>
                  <th>PERTUMBUHAN YOY (%)</th>
                  <th style={{ textAlign: 'right' }}>TOTAL FASILITAS IBADAH</th>
                </tr>
              </thead>
              <tbody>
                {yearlyTrend.map((row) => (
                  <tr key={row.tahun}>
                    <td style={{ fontWeight: 800 }}>
                      <span>{row.tahun}</span>
                      {row.tahun === 2025 && (
                        <span className="badge-terbaru-pill">Terbaru</span>
                      )}
                    </td>
                    <td style={{ fontWeight: 600 }}>{selectedProvinsi}</td>
                    <td style={{ fontWeight: 800, color: '#0f172a' }}>{formatNumber(row.pemeluk)}</td>
                    <td style={{ color: row.yoyGrowthPemeluk > 0 ? '#059669' : (row.yoyGrowthPemeluk < 0 ? '#dc2626' : '#94a3b8'), fontWeight: 700 }}>
                      {row.yoyGrowthPemeluk ? `${row.yoyGrowthPemeluk > 0 ? '+' : ''}${row.yoyGrowthPemeluk.toFixed(2)}%` : 'Baseline'}
                    </td>
                    <td style={{ fontWeight: 800, textAlign: 'right', color: activeReligion.color }}>
                      {formatNumber(row.rumahIbadah)} Unit
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Table Footer Info */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', fontSize: '0.74rem', color: '#64748b', flexWrap: 'wrap', gap: '8px' }}>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReligionDetailPage;
