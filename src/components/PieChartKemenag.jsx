// src/components/PieChartKemenag.jsx
import { useState, useMemo, useRef, useEffect } from 'react';
import { formatNumber, getAvailableYears, getMasterData } from '../services/dataService';

const RELIGION_COLORS = {
  islam: '#ef4444',
  katolik: '#06b6d4',
  buddha: '#10b981',
  kristen: '#8b5cf6',
  hindu: '#f97316',
  konghucu: '#eab308'
};

const RELIGION_LABELS = {
  islam: 'Islam',
  katolik: 'Kristen Katolik',
  buddha: 'Buddha',
  kristen: 'Kristen',
  hindu: 'Hindu',
  konghucu: 'Konghucu'
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const PieChartKemenag = ({ year = getAvailableYears()[0] }) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [pinnedIdx, setPinnedIdx] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const [isInView, setIsInView] = useState(() => prefersReducedMotion());
  const [sweepProgress, setSweepProgress] = useState(() => (prefersReducedMotion() ? 1 : 0));
  const cardRef = useRef(null);

  const data = useMemo(() => {
    const totals = new Map();
    getMasterData()
      .filter((record) => record.tahun === Number(year))
      .forEach((record) => {
        totals.set(record.agama, (totals.get(record.agama) || 0) + Number(record.rumahIbadah));
      });
    return [...totals.entries()].map(([id, value]) => ({
      id,
      label: RELIGION_LABELS[id] || id,
      value,
      color: RELIGION_COLORS[id] || '#94a3b8'
    }));
  }, [year]);

  const total = data.reduce((sum, item) => sum + item.value, 0);

  // Trigger radial sweep when scrolled into view
  useEffect(() => {
    if (isInView) return undefined;
    const node = cardRef.current;
    if (!node || typeof window.IntersectionObserver !== 'function') {
      const timer = window.setTimeout(() => {
        setIsInView(true);
        setSweepProgress(1);
      }, 16);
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

  useEffect(() => {
    if (!isInView || data.length === 0) return undefined;
    if (prefersReducedMotion()) return undefined;

    let rafId;
    const duration = 920;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setSweepProgress(eased);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isInView, data.length, year]);

  const size = 230;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 12;

  const baseSlices = useMemo(() => {
    if (total <= 0) return [];
    return data.reduce(
      (acc, item) => {
        const fraction = item.value / total;
        const startFraction = acc.runningFraction;
        const startAngle = -Math.PI / 2 + startFraction * 2 * Math.PI;
        acc.items.push({
          ...item,
          fraction,
          startFraction,
          startAngle,
          percentage: ((item.value / total) * 100).toFixed(1)
        });
        acc.runningFraction += fraction;
        return acc;
      },
      { items: [], runningFraction: 0 }
    ).items;
  }, [data, total]);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : pinnedIdx;
  const hasActive = activeIdx !== null && baseSlices[activeIdx];

  const slices = baseSlices.map((item, idx) => {
    const drawnFraction = Math.max(
      0,
      Math.min(item.fraction, sweepProgress - item.startFraction)
    );
    const sliceAngle = Math.min(drawnFraction * 2 * Math.PI, Math.PI * 1.9999);
    const startAngle = item.startAngle;
    const endAngle = startAngle + sliceAngle;

    const isActive = activeIdx === idx;
    const isDimmed = hasActive && !isActive;

    const x1 = cx + radius * Math.cos(startAngle);
    const y1 = cy + radius * Math.sin(startAngle);
    const x2 = cx + radius * Math.cos(endAngle);
    const y2 = cy + radius * Math.sin(endAngle);

    const largeArc = sliceAngle > Math.PI ? 1 : 0;
    const pathData =
      drawnFraction > 0.0002
        ? `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`
        : '';

    const fullMidAngle = startAngle + (item.fraction * 2 * Math.PI) / 2;
    const popOffset = isActive ? 6.5 : 0;
    const popX = Math.cos(fullMidAngle) * popOffset;
    const popY = Math.sin(fullMidAngle) * popOffset;

    return {
      ...item,
      pathData,
      isActive,
      isDimmed,
      popTransform: `translate(${popX.toFixed(2)} ${popY.toFixed(2)})`
    };
  });

  const togglePin = (idx, e) => {
    setPinnedIdx((prev) => (prev === idx ? null : idx));
    const rect = e.currentTarget.closest('.pie-chart-wrapper')?.getBoundingClientRect();
    if (rect && e.clientX) {
      setTooltipPos({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      });
    }
  };

  return (
    <div
      ref={cardRef}
      className={`card-kemenag dash-viz-card ${isInView ? 'is-in-view' : ''}`}
      style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
    >
      <div>
        <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
          Jumlah Rumah Ibadah Berdasarkan Agama
        </h4>
        <p style={{ fontSize: '0.78rem', color: 'var(--text-subtle)', marginTop: '2px', marginBottom: '22px' }}>
          Distribusi total <strong style={{ color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{formatNumber(total)}</strong> rumah ibadah di Indonesia ({year || 'tahun tidak tersedia'})
        </p>

        {/* Pie SVG + Legend Container */}
        <div
          className="pie-chart-wrapper"
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-around',
            gap: '20px',
            flexWrap: 'wrap',
            padding: '10px 0'
          }}
        >
          {slices.length === 0 && <p>Data rumah ibadah tidak tersedia untuk tahun ini.</p>}
          {/* Floating Tooltip */}
          {activeIdx !== null && slices[activeIdx] && (
            <div
              className="dash-viz-tooltip"
              style={{
                position: 'absolute',
                left: `${tooltipPos.x}px`,
                top: `${tooltipPos.y - 12}px`,
                transform: 'translate(-50%, -100%)',
                background: '#0f172a',
                color: '#ffffff',
                padding: '8px 14px',
                borderRadius: '8px',
                fontSize: '0.74rem',
                fontWeight: 600,
                pointerEvents: 'none',
                whiteSpace: 'nowrap',
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.3), 0 8px 10px -6px rgba(0, 0, 0, 0.2)',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                zIndex: 50,
                transition: 'left 70ms ease, top 70ms ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: slices[activeIdx].color }} />
                <span style={{ fontWeight: 700, color: '#f8fafc' }}>{slices[activeIdx].label}</span>
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: slices[activeIdx].color }}>
                {formatNumber(slices[activeIdx].value)} Unit
                <span style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 500, marginLeft: '6px' }}>
                  ({slices[activeIdx].percentage}%)
                </span>
              </div>
            </div>
          )}

          {/* SVG Pie Chart */}
          <div style={{ position: 'relative' }}>
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              style={{ overflow: 'visible', filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.06))' }}
              onMouseMove={(e) => {
                const rect = e.currentTarget.closest('.pie-chart-wrapper')?.getBoundingClientRect();
                if (rect) {
                  setTooltipPos({
                    x: e.clientX - rect.left,
                    y: e.clientY - rect.top
                  });
                }
              }}
            >
              {/* Subtle outer guide ring */}
              <circle
                cx={cx}
                cy={cy}
                r={radius + 6}
                fill="none"
                stroke="rgba(15, 23, 42, 0.06)"
                strokeWidth="1.2"
                strokeDasharray="4 6"
                className="dash-pie-orbit"
              />
              {slices.map((slice, idx) => (
                slice.pathData && (
                  <path
                    key={slice.id}
                    d={slice.pathData}
                    fill={slice.color}
                    stroke="#ffffff"
                    strokeWidth="2"
                    transform={slice.popTransform}
                    className={`dash-pie-slice ${slice.isActive ? 'is-active' : ''} ${slice.isDimmed ? 'is-dimmed' : ''}`}
                    style={{ '--slice-glow': `${slice.color}66` }}
                    onMouseEnter={(e) => {
                      setHoveredIdx(idx);
                      const rect = e.currentTarget.closest('.pie-chart-wrapper')?.getBoundingClientRect();
                      if (rect) {
                        setTooltipPos({
                          x: e.clientX - rect.left,
                          y: e.clientY - rect.top
                        });
                      }
                    }}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={(e) => togglePin(idx, e)}
                  />
                )
              ))}
            </svg>
          </div>

          {/* Legend on right */}
          <div className="dash-pie-legend" style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: '165px' }}>
            {slices.map((item, idx) => {
              const isActive = activeIdx === idx;
              const isDimmed = hasActive && !isActive;
              return (
                <div
                  key={item.id}
                  style={{ '--leg-idx': idx, '--leg-color': item.color }}
                  className={`dash-pie-legend-row ${isActive ? 'is-active' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                  onMouseEnter={(e) => {
                    setHoveredIdx(idx);
                    const rect = e.currentTarget.closest('.pie-chart-wrapper')?.getBoundingClientRect();
                    const elRect = e.currentTarget.getBoundingClientRect();
                    if (rect) {
                      setTooltipPos({
                        x: elRect.left - rect.left + 60,
                        y: elRect.top - rect.top - 5
                      });
                    }
                  }}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={(e) => togglePin(idx, e)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      togglePin(idx, e);
                    }
                  }}
                  aria-pressed={pinnedIdx === idx}
                >
                  <span className="dash-pie-legend-dot" style={{ background: item.color }} />
                  <span className="dash-pie-legend-name">{item.label}</span>
                  <span className="dash-pie-legend-pct">{item.percentage}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PieChartKemenag;
