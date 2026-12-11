// src/pages/admin/PimpinanCharts.jsx
// Komponen grafik & peta Leaflet bersama untuk Dashboard Pimpinan, Visualisasi Data, & Admin.
// Semua skala dihitung dinamis dari data (tidak ada angka yang di-hardcode).
import React, { useMemo, useRef, useState, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Info, ZoomIn, ZoomOut, RotateCcw, Maximize2, X } from 'lucide-react';
import { MapContainer, TileLayer, CircleMarker, Popup, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { PROVINCES_GEO } from '../../data/provinceGeo';

export function formatDecId(val, digits = 1) {
  return Number(val || 0).toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

/**
 * Skala "cantik" (1/2/2,5/5 x 10^n) agar sumbu mudah dibaca.
 * Mengembalikan { max, step, ticks } dengan ticks naik dari 0 sampai max.
 */
export function niceScale(rawMax, maxIntervals = 5) {
  const target = Number(rawMax) > 0 ? Number(rawMax) : 1;
  const roughStep = target / maxIntervals;
  const pow = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const candidates = [1, 2, 2.5, 5, 10].map((m) => m * pow);
  const step = candidates.find((c) => c >= roughStep) || candidates[candidates.length - 1];
  const max = Math.ceil(target / step) * step;
  const ticks = [];
  for (let v = 0; v <= max + step / 1000; v += step) {
    ticks.push(Number(v.toFixed(6)));
  }
  return { max, step, ticks };
}

function formatCompactUnit(v) {
  if (v >= 1000) {
    const k = v / 1000;
    return `${Number.isInteger(k) ? k : formatDecId(k, 1)}K`;
  }
  return String(v);
}

/* ==========================================================================
   Grafik batang berdampingan: Penduduk (Juta) vs Rumah Ibadah (Ribu)
   ========================================================================== */
export function RegionalBarChart({ data = [], metric = 'both', height = 200 }) {
  const [hoveredReg, setHoveredReg] = useState(null);
  const [barTipPos, setBarTipPos] = useState({ x: 0, y: 0 });
  const [isInView, setIsInView] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const wrapRef = useRef(null);

  const hasData = data.length > 0;

  useEffect(() => {
    if (isInView || !hasData) return undefined;
    const node = wrapRef.current;
    if (!node) return undefined;
    if (typeof window.IntersectionObserver !== 'function') {
      const t = window.setTimeout(() => setIsInView(true), 16);
      return () => window.clearTimeout(t);
    }
    const observer = new window.IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isInView, hasData]);

  const { max, ticks } = useMemo(() => {
    const values = data.flatMap((r) => [Number(r.pendudukJuta) || 0, Number(r.rumahRibu) || 0]);
    return niceScale(Math.max(...values, 1), 5);
  }, [data]);

  if (!data.length) {
    return (
      <div style={{ textAlign: 'center', padding: '28px 0', color: '#94A3B8', fontSize: '0.85rem' }}>
        Belum ada data perbandingan wilayah.
      </div>
    );
  }

  const barAreaHeight = height - 40;
  const animKey = `${metric}-${data.map((r) => `${r.wilayah}:${r.pendudukJuta}:${r.rumahRibu}`).join('|')}`;

  const handleBarMove = (e, reg) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const rawX = e.clientX - rect.left + 12;
    const maxX = Math.max(12, (rect.width || 320) - 205);
    setBarTipPos({
      x: Math.min(rawX, maxX),
      y: Math.max(6, e.clientY - rect.top - 72)
    });
    setHoveredReg(reg);
  };

  return (
    <div
      ref={wrapRef}
      key={animKey}
      className={`pimpinan-bars-container pimp-bars-animated ${isInView ? 'is-in-view' : ''}`}
      style={{ height, position: 'relative' }}
      onMouseLeave={() => setHoveredReg(null)}
    >
      <div className="pimpinan-bars-scale-y" style={{ paddingBottom: 30 }}>
        {[...ticks].reverse().map((t) => (
          <span key={t}>{Number(t).toLocaleString('id-ID')}</span>
        ))}
      </div>
      <div className="pimpinan-bars-columns">
        {data.map((reg, idx) => {
          const pVal = Number(reg.pendudukJuta) || 0;
          const rVal = Number(reg.rumahRibu) || 0;
          const pHeight = Math.min(100, (pVal / max) * 100);
          const rHeight = Math.min(100, (rVal / max) * 100);
          const pLabel = pVal >= 100 ? formatDecId(pVal, 1) : pVal.toLocaleString('id-ID');
          const rLabel = rVal >= 100 ? formatDecId(rVal, 1) : rVal.toLocaleString('id-ID');
          const isHovered = hoveredReg?.wilayah === reg.wilayah;
          const isDimmed = hoveredReg !== null && !isHovered;
          return (
            <div
              key={reg.wilayah}
              className={`pimpinan-bar-group pimp-bar-group ${isHovered ? 'is-hovered' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
              style={{ width: '18%', '--grp-idx': idx, cursor: 'pointer' }}
              onMouseMove={(e) => handleBarMove(e, reg)}
              onMouseLeave={() => setHoveredReg(null)}
            >
              <div className="pimpinan-bars-pair" style={{ height: barAreaHeight - 18, gap: '4px' }}>
                {metric !== 'rumah' && (
                  <div className="bar-wrapper">
                    <span className="bar-val pimp-bar-val" style={{ fontSize: '0.6rem', whiteSpace: 'nowrap', letterSpacing: '-0.02em' }}>
                      {pLabel}
                    </span>
                    <div className="bar-item bar-dark pimp-bar-rise" style={{ height: `${pHeight}%` }} />
                  </div>
                )}
                {metric !== 'penduduk' && (
                  <div className="bar-wrapper">
                    <span className="bar-val pimp-bar-val pimp-bar-val-light" style={{ fontSize: '0.6rem', whiteSpace: 'nowrap', letterSpacing: '-0.02em' }}>
                      {rLabel}
                    </span>
                    <div className="bar-item bar-light pimp-bar-rise pimp-bar-rise-light" style={{ height: `${rHeight}%` }} />
                  </div>
                )}
              </div>
              <span
                className="bar-label"
                style={{ fontSize: '0.66rem', whiteSpace: 'normal', lineHeight: 1.2, minHeight: 26 }}
              >
                {reg.wilayah}
              </span>
            </div>
          );
        })}
      </div>

      {hoveredReg && (
        <div
          className="pimpinan-map-floating-tooltip pimp-scatter-tooltip"
          style={{
            left: `${barTipPos.x}px`,
            top: `${barTipPos.y}px`
          }}
        >
          <div className="map-tip-title">Wilayah {hoveredReg.wilayah}</div>
          <div>
            Penduduk: <strong>{formatDecId(hoveredReg.pendudukJuta, 2)} Juta Jiwa</strong>
          </div>
          <div>
            Rumah Ibadah: <strong>{formatDecId(hoveredReg.rumahRibu, 1)} Ribu Unit</strong>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   Scatter plot Penduduk (Juta Jiwa) vs Rumah Ibadah (Unit) + garis regresi
   Satu titik = satu provinsi pada satu tahun (data aktual database).
   ========================================================================== */
export function ScatterPlotChart({ points = [], korelasi = null }) {
  const wrapRef = useRef(null);
  const [hovered, setHovered] = useState(null);
  const [tipPos, setTipPos] = useState({ x: 0, y: 0 });
  const [replayTick, setReplayTick] = useState(0);
  const [isInView, setIsInView] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const VB_W = 440;
  const VB_H = 248;
  const M = { left: 46, right: 14, top: 36, bottom: 40 };
  const plotW = VB_W - M.left - M.right;
  const plotH = VB_H - M.top - M.bottom;

  const chart = useMemo(() => {
    const valid = points
      .filter((p) => Number(p.pendudukJuta) > 0)
      .sort((a, b) => Number(a.pendudukJuta) - Number(b.pendudukJuta));
    if (valid.length < 2) return null;

    const xs = niceScale(Math.max(...valid.map((p) => p.pendudukJuta)), 5);
    const ys = niceScale(Math.max(...valid.map((p) => p.rumahIbadah)), 4);

    // Regresi linier (OLS) pada nilai asli
    const n = valid.length;
    const mx = valid.reduce((s, p) => s + p.pendudukJuta, 0) / n;
    const my = valid.reduce((s, p) => s + p.rumahIbadah, 0) / n;
    let sxy = 0;
    let sxx = 0;
    for (const p of valid) {
      sxy += (p.pendudukJuta - mx) * (p.rumahIbadah - my);
      sxx += (p.pendudukJuta - mx) ** 2;
    }
    const slope = sxx > 0 ? sxy / sxx : 0;
    const intercept = my - slope * mx;

    return { valid, xs, ys, slope, intercept };
  }, [points]);

  const hasChart = Boolean(chart);

  useEffect(() => {
    if (isInView || !hasChart) return undefined;
    const node = wrapRef.current;
    if (!node) return undefined;
    if (typeof window.IntersectionObserver !== 'function') {
      const t = window.setTimeout(() => setIsInView(true), 16);
      return () => window.clearTimeout(t);
    }
    const observer = new window.IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.22 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isInView, hasChart]);

  if (!chart) {
    return (
      <div style={{ textAlign: 'center', padding: '40px 0', color: '#94A3B8', fontSize: '0.85rem' }}>
        Data observasi belum tersedia.
      </div>
    );
  }

  const { valid, xs, ys, slope, intercept } = chart;
  const toX = (v) => M.left + (v / xs.max) * plotW;
  const toY = (v) => M.top + plotH - (v / ys.max) * plotH;

  // Garis regresi dibatasi pada area plot
  const yAt = (x) => slope * x + intercept;
  let lx0 = 0;
  let lx1 = xs.max;
  let ly0 = yAt(lx0);
  let ly1 = yAt(lx1);
  if (ly0 < 0) {
    lx0 = slope > 0 ? -intercept / slope : 0;
    ly0 = 0;
  }
  if (ly1 > ys.max) {
    lx1 = slope > 0 ? (ys.max - intercept) / slope : xs.max;
    ly1 = ys.max;
  }

  const handleMove = (e, pt) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const rawX = e.clientX - rect.left + 12;
    const maxX = Math.max(12, (rect.width || 300) - 190);
    setTipPos({
      x: Math.min(rawX, maxX),
      y: Math.max(6, e.clientY - rect.top - 62)
    });
    setHovered(pt);
  };

  return (
    <div
      ref={wrapRef}
      className={`pimpinan-scatter-wrap pimp-scatter-animated ${isInView ? 'is-in-view' : ''}`}
      style={{ position: 'relative' }}
    >
      {korelasi !== null && korelasi !== undefined && (
        <button
          type="button"
          className="pimpinan-korelasi-badge pimp-korelasi-badge"
          style={{ cursor: 'pointer' }}
          onClick={() => setReplayTick((t) => t + 1)}
          title="Koefisien korelasi Pearson (r) antara jumlah penduduk dan jumlah rumah ibadah. Klik untuk memutar ulang animasi regresi."
        >
          <span>Korelasi: {formatDecId(korelasi, 2)}</span>
          <Info size={13} color="#064E3B" />
        </button>
      )}

      <svg key={`${valid.length}-${korelasi}-${replayTick}`} viewBox={`0 0 ${VB_W} ${VB_H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {/* Grid & tick Y */}
        {ys.ticks.map((t) => (
          <g key={`y-${t}`}>
            <line x1={M.left} x2={VB_W - M.right} y1={toY(t)} y2={toY(t)} stroke="#EEF2F6" strokeWidth="1" />
            <text x={M.left - 6} y={toY(t) + 3.5} textAnchor="end" fontSize="9.5" fill="#64748B">
              {formatCompactUnit(t)}
            </text>
          </g>
        ))}
        {/* Grid & tick X */}
        {xs.ticks.map((t) => (
          <g key={`x-${t}`}>
            <line x1={toX(t)} x2={toX(t)} y1={M.top} y2={M.top + plotH} stroke="#F4F6F9" strokeWidth="1" />
            <text x={toX(t)} y={M.top + plotH + 14} textAnchor="middle" fontSize="9.5" fill="#64748B">
              {Number(t).toLocaleString('id-ID')}
            </text>
          </g>
        ))}

        {/* Sumbu */}
        <line x1={M.left} x2={M.left} y1={M.top} y2={M.top + plotH} stroke="#CBD5E1" />
        <line x1={M.left} x2={VB_W - M.right} y1={M.top + plotH} y2={M.top + plotH} stroke="#CBD5E1" />

        {/* Judul sumbu */}
        <text
          x={VB_W / 2 + M.left / 2}
          y={VB_H - 6}
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill="#475569"
        >
          Jumlah Penduduk (Juta Jiwa)
        </text>
        <text
          transform={`translate(11 ${M.top + plotH / 2}) rotate(-90)`}
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill="#475569"
        >
          Jumlah Rumah Ibadah (Unit)
        </text>

        {/* Crosshair helper lines when hovering a point */}
        {hovered && (
          <g className="pimp-scatter-crosshair" style={{ pointerEvents: 'none' }}>
            <line
              x1={M.left}
              x2={toX(hovered.pendudukJuta)}
              y1={toY(hovered.rumahIbadah)}
              y2={toY(hovered.rumahIbadah)}
              stroke="#10B981"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              strokeOpacity="0.7"
            />
            <line
              x1={toX(hovered.pendudukJuta)}
              x2={toX(hovered.pendudukJuta)}
              y1={toY(hovered.rumahIbadah)}
              y2={M.top + plotH}
              stroke="#10B981"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              strokeOpacity="0.7"
            />
          </g>
        )}

        {/* Pita koridor tren di sekitar garis regresi */}
        <polygon
          points={`${toX(lx0)},${Math.max(M.top, toY(ly0) - 10)} ${toX(lx1)},${Math.max(M.top, toY(ly1) - 10)} ${toX(lx1)},${Math.min(M.top + plotH, toY(ly1) + 10)} ${toX(lx0)},${Math.min(M.top + plotH, toY(ly0) + 10)}`}
          fill="#10B981"
          fillOpacity="0.08"
          className="pimp-scatter-corridor"
        />

        {/* Glow di balik garis regresi */}
        <line
          x1={toX(lx0)}
          y1={toY(ly0)}
          x2={toX(lx1)}
          y2={toY(ly1)}
          stroke="#10B981"
          strokeWidth="6"
          strokeOpacity="0.18"
          strokeLinecap="round"
          pathLength="100"
          className="pimp-scatter-regline-glow"
        />

        {/* Garis regresi */}
        <line
          x1={toX(lx0)}
          y1={toY(ly0)}
          x2={toX(lx1)}
          y2={toY(ly1)}
          stroke="#34D399"
          strokeWidth="2.3"
          strokeLinecap="round"
          pathLength="100"
          className="pimp-scatter-regline"
        />

        {/* Titik observasi (stagger kiri ke kanan mengikuti sebaran) */}
        {valid.map((pt, idx) => {
          const isActive =
            hovered &&
            hovered.provinsi === pt.provinsi &&
            hovered.tahun === pt.tahun;
          const isDimmed = Boolean(hovered) && !isActive;
          const xNorm = valid.length > 1 ? idx / (valid.length - 1) : 0;
          return (
            <g
              key={`${pt.kode_wilayah || pt.provinsi}-${pt.tahun}-${idx}`}
              className={`pimp-scatter-pt ${isDimmed ? 'is-dimmed' : ''}`}
              style={{ '--pt-delay': `${(0.18 + xNorm * 0.72).toFixed(3)}s` }}
            >
              {isActive && (
                <circle
                  cx={toX(pt.pendudukJuta)}
                  cy={toY(pt.rumahIbadah)}
                  r="8.5"
                  fill="rgba(16, 185, 129, 0.2)"
                  stroke="#10B981"
                  strokeWidth="1.3"
                  className="pimp-scatter-pulse-ring"
                  style={{ pointerEvents: 'none' }}
                />
              )}
              <circle
                cx={toX(pt.pendudukJuta)}
                cy={toY(pt.rumahIbadah)}
                r={isActive ? '4.8' : '3'}
                fill={isActive ? '#10B981' : '#064E3B'}
                fillOpacity={isActive ? '1' : '0.86'}
                stroke={isActive ? '#FFFFFF' : 'none'}
                strokeWidth="1.2"
                style={{ pointerEvents: 'none', transition: 'r 140ms ease, fill 140ms ease' }}
              />
              <circle
                cx={toX(pt.pendudukJuta)}
                cy={toY(pt.rumahIbadah)}
                r="6.5"
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onMouseMove={(e) => handleMove(e, pt)}
                onMouseLeave={() => setHovered(null)}
              />
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div
          className="pimpinan-map-floating-tooltip pimp-scatter-tooltip"
          style={{
            left: `${tipPos.x}px`,
            top: `${tipPos.y}px`
          }}
        >
          <div className="map-tip-title">
            {hovered.provinsi} ({hovered.tahun})
          </div>
          <div>
            Penduduk: <strong>{Number(hovered.penduduk).toLocaleString('id-ID')}</strong> Jiwa
          </div>
          <div>
            Rumah Ibadah: <strong>{Number(hovered.rumahIbadah).toLocaleString('id-ID')}</strong> Unit
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   Label Nama Provinsi & Titik Pin pada Peta SVG Indonesia (viewBox 0 0 580 235)
   ========================================================================== */
export const PROVINCE_MAP_LABELS = [
  // Sumatera
  { name: 'Aceh', short: 'Aceh', cx: 31, cy: 42, dy: -3.5 },
  { name: 'Sumatera Utara', short: 'Sumut', cx: 60, cy: 66, dy: -3.5 },
  { name: 'Riau', short: 'Riau', cx: 96, cy: 84, dy: -3.5 },
  { name: 'Kepulauan Riau', short: 'Kepri', cx: 134, cy: 76, dy: -3.5 },
  { name: 'Sumatera Barat', short: 'Sumbar', cx: 74, cy: 106, dy: 7.5 },
  { name: 'Jambi', short: 'Jambi', cx: 108, cy: 113, dy: -3.5 },
  { name: 'Kep. Bangka Belitung', short: 'Babel', cx: 152, cy: 120, dy: -3.5 },
  { name: 'Sumatera Selatan', short: 'Sumsel', cx: 124, cy: 133, dy: -3.5 },
  { name: 'Bengkulu', short: 'Bengkulu', cx: 96, cy: 141, dy: 7.5 },
  { name: 'Lampung', short: 'Lampung', cx: 130, cy: 155, dy: -3.5 },

  // Jawa & Nusa Tenggara
  { name: 'Banten', short: 'Banten', cx: 139, cy: 176, dy: 8.5 },
  { name: 'DKI Jakarta', short: 'DKI', cx: 155, cy: 169, dy: -4.5 },
  { name: 'Jawa Barat', short: 'Jabar', cx: 168, cy: 180, dy: 8.5 },
  { name: 'Jawa Tengah', short: 'Jateng', cx: 194, cy: 181, dy: -4.5 },
  { name: 'DI Yogyakarta', short: 'DIY', cx: 198, cy: 193, dy: 8.5 },
  { name: 'Jawa Timur', short: 'Jatim', cx: 226, cy: 188, dy: -4.5 },
  { name: 'Bali', short: 'Bali', cx: 254, cy: 198, dy: -4.5 },
  { name: 'Nusa Tenggara Barat', short: 'NTB', cx: 286, cy: 201, dy: 8.5 },
  { name: 'Nusa Tenggara Timur', short: 'NTT', cx: 334, cy: 204, dy: 8.5 },

  // Kalimantan
  { name: 'Kalimantan Barat', short: 'Kalbar', cx: 206, cy: 98, dy: -3.5 },
  { name: 'Kalimantan Tengah', short: 'Kalteng', cx: 234, cy: 115, dy: 7.5 },
  { name: 'Kalimantan Selatan', short: 'Kalsel', cx: 261, cy: 133, dy: 7.5 },
  { name: 'Kalimantan Timur', short: 'Kaltim', cx: 272, cy: 95, dy: -3.5 },
  { name: 'Kalimantan Utara', short: 'Kaltara', cx: 268, cy: 62, dy: -3.5 },

  // Sulawesi
  { name: 'Sulawesi Utara', short: 'Sulut', cx: 369, cy: 76, dy: -4 },
  { name: 'Gorontalo', short: 'Gorontalo', cx: 341, cy: 83, dy: -4 },
  { name: 'Sulawesi Tengah', short: 'Sulteng', cx: 331, cy: 106, dy: -3.5 },
  { name: 'Sulawesi Barat', short: 'Sulbar', cx: 304, cy: 121, dy: -3.5 },
  { name: 'Sulawesi Selatan', short: 'Sulsel', cx: 315, cy: 145, dy: 7.5 },
  { name: 'Sulawesi Tenggara', short: 'Sultra', cx: 344, cy: 148, dy: 7.5 },

  // Maluku & Papua
  { name: 'Maluku Utara', short: 'Malut', cx: 409, cy: 86, dy: -3.5 },
  { name: 'Maluku', short: 'Maluku', cx: 428, cy: 138, dy: -3.5 },
  { name: 'Papua Barat', short: 'Papua Barat', cx: 474, cy: 122, dy: -3.5 },
  { name: 'Papua', short: 'Papua', cx: 538, cy: 156, dy: -3.5 }
];

export function PimpinanAtlasBackdrop() {
  const lonLines = [
    { x: 35, label: '95°BT' },
    { x: 145, label: '105°BT' },
    { x: 255, label: '115°BT' },
    { x: 365, label: '125°BT' },
    { x: 475, label: '135°BT' }
  ];
  const latLines = [
    { y: 42, label: '5°LU', isEquator: false },
    { y: 100, label: '0° Khatulistiwa', isEquator: true },
    { y: 158, label: '5°LS', isEquator: false },
    { y: 212, label: '10°LS', isEquator: false }
  ];

  const seaLabels = [
    { text: 'SAMUDRA HINDIA', x: 105, y: 214, size: 6.2, spacing: '0.18em' },
    { text: 'SAMUDRA PASIFIK', x: 485, y: 46, size: 6.0, spacing: '0.16em' },
    { text: 'LAUT JAWA', x: 205, y: 162, size: 5.2, spacing: '0.14em' },
    { text: 'LAUT CINA SELATAN', x: 155, y: 52, size: 5.0, spacing: '0.12em' },
    { text: 'LAUT SULAWESI', x: 335, y: 58, size: 4.8, spacing: '0.12em' },
    { text: 'LAUT BANDA', x: 392, y: 168, size: 5.0, spacing: '0.14em' },
    { text: 'LAUT ARAFURU', x: 472, y: 204, size: 5.0, spacing: '0.14em' },
    { text: 'SELAT MALAKA', x: 78, y: 50, size: 4.4, spacing: '0.08em' }
  ];

  return (
    <g className="pimpinan-atlas-backdrop" style={{ pointerEvents: 'none' }}>
      <defs>
        <linearGradient id="atlasOceanGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#89C6EE" />
          <stop offset="48%" stopColor="#AEDAF6" />
          <stop offset="100%" stopColor="#7ABAE6" />
        </linearGradient>
        <filter id="atlasIslandRelief" x="-5%" y="-5%" width="110%" height="110%">
          <feDropShadow dx="0" dy="0" stdDeviation="2.2" floodColor="#E0F4FF" floodOpacity="0.95" />
          <feDropShadow dx="0.8" dy="1.1" stdDeviation="0.9" floodColor="#1E4E68" floodOpacity="0.42" />
        </filter>
      </defs>

      {/* Latar Samudra Biru Atlas */}
      <rect x="-40" y="-40" width="660" height="320" fill="url(#atlasOceanGrad)" />

      {/* Garis Bujur (Longitude) */}
      {lonLines.map((ln) => (
        <g key={ln.label}>
          <line
            x1={ln.x}
            y1={18}
            x2={ln.x}
            y2={230}
            stroke="#3B7EA8"
            strokeOpacity="0.28"
            strokeWidth="0.45"
            strokeDasharray="2 2"
          />
          <text
            x={ln.x + 2}
            y={25}
            fontSize="4.3"
            fontWeight="700"
            fill="#1D5B82"
            opacity="0.85"
          >
            {ln.label}
          </text>
        </g>
      ))}

      {/* Garis Lintang (Latitude) & Garis Khatulistiwa */}
      {latLines.map((lt) => (
        <g key={lt.label}>
          <line
            x1={12}
            y1={lt.y}
            x2={568}
            y2={lt.y}
            stroke={lt.isEquator ? '#DC2626' : '#3B7EA8'}
            strokeOpacity={lt.isEquator ? '0.52' : '0.28'}
            strokeWidth={lt.isEquator ? '0.75' : '0.45'}
            strokeDasharray={lt.isEquator ? '4 2.5' : '2 2'}
          />
          <text
            x={15}
            y={lt.y - 2}
            fontSize="4.3"
            fontWeight="700"
            fill={lt.isEquator ? '#B91C1C' : '#1D5B82'}
            opacity="0.9"
          >
            {lt.label}
          </text>
        </g>
      ))}

      {/* Label Nama Samudra & Laut */}
      {seaLabels.map((s) => (
        <text
          key={s.text}
          x={s.x}
          y={s.y}
          textAnchor="middle"
          fontSize={s.size}
          fontStyle="italic"
          fontWeight="700"
          fill="#18577E"
          opacity="0.68"
          style={{ letterSpacing: s.spacing, userSelect: 'none' }}
        >
          {s.text}
        </text>
      ))}

      {/* Kompas Arah Mata Angin (Kanan Atas) */}
      <g transform="translate(546, 36)">
        <circle cx="0" cy="0" r="10.5" fill="rgba(255,255,255,0.78)" stroke="#296991" strokeWidth="0.6" />
        <polygon points="0,-8.5 2.2,0 0,-1.5 -2.2,0" fill="#DC2626" />
        <polygon points="0,8.5 2.2,0 0,1.5 -2.2,0" fill="#1E3A8A" />
        <text x="0" y="-11.5" textAnchor="middle" fontSize="5" fontWeight="800" fill="#0F172A">
          U
        </text>
      </g>

      {/* Skala Peta Atlas (Kanan Bawah) */}
      <g transform="translate(476, 219)">
        <rect x="-4" y="-6.5" width="84" height="11" rx="2.5" fill="rgba(255,255,255,0.75)" stroke="#296991" strokeWidth="0.4" />
        <rect x="0" y="-1.5" width="18" height="2.2" fill="#0F172A" />
        <rect x="18" y="-1.5" width="18" height="2.2" fill="#FFFFFF" stroke="#0F172A" strokeWidth="0.4" />
        <rect x="36" y="-1.5" width="18" height="2.2" fill="#0F172A" />
        <text x="57" y="1" fontSize="4.2" fontWeight="700" fill="#0F172A">
          500 km
        </text>
      </g>
    </g>
  );
}

export function PimpinanMapProvinceLabels({
  hoveredProvName = null,
  selectedProvName = null,
  compact = false,
  onHoverProvince = null,
  onLeaveProvince = null
}) {
  const fontSize = compact ? 5.6 : 6.2;
  const activeFontSize = compact ? 8.2 : 9.0;
  const interactive = typeof onHoverProvince === 'function';

  // Render active (hovered/selected) label last so it always appears on top of neighboring labels
  const sortedLabels = useMemo(() => {
    return [...PROVINCE_MAP_LABELS].sort((a, b) => {
      const aActive = a.name === hoveredProvName || a.name === selectedProvName ? 1 : 0;
      const bActive = b.name === hoveredProvName || b.name === selectedProvName ? 1 : 0;
      return aActive - bActive;
    });
  }, [hoveredProvName, selectedProvName]);

  return (
    <g
      className="pimpinan-map-labels-layer"
      style={{ pointerEvents: interactive ? 'auto' : 'none' }}
    >
      {sortedLabels.map((lbl) => {
        const isActive =
          (hoveredProvName && hoveredProvName === lbl.name) ||
          (selectedProvName && selectedProvName === lbl.name);
        const textToShow = isActive ? lbl.name : lbl.short;
        const badgeWidth = Math.max(36, textToShow.length * (activeFontSize * 0.62) + 10);
        const badgeHeight = activeFontSize + 5.5;
        const badgeY = lbl.dy < 0 ? lbl.dy - activeFontSize - 1.5 : lbl.dy - activeFontSize + 1;

        return (
          <g
            key={lbl.name}
            transform={`translate(${lbl.cx}, ${lbl.cy})`}
            style={{ cursor: interactive ? 'pointer' : 'default' }}
            onMouseMove={
              interactive
                ? (e) => {
                    onHoverProvince(lbl.name, e);
                  }
                : undefined
            }
            onMouseLeave={interactive && onLeaveProvince ? onLeaveProvince : undefined}
          >
            <circle
              cx={0}
              cy={0}
              r={isActive ? 3.2 : 1.85}
              fill={isActive ? '#F59E0B' : '#DC2626'}
              stroke="#FFFFFF"
              strokeWidth={isActive ? 1.1 : 0.75}
            />
            {isActive ? (
              <g>
                <rect
                  x={-badgeWidth / 2}
                  y={badgeY}
                  width={badgeWidth}
                  height={badgeHeight}
                  rx={3.5}
                  fill="#0F172A"
                  stroke="#FBBF24"
                  strokeWidth={1}
                />
                <text
                  x={0}
                  y={badgeY + badgeHeight - 3.2}
                  textAnchor="middle"
                  fontSize={activeFontSize}
                  fontWeight="800"
                  fill="#FFFFFF"
                  style={{
                    letterSpacing: '0.01em',
                    userSelect: 'none'
                  }}
                >
                  {textToShow}
                </text>
              </g>
            ) : (
              <text
                x={0}
                y={lbl.dy}
                textAnchor="middle"
                fontSize={fontSize}
                fontWeight="800"
                fill="#0F172A"
                stroke="#FFFFFF"
                strokeWidth={2.3}
                strokeLinejoin="round"
                style={{
                  paintOrder: 'stroke fill',
                  letterSpacing: '-0.01em',
                  userSelect: 'none'
                }}
              >
                {textToShow}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/* ==========================================================================
   Hook & Kontrol Zoom / Pan / Layar Penuh untuk Peta SVG Pimpinan
   ========================================================================== */
const BASE_VB = { x: 12, y: 18, w: 556, h: 212 };

export function usePimpinanMapZoom() {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const dragStartRef = useRef(null);

  const clampPan = useCallback((nx, ny, z) => {
    if (z <= 1) return { x: 0, y: 0 };
    const maxW = BASE_VB.w - BASE_VB.w / z;
    const maxH = BASE_VB.h - BASE_VB.h / z;
    return {
      x: Math.max(-maxW / 2, Math.min(maxW / 2, nx)),
      y: Math.max(-maxH / 2, Math.min(maxH / 2, ny))
    };
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoom((prev) => {
      const next = Math.min(3.2, Number((prev * 1.45).toFixed(2)));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  }, [clampPan]);

  const handleZoomOut = useCallback(() => {
    setZoom((prev) => {
      const next = Math.max(1, Number((prev / 1.45).toFixed(2)));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  }, [clampPan]);

  const handleReset = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const onMouseDown = useCallback(
    (e) => {
      if (zoom <= 1) return;
      setIsDragging(true);
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: pan.x,
        panY: pan.y,
        rect: e.currentTarget.getBoundingClientRect()
      };
    },
    [zoom, pan]
  );

  const onMouseMoveDrag = useCallback(
    (e) => {
      if (!isDragging || !dragStartRef.current) return;
      const { clientX, clientY, panX, panY, rect } = dragStartRef.current;
      const scaleX = (BASE_VB.w / zoom) / Math.max(1, rect.width);
      const scaleY = (BASE_VB.h / zoom) / Math.max(1, rect.height);
      const dx = (clientX - e.clientX) * scaleX;
      const dy = (clientY - e.clientY) * scaleY;
      setPan(clampPan(panX + dx, panY + dy, zoom));
    },
    [isDragging, zoom, clampPan]
  );

  const stopDrag = useCallback(() => {
    setIsDragging(false);
    dragStartRef.current = null;
  }, []);

  const vw = BASE_VB.w / zoom;
  const vh = BASE_VB.h / zoom;
  const vx = BASE_VB.x + (BASE_VB.w - vw) / 2 + pan.x;
  const vy = BASE_VB.y + (BASE_VB.h - vh) / 2 + pan.y;
  const viewBox = `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`;

  return {
    viewBox,
    zoom,
    isDragging,
    isFullscreen,
    setIsFullscreen,
    handleZoomIn,
    handleZoomOut,
    handleReset,
    dragProps: {
      onMouseDown,
      onMouseMove: onMouseMoveDrag,
      onMouseUp: stopDrag,
      onMouseLeave: stopDrag
    }
  };
}

export function PimpinanMapZoomControls({
  zoom,
  onZoomIn,
  onZoomOut,
  onReset,
  onToggleFullscreen,
  isFullscreen = false
}) {
  return (
    <div className="pimpinan-map-zoom-toolbar" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="pimpinan-map-zoom-btn"
        onClick={onZoomIn}
        title="Perbesar Peta (Zoom In)"
        aria-label="Perbesar Peta"
      >
        <ZoomIn size={14} />
      </button>
      <button
        type="button"
        className="pimpinan-map-zoom-btn"
        onClick={onZoomOut}
        disabled={zoom <= 1}
        title="Perkecil Peta (Zoom Out)"
        aria-label="Perkecil Peta"
      >
        <ZoomOut size={14} />
      </button>
      {zoom > 1 && (
        <button
          type="button"
          className="pimpinan-map-zoom-btn"
          onClick={onReset}
          title="Reset Ukuran Peta"
          aria-label="Reset Ukuran Peta"
        >
          <RotateCcw size={13} />
        </button>
      )}
      {onToggleFullscreen && (
        <button
          type="button"
          className="pimpinan-map-zoom-btn is-expand-btn"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Tutup Tampilan Besar' : 'Buka Peta Ukuran Penuh'}
          aria-label={isFullscreen ? 'Tutup Tampilan Besar' : 'Buka Peta Ukuran Penuh'}
        >
          {isFullscreen ? <X size={14} /> : <Maximize2 size={13} />}
          <span>{isFullscreen ? 'Tutup' : 'Perbesar'}</span>
        </button>
      )}
    </div>
  );
}

/* ==========================================================================
   PETA INTERAKTIF OPENSTREETMAP + LEAFLET (SAMA SEPERTI FRONT END)
   Digunakan di seluruh halaman Pimpinan & Admin, lengkap dengan:
   - Peta asli OpenStreetMap (react-leaflet)
   - Nama Provinsi permanen di setiap titik provinsi
   - Tooltip interaktif saat kursor diarahkan (Hover)
   - Popup detail provinsi saat diklik (Click)
   - Filter Gugus Kepulauan & Tombol Layar Penuh (Perbesar Peta)
   ========================================================================== */
const LEAFLET_REGION_CENTERS = [
  { wilayah: 'Semua', center: [-1.2, 117.5], zoom: 5 },
  { wilayah: 'Jawa', center: [-7.3, 110.0], zoom: 6 },
  { wilayah: 'Sumatera', center: [0.5, 101.5], zoom: 5 },
  { wilayah: 'Sulawesi & Maluku', center: [-2.2, 123.5], zoom: 5 },
  { wilayah: 'Bali, NTB & NTT', center: [-8.7, 119.5], zoom: 6 },
  { wilayah: 'Kalimantan & Papua', center: [-1.5, 126.0], zoom: 5 }
];

const INDONESIA_FULL_BOUNDS = [
  [-11.2, 94.8],
  [6.2, 141.2]
];

function LeafletFlyAndResizeController({ center, zoom, fitIndonesia = false }) {
  const map = useMap();

  useEffect(() => {
    const syncLayout = () => {
      map.invalidateSize();
      if (fitIndonesia) {
        map.fitBounds(INDONESIA_FULL_BOUNDS, { padding: [24, 24], animate: false });
      }
    };
    const t1 = setTimeout(syncLayout, 90);
    const t2 = setTimeout(syncLayout, 360);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [map, fitIndonesia]);

  useEffect(() => {
    map.invalidateSize();
    if (fitIndonesia) {
      map.fitBounds(INDONESIA_FULL_BOUNDS, { padding: [24, 24], animate: true });
    } else if (center && zoom) {
      map.flyTo(center, zoom, { duration: 1.0 });
    }
  }, [center, zoom, fitIndonesia, map]);

  return null;
}

function getHeatmapTierMeta(stats, selectedAgama, maxHeatmapPop) {
  let ratio;
  if (selectedAgama === 'Semua') {
    ratio = Math.pow((stats.totalPenduduk || 0) / Math.max(1, maxHeatmapPop), 0.45);
  } else {
    const pct = Number(stats.agamaPercentages?.[selectedAgama] ?? 0);
    ratio = pct / 100;
  }

  // Selaras 100% dengan bar legenda .heatmap-gradient-strip: Biru -> Hijau -> Kuning -> Oranye -> Merah
  if (ratio >= 0.78) {
    return {
      radius: 15,
      fillColor: '#EF4444',
      bgColor: '#FEF2F2',
      borderColor: '#FECACA',
      textColor: '#991B1B',
      levelLabel: 'Tinggi'
    };
  }
  if (ratio >= 0.55) {
    return {
      radius: 13.5,
      fillColor: '#F97316',
      bgColor: '#FFF7ED',
      borderColor: '#FED7AA',
      textColor: '#9A3412',
      levelLabel: 'Cukup Tinggi'
    };
  }
  if (ratio >= 0.35) {
    return {
      radius: 11.5,
      fillColor: '#FACC15',
      bgColor: '#FEFCE8',
      borderColor: '#FEF08A',
      textColor: '#854D0E',
      levelLabel: 'Menengah'
    };
  }
  if (ratio >= 0.15) {
    return {
      radius: 9.5,
      fillColor: '#22C55E',
      bgColor: '#ECFDF5',
      borderColor: '#A7F3D0',
      textColor: '#065F46',
      levelLabel: 'Rendah'
    };
  }
  return {
    radius: 7.5,
    fillColor: '#3B82F6',
    bgColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    textColor: '#1E40AF',
    levelLabel: 'Sangat Rendah'
  };
}

export function PimpinanLeafletMap({
  provincesData = [],
  mode = 'rumahIbadah', // 'rumahIbadah' | 'penduduk' | 'agamaPct' | 'heatmap'
  colorPalette = 'emerald', // 'emerald' | 'frontend' | 'heatmap'
  selectedAgama = 'Islam',
  selectedJenisRumah = 'Semua',
  selectedProvinsi = '',
  year = 2025,
  height = 245,
  showRegionPills = false,
  showExpandButton = true,
  modalTitle = '',
  onSelectProvince = null
}) {
  const [selectedWilayah, setSelectedWilayah] = useState('Semua');
  const [flySource, setFlySource] = useState('province'); // 'province' | 'region'
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [prevSelectedProvinsi, setPrevSelectedProvinsi] = useState(selectedProvinsi);

  if (selectedProvinsi !== prevSelectedProvinsi) {
    setPrevSelectedProvinsi(selectedProvinsi);
    setFlySource('province');
    if (selectedProvinsi) {
      setSelectedWilayah('Semua');
    }
  }

  // Normalize province data lookup by kode_wilayah (primary) and province name (fallback)
  const { statsByCode, statsByName } = useMemo(() => {
    const byCode = {};
    const byName = {};
    for (const p of provincesData || []) {
      const name = p.provinsi || p.name;
      const code = p.kode_wilayah || p.kodeWilayah ? String(p.kode_wilayah || p.kodeWilayah) : '';
      if (!name && !code) continue;
      const totalPenduduk = Number(p.totalPenduduk ?? p.total_penduduk ?? 0);
      const totalRumahIbadah = Number(p.totalRumahIbadah ?? p.total_rumah_ibadah ?? 0);
      const rasio =
        p.rasio !== undefined
          ? Number(p.rasio)
          : totalRumahIbadah > 0
          ? Math.round(totalPenduduk / totalRumahIbadah)
          : 0;
      const rasioFormatted =
        p.rasioFormatted || (rasio > 0 ? `1 : ${rasio.toLocaleString('id-ID')}` : '-');

      const normalized = {
        ...p,
        kode_wilayah: code || p.kode_wilayah,
        provinsi: name,
        totalPenduduk,
        totalRumahIbadah,
        rasio,
        rasioFormatted
      };
      if (code) byCode[code] = normalized;
      if (name) byName[name] = normalized;
    }
    return { statsByCode: byCode, statsByName: byName };
  }, [provincesData]);

  // Max value for heatmap mode
  const maxHeatmapPop = useMemo(() => {
    const vals = Object.values(statsByName).map((s) =>
      selectedAgama === 'Semua'
        ? s.totalPenduduk
        : Number(s.agamaPenduduk?.[selectedAgama] ?? s.totalPenduduk ?? 0)
    );
    return Math.max(...vals, 1);
  }, [statsByName, selectedAgama]);

  // Resolve active selected province name (handles province name or kode_wilayah)
  const resolvedSelectedProvName = useMemo(() => {
    if (
      !selectedProvinsi ||
      selectedProvinsi === 'Semua Provinsi' ||
      selectedProvinsi === 'Seluruh Indonesia' ||
      selectedProvinsi === 'Nasional'
    ) {
      return '';
    }
    const byName = PROVINCES_GEO.find((p) => p.name === selectedProvinsi);
    if (byName) return byName.name;
    const byId = PROVINCES_GEO.find((p) => String(p.id) === String(selectedProvinsi));
    return byId ? byId.name : '';
  }, [selectedProvinsi]);

  // Compute fly target center & zoom
  const flyTarget = useMemo(() => {
    if (flySource === 'province' && resolvedSelectedProvName) {
      const found = PROVINCES_GEO.find((p) => p.name === resolvedSelectedProvName);
      if (found) {
        return { center: [found.lat, found.lon], zoom: 7 };
      }
    }
    const reg = LEAFLET_REGION_CENTERS.find((r) => r.wilayah === selectedWilayah);
    return reg || { center: [-1.2, 117.5], zoom: 5 };
  }, [flySource, resolvedSelectedProvName, selectedWilayah]);

  // Compute CircleMarker style (radius & color) matching Front-End IndonesiaMap & Pimpinan Legend
  const getCircleStyle = useCallback(
    (prov, stats, isMatchRegion, isSelectedProv) => {
      if (!isMatchRegion) {
        return {
          radius: 5.5,
          fillColor: '#94a3b8',
          fillOpacity: 0.35,
          color: '#ffffff',
          weight: 1.5
        };
      }

      let radius;
      let fillColor;

      if (mode === 'penduduk') {
        const val = stats.totalPenduduk;
        if (colorPalette === 'forest') {
          if (val >= 35_000_000) {
            radius = 15.5;
            fillColor = '#064E3B';
          } else if (val >= 10_000_000) {
            radius = 13;
            fillColor = '#1E5F4E';
          } else if (val >= 5_000_000) {
            radius = 10.5;
            fillColor = '#437A6B';
          } else if (val >= 2_000_000) {
            radius = 8.5;
            fillColor = '#7AA397';
          } else {
            radius = 7;
            fillColor = '#B6CFC7';
          }
        } else if (val >= 35_000_000) {
          radius = 15.5;
          fillColor = '#064e3b';
        } else if (val >= 10_000_000) {
          radius = 13;
          fillColor = '#059669';
        } else if (val >= 5_000_000) {
          radius = 10.5;
          fillColor = '#10b981';
        } else if (val >= 2_000_000) {
          radius = 8.5;
          fillColor = '#34d399';
        } else {
          radius = 7;
          fillColor = '#6ee7b7';
        }
      } else if (mode === 'agamaPct') {
        const pct = Number(stats.agamaPercentages?.[selectedAgama] ?? 0);
        if (pct > 75) {
          radius = 14.5;
          fillColor = '#064E3B';
        } else if (pct >= 50) {
          radius = 12.5;
          fillColor = '#059669';
        } else if (pct >= 25) {
          radius = 10.5;
          fillColor = '#10B981';
        } else if (pct >= 10) {
          radius = 8.5;
          fillColor = '#34D399';
        } else if (pct >= 5) {
          radius = 7.5;
          fillColor = '#6EE7B7';
        } else {
          radius = 6.5;
          fillColor = '#A7F3D0';
        }
      } else if (mode === 'heatmap') {
        const tier = getHeatmapTierMeta(stats, selectedAgama, maxHeatmapPop);
        radius = tier.radius;
        fillColor = tier.fillColor;
      } else {
        // mode === 'rumahIbadah'
        const count =
          selectedJenisRumah && selectedJenisRumah !== 'Semua'
            ? Number(stats.worshipByJenis?.[selectedJenisRumah] ?? 0)
            : stats.totalRumahIbadah;

        if (colorPalette === 'forest') {
          // Pure Deep Forest Green (#064E3B) tonal palette (zero tosca)
          if (count >= 40_000) {
            radius = 16;
            fillColor = '#064E3B';
          } else if (count >= 15_000) {
            radius = 13;
            fillColor = '#1E5F4E';
          } else if (count >= 5_000) {
            radius = 10.5;
            fillColor = '#437A6B';
          } else if (count >= 2_000) {
            radius = 8.5;
            fillColor = '#7AA397';
          } else {
            radius = 7;
            fillColor = '#B6CFC7';
          }
        } else if (colorPalette === 'frontend') {
          // Exact Front-End Royal Blue palette
          if (count >= 40_000) {
            radius = 16;
            fillColor = '#1d4ed8';
          } else if (count >= 15_000) {
            radius = 13;
            fillColor = '#2563eb';
          } else if (count >= 5_000) {
            radius = 10.5;
            fillColor = '#3b82f6';
          } else if (count >= 2_000) {
            radius = 8.5;
            fillColor = '#60a5fa';
          } else {
            radius = 7;
            fillColor = '#93c5fd';
          }
        } else {
          // Emerald Dashboard Palette matching Pimpinan legend tiers
          if (count > 50_000) {
            radius = 15.5;
            fillColor = '#064E3B';
          } else if (count >= 25_000) {
            radius = 13.5;
            fillColor = '#047857';
          } else if (count >= 10_000) {
            radius = 11.5;
            fillColor = '#10B981';
          } else if (count >= 5_000) {
            radius = 9.5;
            fillColor = '#34D399';
          } else if (count >= 1_000) {
            radius = 8;
            fillColor = '#6EE7B7';
          } else {
            radius = 6.8;
            fillColor = '#A7F3D0';
          }
        }
      }

      return {
        radius: isSelectedProv ? radius + 2.5 : radius,
        fillColor,
        fillOpacity: 0.92,
        color: isSelectedProv ? '#DC2626' : '#ffffff',
        weight: isSelectedProv ? 3 : 2.2
      };
    },
    [mode, colorPalette, selectedAgama, selectedJenisRumah, maxHeatmapPop]
  );

  const renderLeafletCanvas = (canvasHeight, inModal = false) => {
    const shouldFitFullIndonesia =
      inModal &&
      selectedWilayah === 'Semua' &&
      !(flySource === 'province' && resolvedSelectedProvName);

    return (
      <div
        className="pimpinan-leaflet-map-box"
        style={{
          position: 'relative',
          width: '100%',
          height: typeof canvasHeight === 'number' ? `${canvasHeight}px` : canvasHeight,
          minHeight: inModal ? '460px' : undefined,
          flex: inModal ? '1 1 auto' : undefined,
          borderRadius: '12px',
          overflow: 'hidden',
          border: '1.5px solid #cbd5e1',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)'
        }}
      >
        <MapContainer
          center={flyTarget.center}
          zoom={flyTarget.zoom}
          scrollWheelZoom={true}
          style={{ width: '100%', height: '100%' }}
        >
          <LeafletFlyAndResizeController
            center={flyTarget.center}
            zoom={flyTarget.zoom}
            fitIndonesia={shouldFitFullIndonesia}
          />

        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {PROVINCES_GEO.map((prov) => {
          const isMatchWilayah =
            selectedWilayah === 'Semua' || selectedWilayah === prov.wilayah;
          const isSelectedProv =
            Boolean(resolvedSelectedProvName) && resolvedSelectedProvName === prov.name;
          const stats = statsByCode[String(prov.id)] || statsByName[prov.name] || {
            provinsi: prov.name,
            totalPenduduk: 0,
            totalRumahIbadah: 0,
            rasio: 0,
            rasioFormatted: '-',
            agamaPercentages: {},
            agamaPenduduk: {},
            agamaRumah: {},
            worshipByJenis: {}
          };

          const style = getCircleStyle(prov, stats, isMatchWilayah, isSelectedProv);
          const heatmapMeta =
            mode === 'heatmap'
              ? getHeatmapTierMeta(stats, selectedAgama, maxHeatmapPop)
              : null;
          const displayRumah =
            selectedJenisRumah && selectedJenisRumah !== 'Semua'
              ? Number(stats.worshipByJenis?.[selectedJenisRumah] ?? 0)
              : stats.totalRumahIbadah;
          const displayAgamaPct =
            selectedAgama && selectedAgama !== 'Semua'
              ? Number(stats.agamaPercentages?.[selectedAgama] ?? 0)
              : null;
          const displayAgamaPop =
            selectedAgama && selectedAgama !== 'Semua'
              ? Number(stats.agamaPenduduk?.[selectedAgama] ?? 0)
              : null;

          return (
            <React.Fragment
              key={`${prov.id}-${mode}-${selectedAgama}-${selectedJenisRumah}-${isMatchWilayah ? '1' : '0'}`}
            >
              {/* Permanent Nama Provinsi Label */}
              <CircleMarker
                center={[prov.lat, prov.lon]}
                radius={1}
                interactive={false}
                pathOptions={{ opacity: 0, fillOpacity: 0, weight: 0 }}
              >
                <Tooltip
                  permanent
                  direction="bottom"
                  offset={[0, 8]}
                  className={`leaflet-prov-permanent-label ${isSelectedProv ? 'is-selected' : ''}`}
                >
                  <span>{prov.name}</span>
                </Tooltip>
              </CircleMarker>

              {/* Interactive Province CircleMarker with Hover Tooltip & Click Popup */}
              <CircleMarker
                center={[prov.lat, prov.lon]}
                radius={style.radius}
                pathOptions={{
                  color: style.color,
                  fillColor: style.fillColor,
                  fillOpacity: style.fillOpacity,
                  weight: style.weight
                }}
                eventHandlers={{
                  click: () => {
                    if (onSelectProvince) {
                      onSelectProvince(stats, prov);
                    }
                  }
                }}
              >
                {/* Hover Tooltip */}
                <Tooltip direction="top" offset={[0, -10]} opacity={1}>
                  <div style={{ padding: '4px 6px', minWidth: '215px' }}>
                    <div
                      style={{
                        fontSize: '0.83rem',
                        fontWeight: 800,
                        color: '#0f172a',
                        marginBottom: '2px'
                      }}
                    >
                      Provinsi {prov.name} ({year})
                    </div>
                    <div
                      style={{
                        fontSize: '0.68rem',
                        color: '#64748b',
                        marginBottom: '5px',
                        borderBottom: '1px solid #e2e8f0',
                        paddingBottom: '3px'
                      }}
                    >
                      Ibu Kota: {prov.capital} • {prov.wilayah}
                    </div>

                    <div style={{ fontSize: '0.76rem', color: '#1d4ed8', fontWeight: 800 }}>
                      🏛️ {selectedJenisRumah !== 'Semua' ? selectedJenisRumah : 'Rumah Ibadah'}:{' '}
                      {Number(displayRumah || 0).toLocaleString('id-ID')} Unit
                    </div>
                    <div
                      style={{
                        fontSize: '0.74rem',
                        color: '#047857',
                        fontWeight: 700,
                        marginTop: '2px'
                      }}
                    >
                      👥 Penduduk: {Number(stats.totalPenduduk || 0).toLocaleString('id-ID')} Jiwa
                    </div>
                    <div
                      style={{
                        fontSize: '0.71rem',
                        color: '#475569',
                        fontWeight: 600,
                        marginTop: '2px'
                      }}
                    >
                      ⚖️ Rasio: {stats.rasioFormatted}
                    </div>
                    {mode === 'heatmap' && heatmapMeta ? (
                      <div
                        style={{
                          fontSize: '0.73rem',
                          color: heatmapMeta.textColor,
                          fontWeight: 800,
                          marginTop: '4px',
                          background: heatmapMeta.bgColor,
                          border: `1px solid ${heatmapMeta.borderColor}`,
                          padding: '3px 7px',
                          borderRadius: '5px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                      >
                        <span
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            background: heatmapMeta.fillColor,
                            flexShrink: 0
                          }}
                        />
                        <span>
                          {selectedAgama === 'Semua'
                            ? `Kepadatan Penduduk • ${heatmapMeta.levelLabel}`
                            : `${selectedAgama}: ${formatDecId(displayAgamaPct ?? 0, 1)}%${
                                displayAgamaPop
                                  ? ` (${Number(displayAgamaPop).toLocaleString('id-ID')} Jiwa)`
                                  : ''
                              } • ${heatmapMeta.levelLabel}`}
                        </span>
                      </div>
                    ) : mode === 'agamaPct' && displayAgamaPct !== null ? (
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: '#064e3b',
                          fontWeight: 800,
                          marginTop: '3px',
                          background: '#ecfdf5',
                          padding: '2px 6px',
                          borderRadius: '4px'
                        }}
                      >
                        ● {selectedAgama}: {formatDecId(displayAgamaPct, 1)}%
                        {displayAgamaPop
                          ? ` (${Number(displayAgamaPop).toLocaleString('id-ID')} Jiwa)`
                          : ''}
                      </div>
                    ) : null}

                    {(stats.agamaRumah || stats.agamaPenduduk) && (() => {
                      const isPendudukMode = mode === 'penduduk' || mode === 'agamaPct' || mode === 'heatmap';
                      const rows = [
                        { key: 'Islam', label: isPendudukMode ? 'Islam' : 'Masjid', color: '#065f46' },
                        { key: 'Kristen', label: isPendudukMode ? 'Kristen' : 'Gereja Kristen', color: '#2563eb' },
                        { key: 'Katolik', label: isPendudukMode ? 'Katolik' : 'Gereja Katolik', color: '#f59e0b' },
                        { key: 'Hindu', label: isPendudukMode ? 'Hindu' : 'Pura', color: '#ea580c' },
                        { key: 'Buddha', label: isPendudukMode ? 'Buddha' : 'Vihara', color: '#8b5cf6' },
                        { key: 'Konghucu', label: isPendudukMode ? 'Konghucu' : 'Kelenteng', color: '#06b6d4' }
                      ];
                      const sourceMap = isPendudukMode ? stats.agamaPenduduk : stats.agamaRumah;
                      if (!sourceMap || Object.keys(sourceMap).length === 0) return null;
                      return (
                        <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '6px', paddingTop: '5px' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.7rem' }}>
                            <tbody>
                              {rows.map((r) => {
                                const val = Number(sourceMap[r.key] ?? 0);
                                return (
                                  <tr key={r.key}>
                                    <td style={{ padding: '1.5px 0', color: '#334155' }}>
                                      {mode !== 'heatmap' && (
                                        <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: r.color, marginRight: '5px', verticalAlign: 'middle' }} />
                                      )}
                                      {r.label}
                                    </td>
                                    <td style={{ padding: '1.5px 0 1.5px 10px', textAlign: 'right', fontWeight: val === 0 ? 500 : 700, color: val === 0 ? '#94a3b8' : '#0f172a', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                                      {val.toLocaleString('id-ID')} {isPendudukMode ? 'jiwa' : 'unit'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </div>
                </Tooltip>

                {/* Click Popup Card (Matching Front-End IndonesiaMap.jsx) */}
                <Popup>
                  <div style={{ minWidth: '245px', padding: '4px' }}>
                    <div
                      style={{
                        borderBottom: '1px solid #e2e8f0',
                        paddingBottom: '7px',
                        marginBottom: '9px'
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px'
                        }}
                      >
                        <strong style={{ fontSize: '0.95rem', color: '#064e3b' }}>
                          {prov.name}
                        </strong>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            background: '#f1f5f9',
                            color: '#475569',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            fontWeight: 600
                          }}
                        >
                          {prov.wilayah}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                        Ibu Kota: {prov.capital} • Tahun {year}
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        fontSize: '0.78rem',
                        marginBottom: onSelectProvince ? '10px' : '4px'
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '6px 8px',
                          borderRadius: '6px',
                          background: '#ecfdf5',
                          border: '1px solid #a7f3d0'
                        }}
                      >
                        <span style={{ color: '#065f46', fontWeight: 700 }}>👥 Penduduk:</span>
                        <strong style={{ color: '#047857', fontSize: '0.84rem' }}>
                          {Number(stats.totalPenduduk || 0).toLocaleString('id-ID')} Jiwa
                        </strong>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '6px 8px',
                          borderRadius: '6px',
                          background: '#eff6ff',
                          border: '1px solid #bfdbfe'
                        }}
                      >
                        <span style={{ color: '#1e40af', fontWeight: 700 }}>
                          🏛️ {selectedJenisRumah !== 'Semua' ? selectedJenisRumah : 'Rumah Ibadah'}:
                        </span>
                        <strong style={{ color: '#1d4ed8', fontSize: '0.84rem' }}>
                          {Number(displayRumah || 0).toLocaleString('id-ID')} Unit
                        </strong>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.72rem',
                          color: '#64748b',
                          padding: '2px 4px'
                        }}
                      >
                        <span>Rasio Kecukupan:</span>
                        <span style={{ fontWeight: 700, color: '#0f172a' }}>
                          {stats.rasioFormatted}
                        </span>
                      </div>

                      {mode === 'heatmap' && heatmapMeta ? (
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '0.74rem',
                            color: heatmapMeta.textColor,
                            padding: '5px 7px',
                            background: heatmapMeta.bgColor,
                            border: `1px solid ${heatmapMeta.borderColor}`,
                            borderRadius: '5px',
                            fontWeight: 800
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <span
                              style={{
                                width: '8px',
                                height: '8px',
                                borderRadius: '50%',
                                background: heatmapMeta.fillColor,
                                flexShrink: 0
                              }}
                            />
                            <span>
                              {selectedAgama === 'Semua'
                                ? 'Kepadatan Penduduk'
                                : `Pemeluk ${selectedAgama}`}
                            </span>
                          </span>
                          <span>
                            {selectedAgama === 'Semua'
                              ? heatmapMeta.levelLabel
                              : `${formatDecId(displayAgamaPct ?? 0, 1)}% • ${heatmapMeta.levelLabel}`}
                          </span>
                        </div>
                      ) : displayAgamaPct !== null && mode === 'agamaPct' ? (
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.74rem',
                            color: '#064e3b',
                            padding: '4px 6px',
                            background: '#f0fdf4',
                            borderRadius: '5px',
                            fontWeight: 700
                          }}
                        >
                          <span>Pemeluk {selectedAgama}:</span>
                          <span>{formatDecId(displayAgamaPct, 1)}%</span>
                        </div>
                      ) : null}
                    </div>

                    {(stats.agamaRumah || stats.agamaPenduduk) && (() => {
                      const isPendudukMode = mode === 'penduduk' || mode === 'agamaPct' || mode === 'heatmap';
                      const rows = [
                        { key: 'Islam', label: isPendudukMode ? 'Islam' : 'Masjid (Islam)', color: '#065f46' },
                        { key: 'Kristen', label: isPendudukMode ? 'Kristen' : 'Gereja Kristen', color: '#2563eb' },
                        { key: 'Katolik', label: isPendudukMode ? 'Katolik' : 'Gereja Katolik', color: '#f59e0b' },
                        { key: 'Hindu', label: isPendudukMode ? 'Hindu' : 'Pura (Hindu)', color: '#ea580c' },
                        { key: 'Buddha', label: isPendudukMode ? 'Buddha' : 'Vihara (Buddha)', color: '#8b5cf6' },
                        { key: 'Konghucu', label: isPendudukMode ? 'Konghucu' : 'Kelenteng (Konghucu)', color: '#06b6d4' }
                      ];
                      const sourceMap = isPendudukMode ? stats.agamaPenduduk : stats.agamaRumah;
                      if (!sourceMap || Object.keys(sourceMap).length === 0) return null;
                      return (
                        <div
                          style={{
                            borderTop: '1px solid #e2e8f0',
                            paddingTop: '7px',
                            marginBottom: onSelectProvince ? '10px' : '4px'
                          }}
                        >
                          <div
                            style={{
                              fontSize: '0.66rem',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              letterSpacing: '0.04em',
                              color: '#475569',
                              marginBottom: '4px'
                            }}
                          >
                            {isPendudukMode ? `Rincian Pemeluk Agama (${year})` : `Rincian Rumah Ibadah (${year})`}
                          </div>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.73rem' }}>
                            <tbody>
                              {rows.map((r, rIdx) => {
                                const val = Number(sourceMap[r.key] ?? 0);
                                const isZero = val === 0;
                                return (
                                  <tr key={r.key}>
                                    <td
                                      style={{
                                        padding: '3px 2px',
                                        borderBottom: rIdx < rows.length - 1 ? '1px solid #f1f5f9' : 'none',
                                        color: '#334155'
                                      }}
                                    >
                                      {mode !== 'heatmap' && (
                                        <span
                                          style={{
                                            display: 'inline-block',
                                            width: '7px',
                                            height: '7px',
                                            borderRadius: '50%',
                                            background: r.color,
                                            marginRight: '6px',
                                            verticalAlign: 'middle'
                                          }}
                                        />
                                      )}
                                      {r.label}
                                    </td>
                                    <td
                                      style={{
                                        padding: '3px 2px',
                                        borderBottom: rIdx < rows.length - 1 ? '1px solid #f1f5f9' : 'none',
                                        textAlign: 'right',
                                        fontWeight: isZero ? 500 : 700,
                                        color: isZero ? '#94a3b8' : '#0f172a',
                                        fontVariantNumeric: 'tabular-nums',
                                        whiteSpace: 'nowrap'
                                      }}
                                    >
                                      {val.toLocaleString('id-ID')} {isPendudukMode ? 'jiwa' : 'unit'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}

                    {onSelectProvince && (
                      <button
                        type="button"
                        onClick={() => onSelectProvince(stats, prov)}
                        style={{
                          width: '100%',
                          padding: '7px 12px',
                          background: '#064e3b',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Buka Rincian Provinsi &rarr;
                      </button>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            </React.Fragment>
          );
        })}
      </MapContainer>

      {/* Expand / Close Fullscreen Button Overlay */}
      {showExpandButton && (
        <button
          type="button"
          className="pimpinan-leaflet-expand-btn"
          onClick={() => setIsFullscreen(!inModal)}
          title={inModal ? 'Tutup Tampilan Penuh' : 'Perbesar Peta'}
        >
          {inModal ? <X size={14} /> : <Maximize2 size={13} />}
          <span>{inModal ? 'Tutup' : 'Perbesar'}</span>
        </button>
      )}
    </div>
    );
  };

  return (
    <div className="pimpinan-leaflet-wrapper" style={{ width: '100%', flex: 1, minWidth: 0 }}>
      {showRegionPills && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            flexWrap: 'wrap',
            marginBottom: '10px'
          }}
        >
          {LEAFLET_REGION_CENTERS.map((r) => (
            <button
              key={r.wilayah}
              type="button"
              onClick={() => {
                setFlySource('region');
                setSelectedWilayah(r.wilayah);
              }}
              style={{
                fontSize: '0.73rem',
                fontWeight: 700,
                padding: '5px 10px',
                borderRadius: '6px',
                border: '1px solid',
                cursor: 'pointer',
                transition: 'all 150ms ease',
                background: selectedWilayah === r.wilayah ? '#064E3B' : '#ffffff',
                color: selectedWilayah === r.wilayah ? '#ffffff' : '#475569',
                borderColor: selectedWilayah === r.wilayah ? '#064E3B' : '#cbd5e1'
              }}
            >
              {r.wilayah}
            </button>
          ))}
        </div>
      )}

      {renderLeafletCanvas(height, false)}

      {/* Fullscreen Map Modal rendered into document.body so parent card transforms never clip it */}
      {isFullscreen && typeof document !== 'undefined' && createPortal(
        <div className="pimpinan-modal-overlay" onClick={() => setIsFullscreen(false)}>
          <div
            className="pimpinan-modal-card pimpinan-map-fullscreen-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pimpinan-modal-header" style={{ flexShrink: 0, marginBottom: '12px' }}>
              <div>
                <h3 className="pimpinan-modal-title">
                  {modalTitle ||
                    `Peta Geografis Persebaran Provinsi di Indonesia (Tahun ${year})`}
                </h3>
                <p className="pimpinan-modal-subtitle">
                  Arahkan kursor pada titik provinsi untuk melihat tooltip atau klik provinsi untuk rincian lengkap
                </p>
              </div>
              <button
                type="button"
                className="pimpinan-modal-close"
                onClick={() => setIsFullscreen(false)}
                aria-label="Tutup Peta Layar Penuh"
              >
                <X size={20} />
              </button>
            </div>

            <div
              style={{
                flex: '1 1 auto',
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                padding: '0 2px 2px'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  flexWrap: 'wrap',
                  marginBottom: '10px',
                  flexShrink: 0
                }}
              >
                <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#475569', marginRight: '4px' }}>
                  Gugus Wilayah:
                </span>
                {LEAFLET_REGION_CENTERS.map((r) => (
                  <button
                    key={r.wilayah}
                    type="button"
                    onClick={() => {
                      setFlySource('region');
                      setSelectedWilayah(r.wilayah);
                    }}
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      padding: '5px 11px',
                      borderRadius: '6px',
                      border: '1px solid',
                      cursor: 'pointer',
                      background: selectedWilayah === r.wilayah ? '#064E3B' : '#ffffff',
                      color: selectedWilayah === r.wilayah ? '#ffffff' : '#475569',
                      borderColor: selectedWilayah === r.wilayah ? '#064E3B' : '#cbd5e1'
                    }}
                  >
                    {r.wilayah}
                  </button>
                ))}
              </div>

              {renderLeafletCanvas('100%', true)}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

const RELIGION_TREND_SERIES = [
  { key: 'Islam', label: 'Islam', color: '#064E3B' },
  { key: 'Kristen', label: 'Kristen', color: '#0284C7' },
  { key: 'Katolik', label: 'Katolik', color: '#10B981' },
  { key: 'Hindu', label: 'Hindu', color: '#F59E0B' },
  { key: 'Buddha', label: 'Buddha', color: '#38BDF8' },
  { key: 'Konghucu', label: 'Konghucu', color: '#4F46E5' }
];

/* ==========================================================================
   Grafik Multi-Garis: Tren Jumlah Penduduk Berdasarkan Agama
   ========================================================================== */
export function PimpinanReligionTrendChart({
  trendSeries = [],
  selectedWilayah = 'Nasional',
  selectedYear = ''
}) {
  const [hoveredTrendAgama, setHoveredTrendAgama] = useState(null);
  const [pinnedTrendAgama, setPinnedTrendAgama] = useState(null);
  const [hoveredYearPoint, setHoveredYearPoint] = useState(null);

  const focusedTrendAgama = hoveredTrendAgama || pinnedTrendAgama;

  const trendScaleMax = useMemo(() => {
    if (selectedWilayah === 'Nasional' || !trendSeries.length) return 250;
    const vals = trendSeries.flatMap((pt) => [
      Number(pt.IslamJuta) || 0,
      Number(pt.KristenJuta) || 0,
      Number(pt.KatolikJuta) || 0,
      Number(pt.HinduJuta) || 0,
      Number(pt.BuddhaJuta) || 0,
      Number(pt.KonghucuJuta) || 0
    ]);
    const peak = Math.max(0, ...vals);
    if (peak <= 1) return 1;
    if (peak <= 5) return 5;
    if (peak <= 10) return 10;
    if (peak <= 25) return 25;
    if (peak <= 50) return 50;
    if (peak <= 100) return 100;
    return Math.ceil(peak / 50) * 50;
  }, [selectedWilayah, trendSeries]);

  const trendYTicks = useMemo(() => {
    const ticks = [];
    for (let i = 5; i >= 0; i--) {
      const val = (trendScaleMax * i) / 5;
      ticks.push(Number.isInteger(val) ? String(val) : val.toFixed(1).replace('.', ','));
    }
    return ticks;
  }, [trendScaleMax]);

  const getChartY = (jutaVal, idxInMinor = 0) => {
    const val = Math.max(0, Number(jutaVal) || 0);
    if (selectedWilayah !== 'Nasional') {
      const ratio = Math.min(1, val / Math.max(0.1, trendScaleMax));
      return 152 - ratio * 130;
    }
    if (val >= 40) {
      const ratio = Math.min(1, (val - 40) / 220);
      return 110 - ratio * 90;
    }
    if (val >= 12) return 114;
    if (val >= 6) return 126;
    if (val >= 3) return 135;
    if (val >= 1) return 143;
    return 150 - idxInMinor;
  };

  if (!trendSeries.length) {
    return (
      <div style={{ padding: '40px 12px', textAlign: 'center', color: '#64748B', fontSize: '0.84rem' }}>
        Data tren penduduk berdasarkan agama belum tersedia.
      </div>
    );
  }

  return (
    <div>
      <div className="pimpinan-chart-legend pimp-lap-trend-legend">
        {RELIGION_TREND_SERIES.map((cfg) => {
          const isFocused = focusedTrendAgama === cfg.key;
          const isDimmed = focusedTrendAgama !== null && !isFocused;
          return (
            <button
              key={cfg.key}
              type="button"
              style={{ '--leg-color': cfg.color }}
              className={`legend-key pimp-lap-trend-leg ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
              onMouseEnter={() => setHoveredTrendAgama(cfg.key)}
              onMouseLeave={() => setHoveredTrendAgama(null)}
              onClick={() => setPinnedTrendAgama((prev) => (prev === cfg.key ? null : cfg.key))}
              title={`Hover atau klik untuk menyorot tren ${cfg.label}`}
            >
              <span className="key-dot" style={{ backgroundColor: cfg.color }} />
              <span>{cfg.label}</span>
            </button>
          );
        })}
      </div>

      <div className="pimpinan-trend-chart-wrap" style={{ position: 'relative' }}>
        <div className="pimpinan-y-axis-title">Juta Jiwa</div>
        <div className="pimpinan-bars-scale-y" style={{ height: '165px', paddingBottom: '18px' }}>
          {trendYTicks.map((tickLabel, idx) => (
            <span key={`y-tick-${idx}`}>{tickLabel}</span>
          ))}
        </div>

        <div
          className="pimpinan-line-points-canvas"
          style={{ position: 'relative', height: '185px' }}
          onMouseLeave={() => setHoveredYearPoint(null)}
        >
          <svg
            key={`${selectedYear}-${selectedWilayah}-${trendSeries.length}`}
            viewBox="0 0 520 165"
            className="pimpinan-line-svg pimp-lap-trend-svg"
            style={{ height: '160px' }}
            preserveAspectRatio="none"
          >
            <defs>
              {RELIGION_TREND_SERIES.map((cfg) => (
                <linearGradient
                  key={`dash-grad-${cfg.key}`}
                  id={`pimpDashTrendArea-${cfg.key}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={cfg.color} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={cfg.color} stopOpacity="0.01" />
                </linearGradient>
              ))}
            </defs>

            {[22, 48, 74, 100, 126, 152].map((gy) => (
              <line key={gy} x1="0" y1={gy} x2="520" y2={gy} stroke="#F1F5F9" strokeWidth="1" />
            ))}

            {hoveredYearPoint && trendSeries.length > 0 && (() => {
              const hIdx = trendSeries.findIndex((p) => String(p.tahun) === String(hoveredYearPoint.tahun));
              if (hIdx < 0) return null;
              const stepX = (520 - 90) / Math.max(1, trendSeries.length - 1);
              const hx = 45 + hIdx * stepX;
              return (
                <g className="pimp-lap-hover-guide">
                  <rect
                    x={hx - stepX * 0.32}
                    y="10"
                    width={stepX * 0.64}
                    height="146"
                    rx="6"
                    fill="#10B981"
                    fillOpacity="0.07"
                  />
                  <line
                    x1={hx}
                    y1="14"
                    x2={hx}
                    y2="156"
                    stroke="#059669"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                    strokeOpacity="0.55"
                  />
                </g>
              );
            })()}

            {trendSeries.length > 1 && (() => {
              const activeKey = focusedTrendAgama || 'Islam';
              const activeIdx = RELIGION_TREND_SERIES.findIndex((c) => c.key === activeKey);
              if (activeIdx < 0) return null;
              const firstX = 45;
              const lastX = 45 + (trendSeries.length - 1) * ((520 - 90) / Math.max(1, trendSeries.length - 1));
              const linePts = trendSeries
                .map((pt, idx) => {
                  const x = 45 + idx * ((520 - 90) / Math.max(1, trendSeries.length - 1));
                  const y = getChartY(pt[`${activeKey}Juta`], activeIdx);
                  return `${x},${y}`;
                })
                .join(' ');
              return (
                <polygon
                  key={`area-${activeKey}`}
                  points={`${firstX},152 ${linePts} ${lastX},152`}
                  fill={`url(#pimpDashTrendArea-${activeKey})`}
                  className="pimp-lap-trend-area"
                />
              );
            })()}

            {RELIGION_TREND_SERIES.map((cfg, rIdx) => {
              const points = trendSeries
                .map((pt, idx) => {
                  const x = 45 + idx * ((520 - 90) / Math.max(1, trendSeries.length - 1));
                  const y = getChartY(pt[`${cfg.key}Juta`], rIdx);
                  return `${x},${y}`;
                })
                .join(' ');
              const isFocused = focusedTrendAgama === cfg.key;
              const isDimmed = focusedTrendAgama !== null && !isFocused;

              return (
                <g
                  key={cfg.key}
                  className={`pimp-lap-series-group ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                >
                  <polyline
                    fill="none"
                    stroke={cfg.color}
                    strokeWidth={isFocused ? '3' : (cfg.key === 'Islam' ? '2.4' : '1.9')}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={points}
                    pathLength="100"
                    className="pimp-lap-trend-line"
                    style={{ '--series-idx': rIdx }}
                  />
                  {trendSeries.map((pt, idx) => {
                    const x = 45 + idx * ((520 - 90) / Math.max(1, trendSeries.length - 1));
                    const y = getChartY(pt[`${cfg.key}Juta`], rIdx);
                    const isYearHovered = hoveredYearPoint && String(hoveredYearPoint.tahun) === String(pt.tahun);
                    return (
                      <g key={`${cfg.key}-${pt.tahun}`}>
                        {isYearHovered && !isDimmed && (
                          <circle
                            cx={x}
                            cy={y}
                            r="8.5"
                            fill="none"
                            stroke={cfg.color}
                            strokeWidth="1.2"
                            className="pimp-lap-dot-halo"
                          />
                        )}
                        <circle
                          cx={x}
                          cy={y}
                          r={isFocused || isYearHovered ? '5.2' : '4'}
                          fill={cfg.color}
                          stroke="#FFFFFF"
                          strokeWidth="1.3"
                          className="pimp-lap-trend-dot"
                          style={{ cursor: 'pointer', '--series-idx': rIdx, '--dot-idx': idx }}
                          onMouseEnter={() => setHoveredYearPoint(pt)}
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {trendSeries.map((pt, idx) => {
              const stepX = (520 - 90) / Math.max(1, trendSeries.length - 1);
              const cx = 45 + idx * stepX;
              return (
                <rect
                  key={`hit-${pt.tahun}`}
                  x={Math.max(0, cx - stepX / 2)}
                  y="0"
                  width={stepX}
                  height="165"
                  fill="transparent"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredYearPoint(pt)}
                />
              );
            })}
          </svg>

          <div className="pimpinan-line-x-axis" style={{ padding: '4px 18px 0' }}>
            {trendSeries.map((pt) => {
              const isHovered = hoveredYearPoint && String(hoveredYearPoint.tahun) === String(pt.tahun);
              return (
                <span
                  key={pt.tahun}
                  onMouseEnter={() => setHoveredYearPoint(pt)}
                  className={`pimp-lap-x-year ${isHovered ? 'is-hovered' : ''}`}
                  style={{
                    cursor: 'pointer',
                    color: isHovered ? '#064E3B' : undefined,
                    fontWeight: isHovered || String(pt.tahun) === String(selectedYear) ? 800 : 600
                  }}
                >
                  {pt.tahun}
                </span>
              );
            })}
          </div>

          {hoveredYearPoint && (
            <div className="pimpinan-trend-tooltip pimp-lap-tooltip-anim">
              <div className="pimpinan-trend-tooltip-title">
                Tahun {hoveredYearPoint.tahun} (Total: {hoveredYearPoint.totalJuta.toLocaleString('id-ID')} Juta)
              </div>
              <div className="pimpinan-trend-tooltip-grid">
                {RELIGION_TREND_SERIES.map((cfg) => {
                  const isRowHighlighted = focusedTrendAgama === cfg.key;
                  return (
                    <div
                      key={cfg.key}
                      className="pimpinan-trend-tooltip-row"
                      style={{
                        opacity: focusedTrendAgama && !isRowHighlighted ? 0.52 : 1,
                        fontWeight: isRowHighlighted ? 700 : 500
                      }}
                    >
                      <span className="key-dot" style={{ backgroundColor: cfg.color }} />
                      <span>{cfg.label}:</span>
                      <strong>{Number(hoveredYearPoint[cfg.key] || 0).toLocaleString('id-ID')} Jiwa</strong>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   Grafik Garis Ganda: Prediksi Tren Penduduk & Rumah Ibadah (2021–2030)
   ========================================================================== */
export function PimpinanPredictionTrendChart({
  historicalSeries = [],
  forecastSeries = [],
  selectedWilayah = 'Nasional',
  forecastHorizon = 5,
  focusPredYear = 2026,
  onFocusYearChange = null
}) {
  const [hoveredSeries, setHoveredSeries] = useState(null);
  const [hoveredYear, setHoveredYear] = useState(null);

  const chartSeries = useMemo(
    () => [...historicalSeries, ...forecastSeries],
    [historicalSeries, forecastSeries]
  );

  const SVG_W = 900;
  const SVG_H = 215;
  const PAD_L = 42;
  const PAD_R = 38;
  const totalPts = Math.max(2, chartSeries.length);
  const getX = (idx) => PAD_L + (idx * (SVG_W - PAD_L - PAD_R)) / (totalPts - 1);

  const pendValues = chartSeries.map((p) => Number(p.pendudukJuta) || 0);
  const rumValues = chartSeries.map((p) => Number(p.rumahRibu) || 0);
  const minPend = Math.min(...pendValues, 0);
  const maxPend = Math.max(...pendValues, 1);
  const minRum = Math.min(...rumValues, 0);
  const maxRum = Math.max(...rumValues, 1);

  const getPendY = (val) => {
    const span = Math.max(0.01, maxPend - minPend);
    const norm = (Number(val) - minPend) / span;
    return 62 - norm * 26;
  };

  const getRumY = (val) => {
    const span = Math.max(0.01, maxRum - minRum);
    const norm = (Number(val) - minRum) / span;
    return 140 - norm * 26;
  };

  const lastHistIdx = Math.max(0, historicalSeries.length - 1);
  const dividerX =
    forecastSeries.length > 0
      ? (getX(lastHistIdx) + getX(lastHistIdx + 1)) / 2
      : SVG_W - PAD_R;

  if (!chartSeries.length) {
    return (
      <div style={{ padding: '44px 12px', textAlign: 'center', color: '#64748B', fontSize: '0.84rem' }}>
        Data prediksi tren belum tersedia.
      </div>
    );
  }

  const hoveredPoint = hoveredYear
    ? chartSeries.find((p) => Number(p.tahun) === Number(hoveredYear))
    : null;

  return (
    <div>
      <div className="pimpinan-pred-subbar" style={{ marginBottom: '10px' }}>
        <div className="pimpinan-chart-legend" style={{ margin: 0, gap: '14px' }}>
          <div
            className={`legend-key pimp-pred-leg-btn ${hoveredSeries === 'penduduk' ? 'is-focused' : ''} ${hoveredSeries === 'rumah' ? 'is-dimmed' : ''}`}
            onMouseEnter={() => setHoveredSeries('penduduk')}
            onMouseLeave={() => setHoveredSeries(null)}
          >
            <span className="key-dot" style={{ background: '#064E3B' }} />
            <span>Penduduk (Juta Jiwa)</span>
          </div>
          <div
            className={`legend-key pimp-pred-leg-btn ${hoveredSeries === 'rumah' ? 'is-focused' : ''} ${hoveredSeries === 'penduduk' ? 'is-dimmed' : ''}`}
            onMouseEnter={() => setHoveredSeries('rumah')}
            onMouseLeave={() => setHoveredSeries(null)}
          >
            <span className="key-dot" style={{ background: '#6EE7B7' }} />
            <span>Rumah Ibadah (Ribu Unit)</span>
          </div>
        </div>

        {hoveredPoint && (
          <div style={{ fontSize: '0.76rem', color: '#064E3B', fontWeight: 700, background: '#ECFDF5', padding: '4px 10px', borderRadius: '6px' }}>
            {hoveredPoint.tahun} ({hoveredPoint.isForecast ? 'Prediksi' : 'Aktual'}):{' '}
            {Number(hoveredPoint.penduduk || 0).toLocaleString('id-ID')} Jiwa •{' '}
            {Number(hoveredPoint.rumahIbadah || 0).toLocaleString('id-ID')} Unit (1 : {hoveredPoint.rasio || '-'})
          </div>
        )}
      </div>

      <div className="pimpinan-pred-chart-box">
        <div className="pimpinan-bars-scale-y" style={{ height: '190px', paddingBottom: '22px' }}>
          {(selectedWilayah === 'Nasional'
            ? [300, 250, 200, 150, 100, 50, 0]
            : (() => {
                const top = Math.max(6, Math.ceil((maxPend * 1.15) / 6) * 6);
                return [0, 1, 2, 3, 4, 5, 6].map((i) => Math.round((top * (6 - i)) / 6));
              })()
          ).map((tick, idx) => (
            <span key={`dash-pred-y-${idx}`}>{tick}</span>
          ))}
        </div>

        <div className="pimpinan-pred-svg-container">
          <svg
            key={`${selectedWilayah}-${forecastHorizon}-${chartSeries.length}`}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="pimpinan-pred-svg"
            preserveAspectRatio="none"
          >
            {forecastSeries.length > 0 && (
              <>
                <rect
                  x={dividerX}
                  y="10"
                  width={SVG_W - dividerX - 10}
                  height="170"
                  fill="#ECFDF5"
                  fillOpacity="0.85"
                  className="pimp-pred-forecast-zone"
                />
                <line
                  x1={dividerX}
                  y1="10"
                  x2={dividerX}
                  y2="180"
                  stroke="#94A3B8"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                  pathLength="100"
                  className="pimp-pred-divider"
                />
              </>
            )}

            {[20, 47, 74, 101, 128, 155, 180].map((gy) => (
              <line key={gy} x1="0" y1={gy} x2={SVG_W} y2={gy} stroke="#E2E8F0" strokeWidth="0.8" />
            ))}

            {(hoveredYear || focusPredYear) && chartSeries.some((p) => Number(p.tahun) === Number(hoveredYear || focusPredYear)) && (() => {
              const targetYr = hoveredYear || focusPredYear;
              const tIdx = chartSeries.findIndex((p) => Number(p.tahun) === Number(targetYr));
              if (tIdx < 0) return null;
              const gx = getX(tIdx);
              return (
                <line
                  x1={gx}
                  y1="14"
                  x2={gx}
                  y2="178"
                  stroke="#059669"
                  strokeWidth="1.2"
                  strokeDasharray="2 3"
                  strokeOpacity={hoveredYear ? '0.5' : '0.28'}
                />
              );
            })()}

            {chartSeries.length > 1 && (
              <polyline
                fill="none"
                stroke="#064E3B"
                strokeWidth={hoveredSeries === 'penduduk' ? '3.2' : '2.4'}
                pathLength="100"
                className={`pimp-pred-line ${hoveredSeries === 'rumah' ? 'is-dimmed' : ''}`}
                points={chartSeries.map((pt, idx) => `${getX(idx)},${getPendY(pt.pendudukJuta)}`).join(' ')}
              />
            )}

            {chartSeries.length > 1 && (
              <polyline
                fill="none"
                stroke="#6EE7B7"
                strokeWidth={hoveredSeries === 'rumah' ? '3.2' : '2.4'}
                pathLength="100"
                className={`pimp-pred-line ${hoveredSeries === 'penduduk' ? 'is-dimmed' : ''}`}
                points={chartSeries.map((pt, idx) => `${getX(idx)},${getRumY(pt.rumahRibu)}`).join(' ')}
              />
            )}

            {chartSeries.map((pt, idx) => {
              const x = getX(idx);
              const yPend = getPendY(pt.pendudukJuta);
              const yRum = getRumY(pt.rumahRibu);
              const isFocused = Number(pt.tahun) === Number(focusPredYear);
              const isHovered = Number(pt.tahun) === Number(hoveredYear);

              return (
                <g
                  key={pt.tahun}
                  className="pimp-pred-pt-group"
                  style={{ cursor: pt.isForecast ? 'pointer' : 'default', '--pt-idx': idx }}
                  onMouseEnter={() => setHoveredYear(pt.tahun)}
                  onMouseLeave={() => setHoveredYear(null)}
                  onClick={() => {
                    if (pt.isForecast && onFocusYearChange) onFocusYearChange(pt.tahun);
                  }}
                >
                  {isFocused && pt.isForecast && (
                    <>
                      <circle cx={x} cy={yPend} r="9" fill="none" stroke="#064E3B" strokeWidth="1.2" className="pimp-pred-focus-ring" />
                      <circle cx={x} cy={yRum} r="9" fill="none" stroke="#10B981" strokeWidth="1.2" className="pimp-pred-focus-ring" />
                    </>
                  )}
                  <circle
                    cx={x}
                    cy={yPend}
                    r={isFocused || isHovered ? '5.6' : '4.2'}
                    fill="#064E3B"
                    stroke="#FFFFFF"
                    strokeWidth="1.4"
                    className={`pimp-pred-dot ${hoveredSeries === 'rumah' ? 'is-dimmed' : ''}`}
                  />
                  <text
                    x={x}
                    y={yPend - 10}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={isFocused || isHovered ? '#064E3B' : '#0F172A'}
                    opacity={hoveredSeries === 'rumah' ? 0.3 : 1}
                  >
                    {formatDecId(pt.pendudukJuta, 2)}
                  </text>
                  <circle
                    cx={x}
                    cy={yRum}
                    r={isFocused || isHovered ? '5.6' : '4.2'}
                    fill="#34D399"
                    stroke="#FFFFFF"
                    strokeWidth="1.4"
                    className={`pimp-pred-dot ${hoveredSeries === 'penduduk' ? 'is-dimmed' : ''}`}
                  />
                  <text
                    x={x}
                    y={yRum + 17}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={isFocused || isHovered ? '#047857' : '#0F172A'}
                    opacity={hoveredSeries === 'penduduk' ? 0.3 : 1}
                  >
                    {formatDecId(pt.rumahRibu, 2)}
                  </text>
                  <text
                    x={x}
                    y="200"
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight={isFocused || pt.isForecast ? '700' : '600'}
                    fill={isFocused ? '#059669' : (pt.isForecast ? '#064E3B' : '#334155')}
                  >
                    {pt.tahun}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="pimpinan-pred-bottom-legend">
        <div className="pred-legend-pill">
          <span className="legend-item-dot">
            <span className="key-dot" style={{ background: '#064E3B' }} />
            <span>Data Aktual ({historicalSeries[0]?.tahun || 2021}–{historicalSeries[historicalSeries.length - 1]?.tahun || 2025})</span>
          </span>
          <span className="legend-item-dot">
            <span className="key-dot" style={{ background: '#6EE7B7' }} />
            <span>
              Prediksi Regresi Linier ({forecastSeries[0]?.tahun || 2026}–{forecastSeries[forecastSeries.length - 1]?.tahun || 2030})
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
