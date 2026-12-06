// server/routes/publicRoutes.js
import express from 'express';
import pool from '../db.js';
import { getDashboardSnapshot } from '../services/dashboardAnalytics.js';
import { parseOptionalYear, safeErrorMessage, validatePublicFeedbackPayload } from '../utils/httpHelpers.js';

const router = express.Router();

/**
 * Public Handler for rumah-ibadah
 */
export async function getPublicRumahIbadah(req, res) {
  try {
    const { tahun, kode_wilayah, agama } = req.query;
    const parsedTahun = parseOptionalYear(tahun);
    if (!parsedTahun.valid) {
      return res.status(400).json({ success: false, message: 'Parameter tahun tidak valid.' });
    }
    let query = `
      SELECT 
        r.id AS "id",
        r.tahun AS "Tahun",
        r.kode_wilayah AS "Kode Wilayah",
        p.nama AS "Provinsi",
        p.gugus_wilayah AS "gugus_wilayah",
        r.jenis AS "Jenis Rumah Ibadah",
        r.jumlah AS "Jumlah Rumah Ibadah",
        r.agama AS "Agama"
      FROM rumah_ibadah r
      LEFT JOIN provinsi p ON r.kode_wilayah = p.kode_wilayah
      WHERE NOT EXISTS (
        SELECT 1 FROM master_periode mp
        WHERE mp.tahun = r.tahun AND LOWER(COALESCE(mp.status, 'aktif')) <> 'aktif'
      )
    `;
    const params = [];

    if (parsedTahun.year !== undefined) {
      query += ' AND r.tahun = ?';
      params.push(parsedTahun.year);
    }
    if (kode_wilayah) {
      query += ' AND r.kode_wilayah = ?';
      params.push(String(kode_wilayah));
    }
    if (agama) {
      query += ' AND r.agama = ?';
      params.push(String(agama));
    }

    query += ' ORDER BY r.tahun DESC, r.kode_wilayah ASC, r.agama ASC, r.jenis ASC';

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (error) {
    console.error('Error fetching public rumah_ibadah:', error);
    res.status(500).json({
      error: 'Gagal mengambil data rumah ibadah dari database',
      message: safeErrorMessage(error, 'Terjadi kesalahan saat mengambil data rumah ibadah.')
    });
  }
}

/**
 * Public Handler for penduduk
 */
export async function getPublicPenduduk(req, res) {
  try {
    const { tahun, kode_wilayah, agama } = req.query;
    const parsedTahun = parseOptionalYear(tahun);
    if (!parsedTahun.valid) {
      return res.status(400).json({ success: false, message: 'Parameter tahun tidak valid.' });
    }
    let query = `
      SELECT 
        p.id AS "id",
        p.tahun AS "tahun",
        p.kode_wilayah AS "kode_wilayah",
        pr.nama AS "provinsi",
        pr.gugus_wilayah AS "gugus_wilayah",
        p.agama AS "agama",
        p.jumlah AS "jumlah_penduduk"
      FROM penduduk p
      LEFT JOIN provinsi pr ON p.kode_wilayah = pr.kode_wilayah
      WHERE NOT EXISTS (
        SELECT 1 FROM master_periode mp
        WHERE mp.tahun = p.tahun AND LOWER(COALESCE(mp.status, 'aktif')) <> 'aktif'
      )
    `;
    const params = [];

    if (parsedTahun.year !== undefined) {
      query += ' AND p.tahun = ?';
      params.push(parsedTahun.year);
    }
    if (kode_wilayah) {
      query += ' AND p.kode_wilayah = ?';
      params.push(String(kode_wilayah));
    }
    if (agama) {
      query += ' AND p.agama = ?';
      params.push(String(agama));
    }

    query += ' ORDER BY p.tahun DESC, p.kode_wilayah ASC, p.agama ASC';

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (error) {
    console.error('Error fetching public penduduk:', error);
    res.status(500).json({
      error: 'Gagal mengambil data penduduk dari database',
      message: safeErrorMessage(error, 'Terjadi kesalahan saat mengambil data penduduk.')
    });
  }
}

/**
 * Public summary endpoint
 * Menggunakan getDashboardSnapshot() — sumber agregasi yang SAMA dengan
 * /api/admin/dashboard-stats dan /api/admin/pimpinan/summary.
 * Ini memastikan angka total penduduk dan rumah ibadah konsisten di semua dashboard.
 * Mendukung query param ?tahun=YYYY dan ?kode_wilayah=XX
 */
router.get('/summary', async (req, res) => {
  try {
    const tahun = req.query.tahun === undefined ? undefined : Number(req.query.tahun);
    if (tahun !== undefined && !Number.isInteger(tahun)) {
      return res.status(400).json({ error: 'Parameter tahun tidak valid.' });
    }

    const kodeWilayah = req.query.kode_wilayah
      ? String(req.query.kode_wilayah)
      : null;
    const snapshot = await getDashboardSnapshot(pool, { tahun, kodeWilayah, activeOnly: true });
    const [
      [[{ totalProvinsi }]],
      [sumberData],
      [provinsi],
      [agama]
    ] = await Promise.all([
      pool.query('SELECT COUNT(*) AS totalProvinsi FROM provinsi'),
      pool.query('SELECT id, nama, institusi, tahun_rilis, url_dokumen, keterangan FROM master_sumber_data ORDER BY id ASC').catch(() => [[]]),
      pool.query('SELECT kode_wilayah, nama, gugus_wilayah FROM provinsi ORDER BY kode_wilayah ASC').catch(() => [[]]),
      pool.query('SELECT id, nama, slug, keterangan FROM master_agama ORDER BY id ASC').catch(() => [[]])
    ]);

    res.json({
      ...snapshot,
      // Field tambahan di root level untuk kemudahan akses di dataService.js (web publik)
      totalPenduduk: snapshot.summary?.totalPenduduk ?? null,
      totalRumahIbadah: snapshot.summary?.totalRumahIbadah ?? null,
      totalProvinsi: Number(totalProvinsi),
      sumberData,
      provinsi,
      agama,
      kodeWilayah
    });
  } catch (error) {
    console.error('Error fetching public summary:', error);
    res.status(500).json({ error: safeErrorMessage(error, 'Gagal memuat ringkasan data publik.') });
  }
});

router.get('/master', async (req, res) => {
  try {
    const [
      [provinsi],
      [agama],
      [jenisRumahIbadah],
      [periode],
      [sumberData]
    ] = await Promise.all([
      pool.query('SELECT kode_wilayah, nama, gugus_wilayah FROM provinsi ORDER BY kode_wilayah ASC'),
      pool.query('SELECT id, nama, slug, keterangan FROM master_agama ORDER BY id ASC'),
      pool.query('SELECT id, agama, jenis, keterangan FROM master_jenis_rumah_ibadah ORDER BY agama ASC, jenis ASC'),
      pool.query('SELECT id, tahun, status, keterangan FROM master_periode ORDER BY tahun DESC'),
      pool.query('SELECT id, nama, institusi, tahun_rilis, url_dokumen, keterangan FROM master_sumber_data ORDER BY id ASC')
    ]);

    res.json({
      success: true,
      provinsi,
      agama,
      jenisRumahIbadah,
      periode,
      sumberData
    });
  } catch (error) {
    console.error('Error fetching public master data:', error);
    res.status(500).json({ success: false, error: safeErrorMessage(error, 'Gagal memuat data master publik.') });
  }
});

router.get('/rumah-ibadah', getPublicRumahIbadah);
router.get('/penduduk', getPublicPenduduk);

/**
 * Handle public feedback / kritik dan saran
 * Inserts directly into kritik_saran table and logs history so it appears in Admin Panel
 */
export async function postPublicFeedback(req, res) {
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

    // 1. Insert into main kritik_saran table
    const [result] = await pool.query(
      `INSERT INTO kritik_saran 
        (nama_pengirim, email, kategori, jenis_masukan, rating, isi_masukan, status, tanggal_masuk)
       VALUES (?, ?, ?, ?, ?, ?, 'Baru', NOW())`,
      [finalNama, finalEmail, finalKategori, finalJenis, numRating, finalIsi]
    );

    const newId = result.insertId;

    // 2. Insert initial tracking log in kritik_saran_riwayat
    await pool.query(
      `INSERT INTO kritik_saran_riwayat 
        (kritik_saran_id, status_lama, status_baru, catatan, created_at)
       VALUES (?, NULL, 'Baru', 'Masukan dikirimkan oleh pengguna melalui form publik', NOW())`,
      [newId]
    ).catch(e => console.warn('History log warning:', e.message));

    res.json({
      success: true,
      message: 'Kritik dan saran Anda berhasil dikirim. Terima kasih telah membantu kami meningkatkan kualitas layanan!',
      id: newId
    });
  } catch (error) {
    console.error('Error in postPublicFeedback:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal menyimpan kritik dan saran.',
      error: safeErrorMessage(error, 'Gagal menyimpan kritik dan saran.')
    });
  }
}

router.post('/feedback', postPublicFeedback);

export default router;
