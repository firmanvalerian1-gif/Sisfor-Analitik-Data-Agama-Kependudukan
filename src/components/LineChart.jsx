import { useState, useMemo, useRef, useEffect } from 'react';
import { formatNumber } from '../services/dataService';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const LineChart = ({
  title = '',
  sublabel = 'Jumlah Penduduk',
  yTicks: propYTicks,
  dataPoints = [],
  maxVal: propMaxVal,
  minVal: propMinVal,
  metric = 'pemeluk',
  height = 220,
  lineColor = '#059669',
  areaColor = '#10b981'
}) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);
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
      { threshold: 0.15 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isInView]);

  const width = 500;
  const padding = { top: 24, right: 24, bottom: 34, left: 56 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const vals = dataPoints.map((d) => d.val).filter((v) => typeof v === 'number');
  const rawMax = vals.length ? Math.max(...vals) : 100;
  const rawMin = vals.length ? Math.min(...vals) : 0;
  const computedRange = rawMax - rawMin || 1;

  const minVal = propMinVal !== undefined ? propMinVal : Math.max(0, rawMin - computedRange * 0.15);
  const maxVal = propMaxVal !== undefined ? propMaxVal : rawMax + computedRange * 0.15;
  const range = maxVal - minVal || 1;

  // Generate dynamic ticks if not explicitly provided
  const yTicks = useMemo(() => {
    if (propYTicks && propYTicks.length) return propYTicks;
    const ticksCount = 5;
    const step = (maxVal - minVal) / (ticksCount - 1);
    const result = [];
    for (let i = 0; i < ticksCount; i++) {
      const v = maxVal - (i * step);
      if (v >= 1_000_000) {
        result.push(`${(v / 1_000_000).toFixed(0)}M`);
      } else if (v >= 1_000) {
        result.push(`${Math.round(v).toLocaleString('id-ID')}`);
      } else {
        result.push(Math.round(v).toString());
      }
    }
    return result;
  }, [propYTicks, maxVal, minVal]);

  const points = dataPoints.map((d, i) => {
    const x = padding.left + (dataPoints.length > 1 ? i / (dataPoints.length - 1) : 0.5) * chartW;
    const y = padding.top + chartH - ((d.val - minVal) / range) * chartH;
    return { ...d, x, y };
  });

  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  // Closed area path for gradient fill
  const areaD = points.length > 0
    ? `${pathD} L ${points[points.length - 1].x} ${padding.top + chartH} L ${points[0].x} ${padding.top + chartH} Z`
    : '';

  const gradientId = `grad-${title.replace(/[^a-zA-Z0-9]/g, '')}`;
  const hoveredPoint = hoveredIdx !== null && points[hoveredIdx] ? points[hoveredIdx] : null;
  const animKey = `${title}-${points.map((p) => p.val).join('-')}`;

  return (
    <div
      ref={cardRef}
      className={`card-kemenag dash-linechart-card ${isInView ? 'is-in-view' : ''}`}
      style={{ padding: '22px', '--chart-accent': lineColor }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
        <div>
          <h4 style={{ fontSize: '1.02rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
            {title}
          </h4>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-subtle)', marginTop: '2px', display: 'block' }}>
            {sublabel}
          </span>
        </div>
        <span
          className="dash-linechart-pill"
          style={{
            background: metric === 'rumahIbadah' ? '#eff6ff' : '#ecfdf5',
            color: metric === 'rumahIbadah' ? '#1d4ed8' : '#065f46',
            fontSize: '0.7rem',
            fontWeight: 700,
            padding: '3px 8px',
            borderRadius: '6px'
          }}
        >
          5 Tahun Terakhir
        </span>
      </div>

      <div style={{ position: 'relative', width: '100%' }}>
        {points.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '56px 0', color: '#94a3b8', fontSize: '0.85rem' }}>
            Data tidak tersedia.
          </div>
        ) : (
        <svg
          key={animKey}
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', height: 'auto', overflow: 'visible' }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={areaColor} stopOpacity="0.32" />
              <stop offset="100%" stopColor={areaColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y-labels */}
          {yTicks.map((label, idx) => {
            const y = padding.top + (idx / (yTicks.length - 1)) * chartH;
            return (
              <g key={idx}>
                <line
                  x1={padding.left}
                  y1={y}
                  x2={width - padding.right}
                  y2={y}
                  stroke="#f1f5f9"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                <text
                  x={padding.left - 10}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="#94a3b8"
                  fontWeight="600"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* Interactive vertical guide line on hover */}
          {hoveredPoint && (
            <line
              x1={hoveredPoint.x}
              y1={padding.top}
              x2={hoveredPoint.x}
              y2={padding.top + chartH}
              stroke={lineColor}
              strokeOpacity="0.35"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          )}

          {/* Area Gradient Fill */}
          <path d={areaD} fill={`url(#${gradientId})`} className="dash-linechart-area" />

          {/* Trend Line */}
          <path
            d={pathD}
            fill="none"
            stroke={lineColor}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength="100"
            className="dash-linechart-stroke"
          />

          {/* X Axis Ticks and Labels */}
          {points.map((p, idx) => {
            const isActive = hoveredIdx === idx;
            return (
              <text
                key={p.year}
                x={p.x}
                y={height - 8}
                textAnchor="middle"
                fontSize="10"
                fill={isActive ? lineColor : '#64748b'}
                fontWeight={isActive ? '800' : '700'}
                style={{ transition: 'fill 160ms ease' }}
              >
                {p.year}
              </text>
            );
          })}

          {/* Data Points */}
          {points.map((p, idx) => {
            const isActive = hoveredIdx === idx;
            const isLast = idx === points.length - 1;
            return (
              <g
                key={p.year}
                className="dash-linechart-pt"
                style={{ '--pt-idx': idx }}
              >
                {isLast && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="6.5"
                    fill="none"
                    stroke={lineColor}
                    strokeOpacity="0.55"
                    strokeWidth="1.5"
                    className="dash-linechart-live-ring"
                  />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isActive ? '10' : '6.5'}
                  fill={lineColor}
                  fillOpacity={isActive ? '0.2' : '0.14'}
                  style={{ transition: 'r 160ms ease, fill-opacity 160ms ease', pointerEvents: 'none' }}
                />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isActive ? '5.4' : '4.2'}
                  fill="#ffffff"
                  stroke={lineColor}
                  strokeWidth={isActive ? '3' : '2.5'}
                  style={{ cursor: 'pointer', transition: 'r 150ms ease, stroke-width 150ms ease' }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              </g>
            );
          })}
        </svg>
        )}

        {/* Hover Tooltip */}
        {hoveredPoint && (
          <div
            className="dash-linechart-tooltip"
            style={{
              position: 'absolute',
              left: `${(hoveredPoint.x / width) * 100}%`,
              top: `${hoveredPoint.y - 12}px`,
              transform: 'translate(-50%, -100%)',
              background: '#07281d',
              color: '#ffffff',
              padding: '6px 12px',
              borderRadius: '8px',
              fontSize: '0.74rem',
              fontWeight: 800,
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
              boxShadow: '0 6px 18px rgba(0,0,0,0.24)',
              zIndex: 10,
              border: '1px solid rgba(255,255,255,0.15)'
            }}
          >
            <div>Tahun {hoveredPoint.year}</div>
            <div style={{ color: '#86efac', fontWeight: 900, marginTop: '1px' }}>
              {formatNumber(hoveredPoint.val)} {metric === 'pemeluk' ? 'Jiwa' : (metric === 'rumahIbadah' ? 'Unit' : '')}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LineChart;
