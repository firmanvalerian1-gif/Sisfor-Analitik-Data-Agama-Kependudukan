// src/pages/admin/PimpinanPengaturanAkunView.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { adminService } from '../../services/adminService';
import {
  Mail,
  Landmark,
  CalendarDays,
  Pencil,
  Lock,
  Eye,
  EyeOff,
  Settings,
  Save,
  Info,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
  X,
  KeyRound,
  Sparkles,
  Copy,
  Check,
  Download
} from 'lucide-react';
import { createTranslator, PER_PAGE_OPTIONS } from './pimpinanI18n';

function generateSecureRecoveryPin() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(7);
  if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.getRandomValues === 'function') {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]);
  return `KMN-${chars.slice(0, 4).join('')}-${chars.slice(4, 7).join('')}`;
}

const MONTHS_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

function formatLastLogin(value) {
  if (!value) return '-';
  try {
    const d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    // Format to Asia/Jakarta (WIB): "17 Nov 2025, 09:47 WIB"
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(d);
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    const day = map.day || '01';
    const monthIdx = Math.max(0, Math.min(11, (Number(map.month) || 1) - 1));
    const year = map.year || '';
    const hour = map.hour || '00';
    const minute = map.minute || '00';
    return `${day} ${MONTHS_SHORT_ID[monthIdx]} ${year}, ${hour}:${minute} WIB`;
  } catch {
    return String(value);
  }
}

function HeaderChecklistIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="3" stroke="#FFFFFF" strokeWidth="2" />
      <rect x="6.5" y="7" width="2.5" height="2.5" rx="0.5" fill="#FFFFFF" />
      <line x1="11" y1="8.25" x2="17.5" y2="8.25" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="6.5" y="11" width="2.5" height="2.5" rx="0.5" fill="#FFFFFF" />
      <line x1="11" y1="12.25" x2="17.5" y2="12.25" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="6.5" y="15" width="2.5" height="2.5" rx="0.5" fill="#FFFFFF" />
      <line x1="11" y1="16.25" x2="17.5" y2="16.25" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function Notice({ notice, onClose }) {
  if (!notice) return null;
  const isOk = notice.type === 'success';
  return (
    <div className={`acc-notice ${isOk ? 'is-success' : 'is-error'}`} role={isOk ? 'status' : 'alert'}>
      {isOk ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
      <span>{notice.text}</span>
      <button type="button" className="acc-notice-close" onClick={onClose} aria-label="Tutup pesan">
        <X size={14} />
      </button>
    </div>
  );
}

function PasswordField({ id, label, placeholder, value, onChange, shown, onToggle, autoComplete }) {
  return (
    <div className="acc-pw-row">
      <label htmlFor={id} className="acc-pw-label">
        {label}
      </label>
      <div className="acc-pw-input-wrap">
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
        />
        <button
          type="button"
          className="acc-pw-eye"
          onClick={onToggle}
          tabIndex={-1}
          aria-label={shown ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
        >
          {shown ? <Eye size={17} /> : <EyeOff size={17} />}
        </button>
      </div>
    </div>
  );
}

export default function PimpinanPengaturanAkunView({
  user,
  prefs,
  onPrefsSaved,
  onProfileSaved
}) {
  const t = useMemo(() => createTranslator('id'), []);

  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  // Profil
  const [isEditing, setIsEditing] = useState(false);
  const [profileForm, setProfileForm] = useState({ nama_lengkap: '', email: '', instansi: '' });
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState(null);

  // Kata sandi
  const [pw, setPw] = useState({ lama: '', baru: '', konfirmasi: '' });
  const [pwShown, setPwShown] = useState({ lama: false, baru: false, konfirmasi: false });
  const [isSavingPw, setIsSavingPw] = useState(false);
  const [pwNotice, setPwNotice] = useState(null);

  // Preferensi
  const [prefForm, setPrefForm] = useState({
    bahasa: 'id',
    tema: prefs?.tema || 'terang',
    perHalaman: prefs?.perHalaman || 10
  });
  const [isSavingPref, setIsSavingPref] = useState(false);
  const [prefNotice, setPrefNotice] = useState(null);

  // PIN Pemulihan (Lupa Password tanpa email)
  const [pinForm, setPinForm] = useState({ currentPw: '', pinBaru: '', pinKonfirmasi: '' });
  const [pinShown, setPinShown] = useState({ currentPw: false, pinBaru: false, pinKonfirmasi: false });
  const [isSavingPin, setIsSavingPin] = useState(false);
  const [pinNotice, setPinNotice] = useState(null);
  const [revealedPin, setRevealedPin] = useState('');
  const [pinCopied, setPinCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      setLoadError(null);
      try {
        const res = await adminService.getProfile();
        if (cancelled) return;
        if (res.success && res.data) {
          setProfile(res.data);
          setProfileForm({
            nama_lengkap: res.data.nama_lengkap || '',
            email: res.data.email || '',
            instansi: res.data.instansi || ''
          });
          const loadedPrefs = res.data.preferensi || {};
          setPrefForm({
            bahasa: 'id',
            tema: loadedPrefs.tema || 'terang',
            perHalaman: loadedPrefs.perHalaman || 10
          });
        } else {
          setLoadError('Gagal memuat data akun dari server.');
        }
      } catch (err) {
        if (!cancelled) setLoadError(err.message || 'Gagal terhubung ke server.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const isPimpinanRole = (profile?.role || user?.role) === 'pimpinan';
  const roleText = isPimpinanRole ? t('roleLabel') : t('roleAdmin');
  const displayName =
    profile?.nama_lengkap ||
    user?.nama_lengkap ||
    user?.username ||
    (isPimpinanRole ? 'Pimpinan Analisis Kemenag RI' : 'Administrator Kemenag RI');

  /* ------------------------------ Profil ------------------------------ */
  const startEdit = () => {
    setProfileNotice(null);
    setProfileForm({
      nama_lengkap: profile?.nama_lengkap || displayName,
      email: profile?.email || (isPimpinanRole ? 'pimpinan@kemenag.go.id' : 'admin@kemenag.go.id'),
      instansi: profile?.instansi || 'Kementerian Agama RI'
    });
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setProfileNotice(null);
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    if (isSavingProfile) return;
    setProfileNotice(null);

    if (profileForm.nama_lengkap.trim().length < 3) {
      setProfileNotice({ type: 'error', text: 'Nama lengkap minimal 3 karakter.' });
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await adminService.updateProfile(profileForm);
      if (res.success && res.data) {
        setProfile(res.data);
        setIsEditing(false);
        setProfileNotice({ type: 'success', text: res.message || 'Profil akun berhasil diperbarui.' });
        if (onProfileSaved) onProfileSaved(res.data);
      }
    } catch (err) {
      setProfileNotice({ type: 'error', text: err.message || 'Gagal memperbarui profil.' });
    } finally {
      setIsSavingProfile(false);
    }
  };

  /* ---------------------------- Kata Sandi ---------------------------- */
  const savePassword = async (e) => {
    e.preventDefault();
    if (isSavingPw) return;
    setPwNotice(null);

    if (!pw.lama || !pw.baru || !pw.konfirmasi) {
      setPwNotice({ type: 'error', text: 'Semua kolom kata sandi wajib diisi.' });
      return;
    }
    if (pw.baru.length < 8 || !/[A-Za-z]/.test(pw.baru) || !/[0-9]/.test(pw.baru)) {
      setPwNotice({ type: 'error', text: 'Kata sandi baru minimal 8 karakter (kombinasi huruf dan angka).' });
      return;
    }
    if (pw.baru !== pw.konfirmasi) {
      setPwNotice({ type: 'error', text: 'Konfirmasi kata sandi tidak cocok dengan kata sandi baru.' });
      return;
    }
    if (pw.baru === pw.lama) {
      setPwNotice({ type: 'error', text: 'Kata sandi baru tidak boleh sama dengan kata sandi lama.' });
      return;
    }

    setIsSavingPw(true);
    try {
      const res = await adminService.changePassword(pw.lama, pw.baru, pw.konfirmasi);
      if (res.success) {
        setPw({ lama: '', baru: '', konfirmasi: '' });
        setPwShown({ lama: false, baru: false, konfirmasi: false });
        setPwNotice({
          type: 'success',
          text: res.message || 'Kata sandi berhasil diperbarui dan tersimpan di database MySQL.'
        });
      }
    } catch (err) {
      setPwNotice({ type: 'error', text: err.message || 'Gagal memperbarui kata sandi.' });
    } finally {
      setIsSavingPw(false);
    }
  };

  /* ----------------------------- Preferensi --------------------------- */
  const savePreferences = async (e) => {
    e.preventDefault();
    if (isSavingPref) return;
    setPrefNotice(null);
    setIsSavingPref(true);
    try {
      const res = await adminService.updatePreferences({
        bahasa: 'id',
        tema: prefForm.tema,
        perHalaman: Number(prefForm.perHalaman)
      });
      if (res.success && res.data) {
        setProfile(res.data);
        setPrefNotice({ type: 'success', text: res.message || 'Preferensi akun berhasil disimpan.' });
        if (onPrefsSaved) onPrefsSaved(res.data.preferensi);
      }
    } catch (err) {
      setPrefNotice({ type: 'error', text: err.message || 'Gagal menyimpan preferensi.' });
    } finally {
      setIsSavingPref(false);
    }
  };

  /* --------------------------- PIN Pemulihan -------------------------- */
  const handleGeneratePin = () => {
    const generated = generateSecureRecoveryPin();
    setPinNotice(null);
    setPinForm((p) => ({
      ...p,
      pinBaru: generated,
      pinKonfirmasi: generated
    }));
    setPinShown((s) => ({ ...s, pinBaru: true, pinKonfirmasi: true }));
  };

  const handleCopyRevealedPin = async () => {
    if (!revealedPin) return;
    try {
      await navigator.clipboard.writeText(revealedPin);
      setPinCopied(true);
      setTimeout(() => setPinCopied(false), 2200);
    } catch {
      setPinNotice({ type: 'error', text: 'Gagal menyalin otomatis. Silakan blok dan salin manual.' });
    }
  };

  const handleDownloadPinBackup = () => {
    if (!revealedPin) return;
    const uname = profile?.username || user?.username || (isPimpinanRole ? 'pimpinan' : 'admin');
    const roleLabel = isPimpinanRole ? 'Pimpinan' : 'Administrator';
    const content = [
      'KARTU CADANGAN PIN PEMULIHAN AKUN (LUPA PASSWORD)',
      'Sistem Informasi Analitik Data Kependudukan & Rumah Ibadah',
      '================================================================',
      `Username     : ${uname}`,
      `Peran Akun   : ${roleLabel}`,
      `PIN Pemulihan: ${revealedPin}`,
      `Dibuat Pada  : ${new Date().toLocaleString('id-ID')}`,
      '================================================================',
      'PERINGATAN KEAMANAN:',
      'Jangan membagikan PIN Pemulihan ini kepada siapa pun.',
      'Simpan file ini di tempat pribadi yang aman.'
    ].join('\r\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `PIN_Pemulihan_${uname}.txt`);
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) link.parentNode.removeChild(link);
      URL.revokeObjectURL(url);
    }, 1000);
  };

  const saveRecoveryPin = async (e) => {
    e.preventDefault();
    if (isSavingPin) return;
    setPinNotice(null);

    const newPin = String(pinForm.pinBaru || '').trim();
    const confirmPin = String(pinForm.pinKonfirmasi || '').trim();

    if (!pinForm.currentPw || !newPin || !confirmPin) {
      setPinNotice({ type: 'error', text: 'Semua kolom PIN Pemulihan wajib diisi.' });
      return;
    }
    if (newPin.length < 6 || newPin.length > 32 || /\s/.test(newPin)) {
      setPinNotice({ type: 'error', text: 'PIN Pemulihan minimal 6–32 karakter dan tanpa spasi.' });
      return;
    }
    if (newPin !== confirmPin) {
      setPinNotice({ type: 'error', text: 'Konfirmasi PIN Pemulihan tidak cocok.' });
      return;
    }

    setIsSavingPin(true);
    try {
      const res = await adminService.updateRecoveryPin({
        currentPassword: pinForm.currentPw,
        recoveryPin: newPin,
        confirmRecoveryPin: confirmPin
      });
      if (res.success) {
        setProfile((prev) => (prev ? { ...prev, has_recovery_pin: true } : prev));
        setPinForm({ currentPw: '', pinBaru: '', pinKonfirmasi: '' });
        setPinShown({ currentPw: false, pinBaru: false, pinKonfirmasi: false });
        setRevealedPin(newPin);
        setPinCopied(false);
        setPinNotice(null);
      }
    } catch (err) {
      setPinNotice({ type: 'error', text: err.message || 'Gagal memperbarui PIN Pemulihan.' });
    } finally {
      setIsSavingPin(false);
    }
  };

  return (
    <div className="acc-page acc-animated">
      {/* ======================== HEADER ======================== */}
      <header className="pimpinan-top-header acc-top-header">
        <div className="pimpinan-title-row">
          <div className="pimpinan-home-icon-badge acc-header-icon-badge">
            <HeaderChecklistIcon />
          </div>
          <div>
            <h1 className="pimpinan-header-title acc-page-main-title">{t('pageTitle')}</h1>
            <p className="pimpinan-header-subtitle">{t('pageSubtitle')}</p>
          </div>
        </div>

        <div className="pimpinan-top-controls">
          <div className="pimpinan-user-badge acc-user-badge">
            <div className="pimpinan-user-avatar acc-user-badge-avatar">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
              </svg>
            </div>
            <div className="pimpinan-user-meta">
              <span className="pimpinan-user-name">{displayName}</span>
              <span className="pimpinan-user-role acc-user-role-sub">
                {roleText}
                <ChevronDown size={11} />
              </span>
            </div>
            <ChevronDown size={15} className="acc-user-chev" />
          </div>
        </div>
      </header>

      {loadError && (
        <div className="acc-notice is-error" role="alert" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} />
          <span>{loadError}</span>
        </div>
      )}

      {isLoading && !profile ? (
        <div className="acc-loading">{t('loading')}</div>
      ) : (
        <>
          {/* ===================== ROW 1: PROFIL + KATA SANDI ===================== */}
          <section className="acc-two-cols">
            {/* ---------- Profil Akun ---------- */}
            <div className="acc-card acc-card-top-accent acc-card-profile">
              <div className="acc-card-head">
                <span className="acc-head-icon acc-head-icon-user">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <circle cx="12" cy="7.5" r="4.2" />
                    <path d="M4 20.5c0-4.2 3.6-7.2 8-7.2s8 3 8 7.2" />
                  </svg>
                </span>
                <span>{t('profilTitle')}</span>
              </div>

              <div className="acc-card-body">
                <div className="acc-profile-top">
                  <div className="acc-avatar acc-avatar-anim" aria-hidden="true">
                    <svg width="52" height="52" viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="12" cy="8" r="4.2" />
                      <path d="M4.5 20.2c0-4 3.4-6.8 7.5-6.8s7.5 2.8 7.5 6.8" />
                    </svg>
                  </div>
                  <div className="acc-profile-id">
                    <h3 className="acc-profile-name">{displayName}</h3>
                    <span className="acc-profile-role">{roleText}</span>
                  </div>
                </div>

                <Notice notice={profileNotice} onClose={() => setProfileNotice(null)} />

                {isEditing ? (
                  <form className="acc-edit-form acc-mode-reveal" onSubmit={saveProfile}>
                    <label className="acc-edit-field">
                      <span>{t('fieldName')}</span>
                      <input
                        type="text"
                        value={profileForm.nama_lengkap}
                        onChange={(e) => setProfileForm((p) => ({ ...p, nama_lengkap: e.target.value }))}
                        placeholder={t('phName')}
                        maxLength={100}
                        required
                      />
                    </label>
                    <label className="acc-edit-field">
                      <span>{t('fieldEmail')}</span>
                      <input
                        type="email"
                        value={profileForm.email}
                        onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                        placeholder={t('phEmail')}
                        maxLength={150}
                      />
                    </label>
                    <label className="acc-edit-field">
                      <span>{t('fieldInstansi')}</span>
                      <input
                        type="text"
                        value={profileForm.instansi}
                        onChange={(e) => setProfileForm((p) => ({ ...p, instansi: e.target.value }))}
                        placeholder={t('phInstansi')}
                        maxLength={150}
                      />
                    </label>
                    <div className="acc-edit-actions">
                      <button type="submit" className="acc-btn-solid" disabled={isSavingProfile}>
                        <Save size={15} />
                        <span>{isSavingProfile ? t('pwSaving') : t('saveProfile')}</span>
                      </button>
                      <button
                        type="button"
                        className="acc-btn-outline"
                        onClick={cancelEdit}
                        disabled={isSavingProfile}
                      >
                        {t('cancel')}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="acc-mode-reveal">
                    <ul className="acc-info-list">
                      <li style={{ '--info-idx': 0 }}>
                        <Mail size={18} className="acc-info-icon" />
                        <span>{profile?.email || (isPimpinanRole ? 'pimpinan@kemenag.go.id' : 'admin@kemenag.go.id')}</span>
                      </li>
                      <li style={{ '--info-idx': 1 }}>
                        <Landmark size={18} className="acc-info-icon" />
                        <span>{profile?.instansi || 'Kementerian Agama RI'}</span>
                      </li>
                      <li style={{ '--info-idx': 2 }}>
                        <CalendarDays size={18} className="acc-info-icon" />
                        <span>
                          {t('lastLogin')}: {formatLastLogin(profile?.last_login)}
                        </span>
                      </li>
                    </ul>

                    <div className="acc-profile-footer">
                      <button type="button" className="acc-btn-outline" onClick={startEdit}>
                        <Pencil size={15} />
                        <span>{t('editProfile')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ---------- Ubah Kata Sandi ---------- */}
            <div className="acc-card acc-card-top-accent acc-card-password">
              <div className="acc-card-head">
                <span className="acc-head-icon acc-head-icon-lock">
                  <Lock size={19} strokeWidth={2.4} />
                </span>
                <span>{t('pwTitle')}</span>
              </div>

              <form className="acc-card-body acc-pw-form" onSubmit={savePassword} noValidate>
                <Notice notice={pwNotice} onClose={() => setPwNotice(null)} />

                <PasswordField
                  id="acc-pw-old"
                  label={t('pwOld')}
                  placeholder={t('phPwOld')}
                  value={pw.lama}
                  onChange={(e) => setPw((p) => ({ ...p, lama: e.target.value }))}
                  shown={pwShown.lama}
                  onToggle={() => setPwShown((s) => ({ ...s, lama: !s.lama }))}
                  autoComplete="current-password"
                />
                <PasswordField
                  id="acc-pw-new"
                  label={t('pwNew')}
                  placeholder={t('phPwNew')}
                  value={pw.baru}
                  onChange={(e) => setPw((p) => ({ ...p, baru: e.target.value }))}
                  shown={pwShown.baru}
                  onToggle={() => setPwShown((s) => ({ ...s, baru: !s.baru }))}
                  autoComplete="new-password"
                />
                <PasswordField
                  id="acc-pw-confirm"
                  label={t('pwConfirm')}
                  placeholder={t('phPwConfirm')}
                  value={pw.konfirmasi}
                  onChange={(e) => setPw((p) => ({ ...p, konfirmasi: e.target.value }))}
                  shown={pwShown.konfirmasi}
                  onToggle={() => setPwShown((s) => ({ ...s, konfirmasi: !s.konfirmasi }))}
                  autoComplete="new-password"
                />

                <div className="acc-pw-actions">
                  <button type="submit" className="acc-btn-solid acc-btn-pw-submit" disabled={isSavingPw}>
                    <Lock size={15} />
                    <span>{isSavingPw ? t('pwSaving') : t('pwSave')}</span>
                  </button>
                </div>
              </form>
            </div>
          </section>

          {/* ===================== ROW 2: PREFERENSI AKUN ===================== */}
          <section className="acc-card acc-pref-card acc-card-prefs">
            <div className="acc-card-head">
              <span className="acc-head-icon acc-head-icon-gear">
                <Settings size={19} strokeWidth={2.3} />
              </span>
              <span>{t('prefTitle')}</span>
            </div>

            <form className="acc-pref-body" onSubmit={savePreferences}>
              <div className="acc-pref-left">
                <div className="acc-pref-row">
                  <label htmlFor="acc-pref-bahasa">{t('prefLanguage')}</label>
                  <div className="acc-select-wrap">
                    <select
                      id="acc-pref-bahasa"
                      value="id"
                      onChange={(e) => setPrefForm((p) => ({ ...p, bahasa: e.target.value }))}
                    >
                      <option value="id">{t('langId')}</option>
                    </select>
                    <ChevronDown size={14} className="acc-select-chev" />
                  </div>
                </div>

                <div className="acc-pref-row">
                  <label htmlFor="acc-pref-tema">{t('prefTheme')}</label>
                  <div className="acc-select-wrap">
                    <select
                      id="acc-pref-tema"
                      value={prefForm.tema}
                      onChange={(e) => setPrefForm((p) => ({ ...p, tema: e.target.value }))}
                    >
                      <option value="terang">{t('themeLight')}</option>
                      <option value="gelap">{t('themeDark')}</option>
                    </select>
                    <ChevronDown size={14} className="acc-select-chev" />
                  </div>
                </div>

                <div className="acc-pref-row">
                  <label htmlFor="acc-pref-perpage">{t('prefPerPage')}</label>
                  <div className="acc-select-wrap">
                    <select
                      id="acc-pref-perpage"
                      value={prefForm.perHalaman}
                      onChange={(e) => setPrefForm((p) => ({ ...p, perHalaman: Number(e.target.value) }))}
                    >
                      {PER_PAGE_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n} {t('dataUnit')}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="acc-select-chev" />
                  </div>
                </div>

                <Notice notice={prefNotice} onClose={() => setPrefNotice(null)} />

                <div className="acc-pref-actions">
                  <button
                    type="submit"
                    className="acc-btn-solid"
                    disabled={isSavingPref}
                  >
                    <Save size={15} />
                    <span>{isSavingPref ? t('pwSaving') : t('prefSave')}</span>
                  </button>
                </div>
              </div>

              <div className="acc-pref-right">
                <Info size={18} className="acc-pref-info-icon" />
                <span>{t('prefNote')}</span>
              </div>
            </form>
          </section>

          {/* ===================== ROW 3: PIN PEMULIHAN (LUPA PASSWORD) ===================== */}
          <section className="acc-card acc-pref-card acc-card-prefs" style={{ marginTop: '20px' }}>
            <div className="acc-card-head" style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="acc-head-icon acc-head-icon-lock">
                  <KeyRound size={19} strokeWidth={2.3} />
                </span>
                <span>{t('pinTitle')}</span>
              </div>
              <span
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: profile?.has_recovery_pin ? '#ECFDF5' : '#FEF3C7',
                  color: profile?.has_recovery_pin ? '#065F46' : '#92400E',
                  border: profile?.has_recovery_pin ? '1px solid #A7F3D0' : '1px solid #FDE68A'
                }}
              >
                {profile?.has_recovery_pin ? t('pinActive') : t('pinUnset')}
              </span>
            </div>

            {revealedPin ? (
              <div className="acc-pref-body" style={{ gridTemplateColumns: '1fr' }}>
                <div className="acc-pin-reveal-box" role="status">
                  <div className="acc-pin-reveal-head">
                    <CheckCircle2 size={19} />
                    <span>{t('pinRevealTitle')}</span>
                  </div>
                  <p className="acc-pin-reveal-desc">{t('pinRevealDesc')}</p>
                  <div className="acc-pin-reveal-code">{revealedPin}</div>
                  <div className="acc-pin-reveal-actions">
                    <button
                      type="button"
                      className="acc-btn-outline"
                      onClick={handleCopyRevealedPin}
                    >
                      {pinCopied ? <Check size={15} /> : <Copy size={15} />}
                      <span>{pinCopied ? t('pinCopiedBtn') : t('pinCopyBtn')}</span>
                    </button>
                    <button
                      type="button"
                      className="acc-btn-solid"
                      onClick={handleDownloadPinBackup}
                    >
                      <Download size={15} />
                      <span>{t('pinDownloadBtn')}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    className="acc-pin-reveal-close-link"
                    onClick={() => {
                      setRevealedPin('');
                      setPinCopied(false);
                    }}
                  >
                    {t('pinCloseReveal')}
                  </button>
                </div>
              </div>
            ) : (
              <form className="acc-pref-body" onSubmit={saveRecoveryPin} noValidate>
                <div className="acc-pref-left">
                  <Notice notice={pinNotice} onClose={() => setPinNotice(null)} />

                  <PasswordField
                    id="acc-pin-current-pw"
                    label={t('pinCurrentPw')}
                    placeholder={t('phPinCurrentPw')}
                    value={pinForm.currentPw}
                    onChange={(e) => setPinForm((p) => ({ ...p, currentPw: e.target.value }))}
                    shown={pinShown.currentPw}
                    onToggle={() => setPinShown((s) => ({ ...s, currentPw: !s.currentPw }))}
                    autoComplete="current-password"
                  />

                  <div className="acc-pw-row">
                    <label htmlFor="acc-pin-new" className="acc-pw-label">
                      {t('pinNew')}
                    </label>
                    <div className="acc-pin-input-row">
                      <div className="acc-pw-input-wrap">
                        <input
                          id="acc-pin-new"
                          type={pinShown.pinBaru ? 'text' : 'password'}
                          value={pinForm.pinBaru}
                          onChange={(e) => setPinForm((p) => ({ ...p, pinBaru: e.target.value }))}
                          placeholder={t('phPinNew')}
                          autoComplete="off"
                        />
                        <button
                          type="button"
                          className="acc-pw-eye"
                          onClick={() => setPinShown((s) => ({ ...s, pinBaru: !s.pinBaru }))}
                          tabIndex={-1}
                          aria-label={pinShown.pinBaru ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                        >
                          {pinShown.pinBaru ? <Eye size={17} /> : <EyeOff size={17} />}
                        </button>
                      </div>
                      <button
                        type="button"
                        className="acc-btn-generate-pin"
                        onClick={handleGeneratePin}
                        disabled={isSavingPin}
                      >
                        <Sparkles size={14} />
                        <span>{t('pinGenerateBtn')}</span>
                      </button>
                    </div>
                  </div>

                  <PasswordField
                    id="acc-pin-confirm"
                    label={t('pinConfirm')}
                    placeholder={t('phPinConfirm')}
                    value={pinForm.pinKonfirmasi}
                    onChange={(e) => setPinForm((p) => ({ ...p, pinKonfirmasi: e.target.value }))}
                    shown={pinShown.pinKonfirmasi}
                    onToggle={() => setPinShown((s) => ({ ...s, pinKonfirmasi: !s.pinKonfirmasi }))}
                    autoComplete="off"
                  />

                  <div className="acc-pref-actions">
                    <button type="submit" className="acc-btn-solid" disabled={isSavingPin}>
                      <KeyRound size={15} />
                      <span>{isSavingPin ? t('pwSaving') : t('pinSave')}</span>
                    </button>
                  </div>
                </div>

                <div className="acc-pref-right">
                  <Info size={18} className="acc-pref-info-icon" />
                  <span>{t('pinHint')}</span>
                </div>
              </form>
            )}
          </section>
        </>
      )}
    </div>
  );
}
