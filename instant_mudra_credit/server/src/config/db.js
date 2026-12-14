import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2/promise";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../env") });
dotenv.config();

const dbHost = process.env.DB_HOST || "127.0.0.1";
const dbPort = Number(process.env.DB_PORT) || 3306;
const dbUser = process.env.DB_USER || "root";
const dbPassword = process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : "";
const dbName = process.env.DB_NAME || "instant_mudra_db";

let realPool = null;
let isRealMysqlConnected = false;

export let dbConnectionInfo = {
  connected: false,
  user: null,
  host: dbHost,
  port: dbPort,
  database: dbName,
  error: null,
};

function createRealPool(user, pass) {
  const p = mysql.createPool({
    host: process.env.DB_HOST || dbHost,
    port: parseInt(process.env.DB_PORT || String(dbPort), 10),
    user: user || process.env.DB_USER || dbUser,
    password: pass !== undefined ? pass : (process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : dbPassword),
    database: process.env.DB_NAME || dbName,
    waitForConnections: true,
    connectionLimit: 12,          // Optimized for cPanel Passenger (prevents max_user_connections exhaustion)
    maxIdle: 10,                  // Keep up to 10 idle connections warm for fast queries
    idleTimeout: 20000,           // Close connections idle for > 20s
    queueLimit: 100,              // Safe queue limit
    connectTimeout: 25000,        // 25s connection timeout for cross-region cloud MySQL
    enableKeepAlive: true,        // Prevent TCP connection drops on idle
    keepAliveInitialDelay: 5000,
    timezone: "+05:30",
  });

  const originalQuery = p.query.bind(p);
  p.query = async function (sql, values) {
    try {
      return await originalQuery(sql, values);
    } catch (err) {
      if (["ECONNRESET", "PROTOCOL_CONNECTION_LOST", "ETIMEDOUT", "EPIPE"].includes(err.code)) {
        console.warn(`[DB] Transient socket reset (${err.code}). Retrying query...`);
        return await originalQuery(sql, values);
      }
      throw err;
    }
  };
  return p;
}

// Connect to local MySQL database by default if active
try {
  realPool = createRealPool(process.env.DB_USER || dbUser, dbPassword);
} catch (err) {
  console.warn("Could not initialize MySQL pool:", err.message);
}

// ── In-Memory Standalone Fallback Store for Local Development (when local MySQL is offline) ──
const mockUsers = [
  {
    id: 1,
    name: "Super Admin",
    email: "admin@friendlysalary.com",
    phone: "9876543210",
    password_hash: "password123",
    role: "ADMIN",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 2,
    name: "Operations Manager",
    email: "manager@friendlysalary.com",
    phone: "9811002200",
    password_hash: "password123",
    role: "BRANCH_MANAGER",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 3,
    name: "Rajesh Sharma (BM)",
    email: "rajesh.bm@friendlysalary.com",
    phone: "9811002201",
    password_hash: "password123",
    role: "BRANCH_MANAGER",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 4,
    name: "Team Leader (TL)",
    email: "tl@friendlysalary.com",
    phone: "9811003300",
    password_hash: "password123",
    role: "TEAM_LEADER",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 5,
    name: "Vikas Kumar (TL)",
    email: "vikas.tl@friendlysalary.com",
    phone: "9811003301",
    password_hash: "password123",
    role: "TEAM_LEADER",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 6,
    name: "MIS Reporting Desk",
    email: "mis@friendlysalary.com",
    phone: "9811004400",
    password_hash: "password123",
    role: "MIS",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 7,
    name: "Telecaller Support",
    email: "telecaller@friendlysalary.com",
    phone: "9811005500",
    password_hash: "password123",
    role: "TELECALLER",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 8,
    name: "Credit Underwriter",
    email: "credit@friendlysalary.com",
    phone: "9811006600",
    password_hash: "password123",
    role: "CREDIT",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 9,
    name: "Sanction Authority",
    email: "sanction@friendlysalary.com",
    phone: "9811007700",
    password_hash: "password123",
    role: "SANCTION",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 10,
    name: "Accountant Officer",
    email: "accounts@friendlysalary.com",
    phone: "9811008800",
    password_hash: "password123",
    role: "ACCOUNTANT",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 11,
    name: "Collection Recovery Officer",
    email: "collection@friendlysalary.com",
    phone: "9811009900",
    password_hash: "password123",
    role: "COLLECTION_TEAM",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 12,
    name: "Field Verification Officer",
    email: "field@friendlysalary.com",
    phone: "9811001199",
    password_hash: "password123",
    role: "FIELD",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 13,
    name: "Neha Account",
    email: "neha.acc@friendlysalary.com",
    phone: "9811005566",
    password_hash: "password123",
    role: "ACCOUNTANT",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 14,
    name: "Collection Team Member",
    email: "team@friendlysalary.com",
    phone: "+91 99712 22197",
    password_hash: "password123",
    role: "COLLECTION_TEAM",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 15,
    name: "Mohd Azad",
    email: "officer@friendlysalary.com",
    phone: "9811002233",
    password_hash: "password123",
    role: "CREDIT",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 16,
    name: "Rahul Verma",
    email: "rahul.credit@friendlysalary.com",
    phone: "9811003344",
    password_hash: "password123",
    role: "SANCTION",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 11,
    name: "Manoj Tiwari",
    email: "manoj.field@friendlysalary.com",
    phone: "9811004455",
    password_hash: "password123",
    role: "FIELD",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 12,
    name: "Neha Singh",
    email: "neha.acc@friendlysalary.com",
    phone: "9811005566",
    password_hash: "password123",
    role: "ACCOUNTANT",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 13,
    name: "Sunil More",
    email: "mumbai.tl@friendlysalary.com",
    phone: "9820011223",
    password_hash: "password123",
    role: "TEAM_LEADER",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 14,
    name: "Kavita Shinde",
    email: "kavita.tc@friendlysalary.com",
    phone: "9820099887",
    password_hash: "password123",
    role: "TELECALLER",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
  {
    id: 99,
    name: "Credit Officer",
    email: "officer@friendlysalary.com",
    phone: "9876543210",
    password_hash: "password123",
    role: "CREDIT",
    status: "ACTIVE",
    last_login_at: new Date(),
    created_at: new Date(),
  },
];

const mockLeads = [];

const mockLogs = [];
const mockApiLogs = [];

// Fallback query executor for local simulation

const mockLoans = [];

function executeMockQuery(sql, params = []) {
  const s = sql.trim().replace(/\s+/g, " ");
  const upper = s.toUpperCase();

  // 1. SELECT panel_users by email
  if (upper.includes("FROM PANEL_USERS") && upper.includes("LOWER(EMAIL) = ?")) {
    const email = String(params[0] || "").trim().toLowerCase();
    const found = mockUsers.find((u) => u.email.toLowerCase() === email);
    if (!found) return [[]];
    return [[found]];
  }

  // 2. SELECT panel_users by ID
  if (upper.includes("FROM PANEL_USERS") && upper.includes("WHERE ID = ?")) {
    const id = Number(params[0]);
    const found = mockUsers.find((u) => u.id === id) || mockUsers[0];
    return [[found]];
  }

  // 3. SELECT all panel_users
  if (upper.includes("FROM PANEL_USERS") && (upper.includes("ORDER BY ID") || upper.includes("COUNT(*)"))) {
    if (upper.includes("COUNT(*)")) {
      return [[{ active_analysts: mockUsers.length }]];
    }
    return [mockUsers];
  }

  // 4. INSERT into panel_users
  if (upper.startsWith("INSERT INTO PANEL_USERS")) {
    const newId = mockUsers.length + 1;
    const user = {
      id: newId,
      name: params[0] || "New Officer",
      email: params[1] || `user${newId}@friendlysalary.com`,
      password_hash: params[2] || "password123",
      role: params[3] || "CREDIT",
      status: "ACTIVE",
      created_at: new Date(),
      updated_at: new Date(),
    };
    mockUsers.push(user);
    return [{ insertId: newId, affectedRows: 1 }];
  }

  // 5. UPDATE panel_users
  if (upper.startsWith("UPDATE PANEL_USERS")) {
    return [{ affectedRows: 1 }];
  }

  // 6. DASHBOARD SUMMARY QUERIES
  if (upper.includes("SUM(CASE WHEN UPPER(STATUS)") || upper.includes("COUNT(*) AS MTD_COUNT") || upper.includes("COUNT(*) AS SEVEN_DAYS_COUNT")) {
    const apps = mockLeads.filter(l => (l.status || "").toLowerCase().includes("credit") || (l.status || "").toLowerCase().includes("hold")).length;
    const appr = mockLeads.filter(l => (l.status || "").toLowerCase().includes("sanction")).length;
    const disb = mockLeads.filter(l => (l.status || "").toLowerCase().includes("disburs")).length;
    const rej = mockLeads.filter(l => (l.status || "").toLowerCase().includes("reject")).length;
    const row = {
      total_ingested: mockLeads.length,
      cleared_cases: appr + disb,
      fraud_flags: rej,
      pending_verification: apps,
      completed_verification: appr + disb + rej,
      approved_count: appr,
      rejected_count: rej,
      disbursed_count: disb,
      avg_tat_minutes: 18.5,
      avg_tat_days: mockLeads.length > 0 ? 0.8 : 0.0,
      mtd_count: mockLeads.length,
      seven_days_count: mockLeads.length,
      active_analysts: mockUsers.length,
      applications: apps,
      approved: appr,
      disbursed: disb,
      rejected: rej,
      creditTeam: apps,
    };
    return [[row], []];
  }

  // 7. SELECT single lead by ID or lead_number
  if (upper.includes("FROM LEADS") && (upper.includes("WHERE L.ID = ?") || upper.includes("WHERE L.LEAD_NUMBER = ?") || upper.includes("WHERE ID = ?"))) {
    const idOrNum = String(params[0] || "").trim();
    const found = mockLeads.find((l) => String(l.id) === idOrNum || (l.lead_number && l.lead_number.toLowerCase() === idOrNum.toLowerCase()) || (l.lead_id && l.lead_id.toLowerCase() === idOrNum.toLowerCase()));
    return [found ? [found] : [], []];
  }

  // 8. SELECT leads list / queries
  if (upper.includes("FROM LEADS")) {
    let filtered = [...mockLeads];
    const whereIdx = upper.lastIndexOf("WHERE");
    if (whereIdx !== -1) {
      const wherePart = upper.slice(whereIdx);
      if (wherePart.includes("USER_ID = ?") || wherePart.includes("L.USER_ID = ?")) {
        const uidParam = params[0];
        filtered = filtered.filter(l => Number(l.user_id) === Number(uidParam));
        if (wherePart.includes("ID != ?") && params[1] !== undefined) {
          filtered = filtered.filter(l => Number(l.id) !== Number(params[1]));
        }
        if (wherePart.includes("ID < ?") && params[2] !== undefined) {
          filtered = filtered.filter(l => Number(l.id) < Number(params[2]));
        }
        return [filtered, []];
      }
      if (wherePart.includes("DISBURSED")) {
        filtered = filtered.filter(l => (l.status || "").toLowerCase().includes("disburs"));
      } else if (wherePart.includes("SENT_TO_SANCTION") || wherePart.includes("SANCTION")) {
        filtered = filtered.filter(l => (l.status || "").toLowerCase().includes("sanction"));
      } else if (wherePart.includes("REJECTED")) {
        filtered = filtered.filter(l => (l.status || "").toLowerCase().includes("reject"));
      } else if (wherePart.includes("SENT_TO_CREDIT")) {
        filtered = filtered.filter(l => (l.status || "").toLowerCase().includes("credit") || (l.status || "").toLowerCase().includes("hold"));
      }
    }
    return [filtered, []];
  }

  // 9. INSERT / UPDATE leads
  if (upper.startsWith("INSERT INTO LEADS")) {
    const newId = mockLeads.length + 101;
    return [{ insertId: newId, affectedRows: 1 }];
  }
  if (upper.startsWith("UPDATE LEADS")) {
    if (params && params.length >= 1) {
      const targetStatus = params[0];
      const targetId = Number(params[params.length - 1]);
      const found = mockLeads.find((l) => l.id === targetId || String(l.lead_number) === String(params[params.length - 1]));
      if (found && typeof targetStatus === "string") {
        found.status = targetStatus;
        found.current_stage = targetStatus;
        found.credit_status = targetStatus;
      }
    }
    return [{ affectedRows: 1 }];
  }

  // 10. CAM details / documents / tradelines
  if (upper.includes("FROM LOANS")) {
    let userLoans = [...mockLoans];
    if (params && params.length > 0 && params[0] !== undefined) {
      userLoans = userLoans.filter(l => Number(l.user_id) === Number(params[0]));
    }
    return [userLoans, []];
  }
  if (upper.includes("FROM CAM_DETAILS") || upper.includes("FROM CUSTOMER_DOCUMENTS") || upper.includes("FROM RELOANS")) {
    return [[]];
  }

  // 11. Credit Panel Logs / Click Logs / Api Logs
  if (upper.startsWith("INSERT INTO CREDIT_PANEL_LOGS") || upper.startsWith("INSERT INTO PANEL_LOGS") || upper.startsWith("INSERT INTO CLICK_LOGS") || upper.startsWith("INSERT INTO API_LOGS")) {
    mockLogs.push({ sql, params, timestamp: new Date() });
    return [{ insertId: mockLogs.length, affectedRows: 1 }];
  }

  if (upper.includes("FROM CREDIT_PANEL_LOGS") || upper.includes("FROM PANEL_LOGS")) {
    return [mockLogs, []];
  }

  // Default empty result for unhandled queries in local simulation
  return [[]];
}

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

export const pool = {
  async query(sql, params) {
    if (isRealMysqlConnected && realPool) {
      try {
        const res = await realPool.query(sql, params);
        dbConnectionInfo.connected = true;
        dbConnectionInfo.error = null;
        return res;
      } catch (err) {
        console.error(`[MySQL Query Error] ${err.message} (Code: ${err.code})\nFailed Query:`, String(sql).slice(0, 400));
        if (dbHost === "127.0.0.1" && ["ECONNREFUSED", "PROTOCOL_CONNECTION_LOST", "ETIMEDOUT"].includes(err.code)) {
          return executeMockQuery(sql, params);
        }
        throw err;
      }
    }
    return executeMockQuery(sql, params);
  },

  async execute(sql, params) {
    if (isRealMysqlConnected && realPool) {
      try {
        const res = await realPool.execute(sql, params);
        dbConnectionInfo.connected = true;
        dbConnectionInfo.error = null;
        return res;
      } catch (err) {
        console.error(`[MySQL Execute Error] ${err.message} (Code: ${err.code})\nFailed Query:`, String(sql).slice(0, 400));
        if (dbHost === "127.0.0.1" && ["ECONNREFUSED", "PROTOCOL_CONNECTION_LOST", "ETIMEDOUT"].includes(err.code)) {
          return executeMockQuery(sql, params);
        }
        throw err;
      }
    }
    return executeMockQuery(sql, params);
  },

  async getConnection() {
    if (isRealMysqlConnected && realPool) {
      try {
        return await realPool.getConnection();
      } catch (err) {
        console.warn("Real MySQL getConnection failed, using local mock connection:", err.message);
        return new MockConnection();
      }
    }
    return new MockConnection();
  },
};

let leadsColumnsCache = null;

export function refreshLeadsColumnsCache(colsArray) {
  if (colsArray && Array.isArray(colsArray)) {
    leadsColumnsCache = new Set(colsArray.map(c => String(c).toLowerCase()));
  } else {
    leadsColumnsCache = null;
  }
}

export async function hasLeadsColumn(colName) {
  if (leadsColumnsCache) {
    return leadsColumnsCache.has(colName.toLowerCase());
  }
  try {
    const [cols] = await pool.query("SHOW COLUMNS FROM leads");
    leadsColumnsCache = new Set(cols.map(c => c.Field.toLowerCase()));
    return leadsColumnsCache.has(colName.toLowerCase());
  } catch (err) {
    return false;
  }
}

export async function testConnection() {
  const configuredUser = process.env.DB_USER || dbUser;
  const isRemoteHost = dbHost !== "127.0.0.1" && dbHost !== "localhost";
  const candidates = isRemoteHost
    ? [configuredUser]
    : Array.from(new Set([configuredUser, "root"].filter(Boolean)));

  let connection = null;
  let successfulUser = null;
  let lastError = null;

  const maxAttempts = isRemoteHost ? 3 : 1;
  for (let attempt = 1; attempt <= maxAttempts && !connection; attempt++) {
    for (const candidateUser of candidates) {
      try {
        const tempPool = createRealPool(candidateUser, dbPassword);
        connection = await tempPool.getConnection();
        successfulUser = candidateUser;
        if (realPool && candidateUser !== configuredUser) {
          try { await realPool.end(); } catch {}
        }
        if (realPool && tempPool !== realPool) {
          try { await realPool.end(); } catch {}
        }
        realPool = tempPool;
        break;
      } catch (err) {
        lastError = err;
        console.warn(`ℹ️ [DB] Connection attempt ${attempt}/${maxAttempts} with user '${candidateUser}' on ${dbHost} failed: ${err.code || err.message}`);
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
    }
  }

  if (!connection) {
    dbConnectionInfo.connected = false;
    dbConnectionInfo.error = lastError ? `${lastError.code || 'ERROR'}: ${lastError.message}` : "Failed to connect to MySQL";
    if (!isRemoteHost) {
      isRealMysqlConnected = false;
      try { if (realPool) await realPool.end(); } catch {}
      realPool = null;
      console.error(`❌ [Instant Mudra Credit] MySQL Connection FAILED (${candidates.join(', ')}). Error: ${dbConnectionInfo.error}`);
      console.log(`✓ [Instant Mudra Credit] Standalone Fallback Mode initialized.`);
    } else {
      // Keep realPool active for remote MySQL so transient boot timeouts self-heal on live requests
      isRealMysqlConnected = true;
      console.warn(`⚠️ [Instant Mudra Credit] Initial MySQL ping to ${dbHost} failed (${dbConnectionInfo.error}), keeping live pool active for automatic query reconnect.`);
    }
    return true;
  }

  try {
    isRealMysqlConnected = true;
    dbConnectionInfo.connected = true;
    dbConnectionInfo.user = successfulUser;
    dbConnectionInfo.error = null;
    console.log(`✓ [Friendly Salary Credit] MySQL Database connected successfully to '${dbName}' as '${successfulUser}' on ${dbHost}:${dbPort}! (Pool: 50 conn, maxIdle: 25, keepAlive: true)`);

    // Section 1: Global Concurrency Tuning Parameters
    try {
      await connection.query("SET GLOBAL max_connections = 1000");
      await connection.query("SET GLOBAL thread_cache_size = 64");
      await connection.query("SET GLOBAL wait_timeout = 600");
      await connection.query("SET GLOBAL interactive_timeout = 600");
      console.log("✓ [DB] Global concurrency parameters tuned: max_connections=1000, thread_cache=64, timeouts=600s");
    } catch (tuneErr) {
      console.warn("ℹ️ [DB] Concurrency tuning notice (requires SUPER/SYSTEM_VARIABLES_ADMIN in shared hosting):", tuneErr.message);
    }

    // Section 1: Auto-Provision Any Missing Workflow Columns on Leads Table
    const leadColumnsToAdd = [
      "ALTER TABLE leads ADD COLUMN credit_status varchar(50) DEFAULT NULL",
      "ALTER TABLE leads ADD COLUMN current_stage varchar(50) DEFAULT NULL",
      "ALTER TABLE leads ADD COLUMN is_reloan tinyint(1) DEFAULT 0",
      "ALTER TABLE leads ADD COLUMN reloan_cycle int DEFAULT 0",
      "ALTER TABLE leads ADD COLUMN loan_id bigint unsigned DEFAULT NULL",
      "ALTER TABLE leads ADD COLUMN credit_assigned_to bigint unsigned DEFAULT NULL",
      "ALTER TABLE leads ADD COLUMN fi_assigned_to bigint unsigned DEFAULT NULL",
      "ALTER TABLE leads ADD COLUMN fi_assigned_at datetime DEFAULT NULL",
      "ALTER TABLE leads ADD COLUMN branch_id bigint unsigned DEFAULT 1",
      "ALTER TABLE leads ADD COLUMN branch_manager_id bigint unsigned DEFAULT NULL"
    ];

    for (const colQuery of leadColumnsToAdd) {
      try {
        await connection.query(colQuery);
      } catch (colErr) {
        // Ignore duplicate column name (1060)
      }
    }

    // Section 1B: Ensure leads.status is VARCHAR(60) or includes all workflow status values so MySQL never truncates
    try {
      await connection.query("ALTER TABLE leads MODIFY COLUMN status VARCHAR(60) NOT NULL DEFAULT 'NEW_LEAD'");
      console.log("✓ [DB] leads.status column adjusted to VARCHAR(60) for seamless status transitions.");
    } catch (statusColErr) {
      // If table modification is restricted, fallback enum handling in LeadModel handles it
    }

    // Section 1C: Auto-Provision lead_followups Table for Scheduled Callback Alarms
    try {
      await connection.query(`
        CREATE TABLE IF NOT EXISTS \`lead_followups\` (
          \`id\` bigint unsigned NOT NULL AUTO_INCREMENT,
          \`lead_id\` bigint unsigned NOT NULL,
          \`lead_number\` varchar(50) DEFAULT NULL,
          \`user_id\` bigint unsigned DEFAULT NULL,
          \`panel_user_id\` bigint unsigned DEFAULT NULL,
          \`officer_name\` varchar(150) DEFAULT NULL,
          \`officer_role\` varchar(100) DEFAULT 'Credit Officer',
          \`followup_time\` datetime NOT NULL,
          \`purpose\` varchar(100) DEFAULT 'Customer Callback',
          \`remarks\` text NOT NULL,
          \`priority\` enum('LOW','MEDIUM','HIGH','URGENT') DEFAULT 'MEDIUM',
          \`status\` enum('PENDING','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PENDING',
          \`is_notified\` tinyint(1) NOT NULL DEFAULT 0,
          \`notified_at\` datetime DEFAULT NULL,
          \`created_at\` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          KEY \`idx_followup_lead\` (\`lead_id\`),
          KEY \`idx_followup_time_status\` (\`followup_time\`,\`status\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
      console.log("✓ [DB] Verified/provisioned lead_followups table schema.");
    } catch (fErr) {
      console.warn("ℹ️ [DB] Notice provisioning lead_followups:", fErr.message);
    }

    // Section 1D: Auto-Provision credit_document_requests Table for Customer Email Upload Links
    try {
      await connection.query(`
        CREATE TABLE IF NOT EXISTS \`credit_document_requests\` (
          \`id\` bigint unsigned NOT NULL AUTO_INCREMENT,
          \`token\` varchar(64) NOT NULL,
          \`lead_id\` bigint unsigned NOT NULL,
          \`user_id\` bigint unsigned DEFAULT NULL,
          \`requested_documents\` text DEFAULT NULL,
          \`customer_name\` varchar(150) DEFAULT NULL,
          \`customer_email\` varchar(191) DEFAULT NULL,
          \`customer_phone\` varchar(30) DEFAULT NULL,
          \`status\` enum('ACTIVE','COMPLETED','EXPIRED') NOT NULL DEFAULT 'ACTIVE',
          \`expires_at\` datetime DEFAULT NULL,
          \`created_at\` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          UNIQUE KEY \`token\` (\`token\`),
          KEY \`idx_doc_req_lead\` (\`lead_id\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
      console.log("✓ [DB] Verified/provisioned credit_document_requests table schema.");
    } catch (docReqErr) {
      console.warn("ℹ️ [DB] Notice provisioning credit_document_requests:", docReqErr.message);
    }

    try {
      const [colRows] = await connection.query("SHOW COLUMNS FROM leads");
      refreshLeadsColumnsCache(colRows.map(c => c.Field));
      console.log(`✓ [DB] Verified leads table schema: ${colRows.length} columns (credit_assigned_to: ${colRows.some(c => c.Field === 'credit_assigned_to') ? 'YES' : 'NO'})`);
    } catch (colInspectErr) {}

    // Section 1B: Auto-Provision Logging & Auditing Tables if Missing
    const tablesToProvision = [
      `CREATE TABLE IF NOT EXISTS credit_panel_logs (
        id bigint unsigned NOT NULL AUTO_INCREMENT,
        lead_id bigint unsigned DEFAULT NULL,
        panel_user_id bigint unsigned DEFAULT NULL,
        user_name varchar(255) DEFAULT NULL,
        action varchar(100) DEFAULT NULL,
        approved_amount decimal(12,2) DEFAULT NULL,
        risk_grade varchar(50) DEFAULT NULL,
        old_status varchar(100) DEFAULT NULL,
        new_status varchar(100) DEFAULT NULL,
        remarks text DEFAULT NULL,
        ip_address varchar(100) DEFAULT NULL,
        created_at datetime DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_cpl_lead (lead_id),
        KEY idx_cpl_user (panel_user_id),
        KEY idx_cpl_created (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

      `CREATE TABLE IF NOT EXISTS credit_bank_penny_verifications (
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
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

      `CREATE TABLE IF NOT EXISTS panel_logs (
        id bigint unsigned NOT NULL AUTO_INCREMENT,
        lead_id bigint unsigned DEFAULT NULL,
        panel_user_id bigint unsigned DEFAULT NULL,
        panel_name varchar(50) DEFAULT 'CREDIT',
        user_name varchar(255) DEFAULT NULL,
        action varchar(100) DEFAULT NULL,
        old_status varchar(100) DEFAULT NULL,
        new_status varchar(100) DEFAULT NULL,
        remarks text DEFAULT NULL,
        details json DEFAULT NULL,
        ip_address varchar(100) DEFAULT NULL,
        created_at datetime DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_pl_lead (lead_id),
        KEY idx_pl_created (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

      `CREATE TABLE IF NOT EXISTS panel_notes (
        id bigint unsigned NOT NULL AUTO_INCREMENT,
        lead_id bigint unsigned DEFAULT NULL,
        panel_user_id bigint unsigned DEFAULT NULL,
        panel_name varchar(50) DEFAULT 'CREDIT',
        user_name varchar(255) DEFAULT NULL,
        note text DEFAULT NULL,
        created_at datetime DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_pn_lead (lead_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    ];

    for (const tQuery of tablesToProvision) {
      try {
        await connection.query(tQuery);
      } catch (tErr) {
        // Safe to ignore if host permissions restrict table creation
      }
    }

    // Section 1: High-Speed Composite Database Indexes
    const indexQueries = [
      "ALTER TABLE leads ADD INDEX idx_leads_branch_status (branch_id, status)",
      "ALTER TABLE leads ADD INDEX idx_leads_branch_created (branch_id, created_at)",
      "ALTER TABLE leads ADD INDEX idx_leads_credit_assigned (credit_assigned_to, status)",
      "ALTER TABLE leads ADD INDEX idx_leads_assigned_status (assigned_to, status)",
      "ALTER TABLE leads ADD INDEX idx_leads_current_stage (current_stage)",
      "ALTER TABLE panel_users ADD INDEX idx_pu_branch_role (branch_id, role, status)",
      "ALTER TABLE panel_users ADD INDEX idx_pu_tl_status (team_leader_id, status)",
      "ALTER TABLE panel_users ADD INDEX idx_pu_role_status (role, status)",
      "ALTER TABLE telecaller_sessions ADD INDEX idx_sess_user_heartbeat (panel_user_id, status, last_heartbeat_at)",
      "ALTER TABLE telecaller_panel_logs ADD INDEX idx_tpl_user_created (panel_user_id, created_at)",
      "ALTER TABLE cam_details ADD INDEX idx_cam_user_created (user_id, created_at)",
      "ALTER TABLE cam_details ADD INDEX idx_cam_lead (lead_id)",
      "ALTER TABLE collections ADD INDEX idx_col_assigned_status (assigned_to, status)"
    ];

    for (const q of indexQueries) {
      try {
        await connection.query(q);
      } catch (idxErr) {
        // Ignore duplicate key name (1061), table doesn't exist (1146), or syntax (1091)
      }
    }

    connection.release();
    return true;
  } catch (err) {
    dbConnectionInfo.connected = false;
    dbConnectionInfo.error = err.message;
    console.error(`❌ [Instant Mudra Credit] MySQL Post-Connection setup error: ${err.message}`);
    return true;
  }
}
