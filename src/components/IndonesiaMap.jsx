// src/components/IndonesiaMap.jsx
import { memo, useState, useMemo, useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { PROVINCES_GEO } from '../data/provinceGeo';
import { RELIGIONS } from '../data/religionConfig';
import { formatNumber, getMasterData, getPendudukData, getProvinsiMaster } from '../services/dataService';


// Concentrations per archipelago group
const REGION_CONCENTRATIONS = [
  { name: 'Pulau Jawa', color: '#2563eb', wilayah: 'Jawa', center: [-7.5, 110.0], zoom: 6 },
  { name: 'Sumatera', color: '#059669', wilayah: 'Sumatera', center: [0.5, 101.5], zoom: 6 },
  { name: 'Sulawesi & Maluku', color: '#f59e0b', wilayah: 'Sulawesi & Maluku', center: [-2.5, 124.0], zoom: 6 },
  { name: 'Bali, NTB & NTT', color: '#7c3aed', wilayah: 'Bali, NTB & NTT', center: [-8.6, 119.5], zoom: 7 },
  { name: 'Kalimantan & Papua', color: '#dc2626', wilayah: 'Kalimantan & Papua', center: [-1.5, 126.0], zoom: 5 }
];

// Helper to smoothly fly the map when region changes
function MapFlyController({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center && zoom) {
      map.flyTo(center, zoom, { duration: 0.65 });
    }
  }, [center, zoom, map]);
  return null;
}

const IndonesiaMap = ({
  selectedAgama = 'all',
  onSelectProvince = null,
  year = null,
  availableYears = [],
  onYearChange = null,
  metric = null,
  onMetricChange = null
}) => {
  const [internalMetric, setInternalMetric] = useState('rumahIbadah'); // 'rumahIbadah' | 'penduduk'
  const activeMetric = metric !== null ? metric : internalMetric;

  const [selectedWilayah, setSelectedWilayah] = useState('Semua');
  const [selectedProvName, setSelectedProvName] = useState('');
  const [mapTarget, setMapTarget] = useState({ center: [-0.7893, 113.9213], zoom: 5 });

  const handleMetricToggle = (newMetric) => {
    setInternalMetric(newMetric);
    if (onMetricChange) {
      onMetricChange(newMetric);
    }
  };

  // Active religion name helper
  const religionName = useMemo(() => {
    if (selectedAgama === 'all') return 'Nasional';
    const r = RELIGIONS.find((rel) => rel.id === selectedAgama);
    return r ? r.name : selectedAgama;
  }, [selectedAgama]);

  // Merge static coordinates with live MySQL provinsi master (matched by kode_wilayah)
  const resolvedProvinces = useMemo(() => {
    const provMaster = getProvinsiMaster();
    const byCode = new Map(provMaster.map((p) => [String(p.kode_wilayah), p]));
    return PROVINCES_GEO.map((geo) => {
      const dbProv = byCode.get(String(geo.id));
      return dbProv
        ? {
            ...geo,
            name: dbProv.nama || geo.name,
            wilayah: dbProv.gugus_wilayah || geo.wilayah
          }
        : geo;
    });
  }, []);

  // Calculate live province stats keyed by kode_wilayah (fallback name) so renames sync to map
  const provinceStatsMap = useMemo(() => {
    const mapByCode = {};
    const codeByName = new Map();

    resolvedProvinces.forEach((prov) => {
      codeByName.set(prov.name, prov.id);
      mapByCode[prov.id] = {
        totalRumahIbadah: 0,
        totalPemeluk: 0,
        agamaRumahIbadah: 0,
        agamaPemeluk: 0,
        rumahBreakdown: { islam: 0, kristen: 0, katolik: 0, hindu: 0, buddha: 0, konghucu: 0 },
        pendudukBreakdown: { islam: 0, kristen: 0, katolik: 0, hindu: 0, buddha: 0, konghucu: 0 },
        hasData: false
      };
    });

    const masterData = getMasterData();
    const pendudukData = getPendudukData();

    pendudukData
      .filter((d) => d.tahun === Number(year))
      .forEach((d) => {
        const code = String(d.kode_wilayah || codeByName.get(d.provinsi) || '');
        if (mapByCode[code]) {
          mapByCode[code].totalPemeluk += Number(d.jumlah_penduduk || 0);
          mapByCode[code].hasData = true;
        }
      });

    masterData
      .filter((d) => d.tahun === Number(year))
      .forEach((d) => {
        const code = String(d.kodeWilayah || codeByName.get(d.provinsi) || '');
        if (!code || !mapByCode[code]) return;
        mapByCode[code].totalRumahIbadah += Number(d.rumahIbadah);
        mapByCode[code].hasData = true;

        if (mapByCode[code].rumahBreakdown[d.agama] !== undefined) {
          mapByCode[code].rumahBreakdown[d.agama] += Number(d.rumahIbadah || 0);
        }
        if (mapByCode[code].pendudukBreakdown[d.agama] !== undefined) {
          mapByCode[code].pendudukBreakdown[d.agama] += Number(d.pemeluk || 0);
        }

        if (selectedAgama === 'all') {
          mapByCode[code].agamaRumahIbadah += Number(d.rumahIbadah);
          mapByCode[code].agamaPemeluk += Number(d.pemeluk);
        } else if (d.agama === selectedAgama) {
          mapByCode[code].agamaRumahIbadah += Number(d.rumahIbadah);
          mapByCode[code].agamaPemeluk += Number(d.pemeluk);
        }
      });

    return mapByCode;
  }, [resolvedProvinces, selectedAgama, year]);

  const handleSelectWilayah = (w) => {
    setSelectedWilayah(w);
    setSelectedProvName('');
    if (w === 'Semua') {
      setMapTarget({ center: [-0.7893, 113.9213], zoom: 5 });
    } else {
      const match = REGION_CONCENTRATIONS.find((r) => r.wilayah === w);
      if (match) {
        setMapTarget({ center: match.center, zoom: match.zoom });
      }
    }
  };

  const handleSelectProvDropdown = (provName) => {
    setSelectedProvName(provName);
    if (!provName) {
      handleSelectWilayah(selectedWilayah);
      return;
    }
    const found = resolvedProvinces.find((p) => p.name === provName);
    if (found) {
      setSelectedWilayah('Semua');
      setMapTarget({ center: [found.lat, found.lon], zoom: 7 });
    }
  };

  // Calculate styling (radius, color, value) for each province marker
  const getMarkerStyle = (stats, isWilayahMatch) => {
    const isPenduduk = activeMetric === 'penduduk';
    const val = isPenduduk
      ? (selectedAgama === 'all' ? stats.totalPemeluk : stats.agamaPemeluk)
      : (selectedAgama === 'all' ? stats.totalRumahIbadah : stats.agamaRumahIbadah);

    if (!isWilayahMatch) {
      return {
        radius: 6,
        fillColor: '#94a3b8',
        fillOpacity: 0.35,
        color: '#ffffff',
        weight: 1.5,
        val
      };
    }

    if (isPenduduk) {
      // Emerald / Forest green palette for Population
      let radius;
      let fillColor;

      if (val >= 35_000_000) {
        radius = 16.5;
        fillColor = '#064e3b'; // Deep emerald (Jawa Barat, Jawa Timur, Jawa Tengah)
      } else if (val >= 10_000_000) {
        radius = 13.5;
        fillColor = '#059669'; // Rich emerald (Sumut, Banten, DKI Jakarta, dll)
      } else if (val >= 5_000_000) {
        radius = 11;
        fillColor = '#10b981'; // Vivid emerald
      } else if (val >= 2_000_000) {
        radius = 8.5;
        fillColor = '#34d399'; // Medium mint
      } else {
        radius = 7;
        fillColor = '#6ee7b7'; // Light mint
      }

      return {
        radius,
        fillColor,
        fillOpacity: 0.92,
        color: '#ffffff',
        weight: 2.2,
        val
      };
    } else {
      // Royal Blue palette for Rumah Ibadah
      let radius;
      let fillColor;

      if (val >= 40_000) {
        radius = 16.5;
        fillColor = '#1d4ed8'; // Deep blue (Jabar, Jatim, Jateng)
      } else if (val >= 15_000) {
        radius = 13.5;
        fillColor = '#2563eb'; // Royal blue (Sumut, Sulsel)
      } else if (val >= 5_000) {
        radius = 11;
        fillColor = '#3b82f6'; // Bright blue
      } else if (val >= 2_000) {
        radius = 8.5;
        fillColor = '#60a5fa'; // Soft blue
      } else {
        radius = 7;
        fillColor = '#93c5fd'; // Light blue
      }

      return {
        radius,
        fillColor,
        fillOpacity: 0.92,
        color: '#ffffff',
        weight: 2.2,
        val
      };
    }
  };

  return (
    <div className="card-kemenag" style={{ padding: '24px', marginBottom: '28px' }}>
      {/* Card Header with Title and Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '18px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                background: activeMetric === 'penduduk' ? '#059669' : '#2563eb',
                display: 'inline-block',
                transition: 'background 200ms ease'
              }}
            />
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
              {activeMetric === 'penduduk'
                ? 'Peta Geografis Persebaran Penduduk Indonesia'
                : 'Peta Geografis Persebaran Rumah Ibadah Indonesia'}
            </h3>
          </div>
          <p style={{ margin: '4px 0 0 18px', fontSize: '0.8rem', color: '#64748b' }}>
            {activeMetric === 'penduduk'
              ? (selectedAgama === 'all'
                ? `Visualisasi persebaran jumlah penduduk provinsi di Indonesia (Tahun ${year ?? 'tidak tersedia'})`
                : `Visualisasi persebaran penduduk pemeluk ${religionName} di provinsi (Tahun ${year ?? 'tidak tersedia'})`)
              : (selectedAgama === 'all'
                ? `Visualisasi fasilitas fisik rumah ibadah resmi di provinsi (Tahun ${year ?? 'tidak tersedia'})`
                : `Visualisasi sebaran rumah ibadah ${religionName} di provinsi (Tahun ${year ?? 'tidak tersedia'})`)}
          </p>
        </div>

        {/* Right Controls: Year Dropdown, Province Dropdown, Metric Toggle Pill & Region Filter Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Year Select */}
          {Array.isArray(availableYears) && availableYears.length > 0 && onYearChange && (
            <select
              value={year ?? ''}
              onChange={(e) => onYearChange(Number(e.target.value))}
              aria-label="Pilih Tahun pada Peta"
              style={{
                padding: '6px 11px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: 700,
                color: '#073b2a',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                cursor: 'pointer'
              }}
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun: {yr}
                </option>
              ))}
            </select>
          )}

          {/* Province Select (Ordered Aceh to Papua) */}
          <select
            value={selectedProvName}
            onChange={(e) => handleSelectProvDropdown(e.target.value)}
            aria-label="Pilih Provinsi pada Peta"
            style={{
              padding: '6px 11px',
              borderRadius: '8px',
              fontSize: '0.78rem',
              fontWeight: 700,
              color: '#073b2a',
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              cursor: 'pointer'
            }}
          >
            <option value="">Semua Provinsi (Aceh – Papua)</option>
            {resolvedProvinces.map((p) => (
              <option key={p.id} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>

          {/* Metric Toggle Pill */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: '#f1f5f9',
              borderRadius: '8px',
              padding: '3px',
              border: '1px solid #cbd5e1'
            }}
          >
            <button
              type="button"
              onClick={() => handleMetricToggle('rumahIbadah')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: activeMetric === 'rumahIbadah' ? '#073b2a' : 'transparent',
                color: activeMetric === 'rumahIbadah' ? '#ffffff' : '#334155',
                boxShadow: activeMetric === 'rumahIbadah' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 150ms ease'
              }}
            >
              Rumah Ibadah
            </button>
            <button
              type="button"
              onClick={() => handleMetricToggle('penduduk')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: activeMetric === 'penduduk' ? '#073b2a' : 'transparent',
                color: activeMetric === 'penduduk' ? '#ffffff' : '#334155',
                boxShadow: activeMetric === 'penduduk' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 150ms ease'
              }}
            >
              Penduduk
            </button>
          </div>

          {/* Region Filter Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
            {['Semua', 'Jawa', 'Sumatera', 'Sulawesi & Maluku', 'Bali, NTB & NTT', 'Kalimantan & Papua'].map((w) => (
              <button
                key={w}
                onClick={() => handleSelectWilayah(w)}
                type="button"
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  padding: '5px 11px',
                  borderRadius: '6px',
                  border: '1px solid',
                  cursor: 'pointer',
                  transition: 'all 150ms ease',
                  background: selectedWilayah === w ? '#073b2a' : '#ffffff',
                  color: selectedWilayah === w ? '#ffffff' : '#475569',
                  borderColor: selectedWilayah === w ? '#073b2a' : '#cbd5e1'
                }}
              >
                {w}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Map Container with Floating Info Box & Legend */}
      <div style={{ position: 'relative', width: '100%', height: '500px', borderRadius: '14px', overflow: 'hidden', border: '1.5px solid #cbd5e1', boxShadow: 'var(--shadow-sm)' }}>

        {/* Real OpenStreetMap with Leaflet */}
        <MapContainer
          center={[-0.7893, 113.9213]}
          zoom={5}
          scrollWheelZoom={true}
          style={{ width: '100%', height: '100%' }}
        >
          {/* Dynamic Fly Controller */}
          <MapFlyController center={mapTarget.center} zoom={mapTarget.zoom} />

          {/* OpenStreetMap Real Tile Layer */}
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* Province Distribution Markers */}
          {resolvedProvinces.map((prov) => {
            const isMatchWilayah = selectedWilayah === 'Semua' || selectedWilayah === prov.wilayah;
            const isSelectedProv = Boolean(selectedProvName) && selectedProvName === prov.name;
            const stats = provinceStatsMap[prov.id] || { totalRumahIbadah: 0, totalPemeluk: 0, agamaRumahIbadah: 0, agamaPemeluk: 0, hasData: false };
            const style = getMarkerStyle(stats, isMatchWilayah);

            const displayPenduduk = selectedAgama === 'all' ? stats.totalPemeluk : stats.agamaPemeluk;
            const displayRumahIbadah = selectedAgama === 'all' ? stats.totalRumahIbadah : stats.agamaRumahIbadah;

            return (
              <div key={`${prov.id}-${activeMetric}-${isMatchWilayah ? '1' : '0'}`}>
                {/* Permanent Province Name Label */}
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

                <CircleMarker
                  center={[prov.lat, prov.lon]}
                  radius={isSelectedProv ? style.radius + 2.5 : style.radius}
                  pathOptions={{
                    color: isSelectedProv ? '#dc2626' : style.color,
                    fillColor: style.fillColor,
                    fillOpacity: style.fillOpacity,
                    weight: isSelectedProv ? 3 : style.weight
                  }}
                >
                  {/* Hover Tooltip */}
                  <Tooltip direction="top" offset={[0, -10]} opacity={1}>
                    <div style={{ padding: '4px 6px', minWidth: '215px' }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0f172a', marginBottom: '2px' }}>
                        Provinsi {prov.name}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: '#64748b', marginBottom: '5px' }}>
                        Ibu Kota: {prov.capital} • {prov.wilayah}
                      </div>
                      {!stats.hasData ? (
                        <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Data tidak tersedia untuk tahun ini.</div>
                      ) : activeMetric === 'penduduk' ? (
                        <>
                          <div style={{ fontSize: '0.78rem', color: '#047857', fontWeight: 800 }}>
                            👥 {formatNumber(displayPenduduk)} Jiwa Penduduk
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#2563eb', fontWeight: 700, marginTop: '2px' }}>
                            🏛️ {formatNumber(displayRumahIbadah)} Unit Rumah Ibadah
                          </div>
                        </>
                      ) : (
                        <>
                          <div style={{ fontSize: '0.78rem', color: '#2563eb', fontWeight: 800 }}>
                            🏛️ {formatNumber(displayRumahIbadah)} Unit Rumah Ibadah
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#047857', fontWeight: 700, marginTop: '2px' }}>
                            👥 {formatNumber(displayPenduduk)} Jiwa Penduduk
                          </div>
                        </>
                      )}

                      {stats.hasData && (
                        <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '6px', paddingTop: '5px' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.7rem' }}>
                            <tbody>
                              {[
                                { slug: 'islam', label: activeMetric === 'penduduk' ? 'Islam' : 'Masjid', color: '#065f46' },
                                { slug: 'kristen', label: activeMetric === 'penduduk' ? 'Kristen' : 'Gereja Kristen', color: '#2563eb' },
                                { slug: 'katolik', label: activeMetric === 'penduduk' ? 'Katolik' : 'Gereja Katolik', color: '#f59e0b' },
                                { slug: 'hindu', label: activeMetric === 'penduduk' ? 'Hindu' : 'Pura', color: '#ea580c' },
                                { slug: 'buddha', label: activeMetric === 'penduduk' ? 'Buddha' : 'Vihara', color: '#8b5cf6' },
                                { slug: 'konghucu', label: activeMetric === 'penduduk' ? 'Konghucu' : 'Kelenteng', color: '#06b6d4' }
                              ].map((row) => {
                                const val = Number(
                                  activeMetric === 'penduduk'
                                    ? stats.pendudukBreakdown?.[row.slug] ?? 0
                                    : stats.rumahBreakdown?.[row.slug] ?? 0
                                );
                                return (
                                  <tr key={row.slug}>
                                    <td style={{ padding: '1.5px 0', color: '#334155' }}>
                                      <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: row.color, marginRight: '5px', verticalAlign: 'middle' }} />
                                      {row.label}
                                    </td>
                                    <td style={{ padding: '1.5px 0 1.5px 10px', textAlign: 'right', fontWeight: val === 0 ? 500 : 700, color: val === 0 ? '#94a3b8' : '#0f172a', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                                      {formatNumber(val)} {activeMetric === 'penduduk' ? 'jiwa' : 'unit'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </Tooltip>

                  {/* Click Popup Card */}
                  <Popup>
                    <div style={{ minWidth: '245px', padding: '6px' }}>
                      <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                          <strong style={{ fontSize: '0.98rem', color: '#073b2a' }}>
                            {prov.name}
                          </strong>
                          <span style={{ fontSize: '0.7rem', background: '#f1f5f9', color: '#475569', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                            {prov.wilayah}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                          Ibu Kota: {prov.capital}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.78rem', marginBottom: '10px' }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '6px 8px',
                            borderRadius: '6px',
                            background: activeMetric === 'penduduk' ? '#ecfdf5' : '#f8fafc',
                            border: activeMetric === 'penduduk' ? '1px solid #a7f3d0' : '1px solid #e2e8f0'
                          }}
                        >
                          <span style={{ color: activeMetric === 'penduduk' ? '#065f46' : '#64748b', fontWeight: activeMetric === 'penduduk' ? 700 : 500 }}>
                            👥 Penduduk:
                          </span>
                          <strong style={{ color: activeMetric === 'penduduk' ? '#047857' : '#0f172a', fontSize: activeMetric === 'penduduk' ? '0.88rem' : '0.8rem' }}>
                            {formatNumber(displayPenduduk)} Jiwa
                          </strong>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '6px 8px',
                            borderRadius: '6px',
                            background: activeMetric === 'rumahIbadah' ? '#eff6ff' : '#f8fafc',
                            border: activeMetric === 'rumahIbadah' ? '1px solid #bfdbfe' : '1px solid #e2e8f0'
                          }}
                        >
                          <span style={{ color: activeMetric === 'rumahIbadah' ? '#1e40af' : '#64748b', fontWeight: activeMetric === 'rumahIbadah' ? 700 : 500 }}>
                            🏛️ Rumah Ibadah:
                          </span>
                          <strong style={{ color: activeMetric === 'rumahIbadah' ? '#1d4ed8' : '#0f172a', fontSize: activeMetric === 'rumahIbadah' ? '0.88rem' : '0.8rem' }}>
                            {formatNumber(displayRumahIbadah)} Unit
                          </strong>
                        </div>

                        {displayRumahIbadah > 0 && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#64748b', padding: '2px 4px' }}>
                            <span>Rasio Kepadatan:</span>
                            <span style={{ fontWeight: 600, color: '#334155' }}>
                              {formatNumber(Math.round(displayPenduduk / displayRumahIbadah))} Jiwa/Unit
                            </span>
                          </div>
                        )}
                      </div>

                      {stats.hasData && (
                        <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '7px', marginBottom: '10px' }}>
                          <div style={{ fontSize: '0.66rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569', marginBottom: '4px' }}>
                            {activeMetric === 'penduduk'
                              ? `Rincian Pemeluk Agama (${year})`
                              : `Rincian Rumah Ibadah (${year})`}
                          </div>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.73rem' }}>
                            <tbody>
                              {[
                                { slug: 'islam', label: activeMetric === 'penduduk' ? 'Islam' : 'Masjid (Islam)', color: '#065f46' },
                                { slug: 'kristen', label: activeMetric === 'penduduk' ? 'Kristen' : 'Gereja Kristen', color: '#2563eb' },
                                { slug: 'katolik', label: activeMetric === 'penduduk' ? 'Katolik' : 'Gereja Katolik', color: '#f59e0b' },
                                { slug: 'hindu', label: activeMetric === 'penduduk' ? 'Hindu' : 'Pura (Hindu)', color: '#ea580c' },
                                { slug: 'buddha', label: activeMetric === 'penduduk' ? 'Buddha' : 'Vihara (Buddha)', color: '#8b5cf6' },
                                { slug: 'konghucu', label: activeMetric === 'penduduk' ? 'Konghucu' : 'Kelenteng (Konghucu)', color: '#06b6d4' }
                              ].map((row, rIdx, arr) => {
                                const val = Number(
                                  activeMetric === 'penduduk'
                                    ? stats.pendudukBreakdown?.[row.slug] ?? 0
                                    : stats.rumahBreakdown?.[row.slug] ?? 0
                                );
                                const isZero = val === 0;
                                return (
                                  <tr key={row.slug}>
                                    <td style={{ padding: '3px 2px', borderBottom: rIdx < arr.length - 1 ? '1px solid #f1f5f9' : 'none', color: '#334155' }}>
                                      <span style={{ display: 'inline-block', width: '7px', height: '7px', borderRadius: '50%', background: row.color, marginRight: '6px', verticalAlign: 'middle' }} />
                                      {row.label}
                                    </td>
                                    <td style={{ padding: '3px 2px', borderBottom: rIdx < arr.length - 1 ? '1px solid #f1f5f9' : 'none', textAlign: 'right', fontWeight: isZero ? 500 : 700, color: isZero ? '#94a3b8' : '#0f172a', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                                      {formatNumber(val)} {activeMetric === 'penduduk' ? 'jiwa' : 'unit'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}

                      <button
                        onClick={() => onSelectProvince && onSelectProvince(prov.name)}
                        type="button"
                        style={{
                          width: '100%',
                          padding: '7px 12px',
                          background: '#073b2a',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          transition: 'background 150ms ease'
                        }}
                      >
                        Buka Rincian Provinsi &rarr;
                      </button>
                    </div>
                  </Popup>
                </CircleMarker>
              </div>
            );
          })}
        </MapContainer>


      </div>
    </div>
  );
};

export default memo(IndonesiaMap);
