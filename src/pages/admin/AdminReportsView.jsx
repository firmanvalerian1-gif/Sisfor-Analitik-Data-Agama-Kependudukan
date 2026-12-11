// src/pages/admin/AdminReportsView.jsx
import { useState, useEffect, useRef } from 'react';
import { adminService } from '../../services/adminService';
import { subscribeDataUpdate } from '../../services/dataService';
import { Download, Printer, BarChart3, MapPin, Building2, Users, Check, X } from 'lucide-react';
import { PimpinanLeafletMap } from './PimpinanCharts';
import { AGAMA_COLORS } from '../../data/agamaColors';
import garudaRiImg from '../../assets/garuda-hd-clean.png';
import { generateAdminReportPdf } from '../../utils/adminReportPdf';
import AdminCrudToast from '../../components/AdminCrudToast';

export default function AdminReportsView() {
  const [reportType, setReportType] = useState('province'); // 'province' or 'religion'
  const [selectedTahun, setSelectedTahun] = useState('2025');
  const [years, setYears] = useState([2026, 2025, 2024, 2023, 2022, 2021]);
  const [reportData, setReportData] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedProvinsiName, setSelectedProvinsiName] = useState('');
  const [csvSaved, setCsvSaved] = useState(false);
  const [pdfSaved, setPdfSaved] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [notice, setNotice] = useState(null);
  const csvTimerRef = useRef(null);
  const pdfTimerRef = useRef(null);
  const noticeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (csvTimerRef.current) clearTimeout(csvTimerRef.current);
      if (pdfTimerRef.current) clearTimeout(pdfTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showNotice = (type, message, title) => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setNotice({ type, message, title });
    noticeTimerRef.current = setTimeout(() => setNotice(null), 4500);
  };

  const loadReport = async () => {
    setIsLoading(true);
    try {
      const res = reportType === 'province'
        ? await adminService.getProvinceReport(selectedTahun)
        : await adminService.getReligionReport(selectedTahun);

      if (res.success) {
        setReportData(res.data || []);
        if (Array.isArray(res.availableYears) && res.availableYears.length > 0) {
          setYears(res.availableYears);
          if (!res.availableYears.includes(Number(selectedTahun))) {
            setSelectedTahun(String(res.availableYears[0]));
          }
        }
      }
    } catch (err) {
      console.error('Failed to load report:', err);
      showNotice('danger', err.message || 'Gagal memuat laporan.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadReport();
    })();
    return () => { active = false; };
  }, [reportType, selectedTahun]);

  const loadReportRef = useRef(loadReport);

  useEffect(() => {
    loadReportRef.current = loadReport;
  });

  useEffect(() => {
    const unsubscribe = subscribeDataUpdate(() => {
      loadReportRef.current();
    });
    return () => unsubscribe();
  }, []);

  // Export CSV
  const handleExportCSV = () => {
    if (reportData.length === 0) return;

    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const isProvinceReport = reportType === 'province';
    const headers = isProvinceReport
      ? ['Kode Wilayah', 'Provinsi', 'Gugus Wilayah', 'Tahun', 'Total Penduduk', 'Total Rumah Ibadah']
      : ['Agama', 'Tahun', 'Total Pemeluk', 'Total Rumah Ibadah'];
    const rows = isProvinceReport
      ? reportData.map(r => [
          esc(r.kode_wilayah),
          esc(r.provinsi),
          esc(r.gugus_wilayah || ''),
          r.tahun,
          r.total_penduduk,
          r.total_rumah_ibadah
        ])
      : reportData.map(r => [
          esc(r.agama),
          r.tahun,
          r.total_penduduk,
          r.total_rumah_ibadah
        ]);
    const filename = isProvinceReport
      ? `laporan_kemenag_provinsi_${selectedTahun}.csv`
      : `laporan_kemenag_agama_${selectedTahun}.csv`;

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) link.parentNode.removeChild(link);
      URL.revokeObjectURL(url);
    }, 1500);

    if (csvTimerRef.current) clearTimeout(csvTimerRef.current);
    setCsvSaved(true);
    csvTimerRef.current = setTimeout(() => setCsvSaved(false), 2200);
  };

  const totalPendudukAll = reportData.reduce((acc, r) => acc + (Number(r.total_penduduk) || 0), 0);
  const totalRumahAll = reportData.reduce((acc, r) => acc + (Number(r.total_rumah_ibadah) || 0), 0);

  // Export PDF directly when clicking "Cetak Laporan"
  const handleExportPDF = async () => {
    if (reportData.length === 0 || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const filename = await generateAdminReportPdf({
        reportType,
        selectedTahun,
        reportData,
        totalPendudukAll,
        totalRumahAll,
        selectedProvinsiName,
        logoSrc: garudaRiImg
      });
      if (pdfTimerRef.current) clearTimeout(pdfTimerRef.current);
      setPdfSaved(true);
      pdfTimerRef.current = setTimeout(() => setPdfSaved(false), 2600);
      showNotice(
        'success',
        `Laporan PDF (${filename}) berhasil dicetak dan diunduh.`,
        'PDF Berhasil Dibuat'
      );
    } catch (err) {
      console.error('Failed to generate PDF report:', err);
      showNotice('danger', err.message || 'Gagal mencetak laporan PDF.', 'Gagal Membuat PDF');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="admin-view-content admin-reports-page">
      <AdminCrudToast notice={notice} onClose={() => setNotice(null)} />
      {/* Header */}
      <div className="admin-header-row admin-reports-header">
        <div>
          <h2 className="admin-page-heading">Laporan Statistik & Ekspor</h2>
          <p className="admin-page-subheading">
            Rekapitulasi agregat statistik rumah ibadah dan pemeluk agama nasional untuk pelaporan resmi
          </p>
        </div>
        <div className="admin-header-actions">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={reportData.length === 0}
            className={`btn-admin-primary btn-icon-text admin-report-export-btn${csvSaved ? ' is-saved' : ''}`}
          >
            {csvSaved ? <Check size={15} className="admin-check-pop" /> : <Download size={15} className="admin-download-ico" />}
            <span>{csvSaved ? 'CSV Tersimpan' : 'Ekspor Data CSV'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={reportData.length === 0 || isExportingPdf}
            className={`btn-admin-secondary btn-icon-text admin-report-print-btn${pdfSaved ? ' is-saved' : ''}`}
            title="Unduh laporan resmi dalam format PDF"
          >
            {pdfSaved ? <Check size={15} className="admin-check-pop" /> : <Printer size={15} />}
            <span>{isExportingPdf ? 'Membuat PDF...' : pdfSaved ? 'PDF Tersimpan' : 'Cetak Laporan (PDF)'}</span>
          </button>
        </div>
      </div>

      {/* Filter Row */}
      <div className="admin-filter-bar admin-reports-filter-bar">
        <div className="admin-tabs-nav" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={`tab-btn ${reportType === 'province' ? 'active' : ''}`}
            onClick={() => {
              if (reportType !== 'province') {
                setReportData([]);
                setIsLoading(true);
                setReportType('province');
              }
            }}
          >
            <MapPin size={15} /> Rekapitulasi Menurut Provinsi
          </button>
          <button
            type="button"
            className={`tab-btn ${reportType === 'religion' ? 'active' : ''}`}
            onClick={() => {
              if (reportType !== 'religion') {
                setReportData([]);
                setIsLoading(true);
                setReportType('religion');
                setSelectedProvinsiName('');
              }
            }}
          >
            <BarChart3 size={15} /> Rekapitulasi Menurut Agama
          </button>
        </div>

        <div className="filter-selects-row">
          <label style={{ fontSize: '0.86rem', color: 'var(--adm-text-body, #475569)', fontWeight: 600 }}>Tahun:</label>
          <select
            value={selectedTahun}
            onChange={(e) => {
              const nextYr = e.target.value;
              if (nextYr !== selectedTahun) {
                setReportData([]);
                setIsLoading(true);
                setSelectedTahun(nextYr);
              }
            }}
            className="select-admin"
          >
            {years.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="admin-stats-grid admin-reports-kpi-grid" style={{ marginBottom: '20px' }}>
        <div className="admin-stat-card admin-report-stat-card">
          <div className="stat-card-top">
            <span className="stat-label">Total Agregat Penduduk</span>
            <div className="stat-icon-wrapper icon-bg-blue">
              <Users size={20} color="#0284c7" />
            </div>
          </div>
          <div className="stat-value">
            {isLoading ? '...' : totalPendudukAll.toLocaleString('id-ID')}
          </div>
          <div className="stat-footer-text">Tahun {selectedTahun}</div>
        </div>

        <div className="admin-stat-card admin-report-stat-card">
          <div className="stat-card-top">
            <span className="stat-label">Total Agregat Rumah Ibadah</span>
            <div className="stat-icon-wrapper icon-bg-green">
              <Building2 size={20} color="#064E3B" />
            </div>
          </div>
          <div className="stat-value">
            {isLoading ? '...' : totalRumahAll.toLocaleString('id-ID')}
          </div>
          <div className="stat-footer-text">Tahun {selectedTahun}</div>
        </div>
      </div>

      {/* Interactive Map on Province Report Tab */}
      {reportType === 'province' && (
        <div
          key={`map-${selectedTahun}`}
          className="admin-panel-card admin-reports-panel-enter"
          style={{ marginBottom: '20px', padding: '18px 20px' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--adm-text, #0f172a)' }}>
                Peta Geografis Rekapitulasi Provinsi (Tahun {selectedTahun})
              </h4>
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--adm-muted, #64748b)' }}>
                Arahkan kursor pada titik provinsi untuk melihat tooltip rincian penduduk &amp; rumah ibadah, atau klik baris tabel di bawah.
              </p>
            </div>
            {selectedProvinsiName && (
              <button
                type="button"
                className="admin-map-reset-chip"
                onClick={() => setSelectedProvinsiName('')}
                title="Reset sorotan provinsi"
              >
                <span>{selectedProvinsiName}</span>
                <X size={11} />
              </button>
            )}
          </div>
          <PimpinanLeafletMap
            provincesData={reportData}
            mode="rumahIbadah"
            colorPalette="forest"
            selectedProvinsi={selectedProvinsiName}
            year={selectedTahun}
            height={380}
            showRegionPills={true}
            modalTitle={`Peta Geografis Rekapitulasi Provinsi (Tahun ${selectedTahun})`}
            onSelectProvince={(pStats) => {
              if (!pStats?.provinsi) return;
              setSelectedProvinsiName((prev) => (prev === pStats.provinsi ? '' : pStats.provinsi));
            }}
          />
        </div>
      )}

      {/* Report Table */}
      <div key={`tbl-${reportType}-${selectedTahun}`} className="admin-table-card admin-reports-table-card">
        <div className="card-header-simple">
          <h4>
            {reportType === 'province'
              ? `Laporan Ringkasan Per Provinsi (Tahun ${selectedTahun})`
              : `Laporan Ringkasan Per Agama (Tahun ${selectedTahun})`}
          </h4>
        </div>
        <div className="table-responsive">
          <table className="admin-data-table admin-reports-table">
            <thead>
              {reportType === 'province' ? (
                <tr>
                  <th style={{ width: '80px' }}>Kode</th>
                  <th>Nama Provinsi</th>
                  <th>Gugus Wilayah</th>
                  <th style={{ textAlign: 'right' }}>Total Pemeluk Agama</th>
                  <th style={{ textAlign: 'right' }}>Total Rumah Ibadah</th>
                  <th style={{ textAlign: 'right' }}>Rasio (Jiwa / Unit)</th>
                </tr>
              ) : (
                <tr>
                  <th>Agama</th>
                  <th style={{ textAlign: 'right' }}>Total Pemeluk Agama</th>
                  <th style={{ textAlign: 'right' }}>Persentase Penduduk</th>
                  <th style={{ textAlign: 'right' }}>Total Rumah Ibadah</th>
                  <th style={{ textAlign: 'right' }}>Rasio (Jiwa / Unit)</th>
                </tr>
              )}
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={reportType === 'province' ? 6 : 5} className="td-empty">
                    <div className="spinner-green" />
                    <p>Menyusun laporan agregat...</p>
                  </td>
                </tr>
              ) : reportData.length === 0 ? (
                <tr>
                  <td colSpan={reportType === 'province' ? 6 : 5} className="td-empty">
                    <p>Belum ada data laporan statistik untuk tahun {selectedTahun}.</p>
                  </td>
                </tr>
              ) : reportType === 'province' ? (
                reportData.map((row, idx) => {
                  const rasio = row.total_rumah_ibadah > 0
                    ? Math.round(row.total_penduduk / row.total_rumah_ibadah)
                    : 0;
                  const isFocusedProv = selectedProvinsiName === row.provinsi;

                  return (
                    <tr
                      key={row.kode_wilayah ? `prov-${row.kode_wilayah}` : `prov-idx-${idx}`}
                      style={{ '--admin-row-idx': Math.min(idx, 14) }}
                      className={`admin-reports-row is-clickable${isFocusedProv ? ' is-focused' : ''}`}
                      onClick={() => setSelectedProvinsiName((prev) => (prev === row.provinsi ? '' : row.provinsi))}
                      title={`Klik untuk menyorot ${row.provinsi} di peta`}
                    >
                      <td><code>{row.kode_wilayah}</code></td>
                      <td className="font-semibold">{row.provinsi}</td>
                      <td><span className="gugus-tag">{row.gugus_wilayah || '-'}</span></td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {Number(row.total_penduduk).toLocaleString('id-ID')}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {Number(row.total_rumah_ibadah).toLocaleString('id-ID')} unit
                      </td>
                      <td style={{ textAlign: 'right', color: '#64748b' }}>
                        {rasio > 0 ? `${rasio.toLocaleString('id-ID')} : 1` : '-'}
                      </td>
                    </tr>
                  );
                })
              ) : (
                reportData.map((row, idx) => {
                  const pctNum = totalPendudukAll > 0
                    ? (Number(row.total_penduduk) / totalPendudukAll) * 100
                    : 0;
                  const pct = pctNum.toFixed(2);
                  const rasio = row.total_rumah_ibadah > 0
                    ? Math.round(row.total_penduduk / row.total_rumah_ibadah)
                    : 0;
                  const normName = row.agama === 'Kristen Katolik' ? 'Katolik' : row.agama;
                  const barColor = AGAMA_COLORS[normName] || '#064E3B';

                  return (
                    <tr
                      key={row.agama ? `rel-${row.agama}` : `rel-idx-${idx}`}
                      style={{ '--admin-row-idx': idx }}
                      className="admin-reports-row"
                    >
                      <td className="font-semibold">
                        <span className="admin-report-agama-cell">
                          <span className="admin-report-agama-dot" style={{ backgroundColor: barColor }} />
                          <span>{row.agama}</span>
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {Number(row.total_penduduk).toLocaleString('id-ID')}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="admin-report-pct-wrap">
                          <span>{pct}%</span>
                          <div className="admin-report-pct-track" aria-hidden="true">
                            <div
                              className="admin-report-pct-fill"
                              style={{ width: `${Math.max(pctNum, pctNum > 0 ? 2 : 0)}%`, backgroundColor: barColor }}
                            />
                          </div>
                        </div>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {Number(row.total_rumah_ibadah).toLocaleString('id-ID')} unit
                      </td>
                      <td style={{ textAlign: 'right', color: '#64748b' }}>
                        {rasio > 0 ? `${rasio.toLocaleString('id-ID')} : 1` : '-'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr style={{ background: 'var(--adm-surface-alt, #f8fafc)', fontWeight: 700 }}>
                <td colSpan={reportType === 'province' ? 3 : 1}>Total Nasional</td>
                <td style={{ textAlign: 'right' }}>{totalPendudukAll.toLocaleString('id-ID')}</td>
                {reportType === 'religion' && (
                  <td style={{ textAlign: 'right' }}>{totalPendudukAll > 0 ? '100%' : '0%'}</td>
                )}
                <td style={{ textAlign: 'right' }}>{totalRumahAll.toLocaleString('id-ID')} unit</td>
                <td style={{ textAlign: 'right' }}>
                  {totalRumahAll > 0 ? `${Math.round(totalPendudukAll / totalRumahAll).toLocaleString('id-ID')} : 1` : '-'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
