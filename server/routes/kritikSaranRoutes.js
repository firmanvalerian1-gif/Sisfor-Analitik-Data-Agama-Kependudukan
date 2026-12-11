// server/routes/kritikSaranRoutes.js
import express from 'express';
import pool from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { logActivity } from '../services/logService.js';
import { sendKritikSaranReplyEmail } from '../services/mailService.js';
import { escapeLike, parsePositiveInt, safeErrorMessage, validatePublicFeedbackPayload } from '../utils/httpHelpers.js';

const router = express.Router();

const VALID_CATEGORIES = [
  'Kualitas dan Kelengkapan Data',
  'Tampilan dan Antarmuka',
  'Fitur dan Pengembangan',
  'Data Rumah Ibadah',
  'Data Kependudukan',
  'Performa Sistem',
  'Pelayanan Sistem',
  'Data & Informasi',
  'Umum',
  'Lainnya'
];

// ============================================================================
// PUBLIC ENDPOINTS
// ============================================================================

function formatAverageResponseTime(avgMinutes, handledCount) {
  if (!handledCount || avgMinutes === null || avgMinutes === undefined || Number.isNaN(Number(avgMinutes))) {
    return 'Belum Ada';
  }
  const mins = Math.max(0, Number(avgMinutes));
  if (mins < 1) return '< 1 Menit';
  if (mins < 60) return `± ${Math.round(mins)} Menit`;
  if (mins < 1440) return `± ${Math.max(1, Math.round(mins / 60))} Jam`;
  return `± ${Math.max(1, Math.round(mins / 1440))} Hari`;
}

/**
 * GET /api/kritik-saran/summary
 * Returns public dynamic statistics for the "Suara Pengguna" card
 */
router.get('/summary', async (req, res) => {
  try {
    const [[stats]] = await pool.query(`
      SELECT 
        COUNT(*) AS totalCount,
        ROUND(COALESCE(AVG(rating), 0), 1) AS averageRating,
        COUNT(CASE WHEN status IN ('Diproses', 'Selesai') THEN 1 END) AS handledCount,
        AVG(
          CASE
            WHEN status IN ('Diproses', 'Selesai')
              AND COALESCE(tanggal_selesai, tanggal_diperbarui) IS NOT NULL
              AND COALESCE(tanggal_selesai, tanggal_diperbarui) >= tanggal_masuk
            THEN TIMESTAMPDIFF(MINUTE, tanggal_masuk, COALESCE(tanggal_selesai, tanggal_diperbarui))
            ELSE NULL
          END
        ) AS avgMinutes
      FROM kritik_saran
    `);

    const total = Number(stats.totalCount) || 0;
    const handled = Number(stats.handledCount) || 0;
    const processedPercent = total > 0 ? Math.round((handled / total) * 100) : 0;

    res.json({
      success: true,
      totalCount: total,
      averageRating: total > 0 ? Number(stats.averageRating) : 0,
      processedPercent,
      averageResponseTime: formatAverageResponseTime(stats.avgMinutes, handled)
    });
  } catch (error) {
    console.error('Error fetching public kritik-saran summary:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal memuat ringkasan masukan.',
      error: safeErrorMessage(error)
    });
  }
});

/**
 * GET /api/kritik-saran/public-responses
 * Returns recent public feedback entries that have an admin response or are being handled
 * (omits private email & internal notes)
 */
router.get('/public-responses', async (req, res) => {
  try {
    const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 6));
    const [rows] = await pool.query(
      `SELECT
        id,
        nama_pengirim,
        kategori,
        jenis_masukan,
        rating,
        isi_masukan,
        status,
        tanggapan_admin,
        tanggal_masuk,
        tanggal_selesai
      FROM kritik_saran
      WHERE (tanggapan_admin IS NOT NULL AND TRIM(tanggapan_admin) <> '')
         OR status IN ('Diproses', 'Selesai')
      ORDER BY COALESCE(tanggal_diperbarui, tanggal_masuk) DESC, id DESC
      LIMIT ?`,
      [limit]
    );

    res.json({
      success: true,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching public kritik-saran responses:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal memuat daftar tanggapan masukan.',
      error: safeErrorMessage(error)
    });
  }
});

/**
 * POST /api/kritik-saran
 * Allows public users to submit criticism / suggestion
 */
router.post('/', async (req, res) => {
  try {
    const validation = validatePublicFeedbackPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message
      });
    }
    const {
      finalNama,
      finalEmail,
      finalKategori,
      finalJenis,
      numRating,
      finalIsi
    } = validation.data;

    // Insert into kritik_saran
    const [result] = await pool.query(
      `INSERT INTO kritik_saran 
        (nama_pengirim, email, kategori, jenis_masukan, rating, isi_masukan, status, tanggal_masuk)
       VALUES (?, ?, ?, ?, ?, ?, 'Baru', NOW())`,
      [finalNama, finalEmail, finalKategori, finalJenis, numRating, finalIsi]
    );

    const newId = result.insertId;

    // 3. Insert initial tracking log in kritik_saran_riwayat
    await pool.query(
      `INSERT INTO kritik_saran_riwayat 
        (kritik_saran_id, status_lama, status_baru, catatan, created_at)
       VALUES (?, NULL, 'Baru', 'Masukan dikirimkan oleh pengguna melalui form publik', NOW())`,
      [newId]
    );

    res.status(201).json({
      success: true,
      message: 'Masukan Anda telah berhasil dikirim. Terima kasih telah membantu kami meningkatkan kualitas layanan.',
      id: newId
    });
  } catch (error) {
    console.error('Error submitting kritik-saran:', error);
    res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada server saat menyimpan masukan Anda.',
      error: safeErrorMessage(error)
    });
  }
});

/**
 * Helper to sanitize query parameters (prevents string "undefined" or "null" from filtering out data)
 */
function cleanParam(val) {
  if (val === undefined || val === null) return '';
  const s = String(val).trim();
  if (s === 'undefined' || s === 'null' || s === '') return '';
  return s;
}

/**
 * Normalize status value: accepts 'Baru', 'Belum Ditindaklanjuti', 'Diproses', 'Selesai'
 */
function normalizeStatus(rawStatus) {
  const s = cleanParam(rawStatus);
  if (s === 'Belum Ditindaklanjuti' || s === 'Baru') return 'Baru';
  if (s === 'Diproses') return 'Diproses';
  if (s === 'Selesai') return 'Selesai';
  return 'Baru';
}

// ============================================================================
// ADMIN PROTECTED ENDPOINTS
// ============================================================================

/**
 * GET /api/admin/kritik-saran/statistik
 * Returns admin dashboard statistics: total, kritik, saran, belum ditindaklanjuti
 */
export async function getAdminKritikSaranStats(req, res) {
  try {
    const startDate = cleanParam(req.query.startDate);
    const endDate = cleanParam(req.query.endDate);
    let dateFilter = '';
    const params = [];

    if (startDate && endDate) {
      dateFilter = ' WHERE tanggal_masuk BETWEEN ? AND ?';
      params.push(`${startDate} 00:00:00`, `${endDate} 23:59:59`);
    }

    const query = `
      SELECT 
        COUNT(*) AS totalMasukan,
        COUNT(CASE WHEN jenis_masukan = 'Kritik' THEN 1 END) AS totalKritik,
        COUNT(CASE WHEN jenis_masukan = 'Saran' THEN 1 END) AS totalSaran,
        COUNT(CASE WHEN status IN ('Baru', 'Belum Ditindaklanjuti') OR status IS NULL OR status = '' THEN 1 END) AS belumDitindaklanjuti,
        COUNT(CASE WHEN status = 'Diproses' THEN 1 END) AS totalDiproses,
        COUNT(CASE WHEN status = 'Selesai' THEN 1 END) AS totalSelesai,
        ROUND(COALESCE(AVG(rating), 5), 1) AS rataRataRating
      FROM kritik_saran
      ${dateFilter}
    `;

    const [[stats]] = await pool.query(query, params);

    res.json({
      success: true,
      stats: {
        totalMasukan: Number(stats.totalMasukan) || 0,
        totalKritik: Number(stats.totalKritik) || 0,
        totalSaran: Number(stats.totalSaran) || 0,
        belumDitindaklanjuti: Number(stats.belumDitindaklanjuti) || 0,
        totalDiproses: Number(stats.totalDiproses) || 0,
        totalSelesai: Number(stats.totalSelesai) || 0,
        rataRataRating: Number(stats.rataRataRating) || 5
      }
    });
  } catch (error) {
    console.error('Error fetching admin kritik-saran stats:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil statistik kritik dan saran.',
      error: safeErrorMessage(error)
    });
  }
}

/**
 * GET /api/admin/kritik-saran/export
 * Export filtered kritik dan saran data as CSV
 */
export async function exportAdminKritikSaran(req, res) {
  try {
    const search = cleanParam(req.query.search);
    const kategori = cleanParam(req.query.kategori);
    const jenis = cleanParam(req.query.jenis);
    const status = cleanParam(req.query.status);
    const startDate = cleanParam(req.query.startDate);
    const endDate = cleanParam(req.query.endDate);

    let query = `
      SELECT 
        ks.id,
        ks.tanggal_masuk,
        ks.nama_pengirim,
        ks.email,
        ks.kategori,
        ks.jenis_masukan,
        ks.rating,
        ks.status,
        ks.isi_masukan,
        ks.tanggapan_admin,
        ks.catatan_internal,
        u.nama_lengkap AS admin_penangan,
        ks.tanggal_selesai
      FROM kritik_saran ks
      LEFT JOIN users u ON ks.admin_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (search) {
      query += ` AND (ks.nama_pengirim LIKE ? OR ks.email LIKE ? OR ks.isi_masukan LIKE ?)`;
      const term = `%${escapeLike(search)}%`;
      params.push(term, term, term);
    }
    if (kategori && kategori !== 'Semua Kategori' && kategori !== 'all') {
      const altKat = kategori.includes('&')
        ? kategori.replace('&', 'dan')
        : kategori.replace(/\bdan\b/i, '&');
      query += ` AND (ks.kategori = ? OR ks.kategori = ?)`;
      params.push(kategori, altKat);
    }
    if (jenis && jenis !== 'Semua Jenis' && jenis !== 'all') {
      query += ` AND ks.jenis_masukan = ?`;
      params.push(jenis);
    }
    if (status && status !== 'Semua Status' && status !== 'all') {
      if (status === 'Baru' || status === 'Belum Ditindaklanjuti') {
        query += ` AND ks.status IN ('Baru', 'Belum Ditindaklanjuti')`;
      } else {
        query += ` AND ks.status = ?`;
        params.push(status);
      }
    }
    if (startDate && endDate) {
      query += ` AND ks.tanggal_masuk BETWEEN ? AND ?`;
      params.push(`${startDate} 00:00:00`, `${endDate} 23:59:59`);
    }

    query += ` ORDER BY ks.tanggal_masuk DESC`;

    const [rows] = await pool.query(query, params);

    // Build CSV
    const headers = [
      'No',
      'Tanggal Masuk',
      'Nama Pengirim',
      'Email',
      'Kategori',
      'Jenis Masukan',
      'Rating',
      'Status',
      'Isi Masukan',
      'Tanggapan Admin',
      'Catatan Internal',
      'Admin Penangan',
      'Tanggal Selesai'
    ];

    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '""';
      let raw = String(val);
      if (/^[=+\-@\t\r]/.test(raw)) {
        raw = "'" + raw;
      }
      const str = raw.replace(/"/g, '""');
      return `"${str}"`;
    };

    let csvContent = '\uFEFF'; // UTF-8 BOM
    csvContent += headers.join(',') + '\r\n';

    rows.forEach((row, index) => {
      const line = [
        index + 1,
        escapeCsv(row.tanggal_masuk ? new Date(row.tanggal_masuk).toLocaleString('id-ID') : ''),
        escapeCsv(row.nama_pengirim),
        escapeCsv(row.email || '-'),
        escapeCsv(row.kategori),
        escapeCsv(row.jenis_masukan),
        row.rating,
        escapeCsv(row.status),
        escapeCsv(row.isi_masukan),
        escapeCsv(row.tanggapan_admin || '-'),
        escapeCsv(row.catatan_internal || '-'),
        escapeCsv(row.admin_penangan || '-'),
        escapeCsv(row.tanggal_selesai ? new Date(row.tanggal_selesai).toLocaleString('id-ID') : '-')
      ];
      csvContent += line.join(',') + '\r\n';
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="data_kritik_saran_${new Date().toISOString().slice(0, 10)}.csv"`);
    res.status(200).send(csvContent);
  } catch (error) {
    console.error('Error exporting kritik-saran:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengekspor data kritik dan saran.',
      error: safeErrorMessage(error)
    });
  }
}

/**
 * GET /api/admin/kritik-saran
 * Paginated and filtered list of feedback entries
 */
export async function getAdminKritikSaranList(req, res) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 10));
    const offset = (page - 1) * limit;

    const search = cleanParam(req.query.search);
    const kategori = cleanParam(req.query.kategori);
    const jenis = cleanParam(req.query.jenis);
    const status = cleanParam(req.query.status);
    const startDate = cleanParam(req.query.startDate);
    const endDate = cleanParam(req.query.endDate);
    const sortBy = cleanParam(req.query.sortBy) || 'tanggal_masuk';
    const sortOrder = cleanParam(req.query.sortOrder) || 'DESC';

    let whereSql = ' WHERE 1=1';
    const params = [];

    if (search) {
      whereSql += ` AND (ks.nama_pengirim LIKE ? OR ks.email LIKE ? OR ks.isi_masukan LIKE ?)`;
      const term = `%${escapeLike(search)}%`;
      params.push(term, term, term);
    }

    if (kategori && kategori !== 'Semua Kategori' && kategori !== 'all') {
      const altKat = kategori.includes('&')
        ? kategori.replace('&', 'dan')
        : kategori.replace(/\bdan\b/i, '&');
      whereSql += ` AND (ks.kategori = ? OR ks.kategori = ?)`;
      params.push(kategori, altKat);
    }

    if (jenis && jenis !== 'Semua Jenis' && jenis !== 'all') {
      whereSql += ` AND ks.jenis_masukan = ?`;
      params.push(jenis);
    }

    if (status && status !== 'Semua Status' && status !== 'all') {
      if (status === 'Baru' || status === 'Belum Ditindaklanjuti') {
        whereSql += ` AND ks.status IN ('Baru', 'Belum Ditindaklanjuti')`;
      } else {
        whereSql += ` AND ks.status = ?`;
        params.push(status);
      }
    }

    if (startDate && endDate) {
      whereSql += ` AND ks.tanggal_masuk BETWEEN ? AND ?`;
      params.push(`${startDate} 00:00:00`, `${endDate} 23:59:59`);
    }

    // Total count query
    const countSql = `SELECT COUNT(*) AS total FROM kritik_saran ks ${whereSql}`;
    const [[{ total }]] = await pool.query(countSql, params);

    // List query
    const validSortCols = ['id', 'tanggal_masuk', 'nama_pengirim', 'rating', 'status', 'jenis_masukan', 'kategori'];
    const safeSortCol = validSortCols.includes(sortBy) ? `ks.${sortBy}` : 'ks.tanggal_masuk';
    const safeSortOrder = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const dataSql = `
      SELECT 
        ks.id,
        ks.nama_pengirim,
        ks.email,
        ks.kategori,
        ks.jenis_masukan,
        ks.jenis_masukan AS jenis,
        ks.rating,
        ks.isi_masukan,
        ks.status,
        ks.tanggapan_admin,
        ks.catatan_internal,
        ks.admin_id,
        u.nama_lengkap AS admin_nama,
        ks.tanggal_masuk,
        ks.tanggal_masuk AS tanggal,
        ks.tanggal_diperbarui,
        ks.tanggal_selesai
      FROM kritik_saran ks
      LEFT JOIN users u ON ks.admin_id = u.id
      ${whereSql}
      ORDER BY ${safeSortCol} ${safeSortOrder}, ks.id DESC
      LIMIT ? OFFSET ?
    `;

    const dataParams = [...params, limit, offset];
    const [rows] = await pool.query(dataSql, dataParams);

    res.json({
      success: true,
      data: rows,
      total: Number(total),
      pagination: {
        page,
        limit,
        total: Number(total),
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (error) {
    console.error('Error fetching admin kritik-saran list:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil daftar kritik dan saran.',
      error: safeErrorMessage(error)
    });
  }
}

/**
 * GET /api/admin/kritik-saran/:id
 * Single feedback detail with full history
 */
export async function getAdminKritikSaranDetail(req, res) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID masukan tidak valid.' });
    }

    const [rows] = await pool.query(`
      SELECT 
        ks.id,
        ks.nama_pengirim,
        ks.email,
        ks.kategori,
        ks.jenis_masukan,
        ks.rating,
        ks.isi_masukan,
        ks.status,
        ks.tanggapan_admin,
        ks.catatan_internal,
        ks.admin_id,
        u.nama_lengkap AS admin_nama,
        ks.tanggal_masuk,
        ks.tanggal_diperbarui,
        ks.tanggal_selesai
      FROM kritik_saran ks
      LEFT JOIN users u ON ks.admin_id = u.id
      WHERE ks.id = ?
    `, [id]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data kritik dan saran tidak ditemukan.' });
    }

    const item = rows[0];

    // Fetch tracking history
    const [riwayat] = await pool.query(`
      SELECT 
        id,
        status_lama,
        status_baru,
        catatan,
        admin_id,
        admin_nama,
        created_at
      FROM kritik_saran_riwayat
      WHERE kritik_saran_id = ?
      ORDER BY created_at ASC, id ASC
    `, [id]);

    item.riwayat = riwayat;

    res.json({
      success: true,
      data: item
    });
  } catch (error) {
    console.error('Error fetching kritik-saran detail:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil detail kritik dan saran.',
      error: safeErrorMessage(error)
    });
  }
}

/**
 * PUT /api/admin/kritik-saran/:id/status
 * Update status (Baru -> Diproses -> Selesai) with tracking
 */
export async function updateAdminKritikSaranStatus(req, res) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID masukan tidak valid.' });
    }
    const { status, catatan } = req.body;

    if (!['Baru', 'Diproses', 'Selesai'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status harus salah satu dari: Baru, Diproses, Selesai.'
      });
    }

    // Get current record
    const [currentRows] = await pool.query('SELECT * FROM kritik_saran WHERE id = ?', [id]);
    if (currentRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });
    }
    const current = currentRows[0];
    const statusLama = current.status;

    const isSelesai = status === 'Selesai';
    const tanggalSelesai = isSelesai ? new Date() : (status === 'Baru' ? null : current.tanggal_selesai);

    await pool.query(`
      UPDATE kritik_saran 
      SET 
        status = ?,
        admin_id = ?,
        tanggal_diperbarui = NOW(),
        tanggal_selesai = ?
      WHERE id = ?
    `, [status, req.user?.id || null, tanggalSelesai, id]);

    // Insert history
    await pool.query(`
      INSERT INTO kritik_saran_riwayat 
      (kritik_saran_id, status_lama, status_baru, catatan, admin_id, admin_nama, created_at)
      VALUES (?, ?, ?, ?, ?, ?, NOW())
    `, [
      id,
      statusLama,
      status,
      catatan || `Status diubah dari ${statusLama} menjadi ${status} oleh admin`,
      req.user?.id || null,
      req.user?.nama_lengkap || req.user?.username || 'Admin'
    ]);

    // Log admin activity
    await logActivity({
      userId: req.user?.id || null,
      username: req.user?.nama_lengkap || req.user?.username || 'Admin',
      action: 'UPDATE_STATUS',
      entity: 'kritik_saran',
      entityId: id,
      deskripsi: `Mengubah status masukan #${id} (${current.nama_pengirim}) dari '${statusLama}' ke '${status}'`,
      nilaiSebelum: { status: statusLama },
      nilaiSesudah: { status },
      req
    });

    res.json({
      success: true,
      message: `Status masukan #${id} berhasil diperbarui menjadi '${status}'.`,
      status
    });
  } catch (error) {
    console.error('Error updating status:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal memperbarui status masukan.',
      error: safeErrorMessage(error)
    });
  }
}

/**
 * PUT /api/admin/kritik-saran/:id/tanggapan
 * Save admin response and internal note
 */
export async function updateAdminKritikSaranTanggapan(req, res) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID masukan tidak valid.' });
    }
    const { tanggapan_admin, catatan_internal, status, send_email, sendEmail } = req.body;
    const shouldSendEmail = send_email === true || sendEmail === true;

    const [currentRows] = await pool.query('SELECT * FROM kritik_saran WHERE id = ?', [id]);
    if (currentRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });
    }
    const current = currentRows[0];
    const statusLama = current.status;
    let targetStatus = status && ['Baru', 'Diproses', 'Selesai'].includes(status) ? status : statusLama;
    const finalTanggapan = tanggapan_admin !== undefined
      ? (tanggapan_admin === null ? null : (String(tanggapan_admin).trim() || null))
      : current.tanggapan_admin;
    const finalCatatan = catatan_internal !== undefined
      ? (catatan_internal === null ? null : (String(catatan_internal).trim() || null))
      : current.catatan_internal;

    // Jika admin mulai memberi balasan saat status masih Baru, otomatis naik ke Diproses
    if (finalTanggapan && targetStatus === 'Baru') {
      targetStatus = 'Diproses';
    }

    const tanggalSelesaiInitial = targetStatus === 'Selesai'
      ? (current.tanggal_selesai || new Date())
      : (targetStatus === 'Baru' ? null : current.tanggal_selesai);

    await pool.query(`
      UPDATE kritik_saran 
      SET 
        tanggapan_admin = ?,
        catatan_internal = ?,
        status = ?,
        admin_id = ?,
        tanggal_diperbarui = NOW(),
        tanggal_selesai = ?
      WHERE id = ?
    `, [
      finalTanggapan,
      finalCatatan,
      targetStatus,
      req.user?.id || null,
      tanggalSelesaiInitial,
      id
    ]);

    const emailStatusLabel = finalTanggapan ? 'Selesai' : targetStatus;
    const emailResult = shouldSendEmail
      ? await sendKritikSaranReplyEmail({
          toEmail: current.email,
          toName: current.nama_pengirim,
          kategori: current.kategori,
          jenisMasukan: current.jenis_masukan,
          isiMasukan: current.isi_masukan,
          status: emailStatusLabel,
          tanggapanAdmin: finalTanggapan
        })
      : { sent: false, skipped: true, reason: 'OPTED_OUT' };

    // Begitu email balasan berhasil terkirim ke email user, status otomatis menjadi Selesai
    let finalStatus = targetStatus;
    if (emailResult?.sent && finalStatus !== 'Selesai') {
      finalStatus = 'Selesai';
      await pool.query(`
        UPDATE kritik_saran
        SET status = 'Selesai', tanggal_diperbarui = NOW(), tanggal_selesai = COALESCE(tanggal_selesai, NOW())
        WHERE id = ?
      `, [id]);
    }

    // Record history
    const emailNote = emailResult?.sent ? ` (Email terkirim ke ${current.email}, status otomatis Selesai)` : '';
    const catatanHistory = finalTanggapan
      ? `Admin memberikan tanggapan: "${String(finalTanggapan).slice(0, 100)}..."${emailNote}`
      : `Catatan internal diperbarui oleh admin${emailNote}`;

    await pool.query(`
      INSERT INTO kritik_saran_riwayat 
      (kritik_saran_id, status_lama, status_baru, catatan, admin_id, admin_nama, created_at)
      VALUES (?, ?, ?, ?, ?, ?, NOW())
    `, [
      id,
      statusLama,
      finalStatus,
      catatanHistory,
      req.user?.id || null,
      req.user?.nama_lengkap || req.user?.username || 'Admin'
    ]);

    // Log admin activity
    await logActivity({
      userId: req.user?.id || null,
      username: req.user?.nama_lengkap || req.user?.username || 'Admin',
      action: 'UPDATE',
      entity: 'kritik_saran',
      entityId: id,
      deskripsi: `Menyimpan tanggapan/catatan masukan #${id} (${current.nama_pengirim})${emailNote}`,
      nilaiSebelum: { tanggapan: current.tanggapan_admin, catatan: current.catatan_internal, status: statusLama },
      nilaiSesudah: { tanggapan: finalTanggapan, catatan: finalCatatan, status: finalStatus, emailSent: Boolean(emailResult?.sent) },
      req
    });

    res.json({
      success: true,
      message: 'Tanggapan dan catatan internal berhasil disimpan ke database.',
      tanggapan_admin: finalTanggapan,
      catatan_internal: finalCatatan,
      status: finalStatus,
      emailResult
    });
  } catch (error) {
    console.error('Error saving tanggapan:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal menyimpan tanggapan masukan.',
      error: safeErrorMessage(error)
    });
  }
}

/**
 * POST /api/admin/kritik-saran
 * Create a new feedback entry from Admin Panel (CREATE)
 */
export async function createAdminKritikSaran(req, res) {
  try {
    const {
      nama_pengirim,
      nama,
      email,
      kategori,
      jenis_masukan,
      jenis,
      rating,
      isi_masukan,
      pesan,
      status,
      tanggapan_admin,
      catatan_internal
    } = req.body;

    const finalNama = String(nama_pengirim || nama || '').trim();
    const finalIsi = String(isi_masukan || pesan || '').trim();
    const finalEmail = email && String(email).trim() ? String(email).trim() : null;
    const finalKategori = String(kategori || 'Kualitas & Kelengkapan Data').trim();
    const finalJenis = ['Kritik', 'Saran'].includes(jenis_masukan || jenis)
      ? (jenis_masukan || jenis)
      : 'Saran';
    const numRating = Math.min(5, Math.max(1, Number(rating) || 5));
    const finalStatus = normalizeStatus(status || 'Baru');
    const finalTanggapan = tanggapan_admin && String(tanggapan_admin).trim() ? String(tanggapan_admin).trim() : null;
    const finalCatatan = catatan_internal && String(catatan_internal).trim() ? String(catatan_internal).trim() : null;
    const tanggalSelesai = finalStatus === 'Selesai' ? new Date() : null;

    if (!finalNama || finalNama.length < 2 || finalNama.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Nama pengirim wajib diisi (2–100 karakter).'
      });
    }

    if (!finalIsi || finalIsi.length < 5 || finalIsi.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'Isi masukan wajib diisi (5–2000 karakter).'
      });
    }

    if (finalEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(finalEmail) || finalEmail.length > 150) {
        return res.status(400).json({
          success: false,
          message: 'Format email tidak valid.'
        });
      }
    }

    const [result] = await pool.query(
      `INSERT INTO kritik_saran 
        (nama_pengirim, email, kategori, jenis_masukan, rating, isi_masukan, status, tanggapan_admin, catatan_internal, admin_id, tanggal_masuk, tanggal_diperbarui, tanggal_selesai)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW(), ?)`,
      [
        finalNama,
        finalEmail,
        finalKategori,
        finalJenis,
        numRating,
        finalIsi,
        finalStatus,
        finalTanggapan,
        finalCatatan,
        req.user?.id || null,
        tanggalSelesai
      ]
    );

    const newId = result.insertId;

    await pool.query(
      `INSERT INTO kritik_saran_riwayat 
        (kritik_saran_id, status_lama, status_baru, catatan, admin_id, admin_nama, created_at)
       VALUES (?, NULL, ?, ?, ?, ?, NOW())`,
      [
        newId,
        finalStatus,
        finalTanggapan ? `Masukan ditambahkan oleh admin beserta tanggapan` : 'Masukan ditambahkan melalui Panel Admin',
        req.user?.id || null,
        req.user?.nama_lengkap || req.user?.username || 'Admin'
      ]
    ).catch(e => console.warn('History log warning:', e.message));

    await logActivity({
      userId: req.user?.id || null,
      username: req.user?.nama_lengkap || req.user?.username || 'Admin',
      action: 'CREATE',
      entity: 'kritik_saran',
      entityId: newId,
      deskripsi: `Menambahkan data masukan baru #${newId} (${finalJenis}) dari '${finalNama}'`,
      nilaiSesudah: { id: newId, nama_pengirim: finalNama, kategori: finalKategori, jenis_masukan: finalJenis, status: finalStatus },
      req
    });

    res.status(201).json({
      success: true,
      message: 'Data kritik dan saran berhasil ditambahkan.',
      id: newId
    });
  } catch (error) {
    console.error('Error creating kritik-saran:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal menambahkan data kritik dan saran.',
      error: safeErrorMessage(error)
    });
  }
}

/**
 * PUT /api/admin/kritik-saran/:id
 * Full update of a feedback entry (fields + status + admin response) (UPDATE)
 */
export async function updateAdminKritikSaran(req, res) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID masukan tidak valid.' });
    }

    const [currentRows] = await pool.query('SELECT * FROM kritik_saran WHERE id = ?', [id]);
    if (currentRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });
    }
    const current = currentRows[0];
    const statusLama = current.status;

    const {
      nama_pengirim,
      nama,
      email,
      kategori,
      jenis_masukan,
      jenis,
      rating,
      isi_masukan,
      pesan,
      status,
      tanggapan_admin,
      catatan_internal,
      send_email,
      sendEmail
    } = req.body;
    const shouldSendEmail = send_email === true || sendEmail === true;

    const cleanNullableString = (v) => {
      if (v === null || v === undefined) return null;
      const trimmed = String(v).trim();
      if (!trimmed || trimmed.toLowerCase() === 'null') return null;
      return trimmed;
    };

    const finalNama = (nama_pengirim ?? nama) !== undefined
      ? String(nama_pengirim ?? nama).trim()
      : current.nama_pengirim;
    const finalEmail = email !== undefined
      ? cleanNullableString(email)
      : cleanNullableString(current.email);
    const finalKategori = kategori !== undefined && String(kategori).trim()
      ? String(kategori).trim()
      : current.kategori;
    const rawJenis = jenis_masukan ?? jenis;
    const finalJenis = rawJenis !== undefined && ['Kritik', 'Saran'].includes(rawJenis)
      ? rawJenis
      : current.jenis_masukan;
    const finalRating = rating !== undefined
      ? Math.min(5, Math.max(1, Number(rating) || current.rating))
      : current.rating;
    const finalIsi = (isi_masukan ?? pesan) !== undefined
      ? String(isi_masukan ?? pesan).trim()
      : current.isi_masukan;
    const rawStatus = status !== undefined
      ? normalizeStatus(status)
      : current.status;
    const finalTanggapan = tanggapan_admin !== undefined
      ? cleanNullableString(tanggapan_admin)
      : cleanNullableString(current.tanggapan_admin);
    const finalCatatan = catatan_internal !== undefined
      ? cleanNullableString(catatan_internal)
      : cleanNullableString(current.catatan_internal);
    const hasNewReply = Boolean(finalTanggapan && finalTanggapan !== cleanNullableString(current.tanggapan_admin));
    let finalStatus = (hasNewReply && rawStatus === 'Baru') ? 'Diproses' : rawStatus;

    if (!finalNama || finalNama.length < 2) {
      return res.status(400).json({ success: false, message: 'Nama pengirim minimal 2 karakter.' });
    }
    if (!finalIsi || finalIsi.length < 5) {
      return res.status(400).json({ success: false, message: 'Isi masukan minimal 5 karakter.' });
    }

    const tanggalSelesai = finalStatus === 'Selesai'
      ? (current.tanggal_selesai || new Date())
      : (finalStatus === 'Baru' ? null : current.tanggal_selesai);

    await pool.query(
      `UPDATE kritik_saran
       SET
         nama_pengirim = ?,
         email = ?,
         kategori = ?,
         jenis_masukan = ?,
         rating = ?,
         isi_masukan = ?,
         status = ?,
         tanggapan_admin = ?,
         catatan_internal = ?,
         admin_id = ?,
         tanggal_diperbarui = NOW(),
         tanggal_selesai = ?
       WHERE id = ?`,
      [
        finalNama,
        finalEmail,
        finalKategori,
        finalJenis,
        finalRating,
        finalIsi,
        finalStatus,
        finalTanggapan,
        finalCatatan,
        req.user?.id || null,
        tanggalSelesai,
        id
      ]
    );

    const emailStatusLabel = finalTanggapan ? 'Selesai' : finalStatus;
    const emailResult = shouldSendEmail
      ? await sendKritikSaranReplyEmail({
          toEmail: finalEmail,
          toName: finalNama,
          kategori: finalKategori,
          jenisMasukan: finalJenis,
          isiMasukan: finalIsi,
          status: emailStatusLabel,
          tanggapanAdmin: finalTanggapan
        })
      : { sent: false, skipped: true, reason: 'OPTED_OUT' };

    if (emailResult?.sent && finalStatus !== 'Selesai') {
      finalStatus = 'Selesai';
      await pool.query(
        `UPDATE kritik_saran
         SET status = 'Selesai', tanggal_diperbarui = NOW(), tanggal_selesai = COALESCE(tanggal_selesai, NOW())
         WHERE id = ?`,
        [id]
      );
    }

    const statusChanged = statusLama !== finalStatus;
    const emailNote = emailResult?.sent ? ` (Email terkirim ke ${finalEmail}, status otomatis Selesai)` : '';
    const catatanRiwayat = finalTanggapan && finalTanggapan !== current.tanggapan_admin
      ? `Admin memperbarui data & memberikan tanggapan: "${finalTanggapan.slice(0, 100)}"${emailNote}`
      : statusChanged
      ? `Status diubah dari ${statusLama} menjadi ${finalStatus} oleh admin${emailNote}`
      : `Data masukan diperbarui oleh admin${emailNote}`;

    await pool.query(
      `INSERT INTO kritik_saran_riwayat
       (kritik_saran_id, status_lama, status_baru, catatan, admin_id, admin_nama, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW())`,
      [
        id,
        statusLama,
        finalStatus,
        catatanRiwayat,
        req.user?.id || null,
        req.user?.nama_lengkap || req.user?.username || 'Admin'
      ]
    ).catch(e => console.warn('History log warning:', e.message));

    await logActivity({
      userId: req.user?.id || null,
      username: req.user?.nama_lengkap || req.user?.username || 'Admin',
      action: 'UPDATE',
      entity: 'kritik_saran',
      entityId: id,
      deskripsi: `Memperbarui masukan #${id} (${finalNama}) — Status: ${finalStatus}`,
      nilaiSebelum: {
        nama_pengirim: current.nama_pengirim,
        kategori: current.kategori,
        jenis_masukan: current.jenis_masukan,
        rating: current.rating,
        status: statusLama,
        tanggapan_admin: current.tanggapan_admin
      },
      nilaiSesudah: {
        nama_pengirim: finalNama,
        kategori: finalKategori,
        jenis_masukan: finalJenis,
        rating: finalRating,
        status: finalStatus,
        tanggapan_admin: finalTanggapan
      },
      req
    });

    res.json({
      success: true,
      message: `Data masukan #${id} berhasil diperbarui.`,
      data: {
        id,
        nama_pengirim: finalNama,
        email: finalEmail,
        kategori: finalKategori,
        jenis_masukan: finalJenis,
        rating: finalRating,
        isi_masukan: finalIsi,
        status: finalStatus,
        tanggapan_admin: finalTanggapan,
        catatan_internal: finalCatatan
      },
      emailResult
    });
  } catch (error) {
    console.error('Error updating kritik-saran:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal memperbarui data kritik dan saran.',
      error: safeErrorMessage(error)
    });
  }
}

/**
 * DELETE /api/admin/kritik-saran/:id
 * Delete a feedback item
 */
export async function deleteAdminKritikSaran(req, res) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'ID masukan tidak valid.' });
    }
    const [currentRows] = await pool.query('SELECT * FROM kritik_saran WHERE id = ?', [id]);
    if (currentRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });
    }
    const current = currentRows[0];

    await pool.query('DELETE FROM kritik_saran_riwayat WHERE kritik_saran_id = ?', [id]).catch(() => {});
    await pool.query('DELETE FROM kritik_saran WHERE id = ?', [id]);

    await logActivity({
      userId: req.user?.id || null,
      username: req.user?.nama_lengkap || req.user?.username || 'Admin',
      action: 'DELETE',
      entity: 'kritik_saran',
      entityId: id,
      deskripsi: `Menghapus masukan #${id} dari pengirim '${current.nama_pengirim}'`,
      nilaiSebelum: current,
      req
    });

    res.json({
      success: true,
      message: `Data kritik dan saran #${id} (${current.nama_pengirim}) berhasil dihapus.`
    });
  } catch (error) {
    console.error('Error deleting kritik-saran:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal menghapus data kritik dan saran.',
      error: safeErrorMessage(error)
    });
  }
}

export default router;

