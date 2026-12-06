// src/pages/admin/AdminImportCsvView.jsx
import { useState, useRef } from 'react';
import { adminService } from '../../services/adminService';
import { downloadCsvContent } from '../../services/dataService';
import AdminCrudToast from '../../components/AdminCrudToast';
import { 
  UploadCloud, FileSpreadsheet, CheckCircle2,
  XCircle, Download, ArrowRight, Info, Check, AlertCircle
} from 'lucide-react';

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

  const fileInputRef = useRef(null);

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
      setErrorMsg('Format file harus berupa CSV (.csv)');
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
      const res = await adminService.commitCsv(targetType, previewResult.rows, rollbackOnError);
      if (res.success) {
        setCommitResult(res);
        showNotice(
          'success',
          `Berhasil menambahkan ${res.totalImported} baris data ke database.`,
          'Berhasil Menambahkan'
        );
      }
    } catch (err) {
      setErrorMsg(err.message || 'Terjadi kesalahan saat menyimpan data import.');
    } finally {
      setIsCommitting(false);
    }
  };

  // Download Sample Template
  const handleDownloadSample = () => {
    const { csvContent, fileName } = targetType === 'penduduk'
      ? {
          csvContent: 'tahun,kode_wilayah,provinsi,agama,jumlah\n',
          fileName: 'template_import_penduduk.csv'
        }
      : {
          csvContent: 'tahun,kode_wilayah,provinsi,agama,jenis,jumlah\n',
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
        <button onClick={handleDownloadSample} className="btn-admin-secondary btn-icon-text">
          <Download size={15} /> Unduh Format Template CSV
        </button>
      </div>

      {/* Target Selector Tabs */}
      <div className="admin-tabs-nav">
        <button
          className={`tab-btn ${targetType === 'penduduk' ? 'active' : ''}`}
          onClick={() => handleTargetChange('penduduk')}
          disabled={isUploading || isCommitting}
        >
          Data Penduduk Menurut Agama
        </button>
        <button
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
              <strong>Aturan Format CSV:</strong>
            </div>
            <ul className="guide-list">
              <li>
                <strong>Kolom Wajib Penduduk:</strong> <code>tahun</code>, <code>kode_wilayah</code> (atau <code>provinsi</code>), <code>agama</code>, <code>jumlah</code>.
              </li>
              <li>
                <strong>Kolom Wajib Rumah Ibadah:</strong> <code>tahun</code>, <code>kode_wilayah</code>, <code>provinsi</code>, <code>agama</code>, <code>jenis</code>, <code>jumlah</code>.
              </li>
              <li>
                <strong>Pemeriksaan Otomatis:</strong> Setiap baris diverifikasi terhadap master provinsi dan master agama, nilai jumlah numerik, dan duplikasi data.
              </li>
              <li>
                <strong>Toleransi Kesalahan:</strong> Sesuai PRD, baris yang salah akan ditandai dengan rincian kesalahan per baris dan tidak disimpan ke database, sedangkan baris yang valid dapat disimpan.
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
            <button onClick={handleReset} className="btn-admin-primary">
              Import File CSV Lainnya
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
