import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

export const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'instant_mudra_db',
  waitForConnections: true,
  connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT || '4', 10),
  maxIdle: parseInt(process.env.DB_MAX_IDLE || '2', 10),
  idleTimeout: parseInt(process.env.DB_IDLE_TIMEOUT || '300000', 10),
  queueLimit: 0,
  connectTimeout: 25000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  timezone: '+05:30',
});

// Resilient query wrapper with auto-retry on socket/connection drops (ECONNRESET, PROTOCOL_CONNECTION_LOST)
const originalQuery = pool.query.bind(pool);
pool.query = async function (sql, values) {
  try {
    return await originalQuery(sql, values);
  } catch (err) {
    if (
      err.code === 'ECONNRESET' ||
      err.code === 'PROTOCOL_CONNECTION_LOST' ||
      err.code === 'ETIMEDOUT' ||
      err.code === 'EPIPE'
    ) {
      console.warn(`[DB] Transient socket reset (${err.code}). Reconnecting and retrying query...`);
      return await originalQuery(sql, values);
    }
    throw err;
  }
};

/**
 * Resilient query wrapper that executes queries and handles missing tables or columns gracefully
 */
export async function safeQuery(sql, values = [], fallback = []) {
  try {
    const [rows] = await pool.query(sql, values);
    return rows;
  } catch (err) {
    console.warn(`[DB SafeQuery Notice] Query failed (${err.code || err.message}). Returning fallback.`);
    return fallback;
  }
}

export async function testConnection() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = process.env.DB_PORT || '3306';
  const user = process.env.DB_USER || 'root';
  const dbName = process.env.DB_NAME || 'instant_mudra_db';
  const isRemote = host !== '127.0.0.1' && host !== 'localhost';
  const attempts = isRemote ? 3 : 1;

  for (let i = 1; i <= attempts; i++) {
    try {
      const connection = await pool.getConnection();
      console.log(`[DB] Connected successfully to MySQL Database: ${dbName} on ${host}:${port}`);
      connection.release();
      return true;
    } catch (error) {
      const nested = Array.isArray(error?.errors) ? error.errors.map(e => `${e.code || ''}:${e.message || ''}`).join('; ') : '';
      const detail = error?.message || error?.code || nested || String(error);
      console.error(`[DB] Connection error (attempt ${i}/${attempts}, ${user}@${host}:${port}/${dbName}): ${detail}`);
      if (error?.code === 'ER_USER_LIMIT_REACHED' || error?.errno === 1226) {
        break;
      }
      if (i < attempts) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }
  return false;
}

export default pool;
