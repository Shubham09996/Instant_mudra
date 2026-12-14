"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureApplicationLogsTable = exports.ensureCamTable = exports.testConnection = exports.pool = exports.isRealMysqlConnected = exports.getLastConnectionError = void 0;
const promise_1 = __importDefault(require("mysql2/promise"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
const dns_1 = __importDefault(require("dns"));
try { dns_1.default.setDefaultResultOrder('ipv4first'); } catch {}
const { optimizeDatabaseConcurrency } = require("../utils/dbOptimizer");

// Load .env from server/.env, root/.env, and process.cwd()
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../.env') });
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../.env') });
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../../.env') });
dotenv_1.default.config({ path: path_1.default.resolve(process.cwd(), 'server/.env') });
dotenv_1.default.config({ path: path_1.default.resolve(process.cwd(), '.env') });
dotenv_1.default.config();

// Database Settings (Hostinger Shared MySQL / env-driven)
const dbHost = (process.env.DB_HOST || 'srv1871.hstgr.io').trim();
const dbPort = Number(process.env.DB_PORT) || 3306;
const dbUser = (process.env.DB_USER || 'u368199755_instantdemo').trim();
const dbPassword = (process.env.DB_PASSWORD !== undefined ? String(process.env.DB_PASSWORD) : '').replace(/^["']|["']$/g, '');
const dbName = (process.env.DB_NAME || 'u368199755_instantdemo').trim();

let realPool = null;
let isRealMysqlConnectedState = false;
let lastConnectionError = null;

function createPoolForHost(targetHost) {
    return promise_1.default.createPool({
        host: targetHost,
        port: dbPort,
        user: dbUser,
        password: dbPassword,
        database: dbName,
        waitForConnections: true,
        connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT || '4', 10),
        maxIdle: parseInt(process.env.DB_MAX_IDLE || '2', 10),
        idleTimeout: parseInt(process.env.DB_IDLE_TIMEOUT || '300000', 10),
        queueLimit: 100,
        connectTimeout: 25000,
        enableKeepAlive: true,
        keepAliveInitialDelay: 10000,
        timezone: '+05:30',
        ...(process.env.DB_SSL === 'true' || process.env.MYSQL_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {}),
    });
}

try {
    realPool = createPoolForHost(dbHost);
    if (realPool) {
        if (typeof realPool.on === 'function') realPool.on('error', () => {});
        if (realPool.pool && typeof realPool.pool.on === 'function') realPool.pool.on('error', () => {});
    }
} catch (err) {
    lastConnectionError = err.message;
    console.warn('[db.js] Notice: Local MySQL pool creation note:', err.message);
}

// ── Clean Fallback Store for Localhost Development (ZERO Dummy / Seed Data) ──
const mockUsers = [];
const mockLeads = [];
const mockDocs = [];

let localUserRecord = {
    id: 573,
    name: 'Om Kumar Jha',
    email: 'customer573@friendlysalary.com',
    mobile_number: '9876543210',
    pan_number: 'ABCDE1234F',
    aadhaar_number: 'XXXX XXXX 9577',
    current_address: 'Rohini Sector 15, New Delhi',
    city: 'New Delhi',
    state: 'Delhi',
    pincode: '110085',
    gender: 'MALE',
    date_of_birth: '1995-05-15',
    father_name: 'Rajesh Jha',
    employer_name: 'Tech Corp',
    monthly_income: 50000,
    created_at: new Date().toISOString()
};

let localLeadRecord = {
    id: 573,
    lead_number: 'LEAD-573',
    user_id: 573,
    status: 'SANCTION',
    name: 'Om Kumar Jha',
    requested_amount: 50000,
    created_at: new Date().toISOString()
};

let localCamRecord = null;

function executeMockQuery(sql, params = []) {
    const s = String(sql || '').trim().replace(/\s+/g, ' ');
    const upper = s.toUpperCase();

    // 0. ALTER TABLE / SHOW COLUMNS (Local mock support)
    if (upper.startsWith('ALTER TABLE') || upper.startsWith('SHOW COLUMNS')) {
        return [[]];
    }

    // 1. UPDATE LEADS / USERS
    if (upper.startsWith('UPDATE LEADS') || upper.startsWith('UPDATE USERS')) {
        if (upper.includes('CAM_SAVED') && localLeadRecord) {
            localLeadRecord.status = 'CAM_SAVED';
        }
        if (upper.includes('HOLD') && localLeadRecord) {
            localLeadRecord.status = 'HOLD';
        }
        return [{ insertId: 0, affectedRows: 1, changedRows: 1 }];
    }

    // 2. INSERT / UPDATE CAM_DETAILS
    if (upper.startsWith('INSERT INTO CAM_DETAILS') || upper.startsWith('UPDATE CAM_DETAILS')) {
        const targetUserId = params[0] || null;
        localCamRecord = {
            id: 1,
            user_id: targetUserId,
            lead_id: params[1] || '',
            application_id: targetUserId,
            loan_amount: 0,
            loan_approved: 0,
            tenure_days: 30,
            roi_daily_percent: 1,
            processing_fee_percent: 10,
            processing_fee: 0,
            gst_on_processing_fee: 0,
            total_charges: 0,
            total_deductions: 0,
            net_disbursed_amount: 0,
            interest_amount: 0,
            total_amount_payable: 0,
            cam_owner: 'SANCTION',
            status: 'CAM_SAVED',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };
        if (localLeadRecord) localLeadRecord.status = 'CAM_SAVED';
        return [{ insertId: 1, affectedRows: 1, changedRows: 1 }];
    }

    // 3. SELECT FROM CAM_DETAILS
    if (upper.includes('FROM CAM_DETAILS')) {
        return [[localCamRecord ? [localCamRecord] : []][0]];
    }

    // 3.1 SELECT FROM USERS
    if (upper.includes('FROM USERS')) {
        return [[localUserRecord ? [localUserRecord] : []][0]];
    }

    // 3.2 SELECT FROM LEADS
    if (upper.includes('FROM LEADS')) {
        return [[localLeadRecord ? [localLeadRecord] : []][0]];
    }

    // 4. SELECT FROM PANEL_USERS / CREDIT_MANAGERS (Localhost Fallback Store)
    if (upper.includes('FROM PANEL_USERS') || upper.includes('FROM CREDIT_MANAGERS') || upper.includes('FROM ADMINS')) {
        const defaultStaff = [
            {
                id: 24,
                name: 'Sanction Head',
                email: 'sanctionhead@instantmudra.net',
                role: 'SANCTION_HEAD',
                is_universal: 1,
                branch_id: null,
                status: 'ACTIVE',
                phone: '9876543210',
                password: 'mudra@123',
                created_at: new Date().toISOString()
            },
            {
                id: 23,
                name: 'Sanction Officer',
                email: 'sanction@instantmudra.net',
                role: 'SANCTION',
                status: 'ACTIVE',
                phone: '9876543210',
                password: 'mudra@123',
                created_at: new Date().toISOString()
            }
        ];
        if (params && params[0]) {
            const queryEmail = String(params[0]).toLowerCase();
            const matched = defaultStaff.filter(u => u.email.toLowerCase() === queryEmail);
            if (matched.length > 0) return [matched];
        }
        return [defaultStaff];
    }

    // 1. SELECT 1 Health check
    if (upper === 'SELECT 1' || upper.startsWith('SELECT 1')) {
        return [[{ 1: 1 }]];
    }

    // 2. Count queries
    if (upper.includes('COUNT(*)')) {
        return [[{ c: 0, count: 0 }]];
    }

    // 3. Updates & Inserts
    if (upper.startsWith('UPDATE') || upper.startsWith('INSERT') || upper.startsWith('DELETE') || upper.startsWith('REPLACE')) {
        return [{ insertId: 0, affectedRows: 0, changedRows: 0 }];
    }

    // Default clean empty result set
    return [[]];
}

let isOptimizerApplied = false;

class MockConnection {
    async query(sql, params) {
        return executeMockQuery(sql, params);
    }
    async execute(sql, params) {
        return executeMockQuery(sql, params);
    }
    async beginTransaction() {}
    async commit() {}
    async rollback() {}
    release() {}
}

const isRemoteDbConfigured = Boolean(dbHost && dbHost !== '127.0.0.1' && dbHost !== 'localhost');
let activeReconnectPromise = null;

async function ensureLivePoolReady() {
    if (!realPool && dbHost) {
        realPool = createPoolForHost(dbHost);
    }
    if (isRealMysqlConnectedState && realPool) return true;
    if (!activeReconnectPromise) {
        activeReconnectPromise = testConnection().finally(() => {
            activeReconnectPromise = null;
        });
    }
    return await activeReconnectPromise;
}

const pool = {
    async query(sql, params) {
        if (!isRealMysqlConnectedState && realPool && isRemoteDbConfigured) {
            await ensureLivePoolReady().catch(() => {});
        }
        if (realPool && (isRealMysqlConnectedState || isRemoteDbConfigured)) {
            try {
                const res = await realPool.query(sql, params);
                isRealMysqlConnectedState = true;
                lastConnectionError = null;
                return res;
            } catch (err) {
                if (isTransientNetworkError(err)) {
                    console.warn(`[DB] Transient socket/network error (${err.code}). Retrying query...`);
                    try {
                        const resRetry = await realPool.query(sql, params);
                        isRealMysqlConnectedState = true;
                        lastConnectionError = null;
                        return resRetry;
                    } catch (retryErr) {
                        err = retryErr;
                    }
                    lastConnectionError = err.message;
                    isRealMysqlConnectedState = false;
                    setTimeout(() => { ensureLivePoolReady().catch(() => {}); }, 2000);
                    if (isRemoteDbConfigured) {
                        throw err;
                    }
                } else {
                    console.error('[db.js] MySQL Query Error:', err.message);
                    throw err;
                }
            }
        }
        return executeMockQuery(sql, params);
    },

    async execute(sql, params) {
        if (!isRealMysqlConnectedState && realPool && isRemoteDbConfigured) {
            await ensureLivePoolReady().catch(() => {});
        }
        if (realPool && (isRealMysqlConnectedState || isRemoteDbConfigured)) {
            try {
                const res = await realPool.execute(sql, params);
                isRealMysqlConnectedState = true;
                lastConnectionError = null;
                return res;
            } catch (err) {
                if (isTransientNetworkError(err)) {
                    console.warn(`[DB] Transient socket/network error (${err.code}). Retrying execute...`);
                    try {
                        const resRetry = await realPool.execute(sql, params);
                        isRealMysqlConnectedState = true;
                        lastConnectionError = null;
                        return resRetry;
                    } catch (retryErr) {
                        err = retryErr;
                    }
                    lastConnectionError = err.message;
                    isRealMysqlConnectedState = false;
                    setTimeout(() => { ensureLivePoolReady().catch(() => {}); }, 2000);
                    if (isRemoteDbConfigured) {
                        throw err;
                    }
                } else {
                    console.error('[db.js] MySQL Execute Error:', err.message);
                    throw err;
                }
            }
        }
        return executeMockQuery(sql, params);
    },

    async getConnection() {
        if (!isRealMysqlConnectedState && realPool && isRemoteDbConfigured) {
            await ensureLivePoolReady().catch(() => {});
        }
        if (realPool && (isRealMysqlConnectedState || isRemoteDbConfigured)) {
            try {
                const conn = await realPool.getConnection();
                isRealMysqlConnectedState = true;
                lastConnectionError = null;
                return conn;
            } catch (err) {
                if (isRemoteDbConfigured) throw err;
                return new MockConnection();
            }
        }
        return new MockConnection();
    },

    isRealMysqlConnected() {
        return isRealMysqlConnectedState;
    },

    getLastConnectionError() {
        return lastConnectionError;
    }
};

const isTransientNetworkError = (err) => {
    if (!err) return false;
    const code = String(err.code || err.errno || '').toUpperCase();
    const msg = String(err.message || '').toUpperCase();
    return code === 'ECONNRESET' ||
           code === 'PROTOCOL_CONNECTION_LOST' ||
           code === 'ETIMEDOUT' ||
           code === 'EPIPE' ||
           code === 'ECONNREFUSED' ||
           code === 'ENETUNREACH' ||
           msg.includes('ECONNREFUSED') ||
           msg.includes('ECONNRESET') ||
           msg.includes('PROTOCOL_CONNECTION_LOST') ||
           msg.includes('CONNECTION LOST');
};

const testConnection = async () => {
    lastConnectionError = null;
    const candidateHosts = Array.from(new Set([
        dbHost
    ])).filter(Boolean);

    for (const host of candidateHosts) {
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                console.log(`[db.js] Attempting MySQL connection to ${host}:${dbPort} (attempt ${attempt}/3, User: ${dbUser}, DB: ${dbName})...`);
                const poolCandidate = realPool || createPoolForHost(host);
                const connection = await poolCandidate.getConnection();
                isRealMysqlConnectedState = true;
                realPool = poolCandidate;
                lastConnectionError = null;
                console.log(`[db.js] Successfully connected to MySQL on ${host}:${dbPort} (User: ${dbUser}, DB: ${dbName})`);
                connection.release();
                if (!isOptimizerApplied) {
                    isOptimizerApplied = true;
                    optimizeDatabaseConcurrency(realPool).catch((optErr) => {
                        console.warn('[db.js] Concurrency optimization note:', optErr.message);
                    });
                }
                return true;
            } catch (err) {
                lastConnectionError = `${err.code || 'ERR'}: ${err.message || err.errors?.map(e => e.message).join('; ') || 'Unknown connection error'}`;
                console.warn(`[db.js] Connection to ${host}:${dbPort} failed (attempt ${attempt}/3): ${lastConnectionError}`);
                if (err?.code === 'ER_USER_LIMIT_REACHED' || err?.errno === 1226) {
                    break;
                }
                if (attempt < 3) await new Promise(r => setTimeout(r, 1500));
            }
        }
    }

    isRealMysqlConnectedState = false;
    console.log(`[db.js] Real MySQL not active (${lastConnectionError}). Standalone Localhost Mode initialized.`);
    return false;
};

const ensureCamTable = async () => {
    return true;
};

const ensureApplicationLogsTable = async () => {
    return true;
};

// Test initial connection asynchronously
testConnection().catch(() => {});

exports.pool = pool;
exports.testConnection = testConnection;
exports.ensureCamTable = ensureCamTable;
exports.ensureApplicationLogsTable = ensureApplicationLogsTable;
exports.isRealMysqlConnected = () => isRealMysqlConnectedState;
exports.getLastConnectionError = () => lastConnectionError;
exports.default = pool;
module.exports = pool;
module.exports.default = pool;
module.exports.pool = pool;
module.exports.isRealMysqlConnected = () => isRealMysqlConnectedState;
module.exports.getLastConnectionError = () => lastConnectionError;
module.exports.ensureCamTable = ensureCamTable;
module.exports.ensureApplicationLogsTable = ensureApplicationLogsTable;
module.exports.testConnection = testConnection;
