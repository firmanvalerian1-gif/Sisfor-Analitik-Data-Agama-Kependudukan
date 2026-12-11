// src/pages/admin/AdminLoginPage.jsx
import { useState, useRef, useEffect } from 'react';
import { adminService } from '../../services/adminService';
import {
  Lock,
  User,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  LogIn,
  Check,
  KeyRound,
  CheckCircle2
} from 'lucide-react';
import garudaCleanImg from '../../assets/garuda-hd-clean.png';
import pimpinanMonasScenery from '../../assets/pimpinan-monas-scenery.png';
import indonesiaSvgPaths from '../../data/indonesiaSvgPaths.json';

export default function AdminLoginPage({ onLoginSuccess, navigate }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loginSuccessNotice, setLoginSuccessNotice] = useState('');
  const [isLocked, setIsLocked] = useState(false);

  // Forgot password states (PIN Pemulihan tanpa email, terpisah per peran)
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [resetUsername, setResetUsername] = useState('');
  const [recoveryPin, setRecoveryPin] = useState('');
  const [showRecoveryPin, setShowRecoveryPin] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetErrorMsg, setResetErrorMsg] = useState('');
  const [resetSuccessMsg, setResetSuccessMsg] = useState('');

  // Animation states
  const [switchPhase, setSwitchPhase] = useState('initial-enter'); // 'initial-enter' | 'idle' | 'exit-left' | 'exit-right' | 'enter-left' | 'enter-right'
  const [cardKey, setCardKey] = useState(0);
  const [isShaking, setIsShaking] = useState(false);
  const [successUser, setSuccessUser] = useState(null);
  const [isExitingToDashboard, setIsExitingToDashboard] = useState(false);
  const timersRef = useRef([]);
  const leftPanelRef = useRef(null);
  const cardRef = useRef(null);

  useEffect(() => {
    const initialId = setTimeout(() => {
      setSwitchPhase((prev) => (prev === 'initial-enter' ? 'idle' : prev));
    }, 550);
    timersRef.current.push(initialId);

    return () => {
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const scheduleTimer = (fn, ms) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };

  // Check role parameter from hash query: #/admin?role=pimpinan or #/admin?role=admin
  const hash = window.location.hash || '';
  const queryString = hash.includes('?') ? hash.split('?')[1] : '';
  const searchParams = new URLSearchParams(queryString);
  const targetRole = searchParams.get('role');
  const isPimpinan = targetRole === 'pimpinan';

  const triggerShake = () => {
    setIsShaking(false);
    requestAnimationFrame(() => {
      setIsShaking(true);
      scheduleTimer(() => setIsShaking(false), 480);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading || successUser) return;

    if (!username.trim() || !password) {
      setErrorMsg('Harap isi username dan kata sandi.');
      triggerShake();
      return;
    }

    setIsLoading(true);
    setErrorMsg('');
    setLoginSuccessNotice('');
    setIsLocked(false);

    try {
      const res = await adminService.login(username.trim(), password);
      if (res.success && res.user) {
        setIsLoading(false);
        setSuccessUser(res.user);
        scheduleTimer(() => {
          setIsExitingToDashboard(true);
        }, 820);
        scheduleTimer(() => {
          onLoginSuccess(res.user);
        }, 1080);
        return;
      }
      setErrorMsg(res.message || 'Gagal masuk ke sistem.');
      triggerShake();
      setIsLoading(false);
    } catch (err) {
      console.error('Login error:', err);
      setErrorMsg(err.message || 'Gagal masuk ke sistem.');
      if (err.code === 'ACCOUNT_LOCKED' || err.status === 403) {
        setIsLocked(true);
      }
      triggerShake();
      setIsLoading(false);
    }
  };

  const isBusySwitching =
    switchPhase === 'exit-left' ||
    switchPhase === 'exit-right' ||
    switchPhase === 'enter-left' ||
    switchPhase === 'enter-right';

  const switchRoleWithAnimation = (nextRole) => {
    if (isBusySwitching || isLoading || successUser) return;

    const exitClass = nextRole === 'pimpinan' ? 'exit-right' : 'exit-left';
    const enterClass = nextRole === 'pimpinan' ? 'enter-left' : 'enter-right';

    setSwitchPhase(exitClass);

    scheduleTimer(() => {
      setErrorMsg('');
      setLoginSuccessNotice('');
      setIsLocked(false);
      setIsForgotMode(false);
      setResetErrorMsg('');
      setResetSuccessMsg('');
      setPassword('');
      setShowPassword(false);

      const targetPath = `/admin?role=${nextRole}`;
      if (navigate) {
        navigate(targetPath);
      } else {
        window.location.hash = `#${targetPath}`;
      }

      setCardKey((k) => k + 1);
      setSwitchPhase(enterClass);

      scheduleTimer(() => {
        setSwitchPhase('idle');
      }, 460);
    }, 220);
  };

  const handleSwitchToAdmin = (e) => {
    e.preventDefault();
    switchRoleWithAnimation('admin');
  };

  const handleSwitchToPimpinan = (e) => {
    e.preventDefault();
    switchRoleWithAnimation('pimpinan');
  };

  const handleOpenForgotMode = () => {
    if (isBusySwitching || isLoading || successUser) return;
    const defaultRole = isPimpinan ? 'pimpinan' : 'admin';
    setErrorMsg('');
    setLoginSuccessNotice('');
    setIsLocked(false);
    setResetErrorMsg('');
    setResetSuccessMsg('');
    setResetUsername(username.trim() || defaultRole);
    setRecoveryPin('');
    setNewPassword('');
    setConfirmPassword('');
    setShowRecoveryPin(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setIsForgotMode(true);
  };

  const handleBackToLogin = () => {
    if (isResetting) return;
    setIsForgotMode(false);
    setResetErrorMsg('');
    setResetSuccessMsg('');
    setPassword('');
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (isResetting) return;
    setResetErrorMsg('');
    setResetSuccessMsg('');

    const activeRole = isPimpinan ? 'pimpinan' : 'admin';
    const u = resetUsername.trim();
    if (!u || !recoveryPin.trim() || !newPassword || !confirmPassword) {
      setResetErrorMsg('Semua kolom wajib diisi.');
      triggerShake();
      return;
    }

    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setResetErrorMsg('Kata sandi baru minimal 8 karakter (kombinasi huruf dan angka).');
      triggerShake();
      return;
    }

    if (newPassword !== confirmPassword) {
      setResetErrorMsg('Konfirmasi kata sandi tidak cocok.');
      triggerShake();
      return;
    }

    setIsResetting(true);
    try {
      const res = await adminService.forgotPassword({
        username: u,
        role: activeRole,
        recoveryPin: recoveryPin.trim(),
        newPassword,
        confirmPassword
      });
      if (res.success) {
        setResetSuccessMsg(
          res.message || `Kata sandi akun "${u}" berhasil diperbarui. Silakan masuk.`
        );
        setRecoveryPin('');
        setNewPassword('');
        setConfirmPassword('');
        scheduleTimer(() => {
          setIsForgotMode(false);
          setUsername(u);
          setPassword('');
          setLoginSuccessNotice(
            `Kata sandi akun "${u}" berhasil direset. Silakan masuk dengan kata sandi baru.`
          );
        }, 1250);
      } else {
        setResetErrorMsg(res.message || 'Gagal mereset kata sandi.');
        triggerShake();
      }
    } catch (err) {
      setResetErrorMsg(err.message || 'Gagal mereset kata sandi.');
      triggerShake();
    } finally {
      setIsResetting(false);
    }
  };

  const handleBackToPublic = () => {
    if (navigate) {
      navigate('/');
    } else {
      window.location.hash = '#/';
    }
  };

  const cardClasses = [
    'pimpinan-form-card',
    switchPhase !== 'idle' ? `is-${switchPhase}` : '',
    isShaking ? 'is-shaking' : '',
    successUser ? 'is-login-success' : ''
  ]
    .filter(Boolean)
    .join(' ');

  const handleLeftMouseMove = (e) => {
    if (!leftPanelRef.current) return;
    const rect = leftPanelRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const px = rect.width > 0 ? x / rect.width - 0.5 : 0;
    const py = rect.height > 0 ? y / rect.height - 0.5 : 0;
    leftPanelRef.current.style.setProperty('--lp-mx', `${x.toFixed(1)}px`);
    leftPanelRef.current.style.setProperty('--lp-my', `${y.toFixed(1)}px`);
    leftPanelRef.current.style.setProperty('--lp-px', px.toFixed(3));
    leftPanelRef.current.style.setProperty('--lp-py', py.toFixed(3));
  };

  const handleLeftMouseLeave = () => {
    if (!leftPanelRef.current) return;
    leftPanelRef.current.style.setProperty('--lp-px', '0');
    leftPanelRef.current.style.setProperty('--lp-py', '0');
  };

  const handleCardMouseMove = (e) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    cardRef.current.style.setProperty('--card-mx', `${x.toFixed(1)}px`);
    cardRef.current.style.setProperty('--card-my', `${y.toFixed(1)}px`);
  };

  return (
    <div
      className={`pimpinan-page-container ${!isPimpinan ? 'is-admin-mode' : ''} ${
        isExitingToDashboard ? 'is-exiting-dashboard' : ''
      }`}
    >
      <div className="pimpinan-split-layout">
        {/* ========================================================
            BAGIAN KIRI: PANEL IDENTITAS SISTEM (55% Lebar Layar)
            ======================================================== */}
        <section
          ref={leftPanelRef}
          className="pimpinan-left-panel"
          aria-label="Identitas Sistem Informasi"
          onMouseMove={handleLeftMouseMove}
          onMouseLeave={handleLeftMouseLeave}
        >
          {/* Ambient Top Decorative Corner Waves */}
          <div className="pimpinan-ambient-curve-1" aria-hidden="true" />
          <div className="pimpinan-ambient-curve-2" aria-hidden="true" />

          <div className="admin-left-aurora" aria-hidden="true" />
          <div className="admin-left-beam" aria-hidden="true" />
          <div className="admin-monas-flame-glow" aria-hidden="true" />
          <div className="admin-login-particles" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
              <span key={idx} className={`admin-login-mote mote-${idx}`} />
            ))}
          </div>

          {/* Clean Monas Tower & City Scenery placed on the right side without text */}
          <div
            className="pimpinan-monas-layer"
            style={{ backgroundImage: `url(${pimpinanMonasScenery})` }}
            aria-hidden="true"
          />

          {/* Transparent Indonesia Map Overlay */}
          <div className="pimpinan-map-overlay" aria-hidden="true">
            <svg
              viewBox="15 20 550 210"
              preserveAspectRatio="xMidYMid meet"
              className="pimpinan-map-svg"
            >
              {indonesiaSvgPaths.map((item, idx) => (
                <path
                  key={`${item.id ?? 'path'}-${idx}`}
                  d={item.path}
                  fill="rgba(255, 255, 255, 0.30)"
                  stroke="rgba(255, 255, 255, 0.48)"
                  strokeWidth="0.55"
                />
              ))}
              <g className="admin-login-map-nodes" aria-hidden="true">
                {/* Curved data-network arcs connecting Indonesian archipelago */}
                <path
                  d="M78 76 Q 130 135, 185 174"
                  className="admin-map-arc"
                  style={{ animationDelay: '0s' }}
                />
                <path
                  d="M185 174 Q 222 126, 266 108"
                  className="admin-map-arc"
                  style={{ animationDelay: '0.4s' }}
                />
                <path
                  d="M266 108 Q 312 96, 356 120"
                  className="admin-map-arc"
                  style={{ animationDelay: '0.8s' }}
                />
                <path
                  d="M356 120 Q 422 104, 486 132"
                  className="admin-map-arc"
                  style={{ animationDelay: '1.2s' }}
                />
                <path
                  d="M185 174 Q 275 182, 356 120"
                  className="admin-map-arc is-secondary"
                  style={{ animationDelay: '1.6s' }}
                />
                {[
                  { cx: 78, cy: 76, delay: '0s', gold: false },
                  { cx: 185, cy: 174, delay: '0.45s', gold: true },
                  { cx: 266, cy: 108, delay: '0.9s', gold: false },
                  { cx: 356, cy: 120, delay: '1.35s', gold: false },
                  { cx: 486, cy: 132, delay: '1.8s', gold: true }
                ].map((node, idx) => (
                  <g key={idx}>
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r="9"
                      fill={node.gold ? 'rgba(251, 191, 36, 0.36)' : 'rgba(52, 211, 153, 0.38)'}
                      className="admin-map-node-ring"
                      style={{ animationDelay: node.delay }}
                    />
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r="5.5"
                      fill={node.gold ? 'rgba(251, 191, 36, 0.45)' : 'rgba(110, 231, 183, 0.45)'}
                      className="admin-map-node-ring is-inner"
                      style={{ animationDelay: node.delay }}
                    />
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r="2.9"
                      fill={node.gold ? '#FDE68A' : '#A7F3D0'}
                    />
                  </g>
                ))}
              </g>
            </svg>
          </div>

          {/* Panel Foreground Content */}
          <div className="pimpinan-left-content">
            {/* Logo Garuda & Tulisan Republik Indonesia */}
            <header className="pimpinan-ri-header">
              <img
                src={garudaCleanImg}
                alt="Garuda Pancasila"
                className="pimpinan-garuda-logo"
              />
              <div className="pimpinan-ri-divider-v" aria-hidden="true" />
              <div className="pimpinan-ri-text">
                <span>Republik</span>
                <span>Indonesia</span>
              </div>
            </header>

            {/* Title, Subtitle, Accent Line, and Slogan */}
            <div className="pimpinan-left-text-block">
              <h1 className="pimpinan-hero-title">
                Sistem Informasi Analitik Data
                <br />
                Kependudukan
              </h1>
              <p className="pimpinan-hero-subtitle">
                Berdasarkan Agama dan Rumah Ibadah di Indonesia
              </p>

              <div className="pimpinan-accent-line" aria-hidden="true" />

              <p className="pimpinan-hero-slogan">
                Data Akurat, Analisis Mendalam,
                <br />
                untuk Indonesia yang Harmonis
              </p>
            </div>

            {/* Public Back Shortcut */}
            <div className="pimpinan-left-footer-action">
              <button
                type="button"
                className="btn-pimpinan-back-public"
                onClick={handleBackToPublic}
              >
                <ArrowLeft size={16} /> Kembali ke Beranda Publik
              </button>
            </div>
          </div>
        </section>

        {/* ========================================================
            BAGIAN KANAN: FORM CARD LOGIN (45% Lebar Layar)
            - Mode Pimpinan: Login Pimpinan
            - Mode Admin: Login Admin (Sesuai Referensi)
            ======================================================== */}
        <section
          className="pimpinan-right-panel"
          aria-label={isPimpinan ? 'Form Login Pimpinan' : 'Form Login Admin'}
        >
          <div
            ref={cardRef}
            className={cardClasses}
            onMouseMove={handleCardMouseMove}
          >
            <span className="admin-login-card-spotlight" aria-hidden="true" />
            {successUser ? (
              <div className="login-success-stage" role="status" aria-live="polite">
                <div className="login-success-ring-wrap">
                  <div className="login-success-pulse" aria-hidden="true" />
                  <div className="login-success-badge">
                    <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
                      <path
                        d="M9 18.5L15.2 24.5L27.5 11.5"
                        stroke="#FFFFFF"
                        strokeWidth="3.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="login-check-path"
                      />
                    </svg>
                  </div>
                </div>
                <h2 className="login-success-title">Login Berhasil!</h2>
                <p className="login-success-subtitle">
                  Selamat datang, <strong>{successUser.nama_lengkap || successUser.username}</strong>
                </p>
                <span className="login-success-role-pill">
                  <Check size={13} strokeWidth={2.5} />
                  <span>{successUser.role === 'pimpinan' ? 'Dashboard Pimpinan' : 'Panel Administrator'}</span>
                </span>
                <div className="login-success-progress-track" aria-hidden="true">
                  <div className="login-success-progress-fill" />
                </div>
                <span className="login-success-redirect-note">login sedang proses...</span>
              </div>
            ) : isForgotMode ? (
              <div key={`forgot-${cardKey}`} className="pimpinan-card-stagger">
                <div className="pimpinan-card-header">
                  <div className="pimpinan-card-icon-badge" aria-hidden="true">
                    <span className="admin-shield-halo" />
                    <div
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: '50%',
                        background: '#ECFDF5',
                        border: '1px solid #A7F3D0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <KeyRound size={26} color="#065F46" strokeWidth={2.2} />
                    </div>
                  </div>
                  <h2 className="pimpinan-card-title">
                    {isPimpinan ? 'Reset Password Pimpinan' : 'Reset Password Admin'}
                  </h2>
                  <p className="pimpinan-card-description">
                    {isPimpinan
                      ? 'Verifikasi akun Pimpinan menggunakan PIN Pemulihan'
                      : 'Verifikasi akun Administrator menggunakan PIN Pemulihan'}
                  </p>
                </div>

                {resetErrorMsg && (
                  <div className="admin-login-alert alert-danger" role="alert">
                    <AlertCircle size={18} className="alert-icon" />
                    <div className="alert-content">
                      <strong>Gagal Reset Kata Sandi</strong>
                      <p>{resetErrorMsg}</p>
                    </div>
                  </div>
                )}

                {resetSuccessMsg && (
                  <div className="admin-login-alert alert-success" role="status">
                    <CheckCircle2 size={18} className="alert-icon" />
                    <div className="alert-content">
                      <strong>Berhasil Disimpan</strong>
                      <p>{resetSuccessMsg}</p>
                    </div>
                  </div>
                )}

                <form onSubmit={handleResetSubmit} className="pimpinan-login-form pimpinan-reset-form">
                  <div className="pimpinan-reset-field-group">
                    <label htmlFor="reset-username-input" className="pimpinan-reset-label">
                      Username
                    </label>
                    <div className="pimpinan-input-wrapper">
                      <User size={17} className="pimpinan-field-icon" aria-hidden="true" />
                      <input
                        id="reset-username-input"
                        type="text"
                        autoComplete="username"
                        placeholder={isPimpinan ? 'pimpinan' : 'admin'}
                        value={resetUsername}
                        onChange={(e) => setResetUsername(e.target.value)}
                        disabled={isResetting}
                        required
                      />
                    </div>
                  </div>

                  <div className="pimpinan-reset-field-group">
                    <label htmlFor="reset-pin-input" className="pimpinan-reset-label">
                      PIN Pemulihan
                    </label>
                    <div className="pimpinan-input-wrapper">
                      <KeyRound size={17} className="pimpinan-field-icon" aria-hidden="true" />
                      <input
                        id="reset-pin-input"
                        type={showRecoveryPin ? 'text' : 'password'}
                        autoComplete="off"
                        placeholder="Masukkan PIN Pemulihan"
                        value={recoveryPin}
                        onChange={(e) => setRecoveryPin(e.target.value)}
                        disabled={isResetting}
                        required
                      />
                      <button
                        type="button"
                        className="pimpinan-password-toggle-btn"
                        onClick={() => setShowRecoveryPin((s) => !s)}
                        tabIndex="-1"
                        aria-label={showRecoveryPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                      >
                        {showRecoveryPin ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                    <p className="pimpinan-reset-pin-warning">
                      <AlertCircle size={13} aria-hidden="true" />
                      <span>Jangan membagikan PIN Pemulihan ini kepada siapa pun.</span>
                    </p>
                  </div>

                  <div className="pimpinan-reset-field-group">
                    <label htmlFor="reset-newpw-input" className="pimpinan-reset-label">
                      Password Baru
                    </label>
                    <div className="pimpinan-input-wrapper">
                      <Lock size={17} className="pimpinan-field-icon" aria-hidden="true" />
                      <input
                        id="reset-newpw-input"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Minimal 8 karakter (huruf & angka)"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        disabled={isResetting}
                        required
                      />
                      <button
                        type="button"
                        className="pimpinan-password-toggle-btn"
                        onClick={() => setShowNewPassword((s) => !s)}
                        tabIndex="-1"
                        aria-label={showNewPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      >
                        {showNewPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>

                  <div className="pimpinan-reset-field-group">
                    <label htmlFor="reset-confirmpw-input" className="pimpinan-reset-label">
                      Konfirmasi Password
                    </label>
                    <div className="pimpinan-input-wrapper">
                      <Lock size={17} className="pimpinan-field-icon" aria-hidden="true" />
                      <input
                        id="reset-confirmpw-input"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Ulangi password baru"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        disabled={isResetting}
                        required
                      />
                      <button
                        type="button"
                        className="pimpinan-password-toggle-btn"
                        onClick={() => setShowConfirmPassword((s) => !s)}
                        tabIndex="-1"
                        aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                      >
                        {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className={`btn-pimpinan-submit ${isResetting ? 'is-loading' : ''}`}
                    disabled={isResetting}
                  >
                    {isResetting ? (
                      <span className="btn-loading-flex">
                        <span className="spinner-sm" /> Menyimpan...
                      </span>
                    ) : (
                      <>
                        <span>Simpan Password Baru</span>
                        <ArrowRight size={17} />
                      </>
                    )}
                  </button>
                </form>

                <div className="pimpinan-divider" role="separator">
                  <span>atau</span>
                </div>

                <button
                  type="button"
                  className="btn-admin-switch-user"
                  onClick={handleBackToLogin}
                  disabled={isResetting}
                >
                  <ArrowLeft size={17} />
                  <span>Kembali ke Halaman Login</span>
                </button>
              </div>
            ) : (
              <div
                key={cardKey}
                className={switchPhase.startsWith('enter-') ? 'pimpinan-card-stagger' : ''}
              >
                {/* Header Card: Ikon Diagram (Pimpinan) / Shield Gear (Admin) */}
                <div className="pimpinan-card-header">
                  <div className="pimpinan-card-icon-badge" aria-hidden="true">
                    <span className="admin-shield-halo" />
                    {isPimpinan ? (
                      <svg
                        width="76"
                        height="62"
                        viewBox="0 0 84 68"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        className="pimpinan-card-badge-svg"
                      >
                        <defs>
                          <linearGradient id="pimpBarGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#047857" />
                            <stop offset="100%" stopColor="#064E3B" />
                          </linearGradient>
                          <linearGradient id="pimpSwooshGrad" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="#064E3B" />
                            <stop offset="55%" stopColor="#047857" />
                            <stop offset="100%" stopColor="#10B981" />
                          </linearGradient>
                        </defs>
                        {/* Upper trend curve */}
                        <path
                          d="M25 29C28 20 35 15 47 13"
                          stroke="#047857"
                          strokeWidth="2.8"
                          strokeLinecap="round"
                          pathLength="100"
                          className="pimp-trend-arc"
                        />
                        {/* 3 Rising Analytics Bars */}
                        <rect x="21" y="30" width="9.5" height="20" rx="2" fill="url(#pimpBarGrad)" className="pimp-bar pimp-bar-1" />
                        <rect x="35" y="21" width="9.5" height="29" rx="2" fill="url(#pimpBarGrad)" className="pimp-bar pimp-bar-2" />
                        <rect x="49" y="10" width="10" height="40" rx="2" fill="url(#pimpBarGrad)" className="pimp-bar pimp-bar-3" />
                        {/* Orbital Swoosh Ring */}
                        <path
                          d="M60 22C71 23.5 76.5 29.5 74 36.5C70.5 46 49 55.5 28.5 56C12.5 56.4 6 49.5 10.5 39.5C7.5 49.5 16.5 53 31.5 51.5C49.5 49.8 67.5 41.2 70.5 33.5C72.2 29 68 24.5 60 22Z"
                          fill="url(#pimpSwooshGrad)"
                        />
                      </svg>
                    ) : (
                      <svg
                        width="64"
                        height="64"
                        viewBox="0 0 64 64"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        className="pimpinan-card-badge-svg"
                      >
                        <defs>
                          <linearGradient id="adminShieldGrad" x1="10" y1="6" x2="50" y2="56" gradientUnits="userSpaceOnUse">
                            <stop offset="0%" stopColor="#059669" />
                            <stop offset="55%" stopColor="#047857" />
                            <stop offset="100%" stopColor="#064E3B" />
                          </linearGradient>
                        </defs>
                        {/* Perisai Utama */}
                        <path
                          d="M29 6L49 14.5V30.5C49 43.2 40.5 52.2 29 57.5C17.5 52.2 9 43.2 9 30.5V14.5L29 6Z"
                          fill="url(#adminShieldGrad)"
                        />
                        {/* Siluet Pengguna Putih di Tengah Perisai */}
                        <circle cx="29" cy="24.5" r="5.6" fill="#FFFFFF" />
                        <path
                          d="M19.5 40.2C19.5 35.1 23.8 32 29 32C34.2 32 38.5 35.1 38.5 40.2C38.5 41.3 37.6 42.2 36.5 42.2H21.5C20.4 42.2 19.5 41.3 19.5 40.2Z"
                          fill="#FFFFFF"
                        />
                        {/* Ikon Roda Gigi di Sudut Kanan Bawah dengan Outline Putih */}
                        <g transform="translate(46, 45)">
                          <g className="admin-shield-gear-spin">
                            <circle r="7.2" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="3.2" />
                            <rect x="-1.9" y="-10" width="3.8" height="20" rx="1.1" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="2.8" strokeLinejoin="round" />
                            <rect x="-1.9" y="-10" width="3.8" height="20" rx="1.1" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="2.8" strokeLinejoin="round" transform="rotate(45)" />
                            <rect x="-1.9" y="-10" width="3.8" height="20" rx="1.1" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="2.8" strokeLinejoin="round" transform="rotate(90)" />
                            <rect x="-1.9" y="-10" width="3.8" height="20" rx="1.1" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="2.8" strokeLinejoin="round" transform="rotate(135)" />
                            <circle r="7.1" fill="#065F46" />
                            <rect x="-1.85" y="-9.8" width="3.7" height="19.6" rx="1" fill="#065F46" />
                            <rect x="-1.85" y="-9.8" width="3.7" height="19.6" rx="1" fill="#065F46" transform="rotate(45)" />
                            <rect x="-1.85" y="-9.8" width="3.7" height="19.6" rx="1" fill="#065F46" transform="rotate(90)" />
                            <rect x="-1.85" y="-9.8" width="3.7" height="19.6" rx="1" fill="#065F46" transform="rotate(135)" />
                            <circle r="3.4" fill="#FFFFFF" />
                          </g>
                        </g>
                      </svg>
                    )}
                  </div>
                  <h2 className="pimpinan-card-title">
                    {isPimpinan ? 'Login Pimpinan' : 'Login Admin'}
                  </h2>
                  <p className="pimpinan-card-description">
                    {isPimpinan
                      ? 'Masuk untuk mengakses dashboard dan laporan eksekutif'
                      : 'Masuk sebagai administrator untuk mengelola sistem'}
                  </p>
                </div>

                {/* Success Notification Alert */}
                {loginSuccessNotice && (
                  <div className="admin-login-alert alert-success" role="status">
                    <CheckCircle2 size={18} className="alert-icon" />
                    <div className="alert-content">
                      <strong>Kata Sandi Diperbarui</strong>
                      <p>{loginSuccessNotice}</p>
                    </div>
                  </div>
                )}

                {/* Error Notification Alert */}
                {errorMsg && (
                  <div
                    className={`admin-login-alert ${isLocked ? 'alert-danger-locked' : 'alert-danger'}`}
                    role="alert"
                  >
                    <AlertCircle size={20} className="alert-icon" />
                    <div className="alert-content">
                      <strong>{isLocked ? 'Akun Terkunci (15 Menit)' : 'Gagal Masuk'}</strong>
                      <p>{errorMsg}</p>
                    </div>
                  </div>
                )}

                {/* Form Input */}
                <form onSubmit={handleSubmit} className="pimpinan-login-form">
                  {/* Input Username atau Email / Username Admin */}
                  <div className="pimpinan-form-field">
                    <div className="pimpinan-input-wrapper">
                      <User size={18} className="pimpinan-field-icon" aria-hidden="true" />
                      <input
                        id="admin-username-input"
                        type="text"
                        autoComplete="username"
                        placeholder={isPimpinan ? 'Username atau Email' : 'Username'}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        disabled={isLoading || isBusySwitching}
                        required
                        aria-label={isPimpinan ? 'Username atau Email' : 'Username'}
                      />
                    </div>
                  </div>

                  {/* Input Password with Toggle */}
                  <div className="pimpinan-form-field">
                    <div className="pimpinan-input-wrapper">
                      <Lock size={18} className="pimpinan-field-icon" aria-hidden="true" />
                      <input
                        id="admin-password-input"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        disabled={isLoading || isBusySwitching}
                        required
                        aria-label="Password"
                      />
                      <button
                        type="button"
                        className="pimpinan-password-toggle-btn"
                        onClick={() => setShowPassword(!showPassword)}
                        tabIndex="-1"
                        aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    <div className="pimpinan-forgot-row">
                      <button
                        type="button"
                        className="pimpinan-forgot-link-btn"
                        onClick={handleOpenForgotMode}
                        disabled={isLoading || isBusySwitching}
                      >
                        Lupa password?
                      </button>
                    </div>
                  </div>

                  {/* Tombol Utama Masuk */}
                  <button
                    type="submit"
                    className={`btn-pimpinan-submit ${isLoading ? 'is-loading' : ''}`}
                    disabled={isLoading || isBusySwitching}
                  >
                    {isLoading ? (
                      <span className="btn-loading-flex">
                        <span className="spinner-sm" /> Memverifikasi...
                      </span>
                    ) : (
                      <>
                        <LogIn size={18} />
                        <span>Masuk</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Divider "atau" */}
                <div className="pimpinan-divider" role="separator">
                  <span>atau</span>
                </div>

                {/* Bagian Aksi / Akses Alternatif */}
                <button
                  type="button"
                  className="btn-admin-switch-user"
                  onClick={isPimpinan ? handleSwitchToAdmin : handleSwitchToPimpinan}
                  disabled={isLoading || isBusySwitching}
                  title={isPimpinan ? 'Beralih ke Login Admin' : 'Beralih kembali ke Login Pimpinan'}
                >
                  <ArrowLeft size={17} />
                  <span>{isPimpinan ? 'Kembali ke Login Admin' : 'Kembali ke Login Pimpinan'}</span>
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* ========================================================
          FOOTER HALAMAN
          ======================================================== */}
      <footer className="pimpinan-page-footer">
        <p>© 2026 Sistem Informasi Analitik Data Kependudukan. Republik Indonesia</p>
      </footer>
    </div>
  );
}


