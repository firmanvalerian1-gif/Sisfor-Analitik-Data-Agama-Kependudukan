// src/components/YearlyTrendBarChart.jsx
import { memo, useState, useRef, useEffect } from 'react';
import { formatNumber, formatCompact } from '../services/dataService';
import { IconTrendingUp } from './Icons';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Custom SVG Bar Chart for Yearly Trends (Historical 2021-2025 + Projections 2026+)
 * Allows switching between Pemeluk (Jiwa) and Rumah Ibadah (Unit).
 * Supports isPrediction badge, dashed stroke, forecast boundary divider, and animated bars.
 */
const YearlyTrendBarChart = ({
  data = [],
  selectedYear = 2025,
  onSelectYear,
  religionColor = '#059669',
  religionColorLight = '#ecfdf5',
  religionName = 'Islam',
  rumahIbadahName = 'Masjid',
  selectedProvinsi = 'Semua',
  controlledMetric = null,
  onMetricChange = null,
  showMetricSwitcher = true,
  showPredictionLegend = false
}) => {
  const [localMetric, setLocalMetric] = useState('pemeluk'); // 'pemeluk' | 'rumahIbadah'
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [isInView, setIsInView] = useState(() => prefersReducedMotion());
  const chartBoxRef = useRef(null);

  useEffect(() => {
    if (isInView) return undefined;
    const node = chartBoxRef.current;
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

  const metric = controlledMetric || localMetric;
  const handleMetricToggle = (m) => {
    if (onMetricChange) {
      onMetricChange(m);
    } else {
      setLocalMetric(m);
    }
  };

  const chartData = data.map((d) => ({
    year: d.tahun !== undefined ? d.tahun : d.year,
    value: d.nilai !== undefined ? d.nilai : (metric === 'pemeluk' ? d.pemeluk : d.rumahIbadah),
    yoy: d.growthPercent !== undefined ? d.growthPercent : (metric === 'pemeluk' ? d.yoyGrowthPemeluk : d.yoyGrowthRumahIbadah),
    isPrediction: Boolean(d.isPrediction)
  }));

  const hasPredictions = chartData.some((d) => d.isPrediction);
  const width = chartData.length > 5 ? 600 : 520;
  const height = 230;
  const padding = { top: 32, right: 20, bottom: 42, left: 62 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const rawMax = Math.max(...chartData.map((d) => d.value), 10);
  const maxVal = rawMax * 1.18; // 18% headroom for top value labels

  const formatTick = (val) => {
    if (val === 0) return '0';
    if (val >= 1_000_000_000) return (val / 1_000_000_000).toFixed(1).replace('.', ',') + ' M';
    if (val >= 1_000_000) return (val / 1_000_000).toFixed(1).replace('.', ',') + ' Jt';
    if (val >= 1_000) return (val / 1_000).toFixed(0) + ' Rb';
    return Math.round(val).toString();
  };

  const yTicks = [
    { val: maxVal, label: formatTick(maxVal) },
    { val: maxVal * 0.75, label: formatTick(maxVal * 0.75) },
    { val: maxVal * 0.5, label: formatTick(maxVal * 0.5) },
    { val: maxVal * 0.25, label: formatTick(maxVal * 0.25) },
    { val: 0, label: '0' }
  ];

  const slotWidth = chartW / (chartData.length || 1);
  const barWidth = Math.min(44, Math.max(26, slotWidth * 0.6));

  const hoveredItem = hoveredIdx !== null ? chartData[hoveredIdx] : null;
  const firstPredIdx = chartData.findIndex((d) => d.isPrediction);
  const boundaryX = firstPredIdx > 0 ? padding.left + firstPredIdx * slotWidth : null;

  const barCenters = chartData.map((d, i) => {
    const x = padding.left + i * slotWidth + slotWidth / 2;
    const h = Math.max((d.value / maxVal) * chartH, 6);
    const y = padding.top + chartH - h;
    return { x, y, isPrediction: d.isPrediction };
  });

  const histPoints = barCenters.filter((pt) => !pt.isPrediction);
  const predConnectorPoints =
    firstPredIdx > 0 ? barCenters.slice(firstPredIdx - 1) : [];
  const animKey = `${metric}-${religionName}-${selectedProvinsi}-${chartData.map((d) => `${d.year}:${Math.round(d.value)}`).join('|')}`;

  return (
    <div ref={chartBoxRef} className={`pred-trend-chart ${isInView ? 'is-in-view' : ''}`} style={{ width: '100%' }}>
      {/* Metric Toggle & Active Indicator Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '16px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: religionColorLight,
              padding: '4px 10px',
              borderRadius: '6px',
              border: `1px solid ${religionColor}30`
            }}
          >
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: religionColor }} />
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: religionColor }}>
              {metric === 'pemeluk' ? `Pemeluk ${religionName} (Jiwa)` : `Fasilitas ${rumahIbadahName} (Unit)`}
            </span>
          </div>

          {/* Legenda Proyeksi jika ada data prediksi */}
          {(showPredictionLegend || hasPredictions) && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '12px', fontSize: '0.74rem', color: '#64748b' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: religionColor }} />
                Data Resmi (2021–2025)
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '2px',
                  background: `${religionColor}40`,
                  border: `1.5px dashed ${religionColor}`
                }} />
                Proyeksi Linear (2026+)
              </span>
            </div>
          )}
        </div>

        {/* Metric switcher buttons */}
        {showMetricSwitcher && (
          <div
            style={{
              display: 'inline-flex',
              background: '#f1f5f9',
              padding: '3px',
              borderRadius: '8px',
              border: '1px solid #e2e8f0'
            }}
          >
            <button
              type="button"
              onClick={() => handleMetricToggle('pemeluk')}
              style={{
                padding: '4px 10px',
                fontSize: '0.74rem',
                fontWeight: 700,
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                background: metric === 'pemeluk' ? religionColor : 'transparent',
                color: metric === 'pemeluk' ? '#ffffff' : '#64748b',
                transition: 'all 150ms ease'
              }}
            >
              Pemeluk
            </button>
            <button
              type="button"
              onClick={() => handleMetricToggle('rumahIbadah')}
              style={{
                padding: '4px 10px',
                fontSize: '0.74rem',
                fontWeight: 700,
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                background: metric === 'rumahIbadah' ? religionColor : 'transparent',
                color: metric === 'rumahIbadah' ? '#ffffff' : '#64748b',
                transition: 'all 150ms ease'
              }}
            >
              Rumah Ibadah
            </button>
          </div>
        )}
      </div>

      {/* SVG Bar Chart Area */}
      <div style={{ position: 'relative', width: '100%', marginBottom: '16px' }}>
        <svg
          key={animKey}
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', height: 'auto', overflow: 'visible', display: 'block' }}
        >
          <defs>
            <linearGradient id={`bar-gradient-${metric}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={religionColor} stopOpacity="1" />
              <stop offset="100%" stopColor={religionColor} stopOpacity="0.8" />
            </linearGradient>
            <linearGradient id={`bar-inactive-${metric}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={religionColor} stopOpacity="0.65" />
              <stop offset="100%" stopColor={religionColor} stopOpacity="0.45" />
            </linearGradient>
            {/* Pattern/Gradient for Predictions */}
            <linearGradient id={`bar-prediction-${metric}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={religionColor} stopOpacity="0.5" />
              <stop offset="100%" stopColor={religionColor} stopOpacity="0.25" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y-Axis Labels */}
          {yTicks.map((t, idx) => {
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
                  strokeDasharray={idx === yTicks.length - 1 ? 'none' : '3 3'}
                />
                <text
                  x={padding.left - 10}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="#94a3b8"
                  fontWeight="600"
                >
                  {t.label}
                </text>
              </g>
            );
          })}

          {/* Forecast Boundary Divider between Historical and Prediction years */}
          {boundaryX !== null && (
            <g className="pred-boundary-group">
              <line
                x1={boundaryX}
                y1={padding.top - 10}
                x2={boundaryX}
                y2={padding.top + chartH}
                stroke="#f59e0b"
                strokeWidth="1.4"
                strokeDasharray="4 4"
                strokeOpacity="0.55"
              />
              <text
                x={boundaryX + 6}
                y={padding.top - 2}
                fontSize="8.5"
                fontWeight="700"
                fill="#b45309"
              >
                Proyeksi &rarr;
              </text>
            </g>
          )}

          {/* Subtle Linear Trend Connectors */}
          {histPoints.length > 1 && (
            <polyline
              points={histPoints.map((pt) => `${pt.x},${pt.y}`).join(' ')}
              fill="none"
              stroke={religionColor}
              strokeOpacity="0.26"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pred-connector-hist"
            />
          )}
          {predConnectorPoints.length > 1 && (
            <polyline
              points={predConnectorPoints.map((pt) => `${pt.x},${pt.y}`).join(' ')}
              fill="none"
              stroke="#d97706"
              strokeOpacity="0.72"
              strokeWidth="2"
              strokeDasharray="5 4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pred-connector-proj"
            />
          )}

          {/* Bars */}
          {chartData.map((d, i) => {
            const isSelected = d.year === selectedYear;
            const isHovered = hoveredIdx === i;
            const isPred = d.isPrediction;
            const barX = padding.left + i * slotWidth + (slotWidth - barWidth) / 2;
            const barHeight = Math.max((d.value / maxVal) * chartH, 6);
            const barY = padding.top + chartH - barHeight;

            let barFill = `url(#bar-inactive-${metric})`;
            if (isPred) {
              barFill = `url(#bar-prediction-${metric})`;
            } else if (isSelected) {
              barFill = `url(#bar-gradient-${metric})`;
            } else if (isHovered) {
              barFill = religionColor;
            }

            return (
              <g
                key={d.year}
                style={{ cursor: 'pointer', '--bar-idx': i }}
                className={`pred-bar-slot ${isPred ? 'is-pred' : 'is-hist'}`}
                onClick={() => onSelectYear && onSelectYear(d.year)}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {/* Value on top of bar */}
                <text
                  x={barX + barWidth / 2}
                  y={barY - 8}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="800"
                  fill={isSelected ? '#0f172a' : (isPred ? '#b45309' : '#64748b')}
                  className="pred-bar-val-text"
                >
                  {formatCompact(d.value)}
                </text>

                {/* Background Clickable Target */}
                <rect
                  x={padding.left + i * slotWidth}
                  y={padding.top}
                  width={slotWidth}
                  height={chartH}
                  fill="transparent"
                />

                {/* Actual Bar */}
                <rect
                  x={barX}
                  y={barY}
                  width={barWidth}
                  height={barHeight}
                  rx="6"
                  ry="6"
                  fill={barFill}
                  stroke={isPred ? religionColor : (isSelected ? religionColor : 'transparent')}
                  strokeWidth={isPred ? '1.8' : (isSelected ? '2' : '0')}
                  strokeDasharray={isPred ? '4 3' : 'none'}
                  className={`pred-svg-bar ${isPred ? 'is-pred' : ''} ${isSelected ? 'is-selected' : ''}`}
                  style={{
                    opacity: isPred ? (isHovered || isSelected ? 1 : 0.88) : 1,
                    filter: isSelected
                      ? `drop-shadow(0 4px 8px ${religionColor}45)`
                      : (isHovered ? 'drop-shadow(0 2px 5px rgba(0,0,0,0.15))' : 'none')
                  }}
                />

                {/* Year Label on X Axis */}
                <text
                  x={barX + barWidth / 2}
                  y={padding.top + chartH + 18}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isSelected ? '800' : '700'}
                  fill={isSelected ? religionColor : (isPred ? '#b45309' : '#475569')}
                >
                  {d.year}
                </text>

                {/* Selected Indicator Dot */}
                {isSelected && (
                  <g>
                    <circle
                      cx={barX + barWidth / 2}
                      cy={padding.top + chartH + 28}
                      r="4"
                      fill="none"
                      stroke={religionColor}
                      strokeOpacity="0.5"
                      strokeWidth="1.5"
                      className="pred-selected-dot-pulse"
                    />
                    <circle
                      cx={barX + barWidth / 2}
                      cy={padding.top + chartH + 28}
                      r="3.5"
                      fill={religionColor}
                    />
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* Hover Tooltip Overlay */}
        {hoveredItem && (
          <div
            className="pred-chart-tooltip"
            style={{
              position: 'absolute',
              left: `${((padding.left + hoveredIdx * slotWidth + slotWidth / 2) / width) * 100}%`,
              top: '4px',
              transform: 'translateX(-50%)',
              background: '#07281d',
              color: '#ffffff',
              padding: '8px 14px',
              borderRadius: '8px',
              fontSize: '0.74rem',
              fontWeight: 700,
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 14px rgba(0,0,0,0.25)',
              zIndex: 10,
              border: hoveredItem.isPrediction ? '1.5px solid #f59e0b' : '1px solid rgba(255,255,255,0.15)',
              textAlign: 'center'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', marginBottom: '2px' }}>
              <span style={{ color: '#93c5fd', fontSize: '0.72rem', fontWeight: 600 }}>
                Tahun {hoveredItem.year} &bull; {selectedProvinsi}
              </span>
              {hoveredItem.isPrediction ? (
                <span style={{
                  background: '#fef3c7',
                  color: '#92400e',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  padding: '1px 6px',
                  borderRadius: '4px'
                }}>
                  PROYEKSI
                </span>
              ) : (
                <span style={{
                  background: '#ecfdf5',
                  color: '#065f46',
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  padding: '1px 6px',
                  borderRadius: '4px'
                }}>
                  RESMI
                </span>
              )}
            </div>

            <div style={{ color: '#ffffff', fontSize: '0.88rem', fontWeight: 800, marginTop: '2px' }}>
              {formatNumber(hoveredItem.value)} {metric === 'pemeluk' ? 'Jiwa' : `Unit ${rumahIbadahName}`}
            </div>

            <div
              style={{
                fontSize: '0.7rem',
                color: hoveredItem.yoy > 0 ? '#86efac' : (hoveredItem.yoy < 0 ? '#fca5a5' : '#cbd5e1'),
                marginTop: '3px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '3px'
              }}
            >
              {hoveredItem.yoy ? (
                <>
                  <IconTrendingUp size={12} />
                  <span>{hoveredItem.yoy > 0 ? '+' : ''}{hoveredItem.yoy.toFixed(2)}% vs thn sebelumnya</span>
                </>
              ) : (
                <span>Tahun Basis (Baseline 2021)</span>
              )}
            </div>
          </div>
        )}
      </div>

      <div style={{ textAlign: 'center', fontSize: '0.7rem', color: '#94a3b8', marginTop: '-4px' }}>
        *Klik salah satu batang untuk memilih tahun yang ingin dianalisis
      </div>
    </div>
  );
};

export default memo(YearlyTrendBarChart);
