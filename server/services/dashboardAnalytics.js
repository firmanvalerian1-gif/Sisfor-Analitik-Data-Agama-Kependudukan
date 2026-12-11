export async function getDashboardYearMetadata(pool, { activeOnly = false } = {}) {
  const activeFilter = activeOnly
    ? `WHERE NOT EXISTS (
         SELECT 1 FROM master_periode mp
         WHERE mp.tahun = sumber_data.tahun
           AND LOWER(COALESCE(mp.status, 'aktif')) <> 'aktif'
       )`
    : '';
  const [[completeRows], [periode2026Rows]] = await Promise.all([
    pool.query(`
      SELECT tahun
      FROM (
        SELECT tahun, 'penduduk' AS sumber FROM penduduk
        UNION ALL
        SELECT tahun, 'rumah_ibadah' AS sumber FROM rumah_ibadah
      ) sumber_data
      ${activeFilter}
      GROUP BY tahun
      HAVING COUNT(DISTINCT sumber) = 2
      ORDER BY tahun DESC
    `),
    pool.query(
      'SELECT status FROM master_periode WHERE tahun = 2026 LIMIT 1'
    ).catch(() => [[]])
  ]);
  const completeYears = completeRows.map(({ tahun }) => Number(tahun));

  // Include 2026 in selectable year filters (even before 2026 data is populated)
  // so Admin, Pimpinan, and Publik can immediately inspect and verify 2026 inputs.
  const yearSet = new Set(completeYears);
  const periode2026 = periode2026Rows?.[0];
  const is2026Disabled = activeOnly && periode2026 && String(periode2026.status || 'aktif').toLowerCase() !== 'aktif';
  if (!is2026Disabled) {
    yearSet.add(2026);
  }

  const availableYears = [...yearSet].sort((a, b) => b - a);
  const defaultYear = completeYears[0] ?? availableYears[0] ?? null;
  return { availableYears, completeYears, defaultYear };
}

export async function getAvailableDashboardYears(pool, { activeOnly = false } = {}) {
  const { availableYears } = await getDashboardYearMetadata(pool, { activeOnly });
  return availableYears;
}

export async function getDashboardSnapshot(pool, { tahun, kodeWilayah, activeOnly = false } = {}) {
  const { availableYears, completeYears, defaultYear } = await getDashboardYearMetadata(pool, { activeOnly });
  const selectedYear = tahun === undefined || tahun === null || tahun === ''
    ? defaultYear
    : Number(tahun);

  if (!Number.isInteger(selectedYear) || (activeOnly && !availableYears.includes(selectedYear))) {
    return {
      selectedYear,
      defaultYear,
      availableYears,
      completeYears,
      hasData: false,
      summary: null,
      agamaDistribution: [],
      rumahDistribution: []
    };
  }

  const filter = kodeWilayah ? ' AND kode_wilayah = ?' : '';
  const params = kodeWilayah ? [selectedYear, String(kodeWilayah)] : [selectedYear];
  const previousParams = kodeWilayah ? [selectedYear - 1, String(kodeWilayah)] : [selectedYear - 1];

  const [
    [[pendudukTotal]],
    [[rumahTotal]],
    [[previousPenduduk]],
    [[previousRumah]],
    [agamaRows],
    [rumahRows]
  ] = await Promise.all([
    pool.query(
      `SELECT COUNT(*) AS rowCount, COALESCE(SUM(jumlah), 0) AS total
       FROM penduduk WHERE tahun = ?${filter}`,
      params
    ),
    pool.query(
      `SELECT COUNT(*) AS rowCount, COALESCE(SUM(jumlah), 0) AS total
       FROM rumah_ibadah WHERE tahun = ?${filter}`,
      params
    ),
    pool.query(
      `SELECT COALESCE(SUM(jumlah), 0) AS total
       FROM penduduk WHERE tahun = ?${filter}`,
      previousParams
    ),
    pool.query(
      `SELECT COALESCE(SUM(jumlah), 0) AS total
       FROM rumah_ibadah WHERE tahun = ?${filter}`,
      previousParams
    ),
    pool.query(
      `SELECT agama, SUM(jumlah) AS total
       FROM penduduk WHERE tahun = ?${filter}
       GROUP BY agama
       ORDER BY CASE WHEN agama = 'Lainnya' THEN 1 ELSE 0 END ASC, total DESC`,
      params
    ),
    pool.query(
      `SELECT agama, SUM(jumlah) AS total
       FROM rumah_ibadah WHERE tahun = ?${filter}
       GROUP BY agama
       ORDER BY CASE WHEN agama = 'Lainnya' THEN 1 ELSE 0 END ASC, total DESC`,
      params
    )
  ]);

  const totalPenduduk = Number(pendudukTotal.total);
  const totalRumahIbadah = Number(rumahTotal.total);
  const hasData = Number(pendudukTotal.rowCount) > 0 || Number(rumahTotal.rowCount) > 0;
  const previousPendudukTotal = Number(previousPenduduk.total);
  const previousRumahTotal = Number(previousRumah.total);
  const agamaDistribution = agamaRows.map(({ agama, total }) => ({
    agama: agama === 'Kristen Katolik' ? 'Katolik' : agama,
    total: Number(total),
    percentage: totalPenduduk > 0
      ? Number(((Number(total) / totalPenduduk) * 100).toFixed(1))
      : 0
  }));
  const rumahDistribution = rumahRows.map(({ agama, total }) => ({
    agama: agama === 'Kristen Katolik' ? 'Katolik' : agama,
    total: Number(total),
    percentage: totalRumahIbadah > 0
      ? Number(((Number(total) / totalRumahIbadah) * 100).toFixed(1))
      : 0
  }));

  return {
    selectedYear,
    defaultYear,
    availableYears,
    completeYears,
    hasData,
    summary: hasData ? {
      totalPenduduk,
      totalRumahIbadah,
      rasioKecukupan: totalPenduduk > 0 && totalRumahIbadah > 0
        ? Math.round(totalPenduduk / totalRumahIbadah)
        : null,
      pendudukGrowth: totalPenduduk > 0 && previousPendudukTotal > 0
        ? Number((((totalPenduduk - previousPendudukTotal) / previousPendudukTotal) * 100).toFixed(2))
        : null,
      rumahGrowth: totalRumahIbadah > 0 && previousRumahTotal > 0
        ? Number((((totalRumahIbadah - previousRumahTotal) / previousRumahTotal) * 100).toFixed(2))
        : null
    } : null,
    agamaDistribution: hasData ? agamaDistribution : [],
    rumahDistribution: hasData ? rumahDistribution : []
  };
}

const WILAYAH_ORDER = [
  'Jawa',
  'Sumatera',
  'Sulawesi & Maluku',
  'Bali, NTB & NTT',
  'Kalimantan & Papua'
];

export async function getRegionalComparison(pool, tahun, kodeWilayah) {
  if (!Number.isInteger(Number(tahun))) return [];

  const filter = kodeWilayah ? ' AND pr.kode_wilayah = ?' : '';
  const params = kodeWilayah ? [Number(tahun), Number(tahun), String(kodeWilayah)] : [Number(tahun), Number(tahun)];
  const [rows] = await pool.query(`
    SELECT
      pr.kode_wilayah,
      pr.nama AS provinsi,
      pr.gugus_wilayah,
      COALESCE(p.total, 0) AS total_penduduk,
      COALESCE(r.total, 0) AS total_rumah_ibadah
    FROM provinsi pr
    LEFT JOIN (
      SELECT kode_wilayah, SUM(jumlah) AS total
      FROM penduduk WHERE tahun = ? GROUP BY kode_wilayah
    ) p ON p.kode_wilayah = pr.kode_wilayah
    LEFT JOIN (
      SELECT kode_wilayah, SUM(jumlah) AS total
      FROM rumah_ibadah WHERE tahun = ? GROUP BY kode_wilayah
    ) r ON r.kode_wilayah = pr.kode_wilayah
    WHERE 1 = 1${filter}
  `, params);

  const grouped = new Map();
  for (const row of rows) {
    const wilayah = kodeWilayah ? row.provinsi : row.gugus_wilayah;
    if (!wilayah) continue;
    const current = grouped.get(wilayah) || { wilayah, penduduk: 0, rumah: 0 };
    current.penduduk += Number(row.total_penduduk);
    current.rumah += Number(row.total_rumah_ibadah);
    grouped.set(wilayah, current);
  }

  return [...grouped.values()]
    .map(({ wilayah, penduduk, rumah }) => ({
      wilayah,
      penduduk,
      rumahIbadah: rumah,
      pendudukJuta: Number((penduduk / 1_000_000).toFixed(2)),
      rumahRibu: Number((rumah / 1_000).toFixed(1)),
      rasio: rumah > 0 ? Math.round(penduduk / rumah) : null
    }))
    .sort((a, b) => {
      const idxA = WILAYAH_ORDER.indexOf(a.wilayah);
      const idxB = WILAYAH_ORDER.indexOf(b.wilayah);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.wilayah.localeCompare(b.wilayah, 'id');
    });
}

const AGAMA_DB_MAP = {
  all: null,
  'Semua Agama': null,
  islam: 'Islam',
  Islam: 'Islam',
  kristen: 'Kristen',
  Kristen: 'Kristen',
  katolik: 'Kristen Katolik',
  Katolik: 'Kristen Katolik',
  'Kristen Katolik': 'Kristen Katolik',
  hindu: 'Hindu',
  Hindu: 'Hindu',
  buddha: 'Buddha',
  Buddha: 'Buddha',
  konghucu: 'Konghucu',
  Konghucu: 'Konghucu'
};

export async function getIslamPredictionSeries(pool, provinsi, agama = 'all') {
  let kodeWilayah = null;
  if (provinsi && provinsi !== 'Semua Provinsi' && provinsi !== 'Nasional' && provinsi !== 'Semua') {
    const [provinceRows] = await pool.query(
      'SELECT kode_wilayah FROM provinsi WHERE kode_wilayah = ? OR nama = ? LIMIT 1',
      [String(provinsi), String(provinsi)]
    );
    if (provinceRows.length === 0) return [];
    kodeWilayah = String(provinceRows[0].kode_wilayah);
  }

  const dbAgama = AGAMA_DB_MAP[agama] !== undefined ? AGAMA_DB_MAP[agama] : null;
  let whereClause = ' WHERE 1=1';
  const params = [];

  if (dbAgama) {
    whereClause += ' AND agama = ?';
    params.push(dbAgama);
  }
  if (kodeWilayah) {
    whereClause += ' AND kode_wilayah = ?';
    params.push(kodeWilayah);
  }

  const [[populationRows], [worshipRows]] = await Promise.all([
    pool.query(
      `SELECT tahun, SUM(jumlah) AS total FROM penduduk
       ${whereClause} GROUP BY tahun ORDER BY tahun`,
      params
    ),
    pool.query(
      `SELECT tahun, SUM(jumlah) AS total FROM rumah_ibadah
       ${whereClause} GROUP BY tahun ORDER BY tahun`,
      params
    )
  ]);
  const worshipByYear = new Map(worshipRows.map(row => [Number(row.tahun), Number(row.total)]));
  const history = populationRows
    .filter(row => worshipByYear.has(Number(row.tahun)))
    .map(row => ({
      tahun: Number(row.tahun),
      penduduk: Number(row.total),
      rumah: worshipByYear.get(Number(row.tahun))
    }));

  if (history.length < 2) return [];

  // Ordinary Least Squares (OLS) identical to forecastLinear() in src/services/dataService.js
  const regress = (key) => {
    const n = history.length;
    const avgX = history.reduce((sum, pt) => sum + pt.tahun, 0) / n;
    const avgY = history.reduce((sum, pt) => sum + pt[key], 0) / n;
    let ssXX = 0;
    let ssXY = 0;
    for (const pt of history) {
      const dx = pt.tahun - avgX;
      const dy = pt[key] - avgY;
      ssXX += dx * dx;
      ssXY += dx * dy;
    }
    if (ssXX === 0) return null;
    const slope = ssXY / ssXX;
    const intercept = avgY - slope * avgX;
    return (year) => Math.max(0, Math.round(slope * year + intercept));
  };

  const predictPopulation = regress('penduduk');
  const predictWorship = regress('rumah');
  if (!predictPopulation || !predictWorship) return [];

  const lastYear = history[history.length - 1].tahun;
  return Array.from({ length: 5 }, (_, index) => {
    const year = lastYear + index + 1;
    const predPenduduk = predictPopulation(year);
    const predRumah = predictWorship(year);
    return {
      tahun: year,
      penduduk: predPenduduk,
      rumahIbadah: predRumah,
      pendudukMuslimJuta: Number((predPenduduk / 1_000_000).toFixed(2)),
      rumahIbadahMuslimRibu: Number((predRumah / 1_000).toFixed(2))
    };
  });
}

const CANONICAL_RELIGIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'];

function normalizeAgamaName(agama) {
  if (agama === 'Kristen Katolik') return 'Katolik';
  return agama;
}

export async function getPimpinanLaporanStatistik(pool, { tahun, kodeWilayah, mapTahun, mapKodeWilayah } = {}) {
  const snapshot = await getDashboardSnapshot(pool, { tahun, kodeWilayah });
  const { selectedYear, defaultYear, availableYears, completeYears, hasData } = snapshot;

  const effectiveMapYear = mapTahun && Number.isInteger(Number(mapTahun))
    ? Number(mapTahun)
    : selectedYear;

  if (selectedYear === null) {
    return {
      selectedYear,
      defaultYear,
      availableYears,
      completeYears,
      hasData: false,
      summary: null,
      agamaDistribution: [],
      rumahDistribution: [],
      worshipHouseStats: [],
      religionTrendSeries: [],
      mapProvinceDistribution: [],
      provinceTableData: []
    };
  }

  // 1. Worship House Statistics (5 main categories: Masjid, Gereja, Pura, Vihara, Klenteng)
  const totalRumahIbadah = snapshot.summary?.totalRumahIbadah || 0;
  const rumahByAgama = new Map();
  for (const r of snapshot.rumahDistribution) {
    rumahByAgama.set(r.agama, (rumahByAgama.get(r.agama) || 0) + Number(r.total));
  }

  const masjidTotal = rumahByAgama.get('Islam') || 0;
  const gerejaProtestanTotal = rumahByAgama.get('Kristen') || 0;
  const gerejaKatolikTotal = rumahByAgama.get('Katolik') || 0;
  const gerejaTotal = gerejaProtestanTotal + gerejaKatolikTotal;
  const puraTotal = rumahByAgama.get('Hindu') || 0;
  const viharaTotal = rumahByAgama.get('Buddha') || 0;
  const klentengTotal = rumahByAgama.get('Konghucu') || 0;

  const pct = (val) => (totalRumahIbadah > 0 ? Number(((val / totalRumahIbadah) * 100).toFixed(1)) : 0);

  const worshipHouseStats = [
    {
      jenis: 'Masjid',
      agama: 'Islam',
      total: masjidTotal,
      percentage: pct(masjidTotal),
      color: '#064E3B'
    },
    {
      jenis: 'Gereja',
      agama: 'Kristen & Katolik',
      total: gerejaTotal,
      protestanTotal: gerejaProtestanTotal,
      katolikTotal: gerejaKatolikTotal,
      percentage: pct(gerejaTotal),
      color: '#10B981'
    },
    {
      jenis: 'Pura',
      agama: 'Hindu',
      total: puraTotal,
      percentage: pct(puraTotal),
      color: '#84CC16'
    },
    {
      jenis: 'Vihara',
      agama: 'Buddha',
      total: viharaTotal,
      percentage: pct(viharaTotal),
      color: '#F59E0B'
    },
    {
      jenis: 'Klenteng',
      agama: 'Konghucu',
      total: klentengTotal,
      percentage: pct(klentengTotal),
      color: '#9333EA'
    }
  ];

  // Run independent analytical queries concurrently
  const trendFilter = kodeWilayah ? ' WHERE kode_wilayah = ?' : '';
  const trendParams = kodeWilayah ? [String(kodeWilayah)] : [];
  const histFilter = kodeWilayah ? ' WHERE kode_wilayah = ?' : '';
  const histParams = kodeWilayah ? [String(kodeWilayah)] : [];
  const needsSeparateTableQuery = effectiveMapYear !== selectedYear;

  const [
    [trendRows],
    [mapPendudukRows],
    [mapRumahRows],
    tblPendResult,
    tblRumResult,
    regionalComparison,
    [scatterRows],
    [histPendRows],
    [histRumahRows],
    rawForecast
  ] = await Promise.all([
    pool.query(
      `SELECT tahun, agama, SUM(jumlah) AS total
       FROM penduduk
       ${trendFilter}
       GROUP BY tahun, agama
       ORDER BY tahun ASC`,
      trendParams
    ),
    pool.query(
      `SELECT pr.kode_wilayah, pr.nama AS provinsi, pr.gugus_wilayah, p.agama, COALESCE(SUM(p.jumlah), 0) AS total
       FROM provinsi pr
       LEFT JOIN penduduk p ON pr.kode_wilayah = p.kode_wilayah AND p.tahun = ?
       GROUP BY pr.kode_wilayah, pr.nama, pr.gugus_wilayah, p.agama
       ORDER BY CASE WHEN pr.kode_wilayah = '91' THEN '93' ELSE pr.kode_wilayah END ASC`,
      [effectiveMapYear]
    ),
    pool.query(
      `SELECT kode_wilayah, agama, COALESCE(SUM(jumlah), 0) AS total
       FROM rumah_ibadah
       WHERE tahun = ?
       GROUP BY kode_wilayah, agama`,
      [effectiveMapYear]
    ),
    needsSeparateTableQuery
      ? pool.query(
          `SELECT pr.kode_wilayah, pr.nama AS provinsi, pr.gugus_wilayah, p.agama, COALESCE(SUM(p.jumlah), 0) AS total
           FROM provinsi pr
           LEFT JOIN penduduk p ON pr.kode_wilayah = p.kode_wilayah AND p.tahun = ?
           GROUP BY pr.kode_wilayah, pr.nama, pr.gugus_wilayah, p.agama
           ORDER BY pr.kode_wilayah ASC`,
          [selectedYear]
        )
      : Promise.resolve([null]),
    needsSeparateTableQuery
      ? pool.query(
          `SELECT kode_wilayah, agama, COALESCE(SUM(jumlah), 0) AS total
           FROM rumah_ibadah
           WHERE tahun = ?
           GROUP BY kode_wilayah, agama`,
          [selectedYear]
        )
      : Promise.resolve([null]),
    getRegionalComparison(pool, selectedYear, kodeWilayah),
    pool.query(`
      SELECT
        pr.kode_wilayah,
        pr.nama AS provinsi,
        p.tahun,
        SUM(p.jumlah) AS total_penduduk,
        COALESCE(r.total_rumah, 0) AS total_rumah_ibadah
      FROM penduduk p
      JOIN provinsi pr ON p.kode_wilayah = pr.kode_wilayah
      LEFT JOIN (
        SELECT kode_wilayah, tahun, SUM(jumlah) AS total_rumah
        FROM rumah_ibadah
        GROUP BY kode_wilayah, tahun
      ) r ON r.kode_wilayah = p.kode_wilayah AND r.tahun = p.tahun
      GROUP BY pr.kode_wilayah, pr.nama, p.tahun, r.total_rumah
      ORDER BY p.tahun ASC, pr.kode_wilayah ASC
    `),
    pool.query(
      `SELECT tahun, SUM(jumlah) AS total FROM penduduk${histFilter} GROUP BY tahun ORDER BY tahun ASC`,
      histParams
    ),
    pool.query(
      `SELECT tahun, SUM(jumlah) AS total FROM rumah_ibadah${histFilter} GROUP BY tahun ORDER BY tahun ASC`,
      histParams
    ),
    getIslamPredictionSeries(
      pool,
      kodeWilayah || 'Semua Provinsi',
      'Semua Agama'
    )
  ]);

  const [tblPendRows] = tblPendResult;
  const [tblRumRows] = tblRumResult;

  // 2. Historical Trend by Religion (2021 - 2025)
  const yearsSet = new Set((completeYears || []).map(Number));
  for (const row of trendRows) {
    const yr = Number(row.tahun);
    if (Number.isInteger(yr) && yr <= 2026) yearsSet.add(yr);
  }
  const yearsAsc = [...yearsSet].sort((a, b) => a - b);
  const trendMap = new Map();
  for (const yr of yearsAsc) {
    trendMap.set(yr, {
      tahun: yr,
      Islam: 0,
      Kristen: 0,
      Katolik: 0,
      Hindu: 0,
      Buddha: 0,
      Konghucu: 0,
      total: 0
    });
  }

  for (const row of trendRows) {
    const yr = Number(row.tahun);
    const ag = normalizeAgamaName(row.agama);
    const val = Number(row.total) || 0;
    if (!trendMap.has(yr)) continue;
    const entry = trendMap.get(yr);
    entry.total += val;
    if (CANONICAL_RELIGIONS.includes(ag)) {
      entry[ag] = (entry[ag] || 0) + val;
    }
  }

  const religionTrendSeries = [...trendMap.values()].map((entry) => ({
    ...entry,
    IslamJuta: Number((entry.Islam / 1_000_000).toFixed(2)),
    KristenJuta: Number((entry.Kristen / 1_000_000).toFixed(2)),
    KatolikJuta: Number((entry.Katolik / 1_000_000).toFixed(2)),
    HinduJuta: Number((entry.Hindu / 1_000_000).toFixed(2)),
    BuddhaJuta: Number((entry.Buddha / 1_000_000).toFixed(2)),
    KonghucuJuta: Number((entry.Konghucu / 1_000_000).toFixed(2)),
    totalJuta: Number((entry.total / 1_000_000).toFixed(2))
  }));

  // 3. Province Distribution for Map (uses effectiveMapYear)
  const buildProvinceStats = (pendRows, rumRows) => {
    const provMap = new Map();
    for (const r of pendRows) {
      if (!provMap.has(r.kode_wilayah)) {
        provMap.set(r.kode_wilayah, {
          kode_wilayah: r.kode_wilayah,
          provinsi: r.provinsi,
          gugus_wilayah: r.gugus_wilayah,
          totalPenduduk: 0,
          totalRumahIbadah: 0,
          agamaPenduduk: { Islam: 0, Kristen: 0, Katolik: 0, Hindu: 0, Buddha: 0, Konghucu: 0 },
          agamaRumah: { Islam: 0, Kristen: 0, Katolik: 0, Hindu: 0, Buddha: 0, Konghucu: 0 }
        });
      }
      const item = provMap.get(r.kode_wilayah);
      const val = Number(r.total) || 0;
      item.totalPenduduk += val;
      const ag = normalizeAgamaName(r.agama);
      if (ag && item.agamaPenduduk[ag] !== undefined) {
        item.agamaPenduduk[ag] += val;
      }
    }

    for (const r of rumRows) {
      const item = provMap.get(r.kode_wilayah);
      if (!item) continue;
      const val = Number(r.total) || 0;
      item.totalRumahIbadah += val;
      const ag = normalizeAgamaName(r.agama);
      if (ag && item.agamaRumah[ag] !== undefined) {
        item.agamaRumah[ag] += val;
      }
    }

    return [...provMap.values()].map((item, idx) => {
      const rasio = item.totalRumahIbadah > 0
        ? Math.round(item.totalPenduduk / item.totalRumahIbadah)
        : 0;
      const agamaPercentages = {};
      const detailAgama = CANONICAL_RELIGIONS.map((ag) => {
        const pCount = item.agamaPenduduk[ag] || 0;
        const rCount = item.agamaRumah[ag] || 0;
        const pPct = item.totalPenduduk > 0
          ? Number(((pCount / item.totalPenduduk) * 100).toFixed(1))
          : 0;
        agamaPercentages[ag] = pPct;
        return {
          agama: ag,
          penduduk: pCount,
          rumahIbadah: rCount,
          percentage: pPct,
          rasio: rCount > 0 ? Math.round(pCount / rCount) : 0
        };
      });

      const worshipByJenis = {
        Semua: item.totalRumahIbadah,
        Masjid: item.agamaRumah.Islam || 0,
        Gereja: (item.agamaRumah.Kristen || 0) + (item.agamaRumah.Katolik || 0),
        Pura: item.agamaRumah.Hindu || 0,
        Vihara: item.agamaRumah.Buddha || 0,
        Klenteng: item.agamaRumah.Konghucu || 0
      };

      return {
        no: idx + 1,
        kode_wilayah: item.kode_wilayah,
        provinsi: item.provinsi,
        gugus_wilayah: item.gugus_wilayah,
        totalPenduduk: item.totalPenduduk,
        totalRumahIbadah: item.totalRumahIbadah,
        rasio,
        rasioFormatted: rasio > 0 ? `1 : ${rasio.toLocaleString('id-ID')}` : '-',
        islamPercentage: agamaPercentages.Islam || 0,
        agamaPercentages,
        agamaPenduduk: item.agamaPenduduk,
        agamaRumah: item.agamaRumah,
        worshipByJenis,
        detailAgama
      };
    });
  };

  const mapProvinceDistribution = buildProvinceStats(mapPendudukRows, mapRumahRows);

  // 4. Province Summary Table (for selectedYear, filtered by kodeWilayah if selected)
  let provinceTableData = needsSeparateTableQuery && tblPendRows && tblRumRows
    ? buildProvinceStats(tblPendRows, tblRumRows)
    : mapProvinceDistribution;

  if (kodeWilayah) {
    provinceTableData = provinceTableData
      .filter((p) => String(p.kode_wilayah) === String(kodeWilayah))
      .map((p, i) => ({ ...p, no: i + 1 }));
  }

  const finalMapDistribution = mapKodeWilayah && mapKodeWilayah !== 'Semua Provinsi' && mapKodeWilayah !== 'Nasional'
    ? mapProvinceDistribution.filter((p) => String(p.kode_wilayah) === String(mapKodeWilayah) || p.provinsi === mapKodeWilayah)
    : mapProvinceDistribution;

  // 6. Multi-year Province Scatter Observations (Penduduk vs Rumah Ibadah)
  const scatterPoints = scatterRows.map((row) => ({
    kode_wilayah: row.kode_wilayah,
    provinsi: row.provinsi,
    tahun: Number(row.tahun),
    penduduk: Number(row.total_penduduk),
    pendudukJuta: Number((Number(row.total_penduduk) / 1_000_000).toFixed(2)),
    rumahIbadah: Number(row.total_rumah_ibadah),
    rumahRibu: Number((Number(row.total_rumah_ibadah) / 1_000).toFixed(2))
  }));

  // Koefisien korelasi Pearson (r) penduduk vs rumah ibadah (seluruh pasangan provinsi-tahun di database)
  let korelasi = null;
  if (scatterPoints.length >= 3) {
    const n = scatterPoints.length;
    const meanX = scatterPoints.reduce((s, p) => s + p.penduduk, 0) / n;
    const meanY = scatterPoints.reduce((s, p) => s + p.rumahIbadah, 0) / n;
    let sxy = 0;
    let sxx = 0;
    let syy = 0;
    for (const p of scatterPoints) {
      const dx = p.penduduk - meanX;
      const dy = p.rumahIbadah - meanY;
      sxy += dx * dy;
      sxx += dx * dx;
      syy += dy * dy;
    }
    korelasi = sxx > 0 && syy > 0 ? Number((sxy / Math.sqrt(sxx * syy)).toFixed(2)) : null;
  }

  // 7. Historical (2021-2025) + OLS Linear Regression Forecast (2026-2030)
  const histRumahMap = new Map(histRumahRows.map((r) => [Number(r.tahun), Number(r.total)]));

  const historicalSeries = histPendRows
    .filter((r) => histRumahMap.has(Number(r.tahun)))
    .map((r) => {
      const yr = Number(r.tahun);
      const pend = Number(r.total) || 0;
      const rum = histRumahMap.get(yr) || 0;
      return {
        tahun: yr,
        isForecast: false,
        penduduk: pend,
        rumahIbadah: rum,
        pendudukJuta: Number((pend / 1_000_000).toFixed(2)),
        rumahRibu: Number((rum / 1_000).toFixed(2)),
        rasio: rum > 0 ? Math.round(pend / rum) : null
      };
    });

  const lastActual = historicalSeries[historicalSeries.length - 1] || null;
  const forecastSeries = rawForecast.map((pt, idx) => {
    const prev = idx === 0 ? lastActual : rawForecast[idx - 1];
    const prevPend = prev ? Number(prev.penduduk) : 0;
    const prevRum = prev ? Number(prev.rumahIbadah) : 0;
    const pendudukGrowth = prevPend > 0
      ? Number((((pt.penduduk - prevPend) / prevPend) * 100).toFixed(2))
      : 0;
    const rumahGrowth = prevRum > 0
      ? Number((((pt.rumahIbadah - prevRum) / prevRum) * 100).toFixed(2))
      : 0;
    return {
      tahun: Number(pt.tahun),
      isForecast: true,
      penduduk: Number(pt.penduduk),
      rumahIbadah: Number(pt.rumahIbadah),
      pendudukJuta: Number(pt.pendudukMuslimJuta),
      rumahRibu: Number(pt.rumahIbadahMuslimRibu),
      rasio: pt.rumahIbadah > 0 ? Math.round(pt.penduduk / pt.rumahIbadah) : null,
      pendudukGrowth,
      rumahGrowth
    };
  });

  const combinedTrendSeries = [...historicalSeries, ...forecastSeries];

  return {
    selectedYear,
    defaultYear,
    effectiveMapYear,
    availableYears,
    completeYears,
    hasData,
    summary: snapshot.summary,
    agamaDistribution: snapshot.agamaDistribution,
    rumahDistribution: snapshot.rumahDistribution,
    worshipHouseStats,
    religionTrendSeries,
    regionalComparison,
    korelasi,
    scatterPoints,
    historicalSeries,
    forecastSeries,
    combinedTrendSeries,
    mapProvinceDistribution: finalMapDistribution,
    allMapProvinces: mapProvinceDistribution,
    provinceTableData
  };
}
