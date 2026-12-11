// server/routes/adminRoutes.js
import express from 'express';
import bcrypt from 'bcryptjs';
import pool from '../db.js';
import { requireAuth, requireAdmin, requireAdminOrPimpinan } from '../middleware/auth.js';
import { logActivity } from '../services/logService.js';
import { escapeLike, parsePositiveInt, parseOptionalYear, safeErrorMessage, validatePasswordStrength } from '../utils/httpHelpers.js';
import {
  getDashboardYearMetadata,
  getDashboardSnapshot,
  getIslamPredictionSeries,
  getRegionalComparison,
  getPimpinanLaporanStatistik
} from '../services/dashboardAnalytics.js';
import {
  getAdminKritikSaranStats,
  exportAdminKritikSaran,
  getAdminKritikSaranList,
  getAdminKritikSaranDetail,
  createAdminKritikSaran,
  updateAdminKritikSaran,
  updateAdminKritikSaranStatus,
  updateAdminKritikSaranTanggapan,
  deleteAdminKritikSaran
} from './kritikSaranRoutes.js';

const router = express.Router();

// Apply auth check to all /api/admin routes
router.use(requireAuth);

// ==========================================
// PIMPINAN EXECUTIVE DASHBOARD API
// Accessible by both admin and pimpinan
// Shared aggregation logic is also used by public and admin summaries.
// ==========================================
router.get('/pimpinan/summary', requireAdminOrPimpinan, async (req, res) => {
  try {
    const requestedYear = req.query.tahun === undefined ? undefined : Number(req.query.tahun);
    if (requestedYear !== undefined && !Number.isInteger(requestedYear)) {
      return res.status(400).json({ success: false, message: 'Parameter tahun tidak valid.' });
    }
    const selectedWilayah = req.query.wilayah || 'Nasional';
    const kodeWilayah = selectedWilayah === 'Nasional' ? null : String(selectedWilayah);
    const snapshot = await getDashboardSnapshot(pool, {
      tahun: requestedYear,
      kodeWilayah
    });
    const selectedYear = snapshot.selectedYear;
    const availableYears = snapshot.availableYears;
    const defaultYear = snapshot.defaultYear;

    const agamaDistribution = snapshot.agamaDistribution;

    const regionalComparison = !snapshot.hasData || selectedYear === null
      ? []
      : await getRegionalComparison(pool, selectedYear, kodeWilayah);

    // 5. Prediction Series (2026 - 2030)
    // Dynamic linear regression from historical 2021-2025 (supports all religions or per-religion)
    const predictionSeries = await getIslamPredictionSeries(pool, req.query.provinsi, req.query.agama);

    // 6. Recent Activity Logs for Pimpinan table
    const [recentLogs] = await pool.query(`
      SELECT 
        l.id, 
        l.user_id, 
        l.username, 
        COALESCE(u.nama_lengkap, l.username) as nama_pengguna,
        l.action, 
        l.deskripsi, 
        l.created_at
      FROM activity_logs l
      LEFT JOIN users u ON l.user_id = u.id
      ORDER BY l.created_at DESC
      LIMIT 10
    `);

    const formatPendudukCompact = (num) => {
      if (num >= 1_000_000) {
        return `${(num / 1_000_000).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} Juta Jiwa`;
      }
      return `${num.toLocaleString('id-ID')} Jiwa`;
    };

    res.json({
      success: true,
      data: {
        selectedYear,
        defaultYear,
        selectedWilayah,
        availableYears,
        completeYears: snapshot.completeYears,
        hasData: snapshot.hasData,
        summary: snapshot.summary ? {
          ...snapshot.summary,
          totalPendudukFormatted: formatPendudukCompact(snapshot.summary.totalPenduduk),
          totalRumahIbadahFormatted: `${snapshot.summary.totalRumahIbadah.toLocaleString('id-ID')} Unit`,
          pendudukGrowthFormatted: snapshot.summary.pendudukGrowth === null
            ? null
            : `${snapshot.summary.pendudukGrowth > 0 ? '+' : ''}${snapshot.summary.pendudukGrowth.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`,
          rumahGrowthFormatted: snapshot.summary.rumahGrowth === null
            ? null
            : `${snapshot.summary.rumahGrowth > 0 ? '+' : ''}${snapshot.summary.rumahGrowth.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`,
          rasioKecukupanFormatted: snapshot.summary.rasioKecukupan === null
            ? null
            : `1 : ${snapshot.summary.rasioKecukupan.toLocaleString('id-ID')}`,
          statusKecukupan: snapshot.summary.rasioKecukupan === null ? 'Tidak ada data' : 'Dalam Batas Normal'
        } : null,
        agamaDistribution,
        regionalComparison,
        predictionSeries,
        recentLogs
      }
    });
  } catch (err) {
    console.error('Error fetching pimpinan summary:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat data analitik pimpinan.' });
  }
});

// ==========================================
// PIMPINAN LAPORAN STATISTIK API
// Accessible by both admin and pimpinan
// Synchronized with Web Publik & Admin database snapshot
// ==========================================
router.get('/pimpinan/laporan-statistik', requireAdminOrPimpinan, async (req, res) => {
  try {
    const requestedYear = req.query.tahun === undefined || req.query.tahun === ''
      ? undefined
      : Number(req.query.tahun);
    if (requestedYear !== undefined && !Number.isInteger(requestedYear)) {
      return res.status(400).json({ success: false, message: 'Parameter tahun tidak valid.' });
    }

    const selectedWilayah = req.query.wilayah || 'Nasional';
    const kodeWilayah = (selectedWilayah === 'Nasional' || selectedWilayah === 'Seluruh Indonesia' || selectedWilayah === 'Semua Provinsi')
      ? null
      : String(selectedWilayah);

    const mapTahun = req.query.mapTahun === undefined || req.query.mapTahun === ''
      ? undefined
      : Number(req.query.mapTahun);
    const mapKodeWilayah = req.query.mapProvinsi || 'Semua Provinsi';

    const report = await getPimpinanLaporanStatistik(pool, {
      tahun: requestedYear,
      kodeWilayah,
      mapTahun,
      mapKodeWilayah
    });

    const formatPendudukCompact = (num) => {
      if (num >= 1_000_000) {
        return `${(num / 1_000_000).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} Juta Jiwa`;
      }
      return `${Number(num || 0).toLocaleString('id-ID')} Jiwa`;
    };

    res.json({
      success: true,
      data: {
        ...report,
        selectedWilayah,
        summary: report.summary ? {
          ...report.summary,
          totalPendudukFormatted: formatPendudukCompact(report.summary.totalPenduduk),
          totalRumahIbadahFormatted: `${report.summary.totalRumahIbadah.toLocaleString('id-ID')} Unit`,
          pendudukGrowthFormatted: report.summary.pendudukGrowth === null
            ? null
            : `${report.summary.pendudukGrowth.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}% dari tahun lalu`,
          rumahGrowthFormatted: report.summary.rumahGrowth === null
            ? null
            : `${report.summary.rumahGrowth.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}% dari tahun lalu`,
          rasioKecukupanFormatted: report.summary.rasioKecukupan === null
            ? null
            : `1 : ${report.summary.rasioKecukupan.toLocaleString('id-ID')}`,
          statusKecukupan: report.summary.rasioKecukupan === null ? 'Tidak ada data' : 'Dalam Batas Normal'
        } : null
      }
    });
  } catch (err) {
    console.error('Error fetching pimpinan laporan statistik:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat laporan statistik pimpinan.' });
  }
});

// ==========================================
// 6. LOG AKTIVITAS (Accessible by Admin & Pimpinan)
// ==========================================
router.get('/logs', requireAdminOrPimpinan, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const { action, entity, pengguna, search, startDate, endDate, tahun, wilayah } = req.query;

    let scopeWhere = ' WHERE 1=1';
    const scopeParams = [];

    if (tahun && tahun !== 'ALL' && tahun !== 'Semua Tahun') {
      const yr = Number(tahun);
      if (!Number.isInteger(yr)) {
        return res.status(400).json({ success: false, message: 'Parameter tahun tidak valid.' });
      }
      scopeWhere += ' AND YEAR(l.created_at) = ?';
      scopeParams.push(yr);
    }

    if (wilayah && wilayah !== 'Nasional' && wilayah !== 'Semua' && wilayah !== 'Seluruh Indonesia') {
      const code = String(wilayah).trim();
      const [[provRow]] = await pool.query('SELECT nama FROM provinsi WHERE kode_wilayah = ? LIMIT 1', [code]);
      const provName = provRow?.nama ? String(provRow.nama).trim() : null;
      const jsonCodePat = `%"kode_wilayah":"${code}"%`;
      const descKodeComma = `%Kode ${code},%`;
      const descKodeParen = `%Kode ${code})%`;
      const descParenCode = `%(${code})%`;
      if (provName) {
        scopeWhere += ` AND (
          (l.entity = 'provinsi' AND l.entity_id = ?)
          OR l.nilai_sebelum LIKE ?
          OR l.nilai_sesudah LIKE ?
          OR l.deskripsi LIKE ?
          OR l.deskripsi LIKE ?
          OR l.deskripsi LIKE ?
          OR l.deskripsi LIKE ?
        )`;
        scopeParams.push(code, jsonCodePat, jsonCodePat, descKodeComma, descKodeParen, descParenCode, `%${provName}%`);
      } else {
        scopeWhere += ` AND (
          (l.entity = 'provinsi' AND l.entity_id = ?)
          OR l.nilai_sebelum LIKE ?
          OR l.nilai_sesudah LIKE ?
          OR l.deskripsi LIKE ?
          OR l.deskripsi LIKE ?
          OR l.deskripsi LIKE ?
        )`;
        scopeParams.push(code, jsonCodePat, jsonCodePat, descKodeComma, descKodeParen, descParenCode);
      }
    }

    let whereClause = scopeWhere;
    const params = [...scopeParams];

    if (action && action !== 'Semua Jenis') {
      if (action === 'AUTENTIKASI') {
        whereClause += " AND l.action IN ('LOGIN', 'LOGOUT')";
      } else if (action === 'CHANGE_PASSWORD') {
        whereClause += " AND l.action IN ('CHANGE_PASSWORD', 'RESET_PASSWORD', 'UPDATE_RECOVERY_PIN')";
      } else if (action === 'KEAMANAN') {
        whereClause += " AND l.action IN ('LOGIN_FAILED', 'ACCOUNT_LOCKED', 'LOGIN_LOCKED', 'RESET_PASSWORD_FAILED', 'RECOVERY_LOCKED')";
      } else if (action === 'PERBARUI_DATA') {
        whereClause += " AND l.action IN ('UPDATE', 'UPDATE_STATUS')";
      } else if (action === 'KELOLA_DATA') {
        whereClause += " AND l.action IN ('CREATE', 'UPDATE', 'DELETE', 'IMPORT_CSV', 'UPDATE_STATUS')";
      } else {
        whereClause += ' AND l.action = ?';
        params.push(String(action));
      }
    }
    if (entity) {
      whereClause += ' AND l.entity = ?';
      params.push(String(entity));
    }
    if (pengguna && pengguna !== 'Semua Pengguna') {
      const normalizedUserFilter = String(pengguna).trim().toLowerCase();
      if (normalizedUserFilter === 'admin' || normalizedUserFilter === 'pimpinan') {
        whereClause += ' AND (LOWER(u.role) = ? OR (l.user_id IS NULL AND LOWER(l.username) = ?))';
        params.push(normalizedUserFilter, normalizedUserFilter);
      } else {
        whereClause += ' AND (COALESCE(u.nama_lengkap, l.username) = ? OR l.username = ?)';
        params.push(String(pengguna), String(pengguna));
      }
    }
    if (search) {
      whereClause += ' AND (l.username LIKE ? OR u.nama_lengkap LIKE ? OR l.deskripsi LIKE ? OR l.ip_address LIKE ? OR l.entity LIKE ? OR l.action LIKE ?)';
      const s = `%${escapeLike(search.trim())}%`;
      params.push(s, s, s, s, s, s);
    }
    if (startDate) {
      whereClause += ' AND l.created_at >= ?';
      params.push(`${startDate} 00:00:00`);
    }
    if (endDate) {
      whereClause += ' AND l.created_at <= ?';
      params.push(`${endDate} 23:59:59`);
    }

    const countQuery = `
      SELECT COUNT(*) AS total
      FROM activity_logs l
      LEFT JOIN users u ON l.user_id = u.id
      ${whereClause}
    `;
    const [[{ total }]] = await pool.query(countQuery, params);

    // Aggregate KPI statistics directly from activity_logs in MySQL (respecting Tahun & Wilayah)
    const [[logStats]] = await pool.query(`
      SELECT
        COUNT(*) AS totalAktivitas,
        COUNT(CASE WHEN l.action IN ('LOGIN', 'LOGOUT', 'CHANGE_PASSWORD', 'VIEW', 'EXPORT') THEN 1 END) AS aktivitasPengguna,
        COUNT(CASE WHEN l.action NOT IN ('LOGIN', 'LOGOUT', 'CHANGE_PASSWORD', 'VIEW', 'EXPORT') THEN 1 END) AS aktivitasSistem,
        COUNT(CASE WHEN DATE(l.created_at) = (SELECT MAX(DATE(created_at)) FROM activity_logs) THEN 1 END) AS aktivitasHariIni,
        MIN(l.created_at) AS minDate,
        MAX(l.created_at) AS maxDate
      FROM activity_logs l
      ${scopeWhere}
    `, scopeParams);

    const [yearRows] = await pool.query(`
      SELECT DISTINCT YEAR(created_at) AS yr
      FROM activity_logs
      WHERE created_at IS NOT NULL
      ORDER BY yr DESC
    `);

    const dataQuery = `
      SELECT
        l.id,
        l.user_id,
        l.username,
        COALESCE(u.nama_lengkap, l.username) AS nama_pengguna,
        l.action,
        l.entity,
        l.entity_id,
        l.deskripsi,
        l.nilai_sebelum,
        l.nilai_sesudah,
        l.ip_address,
        l.created_at
      FROM activity_logs l
      LEFT JOIN users u ON l.user_id = u.id
      ${whereClause}
      ORDER BY l.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const [rows] = await pool.query(dataQuery, [...params, limit, offset]);

    res.json({
      success: true,
      data: rows,
      total: Number(total),
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(Number(total) / limit)),
      stats: {
        totalAktivitas: Number(logStats?.totalAktivitas || 0),
        aktivitasPengguna: Number(logStats?.aktivitasPengguna || 0),
        aktivitasSistem: Number(logStats?.aktivitasSistem || 0),
        aktivitasHariIni: Number(logStats?.aktivitasHariIni || 0),
        minDate: logStats?.minDate || null,
        maxDate: logStats?.maxDate || null
      },
      distinctYears: yearRows.map((r) => Number(r.yr)).filter(Boolean),
      distinctUsers: ['Admin', 'Pimpinan']
    });
  } catch (err) {
    console.error('Error fetching activity logs:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat log aktivitas.' });
  }
});

// Require Admin role for modification / CRUD endpoints
router.use(requireAdmin);

// ==========================================
// 1. DASHBOARD STATS
// ==========================================
router.get('/dashboard-stats', async (req, res) => {
  try {
    const requestedYear = req.query.tahun === undefined || req.query.tahun === '' ? undefined : Number(req.query.tahun);
    if (requestedYear !== undefined && !Number.isInteger(requestedYear)) {
      return res.status(400).json({ success: false, message: 'Parameter tahun tidak valid.' });
    }
    const rawWilayah = req.query.wilayah || 'Nasional';
    const kodeWilayah = (rawWilayah === 'Nasional' || rawWilayah === 'Seluruh Indonesia' || rawWilayah === 'Semua')
      ? null
      : String(rawWilayah);

    // getDashboardSnapshot adalah SUMBER TUNGGAL untuk semua agregasi statistik.
    // Endpoint ini menggunakan fungsi yang sama dengan /api/admin/pimpinan/summary
    // dan /api/public/summary agar seluruh dashboard menampilkan angka yang konsisten.
    const snapshot = await getDashboardSnapshot(pool, { tahun: requestedYear, kodeWilayah });
    const { selectedYear, availableYears } = snapshot;

    // Statistik tambahan untuk panel admin (kapasitas & kelengkapan rekaman database)
    const rowFilter = kodeWilayah ? ' WHERE kode_wilayah = ?' : '';
    const rowParams = kodeWilayah ? [kodeWilayah] : [];
    const [[{ allTimePenduduk }]] = await pool.query(`SELECT COALESCE(SUM(jumlah), 0) AS allTimePenduduk FROM penduduk${rowFilter}`, rowParams);
    const [[{ allTimeRumah }]] = await pool.query(`SELECT COALESCE(SUM(jumlah), 0) AS allTimeRumah FROM rumah_ibadah${rowFilter}`, rowParams);
    const [[{ totalProvinsi }]] = await pool.query('SELECT COUNT(*) AS totalProvinsi FROM provinsi');
    const [[{ totalJenisMaster }]] = await pool.query('SELECT COUNT(*) AS totalJenisMaster FROM master_jenis_rumah_ibadah');
    const [[{ countRumahRows }]] = await pool.query(`SELECT COUNT(*) AS countRumahRows FROM rumah_ibadah${rowFilter}`, rowParams);
    const [[{ countPendudukRows }]] = await pool.query(`SELECT COUNT(*) AS countPendudukRows FROM penduduk${rowFilter}`, rowParams);

    let rumahByJenis = [];
    if (snapshot.hasData && selectedYear !== null) {
      const jenisWhere = ['tahun = ?'];
      const jenisParams = [selectedYear];
      if (kodeWilayah) {
        jenisWhere.push('kode_wilayah = ?');
        jenisParams.push(kodeWilayah);
      }
      const [jenisRows] = await pool.query(
        `SELECT jenis, agama, COALESCE(SUM(jumlah), 0) AS total
         FROM rumah_ibadah
         WHERE ${jenisWhere.join(' AND ')}
         GROUP BY jenis, agama
         ORDER BY total DESC`,
        jenisParams
      );
      rumahByJenis = jenisRows.map((r) => ({
        jenis: r.jenis,
        agama: r.agama === 'Kristen Katolik' ? 'Katolik' : r.agama,
        total: Number(r.total)
      }));
    }

    const regionalComparison = !snapshot.hasData || selectedYear === null
      ? []
      : await getRegionalComparison(pool, selectedYear, kodeWilayah);

    // Recent activity logs (last 10)
    const [recentLogs] = await pool.query(
      'SELECT id, username, action, entity, deskripsi, created_at FROM activity_logs ORDER BY created_at DESC LIMIT 10'
    );

    res.json({
      success: true,
      stats: {
        selectedYear,
        selectedWilayah: rawWilayah,
        hasData: snapshot.hasData,
        // Angka statistik utama: diambil dari getDashboardSnapshot() — sumber tunggal
        totalPenduduk: snapshot.summary?.totalPenduduk ?? null,
        totalRumahIbadah: snapshot.summary?.totalRumahIbadah ?? null,
        rasioKecukupan: snapshot.summary?.rasioKecukupan ?? null,
        pendudukGrowth: snapshot.summary?.pendudukGrowth ?? null,
        rumahGrowth: snapshot.summary?.rumahGrowth ?? null,
        // Statistik kapasitas database (semua tahun, bukan per tahun tertentu)
        allTimeTotalPenduduk: Number(allTimePenduduk),
        allTimeTotalRumah: Number(allTimeRumah),
        totalProvinsi: Number(totalProvinsi),
        totalJenisMaster: Number(totalJenisMaster),
        countRumahRows: Number(countRumahRows),
        countPendudukRows: Number(countPendudukRows),
        latestYear: snapshot.defaultYear ?? availableYears[0] ?? null
      },
      availableYears,
      completeYears: snapshot.completeYears,
      recentLogs,
      agamaDistribution: snapshot.agamaDistribution,
      rumahDistribution: snapshot.rumahDistribution,
      rumahByJenis,
      regionalComparison
    });
  } catch (err) {
    console.error('Error fetching admin dashboard stats:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat statistik dashboard.' });
  }
});

// ==========================================
// 2. DATA PENDUDUK (CRUD)
// ==========================================

// GET /api/admin/penduduk
router.get('/penduduk', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 15));
    const offset = (page - 1) * limit;

    const { search, tahun, kode_wilayah, agama, sortBy = 'p.tahun', sortOrder = 'DESC' } = req.query;

    let whereClause = ' WHERE 1=1';
    const params = [];

    if (search) {
      whereClause += ' AND (pr.nama LIKE ? OR pr.gugus_wilayah LIKE ? OR p.kode_wilayah LIKE ? OR p.agama LIKE ? OR CAST(p.tahun AS CHAR) LIKE ?)';
      const s = `%${escapeLike(search.trim())}%`;
      params.push(s, s, s, s, s);
    }
    const parsedTahun = parseOptionalYear(tahun);
    if (!parsedTahun.valid) {
      return res.status(400).json({ success: false, message: 'Parameter tahun tidak valid.' });
    }
    if (parsedTahun.year !== undefined) {
      whereClause += ' AND p.tahun = ?';
      params.push(parsedTahun.year);
    }
    if (kode_wilayah) {
      whereClause += ' AND p.kode_wilayah = ?';
      params.push(String(kode_wilayah));
    }
    if (agama) {
      whereClause += ' AND p.agama = ?';
      params.push(String(agama));
    }

    // Safe sorting
    const allowedSortFields = {
      'id': 'p.id',
      'tahun': 'p.tahun',
      'kode_wilayah': 'p.kode_wilayah',
      'provinsi': 'pr.nama',
      'agama': 'p.agama',
      'jumlah': 'p.jumlah'
    };
    const sortField = Object.hasOwn(allowedSortFields, sortBy) ? allowedSortFields[sortBy] : 'p.tahun';
    const order = sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    // Count total
    const countQuery = `
      SELECT COUNT(*) AS total 
      FROM penduduk p
      LEFT JOIN provinsi pr ON p.kode_wilayah = pr.kode_wilayah
      ${whereClause}
    `;
    const [[{ total }]] = await pool.query(countQuery, params);

    // Fetch paginated data
    const dataQuery = `
      SELECT 
        p.id,
        p.tahun,
        p.kode_wilayah,
        COALESCE(pr.nama, 'Tidak Diketahui') AS provinsi,
        pr.gugus_wilayah,
        p.agama,
        p.jumlah
      FROM penduduk p
      LEFT JOIN provinsi pr ON p.kode_wilayah = pr.kode_wilayah
      ${whereClause}
      ORDER BY ${sortField} ${order}, p.kode_wilayah ASC, p.agama ASC
      LIMIT ? OFFSET ?
    `;
    const [rows] = await pool.query(dataQuery, [...params, limit, offset]);

    res.json({
      success: true,
      data: rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    console.error('Error fetching penduduk in admin:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat data penduduk.' });
  }
});

// POST /api/admin/penduduk (Create or accumulate/replace when duplicateMode is set)
router.post('/penduduk', async (req, res) => {
  try {
    const { tahun, kode_wilayah, agama, jumlah, duplicateMode = 'reject' } = req.body;

    if (!tahun || !kode_wilayah || !agama || jumlah === undefined || jumlah === null) {
      return res.status(400).json({
        success: false,
        message: 'Tahun, kode wilayah, agama, dan jumlah penduduk wajib diisi.'
      });
    }

    const yr = Number(tahun);
    const kode = String(kode_wilayah).trim();
    const ag = String(agama).trim();
    const jml = parseInt(jumlah, 10);
    const mode = ['add', 'replace', 'reject'].includes(duplicateMode) ? duplicateMode : 'reject';

    if (!Number.isInteger(yr) || yr < 1990 || yr > 2050) {
      return res.status(400).json({
        success: false,
        message: 'Tahun harus berupa angka bulat antara 1990 sampai 2050.'
      });
    }

    if (isNaN(jml) || jml < 0) {
      return res.status(400).json({
        success: false,
        message: 'Jumlah penduduk harus berupa angka bulat positif atau nol.'
      });
    }

    // Check duplicate
    const [existing] = await pool.query(
      'SELECT * FROM penduduk WHERE tahun = ? AND kode_wilayah = ? AND agama = ?',
      [yr, kode, ag]
    );

    if (existing.length > 0) {
      const oldData = existing[0];
      if (mode === 'reject') {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_ENTRY',
          message: `Data ganda ditolak: Data penduduk untuk Tahun ${yr}, Provinsi (${kode}), Agama ${ag} sudah ada dalam sistem.`
        });
      }

      const nextTotal = mode === 'add' ? Number(oldData.jumlah || 0) + jml : jml;
      await pool.query('UPDATE penduduk SET jumlah = ? WHERE id = ?', [nextTotal, oldData.id]);
      const updatedData = { id: oldData.id, tahun: yr, kode_wilayah: kode, agama: ag, jumlah: nextTotal };

      await logActivity({
        userId: req.user.id,
        username: req.user.username,
        action: 'UPDATE',
        entity: 'penduduk',
        entityId: oldData.id,
        deskripsi: mode === 'add'
          ? `Menambahkan +${jml.toLocaleString('id-ID')} jiwa ke data penduduk ID #${oldData.id} (${ag}, Tahun ${yr}, Kode ${kode}) -> total ${nextTotal.toLocaleString('id-ID')}`
          : `Memperbarui data penduduk ID #${oldData.id} (${ag}, Tahun ${yr}, Kode ${kode}) menjadi ${nextTotal.toLocaleString('id-ID')}`,
        nilaiSebelum: oldData,
        nilaiSesudah: updatedData,
        req
      });

      return res.json({
        success: true,
        merged: mode === 'add',
        replaced: mode === 'replace',
        message: mode === 'add'
          ? `Berhasil menambahkan +${jml.toLocaleString('id-ID')} jiwa ke data penduduk ${ag} Tahun ${yr} Provinsi (${kode}) — total kini ${nextTotal.toLocaleString('id-ID')} jiwa.`
          : `Data penduduk ${ag} Tahun ${yr} Provinsi (${kode}) berhasil diperbarui menjadi ${nextTotal.toLocaleString('id-ID')} jiwa.`,
        data: updatedData
      });
    }

    // Ensure year exists in master_periode before FK insert
    await pool.query(
      'INSERT IGNORE INTO master_periode (tahun, status, keterangan) VALUES (?, \'aktif\', ?)',
      [yr, `Periode data statistik tahun ${yr}`]
    );

    const [result] = await pool.query(
      'INSERT INTO penduduk (tahun, kode_wilayah, agama, jumlah) VALUES (?, ?, ?, ?)',
      [yr, kode, ag, jml]
    );

    const newId = result.insertId;
    const newData = { id: newId, tahun: yr, kode_wilayah: kode, agama: ag, jumlah: jml };

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'CREATE',
      entity: 'penduduk',
      entityId: newId,
      deskripsi: `Menambah data penduduk: Tahun ${yr}, Kode ${kode}, Agama ${ag}, Jumlah ${jml.toLocaleString('id-ID')}`,
      nilaiSesudah: newData,
      req
    });

    res.status(201).json({
      success: true,
      message: 'Data penduduk berhasil ditambahkan.',
      data: newData
    });
  } catch (err) {
    console.error('Error inserting penduduk:', err);
    res.status(500).json({ success: false, message: 'Gagal menambahkan data penduduk.' });
  }
});

// PUT /api/admin/penduduk/:id (Update)
router.put('/penduduk/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID data penduduk tidak valid.' });
    }
    const { tahun, kode_wilayah, agama, jumlah } = req.body;

    const [oldRows] = await pool.query('SELECT * FROM penduduk WHERE id = ?', [id]);
    if (oldRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data penduduk tidak ditemukan.' });
    }
    const oldData = oldRows[0];

    const yr = Number(tahun ?? oldData.tahun);
    const kode = String(kode_wilayah ?? oldData.kode_wilayah).trim();
    const ag = String(agama ?? oldData.agama).trim();
    const jml = jumlah !== undefined ? parseInt(jumlah, 10) : oldData.jumlah;

    if (!Number.isInteger(yr) || yr < 1990 || yr > 2050) {
      return res.status(400).json({
        success: false,
        message: 'Tahun harus berupa angka bulat antara 1990 sampai 2050.'
      });
    }

    if (isNaN(jml) || jml < 0) {
      return res.status(400).json({
        success: false,
        message: 'Jumlah penduduk harus berupa angka bulat positif atau nol.'
      });
    }

    // Check duplicate if key changed
    const [existing] = await pool.query(
      'SELECT id FROM penduduk WHERE tahun = ? AND kode_wilayah = ? AND agama = ? AND id != ?',
      [yr, kode, ag, id]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        code: 'DUPLICATE_ENTRY',
        message: `Perubahan dibatalkan: Data penduduk untuk Tahun ${yr}, Provinsi (${kode}), Agama ${ag} sudah tercatat di baris lain.`
      });
    }

    // Ensure year exists in master_periode before FK update
    await pool.query(
      'INSERT IGNORE INTO master_periode (tahun, status, keterangan) VALUES (?, \'aktif\', ?)',
      [yr, `Periode data statistik tahun ${yr}`]
    );

    await pool.query(
      'UPDATE penduduk SET tahun = ?, kode_wilayah = ?, agama = ?, jumlah = ? WHERE id = ?',
      [yr, kode, ag, jml, id]
    );

    const newData = { id, tahun: yr, kode_wilayah: kode, agama: ag, jumlah: jml };

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'penduduk',
      entityId: id,
      deskripsi: `Memperbarui data penduduk ID #${id} (${ag}, Tahun ${yr})`,
      nilaiSebelum: oldData,
      nilaiSesudah: newData,
      req
    });

    res.json({
      success: true,
      message: 'Data penduduk berhasil diperbarui.',
      data: newData
    });
  } catch (err) {
    console.error('Error updating penduduk:', err);
    res.status(500).json({ success: false, message: 'Gagal memperbarui data penduduk.' });
  }
});

// DELETE /api/admin/penduduk/:id
router.delete('/penduduk/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID data penduduk tidak valid.' });
    }

    const [oldRows] = await pool.query('SELECT * FROM penduduk WHERE id = ?', [id]);
    if (oldRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });
    }
    const oldData = oldRows[0];

    await pool.query('DELETE FROM penduduk WHERE id = ?', [id]);

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'DELETE',
      entity: 'penduduk',
      entityId: id,
      deskripsi: `Menghapus data penduduk ID #${id} (Tahun ${oldData.tahun}, Kode ${oldData.kode_wilayah}, Agama ${oldData.agama}, Jumlah ${oldData.jumlah})`,
      nilaiSebelum: oldData,
      req
    });

    res.json({
      success: true,
      message: 'Data penduduk berhasil dihapus.'
    });
  } catch (err) {
    console.error('Error deleting penduduk:', err);
    res.status(500).json({ success: false, message: 'Gagal menghapus data penduduk.' });
  }
});

// ==========================================
// 3. DATA RUMAH IBADAH (CRUD)
// ==========================================

// GET /api/admin/rumah-ibadah
router.get('/rumah-ibadah', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 15));
    const offset = (page - 1) * limit;

    const { search, tahun, kode_wilayah, agama, jenis, sortBy = 'r.tahun', sortOrder = 'DESC' } = req.query;

    let whereClause = ' WHERE 1=1';
    const params = [];

    if (search) {
      whereClause += ' AND (p.nama LIKE ? OR p.gugus_wilayah LIKE ? OR r.kode_wilayah LIKE ? OR r.agama LIKE ? OR r.jenis LIKE ? OR CAST(r.tahun AS CHAR) LIKE ?)';
      const s = `%${escapeLike(search.trim())}%`;
      params.push(s, s, s, s, s, s);
    }
    const parsedTahun = parseOptionalYear(tahun);
    if (!parsedTahun.valid) {
      return res.status(400).json({ success: false, message: 'Parameter tahun tidak valid.' });
    }
    if (parsedTahun.year !== undefined) {
      whereClause += ' AND r.tahun = ?';
      params.push(parsedTahun.year);
    }
    if (kode_wilayah) {
      whereClause += ' AND r.kode_wilayah = ?';
      params.push(String(kode_wilayah));
    }
    if (agama) {
      whereClause += ' AND r.agama = ?';
      params.push(String(agama));
    }
    if (jenis) {
      whereClause += ' AND r.jenis = ?';
      params.push(String(jenis));
    }

    const allowedSortFields = {
      'id': 'r.id',
      'tahun': 'r.tahun',
      'kode_wilayah': 'r.kode_wilayah',
      'provinsi': 'p.nama',
      'agama': 'r.agama',
      'jenis': 'r.jenis',
      'jumlah': 'r.jumlah'
    };
    const sortField = Object.hasOwn(allowedSortFields, sortBy) ? allowedSortFields[sortBy] : 'r.tahun';
    const order = sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const countQuery = `
      SELECT COUNT(*) AS total 
      FROM rumah_ibadah r
      LEFT JOIN provinsi p ON r.kode_wilayah = p.kode_wilayah
      ${whereClause}
    `;
    const [[{ total }]] = await pool.query(countQuery, params);

    const dataQuery = `
      SELECT 
        r.id,
        r.tahun,
        r.kode_wilayah,
        COALESCE(p.nama, 'Tidak Diketahui') AS provinsi,
        p.gugus_wilayah,
        r.agama,
        r.jenis,
        r.jumlah
      FROM rumah_ibadah r
      LEFT JOIN provinsi p ON r.kode_wilayah = p.kode_wilayah
      ${whereClause}
      ORDER BY ${sortField} ${order}, r.kode_wilayah ASC, r.agama ASC, r.jenis ASC
      LIMIT ? OFFSET ?
    `;
    const [rows] = await pool.query(dataQuery, [...params, limit, offset]);

    res.json({
      success: true,
      data: rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    console.error('Error fetching rumah_ibadah in admin:', err);
    res.status(500).json({ success: false, message: 'Gagal memuat data rumah ibadah.' });
  }
});

// POST /api/admin/rumah-ibadah (Create or accumulate/replace when duplicateMode is set)
router.post('/rumah-ibadah', async (req, res) => {
  try {
    const { tahun, kode_wilayah, agama, jenis, jumlah, duplicateMode = 'reject' } = req.body;

    if (!tahun || !kode_wilayah || !agama || !jenis || jumlah === undefined || jumlah === null) {
      return res.status(400).json({
        success: false,
        message: 'Tahun, kode wilayah, agama, jenis, dan jumlah rumah ibadah wajib diisi.'
      });
    }

    const yr = Number(tahun);
    const kode = String(kode_wilayah).trim();
    const ag = String(agama).trim();
    const jns = String(jenis).trim();
    const jml = parseInt(jumlah, 10);
    const mode = ['add', 'replace', 'reject'].includes(duplicateMode) ? duplicateMode : 'reject';

    if (!Number.isInteger(yr) || yr < 1990 || yr > 2050) {
      return res.status(400).json({
        success: false,
        message: 'Tahun harus berupa angka bulat antara 1990 sampai 2050.'
      });
    }

    if (isNaN(jml) || jml < 0) {
      return res.status(400).json({
        success: false,
        message: 'Jumlah rumah ibadah harus berupa angka bulat positif atau nol.'
      });
    }

    // Duplicate check
    const [existing] = await pool.query(
      'SELECT * FROM rumah_ibadah WHERE tahun = ? AND kode_wilayah = ? AND agama = ? AND jenis = ?',
      [yr, kode, ag, jns]
    );

    if (existing.length > 0) {
      const oldData = existing[0];
      if (mode === 'reject') {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_ENTRY',
          message: `Data ganda ditolak: Data rumah ibadah ${jns} (${ag}) untuk Tahun ${yr} di Provinsi (${kode}) sudah ada.`
        });
      }

      const nextTotal = mode === 'add' ? Number(oldData.jumlah || 0) + jml : jml;
      await pool.query('UPDATE rumah_ibadah SET jumlah = ? WHERE id = ?', [nextTotal, oldData.id]);
      const updatedData = { id: oldData.id, tahun: yr, kode_wilayah: kode, agama: ag, jenis: jns, jumlah: nextTotal };

      await logActivity({
        userId: req.user.id,
        username: req.user.username,
        action: 'UPDATE',
        entity: 'rumah_ibadah',
        entityId: oldData.id,
        deskripsi: mode === 'add'
          ? `Menambahkan +${jml.toLocaleString('id-ID')} unit ke data rumah ibadah ID #${oldData.id} (${jns}, ${ag}, Tahun ${yr}, Kode ${kode}) -> total ${nextTotal.toLocaleString('id-ID')}`
          : `Memperbarui data rumah ibadah ID #${oldData.id} (${jns}, ${ag}, Tahun ${yr}, Kode ${kode}) menjadi ${nextTotal.toLocaleString('id-ID')}`,
        nilaiSebelum: oldData,
        nilaiSesudah: updatedData,
        req
      });

      return res.json({
        success: true,
        merged: mode === 'add',
        replaced: mode === 'replace',
        message: mode === 'add'
          ? `Berhasil menambahkan +${jml.toLocaleString('id-ID')} unit ke ${jns} (${ag}) Tahun ${yr} Provinsi (${kode}) — total kini ${nextTotal.toLocaleString('id-ID')} unit.`
          : `Data rumah ibadah ${jns} (${ag}) Tahun ${yr} Provinsi (${kode}) berhasil diperbarui menjadi ${nextTotal.toLocaleString('id-ID')} unit.`,
        data: updatedData
      });
    }

    // Ensure year exists in master_periode before FK insert
    await pool.query(
      'INSERT IGNORE INTO master_periode (tahun, status, keterangan) VALUES (?, \'aktif\', ?)',
      [yr, `Periode data statistik tahun ${yr}`]
    );

    const [result] = await pool.query(
      'INSERT INTO rumah_ibadah (tahun, kode_wilayah, agama, jenis, jumlah) VALUES (?, ?, ?, ?, ?)',
      [yr, kode, ag, jns, jml]
    );

    const newId = result.insertId;
    const newData = { id: newId, tahun: yr, kode_wilayah: kode, agama: ag, jenis: jns, jumlah: jml };

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'CREATE',
      entity: 'rumah_ibadah',
      entityId: newId,
      deskripsi: `Menambah data rumah ibadah: ${jns} (${ag}), Tahun ${yr}, Kode ${kode}, Jumlah ${jml.toLocaleString('id-ID')}`,
      nilaiSesudah: newData,
      req
    });

    res.status(201).json({
      success: true,
      message: 'Data rumah ibadah berhasil ditambahkan.',
      data: newData
    });
  } catch (err) {
    console.error('Error inserting rumah_ibadah:', err);
    res.status(500).json({ success: false, message: 'Gagal menambahkan data rumah ibadah.' });
  }
});

// PUT /api/admin/rumah-ibadah/:id (Update)
router.put('/rumah-ibadah/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID data rumah ibadah tidak valid.' });
    }
    const { tahun, kode_wilayah, agama, jenis, jumlah } = req.body;

    const [oldRows] = await pool.query('SELECT * FROM rumah_ibadah WHERE id = ?', [id]);
    if (oldRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data rumah ibadah tidak ditemukan.' });
    }
    const oldData = oldRows[0];

    const yr = Number(tahun ?? oldData.tahun);
    const kode = String(kode_wilayah ?? oldData.kode_wilayah).trim();
    const ag = String(agama ?? oldData.agama).trim();
    const jns = String(jenis ?? oldData.jenis).trim();
    const jml = jumlah !== undefined ? parseInt(jumlah, 10) : oldData.jumlah;

    if (!Number.isInteger(yr) || yr < 1990 || yr > 2050) {
      return res.status(400).json({
        success: false,
        message: 'Tahun harus berupa angka bulat antara 1990 sampai 2050.'
      });
    }

    if (isNaN(jml) || jml < 0) {
      return res.status(400).json({
        success: false,
        message: 'Jumlah harus berupa angka bulat positif atau nol.'
      });
    }

    // Duplicate check
    const [existing] = await pool.query(
      'SELECT id FROM rumah_ibadah WHERE tahun = ? AND kode_wilayah = ? AND agama = ? AND jenis = ? AND id != ?',
      [yr, kode, ag, jns, id]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        code: 'DUPLICATE_ENTRY',
        message: `Perubahan ditolak: Data ${jns} (${ag}) untuk Tahun ${yr} di Provinsi (${kode}) sudah ada di baris lain.`
      });
    }

    // Ensure year exists in master_periode before FK update
    await pool.query(
      'INSERT IGNORE INTO master_periode (tahun, status, keterangan) VALUES (?, \'aktif\', ?)',
      [yr, `Periode data statistik tahun ${yr}`]
    );

    await pool.query(
      'UPDATE rumah_ibadah SET tahun = ?, kode_wilayah = ?, agama = ?, jenis = ?, jumlah = ? WHERE id = ?',
      [yr, kode, ag, jns, jml, id]
    );

    const newData = { id, tahun: yr, kode_wilayah: kode, agama: ag, jenis: jns, jumlah: jml };

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'rumah_ibadah',
      entityId: id,
      deskripsi: `Memperbarui data rumah ibadah ID #${id} (${jns}, ${ag})`,
      nilaiSebelum: oldData,
      nilaiSesudah: newData,
      req
    });

    res.json({
      success: true,
      message: 'Data rumah ibadah berhasil diperbarui.',
      data: newData
    });
  } catch (err) {
    console.error('Error updating rumah_ibadah:', err);
    res.status(500).json({ success: false, message: 'Gagal memperbarui data rumah ibadah.' });
  }
});

// DELETE /api/admin/rumah-ibadah/:id
router.delete('/rumah-ibadah/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID data rumah ibadah tidak valid.' });
    }

    const [oldRows] = await pool.query('SELECT * FROM rumah_ibadah WHERE id = ?', [id]);
    if (oldRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });
    }
    const oldData = oldRows[0];

    await pool.query('DELETE FROM rumah_ibadah WHERE id = ?', [id]);

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'DELETE',
      entity: 'rumah_ibadah',
      entityId: id,
      deskripsi: `Menghapus data rumah ibadah ID #${id} (${oldData.jenis}, ${oldData.agama}, Tahun ${oldData.tahun}, Jumlah ${oldData.jumlah})`,
      nilaiSebelum: oldData,
      req
    });

    res.json({
      success: true,
      message: 'Data rumah ibadah berhasil dihapus.'
    });
  } catch (err) {
    console.error('Error deleting rumah_ibadah:', err);
    res.status(500).json({ success: false, message: 'Gagal menghapus data rumah ibadah.' });
  }
});

// ==========================================
// 4. MASTER DATA (Provinsi, Agama, Jenis, Periode, Sumber Data)
// ==========================================

// Master Provinsi
router.get('/master/provinsi', async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM provinsi ORDER BY CASE WHEN kode_wilayah = '91' THEN '93' ELSE kode_wilayah END ASC"
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.post('/master/provinsi', async (req, res) => {
  try {
    const { kode_wilayah, nama, gugus_wilayah } = req.body;
    if (!kode_wilayah || !nama) {
      return res.status(400).json({ success: false, message: 'Kode wilayah dan nama provinsi wajib diisi.' });
    }
    const kode = String(kode_wilayah).trim();
    const nm = String(nama).trim();
    const gugus = String(gugus_wilayah || '').trim();

    const [existing] = await pool.query('SELECT kode_wilayah FROM provinsi WHERE kode_wilayah = ?', [kode]);
    if (existing.length > 0) {
      return res.status(409).json({ success: false, message: `Provinsi dengan kode ${kode} sudah ada.` });
    }

    await pool.query('INSERT INTO provinsi (kode_wilayah, nama, gugus_wilayah) VALUES (?, ?, ?)', [kode, nm, gugus]);
    const newData = { kode_wilayah: kode, nama: nm, gugus_wilayah: gugus };

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'CREATE',
      entity: 'provinsi',
      entityId: kode,
      deskripsi: `Menambah master provinsi: ${nm} (${kode})`,
      nilaiSesudah: newData,
      req
    });

    res.status(201).json({ success: true, message: 'Master provinsi berhasil ditambahkan.', data: newData });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.put('/master/provinsi/:kode', async (req, res) => {
  try {
    const kode = req.params.kode;
    const { nama, gugus_wilayah } = req.body;

    const [oldRows] = await pool.query('SELECT * FROM provinsi WHERE kode_wilayah = ?', [kode]);
    if (oldRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Provinsi tidak ditemukan.' });
    }
    const oldData = oldRows[0];

    const nm = nama ? String(nama).trim() : oldData.nama;
    const gugus = gugus_wilayah !== undefined ? String(gugus_wilayah).trim() : oldData.gugus_wilayah;

    await pool.query('UPDATE provinsi SET nama = ?, gugus_wilayah = ? WHERE kode_wilayah = ?', [nm, gugus, kode]);
    const newData = { kode_wilayah: kode, nama: nm, gugus_wilayah: gugus };

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'provinsi',
      entityId: kode,
      deskripsi: `Memperbarui master provinsi: ${nm} (${kode})`,
      nilaiSebelum: oldData,
      nilaiSesudah: newData,
      req
    });

    res.json({ success: true, message: 'Master provinsi berhasil diperbarui.', data: newData });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.delete('/master/provinsi/:kode', async (req, res) => {
  try {
    const kode = req.params.kode;
    const [oldRows] = await pool.query('SELECT * FROM provinsi WHERE kode_wilayah = ?', [kode]);
    if (oldRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Provinsi tidak ditemukan.' });
    }

    // Check usage
    const [[{ rCount }]] = await pool.query('SELECT COUNT(*) as rCount FROM rumah_ibadah WHERE kode_wilayah = ?', [kode]);
    const [[{ pCount }]] = await pool.query('SELECT COUNT(*) as pCount FROM penduduk WHERE kode_wilayah = ?', [kode]);

    if (rCount > 0 || pCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Tidak dapat menghapus provinsi ${kode} karena masih digunakan oleh ${rCount} data rumah ibadah dan ${pCount} data penduduk.`
      });
    }

    await pool.query('DELETE FROM provinsi WHERE kode_wilayah = ?', [kode]);

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'DELETE',
      entity: 'provinsi',
      entityId: kode,
      deskripsi: `Menghapus master provinsi: ${oldRows[0].nama} (${kode})`,
      nilaiSebelum: oldRows[0],
      req
    });

    res.json({ success: true, message: 'Master provinsi berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

// Master Agama
router.get('/master/agama', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM master_agama ORDER BY id ASC');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.post('/master/agama', async (req, res) => {
  try {
    const { nama, slug, keterangan } = req.body;
    if (!nama || !slug) {
      return res.status(400).json({ success: false, message: 'Nama dan slug agama wajib diisi.' });
    }

    const nm = String(nama).trim();
    const sl = String(slug).trim().toLowerCase();
    const ket = keterangan ? String(keterangan).trim() : null;

    const [resInsert] = await pool.query(
      'INSERT INTO master_agama (nama, slug, keterangan) VALUES (?, ?, ?)',
      [nm, sl, ket]
    );

    const newData = { id: resInsert.insertId, nama: nm, slug: sl, keterangan: ket };

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'CREATE',
      entity: 'master_agama',
      entityId: resInsert.insertId,
      deskripsi: `Menambah master agama: ${nm}`,
      nilaiSesudah: newData,
      req
    });

    res.status(201).json({ success: true, message: 'Master agama berhasil ditambahkan.', data: newData });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Nama atau slug agama sudah digunakan.' });
    }
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.put('/master/agama/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID master agama tidak valid.' });
    const { nama, slug, keterangan } = req.body;
    if (!nama || !slug) {
      return res.status(400).json({ success: false, message: 'Nama dan slug agama wajib diisi.' });
    }

    const [oldRows] = await pool.query('SELECT * FROM master_agama WHERE id = ?', [id]);
    if (oldRows.length === 0) return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });

    const nm = String(nama).trim();
    const sl = String(slug).trim().toLowerCase();
    const ket = keterangan !== undefined ? (keterangan ? String(keterangan).trim() : null) : oldRows[0].keterangan;

    await pool.query(
      'UPDATE master_agama SET nama = ?, slug = ?, keterangan = ? WHERE id = ?',
      [nm, sl, ket, id]
    );

    const newData = { id, nama: nm, slug: sl, keterangan: ket };
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'master_agama',
      entityId: id,
      deskripsi: `Memperbarui master agama: ${nm}`,
      nilaiSebelum: oldRows[0],
      nilaiSesudah: newData,
      req
    });

    res.json({ success: true, message: 'Master agama berhasil diperbarui.', data: newData });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Nama atau slug agama sudah digunakan.' });
    }
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.delete('/master/agama/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID master agama tidak valid.' });
    const [oldRows] = await pool.query('SELECT * FROM master_agama WHERE id = ?', [id]);
    if (oldRows.length === 0) return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });

    const namaAgama = oldRows[0].nama;
    const [[{ jCount }]] = await pool.query('SELECT COUNT(*) as jCount FROM master_jenis_rumah_ibadah WHERE agama = ?', [namaAgama]);
    const [[{ pCount }]] = await pool.query('SELECT COUNT(*) as pCount FROM penduduk WHERE agama = ?', [namaAgama]);
    const [[{ rCount }]] = await pool.query('SELECT COUNT(*) as rCount FROM rumah_ibadah WHERE agama = ?', [namaAgama]);

    if (jCount > 0 || pCount > 0 || rCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Tidak dapat menghapus agama "${namaAgama}" karena masih digunakan oleh ${jCount} jenis rumah ibadah, ${pCount} data penduduk, dan ${rCount} data rumah ibadah.`
      });
    }

    await pool.query('DELETE FROM master_agama WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'DELETE',
      entity: 'master_agama',
      entityId: id,
      deskripsi: `Menghapus master agama: ${namaAgama}`,
      nilaiSebelum: oldRows[0],
      req
    });

    res.json({ success: true, message: 'Master agama berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

// Master Jenis Rumah Ibadah
router.get('/master/jenis-rumah-ibadah', async (req, res) => {
  try {
    const { agama } = req.query;
    let query = 'SELECT * FROM master_jenis_rumah_ibadah';
    const params = [];
    if (agama) {
      query += ' WHERE agama = ?';
      params.push(String(agama));
    }
    query += ' ORDER BY agama ASC, jenis ASC';
    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.post('/master/jenis-rumah-ibadah', async (req, res) => {
  try {
    const { agama, jenis, keterangan } = req.body;
    if (!agama || !jenis) {
      return res.status(400).json({ success: false, message: 'Agama dan jenis rumah ibadah wajib diisi.' });
    }

    const [result] = await pool.query(
      'INSERT INTO master_jenis_rumah_ibadah (agama, jenis, keterangan) VALUES (?, ?, ?)',
      [agama.trim(), jenis.trim(), keterangan || null]
    );

    const newData = { id: result.insertId, agama: agama.trim(), jenis: jenis.trim(), keterangan };
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'CREATE',
      entity: 'master_jenis',
      entityId: result.insertId,
      deskripsi: `Menambah master jenis rumah ibadah: ${jenis} (${agama})`,
      nilaiSesudah: newData,
      req
    });

    res.status(201).json({ success: true, message: 'Master jenis rumah ibadah berhasil ditambahkan.', data: newData });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Jenis rumah ibadah ini sudah terdaftar untuk agama tersebut.' });
    }
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.put('/master/jenis-rumah-ibadah/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID master jenis tidak valid.' });
    const { agama, jenis, keterangan } = req.body;
    const [oldRows] = await pool.query('SELECT * FROM master_jenis_rumah_ibadah WHERE id = ?', [id]);
    if (oldRows.length === 0) return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });
    const oldData = oldRows[0];

    const ag = agama ? String(agama).trim() : oldData.agama;
    const jn = jenis ? String(jenis).trim() : oldData.jenis;
    const ket = keterangan !== undefined ? (keterangan ? String(keterangan).trim() : null) : oldData.keterangan;

    await pool.query(
      'UPDATE master_jenis_rumah_ibadah SET agama = ?, jenis = ?, keterangan = ? WHERE id = ?',
      [ag, jn, ket, id]
    );

    if (oldData.jenis !== jn && oldData.agama === ag) {
      await pool.query(
        'UPDATE rumah_ibadah SET jenis = ? WHERE agama = ? AND jenis = ?',
        [jn, ag, oldData.jenis]
      ).catch(() => {});
    }

    const newData = { id, agama: ag, jenis: jn, keterangan: ket };
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'master_jenis',
      entityId: id,
      deskripsi: `Memperbarui master jenis rumah ibadah: ${jn} (${ag})`,
      nilaiSebelum: oldData,
      nilaiSesudah: newData,
      req
    });

    res.json({ success: true, message: 'Master jenis rumah ibadah berhasil diperbarui.', data: newData });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Jenis rumah ibadah ini sudah terdaftar untuk agama tersebut.' });
    }
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ success: false, message: 'Nama agama tidak ditemukan pada Master Agama.' });
    }
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.delete('/master/jenis-rumah-ibadah/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID master jenis tidak valid.' });
    const [oldRows] = await pool.query('SELECT * FROM master_jenis_rumah_ibadah WHERE id = ?', [id]);
    if (oldRows.length === 0) return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });

    await pool.query('DELETE FROM master_jenis_rumah_ibadah WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'DELETE',
      entity: 'master_jenis',
      entityId: id,
      deskripsi: `Menghapus master jenis rumah ibadah: ${oldRows[0].jenis} (${oldRows[0].agama})`,
      nilaiSebelum: oldRows[0],
      req
    });

    res.json({ success: true, message: 'Master jenis rumah ibadah berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

// Master Periode (Tahun)
router.get('/master/periode', async (req, res) => {
  try {
    // Auto sync any years from data into master_periode
    await pool.query(`
      INSERT IGNORE INTO master_periode (tahun, status, keterangan)
      SELECT DISTINCT tahun, 'aktif', CONCAT('Periode statistik tahun ', tahun)
      FROM (
        SELECT tahun FROM penduduk
        UNION
        SELECT tahun FROM rumah_ibadah
      ) t
      WHERE tahun IS NOT NULL
    `);
    const [rows] = await pool.query('SELECT * FROM master_periode ORDER BY tahun ASC');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.post('/master/periode', async (req, res) => {
  try {
    const { tahun, status = 'aktif', keterangan } = req.body;
    if (!tahun) return res.status(400).json({ success: false, message: 'Tahun wajib diisi.' });

    const yr = Number(tahun);
    if (!Number.isInteger(yr) || yr < 2000 || yr > 2100) {
      return res.status(400).json({ success: false, message: 'Tahun periode harus berupa angka bulat 2000–2100.' });
    }
    const [result] = await pool.query(
      'INSERT INTO master_periode (tahun, status, keterangan) VALUES (?, ?, ?)',
      [yr, status, keterangan || null]
    );

    const newData = { id: result.insertId, tahun: yr, status, keterangan };
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'CREATE',
      entity: 'master_periode',
      entityId: result.insertId,
      deskripsi: `Menambah master periode tahun: ${yr}`,
      nilaiSesudah: newData,
      req
    });

    res.status(201).json({ success: true, message: 'Periode tahun berhasil ditambahkan.', data: newData });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: `Periode tahun ${req.body.tahun} sudah ada.` });
    }
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.put('/master/periode/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID periode tidak valid.' });
    const { tahun, status, keterangan } = req.body;
    const [oldRows] = await pool.query('SELECT * FROM master_periode WHERE id = ?', [id]);
    if (oldRows.length === 0) return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });
    const oldData = oldRows[0];

    const yr = tahun !== undefined ? Number(tahun) : oldData.tahun;
    if (!Number.isInteger(yr) || yr < 2000 || yr > 2100) {
      return res.status(400).json({ success: false, message: 'Tahun periode tidak valid.' });
    }
    const st = status || oldData.status || 'aktif';
    const ket = keterangan !== undefined ? (keterangan ? String(keterangan).trim() : null) : oldData.keterangan;

    await pool.query(
      'UPDATE master_periode SET tahun = ?, status = ?, keterangan = ? WHERE id = ?',
      [yr, st, ket, id]
    );

    const newData = { id, tahun: yr, status: st, keterangan: ket };
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'master_periode',
      entityId: id,
      deskripsi: `Memperbarui master periode tahun: ${yr} (${st})`,
      nilaiSebelum: oldData,
      nilaiSesudah: newData,
      req
    });

    res.json({ success: true, message: 'Periode tahun berhasil diperbarui.', data: newData });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: `Periode tahun ${req.body.tahun} sudah ada.` });
    }
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.delete('/master/periode/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID periode tidak valid.' });
    const [oldRows] = await pool.query('SELECT * FROM master_periode WHERE id = ?', [id]);
    if (oldRows.length === 0) return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });

    const tahunPeriode = oldRows[0].tahun;
    const [[{ pCount }]] = await pool.query('SELECT COUNT(*) as pCount FROM penduduk WHERE tahun = ?', [tahunPeriode]);
    const [[{ rCount }]] = await pool.query('SELECT COUNT(*) as rCount FROM rumah_ibadah WHERE tahun = ?', [tahunPeriode]);

    if (pCount > 0 || rCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Tidak dapat menghapus periode tahun ${tahunPeriode} karena masih digunakan oleh ${pCount} data penduduk dan ${rCount} data rumah ibadah.`
      });
    }

    await pool.query('DELETE FROM master_periode WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'DELETE',
      entity: 'master_periode',
      entityId: id,
      deskripsi: `Menghapus master periode tahun: ${tahunPeriode}`,
      nilaiSebelum: oldRows[0],
      req
    });

    res.json({ success: true, message: 'Periode tahun berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

// Helper: ensure tahun_rilis exists in master_periode to satisfy fk_master_sumber_periode
async function ensurePeriodeYearExists(tahunRilis) {
  if (!tahunRilis) return;
  const yr = Number(tahunRilis);
  if (!Number.isInteger(yr) || yr < 1900 || yr > 2100) {
    const err = new Error('Tahun rilis tidak valid.');
    err.statusCode = 400;
    throw err;
  }
  await pool.query(
    `INSERT IGNORE INTO master_periode (tahun, status, keterangan) VALUES (?, 'aktif', ?)`,
    [yr, `Periode rilis sumber data tahun ${yr}`]
  );
}

// Master Sumber Data
router.get('/master/sumber-data', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM master_sumber_data ORDER BY id ASC');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.post('/master/sumber-data', async (req, res) => {
  try {
    const { nama, institusi, tahun_rilis, url_dokumen, keterangan } = req.body;
    if (!nama || !String(nama).trim()) return res.status(400).json({ success: false, message: 'Nama sumber data wajib diisi.' });

    const thn = tahun_rilis ? Number(tahun_rilis) : null;
    await ensurePeriodeYearExists(thn);

    const nm = String(nama).trim();
    const inst = institusi ? String(institusi).trim() : 'Kementerian Agama RI';
    const url = url_dokumen ? String(url_dokumen).trim() : null;
    const ket = keterangan ? String(keterangan).trim() : null;

    const [result] = await pool.query(
      'INSERT INTO master_sumber_data (nama, institusi, tahun_rilis, url_dokumen, keterangan) VALUES (?, ?, ?, ?, ?)',
      [nm, inst, thn, url, ket]
    );

    const newData = { id: result.insertId, nama: nm, institusi: inst, tahun_rilis: thn, url_dokumen: url, keterangan: ket };
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'CREATE',
      entity: 'master_sumber',
      entityId: result.insertId,
      deskripsi: `Menambah master sumber data: ${nm}`,
      nilaiSesudah: newData,
      req
    });

    res.status(201).json({ success: true, message: 'Sumber data berhasil ditambahkan.', data: newData });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.statusCode ? err.message : safeErrorMessage(err)
    });
  }
});

router.put('/master/sumber-data/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID sumber data tidak valid.' });
    const { nama, institusi, tahun_rilis, url_dokumen, keterangan } = req.body;
    const [oldRows] = await pool.query('SELECT * FROM master_sumber_data WHERE id = ?', [id]);
    if (oldRows.length === 0) return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });
    const oldData = oldRows[0];

    const nm = nama ? String(nama).trim() : oldData.nama;
    const inst = institusi !== undefined ? String(institusi).trim() : oldData.institusi;
    const thn = tahun_rilis !== undefined ? (tahun_rilis ? Number(tahun_rilis) : null) : oldData.tahun_rilis;
    await ensurePeriodeYearExists(thn);

    const url = url_dokumen !== undefined ? (url_dokumen ? String(url_dokumen).trim() : null) : oldData.url_dokumen;
    const ket = keterangan !== undefined ? (keterangan ? String(keterangan).trim() : null) : oldData.keterangan;

    await pool.query(
      'UPDATE master_sumber_data SET nama = ?, institusi = ?, tahun_rilis = ?, url_dokumen = ?, keterangan = ? WHERE id = ?',
      [nm, inst, thn, url, ket, id]
    );

    const newData = { id, nama: nm, institusi: inst, tahun_rilis: thn, url_dokumen: url, keterangan: ket };
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'master_sumber',
      entityId: id,
      deskripsi: `Memperbarui master sumber data: ${nm}`,
      nilaiSebelum: oldData,
      nilaiSesudah: newData,
      req
    });

    res.json({ success: true, message: 'Sumber data berhasil diperbarui.', data: newData });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.statusCode ? err.message : safeErrorMessage(err)
    });
  }
});

router.delete('/master/sumber-data/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID sumber data tidak valid.' });
    const [oldRows] = await pool.query('SELECT * FROM master_sumber_data WHERE id = ?', [id]);
    if (oldRows.length === 0) return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });

    await pool.query('DELETE FROM master_sumber_data WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'DELETE',
      entity: 'master_sumber',
      entityId: id,
      deskripsi: `Menghapus master sumber data: ${oldRows[0].nama}`,
      nilaiSebelum: oldRows[0],
      req
    });

    res.json({ success: true, message: 'Sumber data berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

// ==========================================
// 5. PENGGUNA (USERS)
// ==========================================
router.get('/users', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, username, nama_lengkap, role, failed_attempts, locked_until, created_at, updated_at FROM users ORDER BY id ASC'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.post('/users', async (req, res) => {
  try {
    const { username, password, nama_lengkap, role = 'admin' } = req.body;
    if (!username || !password || !nama_lengkap) {
      return res.status(400).json({ success: false, message: 'Username, password, dan nama lengkap wajib diisi.' });
    }

    const trimmedUser = String(username).trim();
    const normalizedRole = String(role || 'admin').trim();
    if (!['admin', 'pimpinan'].includes(normalizedRole)) {
      return res.status(400).json({ success: false, message: 'Peran pengguna harus admin atau pimpinan.' });
    }
    if (trimmedUser.length < 3 || trimmedUser.length > 50) {
      return res.status(400).json({ success: false, message: 'Username harus antara 3–50 karakter.' });
    }
    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      return res.status(400).json({ success: false, message: pwCheck.message });
    }

    const [existing] = await pool.query('SELECT id FROM users WHERE username = ?', [trimmedUser]);
    if (existing.length > 0) {
      return res.status(409).json({ success: false, message: `Username "${trimmedUser}" sudah digunakan.` });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (username, password, nama_lengkap, role) VALUES (?, ?, ?, ?)',
      [trimmedUser, hashedPassword, nama_lengkap.trim(), normalizedRole]
    );

    const newUser = { id: result.insertId, username: trimmedUser, nama_lengkap: nama_lengkap.trim(), role: normalizedRole };
    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'CREATE',
      entity: 'users',
      entityId: result.insertId,
      deskripsi: `Membuat akun pengguna baru: ${trimmedUser} (Peran: ${normalizedRole})`,
      nilaiSesudah: newUser,
      req
    });

    res.status(201).json({ success: true, message: 'Pengguna berhasil dibuat.', data: newUser });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.put('/users/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID pengguna tidak valid.' });
    const { nama_lengkap, role } = req.body;

    const [oldRows] = await pool.query('SELECT id, username, nama_lengkap, role FROM users WHERE id = ?', [id]);
    if (oldRows.length === 0) return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    const oldData = oldRows[0];

    const nl = nama_lengkap ? String(nama_lengkap).trim() : oldData.nama_lengkap;
    const rl = role || oldData.role;
    if (!['admin', 'pimpinan'].includes(rl)) {
      return res.status(400).json({ success: false, message: 'Peran pengguna harus admin atau pimpinan.' });
    }

    await pool.query('UPDATE users SET nama_lengkap = ?, role = ? WHERE id = ?', [nl, rl, id]);
    const newData = { id, username: oldData.username, nama_lengkap: nl, role: rl };

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'users',
      entityId: id,
      deskripsi: `Memperbarui profil pengguna: ${oldData.username}`,
      nilaiSebelum: oldData,
      nilaiSesudah: newData,
      req
    });

    res.json({ success: true, message: 'Data pengguna berhasil diperbarui.', data: newData });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

// Reset password by admin
router.put('/users/:id/reset-password', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID pengguna tidak valid.' });
    const { newPassword } = req.body;

    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      return res.status(400).json({ success: false, message: pwCheck.message });
    }

    const [rows] = await pool.query('SELECT id, username FROM users WHERE id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, id]);

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'users',
      entityId: id,
      deskripsi: `Admin mereset kata sandi akun "${rows[0].username}"`,
      req
    });

    res.json({ success: true, message: `Kata sandi pengguna ${rows[0].username} berhasil direset.` });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

// Unlock locked account
router.put('/users/:id/unlock', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID pengguna tidak valid.' });
    const [rows] = await pool.query('SELECT id, username FROM users WHERE id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });

    await pool.query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?', [id]);

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'users',
      entityId: id,
      deskripsi: `Admin membuka kunci akun (unlock) pengguna "${rows[0].username}"`,
      req
    });

    res.json({ success: true, message: `Akun "${rows[0].username}" berhasil dibuka kuncinya.` });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: 'ID pengguna tidak valid.' });
    if (id === req.user.id) {
      return res.status(400).json({ success: false, message: 'Anda tidak dapat menghapus akun Anda sendiri yang sedang aktif.' });
    }

    const [rows] = await pool.query('SELECT id, username FROM users WHERE id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });

    await pool.query('DELETE FROM users WHERE id = ?', [id]);

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'DELETE',
      entity: 'users',
      entityId: id,
      deskripsi: `Menghapus akun pengguna: "${rows[0].username}"`,
      req
    });

    res.json({ success: true, message: `Pengguna "${rows[0].username}" berhasil dihapus.` });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

// ==========================================
// 7. LAPORAN (REPORTS)
// ==========================================
router.get('/reports/summary-by-province', async (req, res) => {
  try {
    const tahun = req.query.tahun === undefined || req.query.tahun === ''
      ? undefined
      : Number(req.query.tahun);
    if (tahun !== undefined && !Number.isInteger(tahun)) {
      return res.status(400).json({ success: false, message: 'Parameter tahun tidak valid.' });
    }
    const { availableYears, defaultYear } = await getDashboardYearMetadata(pool);
    const selectedYear = tahun ?? defaultYear ?? null;
    if (selectedYear === null) {
      return res.json({ success: true, tahun: null, availableYears: [], data: [] });
    }

    const normalizeReportAgama = (val) => {
      const lower = String(val || '').trim().toLowerCase();
      if (lower.includes('islam')) return 'Islam';
      if (lower.includes('kristen') || lower.includes('protestan')) return 'Kristen';
      if (lower.includes('katolik')) return 'Katolik';
      if (lower.includes('hindu')) return 'Hindu';
      if (lower.includes('buddha') || lower.includes('budha')) return 'Buddha';
      if (lower.includes('konghucu') || lower.includes('khonghucu')) return 'Konghucu';
      return null;
    };

    const [allProvinces] = await pool.query(
      `SELECT kode_wilayah, nama, gugus_wilayah
       FROM provinsi
       ORDER BY CASE WHEN kode_wilayah = '91' THEN '93' ELSE kode_wilayah END ASC`
    );

    const [pendudukStats] = await pool.query(
      `SELECT p.kode_wilayah, pr.nama as provinsi, pr.gugus_wilayah, p.agama, SUM(p.jumlah) as total_penduduk
       FROM penduduk p
       JOIN provinsi pr ON p.kode_wilayah = pr.kode_wilayah
       WHERE p.tahun = ?
       GROUP BY p.kode_wilayah, pr.nama, pr.gugus_wilayah, p.agama
       ORDER BY CASE WHEN p.kode_wilayah = '91' THEN '93' ELSE p.kode_wilayah END ASC`,
      [selectedYear]
    );

    const [rumahStats] = await pool.query(
      `SELECT r.kode_wilayah, pr.nama as provinsi, pr.gugus_wilayah, r.agama, SUM(r.jumlah) as total_rumah_ibadah
       FROM rumah_ibadah r
       JOIN provinsi pr ON r.kode_wilayah = pr.kode_wilayah
       WHERE r.tahun = ?
       GROUP BY r.kode_wilayah, pr.nama, pr.gugus_wilayah, r.agama`,
      [selectedYear]
    );

    const provMetaMap = new Map(allProvinces.map((p) => [p.kode_wilayah, p]));
    const rumahTotals = new Map();
    const rumahByAgamaMap = new Map();
    for (const r of rumahStats) {
      const val = Number(r.total_rumah_ibadah) || 0;
      rumahTotals.set(r.kode_wilayah, (rumahTotals.get(r.kode_wilayah) || 0) + val);
      if (!rumahByAgamaMap.has(r.kode_wilayah)) {
        rumahByAgamaMap.set(r.kode_wilayah, {
          Islam: 0, Kristen: 0, Katolik: 0, Hindu: 0, Buddha: 0, Konghucu: 0
        });
      }
      const ag = normalizeReportAgama(r.agama);
      if (ag) {
        rumahByAgamaMap.get(r.kode_wilayah)[ag] += val;
      }
    }

    const provMap = new Map();
    const ensureProvEntry = (kode, nama, gugus) => {
      if (!provMap.has(kode)) {
        provMap.set(kode, {
          kode_wilayah: kode,
          provinsi: nama,
          gugus_wilayah: gugus,
          tahun: selectedYear,
          total_penduduk: 0,
          total_rumah_ibadah: rumahTotals.get(kode) || 0,
          agamaPenduduk: { Islam: 0, Kristen: 0, Katolik: 0, Hindu: 0, Buddha: 0, Konghucu: 0 },
          agamaRumah: rumahByAgamaMap.get(kode) || {
            Islam: 0, Kristen: 0, Katolik: 0, Hindu: 0, Buddha: 0, Konghucu: 0
          }
        });
      }
      return provMap.get(kode);
    };

    for (const p of pendudukStats) {
      const entry = ensureProvEntry(p.kode_wilayah, p.provinsi, p.gugus_wilayah);
      const val = Number(p.total_penduduk) || 0;
      entry.total_penduduk += val;
      const ag = normalizeReportAgama(p.agama);
      if (ag) {
        entry.agamaPenduduk[ag] += val;
      }
    }

    for (const r of rumahStats) {
      const meta = provMetaMap.get(r.kode_wilayah);
      ensureProvEntry(
        r.kode_wilayah,
        r.provinsi || meta?.nama || r.kode_wilayah,
        r.gugus_wilayah || meta?.gugus_wilayah || '-'
      );
    }

    const combined = [...provMap.values()];

    res.json({ success: true, tahun: selectedYear, availableYears, data: combined });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

router.get('/reports/summary-by-religion', async (req, res) => {
  try {
    const tahun = req.query.tahun === undefined || req.query.tahun === ''
      ? undefined
      : Number(req.query.tahun);
    if (tahun !== undefined && !Number.isInteger(tahun)) {
      return res.status(400).json({ success: false, message: 'Parameter tahun tidak valid.' });
    }
    const { availableYears, defaultYear } = await getDashboardYearMetadata(pool);
    const selectedYear = tahun ?? defaultYear ?? null;
    if (selectedYear === null) {
      return res.json({ success: true, tahun: null, availableYears: [], data: [] });
    }

    const [pendudukByAgama] = await pool.query(
      `SELECT agama, SUM(jumlah) as total_penduduk
       FROM penduduk
       WHERE tahun = ?
       GROUP BY agama
       ORDER BY CASE WHEN agama = 'Lainnya' THEN 1 ELSE 0 END ASC, total_penduduk DESC`,
      [selectedYear]
    );

    const [rumahByAgama] = await pool.query(
      `SELECT agama, SUM(jumlah) as total_rumah_ibadah
       FROM rumah_ibadah
       WHERE tahun = ?
       GROUP BY agama
       ORDER BY total_rumah_ibadah DESC`,
      [selectedYear]
    );

    const rMap = new Map(rumahByAgama.map(r => [r.agama, Number(r.total_rumah_ibadah)]));
    const seen = new Set();
    const combined = pendudukByAgama.map(p => {
      seen.add(p.agama);
      return {
        agama: p.agama === 'Kristen Katolik' ? 'Katolik' : p.agama,
        tahun: selectedYear,
        total_penduduk: Number(p.total_penduduk),
        total_rumah_ibadah: rMap.get(p.agama) || 0
      };
    });

    for (const r of rumahByAgama) {
      if (!seen.has(r.agama)) {
        combined.push({
          agama: r.agama === 'Kristen Katolik' ? 'Katolik' : r.agama,
          tahun: selectedYear,
          total_penduduk: 0,
          total_rumah_ibadah: Number(r.total_rumah_ibadah)
        });
      }
    }

    res.json({ success: true, tahun: selectedYear, availableYears, data: combined });
  } catch (err) {
    res.status(500).json({ success: false, message: safeErrorMessage(err) });
  }
});

// ==========================================
// 8. KRITIK DAN SARAN (ADMIN)
// ==========================================
router.get('/kritik-saran/statistik', getAdminKritikSaranStats);
router.get('/kritik-saran/export', exportAdminKritikSaran);
router.get('/kritik-saran', getAdminKritikSaranList);
router.post('/kritik-saran', createAdminKritikSaran);
router.get('/kritik-saran/:id', getAdminKritikSaranDetail);
router.put('/kritik-saran/:id', updateAdminKritikSaran);
router.put('/kritik-saran/:id/status', updateAdminKritikSaranStatus);
router.put('/kritik-saran/:id/tanggapan', updateAdminKritikSaranTanggapan);
router.delete('/kritik-saran/:id', deleteAdminKritikSaran);

export default router;
