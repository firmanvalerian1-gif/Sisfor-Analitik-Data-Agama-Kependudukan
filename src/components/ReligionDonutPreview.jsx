// src/components/ReligionDonutPreview.jsx
import { memo, useState, useMemo, useRef, useEffect } from 'react';

const RELIGION_PALETTE = {
  islam: '#176B4D',   // Deep green
  kristen: '#2563EB', // Blue
  katolik: '#7C3AED', // Purple
  hindu: '#EA580C',   // Orange
  buddha: '#0D9488',  // Teal
  konghucu: '#DC2626' // Red
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const formatMillions = (val) =>
  val > 0
    ? (val / 1_000_000).toLocaleString('id-ID', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 2
      })
    : '—';

const formatPemelukSub = (val) => {
  const num = Number(val) || 0;
  if (num >= 1_000_000) {
    return `${formatMillions(num)} Juta Jiwa`;
  }
  return `${Math.round(num).toLocaleString('id-ID')} Jiwa`;
};

const ReligionDonutPreview = ({ nationalSummary }) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [pinnedIdx, setPinnedIdx] = useState(null);
  const [isInView, setIsInView] = useState(() => prefersReducedMotion());
  const [sweepProgress, setSweepProgress] = useState(() => (prefersReducedMotion() ? 1 : 0));
  const wrapperRef = useRef(null);

  const { items, total } = useMemo(() => {
    const sum = Number(nationalSummary?.totalPemeluk) || 0;
    const filtered = Object.values(nationalSummary?.byAgama || []).filter(
      (religion) => Number(religion.pemeluk) > 0
    );
    const { mapped } = filtered.reduce(
      (acc, religion) => {
        const pemeluk = Number(religion.pemeluk) || 0;
        const percentage = sum > 0 ? (pemeluk / sum) * 100 : 0;
        acc.mapped.push({
          id: religion.id,
          name: religion.name,
          pemeluk,
          percentage,
          startPercent: acc.runningPercent,
          color: RELIGION_PALETTE[religion.id] || '#94A3B8'
        });
        acc.runningPercent += percentage;
        return acc;
      },
      { mapped: [], runningPercent: 0 }
    );
    return { items: mapped, total: sum };
  }, [nationalSummary]);

  // Trigger clockwise donut sweep & legend cascade when visible in viewport
  useEffect(() => {
    if (isInView) return undefined;
    const node = wrapperRef.current;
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
      { threshold: 0.2 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isInView]);

  useEffect(() => {
    if (!isInView || items.length === 0) return undefined;
    if (prefersReducedMotion()) return undefined;

    let rafId;
    const duration = 980;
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
  }, [isInView, items.length]);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : pinnedIdx;
  const hasActiveFocus = activeIdx !== null && items[activeIdx];
  const activeItem = hasActiveFocus ? items[activeIdx] : null;

  // SVG Donut geometry (padded radius keeps expanded hover stroke cleanly inside 180x180 viewBox)
  const size = 180;
  const strokeWidth = 22;
  const radius = 72;
  const circumference = 2 * Math.PI * radius;

  const slices = items.map((item, idx) => {
    const fullArc = (item.percentage / 100) * circumference;
    const startArc = (item.startPercent / 100) * circumference;
    const drawnArc = Math.max(0, Math.min(fullArc, sweepProgress * circumference - startArc));
    const strokeDasharray = `${drawnArc} ${circumference}`;
    const strokeDashoffset = -startArc;

    const isFocused = activeIdx === idx;
    const isDimmed = hasActiveFocus && !isFocused;

    return {
      ...item,
      strokeDasharray,
      strokeDashoffset,
      isFocused,
      isDimmed
    };
  });

  const animatedTotalFormatted = formatMillions(total * sweepProgress);

  const togglePin = (idx) => {
    setPinnedIdx((prev) => (prev === idx ? null : idx));
  };

  return (
    <div
      ref={wrapperRef}
      className={`donut-preview-wrapper ${isInView ? 'is-in-view' : ''}`}
    >
      {items.length === 0 && <p>Data distribusi agama tidak tersedia.</p>}

      {/* Donut Chart SVG */}
      <div className="donut-svg-box">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="donut-svg-graphic"
        >
          {/* Subtle outer orbital ring */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={87}
            fill="none"
            stroke="rgba(23, 107, 77, 0.14)"
            strokeWidth="1.25"
            strokeDasharray="6 8"
            className="donut-orbit-ring"
          />
          {/* Base soft track circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#EEF3F0"
            strokeWidth={strokeWidth}
          />
          <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            {slices.map((slice, idx) => (
              <circle
                key={slice.id}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={slice.isFocused ? strokeWidth + 5 : strokeWidth}
                strokeDasharray={slice.strokeDasharray}
                strokeDashoffset={slice.strokeDashoffset}
                strokeLinecap="butt"
                className={`donut-slice-circle ${slice.isFocused ? 'is-focused' : ''} ${slice.isDimmed ? 'is-dimmed' : ''}`}
                style={{
                  '--slice-glow': `${slice.color}55`
                }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => togglePin(idx)}
              />
            ))}
          </g>
        </svg>

        {/* Center Live Readout inside Donut */}
        <div
          key={activeItem ? activeItem.id : 'total'}
          className={`donut-center-content ${activeItem ? 'is-detail' : ''}`}
        >
          {activeItem ? (
            <>
              <div
                className="donut-center-number"
                style={{ color: activeItem.color }}
              >
                {activeItem.percentage.toLocaleString('id-ID', {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1
                })}
                %
              </div>
              <div className="donut-center-unit">{activeItem.name}</div>
              <div className="donut-center-sub">{formatPemelukSub(activeItem.pemeluk)}</div>
            </>
          ) : (
            <>
              <div className="donut-center-number">{animatedTotalFormatted}</div>
              <div className="donut-center-unit">Juta</div>
              <div className="donut-center-sub">Penduduk</div>
            </>
          )}
        </div>
      </div>

      {/* Religion Legend Table */}
      <div className="donut-legend-table">
        {items.map((item, idx) => {
          const isFocused = activeIdx === idx;
          const isDimmed = hasActiveFocus && !isFocused;
          const barWidth = isInView
            ? `${Math.max(item.percentage > 0 ? 2 : 0, Math.min(100, item.percentage))}%`
            : '0%';

          return (
            <div
              key={item.id}
              style={{
                '--row-idx': idx,
                '--row-color': item.color
              }}
              className={`donut-legend-row ${isFocused ? 'hovered' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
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
            >
              <div className="donut-legend-main">
                <div className="donut-legend-left">
                  <span
                    className="donut-legend-dot"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="donut-legend-name">{item.name}</span>
                </div>
                <div className="donut-legend-pct">
                  {item.percentage.toLocaleString('id-ID', {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1
                  })}
                  %
                </div>
              </div>
              <div className="donut-legend-bar-track" aria-hidden="true">
                <span
                  className="donut-legend-bar-fill"
                  style={{
                    width: barWidth,
                    backgroundColor: item.color
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default memo(ReligionDonutPreview);
