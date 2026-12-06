// src/components/DonutChart.jsx
import { useState, useMemo } from 'react';
import { formatNumber } from '../services/dataService';

const TIPOLOGI_PALETTE = [
  '#059669', // Emerald
  '#10B981', // Light Emerald
  '#2563EB', // Blue
  '#7C3AED', // Indigo
  '#D97706', // Amber
  '#CA8A04', // Yellow
  '#0284C7', // Sky
  '#DC2626', // Red
  '#64748B'  // Slate
];

const DonutChart = ({
  data = [], // [{ label: string, value: number, color?: string }]
  title = '',
  unit = 'Unit',
  size = 260,
  innerRadiusRatio = 0.62,
  showLegend = true
}) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const total = data.reduce((acc, curr) => acc + (curr.value || 0), 0);

  const cx = size / 2;
  const cy = size / 2;
  const outerRadius = (size / 2) - 10;
  const innerRadius = outerRadius * innerRadiusRatio;

  // Calculate slice angles inside useMemo
  const slices = useMemo(() => {
    if (total === 0) return [];
    let angle = -Math.PI / 2;
    return data.map((item, idx) => {
      const fraction = item.value / total;
      const sliceAngle = fraction * 2 * Math.PI;
      const startAngle = angle;
      const endAngle = angle + sliceAngle;
      angle = endAngle;

      const color = item.color || TIPOLOGI_PALETTE[idx % TIPOLOGI_PALETTE.length];

      // SVG arc path calculation
      const isHovered = hoveredIdx === idx;
      const rOuter = isHovered ? outerRadius + 4 : outerRadius;
      const rInner = isHovered ? innerRadius - 2 : innerRadius;

      // Corner points
      const x1 = cx + rOuter * Math.cos(startAngle);
      const y1 = cy + rOuter * Math.sin(startAngle);
      const x2 = cx + rOuter * Math.cos(endAngle);
      const y2 = cy + rOuter * Math.sin(endAngle);

      const x3 = cx + rInner * Math.cos(endAngle);
      const y3 = cy + rInner * Math.sin(endAngle);
      const x4 = cx + rInner * Math.cos(startAngle);
      const y4 = cy + rInner * Math.sin(startAngle);

      const largeArc = sliceAngle > Math.PI ? 1 : 0;

      const pathData = `
        M ${x1} ${y1}
        A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2} ${y2}
        L ${x3} ${y3}
        A ${rInner} ${rInner} 0 ${largeArc} 0 ${x4} ${y4}
        Z
      `;

      const percentage = ((item.value / total) * 100).toFixed(1);

      return {
        ...item,
        color,
        pathData,
        percentage,
        isHovered
      };
    });
  }, [data, total, hoveredIdx, outerRadius, innerRadius, cx, cy]);

  if (total === 0 || data.length === 0) {
    return (
      <div style={{ padding: '30px', textAlign: 'center', color: '#94a3b8' }}>
        Tidak ada data tipologi untuk filter ini.
      </div>
    );
  }

  const activeSlice = hoveredIdx !== null ? slices[hoveredIdx] : null;

  return (
    <div style={{ width: '100%' }}>
      {title && (
        <h4 style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '14px' }}>
          {title}
        </h4>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '24px', flexWrap: 'wrap' }}>
        {/* SVG Donut */}
        <div style={{ position: 'relative', width: `${size}px`, height: `${size}px`, flexShrink: 0 }}>
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            {slices.map((slice, idx) => (
              <path
                key={idx}
                d={slice.pathData}
                fill={slice.color}
                stroke="#ffffff"
                strokeWidth="2"
                style={{
                  cursor: 'pointer',
                  transition: 'all 200ms ease',
                  filter: slice.isHovered ? 'drop-shadow(0 4px 8px rgba(0,0,0,0.2))' : 'none'
                }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            ))}
          </svg>

          {/* Center text in Donut */}
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              textAlign: 'center',
              pointerEvents: 'none',
              width: `${innerRadius * 1.75}px`,
              padding: '0 4px'
            }}
          >
            <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-subtle)', lineHeight: 1.25, wordBreak: 'break-word' }}>
              {activeSlice ? activeSlice.label : 'Total Fasilitas'}
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.2, margin: '2px 0' }}>
              {activeSlice ? formatNumber(activeSlice.value) : formatNumber(total)}
            </div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: activeSlice ? activeSlice.color : 'var(--color-primary-600)' }}>
              {activeSlice ? `${activeSlice.percentage}%` : unit}
            </div>
          </div>
        </div>

        {/* Legend list */}
        {showLegend && (
          <div style={{ flex: '1 1 240px', minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {slices.map((slice, idx) => (
              <div
                key={idx}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 10px',
                  borderRadius: '8px',
                  background: slice.isHovered ? '#f1f5f9' : '#ffffff',
                  border: `1px solid ${slice.isHovered ? '#cbd5e1' : '#f1f5f9'}`,
                  cursor: 'pointer',
                  transition: 'all 150ms ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                  <span
                    style={{
                      width: '10px',
                      height: '10px',
                      borderRadius: '3px',
                      background: slice.color,
                      flexShrink: 0
                    }}
                  />
                  <span
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      color: 'var(--text-main)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                    title={slice.label}
                  >
                    {slice.label}
                  </span>
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: '10px' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>
                    {formatNumber(slice.value)}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', marginLeft: '4px' }}>
                    ({slice.percentage}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default DonutChart;
