import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config();

export const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'instant_mudra_db',
  timezone: '+05:30', // Indian Standard Time (IST)
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 4),
  maxIdle: Number(process.env.DB_MAX_IDLE || 2),
  idleTimeout: Number(process.env.DB_IDLE_TIMEOUT || 300000),
  connectTimeout: 20000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  queueLimit: 0,
});

// Resilient query wrapper with auto-retry on socket/connection drops (ECONNRESET, PROTOCOL_CONNECTION_LOST)
const originalQuery = pool.query.bind(pool);
pool.query = (async function (sql: any, values: any) {
  try {
    return await originalQuery(sql, values);
  } catch (err: any) {
    const isTransientError =
      err &&
      (err.code === 'ECONNRESET' ||
        err.code === 'ETIMEDOUT' ||
        err.code === 'PROTOCOL_CONNECTION_LOST' ||
        err.code === 'ER_LOCK_DEADLOCK' ||
        err.message?.includes('closed') ||
        err.message?.includes('ECONNRESET') ||
        err.message?.includes('ETIMEDOUT'));
    if (isTransientError) {
      console.warn(`[TL DB Retry] Retrying query after transient socket reset (${err.code || err.message})...`);
      return await originalQuery(sql, values);
    }
    throw err;
  }
}) as any;

pool.getConnection()
  .then(async (conn) => {
    console.log(`✅ Connected to MySQL Database (${process.env.DB_NAME || 'instant_mudra_db'}) successfully`);
    try {
      await conn.query(`
        CREATE TABLE IF NOT EXISTS credit_bank_penny_verifications (
          id bigint unsigned NOT NULL AUTO_INCREMENT,
          lead_id bigint unsigned DEFAULT NULL,
          account_number varchar(50) DEFAULT NULL,
          ifsc varchar(20) DEFAULT NULL,
          beneficiary_name varchar(255) DEFAULT NULL,
          status varchar(50) DEFAULT NULL,
          response_payload json DEFAULT NULL,
          verified_by varchar(255) DEFAULT NULL,
          created_at datetime DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_cbpv_lead (lead_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await conn.query(`
        CREATE TABLE IF NOT EXISTS telecaller_breaks (
          id INT AUTO_INCREMENT PRIMARY KEY,
          telecaller_id INT NOT NULL,
          user_name VARCHAR(150) NULL,
          role VARCHAR(50) NULL,
          break_type VARCHAR(50) NOT NULL,
          reason TEXT NULL,
          start_time DATETIME NOT NULL,
          end_time DATETIME NULL,
          duration_seconds INT DEFAULT 0,
          status ENUM('ACTIVE', 'COMPLETED') DEFAULT 'ACTIVE',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_telecaller_status (telecaller_id, status),
          INDEX idx_start_time (start_time)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    } catch (tableErr: any) {
      console.warn('[DB Init] table check notice:', tableErr.message);
    }
    conn.release();
  })
  .catch((err) => {
    console.error(`[DB Error] MySQL connection error to ${process.env.DB_HOST || '127.0.0.1'}:`, err.message);
  });

export default pool;
