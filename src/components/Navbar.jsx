// src/components/Navbar.jsx
import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { Menu, X, ChevronDown } from 'lucide-react';
import garudaRiImg from '../assets/garuda-hd-clean.png';

const Navbar = ({ currentPath = '/', navigate }) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileLoginOpen, setMobileLoginOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [pillStyle, setPillStyle] = useState({ left: 0, width: 0, opacity: 0 });
  const dropdownRef = useRef(null);
  const drawerRef = useRef(null);
  const homeRef = useRef(null);
  const dashRef = useRef(null);
  const predRef = useRef(null);

  const isHome = currentPath === '/' || currentPath === '';
  const isDashboardOrDetail = currentPath.startsWith('/dashboard') || currentPath.startsWith('/agama');
  const isPrediction = currentPath.startsWith('/prediksi');
  const isKritikSaran = currentPath.startsWith('/kritik-saran');

  const updatePillPosition = useCallback(() => {
    const activeEl = isHome
      ? homeRef.current
      : isDashboardOrDetail
        ? dashRef.current
        : isPrediction
          ? predRef.current
          : null;

    if (activeEl) {
      setPillStyle({
        left: activeEl.offsetLeft,
        width: activeEl.offsetWidth,
        opacity: 1
      });
    } else {
      setPillStyle((prev) => ({ ...prev, opacity: 0 }));
    }
  }, [isHome, isDashboardOrDetail, isPrediction]);

  useLayoutEffect(() => {
    updatePillPosition();
  }, [updatePillPosition]);

  useEffect(() => {
    window.addEventListener('resize', updatePillPosition);
    const handleScroll = () => setIsScrolled(window.scrollY > 10);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('resize', updatePillPosition);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [updatePillPosition]);

  // Close menus when clicking outside or pressing Escape
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
      if (drawerRef.current && !drawerRef.current.contains(event.target)) {
        setDrawerOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
        setDrawerOpen(false);
      }
    };

    if (dropdownOpen || drawerOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen, drawerOpen]);

  const handleNav = (e, path) => {
    e.preventDefault();
    setDrawerOpen(false);
    setDropdownOpen(false);
    setMobileLoginOpen(false);
    if (navigate) {
      navigate(path);
    } else {
      window.location.hash = path;
    }
  };

  return (
    <header className={`navbar-kemenag ${isScrolled ? 'is-scrolled' : ''}`} ref={drawerRef}>
      <div className="container navbar-inner-kemenag">
        {/* Brand Emblem & Title */}
        <a href="#/" onClick={(e) => handleNav(e, '/')} className="brand-kemenag">
          <img
            src={garudaRiImg}
            alt="Garuda Pancasila"
            className="brand-garuda-icon"
          />
          <div className="brand-titles">
            <span className="brand-title-main">
              Sistem Informasi Analitik Data
            </span>
            <span className="brand-subtitle-tag">
              Kependudukan Berdasarkan Agama dan Rumah Ibadah di Indonesia
            </span>
          </div>
        </a>

        {/* Right Controls: Desktop Links + Login Dropdown + Hamburger Toggle */}
        <div className="navbar-right-group">
          <nav className="nav-actions-kemenag desktop-only">
            <div className="nav-links-track">
              <span
                className="nav-sliding-pill"
                aria-hidden="true"
                style={{
                  width: `${pillStyle.width}px`,
                  transform: `translateX(${pillStyle.left}px)`,
                  opacity: pillStyle.opacity
                }}
              />
              <a
                ref={homeRef}
                href="#/"
                onClick={(e) => handleNav(e, '/')}
                className={`nav-pill-btn ${isHome ? 'nav-pill-active' : 'nav-pill-inactive'}`}
              >
                <span>Beranda</span>
              </a>

              <a
                ref={dashRef}
                href="#/dashboard"
                onClick={(e) => handleNav(e, '/dashboard')}
                className={`nav-pill-btn ${isDashboardOrDetail ? 'nav-pill-active' : 'nav-pill-inactive'}`}
              >
                <span>Dashboard</span>
              </a>

              <a
                ref={predRef}
                href="#/prediksi"
                onClick={(e) => handleNav(e, '/prediksi')}
                className={`nav-pill-btn ${isPrediction ? 'nav-pill-active' : 'nav-pill-inactive'}`}
              >
                <span>Prediksi</span>
              </a>
            </div>

            {/* Login Dropdown Container */}
            <div className="nav-login-dropdown-wrapper" ref={dropdownRef}>
              <button
                type="button"
                className={`nav-btn-login ${dropdownOpen ? 'nav-btn-login-active' : ''}`}
                title="Pilihan Akses Masuk Sistem"
                onClick={() => {
                  setDropdownOpen((prev) => !prev);
                  setDrawerOpen(false);
                }}
                aria-haspopup="true"
                aria-expanded={dropdownOpen}
              >
                <span>Login</span>
                <ChevronDown
                  size={14}
                  strokeWidth={2.4}
                  className={`login-chevron ${dropdownOpen ? 'open' : ''}`}
                />
              </button>

              <div
                className={`login-dropdown-menu ${dropdownOpen ? 'is-open' : ''}`}
                role="menu"
                aria-label="Menu Pilihan Login"
                aria-hidden={!dropdownOpen}
              >
                <div className="login-dropdown-beak" aria-hidden="true" />
                <a
                  href="#/admin?role=admin"
                  onClick={(e) => handleNav(e, '/admin?role=admin')}
                  className="login-dropdown-item"
                  role="menuitem"
                  tabIndex={dropdownOpen ? 0 : -1}
                >
                  <span className="login-dropdown-label">Login Admin</span>
                </a>
                <a
                  href="#/admin?role=pimpinan"
                  onClick={(e) => handleNav(e, '/admin?role=pimpinan')}
                  className="login-dropdown-item"
                  role="menuitem"
                  tabIndex={dropdownOpen ? 0 : -1}
                >
                  <span className="login-dropdown-label">Login Pimpinan</span>
                </a>
              </div>
            </div>
          </nav>

          {/* Mobile Hamburger Toggle (hidden on desktop) */}
          <button
            type="button"
            className="mobile-menu-toggle"
            onClick={() => {
              setDrawerOpen((prev) => !prev);
              setDropdownOpen(false);
            }}
            aria-label={drawerOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={drawerOpen}
          >
            {drawerOpen ? <X size={21} color="#ffffff" /> : <Menu size={21} color="#ffffff" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {drawerOpen && (
        <div className="mobile-nav-drawer">
          <a
            href="#/"
            onClick={(e) => handleNav(e, '/')}
            className={`mobile-nav-item ${isHome ? 'active' : ''}`}
          >
            <span>Beranda</span>
          </a>
          <a
            href="#/dashboard"
            onClick={(e) => handleNav(e, '/dashboard')}
            className={`mobile-nav-item ${isDashboardOrDetail ? 'active' : ''}`}
          >
            <span>Dashboard</span>
          </a>
          <a
            href="#/prediksi"
            onClick={(e) => handleNav(e, '/prediksi')}
            className={`mobile-nav-item ${isPrediction ? 'active' : ''}`}
          >
            <span>Prediksi</span>
          </a>
          <a
            href="#/kritik-saran"
            onClick={(e) => handleNav(e, '/kritik-saran')}
            className={`mobile-nav-item ${isKritikSaran ? 'active' : ''}`}
          >
            <span>Kritik dan Saran</span>
          </a>

          {/* Mobile Login Dropdown Accordion */}
          <div className="mobile-login-accordion">
            <button
              type="button"
              className="mobile-nav-item login"
              onClick={() => setMobileLoginOpen((prev) => !prev)}
              aria-expanded={mobileLoginOpen}
            >
              <span>Login</span>
              <ChevronDown
                size={16}
                strokeWidth={2.3}
                style={{
                  transform: mobileLoginOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 0.2s ease'
                }}
              />
            </button>
            {mobileLoginOpen && (
              <div className="mobile-login-submenu">
                <a
                  href="#/admin?role=admin"
                  onClick={(e) => handleNav(e, '/admin?role=admin')}
                  className="mobile-login-subitem"
                >
                  Login Admin
                </a>
                <a
                  href="#/admin?role=pimpinan"
                  onClick={(e) => handleNav(e, '/admin?role=pimpinan')}
                  className="mobile-login-subitem"
                >
                  Login Pimpinan
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
