const path = require('path');
const mysql = require('mysql2/promise');

// Explicitly load Backend/.env regardless of current working directory
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
require('dotenv').config();

let dbHost = process.env.DB_HOST || 'srv1871.hstgr.io';
if (dbHost === '161.248.37.49' || dbHost.includes('cprapid.com') || dbHost === '157.49.123.121' || dbHost.includes('friendlysalary')) {
  dbHost = '127.0.0.1';
}

const poolConfig = process.env.DATABASE_URL
  ? process.env.DATABASE_URL
  : {
      host: dbHost,
      port: parseInt(process.env.DB_PORT || '3306', 10),
      user: process.env.DB_USER || 'u368199755_instantdemo',
      password: process.env.DB_PASSWORD ?? '',
      database: process.env.DB_NAME || 'u368199755_instantdemo',
      waitForConnections: true,
      connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT || '10', 10),
      maxIdle: parseInt(process.env.DB_MAX_IDLE || '10', 10),
      idleTimeout: parseInt(process.env.DB_IDLE_TIMEOUT || '20000', 10),
      queueLimit: parseInt(process.env.DB_QUEUE_LIMIT || '0', 10),
      connectTimeout: parseInt(process.env.DB_CONNECT_TIMEOUT || '15000', 10),
      enableKeepAlive: true,        // Prevent TCP drops on idle
      keepAliveInitialDelay: 5000,
      timezone: '+05:30',
    };

const pool = mysql.createPool(poolConfig);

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

async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log('✅ Database connected successfully to:', process.env.DB_NAME);
    connection.release();
    return true;
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    return false;
  }
}

module.exports = {
  pool,
  testConnection,
};
