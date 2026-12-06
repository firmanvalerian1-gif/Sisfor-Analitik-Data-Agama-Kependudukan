// src/pages/KritikSaranPage.jsx
import { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  MessageSquare,
  CheckCircle2,
  Clock,
  Info,
  User,
  Mail,
  LayoutGrid,
  Star,
  RotateCcw,
  Send,
  AlertCircle,
  ThumbsUp,
  ThumbsDown
} from 'lucide-react';
import MegaphoneHeroGraphic from '../components/MegaphoneHeroGraphic';
import { subscribeDataUpdate } from '../services/dataService';

const API_ROOT = import.meta.env.VITE_API_URL || '';

const CATEGORIES = [
  'Kualitas dan Kelengkapan Data',
  'Tampilan dan Antarmuka',
  'Fitur dan Pengembangan',
  'Data Rumah Ibadah',
  'Data Kependudukan',
  'Performa Sistem',
  'Lainnya'
];

export default function KritikSaranPage({ navigate: _navigate }) {
  // Public summary statistics state
  const [summary, setSummary] = useState({
    averageRating: 0,
    totalCount: 0,
    processedPercent: 0,
    averageResponseTime: '1–2 Hari'
  });
  const [publicResponses, setPublicResponses] = useState([]);

  // Form states
  const [formData, setFormData] = useState({
    nama_pengirim: '',
    email: '',
    kategori: '',
    jenis_masukan: 'Saran',
    rating: 5,
    isi_masukan: ''
  });

  const [hoverRating, setHoverRating] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Fetch live summary stats & recent admin responses
  const fetchPublicFeedbackData = useCallback(async () => {
    try {
      const [sumRes, respRes] = await Promise.all([
        fetch(`${API_ROOT}/api/kritik-saran/summary`),
        fetch(`${API_ROOT}/api/kritik-saran/public-responses?limit=6`)
      ]);
      const sumData = await sumRes.json().catch(() => null);
      if (sumData?.success) {
        setSummary({
          averageRating: Number(sumData.averageRating ?? 0),
          totalCount: Number(sumData.totalCount ?? 0),
          processedPercent: Number(sumData.processedPercent ?? 0),
          averageResponseTime: sumData.averageResponseTime || '1–2 Hari'
        });
      }
      const respData = await respRes.json().catch(() => null);
      if (respData?.success && Array.isArray(respData.data)) {
        setPublicResponses(respData.data);
      }
    } catch (e) {
      console.warn('Gagal memuat ringkasan kritik & saran:', e.message);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await fetchPublicFeedbackData();
    })();
    const unsubscribe = subscribeDataUpdate(() => {
      fetchPublicFeedbackData();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [fetchPublicFeedbackData]);

  // Form change handler
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errorMsg) setErrorMsg('');
  };

  // Reset handler
  const handleReset = () => {
    setFormData({
      nama_pengirim: '',
      email: '',
      kategori: '',
      jenis_masukan: 'Saran',
      rating: 5,
      isi_masukan: ''
    });
    setErrorMsg('');
    setSuccessMsg('');
  };

  // Submit handler
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    // Client-side validations
    const nama = formData.nama_pengirim.trim();
    const isi = formData.isi_masukan.trim();

    if (!nama) {
      setErrorMsg('Nama Lengkap wajib diisi.');
      return;
    }

    if (nama.length < 2) {
      setErrorMsg('Nama Lengkap minimal 2 karakter.');
      return;
    }

    if (!formData.kategori) {
      setErrorMsg('Silakan pilih salah satu Kategori Masukan.');
      return;
    }

    if (!isi) {
      setErrorMsg('Isi Kritik dan Saran wajib diisi.');
      return;
    }

    if (isi.length < 5) {
      setErrorMsg('Isi Kritik dan Saran minimal 5 karakter.');
      return;
    }

    if (formData.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email.trim())) {
        setErrorMsg('Format email tidak valid. Masukkan email yang benar atau kosongkan jika tidak ingin mencantumkan.');
        return;
      }
    }

    try {
      setIsLoading(true);
      const res = await fetch(`${API_ROOT}/api/kritik-saran`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama_pengirim: nama,
          email: formData.email.trim() || null,
          kategori: formData.kategori,
          jenis_masukan: formData.jenis_masukan,
          rating: Number(formData.rating),
          isi_masukan: isi
        })
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Gagal mengirim kritik dan saran.');
      }

      setSuccessMsg('Terima kasih! Kritik dan saran Anda berhasil kami simpan dan akan segera dievaluasi oleh tim pengelola.');
      fetchPublicFeedbackData();

      // Reset fields
      setFormData({
        nama_pengirim: '',
        email: '',
        kategori: '',
        jenis_masukan: 'Saran',
        rating: 5,
        isi_masukan: ''
      });
    } catch (err) {
      setErrorMsg(err.message || 'Terjadi gangguan jaringan saat mengirim masukan. Pastikan server aktif.');
    } finally {
      setIsLoading(false);
    }
  };

  const getRatingLabel = (val) => {
    switch (val) {
      case 1: return 'Sangat Buruk';
      case 2: return 'Kurang Baik';
      case 3: return 'Cukup';
      case 4: return 'Baik';
      case 5: return 'Sangat Baik';
      default: return 'Sangat Baik';
    }
  };

  const activeRating = hoverRating || formData.rating;

  return (
    <div className="ks-page-wrapper">
      {/* =========================================================================
          HERO & HEADER SECTION
          ========================================================================= */}
      <section className="ks-hero-section">
        <div className="container ks-hero-inner">
          <div className="ks-hero-content">
            <div className="ks-accent-dash" />
            <h1 className="ks-hero-title">Kritik dan Saran</h1>
            <p className="ks-hero-subtitle">
              Masukan Anda sangat berarti bagi kami untuk terus meningkatkan kualitas layanan dan pengalaman pengguna.
            </p>
          </div>

          <div className="ks-hero-visual-frame" aria-hidden="true">
            <MegaphoneHeroGraphic />
          </div>
        </div>
      </section>

      {/* =========================================================================
          TWO-COLUMN MAIN CONTENT (SUARA PENGGUNA + FORM)
          ========================================================================= */}
      <section className="ks-main-section">
        <div className="container ks-grid-container">
          {/* -------------------------------------------------------------------
              LEFT COLUMN: SUARA PENGGUNA
              ------------------------------------------------------------------- */}
          <aside className="ks-card ks-suara-card">
            <div className="ks-suara-header">
              <div className="ks-header-icon-box">
                <BarChart3 size={20} color="#064E3B" strokeWidth={2.4} />
              </div>
              <div>
                <h2 className="ks-suara-title">Suara Pengguna</h2>
                <p className="ks-suara-tag">Terima kasih atas partisipasi Anda!</p>
              </div>
            </div>

            {/* Big Score & Stars */}
            <div className="ks-score-display-box">
              <div className="ks-big-rating-number">
                {Number(summary.averageRating).toFixed(1)} <span className="ks-rating-denom">/ 5</span>
              </div>

              <div className="ks-stars-display" aria-label={`Rating ${summary.averageRating} dari 5`}>
                {[1, 2, 3, 4, 5].map((star) => {
                  const isFilled = star <= Math.floor(summary.averageRating);
                  const isHalf = !isFilled && star === Math.ceil(summary.averageRating) && (summary.averageRating % 1 >= 0.3);
                  return (
                    <Star
                      key={star}
                      size={24}
                      className={`ks-star-icon ${isFilled ? 'filled' : isHalf ? 'half' : 'empty'}`}
                    />
                  );
                })}
              </div>

              <div className="ks-based-on-text">
                Berdasarkan {summary.totalCount > 100 ? `${summary.totalCount.toLocaleString('id-ID')}+` : summary.totalCount} masukan pengguna
              </div>
            </div>

            {/* Metrics List */}
            <div className="ks-metrics-stack">
              {/* Metric 1 */}
              <div className="ks-metric-item">
                <div className="ks-metric-icon-wrap bg-soft-green">
                  <MessageSquare size={19} color="#064E3B" strokeWidth={2.2} />
                </div>
                <div className="ks-metric-body">
                  <span className="ks-metric-label">Masukan Masuk</span>
                  <span className="ks-metric-val">{summary.totalCount.toLocaleString('id-ID')}</span>
                </div>
              </div>

              {/* Metric 2 */}
              <div className="ks-metric-item">
                <div className="ks-metric-icon-wrap bg-soft-teal">
                  <CheckCircle2 size={19} color="#059669" strokeWidth={2.2} />
                </div>
                <div className="ks-metric-body">
                  <span className="ks-metric-label">Tanggapan Diproses</span>
                  <span className="ks-metric-val">{summary.processedPercent}%</span>
                </div>
              </div>

              {/* Metric 3 */}
              <div className="ks-metric-item">
                <div className="ks-metric-icon-wrap bg-soft-blue">
                  <Clock size={19} color="#0284C7" strokeWidth={2.2} />
                </div>
                <div className="ks-metric-body">
                  <span className="ks-metric-label">Rata-rata Waktu Tanggapan</span>
                  <span className="ks-metric-val">{summary.averageResponseTime}</span>
                </div>
              </div>
            </div>

            {/* Bottom Highlight Notice */}
            <div className="ks-notice-box">
              <Info size={18} className="ks-notice-icon" />
              <span>Terima kasih telah membantu kami menjadi lebih baik!</span>
            </div>
          </aside>

          {/* -------------------------------------------------------------------
              RIGHT COLUMN: FORM KRITIK DAN SARAN
              ------------------------------------------------------------------- */}
          <main className="ks-card ks-form-card">
            {/* Form Card Header */}
            <div className="ks-form-card-head">
              <div className="ks-form-header-badge">
                <MessageSquare size={20} color="#FFFFFF" strokeWidth={2.2} />
              </div>
              <div>
                <h2 className="ks-form-main-title">Kirim Kritik dan Saran</h2>
                <p className="ks-form-sub-text">
                  Tuliskan masukan, evaluasi, atau ide Anda untuk pengembangan sistem ini.
                </p>
              </div>
            </div>

            {/* Notification Banners */}
            {errorMsg && (
              <div className="ks-alert-banner error" role="alert">
                <AlertCircle size={18} className="ks-alert-icon" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="ks-alert-banner success" role="status">
                <CheckCircle2 size={18} className="ks-alert-icon" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="ks-actual-form" noValidate>
              {/* Row 1: Nama Lengkap & Email */}
              <div className="ks-form-row two-cols">
                {/* Nama Lengkap */}
                <div className="ks-field-group">
                  <label htmlFor="nama_pengirim" className="ks-field-label">
                    Nama Lengkap <span className="ks-req-mark">*</span>
                  </label>
                  <div className="ks-input-icon-wrap">
                    <User size={16} className="ks-leading-icon" />
                    <input
                      id="nama_pengirim"
                      name="nama_pengirim"
                      type="text"
                      className="ks-form-input with-icon"
                      placeholder="Masukkan nama Anda"
                      value={formData.nama_pengirim}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>

                {/* Email */}
                <div className="ks-field-group">
                  <label htmlFor="email" className="ks-field-label">
                    Email (Opsional)
                  </label>
                  <div className="ks-input-icon-wrap">
                    <Mail size={16} className="ks-leading-icon" />
                    <input
                      id="email"
                      name="email"
                      type="email"
                      className="ks-form-input with-icon"
                      placeholder="contoh@email.com"
                      value={formData.email}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              </div>

              {/* Row 2: Kategori Masukan & Jenis Masukan */}
              <div className="ks-form-row two-cols">
                {/* Kategori Masukan */}
                <div className="ks-field-group">
                  <label htmlFor="kategori" className="ks-field-label">
                    Kategori Masukan <span className="ks-req-mark">*</span>
                  </label>
                  <div className="ks-input-icon-wrap">
                    <LayoutGrid size={16} className="ks-leading-icon" />
                    <select
                      id="kategori"
                      name="kategori"
                      className="ks-form-select with-icon"
                      value={formData.kategori}
                      onChange={handleChange}
                      required
                    >
                      <option value="" disabled>Pilih kategori</option>
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Jenis Masukan (Kritik / Saran) */}
                <div className="ks-field-group">
                  <label className="ks-field-label">
                    Jenis Masukan <span className="ks-req-mark">*</span>
                  </label>
                  <div className="ks-type-toggle-group">
                    <button
                      type="button"
                      className={`ks-type-pill ${formData.jenis_masukan === 'Saran' ? 'active saran' : ''}`}
                      onClick={() => setFormData((p) => ({ ...p, jenis_masukan: 'Saran' }))}
                    >
                      <ThumbsUp size={14} />
                      <span>Saran</span>
                    </button>
                    <button
                      type="button"
                      className={`ks-type-pill ${formData.jenis_masukan === 'Kritik' ? 'active kritik' : ''}`}
                      onClick={() => setFormData((p) => ({ ...p, jenis_masukan: 'Kritik' }))}
                    >
                      <ThumbsDown size={14} />
                      <span>Kritik</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 3: Tingkat Kepuasan Layanan (Interactive Rating) */}
              <div className="ks-field-group">
                <label className="ks-field-label">
                  Tingkat Kepuasan Layanan
                </label>
                <div className="ks-rating-picker-row">
                  <div className="ks-star-buttons-wrap">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const isGold = star <= activeRating;
                      return (
                        <button
                          key={star}
                          type="button"
                          className="ks-star-btn"
                          onMouseEnter={() => setHoverRating(star)}
                          onMouseLeave={() => setHoverRating(0)}
                          onClick={() => setFormData((p) => ({ ...p, rating: star }))}
                          aria-label={`Beri bintang ${star}`}
                        >
                          <Star
                            size={26}
                            fill={isGold ? '#F59E0B' : 'transparent'}
                            stroke={isGold ? '#F59E0B' : '#94A3B8'}
                            strokeWidth={1.8}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <span className="ks-rating-badge-text">
                    {getRatingLabel(activeRating)}
                  </span>
                </div>
              </div>

              {/* Row 4: Isi Kritik dan Saran */}
              <div className="ks-field-group">
                <label htmlFor="isi_masukan" className="ks-field-label">
                  Isi Kritik dan Saran <span className="ks-req-mark">*</span>
                </label>
                <textarea
                  id="isi_masukan"
                  name="isi_masukan"
                  rows={4}
                  className="ks-form-textarea"
                  placeholder="Tuliskan masukan, kritik, atau saran Anda di sini..."
                  value={formData.isi_masukan}
                  onChange={handleChange}
                  required
                />
              </div>

              {/* Row 5: Action Buttons (Reset & Kirim) */}
              <div className="ks-form-actions-row">
                <button
                  type="button"
                  onClick={handleReset}
                  className="btn-ks-reset"
                  disabled={isLoading}
                >
                  <RotateCcw size={15} />
                  <span>Reset</span>
                </button>

                <button
                  type="submit"
                  className="btn-ks-submit"
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <div className="spinner-white-mini" />
                      <span>Mengirimkan...</span>
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      <span>Kirim Masukan</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </main>
        </div>

        {/* Public Transparency: Recent Responses from Admin */}
        {publicResponses.length > 0 && (
          <div className="container" style={{ marginTop: '28px' }}>
            <div className="ks-card" style={{ padding: '24px 28px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
                <div>
                  <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                    Tindak Lanjut &amp; Tanggapan Pengelola
                  </h2>
                  <p style={{ fontSize: '0.84rem', color: '#64748B', margin: '4px 0 0' }}>
                    Daftar masukan terbaru yang sedang diproses atau telah ditanggapi langsung oleh tim admin.
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '14px' }}>
                {publicResponses.map((item) => {
                  const isDone = item.status === 'Selesai';
                  return (
                    <div
                      key={item.id}
                      style={{
                        border: '1px solid #E2E8F0',
                        borderRadius: '12px',
                        padding: '16px',
                        background: '#F8FAFC',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '0.9rem', color: '#0F172A' }}>{item.nama_pengirim}</strong>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '3px 9px',
                            borderRadius: '999px',
                            background: isDone ? '#ECFDF5' : '#FEF3C7',
                            color: isDone ? '#065F46' : '#92400E',
                            border: `1px solid ${isDone ? '#A7F3D0' : '#FDE68A'}`
                          }}
                        >
                          {item.status}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#64748B' }}>
                        {item.jenis_masukan} &bull; {item.kategori}
                      </div>
                      <p style={{ margin: 0, fontSize: '0.85rem', color: '#334155', lineHeight: 1.55 }}>
                        &ldquo;{item.isi_masukan}&rdquo;
                      </p>
                      {item.tanggapan_admin && (
                        <div
                          style={{
                            marginTop: 'auto',
                            padding: '10px 12px',
                            borderRadius: '8px',
                            background: '#FFFFFF',
                            borderLeft: '3px solid #064E3B',
                            fontSize: '0.82rem',
                            color: '#064E3B',
                            lineHeight: 1.5
                          }}
                        >
                          <strong>Tanggapan Admin:</strong> {item.tanggapan_admin}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

