"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const promise_1 = __importDefault(require("mysql2/promise"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
dotenv_1.default.config({ path: path_1.default.join(__dirname, '../../.env') });
dotenv_1.default.config({ path: path_1.default.join(__dirname, '../.env') });
dotenv_1.default.config({ path: path_1.default.join(__dirname, '.env') });
dotenv_1.default.config();
const rawPool = promise_1.default.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'u368199755_instantdemo',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'u368199755_instantdemo',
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
rawPool.query = (async function (sql, values) {
    try {
        return await originalQuery(sql, values);
    }
    catch (err) {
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
});
exports.default = rawPool;
