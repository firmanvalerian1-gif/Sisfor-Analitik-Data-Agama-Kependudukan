// src/components/IndonesiaMapPreview.jsx
import { memo, useMemo, useState } from 'react';
import { PROVINCES_GEO } from '../data/provinceGeo';
import {
  getMasterData,
  getPendudukData,
  getProvinsiMaster,
  getDefaultYear
} from '../services/dataService';
import { PimpinanLeafletMap } from '../pages/admin/PimpinanCharts';

// Tier warna Royal Blue seragam dengan peta Persebaran Rumah Ibadah di Dashboard & Pimpinan
const LEGEND_ITEMS = [
  { label: '≥ 40.000', color: '#1d4ed8' },
  { label: '15.000 – 39.999', color: '#2563eb' },
  { label: '5.000 – 14.999', color: '#3b82f6' },
  { label: '2.000 – 4.999', color: '#60a5fa' },
  { label: '< 2.000', color: '#93c5fd' }
];

const emptyAgamaTotals = () => ({
  Islam: 0,
  Kristen: 0,
  Katolik: 0,
  Hindu: 0,
  Buddha: 0,
  Konghucu: 0
});

const normalizeCanonAgama = (val) => {
  const lower = String(val || '').trim().toLowerCase();
  if (lower.includes('islam')) return 'Islam';
  if (lower.includes('kristen') || lower.includes('protestan')) return 'Kristen';
  if (lower.includes('katolik')) return 'Katolik';
  if (lower.includes('hindu')) return 'Hindu';
  if (lower.includes('buddha') || lower.includes('budha')) return 'Buddha';
  if (lower.includes('konghucu') || lower.includes('khonghucu')) return 'Konghucu';
  return null;
};

const IndonesiaMapPreview = ({ year = null }) => {
  const [selectedProv, setSelectedProv] = useState('');
  const activeYear = Number(year ?? getDefaultYear() ?? 2025);

  const provincesData = useMemo(() => {
    const provMaster = getProvinsiMaster() || [];
    const masterByCode = new Map(provMaster.map((p) => [String(p.kode_wilayah), p]));
    const statsByCode = {};
    const codeByName = new Map();

    PROVINCES_GEO.forEach((geo) => {
      const dbProv = masterByCode.get(String(geo.id));
      const provName = dbProv?.nama || geo.name;
      codeByName.set(provName, String(geo.id));
      codeByName.set(geo.name, String(geo.id));
      statsByCode[String(geo.id)] = {
        kode_wilayah: String(geo.id),
        provinsi: provName,
        totalPenduduk: 0,
        totalRumahIbadah: 0,
        fallbackPemeluk: 0,
        agamaPenduduk: emptyAgamaTotals(),
        fallbackAgamaPenduduk: emptyAgamaTotals(),
        agamaRumah: emptyAgamaTotals()
      };
    });

    (getPendudukData() || [])
      .filter((d) => Number(d.tahun) === activeYear)
      .forEach((d) => {
        const code = String(d.kode_wilayah || codeByName.get(d.provinsi) || '');
        if (statsByCode[code]) {
          const val = Number(d.jumlah_penduduk || 0);
          statsByCode[code].totalPenduduk += val;
          const ag = normalizeCanonAgama(d.agama);
          if (ag) {
            statsByCode[code].agamaPenduduk[ag] += val;
          }
        }
      });

    (getMasterData() || [])
      .filter((d) => Number(d.tahun) === activeYear)
      .forEach((d) => {
        const code = String(d.kodeWilayah || codeByName.get(d.provinsi) || '');
        if (statsByCode[code]) {
          const rVal = Number(d.rumahIbadah || 0);
          const pVal = Number(d.pemeluk || 0);
          statsByCode[code].totalRumahIbadah += rVal;
          statsByCode[code].fallbackPemeluk += pVal;
          const ag = normalizeCanonAgama(d.agama);
          if (ag) {
            statsByCode[code].agamaRumah[ag] += rVal;
            statsByCode[code].fallbackAgamaPenduduk[ag] += pVal;
          }
        }
      });

    return Object.values(statsByCode).map((row) => ({
      kode_wilayah: row.kode_wilayah,
      provinsi: row.provinsi,
      totalPenduduk: row.totalPenduduk > 0 ? row.totalPenduduk : row.fallbackPemeluk,
      totalRumahIbadah: row.totalRumahIbadah,
      agamaPenduduk: row.totalPenduduk > 0 ? row.agamaPenduduk : row.fallbackAgamaPenduduk,
      agamaRumah: row.agamaRumah
    }));
  }, [activeYear]);

  return (
    <div className="map-preview-container">
      <PimpinanLeafletMap
        provincesData={provincesData}
        mode="rumahIbadah"
        colorPalette="frontend"
        selectedProvinsi={selectedProv}
        year={activeYear}
        height={225}
        modalTitle={`Peta Geografis Persebaran Rumah Ibadah Indonesia (Tahun ${activeYear})`}
        onSelectProvince={(stats) => {
          if (stats?.provinsi) {
            setSelectedProv((prev) => (prev === stats.provinsi ? '' : stats.provinsi));
          }
        }}
      />

      {/* Map Legend (Right side in preview card) */}
      <div className="map-legend-col">
        <div className="legend-items-list">
          {LEGEND_ITEMS.map((item) => (
            <div key={item.label} className="legend-item-row">
              <span
                className="legend-color-dot"
                style={{ backgroundColor: item.color }}
              />
              <span className="legend-label-text">{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default memo(IndonesiaMapPreview);
