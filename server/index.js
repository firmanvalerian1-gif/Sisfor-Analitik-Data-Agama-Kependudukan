// server/index.js
import './config/dbConfig.js';
import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import cookieParser from 'cookie-parser';

import pool from './db.js';
import authRoutes from './routes/authRoutes.js';
import publicRoutes, { getPublicRumahIbadah, getPublicPenduduk, postPublicFeedback } from './routes/publicRoutes.js';
import kritikSaranRoutes from './routes/kritikSaranRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import importRoutes from './routes/importRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const IS_PROD = process.env.NODE_ENV === 'production';

if (IS_PROD && (!process.env.JWT_SECRET || !process.env.COOKIE_SECRET)) {
  throw new Error('[FATAL] JWT_SECRET dan COOKIE_SECRET wajib diatur pada environment production!');
}

// Disable X-Powered-By header and trust first reverse proxy
app.disable('x-powered-by');
app.set('trust proxy', 1);

// HTTP Security Headers (termasuk CSP & HSTS HTTPS di production)
const cspDirectives = [
  "default-src 'self'",
  IS_PROD ? "script-src 'self'" : "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.tile.openstreetmap.org",
  IS_PROD ? "connect-src 'self'" : "connect-src 'self' http://localhost:* ws://localhost:* http://127.0.0.1:* ws://127.0.0.1:*",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'"
].join('; ');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader('Content-Security-Policy', cspDirectives);
  if (IS_PROD && (req.secure || req.headers['x-forwarded-proto'] === 'https')) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Lightweight in-memory rate limiter for auth & public form endpoints
function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      if (hits.size > 5000) {
        for (const [k, v] of hits.entries()) {
          if (now > v.resetAt) hits.delete(k);
        }
      }
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({ success: false, message });
    }
    return next();
  };
}

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Terlalu banyak percobaan login dari IP Anda. Coba lagi dalam beberapa menit.'
});

const publicSubmitLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Terlalu banyak pengiriman masukan dalam waktu singkat. Silakan coba lagi nanti.'
});

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
  : null;

const devAllowedOrigins = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3001',
  'http://127.0.0.1:3001'
]);

const corsOriginSetting = allowedOrigins && allowedOrigins.length > 0
  ? allowedOrigins
  : (IS_PROD ? false : Array.from(devAllowedOrigins));

// Middleware
app.use(cors({
  origin: corsOriginSetting,
  credentials: true
}));
app.use(cookieParser(process.env.COOKIE_SECRET || 'kemenag_cookie_secret_key_2026_secure'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Origin verification for state-changing API requests (CSRF defense-in-depth)
const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
app.use('/api', (req, res, next) => {
  if (!STATE_CHANGING_METHODS.has(req.method)) return next();
  const origin = req.headers.origin;
  if (!origin) return next();

  try {
    const parsedOrigin = new URL(origin);
    const reqHost = req.get('host');
    const isSameHost = reqHost && parsedOrigin.host === reqHost;
    const isConfiguredAllowed = allowedOrigins && allowedOrigins.includes(origin);
    const isDevAllowed = !IS_PROD && devAllowedOrigins.has(origin);

    if (isSameHost || isConfiguredAllowed || isDevAllowed) {
      return next();
    }
  } catch {
    // Invalid Origin header falls through to 403
  }

  return res.status(403).json({
    success: false,
    message: 'Permintaan ditolak oleh kebijakan keamanan Origin (CSRF).'
  });
});

app.post('/api/auth/login', loginLimiter);
app.post('/api/auth/forgot-password', loginLimiter);
app.post('/api/kritik-saran', publicSubmitLimiter);
app.post('/api/feedback', publicSubmitLimiter);

// Health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    console.error('Health check DB error:', error);
    res.status(500).json({
      status: 'error',
      message: IS_PROD ? 'Database connection failed.' : error.message
    });
  }
});

// Auth Routes: /api/auth/*
app.use('/api/auth', authRoutes);

// Public Routes: /api/public/*
app.use('/api/public', publicRoutes);

// Kritik dan Saran Public Endpoints: /api/kritik-saran/*
app.use('/api/kritik-saran', kritikSaranRoutes);

// Backward Compatibility Aliases for Public Frontend:
app.get('/api/rumah-ibadah', getPublicRumahIbadah);
app.get('/api/penduduk', getPublicPenduduk);
app.post('/api/feedback', postPublicFeedback);

// Admin Import Routes: /api/admin/import/*
app.use('/api/admin/import', importRoutes);

// Admin Protected Routes: /api/admin/*
app.use('/api/admin', adminRoutes);

// Global 404 handler specifically for unmatched /api/* endpoints
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint tidak ditemukan: ${req.method} ${req.originalUrl}`
  });
});

// Serve built React frontend (dist/) when available for single-server production hosting
const distDir = path.resolve(__dirname, '..', 'dist');
const distIndexPath = path.join(distDir, 'index.html');
if (fs.existsSync(distIndexPath)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res) => {
    res.sendFile(distIndexPath);
  });
}

// Global Error Handler
app.use((err, req, res, _next) => {
  console.error('Unhandled server error:', err);
  const isProd = process.env.NODE_ENV === 'production';
  res.status(err.status || 500).json({
    success: false,
    message: isProd && (!err.status || err.status >= 500)
      ? 'Terjadi kesalahan internal server.'
      : (err.message || 'Terjadi kesalahan internal server.')
  });
});

// Global 404 fallback when dist/ has not been built
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint tidak ditemukan: ${req.method} ${req.originalUrl}`
  });
});

// Start server locally
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
  });
}

export default app;

