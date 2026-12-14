import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config();

const rawPool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'instant_mudra_db',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
    timezone: 'Z',
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 4),
    maxIdle: Number(process.env.DB_MAX_IDLE || 2),
    idleTimeout: Number(process.env.DB_IDLE_TIMEOUT || 300000),
    connectTimeout: 20000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    queueLimit: 0,
});

const originalQuery = rawPool.query.bind(rawPool);
rawPool.query = (async function (sql: any, values: any) {
    try {
        return await originalQuery(sql, values);
    }
    catch (err: any) {
        // Retry ONLY idle socket disconnects, never query timeouts or deadlocks (which double DB load under spikes)
        const isTransientDisconnect = err &&
            (err.code === 'ECONNRESET' ||
                err.code === 'ETIMEDOUT' ||
                err.code === 'EPIPE' ||
                err.code === 'PROTOCOL_CONNECTION_LOST' ||
                err.message?.includes('closed') ||
                err.message?.includes('ECONNRESET') ||
                err.message?.includes('ETIMEDOUT'));
        if (isTransientDisconnect) {
            console.warn(`[DB Retry] Retrying query after transient connection reset (${err.code || err.message})...`);
            return await originalQuery(sql, values);
        }
        throw err;
    }
}) as any;

export default rawPool;
