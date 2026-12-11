// server/routes/importRoutes.js
import express from 'express';
import multer from 'multer';
import pool from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { logActivity } from '../services/logService.js';
import { safeErrorMessage } from '../utils/httpHelpers.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

router.use(requireAuth);
router.use(requireAdmin);

/**
 * Normalize whitespace/punctuation for flexible master lookups
 */
function normalizeTextKey(val) {
  return String(val ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Parse integer count safely, accepting Indonesian/US thousand separators (e.g. 154.200 or 154,200)
 */
function parseIntegerCount(rawVal) {
  const s = String(rawVal ?? '').trim();
  if (!s) return NaN;
  let normalized = s;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    normalized = s.replace(/\./g, '');
  } else if (/^\d{1,3}(,\d{3})+$/.test(s)) {
    normalized = s.replace(/,/g, '');
  }
  if (!/^\d+$/.test(normalized)) return NaN;
  const parsed = Number.parseInt(normalized, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 2147483647) return NaN;
  return parsed;
}

/**
 * Helper to parse CSV string into array of objects handling commas or semicolons and quotes
 */
function parseCSV(buffer) {
  const content = buffer.toString('utf-8').replace(/^\uFEFF/, ''); // Strip BOM
  let lines = content.split(/\r?\n/).filter(line => line.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  // Support optional Excel "sep=;" or "sep=," directive on the first line
  let forcedDelimiter = null;
  const sepMatch = lines[0].trim().match(/^sep\s*=\s*([,;\t])$/i);
  if (sepMatch) {
    forcedDelimiter = sepMatch[1];
    lines = lines.slice(1);
    if (lines.length === 0) return { headers: [], rows: [] };
  }

  // Detect delimiter (, or ; or \t)
  const headerLine = lines[0];
  const commaCount = (headerLine.match(/,/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const tabCount = (headerLine.match(/\t/g) || []).length;
  const delimiter = forcedDelimiter || (
    semiCount > commaCount && semiCount >= tabCount
      ? ';'
      : tabCount > commaCount && tabCount > semiCount
        ? '\t'
        : ','
  );

  function splitLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === delimiter && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  }

  const rawHeaders = splitLine(lines[0]).map(h =>
    h.replace(/^\uFEFF/, '').replace(/^["']|["']$/g, '').trim().toLowerCase().replace(/\s+/g, ' ')
  );
  const rows = [];

  for (let i = 1; i < lines.length; i++) {
    const rawValues = splitLine(lines[i]).map(v => v.replace(/^["']|["']$/g, '').trim());
    if (rawValues.every(v => v === '')) continue; // Skip empty row
    const rowObj = {};
    rawHeaders.forEach((header, index) => {
      rowObj[header] = rawValues[index] !== undefined ? rawValues[index] : '';
    });
    rows.push({ rowNumber: i + 1, data: rowObj });
  }

  return { headers: rawHeaders, rows };
}

function validateCsvHeaders(headers, targetType) {
  const hSet = new Set(headers.map(h => normalizeTextKey(h).replace(/_/g, ' ')));
  const hasAny = (candidates) => candidates.some(c => hSet.has(c.replace(/_/g, ' ')));
  const missing = [];

  if (!hasAny(['tahun', 'tahun data', 'periode'])) missing.push('tahun');
  if (!hasAny(['kode_wilayah', 'kode wilayah', 'kode', 'provinsi', 'nama provinsi'])) {
    missing.push('kode_wilayah / provinsi');
  }
  if (!hasAny(['agama'])) missing.push('agama');
  if (targetType === 'rumah_ibadah' && !hasAny(['jenis', 'jenis rumah ibadah'])) {
    missing.push('jenis');
  }
  if (!hasAny(['jumlah', 'jumlah penduduk', 'jumlah rumah ibadah'])) missing.push('jumlah');

  return missing;
}

/**
 * Validates and normalizes candidate import rows against master tables & existing DB records.
 */
async function evaluateImportRows(rawRows, targetType, db = pool) {
  const [provinces] = await db.query('SELECT kode_wilayah, nama FROM provinsi');
  const provByCode = new Map(provinces.map((p) => [String(p.kode_wilayah), p.nama]));
  const provByName = new Map();
  provinces.forEach((p) => {
    const k = normalizeTextKey(p.nama);
    provByName.set(k, String(p.kode_wilayah));
    provByName.set(k.replace(/\./g, ''), String(p.kode_wilayah));
    if (k.startsWith('kep. ')) {
      provByName.set(k.replace(/^kep\.\s*/, 'kepulauan '), String(p.kode_wilayah));
    }
    if (k.startsWith('kepulauan ')) {
      provByName.set(k.replace(/^kepulauan\s+/, 'kep. '), String(p.kode_wilayah));
    }
  });
  // Common province shorthands
  if (provByCode.has('11')) provByName.set('nanggroe aceh darussalam', '11');
  if (provByCode.has('31')) provByName.set('jakarta', '31');
  if (provByCode.has('34')) {
    provByName.set('yogyakarta', '34');
    provByName.set('d.i. yogyakarta', '34');
    provByName.set('daerah istimewa yogyakarta', '34');
  }

  const [agamas] = await db.query('SELECT nama, slug FROM master_agama');
  const agamaByLower = new Map();
  agamas.forEach((a) => {
    agamaByLower.set(normalizeTextKey(a.nama), a.nama);
    if (a.slug) agamaByLower.set(normalizeTextKey(a.slug), a.nama);
  });
  // Helpful aliases matching master_agama canonical names (required by MySQL FK)
  const addAgamaAlias = (alias, canonicalCandidates) => {
    const match = canonicalCandidates.find(c => agamaByLower.has(normalizeTextKey(c)));
    if (match) agamaByLower.set(normalizeTextKey(alias), agamaByLower.get(normalizeTextKey(match)));
  };
  addAgamaAlias('katolik', ['Kristen Katolik', 'Katolik']);
  addAgamaAlias('kristen protestan', ['Kristen']);
  addAgamaAlias('protestan', ['Kristen']);
  addAgamaAlias('budha', ['Buddha']);
  addAgamaAlias('khonghucu', ['Konghucu']);
  addAgamaAlias('kong hu cu', ['Konghucu']);

  const [jenisRows] = targetType === 'rumah_ibadah'
    ? await db.query('SELECT agama, jenis FROM master_jenis_rumah_ibadah')
    : [[]];
  const jenisMasterByLower = new Map(
    jenisRows.map((j) => [normalizeTextKey(j.jenis), { jenis: j.jenis, agama: j.agama }])
  );

  let existingSet;
  if (targetType === 'penduduk') {
    const [existing] = await db.query("SELECT CONCAT(tahun, '_', kode_wilayah, '_', LOWER(agama)) as k FROM penduduk");
    existingSet = new Set(existing.map((e) => e.k));
  } else {
    const [existing] = await db.query("SELECT CONCAT(tahun, '_', kode_wilayah, '_', LOWER(agama), '_', LOWER(jenis)) as k FROM rumah_ibadah");
    existingSet = new Set(existing.map((e) => e.k));
  }

  const seenInFile = new Set();
  const evaluatedRows = [];

  for (let idx = 0; idx < rawRows.length; idx += 1) {
    const r = rawRows[idx] || {};
    const d = r.data || r;
    const rowNumber = Number.isInteger(Number(r.rowNumber)) && Number(r.rowNumber) > 0 ? Number(r.rowNumber) : idx + 2;
    const errors = [];

    // 1. Tahun
    const rawTahun = d.tahun ?? d['tahun data'] ?? d.periode;
    const yr = Number(String(rawTahun ?? '').trim());
    if (rawTahun === undefined || String(rawTahun).trim() === '' || !Number.isInteger(yr) || yr < 1990 || yr > 2050) {
      errors.push(`Tahun tidak valid: "${rawTahun ?? ''}" (harus angka bulat antara 1990-2050)`);
    }

    // 2. Kode Wilayah / Provinsi
    let rawKode = String(d.kode_wilayah ?? d['kode wilayah'] ?? d.kode ?? '').trim();
    const rawProv = String(d.provinsi ?? d['nama provinsi'] ?? '').trim();

    if (!rawKode && rawProv) {
      const normProv = normalizeTextKey(rawProv);
      const matched = provByName.get(normProv) || provByName.get(normProv.replace(/\./g, ''));
      if (matched) {
        rawKode = matched;
      }
    }

    if (!rawKode) {
      errors.push('Kode wilayah atau nama provinsi tidak ditemukan di master provinsi');
    } else if (!provByCode.has(rawKode)) {
      errors.push(`Kode wilayah "${rawKode}" tidak terdaftar di master provinsi`);
    }

    const provName = provByCode.get(rawKode) || rawProv || 'Tidak Diketahui';

    // 3. Agama
    const rawAgamaInput = String(d.agama ?? '').trim();
    const normAgamaInput = normalizeTextKey(rawAgamaInput);
    const matchedAgama = agamaByLower.get(normAgamaInput);
    const rawAgama = matchedAgama || rawAgamaInput;
    if (!rawAgama) {
      errors.push('Kolom agama wajib diisi');
    } else if (agamaByLower.size > 0 && !matchedAgama) {
      errors.push(`Agama "${rawAgamaInput}" tidak dikenali dalam master data agama`);
    }

    // 4. Jenis Rumah Ibadah (only for rumah_ibadah)
    let rawJenis = '';
    if (targetType === 'rumah_ibadah') {
      const rawJenisInput = String(d.jenis ?? d['jenis rumah ibadah'] ?? d['jenis_rumah_ibadah'] ?? '').trim();
      const jenisMatch = jenisMasterByLower.get(normalizeTextKey(rawJenisInput));
      rawJenis = jenisMatch ? jenisMatch.jenis : rawJenisInput;
      if (!rawJenis) {
        errors.push('Kolom jenis rumah ibadah wajib diisi');
      } else if (rawJenis.length > 80) {
        errors.push('Kolom jenis rumah ibadah maksimal 80 karakter');
      } else if (
        jenisMatch &&
        rawAgama &&
        normalizeTextKey(jenisMatch.agama) !== normalizeTextKey(rawAgama)
      ) {
        errors.push(`Jenis "${jenisMatch.jenis}" terdaftar untuk agama "${jenisMatch.agama}", bukan "${rawAgama}"`);
      }
    }

    // 5. Jumlah
    const rawJumlah = d.jumlah !== undefined ? d.jumlah : (d.jumlah_penduduk ?? d.jumlah_rumah_ibadah);
    const jml = parseIntegerCount(rawJumlah);
    if (Number.isNaN(jml)) {
      errors.push(`Jumlah tidak valid: "${rawJumlah ?? ''}" (harus angka bulat positif atau 0)`);
    }

    // 6. Duplicate checking
    const uniqueKey = targetType === 'penduduk'
      ? `${yr}_${rawKode}_${rawAgama.toLowerCase()}`
      : `${yr}_${rawKode}_${rawAgama.toLowerCase()}_${rawJenis.toLowerCase()}`;

    if (errors.length === 0) {
      if (existingSet.has(uniqueKey)) {
        errors.push('Data sudah ada dalam database (duplikat ditolak)');
      } else if (seenInFile.has(uniqueKey)) {
        errors.push('Data duplikat terdeteksi berulang di dalam file CSV ini');
      } else {
        seenInFile.add(uniqueKey);
      }
    }

    evaluatedRows.push({
      rowNumber,
      tahun: Number.isInteger(yr) ? yr : rawTahun,
      kode_wilayah: rawKode,
      provinsi: provName,
      agama: rawAgama,
      ...(targetType === 'rumah_ibadah' ? { jenis: rawJenis } : {}),
      jumlah: Number.isNaN(jml) ? rawJumlah : jml,
      isValid: errors.length === 0,
      errors
    });
  }

  return evaluatedRows;
}

/**
 * Safe multer wrapper so upload errors (e.g. >10MB) return structured 400 JSON
 */
function handleCsvUpload(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'Ukuran file CSV melebihi batas maksimal 10 MB.'
      });
    }
    return res.status(400).json({
      success: false,
      message: err.message || 'Gagal membaca file unggahan CSV.'
    });
  });
}

/**
 * POST /api/admin/import/preview
 */
router.post('/preview', handleCsvUpload, async (req, res) => {
  try {
    const { targetType } = req.body; // 'penduduk' or 'rumah_ibadah'

    if (!targetType || !['penduduk', 'rumah_ibadah'].includes(targetType)) {
      return res.status(400).json({
        success: false,
        message: 'Tipe data target harus ditentukan ("penduduk" atau "rumah_ibadah").'
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'File CSV wajib diunggah.'
      });
    }

    const { headers, rows } = parseCSV(req.file.buffer);

    if (headers.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'File CSV kosong atau tidak memiliki header kolom.'
      });
    }

    const missingHeaders = validateCsvHeaders(headers, targetType);
    if (missingHeaders.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Kolom wajib tidak ditemukan pada header CSV: ${missingHeaders.join(', ')}. Gunakan tombol "Unduh Format Template CSV" sebagai acuan.`
      });
    }

    if (rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'File CSV hanya berisi header dan belum memiliki baris data untuk diimpor.'
      });
    }

    const evaluatedRows = await evaluateImportRows(rows, targetType, pool);
    const validCount = evaluatedRows.filter((r) => r.isValid).length;
    const invalidCount = evaluatedRows.length - validCount;

    res.json({
      success: true,
      fileName: req.file.originalname,
      targetType,
      totalRows: evaluatedRows.length,
      validCount,
      invalidCount,
      rows: evaluatedRows
    });
  } catch (err) {
    console.error('Import preview error:', err);
    res.status(500).json({
      success: false,
      message: safeErrorMessage(err, 'Gagal memproses pratinjau CSV.')
    });
  }
});

/**
 * POST /api/admin/import/commit
 */
router.post('/commit', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { targetType, rows, rollbackOnError = false, fileName = '' } = req.body;
    const safeFileName = String(fileName || '').trim().slice(0, 180) || (
      targetType === 'penduduk' ? 'import_penduduk.csv' : 'import_rumah_ibadah.csv'
    );

    if (!targetType || !['penduduk', 'rumah_ibadah'].includes(targetType) || !Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Tipe target atau data baris import tidak valid.'
      });
    }

    await connection.beginTransaction();

    // Always re-validate every row server-side (never trust client isValid flags)
    const evaluatedRows = await evaluateImportRows(rows, targetType, connection);
    const validRows = evaluatedRows.filter((r) => r.isValid);
    const invalidRows = evaluatedRows.filter((r) => !r.isValid);

    if (rollbackOnError && invalidRows.length > 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Import dibatalkan (Rollback batch): Terdapat ${invalidRows.length} baris bermasalah dan opsi batalkan semua aktif.`
      });
    }

    if (validRows.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Tidak ada baris valid yang dapat disimpan.'
      });
    }

    // Auto-register distinct imported years into master_periode before FK insert
    const importedYears = [...new Set(validRows.map(r => Number(r.tahun)).filter(y => !isNaN(y)))];
    for (const yr of importedYears) {
      await connection.query(
        'INSERT IGNORE INTO master_periode (tahun, status, keterangan) VALUES (?, \'aktif\', ?)',
        [yr, `Periode data statistik tahun ${yr}`]
      );
    }

    const BATCH_SIZE = 500;

    if (targetType === 'penduduk') {
      const insertRows = validRows.map(r => [
        Number(r.tahun),
        String(r.kode_wilayah),
        String(r.agama),
        Number(r.jumlah)
      ]);

      for (let i = 0; i < insertRows.length; i += BATCH_SIZE) {
        const batch = insertRows.slice(i, i + BATCH_SIZE);
        await connection.query(
          'INSERT INTO penduduk (tahun, kode_wilayah, agama, jumlah) VALUES ?',
          [batch]
        );
      }
    } else {
      const insertRows = validRows.map(r => [
        Number(r.tahun),
        String(r.kode_wilayah),
        String(r.agama),
        String(r.jenis),
        Number(r.jumlah)
      ]);

      for (let i = 0; i < insertRows.length; i += BATCH_SIZE) {
        const batch = insertRows.slice(i, i + BATCH_SIZE);
        await connection.query(
          'INSERT INTO rumah_ibadah (tahun, kode_wilayah, agama, jenis, jumlah) VALUES ?',
          [batch]
        );
      }
    }

    await connection.commit();

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'IMPORT_CSV',
      entity: targetType,
      deskripsi: `Import CSV "${safeFileName}" (${targetType === 'penduduk' ? 'Data Penduduk' : 'Data Rumah Ibadah'}): ${validRows.length} baris tersimpan${invalidRows.length > 0 ? `, ${invalidRows.length} baris salah dilewati` : ''}`,
      nilaiSesudah: {
        targetType,
        fileName: safeFileName,
        totalImported: validRows.length,
        skippedErrors: invalidRows.length,
        tahunList: importedYears
      },
      req
    });

    res.json({
      success: true,
      fileName: safeFileName,
      message: `Import file "${safeFileName}" berhasil: ${validRows.length} baris disimpan ke database.${invalidRows.length > 0 ? ` ${invalidRows.length} baris tidak valid dilewati.` : ''}`,
      totalImported: validRows.length,
      skippedErrors: invalidRows.length
    });
  } catch (err) {
    await connection.rollback();
    console.error('Import commit error:', err);
    res.status(500).json({
      success: false,
      message: safeErrorMessage(err, 'Gagal mengeksekusi import data ke database.')
    });
  } finally {
    connection.release();
  }
});

/**
 * GET /api/admin/import/history
 * Returns recent CSV import tracking records from MySQL activity_logs
 */
router.get('/history', async (req, res) => {
  try {
    const { targetType } = req.query;
    const limit = Math.min(50, Math.max(5, parseInt(req.query.limit, 10) || 20));

    let whereClause = "WHERE l.action = 'IMPORT_CSV'";
    const params = [];
    if (targetType && ['penduduk', 'rumah_ibadah'].includes(targetType)) {
      whereClause += ' AND l.entity = ?';
      params.push(targetType);
    }

    const [rows] = await pool.query(
      `SELECT
        l.id,
        l.username,
        COALESCE(NULLIF(u.nama_lengkap, ''), l.username, 'Admin') AS admin_name,
        l.entity AS target_type,
        l.deskripsi,
        l.nilai_sesudah,
        l.created_at
      FROM activity_logs l
      LEFT JOIN users u ON l.user_id = u.id
      ${whereClause}
      ORDER BY l.created_at DESC, l.id DESC
      LIMIT ?`,
      [...params, limit]
    );

    const history = rows.map((row) => {
      let meta = {};
      if (row.nilai_sesudah) {
        if (typeof row.nilai_sesudah === 'string') {
          try {
            meta = JSON.parse(row.nilai_sesudah);
          } catch {
            meta = {};
          }
        } else if (typeof row.nilai_sesudah === 'object') {
          meta = row.nilai_sesudah;
        }
      }
      const target = meta.targetType || row.target_type || 'penduduk';
      const fallbackFileName =
        target === 'rumah_ibadah' ? 'Data Rumah Ibadah (CSV)' : 'Data Penduduk (CSV)';
      return {
        id: row.id,
        fileName: meta.fileName || fallbackFileName,
        targetType: target,
        totalImported: Number(meta.totalImported ?? 0),
        skippedErrors: Number(meta.skippedErrors ?? 0),
        tahunList: Array.isArray(meta.tahunList) ? meta.tahunList : [],
        adminName: row.admin_name || row.username || 'Admin',
        username: row.username || 'admin',
        deskripsi: row.deskripsi,
        createdAt: row.created_at
      };
    });

    res.json({ success: true, data: history });
  } catch (err) {
    console.error('Error fetching import history:', err);
    res.status(500).json({
      success: false,
      message: safeErrorMessage(err, 'Gagal memuat riwayat import CSV.')
    });
  }
});

export default router;
