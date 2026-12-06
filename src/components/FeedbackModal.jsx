// src/components/FeedbackModal.jsx
import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { broadcastDataUpdate } from '../services/dataService';
import {
  X,
  Send,
  Star,
  CheckCircle,
  User,
  Mail,
  Info,
  LayoutGrid,
  Tag,
  PenLine,
  ChevronDown
} from 'lucide-react';

const CATEGORIES = [
  'Kualitas & Kelengkapan Data',
  'Tampilan & Fitur Dashboard',
  'Visualisasi Peta & Diagram',
  'Fitur Prediksi',
  'Kendala Teknis / Bug',
  'Saran Lainnya'
];

const RATING_LABELS = {
  5: 'Sangat Baik',
  4: 'Baik',
  3: 'Cukup',
  2: 'Kurang Baik',
  1: 'Sangat Buruk'
};

const FeedbackModal = ({ isOpen, onClose }) => {
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [kategori, setKategori] = useState('');
  const [jenisMasukan, setJenisMasukan] = useState('');
  const [pesan, setPesan] = useState('');
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (ev) => {
      if (ev.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanNama = nama.trim();
    const cleanPesan = pesan.trim();

    if (!cleanNama || cleanNama.length < 2) {
      setErrorMessage('Nama lengkap wajib diisi minimal 2 karakter.');
      return;
    }
    if (!cleanPesan || cleanPesan.length < 5) {
      setErrorMessage('Isi kritik dan saran wajib diisi minimal 5 karakter.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    const finalKategori = kategori || 'Kualitas & Kelengkapan Data';
    const finalJenis = jenisMasukan || 'Saran';

    const payload = {
      nama_pengirim: cleanNama,
      nama: cleanNama,
      email: email.trim() || null,
      kategori: finalKategori,
      jenis_masukan: finalJenis,
      jenis: finalJenis,
      isi_masukan: cleanPesan,
      pesan: cleanPesan,
      rating: Number(rating) || 5,
      timestamp: new Date().toISOString()
    };

    try {
      // 1. Send to backend endpoint /api/kritik-saran
      const apiRoot = import.meta.env.VITE_API_URL || '';
      const response = await fetch(`${apiRoot}/api/kritik-saran`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const resData = await response.json().catch(() => ({}));

      if (!response.ok || resData.success === false) {
        setErrorMessage(resData.message || 'Gagal mengirim masukan ke server.');
        return;
      }

      // 2. Also save to localStorage as backup (safe if storage is unavailable)
      try {
        const existing = JSON.parse(localStorage.getItem('portal_feedback_list') || '[]');
        existing.unshift({ ...payload, id: resData.id || Date.now() });
        localStorage.setItem('portal_feedback_list', JSON.stringify(existing.slice(0, 50)));
      } catch {
        // Ignore localStorage parse/quota errors
      }

      broadcastDataUpdate('/kritik-saran');
      setIsSuccess(true);
    } catch (err) {
      console.error('Error submitting feedback:', err);
      setErrorMessage('Gagal terhubung ke server. Pastikan server backend aktif.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setNama('');
    setEmail('');
    setKategori('');
    setJenisMasukan('');
    setPesan('');
    setRating(5);
    setHoverRating(0);
    setIsSuccess(false);
    setErrorMessage('');
    onClose();
  };

  const activeRating = hoverRating || rating;

  const modalContent = (
    <div className="feedback-modal-overlay" onClick={handleResetAndClose}>
      <div
        className="feedback-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-title"
      >
        {/* Decorative Top-Right Wave Blob */}
        <svg
          className="feedback-decor-top-right"
          viewBox="0 0 220 160"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M35 0C55 68 115 105 220 135V0H35Z"
            fill="#DCFCE7"
            fillOpacity="0.7"
          />
          <path
            d="M80 0C98 52 145 84 220 102V0H80Z"
            fill="#BBF7D0"
            fillOpacity="0.65"
          />
        </svg>

        {/* Decorative Bottom-Left Wave Blob */}
        <svg
          className="feedback-decor-bottom-left"
          viewBox="0 0 240 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M0 30C68 48 145 82 195 150H0V30Z"
            fill="#DCFCE7"
            fillOpacity="0.7"
          />
          <path
            d="M0 68C55 82 115 108 155 150H0V68Z"
            fill="#BBF7D0"
            fillOpacity="0.65"
          />
        </svg>

        {/* Close Button */}
        <button
          type="button"
          className="feedback-close-btn"
          onClick={handleResetAndClose}
          aria-label="Tutup"
        >
          <X size={22} strokeWidth={2.2} />
        </button>

        {/* Header */}
        <div className="feedback-modal-header">
          <div className="feedback-header-title-wrap">
            <div className="feedback-icon-badge">
              <svg
                width="34"
                height="34"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
                  stroke="#064E3B"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <line
                  x1="7.5"
                  y1="8.5"
                  x2="16.5"
                  y2="8.5"
                  stroke="#064E3B"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <line
                  x1="7.5"
                  y1="12.5"
                  x2="13.5"
                  y2="12.5"
                  stroke="#064E3B"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div>
              <h3 id="feedback-title" className="feedback-title-text">
                Kritik dan Saran
              </h3>
              <p className="feedback-subtitle-text">
                Kami selalu terbuka untuk masukan demi pelayanan yang lebih baik.
              </p>
            </div>
          </div>
        </div>

        {isSuccess ? (
          <div className="feedback-success-view">
            <div className="feedback-success-icon-box">
              <CheckCircle size={48} color="#059669" />
            </div>
            <h4 className="feedback-success-title">Terima Kasih!</h4>
            <p className="feedback-success-desc">
              Kritik dan saran Anda telah berhasil kami terima. Masukan Anda sangat berharga untuk terus menyempurnakan sistem ini.
            </p>
            <button
              type="button"
              className="btn-feedback-done"
              onClick={handleResetAndClose}
            >
              Selesai
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="feedback-form">
            {errorMessage && (
              <div className="feedback-alert-error">
                {errorMessage}
              </div>
            )}

            {/* Nama & Email Grid */}
            <div className="feedback-form-row">
              <div className="feedback-field-group">
                <label className="feedback-label">
                  Nama Lengkap <span className="feedback-required">*</span>
                </label>
                <div className="feedback-input-wrap">
                  <span className="feedback-input-icon" aria-hidden="true">
                    <User size={19} strokeWidth={1.9} />
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="Masukkan nama lengkap Anda"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    className="feedback-input with-icon"
                  />
                </div>
              </div>

              <div className="feedback-field-group">
                <label className="feedback-label">
                  Email (Opsional)
                </label>
                <div className="feedback-input-wrap">
                  <span className="feedback-input-icon" aria-hidden="true">
                    <Mail size={19} strokeWidth={1.9} />
                  </span>
                  <input
                    type="email"
                    placeholder="contoh@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="feedback-input with-icon"
                  />
                </div>
                <div className="feedback-field-hint">
                  <Info size={13} strokeWidth={2} />
                  <span>Email hanya untuk keperluan tindak lanjut.</span>
                </div>
              </div>
            </div>

            {/* Kategori & Jenis Masukan Grid */}
            <div className="feedback-form-row">
              <div className="feedback-field-group">
                <label className="feedback-label">Kategori Masukan</label>
                <div className="feedback-input-wrap">
                  <span className="feedback-input-icon" aria-hidden="true">
                    <LayoutGrid size={19} strokeWidth={1.9} />
                  </span>
                  <select
                    value={kategori}
                    onChange={(e) => setKategori(e.target.value)}
                    className={`feedback-select with-icon ${!kategori ? 'is-placeholder' : ''}`}
                  >
                    <option value="">Pilih kategori</option>
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <span className="feedback-select-chevron" aria-hidden="true">
                    <ChevronDown size={18} strokeWidth={2.2} />
                  </span>
                </div>
              </div>

              <div className="feedback-field-group">
                <label className="feedback-label">Jenis Masukan</label>
                <div className="feedback-input-wrap">
                  <span className="feedback-input-icon" aria-hidden="true">
                    <Tag size={19} strokeWidth={1.9} />
                  </span>
                  <select
                    value={jenisMasukan}
                    onChange={(e) => setJenisMasukan(e.target.value)}
                    className={`feedback-select with-icon ${!jenisMasukan ? 'is-placeholder' : ''}`}
                  >
                    <option value="">Pilih jenis</option>
                    <option value="Saran">Saran</option>
                    <option value="Kritik">Kritik</option>
                  </select>
                  <span className="feedback-select-chevron" aria-hidden="true">
                    <ChevronDown size={18} strokeWidth={2.2} />
                  </span>
                </div>
              </div>
            </div>

            {/* Rating Bintang */}
            <div className="feedback-field-group">
              <label className="feedback-label">Tingkat Kepuasan Layanan</label>
              <div className="feedback-rating-stars">
                {[1, 2, 3, 4, 5].map((star) => {
                  const isFilled = activeRating >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      className="star-btn"
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(star)}
                      aria-label={`Beri nilai ${star} dari 5 bintang`}
                    >
                      <Star
                        size={28}
                        fill={isFilled ? '#FBBF24' : '#E2E8F0'}
                        color={isFilled ? '#F59E0B' : '#CBD5E1'}
                        strokeWidth={1.6}
                      />
                    </button>
                  );
                })}
                <span className="rating-desc-pill">
                  {RATING_LABELS[activeRating] || 'Sangat Baik'}
                </span>
              </div>
            </div>

            {/* Pesan Saran */}
            <div className="feedback-field-group">
              <label className="feedback-label">
                Isi Kritik dan Saran <span className="feedback-required">*</span>
              </label>
              <div className="feedback-textarea-wrap">
                <span className="feedback-textarea-icon" aria-hidden="true">
                  <PenLine size={19} strokeWidth={1.9} />
                </span>
                <textarea
                  required
                  rows={3}
                  maxLength={1000}
                  placeholder="Tuliskan masukan, evaluasi data, atau ide fitur baru di sini..."
                  value={pesan}
                  onChange={(e) => setPesan(e.target.value)}
                  className="feedback-textarea with-icon"
                />
                <span className="feedback-char-counter">
                  {pesan.length}/1000
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="feedback-actions">
              <button
                type="button"
                className="btn-feedback-cancel"
                onClick={handleResetAndClose}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-feedback-submit"
              >
                {isSubmitting ? (
                  <span>Mengirim...</span>
                ) : (
                  <>
                    <Send size={18} strokeWidth={2} />
                    <span>Kirim Saran</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};

export default FeedbackModal;

