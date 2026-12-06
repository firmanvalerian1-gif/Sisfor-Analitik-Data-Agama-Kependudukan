// src/pages/HomePage.jsx
import { memo, useState, useMemo, useRef, useEffect } from 'react';
import {
  Users,
  Building2,
  PieChart,
  MapPin,
  Scale,
  BarChart2,
  TrendingUp,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Info,
  Maximize2,
  X,
  MessageSquare,
  Sparkles,
  Lightbulb
} from 'lucide-react';
import masjidIstiqlalImg from '../assets/images/hero-slider/1-masjid-istiqlal.jpg';
import gerejaBethanyImg from '../assets/images/hero-slider/2-gereja-bethany-nginden.jpg';
import katedralSantoYosefImg from '../assets/images/hero-slider/3-katedral-santo-yosef.jpg';
import kuilSanatanaDharmaImg from '../assets/images/hero-slider/4-kuil-sri-sanatana-dharma.jpg';
import viharaMaitreyaImg from '../assets/images/hero-slider/5-maha-vihara-maitreya.jpg';
import kelentengKongMiaoImg from '../assets/images/hero-slider/6-kelenteng-kong-miao.jpg';
import gedungSateImg from '../assets/images/gedung-sate.jpg';
import ReligionDonutPreview from '../components/ReligionDonutPreview';
import IndonesiaMapPreview from '../components/IndonesiaMapPreview';
import FeedbackModal from '../components/FeedbackModal';
import { AdminAnimatedNumber } from './admin/AdminDashboardView';
import {
  getNationalSummary,
  getProvincesRanking,
  getAvailableYears,
  getYearlyTrend,
  formatNumber,
  formatCompact,
  formatPercent
} from '../services/dataService';

const QUICK_ACCESS_MENUS = [
  { id: 'penduduk-agama', title: 'Data Penduduk Berdasarkan Agama', Icon: Users, path: '/dashboard' },
  { id: 'rumah-ibadah', title: 'Data Rumah Ibadah', Icon: Building2, path: '/dashboard' },
  { id: 'komposisi-penduduk', title: 'Komposisi Penduduk', Icon: PieChart, path: '/dashboard' },
  { id: 'persebaran-rumah', title: 'Persebaran Rumah Ibadah', Icon: MapPin, path: '/dashboard' },
  { id: 'perbandingan-wilayah', title: 'Perbandingan Antarwilayah', Icon: Scale, path: '/dashboard' }
];

const HERO_HEADLINE_LINES = [
  'Selamat Datang di Sistem',
  'Informasi Analitik Data',
  'Kependudukan berdasarkan agama',
  'dan Rumah Ibadah di Indonesia'
];

const HERO_WORSHIP_SLIDES = [
  {
    id: 'masjid-istiqlal',
    name: 'Masjid Istiqlal',
    shortLabel: 'Masjid Istiqlal',
    location: 'Jakarta Pusat, Indonesia',
    religionId: 'islam',
    religionLabel: 'Islam',
    accentColor: '#059669',
    highlight: 'Masjid terbesar di Asia Tenggara yang diresmikan pada 1978 dan berdiri berdampingan dengan Gereja Katedral sebagai simbol toleransi.',
    image: masjidIstiqlalImg,
    objectPosition: 'center 52%'
  },
  {
    id: 'gereja-bethany-nginden',
    name: 'Gereja Bethany Nginden',
    shortLabel: 'Bethany Nginden',
    location: 'Surabaya, Indonesia',
    religionId: 'kristen',
    religionLabel: 'Kristen',
    accentColor: '#2563EB',
    highlight: 'Salah satu gedung gereja terbesar di Indonesia berarsitektur modern elips dengan kapasitas puluhan ribu jemaat di Surabaya.',
    image: gerejaBethanyImg,
    objectPosition: 'center 34%'
  },
  {
    id: 'katedral-santo-yosef',
    name: 'Gereja Katedral Santo Yosef',
    shortLabel: 'Katedral St. Yosef',
    location: 'Pontianak, Indonesia',
    religionId: 'katolik',
    religionLabel: 'Katolik',
    accentColor: '#7C3AED',
    highlight: 'Gereja induk Keuskupan Agung Pontianak yang memadukan arsitektur klasik megah dengan ornamen budaya lokal Kalimantan Barat.',
    image: katedralSantoYosefImg,
    objectPosition: 'center 42%'
  },
  {
    id: 'kuil-sri-sanatana-dharma',
    name: 'Kuil Sri Sanatana Dharma',
    shortLabel: 'Kuil Sanatana Dharma',
    location: 'Jakarta Barat, Indonesia',
    religionId: 'hindu',
    religionLabel: 'Hindu',
    accentColor: '#D97706',
    highlight: 'Kuil Hindu bergaya arsitektur Dravida India Selatan (Jakarta Murugan Temple) di Kalideres dengan menara Raja Gopuram megah.',
    image: kuilSanatanaDharmaImg,
    objectPosition: 'center 24%'
  },
  {
    id: 'maha-vihara-maitreya',
    name: 'Maha Vihara Maitreya',
    shortLabel: 'Vihara Maitreya',
    location: 'Medan, Indonesia',
    religionId: 'buddha',
    religionLabel: 'Buddha',
    accentColor: '#0D9488',
    highlight: 'Kompleks vihara luas di Medan yang menjadi pusat kegiatan spiritual, budaya, dan pendidikan umat Buddha.',
    image: viharaMaitreyaImg,
    objectPosition: 'center 46%'
  },
  {
    id: 'kelenteng-kong-miao',
    name: 'Kelenteng Kong Miao (TMII)',
    shortLabel: 'Kong Miao TMII',
    location: 'Jakarta Timur, Indonesia',
    religionId: 'konghucu',
    religionLabel: 'Konghucu',
    accentColor: '#DC2626',
    highlight: 'Rumah ibadat umat Konghucu di kompleks Taman Mini Indonesia Indah dengan arsitektur khas Tiongkok berwarna merah dan emas.',
    image: kelentengKongMiaoImg,
    objectPosition: 'center 45%'
  }
];
const HeroHeadlineDropdown = memo(() => (
  <h1
    className="hero-headline hero-headline-dropdown"
    aria-label="Selamat Datang di Sistem Informasi Analitik Data Kependudukan berdasarkan agama dan Rumah Ibadah di Indonesia"
  >
    {HERO_HEADLINE_LINES.map((line, idx) => (
      <span
        key={line}
        className="hero-headline-drop-line"
        style={{ '--line-idx': idx }}
      >
        <span className="hero-headline-text">{line}</span>
      </span>
    ))}
  </h1>
));

const HomePage = ({ navigate, isEntranceReady = true }) => {
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [activeQuickIdx, setActiveQuickIdx] = useState(0);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [isHeroHovered, setIsHeroHovered] = useState(false);
  const [isSlideInfoOpen, setIsSlideInfoOpen] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [hoveredDotIdx, setHoveredDotIdx] = useState(null);
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState(null);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDraggingSlide, setIsDraggingSlide] = useState(false);
  const [statHoverTicks, setStatHoverTicks] = useState([0, 0, 0, 0]);
  const [ratioTick, setRatioTick] = useState(0);
  const touchStartXRef = useRef(null);
  const pointerDragRef = useRef({ active: false, startX: 0, moved: false });
  const [insightsInView, setInsightsInView] = useState(false);
  const [isMapReady, setIsMapReady] = useState(false);
  const pageRootRef = useRef(null);
  const heroSectionRef = useRef(null);
  const heroRafRef = useRef(null);
  const previewPanelsRef = useRef(null);
  const insightsGridRef = useRef(null);

  // Defer heavy Leaflet map initialization until hero dropdown animation settles
  useEffect(() => {
    if (!isEntranceReady) return undefined;
    const timer = window.setTimeout(() => setIsMapReady(true), 680);
    return () => window.clearTimeout(timer);
  }, [isEntranceReady]);

  // Trigger scroll-reveal cleanly as sections enter the viewport
  useEffect(() => {
    const root = pageRootRef.current;
    if (!root) return undefined;
    const targets = Array.from(root.querySelectorAll('.landing-reveal-target'));
    if (targets.length === 0) return undefined;

    const markRevealed = (el) => {
      el.classList.add('is-revealed');
      if (el === previewPanelsRef.current) {
        setIsMapReady(true);
      }
      if (el === insightsGridRef.current) {
        setInsightsInView(true);
      }
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof window.IntersectionObserver !== 'function') {
      targets.forEach(markRevealed);
      return undefined;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            markRevealed(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14, rootMargin: '0px 0px -36px 0px' }
    );

    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.9) {
        markRevealed(el);
      } else {
        observer.observe(el);
      }
    });

    return () => {
      observer.disconnect();
    };
  }, []);

  const handleHeroSlidePrev = () => {
    setActiveSlideIdx((prev) => (prev - 1 + HERO_WORSHIP_SLIDES.length) % HERO_WORSHIP_SLIDES.length);
  };

  const handleHeroSlideNext = () => {
    setActiveSlideIdx((prev) => (prev + 1) % HERO_WORSHIP_SLIDES.length);
  };

  const handleHeroTouchStart = (e) => {
    touchStartXRef.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleHeroTouchEnd = (e) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX;
    if (typeof endX === 'number') {
      const diff = touchStartXRef.current - endX;
      if (Math.abs(diff) > 40) {
        if (diff > 0) handleHeroSlideNext();
        else handleHeroSlidePrev();
      }
    }
    touchStartXRef.current = null;
  };

  const handleSliderPointerDown = (e) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    if (e.target.closest('button, a')) return;
    pointerDragRef.current = { active: true, startX: e.clientX, moved: false };
    setIsDraggingSlide(true);
    setDragOffsetPx(0);
  };

  const handleSliderPointerMove = (e) => {
    if (!pointerDragRef.current.active) return;
    const dx = e.clientX - pointerDragRef.current.startX;
    if (Math.abs(dx) > 6) pointerDragRef.current.moved = true;
    const clamped = Math.max(-140, Math.min(140, dx));
    setDragOffsetPx(clamped);
  };

  const finishSliderPointerDrag = (e) => {
    if (!pointerDragRef.current.active) return;
    const dx = e.clientX - pointerDragRef.current.startX;
    pointerDragRef.current.active = false;
    setIsDraggingSlide(false);
    setDragOffsetPx(0);
    if (Math.abs(dx) > 48) {
      if (dx < 0) handleHeroSlideNext();
      else handleHeroSlidePrev();
    }
  };

  useEffect(() => {
    if (!isLightboxOpen) return undefined;
    const handleLightboxKey = (e) => {
      if (e.key === 'Escape') {
        setIsLightboxOpen(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveSlideIdx((prev) => (prev - 1 + HERO_WORSHIP_SLIDES.length) % HERO_WORSHIP_SLIDES.length);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveSlideIdx((prev) => (prev + 1) % HERO_WORSHIP_SLIDES.length);
      }
    };
    window.addEventListener('keydown', handleLightboxKey);
    return () => window.removeEventListener('keydown', handleLightboxKey);
  }, [isLightboxOpen]);

  const bumpStatTick = (idx) => {
    setStatHoverTicks((prev) => prev.map((v, i) => (i === idx ? v + 1 : v)));
  };

  // Safe navigation helper
  const handleNav = (path) => {
    if (navigate) {
      navigate(path);
    } else {
      window.location.hash = path;
    }
  };

  const availableYears = getAvailableYears();
  const latestYear = availableYears[0] ?? null;
  const nationalSummary = useMemo(
    () => latestYear === null ? null : getNationalSummary(latestYear),
    [latestYear]
  );
  const stats = useMemo(() => {
    const topProvince = latestYear === null ? null : getProvincesRanking(latestYear)[0];
    const population = nationalSummary?.totalPemeluk;
    const worshipPlaces = nationalSummary?.totalRumahIbadah;
    return {
      populasiCompact: population === undefined ? 'Data tidak tersedia' : formatCompact(population),
      totalRumahFormatted: worshipPlaces === undefined ? 'Data tidak tersedia' : formatNumber(worshipPlaces),
      popGrowth: nationalSummary?.yoyPemelukGrowth == null
        ? 'Data tidak tersedia'
        : `${formatPercent(nationalSummary.yoyPemelukGrowth)} YoY`,
      rumahGrowth: nationalSummary?.yoyRumahIbadahGrowth == null
        ? 'Data tidak tersedia'
        : `${formatPercent(nationalSummary.yoyRumahIbadahGrowth)} YoY`,
      ratio: population > 0 && worshipPlaces > 0
        ? Math.round(population / worshipPlaces)
        : null,
      topProvince
    };
  }, [latestYear, nationalSummary]);
  const trendPoints = useMemo(() => {
    const history = getYearlyTrend('all').slice(-5);
    if (history.length === 0) return [];
    const values = history.map(point => point.pemeluk);
    const min = Math.min(...values);
    const range = Math.max(...values) - min || 1;
    return history.map((point, index) => ({
      year: point.tahun,
      pemeluk: point.pemeluk,
      x: 20 + (240 * index) / Math.max(history.length - 1, 1),
      y: 72 - ((point.pemeluk - min) / range) * 52
    }));
  }, [latestYear]);

  const activeSlide = HERO_WORSHIP_SLIDES[activeSlideIdx];
  const activeReligionSummary = nationalSummary?.byAgama?.[activeSlide.religionId] ?? null;

  // Lightweight RAF-throttled cursor spotlight & micro-parallax for desktop pointers
  const handleHeroMouseMove = (e) => {
    const heroEl = heroSectionRef.current;
    if (!heroEl) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (heroRafRef.current) return;
    heroRafRef.current = window.requestAnimationFrame(() => {
      heroRafRef.current = null;
      const rect = heroEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const relX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const relY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      heroEl.style.setProperty('--hero-sx', `${(relX * 100).toFixed(2)}%`);
      heroEl.style.setProperty('--hero-sy', `${(relY * 100).toFixed(2)}%`);
      heroEl.style.setProperty('--hero-mx', ((relX - 0.5) * 2).toFixed(3));
      heroEl.style.setProperty('--hero-my', ((relY - 0.5) * 2).toFixed(3));
    });
  };

  const handleHeroMouseLeave = () => {
    setIsHeroHovered(false);
    if (heroRafRef.current) {
      window.cancelAnimationFrame(heroRafRef.current);
      heroRafRef.current = null;
    }
    const heroEl = heroSectionRef.current;
    if (heroEl) {
      heroEl.style.setProperty('--hero-mx', '0');
      heroEl.style.setProperty('--hero-my', '0');
    }
  };

  useEffect(() => () => {
    if (heroRafRef.current) window.cancelAnimationFrame(heroRafRef.current);
  }, []);

  const isHeroTimerPaused =
    !isEntranceReady ||
    isHeroHovered ||
    isSlideInfoOpen ||
    isLightboxOpen ||
    isDraggingSlide;

  // Gentle auto-advance showcase on open (pauses immediately when cursor interacts)
  useEffect(() => {
    if (isHeroTimerPaused) return undefined;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return undefined;
    }
    const timerId = window.setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % HERO_WORSHIP_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timerId);
  }, [isHeroTimerPaused, activeSlideIdx]);

  return (
    <div
      ref={pageRootRef}
      className={`landing-page-root ${isEntranceReady ? 'is-hero-entered' : 'is-hero-waiting'}`}
    >
      {/* =========================================================================
          1. HERO SECTION
          ========================================================================= */}
      <section
        ref={heroSectionRef}
        className={`landing-hero-section ${isHeroHovered ? 'is-cursor-active' : ''}`}
        onMouseEnter={() => setIsHeroHovered(true)}
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={handleHeroMouseLeave}
      >
        <span className="hero-cursor-glow" aria-hidden="true" />
        <span className="hero-bg-orb hero-bg-orb-1" aria-hidden="true" />
        <span className="hero-bg-orb hero-bg-orb-2" aria-hidden="true" />
        <div className="container landing-hero-grid">
          {/* Left Column: Heading & Action */}
          <div className="hero-text-col">
            {/* Small Top Badge with Smooth Running Ticker */}
            <div className="hero-badge-pill hero-badge-marquee">
              <BarChart2 size={13} className="hero-badge-icon" />
              <div
                className="hero-badge-track-wrap"
                aria-label="Data Kependudukan Berdasarkan Agama dan Rumah Ibadah di Indonesia"
              >
                <div className="hero-badge-marquee-track">
                  <span className="hero-badge-marquee-item">
                    Data Kependudukan Berdasarkan Agama dan Rumah Ibadah di Indonesia &bull;
                  </span>
                  <span className="hero-badge-marquee-item" aria-hidden="true">
                    Data Kependudukan Berdasarkan Agama dan Rumah Ibadah di Indonesia &bull;
                  </span>
                </div>
              </div>
            </div>

            {/* Main Heading (Smooth GPU staggered drop-down reveal) */}
            <HeroHeadlineDropdown />

            {/* Subtitle */}
            <p className="hero-lead-text">
              Jelajahi data dan visualisasi statistik mengenai komposisi penduduk berdasarkan agama
              serta persebaran rumah ibadah di seluruh Indonesia.
            </p>

            {/* CTA Button */}
            <div className="hero-cta-wrap">
              <button
                type="button"
                onClick={() => handleNav('/dashboard')}
                className="btn-hero-primary"
              >
                <BarChart2 size={18} />
                <span>Jelajahi Dashboard</span>
                <ArrowRight size={17} className="hero-cta-arrow" />
              </button>
            </div>
          </div>

          {/* Right Column: Seamless Real-Photo Carousel (6 Houses of Worship) */}
          <div className="hero-visual-col">
            <div
              className={`hero-slider-stage ${isDraggingSlide ? 'is-dragging' : ''}`}
              role="region"
              aria-roledescription="carousel"
              aria-label="Galeri 6 Rumah Ibadah Indonesia"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  handleHeroSlidePrev();
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  handleHeroSlideNext();
                }
              }}
              onPointerDown={handleSliderPointerDown}
              onPointerMove={handleSliderPointerMove}
              onPointerUp={finishSliderPointerDrag}
              onPointerCancel={finishSliderPointerDrag}
              onPointerLeave={finishSliderPointerDrag}
              onTouchStart={handleHeroTouchStart}
              onTouchEnd={handleHeroTouchEnd}
            >
              <div className="hero-slider-viewport">
                <div
                  className={`hero-slider-track ${isDraggingSlide ? 'is-dragging' : ''}`}
                  style={{
                    transform: `translateX(calc(-${activeSlideIdx * 100}% + ${dragOffsetPx}px))`
                  }}
                >
                  {HERO_WORSHIP_SLIDES.map((slide, idx) => (
                    <div
                      key={slide.id}
                      className={`hero-slider-slide ${idx === activeSlideIdx ? 'is-active' : ''}`}
                    >
                      <img
                        src={slide.image}
                        alt={`${slide.name} — ${slide.location}`}
                        className="hero-slider-img"
                        style={{ objectPosition: slide.objectPosition }}
                        decoding="async"
                        fetchPriority={idx === 0 ? 'high' : 'low'}
                        draggable={false}
                      />
                    </div>
                  ))}
                </div>
                <div className="hero-slider-scrim" aria-hidden="true" />
              </div>

              {/* Top-Right Toolbar: Counter + Info Toggle + Expand Lightbox */}
              <div className="hero-slider-toolbar">
                <span className="hero-slider-counter">
                  {activeSlideIdx + 1} / {HERO_WORSHIP_SLIDES.length}
                </span>
                <button
                  type="button"
                  className={`hero-slider-tool-btn ${isSlideInfoOpen ? 'is-active' : ''}`}
                  onClick={() => setIsSlideInfoOpen((v) => !v)}
                  aria-expanded={isSlideInfoOpen}
                  aria-label="Lihat profil dan data rumah ibadah ini"
                  title="Profil & Data Agama"
                >
                  <Info size={15} />
                  <span>Info</span>
                </button>
                <button
                  type="button"
                  className="hero-slider-tool-btn"
                  onClick={() => setIsLightboxOpen(true)}
                  aria-label="Perbesar foto rumah ibadah"
                  title="Lihat foto penuh"
                >
                  <Maximize2 size={14} />
                </button>
              </div>

              {/* Floating Name & Location Overlay + Expandable Interactive Info Card */}
              <div className="hero-slider-caption" key={activeSlide.id}>
                <button
                  type="button"
                  className="hero-slider-caption-trigger"
                  onClick={() => setIsSlideInfoOpen((v) => !v)}
                  title="Klik untuk melihat profil singkat & data nasional"
                >
                  <h2 className="hero-slider-title">{activeSlide.name}</h2>
                  <p className="hero-slider-location">
                    <MapPin size={14} aria-hidden="true" />
                    <span>{activeSlide.location}</span>
                    <span className="hero-slider-religion-tag">{activeSlide.religionLabel}</span>
                  </p>
                </button>

                {isSlideInfoOpen && (
                  <div className="hero-slider-info-card">
                    <p className="hero-slider-info-desc">{activeSlide.highlight}</p>
                    {activeReligionSummary && (
                      <div className="hero-slider-info-stats">
                        <span>
                          <strong>{formatNumber(activeReligionSummary.rumahIbadah)}</strong> unit rumah ibadah
                        </span>
                        <span>&bull;</span>
                        <span>
                          <strong>{formatCompact(activeReligionSummary.pemeluk)}</strong> pemeluk
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      className="hero-slider-info-link"
                      onClick={() => handleNav(`/agama/${activeSlide.religionId}`)}
                    >
                      <span>Lihat Data {activeSlide.religionLabel}</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                )}
              </div>

              {/* Manual Left / Right Navigation Buttons */}
              <button
                type="button"
                className="hero-slider-nav-btn hero-slider-nav-prev"
                onClick={handleHeroSlidePrev}
                aria-label="Gambar rumah ibadah sebelumnya"
              >
                <ChevronLeft size={20} strokeWidth={2.4} />
              </button>
              <button
                type="button"
                className="hero-slider-nav-btn hero-slider-nav-next"
                onClick={handleHeroSlideNext}
                aria-label="Gambar rumah ibadah berikutnya"
              >
                <ChevronRight size={20} strokeWidth={2.4} />
              </button>

              {/* 6 Slide Dot Indicators with Hover Thumbnail Preview */}
              <div
                className="hero-slider-dots"
                role="tablist"
                aria-label="Pilih rumah ibadah"
                onMouseLeave={() => setHoveredDotIdx(null)}
              >
                {HERO_WORSHIP_SLIDES.map((slide, idx) => (
                  <div
                    key={slide.id}
                    className="hero-slider-dot-wrap"
                    onMouseEnter={() => {
                      setHoveredDotIdx(idx);
                      setActiveSlideIdx(idx);
                    }}
                  >
                    {hoveredDotIdx === idx && (
                      <div className="hero-slider-dot-preview" role="tooltip">
                        <img
                          src={slide.image}
                          alt=""
                          className="hero-slider-dot-preview-img"
                          style={{ objectPosition: slide.objectPosition }}
                        />
                        <div className="hero-slider-dot-preview-meta">
                          <span className="hero-slider-dot-preview-title">{slide.name}</span>
                          <span className="hero-slider-dot-preview-loc">{slide.location}</span>
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      role="tab"
                      aria-selected={idx === activeSlideIdx}
                      aria-label={`Tampilkan ${slide.name}`}
                      onFocus={() => setHoveredDotIdx(idx)}
                      onBlur={() => setHoveredDotIdx(null)}
                      className={`hero-slider-dot ${idx === activeSlideIdx ? 'is-active' : ''}`}
                      onClick={() => setActiveSlideIdx(idx)}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          2. STATISTIK NASIONAL (4 STAT CARDS)
          ========================================================================= */}
      <section className="section-national-stats">
        <div className="container">
          <div className="stats-unified-card">
            {/* Card 1: Jumlah Penduduk */}
            <div
              className="stat-unit-col is-interactive"
              onMouseEnter={() => bumpStatTick(0)}
              onClick={() => handleNav('/dashboard')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleNav('/dashboard');
                }
              }}
              title="Lihat detail data kependudukan di Dashboard"
            >
              <div className="stat-unit-icon-box bg-soft-green text-green-dark">
                <Users size={22} />
              </div>
              <div className="stat-unit-body">
                <div className="stat-unit-label">Jumlah Penduduk Indonesia</div>
                <div className="stat-unit-value">
                  <AdminAnimatedNumber
                    value={nationalSummary?.totalPemeluk}
                    isReady={nationalSummary?.totalPemeluk !== undefined}
                    fallback="Data tidak tersedia"
                    formatter={(v) => formatCompact(v)}
                    replayKey={statHoverTicks[0]}
                  />
                </div>
                <div className="stat-unit-footer">
                  <span className="stat-unit-sub">
                    {latestYear === null ? 'Belum ada data' : `Data Tahun ${latestYear}`}
                  </span>
                  <span className="stat-growth-tag">{stats.popGrowth}</span>
                </div>
              </div>
            </div>

            {/* Card 2: Total Rumah Ibadah */}
            <div
              className="stat-unit-col is-interactive"
              onMouseEnter={() => bumpStatTick(1)}
              onClick={() => handleNav('/dashboard')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleNav('/dashboard');
                }
              }}
              title="Lihat detail persebaran rumah ibadah di Dashboard"
            >
              <div className="stat-unit-icon-box bg-dark-emerald text-white">
                <Building2 size={21} />
              </div>
              <div className="stat-unit-body">
                <div className="stat-unit-label">Total Rumah Ibadah</div>
                <div className="stat-unit-value">
                  <AdminAnimatedNumber
                    value={nationalSummary?.totalRumahIbadah}
                    isReady={nationalSummary?.totalRumahIbadah !== undefined}
                    fallback="Data tidak tersedia"
                    replayKey={statHoverTicks[1]}
                  />
                </div>
                <div className="stat-unit-footer">
                  <span className="stat-unit-sub">Di seluruh Indonesia</span>
                  <span className="stat-growth-tag">{stats.rumahGrowth}</span>
                </div>
              </div>
            </div>

            {/* Card 3: Jumlah Agama */}
            <div
              className="stat-unit-col is-interactive"
              onMouseEnter={() => bumpStatTick(2)}
              onClick={() => handleNav('/dashboard')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleNav('/dashboard');
                }
              }}
              title="Lihat rincian 6 agama di Dashboard"
            >
              <div className="stat-unit-icon-box bg-soft-teal text-teal-dark">
                <Sparkles size={21} />
              </div>
              <div className="stat-unit-body">
                <div className="stat-unit-label">Jumlah Agama</div>
                <div className="stat-unit-value">
                  <AdminAnimatedNumber
                    value={nationalSummary ? Object.keys(nationalSummary.byAgama).length : null}
                    isReady={Boolean(nationalSummary)}
                    fallback="—"
                    formatter={(v) => String(Math.round(v))}
                    duration={700}
                    replayKey={statHoverTicks[2]}
                  />
                </div>
                <div className="stat-unit-footer">
                  <span className="stat-unit-sub">Diakui di Indonesia</span>
                </div>
              </div>
            </div>

            {/* Card 4: Jumlah Provinsi */}
            <div
              className="stat-unit-col last-col is-interactive"
              onMouseEnter={() => bumpStatTick(3)}
              onClick={() => handleNav('/dashboard')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleNav('/dashboard');
                }
              }}
              title="Lihat persebaran 34 provinsi di Dashboard"
            >
              <div className="stat-unit-icon-box bg-soft-green text-green-dark">
                <MapPin size={21} />
              </div>
              <div className="stat-unit-body">
                <div className="stat-unit-label">Jumlah Provinsi</div>
                <div className="stat-unit-value">
                  <AdminAnimatedNumber
                    value={nationalSummary?.totalProvinsi ?? null}
                    isReady={Boolean(nationalSummary)}
                    fallback="—"
                    formatter={(v) => String(Math.round(v))}
                    duration={850}
                    replayKey={statHoverTicks[3]}
                  />
                </div>
                <div className="stat-unit-footer">
                  <span className="stat-unit-sub">Seluruh Indonesia</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          3. AKSES CEPAT (5 MENU CARDS)
          ========================================================================= */}
      <section className="section-quick-access landing-reveal-target">
        <div className="container">
          {/* Header */}
          <div className="section-head-row">
            <div className="section-title-wrap">
              <div className="section-accent-dash" />
              <h2 className="section-main-title">Akses Cepat</h2>
              <p className="section-subtitle">
                Pilih menu di bawah untuk melihat data yang Anda butuhkan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleNav('/dashboard')}
              className="btn-outline-pill"
            >
              <span>Lihat Semua Menu</span>
              <ArrowRight size={14} />
            </button>
          </div>

          {/* 5 Menu Cards */}
          <div
            className="quick-access-grid"
            onMouseLeave={() => setActiveQuickIdx(0)}
          >
            {QUICK_ACCESS_MENUS.map(({ id, title, Icon, path }, idx) => (
              <div
                key={id}
                style={{ '--quick-idx': idx }}
                className={`quick-card-item ${activeQuickIdx === idx ? 'highlighted' : ''}`}
                onMouseEnter={() => setActiveQuickIdx(idx)}
                onFocus={() => setActiveQuickIdx(idx)}
                onClick={() => handleNav(path)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleNav(path);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <div className="quick-card-icon-wrap">
                  <Icon size={22} />
                </div>
                <div className="quick-card-content">
                  <h3 className="quick-card-title">{title}</h3>
                </div>
                <div className="quick-card-arrow-circle">
                  <ArrowRight size={15} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          4. PREVIEW VISUALISASI DATA (2 PANELS)
          ========================================================================= */}
      <section
        ref={previewPanelsRef}
        className="section-preview-panels landing-reveal-target"
      >
        <div className="container">
          <div className="preview-panels-grid">
            {/* Panel 1: Komposisi Penduduk Berdasarkan Agama */}
            <div className="preview-panel-card">
              <div className="preview-panel-header">
                <div className="panel-header-title-box">
                  <BarChart2 size={18} className="panel-title-icon" />
                  <h3 className="panel-title-text">
                    Komposisi Penduduk Berdasarkan Agama
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleNav('/dashboard')}
                  className="panel-link-btn"
                >
                  <span>Lihat Detail</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              <div className="preview-panel-body">
                <ReligionDonutPreview nationalSummary={nationalSummary} />
              </div>
            </div>

            {/* Panel 2: Persebaran Rumah Ibadah di Indonesia */}
            <div className="preview-panel-card">
              <div className="preview-panel-header">
                <div className="panel-header-title-box">
                  <MapPin size={18} className="panel-title-icon" />
                  <h3 className="panel-title-text">
                    Persebaran Rumah Ibadah di Indonesia
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleNav('/dashboard')}
                  className="panel-link-btn"
                >
                  <span>Lihat Peta</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              <div className="preview-panel-body">
                {isMapReady ? (
                  <IndonesiaMapPreview year={latestYear} />
                ) : (
                  <div className="map-preview-placeholder" aria-hidden="true" />
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          5. WAWASAN DATA (3 CARDS)
          ========================================================================= */}
      <section className="section-data-insights">
        <div className="container">
          {/* Header */}
          <div className="section-head-row landing-reveal-target">
            <div className="section-title-wrap">
              <div className="section-header-badge-row">
                <div className="insight-header-icon-box">
                  <Lightbulb size={20} color="#064E3B" />
                </div>
                <h2 className="section-main-title">Wawasan Data</h2>
              </div>
              <p className="section-subtitle">
                Informasi penting dari tren terbaru dari data kependudukan dan rumah ibadah di Indonesia.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleNav('/dashboard')}
              className="btn-outline-pill"
            >
              <span>Lihat Semua Insight</span>
              <ArrowRight size={14} />
            </button>
          </div>

          {/* 3 Insight Cards */}
          <div ref={insightsGridRef} className="insights-tri-grid landing-reveal-target">
            {/* Card 1: Tren Pertumbuhan Penduduk */}
            <div className="insight-card-item">
              <div className="insight-card-top">
                <div className="insight-icon-circle">
                  <TrendingUp size={18} color="#176B4D" />
                </div>
                <div>
                  <h4 className="insight-card-title">Tren Pertumbuhan Penduduk</h4>
                  <p className="insight-card-desc">
                    {stats.popGrowth === 'Data tidak tersedia'
                      ? 'Data tren penduduk belum tersedia untuk tahun yang dipilih.'
                      : `Pertumbuhan penduduk ${stats.popGrowth} dibanding tahun sebelumnya.`}
                  </p>
                </div>
              </div>

              {/* Sparkline Chart Graphic */}
              <div
                className="sparkline-container"
                onMouseLeave={() => setHoveredTrendIdx(null)}
              >
                <div className="sparkline-badge-corner">
                  {hoveredTrendIdx !== null && trendPoints[hoveredTrendIdx]
                    ? `${trendPoints[hoveredTrendIdx].year}: ${formatCompact(trendPoints[hoveredTrendIdx].pemeluk)}`
                    : stats.populasiCompact}
                </div>
                <svg
                  viewBox="0 0 280 80"
                  className="sparkline-svg"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <linearGradient id="popTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#176B4D" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#176B4D" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  {/* Area fill */}
                  <polygon
                    points={`20,75 ${trendPoints.map((p) => `${p.x},${p.y}`).join(' ')} 260,75`}
                    fill="url(#popTrendGrad)"
                    className="sparkline-area-anim"
                  />
                  {/* Line */}
                  <polyline
                    points={trendPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                    fill="none"
                    stroke="#176B4D"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength="100"
                    className="sparkline-line-anim"
                  />
                  {/* Point Dots */}
                  {trendPoints.map((p, idx) => {
                    const isPointActive = hoveredTrendIdx === idx;
                    return (
                      <g
                        key={p.year}
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredTrendIdx(idx)}
                      >
                        {(idx === trendPoints.length - 1 || isPointActive) && (
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={isPointActive ? 7 : 4.5}
                            fill="rgba(23, 107, 77, 0.22)"
                            stroke="rgba(23, 107, 77, 0.55)"
                            strokeWidth="1.5"
                            className="sparkline-live-ring"
                          />
                        )}
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={isPointActive ? 5 : 3.5}
                          fill={isPointActive ? '#064E3B' : '#FFFFFF'}
                          stroke="#176B4D"
                          strokeWidth="2"
                          className="sparkline-dot-anim"
                          style={{ '--dot-idx': idx }}
                        />
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r="12"
                          fill="transparent"
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Card 2: Wilayah dengan Rumah Ibadah Terbanyak */}
            <div className="insight-card-item">
              <div className="insight-card-top">
                <div className="insight-icon-circle">
                  <MapPin size={18} color="#176B4D" />
                </div>
                <div>
                  <h4 className="insight-card-title">Wilayah dengan Rumah Ibadah Terbanyak</h4>
                  <p className="insight-card-desc">
                    {stats.topProvince
                      ? `${stats.topProvince.provinsi} memiliki jumlah rumah ibadah terbanyak pada tahun ${latestYear}.`
                      : 'Data rumah ibadah per provinsi belum tersedia.'}
                  </p>
                </div>
              </div>

              {/* Gedung Sate Visual Graphic */}
              <div className="insight-visual-box">
                <img
                  src={gedungSateImg}
                  alt="Gedung Sate Jawa Barat"
                  className="insight-prov-img"
                  loading="lazy"
                  decoding="async"
                />
                <div className="insight-img-badge">
                  {stats.topProvince
                    ? `${formatNumber(stats.topProvince.totalRumahIbadah)} unit`
                    : 'Data tidak tersedia'}
                </div>
              </div>
            </div>

            {/* Card 3: Rasio Penduduk dan Rumah Ibadah */}
            <div
              className="insight-card-item"
              onMouseEnter={() => setRatioTick((t) => t + 1)}
            >
              <div className="insight-card-top">
                <div className="insight-icon-circle">
                  <Scale size={18} color="#176B4D" />
                </div>
                <div>
                  <h4 className="insight-card-title">Rasio Penduduk dan Rumah Ibadah</h4>
                  <p className="insight-card-desc">
                    {stats.ratio === null
                      ? 'Rasio belum dapat dihitung karena data penduduk atau rumah ibadah belum tersedia.'
                      : `Rasio nasional mencapai ${formatNumber(stats.ratio)} jiwa per rumah ibadah.`}
                  </p>
                </div>
              </div>

              {/* Ratio Pictogram & Big Stat */}
              <div className="ratio-visual-row">
                {/* Pictogram 10 figures (7 active, 3 inactive) */}
                <div className="ratio-pictogram-grid">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num, idx) => {
                    const isGreen = num <= 7;
                    return (
                      <div
                        key={num}
                        style={{ '--pico-idx': idx }}
                        className={`pictogram-human-icon ${isGreen ? 'active' : 'inactive'}`}
                      >
                        <svg width="18" height="28" viewBox="0 0 24 38" fill="none">
                          <circle
                            cx="12"
                            cy="6"
                            r="5"
                            fill={isGreen ? '#064E3B' : '#CBD5E1'}
                          />
                          <path
                            d="M6 14C4.89543 14 4 14.8954 4 16V25C4 25.5523 4.44772 26 5 26H7V36C7 36.5523 7.44772 37 8 37H11C11.5523 37 12 36.5523 12 36V27H12V36C12 36.5523 12.4477 37 13 37H16C16.5523 37 17 36.5523 17 36V26H19C19.5523 26 20 25.5523 20 25V16C20 14.8954 19.1046 14 18 14H6Z"
                            fill={isGreen ? '#064E3B' : '#CBD5E1'}
                          />
                        </svg>
                      </div>
                    );
                  })}
                </div>

                {/* Number Highlight Box */}
                <div className="ratio-stat-highlight-box">
                  <div className="ratio-stat-num">
                    <AdminAnimatedNumber
                      value={stats.ratio}
                      isReady={stats.ratio !== null}
                      fallback="—"
                      duration={900}
                      replayKey={ratioTick + (insightsInView ? 1 : 0)}
                    />
                  </div>
                  <div className="ratio-stat-unit">jiwa/unit</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          6. KRITIK DAN SARAN (BANNER SECTION)
          ========================================================================= */}
      <section className="section-feedback-banner landing-reveal-target">
        <div className="feedback-banner-card">
          <div className="container feedback-banner-inner">
            {/* Left Icon */}
            <div className="feedback-banner-icon-box">
              <MessageSquare size={26} color="#FFFFFF" strokeWidth={2.2} />
            </div>

            {/* Middle Content */}
            <div className="feedback-banner-text-wrap">
              <h3 className="feedback-banner-title">Kritik dan Saran</h3>
              <p className="feedback-banner-desc">
                Bantu kami untuk terus meningkatkan kualitas layanan dengan memberikan kritik dan saran Anda.
              </p>
            </div>

            {/* Right Action Button */}
            <div className="feedback-banner-action">
              <button
                type="button"
                onClick={() => setIsFeedbackOpen(true)}
                className="btn-feedback-cta"
              >
                <span>Kirim Masukan Anda</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Full-View Worship Place Lightbox Modal */}
      {isLightboxOpen && (
        <div
          className="hero-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Galeri ${activeSlide.name}`}
          onClick={() => setIsLightboxOpen(false)}
        >
          <div className="hero-lightbox-dialog" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="hero-lightbox-close"
              onClick={() => setIsLightboxOpen(false)}
              aria-label="Tutup galeri"
            >
              <X size={20} />
            </button>

            <div className="hero-lightbox-media">
              <img
                src={activeSlide.image}
                alt={`${activeSlide.name} — ${activeSlide.location}`}
                className="hero-lightbox-img"
                style={{ objectPosition: activeSlide.objectPosition }}
              />
              <button
                type="button"
                className="hero-lightbox-nav prev"
                onClick={handleHeroSlidePrev}
                aria-label="Sebelumnya"
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                className="hero-lightbox-nav next"
                onClick={handleHeroSlideNext}
                aria-label="Berikutnya"
              >
                <ChevronRight size={22} />
              </button>
            </div>

            <div className="hero-lightbox-footer">
              <div className="hero-lightbox-info">
                <div className="hero-lightbox-head">
                  <span className="hero-lightbox-badge">{activeSlide.religionLabel}</span>
                  <span className="hero-lightbox-count">
                    {activeSlideIdx + 1} / {HERO_WORSHIP_SLIDES.length}
                  </span>
                </div>
                <h3 className="hero-lightbox-title">{activeSlide.name}</h3>
                <p className="hero-lightbox-loc">
                  <MapPin size={14} />
                  <span>{activeSlide.location}</span>
                </p>
                <p className="hero-lightbox-desc">{activeSlide.highlight}</p>
              </div>

              <div className="hero-lightbox-actions">
                {activeReligionSummary && (
                  <div className="hero-lightbox-stats">
                    <div>
                      <span className="hero-lightbox-stat-label">Rumah Ibadah</span>
                      <strong>{formatNumber(activeReligionSummary.rumahIbadah)}</strong>
                    </div>
                    <div>
                      <span className="hero-lightbox-stat-label">Pemeluk</span>
                      <strong>{formatCompact(activeReligionSummary.pemeluk)}</strong>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  className="btn-hero-primary hero-lightbox-cta"
                  onClick={() => {
                    setIsLightboxOpen(false);
                    handleNav(`/agama/${activeSlide.religionId}`);
                  }}
                >
                  <span>Eksplor Data {activeSlide.religionLabel}</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>

            <div className="hero-lightbox-thumbs">
              {HERO_WORSHIP_SLIDES.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  className={`hero-lightbox-thumb ${idx === activeSlideIdx ? 'is-active' : ''}`}
                  onClick={() => setActiveSlideIdx(idx)}
                  title={slide.name}
                >
                  <img
                    src={slide.image}
                    alt={slide.name}
                    style={{ objectPosition: slide.objectPosition }}
                  />
                  <span>{slide.shortLabel}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Feedback Modal Dialog */}
      <FeedbackModal
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
      />
    </div>
  );
};

export default HomePage;
