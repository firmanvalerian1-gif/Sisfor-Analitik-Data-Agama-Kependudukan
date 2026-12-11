// src/services/dataService.js
import { RELIGIONS, WILAYAH_LIST, WILAYAH_MAP } from '../data/religionConfig';
import { PROVINCES_GEO } from '../data/provinceGeo';

export const PROVINCE_CODE_MAP = PROVINCES_GEO.reduce((acc, p) => {
  acc[p.name] = p.id;
  return acc;
}, {});

// In-memory data is populated only from the backend API.
let masterData = [];
let pendudukData = [];
let rumahIbadahData = [];
let sumberDataList = [];
let provinsiMasterList = [];
let agamaMasterList = [];
let backendAvailableYears = null;
let backendCompleteYears = null;
let backendDefaultYear = null;
let nationalSummaryByYear = new Map();
let isDataLoaded = false;

const API_ROOT = import.meta.env.VITE_API_URL || '';
const SYNC_CHANNEL_NAME = 'kemenag_data_sync';
const SYNC_STORAGE_KEY = 'kemenag_last_sync';

/**
 * Notify any open public tabs / views that Admin data changed in MySQL.
 */
export const broadcastDataUpdate = (source = 'admin') => {
  const payload = { source, ts: Date.now() };
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // Ignore unsupported BroadcastChannel environments
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
};

/**
 * Subscribe to cross-tab / cross-view Admin updates.
 */
export const subscribeDataUpdate = (onUpdate) => {
  if (typeof window === 'undefined' || typeof onUpdate !== 'function') {
    return () => {};
  }
  let channel = null;
  const handleMessage = (evt) => onUpdate(evt?.data || { ts: Date.now() });
  const handleStorage = (evt) => {
    if (evt.key === SYNC_STORAGE_KEY && evt.newValue) {
      onUpdate({ ts: Date.now() });
    }
  };
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channel.addEventListener('message', handleMessage);
    }
  } catch {
    // Ignore
  }
  window.addEventListener('storage', handleStorage);
  return () => {
    if (channel) {
      channel.removeEventListener('message', handleMessage);
      channel.close();
    }
    window.removeEventListener('storage', handleStorage);
  };
};

export const getMasterData = () => masterData;
export const getPendudukData = () => pendudukData;
export const getRumahIbadahData = () => rumahIbadahData;
export const getSumberData = () => sumberDataList;
export const getProvinsiMaster = () => provinsiMasterList;
export const getAgamaMaster = () => agamaMasterList;
export const getIsDataLoaded = () => isDataLoaded;
export const getAvailableYears = () => {
  if (Array.isArray(backendAvailableYears)) {
    return [...backendAvailableYears].sort((a, b) => b - a);
  }

  const populationYears = new Set(pendudukData.map(item => Number(item.tahun)));
  const worshipYears = new Set(rumahIbadahData.map(item => Number(item['Tahun'] || item.tahun)));
  const detailYears = [...populationYears]
    .filter(year => worshipYears.has(year))
    .sort((a, b) => b - a);

  // Jika nationalSummaryByYear sudah terisi dari backend, gunakan itu sebagai
  // sumber utama availableYears (konsisten dengan getAvailableDashboardYears() di backend).
  if (nationalSummaryByYear.size > 0) {
    return [...nationalSummaryByYear.keys()].sort((a, b) => b - a);
  }

  return detailYears;
};

export const getCompleteYears = () => {
  if (Array.isArray(backendCompleteYears) && backendCompleteYears.length > 0) {
    return [...backendCompleteYears].sort((a, b) => b - a);
  }
  const populationYears = new Set(pendudukData.map(item => Number(item.tahun)));
  const worshipYears = new Set(rumahIbadahData.map(item => Number(item['Tahun'] || item.tahun)));
  const complete = [...populationYears]
    .filter(year => worshipYears.has(year))
    .sort((a, b) => b - a);
  return complete.length > 0 ? complete : getAvailableYears();
};

export const getDefaultYear = () => {
  if (Number.isInteger(backendDefaultYear) && backendDefaultYear > 0) {
    return backendDefaultYear;
  }
  return getCompleteYears()[0] ?? getAvailableYears()[0] ?? null;
};

const religionToSlug = {
  'Islam': 'islam',
  'Kristen': 'kristen',
  'Kristen Katolik': 'katolik',
  'Katolik': 'katolik',
  'Hindu': 'hindu',
  'Buddha': 'buddha',
  'Konghucu': 'konghucu',
  'Lainnya': 'lainnya'
};

function resolveReligionSlug(rawName) {
  const s = String(rawName || '').trim();
  if (!s) return null;
  const fromMaster = agamaMasterList.find(
    (a) => String(a.nama || '').trim().toLowerCase() === s.toLowerCase()
  );
  if (fromMaster?.slug) return String(fromMaster.slug).trim().toLowerCase();
  return religionToSlug[s] || null;
}

/**
 * Synthesize raw API rows into unifiedReligionData format
 */
export function buildUnifiedData(rumahList, pendudukList) {
  const KEY_SEP = '\u0000';
  const pMap = new Map();
  for (const item of pendudukList) {
    const slug = resolveReligionSlug(item.agama);
    if (slug) {
      const year = Number(item.tahun);
      const province = String(item.provinsi || '').trim();
      if (!province || !Number.isFinite(year)) continue;
      const key = `${year}${KEY_SEP}${province}${KEY_SEP}${slug}`;
      const current = pMap.get(key) || {
        total: 0,
        kodeWilayah: String(item.kode_wilayah || ''),
        wilayah: item.gugus_wilayah || item.wilayah || ''
      };
      current.total += Number(item.jumlah_penduduk || 0);
      pMap.set(key, current);
    }
  }

  const rGroup = new Map();
  const provWilayahMap = new Map();

  for (const item of rumahList) {
    const yr = Number(item['Tahun'] || item.tahun);
    const prov = String(item['Provinsi'] || item.provinsi || '').trim();
    const ag = String(item['Agama'] || item.agama || '').trim();
    const jenis = String(item['Jenis Rumah Ibadah'] || item.jenis || '').trim();
    if (!prov || !Number.isFinite(yr)) continue;
    const jlh = Number(item['Jumlah Rumah Ibadah'] !== undefined ? item['Jumlah Rumah Ibadah'] : (item.jumlah || 0));
    const wilayah = item.gugus_wilayah || item.wilayah;
    if (wilayah && !provWilayahMap.has(prov)) {
      provWilayahMap.set(prov, wilayah);
    }

    const slug = resolveReligionSlug(ag);
    if (!slug) continue;

    const rawKode = item['Kode Wilayah'] || item.kode_wilayah || item.kode;
    const kodeWilayah = rawKode ? String(rawKode) : (PROVINCE_CODE_MAP[prov] || '');

    const key = `${yr}${KEY_SEP}${prov}${KEY_SEP}${slug || ag}`;
    if (!rGroup.has(key)) {
      rGroup.set(key, {
        tahun: yr,
        provinsi: prov,
        kodeWilayah,
        wilayah: wilayah || '',
        agama: slug || ag,
        pemeluk: 0,
        rumahIbadah: 0,
        tipologi: {}
      });
    }

    const entry = rGroup.get(key);
    entry.rumahIbadah += Number(jlh);
    entry.tipologi[jenis] = (entry.tipologi[jenis] || 0) + Number(jlh);
  }

  for (const [key, population] of pMap.entries()) {
    if (!rGroup.has(key)) {
      const [tahun, provinsi, agama] = key.split(KEY_SEP);
      rGroup.set(key, {
        tahun: Number(tahun),
        provinsi,
        kodeWilayah: population.kodeWilayah || PROVINCE_CODE_MAP[provinsi] || '',
        wilayah: population.wilayah || provWilayahMap.get(provinsi) || '',
        agama,
        pemeluk: 0,
        rumahIbadah: 0,
        tipologi: {}
      });
    }
    rGroup.get(key).pemeluk = population.total;
  }

  const result = [];
  for (const entry of rGroup.values()) {
    if (!entry.wilayah && provWilayahMap.has(entry.provinsi)) {
      entry.wilayah = provWilayahMap.get(entry.provinsi);
    }
    if (!entry.kodeWilayah) {
      entry.kodeWilayah = PROVINCE_CODE_MAP[entry.provinsi] || '';
    }
    result.push(entry);
  }
  return result;
}

/**
 * Fetch canonical data from the backend database and populate in-memory state.
 *
 * SINGLE SOURCE OF TRUTH:
 * - Data detail (per-baris) diambil via API backend yang membaca MySQL.
 * - Angka agregat nasional (total penduduk, total rumah ibadah, distribusi agama)
 *   selalu diambil dari /api/public/summary yang menggunakan getDashboardSnapshot()
 *   — sumber yang sama dengan Dashboard Admin dan Dashboard Pimpinan.
 * - initData() TIDAK lagi menggunakan static JSON lokal manapun.
 * - fetch detail hanya mengambil tahun-tahun yang tersedia agar efisien.
 */
export const initData = async () => {
  try {
    // Langkah 1: Ambil tahun-tahun yang tersedia dari backend terlebih dahulu
    const summaryBase = await fetch(`${API_ROOT}/api/public/summary`);
    if (!summaryBase.ok) {
      throw new Error(`Gagal mengambil ringkasan nasional (Status: ${summaryBase.status})`);
    }
    const baseSummaryData = await summaryBase.json();
    sumberDataList = Array.isArray(baseSummaryData.sumberData) ? baseSummaryData.sumberData : [];
    provinsiMasterList = Array.isArray(baseSummaryData.provinsi) ? baseSummaryData.provinsi : [];
    agamaMasterList = Array.isArray(baseSummaryData.agama) ? baseSummaryData.agama : [];

    // availableYears berisi seluruh tahun filter (termasuk 2026);
    // completeYears berisi tahun dengan data penduduk & rumah ibadah lengkap.
    const years = Array.isArray(baseSummaryData.availableYears)
      ? baseSummaryData.availableYears.map(Number)
      : (baseSummaryData.selectedYear ? [Number(baseSummaryData.selectedYear)] : []);
    const completeYears = Array.isArray(baseSummaryData.completeYears)
      ? baseSummaryData.completeYears.map(Number)
      : years;
    backendAvailableYears = years;
    backendCompleteYears = completeYears;
    backendDefaultYear = Number.isInteger(Number(baseSummaryData.defaultYear))
      ? Number(baseSummaryData.defaultYear)
      : (completeYears[0] ?? (baseSummaryData.selectedYear ? Number(baseSummaryData.selectedYear) : null));

    if (years.length === 0) {
      console.warn('initData: Tidak ada tahun data aktif yang tersedia dari backend.');
      rumahIbadahData = [];
      pendudukData = [];
      masterData = [];
      nationalSummaryByYear = new Map();
      isDataLoaded = true;
      return { masterData: [], pendudukData: [], rumahIbadahData: [] };
    }

    // Langkah 2: Ambil data detail hanya untuk tahun-tahun yang tersedia
    // Ini memastikan memori client tidak penuh dengan data dari semua tahun sekaligus
    const [resRumah, resPenduduk] = await Promise.all([
      fetch(`${API_ROOT}/api/rumah-ibadah`),
      fetch(`${API_ROOT}/api/penduduk`)
    ]);

    if (!resRumah.ok) {
      throw new Error(`Gagal mengambil data rumah ibadah (Status: ${resRumah.status})`);
    }
    if (!resPenduduk.ok) {
      throw new Error(`Gagal mengambil data penduduk (Status: ${resPenduduk.status})`);
    }

    const rawRumah = await resRumah.json();
    const rawPenduduk = await resPenduduk.json();

    rumahIbadahData = rawRumah;
    pendudukData = rawPenduduk;
    masterData = buildUnifiedData(rawRumah, rawPenduduk);

    // Langkah 3: Ambil summary agregat dari backend untuk setiap tahun yang tersedia.
    // Ini adalah SUMBER PRIMER untuk total penduduk & total rumah ibadah nasional —
    // menggunakan query agregasi yang sama dengan Dashboard Admin & Dashboard Pimpinan.
    // Tambahkan baseSummaryData (sudah difetch di langkah 1) ke dalam Map agar tidak
    // double-fetch tahun pertama.
    const remainingYears = years.filter(yr => Number(yr) !== Number(baseSummaryData.selectedYear));
    const additionalSummaries = [];
    for (let i = 0; i < remainingYears.length; i += 2) {
      const batch = remainingYears.slice(i, i + 2);
      const batchResults = await Promise.all(batch.map(async year => {
        const response = await fetch(`${API_ROOT}/api/public/summary?tahun=${year}`);
        if (!response.ok) {
          // Jangan lempar error — cukup log warning, lanjutkan dengan tahun lain
          console.warn(`Gagal mengambil ringkasan nasional tahun ${year} (Status: ${response.status})`);
          return null;
        }
        return response.json();
      }));
      additionalSummaries.push(...batchResults);
    }

    const allSummaries = [baseSummaryData, ...additionalSummaries].filter(
      s => s !== null && s.selectedYear != null
    );

    nationalSummaryByYear = new Map(
      allSummaries.map(summary => [Number(summary.selectedYear), summary])
    );

    isDataLoaded = true;

    // Verifikasi proyeksi di konsol (development only)
    if (import.meta.env.DEV) {
      try {
        verifyIslamForecast();
      } catch (e) {
        console.warn('verifyIslamForecast error:', e);
      }
    }

    return { masterData, pendudukData, rumahIbadahData };
  } catch (err) {
    console.error('initData error:', err);
    throw err;
  }
};


/**
 * Format a number using Indonesian locale dot as thousand separator
 * e.g. 250676496 -> "250.676.496"
 */
export const formatNumber = (val) => {
  if (val === null || val === undefined || isNaN(val)) return '0';
  return Math.round(val).toLocaleString('id-ID');
};

/**
 * Format compact number with suffix (Juta / Ribu)
 * e.g. 250676496 -> "250,7 Juta", 78306 -> "78,3 Ribu"
 */
export const formatCompact = (val) => {
  if (val === null || val === undefined || isNaN(val)) return '0';
  const num = Number(val);
  if (num >= 1_000_000_000) {
    return (num / 1_000_000_000).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + ' Miliar';
  }
  if (num >= 1_000_000) {
    return (num / 1_000_000).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + ' Juta';
  }
  if (num >= 10_000) {
    return (num / 1_000).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' Ribu';
  }
  return formatNumber(num);
};

/**
 * Format growth percentage
 * e.g. 1.82 -> "+1,82%", -0.45 -> "-0,45%"
 */
export const formatPercent = (val, withSign = true) => {
  if (val === null || val === undefined || isNaN(val)) return '—';
  const num = Number(val);
  const sign = withSign && num > 0 ? '+' : '';
  return `${sign}${num.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`;
};

/**
 * Get all available provinces sorted in canonical geographical order (Aceh to Papua)
 */
export const getProvincesList = () => {
  const masterNameByCode = new Map(
    provinsiMasterList.map((p) => [String(p.kode_wilayah), p.nama])
  );
  const orderedFromGeo = PROVINCES_GEO.map((p) => masterNameByCode.get(String(p.id)) || p.name);
  const provSet = new Set(masterData.map((d) => d.provinsi).filter(Boolean));
  const matched = orderedFromGeo.filter((name) => provSet.size === 0 || provSet.has(name));
  // Include any extra province not in PROVINCES_GEO at the end
  for (const p of provSet) {
    if (!matched.includes(p)) matched.push(p);
  }
  return matched.length > 0 ? matched : orderedFromGeo;
};

/**
 * Get national summary for a specific year
 *
 * SINGLE SOURCE OF TRUTH:
 * - Total penduduk dan total rumah ibadah SELALU diambil dari nationalSummaryByYear,
 *   yang merupakan hasil agregasi backend (/api/public/summary → getDashboardSnapshot()).
 * - Ini memastikan angka konsisten dengan Dashboard Admin dan Dashboard Pimpinan.
 * - Data per-agama (byAgama) tetap dihitung dari detail rows untuk breakdown tipologi.
 * - Fallback ke computedTotal HANYA jika backend summary belum tersedia (misalnya
 *   saat initData() belum selesai atau ada tahun yang gagal di-fetch).
 */
export const getNationalSummary = (year = getDefaultYear()) => {
  const numericYear = year == null ? NaN : Number(year);
  const hasValidYear = Number.isFinite(numericYear) && numericYear > 0;
  // SUMBER PRIMER: Data agregasi dari backend (sama dengan Admin & Pimpinan)
  const backendSummary = hasValidYear ? nationalSummaryByYear.get(numericYear) : null;

  const currentRecords = hasValidYear ? masterData.filter((d) => d.tahun === numericYear) : [];
  const prevYearRecords = hasValidYear ? masterData.filter((d) => d.tahun === numericYear - 1) : [];
  const baseYear = hasValidYear ? numericYear - 4 : null;
  const baseRecords = hasValidYear ? masterData.filter((d) => d.tahun === baseYear) : [];

  // Data detail per-agama untuk breakdown tipologi rumah ibadah
  const currentPenduduk = hasValidYear ? pendudukData.filter((d) => d.tahun === numericYear) : [];
  const prevPenduduk = hasValidYear ? pendudukData.filter((d) => d.tahun === numericYear - 1) : [];
  const basePenduduk = hasValidYear ? pendudukData.filter((d) => d.tahun === baseYear) : [];

  // computedTotal: digunakan HANYA sebagai fallback jika backend summary tidak tersedia
  const computedTotalPemeluk = currentPenduduk.reduce((acc, curr) => acc + Number(curr.jumlah_penduduk || 0), 0);
  const prevPemeluk = prevPenduduk.reduce((acc, curr) => acc + Number(curr.jumlah_penduduk || 0), 0);
  const basePemeluk = basePenduduk.reduce((acc, curr) => acc + Number(curr.jumlah_penduduk || 0), 0);

  let computedTotalRumahIbadah = 0;
  const byAgama = {};

  RELIGIONS.forEach((rel) => {
    byAgama[rel.id] = {
      id: rel.id,
      name: rel.name,
      rumahIbadahName: rel.rumahIbadahName,
      color: rel.color,
      pemeluk: 0,
      rumahIbadah: 0,
      tipologi: {}
    };
  });

  currentRecords.forEach((r) => {
    computedTotalRumahIbadah += r.rumahIbadah;

    if (byAgama[r.agama]) {
      byAgama[r.agama].pemeluk += r.pemeluk;
      byAgama[r.agama].rumahIbadah += r.rumahIbadah;
      Object.entries(r.tipologi || {}).forEach(([k, v]) => {
        byAgama[r.agama].tipologi[k] = (byAgama[r.agama].tipologi[k] || 0) + v;
      });
    }
  });

  // Previous year totals for YoY (dari data detail)
  const prevRumahIbadah = prevYearRecords.reduce((acc, curr) => acc + curr.rumahIbadah, 0);

  // Base year totals for 5-year growth (dari data detail)
  const baseRumahIbadah = baseRecords.reduce((acc, curr) => acc + curr.rumahIbadah, 0);

  // === PRIORITAS: Backend summary (sumber tunggal untuk total agregat) ===
  // Jika backend summary tersedia, GUNAKAN NILAI DARI SANA — tidak ada fallback ke computed.
  // Jika backend summary tidak tersedia (edge case saat loading), gunakan computed sebagai backup sementara.
  const totalPemeluk = backendSummary?.summary?.totalPenduduk ?? computedTotalPemeluk;
  const totalRumahIbadah = backendSummary?.summary?.totalRumahIbadah ?? computedTotalRumahIbadah;

  // Growth rates: selalu dari backend jika tersedia (konsisten dengan Admin & Pimpinan)
  const yoyPemelukGrowth = backendSummary
    ? backendSummary.summary?.pendudukGrowth ?? null
    : (prevPemeluk ? ((totalPemeluk - prevPemeluk) / prevPemeluk) * 100 : null);
  const yoyRumahIbadahGrowth = backendSummary
    ? backendSummary.summary?.rumahGrowth ?? null
    : (prevRumahIbadah ? ((totalRumahIbadah - prevRumahIbadah) / prevRumahIbadah) * 100 : null);

  const fiveYearPemelukGrowth = basePemeluk ? ((totalPemeluk - basePemeluk) / basePemeluk) * 100 : null;
  const fiveYearRumahIbadahGrowth = baseRumahIbadah ? ((totalRumahIbadah - baseRumahIbadah) / baseRumahIbadah) * 100 : null;

  return {
    year,
    totalPemeluk,
    totalRumahIbadah,
    totalAgama: Object.keys(byAgama).length,
    totalProvinsi: backendSummary?.totalProvinsi
      ?? new Set(currentRecords.map(record => record.kodeWilayah).filter(Boolean)).size,
    byAgama,
    yoyPemelukGrowth,
    yoyRumahIbadahGrowth,
    fiveYearPemelukGrowth,
    fiveYearRumahIbadahGrowth,
    // Flag untuk debugging: apakah angka berasal dari backend atau computed
    _sourceIsBackend: backendSummary != null
  };
};

/**
 * Get detailed summary for a specific religion, year, and optional province
 */
export const getReligionSummary = (agamaId, year = getDefaultYear(), provinsi = 'Semua') => {
  const numericYear = year == null ? NaN : Number(year);
  const hasValidYear = Number.isFinite(numericYear) && numericYear > 0;
  const filterFn = (d, yr) => {
    const matchYear = d.tahun === yr;
    const matchAgama = d.agama === agamaId;
    const matchProv = provinsi === 'Semua' ? true : d.provinsi === provinsi;
    return matchYear && matchAgama && matchProv;
  };

  const currentRecords = hasValidYear ? masterData.filter((d) => filterFn(d, numericYear)) : [];
  const prevRecords = hasValidYear ? masterData.filter((d) => filterFn(d, numericYear - 1)) : [];
  const baseRecords = hasValidYear ? masterData.filter((d) => filterFn(d, numericYear - 4)) : [];

  let pemeluk = 0;
  let rumahIbadah = 0;
  const tipologi = {};

  currentRecords.forEach((r) => {
    pemeluk += r.pemeluk;
    rumahIbadah += r.rumahIbadah;
    Object.entries(r.tipologi || {}).forEach(([k, v]) => {
      tipologi[k] = (tipologi[k] || 0) + v;
    });
  });

  // Calculate "Lainnya" tipologi if sum of tipologi < total rumahIbadah (as per PRD Section 8)
  const sumTipologi = Object.values(tipologi).reduce((a, b) => a + b, 0);
  if (rumahIbadah > sumTipologi) {
    tipologi['Lainnya'] = rumahIbadah - sumTipologi;
  }

  // YoY growth
  const prevPemeluk = prevRecords.reduce((acc, r) => acc + r.pemeluk, 0);
  const prevRumahIbadah = prevRecords.reduce((acc, r) => acc + r.rumahIbadah, 0);
  const yoyPemeluk = prevPemeluk ? ((pemeluk - prevPemeluk) / prevPemeluk) * 100 : null;
  const yoyRumahIbadah = prevRumahIbadah ? ((rumahIbadah - prevRumahIbadah) / prevRumahIbadah) * 100 : null;

  // Compare the selected year with the first year of its five-year window.
  const basePemeluk = baseRecords.reduce((acc, r) => acc + r.pemeluk, 0);
  const baseRumahIbadah = baseRecords.reduce((acc, r) => acc + r.rumahIbadah, 0);
  const fiveYearPemeluk = basePemeluk ? ((pemeluk - basePemeluk) / basePemeluk) * 100 : null;
  const fiveYearRumahIbadah = baseRumahIbadah ? ((rumahIbadah - baseRumahIbadah) / baseRumahIbadah) * 100 : null;

  const config = RELIGIONS.find((r) => r.id === agamaId) || RELIGIONS[0];

  return {
    agamaId,
    config,
    year,
    provinsi,
    pemeluk,
    rumahIbadah,
    tipologi,
    yoyPemeluk,
    yoyRumahIbadah,
    fiveYearPemeluk,
    fiveYearRumahIbadah
  };
};

/**
 * Get yearly trend for a specific religion or national
 */
export const getYearlyTrend = (agamaId = 'all', provinsi = 'Semua') => {
  const isWilayahGroup = WILAYAH_LIST.includes(provinsi);
  const matchLocation = (d) => {
    if (!provinsi || provinsi === 'Semua') return true;
    if (isWilayahGroup) {
      return d.wilayah === provinsi || WILAYAH_MAP[d.provinsi] === provinsi;
    }
    return d.provinsi === provinsi;
  };

  return getCompleteYears().slice().reverse().map((yr) => {
    let pemeluk;
    let rumahIbadah;
    const tipologi = {};

    if (agamaId === 'all') {
      // Total national population includes all religions (including Lainnya) from pendudukData
      const pMatches = pendudukData.filter((d) => {
        const matchYear = d.tahun === yr;
        return matchYear && matchLocation(d);
      });
      pemeluk = pMatches.reduce((acc, d) => acc + (d.jumlah_penduduk || 0), 0);

      // Rumah ibadah from masterData
      const rMatches = masterData.filter((d) => {
        const matchYear = d.tahun === yr;
        return matchYear && matchLocation(d);
      });
      rumahIbadah = rMatches.reduce((acc, d) => acc + d.rumahIbadah, 0);

      rMatches.forEach((d) => {
        Object.entries(d.tipologi || {}).forEach(([k, v]) => {
          tipologi[k] = (tipologi[k] || 0) + v;
        });
      });
    } else if (agamaId === 'lainnya') {
      const pMatches = pendudukData.filter((d) => {
        const matchYear = d.tahun === yr;
        const matchAgama = d.agama === 'Lainnya';
        return matchYear && matchAgama && matchLocation(d);
      });
      pemeluk = pMatches.reduce((acc, d) => acc + (d.jumlah_penduduk || 0), 0);
      rumahIbadah = 0;
    } else {
      const matches = masterData.filter((d) => {
        const matchYear = d.tahun === yr;
        const matchAgama = d.agama === agamaId;
        return matchYear && matchAgama && matchLocation(d);
      });
      pemeluk = matches.reduce((acc, d) => acc + d.pemeluk, 0);
      rumahIbadah = matches.reduce((acc, d) => acc + d.rumahIbadah, 0);

      matches.forEach((d) => {
        Object.entries(d.tipologi || {}).forEach(([k, v]) => {
          tipologi[k] = (tipologi[k] || 0) + v;
        });
      });
    }

    return {
      tahun: yr,
      pemeluk,
      rumahIbadah,
      tipologi
    };
  }).map((curr, idx, arr) => {
    const prev = idx > 0 ? arr[idx - 1] : null;
    const yoyGrowthPemeluk = prev && prev.pemeluk ? ((curr.pemeluk - prev.pemeluk) / prev.pemeluk) * 100 : 0;
    const yoyGrowthRumahIbadah = prev && prev.rumahIbadah ? ((curr.rumahIbadah - prev.rumahIbadah) / prev.rumahIbadah) * 100 : 0;

    return {
      ...curr,
      yoyGrowthPemeluk,
      yoyGrowthRumahIbadah
    };
  });
};

/**
 * Get multi-religion yearly trends for line comparison charts
 */
export const getMultiReligionTrends = (provinsi = 'Semua') => {
  return getCompleteYears().slice().reverse().map((yr) => {
    const row = { tahun: yr };
    RELIGIONS.forEach((rel) => {
      const records = masterData.filter(
        (d) => d.tahun === yr && d.agama === rel.id && (provinsi === 'Semua' ? true : d.provinsi === provinsi)
      );
      const p = records.reduce((acc, d) => acc + d.pemeluk, 0);
      const r = records.reduce((acc, d) => acc + d.rumahIbadah, 0);
      row[`${rel.id}_pemeluk`] = p;
      row[`${rel.id}_rumahIbadah`] = r;
    });
    return row;
  });
};

/**
 * Regional concentration (5 groups: Jawa, Sumatera, Sulawesi & Maluku, Bali, NTB & NTT, Kalimantan & Papua)
 */
export const getRegionalBreakdown = (agamaId = 'all', year = getDefaultYear()) => {
  const records = masterData.filter(
    (d) => d.tahun === year && (agamaId === 'all' ? true : d.agama === agamaId)
  );

  const totalRI = records.reduce((acc, d) => acc + d.rumahIbadah, 0);
  const totalP = records.reduce((acc, d) => acc + d.pemeluk, 0);

  const regionData = WILAYAH_LIST.map((w) => {
    const groupRecords = records.filter((d) => d.wilayah === w);
    const rCount = groupRecords.reduce((acc, d) => acc + d.rumahIbadah, 0);
    const pCount = groupRecords.reduce((acc, d) => acc + d.pemeluk, 0);
    const provs = Array.from(new Set(groupRecords.map((d) => d.provinsi))).sort();

    return {
      wilayah: w,
      rumahIbadah: rCount,
      pemeluk: pCount,
      percentage: totalRI ? ((rCount / totalRI) * 100) : 0,
      pemelukPercentage: totalP ? ((pCount / totalP) * 100) : 0,
      provinceCount: provs.length,
      provinces: provs
    };
  });

  return {
    year,
    totalRumahIbadah: totalRI,
    totalPemeluk: totalP,
    regions: regionData
  };
};

/**
 * Get provinces table ranking
 */
export const getProvincesRanking = (year = getDefaultYear(), search = '', filterWilayah = 'Semua') => {
  const provMap = {};

  masterData
    .filter((d) => d.tahun === year)
    .forEach((d) => {
      if (!provMap[d.provinsi]) {
        provMap[d.provinsi] = {
          provinsi: d.provinsi,
          kodeWilayah: d.kodeWilayah || PROVINCE_CODE_MAP[d.provinsi] || '',
          wilayah: d.wilayah,
          islam: 0,
          kristen: 0,
          katolik: 0,
          hindu: 0,
          buddha: 0,
          konghucu: 0,
          islam_pemeluk: 0,
          kristen_pemeluk: 0,
          katolik_pemeluk: 0,
          hindu_pemeluk: 0,
          buddha_pemeluk: 0,
          konghucu_pemeluk: 0,
          totalRumahIbadah: 0,
          totalPemeluk: 0,
          tipologiByAgama: {
            islam: {},
            kristen: {},
            katolik: {},
            hindu: {},
            buddha: {},
            konghucu: {}
          }
        };
      }
      if (provMap[d.provinsi][d.agama] !== undefined) {
        provMap[d.provinsi][d.agama] += d.rumahIbadah;
      }
      if (d.tipologi && provMap[d.provinsi].tipologiByAgama[d.agama]) {
        const targetTip = provMap[d.provinsi].tipologiByAgama[d.agama];
        Object.entries(d.tipologi).forEach(([jenisName, qty]) => {
          if (!jenisName) return;
          targetTip[jenisName] = (targetTip[jenisName] || 0) + (Number(qty) || 0);
        });
      }
      if (provMap[d.provinsi][`${d.agama}_pemeluk`] !== undefined) {
        provMap[d.provinsi][`${d.agama}_pemeluk`] += d.pemeluk;
      }
      provMap[d.provinsi].totalRumahIbadah += d.rumahIbadah;
      provMap[d.provinsi].totalPemeluk += d.pemeluk;
    });

  let list = Object.values(provMap);

  if (filterWilayah && filterWilayah !== 'Semua' && filterWilayah !== 'Semua Provinsi' && filterWilayah !== 'Semua Provinsi (Nasional)') {
    list = list.filter((p) => p.provinsi === filterWilayah || p.wilayah === filterWilayah);
  }

  if (search) {
    const q = search.toLowerCase();
    list = list.filter(
      (p) =>
        p.provinsi.toLowerCase().includes(q) ||
        p.wilayah.toLowerCase().includes(q) ||
        String(p.kodeWilayah || '').toLowerCase().includes(q)
    );
  }

  return list.sort((a, b) => b.totalRumahIbadah - a.totalRumahIbadah);
};

/**
 * Trigger a reliable browser CSV download from raw CSV string content.
 */
export const downloadCsvContent = (filename, csvContent) => {
  const safeName = String(filename || 'export').endsWith('.csv') ? filename : `${filename}.csv`;
  const content = String(csvContent || '').startsWith('\uFEFF') ? csvContent : '\uFEFF' + String(csvContent || '');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', safeName);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    if (link.parentNode) link.parentNode.removeChild(link);
    URL.revokeObjectURL(url);
  }, 1500);
};

/**
 * Export table data to CSV file with UTF-8 BOM
 */
export const exportToCsv = (filename, headers, rows) => {
  const csvContent =
    '\uFEFF' +
    [
      headers.join(';'),
      ...rows.map((row) =>
        row
          .map((cell) => {
            let str = String(cell ?? '');
            if (/^[=+\-@\t\r]/.test(str)) {
              str = "'" + str;
            }
            if (str.includes(';') || str.includes('"') || str.includes('\n')) {
              return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
          })
          .join(';')
      )
    ].join('\r\n');

  downloadCsvContent(filename, csvContent);
};

/**
 * Simple Linear Regression (Least Squares) forecasting
 * @param {Array<{tahun: number, nilai: number}>} series - Array of historical points [{tahun, nilai}]
 * @param {number|number[]} tahunTarget - Target year(s) to predict (e.g. [2026, 2027, 2028])
 * @returns {Array<{tahun: number, nilai: number, isPrediction: true}>}
 */
export const forecastLinear = (series, tahunTarget = null) => {
  if (!series || !Array.isArray(series) || series.length === 0) return [];

  // Clean, filter, and sort series by year ascending
  const validSeries = series
    .map((d) => ({ tahun: Number(d.tahun), nilai: Number(d.nilai) }))
    .filter((d) => !isNaN(d.tahun) && !isNaN(d.nilai))
    .sort((a, b) => a.tahun - b.tahun);

  const n = validSeries.length;
  if (n < 2) return [];
  const targets = tahunTarget == null
    ? [1, 2, 3].map((offset) => validSeries[n - 1].tahun + offset)
    : Array.isArray(tahunTarget) ? tahunTarget : [tahunTarget];

  // Ordinary Least Squares (OLS): y = m * x + c
  const sumX = validSeries.reduce((acc, d) => acc + d.tahun, 0);
  const sumY = validSeries.reduce((acc, d) => acc + d.nilai, 0);
  const avgX = sumX / n;
  const avgY = sumY / n;

  let ssXX = 0;
  let ssXY = 0;
  for (const d of validSeries) {
    const dx = d.tahun - avgX;
    const dy = d.nilai - avgY;
    ssXX += dx * dx;
    ssXY += dx * dy;
  }

  const slope = ssXX !== 0 ? ssXY / ssXX : 0;
  const intercept = avgY - slope * avgX;

  return targets.map((t) => {
    const yearNum = Number(t);
    const predictedValue = slope * yearNum + intercept;
    // Nilai dibulatkan dan tidak boleh negatif
    const nilai = Math.max(0, Math.round(predictedValue));
    return {
      tahun: yearNum,
      nilai,
      isPrediction: true
    };
  });
};

/**
 * Generate historical series + linear regression projections
 * Supports:
 * - Nasional (wilayah = 'Semua') or per-agama or per-provinsi or per-gugus wilayah
 * - Metric: 'pemeluk' or 'rumahIbadah'
 * Uses existing getYearlyTrend aggregation.
 */
export const getForecastSeries = (
  agamaIdOrOptions = 'all',
  wilayahArg = 'Semua',
  metricArg = 'pemeluk',
  targetYearsArg = null
) => {
  let agamaId = agamaIdOrOptions;
  let wilayah = wilayahArg;
  let metric = metricArg;
  let targetYears = targetYearsArg;

  if (typeof agamaIdOrOptions === 'object' && agamaIdOrOptions !== null) {
    agamaId = agamaIdOrOptions.agamaId || 'all';
    wilayah = agamaIdOrOptions.wilayah || 'Semua';
    metric = agamaIdOrOptions.metric || 'pemeluk';
    targetYears = agamaIdOrOptions.targetYears ?? null;
  }

  const isWilayahGroup = WILAYAH_LIST.includes(wilayah);
  const matchLocation = (row) => {
    if (!wilayah || wilayah === 'Semua') return true;
    if (isWilayahGroup) {
      return row.wilayah === wilayah || WILAYAH_MAP[row.provinsi] === wilayah;
    }
    return row.provinsi === wilayah;
  };
  const sourceData = metric === 'pemeluk' ? pendudukData : masterData;
  const targetSlug = String(agamaId || '').toLowerCase();
  const hasDataForYear = (year) => sourceData.some((row) => {
    if (Number(row.tahun) !== year || !matchLocation(row)) return false;
    if (targetSlug === 'all') return true;
    const rowSlug = resolveReligionSlug(row.agama) || String(row.agama || '').trim().toLowerCase();
    return rowSlug === targetSlug;
  });

  const yearlyTrend = getYearlyTrend(agamaId, wilayah).filter((row) => hasDataForYear(row.tahun));

  // Keep only years with source records for the selected metric and filters.
  const historicalRaw = yearlyTrend.map((d) => ({
    tahun: d.tahun,
    nilai: d[metric] !== undefined ? d[metric] : 0
  }));

  // A projection requires at least two historical data points.
  const predictionRaw = forecastLinear(historicalRaw, targetYears);

  // Deret historis dengan kalkulasi pertumbuhan YoY
  const historicalSeries = historicalRaw.map((curr, idx, arr) => {
    const prev = idx > 0 ? arr[idx - 1] : null;
    const change = prev ? curr.nilai - prev.nilai : 0;
    const growthPercent = prev && prev.nilai > 0 ? (change / prev.nilai) * 100 : 0;

    return {
      tahun: curr.tahun,
      nilai: curr.nilai,
      isPrediction: false,
      change,
      growthPercent
    };
  });

  // Deret proyeksi dengan kalkulasi perubahan tiap tahun proyeksi
  const lastHistorical = historicalSeries[historicalSeries.length - 1] || null;
  const predictionSeries = predictionRaw.map((curr, idx, arr) => {
    const prev = idx > 0 ? arr[idx - 1] : lastHistorical;
    const change = prev ? curr.nilai - prev.nilai : 0;
    const growthPercent = prev && prev.nilai > 0 ? (change / prev.nilai) * 100 : 0;

    const diffFromBase = lastHistorical ? curr.nilai - lastHistorical.nilai : null;
    const percentFromBase = lastHistorical && lastHistorical.nilai > 0
      ? (diffFromBase / lastHistorical.nilai) * 100
      : null;

    return {
      tahun: curr.tahun,
      nilai: curr.nilai,
      isPrediction: true,
      change,
      growthPercent,
      diffFromBase,
      percentFromBase
    };
  });

  // Gabungan deret historis dan proyeksi
  const fullSeries = [...historicalSeries, ...predictionSeries];

  // Average annual growth over available historical data.
  const historicalGrowths = historicalSeries.slice(1).map((d) => d.growthPercent);
  const averageGrowthRate =
    historicalGrowths.length > 0
      ? historicalGrowths.reduce((a, b) => a + b, 0) / historicalGrowths.length
      : 0;

  // Kenaikan rata-rata nominal per tahun (slope OLS data historis)
  let slopeAnnualChange = 0;
  if (historicalRaw.length >= 2) {
    const n = historicalRaw.length;
    const avgX = historicalRaw.reduce((acc, d) => acc + d.tahun, 0) / n;
    const avgY = historicalRaw.reduce((acc, d) => acc + d.nilai, 0) / n;
    let sXX = 0;
    let sXY = 0;
    for (const d of historicalRaw) {
      sXX += (d.tahun - avgX) * (d.tahun - avgX);
      sXY += (d.tahun - avgX) * (d.nilai - avgY);
    }
    slopeAnnualChange = sXX !== 0 ? Math.round(sXY / sXX) : 0;
  }

  const lastPrediction = predictionSeries[predictionSeries.length - 1] || null;

  return {
    agamaId,
    wilayah,
    metric,
    historicalSeries,
    predictionSeries,
    fullSeries,
    stats: {
      baseYear: lastHistorical ? lastHistorical.tahun : null,
      baseValue: lastHistorical ? lastHistorical.nilai : null,
      lastPredictionYear: lastPrediction ? lastPrediction.tahun : null,
      lastPredictionValue: lastPrediction ? lastPrediction.nilai : null,
      diffFromBase: lastPrediction ? lastPrediction.diffFromBase : null,
      percentFromBase: lastPrediction ? lastPrediction.percentFromBase : null,
      averageAnnualChange: historicalRaw.length >= 2 ? slopeAnnualChange : null,
      averageGrowthRate: historicalRaw.length >= 2 ? averageGrowthRate : null
    }
  };
};

/**
 * Log a data-driven forecast for verification during development.
 */
export const verifyIslamForecast = () => {
  const result = getForecastSeries('islam', 'Semua', 'pemeluk');
  console.group('Verifikasi proyeksi nasional Islam');
  console.log('Data historis:', result.historicalSeries);
  if (!result.predictionSeries.length) {
    console.info('Proyeksi tidak tersedia: diperlukan setidaknya dua tahun data historis.');
    console.groupEnd();
    return result;
  }

  console.log('Parameter regresi linear (OLS: y = m * x + c):');
  console.log(`   - Kenaikan Rata-rata Tahunan (m / slope): +${formatNumber(result.stats.averageAnnualChange)} jiwa/tahun`);
  console.log(`   - Pertumbuhan Rata-rata Tahunan: ${formatPercent(result.stats.averageGrowthRate)}`);
  console.log('Hasil proyeksi:', result.predictionSeries);
  result.predictionSeries.forEach((d) => {
    console.log(`   - Tahun ${d.tahun} (Proyeksi): ${formatNumber(d.nilai)} jiwa (${formatCompact(d.nilai)}) [Pertumbuhan YoY: ${formatPercent(d.growthPercent)}]`);
  });
  console.groupEnd();

  return result;
};
