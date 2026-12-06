import { CheckCircle2, AlertCircle, X } from 'lucide-react';

function resolveToastTitle(notice) {
  if (notice?.title) return notice.title;
  if (notice?.type === 'danger' || notice?.type === 'error') {
    return 'Proses Gagal';
  }
  const msg = String(notice?.message || '').toLowerCase();
  if (msg.includes('menambahkan') || msg.includes('ditambahkan') || msg.includes('dibuat') || msg.includes('import')) {
    return 'Berhasil Menambahkan';
  }
  if (msg.includes('memperbarui') || msg.includes('diperbarui') || msg.includes('disimpan') || msg.includes('direset') || msg.includes('dibuka')) {
    return 'Berhasil Memperbarui';
  }
  if (msg.includes('menghapus') || msg.includes('dihapus')) {
    return 'Berhasil Menghapus';
  }
  return 'Berhasil';
}

export default function AdminCrudToast({ notice, onClose }) {
  if (!notice) return null;

  const isError = notice.type === 'danger' || notice.type === 'error';
  const title = resolveToastTitle(notice);

  return (
    <div
      className={`admin-crud-toast ${isError ? 'is-error' : 'is-success'}`}
      role="status"
      aria-live="polite"
    >
      <div className="admin-crud-toast-icon" aria-hidden="true">
        {isError ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
      </div>
      <div className="admin-crud-toast-body">
        <div className="admin-crud-toast-title">{title}</div>
        <div className="admin-crud-toast-msg">{notice.message}</div>
      </div>
      {onClose && (
        <button
          type="button"
          className="admin-crud-toast-close"
          onClick={onClose}
          aria-label="Tutup notifikasi"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}
