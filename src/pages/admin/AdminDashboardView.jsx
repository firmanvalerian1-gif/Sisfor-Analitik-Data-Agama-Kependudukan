// src/pages/admin/AdminDashboardView.jsx
import { useState, useEffect, useMemo, useRef } from 'react';
import { adminService } from '../../services/adminService';
import { subscribeDataUpdate } from '../../services/dataService';
import {
  Users, Building2, MapPin, Database, ArrowRight,
  History, Calendar, PieChart, FileText, Download, Scale, X,
  Check, Loader2, Globe2, BarChart3, UploadCloud, UserCog,
  MessageSquare, Settings, Plus
} from 'lucide-react';
import { PimpinanLeafletMap, formatDecId } from './PimpinanCharts';
import { PROVINCES_GEO } from '../../data/provinceGeo';

export function AdminAnimatedNumber({
  value,
  formatter,
  isReady = true,
  fallback = '—',
  duration = 1150,
  replayKey = 0
}) {
  const numericTarget = useMemo(() => {
    if (!isReady || value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }, [value, isReady]);

  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [displayValue, setDisplayValue] = useState(0);
  const currentRef = useRef(0);
  const lastReplayRef = useRef(replayKey);

  useEffect(() => {
    if (numericTarget === null || prefersReduced) {
      if (numericTarget !== null) currentRef.current = numericTarget;
      return undefined;
    }

    const isReplay = replayKey !== lastReplayRef.current;
    if (isReplay) {
      lastReplayRef.current = replayKey;
    }

    const from = isReplay
      ? Math.max(0, Math.floor(numericTarget * 0.72))
      : (Number.isFinite(currentRef.current) ? currentRef.current : 0);

    if (!isReplay && from === numericTarget) return undefined;

    const animDuration = isReplay ? 520 : duration;
    let rafId = 0;
    let startTs = null;

    const tick = (ts) => {
      if (startTs === null) startTs = ts;
      const progress = Math.min((ts - startTs) / animDuration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = from + (numericTarget - from) * eased;
      currentRef.current = nextVal;
      setDisplayValue(nextVal);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = numericTarget;
        setDisplayValue(numericTarget);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [numericTarget, duration, prefersReduced, replayKey]);

  if (numericTarget === null) return fallback;
  const shown = prefersReduced ? numericTarget : displayValue;
  return formatter ? formatter(shown) : Math.round(shown).toLocaleString('id-ID');
}

export function AdminInteractiveKpiCard({
  icon,
  label,
  value,
  subText,
  isGrowth = false,
  actionLabel = 'Buka',
  tooltip,
  onClick
}) {
  const cardRef = useRef(null);
  const lastHoverTsRef = useRef(0);
  const [replayTick, setReplayTick] = useState(0);

  const handleMouseEnter = () => {
    const now = Date.now();
    if (now - lastHoverTsRef.current > 450) {
      lastHoverTsRef.current = now;
      setReplayTick((t) => t + 1);
    }
  };

  const handleMouseMove = (e) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const px = rect.width > 0 ? x / rect.width : 0.5;
    const py = rect.height > 0 ? y / rect.height : 0.5;
    const tiltY = ((px - 0.5) * 7).toFixed(2);
    const tiltX = ((0.5 - py) * 7).toFixed(2);
    el.style.setProperty('--kpi-mx', `${x.toFixed(1)}px`);
    el.style.setProperty('--kpi-my', `${y.toFixed(1)}px`);
    el.style.setProperty('--kpi-rx', `${tiltX}deg`);
    el.style.setProperty('--kpi-ry', `${tiltY}deg`);
  };

  const handleMouseLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty('--kpi-rx', '0deg');
    el.style.setProperty('--kpi-ry', '0deg');
  };

  return (
    <div
      ref={cardRef}
      className="admin-exec-kpi-card is-clickable"
      role="button"
      tabIndex={0}
      title={tooltip}
      onClick={onClick}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
    >
      <span className="admin-kpi-spotlight" aria-hidden="true" />
      <div className="admin-exec-kpi-icon">
        {icon}
      </div>
      <div className="admin-exec-kpi-body">
        <span className="admin-exec-kpi-label">{label}</span>
        <span className="admin-exec-kpi-val">
          {typeof value === 'function' ? value(replayTick) : value}
        </span>
        <span className={`admin-exec-kpi-sub ${isGrowth ? 'is-growth' : ''}`}>
          {subText}
        </span>
      </div>
      <span className="admin-kpi-action-pill" aria-hidden="true">
        <span>{actionLabel}</span>
        <ArrowRight size={11} />
      </span>
      <svg className="admin-kpi-wave" viewBox="0 0 120 42" fill="none" aria-hidden="true">
        <path d="M0 36 C25 22, 48 34, 72 18 C90 7, 106 14, 120 4 L120 42 L0 42 Z" fill="#064E3B" fillOpacity="0.06" />
      </svg>
    </div>
  );
}

export const AGAMA_DONUT_COLORS = {
  Islam: '#065F46',
  Kristen: '#2563EB',
  Katolik: '#F59E0B',
  Hindu: '#EF4444',
  Buddha: '#8B5CF6',
  Konghucu: '#06B6D4',
  Lainnya: '#64748B'
};

function AdminInteractiveDonut({
  agamaList = [],
  hoveredAgama,
  setHoveredAgama,
  pinnedAgama,
  setPinnedAgama,
  formatNumber
}) {
  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const dataSignature = useMemo(
    () => agamaList.map((a) => `${a.agama}:${a.total}`).join('|'),
    [agamaList]
  );

  const [sweepProgress, setSweepProgress] = useState(prefersReduced ? 1 : 0);

  useEffect(() => {
    if (prefersReduced || !agamaList.length) return undefined;
    let rafId = 0;
    let startTs = null;
    const duration = 950;

    const tick = (ts) => {
      if (startTs === null) {
        startTs = ts;
        setSweepProgress(0);
      }
      const p = Math.min((ts - startTs) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setSweepProgress(eased);
      if (p < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [dataSignature, prefersReduced, agamaList.length]);

  const progress = prefersReduced ? 1 : sweepProgress;
  const activeAgama = hoveredAgama || pinnedAgama;
  const activeColor = activeAgama ? (AGAMA_DONUT_COLORS[activeAgama.agama] || '#065F46') : '#10B981';

  return (
    <div className="admin-donut-layout">
      <div className="admin-donut-svg-box">
        <svg width="186" height="186" viewBox="0 0 42 42" className="admin-donut-svg">
          {/* Outer subtle rotating orbital ring */}
          <circle
            className="admin-donut-orbit"
            cx="21"
            cy="21"
            r="19.6"
            fill="transparent"
            stroke={activeColor}
            strokeOpacity={activeAgama ? 0.55 : 0.22}
            strokeWidth="0.45"
            strokeDasharray="1.8 1.8"
          />
          <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#E2E8F0" strokeWidth="5.6" />
          {agamaList.map((seg, idx) => {
            const pct = Number(seg.percentage) || 0;
            const prev = agamaList
              .slice(0, idx)
              .reduce((acc, it) => acc + (Number(it.percentage) || 0), 0);
            const sliceColor = AGAMA_DONUT_COLORS[seg.agama] || '#065F46';
            const isHover = activeAgama?.agama === seg.agama;
            const isDimmed = Boolean(activeAgama) && !isHover;
            const drawnPct = pct * progress;
            const drawnPrev = prev * progress;

            return (
              <circle
                key={seg.agama}
                className={`admin-donut-slice ${isHover ? 'is-active' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                cx="21"
                cy="21"
                r="15.915"
                fill="transparent"
                stroke={sliceColor}
                strokeWidth={isHover ? '7.2' : '5.6'}
                strokeOpacity={isDimmed ? 0.24 : 1}
                strokeDasharray={`${drawnPct} ${Math.max(0, 100 - drawnPct)}`}
                strokeDashoffset={100 - drawnPrev + 25}
                style={{
                  cursor: 'pointer',
                  filter: isHover ? `drop-shadow(0 0 6px ${sliceColor}88)` : undefined
                }}
                onMouseEnter={() => setHoveredAgama(seg)}
                onMouseLeave={() => setHoveredAgama(null)}
                onClick={() => setPinnedAgama((prevPin) => (prevPin?.agama === seg.agama ? null : seg))}
              />
            );
          })}
        </svg>

        <div className={`admin-donut-center ${activeAgama ? 'is-active' : ''}`}>
          <span
            className="admin-donut-center-val"
            style={activeAgama ? { color: activeColor } : undefined}
          >
            {activeAgama
              ? `${formatDecId(activeAgama.percentage, 1)}%`
              : `${Math.round(100 * progress)}%`}
          </span>
          <span
            className={`admin-donut-center-sub ${activeAgama ? 'is-pill' : ''}`}
            style={
              activeAgama
                ? { backgroundColor: `${activeColor}18`, color: activeColor }
                : undefined
            }
          >
            {activeAgama ? activeAgama.agama : 'Total Pemeluk'}
          </span>
          {activeAgama && (
            <span className="admin-donut-center-count" style={{ color: activeColor }}>
              {formatNumber(activeAgama.total)} Jiwa
            </span>
          )}
        </div>
      </div>

      <div className="admin-donut-legend">
        {agamaList.map((item, idx) => {
          const itemColor = AGAMA_DONUT_COLORS[item.agama] || '#065F46';
          const isActive = activeAgama?.agama === item.agama;
          const isDimmed = Boolean(activeAgama) && !isActive;
          return (
            <div
              key={item.agama}
              className={`admin-donut-legend-row ${isActive ? 'is-active' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
              style={{
                '--legend-idx': idx,
                borderLeft: isActive ? `3px solid ${itemColor}` : '3px solid transparent',
                backgroundColor: isActive ? `${itemColor}14` : undefined
              }}
              onMouseEnter={() => setHoveredAgama(item)}
              onMouseLeave={() => setHoveredAgama(null)}
              onClick={() => setPinnedAgama((prevPin) => (prevPin?.agama === item.agama ? null : item))}
              title={`${item.agama}: ${formatNumber(item.total)} Jiwa (klik untuk sematkan)`}
            >
              <div className="admin-donut-legend-left">
                <span
                  className="admin-donut-dot"
                  style={{ backgroundColor: itemColor }}
                />
                <span>{item.agama}</span>
              </div>
              <span className="admin-donut-legend-pct" style={isActive ? { color: itemColor } : undefined}>
                {formatDecId(item.percentage, 1)}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatCompactCount(num, decimals = 1) {
  const n = Number(num || 0);
  if (n >= 1_000_000) {
    const v = n / 1_000_000;
    return `${Number.isInteger(v) ? v : formatDecId(v, decimals)} Jt`;
  }
  if (n >= 1_000) {
    const v = n / 1_000;
    return `${Number.isInteger(v) ? v : formatDecId(v, decimals)} Rb`;
  }
  return n.toLocaleString('id-ID');
}

export function AdminTrendAreaChart({
  data = [],
  valueKey = 'penduduk',
  unitLabel = 'Jiwa',
  lineColor = '#064E3B',
  areaColor = '#10B981',
  activeYear = null,
  onPointClick = null,
  emptyText = 'Belum ada data tren.'
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const width = 500;
  const height = 212;
  const padding = { top: 22, right: 24, bottom: 30, left: 60 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const pointsData = useMemo(() => {
    return (data || []).map((d, idx, arr) => {
      const val = Number(d[valueKey] || 0);
      const prevVal = idx > 0 ? Number(arr[idx - 1][valueKey] || 0) : null;
      const yoy = prevVal && prevVal > 0 ? ((val - prevVal) / prevVal) * 100 : null;
      return {
        year: d.tahun,
        val,
        yoy
      };
    });
  }, [data, valueKey]);

  const { minVal, maxVal, yTicks, points, pathD, areaD } = useMemo(() => {
    if (!pointsData.length) {
      return { minVal: 0, maxVal: 1, yTicks: [], points: [], pathD: '', areaD: '' };
    }
    const vals = pointsData.map((p) => p.val);
    const rawMax = Math.max(...vals);
    const rawMin = Math.min(...vals);
    const span = rawMax - rawMin || Math.max(rawMax * 0.1, 1);
    const computedMin = Math.max(0, rawMin - span * 0.22);
    const computedMax = rawMax + span * 0.22;
    const range = computedMax - computedMin || 1;

    const tickCount = 5;
    const step = (computedMax - computedMin) / (tickCount - 1);
    const ticks = Array.from({ length: tickCount }, (_, i) => {
      const v = computedMax - i * step;
      return formatCompactCount(v, 1);
    });

    const pts = pointsData.map((d, i) => {
      const x = padding.left + (pointsData.length > 1 ? i / (pointsData.length - 1) : 0.5) * chartW;
      const y = padding.top + chartH - ((d.val - computedMin) / range) * chartH;
      return { ...d, x, y };
    });

    const pD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    const aD = `${pD} L ${pts[pts.length - 1].x} ${padding.top + chartH} L ${pts[0].x} ${padding.top + chartH} Z`;
    return { minVal: computedMin, maxVal: computedMax, yTicks: ticks, points: pts, pathD: pD, areaD: aD };
  }, [pointsData, chartW, chartH, padding.left, padding.top]);

  if (!points.length) {
    return <p className="empty-text">{emptyText}</p>;
  }

  const gradId = `admin-trend-grad-${String(valueKey).replace(/[^a-zA-Z0-9_-]/g, '')}-${String(lineColor).replace('#', '')}`;
  const hoveredPoint = hoveredIdx !== null && points[hoveredIdx] ? points[hoveredIdx] : null;
  void minVal;
  void maxVal;

  return (
    <div className="admin-trend-chart-wrap" onMouseLeave={() => setHoveredIdx(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} className="admin-trend-svg">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={areaColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={areaColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {yTicks.map((label, idx) => {
          const y = padding.top + (idx / (yTicks.length - 1)) * chartH;
          return (
            <g key={`${label}-${idx}`}>
              <line
                x1={padding.left}
                y1={y}
                x2={width - padding.right}
                y2={y}
                className="admin-trend-gridline"
                strokeDasharray="3 3"
              />
              <text x={padding.left - 10} y={y + 3.5} textAnchor="end" className="admin-trend-ytick">
                {label}
              </text>
            </g>
          );
        })}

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

        <path d={areaD} fill={`url(#${gradId})`} />

        <path
          d={pathD}
          fill="none"
          stroke={lineColor}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((p, idx) => {
          const isActive = hoveredIdx === idx || (activeYear !== null && Number(activeYear) === Number(p.year));
          return (
            <text
              key={p.year}
              x={p.x}
              y={height - 7}
              textAnchor="middle"
              className={`admin-trend-xtick${isActive ? ' is-active' : ''}`}
              style={isActive ? { fill: lineColor } : undefined}
            >
              {p.year}
            </text>
          );
        })}

        {points.map((p, idx) => {
          const isActive = hoveredIdx === idx;
          const isRinged = activeYear !== null
            ? Number(activeYear) === Number(p.year)
            : idx === points.length - 1;
          return (
            <g key={p.year}>
              {isRinged && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="8"
                  fill="none"
                  stroke={lineColor}
                  strokeOpacity="0.35"
                  strokeWidth="1.4"
                />
              )}
              <circle
                cx={p.x}
                cy={p.y}
                r={isActive ? '6' : '4.5'}
                fill="#ffffff"
                stroke={lineColor}
                strokeWidth={isActive ? '3' : '2.4'}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => onPointClick?.(p.year)}
              />
              {/* Invisible wider hit target for easy hover & click */}
              <circle
                cx={p.x}
                cy={p.y}
                r="18"
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => onPointClick?.(p.year)}
              />
            </g>
          );
        })}
      </svg>

      {hoveredPoint && (
        <div
          className="admin-trend-tooltip"
          style={{
            left: `${(hoveredPoint.x / width) * 100}%`,
            top: `${Math.max(12, (hoveredPoint.y / height) * 100 - 12)}%`
          }}
        >
          <div>Tahun {hoveredPoint.year}</div>
          <strong>
            {formatNumberStatic(hoveredPoint.val)} {unitLabel}
          </strong>
          {hoveredPoint.yoy !== null && (
            <span className={hoveredPoint.yoy >= 0 ? 'up' : 'down'}>
              {hoveredPoint.yoy >= 0 ? '+' : ''}
              {formatDecId(hoveredPoint.yoy, 2)}% YoY
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function formatNumberStatic(num) {
  return Number(num || 0).toLocaleString('id-ID');
}

export default function AdminDashboardView({ setActiveTab, user, prefs }) {
  const [stats, setStats] = useState(null);
  const [selectedYear, setSelectedYear] = useState(null);
  const [selectedWilayah, setSelectedWilayah] = useState('Nasional');
  const [availableYears, setAvailableYears] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);
  const [agamaDist, setAgamaDist] = useState([]);
  const [rumahDist, setRumahDist] = useState([]);
  const [rumahByJenis, setRumahByJenis] = useState([]);
  const [historicalSeries, setHistoricalSeries] = useState([]);
  const [regionalData, setRegionalData] = useState([]);
  const [mapProvinces, setMapProvinces] = useState([]);
  const [pendudukChartMode, setPendudukChartMode] = useState('tren'); // 'tren' | 'wilayah'
  const [rumahChartMode, setRumahChartMode] = useState('agama'); // 'agama' | 'tren' | 'jenis'
  const [latestImport, setLatestImport] = useState(null);
  const [masterCounts, setMasterCounts] = useState({
    provinsi: null,
    agama: null,
    jenis: null,
    periode: null,
    sumber: null
  });
  const [usersSummary, setUsersSummary] = useState({
    total: null,
    admin: 0,
    pimpinan: 0,
    locked: 0
  });
  const [kritikStats, setKritikStats] = useState(null);
  const [latestKritik, setLatestKritik] = useState([]);
  const [mapMetric, setMapMetric] = useState('rumahIbadah'); // 'rumahIbadah' | 'penduduk'
  const [hoveredAgama, setHoveredAgama] = useState(null);
  const [pinnedAgama, setPinnedAgama] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadedId, setDownloadedId] = useState(null);
  const [activeLogId, setActiveLogId] = useState(null);
  const downloadedTimerRef = useRef(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    return () => {
      if (downloadedTimerRef.current) {
        clearTimeout(downloadedTimerRef.current);
      }
    };
  }, []);

  const markReportDownloaded = (reportId) => {
    if (downloadedTimerRef.current) clearTimeout(downloadedTimerRef.current);
    setDownloadedId(reportId);
    downloadedTimerRef.current = setTimeout(() => {
      setDownloadedId((prev) => (prev === reportId ? null : prev));
    }, 2200);
  };

  const classifyActivityTone = (deskripsi = '') => {
    const text = String(deskripsi).toLowerCase();
    if (
      text.includes('salah') ||
      text.includes('gagal') ||
      text.includes('blokir') ||
      text.includes('hapus') ||
      text.includes('error')
    ) {
      return 'danger';
    }
    if (text.includes('keluar') || text.includes('logout')) {
      return 'neutral';
    }
    return 'success';
  };

  const loadModuleSummaries = async () => {
    const [
      importRes,
      provRes,
      agamaRes,
      jenisRes,
      periodeRes,
      sumberRes,
      usersRes,
      ksStatsRes,
      ksListRes
    ] = await Promise.all([
      adminService.getImportHistory().catch(() => null),
      adminService.getMaster('provinsi').catch(() => null),
      adminService.getMaster('agama').catch(() => null),
      adminService.getMaster('jenis-rumah-ibadah').catch(() => null),
      adminService.getMaster('periode').catch(() => null),
      adminService.getMaster('sumber-data').catch(() => null),
      adminService.getUsers().catch(() => null),
      adminService.getKritikSaranStats().catch(() => null),
      adminService.getKritikSaranList({ page: 1, limit: 2 }).catch(() => null)
    ]);

    if (importRes?.success && Array.isArray(importRes.data)) {
      setLatestImport(importRes.data[0] || null);
    }

    setMasterCounts({
      provinsi: Array.isArray(provRes?.data) ? provRes.data.length : null,
      agama: Array.isArray(agamaRes?.data) ? agamaRes.data.length : null,
      jenis: Array.isArray(jenisRes?.data) ? jenisRes.data.length : null,
      periode: Array.isArray(periodeRes?.data) ? periodeRes.data.length : null,
      sumber: Array.isArray(sumberRes?.data) ? sumberRes.data.length : null
    });

    if (usersRes?.success && Array.isArray(usersRes.data)) {
      const list = usersRes.data;
      const now = new Date();
      const locked = list.filter((u) => u.locked_until && new Date(u.locked_until) > now).length;
      const admin = list.filter((u) => String(u.role || '').toLowerCase() === 'admin').length;
      const pimpinan = list.filter((u) => String(u.role || '').toLowerCase() === 'pimpinan').length;
      setUsersSummary({
        total: list.length,
        admin,
        pimpinan,
        locked
      });
    }

    if (ksStatsRes?.success && ksStatsRes.stats) {
      setKritikStats(ksStatsRes.stats);
    }

    if (ksListRes?.success && Array.isArray(ksListRes.data)) {
      setLatestKritik(ksListRes.data);
    }
  };

  const loadData = async (targetYear = selectedYear, targetWilayah = selectedWilayah) => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const [res, mapRes] = await Promise.all([
        adminService.getDashboardStats(targetYear, targetWilayah),
        adminService.getPimpinanLaporanStatistik({ tahun: targetYear, wilayah: targetWilayah, mapTahun: targetYear }).catch(() => null),
        loadModuleSummaries()
      ]);
      if (res.success) {
        setStats(res.stats);
        if (res.stats?.selectedYear && !targetYear) {
          setSelectedYear(String(res.stats.selectedYear));
        }
        if (res.availableYears && res.availableYears.length > 0) {
          setAvailableYears(res.availableYears);
        }
        setRecentLogs(res.recentLogs || []);
        setAgamaDist(res.agamaDistribution || []);
        setRumahDist(res.rumahDistribution || []);
        setRumahByJenis(res.rumahByJenis || []);
        setRegionalData(res.regionalComparison || []);
      }
      if (mapRes?.success && mapRes?.data) {
        if (mapRes.data.allMapProvinces) {
          setMapProvinces(mapRes.data.allMapProvinces);
        }
        setHistoricalSeries(Array.isArray(mapRes.data.historicalSeries) ? mapRes.data.historicalSeries : []);
      }
    } catch (err) {
      console.error('Failed to load dashboard stats:', err);
      setErrorMsg(err.message || 'Gagal memuat ringkasan dashboard.');
    } finally {
      setIsLoading(false);
    }
  };

  const loadDataRef = useRef(loadData);
  const filterStateRef = useRef({ selectedYear, selectedWilayah });

  useEffect(() => {
    loadDataRef.current = loadData;
    filterStateRef.current = { selectedYear, selectedWilayah };
  });

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadData(selectedYear, selectedWilayah);
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeDataUpdate(() => {
      const { selectedYear: yr, selectedWilayah: wil } = filterStateRef.current;
      loadDataRef.current(yr, wil);
    });
    return () => unsubscribe();
  }, []);

  const handleYearChange = (newYear) => {
    setSelectedYear(newYear);
    loadData(newYear, selectedWilayah);
  };

  const handleWilayahChange = (newWilayah) => {
    setSelectedWilayah(newWilayah);
    loadData(selectedYear, newWilayah);
  };

  const formatNumber = (num) => {
    return Number(num || 0).toLocaleString('id-ID');
  };

  const formatTime = (isoString) => {
    if (!isoString) return '-';
    const date = new Date(isoString);
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const selectedProvinceObj = useMemo(() => {
    if (!selectedWilayah || selectedWilayah === 'Nasional') return null;
    return PROVINCES_GEO.find((p) => String(p.id) === String(selectedWilayah)) || null;
  }, [selectedWilayah]);

  const cleanAgamaList = useMemo(
    () => (agamaDist || []).filter((item) => item.agama !== 'Lainnya'),
    [agamaDist]
  );

  const cleanRumahList = useMemo(
    () => (rumahDist || []).filter((item) => item.agama !== 'Lainnya'),
    [rumahDist]
  );

  const rumahAgamaRows = useMemo(() => {
    const sorted = [...cleanRumahList].sort((a, b) => Number(b.total || 0) - Number(a.total || 0));
    const maxVal = sorted.reduce((m, r) => Math.max(m, Number(r.total || 0)), 0);
    return sorted.map((r) => {
      const val = Number(r.total || 0);
      return {
        agama: r.agama,
        total: val,
        percentage: Number(r.percentage || 0),
        pctOfMax: maxVal > 0 ? Math.min(100, Math.max(val > 0 ? 2 : 0, (val / maxVal) * 100)) : 0,
        color: AGAMA_DONUT_COLORS[r.agama] || '#065F46'
      };
    });
  }, [cleanRumahList]);

  const pendudukRegionRows = useMemo(() => {
    const sorted = [...(regionalData || [])].sort((a, b) => Number(b.penduduk || 0) - Number(a.penduduk || 0));
    const maxVal = sorted.reduce((m, r) => Math.max(m, Number(r.penduduk || 0)), 0);
    const totalSum = sorted.reduce((s, r) => s + Number(r.penduduk || 0), 0);
    return sorted.map((r) => {
      const val = Number(r.penduduk || 0);
      return {
        wilayah: r.wilayah,
        penduduk: val,
        pctOfMax: maxVal > 0 ? Math.min(100, Math.max(val > 0 ? 2 : 0, (val / maxVal) * 100)) : 0,
        sharePct: totalSum > 0 ? (val / totalSum) * 100 : 0
      };
    });
  }, [regionalData]);

  const topRumahJenis = useMemo(() => {
    const list = (rumahByJenis || []).slice(0, 6);
    const maxTotal = list.reduce((m, r) => Math.max(m, Number(r.total || 0)), 0);
    return list.map((r) => ({
      ...r,
      pctOfMax: maxTotal > 0 ? Math.min(100, (Number(r.total || 0) / maxTotal) * 100) : 0,
      color: AGAMA_DONUT_COLORS[r.agama] || '#064E3B'
    }));
  }, [rumahByJenis]);

  const activeYear = stats?.selectedYear ?? selectedYear ?? '—';

  const latestLogTime = recentLogs[0]?.created_at ? formatTime(recentLogs[0].created_at) : `Tahun ${activeYear}`;
  const latestReports = useMemo(
    () => [
      {
        id: 'provinsi',
        title: `Laporan Eksekutif Nasional ${activeYear}`,
        date: latestLogTime,
        accent: '#065F46',
        Icon: Globe2
      },
      {
        id: 'wilayah',
        title: `Laporan Perbandingan Wilayah (${activeYear})`,
        date: latestLogTime,
        accent: '#2563EB',
        Icon: BarChart3
      },
      {
        id: 'agama',
        title: `Laporan Distribusi Agama & Rumah Ibadah (${activeYear})`,
        date: latestLogTime,
        accent: '#8B5CF6',
        Icon: PieChart
      }
    ],
    [activeYear, latestLogTime]
  );

  const triggerCsvDownload = (filename, headers, rows) => {
    const esc = (v) => {
      if (v === null || v === undefined) return '""';
      const str = String(v);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const csvContent =
      '\uFEFF' +
      [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) link.parentNode.removeChild(link);
      URL.revokeObjectURL(url);
    }, 1500);
  };

  const handleDownloadQuickReport = async (reportId) => {
    const yr = stats?.selectedYear || selectedYear || '';
    setDownloadingId(reportId);
    setErrorMsg('');
    try {
      if (reportId === 'provinsi') {
        const res = await adminService.getProvinceReport(yr);
        const list = res?.data || [];
        if (list.length === 0) throw new Error('Data laporan provinsi belum tersedia.');
        const rows = list.map((r) => [
          r.kode_wilayah,
          r.provinsi,
          r.gugus_wilayah || '',
          r.tahun,
          r.total_penduduk,
          r.total_rumah_ibadah
        ]);
        triggerCsvDownload(
          `Laporan_Eksekutif_Nasional_${yr || 'Terbaru'}.csv`,
          ['Kode Wilayah', 'Provinsi', 'Gugus Wilayah', 'Tahun', 'Total Penduduk', 'Total Rumah Ibadah'],
          rows
        );
        markReportDownloaded(reportId);
      } else if (reportId === 'wilayah') {
        let regionRows = regionalData;
        let reportYear = yr;
        if (!Array.isArray(regionRows) || regionRows.length === 0) {
          const fresh = await adminService.getDashboardStats(yr, selectedWilayah);
          regionRows = fresh?.regionalComparison || [];
          reportYear = reportYear || fresh?.stats?.selectedYear || '';
        }
        if (regionRows.length === 0) throw new Error('Data perbandingan wilayah belum tersedia.');
        const rows = regionRows.map((r) => [
          r.wilayah,
          reportYear,
          r.penduduk,
          r.rumahIbadah,
          r.rasio ?? ''
        ]);
        triggerCsvDownload(
          `Laporan_Perbandingan_Wilayah_${reportYear || 'Terbaru'}.csv`,
          ['Gugus Wilayah', 'Tahun', 'Total Penduduk', 'Total Rumah Ibadah', 'Rasio (Jiwa/Unit)'],
          rows
        );
        markReportDownloaded(reportId);
      } else {
        const res = await adminService.getReligionReport(yr);
        const list = res?.data || [];
        if (list.length === 0) throw new Error('Data distribusi agama belum tersedia.');
        const rows = list.map((r) => [
          r.agama,
          r.tahun,
          r.total_penduduk,
          r.total_rumah_ibadah
        ]);
        triggerCsvDownload(
          `Laporan_Distribusi_Agama_${yr || 'Terbaru'}.csv`,
          ['Agama', 'Tahun', 'Total Pemeluk', 'Total Rumah Ibadah'],
          rows
        );
        markReportDownloaded(reportId);
      }
    } catch (err) {
      console.error('Failed to download report:', err);
      setErrorMsg(err.message || 'Gagal mengunduh laporan.');
    } finally {
      setDownloadingId(null);
    }
  };

  if (isLoading && !stats) {
    return (
      <div className="admin-loading-container">
        <div className="spinner-green" />
        <p>Memuat ringkasan data admin...</p>
      </div>
    );
  }

  if (errorMsg && !stats) {
    return (
      <div className="admin-alert alert-danger">
        <p>{errorMsg}</p>
        <button onClick={() => loadData(selectedYear, selectedWilayah)} className="btn-admin-secondary" style={{ marginTop: '8px' }}>
          Coba Lagi
        </button>
      </div>
    );
  }

  const totalRecordCount = (stats?.countPendudukRows || 0) + (stats?.countRumahRows || 0);
  const welcomeName = user?.nama_lengkap || user?.username || 'Administrator';

  return (
    <div className="admin-view-content admin-exec-dashboard">
      {errorMsg && (
        <div
          className="admin-alert alert-danger"
          style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="btn-admin-secondary"
            style={{ padding: '4px 10px', fontSize: '12px' }}
          >
            Tutup
          </button>
        </div>
      )}
      {/* ===================== WELCOME BANNER & FILTERS ===================== */}
      <section className="admin-welcome-banner">
        <div className="admin-welcome-left">
          <div className="admin-welcome-accent" />
          <div>
            <h1 className="admin-welcome-title">Selamat Datang, {welcomeName}</h1>
          </div>
        </div>

        <div className="admin-welcome-controls">
          <div className="pimpinan-select-filter admin-filter-pill">
            <Calendar size={15} color="#064E3B" />
            <span>Tahun:</span>
            <select
              value={selectedYear || ''}
              onChange={(e) => handleYearChange(e.target.value)}
              aria-label="Pilih Tahun"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="pimpinan-select-filter admin-filter-pill">
            <MapPin size={15} color="#064E3B" />
            <select
              value={selectedWilayah}
              onChange={(e) => handleWilayahChange(e.target.value)}
              aria-label="Pilih Wilayah"
            >
              <option value="Nasional">Seluruh Indonesia</option>
              {PROVINCES_GEO.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* ===================== ROW 1: 4 KPI CARDS ===================== */}
      <section className="admin-exec-kpi-grid">
        <AdminInteractiveKpiCard
          icon={<Users size={24} color="#FFFFFF" />}
          label={selectedProvinceObj ? `Total Penduduk ${selectedProvinceObj.name}` : 'Total Penduduk Indonesia'}
          value={(tick) => (
            <AdminAnimatedNumber value={stats?.totalPenduduk} isReady={Boolean(stats?.hasData)} replayKey={tick} />
          )}
          isGrowth
          subText={
            stats?.pendudukGrowth != null
              ? `${stats.pendudukGrowth < 0 ? '↓' : '↑'} ${stats.pendudukGrowth > 0 ? '+' : ''}${Number(stats.pendudukGrowth).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% dari tahun sebelumnya`
              : `Data Tahun ${activeYear}`
          }
          actionLabel="Detail"
          tooltip="Klik untuk membuka Data Penduduk"
          onClick={() => setActiveTab('penduduk')}
        />

        <AdminInteractiveKpiCard
          icon={<Building2 size={24} color="#FFFFFF" />}
          label={selectedProvinceObj ? `Total Rumah Ibadah ${selectedProvinceObj.name}` : 'Total Rumah Ibadah'}
          value={(tick) => (
            <AdminAnimatedNumber value={stats?.totalRumahIbadah} isReady={Boolean(stats?.hasData)} replayKey={tick} />
          )}
          isGrowth
          subText={
            stats?.rumahGrowth != null
              ? `${stats.rumahGrowth < 0 ? '↓' : '↑'} ${stats.rumahGrowth > 0 ? '+' : ''}${Number(stats.rumahGrowth).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% dari tahun sebelumnya`
              : 'Di seluruh Indonesia'
          }
          actionLabel="Detail"
          tooltip="Klik untuk membuka Data Rumah Ibadah"
          onClick={() => setActiveTab('rumah-ibadah')}
        />

        <AdminInteractiveKpiCard
          icon={<Scale size={24} color="#FFFFFF" />}
          label="Cakupan Wilayah"
          value={(tick) =>
            selectedProvinceObj ? (
              selectedProvinceObj.name
            ) : (
              <AdminAnimatedNumber
                value={stats?.totalProvinsi || 34}
                formatter={(v) => `${Math.round(v)} Provinsi`}
                replayKey={tick}
              />
            )
          }
          subText={
            selectedProvinceObj
              ? `${selectedProvinceObj.wilayah} • Rasio ${stats?.rasioKecukupan ? `1 : ${formatNumber(stats.rasioKecukupan)}` : '—'}`
              : `5 Gugus Wilayah Kepulauan • Rasio ${stats?.rasioKecukupan ? `1 : ${formatNumber(stats.rasioKecukupan)}` : '—'}`
          }
          actionLabel="Laporan"
          tooltip="Klik untuk membuka Laporan Provinsi"
          onClick={() => setActiveTab('reports')}
        />

        <AdminInteractiveKpiCard
          icon={<Database size={24} color="#FFFFFF" />}
          label="Total Rekaman Data"
          value={(tick) => (
            <AdminAnimatedNumber value={totalRecordCount} isReady={Boolean(stats)} replayKey={tick} />
          )}
          subText={`${formatNumber(stats?.countPendudukRows)} penduduk + ${formatNumber(stats?.countRumahRows)} rumah ibadah`}
          actionLabel="Master"
          tooltip="Klik untuk membuka Master Data"
          onClick={() => setActiveTab('master')}
        />
      </section>

      {/* ===================== ROW 2: MAP (LEFT) + DONUT CHART (RIGHT) ===================== */}
      <section className="admin-exec-mid-grid">
        {/* Left: Real OpenStreetMap + Leaflet Interactive Map */}
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <MapPin size={18} color="#064E3B" />
              <span>
                {mapMetric === 'penduduk'
                  ? 'Peta Geografis Persebaran Penduduk Indonesia'
                  : 'Peta Geografis Persebaran Rumah Ibadah Indonesia'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {/* Toggle Pill Rumah Ibadah / Penduduk */}
              <div className="admin-map-metric-toggle">
                <button
                  type="button"
                  className={mapMetric === 'rumahIbadah' ? 'active' : ''}
                  onClick={() => setMapMetric('rumahIbadah')}
                >
                  Rumah Ibadah
                </button>
                <button
                  type="button"
                  className={mapMetric === 'penduduk' ? 'active' : ''}
                  onClick={() => setMapMetric('penduduk')}
                >
                  Penduduk
                </button>
              </div>

              <select
                value={selectedWilayah}
                onChange={(e) => handleWilayahChange(e.target.value)}
                className="admin-mini-select"
                aria-label="Filter Provinsi pada Peta"
              >
                <option value="Nasional">Seluruh Indonesia</option>
                {PROVINCES_GEO.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              {selectedProvinceObj && (
                <button
                  type="button"
                  className="admin-map-reset-chip"
                  onClick={() => handleWilayahChange('Nasional')}
                  title="Kembali ke tampilan Nasional"
                >
                  <span>{selectedProvinceObj.name}</span>
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          <div className="admin-exec-card-body">
            <PimpinanLeafletMap
              provincesData={mapProvinces}
              mode={mapMetric === 'penduduk' ? 'penduduk' : 'rumahIbadah'}
              colorPalette="forest"
              selectedProvinsi={selectedProvinceObj ? selectedProvinceObj.name : ''}
              year={activeYear}
              height={320}
              showRegionPills={true}
              modalTitle={
                mapMetric === 'penduduk'
                  ? `Peta Geografis Persebaran Penduduk Indonesia (Tahun ${activeYear})`
                  : `Peta Geografis Persebaran Rumah Ibadah Indonesia (Tahun ${activeYear})`
              }
              onSelectProvince={(pStats) => {
                if (!pStats?.provinsi) return;
                const match = PROVINCES_GEO.find((g) => g.name === pStats.provinsi);
                if (match) {
                  handleWilayahChange(selectedWilayah === match.id ? 'Nasional' : match.id);
                }
              }}
            />
          </div>
        </div>

        {/* Right: Distribusi Pemeluk Agama Donut Chart */}
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <PieChart size={18} color="#064E3B" />
              <span>Distribusi Pemeluk Agama ({activeYear})</span>
            </div>
          </div>

          <div className="admin-exec-card-body admin-donut-card-body">
            {cleanAgamaList.length === 0 ? (
              <p className="empty-text">Belum ada data untuk tahun {activeYear}.</p>
            ) : (
              <AdminInteractiveDonut
                agamaList={cleanAgamaList}
                hoveredAgama={hoveredAgama}
                setHoveredAgama={setHoveredAgama}
                pinnedAgama={pinnedAgama}
                setPinnedAgama={setPinnedAgama}
                formatNumber={formatNumber}
              />
            )}
          </div>
        </div>
      </section>

      {/* ===================== ROW 2B: GRAFIK DATA PENDUDUK & GRAFIK DATA RUMAH IBADAH ===================== */}
      <section className="admin-exec-charts-grid">
        {/* Grafik Data Penduduk */}
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <BarChart3 size={18} color="#064E3B" />
              <span>
                Grafik Data Penduduk
                {selectedProvinceObj ? ` (${selectedProvinceObj.name})` : ''}
              </span>
            </div>
            <div className="admin-dash-header-actions">
              <div className="admin-map-metric-toggle">
                <button
                  type="button"
                  className={pendudukChartMode === 'tren' ? 'active' : ''}
                  onClick={() => setPendudukChartMode('tren')}
                >
                  Tren
                </button>
                <button
                  type="button"
                  className={pendudukChartMode === 'wilayah' ? 'active' : ''}
                  onClick={() => setPendudukChartMode('wilayah')}
                >
                  Wilayah
                </button>
              </div>
              <button
                type="button"
                className="admin-card-see-all"
                onClick={() => setActiveTab('penduduk')}
              >
                <span>Detail</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>

          <div className="admin-exec-card-body">
            {pendudukChartMode === 'wilayah' ? (
              pendudukRegionRows.length === 0 ? (
                <p className="empty-text">Belum ada data wilayah penduduk.</p>
              ) : (
                <div className="admin-rumah-hbar-wrap">
                  <div className="admin-rumah-hbar-grid">
                    {[0, 20, 40, 60, 80, 100].map((tick) => (
                      <div
                        key={tick}
                        className="admin-penduduk-hbar-gridline"
                        style={{ left: `${tick}%` }}
                      />
                    ))}
                    <div className="admin-penduduk-hbar-rows">
                      {pendudukRegionRows.map((row, idx) => (
                        <div
                          key={row.wilayah}
                          className="admin-rumah-hbar-row"
                          style={{ '--hbar-idx': idx }}
                          title={`${row.wilayah}: ${formatNumber(row.penduduk)} jiwa (${formatDecId(row.sharePct, 1)}%)`}
                        >
                          <span className="admin-rumah-hbar-label" title={row.wilayah}>
                            {row.wilayah}
                          </span>
                          <div className="admin-penduduk-hbar-track">
                            <div
                              className="admin-penduduk-hbar-fill"
                              style={{ width: `${row.pctOfMax}%`, background: '#064E3B' }}
                            />
                            <span className="admin-penduduk-hbar-pct">
                              {formatCompactCount(row.penduduk)} ({formatDecId(row.sharePct, 1)}%)
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )
            ) : (
              <AdminTrendAreaChart
                data={historicalSeries}
                valueKey="penduduk"
                unitLabel="jiwa"
                lineColor="#064E3B"
                areaColor="#10B981"
                emptyText="Belum ada data tren penduduk."
              />
            )}
          </div>
        </div>

        {/* Grafik Data Rumah Ibadah */}
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <Building2 size={18} color="#064E3B" />
              <span>Grafik Rumah Ibadah</span>
            </div>
            <div className="admin-dash-header-actions">
              <div className="admin-map-metric-toggle">
                <button
                  type="button"
                  className={rumahChartMode === 'agama' ? 'active' : ''}
                  onClick={() => setRumahChartMode('agama')}
                >
                  Agama
                </button>
                <button
                  type="button"
                  className={rumahChartMode === 'tren' ? 'active' : ''}
                  onClick={() => setRumahChartMode('tren')}
                >
                  Tren
                </button>
                <button
                  type="button"
                  className={rumahChartMode === 'jenis' ? 'active' : ''}
                  onClick={() => setRumahChartMode('jenis')}
                >
                  Jenis
                </button>
              </div>
              <button
                type="button"
                className="admin-card-see-all"
                onClick={() => setActiveTab('rumah-ibadah')}
              >
                <span>Detail</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>

          <div className="admin-exec-card-body">
            {rumahChartMode === 'jenis' ? (
              topRumahJenis.length === 0 ? (
                <p className="empty-text">Belum ada data jenis rumah ibadah.</p>
              ) : (
                <div className="admin-rumah-hbar-wrap">
                  <div className="admin-rumah-hbar-grid">
                    {[0, 20, 40, 60, 80, 100].map((tick) => (
                      <div
                        key={tick}
                        className="admin-penduduk-hbar-gridline"
                        style={{ left: `${tick}%` }}
                      />
                    ))}
                    <div className="admin-penduduk-hbar-rows">
                      {topRumahJenis.map((item, idx) => (
                        <div
                          key={`${item.jenis}-${item.agama}`}
                          className="admin-rumah-hbar-row"
                          style={{ '--hbar-idx': idx }}
                          title={`${item.jenis} (${item.agama}): ${formatNumber(item.total)} unit`}
                        >
                          <span className="admin-rumah-hbar-label" title={item.jenis}>
                            {item.jenis}
                          </span>
                          <div className="admin-penduduk-hbar-track">
                            <div
                              className="admin-penduduk-hbar-fill"
                              style={{
                                width: `${Math.max(item.pctOfMax, item.total > 0 ? 2 : 0)}%`,
                                background: item.color
                              }}
                            />
                            <span className="admin-penduduk-hbar-pct">
                              {formatNumber(item.total)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )
            ) : rumahChartMode === 'tren' ? (
              <AdminTrendAreaChart
                data={historicalSeries}
                valueKey="rumahIbadah"
                unitLabel="unit"
                lineColor="#0B5D45"
                areaColor="#34D399"
                emptyText="Belum ada data tren rumah ibadah."
              />
            ) : rumahAgamaRows.length === 0 ? (
              <p className="empty-text">Belum ada data rumah ibadah per agama.</p>
            ) : (
              <div className="admin-rumah-hbar-wrap">
                <div className="admin-rumah-hbar-grid">
                  {[0, 20, 40, 60, 80, 100].map((tick) => (
                    <div
                      key={tick}
                      className="admin-penduduk-hbar-gridline"
                      style={{ left: `${tick}%` }}
                    />
                  ))}
                  <div className="admin-penduduk-hbar-rows">
                    {rumahAgamaRows.map((row, idx) => (
                      <div
                        key={row.agama}
                        className="admin-rumah-hbar-row"
                        style={{ '--hbar-idx': idx }}
                        title={`${row.agama}: ${formatNumber(row.total)} unit (${formatDecId(row.percentage, 1)}%)`}
                      >
                        <span className="admin-rumah-hbar-label" title={row.agama}>
                          {row.agama}
                        </span>
                        <div className="admin-penduduk-hbar-track">
                          <div
                            className="admin-penduduk-hbar-fill"
                            style={{ width: `${row.pctOfMax}%`, background: row.color }}
                          />
                          <span className="admin-penduduk-hbar-pct">
                            {formatCompactCount(row.total)} ({formatDecId(row.percentage, 1)}%)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ===================== ROW 3: OPERASIONAL (IMPORT CSV, MASTER DATA, PENGGUNA) ===================== */}
      <section className="admin-exec-ops-grid">
        {/* 3. Import Data (CSV) */}
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <UploadCloud size={18} color="#064E3B" />
              <span>Import Data (CSV)</span>
            </div>
            <button
              type="button"
              className="admin-card-see-all"
              onClick={() => setActiveTab('import')}
            >
              <span>Riwayat</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="admin-exec-card-body admin-dash-card-col" style={{ paddingTop: '6px' }}>
            <table className="admin-exec-report-table admin-dash-compact-table">
              <tbody>
                <tr>
                  <td className="admin-dash-row-label">Terakhir Impor</td>
                  <td className="admin-dash-row-count" title={latestImport?.fileName || ''}>
                    {latestImport
                      ? `${latestImport.targetType === 'rumah_ibadah' ? 'Rumah Ibadah' : 'Penduduk'} • ${formatNumber(latestImport.totalImported)} baris`
                      : 'Belum ada'}
                  </td>
                </tr>
                <tr>
                  <td className="admin-dash-row-label">Tanggal Impor</td>
                  <td className="admin-dash-row-count">
                    {latestImport?.createdAt ? formatTime(latestImport.createdAt) : '—'}
                  </td>
                </tr>
                <tr>
                  <td className="admin-dash-row-label">Format Didukung</td>
                  <td className="admin-dash-row-count">Penduduk &amp; Ibadah (.csv)</td>
                </tr>
              </tbody>
            </table>

            <div className="admin-dash-footer-action">
              <button
                type="button"
                className="admin-btn-unduh-pill"
                onClick={() => setActiveTab('import')}
              >
                <UploadCloud size={13} />
                <span>Unggah CSV</span>
              </button>
            </div>
          </div>
        </div>

        {/* 4. Master Data */}
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <Database size={18} color="#064E3B" />
              <span>Master Data</span>
            </div>
            <button
              type="button"
              className="admin-card-see-all"
              onClick={() => setActiveTab('master')}
            >
              <span>Lihat Semua</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="admin-exec-card-body admin-dash-card-col" style={{ paddingTop: '6px' }}>
            <table className="admin-exec-report-table admin-dash-compact-table">
              <tbody>
                <tr className="admin-dash-clickable-row" onClick={() => setActiveTab('master')}>
                  <td className="admin-dash-row-label">Provinsi &amp; Agama</td>
                  <td className="admin-dash-row-count">
                    {masterCounts.provinsi ?? stats?.totalProvinsi ?? '—'} prov • {masterCounts.agama ?? '—'} agama
                  </td>
                </tr>
                <tr className="admin-dash-clickable-row" onClick={() => setActiveTab('master')}>
                  <td className="admin-dash-row-label">Jenis Rumah Ibadah</td>
                  <td className="admin-dash-row-count">{masterCounts.jenis ?? stats?.totalJenisMaster ?? '—'} jenis</td>
                </tr>
                <tr className="admin-dash-clickable-row" onClick={() => setActiveTab('master')}>
                  <td className="admin-dash-row-label">Periode &amp; Sumber</td>
                  <td className="admin-dash-row-count">
                    {masterCounts.periode !== null || masterCounts.sumber !== null
                      ? `${masterCounts.periode || 0} periode • ${masterCounts.sumber || 0} sumber`
                      : '—'}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="admin-dash-footer-action">
              <button
                type="button"
                className="admin-btn-unduh-pill"
                onClick={() => setActiveTab('master')}
              >
                <Database size={13} />
                <span>Kelola Master</span>
              </button>
            </div>
          </div>
        </div>

        {/* 5. Pengguna Sistem */}
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <UserCog size={18} color="#064E3B" />
              <span>Pengguna Sistem</span>
            </div>
            <button
              type="button"
              className="admin-card-see-all"
              onClick={() => setActiveTab('users')}
            >
              <span>Kelola</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="admin-exec-card-body admin-dash-card-col" style={{ paddingTop: '6px' }}>
            <table className="admin-exec-report-table admin-dash-compact-table">
              <tbody>
                <tr>
                  <td className="admin-dash-row-label">Total Akun</td>
                  <td className="admin-dash-row-count">{usersSummary.total ?? '—'} akun</td>
                </tr>
                <tr>
                  <td className="admin-dash-row-label">Komposisi Peran</td>
                  <td className="admin-dash-row-count">
                    {usersSummary.total !== null
                      ? `${usersSummary.admin} Admin • ${usersSummary.pimpinan} Pimpinan`
                      : '—'}
                  </td>
                </tr>
                <tr>
                  <td className="admin-dash-row-label">Status Keamanan</td>
                  <td style={{ textAlign: 'right' }}>
                    <span className={usersSummary.locked > 0 ? 'admin-dash-badge-warn' : 'admin-dash-badge-ok'}>
                      {usersSummary.locked > 0 ? `${usersSummary.locked} Terkunci` : '0 Terkunci'}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="admin-dash-footer-action">
              <button
                type="button"
                className="admin-btn-unduh-pill"
                onClick={() => setActiveTab('users')}
              >
                <Plus size={13} />
                <span>Tambah User</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== ROW 4: KRITIK & SARAN + PENGATURAN AKUN ===================== */}
      <section className="admin-exec-service-grid">
        {/* 7. Kritik dan Saran */}
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <MessageSquare size={18} color="#064E3B" />
              <span>Kritik dan Saran Masyarakat</span>
              {kritikStats && (
                <span className={kritikStats.belumDitindaklanjuti > 0 ? 'admin-dash-badge-warn' : 'admin-dash-badge-ok'}>
                  {formatNumber(kritikStats.belumDitindaklanjuti)} Belum Dibalas
                </span>
              )}
            </div>
            <button
              type="button"
              className="admin-card-see-all"
              onClick={() => setActiveTab('kritik-saran')}
            >
              <span>
                Lihat Semua{kritikStats ? ` (${formatNumber(kritikStats.totalMasukan)})` : ''}
              </span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="admin-exec-card-body" style={{ paddingTop: '6px' }}>
            {latestKritik.length === 0 ? (
              <p className="empty-text">Belum ada masukan masyarakat.</p>
            ) : (
              <table className="admin-exec-report-table admin-dash-compact-table">
                <thead>
                  <tr>
                    <th>Pengirim &amp; Masukan</th>
                    <th>Tanggal</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {latestKritik.slice(0, 2).map((item) => {
                    const isDone = item.status === 'Selesai';
                    const hasReply = Boolean(item.tanggapan_admin && String(item.tanggapan_admin).trim());
                    return (
                      <tr key={item.id}>
                        <td className="admin-dash-feedback-cell">
                          <div className="admin-dash-row-label">{item.nama_pengirim || 'Anonim'}</div>
                          <div className="admin-dash-row-sub" title={item.isi_masukan}>
                            {item.isi_masukan}
                          </div>
                        </td>
                        <td className="admin-report-date-cell">{formatTime(item.tanggal_masuk)}</td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {isDone || hasReply ? (
                            <button
                              type="button"
                              className="admin-dash-badge-ok"
                              style={{ border: 'none', cursor: 'pointer' }}
                              onClick={() => setActiveTab('kritik-saran')}
                            >
                              ✓ {isDone ? 'Selesai' : 'Sudah Dibalas'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="admin-btn-unduh-pill"
                              onClick={() => setActiveTab('kritik-saran')}
                            >
                              <span>Balas</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* 9. Pengaturan Akun */}
        <div className="admin-exec-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <Settings size={18} color="#064E3B" />
              <span>Pengaturan Akun</span>
            </div>
            <button
              type="button"
              className="admin-card-see-all"
              onClick={() => setActiveTab('pengaturan-akun')}
            >
              <span>Buka</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="admin-exec-card-body admin-dash-card-col" style={{ paddingTop: '10px' }}>
            <div className="admin-dash-account-header">
              <div className="admin-dash-avatar">
                {(welcomeName || 'A').charAt(0).toUpperCase()}
              </div>
              <div className="admin-dash-account-info">
                <div className="admin-dash-account-name">{welcomeName}</div>
                <div className="admin-dash-account-meta">
                  Peran: {user?.role === 'pimpinan' ? 'Pimpinan' : 'Administrator'}
                </div>
              </div>
            </div>

            <table className="admin-exec-report-table admin-dash-compact-table">
              <tbody>
                <tr>
                  <td className="admin-dash-row-label">Preferensi Tampilan</td>
                  <td className="admin-dash-row-count">
                    {prefs?.tema === 'gelap' ? 'Gelap' : 'Terang'} • {prefs?.bahasa === 'en' ? 'English' : 'Indonesia'} • {prefs?.perHalaman || 10} baris
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="admin-dash-footer-action">
              <button
                type="button"
                className="admin-btn-unduh-pill"
                onClick={() => setActiveTab('pengaturan-akun')}
              >
                <Settings size={13} />
                <span>Kelola Akun</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== ROW 5: LAPORAN STATISTIK TERBARU + AKTIVITAS TERAKHIR ===================== */}
      <section className="admin-exec-bottom-grid">
        {/* Left: Laporan Statistik Terbaru */}
        <div className="admin-exec-card admin-exec-bottom-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <FileText size={18} color="#064E3B" />
              <span>Laporan Statistik Terbaru</span>
            </div>
            <button
              type="button"
              className="admin-card-see-all"
              onClick={() => setActiveTab('reports')}
            >
              <span>Lihat Semua</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="admin-exec-card-body" style={{ paddingTop: '6px' }}>
            <table className="admin-exec-report-table">
              <thead>
                <tr>
                  <th>Nama Laporan</th>
                  <th>Tanggal</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {latestReports.map((rep, idx) => {
                  const ReportIcon = rep.Icon || FileText;
                  const isDownloading = downloadingId === rep.id;
                  const isDownloaded = downloadedId === rep.id;
                  return (
                    <tr
                      key={`${rep.id}-${activeYear}`}
                      style={{ '--admin-row-idx': idx, '--report-accent': rep.accent }}
                    >
                      <td className="admin-report-name-cell">
                        <div className="admin-report-title-wrap">
                          <span
                            className="admin-report-badge"
                            style={{ backgroundColor: `${rep.accent}14`, color: rep.accent }}
                          >
                            <ReportIcon size={14} />
                          </span>
                          <span>{rep.title}</span>
                        </div>
                      </td>
                      <td className="admin-report-date-cell">{rep.date}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className={`admin-btn-unduh-pill${isDownloading ? ' is-loading' : ''}${isDownloaded ? ' is-done' : ''}`}
                          disabled={isDownloading}
                          onClick={() => handleDownloadQuickReport(rep.id)}
                        >
                          {isDownloading ? (
                            <Loader2 size={13} className="admin-spin" />
                          ) : isDownloaded ? (
                            <Check size={13} className="admin-check-pop" />
                          ) : (
                            <Download size={13} className="admin-download-ico" />
                          )}
                          <span>
                            {isDownloading ? 'Mengunduh...' : isDownloaded ? 'Tersimpan' : 'Unduh'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Aktivitas Terakhir Timeline */}
        <div className="admin-exec-card admin-exec-bottom-card">
          <div className="admin-exec-card-header">
            <div className="admin-exec-card-title">
              <History size={18} color="#064E3B" />
              <span>Aktivitas Terakhir</span>
              <span className="admin-live-pill" title="Pemantauan log aktivitas aktif">
                <span className="admin-live-dot" />
                Live
              </span>
            </div>
            <button
              type="button"
              className="admin-card-see-all"
              onClick={() => setActiveTab('logs')}
            >
              <span>Lihat Semua</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="admin-exec-card-body">
            {recentLogs.length === 0 ? (
              <p className="empty-text">Belum ada aktivitas tercatat.</p>
            ) : (
              <div className="admin-activity-timeline">
                {recentLogs.slice(0, 6).map((log, idx) => {
                  const tone = classifyActivityTone(log.deskripsi);
                  const isSelected = activeLogId === log.id;
                  return (
                    <div
                      key={log.id}
                      role="button"
                      tabIndex={0}
                      data-tone={tone}
                      className={`admin-timeline-item${isSelected ? ' is-selected' : ''}`}
                      style={{ '--admin-item-idx': idx }}
                      onClick={() => setActiveLogId((prev) => (prev === log.id ? null : log.id))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveLogId((prev) => (prev === log.id ? null : log.id));
                        }
                      }}
                    >
                      <span className="admin-timeline-dot" />
                      <div className="admin-timeline-content">
                        <div className="admin-timeline-title-row">
                          <span className="admin-timeline-title">{log.deskripsi}</span>
                          {idx === 0 && <span className="admin-timeline-latest-tag">Terbaru</span>}
                        </div>
                        <div className="admin-timeline-meta">
                          <span>{formatTime(log.created_at)}</span>
                          <span>•</span>
                          <span className="admin-timeline-actor">Oleh {log.username}</span>
                          {isSelected && (
                            <button
                              type="button"
                              className="admin-timeline-jump"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveTab('logs');
                              }}
                            >
                              Buka Log →
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
