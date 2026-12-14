const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });
require('dotenv').config();

// High-Performance Database Connection Pool (mysql2/promise)
// Configured to handle parallel request spikes across 300+ concurrent staff
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'instant_mudra_db',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  waitForConnections: true,
  connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT || '4', 10),
  maxIdle: parseInt(process.env.DB_MAX_IDLE || '2', 10),
  idleTimeout: parseInt(process.env.DB_IDLE_TIMEOUT || '300000', 10),
  queueLimit: 100,
  connectTimeout: 25000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  timezone: '+05:30',
  decimalNumbers: true,
});

// Resilient query wrapper: auto-retry on transient socket resets
const originalQuery = pool.query.bind(pool);
pool.query = async function (sql, values) {
  try {
    return await originalQuery(sql, values);
  } catch (err) {
    if (['ECONNRESET', 'PROTOCOL_CONNECTION_LOST', 'ETIMEDOUT', 'EPIPE'].includes(err.code)) {
      console.warn(`[DB] Transient socket reset (${err.code}). Retrying query...`);
      return await originalQuery(sql, values);
    }
    throw err;
  }
};

// In-memory cache to optimize read operations
const queryCache = new Map();
const CACHE_TTL_MS = 15000;

async function cachedQuery(sql, params = []) {
  const isSelect = typeof sql === 'string' && sql.trim().toUpperCase().startsWith('SELECT');
  const cacheKey = isSelect ? `${sql}::${JSON.stringify(params)}` : null;

  if (cacheKey && queryCache.has(cacheKey)) {
    const entry = queryCache.get(cacheKey);
    if (Date.now() - entry.timestamp < CACHE_TTL_MS) {
      return entry.data;
    }
  }

  const result = await pool.query(sql, params);
  if (cacheKey) {
    queryCache.set(cacheKey, { timestamp: Date.now(), data: result });
  }
  return result;
}

async function checkConnection() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const dbName = process.env.DB_NAME || 'instant_mudra_db';
  const isRemote = host !== '127.0.0.1' && host !== 'localhost';
  const attempts = isRemote ? 3 : 1;

  for (let i = 1; i <= attempts; i++) {
    try {
      const connection = await pool.getConnection();
      await connection.ping();
      console.log(`✅ Connected to MySQL Database "${dbName}" on host: ${host}`);
      connection.release();

      // Ensure fcu_bank_penny_verifications table exists so legacy queries never fail
      pool.query(`
        CREATE TABLE IF NOT EXISTS \`fcu_bank_penny_verifications\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`lead_id\` INT NULL,
          \`user_id\` INT NULL,
          \`utr\` VARCHAR(255) NULL,
          \`is_verified\` TINYINT(1) DEFAULT 0,
          \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `).catch(() => {});
      return true;
    } catch (error) {
      console.error(`❌ Database connection failed (attempt ${i}/${attempts}):`, error.message);
      if (error.code === 'ER_USER_LIMIT_REACHED' || error.errno === 1226) {
        break;
      }
      if (i < attempts) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }
  return false;
}

async function checkConnectionDetails() {
  try {
    const connection = await pool.getConnection();
    await connection.ping();
    connection.release();
    return { connected: true, error: null };
  } catch (error) {
    return { connected: false, error: error.message };
  }
}

module.exports = {
  pool,
  checkConnection,
  checkConnectionDetails,
  query: cachedQuery,
};
