// server/middleware/auth.js
import jwt from 'jsonwebtoken';
import '../config/dbConfig.js';
import pool from '../db.js';

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('[FATAL] Environment variable JWT_SECRET wajib diatur pada NODE_ENV=production!');
}

export const JWT_SECRET =
  process.env.JWT_SECRET || 'kemenag_dashboard_admin_jwt_secret_key_2026_super_secure';

/**
 * Middleware to verify JWT from httpOnly cookie or Authorization header
 */
export async function requireAuth(req, res, next) {
  try {
    let token = null;

    // 1. Check httpOnly cookie
    if (req.cookies && req.cookies.auth_token) {
      token = req.cookies.auth_token;
    } 
    // 2. Check Authorization Bearer header
    else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Akses ditolak: Silakan login terlebih dahulu untuk mengakses panel admin.'
      });
    }

    // Verify token
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          code: 'TOKEN_EXPIRED',
          message: 'Sesi Anda telah berakhir (2 jam). Silakan login kembali.'
        });
      }
      return res.status(401).json({
        success: false,
        message: 'Token otentikasi tidak valid.'
      });
    }

    // Check user in database
    const [rows] = await pool.query(
      'SELECT id, username, nama_lengkap, role, failed_attempts, locked_until FROM users WHERE id = ?',
      [decoded.id]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Pengguna tidak ditemukan dalam sistem.'
      });
    }

    const user = rows[0];

    // Check if account is locked
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      const remainingMinutes = Math.ceil((new Date(user.locked_until) - new Date()) / 60000);
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_LOCKED',
        message: `Akun ini terkunci selama ${remainingMinutes} menit lagi karena kegagalan login berulang.`
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('requireAuth middleware error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat memverifikasi sesi otentikasi.'
    });
  }
}

/**
 * Middleware to check if user has admin or pimpinan role
 */
export function requireAdminOrPimpinan(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Silakan login terlebih dahulu.'
    });
  }

  if (req.user.role !== 'admin' && req.user.role !== 'pimpinan') {
    return res.status(403).json({
      success: false,
      message: 'Akses ditolak: Hanya peran Admin atau Pimpinan yang diizinkan mengakses fitur ini.'
    });
  }

  next();
}

/**
 * Middleware to check if user has admin role
 */
export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Silakan login terlebih dahulu.'
    });
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Akses ditolak: Hanya peran Admin yang diizinkan mengakses fitur ini.'
    });
  }

  next();
}
