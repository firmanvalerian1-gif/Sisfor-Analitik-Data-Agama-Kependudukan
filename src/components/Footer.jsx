
// src/components/Footer.jsx
import garudaRiImg from '../assets/garuda-hd-clean.png';

const Footer = ({ navigate }) => {
  const handleNav = (e, path) => {
    e.preventDefault();
    if (navigate) {
      navigate(path);
    } else {
      window.location.hash = path;
    }
  };

  return (
    <footer className="footer-national-green">
      <div className="container footer-content-row">
        {/* Left: Garuda Emblem & System Identity (matching header) */}
        <a href="#/" onClick={(e) => handleNav(e, '/')} className="footer-brand-wrap">
          <img
            src={garudaRiImg}
            alt="Garuda Pancasila"
            className="footer-garuda-icon"
          />
          <div className="footer-brand-text">
            <div className="footer-title-primary">
              Sistem Informasi Analitik Data
            </div>
            <div className="footer-title-secondary">
              Kependudukan Berdasarkan Agama dan Rumah Ibadah di Indonesia
            </div>
          </div>
        </a>

        {/* Center / Navigation Links */}
        <nav className="footer-nav-links">
          <a href="#/" onClick={(e) => handleNav(e, '/')} className="footer-link">
            Beranda
          </a>
          <a href="#/dashboard" onClick={(e) => handleNav(e, '/dashboard')} className="footer-link">
            Dashboard
          </a>
          <a href="#/prediksi" onClick={(e) => handleNav(e, '/prediksi')} className="footer-link">
            Prediksi
          </a>
        </nav>

        {/* Right / Copyright */}
        <div className="footer-copyright-text">
          &copy; 2025. Semua Hak Dilindungi.
        </div>
      </div>
    </footer>
  );
};

export default Footer;
