// server/services/logService.js
import pool from '../db.js';

/**
 * Log an administrative activity to the activity_logs table
 * @param {Object} params
 * @param {number|null} params.userId
 * @param {string} params.username
 * @param {string} params.action - LOGIN, LOGIN_FAILED, LOGOUT, CHANGE_PASSWORD, CREATE, UPDATE, DELETE, IMPORT_CSV
 * @param {string} params.entity - auth, penduduk, rumah_ibadah, provinsi, master_agama, master_jenis, master_periode, master_sumber, users
 * @param {string|number|null} params.entityId
 * @param {string} params.deskripsi
 * @param {any} [params.nilaiSebelum]
 * @param {any} [params.nilaiSesudah]
 * @param {import('express').Request} [params.req]
 */
export async function logActivity({
  userId = null,
  username = 'Sistem',
  action,
  entity,
  entityId = null,
  deskripsi,
  nilaiSebelum = null,
  nilaiSesudah = null,
  req = null
}) {
  try {
    let ipAddress = '127.0.0.1';
    if (req) {
      ipAddress =
        req.ip ||
        req.socket?.remoteAddress ||
        '127.0.0.1';
    }

    const query = `
      INSERT INTO activity_logs 
      (user_id, username, action, entity, entity_id, deskripsi, nilai_sebelum, nilai_sesudah, ip_address, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
    `;

    const values = [
      userId,
      username,
      action,
      entity,
      entityId !== null ? String(entityId) : null,
      deskripsi,
      nilaiSebelum !== null && nilaiSebelum !== undefined ? JSON.stringify(nilaiSebelum) : null,
      nilaiSesudah !== null && nilaiSesudah !== undefined ? JSON.stringify(nilaiSesudah) : null,
      ipAddress
    ];

    await pool.query(query, values);
  } catch (err) {
    console.error('Failed to write activity log:', err.message);
  }
}
