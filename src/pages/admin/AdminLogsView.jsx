// src/pages/admin/AdminLogsView.jsx
import { useState, useEffect, useCallback, useRef } from 'react';
import { adminService } from '../../services/adminService';
import { subscribeDataUpdate } from '../../services/dataService';
import { 
  Activity, Search, ChevronLeft, ChevronRight, Eye, 
  X, RotateCcw
} from 'lucide-react';

function formatLogJson(value) {
  if (typeof value !== 'string') {
    return JSON.stringify(value, null, 2);
  }
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

export default function AdminLogsView({ defaultLimit = 20 }) {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(() => Number(defaultLimit) || 20);
  const [prevDefaultLimit, setPrevDefaultLimit] = useState(defaultLimit);
  if (defaultLimit !== prevDefaultLimit) {
    setPrevDefaultLimit(defaultLimit);
    if (Number(defaultLimit) >= 5) {
      setLimit(Number(defaultLimit));
    }
  }
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedAction, setSelectedAction] = useState('');
  const [selectedEntity, setSelectedEntity] = useState('');

  // Detail Modal
  const [detailLog, setDetailLog] = useState(null);
  const [loadError, setLoadError] = useState('');

  const loadLogs = useCallback(async (targetPage = page, searchOverride = appliedSearch) => {
    setIsLoading(true);
    setLoadError('');
    try {
      const res = await adminService.getLogs({
        page: targetPage,
        limit,
        search: String(searchOverride ?? '').trim(),
        action: selectedAction,
        entity: selectedEntity
      });

      if (res.success) {
        setLogs(res.data);
        setTotal(res.total);
        setPage(res.page);
        setTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      console.error('Failed to load logs:', err);
      setLoadError(err.message || 'Gagal memuat riwayat log aktivitas.');
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, appliedSearch, selectedAction, selectedEntity]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadLogs(1);
    })();
    return () => {
      active = false;
    };
  }, [selectedAction, selectedEntity, appliedSearch, limit, loadLogs]);

  const loadLogsRef = useRef(loadLogs);
  const pageRef = useRef(page);

  useEffect(() => {
    loadLogsRef.current = loadLogs;
    pageRef.current = page;
  });

  useEffect(() => {
    const unsubscribe = subscribeDataUpdate(() => {
      loadLogsRef.current(pageRef.current);
    });
    return () => unsubscribe();
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = search.trim();
    if (trimmed === appliedSearch) {
      loadLogs(1, trimmed);
    } else {
      setAppliedSearch(trimmed);
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setAppliedSearch('');
    setSelectedAction('');
    setSelectedEntity('');
  };

  const formatDateTime = (isoString) => {
    if (!isoString) return '-';
    const date = new Date(isoString);
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const getActionBadgeClass = (action) => {
    switch (action) {
      case 'CREATE': return 'badge-create';
      case 'UPDATE':
      case 'UPDATE_STATUS': return 'badge-update';
      case 'DELETE': return 'badge-delete';
      case 'LOGIN': return 'badge-login';
      case 'LOGOUT': return 'badge-neutral';
      case 'LOGIN_FAILED':
      case 'LOGIN_LOCKED':
      case 'RESET_PASSWORD_FAILED':
      case 'RECOVERY_LOCKED':
      case 'ACCOUNT_LOCKED': return 'badge-danger';
      case 'IMPORT_CSV': return 'badge-import';
      case 'CHANGE_PASSWORD':
      case 'RESET_PASSWORD':
      case 'UPDATE_RECOVERY_PIN': return 'badge-purple';
      default: return 'badge-neutral';
    }
  };

  return (
    <div className="admin-view-content">
      {/* Header */}
      <div className="admin-header-row">
        <div>
          <h2 className="admin-page-heading">Log Audit Aktivitas</h2>
          <p className="admin-page-subheading">
            Rekam jejak setiap aksi login, penambahan, perubahan, dan penghapusan data beserta nilai sebelum dan sesudah
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      {loadError && (
        <div className="admin-alert alert-danger" style={{ marginBottom: '16px' }}>
          <span>{loadError}</span>
        </div>
      )}
      <div className="admin-filter-bar">
        <form onSubmit={handleSearchSubmit} className="search-box-admin">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Cari user, deskripsi, atau IP..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="submit" className="btn-search-admin">Cari</button>
        </form>

        <div className="filter-selects-row">
          <select
            value={selectedAction}
            onChange={(e) => setSelectedAction(e.target.value)}
            className="select-admin"
          >
            <option value="">Semua Aksi</option>
            <option value="LOGIN">LOGIN</option>
            <option value="LOGIN_FAILED">LOGIN_FAILED</option>
            <option value="LOGIN_LOCKED">LOGIN_LOCKED</option>
            <option value="ACCOUNT_LOCKED">ACCOUNT_LOCKED</option>
            <option value="LOGOUT">LOGOUT</option>
            <option value="CREATE">CREATE (Tambah)</option>
            <option value="UPDATE">UPDATE (Ubah)</option>
            <option value="UPDATE_STATUS">UPDATE_STATUS (Status Masukan)</option>
            <option value="DELETE">DELETE (Hapus)</option>
            <option value="IMPORT_CSV">IMPORT_CSV</option>
            <option value="CHANGE_PASSWORD">CHANGE_PASSWORD</option>
            <option value="RESET_PASSWORD">RESET_PASSWORD</option>
            <option value="RESET_PASSWORD_FAILED">RESET_PASSWORD_FAILED</option>
            <option value="UPDATE_RECOVERY_PIN">UPDATE_RECOVERY_PIN</option>
            <option value="RECOVERY_LOCKED">RECOVERY_LOCKED</option>
          </select>

          <select
            value={selectedEntity}
            onChange={(e) => setSelectedEntity(e.target.value)}
            className="select-admin"
          >
            <option value="">Semua Entitas</option>
            <option value="auth">auth</option>
            <option value="penduduk">penduduk</option>
            <option value="rumah_ibadah">rumah_ibadah</option>
            <option value="provinsi">provinsi</option>
            <option value="master_agama">master_agama</option>
            <option value="master_jenis">master_jenis</option>
            <option value="master_periode">master_periode</option>
            <option value="master_sumber">master_sumber</option>
            <option value="kritik_saran">kritik_saran</option>
            <option value="users">users</option>
          </select>

          {(search || appliedSearch || selectedAction || selectedEntity) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="btn-admin-secondary btn-icon-text"
            >
              <RotateCcw size={14} /> Reset
            </button>
          )}
        </div>
      </div>

      {/* Table Card */}
      <div className="admin-table-card">
        <div className="table-responsive">
          <table className="admin-data-table">
            <thead>
              <tr>
                <th style={{ width: '68px', textAlign: 'center' }}>ID</th>
                <th style={{ width: '165px' }}>Waktu Audit</th>
                <th style={{ width: '115px' }}>Pengguna</th>
                <th style={{ width: '130px', textAlign: 'center' }}>Aksi</th>
                <th style={{ width: '125px' }}>Entitas</th>
                <th style={{ minWidth: '240px' }}>Deskripsi Aktivitas</th>
                <th style={{ width: '120px', textAlign: 'center' }}>IP Address</th>
                <th style={{ width: '100px', textAlign: 'center' }}>Perubahan</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="8" className="td-empty">
                    <div className="spinner-green" />
                    <p>Memuat log aktivitas...</p>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan="8" className="td-empty">
                    <p>Tidak ada log aktivitas yang cocok dengan filter.</p>
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const hasDiff = log.nilai_sebelum || log.nilai_sesudah;

                  return (
                    <tr key={log.id}>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <span className="id-badge">#{log.id}</span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className="text-date-small">
                          {formatDateTime(log.created_at)}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}><strong>{log.username}</strong></td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <span className={`badge-action ${getActionBadgeClass(log.action)}`}>
                          {log.action}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}><code>{log.entity}</code></td>
                      <td>{log.deskripsi}</td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <span className="ip-badge">{log.ip_address || '-'}</span>
                      </td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        {hasDiff ? (
                          <button
                            onClick={() => setDetailLog(log)}
                            className="btn-view-diff"
                            title="Lihat Nilai Sebelum & Sesudah"
                          >
                            <Eye size={14} /> Nilai
                          </button>
                        ) : (
                          <span className="text-muted-dash">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer & Pagination */}
        <div className="admin-table-footer">
          <div className="footer-info">
            Menampilkan <strong>{logs.length}</strong> dari <strong>{total.toLocaleString('id-ID')}</strong> entri log aktivitas
          </div>

          <div className="pagination-controls">
            <div className="limit-selector">
              <span>Baris per halaman:</span>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="select-limit"
              >
                <option value="5">5</option>
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </select>
            </div>

            <div className="page-buttons">
              <button
                disabled={page <= 1 || isLoading}
                onClick={() => loadLogs(page - 1)}
                className="btn-page"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="page-indicator">
                Halaman <strong>{page}</strong> dari <strong>{totalPages || 1}</strong>
              </span>
              <button
                disabled={page >= totalPages || isLoading}
                onClick={() => loadLogs(page + 1)}
                className="btn-page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Detail Diff Modal */}
      {detailLog && (
        <div className="admin-modal-overlay" onClick={() => setDetailLog(null)}>
          <div className="admin-modal-container modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <div className="modal-title-flex">
                <Activity size={20} color="#064E3B" />
                <h3>Detail Audit Log #{detailLog.id}</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setDetailLog(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="modal-body-padding">
              <div className="log-meta-info-grid">
                <div><strong>Aksi:</strong> <span className={`badge-action ${getActionBadgeClass(detailLog.action)}`}>{detailLog.action}</span></div>
                <div><strong>Entitas:</strong> <code>{detailLog.entity}</code></div>
                <div><strong>Pengguna:</strong> {detailLog.username}</div>
                <div><strong>Waktu:</strong> {formatDateTime(detailLog.created_at)}</div>
                <div style={{ gridColumn: 'span 2' }}><strong>Deskripsi:</strong> {detailLog.deskripsi}</div>
                <div><strong>IP Address:</strong> {detailLog.ip_address || '-'}</div>
              </div>

              {/* Side-by-side JSON comparison */}
              <div className="diff-columns-grid">
                <div className="diff-col before">
                  <h4 className="diff-col-title title-before">Nilai Sebelum (Previous)</h4>
                  <pre className="diff-pre">
                    {detailLog.nilai_sebelum
                      ? formatLogJson(detailLog.nilai_sebelum)
                      : '— (Tidak ada nilai sebelum / data baru)'}
                  </pre>
                </div>

                <div className="diff-col after">
                  <h4 className="diff-col-title title-after">Nilai Sesudah (New / Result)</h4>
                  <pre className="diff-pre">
                    {detailLog.nilai_sesudah
                      ? formatLogJson(detailLog.nilai_sesudah)
                      : '— (Data dihapus / tidak ada nilai sesudah)'}
                  </pre>
                </div>
              </div>
            </div>

            <div className="admin-modal-footer">
              <button type="button" className="btn-admin-secondary" onClick={() => setDetailLog(null)}>
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
