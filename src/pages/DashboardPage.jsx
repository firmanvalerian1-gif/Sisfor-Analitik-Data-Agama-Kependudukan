// src/pages/DashboardPage.jsx
import { Fragment, useState, useMemo, useRef, useEffect, useCallback } from 'react';
import ReligionPicker from '../components/ReligionPicker';
import LineChart from '../components/LineChart';
import IndonesiaMap from '../components/IndonesiaMap';
import PieChartKemenag from '../components/PieChartKemenag';
import BarChart from '../components/BarChart';
import RegionalConcentration from '../components/RegionalConcentration';
import CsvExportButton from '../components/CsvExportButton';
import { AdminAnimatedNumber } from './admin/AdminDashboardView';
import {
  getNationalSummary,
  getReligionSummary,
  getRegionalBreakdown,
  getProvincesRanking,
  getProvincesList,
  getYearlyTrend,
  getAvailableYears,
  getDefaultYear,
  getSumberData,
  formatNumber,
  formatPercent
} from '../services/dataService';
import {
  IconUsers,
  IconLandmark,
  IconFilter,
  IconTrendingUp
} from '../components/Icons';

const DashboardPage = ({ initialAgama = 'all', navigate, isEntranceReady = true }) => {
  const [selectedAgama, setSelectedAgama] = useState(initialAgama);
  const availableYears = useMemo(() => getAvailableYears(), []);
  const defaultYear = useMemo(() => getDefaultYear(), []);
  const [selectedYear, setSelectedYear] = useState(() => defaultYear);
  const [tableSearch, setTableSearch] = useState('');
  const [tableWilayah, setTableWilayah] = useState('Semua');
  const [tableMetric, setTableMetric] = useState('rumahIbadah'); // 'rumahIbadah' | 'pemeluk'
  const [tableYear, setTableYear] = useState(() => defaultYear);
  const [expandedProvinsi, setExpandedProvinsi] = useState(null);
  const [kpiHoverTicks, setKpiHoverTicks] = useState([0, 0]);
  const [isMapReady, setIsMapReady] = useState(false);
  const pageRootRef = useRef(null);
  const mapSectionRef = useRef(null);
  const allProvinces = useMemo(() => getProvincesList(), []);
  const activeTableYear = tableYear ?? selectedYear;

  const handleGlobalYearChange = (newYear) => {
    const parsed = Number(newYear);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setSelectedYear(parsed);
    setTableYear(parsed);
  };

  // Defer heavy Leaflet map initialization until initial dropdown cascade completes
  useEffect(() => {
    if (!isEntranceReady) return undefined;
    const timer = window.setTimeout(() => setIsMapReady(true), 680);
    return () => window.clearTimeout(timer);
  }, [isEntranceReady]);

  // Scroll-reveal sections below fold on Dashboard
  useEffect(() => {
    const root = pageRootRef.current;
    if (!root) return undefined;
    const targets = Array.from(root.querySelectorAll('.dash-reveal-section'));
    if (targets.length === 0) return undefined;

    const markRevealed = (el) => {
      el.classList.add('is-revealed');
      if (el === mapSectionRef.current) {
        setIsMapReady(true);
      }
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof window.IntersectionObserver !== 'function') {
      targets.forEach(markRevealed);
      return undefined;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            markRevealed(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06, rootMargin: '0px 0px -24px 0px' }
    );

    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        markRevealed(el);
      } else {
        observer.observe(el);
      }
    });

    return () => observer.disconnect();
  }, []);

  const bumpKpiTick = (idx) => {
    setKpiHoverTicks((prev) => prev.map((v, i) => (i === idx ? v + 1 : v)));
  };

  // Dynamic statistics based on selected religion (or national)
  const currentStats = useMemo(() => {
    if (selectedAgama === 'all') {
      const national = selectedYear === null ? null : getNationalSummary(selectedYear);
      const rankings = selectedYear === null ? [] : getProvincesRanking(selectedYear);
      const topProvince = rankings[0]?.provinsi || null;
      return {
        title: 'Semua Agama (Nasional)',
        pemelukRaw: national ? Number(national.totalPemeluk) : null,
        rumahIbadahRaw: national ? Number(national.totalRumahIbadah) : null,
        pemeluk: national ? formatNumber(national.totalPemeluk) : 'Data tidak tersedia',
        rumahIbadah: national ? formatNumber(national.totalRumahIbadah) : 'Data tidak tersedia',
        yoyGrowth: national ? formatPercent(national.yoyPemelukGrowth) : 'Data tidak tersedia',
        fiveYearGrowth: national ? formatPercent(national.fiveYearRumahIbadahGrowth) : 'Data tidak tersedia',
        topProvince
      };
    }

    const summary = selectedYear === null ? null : getReligionSummary(selectedAgama, selectedYear, 'Semua');
    const topProvince = selectedYear === null
      ? null
      : getProvincesRanking(selectedYear)
        .sort((a, b) => (Number(b[selectedAgama]) || 0) - (Number(a[selectedAgama]) || 0))[0]?.provinsi || null;
    const avgRatio = summary?.rumahIbadah
      ? Math.round(summary.pemeluk / summary.rumahIbadah)
      : null;

    return {
      title: summary?.config ? summary.config.name : 'Agama',
      pemelukRaw: summary ? Number(summary.pemeluk) : null,
      rumahIbadahRaw: summary ? Number(summary.rumahIbadah) : null,
      pemeluk: summary ? formatNumber(summary.pemeluk) : 'Data tidak tersedia',
      rumahIbadah: summary ? formatNumber(summary.rumahIbadah) : 'Data tidak tersedia',
      yoyGrowth: summary ? formatPercent(summary.yoyPemeluk) : 'Data tidak tersedia',
      fiveYearGrowth: summary ? formatPercent(summary.fiveYearRumahIbadah) : 'Data tidak tersedia',
      ratio: avgRatio === null ? 'Data tidak tersedia' : `${formatNumber(avgRatio)} Jiwa/Unit`,
      topProvince
    };
  }, [selectedAgama, selectedYear]);

  // Dynamic 5-year trend data from dataset (for national or selected religion)
  const yearlyTrendData = useMemo(() => {
    return getYearlyTrend(selectedAgama, 'Semua');
  }, [selectedAgama]);

  const pendudukTrend = useMemo(() => {
    return yearlyTrendData.map((d) => ({
      year: d.tahun,
      val: d.pemeluk
    }));
  }, [yearlyTrendData]);

  const rumahIbadahTrend = useMemo(() => {
    return yearlyTrendData.map((d) => ({
      year: d.tahun,
      val: d.rumahIbadah
    }));
  }, [yearlyTrendData]);

  // Regional breakdown
  const regionalData = useMemo(() => {
    return selectedYear === null ? { regions: [] } : getRegionalBreakdown(selectedAgama, selectedYear);
  }, [selectedAgama, selectedYear]);

  // Table Data
  const provincesList = useMemo(() => {
    return activeTableYear === null ? [] : getProvincesRanking(activeTableYear, tableSearch, tableWilayah);
  }, [activeTableYear, tableSearch, tableWilayah]);

  const maxRowTotal = useMemo(() => {
    if (!provincesList.length) return 1;
    return Math.max(
      ...provincesList.map(
        (row) => Number(tableMetric === 'rumahIbadah' ? row.totalRumahIbadah : row.totalPemeluk) || 0
      ),
      1
    );
  }, [provincesList, tableMetric]);

  // CSV Headers & Rows
  const csvHeaders = ['Kode Wilayah', 'Provinsi', 'Wilayah', 'Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu', 'Total Fasilitas', 'Total Penduduk'];
  const csvRows = provincesList.map((p) => [
    p.kodeWilayah || '',
    p.provinsi,
    p.wilayah,
    p.islam,
    p.kristen,
    p.katolik,
    p.hindu,
    p.buddha,
    p.konghucu,
    p.totalRumahIbadah,
    p.totalPemeluk
  ]);

  const handleSelectReligion = (slug) => {
    setSelectedAgama(slug);
    if (slug !== 'all' && navigate) {
      navigate(`/agama/${slug}?tahun=${selectedYear ?? ''}`);
    }
  };

  const handleSelectProvinceFromMap = useCallback(
    (pName) => {
      if (navigate) {
        const targetAgama = selectedAgama === 'all' ? 'islam' : selectedAgama;
        navigate(`/agama/${targetAgama}?provinsi=${encodeURIComponent(pName)}&tahun=${selectedYear ?? ''}`);
      }
    },
    [navigate, selectedAgama, selectedYear]
  );

  return (
    <div
      ref={pageRootRef}
      className={`dashboard-public-page ${isEntranceReady ? 'is-dash-entered' : 'is-dash-waiting'}`}
      style={{ padding: '32px 0 60px' }}
    >
      <div className="container">
        {/* 1. Header Section */}
        <div className="dash-hero-header" style={{ textAlign: 'center', marginBottom: '32px' }}>
          <h1 className="hero-main-title" style={{ fontSize: '2.3rem', marginBottom: '12px' }}>
            Data Rumah Ibadah &amp; Penduduk Berdasarkan Agama di Indonesia
          </h1>

          <p className="hero-sub-title" style={{ maxWidth: '820px', marginBottom: '28px' }}>
            Temukan data perkembangan jumlah rumah ibadah, jumlah penduduk berdasarkan 6 agama,
            serta persebaran rumah ibadah di berbagai provinsi di Indonesia.
          </p>
        </div>

        {/* 2. Pilihan Klasifikasi Agama */}
        <div className="dash-picker-header" style={{ textAlign: 'center', marginBottom: '22px' }}>
          <div className="section-label-kemenag">
            <IconFilter size={14} color="#059669" />
            <span>PILIHAN KLASIFIKASI AGAMA</span>
          </div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#0f172a', margin: '6px 0 4px' }}>
            Pilih Agama
          </h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-subtle)' }}>
            Klik agama yang ingin kamu lihat untuk mengetahui jumlah pemeluk dan rumah ibadahnya.
          </p>
        </div>

        {/* 7 Selector Cards (Semua + 6 Agama) */}
        <ReligionPicker
          selectedAgama={selectedAgama}
          onSelect={handleSelectReligion}
          showSubCount={true}
          includeAllOption={true}
        />

        {/* Global Year Filter Bar (Syncs KPI, Map, Pie, Bar & Table) */}
        {availableYears.length > 0 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '14px',
              flexWrap: 'wrap'
            }}
          >
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#475569' }}>
              Filter Tahun Data:
            </span>
            <select
              value={selectedYear ?? ''}
              onChange={(e) => handleGlobalYearChange(e.target.value)}
              className="select-kemenag dash-table-control"
              aria-label="Filter Tahun Dashboard"
              style={{ minWidth: '132px', fontWeight: 700 }}
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun: {yr}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* 3. 2 KPI Cards */}
        <div className="grid-kpi-2">
          {/* Card 1 */}
          <div
            className="card-kpi-box dash-kpi-emerald"
            onMouseEnter={() => bumpKpiTick(0)}
          >
            <div className="kpi-top-row">
              <span className="kpi-title-text">TOTAL PENDUDUK TERDATA</span>
              <div className="kpi-icon-pill" style={{ background: '#ecfdf5', color: '#059669' }}>
                <IconUsers size={20} />
              </div>
            </div>
            <div className="kpi-number-main">
              <AdminAnimatedNumber
                value={currentStats.pemelukRaw}
                isReady={currentStats.pemelukRaw !== null}
                fallback="Data tidak tersedia"
                replayKey={kpiHoverTicks[0]}
              />
            </div>
            <div className="kpi-bottom-row" style={{ color: '#059669' }}>
              <IconTrendingUp size={14} />
              <span>{currentStats.yoyGrowth} Pertumbuhan YoY</span>
            </div>
          </div>

          {/* Card 2 */}
          <div
            className="card-kpi-box dash-kpi-blue"
            onMouseEnter={() => bumpKpiTick(1)}
          >
            <div className="kpi-top-row">
              <span className="kpi-title-text">TOTAL RUMAH IBADAH</span>
              <div className="kpi-icon-pill" style={{ background: '#eff6ff', color: '#2563eb' }}>
                <IconLandmark size={20} />
              </div>
            </div>
            <div className="kpi-number-main">
              <AdminAnimatedNumber
                value={currentStats.rumahIbadahRaw}
                isReady={currentStats.rumahIbadahRaw !== null}
                fallback="Data tidak tersedia"
                replayKey={kpiHoverTicks[1]}
              />
            </div>
            <div className="kpi-bottom-row" style={{ color: '#2563eb' }}>
              <IconTrendingUp size={14} />
              <span>{currentStats.fiveYearGrowth} Penambahan 5 Thn</span>
            </div>
          </div>
        </div>

        {/* 4. Two Line Charts Side by Side */}
        <div className="dash-linecharts-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px', marginBottom: '28px' }}>
          <LineChart
            title={selectedAgama === 'all' ? `Pertumbuhan Penduduk Indonesia ${yearlyTrendData[0]?.tahun ?? '—'}–${yearlyTrendData.at(-1)?.tahun ?? '—'}` : `Tren Penduduk Pemeluk ${currentStats.title}`}
            metric="pemeluk"
            sublabel={selectedAgama === 'all' ? 'Jumlah Penduduk Nasional (Jiwa)' : `Jumlah Pemeluk ${currentStats.title} (Jiwa)`}
            dataPoints={pendudukTrend}
          />

          <LineChart
            title={selectedAgama === 'all' ? `Pertumbuhan Fasilitas Rumah Ibadah ${yearlyTrendData[0]?.tahun ?? '—'}–${yearlyTrendData.at(-1)?.tahun ?? '—'}` : `Tren Fasilitas Rumah Ibadah ${currentStats.title}`}
            metric="rumahIbadah"
            sublabel={selectedAgama === 'all' ? 'Jumlah Fasilitas Rumah Ibadah Resmi' : `Jumlah Fasilitas Rumah Ibadah ${currentStats.title}`}
            dataPoints={rumahIbadahTrend}
            lineColor="#2563eb"
            areaColor="#3b82f6"
          />
        </div>

        {/* 5. Map Card */}
        <div ref={mapSectionRef} className="dash-reveal-section">
          {isMapReady ? (
            <IndonesiaMap
              selectedAgama={selectedAgama}
              year={selectedYear}
              availableYears={availableYears}
              onYearChange={handleGlobalYearChange}
              onSelectProvince={handleSelectProvinceFromMap}
            />
          ) : (
            <div className="dash-map-placeholder" aria-hidden="true" />
          )}
        </div>

        {/* 6. Bottom Visualizations Grid */}
        <div className="dash-reveal-section" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px', marginBottom: '32px' }}>
          <PieChartKemenag year={selectedYear} />
          <BarChart year={selectedYear} />
        </div>

        {/* 7. Comprehensive Table Section: Tabel Data 34 Provinsi Terintegrasi */}
        <div className="card-kemenag dash-reveal-section dash-table-card" style={{ padding: '26px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '20px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="dash-table-live-dot" />
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  Tabel Data Persebaran 34 Provinsi di Indonesia
                </h3>
              </div>
            </div>

            {/* Filter Controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {/* Sliding Metric Switch */}
              <div className={`dash-metric-switch ${tableMetric === 'pemeluk' ? 'is-pemeluk' : ''}`}>
                <span className="dash-metric-thumb" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setTableMetric('rumahIbadah')}
                  className={`dash-metric-btn ${tableMetric === 'rumahIbadah' ? 'is-active' : ''}`}
                >
                  Rumah Ibadah
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTableMetric('pemeluk');
                    setExpandedProvinsi(null);
                  }}
                  className={`dash-metric-btn ${tableMetric === 'pemeluk' ? 'is-active' : ''}`}
                >
                  Jumlah Penduduk
                </button>
              </div>

              {/* Year Select (Synced) */}
              {availableYears.length > 0 && (
                <select
                  value={activeTableYear ?? ''}
                  onChange={(e) => handleGlobalYearChange(e.target.value)}
                  className="select-kemenag dash-table-control"
                  aria-label="Pilih Tahun Tabel"
                  style={{ minWidth: '122px' }}
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      Tahun: {yr}
                    </option>
                  ))}
                </select>
              )}

              {/* Provinsi Select */}
              <select
                value={tableWilayah}
                onChange={(e) => setTableWilayah(e.target.value)}
                className="select-kemenag dash-table-control"
                style={{ minWidth: '210px' }}
              >
                <option value="Semua">Semua Provinsi (Nasional)</option>
                {allProvinces.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>

              {/* Search Box */}
              <input
                type="text"
                placeholder="Cari provinsi / kode..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                className="input-search-kemenag dash-table-control"
                style={{ width: '175px' }}
              />

              {/* Export CSV */}
              <CsvExportButton
                filename={`data-provinsi-${tableMetric}-${activeTableYear ?? 'tanpa-tahun'}`}
                headers={csvHeaders}
                rows={csvRows}
                buttonText="Ekspor CSV"
              />
            </div>
          </div>

          {/* Table */}
          <div style={{ width: '100%', overflowX: 'auto' }}>
            <table className="table-kemenag dash-prov-table">
              <thead>
                <tr>
                  <th style={{ width: '110px' }}>Kode Wilayah</th>
                  <th>Provinsi</th>
                  <th>Gugus Wilayah</th>
                  <th>Islam</th>
                  <th>Kristen</th>
                  <th>Katolik</th>
                  <th>Hindu</th>
                  <th>Buddha</th>
                  <th>Konghucu</th>
                  <th style={{ textAlign: 'right' }}>
                    {tableMetric === 'rumahIbadah' ? 'Total Fasilitas' : 'Total Penduduk'}
                  </th>
                </tr>
              </thead>
              <tbody key={`${tableMetric}-${activeTableYear}`}>
                {provincesList.length === 0 && (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', padding: '32px 16px', color: '#64748b' }}>
                      Tidak ada provinsi yang sesuai dengan filter pencarian.
                    </td>
                  </tr>
                )}
                {provincesList.map((row, idx) => {
                  const isTop1 = idx === 0;
                  const rowTotal = Number(tableMetric === 'rumahIbadah' ? row.totalRumahIbadah : row.totalPemeluk) || 0;
                  const barPct = Math.max(rowTotal > 0 ? 4 : 0, Math.min(100, (rowTotal / maxRowTotal) * 100));
                  const isExpanded = tableMetric === 'rumahIbadah' && expandedProvinsi === row.provinsi;

                  const sortJenisEntries = (obj) =>
                    Object.entries(obj || {}).sort((a, b) => Number(b[1] || 0) - Number(a[1] || 0) || a[0].localeCompare(b[0], 'id'));

                  const islamEntries = sortJenisEntries(row.tipologiByAgama?.islam);
                  const kristenKatolikEntries = [
                    ...sortJenisEntries(row.tipologiByAgama?.kristen).map(([jenis, total]) => ({ jenis, total, group: 'Kristen' })),
                    ...sortJenisEntries(row.tipologiByAgama?.katolik).map(([jenis, total]) => ({ jenis, total, group: 'Katolik' }))
                  ];
                  const otherEntries = [
                    ...sortJenisEntries(row.tipologiByAgama?.hindu).map(([jenis, total]) => ({ jenis, total, agamaLabel: 'Hindu' })),
                    ...sortJenisEntries(row.tipologiByAgama?.buddha).map(([jenis, total]) => ({ jenis, total, agamaLabel: 'Buddha' })),
                    ...sortJenisEntries(row.tipologiByAgama?.konghucu).map(([jenis, total]) => ({ jenis, total, agamaLabel: 'Konghucu' }))
                  ];
                  const distinctTypeCount = islamEntries.length + kristenKatolikEntries.length + otherEntries.length;

                  const handleRowClick = () => {
                    if (tableMetric === 'rumahIbadah') {
                      setExpandedProvinsi((prev) => (prev === row.provinsi ? null : row.provinsi));
                    } else if (navigate) {
                      const targetAgama = selectedAgama === 'all' ? 'islam' : selectedAgama;
                      navigate(`/agama/${targetAgama}?provinsi=${encodeURIComponent(row.provinsi)}&tahun=${activeTableYear ?? ''}`);
                    }
                  };

                  return (
                    <Fragment key={row.provinsi}>
                      <tr
                        style={{ '--row-idx': Math.min(idx, 14) }}
                        className={`dash-prov-row ${isTop1 ? 'is-top1' : ''} ${isExpanded ? 'is-expanded' : ''}`}
                        onClick={handleRowClick}
                        title={
                          tableMetric === 'rumahIbadah'
                            ? (isExpanded ? 'Klik untuk menutup klasifikasi rumah ibadah' : 'Klik untuk melihat rincian klasifikasi rumah ibadah')
                            : 'Klik untuk melihat rincian provinsi ini'
                        }
                      >
                        <td>
                          <span className="kode-wilayah-badge">
                            {row.kodeWilayah || '-'}
                          </span>
                        </td>
                        <td style={{ fontWeight: 800, color: '#0f172a' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {tableMetric === 'rumahIbadah' && (
                              <span className={`dash-prov-chev ${isExpanded ? 'is-open' : ''}`} aria-hidden="true">
                                {isExpanded ? '▾' : '▸'}
                              </span>
                            )}
                            <span className="dash-prov-name">{row.provinsi}</span>
                            {isTop1 && (
                              <span
                                className="badge-terbaru-pill dash-top1-pill"
                                style={{ background: '#fef08a', color: '#854d0e' }}
                              >
                                Tertinggi
                              </span>
                            )}
                            {tableMetric !== 'rumahIbadah' && (
                              <span className="dash-prov-arrow" aria-hidden="true">&rarr;</span>
                            )}
                          </div>
                        </td>
                        <td style={{ color: '#64748b', fontSize: '0.8rem' }}>{row.wilayah}</td>
                        <td className="dash-num-cell">
                          {formatNumber(tableMetric === 'rumahIbadah' ? row.islam : row.islam_pemeluk)}
                        </td>
                        <td className="dash-num-cell">
                          {formatNumber(tableMetric === 'rumahIbadah' ? row.kristen : row.kristen_pemeluk)}
                        </td>
                        <td className="dash-num-cell">
                          {formatNumber(tableMetric === 'rumahIbadah' ? row.katolik : row.katolik_pemeluk)}
                        </td>
                        <td className="dash-num-cell">
                          {formatNumber(tableMetric === 'rumahIbadah' ? row.hindu : row.hindu_pemeluk)}
                        </td>
                        <td className="dash-num-cell">
                          {formatNumber(tableMetric === 'rumahIbadah' ? row.buddha : row.buddha_pemeluk)}
                        </td>
                        <td className="dash-num-cell">
                          {formatNumber(tableMetric === 'rumahIbadah' ? row.konghucu : row.konghucu_pemeluk)}
                        </td>
                        <td className="dash-num-cell dash-total-cell" style={{ textAlign: 'right', fontWeight: 800, color: '#059669' }}>
                          <div className="dash-prov-total-val">{formatNumber(rowTotal)}</div>
                          <div className="dash-row-bar-track" aria-hidden="true">
                            <span className="dash-row-bar-fill" style={{ width: `${barPct}%` }} />
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="dash-klas-drawer-row">
                          <td colSpan={10} className="dash-klas-drawer-td">
                            <div className="dash-klas-drawer">
                              <div className="dash-klas-head">
                                <div>
                                  <div className="dash-klas-title">
                                    Rincian Klasifikasi Rumah Ibadah — {row.provinsi} (Tahun {activeTableYear})
                                  </div>
                                  <div className="dash-klas-sub">
                                    Total keseluruhan: <strong>{formatNumber(row.totalRumahIbadah)} unit</strong> &bull; Data langsung dari database MySQL
                                  </div>
                                </div>
                                <div className="dash-klas-head-actions">
                                  {navigate && (
                                    <button
                                      type="button"
                                      className="dash-klas-link-btn"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const targetAgama = selectedAgama === 'all' ? 'islam' : selectedAgama;
                                        navigate(`/agama/${targetAgama}?provinsi=${encodeURIComponent(row.provinsi)}&tahun=${activeTableYear ?? ''}`);
                                      }}
                                    >
                                      Lihat Analisis Provinsi &rarr;
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="dash-klas-close-btn"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedProvinsi(null);
                                    }}
                                  >
                                    Tutup
                                  </button>
                                </div>
                              </div>

                              <div className="dash-klas-grid">
                                {/* Kolom 1: Islam */}
                                <div>
                                  <div className="dash-klas-group-title">
                                    <span>Islam</span>
                                    <span className="gtot">{formatNumber(row.islam)}</span>
                                  </div>
                                  <table className="dash-klas-table">
                                    <tbody>
                                      {islamEntries.length === 0 ? (
                                        <tr><td colSpan={2} className="dash-klas-empty">Tidak ada data</td></tr>
                                      ) : islamEntries.map(([jenis, total]) => (
                                        <tr key={`islam-${jenis}`}>
                                          <td>{jenis}</td>
                                          <td className={`dash-klas-val ${Number(total) === 0 ? 'is-zero' : ''}`}>
                                            {formatNumber(total)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>

                                {/* Kolom 2: Kristen & Katolik */}
                                <div>
                                  <div className="dash-klas-group-title">
                                    <span>Kristen &amp; Katolik</span>
                                    <span className="gtot">{formatNumber(row.kristen + row.katolik)}</span>
                                  </div>
                                  <table className="dash-klas-table">
                                    <tbody>
                                      {kristenKatolikEntries.length === 0 ? (
                                        <tr><td colSpan={2} className="dash-klas-empty">Tidak ada data</td></tr>
                                      ) : kristenKatolikEntries.map((item) => (
                                        <tr key={`${item.group}-${item.jenis}`}>
                                          <td>{item.jenis}</td>
                                          <td className={`dash-klas-val ${Number(item.total) === 0 ? 'is-zero' : ''}`}>
                                            {formatNumber(item.total)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>

                                {/* Kolom 3: Hindu, Buddha & Konghucu */}
                                <div>
                                  <div className="dash-klas-group-title">
                                    <span>Hindu, Buddha &amp; Konghucu</span>
                                    <span className="gtot">{formatNumber(row.hindu + row.buddha + row.konghucu)}</span>
                                  </div>
                                  <table className="dash-klas-table">
                                    <tbody>
                                      {otherEntries.length === 0 ? (
                                        <tr><td colSpan={2} className="dash-klas-empty">Tidak ada data</td></tr>
                                      ) : otherEntries.map((item) => {
                                        const hasAgamaInName = item.jenis.toLowerCase().includes(item.agamaLabel.toLowerCase());
                                        const label = hasAgamaInName ? item.jenis : `${item.jenis} (${item.agamaLabel})`;
                                        return (
                                          <tr key={`${item.agamaLabel}-${item.jenis}`}>
                                            <td>{label}</td>
                                            <td className={`dash-klas-val ${Number(item.total) === 0 ? 'is-zero' : ''}`}>
                                              {formatNumber(item.total)}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </div>

                              {distinctTypeCount <= 6 && (
                                <div className="dash-klas-note">
                                  Catatan data MySQL: Pada tahun {activeTableYear}, rekap rumah ibadah di database tercatat dalam kategori umum per agama; rincian sub-jenis (Masjid Besar, Paroki, Cetiya, Litang, dll.) tercatat mulai tahun 2023.
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', fontSize: '0.74rem', color: '#64748b', flexWrap: 'wrap', gap: '8px' }}>
            <span>
              Menampilkan {provincesList.length} Provinsi Indonesia (Tahun {activeTableYear ?? '-'}) &bull;{' '}
              {tableMetric === 'rumahIbadah'
                ? 'Klik baris provinsi untuk melihat rincian klasifikasi rumah ibadah'
                : 'Klik nama provinsi untuk melihat rincian analitik'}
            </span>
            <span>
              Sumber:{' '}
              {getSumberData().length > 0
                ? getSumberData().map((s) => `${s.nama}${s.tahun_rilis ? ` (${s.tahun_rilis})` : ''}`).join(' • ')
                : 'Kementerian Agama RI'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
