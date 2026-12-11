// src/pages/admin/AdminImportCsvView.jsx
import { useState, useRef, useEffect, useMemo } from 'react';
import { adminService } from '../../services/adminService';
import { downloadCsvContent } from '../../services/dataService';
import AdminCrudToast from '../../components/AdminCrudToast';
import {
  UploadCloud, FileSpreadsheet, CheckCircle2,
  XCircle, Download, ArrowRight, Info, Check, AlertCircle, History
} from 'lucide-react';

function formatImportDateTime(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export default function AdminImportCsvView() {
  const [targetType, setTargetType] = useState('penduduk'); // 'penduduk' or 'rumah_ibadah'
  const [selectedFile, setSelectedFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [previewResult, setPreviewResult] = useState(null);
  const [rollbackOnError, setRollbackOnError] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [commitResult, setCommitResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState(null);
  const [isDragActive, setIsDragActive] = useState(false);

  // Import tracking history (persisted in MySQL activity_logs)
  const [importHistory, setImportHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyFilter, setHistoryFilter] = useState('all'); // 'all' | 'penduduk' | 'rumah_ibadah'
  const [highlightedHistoryId, setHighlightedHistoryId] = useState(null);
  const [historyRefreshTick, setHistoryRefreshTick] = useState(0);

  const fileInputRef = useRef(null);
  const historyHighlightTimerRef = useRef(null);

  useEffect(() => {
    let active = true;
    async function fetchImportHistory() {
      try {
        const res = await adminService.getImportHistory();
        if (!active) return;
        if (res.success) {
          const list = Array.isArray(res.data) ? res.data : [];
          setImportHistory(list);
          if (historyRefreshTick > 0 && list.length > 0) {
            setHighlightedHistoryId(list[0].id);
            if (historyHighlightTimerRef.current) clearTimeout(historyHighlightTimerRef.current);
            historyHighlightTimerRef.current = setTimeout(() => {
              setHighlightedHistoryId(null);
            }, 9000);
          }
        }
      } catch (err) {
        console.error('Failed to fetch import history:', err);
      } finally {
        if (active) setHistoryLoading(false);
      }
    }
    fetchImportHistory();
    return () => {
      active = false;
    };
  }, [historyRefreshTick]);

  useEffect(() => {
    return () => {
      if (historyHighlightTimerRef.current) clearTimeout(historyHighlightTimerRef.current);
    };
  }, []);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return importHistory;
    return importHistory.filter((item) => item.targetType === historyFilter);
  }, [importHistory, historyFilter]);

  const showNotice = (type, message, title) => {
    setNotice({ type, message, title });
    setTimeout(() => setNotice(null), 4500);
  };

  // Reset
  const handleReset = () => {
    setSelectedFile(null);
    setPreviewResult(null);
    setCommitResult(null);
    setErrorMsg('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Switch target
  const handleTargetChange = (type) => {
    setTargetType(type);
    handleReset();
  };

  // Handle file select or drop
  const acceptSelectedFile = (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') && !file.type.includes('csv')) {
      setErrorMsg('Format file harus berupa CSV (.csv).');
      return;
    }
    if (file.size === 0) {
      setErrorMsg('File CSV kosong (0 byte). Silakan isi data terlebih dahulu.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Ukuran file CSV melebihi batas maksimal 10 MB.');
      return;
    }
    setSelectedFile(file);
    setPreviewResult(null);
    setCommitResult(null);
    setErrorMsg('');
  };

  const handleFileChange = (e) => {
    acceptSelectedFile(e.target.files?.[0]);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragActive) setIsDragActive(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    const dropped = e.dataTransfer?.files?.[0];
    acceptSelectedFile(dropped);
  };

  // Upload & Preview
  const handleProcessPreview = async () => {
    if (!selectedFile) {
      setErrorMsg('Pilih file CSV terlebih dahulu.');
      return;
    }

    setIsUploading(true);
    setErrorMsg('');
    try {
      const res = await adminService.previewCsv(selectedFile, targetType);
      if (res.success) {
        setPreviewResult(res);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memproses pratinjau file CSV.');
    } finally {
      setIsUploading(false);
    }
  };

  // Commit Import
  const handleCommit = async () => {
    if (!previewResult || !previewResult.rows || previewResult.rows.length === 0) return;

    setIsCommitting(true);
    setErrorMsg('');
    try {
      const compactRows = previewResult.rows.map((r) => ({
        rowNumber: r.rowNumber,
        tahun: r.tahun,
        kode_wilayah: r.kode_wilayah,
        provinsi: r.provinsi,
        agama: r.agama,
        ...(r.jenis !== undefined ? { jenis: r.jenis } : {}),
        jumlah: r.jumlah
      }));
      const fileName = selectedFile?.name || previewResult.fileName || '';
      const res = await adminService.commitCsv(targetType, compactRows, rollbackOnError, fileName);
      if (res.success) {
        setCommitResult(res);
        showNotice(
          'success',
          `File "${res.fileName || fileName}" (${res.totalImported} baris) berhasil disimpan ke database.`,
          'Berhasil Menambahkan'
        );
        setHistoryRefreshTick((t) => t + 1);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Terjadi kesalahan saat menyimpan data import.');
    } finally {
      setIsCommitting(false);
    }
  };

  // Download Sample Template (includes valid example rows for quick testing)
  const handleDownloadSample = () => {
    const { csvContent, fileName } = targetType === 'penduduk'
      ? {
          csvContent:
            'tahun,kode_wilayah,provinsi,agama,jumlah\n' +
            '2026,11,Aceh,Islam,5400000\n' +
            '2026,11,Aceh,Kristen,65000\n',
          fileName: 'template_import_penduduk.csv'
        }
      : {
          csvContent:
            'tahun,kode_wilayah,provinsi,agama,jenis,jumlah\n' +
            '2026,11,Aceh,Islam,Masjid Jami,4500\n' +
            '2026,11,Aceh,Kristen,Gereja Kristen,180\n',
          fileName: 'template_import_rumah_ibadah.csv'
        };

    downloadCsvContent(fileName, csvContent);
  };

  return (
    <div className="admin-view-content">
      <AdminCrudToast notice={notice} onClose={() => setNotice(null)} />
      {/* Header */}
      <div className="admin-header-row">
        <div>
          <h2 className="admin-page-heading">Import Data (CSV)</h2>
          <p className="admin-page-subheading">
            Unggah data massal dengan pratinjau, validasi kesalahan per baris, dan proteksi rollback batch
          </p>
        </div>
        <button type="button" onClick={handleDownloadSample} className="btn-admin-secondary btn-icon-text">
          <Download size={15} /> Unduh Format Template CSV
        </button>
      </div>

      {/* Target Selector Tabs */}
      <div className="admin-tabs-nav">
        <button
          type="button"
          className={`tab-btn ${targetType === 'penduduk' ? 'active' : ''}`}
          onClick={() => handleTargetChange('penduduk')}
          disabled={isUploading || isCommitting}
        >
          Data Penduduk Menurut Agama
        </button>
        <button
          type="button"
          className={`tab-btn ${targetType === 'rumah_ibadah' ? 'active' : ''}`}
          onClick={() => handleTargetChange('rumah_ibadah')}
          disabled={isUploading || isCommitting}
        >
          Data Fasilitas Rumah Ibadah
        </button>
      </div>

      {/* Upload Box Card */}
      {!previewResult && !commitResult && (
        <div className="admin-panel-card">
          <div
            className={`import-dropzone ${isDragActive ? 'is-drag-active' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <input
              type="file"
              ref={fileInputRef}
              accept=".csv,text/csv"
              onChange={handleFileChange}
              style={{ display: 'none' }}
              id="csvFileInput"
            />
            <label htmlFor="csvFileInput" className="dropzone-label">
              <div className="dropzone-icon">
                <UploadCloud size={44} color="#064E3B" />
              </div>
              <h4 className="dropzone-title">
                {selectedFile ? selectedFile.name : 'Pilih atau Seret File CSV ke Sini'}
              </h4>
              <p className="dropzone-hint">
                {selectedFile
                  ? `Ukuran: ${(selectedFile.size / 1024).toFixed(1)} KB — Klik tombol di bawah untuk memeriksa validitas data`
                  : 'Mendukung pemisah koma (,) atau titik-koma (;), encoding UTF-8, maksimal 10MB'}
              </p>
              <button
                type="button"
                className="btn-admin-secondary"
                onClick={(e) => {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }}
                style={{ marginTop: '12px' }}
              >
                Pilih File dari Komputer
              </button>
            </label>
          </div>

          {errorMsg && (
            <div className="admin-alert alert-danger" style={{ marginTop: '20px' }}>
              <AlertCircle size={18} />
              <span>{errorMsg}</span>
            </div>
          )}

          {selectedFile && (
            <div className="import-action-bar">
              <div className="file-info-text">
                <FileSpreadsheet size={18} color="#064E3B" />
                <span>Target: <strong>{targetType === 'penduduk' ? 'Data Penduduk' : 'Data Rumah Ibadah'}</strong></span>
              </div>
              <button
                type="button"
                onClick={handleProcessPreview}
                className="btn-admin-primary btn-icon-text"
                disabled={isUploading}
              >
                {isUploading ? (
                  <>
                    <span className="spinner-sm" /> Memeriksa Data...
                  </>
                ) : (
                  <>
                    Periksa & Tampilkan Pratinjau <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          )}

          {/* Guide Card */}
          <div className="import-guide-box">
            <div className="guide-header">
              <Info size={16} color="#0284c7" />
              <strong>Ketentuan &amp; Aturan Format File CSV:</strong>
            </div>
            <ul className="guide-list">
              <li>
                <strong>Jenis &amp; Ukuran File:</strong> Wajib berformat <code>.csv</code>, encoding UTF-8 (pemisah koma <code>,</code> atau titik-koma <code>;</code>), ukuran maksimal <strong>10 MB</strong>, dan berisi minimal 1 baris data setelah header.
              </li>
              <li>
                <strong>Kolom Wajib Penduduk:</strong> <code>tahun</code> (1990–2050), <code>kode_wilayah</code> atau <code>provinsi</code> (sesuai 34 provinsi master), <code>agama</code> (Islam, Kristen, Katolik / Kristen Katolik, Hindu, Buddha, Konghucu, Lainnya), <code>jumlah</code> (angka bulat &ge; 0).
              </li>
              <li>
                <strong>Kolom Wajib Rumah Ibadah:</strong> <code>tahun</code>, <code>kode_wilayah</code> atau <code>provinsi</code>, <code>agama</code>, <code>jenis</code> (sesuai jenis rumah ibadah &amp; agamanya di Master Data), <code>jumlah</code> (angka bulat &ge; 0).
              </li>
              <li>
                <strong>Proteksi Duplikat &amp; Rollback Batch:</strong> Data yang sudah ada di MySQL atau terulang di dalam file CSV otomatis ditandai <em>Gagal</em> dan dilewati saat simpan (kecuali opsi <strong>Rollback Batch</strong> dicentang untuk membatalkan seluruh import jika ada 1 baris salah).
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Preview Result Card */}
      {previewResult && !commitResult && (
        <div className="preview-container">
          {/* Summary Badges */}
          <div className="preview-summary-grid">
            <div className="preview-stat-box box-total">
              <span className="p-label">Total Baris CSV</span>
              <span className="p-num">{previewResult.totalRows}</span>
            </div>
            <div className="preview-stat-box box-valid">
              <span className="p-label">Baris Valid (Siap Disimpan)</span>
              <span className="p-num">{previewResult.validCount}</span>
            </div>
            <div className="preview-stat-box box-invalid">
              <span className="p-label">Baris Bermasalah (Akan Dilewati)</span>
              <span className="p-num">{previewResult.invalidCount}</span>
            </div>
          </div>

          {errorMsg && (
            <div className="admin-alert alert-danger" style={{ marginBottom: '16px' }}>
              <AlertCircle size={18} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Commit Options and Actions */}
          <div className="preview-controls-bar">
            <div className="rollback-toggle-box">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={rollbackOnError}
                  onChange={(e) => setRollbackOnError(e.target.checked)}
                />
                <span>
                  <strong>Rollback Batch:</strong> Batalkan seluruh proses jika ditemukan minimal 1 baris salah. (Bila tidak dicentang, hanya baris valid yang disimpan).
                </span>
              </label>
            </div>

            <div className="preview-actions-btns">
              <button
                type="button"
                onClick={handleReset}
                className="btn-admin-secondary"
                disabled={isCommitting}
              >
                Ganti File
              </button>
              <button
                type="button"
                onClick={handleCommit}
                className="btn-admin-primary btn-icon-text"
                disabled={isCommitting || (rollbackOnError && previewResult.invalidCount > 0) || previewResult.validCount === 0}
              >
                {isCommitting ? (
                  <>
                    <span className="spinner-sm" /> Menyimpan ke Database...
                  </>
                ) : (
                  <>
                    <Check size={16} /> Simpan {previewResult.validCount} Baris Valid
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Per-Row Preview Table */}
          <div className="admin-table-card">
            <div className="card-header-simple">
              <h4>Laporan Validasi Per Baris</h4>
              <span className="sub-hint">Maksimal 100 baris pertama ditampilkan pada pratinjau</span>
            </div>
            <div className="table-responsive">
              <table className="admin-data-table table-preview">
                <thead>
                  <tr>
                    <th style={{ width: '60px' }}>Baris</th>
                    <th style={{ width: '90px' }}>Status</th>
                    <th style={{ width: '80px' }}>Tahun</th>
                    <th style={{ width: '70px' }}>Kode</th>
                    <th>Provinsi</th>
                    <th>Agama</th>
                    {targetType === 'rumah_ibadah' && <th>Jenis Rumah Ibadah</th>}
                    <th style={{ textAlign: 'right' }}>Jumlah</th>
                    <th>Keterangan / Laporan Kesalahan</th>
                  </tr>
                </thead>
                <tbody>
                  {previewResult.rows.slice(0, 100).map((r) => (
                    <tr key={r.rowNumber} className={r.isValid ? 'row-valid' : 'row-invalid'}>
                      <td><strong>#{r.rowNumber}</strong></td>
                      <td>
                        {r.isValid ? (
                          <span className="badge-status-valid">
                            <CheckCircle2 size={13} /> Valid
                          </span>
                        ) : (
                          <span className="badge-status-invalid">
                            <XCircle size={13} /> Gagal
                          </span>
                        )}
                      </td>
                      <td>{r.tahun}</td>
                      <td><code>{r.kode_wilayah || '-'}</code></td>
                      <td>{r.provinsi || '-'}</td>
                      <td>{r.agama || '-'}</td>
                      {targetType === 'rumah_ibadah' && <td>{r.jenis || '-'}</td>}
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {r.jumlah === null || r.jumlah === undefined || String(r.jumlah).trim() === ''
                          ? '-'
                          : Number.isNaN(Number(r.jumlah))
                            ? String(r.jumlah)
                            : Number(r.jumlah).toLocaleString('id-ID')}
                      </td>
                      <td>
                        {r.isValid ? (
                          <span className="text-valid-hint">Data valid, siap diimpor</span>
                        ) : (
                          <ul className="row-errors-list">
                            {r.errors.map((err, i) => (
                              <li key={i}>{err}</li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Commit Result Success Card */}
      {commitResult && (
        <div className="admin-panel-card success-result-card">
          <div className="success-icon-wrap">
            <CheckCircle2 size={54} color="#FFFFFF" />
          </div>
          <h3 className="success-title">Import Data Selesai Dilakukan!</h3>
          <p className="success-desc">{commitResult.message}</p>

          <div className="success-metrics-grid">
            <div className="s-metric">
              <span className="s-val text-green">{commitResult.totalImported}</span>
              <span className="s-lbl">Baris Berhasil Disimpan</span>
            </div>
            <div className="s-metric">
              <span className="s-val text-amber">{commitResult.skippedErrors}</span>
              <span className="s-lbl">Baris Bermasalah Dilewati</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '24px' }}>
            <button type="button" onClick={handleReset} className="btn-admin-primary">
              Import File CSV Lainnya
            </button>
          </div>
        </div>
      )}

      {/* Tracking Table: Riwayat Import File CSV (Tersimpan di MySQL) */}
      <section className="admin-exec-card admin-import-history-card">
        <div className="admin-exec-card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <History size={17} color="#064e3b" />
            <h3 className="admin-exec-card-title" style={{ margin: 0 }}>
              Riwayat Import File CSV
            </h3>
          </div>

          <div className="admin-import-history-filters" role="group" aria-label="Filter riwayat import">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'penduduk', label: 'Data Penduduk' },
              { id: 'rumah_ibadah', label: 'Rumah Ibadah' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setHistoryFilter(opt.id)}
                className={`admin-import-filter-pill${historyFilter === opt.id ? ' is-active' : ''}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="admin-exec-card-body" style={{ padding: 0 }}>
          <div className="table-responsive">
            <table className="admin-data-table admin-import-history-table">
              <thead>
                <tr>
                  <th style={{ width: '72px' }}>ID</th>
                  <th>Nama File</th>
                  <th style={{ width: '190px' }}>Target Data</th>
                  <th style={{ width: '160px' }}>Admin</th>
                  <th style={{ width: '210px' }}>Hasil Import</th>
                  <th style={{ width: '170px' }}>Waktu</th>
                  <th style={{ width: '120px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {historyLoading && filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="td-empty" style={{ padding: '28px 16px' }}>
                      <p style={{ margin: 0 }}>Memuat riwayat import file CSV...</p>
                    </td>
                  </tr>
                ) : filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="td-empty" style={{ padding: '28px 16px' }}>
                      <p style={{ margin: 0 }}>
                        {historyFilter === 'all'
                          ? 'Belum ada riwayat import file CSV. Unggah file untuk mulai mencatat tracking.'
                          : 'Belum ada riwayat import file CSV untuk kategori ini.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((item) => {
                    const isNew = Number(highlightedHistoryId) === Number(item.id);
                    const isPenduduk = item.targetType === 'penduduk';
                    return (
                      <tr
                        key={item.id}
                        className={`admin-penduduk-recent-row${isNew ? ' is-highlighted' : ''}`}
                      >
                        <td><span className="id-badge">#{item.id}</span></td>
                        <td>
                          <div className="admin-import-file-cell">
                            <FileSpreadsheet size={16} color="#065f46" style={{ flexShrink: 0 }} />
                            <div>
                              <div className="admin-import-filename">{item.fileName}</div>
                              {Array.isArray(item.tahunList) && item.tahunList.length > 0 && (
                                <span className="admin-penduduk-recent-sub">
                                  Tahun data: {item.tahunList.join(', ')}
                                </span>
                              )}
                            </div>
                            {isNew && (
                              <span className="admin-recent-badge is-new">Baru Diimpor</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className={`admin-import-target-badge ${isPenduduk ? 'is-penduduk' : 'is-rumah'}`}>
                            {isPenduduk ? 'Data Penduduk' : 'Rumah Ibadah'}
                          </span>
                        </td>
                        <td>
                          <div className="font-semibold">{item.adminName}</div>
                          <span className="admin-penduduk-recent-sub">@{item.username}</span>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: '#065f46' }}>
                            +{Number(item.totalImported || 0).toLocaleString('id-ID')} baris tersimpan
                          </div>
                          {item.skippedErrors > 0 && (
                            <span className="admin-penduduk-recent-sub">
                              {item.skippedErrors} baris dilewati
                            </span>
                          )}
                        </td>
                        <td style={{ fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                          {formatImportDateTime(item.createdAt)}
                        </td>
                        <td>
                          <span className="admin-recent-badge is-merge">Berhasil</span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
