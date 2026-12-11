
// src/pages/admin/AdminKritikSaranView.jsx
import { useState, useEffect, useCallback } from 'react';
import {
  MessageSquare, ThumbsDown, Lightbulb, Clock, Search,
  Download, Eye, Reply, Trash2, ChevronLeft, ChevronRight,
  X, Star, CheckCircle2, AlertCircle, Loader2, RefreshCw,
  User, Mail, Calendar, FileText, History, Edit3, Plus
} from 'lucide-react';
import adminService from '../../services/adminService';
import { subscribeDataUpdate } from '../../services/dataService';
import AdminCrudToast from '../../components/AdminCrudToast';
import { AdminAnimatedNumber } from './AdminDashboardView';

function KritikSaranStatCard({
  icon,
  label,
  value,
  color,
  border,
  loading,
  isActive = false,
  onClick,
  idx = 0
}) {
  const [hoverTick, setHoverTick] = useState(0);

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHoverTick((t) => t + 1)}
      className={`admin-ks-stat-card${isActive ? ' is-active' : ''}`}
      style={{
        '--ks-accent': color,
        '--ks-card-idx': idx,
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        padding: '20px 24px',
        background: 'var(--adm-surface, #FFFFFF)',
        border: `1px solid ${isActive ? color : (border || 'var(--adm-border, #E2E8F0)')}`,
        borderLeft: `4px solid ${color}`,
        borderRadius: '12px',
        minWidth: '200px',
        textAlign: 'left',
        cursor: onClick ? 'pointer' : 'default',
        fontFamily: 'inherit'
      }}
      title={onClick ? `Klik untuk memfilter: ${label}` : undefined}
    >
      <div
        className="admin-ks-stat-icon"
        style={{
          width: '48px',
          height: '48px',
          borderRadius: '12px',
          flexShrink: 0,
          background: color + '18',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        {icon}
      </div>
      <div>
        <div
          className="admin-ks-stat-val"
          style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--adm-text, #0F172A)', lineHeight: 1 }}
        >
          <AdminAnimatedNumber
            value={value ?? 0}
            isReady={!loading}
            fallback="—"
            replayKey={hoverTick}
          />
        </div>
        <div style={{ fontSize: '0.82rem', color: 'var(--adm-muted, #64748B)', marginTop: '4px' }}>{label}</div>
      </div>
    </button>
  );
}

const KATEGORI_OPTIONS = [
  'Kualitas & Kelengkapan Data',
  'Kualitas dan Kelengkapan Data',
  'Tampilan & Fitur Dashboard',
  'Tampilan dan Antarmuka',
  'Visualisasi Peta & Diagram',
  'Fitur & Pengembangan',
  'Fitur dan Pengembangan',
  'Fitur Prediksi',
  'Kendala Teknis / Bug',
  'Data Rumah Ibadah',
  'Data Kependudukan',
  'Performa Sistem',
  'Pelayanan Sistem',
  'Saran Lainnya',
  'Umum',
  'Lainnya'
];

const FORM_KATEGORI_LIST = [
  'Kualitas & Kelengkapan Data',
  'Tampilan & Fitur Dashboard',
  'Visualisasi Peta & Diagram',
  'Fitur & Pengembangan',
  'Fitur Prediksi',
  'Data Rumah Ibadah',
  'Data Kependudukan',
  'Performa Sistem',
  'Kendala Teknis / Bug',
  'Saran Lainnya',
  'Lainnya'
];

/* ─────────────────────────── helpers ─────────────────────────── */

function formatTanggal(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric'
  }) + ' ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function StarDisplay({ rating, size = 16 }) {
  const num = Number(rating) || 0;
  return (
    <div className="admin-ks-stars" style={{ display: 'inline-flex', gap: '2px', alignItems: 'center', verticalAlign: 'middle' }}>
      {[1, 2, 3, 4, 5].map((s, idx) => (
        <Star
          key={s}
          size={size}
          className={s <= num ? 'admin-ks-star is-filled' : 'admin-ks-star'}
          style={{ '--star-idx': idx }}
          fill={s <= num ? '#F59E0B' : 'transparent'}
          stroke={s <= num ? '#F59E0B' : '#CBD5E1'}
          strokeWidth={1.8}
        />
      ))}
    </div>
  );
}

function StatusBadge({ status }) {
  const map = {
    'Baru': { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE', label: 'Belum Ditindaklanjuti' },
    'Belum Ditindaklanjuti': { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE', label: 'Belum Ditindaklanjuti' },
    'Diproses': { bg: '#FFF7ED', color: '#C2410C', border: '#FED7AA', label: 'Diproses' },
    'Selesai': { bg: '#064E3B', color: '#FFFFFF', border: '#064E3B', label: 'Selesai' },
  };
  const s = map[status] || map['Baru'];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '3px 10px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`, whiteSpace: 'nowrap'
    }}>
      {s.label}
    </span>
  );
}

function JenisBadge({ jenis }) {
  const isKritik = jenis === 'Kritik';
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '3px 10px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700,
      background: isKritik ? '#FEF2F2' : '#FFFFFF',
      color: isKritik ? '#DC2626' : '#064E3B',
      border: `1px solid ${isKritik ? '#FECACA' : '#064E3B'}`
    }}>
      {jenis || 'Saran'}
    </span>
  );
}

function KategoriBadge({ kategori }) {
  const colorMap = {
    'Pelayanan Sistem': { bg: '#EFF6FF', color: '#1E40AF' },
    'Performa Sistem': { bg: '#EFF6FF', color: '#1E40AF' },
    'Data & Informasi': { bg: '#F0FDF4', color: '#14532D' },
    'Kualitas & Kelengkapan Data': { bg: '#F0FDF4', color: '#14532D' },
    'Kualitas dan Kelengkapan Data': { bg: '#F0FDF4', color: '#14532D' },
    'Data Rumah Ibadah': { bg: '#F0FDFA', color: '#0F766E' },
    'Data Kependudukan': { bg: '#FFF7ED', color: '#9A3412' },
    'Fitur & Pengembangan': { bg: '#FAF5FF', color: '#6B21A8' },
    'Fitur dan Pengembangan': { bg: '#FAF5FF', color: '#6B21A8' },
    'Fitur Prediksi': { bg: '#FAF5FF', color: '#6B21A8' },
    'Visualisasi Peta & Diagram': { bg: '#ECFEFF', color: '#155E75' },
    'Tampilan & Fitur Dashboard': { bg: '#FFF1F2', color: '#9F1239' },
    'Tampilan dan Antarmuka': { bg: '#FFF1F2', color: '#9F1239' },
    'Kendala Teknis / Bug': { bg: '#FEF2F2', color: '#B91C1C' },
    'Umum': { bg: '#F8FAFC', color: '#475569' },
    'Saran Lainnya': { bg: '#F8FAFC', color: '#475569' },
    'Lainnya': { bg: '#F8FAFC', color: '#475569' },
  };
  const c = colorMap[kategori] || { bg: '#F8FAFC', color: '#475569' };
  return (
    <span
      style={{
        display: 'inline-flex', alignItems: 'center',
        padding: '3px 10px', borderRadius: '6px', fontSize: '0.74rem', fontWeight: 600,
        background: c.bg, color: c.color, whiteSpace: 'nowrap',
        maxWidth: '175px', overflow: 'hidden', textOverflow: 'ellipsis'
      }}
      title={kategori}
    >
      {kategori || 'Umum'}
    </span>
  );
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmailAddress(email) {
  const cleaned = String(email || '').trim();
  return Boolean(cleaned && cleaned.toLowerCase() !== 'null' && EMAIL_PATTERN.test(cleaned));
}

function resolveAutoStatusOnReply(nextReply, currentStatus, initialStatus, statusTouched) {
  if (statusTouched) return currentStatus;
  if (String(nextReply || '').trim().length > 0 && currentStatus === 'Baru') {
    return 'Diproses';
  }
  if (String(nextReply || '').trim().length === 0 && initialStatus === 'Baru' && currentStatus === 'Diproses') {
    return 'Baru';
  }
  return currentStatus;
}

function buildEmailSaveFeedback(emailResult, recipientEmail, baseSavedMessage) {
  if (emailResult?.sent) {
    return {
      text: `${baseSavedMessage} Balasan terkirim ke email ${emailResult.toEmail || recipientEmail} dan status otomatis menjadi Selesai.`,
      modalType: 'success',
      toastType: 'success',
      toastTitle: 'Terkirim & Status Selesai'
    };
  }
  if (emailResult && !emailResult.sent && emailResult.reason !== 'OPTED_OUT' && emailResult.reason !== 'NO_VALID_EMAIL') {
    return {
      text: `${baseSavedMessage} Namun email ke ${recipientEmail} belum terkirim (${emailResult.message || 'konfigurasi Brevo belum aktif'}).`,
      modalType: 'warning',
      toastType: 'danger',
      toastTitle: 'Tersimpan (Email Belum Terkirim)'
    };
  }
  return {
    text: baseSavedMessage,
    modalType: 'success',
    toastType: 'success',
    toastTitle: 'Berhasil Memperbarui'
  };
}

const REPLY_TEMPLATE_PRESETS = [
  {
    id: 'perbaiki',
    label: 'Akan Diperbaiki',
    buildText: ({ kategori }) =>
      `Terima kasih banyak telah meluangkan waktu untuk menyampaikan masukan mengenai ${kategori}. Kami memohon maaf atas ketidaknyamanan yang Anda temui. Laporan Anda sudah kami terima dengan baik dan menjadi prioritas tim kami untuk segera diperbaiki agar sistem semakin nyaman dan akurat saat digunakan.`
  },
  {
    id: 'selesai',
    label: 'Sudah Diperbaiki',
    buildText: ({ kategori }) =>
      `Terima kasih banyak atas kepedulian dan masukan Anda mengenai ${kategori}. Dengan senang hati kami kabarkan bahwa perbaikan dan penyesuaian sesuai masukan Anda telah selesai kami terapkan. Silakan periksa kembali pada sistem kami—apabila masih ada hal yang dirasa perlu disempurnakan, jangan ragu memberi masukan kembali ya.`
  },
  {
    id: 'apresiasi',
    label: 'Apresiasi Saran',
    buildText: ({ kategori }) =>
      `Terima kasih sebesar-besarnya atas saran dan ide membangun yang Anda bagikan terkait ${kategori}. Masukan seperti ini sangat berarti bagi kami untuk terus menghadirkan visualisasi dan layanan data yang semakin informatif. Saran Anda sudah resmi kami catat sebagai bahan pengembangan sistem berikutnya.`
  },
  {
    id: 'tinjau',
    label: 'Sedang Ditinjau',
    buildText: ({ kategori }) =>
      `Terima kasih telah menghubungi kami mengenai ${kategori}. Saat ini tim pengelola sedang melakukan peninjauan dan pencocokan ulang dengan sumber data resmi kami agar keakuratan informasi tetap terjaga. Terima kasih banyak atas kesabaran, perhatian, dan kepercayaan Anda.`
  }
];

function ReplyTemplateQuickBar({ kategori, activeReply, onSelect }) {
  const safeKategori = String(kategori || '').trim() || 'layanan sistem';
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
      {REPLY_TEMPLATE_PRESETS.map((preset) => {
          const presetText = preset.buildText({ kategori: safeKategori });
          const isSelected = String(activeReply || '').trim() === presetText;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelect(presetText)}
              style={{
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '0.74rem',
                fontWeight: 600,
                cursor: 'pointer',
                border: `1px solid ${isSelected ? '#064E3B' : 'var(--adm-border, #CBD5E1)'}`,
                background: isSelected ? '#064E3B' : 'var(--adm-surface-alt, #F8FAFC)',
                color: isSelected ? '#FFFFFF' : 'var(--adm-text-body, #334155)',
                transition: 'all 0.15s ease'
              }}
            >
              {preset.label}
            </button>
          );
        })}
    </div>
  );
}

function EmailNotificationOption({ recipientEmail, checked, onChange }) {
  const hasValid = isValidEmailAddress(recipientEmail);
  if (!hasValid) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: '8px',
        padding: '10px 12px', borderRadius: '10px', marginBottom: '16px',
        border: '1px solid var(--adm-border, #E2E8F0)',
        background: 'var(--adm-surface-alt, #F8FAFC)',
        fontSize: '0.78rem', color: 'var(--adm-muted, #64748B)'
      }}>
        <Mail size={15} style={{ flexShrink: 0 }} />
        <span>Pengirim tidak mencantumkan email yang valid — balasan hanya disimpan di sistem.</span>
      </div>
    );
  }

  return (
    <label style={{
      display: 'flex', alignItems: 'flex-start', gap: '10px',
      padding: '10px 12px', borderRadius: '10px', marginBottom: '16px',
      border: '1px solid rgba(6, 78, 59, 0.25)',
      background: 'rgba(16, 185, 129, 0.08)',
      cursor: 'pointer', userSelect: 'none'
    }}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{
          marginTop: '2px', width: '16px', height: '16px',
          accentColor: '#064E3B', cursor: 'pointer', flexShrink: 0
        }}
      />
      <div style={{ fontSize: '0.8rem', lineHeight: 1.45 }}>
        <div style={{ fontWeight: 700, color: 'var(--adm-text, #0F172A)' }}>
          Kirim salinan tanggapan ke email pengirim
        </div>
        <div style={{ color: 'var(--adm-muted, #64748B)', marginTop: '2px' }}>
          Tujuan: <strong style={{ color: 'var(--adm-text, #0F172A)' }}>{String(recipientEmail).trim()}</strong> (lepas centang jika hanya menyimpan internal). Status otomatis menjadi <strong>Selesai</strong> setelah email terkirim.
        </div>
      </div>
    </label>
  );
}

/* ─────────────────────────── Detail & Reply Modal (READ + QUICK REPLY) ─────────────────────────── */

function DetailModal({ item, onClose, onSaved, onSwitchToEdit }) {
  const initialStatus = item?.status === 'Belum Ditindaklanjuti' ? 'Baru' : (item?.status || 'Baru');
  const [formStatus, setFormStatus] = useState(initialStatus);
  const [statusTouched, setStatusTouched] = useState(false);
  const [tanggapan, setTanggapan] = useState(item?.tanggapan_admin || '');
  const [catatan, setCatatan] = useState(item?.catatan_internal || '');
  const [sendEmail, setSendEmail] = useState(() => isValidEmailAddress(item?.email));
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveMsgType, setSaveMsgType] = useState('success');
  const riwayat = item?.riwayat || [];

  if (!item) return null;

  const handleSave = async () => {
    try {
      setSaving(true);
      setSaveMsg('');
      const hasValidEmail = isValidEmailAddress(item?.email);
      const res = await adminService.updateKritikSaranTanggapan(item.id, {
        tanggapan_admin: tanggapan.trim() || null,
        catatan_internal: catatan.trim() || null,
        status: formStatus,
        send_email: hasValidEmail && sendEmail
      });
      if (res?.status) {
        setFormStatus(res.status);
      }
      const fb = buildEmailSaveFeedback(res?.emailResult, item.email, 'Status dan tanggapan berhasil disimpan.');
      setSaveMsgType(fb.modalType);
      setSaveMsg(fb.text);
      onSaved && onSaved(fb.text, fb.toastTitle, fb.toastType);
    } catch (err) {
      setSaveMsgType('error');
      setSaveMsg(err.message || 'Gagal menyimpan tanggapan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="admin-ks-modal-overlay"
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.55)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', padding: '16px'
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="admin-ks-modal-box"
        style={{
          background: 'var(--adm-surface, #FFFFFF)', borderRadius: '16px', width: '100%',
          maxWidth: '860px', maxHeight: '90vh', overflow: 'hidden',
          border: '1px solid var(--adm-border, transparent)',
          display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.25)'
        }}
      >
        {/* Modal Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '20px 24px', borderBottom: '1px solid var(--adm-border-subtle, #F1F5F9)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '40px', height: '40px', borderRadius: '10px',
              background: '#064E3B', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <MessageSquare size={20} color="#fff" />
            </div>
            <div>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--adm-text, #0F172A)' }}>Detail Masukan</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--adm-muted, #64748B)' }}>ID #{item.id}</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {onSwitchToEdit && (
              <button
                type="button"
                onClick={() => onSwitchToEdit(item)}
                style={{
                  padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--adm-border, #CBD5E1)',
                  background: 'var(--adm-surface-alt, #F8FAFC)', cursor: 'pointer', display: 'flex',
                  alignItems: 'center', gap: '6px', color: 'var(--adm-text-body, #334155)', fontSize: '0.8rem', fontWeight: 600
                }}
              >
                <Edit3 size={14} />
                <span>Edit Data Lengkap</span>
              </button>
            )}
            <button
              type="button" onClick={onClose}
              style={{
                width: '32px', height: '32px', borderRadius: '8px', border: 'none',
                background: 'var(--adm-surface-alt, #F1F5F9)', cursor: 'pointer', display: 'flex',
                alignItems: 'center', justifyContent: 'center', color: 'var(--adm-muted, #64748B)'
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', flex: 1, overflowY: 'auto', minHeight: 0 }}>
          {/* LEFT: Info */}
          <div style={{ padding: '24px', borderRight: '1px solid var(--adm-border-subtle, #F1F5F9)', overflowY: 'auto' }}>
            {/* Badges row */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
              <StatusBadge status={formStatus} />
              <JenisBadge jenis={item.jenis_masukan || item.jenis} />
              <KategoriBadge kategori={item.kategori} />
            </div>

            {/* Info rows */}
            {[
              { icon: <User size={15} color="#64748B" />, label: 'Nama Pengirim', value: item.nama_pengirim },
              { icon: <Mail size={15} color="#64748B" />, label: 'Email', value: item.email && item.email !== 'null' ? item.email : '-' },
              { icon: <Calendar size={15} color="#64748B" />, label: 'Tanggal Masuk', value: formatTanggal(item.tanggal_masuk || item.tanggal) },
            ].map(({ icon, label, value }) => (
              <div key={label} style={{ display: 'flex', gap: '10px', marginBottom: '12px', alignItems: 'flex-start' }}>
                <div style={{ marginTop: '2px', flexShrink: 0 }}>{icon}</div>
                <div>
                  <div style={{ fontSize: '0.74rem', color: '#94A3B8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>{label}</div>
                  <div style={{ fontSize: '0.88rem', color: '#0F172A', fontWeight: 500 }}>{value}</div>
                </div>
              </div>
            ))}

            {/* Rating */}
            <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', alignItems: 'flex-start' }}>
              <div style={{ marginTop: '2px', flexShrink: 0 }}><Star size={15} color="#64748B" /></div>
              <div>
                <div style={{ fontSize: '0.74rem', color: '#94A3B8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '4px' }}>Rating</div>
                <StarDisplay rating={item.rating} size={18} />
              </div>
            </div>

            {/* Isi Masukan */}
            <div style={{ marginBottom: '20px' }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
                <FileText size={15} color="#64748B" />
                <span style={{ fontSize: '0.74rem', color: '#94A3B8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>Isi Masukan</span>
              </div>
              <div style={{
                background: 'var(--adm-surface-alt, #F8FAFC)', borderRadius: '10px', padding: '14px',
                fontSize: '0.88rem', color: 'var(--adm-text, #0F172A)', lineHeight: 1.65,
                border: '1px solid var(--adm-border-subtle, #F1F5F9)', whiteSpace: 'pre-wrap'
              }}>
                {item.isi_masukan}
              </div>
            </div>

            {/* Tanggapan Admin (existing) */}
            {item.tanggapan_admin && (
              <div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
                  <Reply size={15} color="var(--adm-accent, #064E3B)" />
                  <span style={{ fontSize: '0.74rem', color: '#94A3B8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>Tanggapan Admin</span>
                </div>
                <div style={{
                  background: 'var(--adm-surface-alt, #FFFFFF)', borderRadius: '10px', padding: '14px',
                  fontSize: '0.88rem', color: 'var(--adm-accent, #064E3B)', lineHeight: 1.65,
                  border: '1.5px solid var(--adm-accent, #064E3B)', whiteSpace: 'pre-wrap'
                }}>
                  {item.tanggapan_admin}
                </div>
              </div>
            )}

            {/* Riwayat Status */}
            {riwayat.length > 0 && (
              <div style={{ marginTop: '20px' }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
                  <History size={15} color="#64748B" />
                  <span style={{ fontSize: '0.74rem', color: '#94A3B8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>Riwayat Status</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {riwayat.map((r, i) => (
                    <div key={i} style={{
                      display: 'flex', gap: '10px', fontSize: '0.8rem',
                      padding: '10px 12px', background: '#F8FAFC',
                      borderRadius: '8px', border: '1px solid #F1F5F9'
                    }}>
                      <div style={{ flexShrink: 0, marginTop: '1px' }}>
                        <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#064E3B', marginTop: '4px' }} />
                      </div>
                      <div>
                        <div style={{ color: '#0F172A', fontWeight: 600 }}>
                          {r.status_lama || 'Dibuat'} → {r.status_baru === 'Baru' ? 'Belum Ditindaklanjuti' : r.status_baru}
                        </div>
                        <div style={{ color: '#64748B', fontSize: '0.75rem' }}>
                          oleh {r.admin_nama || 'Sistem'} · {formatTanggal(r.created_at)}
                        </div>
                        {r.catatan && (
                          <div style={{ color: '#475569', marginTop: '4px', fontStyle: 'italic' }}>
                            {r.catatan}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Tanggapan Form */}
          <div style={{ padding: '24px', overflowY: 'auto' }}>
            <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--adm-text, #0F172A)', marginBottom: '20px' }}>
              Tindak Lanjut &amp; Tanggapan Cepat
            </div>

            {saveMsg && (
              <div style={{
                display: 'flex', gap: '8px', alignItems: 'flex-start',
                padding: '10px 14px', borderRadius: '10px', marginBottom: '16px',
                fontSize: '0.83rem', fontWeight: 500,
                background: saveMsgType === 'success' ? '#ECFDF5' : (saveMsgType === 'warning' ? '#FFFBEB' : '#FEF2F2'),
                border: `1px solid ${saveMsgType === 'success' ? '#A7F3D0' : (saveMsgType === 'warning' ? '#FDE68A' : '#FECACA')}`,
                color: saveMsgType === 'success' ? '#065F46' : (saveMsgType === 'warning' ? '#92400E' : '#DC2626'),
              }}>
                {saveMsgType === 'success'
                  ? <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  : <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                }
                <span>{saveMsg}</span>
              </div>
            )}

            {/* Status Update */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--adm-text-body, #334155)', marginBottom: '6px' }}>
                Status Tindak Lanjut
              </label>
              <select
                value={formStatus}
                onChange={(e) => {
                  setStatusTouched(true);
                  setFormStatus(e.target.value);
                }}
                style={{
                  width: '100%', padding: '9px 12px', borderRadius: '10px',
                  border: '1px solid var(--adm-border, #CBD5E1)', fontSize: '0.88rem',
                  fontFamily: 'inherit', color: 'var(--adm-text, #0F172A)', background: 'var(--adm-surface-alt, #FFFFFF)',
                  cursor: 'pointer'
                }}
              >
                <option value="Baru">Belum Ditindaklanjuti (Baru)</option>
                <option value="Diproses">Diproses</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>

            {/* Catatan Internal */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--adm-text-body, #334155)', marginBottom: '6px' }}>
                Catatan Internal
                <span style={{ fontWeight: 400, color: 'var(--adm-muted, #94A3B8)', marginLeft: '6px' }}>(internal tim admin)</span>
              </label>
              <textarea
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                rows={3}
                placeholder="Catatan internal untuk tim pengelola..."
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: '10px',
                  border: '1px solid var(--adm-border, #CBD5E1)', fontSize: '0.88rem',
                  fontFamily: 'inherit', color: 'var(--adm-text, #0F172A)', background: 'var(--adm-surface-alt, #FFFFFF)',
                  resize: 'vertical', boxSizing: 'border-box', outline: 'none'
                }}
              />
            </div>

            {/* Tanggapan Admin */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--adm-text-body, #334155)', marginBottom: '6px' }}>
                Catatan Balasan / Tanggapan Admin
              </label>
              <ReplyTemplateQuickBar
                kategori={item?.kategori}
                activeReply={tanggapan}
                onSelect={(nextText) => {
                  setTanggapan(nextText);
                  setFormStatus((prev) => resolveAutoStatusOnReply(nextText, prev, initialStatus, statusTouched));
                }}
              />
              <textarea
                value={tanggapan}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setTanggapan(nextVal);
                  setFormStatus((prev) => resolveAutoStatusOnReply(nextVal, prev, initialStatus, statusTouched));
                }}
                rows={5}
                placeholder="Tuliskan tanggapan atau respons resmi untuk pengirim masukan..."
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: '10px',
                  border: '1px solid var(--adm-border, #CBD5E1)', fontSize: '0.88rem',
                  fontFamily: 'inherit', color: 'var(--adm-text, #0F172A)', background: 'var(--adm-surface-alt, #FFFFFF)',
                  resize: 'vertical', boxSizing: 'border-box', outline: 'none'
                }}
              />
            </div>

            <EmailNotificationOption
              recipientEmail={item?.email}
              checked={sendEmail}
              onChange={setSendEmail}
            />

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              style={{
                width: '100%', padding: '10px 20px', borderRadius: '10px',
                border: 'none', background: saving ? '#94A3B8' : '#064E3B',
                color: '#FFFFFF', fontSize: '0.9rem', fontWeight: 700,
                cursor: saving ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
              }}
            >
              {saving ? <Loader2 size={16} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Reply size={16} />}
              {saving ? 'Menyimpan...' : 'Simpan Tanggapan & Status'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────── Create / Edit Form Modal (CREATE & UPDATE) ─────────────────────────── */

function FormKritikSaranModal({ mode = 'edit', item, onClose, onSaved }) {
  const isEdit = mode === 'edit' && item;
  const [namaPengirim, setNamaPengirim] = useState(item?.nama_pengirim || '');
  const [email, setEmail] = useState(
    item?.email && item.email !== 'null' ? item.email : ''
  );
  const [kategori, setKategori] = useState(item?.kategori || 'Kualitas & Kelengkapan Data');
  const [jenisMasukan, setJenisMasukan] = useState(item?.jenis_masukan || item?.jenis || 'Saran');
  const [rating, setRating] = useState(Number(item?.rating) || 5);
  const [isiMasukan, setIsiMasukan] = useState(item?.isi_masukan || '');
  const initialStatus = item?.status === 'Belum Ditindaklanjuti' ? 'Baru' : (item?.status || 'Baru');
  const [status, setStatus] = useState(initialStatus);
  const [statusTouched, setStatusTouched] = useState(false);
  const [tanggapanAdmin, setTanggapanAdmin] = useState(
    item?.tanggapan_admin && item.tanggapan_admin !== 'null' ? item.tanggapan_admin : ''
  );
  const [catatanInternal, setCatatanInternal] = useState(
    item?.catatan_internal && item.catatan_internal !== 'null' ? item.catatan_internal : ''
  );
  const [sendEmail, setSendEmail] = useState(() => Boolean(isEdit && isValidEmailAddress(item?.email)));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!namaPengirim.trim() || namaPengirim.trim().length < 2) {
      setErrorMsg('Nama pengirim wajib diisi minimal 2 karakter.');
      return;
    }
    if (!isiMasukan.trim() || isiMasukan.trim().length < 5) {
      setErrorMsg('Isi masukan wajib diisi minimal 5 karakter.');
      return;
    }

    const cleanEmail = email.trim() || null;
    const payload = {
      nama_pengirim: namaPengirim.trim(),
      email: cleanEmail,
      kategori,
      jenis_masukan: jenisMasukan,
      rating: Number(rating) || 5,
      isi_masukan: isiMasukan.trim(),
      status,
      tanggapan_admin: tanggapanAdmin.trim() || null,
      catatan_internal: catatanInternal.trim() || null,
      ...(isEdit ? { send_email: isValidEmailAddress(cleanEmail) && sendEmail } : {})
    };

    try {
      setSaving(true);
      if (isEdit) {
        const res = await adminService.updateKritikSaran(item.id, payload);
        const fb = buildEmailSaveFeedback(res?.emailResult, cleanEmail, `Data masukan #${item.id} berhasil diperbarui.`);
        onSaved && onSaved(fb.text, fb.toastTitle, fb.toastType);
      } else {
        await adminService.createKritikSaran(payload);
        onSaved && onSaved(`Masukan baru dari "${payload.nama_pengirim}" berhasil ditambahkan.`, 'Berhasil Menambahkan');
      }
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menyimpan data masukan.');
    } finally {
      setSaving(false);
    }
  };

  const fieldLabelStyle = {
    display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--adm-text-body, #334155)', marginBottom: '6px'
  };
  const fieldInputStyle = {
    width: '100%', padding: '9px 12px', borderRadius: '10px',
    border: '1px solid var(--adm-border, #CBD5E1)', fontSize: '0.86rem',
    fontFamily: 'inherit', color: 'var(--adm-text, #0F172A)', background: 'var(--adm-surface-alt, #FFFFFF)',
    boxSizing: 'border-box', outline: 'none'
  };

  return (
    <div
      className="admin-ks-modal-overlay"
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.55)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', padding: '16px'
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="admin-ks-modal-box"
        style={{
          background: 'var(--adm-surface, #FFFFFF)', borderRadius: '16px', width: '100%',
          maxWidth: '680px', maxHeight: '92vh', overflow: 'hidden',
          border: '1px solid var(--adm-border, transparent)',
          display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.25)'
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '18px 24px', borderBottom: '1px solid var(--adm-border-subtle, #F1F5F9)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '40px', height: '40px', borderRadius: '10px',
              background: '#064E3B', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              {isEdit ? <Edit3 size={19} color="#fff" /> : <Plus size={20} color="#fff" />}
            </div>
            <div>
              <div style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--adm-text, #0F172A)' }}>
                {isEdit ? `Edit Masukan & Tindak Lanjut (#${item.id})` : 'Tambah Data Kritik & Saran'}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--adm-muted, #64748B)' }}>
                {isEdit
                  ? 'Perbarui data masukan, ubah status tindak lanjut, atau tambahkan balasan admin.'
                  : 'Tambahkan masukan baru secara langsung ke dalam database.'}
              </div>
            </div>
          </div>
          <button
            type="button" onClick={onClose}
            style={{
              width: '32px', height: '32px', borderRadius: '8px', border: 'none',
              background: 'var(--adm-surface-alt, #F1F5F9)', cursor: 'pointer', display: 'flex',
              alignItems: 'center', justifyContent: 'center', color: 'var(--adm-muted, #64748B)'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ padding: '22px 24px', overflowY: 'auto', flex: 1 }}>
          {errorMsg && (
            <div style={{
              display: 'flex', gap: '8px', alignItems: 'center',
              padding: '10px 14px', borderRadius: '10px', marginBottom: '16px',
              background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: '0.84rem'
            }}>
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Row 1: Nama & Email */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
            <div>
              <label style={fieldLabelStyle}>Nama Pengirim <span style={{ color: '#DC2626' }}>*</span></label>
              <input
                type="text"
                required
                value={namaPengirim}
                onChange={(e) => setNamaPengirim(e.target.value)}
                placeholder="Nama lengkap pengirim"
                style={fieldInputStyle}
              />
            </div>
            <div>
              <label style={fieldLabelStyle}>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contoh@instansi.go.id"
                style={fieldInputStyle}
              />
            </div>
          </div>

          {/* Row 2: Kategori & Jenis */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
            <div>
              <label style={fieldLabelStyle}>Kategori Masukan</label>
              <select
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                style={fieldInputStyle}
              >
                {!FORM_KATEGORI_LIST.includes(kategori) && kategori && (
                  <option value={kategori}>{kategori}</option>
                )}
                {FORM_KATEGORI_LIST.map((kat) => (
                  <option key={kat} value={kat}>{kat}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={fieldLabelStyle}>Jenis Masukan</label>
              <select
                value={jenisMasukan}
                onChange={(e) => setJenisMasukan(e.target.value)}
                style={fieldInputStyle}
              >
                <option value="Saran">Saran</option>
                <option value="Kritik">Kritik</option>
              </select>
            </div>
          </div>

          {/* Row 3: Rating & Status Tindak Lanjut */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
            <div>
              <label style={fieldLabelStyle}>Rating Kepuasan (1–5)</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', paddingTop: '4px' }}>
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRating(s)}
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer', padding: '2px'
                    }}
                  >
                    <Star
                      size={22}
                      fill={s <= rating ? '#F59E0B' : 'transparent'}
                      stroke={s <= rating ? '#F59E0B' : '#CBD5E1'}
                      strokeWidth={1.8}
                    />
                  </button>
                ))}
                <span style={{ fontSize: '0.82rem', color: '#475569', fontWeight: 600, marginLeft: '4px' }}>
                  ({rating}/5)
                </span>
              </div>
            </div>
            <div>
              <label style={fieldLabelStyle}>Status Tindak Lanjut</label>
              <select
                value={status}
                onChange={(e) => {
                  setStatusTouched(true);
                  setStatus(e.target.value);
                }}
                style={fieldInputStyle}
              >
                <option value="Baru">Belum Ditindaklanjuti (Baru)</option>
                <option value="Diproses">Diproses</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>
          </div>

          {/* Isi Masukan */}
          <div style={{ marginBottom: '14px' }}>
            <label style={fieldLabelStyle}>Isi Kritik / Saran <span style={{ color: '#DC2626' }}>*</span></label>
            <textarea
              required
              rows={3}
              value={isiMasukan}
              onChange={(e) => setIsiMasukan(e.target.value)}
              placeholder="Isi kritik atau saran..."
              style={{ ...fieldInputStyle, resize: 'vertical' }}
            />
          </div>

          {/* Tanggapan Admin */}
          <div style={{ marginBottom: '14px' }}>
            <label style={fieldLabelStyle}>Catatan Balasan / Tanggapan Admin</label>
            <ReplyTemplateQuickBar
              kategori={kategori}
              activeReply={tanggapanAdmin}
              onSelect={(nextText) => {
                setTanggapanAdmin(nextText);
                setStatus((prev) => resolveAutoStatusOnReply(nextText, prev, initialStatus, statusTouched));
              }}
            />
            <textarea
              rows={3}
              value={tanggapanAdmin}
              onChange={(e) => {
                const nextVal = e.target.value;
                setTanggapanAdmin(nextVal);
                setStatus((prev) => resolveAutoStatusOnReply(nextVal, prev, initialStatus, statusTouched));
              }}
              placeholder="Tuliskan tanggapan atau tindak lanjut admin..."
              style={{ ...fieldInputStyle, resize: 'vertical' }}
            />
          </div>

          {/* Catatan Internal */}
          <div style={{ marginBottom: isEdit ? '14px' : '20px' }}>
            <label style={fieldLabelStyle}>Catatan Internal (Opsional)</label>
            <textarea
              rows={2}
              value={catatanInternal}
              onChange={(e) => setCatatanInternal(e.target.value)}
              placeholder="Catatan internal khusus tim admin..."
              style={{ ...fieldInputStyle, resize: 'vertical' }}
            />
          </div>

          {isEdit && (
            <EmailNotificationOption
              recipientEmail={email}
              checked={sendEmail}
              onChange={setSendEmail}
            />
          )}

          {/* Footer Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #F1F5F9', paddingTop: '16px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '9px 18px', borderRadius: '10px', border: '1px solid #CBD5E1',
                background: '#FFFFFF', color: '#475569', fontSize: '0.86rem', fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{
                padding: '9px 22px', borderRadius: '10px', border: 'none',
                background: saving ? '#94A3B8' : '#064E3B', color: '#FFFFFF',
                fontSize: '0.86rem', fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', gap: '8px'
              }}
            >
              {saving && <Loader2 size={15} style={{ animation: 'spin 0.8s linear infinite' }} />}
              <span>{saving ? 'Menyimpan...' : (isEdit ? 'Simpan Perubahan' : 'Tambah Masukan')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ─────────────────────────── Delete Confirmation Modal (DELETE) ─────────────────────────── */

function DeleteConfirmModal({ item, deleting, onCancel, onConfirm }) {
  if (!item) return null;
  return (
    <div
      className="admin-ks-modal-overlay"
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.55)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', padding: '16px'
      }}
      onClick={(e) => e.target === e.currentTarget && !deleting && onCancel()}
    >
      <div
        className="admin-ks-modal-box"
        style={{
          background: 'var(--adm-surface, #FFFFFF)', borderRadius: '16px', width: '100%',
          maxWidth: '460px', padding: '24px', border: '1px solid var(--adm-border, transparent)',
          boxShadow: '0 20px 60px rgba(0,0,0,0.25)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
          <div style={{
            width: '44px', height: '44px', borderRadius: '12px',
            background: '#FEF2F2', color: '#DC2626', display: 'flex',
            alignItems: 'center', justifyContent: 'center', flexShrink: 0
          }}>
            <Trash2 size={22} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--adm-text, #0F172A)' }}>
              Konfirmasi Hapus Masukan
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--adm-muted, #64748B)' }}>
              Tindakan ini akan menghapus data secara permanen dari database.
            </p>
          </div>
        </div>

        <div style={{
          background: 'var(--adm-surface-alt, #F8FAFC)', border: '1px solid var(--adm-border, #E2E8F0)', borderRadius: '10px',
          padding: '12px 14px', marginBottom: '20px', fontSize: '0.84rem', color: 'var(--adm-text-body, #334155)'
        }}>
          <div><strong>Pengirim:</strong> {item.nama_pengirim} ({item.email || 'Tanpa email'})</div>
          <div style={{ marginTop: '4px' }}><strong>Kategori:</strong> {item.kategori} • <strong>Jenis:</strong> {item.jenis_masukan || item.jenis}</div>
          <div style={{ marginTop: '6px', color: 'var(--adm-muted, #475569)', fontStyle: 'italic' }}>
            &ldquo;{item.isi_masukan}&rdquo;
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            style={{
              padding: '9px 16px', borderRadius: '10px', border: '1px solid var(--adm-border, #CBD5E1)',
              background: 'var(--adm-surface-alt, #FFFFFF)', color: 'var(--adm-text-body, #475569)', fontSize: '0.85rem', fontWeight: 600,
              cursor: deleting ? 'not-allowed' : 'pointer'
            }}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => onConfirm(item.id)}
            style={{
              padding: '9px 18px', borderRadius: '10px', border: 'none',
              background: '#DC2626', color: '#FFFFFF', fontSize: '0.85rem', fontWeight: 700,
              cursor: deleting ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', gap: '6px'
            }}
          >
            {deleting ? <Loader2 size={15} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Trash2 size={15} />}
            <span>{deleting ? 'Menghapus...' : 'Ya, Hapus Permanen'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────── Main View ─────────────────────────── */

export default function AdminKritikSaranView() {
  const [stats, setStats] = useState(null);
  const [items, setItems] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const LIMIT = 10;

  const [search, setSearch] = useState('');
  const [filterKategori, setFilterKategori] = useState('');
  const [filterJenis, setFilterJenis] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [error, setError] = useState('');

  // Modals state
  const [detailItem, setDetailItem] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const [formModalMode, setFormModalMode] = useState('create'); // 'create' | 'edit'
  const [editingItem, setEditingItem] = useState(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);

  const [deleteTargetItem, setDeleteTargetItem] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [notice, setNotice] = useState(null);

  const showNotice = (type, message, title) => {
    setNotice({ type, message, title });
    setTimeout(() => setNotice(null), 4500);
  };

  const totalPages = Math.max(1, Math.ceil(totalItems / LIMIT));

  // Load stats
  const loadStats = useCallback(async () => {
    try {
      setStatsLoading(true);
      const res = await adminService.getKritikSaranStats();
      if (res && res.success && res.stats) {
        setStats(res.stats);
      } else if (res && res.totalMasukan !== undefined) {
        setStats(res);
      }
    } catch (e) {
      console.error('Stats error:', e);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // Load table data
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params = {
        page,
        limit: LIMIT
      };
      if (search.trim()) params.search = search.trim();
      if (filterKategori) params.kategori = filterKategori;
      if (filterJenis) params.jenis = filterJenis;
      if (filterStatus) params.status = filterStatus;

      const data = await adminService.getKritikSaranList(params);
      if (data && (data.success || Array.isArray(data.data))) {
        const rows = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
        setItems(rows);
        const total = data.pagination?.total ?? data.total ?? rows.length;
        setTotalItems(total);
      } else {
        setError(data?.message || 'Gagal memuat data.');
      }
    } catch (e) {
      setError(e.message || 'Terjadi kesalahan saat memuat data.');
    } finally {
      setLoading(false);
    }
  }, [page, search, filterKategori, filterJenis, filterStatus]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadStats();
    })();
    return () => { active = false; };
  }, [loadStats]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadData();
    })();
    return () => { active = false; };
  }, [loadData]);

  useEffect(() => {
    const unsubscribe = subscribeDataUpdate(() => {
      loadData();
      loadStats();
    });
    return () => unsubscribe();
  }, [loadData, loadStats]);

  const handleOpenDetail = async (item) => {
    try {
      const data = await adminService.getKritikSaranDetail(item.id);
      if (data && data.success) {
        setDetailItem(data.data);
      } else {
        setDetailItem(item);
      }
    } catch {
      setDetailItem(item);
    }
    setIsDetailOpen(true);
  };

  const handleOpenCreate = () => {
    setFormModalMode('create');
    setEditingItem(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setIsDetailOpen(false);
    setFormModalMode('edit');
    setEditingItem(item);
    setIsFormModalOpen(true);
  };

  const handleConfirmDelete = async (id) => {
    try {
      setDeletingId(id);
      await adminService.deleteKritikSaran(id);
      setDeleteTargetItem(null);
      showNotice('success', `Data masukan #${id} berhasil dihapus.`, 'Berhasil Menghapus');
      await Promise.all([loadData(), loadStats()]);
    } catch (e) {
      showNotice('danger', e.message || 'Gagal menghapus masukan.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExport = () => {
    const params = {};
    if (search.trim()) params.search = search.trim();
    if (filterKategori) params.kategori = filterKategori;
    if (filterJenis) params.jenis = filterJenis;
    if (filterStatus) params.status = filterStatus;
    const url = adminService.getKritikSaranExportUrl(params);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleRefreshAll = (successMessage, successTitle, toastType = 'success') => {
    if (successMessage) {
      showNotice(toastType, successMessage, successTitle);
    }
    loadData();
    loadStats();
  };

  /* ── Pagination ── */
  const renderPageButtons = () => {
    const buttons = [];
    const delta = 2;
    const range = [];

    for (let i = Math.max(1, page - delta); i <= Math.min(totalPages, page + delta); i++) {
      range.push(i);
    }
    if (range[0] > 1) {
      buttons.push(1);
      if (range[0] > 2) buttons.push('...');
    }
    buttons.push(...range);
    if (range[range.length - 1] < totalPages) {
      if (range[range.length - 1] < totalPages - 1) buttons.push('...');
      buttons.push(totalPages);
    }

    return buttons.map((btn, i) =>
      btn === '...' ? (
        <span key={`ellipsis-${i}`} style={{ padding: '0 4px', color: '#94A3B8', fontSize: '0.85rem' }}>…</span>
      ) : (
        <button
          key={btn}
          type="button"
          onClick={() => typeof btn === 'number' && setPage(btn)}
          style={{
            width: '32px', height: '32px', borderRadius: '8px', border: 'none',
            background: page === btn ? '#064E3B' : 'transparent',
            color: page === btn ? '#FFFFFF' : '#475569',
            fontSize: '0.84rem', fontWeight: page === btn ? 700 : 400,
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}
        >
          {btn}
        </button>
      )
    );
  };

  const inputStyle = {
    padding: '8px 12px', borderRadius: '10px', border: '1px solid var(--adm-border, #CBD5E1)',
    fontSize: '0.86rem', fontFamily: 'inherit', color: 'var(--adm-text, #0F172A)',
    background: 'var(--adm-surface-alt, #FFFFFF)', outline: 'none', cursor: 'pointer'
  };

  return (
    <div className="admin-ks-page" style={{ padding: '0', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <AdminCrudToast notice={notice} onClose={() => setNotice(null)} />

      {/* ── Page Header ── */}
      <div
        className="admin-ks-header"
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px',
          padding: '24px 28px',
          background: 'var(--adm-surface, #FFFFFF)',
          borderRadius: '16px', border: '1px solid var(--adm-border, #E2E8F0)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <div
            className="admin-ks-header-icon"
            style={{
              width: '56px', height: '56px', borderRadius: '14px',
              background: '#064E3B', display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <MessageSquare size={28} color="#FFFFFF" strokeWidth={2} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--adm-accent, #064E3B)', margin: 0 }}>
              Kritik dan Saran
            </h1>
            <p style={{ fontSize: '0.88rem', color: 'var(--adm-muted, #475569)', margin: '4px 0 0' }}>
              Kelola seluruh masukan, kritik dan saran dari pengguna sistem.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="admin-ks-add-btn"
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '10px 18px', borderRadius: '10px', border: 'none',
            background: '#064E3B', color: '#FFFFFF',
            fontSize: '0.86rem', fontWeight: 700, cursor: 'pointer',
            boxShadow: '0 2px 8px rgba(6, 78, 59, 0.2)'
          }}
        >
          <Plus size={16} />
          <span>Tambah Masukan</span>
        </button>
      </div>

      {/* ── Stat Cards ── */}
      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
        <KritikSaranStatCard
          idx={0}
          icon={<MessageSquare size={22} color="#064E3B" />}
          label="Total Masukan"
          value={stats?.totalMasukan}
          color="#064E3B"
          loading={statsLoading}
          isActive={!filterJenis && !filterStatus}
          onClick={() => {
            setFilterJenis('');
            setFilterStatus('');
          }}
        />
        <KritikSaranStatCard
          idx={1}
          icon={<ThumbsDown size={22} color="#DC2626" />}
          label="Total Kritik"
          value={stats?.totalKritik}
          color="#DC2626"
          loading={statsLoading}
          isActive={filterJenis === 'Kritik'}
          onClick={() => {
            setFilterStatus('');
            setFilterJenis((prev) => (prev === 'Kritik' ? '' : 'Kritik'));
          }}
        />
        <KritikSaranStatCard
          idx={2}
          icon={<Lightbulb size={22} color="#D97706" />}
          label="Total Saran"
          value={stats?.totalSaran}
          color="#D97706"
          loading={statsLoading}
          isActive={filterJenis === 'Saran'}
          onClick={() => {
            setFilterStatus('');
            setFilterJenis((prev) => (prev === 'Saran' ? '' : 'Saran'));
          }}
        />
        <KritikSaranStatCard
          idx={3}
          icon={<Clock size={22} color="#2563EB" />}
          label="Belum Ditindaklanjuti"
          value={stats?.belumDitindaklanjuti}
          color="#2563EB"
          loading={statsLoading}
          isActive={filterStatus === 'Baru'}
          onClick={() => {
            setFilterJenis('');
            setFilterStatus((prev) => (prev === 'Baru' ? '' : 'Baru'));
          }}
        />
      </div>

      {/* ── Filter & Search Bar ── */}
      <div
        className="admin-ks-filter-bar"
        style={{
          display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap',
          background: 'var(--adm-surface, #FFFFFF)', borderRadius: '12px',
          border: '1px solid var(--adm-border, #E2E8F0)', padding: '16px 20px'
        }}
      >
        {/* Search */}
        <div style={{ position: 'relative', flex: '1 1 240px', minWidth: '200px' }}>
          <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
          <input
            type="text"
            placeholder="Cari nama, email, atau isi masukan..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            style={{ ...inputStyle, paddingLeft: '36px', width: '100%', boxSizing: 'border-box', cursor: 'text' }}
          />
        </div>

        {/* Kategori filter */}
        <select value={filterKategori} onChange={(e) => { setFilterKategori(e.target.value); setPage(1); }} style={inputStyle}>
          <option value="">Semua Kategori</option>
          {KATEGORI_OPTIONS.map((kat) => (
            <option key={kat} value={kat}>{kat}</option>
          ))}
        </select>

        {/* Jenis filter */}
        <select value={filterJenis} onChange={(e) => { setFilterJenis(e.target.value); setPage(1); }} style={inputStyle}>
          <option value="">Semua Jenis</option>
          <option value="Kritik">Kritik</option>
          <option value="Saran">Saran</option>
        </select>

        {/* Status filter */}
        <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }} style={inputStyle}>
          <option value="">Semua Status</option>
          <option value="Baru">Belum Ditindaklanjuti (Baru)</option>
          <option value="Diproses">Diproses</option>
          <option value="Selesai">Selesai</option>
        </select>

        {/* Reset / Clear Filter */}
        <button
          type="button"
          className="admin-ks-reset-btn"
          onClick={() => {
            setSearch('');
            setFilterKategori('');
            setFilterJenis('');
            setFilterStatus('');
            setPage(1);
          }}
          title="Reset semua filter"
          style={{
            ...inputStyle, display: 'flex', alignItems: 'center', gap: '6px',
            background: 'var(--adm-surface-alt, #F8FAFC)', cursor: 'pointer', padding: '8px 14px'
          }}
        >
          <RefreshCw size={15} color="var(--adm-muted, #475569)" />
          <span>Reset</span>
        </button>

        {/* Export */}
        <button
          type="button"
          className="admin-ks-export-btn"
          onClick={handleExport}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '8px 18px', borderRadius: '10px', border: 'none',
            background: '#064E3B', color: '#FFFFFF',
            fontSize: '0.86rem', fontWeight: 700, cursor: 'pointer'
          }}
        >
          <Download size={15} />
          Export
        </button>
      </div>

      {/* ── Table ── */}
      <div className="admin-ks-table-card" style={{ background: 'var(--adm-surface, #FFFFFF)', borderRadius: '12px', border: '1px solid var(--adm-border, #E2E8F0)', overflow: 'hidden' }}>
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--adm-border-subtle, #F1F5F9)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <MessageSquare size={18} color="var(--adm-accent, #064E3B)" />
            <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--adm-text, #0F172A)' }}>Daftar Kritik dan Saran</span>
          </div>
          <span style={{ fontSize: '0.8rem', color: 'var(--adm-muted, #64748B)', fontWeight: 500 }}>
            Total: {totalItems.toLocaleString('id-ID')} masukan
          </span>
        </div>

        {error && (
          <div style={{
            margin: '16px 20px', padding: '12px 16px', borderRadius: '10px',
            background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626',
            fontSize: '0.85rem', display: 'flex', gap: '8px', alignItems: 'center'
          }}>
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        <div style={{ overflowX: 'auto' }}>
          <table className="admin-ks-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ background: 'var(--adm-surface-alt, #F8FAFC)' }}>
                {[
                  { label: 'No', align: 'center', width: '52px', pad: '12px 10px 12px 16px' },
                  { label: 'Tanggal', align: 'left', width: '140px', pad: '12px 12px' },
                  { label: 'Nama Pengirim', align: 'left', pad: '12px 12px' },
                  { label: 'Email', align: 'left', pad: '12px 12px' },
                  { label: 'Kategori', align: 'left', pad: '12px 12px' },
                  { label: 'Jenis', align: 'center', width: '88px', pad: '12px 10px' },
                  { label: 'Isi Masukan', align: 'left', pad: '12px 12px' },
                  { label: 'Rating', align: 'center', width: '104px', pad: '12px 10px' },
                  { label: 'Status', align: 'center', width: '165px', pad: '12px 10px' },
                  { label: 'Aksi', align: 'center', width: '215px', pad: '12px 16px 12px 10px' }
                ].map((col) => (
                  <th
                    key={col.label}
                    style={{
                      padding: col.pad,
                      width: col.width,
                      textAlign: col.align,
                      verticalAlign: 'middle',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: 'var(--adm-text-body, #475569)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      borderBottom: '1px solid var(--adm-border, #E2E8F0)',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '48px', color: '#94A3B8' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                      <Loader2 size={20} style={{ animation: 'spin 0.8s linear infinite' }} />
                      <span>Memuat data...</span>
                    </div>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '48px', color: '#94A3B8', fontSize: '0.9rem' }}>
                    Tidak ada data yang cocok dengan filter yang dipilih.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr
                    key={item.id}
                    className="admin-ks-row"
                    style={{
                      '--admin-row-idx': Math.min(idx, 10),
                      borderBottom: '1px solid var(--adm-border-subtle, #F1F5F9)'
                    }}
                  >
                    <td style={{ padding: '12px 10px 12px 16px', textAlign: 'center', verticalAlign: 'middle', color: 'var(--adm-muted, #94A3B8)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                      {(page - 1) * LIMIT + idx + 1}
                    </td>
                    <td style={{ padding: '12px 12px', textAlign: 'left', verticalAlign: 'middle', color: 'var(--adm-muted, #475569)', whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
                      {formatTanggal(item.tanggal_masuk || item.tanggal)}
                    </td>
                    <td style={{ padding: '12px 12px', textAlign: 'left', verticalAlign: 'middle', color: 'var(--adm-text, #0F172A)', fontWeight: 600, maxWidth: '150px' }}>
                      <span
                        style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        title={item.nama_pengirim || item.nama}
                      >
                        {item.nama_pengirim || item.nama}
                      </span>
                    </td>
                    <td style={{ padding: '12px 12px', textAlign: 'left', verticalAlign: 'middle', color: 'var(--adm-text-body, #475569)', maxWidth: '175px' }}>
                      {item.email && item.email !== 'null'
                        ? (
                          <span
                            style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                            title={item.email}
                          >
                            {item.email}
                          </span>
                        )
                        : <span style={{ color: 'var(--adm-muted, #CBD5E1)' }}>-</span>}
                    </td>
                    <td style={{ padding: '12px 12px', textAlign: 'left', verticalAlign: 'middle' }}>
                      <KategoriBadge kategori={item.kategori} />
                    </td>
                    <td style={{ padding: '12px 10px', textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                      <JenisBadge jenis={item.jenis_masukan || item.jenis} />
                    </td>
                    <td style={{ padding: '12px 12px', textAlign: 'left', verticalAlign: 'middle', color: 'var(--adm-text-body, #475569)', maxWidth: '200px' }}>
                      <span
                        style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        title={item.isi_masukan}
                      >
                        {item.isi_masukan}
                      </span>
                    </td>
                    <td style={{ padding: '12px 10px', textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                      <StarDisplay rating={item.rating} size={14} />
                    </td>
                    <td style={{ padding: '12px 10px', textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                      <StatusBadge status={item.status} />
                    </td>
                    <td style={{ padding: '12px 16px 12px 10px', textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', justifyContent: 'center' }}>
                        {/* READ: View Detail */}
                        <button
                          type="button"
                          className="admin-ks-action-btn"
                          onClick={() => handleOpenDetail(item)}
                          title="Detail & Tanggapan"
                          style={{
                            padding: '6px 10px', borderRadius: '7px', border: '1px solid #BFDBFE',
                            background: '#EFF6FF', color: '#1D4ED8', fontSize: '0.75rem', fontWeight: 600,
                            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px'
                          }}
                        >
                          <Eye size={13} />
                          <span>Detail</span>
                        </button>

                        {/* UPDATE: Edit */}
                        <button
                          type="button"
                          className="admin-ks-action-btn"
                          onClick={() => handleOpenEdit(item)}
                          title="Edit Status, Balasan, & Data Masukan"
                          style={{
                            padding: '6px 10px', borderRadius: '7px', border: '1px solid #064E3B',
                            background: '#FFFFFF', color: '#064E3B', fontSize: '0.75rem', fontWeight: 600,
                            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px'
                          }}
                        >
                          <Edit3 size={13} />
                          <span>Edit</span>
                        </button>

                        {/* DELETE: Hapus */}
                        <button
                          type="button"
                          className="admin-ks-action-btn"
                          onClick={() => setDeleteTargetItem(item)}
                          disabled={deletingId === item.id}
                          title="Hapus Masukan"
                          style={{
                            padding: '6px 10px', borderRadius: '7px', border: '1px solid #FECACA',
                            background: '#FEF2F2', color: '#DC2626', fontSize: '0.75rem', fontWeight: 600,
                            cursor: deletingId === item.id ? 'not-allowed' : 'pointer',
                            display: 'flex', alignItems: 'center', gap: '4px',
                            opacity: deletingId === item.id ? 0.5 : 1
                          }}
                        >
                          {deletingId === item.id
                            ? <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} />
                            : <Trash2 size={13} />
                          }
                          <span>Hapus</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && items.length > 0 && (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '14px 20px', borderTop: '1px solid var(--adm-border-subtle, #F1F5F9)', flexWrap: 'wrap', gap: '12px'
          }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--adm-muted, #64748B)' }}>
              Menampilkan {(page - 1) * LIMIT + 1} – {Math.min(page * LIMIT, totalItems)} dari {totalItems.toLocaleString('id-ID')} data
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                style={{
                  width: '32px', height: '32px', borderRadius: '8px', border: '1px solid var(--adm-border, transparent)',
                  background: 'var(--adm-surface-alt, #F8FAFC)',
                  color: page === 1 ? 'var(--adm-muted, #CBD5E1)' : 'var(--adm-text-body, #475569)',
                  cursor: page === 1 ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}
              >
                <ChevronLeft size={16} />
              </button>

              {renderPageButtons()}

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                style={{
                  width: '32px', height: '32px', borderRadius: '8px', border: '1px solid var(--adm-border, transparent)',
                  background: 'var(--adm-surface-alt, #F8FAFC)',
                  color: page === totalPages ? 'var(--adm-muted, #CBD5E1)' : 'var(--adm-text-body, #475569)',
                  cursor: page === totalPages ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* READ + QUICK REPLY Modal */}
      {isDetailOpen && detailItem && (
        <DetailModal
          key={detailItem.id}
          item={detailItem}
          onClose={() => { setIsDetailOpen(false); setDetailItem(null); }}
          onSaved={handleRefreshAll}
          onSwitchToEdit={(itm) => handleOpenEdit(itm)}
        />
      )}

      {/* CREATE / UPDATE Modal */}
      {isFormModalOpen && (
        <FormKritikSaranModal
          mode={formModalMode}
          item={editingItem}
          onClose={() => { setIsFormModalOpen(false); setEditingItem(null); }}
          onSaved={handleRefreshAll}
        />
      )}

      {/* DELETE Confirmation Modal */}
      {deleteTargetItem && (
        <DeleteConfirmModal
          item={deleteTargetItem}
          deleting={deletingId === deleteTargetItem.id}
          onCancel={() => setDeleteTargetItem(null)}
          onConfirm={handleConfirmDelete}
        />
      )}

      {/* Spin animation injected */}
      <style>{`@keyframes spin { 0% { transform:rotate(0deg); } 100% { transform:rotate(360deg); } }`}</style>
    </div>
  );
}
