// src/components/BarChart.jsx
import { useState, useMemo, useRef, useEffect } from 'react';
import { formatNumber, getPendudukData } from '../services/dataService';

// Exact religion order, colors and styling from Tableau reference chart
const RELIGION_CONFIGS = [
  { id: 'buddha', key: 'Buddha', label: 'Buddha', color: '#355c7d' },
  { id: 'hindu', key: 'Hindu', label: 'Hindu', color: '#6f92bc' },
  { id: 'islam', key: 'Islam', label: 'Islam', color: '#e43b3f' },
  { id: 'konghucu', key: 'Konghucu', label: 'Konghucu', color: '#eb9c88' },
  { id: 'kristen', key: 'Kristen', label: 'Kristen', color: '#8c5f48' },
  { id: 'katolik', key: 'Kristen Katolik', label: 'Kristen Katolik', color: '#cfa08c' },
  { id: 'lainnya', key: 'Lainnya', label: 'Lainnya', color: '#1bb3c4' }
];

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const formatMillions = (val) =>
  `${(val / 1_000_000).toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}M`;

const BarChart = ({ year = 2025, provinsi = 'Semua' }) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [pinnedIdx, setPinnedIdx] = useState(null);
  const [isInView, setIsInView] = useState(() => prefersReducedMotion());
  const cardRef = useRef(null);

  useEffect(() => {
    if (isInView) return undefined;
    const node = cardRef.current;
    if (!node || typeof window.IntersectionObserver !== 'function') {
      const timer = window.setTimeout(() => setIsInView(true), 16);
      return () => window.clearTimeout(timer);
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.18 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isInView]);

  const religionBars = useMemo(() => {
    const activePenduduk = getPendudukData();
    let filtered = activePenduduk.filter((d) => d.tahun === Number(year));

    if (provinsi && provinsi !== 'Semua' && provinsi !== '*') {
      filtered = filtered.filter((d) => d.provinsi === provinsi);
    }

    return RELIGION_CONFIGS.map((cfg) => {
      const records = filtered.filter((d) => d.agama === cfg.key);
      const total = records.reduce((acc, curr) => acc + Number(curr.jumlah_penduduk || 0), 0);
      return {
        ...cfg,
        value: total,
        displayVal: formatMillions(total)
      };
    });
  }, [year, provinsi]);

  const maxVal = Math.max(...religionBars.map((item) => item.value), 0);
  const axisMax = maxVal || 1;
  const yTicks = Array.from({ length: 6 }, (_, index) => {
    const val = axisMax * (1 - index / 5);
    if (maxVal === 0) {
      return {
        val,
        label: index === 5 ? '0' : ''
      };
    }
    return {
      val,
      label: `${(val / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}M`
    };
  });

  const activeIdx = hoveredIdx !== null ? hoveredIdx : pinnedIdx;
  const hasActive = activeIdx !== null && religionBars[activeIdx];
  const chartHeight = 220;

  const togglePin = (idx) => {
    setPinnedIdx((prev) => (prev === idx ? null : idx));
  };

  return (
    <div
      ref={cardRef}
      className={`card-kemenag dash-viz-card dash-barchart-card ${isInView ? 'is-in-view' : ''}`}
      style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
    >
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '18px' }}>
          <div>
            <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
              Jumlah Penduduk Berdasarkan Agama
            </h4>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-subtle)', marginTop: '3px', marginBottom: 0 }}>
              Perbandingan jumlah penduduk menurut agama yang dianut{year != null ? ` (${year})` : ''}
            </p>
          </div>
          <span
            style={{
              background: '#f1f5f9',
              color: '#475569',
              fontSize: '0.7rem',
              fontWeight: 700,
              padding: '4px 9px',
              borderRadius: '6px',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            7 Klasifikasi Agama
          </span>
        </div>

        {/* Bar Chart Container */}
        <div style={{ display: 'flex', alignItems: 'stretch', height: `${chartHeight}px`, marginTop: '6px' }}>
          {/* Fixed 64px Left Axis Column (Y Label + Ticks) */}
          <div style={{ display: 'flex', alignItems: 'stretch', width: '64px', flexShrink: 0 }}>
            <div
              style={{
                writingMode: 'vertical-rl',
                transform: 'rotate(180deg)',
                fontSize: '0.68rem',
                color: '#94a3b8',
                textAlign: 'center',
                width: '16px',
                marginRight: '4px',
                fontWeight: 600
              }}
            >
              Jumlah Penduduk
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: `${chartHeight}px`, paddingRight: '8px', textAlign: 'right', flex: 1 }}>
              {yTicks.map((t, idx) => (
                <span key={`${t.label}-${idx}`} style={{ fontSize: '0.68rem', color: '#94a3b8', lineHeight: 1 }}>
                  {t.label}
                </span>
              ))}
            </div>
          </div>

          {/* Bars Area with horizontal gridlines */}
          <div style={{ position: 'relative', flex: 1, height: `${chartHeight}px`, borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'flex-end', padding: '0 4px' }}>
            {maxVal === 0 && (
              <span style={{ position: 'absolute', inset: '45% 0 auto', textAlign: 'center', color: '#94a3b8', fontSize: '0.8rem' }}>
                Data tidak tersedia.
              </span>
            )}
            {/* Gridlines */}
            {yTicks.map((t, idx) => {
              const bottomPct = (t.val / axisMax) * 100;
              return (
                <div
                  key={`grid-${t.label}-${idx}`}
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: `${bottomPct}%`,
                    borderBottom: '1px dashed #f1f5f9',
                    pointerEvents: 'none'
                  }}
                />
              );
            })}

            {/* Active horizontal level guide line */}
            {hasActive && (
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: `${maxVal > 0 ? (religionBars[activeIdx].value / maxVal) * 100 : 0}%`,
                  borderBottom: `1.5px dashed ${religionBars[activeIdx].color}`,
                  opacity: 0.45,
                  pointerEvents: 'none',
                  transition: 'bottom 180ms ease'
                }}
              />
            )}

            {/* Render Bars */}
            {religionBars.map((item, idx) => {
              const rawPct = maxVal > 0 ? (item.value / maxVal) * 100 : 0;
              const visualPct = item.value > 0 ? Math.max(1.8, rawPct) : 0;
              const isActive = activeIdx === idx;
              const isDimmed = hasActive && !isActive;

              return (
                <div
                  key={item.id}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => togglePin(idx)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    flex: 1,
                    minWidth: 0,
                    height: '100%',
                    cursor: 'pointer',
                    zIndex: 2,
                    position: 'relative'
                  }}
                >
                  {/* Tableau-style Hover Tooltip positioned near bar top */}
                  {isActive && (
                    <div
                      className="dash-viz-tooltip"
                      style={{
                        position: 'absolute',
                        bottom: `calc(${Math.min(100, Math.max(6, visualPct))}% + 10px)`,
                        ...(idx >= 5 ? { right: '0' } : idx <= 1 ? { left: '0' } : { left: '50%', transform: 'translateX(-50%)' }),
                        background: '#ffffff',
                        color: '#1e293b',
                        fontSize: '0.72rem',
                        padding: '10px 14px',
                        borderRadius: '8px',
                        boxShadow: '0 12px 28px -5px rgba(0, 0, 0, 0.16), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                        border: `1px solid ${item.color}66`,
                        whiteSpace: 'nowrap',
                        zIndex: 30,
                        pointerEvents: 'none',
                        minWidth: '170px'
                      }}
                    >
                      <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: '14px', rowGap: '4px', textAlign: 'left' }}>
                        <span style={{ color: '#64748b' }}>Agama:</span>
                        <strong style={{ color: '#0f172a', textAlign: 'right' }}>{item.label}</strong>

                        <span style={{ color: '#64748b' }}>Provinsi:</span>
                        <span style={{ color: '#334155', textAlign: 'right' }}>{provinsi === 'Semua' ? '*' : provinsi}</span>

                        <span style={{ color: '#64748b' }}>Tahun:</span>
                        <span style={{ color: '#334155', textAlign: 'right' }}>{year}</span>

                        <span style={{ color: '#64748b', fontWeight: 600 }}>Jumlah Penduduk:</span>
                        <strong style={{ color: '#0f172a', textAlign: 'right' }}>{formatNumber(item.value)}</strong>
                      </div>
                    </div>
                  )}

                  <div
                    className={`dash-bar-col ${isActive ? 'is-active' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                    style={{
                      '--bar-idx': idx,
                      '--bar-glow': `${item.color}55`,
                      width: '30px',
                      maxWidth: '72%',
                      height: `${visualPct}%`,
                      background: item.color,
                      borderRadius: '4px 4px 0 0'
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* X Axis Labels (aligned 1:1 with the 64px Y-axis offset & equal flex slots) */}
        <div style={{ display: 'flex', marginLeft: '64px', padding: '0 4px', marginTop: '10px' }}>
          {religionBars.map((item, idx) => {
            const isActive = activeIdx === idx;
            return (
              <div
                key={item.id}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => togglePin(idx)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  flex: 1,
                  minWidth: 0,
                  padding: '0 2px',
                  textAlign: 'center',
                  cursor: 'pointer'
                }}
              >
                <span
                  style={{
                    fontSize: '0.67rem',
                    color: isActive ? '#0f172a' : '#64748b',
                    fontWeight: isActive ? 800 : 600,
                    lineHeight: 1.2,
                    whiteSpace: item.label.includes(' ') ? 'normal' : 'nowrap',
                    transition: 'color 150ms ease'
                  }}
                  title={item.label}
                >
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Interactive Bottom Legend */}
        <div className="dash-bar-legend-strip">
          {religionBars.map((item, idx) => {
            const isActive = activeIdx === idx;
            const isDimmed = hasActive && !isActive;
            return (
              <div
                key={item.id}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => togglePin(idx)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    togglePin(idx);
                  }
                }}
                aria-pressed={pinnedIdx === idx}
                className={`dash-bar-legend-item ${isActive ? 'is-active' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                style={{ '--bar-idx': idx, '--leg-color': item.color }}
              >
                <span className="dash-bar-legend-dot" style={{ background: item.color }} />
                <span className="dash-bar-legend-label">{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default BarChart;
