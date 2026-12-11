// server/routes/authRoutes.js
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../db.js';
import {
  requireAuth,
  JWT_SECRET,
  LEGACY_AUTH_COOKIE,
  getAuthCookieName,
  getRequestedAuthRole
} from '../middleware/auth.js';
import { logActivity } from '../services/logService.js';
import { validatePasswordStrength } from '../utils/httpHelpers.js';

const router = express.Router();
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('kemenag_dummy_timing_guard_2026', 10);

function getCookieOptions(req, includeMaxAge = true) {
  const isHttps = Boolean(
    req?.secure || req?.headers?.['x-forwarded-proto'] === 'https'
  );
  const crossSite = process.env.CROSS_SITE_COOKIES === 'true';
  const secure =
    process.env.COOKIE_SECURE === 'true' || crossSite
      ? true
      : process.env.COOKIE_SECURE === 'false'
        ? false
        : process.env.NODE_ENV === 'production' && isHttps;

  const opts = {
    httpOnly: true,
    secure,
    sameSite: crossSite ? 'none' : 'lax'
  };
  if (includeMaxAge) {
    opts.maxAge = 2 * 60 * 60 * 1000; // 2 jam sesuai PRD
  }
  return opts;
}

/**
 * POST /api/auth/login
 */
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username dan kata sandi wajib diisi.'
      });
    }

    const trimmedUsername = String(username).trim();

    // Query user by username or email
    await ensureProfileColumns();
    const [rows] = await pool.query(
      'SELECT id, username, password, nama_lengkap, role, failed_attempts, locked_until FROM users WHERE username = ? OR email = ? LIMIT 1',
      [trimmedUsername, trimmedUsername]
    );

    if (rows.length === 0) {
      // Constant-time guard against username timing enumeration
      await bcrypt.compare(String(password), DUMMY_PASSWORD_HASH);

      // Record failed attempt
      await logActivity({
        username: trimmedUsername,
        action: 'LOGIN_FAILED',
        entity: 'auth',
        deskripsi: `Percobaan login gagal: Username "${trimmedUsername}" tidak terdaftar.`,
        req
      });

      return res.status(401).json({
        success: false,
        message: 'Username atau kata sandi tidak cocok.'
      });
    }

    const user = rows[0];

    // Check account lockout (15 minutes)
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      const remainingMinutes = Math.max(
        1,
        Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / (60 * 1000))
      );

      await logActivity({
        userId: user.id,
        username: user.username,
        action: 'LOGIN_LOCKED',
        entity: 'auth',
        deskripsi: `Percobaan login pada akun yang sedang terkunci (${remainingMinutes} menit tersisa).`,
        req
      });

      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_LOCKED',
        message: `Akun Anda terkunci karena 5 kali percobaan gagal berturut-turut. Silakan tunggu ${remainingMinutes} menit lagi.`
      });
    }

    // Verify password with bcrypt (with fallback if plain text was inserted directly in MySQL)
    const storedPw = String(user.password || '');
    const isPasswordValid = storedPw.startsWith('$2')
      ? await bcrypt.compare(password, storedPw)
      : password === storedPw;

    if (isPasswordValid && !storedPw.startsWith('$2')) {
      const upgradedHash = await bcrypt.hash(password, 10);
      await pool.query('UPDATE users SET password = ? WHERE id = ?', [upgradedHash, user.id]);
    }

    if (!isPasswordValid) {
      const newFailedAttempts = (user.failed_attempts || 0) + 1;
      let isNowLocked = false;

      if (newFailedAttempts >= 5) {
        // Lock for 15 minutes
        await pool.query(
          'UPDATE users SET failed_attempts = ?, locked_until = DATE_ADD(NOW(), INTERVAL 15 MINUTE) WHERE id = ?',
          [newFailedAttempts, user.id]
        );
        isNowLocked = true;

        await logActivity({
          userId: user.id,
          username: user.username,
          action: 'ACCOUNT_LOCKED',
          entity: 'auth',
          deskripsi: `Akun terkunci otomatis selama 15 menit setelah 5 kali gagal login.`,
          req
        });

        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_LOCKED',
          message: 'Akun Anda terkunci selama 15 menit setelah 5 kali kesalahan kata sandi berturut-turut.'
        });
      } else {
        await pool.query(
          'UPDATE users SET failed_attempts = ? WHERE id = ?',
          [newFailedAttempts, user.id]
        );

        await logActivity({
          userId: user.id,
          username: user.username,
          action: 'LOGIN_FAILED',
          entity: 'auth',
          deskripsi: `Kata sandi salah (Percobaan ke-${newFailedAttempts} dari 5).`,
          req
        });

        return res.status(401).json({
          success: false,
          message: 'Username atau kata sandi tidak cocok.'
        });
      }
    }

    // Password valid: reset failed attempts & locked_until
    await pool.query(
      'UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?',
      [user.id]
    );

    // Generate JWT (2 hours validity)
    const tokenPayload = {
      id: user.id,
      username: user.username,
      nama_lengkap: user.nama_lengkap,
      role: user.role
    };

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '2h' });

    // Set role-scoped httpOnly cookie so Admin and Pimpinan sessions never overwrite each other
    res.clearCookie(LEGACY_AUTH_COOKIE, getCookieOptions(req, false));
    res.cookie(getAuthCookieName(user.role), token, getCookieOptions(req, true));

    // Log successful login
    await logActivity({
      userId: user.id,
      username: user.username,
      action: 'LOGIN',
      entity: 'auth',
      deskripsi: `Pengguna "${user.username}" berhasil masuk ke sistem.`,
      req
    });

    return res.json({
      success: true,
      message: 'Login berhasil.',
      user: {
        id: user.id,
        username: user.username,
        nama_lengkap: user.nama_lengkap,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan internal pada server saat proses login.'
    });
  }
});

/**
 * POST /api/auth/logout
 */
router.post('/logout', async (req, res) => {
  try {
    const requestedRole = getRequestedAuthRole(req);
    const cookies = req.cookies || {};
    const targetCookieName = requestedRole ? getAuthCookieName(requestedRole) : null;
    const token = targetCookieName
      ? cookies[targetCookieName]
      : (cookies.auth_token_admin || cookies.auth_token_pimpinan || cookies[LEGACY_AUTH_COOKIE]);
    let username = 'Pengguna';
    let userId = null;

    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        username = decoded.username;
        userId = decoded.id;
      } catch {
        // Token might be expired, which is fine on logout
      }
    }

    if (targetCookieName) {
      res.clearCookie(targetCookieName, getCookieOptions(req, false));
      res.clearCookie(LEGACY_AUTH_COOKIE, getCookieOptions(req, false));
    } else {
      res.clearCookie('auth_token_admin', getCookieOptions(req, false));
      res.clearCookie('auth_token_pimpinan', getCookieOptions(req, false));
      res.clearCookie(LEGACY_AUTH_COOKIE, getCookieOptions(req, false));
    }

    if (userId) {
      await logActivity({
        userId,
        username,
        action: 'LOGOUT',
        entity: 'auth',
        deskripsi: `Pengguna "${username}" telah keluar (logout).`,
        req
      });
    }

    return res.json({
      success: true,
      message: 'Logout berhasil.'
    });
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat logout.'
    });
  }
});

/**
 * GET /api/auth/me
 */
router.get('/me', requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, username, nama_lengkap, role FROM users WHERE id = ?',
      [req.user.id]
    );
    const dbUser = rows[0] || req.user;
    return res.json({
      success: true,
      user: {
        id: dbUser.id,
        username: dbUser.username,
        nama_lengkap: dbUser.nama_lengkap,
        role: dbUser.role
      }
    });
  } catch (err) {
    return res.json({
      success: true,
      user: {
        id: req.user.id,
        username: req.user.username,
        nama_lengkap: req.user.nama_lengkap,
        role: req.user.role
      }
    });
  }
});

// ============================================================================
// PENGATURAN AKUN (Profil & Preferensi) — tersimpan di tabel `users` MySQL
// ============================================================================

const PROFILE_COLUMNS = [
  { name: 'email', ddl: 'VARCHAR(150) NULL' },
  { name: 'instansi', ddl: 'VARCHAR(150) NULL' },
  { name: 'pref_bahasa', ddl: "VARCHAR(5) NOT NULL DEFAULT 'id'" },
  { name: 'pref_tema', ddl: "VARCHAR(10) NOT NULL DEFAULT 'terang'" },
  { name: 'pref_per_halaman', ddl: 'INT NOT NULL DEFAULT 10' },
  { name: 'recovery_code_hash', ddl: 'VARCHAR(255) NULL' },
  { name: 'recovery_failed_attempts', ddl: 'INT NOT NULL DEFAULT 0' },
  { name: 'recovery_locked_until', ddl: 'DATETIME NULL' }
];

const ALLOWED_BAHASA = ['id', 'en'];
const ALLOWED_TEMA = ['terang', 'gelap'];
const ALLOWED_PER_HALAMAN = [5, 10, 20, 50];

let profileColumnsReady = null;

/**
 * Menambahkan kolom profil/preferensi ke tabel users bila belum ada (idempotent)
 * serta mengisi nilai awal profil Pimpinan & Admin di MySQL bila masih kosong.
 */
function ensureProfileColumns() {
  if (!profileColumnsReady) {
    profileColumnsReady = (async () => {
      const [existing] = await pool.query(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'`
      );
      const have = new Set(existing.map((r) => r.COLUMN_NAME));
      for (const col of PROFILE_COLUMNS) {
        if (!have.has(col.name)) {
          try {
            await pool.query(`ALTER TABLE users ADD COLUMN ${col.name} ${col.ddl}`);
            console.log(`[users] kolom "${col.name}" ditambahkan.`);
          } catch (alterErr) {
            if (alterErr.code === 'ER_DBACCESS_DENIED_ERROR' || alterErr.code === 'ER_SPECIFIC_ACCESS_DENIED_ERROR') {
              console.warn(`[users] Tidak punya hak ALTER TABLE untuk kolom "${col.name}". Jalankan setup_db.js terlebih dahulu.`);
            } else {
              throw alterErr;
            }
          }
        }
      }

      // Backfill default email, instansi, dan nama_lengkap untuk akun pimpinan & admin jika masih NULL/kosong
      await pool.query(
        `UPDATE users
         SET email = COALESCE(NULLIF(TRIM(email), ''), 'pimpinan@kemenag.go.id'),
             instansi = COALESCE(NULLIF(TRIM(instansi), ''), 'Kementerian Agama RI'),
             nama_lengkap = CASE
               WHEN nama_lengkap = 'Pimpinan Analis Kemenag RI' THEN 'Pimpinan Analisis Kemenag RI'
               ELSE nama_lengkap
             END
         WHERE role = 'pimpinan' OR username = 'pimpinan'`
      );

      await pool.query(
        `UPDATE users
         SET email = COALESCE(NULLIF(TRIM(email), ''), 'admin@kemenag.go.id'),
             instansi = COALESCE(NULLIF(TRIM(instansi), ''), 'Kementerian Agama RI')
         WHERE role = 'admin' AND (email IS NULL OR TRIM(email) = '' OR instansi IS NULL OR TRIM(instansi) = '')`
      );

      // Inisialisasi PIN Pemulihan awal (terenkripsi bcrypt) untuk akun admin & pimpinan jika belum diatur
      const defaultAdminPin = process.env.ADMIN_RECOVERY_PIN || (process.env.NODE_ENV !== 'production' ? 'ADM#2026' : '');
      const defaultPimpinanPin = process.env.PIMPINAN_RECOVERY_PIN || (process.env.NODE_ENV !== 'production' ? 'PMP#2026' : '');
      if (defaultAdminPin) {
        const [adminsNeedPin] = await pool.query(
          "SELECT id FROM users WHERE role = 'admin' AND (recovery_code_hash IS NULL OR TRIM(recovery_code_hash) = '')"
        );
        if (adminsNeedPin.length > 0) {
          const adminPinHash = await bcrypt.hash(defaultAdminPin, 10);
          await pool.query(
            "UPDATE users SET recovery_code_hash = ? WHERE role = 'admin' AND (recovery_code_hash IS NULL OR TRIM(recovery_code_hash) = '')",
            [adminPinHash]
          );
        }
      }
      if (defaultPimpinanPin) {
        const [pimpinanNeedPin] = await pool.query(
          "SELECT id FROM users WHERE role = 'pimpinan' AND (recovery_code_hash IS NULL OR TRIM(recovery_code_hash) = '')"
        );
        if (pimpinanNeedPin.length > 0) {
          const pimpinanPinHash = await bcrypt.hash(defaultPimpinanPin, 10);
          await pool.query(
            "UPDATE users SET recovery_code_hash = ? WHERE role = 'pimpinan' AND (recovery_code_hash IS NULL OR TRIM(recovery_code_hash) = '')",
            [pimpinanPinHash]
          );
        }
      }
    })().catch((err) => {
      profileColumnsReady = null; // coba lagi pada request berikutnya
      throw err;
    });
  }
  return profileColumnsReady;
}

async function fetchProfile(userId) {
  await ensureProfileColumns();
  const [rows] = await pool.query(
    `SELECT id, username, nama_lengkap, role, email, instansi,
            pref_bahasa, pref_tema, pref_per_halaman,
            CASE WHEN recovery_code_hash IS NOT NULL AND TRIM(recovery_code_hash) <> '' THEN 1 ELSE 0 END AS has_recovery_pin,
            created_at
     FROM users WHERE id = ?`,
    [userId]
  );
  if (rows.length === 0) return null;
  const u = rows[0];

  const [[lastLogin]] = await pool.query(
    `SELECT MAX(created_at) AS terakhir FROM activity_logs WHERE user_id = ? AND action = 'LOGIN'`,
    [userId]
  );

  return {
    id: u.id,
    username: u.username,
    nama_lengkap: u.nama_lengkap,
    role: u.role,
    email: u.email || '',
    instansi: u.instansi || '',
    has_recovery_pin: Boolean(u.has_recovery_pin),
    last_login: lastLogin?.terakhir || null,
    created_at: u.created_at,
    preferensi: {
      bahasa: ALLOWED_BAHASA.includes(u.pref_bahasa) ? u.pref_bahasa : 'id',
      tema: ALLOWED_TEMA.includes(u.pref_tema) ? u.pref_tema : 'terang',
      perHalaman: ALLOWED_PER_HALAMAN.includes(Number(u.pref_per_halaman))
        ? Number(u.pref_per_halaman)
        : 10
    }
  };
}

/**
 * GET /api/auth/profile
 */
router.get('/profile', requireAuth, async (req, res) => {
  try {
    const profile = await fetchProfile(req.user.id);
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }
    return res.json({ success: true, data: profile });
  } catch (error) {
    console.error('Get profile error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat profil akun.' });
  }
});

/**
 * PUT /api/auth/profile — ubah nama lengkap, email, instansi
 */
router.put('/profile', requireAuth, async (req, res) => {
  try {
    await ensureProfileColumns();
    const namaLengkap = String(req.body.nama_lengkap ?? '').trim();
    const email = String(req.body.email ?? '').trim();
    const instansi = String(req.body.instansi ?? '').trim();

    if (namaLengkap.length < 3 || namaLengkap.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Nama lengkap wajib diisi (3–100 karakter).'
      });
    }
    if (email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email) || email.length > 150) {
        return res.status(400).json({
          success: false,
          message: 'Format email tidak valid.'
        });
      }
    }
    if (instansi.length > 150) {
      return res.status(400).json({
        success: false,
        message: 'Nama instansi maksimal 150 karakter.'
      });
    }

    const before = await fetchProfile(req.user.id);

    await pool.query(
      'UPDATE users SET nama_lengkap = ?, email = ?, instansi = ?, updated_at = NOW() WHERE id = ?',
      [namaLengkap, email || null, instansi || null, req.user.id]
    );

    // Refresh JWT cookie with updated nama_lengkap
    const refreshedToken = jwt.sign(
      {
        id: req.user.id,
        username: req.user.username,
        nama_lengkap: namaLengkap,
        role: req.user.role
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );
    res.cookie(getAuthCookieName(req.user.role), refreshedToken, getCookieOptions(req, true));

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'users',
      entityId: req.user.id,
      deskripsi: `Pengguna "${req.user.username}" memperbarui profil akun.`,
      nilaiSebelum: {
        nama_lengkap: before?.nama_lengkap,
        email: before?.email,
        instansi: before?.instansi
      },
      nilaiSesudah: { nama_lengkap: namaLengkap, email, instansi },
      req
    });

    const profile = await fetchProfile(req.user.id);
    return res.json({
      success: true,
      message: 'Profil akun berhasil diperbarui dan tersimpan di database.',
      data: profile
    });
  } catch (error) {
    console.error('Update profile error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui profil akun.' });
  }
});

/**
 * PUT /api/auth/preferences — bahasa, tema tampilan, jumlah data per halaman
 */
router.put('/preferences', requireAuth, async (req, res) => {
  try {
    await ensureProfileColumns();
    const bahasa = String(req.body.bahasa ?? 'id');
    const tema = String(req.body.tema ?? 'terang');
    const perHalaman = Number(req.body.perHalaman ?? 10);

    if (!ALLOWED_BAHASA.includes(bahasa)) {
      return res.status(400).json({ success: false, message: 'Pilihan bahasa tidak valid.' });
    }
    if (!ALLOWED_TEMA.includes(tema)) {
      return res.status(400).json({ success: false, message: 'Pilihan tema tampilan tidak valid.' });
    }
    if (!ALLOWED_PER_HALAMAN.includes(perHalaman)) {
      return res.status(400).json({ success: false, message: 'Jumlah data per halaman tidak valid.' });
    }

    await pool.query(
      'UPDATE users SET pref_bahasa = ?, pref_tema = ?, pref_per_halaman = ? WHERE id = ?',
      [bahasa, tema, perHalaman, req.user.id]
    );

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE',
      entity: 'users',
      entityId: req.user.id,
      deskripsi: `Pengguna "${req.user.username}" memperbarui preferensi akun (bahasa: ${bahasa}, tema: ${tema}, ${perHalaman} data/halaman).`,
      req
    });

    const profile = await fetchProfile(req.user.id);
    return res.json({
      success: true,
      message: 'Preferensi akun berhasil disimpan.',
      data: profile
    });
  } catch (error) {
    console.error('Update preferences error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan preferensi akun.' });
  }
});

/**
 * POST /api/auth/change-password
 */
router.post('/change-password', requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi saat ini dan kata sandi baru wajib diisi.'
      });
    }

    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      return res.status(400).json({
        success: false,
        message: pwCheck.message
      });
    }

    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Konfirmasi kata sandi tidak cocok.'
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi baru tidak boleh sama dengan kata sandi lama.'
      });
    }

    // Verify current password from database
    const [rows] = await pool.query('SELECT password FROM users WHERE id = ?', [req.user.id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    const storedPw = String(rows[0].password || '');
    const isMatch = storedPw.startsWith('$2')
      ? await bcrypt.compare(currentPassword, storedPw)
      : currentPassword === storedPw;

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi lama yang Anda masukkan salah.'
      });
    }

    // Hash new password and update MySQL database
    const hashedNew = await bcrypt.hash(newPassword, 10);
    await pool.query(
      'UPDATE users SET password = ?, updated_at = NOW() WHERE id = ?',
      [hashedNew, req.user.id]
    );

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'CHANGE_PASSWORD',
      entity: 'users',
      entityId: req.user.id,
      deskripsi: `Pengguna "${req.user.username}" berhasil mengubah kata sandi akun.`,
      req
    });

    return res.json({
      success: true,
      message: 'Kata sandi berhasil diperbarui dan tersimpan di database.'
    });
  } catch (error) {
    console.error('Change password error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui kata sandi.'
    });
  }
});

/**
 * POST /api/auth/forgot-password
 * Reset kata sandi tanpa email menggunakan Username + Peran + PIN Pemulihan (bcrypt hash di MySQL)
 */
router.post('/forgot-password', async (req, res) => {
  try {
    const { username, role, recoveryPin, newPassword, confirmPassword } = req.body;
    const trimmedUsername = String(username || '').trim();
    const requestedRole = String(role || '').trim().toLowerCase();
    const trimmedPin = String(recoveryPin || '').trim();

    if (!trimmedUsername || !trimmedPin || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Username, PIN Pemulihan, dan kata sandi baru wajib diisi.'
      });
    }

    if (requestedRole !== 'admin' && requestedRole !== 'pimpinan') {
      return res.status(400).json({
        success: false,
        message: 'Peran akun harus Admin atau Pimpinan.'
      });
    }

    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      return res.status(400).json({
        success: false,
        message: pwCheck.message
      });
    }

    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Konfirmasi kata sandi tidak cocok dengan kata sandi baru.'
      });
    }

    await ensureProfileColumns();
    const [rows] = await pool.query(
      `SELECT id, username, password, role, recovery_code_hash,
              recovery_failed_attempts, recovery_locked_until
       FROM users
       WHERE username = ?
       LIMIT 1`,
      [trimmedUsername]
    );

    if (rows.length === 0) {
      await bcrypt.compare(trimmedPin, DUMMY_PASSWORD_HASH);
      await logActivity({
        username: trimmedUsername,
        action: 'RESET_PASSWORD_FAILED',
        entity: 'auth',
        deskripsi: `Percobaan reset kata sandi gagal: Username "${trimmedUsername}" (${requestedRole}) tidak terdaftar.`,
        req
      });
      return res.status(400).json({
        success: false,
        message: 'Username, peran akun, atau PIN Pemulihan tidak cocok.'
      });
    }

    const user = rows[0];
    const userRole = String(user.role || '').trim().toLowerCase();

    if (userRole !== requestedRole) {
      await bcrypt.compare(trimmedPin, DUMMY_PASSWORD_HASH);
      await logActivity({
        userId: user.id,
        username: user.username,
        action: 'RESET_PASSWORD_FAILED',
        entity: 'auth',
        deskripsi: `Percobaan reset kata sandi ditolak: "${user.username}" tidak sesuai dengan peran "${requestedRole}".`,
        req
      });
      return res.status(400).json({
        success: false,
        message: 'Username, peran akun, atau PIN Pemulihan tidak cocok.'
      });
    }

    if (user.recovery_locked_until && new Date(user.recovery_locked_until) > new Date()) {
      const remainingMinutes = Math.max(
        1,
        Math.ceil((new Date(user.recovery_locked_until).getTime() - Date.now()) / (60 * 1000))
      );
      await logActivity({
        userId: user.id,
        username: user.username,
        action: 'RECOVERY_LOCKED',
        entity: 'auth',
        deskripsi: `Reset kata sandi diblokir sementara untuk "${user.username}" (${remainingMinutes} menit tersisa).`,
        req
      });
      return res.status(403).json({
        success: false,
        code: 'RECOVERY_LOCKED',
        message: `Fitur reset terkunci sementara karena 5 kali PIN Pemulihan salah. Coba lagi dalam ${remainingMinutes} menit.`
      });
    }

    const storedPinHash = String(user.recovery_code_hash || '');
    if (!storedPinHash) {
      await bcrypt.compare(trimmedPin, DUMMY_PASSWORD_HASH);
      return res.status(400).json({
        success: false,
        message: 'Akun ini belum memiliki PIN Pemulihan. Hubungi Administrator atau atur di Pengaturan Akun.'
      });
    }

    const isPinValid = storedPinHash.startsWith('$2')
      ? await bcrypt.compare(trimmedPin, storedPinHash)
      : trimmedPin === storedPinHash;

    if (!isPinValid) {
      const nextAttempts = Number(user.recovery_failed_attempts || 0) + 1;
      if (nextAttempts >= 5) {
        const lockUntil = new Date(Date.now() + 15 * 60 * 1000);
        await pool.query(
          'UPDATE users SET recovery_failed_attempts = ?, recovery_locked_until = ? WHERE id = ?',
          [nextAttempts, lockUntil, user.id]
        );
        await logActivity({
          userId: user.id,
          username: user.username,
          action: 'RECOVERY_LOCKED',
          entity: 'auth',
          deskripsi: `Reset kata sandi akun "${user.username}" dikunci 15 menit karena 5 kali PIN Pemulihan salah.`,
          req
        });
        return res.status(403).json({
          success: false,
          code: 'RECOVERY_LOCKED',
          message: 'PIN Pemulihan salah 5 kali berturut-turut. Fitur reset dikunci sementara selama 15 menit.'
        });
      }

      await pool.query(
        'UPDATE users SET recovery_failed_attempts = ? WHERE id = ?',
        [nextAttempts, user.id]
      );
      await logActivity({
        userId: user.id,
        username: user.username,
        action: 'RESET_PASSWORD_FAILED',
        entity: 'auth',
        deskripsi: `Percobaan reset kata sandi gagal untuk "${user.username}" (PIN salah ${nextAttempts}/5).`,
        req
      });
      return res.status(400).json({
        success: false,
        message: `PIN Pemulihan tidak cocok. Sisa percobaan: ${5 - nextAttempts} kali.`
      });
    }

    const storedPw = String(user.password || '');
    const isSameAsCurrent = storedPw.startsWith('$2')
      ? await bcrypt.compare(newPassword, storedPw)
      : newPassword === storedPw;

    if (isSameAsCurrent) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi baru harus berbeda dari kata sandi sebelumnya.'
      });
    }

    const hashedNew = await bcrypt.hash(newPassword, 10);
    await pool.query(
      `UPDATE users
       SET password = ?,
           failed_attempts = 0,
           locked_until = NULL,
           recovery_failed_attempts = 0,
           recovery_locked_until = NULL,
           updated_at = NOW()
       WHERE id = ?`,
      [hashedNew, user.id]
    );

    await logActivity({
      userId: user.id,
      username: user.username,
      action: 'RESET_PASSWORD',
      entity: 'users',
      entityId: user.id,
      deskripsi: `Pengguna "${user.username}" (${userRole}) berhasil mereset kata sandi melalui PIN Pemulihan.`,
      req
    });

    return res.json({
      success: true,
      message: `Kata sandi akun "${user.username}" berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.`
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memproses reset kata sandi.'
    });
  }
});

/**
 * PUT /api/auth/recovery-pin
 * Mengatur atau memperbarui PIN Pemulihan akun yang sedang login (Admin / Pimpinan)
 */
router.put('/recovery-pin', requireAuth, async (req, res) => {
  try {
    const { currentPassword, recoveryPin, confirmRecoveryPin } = req.body;
    const pin = String(recoveryPin || '').trim();

    if (!currentPassword || !pin) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi saat ini dan PIN Pemulihan baru wajib diisi.'
      });
    }

    if (pin.length < 6 || pin.length > 32 || /\s/.test(pin)) {
      return res.status(400).json({
        success: false,
        message: 'PIN Pemulihan minimal 6 hingga 32 karakter dan tidak boleh mengandung spasi.'
      });
    }

    if (confirmRecoveryPin !== undefined && pin !== String(confirmRecoveryPin).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Konfirmasi PIN Pemulihan tidak cocok.'
      });
    }

    await ensureProfileColumns();
    const [rows] = await pool.query('SELECT password FROM users WHERE id = ?', [req.user.id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    const storedPw = String(rows[0].password || '');
    const isPwMatch = storedPw.startsWith('$2')
      ? await bcrypt.compare(currentPassword, storedPw)
      : currentPassword === storedPw;

    if (!isPwMatch) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi saat ini salah.'
      });
    }

    const pinHash = await bcrypt.hash(pin, 10);
    await pool.query(
      `UPDATE users
       SET recovery_code_hash = ?,
           recovery_failed_attempts = 0,
           recovery_locked_until = NULL,
           updated_at = NOW()
       WHERE id = ?`,
      [pinHash, req.user.id]
    );

    await logActivity({
      userId: req.user.id,
      username: req.user.username,
      action: 'UPDATE_RECOVERY_PIN',
      entity: 'users',
      entityId: req.user.id,
      deskripsi: `Pengguna "${req.user.username}" memperbarui PIN Pemulihan akun (Lupa Password).`,
      req
    });

    return res.json({
      success: true,
      hasRecoveryPin: true,
      message: 'PIN Pemulihan berhasil disimpan terenkripsi ke database MySQL.'
    });
  } catch (error) {
    console.error('Update recovery PIN error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui PIN Pemulihan.'
    });
  }
});

export default router;
