// server/db.js
import mysql from 'mysql2/promise';
import { getDbConfig } from './config/dbConfig.js';

// Create connection pool using validated environment configuration (with optional cloud DB_SSL / DATABASE_URL)
export const pool = mysql.createPool(getDbConfig({ pool: true }));

const CONNECTION_LIMIT_CODES = new Set([
  'ER_TOO_MANY_USER_CONNECTIONS',
  'ER_USER_LIMIT_REACHED',
  'ER_CON_COUNT_ERROR',
  'ECONNREFUSED'
]);
const CONNECTION_LIMIT_ERRNOS = new Set([1040, 1203, 1226]);
const SOCKET_DROP_CODES = new Set([
  'ECONNRESET',
  'PROTOCOL_CONNECTION_LOST',
  'ETIMEDOUT',
  'EPIPE',
  'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR'
]);

function extractSqlText(sqlOrOptions) {
  if (typeof sqlOrOptions === 'string') return sqlOrOptions;
  if (sqlOrOptions && typeof sqlOrOptions.sql === 'string') return sqlOrOptions.sql;
  return '';
}

function isReadOnlySql(sql) {
  return /^\s*(SELECT|WITH|SHOW)\b/i.test(sql);
}

function isRetryablePoolError(err, allowSocketDropRetry) {
  if (!err) return false;
  if (CONNECTION_LIMIT_CODES.has(err.code) || CONNECTION_LIMIT_ERRNOS.has(err.errno)) {
    return true;
  }
  return allowSocketDropRetry && SOCKET_DROP_CODES.has(err.code);
}

async function runWithTransientRetry(fn, { allowSocketDropRetry = false, maxRetries = 3 } = {}) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= maxRetries || !isRetryablePoolError(err, allowSocketDropRetry)) {
        throw err;
      }
      attempt += 1;
      const delayMs = 150 * attempt + Math.floor(Math.random() * 120);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

const originalQuery = pool.query.bind(pool);
const originalExecute = pool.execute.bind(pool);
const originalGetConnection = pool.getConnection.bind(pool);

pool.query = (sql, values) =>
  runWithTransientRetry(
    () => (values !== undefined ? originalQuery(sql, values) : originalQuery(sql)),
    { allowSocketDropRetry: isReadOnlySql(extractSqlText(sql)) }
  );

pool.execute = (sql, values) =>
  runWithTransientRetry(
    () => (values !== undefined ? originalExecute(sql, values) : originalExecute(sql)),
    { allowSocketDropRetry: isReadOnlySql(extractSqlText(sql)) }
  );

pool.getConnection = () =>
  runWithTransientRetry(() => originalGetConnection(), { allowSocketDropRetry: false });

export default pool;
