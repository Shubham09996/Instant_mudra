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
  connectionLimit: 15,
  maxIdle: 10,
  idleTimeout: 20000,
  queueLimit: 0,
  connectTimeout: 15000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 5000,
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
  try {
    const connection = await pool.getConnection();
    console.log(`[DB] Connected successfully to MySQL Database: ${process.env.DB_NAME || 'instant_mudra_db'} on ${process.env.DB_HOST || '127.0.0.1'}`);
    connection.release();
    return true;
  } catch (error) {
    console.error('[DB] Connection error:', error.message);
    return false;
  }
}

export default pool;
