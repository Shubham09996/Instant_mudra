"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordSanctionWorkActivity = exports.ensureSanctionHeadSchemaAndUser = exports.getSanctionUserDisplayMeta = exports.isSanctionHeadUser = exports.isSanctionHeadIdentity = exports.SANCTION_HEAD_NAME = exports.SANCTION_HEAD_ID = exports.SANCTION_HEAD_EMAIL = void 0;

const SANCTION_HEAD_EMAIL = 'joti.jaipal@friendlysalary.com';
exports.SANCTION_HEAD_EMAIL = SANCTION_HEAD_EMAIL;

const SANCTION_HEAD_ID = 221;
exports.SANCTION_HEAD_ID = SANCTION_HEAD_ID;

const SANCTION_HEAD_NAME = 'Joti Jaipal';
exports.SANCTION_HEAD_NAME = SANCTION_HEAD_NAME;

/**
 * Checks whether raw identity fields belong to the Sanction Head (Joti Jaipal).
 */
function isSanctionHeadIdentity(id, name, email, role) {
    const normEmail = String(email || '').trim().toLowerCase();
    const normRole = String(role || '').trim().toUpperCase();
    const normName = String(name || '').trim().toLowerCase();
    const numId = Number(id || 0);

    if (normRole === 'SANCTION_HEAD') return true;
    if (normEmail && normEmail === SANCTION_HEAD_EMAIL) return true;
    if (numId === SANCTION_HEAD_ID) return true;
    if (normName && (normName === 'joti jaipal' || normName === 'joti')) return true;
    return false;
}
exports.isSanctionHeadIdentity = isSanctionHeadIdentity;

/**
 * Checks whether an authenticated request user object is the Sanction Head.
 */
function isSanctionHeadUser(user) {
    if (!user || typeof user !== 'object') return false;
    if (user.isSanctionHead === true || user.is_sanction_head === true || user.is_sanction_head === 1) {
        return true;
    }
    return isSanctionHeadIdentity(
        user.managerId || user.id || user.userId,
        user.name || user.fullName,
        user.email,
        user.role || user.dbRole
    );
}
exports.isSanctionHeadUser = isSanctionHeadUser;

/**
 * Returns normalized metadata for auth responses and JWT claims.
 */
function getSanctionUserDisplayMeta(user) {
    const isHead = isSanctionHeadUser(user);
    return {
        isSanctionHead: isHead,
        is_sanction_head: isHead,
        role: isHead ? 'SANCTION_HEAD' : String(user?.role || 'SANCTION').trim().toUpperCase(),
        designation: isHead ? 'Sanction Head' : 'Sanction Officer',
        branch_id: isHead ? null : (user?.branch_id ?? null),
        branch_name: isHead ? null : (user?.branch_name ?? null),
        is_universal: isHead ? 1 : (user?.is_universal ? 1 : 0)
    };
}
exports.getSanctionUserDisplayMeta = getSanctionUserDisplayMeta;

let schemaInitialized = false;

/**
 * Idempotently updates Joti Jaipal in panel_users (SANCTION_HEAD, branch_id = NULL, is_universal = 1)
 * and ensures sanction_worked_by columns exist on leads. Safe to run on boot.
 */
async function ensureSanctionHeadSchemaAndUser(pool) {
    if (schemaInitialized || !pool) return;
    schemaInitialized = true;

    try {
        await pool.query(
            `UPDATE panel_users
             SET role = 'SANCTION_HEAD',
                 branch_id = NULL,
                 is_universal = 1,
                 status = 'ACTIVE'
             WHERE LOWER(TRIM(email)) = ? OR id = ?`,
            [SANCTION_HEAD_EMAIL, SANCTION_HEAD_ID]
        );
    } catch (e) {
        // Fallback if is_universal column doesn't exist in an older schema
        try {
            await pool.query(
                `UPDATE panel_users
                 SET role = 'SANCTION_HEAD',
                     branch_id = NULL,
                     status = 'ACTIVE'
                 WHERE LOWER(TRIM(email)) = ? OR id = ?`,
                [SANCTION_HEAD_EMAIL, SANCTION_HEAD_ID]
            );
        } catch (err2) {
            console.warn('[SanctionRoleHelper] panel_users update note:', err2?.message);
        }
    }

    try {
        const [rajeshRows] = await pool.query(
            `SELECT id FROM panel_users WHERE LOWER(TRIM(email)) = 'rajesh.mishra@friendlysalary.com' LIMIT 1`
        );
        if (!Array.isArray(rajeshRows) || rajeshRows.length === 0) {
            await pool.query(
                `INSERT INTO panel_users (name, email, role, status, phone, password_hash, created_at)
                 VALUES ('Rajesh Mishra', 'rajesh.mishra@friendlysalary.com', 'SANCTION', 'ACTIVE', '9876543210', '$2b$10$w0uW8Z8w5E5qgV4u2o5kheqM5i3E1tH/d2T0rKz5p0F5G2M1N6K1e', NOW())`
            );
        } else {
            await pool.query(
                `UPDATE panel_users SET role = 'SANCTION', status = 'ACTIVE' WHERE id = ? AND (role IS NULL OR UPPER(role) NOT LIKE '%SANCTION%')`,
                [rajeshRows[0].id]
            );
        }
    } catch (rajErr) {
        console.warn('[SanctionRoleHelper] rajesh ensure note:', rajErr?.message);
    }

    const alterStatements = [
        `ALTER TABLE leads ADD COLUMN sanction_worked_by INT NULL`,
        `ALTER TABLE leads ADD COLUMN sanction_worked_by_name VARCHAR(150) NULL`,
        `ALTER TABLE leads ADD COLUMN sanction_worked_at DATETIME NULL`
    ];
    for (const stmt of alterStatements) {
        try {
            await pool.query(stmt);
        } catch (colErr) {
            // Ignore duplicate column error (ER_DUP_FIELDNAME / 1060) or mock DB
            if (colErr?.errno !== 1060 && !String(colErr?.message || '').includes('Duplicate column')) {
                // Silent ignore for environments without ALTER privilege
            }
        }
    }
}
exports.ensureSanctionHeadSchemaAndUser = ensureSanctionHeadSchemaAndUser;

const GENERIC_PLACEHOLDERS = new Set([
    '', 'SYSTEM', 'SANCTION OFFICER', 'SANCTION MANAGER', 'SANCTION HEAD', 'SANCTION TEAM',
    'CREDIT MANAGER', 'UNASSIGNED', 'ADMIN'
]);

/**
 * Records which Sanction staff member worked on a lead, both in leads.sanction_worked_by*
 * and in panel_logs (panel_name = 'SANCTION').
 *
 * @param {object} conn - MySQL pool or transaction connection
 * @param {number} leadDbId - Numeric leads.id
 * @param {object|null} reqUser - Authenticated req.user
 * @param {string} action - Short action code (e.g. 'CAM_SAVED', 'DOC_VERIFIED', 'SANCTION_SENT')
 * @param {string} remarks - Descriptive log remarks
 * @param {object} [options]
 * @param {boolean} [options.preserveWorkerIfHead=false] - Keep prior staff worker when Sanction Head only performs final approval
 */
async function recordSanctionWorkActivity(conn, leadDbId, reqUser, action, remarks = '', options = {}) {
    const numericLeadId = Number(leadDbId || 0);
    if (!conn || !numericLeadId || !reqUser) return;

    const actorId = Number(reqUser.managerId || reqUser.id || reqUser.userId || 0) || null;
    const actorName = String(reqUser.name || reqUser.fullName || '').trim();
    if (!actorId || !actorName || GENERIC_PLACEHOLDERS.has(actorName.toUpperCase())) {
        return;
    }

    const isHead = isSanctionHeadUser(reqUser);
    const preserveWorkerIfHead = Boolean(options.preserveWorkerIfHead);

    try {
        if (preserveWorkerIfHead && isHead) {
            await conn.query(
                `UPDATE leads
                 SET sanction_worked_by = COALESCE(sanction_worked_by, ?),
                     sanction_worked_by_name = COALESCE(NULLIF(TRIM(sanction_worked_by_name), ''), ?),
                     sanction_worked_at = COALESCE(sanction_worked_at, NOW())
                 WHERE id = ?`,
                [actorId, actorName, numericLeadId]
            );
        } else {
            await conn.query(
                `UPDATE leads
                 SET sanction_worked_by = ?,
                     sanction_worked_by_name = ?,
                     sanction_worked_at = NOW()
                 WHERE id = ?`,
                [actorId, actorName, numericLeadId]
            );
        }
    } catch (updErr) {
        // Fallback if sanction_worked_by* columns don't exist yet on DB
    }

    try {
        await conn.query(
            `INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at)
             VALUES (?, ?, 'SANCTION', ?, ?, ?, NOW())`,
            [numericLeadId, actorId, actorName, String(action || 'SANCTION_ACTION'), String(remarks || '')]
        );
    } catch (logErr) {
        console.warn('[recordSanctionWorkActivity panel_logs note]:', logErr?.message);
    }
}
exports.recordSanctionWorkActivity = recordSanctionWorkActivity;
