// server/utils/httpHelpers.js

/**
 * Escapes MySQL LIKE wildcard characters (% and _ and \).
 */
export function escapeLike(val) {
  return String(val ?? '').replace(/[\\%_]/g, '\\$&');
}

/**
 * Parses a positive integer ID from route params or query; returns null if invalid.
 */
export function parsePositiveInt(val) {
  if (val === undefined || val === null || val === '') return null;
  if (!/^\d+$/.test(String(val).trim())) return null;
  const n = Number.parseInt(String(val).trim(), 10);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/**
 * Validates an optional year query param; returns { valid: true, year } or { valid: false }.
 */
export function parseOptionalYear(val) {
  if (val === undefined || val === null || val === '') {
    return { valid: true, year: undefined };
  }
  const n = Number(val);
  if (!Number.isInteger(n) || n < 1900 || n > 2100) {
    return { valid: false, year: undefined };
  }
  return { valid: true, year: n };
}

/**
 * Validates password strength for user creation, password change, and admin resets.
 */
export function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return {
      valid: false,
      message: 'Kata sandi minimal harus 8 karakter.'
    };
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return {
      valid: false,
      message: 'Kata sandi maksimal 72 karakter.'
    };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      message: 'Kata sandi wajib mengandung kombinasi huruf dan angka.'
    };
  }
  return { valid: true };
}

/**
 * Validates and normalizes a public kritik & saran submission payload.
 */
export function validatePublicFeedbackPayload(body = {}) {
  const {
    nama_pengirim,
    nama,
    email,
    kategori,
    jenis_masukan,
    jenis,
    rating,
    isi_masukan,
    pesan
  } = body;

  const finalNama = String(nama_pengirim || nama || '').trim();
  const finalIsi = String(isi_masukan || pesan || '').trim();
  const rawEmail = email ? String(email).trim() : '';
  const finalEmail = rawEmail || null;
  const finalKategori = String(kategori || 'Umum').trim().slice(0, 50) || 'Umum';
  const finalJenis = ['Kritik', 'Saran'].includes(jenis_masukan || jenis)
    ? (jenis_masukan || jenis)
    : 'Saran';
  const numRating = rating === undefined || rating === null || rating === ''
    ? 5
    : Number(rating);

  if (!finalNama || finalNama.length < 2) {
    return { valid: false, message: 'Nama lengkap wajib diisi minimal 2 karakter.' };
  }
  if (finalNama.length > 100) {
    return { valid: false, message: 'Nama lengkap maksimal 100 karakter.' };
  }
  if (!finalIsi || finalIsi.length < 5) {
    return { valid: false, message: 'Isi kritik dan saran wajib diisi minimal 5 karakter.' };
  }
  if (finalIsi.length > 2000) {
    return { valid: false, message: 'Isi kritik dan saran maksimal 2000 karakter.' };
  }
  if (finalEmail) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(finalEmail) || finalEmail.length > 150) {
      return { valid: false, message: 'Format email tidak valid atau melebihi 150 karakter.' };
    }
  }
  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    return { valid: false, message: 'Rating wajib berupa angka bulat antara 1 sampai 5.' };
  }

  return {
    valid: true,
    data: {
      finalNama,
      finalEmail,
      finalKategori,
      finalJenis,
      numRating,
      finalIsi
    }
  };
}

/**
 * Hides raw database / internal error strings in production responses.
 */
export function safeErrorMessage(err, fallback = 'Terjadi kesalahan internal server.') {
  if (process.env.NODE_ENV === 'production') {
    return fallback;
  }
  return err?.message || fallback;
}
