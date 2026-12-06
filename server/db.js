// server/db.js
import mysql from 'mysql2/promise';
import { getDbConfig } from './config/dbConfig.js';

// Create connection pool using validated environment configuration (with optional cloud DB_SSL / DATABASE_URL)
export const pool = mysql.createPool(getDbConfig({ pool: true }));

export default pool;
