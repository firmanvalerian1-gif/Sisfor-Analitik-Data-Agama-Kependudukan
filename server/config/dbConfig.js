// server/config/dbConfig.js
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure server/.env is loaded before any route or middleware reads process.env
dotenv.config({ path: path.resolve(__dirname, '../.env') });

function buildSslConfig(sslParam) {
  const mode = (process.env.DB_SSL || sslParam || '').trim().toLowerCase();
  if (!mode || mode === 'false' || mode === '0' || mode === 'disable' || mode === 'disabled') {
    return undefined;
  }
  const rejectEnv = process.env.DB_SSL_REJECT_UNAUTHORIZED;
  const rejectUnauthorized =
    rejectEnv !== undefined
      ? rejectEnv.toLowerCase() !== 'false'
      : mode !== 'skip-verify' && mode !== 'no-verify';

  return { rejectUnauthorized };
}

export function getDbConfig({ pool = false } = {}) {
  let base;
  let urlSsl = '';

  if (process.env.DATABASE_URL) {
    const parsed = new URL(process.env.DATABASE_URL);
    urlSsl = parsed.searchParams.get('ssl') || parsed.searchParams.get('ssl-mode') || '';
    base = {
      host: parsed.hostname || 'localhost',
      port: Number(parsed.port) || 3306,
      user: decodeURIComponent(parsed.username || 'root'),
      password: decodeURIComponent(parsed.password || ''),
      database: parsed.pathname ? parsed.pathname.replace(/^\//, '') : 'db_rumahibadah'
    };
  } else {
    base = {
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'db_rumahibadah',
      port: Number(process.env.DB_PORT) || 3306
    };
  }

  const ssl = buildSslConfig(urlSsl);
  if (ssl) {
    base.ssl = ssl;
  }

  if (pool) {
    // Cloud/shared MySQL hosts often enforce tight max_user_connections; keep
    // per-lambda pool small on Vercel so concurrent serverless invocations stay safe.
    const defaultLimit = process.env.VERCEL ? 2 : 10;
    return {
      ...base,
      waitForConnections: true,
      connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || defaultLimit,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 0,
      timezone: '+07:00'
    };
  }

  return base;
}
