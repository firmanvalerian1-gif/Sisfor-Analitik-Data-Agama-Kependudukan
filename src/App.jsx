// src/App.jsx
import { useState, useEffect } from 'react';
import { initData, getAvailableYears, subscribeDataUpdate } from './services/dataService';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import DashboardPage from './pages/DashboardPage';
import ReligionDetailPage from './pages/ReligionDetailPage';
import PredictionPage from './pages/PredictionPage';
import KritikSaranPage from './pages/KritikSaranPage';
import AdminPage from './pages/admin/AdminPage';
import garudaRiImg from './assets/garuda-hd-clean.png';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [currentRoute, setCurrentRoute] = useState(() => {
    const hash = window.location.hash.replace(/^#/, '');
    if (hash) return hash;
    const pathname = window.location.pathname || '/';
    if (pathname !== '/' && pathname !== '/index.html') {
      const normalized = `${pathname}${window.location.search || ''}`;
      window.history.replaceState(null, '', `/#${normalized}`);
      return normalized;
    }
    return '/';
  });

  const [path, queryString] = currentRoute.split('?');
  const queryParams = new URLSearchParams(queryString || '');
  const isAdminOrLoginRoute = path === '/admin' || path.startsWith('/admin') || path === '/login';

  const [shouldPlayEntrance] = useState(() => !prefersReducedMotion() && !isAdminOrLoginRoute);
  const [minIntroReady, setMinIntroReady] = useState(
    () => prefersReducedMotion() || isAdminOrLoginRoute
  );
  const [splashPhase, setSplashPhase] = useState(() =>
    prefersReducedMotion() || isAdminOrLoginRoute ? 'done' : 'entering'
  );

  // Minimum splash hold so the opening reveal is smooth instead of flashing
  useEffect(() => {
    if (minIntroReady) return undefined;
    const timer = window.setTimeout(() => {
      setMinIntroReady(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [minIntroReady]);

  // Trigger splash curtain exit once data and minimum splash duration are ready
  useEffect(() => {
    if (splashPhase !== 'entering') return undefined;
    if (loadError) {
      const errTimer = window.setTimeout(() => setSplashPhase('done'), 16);
      return () => window.clearTimeout(errTimer);
    }
    if (!isLoading && minIntroReady) {
      const exitTimer = window.setTimeout(() => setSplashPhase('exiting'), 16);
      return () => window.clearTimeout(exitTimer);
    }
    return undefined;
  }, [isLoading, loadError, minIntroReady, splashPhase]);

  // Unmount splash overlay after curtain exit animation completes
  useEffect(() => {
    if (splashPhase !== 'exiting') return undefined;
    const doneTimer = window.setTimeout(() => setSplashPhase('done'), 580);
    return () => window.clearTimeout(doneTimer);
  }, [splashPhase]);

  useEffect(() => {
    if (isAdminOrLoginRoute) return;
    let isMounted = true;
    async function loadBackendData(silent = false) {
      try {
        if (!silent) setIsLoading(true);
        setLoadError(null);
        await initData();
        if (isMounted) {
          setDataVersion((v) => v + 1);
        }
      } catch (err) {
        if (isMounted && !silent) {
          setLoadError(
            err.message || 'Tidak dapat terhubung ke server API. Pastikan server backend dan database MySQL aktif.'
          );
        }
      } finally {
        if (isMounted && !silent) {
          setIsLoading(false);
        }
      }
    }

    loadBackendData(false);
    const unsubscribe = subscribeDataUpdate(() => {
      loadBackendData(true);
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [isAdminOrLoginRoute]);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace(/^#/, '');
      setCurrentRoute(hash || '/');
      window.scrollTo(0, 0);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = (path) => {
    window.location.hash = path;
    window.scrollTo(0, 0);
  };

  // Admin and Login routes bypass public shell and load AdminPage
  if (isAdminOrLoginRoute) {
    return <AdminPage navigate={navigate} />;
  }

  const renderSplashOverlay = (phase) => (
    <div
      className={`app-splash-overlay ${phase === 'exiting' ? 'is-exiting' : ''}`}
      aria-hidden={phase === 'exiting'}
    >
      <div className="app-splash-glow" aria-hidden="true" />
      <div className="app-splash-card">
        <div className="app-splash-emblem-wrap">
          <span className="app-splash-ring app-splash-ring-1" aria-hidden="true" />
          <span className="app-splash-ring app-splash-ring-2" aria-hidden="true" />
          <img
            src={garudaRiImg}
            alt="Garuda Pancasila"
            className="app-splash-crest"
          />
        </div>
        <div className="app-splash-text">
          <div className="app-splash-kicker">Kementerian Agama Republik Indonesia</div>
          <h1 className="app-splash-title">Sistem Informasi Analitik Data</h1>
          <p className="app-splash-subtitle">
            Kependudukan Berdasarkan Agama dan Rumah Ibadah di Indonesia
          </p>
        </div>
        <div className="app-splash-bar-track" aria-hidden="true">
          <span className="app-splash-bar-fill" />
        </div>
      </div>
    </div>
  );

  // Hold behind the branded opening curtain until initial data & hold duration finish
  if (!loadError && (isLoading || splashPhase === 'entering')) {
    return renderSplashOverlay('entering');
  }

  if (loadError) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        background: '#f8fafc',
        padding: '24px',
        fontFamily: 'var(--font-sans, sans-serif)'
      }}>
        <div className="card-kemenag" style={{
          maxWidth: '520px',
          width: '100%',
          padding: '36px',
          textAlign: 'center',
          borderTop: '4px solid #dc2626'
        }}>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            background: '#fef2f2',
            color: '#dc2626',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
            fontSize: '1.5rem',
            fontWeight: 800
          }}>
            !
          </div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
            Koneksi API Terkendala
          </h2>
          <p style={{ fontSize: '0.88rem', color: '#64748b', lineHeight: 1.6, marginBottom: '24px' }}>
            {loadError}
          </p>
          <button
            onClick={() => window.location.reload()}
            type="button"
            className="btn-filter-green"
            style={{ margin: '0 auto', padding: '10px 24px', fontSize: '0.9rem' }}
          >
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  const renderContent = () => {
    if (path === '/' || path === '') {
      return <HomePage navigate={navigate} isEntranceReady={splashPhase === 'done'} />;
    }
    if (path === '/dashboard' || path.startsWith('/dashboard')) {
      const initialAgama = queryParams.get('agama') || 'all';
      return (
        <DashboardPage
          initialAgama={initialAgama}
          navigate={navigate}
          isEntranceReady={splashPhase === 'done'}
        />
      );
    }
    if (path.startsWith('/agama/')) {
      const slug = path.replace('/agama/', '').split('/')[0] || 'islam';
      const provinsi = queryParams.get('provinsi') || 'Semua';
      const tahun = queryParams.get('tahun') || String(getAvailableYears()[0] || '');

      return (
        <ReligionDetailPage
          key={`${slug}-${provinsi}-${tahun}`}
          slug={slug}
          initialProvinsi={provinsi}
          initialYear={tahun}
          navigate={navigate}
        />
      );
    }
    if (path === '/prediksi' || path.startsWith('/prediksi')) {
      return <PredictionPage navigate={navigate} isEntranceReady={splashPhase === 'done'} />;
    }
    if (path === '/kritik-saran' || path.startsWith('/kritik-saran')) {
      return <KritikSaranPage navigate={navigate} />;
    }
    return <HomePage navigate={navigate} />;
  };

  return (
    <div className={`app-container ${shouldPlayEntrance ? 'app-entrance' : ''}`}>
      {splashPhase === 'exiting' && renderSplashOverlay('exiting')}
      <Navbar currentPath={path} navigate={navigate} />
      <main className="main-content" key={`v-${dataVersion}`}>
        {renderContent()}
      </main>
      <Footer navigate={navigate} />
    </div>
  );
}

export default App;