// src/pages/admin/AdminUsersView.jsx
import { useState, useEffect } from 'react';
import { adminService } from '../../services/adminService';
import {
  UserPlus, ShieldAlert, KeyRound, Unlock, Trash2,
  X, AlertCircle, CheckCircle2, ShieldCheck, Users
} from 'lucide-react';
import AdminCrudToast from '../../components/AdminCrudToast';

export default function AdminUsersView({ currentUser }) {
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [resetUser, setResetUser] = useState(null);
  const [deleteUser, setDeleteUser] = useState(null);

  // Add form fields
  const [formUsername, setFormUsername] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formNama, setFormNama] = useState('');
  const [formRole, setFormRole] = useState('admin');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset password field
  const [newPassword, setNewPassword] = useState('');

  const showNotice = (type, message) => {
    setNotice({ type, message });
    setTimeout(() => setNotice(null), 4000);
  };

  const loadUsers = async () => {
    setIsLoading(true);
    try {
      const res = await adminService.getUsers();
      if (res.success) {
        setUsers(res.data);
      }
    } catch (err) {
      showNotice('danger', err.message || 'Gagal memuat daftar pengguna.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadUsers();
    })();
    return () => { active = false; };
  }, []);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!formUsername || !formPassword || !formNama) {
      setFormError('Semua kolom wajib diisi.');
      return;
    }
    if (formPassword.length < 8 || !/[A-Za-z]/.test(formPassword) || !/[0-9]/.test(formPassword)) {
      setFormError('Kata sandi minimal 8 karakter dan wajib mengandung huruf serta angka.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await adminService.createUser({
        username: formUsername,
        password: formPassword,
        nama_lengkap: formNama,
        role: formRole
      });
      if (res.success) {
        showNotice('success', `Pengguna "${formUsername}" berhasil ditambahkan.`);
        setIsAddOpen(false);
        setFormUsername('');
        setFormPassword('');
        setFormNama('');
        loadUsers();
      }
    } catch (err) {
      setFormError(err.message || 'Gagal menambahkan pengguna.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const [resetError, setResetError] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setResetError('');
    if (!newPassword || newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setResetError('Kata sandi baru minimal 8 karakter (kombinasi huruf dan angka).');
      return;
    }

    setIsResetting(true);
    try {
      const res = await adminService.resetUserPassword(resetUser.id, newPassword);
      if (res.success) {
        showNotice('success', res.message || 'Kata sandi berhasil direset.');
        setResetUser(null);
        setNewPassword('');
        setResetError('');
      }
    } catch (err) {
      setResetError(err.message || 'Gagal mereset kata sandi.');
    } finally {
      setIsResetting(false);
    }
  };

  const handleUnlock = async (user) => {
    try {
      const res = await adminService.unlockUser(user.id);
      if (res.success) {
        showNotice('success', `Kunci akun "${user.username}" berhasil dibuka.`);
        loadUsers();
      }
    } catch (err) {
      showNotice('danger', err.message || 'Gagal membuka kunci akun.');
    }
  };

  const handleDelete = async () => {
    if (!deleteUser) return;
    try {
      const res = await adminService.deleteUser(deleteUser.id);
      if (res.success) {
        showNotice('success', `Pengguna "${deleteUser.username}" berhasil dihapus.`);
        setDeleteUser(null);
        loadUsers();
      }
    } catch (err) {
      showNotice('danger', err.message || 'Gagal menghapus pengguna.');
    }
  };

  const isAccountLocked = (user) => {
    return user.locked_until && new Date(user.locked_until) > new Date();
  };

  const lockedCount = users.filter((u) => isAccountLocked(u)).length;
  const activeCount = Math.max(0, users.length - lockedCount);

  return (
    <div className="admin-view-content admin-users-page">
      {/* Header */}
      <div className="admin-header-row admin-users-header">
        <div>
          <h2 className="admin-page-heading">Kelola Pengguna (Admin)</h2>
          <p className="admin-page-subheading">
            Daftar akun administrator dengan kontrol akses CRUD, reset sandi, dan status penguncian akun
          </p>
          {!isLoading && users.length > 0 && (
            <div className="admin-users-stat-pills">
              <span className="admin-users-stat-pill">
                <Users size={13} />
                <strong>{users.length}</strong> Total Akun
              </span>
              <span className="admin-users-stat-pill is-active">
                <span className="admin-users-live-dot" />
                <strong>{activeCount}</strong> Aktif
              </span>
              {lockedCount > 0 && (
                <span className="admin-users-stat-pill is-locked">
                  <ShieldAlert size={13} />
                  <strong>{lockedCount}</strong> Terkunci
                </span>
              )}
            </div>
          )}
        </div>
        <button
          onClick={() => {
            setFormUsername('');
            setFormPassword('');
            setFormNama('');
            setFormRole('admin');
            setFormError('');
            setIsAddOpen(true);
          }}
          className="btn-admin-primary btn-icon-text admin-users-add-btn"
        >
          <UserPlus size={16} /> Tambah Admin Baru
        </button>
      </div>

      <AdminCrudToast notice={notice} onClose={() => setNotice(null)} />
      {notice && (
        <div className={`admin-alert alert-${notice.type} admin-users-notice`}>
          {notice.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{notice.message}</span>
        </div>
      )}

      {/* Table Card */}
      <div className="admin-table-card admin-users-table-card">
        <div className="table-responsive">
          <table className="admin-data-table admin-users-table">
            <thead>
              <tr>
                <th style={{ width: '60px' }}>ID</th>
                <th>Username</th>
                <th>Nama Lengkap</th>
                <th>Peran</th>
                <th>Status Akun</th>
                <th>Terdaftar</th>
                <th style={{ width: '140px', textAlign: 'center' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="7" className="td-empty">
                    <div className="spinner-green" />
                    <p>Memuat pengguna...</p>
                  </td>
                </tr>
              ) : users.map((u, idx) => {
                const locked = isAccountLocked(u);
                const isCurrent = currentUser?.id === u.id;
                const isPimpinanRole = String(u.role || '').toLowerCase() === 'pimpinan';

                return (
                  <tr
                    key={u.id}
                    style={{ '--admin-row-idx': idx }}
                    className={`admin-users-row ${isCurrent ? 'is-self' : ''} ${locked ? 'is-locked' : ''}`}
                  >
                    <td><span className="id-badge">#{u.id}</span></td>
                    <td>
                      <strong>{u.username}</strong> {isCurrent && <span className="badge-you">(Anda)</span>}
                    </td>
                    <td>{u.nama_lengkap}</td>
                    <td>
                      <span className={`badge-role-admin ${isPimpinanRole ? 'is-pimpinan' : ''}`}>
                        <ShieldCheck size={13} /> {u.role}
                      </span>
                    </td>
                    <td>
                      {locked ? (
                        <span className="badge-status-locked admin-user-status-badge">
                          <ShieldAlert size={13} /> Terkunci (5x Gagal)
                        </span>
                      ) : (
                        <span className="badge-status-normal admin-user-status-badge">Aktif</span>
                      )}
                    </td>
                    <td>
                      <span className="text-date-small">
                        {new Date(u.created_at).toLocaleDateString('id-ID')}
                      </span>
                    </td>
                    <td>
                      <div className="actions-cell">
                        {locked && (
                          <button
                            onClick={() => handleUnlock(u)}
                            className="btn-action-icon unlock"
                            title="Buka Kunci Akun (Unlock)"
                          >
                            <Unlock size={15} />
                          </button>
                        )}
                        <button
                          onClick={() => { setResetUser(u); setNewPassword(''); }}
                          className="btn-action-icon reset"
                          title="Reset Kata Sandi"
                        >
                          <KeyRound size={15} />
                        </button>
                        {!isCurrent && (
                          <button
                            onClick={() => setDeleteUser(u)}
                            className="btn-action-icon delete"
                            title="Hapus Akun"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add User */}
      {isAddOpen && (
        <div className="admin-modal-overlay admin-users-modal-overlay" onClick={() => setIsAddOpen(false)}>
          <div className="admin-modal-container admin-users-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3>Tambah Pengguna Administrator</h3>
              <button type="button" className="modal-close-btn" onClick={() => setIsAddOpen(false)}>
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div className="admin-alert alert-danger" style={{ margin: '16px 20px 0' }}>
                <AlertCircle size={18} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleAddSubmit} className="admin-modal-form">
              <div className="form-group-admin">
                <label>Username</label>
                <input
                  type="text"
                  placeholder="Contoh: operator1"
                  value={formUsername}
                  onChange={(e) => setFormUsername(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="form-group-admin">
                <label>Nama Lengkap</label>
                <input
                  type="text"
                  placeholder="Nama Lengkap Pegawai/Admin"
                  value={formNama}
                  onChange={(e) => setFormNama(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="form-group-admin">
                <label>Kata Sandi Awal</label>
                <input
                  type="password"
                  placeholder="Minimal 8 karakter (huruf & angka)"
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="form-group-admin">
                <label>Peran (Role)</label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value)}
                  disabled={isSubmitting}
                >
                  <option value="admin">Administrator (Akses Penuh CRUD)</option>
                  <option value="pimpinan">Pimpinan (Dashboard Eksekutif)</option>
                </select>
                <span className="field-hint">
                  Pilih Administrator untuk kelola data CRUD atau Pimpinan untuk tampilan analitik eksekutif.
                </span>
              </div>

              <div className="admin-modal-footer">
                <button
                  type="button"
                  className="btn-admin-secondary"
                  onClick={() => setIsAddOpen(false)}
                  disabled={isSubmitting}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-admin-primary"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Membuat...' : 'Buat Pengguna'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reset Password */}
      {resetUser && (
        <div
          className="admin-modal-overlay admin-users-modal-overlay"
          onClick={() => {
            setResetUser(null);
            setResetError('');
            setNewPassword('');
          }}
        >
          <div className="admin-modal-container modal-sm admin-users-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3>Reset Kata Sandi: {resetUser.username}</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => {
                  setResetUser(null);
                  setResetError('');
                  setNewPassword('');
                }}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="admin-modal-form">
              {resetError && (
                <div className="admin-alert alert-danger" style={{ marginBottom: '12px' }}>
                  <AlertCircle size={16} />
                  <span>{resetError}</span>
                </div>
              )}
              <div className="form-group-admin">
                <label>Kata Sandi Baru</label>
                <input
                  type="password"
                  placeholder="Minimal 8 karakter (huruf & angka)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={isResetting}
                  required
                />
              </div>
              <div className="admin-modal-footer">
                <button
                  type="button"
                  className="btn-admin-secondary"
                  disabled={isResetting}
                  onClick={() => {
                    setResetUser(null);
                    setResetError('');
                    setNewPassword('');
                  }}
                >
                  Batal
                </button>
                <button type="submit" className="btn-admin-primary" disabled={isResetting}>
                  {isResetting ? 'Memperbarui...' : 'Perbarui Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Delete Confirmation */}
      {deleteUser && (
        <div className="admin-modal-overlay admin-users-modal-overlay" onClick={() => setDeleteUser(null)}>
          <div className="admin-modal-container modal-sm admin-users-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header header-danger">
              <div className="modal-title-flex">
                <AlertCircle size={20} color="#dc2626" />
                <h3>Hapus Pengguna</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setDeleteUser(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body-padding">
              <p>Apakah Anda yakin ingin menghapus akun <strong>{deleteUser.username}</strong> ({deleteUser.nama_lengkap})?</p>
            </div>
            <div className="admin-modal-footer">
              <button type="button" className="btn-admin-secondary" onClick={() => setDeleteUser(null)}>Batal</button>
              <button type="button" className="btn-admin-danger" onClick={handleDelete}>Hapus Akun</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
