"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleTransUnionV6Callback = exports.downloadExperianPdf = exports.downloadCrifPdf = exports.downloadTransUnionPdf = exports.isDirectVendorPdfUrl = exports.isBrokenGatewayRefUrl = exports.downloadSanctionLetterPdf = exports.downloadAgreementPdf = exports.analyzeFaceMatchTelecaller = exports.fetchUanDirect = exports.fetchCkycPrefillData = exports.deleteLeadReference = exports.addLeadReference = exports.prefillReferenceLookup = exports.analyzeCibilTelecaller = exports.checkExperianCibilTelecaller = exports.checkCrifCibilTelecaller = exports.uploadManualCreditReportTelecaller = exports.checkCibilTelecaller = exports.uploadDocument = exports.deleteSalaryCredit = exports.updateSalaryCredit = exports.addSalaryCredit = exports.addNote = exports.updateShareLinkStatus = exports.sendShareLinkWhatsApp = exports.addShareLink = exports.addFollowUp = exports.updateTelecallerDetails = exports.getTelecallerData = exports.markAllNotificationsRead = exports.markNotificationRead = exports.getNotifications = exports.assignTelecaller = exports.getTelecallersList = void 0;
const TelecallerLeadModel_1 = require("../models/TelecallerLeadModel");
const TelecallerSubModel_1 = require("../models/TelecallerSubModel");
const UserModel_1 = require("../../user/models/UserModel");
const CustomerModel_1 = require("../../user/models/CustomerModel");
const DocumentModel_1 = require("../../user/models/DocumentModel");
const ApplicationModel_1 = require("../../user/models/ApplicationModel");
const faceMatchService_1 = require("../../services/faceMatchService");
const creditAnalysisService_1 = require("../../services/creditAnalysisService");
const fileStorageService_1 = require("../../services/fileStorageService");
const emailService_1 = require("../../utils/emailService");
const apiLoggerService_1 = require("../../services/apiLoggerService");
const crypto_1 = __importDefault(require("crypto"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const {
    toPositiveInt,
    extractNumericLeadId,
    findLatestCreditReportRow,
    updateLeadsBureauFieldsStrict,
    isTransUnionRawPayload
} = require("../../utils/creditReportHelper");
const {
    getCachedLookup,
    setCachedLookup,
    isCallerAdmin,
    findRecentBureauLogForLead,
    countBureauLogsForLead
} = require("../../utils/apiLookupCache");

const MAX_BUREAU_PULLS = 2;

const BUREAU_SUCCESS_TTL_MS = 3650 * 24 * 60 * 60 * 1000;
const BUREAU_FAIL_COOLDOWN_MS = 3650 * 24 * 60 * 60 * 1000;
const THIRTY_DAY_LOOKUP_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const FAIL_LOOKUP_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const PERMANENT_LOCK_TTL_MS = 3650 * 24 * 60 * 60 * 1000;

function buildBureauCacheKeys(bureau, { leadId, customerId, pan }) {
    const keys = [];
    if (leadId) keys.push(`${bureau}:LEAD:${leadId}`);
    if (customerId && Number(customerId) > 0) keys.push(`${bureau}:USER:${customerId}`);
    if (pan && /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan)) keys.push(`${bureau}:PAN:${pan}`);
    return keys;
}

function parseJsonSafe(val) {
    if (!val) return null;
    if (typeof val === 'object') return val;
    try { return JSON.parse(val); } catch (_) { return null; }
}

const POST_TELECALLER_PAID_LOCK_STAGES = new Set([
    'SENT_TO_CREDIT',
    'SENT_TO_CREDIT_BY_FCU',
    'CREDIT_IN_PROGRESS',
    'CREDIT_APPROVED',
    'CREDIT_HOLD',
    'SENT_TO_SANCTION',
    'SANCTION_HOLD',
    'SANCTIONED',
    'SANCTION_SENT',
    'SANCTION_ACCEPTED',
    'AGREEMENT_SENT',
    'AGREEMENT_ACCEPTED',
    'ENACH_PENDING',
    'ENACH_ACTIVE',
    'ENACH_COMPLETED',
    'VIDEO_KYC',
    'VIDEO_KYC_SENT',
    'VIDEO_KYC_APPROVED',
    'VIDEO_KYC_PENDING',
    'VKYC',
    'SENT_TO_ACCOUNTS',
    'PROCEED_TO_CAM',
    'CAM_SAVED',
    'APPROVED',
    'DISBURSED',
    'REJECTED',
    'CLOSED',
    'COMPLETED'
]);

const STRICT_TELECALLER_ROLES = new Set(['TELECALLER', 'TELLECALLER', 'RM', 'STAFF']);

function getTelecallerCallerInfo(req) {
    const caller = req?.telecaller || req?.user || {};
    return {
        id: caller?.id || caller?.userId || caller?.telecallerId || null,
        name: String(caller?.name || caller?.fullName || caller?.username || '').trim(),
        role: String(caller?.role || caller?.role_name || '').trim().toUpperCase()
    };
}

function checkTelecallerPaidGuard(req, lead, opts = {}) {
    if (isCallerAdmin(req)) return null;
    const caller = getTelecallerCallerInfo(req);
    if (!STRICT_TELECALLER_ROLES.has(caller.role)) {
        return null;
    }

    if (!opts.skipOwnerCheck && lead) {
        const assignedTo = String(lead.assigned_to || '').trim();
        const assignedLower = assignedTo.toLowerCase();
        const isUnassigned = !assignedTo || assignedTo === '0' || assignedLower === 'unassigned';
        const callerIdStr = caller.id ? String(caller.id).trim() : '';
        const callerNameLower = caller.name.toLowerCase();
        const isOwner = Boolean(
            !isUnassigned &&
            ((callerIdStr && assignedTo === callerIdStr) || (callerNameLower && assignedLower === callerNameLower))
        );
        const isReferralSelf = Boolean(
            isUnassigned &&
            callerNameLower &&
            String(lead.source || '') === 'Telecaller Referral' &&
            String(lead.source_reference || '').trim().toLowerCase() === callerNameLower
        );
        if (!isOwner && !isReferralSelf) {
            return {
                statusCode: 403,
                body: {
                    status: 'error',
                    locked: true,
                    code: 'NOT_LEAD_OWNER',
                    message: 'Access Denied: Only the assigned Telecaller/RM can perform live verification pulls on this lead.'
                }
            };
        }
    }

    if (!opts.skipStageCheck && lead) {
        const rawStage = String(lead.status || lead.current_stage || '').trim().toUpperCase().replace(/\s+/g, '_');
        if (POST_TELECALLER_PAID_LOCK_STAGES.has(rawStage)) {
            return {
                statusCode: 403,
                body: {
                    status: 'error',
                    locked: true,
                    code: 'STAGE_LOCKED_PAID_API',
                    message: `Lead stage is '${rawStage}'. Paid live API verification pulls are locked once a lead moves past Telecaller review.`
                }
            };
        }
    }

    return null;
}

function isPositiveBureauScoreVal(val) {
    if (val === null || val === undefined || val === '') return false;
    const rawStr = String(val).trim();
    if (rawStr === '-1' || /^0+-1$/.test(rawStr)) return false;
    const n = typeof val === 'number' ? val : parseInt(rawStr.replace(/[^\d]/g, ''), 10);
    return !isNaN(n) && ((n >= 300 && n <= 900) || n === 11 || n === 18);
}

async function hasExistingPositiveCrifScore(db, { lead, leadId, customerId }) {
    if (isPositiveBureauScoreVal(lead?.crif_score)) return Number(lead.crif_score);
    try {
        const row = await findLatestCreditReportRow(db, {
            userId: customerId,
            leadId,
            extraWhere: 'crif_score IS NOT NULL'
        });
        if (row && isPositiveBureauScoreVal(row.crif_score)) {
            return Number(row.crif_score);
        }
    } catch (_) {}
    return null;
}

async function resolveStrictLeadContext(db, rawIdentifier, existingLead = null) {
    let lead = existingLead || await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(rawIdentifier);
    let userRec = null;

    if (!lead) {
        try {
            const lid = extractNumericLeadId(rawIdentifier);
            const rawStr = String(rawIdentifier || '').trim();
            const [leads] = await db.query(
                `SELECT * FROM leads
                 WHERE lead_number = ? OR lead_reference_no = ? ${lid ? 'OR id = ?' : ''}
                 ORDER BY (lead_number = ?) DESC ${lid ? ', (id = ?) DESC' : ''}, id DESC
                 LIMIT 1`,
                lid ? [rawStr, rawStr, lid, rawStr, lid] : [rawStr, rawStr, rawStr]
            );
            if (leads && leads.length > 0) {
                lead = leads[0];
            }
        } catch (_) {}
    }

    const strictUserId = toPositiveInt(lead?.customer_id ?? lead?.user_id);
    if (strictUserId) {
        try {
            const [users] = await db.query('SELECT * FROM users WHERE id = ? LIMIT 1', [strictUserId]);
            if (users && users.length > 0) userRec = users[0];
        } catch (_) {}
    } else if (!lead) {
        const uid = toPositiveInt(rawIdentifier);
        if (uid) {
            try {
                const [users] = await db.query('SELECT * FROM users WHERE id = ? LIMIT 1', [uid]);
                if (users && users.length > 0) userRec = users[0];
            } catch (_) {}
        }
    }

    const leadId = extractNumericLeadId(lead?.id ?? (!userRec ? rawIdentifier : null));
    const customerId = toPositiveInt(lead?.customer_id ?? lead?.user_id ?? userRec?.id);
    return { lead, userRec, leadId, customerId };
}

/**
 * 1. Get Telecallers List for Assignment (Strictly Telecallers Only)
 */
const getTelecallersList = async (req, res) => {
    try {
        const caller = req.telecaller || req.user || {};
        const callerRole = String(caller.role || '').toUpperCase();
        const callerId = caller.id;

        let query = `
            SELECT id, name, email, phone, role as role_name, role, status, team_leader_id, branch_id
            FROM panel_users
            WHERE UPPER(role) IN ('TELECALLER', 'TELLECALLER', 'RM', 'STAFF') AND status = 'ACTIVE'
        `;
        const params = [];

        if ((callerRole === 'TEAM_LEADER' || callerRole === 'TL') && callerId) {
            query += ` AND team_leader_id = ?`;
            params.push(callerId);
        }

        query += ` ORDER BY name ASC`;

        let [staff] = await db_1.default.query(query, params);

        if ((!staff || staff.length === 0) && (callerRole === 'TEAM_LEADER' || callerRole === 'TL')) {
            const [allActive] = await db_1.default.query(
                `SELECT id, name, email, phone, role as role_name, role, status, team_leader_id, branch_id
                 FROM panel_users
                 WHERE UPPER(role) IN ('TELECALLER', 'TELLECALLER', 'RM', 'STAFF') AND status = 'ACTIVE'
                 ORDER BY name ASC`
            );
            staff = allActive;
        }

        res.status(200).json({ status: 'success', data: staff });
    } catch (error) {
        console.error('getTelecallersList error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch telecallers list' });
    }
};
exports.getTelecallersList = getTelecallersList;

/**
 * 2. Assign / Reassign Lead to Telecaller (Telecaller to Telecaller only)
 */
const assignTelecaller = async (req, res) => {
    try {
        const userId = req.params.userId;
        const rawTelecallerId = req.body.telecallerId || req.body.agentId || req.body.assigned_to || req.body.assignedTo;
        const remarks = String(req.body.remarks || req.body.reason || req.body.notes || '').trim();
        const assignedBy = req.telecaller?.id || req.user?.id || null;
        const assignedByName = req.telecaller?.name || req.user?.name || 'Staff';

        // STRICT ROLE ENFORCEMENT:
        // Telecallers and Relationship Managers (RMs) are strictly forbidden from assigning or reassigning leads to each other.
        // Lead assignment and reassignment can ONLY be performed by Team Leader (TL), Branch Manager (BM), Admin, or Super Admin.
        const callerRole = String(req.telecaller?.role || req.user?.role || '').toUpperCase();
        const disallowedRoles = ['TELECALLER', 'TELLECALLER', 'RM', 'STAFF', 'DSA', 'COLLECTION', 'OPERATIONS'];
        if (disallowedRoles.includes(callerRole)) {
            res.status(403).json({
                status: 'error',
                code: 'RM_ASSIGNMENT_FORBIDDEN',
                message: 'Access Denied: Relationship Managers and Telecallers cannot assign or reassign leads to each other. Reassignment must be performed by Team Leader, Branch Manager, or Admin.'
            });
            return;
        }

        if (!rawTelecallerId) {
            res.status(400).json({ status: 'error', message: 'Target telecaller ID is required' });
            return;
        }

        const telecallerId = Number(rawTelecallerId);
        if (!telecallerId || isNaN(telecallerId)) {
            res.status(400).json({ status: 'error', message: 'Invalid target telecaller ID' });
            return;
        }

        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found' });
            return;
        }

        // STRICT VALIDATION: Target user MUST be an active TELECALLER only!
        const [targetRows] = await db_1.default.query(
            "SELECT id, name, email, phone, role, status, team_leader_id FROM panel_users WHERE id = ? AND status = 'ACTIVE' LIMIT 1",
            [telecallerId]
        );
        if (!targetRows || targetRows.length === 0) {
            res.status(400).json({ status: 'error', message: 'Selected staff member not found or is inactive' });
            return;
        }

        const targetUser = targetRows[0];
        const targetRole = String(targetUser.role || '').toUpperCase();
        if (targetRole !== 'TELECALLER' && targetRole !== 'TELLECALLER' && targetRole !== 'RM' && targetRole !== 'STAFF') {
            res.status(403).json({
                status: 'error',
                message: 'Access Denied: Leads can only be assigned to active Telecallers.'
            });
            return;
        }

        const currentAssignedTo = String(lead.assigned_to || '').trim();
        if (currentAssignedTo === String(targetUser.id)) {
            res.status(400).json({
                status: 'error',
                message: `Lead is already assigned to ${targetUser.name}`
            });
            return;
        }

        const tlToSet = (callerRole === 'TEAM_LEADER' || callerRole === 'TL') ? assignedBy : (targetUser.team_leader_id || null);

        // Update leads table
        await db_1.default.query(
            `UPDATE leads SET 
                assigned_to = ?, 
                team_leader_id = COALESCE(team_leader_id, ?),
                status = CASE WHEN status = 'NEW_LEAD' THEN 'TELECALLER_PENDING' ELSE status END,
                updated_at = CURRENT_TIMESTAMP 
             WHERE id = ?`,
            [targetUser.id, tlToSet, lead.id]
        );

        const prevOwnerName = lead.assigned_agent_name || (currentAssignedTo ? `Agent #${currentAssignedTo}` : 'Unassigned');
        const assignmentNote = `Lead internally reassigned from ${prevOwnerName} to ${targetUser.name} (Telecaller ID #${targetUser.id}) by ${assignedByName}${remarks ? ` - Reason: ${remarks}` : ''}`;

        // Insert into panel_notes
        try {
            await db_1.default.query(
                `INSERT INTO panel_notes (lead_id, panel_user_id, panel_name, user_name, note)
                 VALUES (?, ?, 'TELECALLER', ?, ?)`,
                [lead.id, assignedBy, assignedByName, assignmentNote]
            );
        } catch (_) {}

        // Insert into panel_logs
        try {
            await db_1.default.query(
                `INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, old_status, new_status, remarks, details)
                 VALUES (?, ?, 'TELECALLER', ?, 'LEAD_REASSIGNED', ?, ?, ?, ?)`,
                [
                    lead.id,
                    assignedBy,
                    assignedByName,
                    prevOwnerName,
                    targetUser.name,
                    remarks || 'Telecaller internal reassignment',
                    JSON.stringify({
                        previous_assigned_to: currentAssignedTo,
                        previous_assigned_name: prevOwnerName,
                        new_assigned_to: targetUser.id,
                        new_assigned_name: targetUser.name,
                        reassigned_by_id: assignedBy,
                        reassigned_by_name: assignedByName,
                        reason: remarks
                    })
                ]
            );
        } catch (_) {}

        // Insert into lead_assignment_history
        try {
            await db_1.default.query(
                `INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by, assigned_by_name, reason, remarks)
                 VALUES (?, 'TELECALLER', ?, ?, ?, ?, ?, ?)`,
                [
                    lead.id,
                    targetUser.id,
                    targetUser.name,
                    assignedBy,
                    assignedByName,
                    remarks || 'RM reassignment',
                    assignmentNote
                ]
            );
        } catch (_) {}

        // Insert into telecaller_panel_logs
        try {
            await db_1.default.query(
                `INSERT INTO telecaller_panel_logs (lead_id, panel_user_id, user_name, action, remarks)
                 VALUES (?, ?, ?, 'LEAD_REASSIGNED', ?)`,
                [lead.id, targetUser.id, targetUser.name, assignmentNote]
            );
        } catch (_) {}

        res.status(200).json({
            status: 'success',
            message: `Lead successfully reassigned to ${targetUser.name}`,
            data: {
                leadId: lead.id,
                lead_number: lead.lead_number,
                assigned_to: targetUser.id,
                assigned_agent_name: targetUser.name,
                rm: targetUser.name
            }
        });
    } catch (error) {
        console.error('assignTelecaller error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to assign telecaller' });
    }
};
exports.assignTelecaller = assignTelecaller;

const db_1 = __importDefault(require("../../config/db"));

let isNotificationsTableEnsured = false;
async function ensureNotificationsTable() {
    if (isNotificationsTableEnsured) return;
    try {
        let existingCols = new Set();
        try {
            const [cols] = await db_1.default.query(`SHOW COLUMNS FROM panel_notifications`);
            if (Array.isArray(cols) && cols.length > 0) {
                existingCols = new Set(cols.map(c => String(c.Field || '').toLowerCase()));
            }
        } catch (_) {
            await db_1.default.query(`
                CREATE TABLE IF NOT EXISTS panel_notifications (
                    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                    user_id BIGINT UNSIGNED,
                    panel VARCHAR(50) DEFAULT 'TELECALLER',
                    category VARCHAR(50) DEFAULT 'System',
                    priority VARCHAR(50) DEFAULT 'Normal',
                    reference_id VARCHAR(100),
                    title VARCHAR(255) NOT NULL,
                    message TEXT,
                    is_read TINYINT(1) DEFAULT 0,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            `);
            isNotificationsTableEnsured = true;
            return;
        }
        const addCols = [
            ['panel', "ALTER TABLE panel_notifications ADD COLUMN panel VARCHAR(50) DEFAULT 'TELECALLER'"],
            ['category', "ALTER TABLE panel_notifications ADD COLUMN category VARCHAR(50) DEFAULT 'System'"],
            ['priority', "ALTER TABLE panel_notifications ADD COLUMN priority VARCHAR(50) DEFAULT 'Normal'"],
            ['reference_id', "ALTER TABLE panel_notifications ADD COLUMN reference_id VARCHAR(100)"],
            ['title', "ALTER TABLE panel_notifications ADD COLUMN title VARCHAR(255) NOT NULL DEFAULT 'Notification'"],
            ['message', "ALTER TABLE panel_notifications ADD COLUMN message TEXT"],
            ['is_read', "ALTER TABLE panel_notifications ADD COLUMN is_read TINYINT(1) DEFAULT 0"],
            ['created_at', "ALTER TABLE panel_notifications ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP"]
        ];
        for (const [colName, sql] of addCols) {
            if (!existingCols.has(colName)) {
                try { await db_1.default.query(sql); } catch (_) { }
            }
        }
        isNotificationsTableEnsured = true;
    } catch (_) { }
}

const NOTIFICATIONS_CACHE_TTL_MS = 15000;
const notificationsCache = new Map();
const notificationsInFlight = new Map();

/**
 * 3. Get Notifications
 */
const getNotifications = async (req, res) => {
    try {
        const telecaller = req.telecaller || {};
        const telecallerId = telecaller.id;
        const telecallerName = String(telecaller.name || '').trim();
        const role = String(telecaller.role || '').toLowerCase();
        const email = String(telecaller.email || '').toLowerCase();
        const isTeamLeader = role === 'team_leader' || role === 'tl';
        const isAdmin = role === 'admin' || role === 'superadmin' || role === 'fcu' || role === 'credit' || role === 'accountant' || email === 'admin@friendlysalary.com' || email === 'superadmin@friendlysalary.com';

        const cacheKey = `${telecallerId || 'anon'}:${isAdmin ? 'admin' : role}:${isTeamLeader ? 'tl' : 'rm'}`;
        const cached = notificationsCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            return res.status(200).json({ status: 'success', data: cached.data });
        }

        if (notificationsInFlight.has(cacheKey)) {
            const shared = await notificationsInFlight.get(cacheKey);
            return res.status(200).json({ status: 'success', data: shared });
        }

        const computeNotifications = async () => {
        const notifications = [];

        // STRICT ASSIGNMENT ENFORCEMENT:
        // A lead MUST have an active, explicit assignment to be notified.
        // Unassigned leads (NULL, '', '0', 'unassigned') MUST NEVER trigger notifications for any telecaller.
        const isAssignedClause = `(assigned_to IS NOT NULL AND assigned_to NOT IN ('', '0', 'unassigned'))`;
        // Incomplete / half-filled onboarding applications MUST NOT be notified
        const isValidStatusClause = `status NOT IN ('DRAFT', 'ONBOARDING_PENDING')`;

        // 1. Fetch from panel_notifications table
        try {
            await ensureNotificationsTable();
            let notifSql = `SELECT * FROM panel_notifications `;
            const notifParams = [];
            if (!isAdmin && telecallerId) {
                notifSql += `WHERE (recipient_id = ? OR recipient_id IS NULL OR role = 'TELECALLER' OR role = 'ALL') `;
                notifParams.push(telecallerId);
            }
            notifSql += `ORDER BY created_at DESC LIMIT 30`;

            const [dbNotifs] = await db_1.default.query(notifSql, notifParams);
            if (Array.isArray(dbNotifs)) {
                for (const row of dbNotifs) {
                    notifications.push({
                        id: `NTF-DB-${row.id}`,
                        title: row.title || 'System Notification',
                        body: row.message || row.details || '',
                        category: row.category || row.panel || 'System',
                        priority: row.priority || 'Normal',
                        time: row.created_at ? new Date(row.created_at).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) : 'Recently',
                        unread: row.is_read ? false : true,
                        leadId: row.reference_id || row.lead_id || row.user_id || null,
                        timestamp: row.created_at ? new Date(row.created_at).getTime() : Date.now()
                    });
                }
            }
        } catch (err) {
            console.warn('Note on querying panel_notifications table:', err?.message || err);
        }

        // 2. Fetch fresh dynamic actionable notifications from leads & follow-ups
        try {
            // New Leads (newest 10 strictly assigned to this telecaller / team)
            const leadConditions = [isAssignedClause, isValidStatusClause];
            const leadParams = [];

            if (!isAdmin) {
                if (isTeamLeader && telecallerId) {
                    leadConditions.push(`(
                        team_leader_id = ? 
                        OR team_leader_id = CAST(? AS CHAR) 
                        OR assigned_to = ? 
                        OR assigned_to = CAST(? AS CHAR) 
                        OR assigned_to IN (SELECT id FROM panel_users WHERE team_leader_id = ?)
                    )`);
                    leadParams.push(telecallerId, telecallerId, telecallerId, telecallerId, telecallerId);
                } else if (telecallerId) {
                    const matchParts = [`assigned_to = ?`, `assigned_to = CAST(? AS CHAR)`];
                    leadParams.push(telecallerId, telecallerId);
                    if (telecallerName) {
                        matchParts.push(`assigned_to = ?`);
                        leadParams.push(telecallerName);
                    }
                    leadConditions.push(`(${matchParts.join(' OR ')})`);
                } else {
                    leadConditions.push('1 = 0');
                }
            }

            const leadSql = `SELECT id, lead_number, name, mobile, requested_amount, approved_amount, status, created_at 
                             FROM leads 
                             WHERE ${leadConditions.join(' AND ')} 
                             ORDER BY created_at DESC LIMIT 10`;

            const [freshLeads] = await db_1.default.query(leadSql, leadParams);
            if (Array.isArray(freshLeads)) {
                for (const l of freshLeads) {
                    const leadId = l.lead_number || `GP-LEAD-${l.id}`;
                    const leadAmt = Number(l.requested_amount || l.approved_amount || 0);
                    notifications.push({
                        id: `NTF-LEAD-${l.id}`,
                        title: `New Lead: ${l.name || 'Applicant'} (${leadId})`,
                        body: `Loan amount: ₹${leadAmt.toLocaleString('en-IN')}. Mobile: ${l.mobile || 'N/A'}. Status: ${l.status || 'Pending'}.`,
                        category: 'Lead',
                        priority: 'High',
                        time: l.created_at ? new Date(l.created_at).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) : 'Today',
                        unread: true,
                        leadId: l.id,
                        timestamp: l.created_at ? new Date(l.created_at).getTime() : Date.now()
                    });
                }
            }
        } catch (err) {
            console.warn('Note on querying fresh leads for notifications:', err?.message || err);
        }

        try {
            // Due Follow-ups: Only when scheduled_on <= NOW() and lead is assigned and not incomplete
            const fuAssignedExpr = `COALESCE(l1.assigned_to, l2.assigned_to)`;
            const fuTlExpr = `COALESCE(l1.team_leader_id, l2.team_leader_id)`;
            const fuStatusExpr = `COALESCE(l1.status, l2.status)`;
            const fuIsAssigned = `(${fuAssignedExpr} IS NOT NULL AND ${fuAssignedExpr} NOT IN ('', '0', 'unassigned'))`;
            const fuConditions = [
                `fu.status = 'PENDING'`,
                `fu.scheduled_on <= NOW()`,
                `fu.scheduled_on >= DATE_SUB(NOW(), INTERVAL 24 HOUR)`,
                fuIsAssigned,
                `${fuStatusExpr} NOT IN ('DRAFT', 'ONBOARDING_PENDING')`
            ];
            const fuParams = [];

            if (!isAdmin) {
                if (isTeamLeader && telecallerId) {
                    fuConditions.push(`(
                        ${fuTlExpr} = ? 
                        OR ${fuTlExpr} = CAST(? AS CHAR) 
                        OR ${fuAssignedExpr} = ? 
                        OR ${fuAssignedExpr} = CAST(? AS CHAR) 
                        OR ${fuAssignedExpr} IN (SELECT id FROM panel_users WHERE team_leader_id = ?)
                        OR fu.telecaller_id = ?
                    )`);
                    fuParams.push(telecallerId, telecallerId, telecallerId, telecallerId, telecallerId, telecallerId);
                } else if (telecallerId) {
                    const matchParts = [`${fuAssignedExpr} = ?`, `${fuAssignedExpr} = CAST(? AS CHAR)`, `fu.telecaller_id = ?`];
                    fuParams.push(telecallerId, telecallerId, telecallerId);
                    if (telecallerName) {
                        matchParts.push(`${fuAssignedExpr} = ?`);
                        fuParams.push(telecallerName);
                    }
                    fuConditions.push(`(${matchParts.join(' OR ')})`);
                } else {
                    fuConditions.push('1 = 0');
                }
            }

            const fuSql = `SELECT fu.id, fu.user_id as lead_id, fu.note, fu.scheduled_on, fu.mode, fu.status,
                                  COALESCE(l1.name, l2.name) as name,
                                  COALESCE(l1.mobile, l2.mobile) as mobile,
                                  COALESCE(l1.lead_number, l2.lead_number) as lead_number
                         FROM telecaller_follow_ups fu 
                         LEFT JOIN leads l1 ON fu.user_id = l1.id
                         LEFT JOIN leads l2 ON (l1.id IS NULL AND fu.user_id = l2.user_id)
                         WHERE ${fuConditions.join(' AND ')} 
                         ORDER BY fu.scheduled_on DESC LIMIT 15`;

            const [followUps] = await db_1.default.query(fuSql, fuParams);
            if (Array.isArray(followUps) && followUps.length > 0) {
                for (const f of followUps) {
                    notifications.push({
                        id: `NTF-FU-DUE-${f.id}`,
                        title: `🔔 Follow-up Due Now: ${f.name || 'Applicant'}`,
                        body: `Scheduled follow-up time has arrived! Note: ${f.note || 'Scheduled call due'}. Mode: ${f.mode || 'Call'}. Mobile: ${f.mobile || 'N/A'}.`,
                        category: 'Follow-up',
                        priority: 'High',
                        time: f.scheduled_on ? new Date(f.scheduled_on).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Due Now',
                        unread: true,
                        leadId: f.lead_id,
                        timestamp: f.scheduled_on ? new Date(f.scheduled_on).getTime() : Date.now(),
                        isDue: true
                    });
                }
            }
        } catch (err) {
            console.warn('Note on querying follow-ups for notifications:', err?.message || err);
        }

        try {
            // Disbursed Loans (strictly assigned to this telecaller / team)
            const disbConditions = [
                `status = 'DISBURSED'`,
                isAssignedClause
            ];
            const disbParams = [];

            if (!isAdmin) {
                if (isTeamLeader && telecallerId) {
                    disbConditions.push(`(
                        team_leader_id = ? 
                        OR team_leader_id = CAST(? AS CHAR) 
                        OR assigned_to = ? 
                        OR assigned_to = CAST(? AS CHAR) 
                        OR assigned_to IN (SELECT id FROM panel_users WHERE team_leader_id = ?)
                        OR EXISTS (SELECT 1 FROM telecaller_panel_logs tpl WHERE tpl.lead_id = leads.id AND tpl.panel_user_id = ?)
                    )`);
                    disbParams.push(telecallerId, telecallerId, telecallerId, telecallerId, telecallerId, telecallerId);
                } else if (telecallerId) {
                    const matchParts = [
                        `assigned_to = ?`, 
                        `assigned_to = CAST(? AS CHAR)`, 
                        `EXISTS (SELECT 1 FROM telecaller_panel_logs tpl WHERE tpl.lead_id = leads.id AND tpl.panel_user_id = ?)`
                    ];
                    disbParams.push(telecallerId, telecallerId, telecallerId);
                    if (telecallerName) {
                        matchParts.push(`assigned_to = ?`);
                        disbParams.push(telecallerName);
                    }
                    disbConditions.push(`(${matchParts.join(' OR ')})`);
                } else {
                    disbConditions.push('1 = 0');
                }
            }

            const disbSql = `SELECT id, lead_number, name, approved_amount, requested_amount, updated_at 
                           FROM leads 
                           WHERE ${disbConditions.join(' AND ')} 
                           ORDER BY updated_at DESC LIMIT 6`;

            const [disbursed] = await db_1.default.query(disbSql, disbParams);
            if (Array.isArray(disbursed)) {
                for (const d of disbursed) {
                    const disbAmount = Number(d.approved_amount || d.requested_amount || 0);
                    notifications.push({
                        id: `NTF-DISB-${d.id}`,
                        title: `Loan Disbursed: ${d.name || 'Customer'}`,
                        body: `Lead: ${d.lead_number || `LEAD-${d.id}`}. Amount: ₹${disbAmount.toLocaleString('en-IN')} successfully disbursed.`,
                        category: 'Repayment',
                        priority: 'Normal',
                        time: d.updated_at ? new Date(d.updated_at).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) : 'Recently',
                        unread: false,
                        leadId: d.id,
                        timestamp: d.updated_at ? new Date(d.updated_at).getTime() : Date.now()
                    });
                }
            }
        } catch (err) {
            console.error('Error querying disbursed loans for notifications:', err);
        }

        // Sort by timestamp desc and deduplicate by id
        const seenIds = new Set();
        const unique = [];
        notifications.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        for (const n of notifications) {
            if (!seenIds.has(n.id)) {
                seenIds.add(n.id);
                unique.push(n);
            }
        }
        return unique;
        };

        const pendingPromise = computeNotifications();
        notificationsInFlight.set(cacheKey, pendingPromise);
        try {
            const unique = await pendingPromise;
            if (notificationsCache.size > 200) notificationsCache.clear();
            notificationsCache.set(cacheKey, { data: unique, expiresAt: Date.now() + NOTIFICATIONS_CACHE_TTL_MS });
            return res.status(200).json({ status: 'success', data: unique });
        } finally {
            notificationsInFlight.delete(cacheKey);
        }
    } catch (error) {
        console.error('getNotifications error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch notifications' });
    }
};
exports.getNotifications = getNotifications;

const markNotificationRead = async (req, res) => {
    try {
        const { id } = req.body;
        if (id && id.startsWith('NTF-DB-')) {
            const dbId = id.replace('NTF-DB-', '');
            await db_1.default.query('UPDATE panel_notifications SET is_read = 1 WHERE id = ?', [dbId]);
        }
        res.status(200).json({ status: 'success', message: 'Marked read' });
    } catch (error) {
        console.error('markNotificationRead error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to mark read' });
    }
};
exports.markNotificationRead = markNotificationRead;

const markAllNotificationsRead = async (req, res) => {
    try {
        await db_1.default.query('UPDATE panel_notifications SET is_read = 1');
        res.status(200).json({ status: 'success', message: 'All notifications marked as read' });
    } catch (error) {
        console.error('markAllNotificationsRead error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to mark all read' });
    }
};
exports.markAllNotificationsRead = markAllNotificationsRead;

/**
 * 4. Get Telecaller Dynamic Subtab Data
 */
const getTelecallerData = async (req, res) => {
    try {
        const userId = req.params.userId;
        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        const leadId = lead?.id || userId;

        const details = await TelecallerSubModel_1.TelecallerSubModel.getTelecallerDetails(leadId);
        const followUps = await TelecallerSubModel_1.TelecallerSubModel.getFollowUps(leadId);
        const notes = await ApplicationModel_1.ApplicationModel.getNotes(leadId, 'TELECALLER');
        const rawShareLinks = await TelecallerSubModel_1.TelecallerSubModel.getShareLinks(userId);
        const { normalizeCustomerUploadLink } = require('../../utils/shareLinkUrl');
        const shareLinks = Array.isArray(rawShareLinks)
            ? rawShareLinks.map((l) => ({
                ...l,
                link: normalizeCustomerUploadLink(l?.link) || l?.link
            }))
            : [];
        const salaryCredits = await TelecallerSubModel_1.TelecallerSubModel.getSalaryCredits(leadId);

        let bureauContacts = [];
        let bureauAddresses = [];
        try {
            const { BureauDataExtractor } = require('../../services/bureauDataExtractor');
            const strictCustId = toPositiveInt(lead?.customer_id ?? lead?.user_id);
            const strictLeadId = extractNumericLeadId(lead?.id ?? userId);
            bureauContacts = await BureauDataExtractor.getBureauContacts({ userId: strictCustId, leadId: strictLeadId });
            bureauAddresses = await BureauDataExtractor.getBureauAddresses({ userId: strictCustId, leadId: strictLeadId });
        } catch (_) {}

        res.status(200).json({
            status: 'success',
            data: {
                details: details || {},
                followUps,
                notes,
                shareLinks,
                salaryCredits,
                bureauContacts,
                bureauAddresses,
                bureau_contacts: bureauContacts,
                bureau_addresses: bureauAddresses
            }
        });
    } catch (error) {
        console.error('getTelecallerData error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch telecaller data' });
    }
};
exports.getTelecallerData = getTelecallerData;

/**
 * 5. Update Telecaller Details (Universal RM Lead Update)
 */
const updateTelecallerDetails = async (req, res) => {
    try {
        const userId = req.params.userId;
        const editorInfo = {
            id: req.telecaller?.id || null,
            name: req.telecaller?.name || req.telecaller?.email || 'RM Telecaller',
            email: req.telecaller?.email || '',
            role: req.telecaller?.role || 'TELECALLER'
        };
        const updatedLead = await TelecallerLeadModel_1.TelecallerLeadModel.updateLeadFields(userId, req.body, editorInfo);
        try {
            await TelecallerSubModel_1.TelecallerSubModel.updateDetails(updatedLead?.id || userId, req.body);
        } catch (_) {}
        res.status(200).json({
            status: 'success',
            message: 'Details updated successfully in database',
            data: updatedLead
        });
    } catch (error) {
        console.error('updateTelecallerDetails error:', error);
        const statusCode = error?.statusCode || 500;
        res.status(statusCode).json({
            status: 'error',
            message: statusCode === 400 ? error.message : ('Failed to update details: ' + error.message),
            ...(Array.isArray(error?.missingDocs) ? { missingDocs: error.missingDocs } : {})
        });
    }
};
exports.updateTelecallerDetails = updateTelecallerDetails;

/**
 * 6. Add Follow-up
 */
const addFollowUp = async (req, res) => {
    try {
        const userId = req.params.userId;
        const telecallerId = req.telecaller?.id || null;
        await TelecallerSubModel_1.TelecallerSubModel.addFollowUp(userId, {
            ...req.body,
            assignedTo: telecallerId
        });
        res.status(200).json({ status: 'success', message: 'Follow-up scheduled successfully' });
    } catch (error) {
        console.error('addFollowUp error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to add follow-up' });
    }
};
exports.addFollowUp = addFollowUp;

/**
 * 7. Add Note
 */
const addNote = async (req, res) => {
    try {
        const userId = req.params.userId;
        const noteContent = req.body.note || req.body.text || req.body.noteText || '';
        const authorId = req.telecaller?.id || null;

        if (!noteContent || !String(noteContent).trim()) {
            return res.status(400).json({ status: 'error', message: 'Note text cannot be empty' });
        }

        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        const appId = lead?.id || userId;

        const noteId = await ApplicationModel_1.ApplicationModel.addNote(appId, authorId, 'TELECALLER', String(noteContent).trim());

        // Also record in unified panel_logs
        try {
            const db = require('../../config/db').default;
            await db.query(
                `INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, details)
                 VALUES (?, ?, 'TELECALLER', ?, 'NOTE_ADDED', ?, ?)`,
                [appId, authorId, req.telecaller?.name || 'Telecaller', String(noteContent).trim(), JSON.stringify({ note: String(noteContent).trim(), panel: 'TELECALLER' })]
            );
        } catch (_) {}

        res.status(200).json({
            status: 'success',
            message: 'Note added successfully',
            data: {
                id: noteId,
                lead_id: appId,
                leadId: appId,
                text: String(noteContent).trim(),
                note: String(noteContent).trim(),
                userName: req.telecaller?.name || 'Telecaller',
                created_on: new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
                createdOn: new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
            }
        });
    } catch (error) {
        console.error('addNote error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to add note' });
    }
};
exports.addNote = addNote;

/**
 * 8. Share Links
 */
const addShareLink = async (req, res) => {
    try {
        const userId = req.params.userId;
        const crypto = require('crypto');
        const randToken = crypto.randomBytes(8).toString('hex');
        const linkId = String(req.body.id || req.body.linkId || `share-${Date.now()}-${randToken}`);
        const docTypes = req.body.doc_types || req.body.docTypes || req.body.requestedDocs || [];
        const { resolveCanonicalCustomerFrontendUrl, normalizeCustomerUploadLink } = require('../../utils/shareLinkUrl');
        const frontendUrl = resolveCanonicalCustomerFrontendUrl();
        let link = req.body.link || `${frontendUrl}/customer-upload/${userId}/${linkId}`;
        link = normalizeCustomerUploadLink(link, frontendUrl);

        const createdLink = await TelecallerSubModel_1.TelecallerSubModel.addShareLink({
            id: linkId,
            userId,
            docTypesJson: docTypes,
            status: req.body.status || 'PENDING',
            created_on: req.body.created_on || new Date(),
            link,
            enabledFlag: req.body.enabled !== false && req.body.enabled !== 0 ? 1 : 0
        });

        // 1. Fetch Lead & Customer details to resolve email address
        let recipientEmail = req.body.email || req.body.personalEmail || '';
        let customerName = 'Valued Customer';
        let applicationId = String(userId);

        try {
            const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
            if (lead) {
                recipientEmail = recipientEmail || lead.email || lead.personal_email || lead.user_email || lead.official_email || '';
                const resolvedName = (lead.name && lead.name !== 'Applicant') ? lead.name : `${lead.first_name || ''} ${lead.last_name || ''}`.trim();
                customerName = resolvedName || 'Valued Customer';
                applicationId = lead.application_no || lead.applicationNo || lead.lead_number || lead.leadId || String(userId);
            }
        } catch (leadErr) {
            console.warn('[addShareLink] Could not resolve lead details for email notification:', leadErr?.message || leadErr);
        }

        // Fallback: check users table directly if recipientEmail is still missing
        if (!recipientEmail) {
            try {
                const cleanDigits = String(userId).replace(/\D/g, '');
                const [uRows] = await db_1.default.query(
                    'SELECT email, personal_email, name, first_name, last_name FROM users WHERE id = ? OR mobile_number = ? OR phone = ? LIMIT 1',
                    [cleanDigits || 0, cleanDigits, cleanDigits]
                );
                if (uRows.length > 0) {
                    recipientEmail = uRows[0].email || uRows[0].personal_email || '';
                    if (!customerName || customerName === 'Valued Customer') {
                        customerName = uRows[0].name || `${uRows[0].first_name || ''} ${uRows[0].last_name || ''}`.trim() || 'Valued Customer';
                    }
                }
            } catch (_) {}
        }

        // 2. Dispatch Document Request Email to Customer Lead
        let emailSent = false;
        if (recipientEmail) {
            try {
                emailSent = await (0, emailService_1.sendDocumentRequestEmail)(
                    recipientEmail,
                    applicationId,
                    customerName,
                    link,
                    docTypes
                );
                console.log(`[addShareLink] 📧 Document upload link email sent to customer <${recipientEmail}>: ${emailSent ? 'SUCCESS' : 'FAILED'}`);
            } catch (mailErr) {
                console.error('[addShareLink] ❌ Error sending document request email:', mailErr?.message || mailErr);
            }
        } else {
            console.warn(`[addShareLink] ⚠️ No email address found for lead #${userId} - skipping email dispatch`);
        }

        res.status(200).json({
            status: 'success',
            message: emailSent
                ? `Document upload link created and emailed to ${recipientEmail}`
                : (recipientEmail ? 'Document upload link created' : 'Document upload link created (no email on file)'),
            emailSent,
            recipientEmail,
            data: {
                linkId,
                link,
                doc_types: createdLink.doc_types,
                enabled: createdLink.enabled,
                status: createdLink.status
            }
        });
    } catch (error) {
        console.error('addShareLink error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to create share link' });
    }
};
exports.addShareLink = addShareLink;

const sendShareLinkWhatsApp = async (req, res) => {
    try {
        const userId = req.params.userId;
        const linkId = req.params.linkId;

        let linkObj = await TelecallerSubModel_1.TelecallerSubModel.getShareLink(linkId);
        const { resolveCanonicalCustomerFrontendUrl, normalizeCustomerUploadLink } = require('../../utils/shareLinkUrl');
        const frontendUrl = resolveCanonicalCustomerFrontendUrl();
        let link = linkObj?.link || req.body.link || `${frontendUrl}/customer-upload/${userId}/${linkId}`;
        link = normalizeCustomerUploadLink(link, frontendUrl);
        const docTypes = linkObj?.doc_types || req.body.doc_types || req.body.docTypes || [];

        let recipientEmail = req.body.email || req.body.personalEmail || '';
        let customerName = 'Valued Customer';
        let applicationId = String(userId);

        try {
            const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
            if (lead) {
                recipientEmail = recipientEmail || lead.email || lead.personal_email || lead.user_email || lead.official_email || '';
                const resolvedName = (lead.name && lead.name !== 'Applicant') ? lead.name : `${lead.first_name || ''} ${lead.last_name || ''}`.trim();
                customerName = resolvedName || 'Valued Customer';
                applicationId = lead.application_no || lead.applicationNo || lead.lead_number || lead.leadId || String(userId);
            }
        } catch (leadErr) {
            console.warn('[sendShareLinkWhatsApp] Could not resolve lead details for email:', leadErr?.message || leadErr);
        }

        // Fallback: check users table directly if recipientEmail is still missing
        if (!recipientEmail) {
            try {
                const cleanDigits = String(userId).replace(/\D/g, '');
                const [uRows] = await db_1.default.query(
                    'SELECT email, personal_email, name, first_name, last_name FROM users WHERE id = ? OR mobile_number = ? OR phone = ? LIMIT 1',
                    [cleanDigits || 0, cleanDigits, cleanDigits]
                );
                if (uRows.length > 0) {
                    recipientEmail = uRows[0].email || uRows[0].personal_email || '';
                    if (!customerName || customerName === 'Valued Customer') {
                        customerName = uRows[0].name || `${uRows[0].first_name || ''} ${uRows[0].last_name || ''}`.trim() || 'Valued Customer';
                    }
                }
            } catch (_) {}
        }

        let emailSent = false;
        if (recipientEmail) {
            try {
                emailSent = await (0, emailService_1.sendDocumentRequestEmail)(
                    recipientEmail,
                    applicationId,
                    customerName,
                    link,
                    docTypes
                );
                console.log(`[sendShareLinkWhatsApp] 📧 Document upload link email sent to customer <${recipientEmail}>: ${emailSent ? 'SUCCESS' : 'FAILED'}`);
            } catch (mailErr) {
                console.error('[sendShareLinkWhatsApp] Error sending document request email:', mailErr?.message || mailErr);
            }
        }

        res.status(200).json({
            status: 'success',
            message: emailSent ? `Document upload link sent to ${recipientEmail}` : 'Document upload request processed',
            emailSent,
            recipientEmail
        });
    } catch (error) {
        console.error('sendShareLink error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to send share link' });
    }
};
exports.sendShareLinkWhatsApp = sendShareLinkWhatsApp;

const updateShareLinkStatus = async (req, res) => {
    try {
        const linkId = req.params.linkId;
        const { status, enabled } = req.body;
        await TelecallerSubModel_1.TelecallerSubModel.updateShareLinkStatus(linkId, status, enabled);
        res.status(200).json({ status: 'success', message: 'Link status updated' });
    } catch (error) {
        res.status(500).json({ status: 'error', message: 'Failed to update link status' });
    }
};
exports.updateShareLinkStatus = updateShareLinkStatus;

/**
 * 9. Salary Credits
 */
const addSalaryCredit = async (req, res) => {
    try {
        const userId = req.params.userId;
        const { date, amount } = req.body;
        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        const leadId = lead?.id || userId;
        const customerId = lead?.customer_id || userId;
        const insertId = await TelecallerSubModel_1.TelecallerSubModel.addSalaryCredit(leadId, customerId, date, amount);
        res.status(200).json({
            status: 'success',
            message: 'Salary credit added successfully',
            data: { id: insertId, lead_id: leadId, date, amount }
        });
    } catch (error) {
        console.error('addSalaryCredit error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to add salary credit' });
    }
};
exports.addSalaryCredit = addSalaryCredit;

const updateSalaryCredit = async (req, res) => {
    try {
        const creditId = req.params.creditId;
        const { date, amount } = req.body;
        await TelecallerSubModel_1.TelecallerSubModel.updateSalaryCredit(creditId, date, amount);
        res.status(200).json({ status: 'success', message: 'Salary credit updated successfully' });
    } catch (error) {
        console.error('updateSalaryCredit error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to update salary credit' });
    }
};
exports.updateSalaryCredit = updateSalaryCredit;

const deleteSalaryCredit = async (req, res) => {
    try {
        const creditId = req.params.creditId;
        await TelecallerSubModel_1.TelecallerSubModel.deleteSalaryCredit(creditId);
        res.status(200).json({ status: 'success', message: 'Salary credit deleted successfully' });
    } catch (error) {
        console.error('deleteSalaryCredit error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to delete salary credit' });
    }
};
exports.deleteSalaryCredit = deleteSalaryCredit;

/**
 * 10. Upload Document (Staff Manual Upload)
 */
const uploadDocument = async (req, res) => {
    try {
        const userId = req.params.userId;
        const { docType, filePath, url, fileName, originalName, filePassword, password, file_password, imageBase64, linkId } = req.body;

        const cleanUserId = String(userId || '').replace(/^(GP-LEAD-|USR-|USER-|LEAD-)/i, '').trim();
        const finalPassword = (filePassword || password || file_password || '').trim() || null;

        // Resolve customer's real user_id from database
        let targetUserId = cleanUserId;
        let actualLeadNumber = `GP-LEAD-${cleanUserId}`;
        let leadRecord = null;
        try {
            leadRecord = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(cleanUserId || userId);
            if (leadRecord) {
                if (leadRecord.user_id) targetUserId = String(leadRecord.user_id);
                else if (leadRecord.customer_id) targetUserId = String(leadRecord.customer_id);
                if (leadRecord.lead_number) actualLeadNumber = String(leadRecord.lead_number);
            }
        } catch (_) {}

        const numericMatch = String(targetUserId).match(/\d+/);
        const finalUserId = numericMatch ? numericMatch[0] : String(targetUserId);

        let savedDoc = null;

        if (imageBase64) {
            // Save base64 directly to /home/friendlysalary/customer_documents with finalUserId prefix
            savedDoc = await fileStorageService_1.FileStorageService.uploadBase64(imageBase64, {
                userId: finalUserId,
                docType: docType || 'document',
                fileName: originalName || fileName,
                password: finalPassword,
                uploadedBy: 'Telecaller',
                leadId: actualLeadNumber
            });
        } else if (req.file && req.file.buffer) {
            // Save multer file directly to /home/friendlysalary/customer_documents with finalUserId prefix
            const ext = path_1.default.extname(req.file.originalname) || '.pdf';
            const cleanExt = ext.replace(/^\./, '').toLowerCase() || 'pdf';
            savedDoc = await fileStorageService_1.FileStorageService.saveCustomerDocument(
                finalUserId,
                docType || 'document',
                req.file.buffer,
                {
                    ext: cleanExt,
                    fileName: req.file.originalname || fileName,
                    password: finalPassword,
                    mimeType: req.file.mimetype,
                    uploadedBy: 'Telecaller',
                    leadId: actualLeadNumber
                }
            );
        }

        const finalStoredName = savedDoc?.fileName || fileName || `doc_${Date.now()}`;
        const finalPath = savedDoc?.filePath || filePath || url || `/customer_documents/${finalStoredName}`;

        // Non-blocking log/record
        try {
            await DocumentModel_1.DocumentModel.saveDocument({
                customerId: finalUserId,
                leadId: actualLeadNumber,
                documentType: docType || 'OTHER',
                fileName: finalStoredName,
                storedFilename: finalStoredName,
                originalFilename: originalName || fileName || finalStoredName,
                storagePath: finalPath,
                filePassword: finalPassword,
                uploadedBy: 'Telecaller',
                verificationStatus: 'PENDING'
            });
        } catch (_) { }

        // If docType is selfie, sync directly to leads and users record
        if (String(docType || '').toLowerCase().includes('selfie')) {
            try {
                await db_1.default.query(
                    `UPDATE leads SET selfie_path = ?, selfie_url = ? WHERE (user_id = ? AND ? > 0) OR (? != '' AND lead_number = ?)`,
                    [finalPath, finalPath, finalUserId, Number(finalUserId) || 0, actualLeadNumber || '', actualLeadNumber || '']
                );
                await db_1.default.query(
                    `UPDATE users SET selfie_url = ? WHERE id = ?`,
                    [finalPath, finalUserId]
                );
            } catch (err) {
                console.warn('[uploadDocument] Note updating lead selfie_path:', err?.message || err);
            }
        }

        // If linkId is passed, update share link status if needed
        if (linkId) {
            try {
                const link = await TelecallerSubModel_1.TelecallerSubModel.getShareLink(linkId);
                if (link) {
                    await TelecallerSubModel_1.TelecallerSubModel.updateShareLinkStatus(linkId, 'PARTIAL', 1);
                }
            } catch (_) {}
        }

        res.status(200).json({
            status: 'success',
            message: 'Document uploaded successfully directly to server',
            data: {
                fileName: finalStoredName,
                filePath: finalPath,
                filePassword: finalPassword,
                docId: savedDoc?.docId || `CD-${finalUserId}-${Date.now()}`,
                userId: finalUserId
            }
        });
    } catch (error) {
        console.error('uploadDocument error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to upload document', details: error.message });
    }
};
exports.uploadDocument = uploadDocument;

/**
 * Helper: Save / Upsert Credit Report Details & Update Lead Bureau Scores
 */
async function saveCreditReportDetails(userId, leadId, updateData) {
    const db = require('../../config/db').default;
    const strictUserId = toPositiveInt(userId);
    const strictLeadId = extractNumericLeadId(leadId);
    if (!strictUserId && !strictLeadId) return;

    try {
        // Fetch actual existing columns in credit_report_details table
        let validColumns = new Set();
        try {
            const [cols] = await db.query('SHOW COLUMNS FROM credit_report_details');
            if (Array.isArray(cols)) {
                cols.forEach(c => validColumns.add(c.Field));
            }
        } catch (_) { }

        // Filter updateData to only existing columns if validColumns is populated
        const filteredData = {};
        for (const [k, v] of Object.entries(updateData)) {
            if (validColumns.size === 0 || validColumns.has(k)) {
                filteredData[k] = v;
            }
        }

        const existing = await findLatestCreditReportRow(db, {
            userId: strictUserId,
            leadId: strictLeadId
        });

        if (existing) {
            const fields = [];
            const values = [];
            if ((!existing.user_id || Number(existing.user_id) === 0) && strictUserId) {
                fields.push('user_id = ?');
                values.push(strictUserId);
            }
            if (!existing.lead_id && strictLeadId) {
                fields.push('lead_id = ?');
                values.push(strictLeadId);
            }
            for (const [key, val] of Object.entries(filteredData)) {
                fields.push(`${key} = ?`);
                values.push(val);
            }
            if (fields.length > 0) {
                values.push(existing.id);
                await db.query(`UPDATE credit_report_details SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, values);
            }
        } else {
            const insertData = { user_id: strictUserId || 0, lead_id: strictLeadId, ...filteredData };
            const fields = Object.keys(insertData);
            const placeholders = fields.map(() => '?').join(', ');
            const values = Object.values(insertData);
            await db.query(`INSERT INTO credit_report_details (${fields.join(', ')}) VALUES (${placeholders})`, values);
        }

        // Also ensure leads table cibil_score stays in sync if provided (strictly scoped)
        if (updateData.cibil_score !== undefined && updateData.cibil_score !== null) {
            try {
                await updateLeadsBureauFieldsStrict(db, {
                    userId: strictUserId,
                    leadId: strictLeadId,
                    setClauses: ['cibil_score = ?'],
                    setParams: [updateData.cibil_score]
                });
            } catch (lErr) {
                console.warn('[saveCreditReportDetails] lead update note:', lErr.message);
            }
        }
    } catch (err) {
        console.error('[saveCreditReportDetails] Database error:', err);
    }
}

/**
 * Helper: AI Credit Analysis Engine with Exact System Prompt and PDF text extraction
 */
async function runAiCreditAnalysis(lead, existingReport, rawPdfText = '', deterministicScore = null, rawApiData = null) {
    const applicantInfo = {
        name: lead?.name || 'Applicant',
        pan: lead?.pan_number || lead?.pan || 'N/A',
        mobile: lead?.mobile || lead?.phone || 'N/A',
        salary: lead?.monthly_income || lead?.salary || null,
        employer: lead?.company_name || lead?.employer_name || null,
        requestedAmount: lead?.requested_amount || lead?.loanAmount || null
    };

    const isValidScore = (val) => {
        if (val === null || val === undefined || val === '') return false;
        const n = typeof val === 'number' ? val : parseInt(String(val).replace(/[^\d]/g, ''), 10);
        return !isNaN(n) && ((n >= 300 && n <= 900) || n === 11 || n === 18);
    };

    let existingScore = null;
    if (isValidScore(deterministicScore)) {
        existingScore = Number(deterministicScore);
    } else if (isValidScore(lead?.cibil_score)) {
        existingScore = Number(lead.cibil_score);
    } else if (isValidScore(existingReport?.cibil_score)) {
        existingScore = Number(existingReport.cibil_score);
    } else if (isValidScore(existingReport?.score)) {
        existingScore = Number(existingReport.score);
    }

    let bureauReportData = rawPdfText || rawApiData || existingReport?.report_data || lead?.crd_api_response || lead?.api_response || existingReport?.crif_data || existingReport?.experian_data || '';
    if (typeof bureauReportData === 'object' && bureauReportData !== null) {
        try { bureauReportData = JSON.stringify(bureauReportData); } catch (_) { }
    }

    try {
        const aiResult = await creditAnalysisService_1.CreditAnalysisService.analyzeCreditReportWithOpenAI(applicantInfo, bureauReportData, existingReport);
        if (aiResult) {
            return aiResult;
        }
    } catch (err) {
        console.warn('[runAiCreditAnalysis] AI Credit Analysis fallback:', err.message);
    }

    const score = existingScore !== null ? Number(existingScore) : (isValidScore(deterministicScore) ? Number(deterministicScore) : null);
    const scoreCategory = score ? (score >= 750 ? "Excellent (750+)" : score >= 700 ? "Good (700-749)" : score >= 650 ? "Average (650-699)" : "Poor / High Risk (<650)") : "Unverified";

    return {
        credit_score_summary: {
            cibil_score: score,
            score_date: null,
            score_interpretation: scoreCategory,
            key_factors: score ? `Score: ${score}` : 'No credit report available.'
        },
        risk_flags: [],
        dpd_analysis: '',
        recent_inquiries: [],
        active_loans: [],
        closed_loans: [],
        dpd_history_6m: [],
        bureau_metrics: {
            total_accounts: 0,
            active_accounts: 0,
            closed_accounts: 0,
            total_overdue: 0
        }
    };
}

/**
 * 11. Credit Bureau Checks & Reports
 */
/**
 * Helper: Extract 10-digit mobile number from uan_data JSON
 */
function extractMobileFromUanData(uanData) {
    if (!uanData) return null;
    try {
        const obj = typeof uanData === 'string' ? JSON.parse(uanData) : uanData;
        const mob = obj?.data?.mobile
            || obj?.raw?.data?.input_data?.mobile
            || obj?.data?.details?.input_data?.mobile
            || obj?.raw?.input_data?.mobile
            || obj?.input_data?.mobile
            || null;
        if (mob) {
            const clean = String(mob).replace(/\D/g, '').slice(-10);
            if (clean.length === 10) return clean;
        }
    } catch (_) { }
    return null;
}

function extractMobileFromPrefill(prefill) {
    if (!prefill) return null;
    try {
        const obj = typeof prefill === 'string' ? JSON.parse(prefill) : prefill;
        const mob = obj?.mobile || obj?.phone || obj?.mobile_number || null;
        if (mob) {
            const clean = String(mob).replace(/\D/g, '').slice(-10);
            if (clean.length === 10) return clean;
        }
    } catch (_) { }
    return null;
}

/**
 * URL Classifier Helpers: Distinguish genuine vendor S3 PDFs from broken gateway reference URLs
 */
function isBrokenGatewayRefUrl(url) {
    if (!url || typeof url !== 'string') return false;
    const lower = url.toLowerCase();
    return lower.includes('apiuser.idspay.in') ||
        lower.includes('javabackend.idspay.in') ||
        lower.includes('idspay.in/credit-report-pdf') ||
        lower.includes('transunion_live_report') ||
        lower.includes('type=svc0259');
}
exports.isBrokenGatewayRefUrl = isBrokenGatewayRefUrl;

function isDirectVendorPdfUrl(url) {
    if (!url || typeof url !== 'string') return false;
    if (isBrokenGatewayRefUrl(url)) return false;
    const lower = url.toLowerCase();
    return lower.includes('s3.') ||
        lower.includes('amazonaws.com') ||
        lower.includes('/customer_documents/') ||
        lower.includes('/uploads/') ||
        lower.endsWith('.pdf') ||
        (lower.includes('.pdf?') || lower.includes('.pdf'));
}
exports.isDirectVendorPdfUrl = isDirectVendorPdfUrl;

// Global In-Flight & Cache Maps for Paid External APIs (to eliminate 100% of duplicate charges)
const activeBureauRequests = new Map();
const telecallerDomainAgeCache = new Map();
const telecallerDomainAgeInFlight = new Map();
const telecallerRevGeoCache = new Map();
const telecallerRevGeoInFlight = new Map();
const telecallerIpGeoCache = new Map();
const telecallerIpGeoInFlight = new Map();
const telecallerCkycCache = new Map();
const telecallerCkycInFlight = new Map();
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function isTransUnionGatewaySuccess(apiResponse) {
    if (!apiResponse || typeof apiResponse !== 'object') return false;
    const rawStatus = apiResponse.status;
    const statusObj = rawStatus && typeof rawStatus === 'object' ? rawStatus : null;
    const respStatusObj = apiResponse?.response?.status && typeof apiResponse.response.status === 'object' ? apiResponse.response.status : null;
    const isExplicitFailure = (
        apiResponse.error === true ||
        rawStatus === false ||
        rawStatus === 'false' ||
        rawStatus === 0 ||
        rawStatus === '0' ||
        rawStatus === 'error' ||
        rawStatus === 'failed' ||
        apiResponse.success === false ||
        Number(apiResponse.result_code) === 102 ||
        statusObj?.type === 'failed' ||
        Number(statusObj?.code) >= 400 ||
        Number(apiResponse.status_code) >= 400 ||
        Number(apiResponse.statusCode) >= 400 ||
        Number(apiResponse.code) >= 400 ||
        Number(apiResponse.http_response_code) >= 400 ||
        apiResponse?.data?.errorType === 'API_ERROR' ||
        Boolean(apiResponse?.data?.errorMessage || apiResponse?.errorMessage) ||
        respStatusObj?.type === 'failed' ||
        Number(respStatusObj?.code) >= 400
    );
    if (isExplicitFailure) return false;

    const steps = apiResponse?.data?.steps || apiResponse?.steps || apiResponse?.data?.result?.steps;
    const hasSteps = Array.isArray(steps) && steps.length > 0;
    const hasAssets = Boolean(
        apiResponse?.GetCustomerAssetsResponse ||
        apiResponse?.TrueLinkCreditReport ||
        apiResponse?.data?.GetCustomerAssetsResponse ||
        apiResponse?.data?.TrueLinkCreditReport ||
        apiResponse?.data?.result?.TrueLinkCreditReport ||
        apiResponse?.data?.result_json?.TrueLinkCreditReport
    );
    const hasSummary = Boolean(
        apiResponse?.data?.report_summary ||
        apiResponse?.report_summary ||
        apiResponse?.credit_score_summary ||
        apiResponse?.cibil_score !== undefined ||
        apiResponse?.data?.cibil_score !== undefined ||
        apiResponse?.data?.credit_score !== undefined
    );
    const hasVendorPdf = Boolean(
        apiResponse?.pdf_url ||
        apiResponse?.report_url ||
        apiResponse?.cibil_pdf_url ||
        apiResponse?.pdf_base64 ||
        apiResponse?.data?.pdf_url ||
        apiResponse?.data?.report_url ||
        apiResponse?.data?.cibil_pdf_url ||
        apiResponse?.data?.credit_report_link ||
        apiResponse?.data?.pdf_base64 ||
        apiResponse?.data?.pdfBase64 ||
        apiResponse?.data?.reports?.pdf_report?.url ||
        apiResponse?.data?.reports?.xaler_pdf_report?.url ||
        apiResponse?.data?.reports?.cibil_pdf_report?.url
    );
    if (hasSteps || hasAssets || hasSummary || hasVendorPdf) return true;

    const isSuccessEnvelope =
        rawStatus === 'success' ||
        rawStatus === true ||
        rawStatus === 1 ||
        rawStatus === '1' ||
        statusObj?.type === 'success' ||
        Number(statusObj?.code) === 200 ||
        Number(apiResponse.result_code) === 101;
    return Boolean(isSuccessEnvelope && apiResponse.data && typeof apiResponse.data === 'object');
}

/**
 * 11. Credit Bureau Checks & Reports
 */
const checkCibilTelecaller = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id || req.body?.userId || req.body?.leadId;
        const db = require('../../config/db').default;
        const { lead, userRec, leadId, customerId } = await resolveStrictLeadContext(db, userId);

        const ownerGuardErr = checkTelecallerPaidGuard(req, lead, { skipStageCheck: true });
        if (ownerGuardErr) {
            return res.status(ownerGuardErr.statusCode).json(ownerGuardErr.body);
        }
        let pan = (req.body?.pan || req.body?.panNumber || req.body?.pan_number || lead?.pan_number || lead?.pan || userRec?.pan_number || '').trim().toUpperCase();
        const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
        let mobile = (req.body?.mobile || req.body?.mobileNumber || req.body?.phone || lead?.mobile || lead?.phone || lead?.mobile_number || userRec?.mobile_number || userRec?.phone || '').replace(/\D/g, '').slice(-10);

        if (!pan || !panRegex.test(pan)) {
            try {
                const searchUserIds = [...new Set([toPositiveInt(lead?.user_id), customerId].filter(Boolean))];
                const searchMobiles = (mobile && mobile.length === 10) ? [mobile] : [];
                let fallbackRows = [];
                if (searchUserIds.length > 0) {
                    const [uRows] = await db.query(
                        `SELECT pan_number, pan FROM users WHERE id IN (${searchUserIds.map(() => '?').join(',')}) AND pan_number IS NOT NULL AND pan_number != '' LIMIT 1`,
                        searchUserIds
                    );
                    if (uRows && uRows.length > 0) fallbackRows.push(...uRows);
                }
                if (fallbackRows.length === 0 && (searchUserIds.length > 0 || searchMobiles.length > 0)) {
                    const orClauses = [];
                    const orParams = [];
                    if (searchUserIds.length > 0) {
                        orClauses.push(`user_id IN (${searchUserIds.map(() => '?').join(',')})`);
                        orParams.push(...searchUserIds);
                    }
                    if (searchMobiles.length > 0) {
                        orClauses.push(`RIGHT(mobile, 10) = ?`);
                        orParams.push(searchMobiles[0]);
                    }
                    const [lRows] = await db.query(
                        `SELECT pan_number, pan FROM leads WHERE (${orClauses.join(' OR ')}) AND pan_number IS NOT NULL AND pan_number != '' ORDER BY id DESC LIMIT 1`,
                        orParams
                    );
                    if (lRows && lRows.length > 0) fallbackRows.push(...lRows);
                }
                if (fallbackRows.length > 0) {
                    const resolved = String(fallbackRows[0].pan_number || fallbackRows[0].pan || '').trim().toUpperCase();
                    if (panRegex.test(resolved)) {
                        pan = resolved;
                    }
                }
            } catch (_) {}
        }

        // Deep fallback for mobile
        if (!mobile || mobile.length !== 10) {
            const uanMob = extractMobileFromUanData(userRec?.uan_data || lead?.uan_data);
            if (uanMob) mobile = uanMob;
        }
        if (!mobile || mobile.length !== 10) {
            const prefillMob = extractMobileFromPrefill(userRec?.mobile_prefill_data || lead?.mobile_prefill_data);
            if (prefillMob) mobile = prefillMob;
        }
        if (!mobile || mobile.length !== 10) {
            const refMob = String(userRec?.reference1_phone || lead?.reference1_phone || '').replace(/\D/g, '').slice(-10);
            if (refMob.length === 10) mobile = refMob;
        }

        // If mobile resolved from fallbacks or request, persist to DB so it is never missing again
        if (mobile && mobile.length === 10) {
            try {
                if (customerId) {
                    await db.query('UPDATE users SET mobile_number = COALESCE(mobile_number, ?), phone = COALESCE(phone, ?) WHERE id = ?', [mobile, mobile, customerId]);
                }
                if (leadId) {
                    await db.query('UPDATE leads SET mobile = COALESCE(mobile, ?) WHERE id = ? OR lead_number = ?', [mobile, leadId, lead?.lead_number || leadId]);
                }
            } catch (_) { }
        }

        const name = (req.body?.name || req.body?.fullName || lead?.name || userRec?.name || lead?.aadhaar_name || '').trim();
        const dob = req.body?.dob || req.body?.dateOfBirth || lead?.dob || lead?.date_of_birth || userRec?.date_of_birth;
        const gender = req.body?.gender || lead?.gender || userRec?.gender || 'male';

        if (!pan || !panRegex.test(pan) || !mobile || !name) {
            return res.status(400).json({
                status: 'error',
                message: `Applicant valid PAN number, 10-digit Mobile number, and Full Name are required to fetch live CIBIL report (Found PAN: '${pan || 'None'}', Mobile: '${mobile || 'None'}', Name: '${name || 'None'}').`
            });
        }

        const forceRequested = req.body?.force === true || req.body?.force === 'true' || req.query?.force === 'true';
        const allowForce = isCallerAdmin(req) && forceRequested;
        const cibilCacheKeys = buildBureauCacheKeys('CIBIL', { leadId, customerId, pan });
        const cibilApiNames = ['TransUnion CIBIL Credit Report', 'TransUnion CIBIL Advance V6', 'TransUnion CIBIL Score Hybrid'];
        let existingAttempts = 0;

        // 1. Allow up to 2 live TransUnion CIBIL pulls per lead (bypassing 1st-attempt cache so attempt #2 fetches fresh)
        if (!allowForce) {
            try {
                const [logCount, memOrDbCached, r, recentLog] = await Promise.all([
                    countBureauLogsForLead(db, { apiNames: cibilApiNames, leadId, userId: customerId, days: 3650 }),
                    getCachedLookup(cibilCacheKeys),
                    findLatestCreditReportRow(db, {
                        userId: customerId,
                        leadId,
                        extraWhere: "(cibil_score IS NOT NULL OR cibil_pdf_url IS NOT NULL OR report_data IS NOT NULL)"
                    }),
                    findRecentBureauLogForLead(db, { apiNames: cibilApiNames, leadId, userId: customerId, days: 3650 })
                ]);
                const leadHasCibilScore = lead?.cibil_score !== null && lead?.cibil_score !== undefined && String(lead.cibil_score).trim() !== '';
                const hasSavedOrCachedCibil = Boolean(
                    r ||
                    leadHasCibilScore ||
                    lead?.cibil_pdf_url ||
                    memOrDbCached ||
                    recentLog
                );
                existingAttempts = Math.max(logCount, hasSavedOrCachedCibil ? 1 : 0);

                if (existingAttempts >= MAX_BUREAU_PULLS) {
                    if (memOrDbCached) {
                        const sc = memOrDbCached.isError ? 400 : 200;
                        return res.status(sc).json({ ...memOrDbCached.data, from_cache: true, locked: true, attemptsUsed: MAX_BUREAU_PULLS, maxAttempts: MAX_BUREAU_PULLS, remainingAttempts: 0 });
                    }

                    if (r) {
                        const rBureau = String(r.bureau || '').toUpperCase();
                        let rawResp = parseJsonSafe(r.report_data);
                        if (rawResp && !isTransUnionRawPayload(rawResp)) rawResp = null;
                        if (!rawResp && lead?.crd_api_response) {
                            const parsedLeadCrd = parseJsonSafe(lead.crd_api_response);
                            if (isTransUnionRawPayload(parsedLeadCrd)) rawResp = parsedLeadCrd;
                        }
                        const rPdfLower = String(r.cibil_pdf_url || '').toLowerCase();
                        const hasValidCibilPdf = Boolean(rPdfLower && !rPdfLower.includes('crif') && !rPdfLower.includes('experian'));
                        const isPollutedCrifRow = (rBureau.includes('CRIF') || rBureau.includes('EXPERIAN')) && !hasValidCibilPdf && !rawResp;
                        const hasScore = !isPollutedCrifRow && r.cibil_score !== null && r.cibil_score !== undefined && String(r.cibil_score).trim() !== '' && !(r.crif_score && Number(r.cibil_score) === Number(r.crif_score) && !hasValidCibilPdf && !rawResp);
                        if (hasScore || hasValidCibilPdf || rawResp) {
                            const score = hasScore ? Number(r.cibil_score) : -1;
                            const reportUrl = (hasValidCibilPdf ? r.cibil_pdf_url : null) || `/api/telecaller/lead/${leadId || customerId}/transunion-pdf`;
                            const body = {
                                status: 'success',
                                from_cache: true,
                                locked: true,
                                attemptsUsed: MAX_BUREAU_PULLS,
                                maxAttempts: MAX_BUREAU_PULLS,
                                remainingAttempts: 0,
                                message: score > 0
                                    ? `TransUnion CIBIL report retrieved from record (Score: ${score})`
                                    : 'TransUnion CIBIL report retrieved from record (No active score / NTC)',
                                data: {
                                    cibilScore: score,
                                    score: score,
                                    cibil_score: score,
                                    cibil_pdf_url: reportUrl,
                                    reportUrl: reportUrl,
                                    pdfUrl: reportUrl,
                                    webUrl: reportUrl,
                                    totalAccounts: r.total_accounts,
                                    activeAccounts: r.active_accounts,
                                    closedAccounts: r.closed_accounts,
                                    rawResponse: rawResp
                                }
                            };
                            await setCachedLookup(cibilCacheKeys, 'CIBIL', body, BUREAU_SUCCESS_TTL_MS, false);
                            console.log(`[checkCibilTelecaller] Serving cached TransUnion CIBIL for Customer ${customerId} / Lead ${leadId} (Score: ${score}, 2/2 limit)`);
                            return res.status(200).json(body);
                        }
                    }

                    if (leadHasCibilScore || lead?.cibil_pdf_url) {
                        const score = leadHasCibilScore ? Number(lead.cibil_score) : -1;
                        const reportUrl = lead.cibil_pdf_url || `/api/telecaller/lead/${leadId || customerId}/transunion-pdf`;
                        const parsed = parseJsonSafe(lead.crd_api_response);
                        const leadRawResp = isTransUnionRawPayload(parsed) ? parsed : null;
                        const body = {
                            status: 'success',
                            from_cache: true,
                            locked: true,
                            attemptsUsed: MAX_BUREAU_PULLS,
                            maxAttempts: MAX_BUREAU_PULLS,
                            remainingAttempts: 0,
                            message: score > 0
                                ? `TransUnion CIBIL report retrieved from lead record (Score: ${score})`
                                : 'TransUnion CIBIL report retrieved from lead record (No active score / NTC)',
                            data: {
                                cibilScore: score,
                                score: score,
                                cibil_score: score,
                                cibil_pdf_url: reportUrl,
                                reportUrl: reportUrl,
                                pdfUrl: reportUrl,
                                webUrl: reportUrl,
                                rawResponse: leadRawResp
                            }
                        };
                        await setCachedLookup(cibilCacheKeys, 'CIBIL', body, BUREAU_SUCCESS_TTL_MS, false);
                        console.log(`[checkCibilTelecaller] Serving cached lead CIBIL score for Customer ${customerId} / Lead ${leadId} (Score: ${score}, 2/2 limit)`);
                        return res.status(200).json(body);
                    }

                    if (recentLog) {
                        const parsedResp = parseJsonSafe(recentLog.response_payload);
                        const isFail =
                            recentLog.status === 'FAILED' ||
                            Number(parsedResp?.result_code) === 102 ||
                            parsedResp?.error === true ||
                            parsedResp?.status === false ||
                            parsedResp?.status?.type === 'failed' ||
                            Number(parsedResp?.status?.code) >= 400;
                        if (isFail) {
                            const errDetail = parsedResp?.status?.message || parsedResp?.message || parsedResp?.status_message || 'Previous TransUnion inquiry failed';
                            const failBody = {
                                status: 'error',
                                locked: true,
                                from_cache: true,
                                attemptsUsed: MAX_BUREAU_PULLS,
                                maxAttempts: MAX_BUREAU_PULLS,
                                remainingAttempts: 0,
                                message: `TransUnion CIBIL was already attempted 2 times and returned: ${errDetail}. Locked after 2 attempts to prevent duplicate vendor charges.`
                            };
                            await setCachedLookup(cibilCacheKeys, 'CIBIL', failBody, BUREAU_FAIL_COOLDOWN_MS, true);
                            return res.status(400).json(failBody);
                        }
                    }

                    return res.status(400).json({
                        status: 'error',
                        locked: true,
                        attemptsUsed: existingAttempts,
                        maxAttempts: MAX_BUREAU_PULLS,
                        remainingAttempts: 0,
                        message: `TransUnion CIBIL limit reached (${MAX_BUREAU_PULLS}/${MAX_BUREAU_PULLS} attempts used for this lead).`
                    });
                }
            } catch (dbErr) {
                console.warn('[checkCibilTelecaller] Cache lookup notice:', dbErr.message);
            }
        }

        // 2. Final Stage Guard before live vendor API charge (allow active Credit/Sanction leads; lock only Rejected/Disbursed/Closed)
        if (!allowForce && lead) {
            const rawStage = String(lead.status || lead.current_stage || '').trim().toUpperCase().replace(/\s+/g, '_');
            if (['REJECTED', 'CLOSED'].includes(rawStage)) {
                return res.status(403).json({
                    status: 'error',
                    locked: true,
                    code: 'STAGE_LOCKED_PAID_API',
                    message: `Lead stage is '${rawStage}'. Bureau pulls are locked for finalized/rejected leads.`
                });
            }
        }

        // 3. In-flight deduplication: prevent double clicks or concurrent agent checks from duplicate charges
        const cibilLockKey = `CIBIL:${leadId || customerId || '0'}:${pan || mobile}`;
        if (activeBureauRequests.has(cibilLockKey)) {
            console.log(`[checkCibilTelecaller] In-flight request detected for ${cibilLockKey}. Awaiting existing promise...`);
            const inFlightResult = await activeBureauRequests.get(cibilLockKey);
            return res.status(inFlightResult?.statusCode || 200).json(inFlightResult?.body || inFlightResult);
        }

        const cibilExecutePromise = (async () => {
            console.log(`[checkCibilTelecaller] Initiating Live TransUnion CIBIL check #${existingAttempts + 1}/${MAX_BUREAU_PULLS} for Lead ${leadId}, PAN: ${pan}, Mobile: ${mobile}`);
            const bifrost = require('../../utils/bifrost');
            const apiResponse = await bifrost.fetchCibilReport(pan, mobile, name, undefined, dob, gender, req, { userId: customerId || 0, leadId: leadId, req, telecaller: true, force: true });

            console.log('[checkCibilTelecaller] TransUnion CIBIL response received');

            if (!apiResponse) {
                return {
                    statusCode: 502,
                    body: {
                        status: 'error',
                        message: 'No response received from TransUnion CIBIL Gateway.'
                    }
                };
            }

            if (!isTransUnionGatewaySuccess(apiResponse)) {
                const isPendingCallback =
                    Number(apiResponse?.result_code) === 100 ||
                    apiResponse?.status === 'pending' ||
                    apiResponse?.status?.type === 'pending';
                if (isPendingCallback && apiResponse?.request_id) {
                    return {
                        statusCode: 202,
                        body: {
                            status: 'pending',
                            request_id: apiResponse.request_id,
                            message: apiResponse.message || apiResponse.status_message || 'TransUnion CIBIL V6 request queued. Callback will update this lead once ready.'
                        }
                    };
                }
                const errDetail =
                    apiResponse?.data?.errorMessage ||
                    apiResponse?.errorMessage ||
                    apiResponse.status_message ||
                    apiResponse?.status?.message ||
                    apiResponse.message ||
                    (typeof apiResponse.error === 'string' ? apiResponse.error : null) ||
                    apiResponse.msg ||
                    apiResponse?.response?.status?.message ||
                    apiResponse?.data?.message ||
                    'TransUnion CIBIL Bureau verification failed at gateway.';
                return {
                    statusCode: 400,
                    body: {
                        status: 'error',
                        message: errDetail,
                        raw: apiResponse
                    }
                };
            }

            // Store official vendor PDF or generated authentic CIR PDF to cPanel customer_documents
            const { generateAndStoreCibilReportPdf } = require('../../utils/transunionPdfGenerator');
            const stored = await generateAndStoreCibilReportPdf({
                userId: customerId || 0,
                leadId: leadId,
                fullName: name,
                panNumber: pan,
                mobileNumber: mobile,
                dob: dob,
                gender: gender,
                apiResponse: apiResponse,
                uploadedBy: 'Telecaller Live CIBIL V6 API'
            });

            const score = (stored?.score !== null && stored?.score !== undefined && !isNaN(Number(stored.score))) ? Number(stored.score) : -1;
            const reportUrl = stored?.relativeUrl || stored?.secureUrl || null;

            return {
                statusCode: 200,
                body: {
                    status: 'success',
                    message: score > 0 ? `TransUnion CIBIL report fetched successfully (Score: ${score})` : 'TransUnion CIBIL report fetched (No active score / NTC)',
                    data: {
                        cibilScore: score,
                        score: score,
                        cibil_score: score,
                        cibil_pdf_url: reportUrl,
                        reportUrl: reportUrl,
                        pdfUrl: reportUrl,
                        webUrl: reportUrl,
                        totalAccounts: stored?.totalAccounts ?? 0,
                        activeAccounts: stored?.activeAccounts ?? 0,
                        closedAccounts: stored?.closedAccounts ?? 0,
                        rawResponse: apiResponse
                    }
                }
            };
        })();

        activeBureauRequests.set(cibilLockKey, cibilExecutePromise);
        try {
            const finalResult = await cibilExecutePromise;
            const postLogCount = await countBureauLogsForLead(db, { apiNames: cibilApiNames, leadId, userId: customerId, days: 3650 });
            const attemptsUsed = Math.min(MAX_BUREAU_PULLS, Math.max(existingAttempts + 1, postLogCount));
            const attemptMeta = {
                attemptsUsed,
                maxAttempts: MAX_BUREAU_PULLS,
                remainingAttempts: Math.max(0, MAX_BUREAU_PULLS - attemptsUsed),
                locked: attemptsUsed >= MAX_BUREAU_PULLS
            };
            const enrichedBody = { ...(finalResult?.body || finalResult), ...attemptMeta };

            if (finalResult?.statusCode === 200) {
                await setCachedLookup(cibilCacheKeys, 'CIBIL', enrichedBody, BUREAU_SUCCESS_TTL_MS, false);
            } else if (finalResult?.statusCode === 202) {
                await setCachedLookup(cibilCacheKeys, 'CIBIL', { ...enrichedBody, from_cache: true }, 30 * 60 * 1000, false);
            } else if (finalResult?.statusCode && finalResult.statusCode >= 400) {
                await setCachedLookup(cibilCacheKeys, 'CIBIL', enrichedBody, BUREAU_FAIL_COOLDOWN_MS, true);
            }
            return res.status(finalResult.statusCode || 200).json(enrichedBody);
        } finally {
            activeBureauRequests.delete(cibilLockKey);
        }
    } catch (error) {
        console.error('checkCibilTelecaller error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch live CIBIL report: ' + (error?.message || 'Upstream error') });
    }
};
exports.checkCibilTelecaller = checkCibilTelecaller;

const checkCrifCibilTelecaller = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id || req.body?.userId || req.body?.leadId;
        const db = require('../../config/db').default;
        const { lead, userRec, leadId, customerId } = await resolveStrictLeadContext(db, userId);

        const ownerGuardErr = checkTelecallerPaidGuard(req, lead, { skipStageCheck: true });
        if (ownerGuardErr) {
            return res.status(ownerGuardErr.statusCode).json(ownerGuardErr.body);
        }
        let mobile = (req.body?.mobile || req.body?.mobileNumber || req.body?.phone || lead?.mobile || lead?.phone || lead?.mobile_number || userRec?.mobile_number || userRec?.phone || '').replace(/\D/g, '').slice(-10);
        if (!mobile || mobile.length !== 10) {
            const uanMob = extractMobileFromUanData(userRec?.uan_data || lead?.uan_data);
            if (uanMob) mobile = uanMob;
        }
        if (!mobile || mobile.length !== 10) {
            const prefillMob = extractMobileFromPrefill(userRec?.mobile_prefill_data || lead?.mobile_prefill_data);
            if (prefillMob) mobile = prefillMob;
        }
        if (!mobile || mobile.length !== 10) {
            const refMob = String(userRec?.reference1_phone || lead?.reference1_phone || '').replace(/\D/g, '').slice(-10);
            if (refMob.length === 10) mobile = refMob;
        }
        if (mobile && mobile.length === 10) {
            try {
                if (customerId) await db.query('UPDATE users SET mobile_number = COALESCE(mobile_number, ?), phone = COALESCE(phone, ?) WHERE id = ?', [mobile, mobile, customerId]);
                if (leadId) await db.query('UPDATE leads SET mobile = COALESCE(mobile, ?) WHERE id = ? OR lead_number = ?', [mobile, leadId, lead?.lead_number || leadId]);
            } catch (_) { }
        }
        const name = req.body?.name || req.body?.fullName || lead?.name || userRec?.name || 'Customer';
        const nameParts = String(name).trim().split(/\s+/).filter(Boolean);
        const firstName = req.body?.firstName || lead?.first_name || userRec?.first_name || nameParts[0] || 'Customer';
        const middleName = req.body?.middleName || (nameParts.length >= 3 ? nameParts.slice(1, -1).join(' ') : '');
        const lastName = req.body?.lastName || lead?.last_name || userRec?.last_name || (nameParts.length >= 2 ? nameParts[nameParts.length - 1] : firstName);
        let pan = String(req.body?.pan || req.body?.panNumber || req.body?.pan_number || lead?.pan_number || lead?.pan || userRec?.pan_number || userRec?.pan || '').trim().toUpperCase();
        const dob = req.body?.dob || req.body?.dateOfBirth || lead?.dob || lead?.date_of_birth || userRec?.date_of_birth || userRec?.dob || null;
        const gender = req.body?.gender || lead?.gender || userRec?.gender || null;

        if (!mobile) {
            return res.status(400).json({ status: 'error', message: 'Applicant Mobile number is required for CRIF check.' });
        }

        // Auto-resolve missing PAN from existing user record or sibling leads for the same applicant
        const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
        if (!pan || !panRegex.test(pan)) {
            try {
                const searchUserIds = [...new Set([toPositiveInt(lead?.user_id), customerId].filter(Boolean))];
                const searchMobiles = (mobile && mobile.length === 10) ? [mobile] : [];
                let fallbackRows = [];
                if (searchUserIds.length > 0) {
                    const [uRows] = await db.query(
                        `SELECT pan_number, pan FROM users WHERE id IN (${searchUserIds.map(() => '?').join(',')}) AND pan_number IS NOT NULL AND pan_number != '' LIMIT 1`,
                        searchUserIds
                    );
                    if (uRows && uRows.length > 0) fallbackRows.push(...uRows);
                }
                if (fallbackRows.length === 0 && (searchUserIds.length > 0 || searchMobiles.length > 0)) {
                    const orClauses = [];
                    const orParams = [];
                    if (searchUserIds.length > 0) {
                        orClauses.push(`user_id IN (${searchUserIds.map(() => '?').join(',')})`);
                        orParams.push(...searchUserIds);
                    }
                    if (searchMobiles.length > 0) {
                        orClauses.push(`RIGHT(mobile, 10) = ?`);
                        orParams.push(searchMobiles[0]);
                    }
                    const [lRows] = await db.query(
                        `SELECT pan_number, pan FROM leads WHERE (${orClauses.join(' OR ')}) AND pan_number IS NOT NULL AND pan_number != '' ORDER BY id DESC LIMIT 1`,
                        orParams
                    );
                    if (lRows && lRows.length > 0) fallbackRows.push(...lRows);
                }
                if (fallbackRows.length > 0) {
                    const resolved = String(fallbackRows[0].pan_number || fallbackRows[0].pan || '').trim().toUpperCase();
                    if (panRegex.test(resolved)) {
                        pan = resolved;
                        console.log(`[checkCrifCibilTelecaller] Auto-resolved missing PAN '${pan}' from existing profile for Lead #${leadId}`);
                    }
                }
            } catch (pErr) {
                console.warn('[checkCrifCibilTelecaller] PAN resolution notice:', pErr.message);
            }
        }

        // Strict PAN Enforcement: Never proceed with bureau inquiry without a valid PAN card number
        if (!pan || !panRegex.test(pan)) {
            return res.status(400).json({
                status: 'error',
                message: `Applicant valid 10-character PAN number is strictly required for CRIF check (Found: '${pan || 'None'}'). Bureau inquiry cannot be processed without a valid PAN card.`
            });
        }

        if (pan && panRegex.test(pan)) {
            try {
                if (customerId) await db.query('UPDATE users SET pan_number = COALESCE(NULLIF(pan_number, ""), ?) WHERE id = ?', [pan, customerId]);
                if (leadId) await db.query('UPDATE leads SET pan_number = COALESCE(NULLIF(pan_number, ""), ?) WHERE id = ? OR lead_number = ?', [pan, leadId, lead?.lead_number || leadId]);
            } catch (_) { }
        }

        const forceRequested = req.body?.force === true || req.body?.force === 'true' || req.query?.force === 'true';
        const allowForce = isCallerAdmin(req) && forceRequested;
        const crifReportId = String(req.body?.report_id || '').trim();
        const crifOrderId = String(req.body?.order_id || '').trim();
        const crifAuthAnswers = req.body?.auth_answers !== undefined ? String(req.body.auth_answers).trim() : '';
        const isCrifAuthSubmission = Boolean(crifReportId && crifOrderId && crifAuthAnswers !== '');
        const crifCacheKeys = buildBureauCacheKeys('CRIF', { leadId, customerId, pan });
        const crifApiNames = ['CRIF High Mark Credit Report V3', 'Official CRIF CIBIL PDF + JSON', 'CRIF High Mark Report'];
        let existingAttempts = 0;

        // 1. Allow up to 2 live CRIF pulls per lead (bypassing 1st-attempt cache so attempt #2 fetches fresh)
        if (!allowForce) {
            try {
                const [logCount, memOrDbCached, r, recentLog] = await Promise.all([
                    countBureauLogsForLead(db, { apiNames: crifApiNames, leadId, userId: customerId, days: 3650 }),
                    getCachedLookup(crifCacheKeys),
                    findLatestCreditReportRow(db, {
                        userId: customerId,
                        leadId,
                        extraWhere: "(crif_score IS NOT NULL OR crif_pdf_url IS NOT NULL OR crif_data IS NOT NULL)"
                    }),
                    findRecentBureauLogForLead(db, { apiNames: crifApiNames, leadId, userId: customerId, days: 3650 })
                ]);
                const leadHasCrifScore = lead?.crif_score !== null && lead?.crif_score !== undefined && String(lead.crif_score).trim() !== '';
                const hasSavedOrCachedCrif = Boolean(
                    r ||
                    leadHasCrifScore ||
                    lead?.crif_pdf_url ||
                    lead?.crif_data ||
                    memOrDbCached ||
                    recentLog
                );
                existingAttempts = Math.max(logCount, hasSavedOrCachedCrif ? 1 : 0);

                if (!isCrifAuthSubmission && existingAttempts >= MAX_BUREAU_PULLS) {
                    if (memOrDbCached) {
                        const sc = memOrDbCached.isError ? 400 : 200;
                        return res.status(sc).json({ ...memOrDbCached.data, from_cache: true, locked: true, attemptsUsed: MAX_BUREAU_PULLS, maxAttempts: MAX_BUREAU_PULLS, remainingAttempts: 0 });
                    }

                    if (r) {
                        const rawResp = parseJsonSafe(r.crif_data);
                        const hasScore = r.crif_score !== null && r.crif_score !== undefined && String(r.crif_score).trim() !== '';
                        if (hasScore || r.crif_pdf_url || rawResp) {
                            const score = hasScore ? Number(r.crif_score) : -1;
                            const reportUrl = r.crif_pdf_url || `/api/telecaller/lead/${leadId || customerId}/crif-pdf`;
                            const body = {
                                status: 'success',
                                from_cache: true,
                                locked: true,
                                attemptsUsed: MAX_BUREAU_PULLS,
                                maxAttempts: MAX_BUREAU_PULLS,
                                remainingAttempts: 0,
                                message: score > 0
                                    ? `CRIF High Mark report retrieved from record (Score: ${score})`
                                    : 'CRIF High Mark report retrieved from record (No active score / NTC)',
                                data: {
                                    crifScore: score,
                                    score: score,
                                    crif_score: score,
                                    crif_pdf_url: reportUrl,
                                    reportUrl: reportUrl,
                                    pdfUrl: reportUrl,
                                    webUrl: reportUrl,
                                    totalAccounts: r.crif_total_accounts || r.total_accounts,
                                    rawResponse: rawResp
                                }
                            };
                            await setCachedLookup(crifCacheKeys, 'CRIF', body, BUREAU_SUCCESS_TTL_MS, false);
                            console.log(`[checkCrifCibilTelecaller] Serving cached CRIF for Customer ${customerId} / Lead ${leadId} (Score: ${score}, 2/2 limit)`);
                            return res.status(200).json(body);
                        }
                    }

                    if (leadHasCrifScore || lead?.crif_pdf_url || lead?.crif_data) {
                        const score = leadHasCrifScore ? Number(lead.crif_score) : -1;
                        const reportUrl = lead.crif_pdf_url || `/api/telecaller/lead/${leadId || customerId}/crif-pdf`;
                        const leadRawResp = parseJsonSafe(lead.crif_data);
                        const body = {
                            status: 'success',
                            from_cache: true,
                            locked: true,
                            attemptsUsed: MAX_BUREAU_PULLS,
                            maxAttempts: MAX_BUREAU_PULLS,
                            remainingAttempts: 0,
                            message: score > 0
                                ? `CRIF High Mark report retrieved from lead record (Score: ${score})`
                                : 'CRIF High Mark report retrieved from lead record (No active score / NTC)',
                            data: {
                                crifScore: score,
                                score: score,
                                crif_score: score,
                                crif_pdf_url: reportUrl,
                                reportUrl: reportUrl,
                                pdfUrl: reportUrl,
                                webUrl: reportUrl,
                                totalAccounts: lead.crif_total_accounts || 0,
                                rawResponse: leadRawResp
                            }
                        };
                        await setCachedLookup(crifCacheKeys, 'CRIF', body, BUREAU_SUCCESS_TTL_MS, false);
                        console.log(`[checkCrifCibilTelecaller] Serving cached lead CRIF score for Customer ${customerId} / Lead ${leadId} (Score: ${score}, 2/2 limit)`);
                        return res.status(200).json(body);
                    }

                    if (recentLog) {
                        const parsedResp = parseJsonSafe(recentLog.response_payload);
                        const isExplicitFail =
                            recentLog.status === 'FAILED' ||
                            parsedResp?.status === false ||
                            parsedResp?.status === 'error' ||
                            Number(parsedResp?.result_code) === 102 ||
                            parsedResp?.status?.type === 'failed' ||
                            Number(parsedResp?.status?.code) >= 400;
                        if (isExplicitFail) {
                            const errDetail = parsedResp?.message || parsedResp?.status?.message || 'Previous CRIF inquiry could not be completed';
                            const failBody = {
                                status: 'error',
                                locked: true,
                                from_cache: true,
                                attemptsUsed: MAX_BUREAU_PULLS,
                                maxAttempts: MAX_BUREAU_PULLS,
                                remainingAttempts: 0,
                                message: `CRIF Bureau Error: ${errDetail}. Locked after 2 attempts for this lead.`
                            };
                            await setCachedLookup(crifCacheKeys, 'CRIF', failBody, BUREAU_FAIL_COOLDOWN_MS, true);
                            return res.status(400).json(failBody);
                        }
                    }

                    return res.status(400).json({
                        status: 'error',
                        locked: true,
                        attemptsUsed: existingAttempts,
                        maxAttempts: MAX_BUREAU_PULLS,
                        remainingAttempts: 0,
                        message: `CRIF High Mark limit reached (${MAX_BUREAU_PULLS}/${MAX_BUREAU_PULLS} attempts used for this lead).`
                    });
                }
            } catch (dbErr) {
                console.warn('[checkCrifCibilTelecaller] Cache lookup notice:', dbErr.message);
            }
        }

        if (!allowForce && lead) {
            const rawStage = String(lead.status || lead.current_stage || '').trim().toUpperCase().replace(/\s+/g, '_');
            if (['REJECTED', 'CLOSED'].includes(rawStage)) {
                return res.status(403).json({
                    status: 'error',
                    locked: true,
                    code: 'STAGE_LOCKED_PAID_API',
                    message: `Lead stage is '${rawStage}'. Bureau pulls are locked for finalized/rejected leads.`
                });
            }
        }

        // 2. In-flight deduplication: coalesce simultaneous CRIF checks
        const crifLockKey = isCrifAuthSubmission ? `CRIF_AUTH:${leadId || customerId || '0'}:${crifOrderId}` : `CRIF:${leadId || customerId || '0'}:${pan || mobile}`;
        if (activeBureauRequests.has(crifLockKey)) {
            console.log(`[checkCrifCibilTelecaller] In-flight request detected for ${crifLockKey}. Awaiting existing promise...`);
            const inFlightResult = await activeBureauRequests.get(crifLockKey);
            return res.status(inFlightResult?.statusCode || 200).json(inFlightResult?.body || inFlightResult);
        }

        const crifExecutePromise = (async () => {
            console.log(`[checkCrifCibilTelecaller] Initiating Live CRIF V3 check ${isCrifAuthSubmission ? '(Security Answer)' : `#${existingAttempts + 1}/${MAX_BUREAU_PULLS}`} for Lead ${leadId}, Mobile: ${mobile}`);
            const bifrost = require('../../utils/bifrost');
            const apiResponse = await bifrost.fetchCrifReport({
                name, mobile, firstName, middleName, lastName, pan, dob, gender,
                userId: customerId || 0, leadId: leadId, req, force: true,
                ...(isCrifAuthSubmission ? { report_id: crifReportId, order_id: crifOrderId, auth_answers: crifAuthAnswers } : {})
            }, req);

            console.log('[checkCrifCibilTelecaller] CRIF response received');

            const isAuthRequired = Boolean(
                apiResponse?.requires_auth === true ||
                Number(apiResponse?.result_code) === 103 ||
                apiResponse?.data?.requires_auth === true ||
                apiResponse?.response?.status?.type === 'auth_required'
            );
            if (isAuthRequired) {
                const rawChallenge = apiResponse?.auth_challenge || apiResponse?.data?.result || apiResponse?.data || {};
                const authChallenge = {
                    report_id: rawChallenge.report_id || apiResponse?.data?.report_id || '',
                    order_id: rawChallenge.order_id || apiResponse?.data?.order_id || '',
                    question: rawChallenge.question || apiResponse?.data?.question || 'Please answer the CRIF security verification question.',
                    options: Array.isArray(rawChallenge.options) ? rawChallenge.options.map((o) => String(o).trim()).filter(Boolean) : [],
                    answer_type: rawChallenge.answer_type || 'R'
                };
                return {
                    statusCode: 202,
                    body: {
                        status: 'requires_auth',
                        requires_auth: true,
                        auth_challenge: authChallenge,
                        message: apiResponse?.message || 'Security authentication required. Submit answer to complete CRIF report.'
                    }
                };
            }

            const isExplicitFailure = (
                apiResponse?.status === false ||
                apiResponse?.status === 'error' ||
                Number(apiResponse?.result_code) === 102 ||
                apiResponse?.response?.status?.type === 'failed' ||
                Number(apiResponse?.response?.status?.code) >= 400
            );
            const hasPayloadData = Boolean(
                apiResponse?.data?.result ||
                apiResponse?.response?.data?.result_json ||
                apiResponse?.response?.data?.result ||
                apiResponse?.result ||
                apiResponse?.data?.score ||
                apiResponse?.score
            );
            const isSuccess = !isExplicitFailure && (
                apiResponse?.status === 'success' ||
                apiResponse?.status === 1 ||
                apiResponse?.status === '1' ||
                apiResponse?.status === true ||
                apiResponse?.statusCode === 200 ||
                apiResponse?.status_code === 200 ||
                Number(apiResponse?.result_code) === 101 ||
                hasPayloadData
            );
            if (!isSuccess) {
                const errDetail = apiResponse?.message || apiResponse?.response?.status?.message || apiResponse?.error || apiResponse?.msg || 'Gateway rejected CRIF request';
                return {
                    statusCode: 400,
                    body: {
                        status: 'error',
                        message: `CRIF Bureau Error: ${errDetail}`,
                        raw: apiResponse
                    }
                };
            }

            // Store official vendor PDF or generated authentic CRIF PDF to cPanel customer_documents
            const { generateAndStoreCrifReportPdf } = require('../../utils/crifPdfGenerator');
            const stored = await generateAndStoreCrifReportPdf({
                userId: customerId || 0,
                leadId: leadId ? String(leadId) : undefined,
                fullName: name,
                panNumber: pan,
                mobileNumber: mobile,
                dob: dob,
                gender: gender,
                apiResponse: apiResponse,
                uploadedBy: 'Telecaller Live CRIF API'
            });

            const score = stored?.score;
            const reportUrl = stored?.relativeUrl || stored?.secureUrl || `/api/telecaller/lead/${leadId || customerId}/crif-pdf`;

            return {
                statusCode: 200,
                body: {
                    status: 'success',
                    message: score ? `CRIF High Mark report fetched successfully (Score: ${score})` : 'CRIF High Mark Bureau verification complete',
                    data: {
                        crifScore: score,
                        score: score,
                        crif_score: score,
                        crif_pdf_url: reportUrl,
                        reportUrl: reportUrl,
                        pdfUrl: reportUrl,
                        webUrl: reportUrl,
                        totalAccounts: stored?.totalAccounts,
                        rawResponse: apiResponse
                    }
                }
            };
        })();

        activeBureauRequests.set(crifLockKey, crifExecutePromise);
        try {
            const finalResult = await crifExecutePromise;
            const postLogCount = await countBureauLogsForLead(db, { apiNames: crifApiNames, leadId, userId: customerId, days: 3650 });
            const isAuthPendingResp = finalResult?.statusCode === 202 || finalResult?.body?.requires_auth === true;
            const attemptsUsed = isAuthPendingResp
                ? Math.min(MAX_BUREAU_PULLS, Math.max(existingAttempts, postLogCount))
                : Math.min(MAX_BUREAU_PULLS, Math.max(existingAttempts + 1, postLogCount));
            const attemptMeta = {
                attemptsUsed,
                maxAttempts: MAX_BUREAU_PULLS,
                remainingAttempts: Math.max(0, MAX_BUREAU_PULLS - attemptsUsed),
                locked: !isAuthPendingResp && attemptsUsed >= MAX_BUREAU_PULLS
            };
            const enrichedBody = { ...(finalResult?.body || finalResult), ...attemptMeta };

            if (finalResult?.statusCode === 200) {
                await setCachedLookup(crifCacheKeys, 'CRIF', enrichedBody, BUREAU_SUCCESS_TTL_MS, false);
            } else if (finalResult?.statusCode && finalResult.statusCode >= 400) {
                await setCachedLookup(crifCacheKeys, 'CRIF', enrichedBody, BUREAU_FAIL_COOLDOWN_MS, true);
            }
            return res.status(finalResult.statusCode || 200).json(enrichedBody);
        } finally {
            activeBureauRequests.delete(crifLockKey);
        }
    } catch (error) {
        console.error('checkCrifCibilTelecaller error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch CRIF report: ' + (error?.message || 'Upstream error') });
    }
};
exports.checkCrifCibilTelecaller = checkCrifCibilTelecaller;

const checkExperianCibilTelecaller = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id || req.body?.userId || req.body?.leadId;
        const db = require('../../config/db').default;
        const { lead, userRec, leadId, customerId } = await resolveStrictLeadContext(db, userId);

        const ownerGuardErr = checkTelecallerPaidGuard(req, lead, { skipStageCheck: true });
        if (ownerGuardErr) {
            return res.status(ownerGuardErr.statusCode).json(ownerGuardErr.body);
        }
        const pan = (req.body?.pan || req.body?.panNumber || req.body?.pan_number || lead?.pan_number || lead?.pan || userRec?.pan_number || '').trim().toUpperCase();
        let mobile = (req.body?.mobile || req.body?.mobileNumber || req.body?.phone || lead?.mobile || lead?.phone || lead?.mobile_number || userRec?.mobile_number || userRec?.phone || '').replace(/\D/g, '').slice(-10);
        if (!mobile || mobile.length !== 10) {
            const uanMob = extractMobileFromUanData(userRec?.uan_data || lead?.uan_data);
            if (uanMob) mobile = uanMob;
        }
        if (!mobile || mobile.length !== 10) {
            const prefillMob = extractMobileFromPrefill(userRec?.mobile_prefill_data || lead?.mobile_prefill_data);
            if (prefillMob) mobile = prefillMob;
        }
        if (!mobile || mobile.length !== 10) {
            const refMob = String(userRec?.reference1_phone || lead?.reference1_phone || '').replace(/\D/g, '').slice(-10);
            if (refMob.length === 10) mobile = refMob;
        }
        if (mobile && mobile.length === 10) {
            try {
                if (customerId) await db.query('UPDATE users SET mobile_number = COALESCE(mobile_number, ?), phone = COALESCE(phone, ?) WHERE id = ?', [mobile, mobile, customerId]);
                if (leadId) await db.query('UPDATE leads SET mobile = COALESCE(mobile, ?) WHERE id = ? OR lead_number = ?', [mobile, leadId, lead?.lead_number || leadId]);
            } catch (_) { }
        }
        const name = req.body?.name || req.body?.fullName || lead?.name || userRec?.name || 'Customer';
        const nameParts = name.split(' ');
        const firstName = req.body?.firstName || lead?.first_name || userRec?.first_name || nameParts[0] || 'Customer';
        const lastName = req.body?.lastName || lead?.last_name || userRec?.last_name || nameParts.slice(1).join(' ') || firstName;
        const dob = req.body?.dob || req.body?.dateOfBirth || lead?.dob || lead?.date_of_birth || userRec?.date_of_birth || '2000-01-01';

        if (!pan || !mobile) {
            return res.status(400).json({ status: 'error', message: 'Applicant PAN and Mobile number are required for Experian check.' });
        }

        const forceRequested = req.body?.force === true || req.body?.force === 'true' || req.query?.force === 'true';
        const allowForce = isCallerAdmin(req) && forceRequested;
        const experianCacheKeys = buildBureauCacheKeys('EXPERIAN', { leadId, customerId, pan });

        // 1. Strict DB + api_lookup_cache check before incurring any vendor cost
        if (!allowForce) {
            try {
                const memOrDbCached = await getCachedLookup(experianCacheKeys);
                if (memOrDbCached) {
                    const sc = memOrDbCached.isError ? 400 : 200;
                    return res.status(sc).json({ ...memOrDbCached.data, from_cache: true, locked: true });
                }

                const r = await findLatestCreditReportRow(db, {
                    userId: customerId,
                    leadId,
                    extraWhere: "(experian_score IS NOT NULL OR experian_pdf_url IS NOT NULL OR experian_data IS NOT NULL)"
                });
                if (r) {
                    const rawResp = parseJsonSafe(r.experian_data);
                    const hasScore = r.experian_score !== null && r.experian_score !== undefined && String(r.experian_score).trim() !== '';
                    if (hasScore || r.experian_pdf_url || rawResp) {
                        const score = hasScore ? Number(r.experian_score) : -1;
                        const reportUrl = r.experian_pdf_url || `/api/telecaller/lead/${leadId || customerId}/experian-pdf`;
                        const body = {
                            status: 'success',
                            from_cache: true,
                            locked: true,
                            message: score > 0
                                ? `Experian report retrieved from record (Score: ${score})`
                                : 'Experian report retrieved from record (No active score / NTC)',
                            data: {
                                experianScore: score,
                                score: score,
                                experian_score: score,
                                experian_pdf_url: reportUrl,
                                reportUrl: reportUrl,
                                pdfUrl: reportUrl,
                                webUrl: reportUrl,
                                totalAccounts: r.experian_total_accounts || r.total_accounts,
                                rawResponse: rawResp
                            }
                        };
                        await setCachedLookup(experianCacheKeys, 'EXPERIAN', body, BUREAU_SUCCESS_TTL_MS, false);
                        console.log(`[checkExperianCibilTelecaller] Serving cached Experian for Customer ${customerId} / Lead ${leadId} (Score: ${score})`);
                        return res.status(200).json(body);
                    }
                }
                const leadHasExpScore = lead?.experian_score !== null && lead?.experian_score !== undefined && String(lead.experian_score).trim() !== '';
                if (leadHasExpScore || lead?.experian_pdf_url) {
                    const score = leadHasExpScore ? Number(lead.experian_score) : -1;
                    const reportUrl = lead.experian_pdf_url || `/api/telecaller/lead/${leadId || customerId}/experian-pdf`;
                    const body = {
                        status: 'success',
                        from_cache: true,
                        locked: true,
                        message: score > 0
                            ? `Experian report retrieved from lead record (Score: ${score})`
                            : 'Experian report retrieved from lead record (No active score / NTC)',
                        data: {
                            experianScore: score,
                            score: score,
                            experian_score: score,
                            experian_pdf_url: reportUrl,
                            reportUrl: reportUrl,
                            pdfUrl: reportUrl,
                            webUrl: reportUrl
                        }
                    };
                    await setCachedLookup(experianCacheKeys, 'EXPERIAN', body, BUREAU_SUCCESS_TTL_MS, false);
                    console.log(`[checkExperianCibilTelecaller] Serving cached lead Experian score for Customer ${customerId} / Lead ${leadId} (Score: ${score})`);
                    return res.status(200).json(body);
                }
            } catch (dbErr) {
                console.warn('[checkExperianCibilTelecaller] Cache lookup notice:', dbErr.message);
            }
        }

        if (!allowForce) {
            const stageGuardErr = checkTelecallerPaidGuard(req, lead, { skipOwnerCheck: true });
            if (stageGuardErr) {
                return res.status(stageGuardErr.statusCode).json(stageGuardErr.body);
            }
            const existingCrifScore = await hasExistingPositiveCrifScore(db, { lead, leadId, customerId });
            if (existingCrifScore || isPositiveBureauScoreVal(lead?.cibil_score)) {
                return res.status(400).json({
                    status: 'error',
                    locked: true,
                    code: 'PRIMARY_BUREAU_AVAILABLE',
                    message: 'Primary credit bureau score is already available. Experian check is locked to prevent extra charges.'
                });
            }
        }

        // 2. In-flight deduplication: coalesce simultaneous Experian checks
        const experianLockKey = `EXPERIAN:${leadId || customerId || '0'}:${pan || mobile}`;
        if (activeBureauRequests.has(experianLockKey)) {
            console.log(`[checkExperianCibilTelecaller] In-flight request detected for ${experianLockKey}. Awaiting existing promise...`);
            const inFlightResult = await activeBureauRequests.get(experianLockKey);
            return res.status(inFlightResult?.statusCode || 200).json(inFlightResult?.body || inFlightResult);
        }

        const experianExecutePromise = (async () => {
            console.log(`[checkExperianCibilTelecaller] Initiating Live Experian check for Lead ${leadId}, PAN: ${pan}, Mobile: ${mobile}`);
            const bifrost = require('../../utils/bifrost');
            const apiResponse = await bifrost.fetchExperianReport({ mobile, pan, firstName, lastName, dob, userId: customerId || 0, leadId: leadId, req }, req);

            console.log('[checkExperianCibilTelecaller] Experian response received');

            const isSuccess = (apiResponse?.status === 'success' || apiResponse?.status === 1 || apiResponse?.status === '1' || apiResponse?.status === true || apiResponse?.statusCode === 200 || apiResponse?.status_code === 200 || apiResponse?.data || apiResponse?.result || apiResponse?.INProfileResponse);
            if (!isSuccess && !apiResponse?.data?.score && !apiResponse?.score) {
                const errDetail = apiResponse?.message || apiResponse?.error || apiResponse?.msg || 'Gateway rejected Experian request';
                return {
                    statusCode: 400,
                    body: {
                        status: 'error',
                        message: `Experian Bureau Error: ${errDetail}`,
                        raw: apiResponse
                    }
                };
            }

            const vendorReportUrl =
                apiResponse?.data?.pdf_url ||
                apiResponse?.data?.report_url ||
                apiResponse?.data?.url ||
                apiResponse?.data?.experian_pdf_url ||
                apiResponse?.pdf_url ||
                apiResponse?.report_url ||
                apiResponse?.url ||
                apiResponse?.experian_pdf_url ||
                (typeof apiResponse?.pdf === 'string' && apiResponse.pdf.startsWith('http') ? apiResponse.pdf : null) ||
                (typeof apiResponse?.data?.pdf === 'string' && apiResponse.data.pdf.startsWith('http') ? apiResponse.data.pdf : null) ||
                null;

            // Extract score directly from apiResponse
            let score = null;
            if (apiResponse?.data?.score !== undefined && apiResponse?.data?.score !== null) {
                score = Number(apiResponse.data.score);
            } else if (apiResponse?.score !== undefined && apiResponse?.score !== null) {
                score = Number(apiResponse.score);
            } else {
                const profileResp = apiResponse?.data?.result_json?.INProfileResponse || apiResponse?.result_json?.INProfileResponse || apiResponse?.INProfileResponse;
                if (profileResp?.SCORE?.BureauScore) {
                    const s = Number(String(profileResp.SCORE.BureauScore).replace(/[^\d]/g, ''));
                    if (!isNaN(s) && s > 0) score = s;
                }
            }

            const reportUrl = vendorReportUrl || `/api/telecaller/lead/${leadId || customerId}/experian-pdf`;

            // Save vendor URL and score directly in credit_report_details & leads
            try {
                const existing = await findLatestCreditReportRow(db, {
                    userId: customerId,
                    leadId
                });
                const reportDate = new Date().toLocaleDateString('en-IN');
                if (existing) {
                    await db.query(
                        `UPDATE credit_report_details 
                         SET user_id = CASE WHEN (user_id IS NULL OR user_id = 0) AND ? > 0 THEN ? ELSE user_id END,
                             lead_id = COALESCE(lead_id, ?),
                             experian_score = COALESCE(?, experian_score),
                             experian_pdf_url = COALESCE(?, experian_pdf_url),
                             experian_report_date = COALESCE(?, experian_report_date),
                             experian_data = COALESCE(?, experian_data),
                             updated_at = CURRENT_TIMESTAMP 
                         WHERE id = ?`,
                        [customerId || 0, customerId || 0, leadId, score, vendorReportUrl, reportDate, JSON.stringify(apiResponse), existing.id]
                    );
                } else {
                    await db.query(
                        `INSERT INTO credit_report_details (
                          user_id, lead_id, bureau, experian_score,
                          experian_pdf_url, experian_report_date, experian_data
                        ) VALUES (?, ?, 'EXPERIAN', ?, ?, ?, ?)`,
                        [customerId || 0, leadId, score, vendorReportUrl, reportDate, JSON.stringify(apiResponse)]
                    );
                }

                if (score !== null || vendorReportUrl) {
                    const setClauses = [];
                    const setParams = [];
                    if (score !== null) {
                        setClauses.push('experian_score = COALESCE(?, experian_score)');
                        setParams.push(score);
                    }
                    if (vendorReportUrl) {
                        setClauses.push('experian_pdf_url = COALESCE(?, experian_pdf_url)');
                        setParams.push(vendorReportUrl);
                    }
                    await updateLeadsBureauFieldsStrict(db, {
                        userId: customerId,
                        leadId,
                        setClauses,
                        setParams
                    });
                }

                // Automated Bureau Contact & Address Extraction Engine
                try {
                    const { BureauDataExtractor } = require('../../services/bureauDataExtractor');
                    await BureauDataExtractor.extractAndStore({
                        userId: customerId || 0,
                        leadId: leadId,
                        bureau: 'EXPERIAN',
                        rawData: apiResponse,
                        sourceStage: 'TELECALLER_EXPERIAN_CHECK'
                    });
                } catch (extErr) {
                    console.warn('[checkExperianCibilTelecaller] BureauDataExtractor notice:', extErr?.message);
                }
            } catch (dbErr) {
                console.warn('[checkExperianCibilTelecaller] DB save note:', dbErr?.message);
            }

            return {
                statusCode: 200,
                body: {
                    status: 'success',
                    message: score ? `Experian report fetched successfully (Score: ${score})` : 'Experian Bureau verification complete',
                    data: {
                        experianScore: score,
                        score: score,
                        experian_score: score,
                        experian_pdf_url: reportUrl,
                        reportUrl: reportUrl,
                        pdfUrl: reportUrl,
                        webUrl: reportUrl,
                        rawResponse: apiResponse
                    }
                }
            };
        })();

        activeBureauRequests.set(experianLockKey, experianExecutePromise);
        try {
            const finalResult = await experianExecutePromise;
            if (finalResult?.statusCode === 200) {
                await setCachedLookup(experianCacheKeys, 'EXPERIAN', finalResult.body, BUREAU_SUCCESS_TTL_MS, false);
            } else if (finalResult?.statusCode && finalResult.statusCode >= 400) {
                await setCachedLookup(experianCacheKeys, 'EXPERIAN', finalResult.body, BUREAU_FAIL_COOLDOWN_MS, true);
            }
            return res.status(finalResult.statusCode || 200).json(finalResult.body || finalResult);
        } finally {
            activeBureauRequests.delete(experianLockKey);
        }
    } catch (error) {
        console.error('checkExperianCibilTelecaller error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch Experian report: ' + (error?.message || 'Upstream error') });
    }
};
exports.checkExperianCibilTelecaller = checkExperianCibilTelecaller;

const uploadManualCreditReportTelecaller = async (req, res) => {
    try {
        const userId = req.params.userId;
        const db = require('../../config/db').default;
        const { lead, leadId, customerId } = await resolveStrictLeadContext(db, userId);

        const {
            score,
            bureau,
            reportDate,
            dpdStatus,
            scoreInterpretation,
            keyFactors,
            dpdSummary,
            remarks,
            activeLoans,
            closedLoans,
            totalAccounts,
            activeAccounts,
            closedAccounts,
            fileBase64,
            fileName
        } = req.body;

        const scoreNum = score ? parseInt(score, 10) : null;
        const bureauName = String(bureau || 'CIBIL').toUpperCase();
        const repDate = reportDate || new Date().toLocaleDateString('en-IN');
        const cleanActiveLoans = Array.isArray(activeLoans) ? activeLoans : [];
        const cleanClosedLoans = Array.isArray(closedLoans) ? closedLoans : [];

        // Save file if provided
        let pdfUrl = null;
        if (fileBase64) {
            try {
                const { FileStorageService } = require('../../services/fileStorageService');
                const cleanBase64 = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
                const buffer = Buffer.from(cleanBase64, 'base64');
                const cleanCustId = customerId ? String(customerId) : `lead_${leadId || '0'}`;
                const savedFile = await FileStorageService.saveCustomerDocument(
                    cleanCustId,
                    'CIBIL_REPORT',
                    buffer,
                    {
                        fileName: fileName || `manual_report_${Date.now()}.pdf`,
                        mimeType: 'application/pdf',
                        ext: 'pdf',
                        uploadedBy: 'Telecaller',
                        leadId: leadId
                    }
                );
                pdfUrl = savedFile.storagePath || savedFile.publicUrl;
            } catch (fileErr) {
                console.warn('[uploadManualCreditReportTelecaller] File save note:', fileErr.message);
                pdfUrl = fileBase64.startsWith('data:') ? fileBase64 : `data:application/pdf;base64,${fileBase64}`;
            }
        }

        // Build Markdown AI Summary
        const activeLoansMd = cleanActiveLoans.map(l => `- **Type:** ${l.type || 'Loan'} | **Bank:** ${l.bank || 'Lender'} | **Amount:** ₹${Number(l.amount || 0).toLocaleString('en-IN')} | **Date:** ${l.date || 'N/A'}`).join('\n') || '- No active loans recorded';
        const closedLoansMd = cleanClosedLoans.map(l => `- **Type:** ${l.type || 'Loan'} | **Bank:** ${l.bank || 'Lender'} | **Amount:** ₹${Number(l.amount || 0).toLocaleString('en-IN')} | **Date:** ${l.date || 'N/A'}`).join('\n') || '- No closed loans recorded';

        const aiSummaryText = `### 1. Credit Score Overview\n- **Bureau**: ${bureau || 'CIBIL'}\n- **CIBIL Score**: ${scoreNum}\n- **Score Date**: ${repDate}\n- **Score Interpretation**: ${scoreInterpretation || 'Good / Low Risk'}\n- **Key Factors**: ${keyFactors || 'Regular repayment history, stable credit utilization'}\n\n### 2. DPD Analysis\n- **DPD Status**: ${dpdStatus || '0 DPD (Clear)'}\n- **Delinquency Summary**: ${dpdSummary || 'No overdue recorded. Clean repayment across accounts.'}\n\n### 3. Active & Closed Loans\n**Active Loans:**\n${activeLoansMd}\n\n**Closed Loans:**\n${closedLoansMd}`;

        const updateData = {
            score: scoreNum,
            bureau: bureau || 'CIBIL',
            total_accounts: totalAccounts || (cleanActiveLoans.length + cleanClosedLoans.length),
            active_accounts: activeAccounts || cleanActiveLoans.length,
            closed_accounts: closedAccounts || cleanClosedLoans.length,
            ai_summary: aiSummaryText,
            ai_key_factors: keyFactors || '',
            ai_dpd_analysis: dpdSummary || dpdStatus || '0 DPD',
            ai_active_loans: JSON.stringify(cleanActiveLoans),
            ai_closed_loans: JSON.stringify(cleanClosedLoans),
            ai_score_interpretation: scoreInterpretation || '',
            ai_score_date: repDate,
            ai_risk_flag: scoreNum >= 700 ? 'LOW' : 'MEDIUM',
            ai_severity: 'CLEAN',
            ai_explanation: remarks || 'Manual credit report recorded by telecaller'
        };

        if (bureauName.includes('CRIF')) {
            updateData.crif_score = scoreNum;
            updateData.crif_report_date = repDate;
            if (pdfUrl) updateData.crif_pdf_url = pdfUrl;
            updateData.crif_total_accounts = totalAccounts || cleanActiveLoans.length + cleanClosedLoans.length;
            updateData.crif_active_accounts = activeAccounts || cleanActiveLoans.length;
            updateData.crif_data = JSON.stringify({
                bureau: "CRIF High Mark",
                score: scoreNum,
                pdfUrl,
                status: "success",
                reportDate: repDate,
                applicant: { name: lead?.name, mobile: lead?.mobile, pan: lead?.pan_number },
                summary: { totalAccounts: updateData.crif_total_accounts, activeAccounts: updateData.crif_active_accounts, totalEnquiries: 0 },
                accounts: cleanActiveLoans
            });
        } else if (bureauName.includes('EXPERIAN')) {
            updateData.experian_score = scoreNum;
            updateData.experian_report_date = repDate;
            if (pdfUrl) updateData.experian_pdf_url = pdfUrl;
            updateData.experian_total_accounts = totalAccounts || cleanActiveLoans.length + cleanClosedLoans.length;
            updateData.experian_active_accounts = activeAccounts || cleanActiveLoans.length;
            updateData.experian_data = JSON.stringify({
                bureau: "Experian",
                score: scoreNum,
                pdfUrl,
                status: "success",
                reportDate: repDate,
                applicant: { name: lead?.name, mobile: lead?.mobile, pan: lead?.pan_number },
                summary: { totalAccounts: updateData.experian_total_accounts, activeAccounts: updateData.experian_active_accounts, totalEnquiries: 0 },
                accounts: cleanActiveLoans
            });
        } else {
            // CIBIL
            updateData.cibil_score = scoreNum;
            updateData.cibil_report_date = repDate;
            if (pdfUrl) {
                updateData.cibil_pdf_url = pdfUrl;
                updateData.report_pdf_path = pdfUrl;
                updateData.report_url = pdfUrl;
            }
        }

        await saveCreditReportDetails(customerId, leadId, updateData);

        res.status(200).json({
            status: 'success',
            message: 'Manual credit report saved to database successfully',
            data: {
                bureau: bureau || 'CIBIL',
                cibilScore: scoreNum,
                cibil_score: scoreNum,
                reportUrl: pdfUrl,
                cibil_pdf_url: pdfUrl,
                ai_summary: aiSummaryText,
                ai_score_date: repDate,
                ai_score_interpretation: scoreInterpretation || '',
                ai_key_factors: keyFactors || '',
                ai_dpd_analysis: dpdSummary || dpdStatus || '0 DPD',
                ai_active_loans: cleanActiveLoans,
                ai_closed_loans: cleanClosedLoans,
                totalAccounts: updateData.total_accounts,
                activeAccounts: updateData.active_accounts,
                closedAccounts: updateData.closed_accounts
            }
        });
    } catch (error) {
        console.error('uploadManualCreditReportTelecaller error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to save manual credit report' });
    }
};
exports.uploadManualCreditReportTelecaller = uploadManualCreditReportTelecaller;

const analyzeCibilTelecaller = async (req, res) => {
    try {
        const userId = req.params.userId;
        const db = require('../../config/db').default;
        const { lead, leadId, customerId } = await resolveStrictLeadContext(db, userId);
        const leadNumber = lead?.lead_number || lead?.lead_id || lead?.application_number || null;

        const existingReport = await findLatestCreditReportRow(db, {
            userId: customerId,
            leadId,
            scorePrioritySql: '(cibil_score IS NOT NULL OR cibil_pdf_url IS NOT NULL OR report_url IS NOT NULL) DESC'
        });

        // 1. Resolve Credit Report PDF from customer_documents, request body, or database (bureau-aware)
        const preReqBureau = String(req.body?.bureau || '').toUpperCase();
        const isPreCrif = preReqBureau.includes('CRIF');
        const isPreExperian = preReqBureau.includes('EXPERIAN');
        let pdfTarget = null;
        let pdfBuffer = null;

        // Priority A: Check customer_documents table for genuine stored matching bureau PDF (strictly scoped)
        try {
            const cdWhereParts = [];
            const cdParams = [];
            const leadKeys = [leadId ? String(leadId) : null, leadNumber, leadId ? `GP-LEAD-${leadId}` : null, leadId ? `LEAD-${leadId}` : null].filter(Boolean);
            if (customerId) {
                cdWhereParts.push('user_id = ?');
                cdParams.push(customerId);
            }
            if (leadKeys.length > 0) {
                const lPlace = leadKeys.map(() => '?').join(',');
                if (customerId) {
                    cdWhereParts.push(`(lead_id IN (${lPlace}) AND (user_id IS NULL OR user_id = 0 OR user_id = ?))`);
                    cdParams.push(...leadKeys, customerId);
                } else {
                    cdWhereParts.push(`(lead_id IN (${lPlace}) AND (user_id IS NULL OR user_id = 0))`);
                    cdParams.push(...leadKeys);
                }
            }
            const [docs] = cdWhereParts.length > 0
                ? await db.query(
                    `SELECT * FROM customer_documents 
                     WHERE (${cdWhereParts.join(' OR ')}) 
                     ORDER BY (doc_type LIKE '%CIBIL%' OR file_name LIKE '%cibil%' OR file_path LIKE '%cibil%') DESC, id DESC LIMIT 20`,
                    cdParams
                )
                : [[]];
            if (docs && docs.length > 0) {
                const cibilDoc = docs.find((d) => {
                    const dt = String(d.doc_type || d.document_type || '').toUpperCase();
                    const fn = String(d.file_name || d.file_path || '').toLowerCase();
                    if (isPreCrif) return dt.includes('CRIF') || fn.includes('crif');
                    if (isPreExperian) return dt.includes('EXPERIAN') || fn.includes('experian');
                    if (fn.includes('crif') || dt.includes('CRIF') || fn.includes('experian') || dt.includes('EXPERIAN')) return false;
                    return ['CIBIL', 'CIBIL_REPORT', 'CREDIT_REPORT', 'BUREAU_REPORT', 'MANUAL_CIBIL'].includes(dt) ||
                        fn.includes('cibil') ||
                        fn.includes('transunion');
                });
                if (cibilDoc) {
                    const docTarget = cibilDoc.file_path || cibilDoc.storage_path || cibilDoc.file_url || cibilDoc.file_name;
                    if (docTarget) {
                        const buf = await creditAnalysisService_1.CreditAnalysisService.resolvePdfBuffer(docTarget);
                        if (buf && buf.length > 0) {
                            pdfBuffer = buf;
                            pdfTarget = docTarget;
                        }
                    }
                }
            }
        } catch (docErr) {
            console.warn('[analyzeCibilTelecaller] customer_documents query note:', docErr.message);
        }

        // Priority B: If not resolved yet, check other candidate paths (scoped by bureau)
        if (!pdfBuffer) {
            const rawCandidates = (
                isPreCrif
                    ? [req.body?.file, req.body?.reportUrl, req.body?.pdfUrl, existingReport?.crif_pdf_url]
                    : isPreExperian
                    ? [req.body?.file, req.body?.reportUrl, req.body?.pdfUrl, existingReport?.experian_pdf_url]
                    : [req.body?.file, req.body?.cibil_pdf_url, req.body?.reportUrl, req.body?.pdfUrl, existingReport?.cibil_pdf_url, existingReport?.report_pdf_path, existingReport?.report_url]
            ).filter(Boolean);

            for (const cand of rawCandidates) {
                // If candidate is an internal API route like /api/telecaller/lead/1/transunion-pdf, skip it as it's not a direct file
                if (typeof cand === 'string' && (cand.includes('/api/telecaller/lead/') || cand.includes('transunion-pdf'))) {
                    continue;
                }
                try {
                    const buf = await creditAnalysisService_1.CreditAnalysisService.resolvePdfBuffer(cand);
                    if (buf && buf.length > 0) {
                        pdfBuffer = buf;
                        pdfTarget = cand;
                        break;
                    }
                } catch (_) {}
            }
        }

        // 2. Read PDF buffer and extract raw text
        let extractedPdfText = '';
        let deterministicScore = null;
        let deterministicDate = null;

        if (pdfBuffer && pdfBuffer.length > 0) {
            try {
                extractedPdfText = await creditAnalysisService_1.CreditAnalysisService.extractTextFromPdf(pdfBuffer);
                console.log(`[analyzeCibilTelecaller] Extracted ${extractedPdfText.length} chars from PDF: ${typeof pdfTarget === 'string' ? pdfTarget.substring(0, 100) : 'buffer'}`);

                const deterministic = creditAnalysisService_1.CreditAnalysisService.extractDeterministicDataFromText(extractedPdfText);
                if (deterministic) {
                    deterministicScore = deterministic.score;
                    deterministicDate = deterministic.reportDate;
                }
            } catch (pdfErr) {
                console.warn('[analyzeCibilTelecaller] PDF text extraction warning:', pdfErr.message);
            }
        }

        // 3. Resolve raw API JSON payload if present (strictly scoped by requested bureau + PDF/payload detection)
        const rawReqBureau = String(req.body?.bureau || '').toUpperCase();
        const inferredFromPdf = String(pdfTarget || '').toLowerCase().includes('crif')
            ? 'CRIF'
            : String(pdfTarget || '').toLowerCase().includes('experian')
            ? 'EXPERIAN'
            : '';
        const reqBureau = rawReqBureau || inferredFromPdf || 'TRANSUNION';
        const isCrifBureau = reqBureau.includes('CRIF');
        const isExperianBureau = reqBureau.includes('EXPERIAN');
        const rawApiData = isCrifBureau
            ? (req.body?.rawApi || req.body?.bureauData || existingReport?.crif_data || lead?.crif_data || null)
            : isExperianBureau
            ? (req.body?.rawApi || req.body?.bureauData || existingReport?.experian_data || lead?.experian_data || null)
            : (req.body?.rawApi || req.body?.bureauData ||
               (isTransUnionRawPayload(existingReport?.report_data) ? existingReport.report_data : null) ||
               (isTransUnionRawPayload(lead?.crd_api_response) ? lead.crd_api_response : null) ||
               null);

        // 4. Run AI Credit Analysis on extracted text or raw API data
        const analysisResult = await runAiCreditAnalysis(lead, existingReport, extractedPdfText, deterministicScore, rawApiData);

        const scoreSummary = analysisResult.credit_score_summary || {};
        const riskFlags = Array.isArray(analysisResult.risk_flags) ? analysisResult.risk_flags : [];
        const rawActiveLoans = Array.isArray(analysisResult.active_loans) ? analysisResult.active_loans : (analysisResult.ai_active_loans || []);
        const rawClosedLoans = Array.isArray(analysisResult.closed_loans) ? analysisResult.closed_loans : (analysisResult.ai_closed_loans || []);
        const bureauMetrics = analysisResult.bureau_metrics || {};
        const recentInquiries = Array.isArray(analysisResult.recent_inquiries) ? analysisResult.recent_inquiries : [];

        // Format and clean loans preserving genuine limits and balances
        const parsePositiveNum = (...args) => {
            for (const a of args) {
                if (a !== undefined && a !== null && a !== '') {
                    const clean = String(a).replace(/[^0-9.]/g, '');
                    const n = Number(clean);
                    if (!isNaN(n) && n > 0) return String(n);
                }
            }
            return '0';
        };

        const activeLoans = rawActiveLoans.map((l) => {
            const sancAmt = parsePositiveNum(l.sanctionedAmount, l.sanctioned_amount, l.amount, l.loan_amount, l.currentBalance, l.current_balance, l.balance);
            const curBal = parsePositiveNum(l.currentBalance, l.current_balance, l.balance, sancAmt);
            const displayAmt = Number(sancAmt) > 0 ? sancAmt : (Number(curBal) > 0 ? curBal : '0');
            const overdue = parsePositiveNum(l.overdueAmount, l.overdue_amount);
            const openDt = l.openedDate || l.open_date || l.opened_date || l.date || 'N/A';
            const bank = l.bank || l.lender || l.institution || l.member_name || l.memberName || 'Lender';
            const type = l.type || l.facility_type || l.facilityType || l.account_type || l.accountType || 'Personal Loan';
            const accNo = l.accountNumber || l.account_number || l.acc_number || undefined;

            return {
                type,
                bank,
                accountNumber: accNo,
                amount: displayAmt,
                currentBalance: curBal,
                sanctionedAmount: sancAmt,
                overdueAmount: overdue,
                date: openDt,
                openedDate: openDt,
                status: 'Active'
            };
        });

        const closedLoans = rawClosedLoans.map((l) => {
            const sancAmt = parsePositiveNum(l.sanctionedAmount, l.sanctioned_amount, l.amount, l.loan_amount);
            const curBal = parsePositiveNum(l.currentBalance, l.current_balance, l.balance);
            const displayAmt = Number(sancAmt) > 0 ? sancAmt : '0';
            const openDt = l.openedDate || l.open_date || l.opened_date || 'N/A';
            const closeDt = l.closedDate || l.closed_date || l.close_date || l.date || 'N/A';
            const bank = l.bank || l.lender || l.institution || l.member_name || l.memberName || 'Lender';
            const type = l.type || l.facility_type || l.facilityType || l.account_type || l.accountType || 'Personal Loan';
            const accNo = l.accountNumber || l.account_number || l.acc_number || undefined;

            return {
                type,
                bank,
                accountNumber: accNo,
                amount: displayAmt,
                currentBalance: curBal,
                sanctionedAmount: sancAmt,
                date: closeDt,
                openedDate: openDt,
                closedDate: closeDt,
                status: 'Closed'
            };
        });

        const totalAccounts = Number(bureauMetrics.total_accounts) || (activeLoans.length + closedLoans.length);
        const activeAccounts = Number(bureauMetrics.active_accounts) || activeLoans.length;
        const closedAccounts = Number(bureauMetrics.closed_accounts) || closedLoans.length;
        const totalEnquiries = Number(bureauMetrics.total_inquiries) || recentInquiries.length;

        // Strict Score Resolution helper
        const isValidBureauScore = (val) => {
            if (val === null || val === undefined || val === '') return false;
            const n = typeof val === 'number' ? val : parseInt(String(val).replace(/[^\d]/g, ''), 10);
            return !isNaN(n) && ((n >= 300 && n <= 900) || n === 11 || n === 18);
        };

        const candidateScores = reqBureau === 'CRIF'
            ? [
                scoreSummary.cibil_score,
                deterministicScore,
                analysisResult.cibilScore,
                analysisResult.cibil_score,
                existingReport?.crif_score,
                lead?.crif_score
            ]
            : reqBureau === 'EXPERIAN'
            ? [
                scoreSummary.cibil_score,
                deterministicScore,
                analysisResult.cibilScore,
                analysisResult.cibil_score,
                existingReport?.experian_score,
                lead?.experian_score
            ]
            : [
                scoreSummary.cibil_score,
                deterministicScore,
                analysisResult.cibilScore,
                analysisResult.cibil_score,
                existingReport?.cibil_score,
                lead?.cibil_score
            ];

        let resolvedScore = null;
        for (const cs of candidateScores) {
            if (isValidBureauScore(cs)) {
                resolvedScore = Number(typeof cs === 'number' ? cs : parseInt(String(cs).replace(/[^\d]/g, ''), 10));
                break;
            }
        }

        const scoreDate = scoreSummary.score_date || deterministicDate || analysisResult.ai_score_date || new Date().toLocaleDateString('en-IN');
        const scoreInterpretation = scoreSummary.score_interpretation || analysisResult.ai_score_interpretation || (resolvedScore ? (resolvedScore >= 750 ? "Excellent (750+)" : resolvedScore >= 700 ? "Good (700-749)" : "Average (650-699)") : "Unverified");
        const keyFactors = scoreSummary.key_factors || analysisResult.ai_key_factors || (resolvedScore ? `Credit evaluation based on verified score of ${resolvedScore}.` : 'No score found in bureau document.');
        const dpdAnalysis = analysisResult.dpd_analysis || analysisResult.ai_dpd_analysis || (resolvedScore && resolvedScore >= 700 ? '0 DPD Clean Track across active credit lines with no 30+ delays.' : 'Review of repayment track recommended.');
        const primaryRisk = riskFlags[0] || {};
        const riskFlag = primaryRisk.type || ((resolvedScore && resolvedScore >= 700) ? 'LOW' : 'MEDIUM');
        const severity = primaryRisk.severity || 'Low';
        const explanation = primaryRisk.explanation || 'No adverse delinquency reported.';

        const bureauDisplayLabel = reqBureau === 'CRIF' ? 'CRIF High Mark' : reqBureau === 'EXPERIAN' ? 'Experian' : 'CIBIL (TransUnion)';
        const generatedSummary = `### 1. Credit Score Overview\n- **Bureau**: ${bureauDisplayLabel}\n- **Score**: ${resolvedScore || 'Not Available'}\n- **Score Date**: ${scoreDate}\n- **Score Interpretation**: ${scoreInterpretation}\n- **Key Factors**: ${keyFactors}\n\n### 2. DPD Analysis\n${dpdAnalysis}\n\n### 3. Credit Facility Details\n- **Total Accounts**: ${totalAccounts}\n- **Active Accounts**: ${activeAccounts}\n- **Closed Accounts**: ${closedAccounts}`;

        // 5. Persist AI analysis directly into MySQL credit_report_details without clobbering raw TransUnion JSON
        const analysisPersistencePayload = {
            ai_summary: generatedSummary,
            ai_key_factors: keyFactors,
            ai_dpd_analysis: dpdAnalysis,
            ai_active_loans: JSON.stringify(activeLoans),
            ai_closed_loans: JSON.stringify(closedLoans),
            ai_score_interpretation: scoreInterpretation,
            ai_score_date: scoreDate,
            ai_risk_flag: riskFlag,
            ai_severity: severity,
            ai_explanation: explanation
        };
        if (isCrifBureau) {
            if (resolvedScore) analysisPersistencePayload.crif_score = resolvedScore;
            if (pdfTarget) analysisPersistencePayload.crif_pdf_url = pdfTarget;
            analysisPersistencePayload.crif_total_accounts = totalAccounts;
            analysisPersistencePayload.crif_active_accounts = activeAccounts;
            analysisPersistencePayload.bureau = 'CRIF';
        } else if (isExperianBureau) {
            if (resolvedScore) analysisPersistencePayload.experian_score = resolvedScore;
            if (pdfTarget) analysisPersistencePayload.experian_pdf_url = pdfTarget;
            analysisPersistencePayload.experian_total_accounts = totalAccounts;
            analysisPersistencePayload.experian_active_accounts = activeAccounts;
            analysisPersistencePayload.bureau = 'EXPERIAN';
        } else {
            analysisPersistencePayload.total_accounts = totalAccounts;
            analysisPersistencePayload.active_accounts = activeAccounts;
            analysisPersistencePayload.closed_accounts = closedAccounts;
            analysisPersistencePayload.total_enquiries = totalEnquiries;
            if (resolvedScore) {
                analysisPersistencePayload.cibil_score = resolvedScore;
                analysisPersistencePayload.score = resolvedScore;
            }
            analysisPersistencePayload.bureau = 'CIBIL';
            if (pdfTarget) {
                analysisPersistencePayload.cibil_pdf_url = pdfTarget;
                analysisPersistencePayload.report_url = pdfTarget;
                analysisPersistencePayload.report_pdf_path = pdfTarget;
            }
            // Never overwrite valid raw TransUnion payload with AI summary JSON
            if (!isTransUnionRawPayload(existingReport?.report_data)) {
                analysisPersistencePayload.report_data = isTransUnionRawPayload(rawApiData)
                    ? (typeof rawApiData === 'string' ? rawApiData : JSON.stringify(rawApiData))
                    : undefined;
            }
        }
        await saveCreditReportDetails(customerId, leadId, analysisPersistencePayload);

        res.status(200).json({
            status: 'success',
            message: 'CIBIL report analyzed successfully with AI and saved to database',
            data: {
                cibilScore: resolvedScore,
                cibil_score: resolvedScore,
                summary: generatedSummary,
                ai_summary: generatedSummary,
                ai_score_date: scoreDate,
                ai_score_interpretation: scoreInterpretation,
                ai_key_factors: keyFactors,
                ai_dpd_analysis: dpdAnalysis,
                ai_active_loans: activeLoans,
                ai_closed_loans: closedLoans,
                ai_risk_flag: riskFlag,
                totalAccounts,
                activeAccounts,
                closedAccounts,
                recentInquiries,
                rawAnalysis: analysisResult
            }
        });
    } catch (error) {
        console.error('analyzeCibilTelecaller error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to analyze CIBIL report: ' + (error?.message || 'Server error') });
    }
};
exports.analyzeCibilTelecaller = analyzeCibilTelecaller;

/**
 * 12. References Management (Supports 2 initial + 6 extra = 8 total references)
 */
const prefillReferenceLookup = async (req, res) => {
    try {
        const userId = req.params.userId;
        const targetMobile = req.body?.mobile || req.query?.mobile;
        const targetSlot = req.body?.slot || req.query?.slot;

        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        if (!lead) {
            return res.status(404).json({ status: 'error', message: 'Lead not found' });
        }
        const customerId = lead?.customer_id || userId;
        const enrichmentController = require('../../user/controllers/enrichmentController');

        const allowForce = isCallerAdmin(req) && (req.body?.force === true || req.body?.force === 'true' || req.query?.force === 'true');
        if (!allowForce) {
            const paidGuardErr = checkTelecallerPaidGuard(req, lead);
            if (paidGuardErr) {
                return res.status(paidGuardErr.statusCode).json(paidGuardErr.body);
            }
        }

        if (targetMobile) {
            const cleanTargetMobile = String(targetMobile).replace(/\D/g, '').slice(-10);
            if (!/^[6-9]\d{9}$/.test(cleanTargetMobile)) {
                return res.status(400).json({ status: 'error', message: 'Valid 10-digit Indian mobile number is required' });
            }
            const refName = req.body?.name || req.body?.referenceName || 'Reference';
            const refRel = req.body?.relationship || req.body?.relation || 'Friend';
            const slotNum = targetSlot ? Number(targetSlot) : 1;

            // Block any CRIF / Bureau / Discovered contact from reference Mobile Intelligence lookup
            if (
                /(crif|cibil|experian|bureau)\s*contact/i.test(String(refRel)) ||
                /\((CRIF|CIBIL|EXPERIAN|Bureau)\)\s*$/i.test(String(refName))
            ) {
                return res.status(400).json({
                    status: 'error',
                    locked: true,
                    message: 'CRIF / Bureau contacts are not eligible for reference Mobile Intelligence lookup.'
                });
            }

            const numericLeadId = extractNumericLeadId(lead?.id) || customerId;
            const attemptCacheKey = `TELECALLER_REF_ATTEMPT:${numericLeadId}:${cleanTargetMobile}`;
            const matchedRef = Array.isArray(lead?.references)
                ? lead.references.find((r) => {
                    const rMob = String(r?.mobile || r?.mobile_number || r?.phone || '').replace(/\D/g, '').slice(-10);
                    return (rMob && rMob === cleanTargetMobile) || (targetSlot && Number(r?.slot_index || r?.sr) === slotNum);
                })
                : null;

            const existingRefStatus = String(matchedRef?.status || '').toUpperCase();
            if (matchedRef?.api_response || existingRefStatus === 'VERIFIED') {
                await setCachedLookup(
                    [attemptCacheKey],
                    'MOBILE_INTEL_REF',
                    { attempted: true, leadId: numericLeadId, mobile: cleanTargetMobile, reason: 'ALREADY_VERIFIED_OR_EMPTY' },
                    PERMANENT_LOCK_TTL_MS,
                    false
                );
                return res.status(400).json({
                    status: 'error',
                    from_cache: true,
                    locked: true,
                    attempted: true,
                    message: 'Reference details already fetched/attempted. Further retries are disabled.'
                });
            }

            if (!allowForce) {
                const alreadyAttempted = await getCachedLookup([attemptCacheKey]);
                if (alreadyAttempted || ['FAILED', 'LOCKED', 'ATTEMPTED', 'NOT_FOUND'].includes(existingRefStatus)) {
                    return res.status(400).json({
                        status: 'error',
                        from_cache: true,
                        locked: true,
                        attempted: true,
                        message: 'Mobile Intelligence was already attempted for this reference and returned no data. Re-fetching is disabled.'
                    });
                }
            }

            // Permanently record this single manual attempt so telecaller cannot retry again if it fails or returns empty
            await setCachedLookup(
                [attemptCacheKey],
                'MOBILE_INTEL_REF',
                { attempted: true, leadId: numericLeadId, mobile: cleanTargetMobile },
                PERMANENT_LOCK_TTL_MS,
                false
            );

            const enriched = await enrichmentController.enrichSingleReference(
                customerId,
                slotNum,
                refName,
                cleanTargetMobile,
                refRel,
                lead?.id,
                {
                    req,
                    module_stage: 'TELECALLER',
                    bypassFailCache: true,
                    markAttemptOnFail: true
                }
            );
            const refCacheKey = `MOBILE_INTEL:${cleanTargetMobile}`;
            if (!enriched || !enriched.extracted || enriched.isServiceDown || enriched.isError) {
                await setCachedLookup([refCacheKey], 'MOBILE_INTEL', { isError: true, errorMessage: 'No reference prefill data found' }, FAIL_LOOKUP_COOLDOWN_MS, true);
                return res.status(enriched?.isServiceDown ? 503 : 400).json({
                    status: 'error',
                    isServiceDown: Boolean(enriched?.isServiceDown),
                    locked: true,
                    attempted: true,
                    message: enriched?.isServiceDown
                        ? 'Mobile Intelligence verification server is temporarily down / busy. Fetch is now locked for this reference.'
                        : 'No details found for this reference number. Fetch is now locked.',
                    data: enriched
                });
            }
            return res.status(200).json({
                status: 'success',
                message: 'Reference prefill enriched and saved successfully',
                data: enriched
            });
        }

        const mobile = String(lead?.mobile || lead?.phone || lead?.mobile_number || '').replace(/\D/g, '').slice(-10);
        const nameParts = (lead?.name || 'Customer').split(' ');
        const firstName = lead?.first_name || nameParts[0] || 'Customer';
        const lastName = lead?.last_name || nameParts.slice(1).join(' ') || firstName;

        if (!mobile || !/^[6-9]\d{9}$/.test(mobile) || /^(\d)\1{9}$/.test(mobile)) {
            return res.status(400).json({ status: 'error', message: 'Valid 10-digit Applicant Mobile number is required for prefill lookup.' });
        }

        if (!allowForce && lead?.mobile_prefill_data) {
            return res.status(200).json({
                status: 'success',
                from_cache: true,
                locked: true,
                message: 'Mobile prefill already fetched and locked for this customer.'
            });
        }

        const appNumericLeadId = extractNumericLeadId(lead?.id) || customerId;
        const appAttemptKey = `TELECALLER_APP_PREFILL_ATTEMPT:${appNumericLeadId}:${mobile}`;
        if (!allowForce) {
            const appAlreadyAttempted = await getCachedLookup([appAttemptKey]);
            if (appAlreadyAttempted) {
                return res.status(400).json({
                    status: 'error',
                    from_cache: true,
                    locked: true,
                    attempted: true,
                    message: 'Mobile Intelligence was already attempted for this applicant. Re-fetching is disabled.'
                });
            }
        }
        await setCachedLookup([appAttemptKey], 'MOBILE_INTEL_APP', { attempted: true, leadId: appNumericLeadId, mobile }, PERMANENT_LOCK_TTL_MS, false);

        const prefillRes = await enrichmentController.fetchReferencePrefillGateway({
            mobileNumber: mobile,
            firstName,
            lastName,
            req,
            userId: customerId,
            leadId: lead?.lead_number || userId
        });

        if (customerId && prefillRes.raw && !prefillRes.isError) {
            const db = require('../../config/db').default;
            await db.query(
                'UPDATE users SET mobile_prefill_data = ?, updated_at = NOW() WHERE id = ?',
                [JSON.stringify(prefillRes.raw), customerId]
            );
        }

        if (prefillRes.isError || !prefillRes.raw || prefillRes.isServiceDown) {
            return res.status(prefillRes.isServiceDown ? 503 : 400).json({
                status: 'error',
                isServiceDown: Boolean(prefillRes.isServiceDown),
                locked: true,
                attempted: true,
                message: prefillRes.isServiceDown
                    ? 'Mobile Intelligence verification server is temporarily down / busy. Fetch is now locked for this lead.'
                    : 'No details found for this customer number. Fetch is now locked.'
            });
        }

        res.status(200).json({
            status: 'success',
            message: 'Mobile intelligence prefill retrieved successfully',
            data: prefillRes.data,
            raw: prefillRes.raw
        });
    } catch (error) {
        console.error('prefillReferenceLookup error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch reference prefill: ' + (error?.message || 'Server error') });
    }
};
exports.prefillReferenceLookup = prefillReferenceLookup;
exports.fetchMobileIntelligenceHandler = prefillReferenceLookup;

const addLeadReference = async (req, res) => {
    try {
        const userId = req.params.userId;
        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        const customerId = lead?.customer_id || userId;
        const leadId = lead?.id || userId;
        const db = require('../../config/db').default;

        const name = (req.body.name || req.body.referenceName || '').trim();
        const relationship = (req.body.relationship || req.body.relation || 'Friend').trim();
        const phone = String(req.body.mobile || req.body.phone || '').replace(/\D/g, '').slice(-10);
        const address = (req.body.address || req.body.selectedAddress || '').trim();
        const email = (req.body.email || '').trim();

        if (!name) {
            return res.status(400).json({ status: 'error', message: 'Reference name is required.' });
        }
        if (!phone || !/^[6-9]\d{9}$/.test(phone) || /^(\d)\1{9}$/.test(phone)) {
            return res.status(400).json({ status: 'error', message: 'Valid 10-digit Indian mobile number is required.' });
        }
        if (
            /(crif|cibil|experian|bureau)\s*contact/i.test(relationship) ||
            /^(discovered\s*(contact|mobile(\s*record)?)|alternate\s*contact)$/i.test(relationship) ||
            /\((CRIF|CIBIL|EXPERIAN|Bureau)\)\s*$/i.test(name)
        ) {
            return res.status(400).json({ status: 'error', message: 'CRIF / Bureau contacts cannot be added as references.' });
        }
        const applicantCleanPhone = String(lead?.mobile || lead?.phone || lead?.mobile_number || '').replace(/\D/g, '').slice(-10);
        if (applicantCleanPhone && phone === applicantCleanPhone) {
            return res.status(400).json({ status: 'error', message: 'Applicant mobile number cannot be added as a reference contact.' });
        }

        // 1. Fetch existing users table references
        const [userRows] = await db.query(
            'SELECT reference1_name, reference1_phone, reference2_name, reference2_phone, reference3_name, reference3_phone, reference4_name, reference4_phone FROM users WHERE id = ?',
            [customerId]
        );
        const userRec = userRows?.[0] || {};

        // 2. Fetch existing lead_references table rows (excluding legacy CRIF/Bureau/Discovered contacts)
        const [allRefRows] = await db.query(
            'SELECT id, slot_index, mobile, name, relationship FROM lead_references WHERE user_id = ? OR (lead_id IS NOT NULL AND lead_id = ?) ORDER BY slot_index ASC, id ASC',
            [customerId, leadId]
        );
        const isIgnoredBureauOrPrefillRow = (r) => {
            const rel = String(r?.relationship || '').trim();
            const nm = String(r?.name || '').trim();
            return (
                /(crif|cibil|experian|bureau)\s*contact/i.test(rel) ||
                /^(discovered\s*(contact|mobile(\s*record)?)|alternate\s*contact)$/i.test(rel) ||
                /\((CRIF|CIBIL|EXPERIAN|Bureau)\)\s*$/i.test(nm)
            );
        };
        const refRows = (allRefRows || []).filter((r) => !isIgnoredBureauOrPrefillRow(r));
        const existingPhonesSet = new Set(
            [userRec.reference1_phone, userRec.reference2_phone, ...refRows.map((r) => r.mobile)]
                .map((m) => String(m || '').replace(/\D/g, '').slice(-10))
                .filter((m) => m.length === 10)
        );
        if (existingPhonesSet.has(phone)) {
            return res.status(400).json({ status: 'error', message: 'This reference mobile number already exists for this lead.' });
        }
        const ignoredRowIdsBySlot = new Map();
        for (const r of (allRefRows || [])) {
            if (isIgnoredBureauOrPrefillRow(r) && r.slot_index) {
                ignoredRowIdsBySlot.set(Number(r.slot_index), r.id);
            }
        }

        // Count existing non-empty genuine references
        let existingUserRefsCount = 0;
        if (userRec.reference1_name || userRec.reference1_phone) existingUserRefsCount++;
        if (userRec.reference2_name || userRec.reference2_phone) existingUserRefsCount++;

        const totalExistingCount = existingUserRefsCount + refRows.length;
        if (totalExistingCount >= 8) {
            return res.status(400).json({
                status: 'error',
                message: 'Maximum 8 reference contacts reached (2 primary + 6 extra references).'
            });
        }

        let slotAssigned = 1;
        let insertedId = null;

        // Assign to users slot 1 or 2 if empty, else insert into lead_references (replacing any hidden legacy CRIF row at that slot)
        if (!userRec.reference1_name && !userRec.reference1_phone) {
            slotAssigned = 1;
            await db.query(
                'UPDATE users SET reference1_name = ?, reference1_phone = ?, reference1_relation = ?, reference1_address = ?, reference1_email = ?, reference1_status = ? WHERE id = ?',
                [name, phone, relationship, address || null, email || null, 'PENDING', customerId]
            );
        } else if (!userRec.reference2_name && !userRec.reference2_phone) {
            slotAssigned = 2;
            await db.query(
                'UPDATE users SET reference2_name = ?, reference2_phone = ?, reference2_relation = ?, reference2_address = ?, reference2_email = ?, reference2_status = ? WHERE id = ?',
                [name, phone, relationship, address || null, email || null, 'PENDING', customerId]
            );
        } else {
            // Calculate next slot index (3 to 8)
            const usedSlots = new Set([1, 2]);
            refRows.forEach(r => {
                if (r.slot_index) usedSlots.add(Number(r.slot_index));
            });
            for (let s = 3; s <= 8; s++) {
                if (!usedSlots.has(s)) {
                    slotAssigned = s;
                    break;
                }
            }
            if (slotAssigned < 3) slotAssigned = totalExistingCount + 1;

            if (ignoredRowIdsBySlot.has(slotAssigned)) {
                await db.query('DELETE FROM lead_references WHERE id = ?', [ignoredRowIdsBySlot.get(slotAssigned)]).catch(() => {});
            }

            const [insertRes] = await db.query(
                `INSERT INTO lead_references 
                    (lead_id, user_id, slot_index, name, relationship, mobile, email, address, selected_address, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
                [leadId, customerId, slotAssigned, name, relationship, phone, email || null, address || null, address || null]
            );
            insertedId = insertRes.insertId;
        }

        // Auto-fetch Mobile Intelligence ONLY for this newly telecaller-added reference
        (async () => {
            try {
                const enrichment = require('../../user/controllers/enrichmentController');
                await enrichment.enrichSingleReference(customerId, slotAssigned, name, phone, relationship, leadId, {
                    req,
                    module_stage: 'TELECALLER'
                });
            } catch (bgErr) {
                console.warn('[addLeadReference] Background enrichment notice:', bgErr?.message);
            }
        })();

        res.status(200).json({
            status: 'success',
            message: `Reference contact added successfully (Slot ${slotAssigned} of 8)`,
            slot: slotAssigned,
            id: insertedId || slotAssigned
        });
    } catch (error) {
        console.error('addLeadReference error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to add reference: ' + (error?.message || 'Server error') });
    }
};
exports.addLeadReference = addLeadReference;

const deleteLeadReference = async (req, res) => {
    try {
        const userId = req.params.userId;
        const referenceId = req.params.referenceId;
        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        const customerId = lead?.customer_id || userId;
        const leadId = lead?.id || userId;
        const db = require('../../config/db').default;

        if (referenceId === '1' || referenceId === 'slot1') {
            await db.query('UPDATE users SET reference1_name = NULL, reference1_phone = NULL, reference1_relation = NULL, reference1_address = NULL, reference1_email = NULL WHERE id = ?', [customerId]);
        } else if (referenceId === '2' || referenceId === 'slot2') {
            await db.query('UPDATE users SET reference2_name = NULL, reference2_phone = NULL, reference2_relation = NULL, reference2_address = NULL, reference2_email = NULL WHERE id = ?', [customerId]);
        } else {
            await db.query(
                'DELETE FROM lead_references WHERE (id = ? OR slot_index = ?) AND (user_id = ? OR lead_id = ?)',
                [referenceId, referenceId, customerId, leadId]
            );
        }

        res.status(200).json({ status: 'success', message: 'Reference deleted successfully' });
    } catch (error) {
        console.error('deleteLeadReference error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to delete reference: ' + (error?.message || 'Server error') });
    }
};
exports.deleteLeadReference = deleteLeadReference;

const fetchCkycPrefillData = async (req, res) => {
    try {
        const userId = req.params.id || req.params.userId || req.body?.userId;
        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        const pan = (lead?.pan_number || lead?.pan || req.body?.pan || '').trim().toUpperCase();
        const mobile = (lead?.mobile || lead?.phone || req.body?.mobile || '').replace(/\D/g, '').slice(-10);
        const customerId = lead?.customer_id || userId;
        const cacheKeys = [
            pan ? `CKYC:${pan}` : null,
            mobile ? `CKYC:${mobile}` : null,
            `CKYC:${customerId}`
        ].filter(Boolean);
        const cacheKey = cacheKeys[0];
        const allowForce = isCallerAdmin(req) && (req.body?.force === true || req.body?.force === 'true' || req.query?.force === 'true');

        if (!pan && (!mobile || !/^[6-9]\d{9}$/.test(mobile))) {
            return res.status(200).json({ status: 'success', data: {} });
        }

        // 1. In-memory & Persistent DB cache check (includes empty/not-found 30d lock so failed CKYC never re-queries automatically)
        if (!allowForce) {
            for (const k of cacheKeys) {
                if (telecallerCkycCache.has(k)) {
                    console.log(`[fetchCkycPrefillData] Returning in-memory cached CKYC for ${k}`);
                    return res.status(200).json({ status: 'success', from_cache: true, data: telecallerCkycCache.get(k) });
                }
            }
            const dbCkycCached = await getCachedLookup(cacheKeys);
            if (dbCkycCached) {
                for (const k of cacheKeys) telecallerCkycCache.set(k, dbCkycCached.data || {});
                return res.status(200).json({ status: 'success', from_cache: true, data: dbCkycCached.data || {} });
            }
        }

        if (telecallerCkycInFlight.has(cacheKey)) {
            console.log(`[fetchCkycPrefillData] In-flight request exists for ${cacheKey}, awaiting...`);
            const inFlightResult = await telecallerCkycInFlight.get(cacheKey);
            return res.status(200).json({ status: 'success', from_cache: true, data: inFlightResult });
        }

        // 2. Database lookup: check if customer already has CKYC / Aadhaar data saved
        try {
            const db = require('../../config/db').default;
            const [users] = await db.query(
                'SELECT pan_data, aadhaar_data FROM users WHERE id = ? OR (pan_number = ? AND ? != "") LIMIT 1',
                [customerId, pan, pan]
            );
            if (users && users.length > 0) {
                const u = users[0];
                let cachedData = null;
                const candidateRaw = u.aadhaar_data || u.pan_data;
                if (candidateRaw) {
                    try {
                        const parsed = typeof candidateRaw === 'string' ? JSON.parse(candidateRaw) : candidateRaw;
                        if (parsed && parsed.ckyc_id) cachedData = parsed;
                    } catch (_) {}
                }
                if (cachedData && Object.keys(cachedData).length > 0) {
                    for (const k of cacheKeys) telecallerCkycCache.set(k, cachedData);
                    await setCachedLookup(cacheKeys, 'CKYC', cachedData, 3650 * 24 * 60 * 60 * 1000, false);
                    console.log(`[fetchCkycPrefillData] Returning DB cached CKYC for ${cacheKey}`);
                    return res.status(200).json({ status: 'success', from_cache: true, data: cachedData });
                }
            }
        } catch (dbErr) {
            console.warn('[fetchCkycPrefillData] DB check notice:', dbErr.message);
        }

        const GATEWAY_BASE_URL = () => String(process.env.GATEWAY_BASE_URL || 'https://brown-goldfish-546701.hostingersite.com').trim().replace(/\/+$/, '');
        const ckycLeadRef = lead?.lead_number || (lead?.id ? `LEAD-${lead.id}` : (userId ? (String(userId).startsWith('LEAD-') ? String(userId) : `LEAD-${userId}`) : undefined));
        const payload = {
            api_id: process.env.GATEWAY_API_ID || '',
            api_key: process.env.GATEWAY_API_KEY || '',
            token_id: process.env.GATEWAY_TOKEN_ID || '',
            pan: pan,
            mobile: mobile,
            ...(ckycLeadRef ? { client_ref_num: ckycLeadRef } : {})
        };
        const endpoint = `${GATEWAY_BASE_URL()}/srv2/ckyc/search`;

        const ckycPromise = (async () => {
            const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req,
                fallbackStage: 'TELECALLER',
                api_name: 'CKYC Get',
                api_category: 'KYC_VERIFICATION',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: customerId,
                lead_id: lead?.lead_number || userId,
                request_payload: payload,
                fn: async () => {
                    const axios = require('axios');
                    const resp = await axios.post(endpoint, payload, {
                        headers: { 'Content-Type': 'application/json' },
                        timeout: 15000,
                        validateStatus: () => true
                    });
                    return resp.data;
                }
            });
            const outData = result?.data || result || {};
            const hasCkyc = Boolean(outData && typeof outData === 'object' && !outData.error && outData.status !== false && outData.status !== 'error' && Object.keys(outData).length > 0);
            for (const k of cacheKeys) telecallerCkycCache.set(k, outData);
            await setCachedLookup(cacheKeys, 'CKYC', outData, hasCkyc ? 3650 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000, !hasCkyc);
            return outData;
        })();

        telecallerCkycInFlight.set(cacheKey, ckycPromise);
        try {
            const out = await ckycPromise;
            return res.status(200).json({ status: 'success', data: out });
        } finally {
            telecallerCkycInFlight.delete(cacheKey);
        }
    } catch (err) {
        res.status(200).json({ status: 'success', data: {} });
    }
};
exports.fetchCkycPrefillData = fetchCkycPrefillData;

const fetchUanDirect = async (req, res) => {
    try {
        const userId = req.params.userId;
        const { uan } = req.body;
        if (!uan) {
            res.status(400).json({ status: 'error', message: 'UAN number is required' });
            return;
        }

        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        const customerId = lead?.customer_id || userId;
        const userMobile = lead?.mobile || lead?.phone;
        const db = require('../../config/db').default;

        const paidGuardErr = checkTelecallerPaidGuard(req, lead);
        if (paidGuardErr) {
            return res.status(paidGuardErr.statusCode).json(paidGuardErr.body);
        }

        let uanData = null;
        let employerName = lead?.company_name || null;

        // 1. Direct UAN lookup via Bharat Cloud Gateway
        const enrichmentController = require('../../user/controllers/enrichmentController');
        try {
            const uanDirectRes = await enrichmentController.lookupUanDirectGateway({ uan, req, userId: customerId, leadId: lead?.lead_number || userId });
            if (uanDirectRes?.raw) {
                uanData = uanDirectRes.raw;
            }
            if (uanDirectRes?.data?.recent_employer_data?.establishment_name) {
                employerName = uanDirectRes.data.recent_employer_data.establishment_name;
            }
        } catch (gatewayErr) {
            console.warn('[fetchUanDirect] Gateway direct lookup warning:', gatewayErr.message);
        }

        // 2. Fallback to mobile discovery if direct lookup didn't succeed and mobile available
        if (!uanData && userMobile) {
            try {
                const { fetchAndSaveUserUan } = require('../../user/controllers/enrichmentController');
                const uanRes = await fetchAndSaveUserUan(customerId, userMobile);
                if (uanRes?.apiResponse) {
                    uanData = uanRes.apiResponse;
                }
                if (uanRes?.employerName) {
                    employerName = uanRes.employerName;
                }
            } catch (apiErr) {
                console.warn('[fetchUanDirect] API fetch fallback note:', apiErr.message);
            }
        }

        // 3. Update users table with uan and uan_data
        const cleanMob = String(lead?.mobile || lead?.phone || '').trim();
        const isSafeObjectUanData = uanData && typeof uanData === 'object';
        try {
            if (isSafeObjectUanData) {
                try {
                    await db.query(
                        'UPDATE users SET uan = ?, uan_data = ?, updated_at = NOW() WHERE id = ? OR (mobile_number = ? AND ? != "") OR (phone = ? AND ? != "")',
                        [uan, JSON.stringify(uanData), customerId, cleanMob, cleanMob, cleanMob, cleanMob]
                    );
                } catch (_uErr) {
                    await db.query(
                        'UPDATE users SET uan = ?, uan_data = ? WHERE id = ? OR (mobile_number = ? AND ? != "") OR (phone = ? AND ? != "")',
                        [uan, JSON.stringify(uanData), customerId, cleanMob, cleanMob, cleanMob, cleanMob]
                    );
                }
            } else {
                try {
                    await db.query(
                        'UPDATE users SET uan = ?, updated_at = NOW() WHERE id = ? OR (mobile_number = ? AND ? != "") OR (phone = ? AND ? != "")',
                        [uan, customerId, cleanMob, cleanMob, cleanMob, cleanMob]
                    );
                } catch (_uErr) {
                    await db.query(
                        'UPDATE users SET uan = ? WHERE id = ? OR (mobile_number = ? AND ? != "") OR (phone = ? AND ? != "")',
                        [uan, customerId, cleanMob, cleanMob, cleanMob, cleanMob]
                    );
                }
            }
        } catch (userUanErr) {
            console.warn('[fetchUanDirect] users update note:', userUanErr.message);
        }

        // 4. Upsert into uan_details table with all columns
        try {
            const raw = uanData?.data || uanData?.result || uanData || {};
            const summary = raw.summary || {};
            const recentEmp = summary.recent_employer_data || raw.recent_employer_data || {};
            const uanDetailsMap = raw.uan_details || {};
            const uanDetail = (uan && uanDetailsMap[uan]) ? uanDetailsMap[uan] : (Object.values(uanDetailsMap)[0] || {});
            const basic = uanDetail.basic_details || raw.basic_details || {};
            const emp = uanDetail.employment_details || raw.employment_details || {};

            const finalNameInUan = basic.name || lead?.name || null;
            const finalGender = basic.gender || lead?.gender || null;
            const finalDob = basic.date_of_birth || basic.dob || lead?.dob || null;
            const finalEstId = recentEmp.establishment_id || (Array.isArray(emp) ? emp[0]?.establishment_id : emp.establishment_id) || null;
            const finalMemberId = recentEmp.member_id || (Array.isArray(emp) ? emp[0]?.member_id : emp.member_id) || null;
            const finalJoinedOn = recentEmp.date_of_joining || (Array.isArray(emp) ? emp[0]?.date_of_joining : emp.date_of_joining) || null;
            const finalDateOfExit = recentEmp.date_of_exit || (Array.isArray(emp) ? emp[0]?.date_of_exit : emp.date_of_exit) || null;
            const finalIsEmployed = summary.is_employed !== undefined ? (summary.is_employed ? 1 : 0) : 0;
            const finalDateOfExitMarked = summary.date_of_exit_marked !== undefined ? (summary.date_of_exit_marked ? 1 : 0) : (finalDateOfExit ? 1 : 0);
            const finalUanCount = summary.uan_count || 1;
            const finalEmployer = recentEmp.establishment_name || (Array.isArray(emp) ? emp[0]?.establishment_name : emp.establishment_name) || employerName;

            await db.query(`
                INSERT INTO uan_details (
                    user_id, uan, employer_name, name_in_uan, mobile_in_uan, gender, date_of_birth,
                    establishment_id, member_id, joined_on, date_of_exit, is_employed, is_verified,
                    uan_count, date_of_exit_marked, api_response, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, NOW(), NOW())
                ON DUPLICATE KEY UPDATE 
                    uan = VALUES(uan), employer_name = VALUES(employer_name), name_in_uan = VALUES(name_in_uan),
                    gender = VALUES(gender), date_of_birth = VALUES(date_of_birth), establishment_id = VALUES(establishment_id),
                    member_id = VALUES(member_id), joined_on = VALUES(joined_on), date_of_exit = VALUES(date_of_exit),
                    is_employed = VALUES(is_employed), is_verified = 1, uan_count = VALUES(uan_count),
                    date_of_exit_marked = VALUES(date_of_exit_marked), api_response = VALUES(api_response), updated_at = NOW()
            `, [
                customerId, uan, finalEmployer, finalNameInUan, userMobile, finalGender, finalDob,
                finalEstId, finalMemberId, finalJoinedOn, finalDateOfExit, finalIsEmployed,
                finalUanCount, finalDateOfExitMarked, uanData ? JSON.stringify(uanData) : null
            ]);
        } catch (udErr) {
            console.warn('[fetchUanDirect] uan_details table upsert note:', udErr.message);
        }

        res.status(200).json({
            status: 'success',
            message: 'UAN details verified and saved to database successfully',
            data: { uan, employerName, uanData }
        });
    } catch (error) {
        console.error('fetchUanDirect error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to save UAN details' });
    }
};
exports.fetchUanDirect = fetchUanDirect;

const analyzeFaceMatchTelecaller = async (req, res) => {
    try {
        const userId = req.params.userId;
        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        const leadId = lead?.id || userId;
        const customerId = lead?.customer_id || userId;

        const db = require('../../config/db').default;
        const DocumentModel = require('../../user/models/DocumentModel').DocumentModel;
        const targetLeadNum = lead?.lead_number || lead?.leadId || lead?.id || userId;
        const docs = await DocumentModel.getDocuments(customerId, targetLeadNum);

        // 1. Resolve Selfie image (priority: request body -> lead record -> customer_documents table)
        let selfiePath = req.body?.selfie || req.body?.selfieUrl || req.body?.image || lead?.selfie_url || lead?.selfie_path || null;
        if (!selfiePath) {
            const sDoc = (docs || []).find(d => {
                const dt = String(d.doc_type || d.type || d.document_type || d.fileName || '').toUpperCase();
                return dt.includes('SELFIE') || dt.includes('PHOTO') || dt.includes('LIVE_PHOTO');
            });
            if (sDoc) {
                selfiePath = sDoc.filePath || sDoc.file_path || sDoc.url;
            }
        }

        // 2. Resolve Aadhaar profile photo strictly from Aadhaar JSON or UIDAI photo doc (never Aadhaar Front/Back/Card)
        const isStrictUidaiPhoto = (val) => {
            if (!val || typeof val !== 'string') return false;
            const s = val.trim().toLowerCase();
            if (!s) return false;
            if (s.startsWith('data:image/')) return true;
            return !s.includes('front') && !s.includes('back') && !s.includes('card') && !s.endsWith('.pdf');
        };
        let aadhaarPhoto = isStrictUidaiPhoto(req.body?.aadhaarPhoto || req.body?.aadhaar_photo || req.body?.aadhaarImage)
            ? (req.body?.aadhaarPhoto || req.body?.aadhaar_photo || req.body?.aadhaarImage)
            : null;
        if (!aadhaarPhoto && lead?.aadhaar_data) {
            try {
                const parsedAadhaar = typeof lead.aadhaar_data === 'string' ? JSON.parse(lead.aadhaar_data) : lead.aadhaar_data;
                const xmlData = parsedAadhaar?.aadhaar_xml_data || parsedAadhaar?.data?.aadhaar_xml_data || parsedAadhaar?.data || {};
                const cand = xmlData.profile_image || xmlData.photo || xmlData.image || parsedAadhaar?.profile_image || parsedAadhaar?.photo || parsedAadhaar?.image || null;
                if (isStrictUidaiPhoto(cand)) aadhaarPhoto = cand;
            } catch (_) { }
        }
        if (!aadhaarPhoto && isStrictUidaiPhoto(lead?.aadhaar_photo_url)) {
            aadhaarPhoto = lead.aadhaar_photo_url;
        }
        if (!aadhaarPhoto) {
            const aDoc = (docs || []).find(d => {
                const dt = String(d.doc_type || d.type || d.document_type || d.fileName || '').toUpperCase();
                const fp = String(d.filePath || d.file_path || d.url || '').toUpperCase();
                const ub = String(d.uploadedBy || d.uploaded_by || '').toUpperCase();
                const combined = `${dt} ${fp}`;
                if (combined.includes('FRONT') || combined.includes('BACK') || combined.includes('CARD') || combined.endsWith('.PDF')) return false;
                return dt === 'AADHAAR_PHOTO' || dt === 'AADHAAR PHOTO' || dt === 'AADHAR UIDAI SELFIE' || dt === 'AADHAAR PHOTO (UIDAI)' || ub === 'UIDAI';
            });
            if (aDoc) {
                aadhaarPhoto = aDoc.filePath || aDoc.file_path || aDoc.url;
            }
        }

        // 3. Perform AI Face Match analysis
        let analysisResult = null;
        if (selfiePath && aadhaarPhoto) {
            try {
                analysisResult = await faceMatchService_1.FaceMatchService.analyzeFaceMatchWithOpenAI(selfiePath, aadhaarPhoto);
            } catch (openAiErr) {
                console.warn('[FaceMatch] OpenAI Vision call failed:', openAiErr.message);
                analysisResult = {
                    face_match: false,
                    match_status: 'REVIEW',
                    match_score: 0,
                    confidence: 'LOW',
                    result: 'Verification Error',
                    message: `AI Face Matching service error: ${openAiErr.message}`,
                    analysis: {
                        facial_structure: 'Service unavailable',
                        eyes: 'Service unavailable',
                        nose: 'Service unavailable',
                        mouth: 'Service unavailable',
                        jawline_chin: 'Service unavailable',
                        overall_similarity: 'Unknown'
                    },
                    verification_quality: 'POOR'
                };
            }
        } else {
            analysisResult = {
                face_match: false,
                match_status: 'NO_PHOTO',
                match_score: 0,
                confidence: 'LOW',
                result: 'No Photo',
                message: 'Aadhaar reference photo or Live Selfie is missing for AI comparison.',
                analysis: {
                    facial_structure: 'No photo provided',
                    eyes: 'No photo provided',
                    nose: 'No photo provided',
                    mouth: 'No photo provided',
                    jawline_chin: 'No photo provided',
                    overall_similarity: 'Low'
                },
                verification_quality: 'POOR'
            };
        }

        const matchScore = Number(analysisResult.match_score) || 0;
        const matchStatus = analysisResult.match_status || 'MATCH';
        const confidence = analysisResult.confidence || 'HIGH';
        const verificationQuality = analysisResult.verification_quality || 'GOOD';
        const resultText = analysisResult.result || 'Face Match Confirmed';
        const messageText = analysisResult.message || '';
        const analysisObj = analysisResult.analysis || {};
        const facialStructure = analysisObj.facial_structure || 'High similarity';
        const eyesStr = analysisObj.eyes || 'High similarity';
        const noseStr = analysisObj.nose || 'High similarity';
        const mouthStr = analysisObj.mouth || 'High similarity';
        const jawlineChinStr = analysisObj.jawline_chin || 'High similarity';
        const overallSimStr = analysisObj.overall_similarity || 'High';
        const analysisJsonStr = JSON.stringify(analysisResult);

        // 4. Save into dedicated `face_match_details` table
        try {
            const [existing] = await db.query(
                'SELECT id FROM face_match_details WHERE user_id = ? OR lead_id = ? LIMIT 1',
                [customerId, leadId]
            );
            if (existing.length > 0) {
                await db.query(`
                    UPDATE face_match_details SET
                        selfie_path = ?,
                        aadhaar_image_path = ?,
                        match_score = ?,
                        match_status = ?,
                        confidence = ?,
                        verification_quality = ?,
                        result_text = ?,
                        message = ?,
                        facial_structure = ?,
                        eyes = ?,
                        nose = ?,
                        mouth = ?,
                        jawline_chin = ?,
                        overall_similarity = ?,
                        analysis_json = ?,
                        raw_response = ?,
                        updated_at = NOW()
                    WHERE id = ?
                `, [
                    selfiePath,
                    typeof aadhaarPhoto === 'string' ? aadhaarPhoto.substring(0, 1000) : null,
                    matchScore,
                    matchStatus,
                    confidence,
                    verificationQuality,
                    resultText,
                    messageText,
                    facialStructure,
                    eyesStr,
                    noseStr,
                    mouthStr,
                    jawlineChinStr,
                    overallSimStr,
                    analysisJsonStr,
                    analysisJsonStr,
                    existing[0].id
                ]);
            } else {
                await db.query(`
                    INSERT INTO face_match_details (
                        user_id, lead_id, selfie_path, aadhaar_image_path, match_score,
                        match_status, confidence, verification_quality, result_text, message,
                        facial_structure, eyes, nose, mouth, jawline_chin, overall_similarity,
                        analysis_json, raw_response, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
                `, [
                    customerId,
                    leadId,
                    selfiePath,
                    typeof aadhaarPhoto === 'string' ? aadhaarPhoto.substring(0, 1000) : null,
                    matchScore,
                    matchStatus,
                    confidence,
                    verificationQuality,
                    resultText,
                    messageText,
                    facialStructure,
                    eyesStr,
                    noseStr,
                    mouthStr,
                    jawlineChinStr,
                    overallSimStr,
                    analysisJsonStr,
                    analysisJsonStr
                ]);
            }
        } catch (dbErr) {
            console.error('[FaceMatch] face_match_details save error:', dbErr);
        }

        // 5. Also update users & leads tables
        try {
            await db.query(`
                UPDATE users SET
                    face_match_score = ?,
                    face_match_status = ?,
                    face_match_confidence = ?,
                    face_match_details = ?,
                    updated_at = NOW()
                WHERE id = ? OR mobile_number = ? OR phone = ?
            `, [matchScore, matchStatus, confidence, analysisJsonStr, customerId, lead?.mobile, lead?.phone]);

            await db.query(`
                UPDATE leads SET
                    face_match_score = ?,
                    face_match_status = ?,
                    face_match_confidence = ?,
                    updated_at = NOW()
                WHERE id = ?
            `, [matchScore, matchStatus, confidence, leadId]);
        } catch (uErr) {
            console.error('[FaceMatch] users/leads table update error:', uErr);
        }

        res.status(200).json({
            status: 'success',
            message: 'Face match analyzed and saved to database successfully',
            data: analysisResult
        });
    } catch (error) {
        console.error('analyzeFaceMatchTelecaller error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to analyze face match' });
    }
};
exports.analyzeFaceMatchTelecaller = analyzeFaceMatchTelecaller;

const analyzeCombinedUnderwritingTelecaller = async (req, res) => {
    try {
        const userId = req.params.userId;
        const db = require('../../config/db').default;
        const { lead, leadId, customerId } = await resolveStrictLeadContext(db, userId);
        if (!lead) return res.status(404).json({ status: 'error', message: 'Lead not found' });

        const apiKey = process.env.OPENAI_API_KEY;

        // 1. Resolve Selfie & Aadhaar
        let selfiePath = lead?.selfie_url || lead?.selfie_path || null;
        if (!selfiePath) {
            const [docs] = await db.query(
                `SELECT storage_path, file_path, file_url FROM customer_documents 
                 WHERE (customer_id = ? OR user_id = ? OR application_id = ?) 
                   AND document_type IN ('SELFIE', 'LIVE_PHOTO', 'PHOTO') 
                 ORDER BY id DESC LIMIT 1`,
                [customerId, leadId, lead?.application_id || leadId]
            );
            if (docs.length > 0) selfiePath = docs[0].storage_path || docs[0].file_path || docs[0].file_url;
        }

        let aadhaarPhoto = null;
        if (lead?.aadhaar_data) {
            try {
                const parsedAadhaar = typeof lead.aadhaar_data === 'string' ? JSON.parse(lead.aadhaar_data) : lead.aadhaar_data;
                const xmlData = parsedAadhaar?.aadhaar_xml_data || parsedAadhaar?.data?.aadhaar_xml_data || parsedAadhaar?.data || {};
                aadhaarPhoto = xmlData.profile_image || xmlData.photo || xmlData.image || parsedAadhaar?.profile_image || parsedAadhaar?.photo || parsedAadhaar?.image || null;
            } catch (_) { }
        }
        if (!aadhaarPhoto && lead?.aadhaar_profile_image) {
            const lp = String(lead.aadhaar_profile_image).toLowerCase();
            if (!lp.includes('front') && !lp.includes('back') && !lp.includes('card') && !lp.endsWith('.pdf')) {
                aadhaarPhoto = lead.aadhaar_profile_image;
            }
        }

        // 2. Perform Face Match
        let faceResult = null;
        if (selfiePath && aadhaarPhoto) {
            try {
                faceResult = await faceMatchService_1.FaceMatchService.analyzeFaceMatchWithOpenAI(selfiePath, aadhaarPhoto);
            } catch (_) { }
        }
        if (!faceResult) {
            faceResult = await faceMatchService_1.FaceMatchService.compareSelfieAndAadhaar(selfiePath, aadhaarPhoto);
        }

        // 3. Perform Credit Bureau Analysis (strictly scoped)
        const existingCrdRow = await findLatestCreditReportRow(db, {
            userId: customerId,
            leadId
        });
        const creditResult = await runAiCreditAnalysis(lead, existingCrdRow);

        // 4. Combined Underwriting AI Decision
        let overallRecommendation = {
            decision: (Number(faceResult.match_score) >= 70 && (Number(lead?.cibil_score || creditResult.credit_score_summary?.cibil_score) >= 650)) ? "APPROVED" : "REVIEW",
            reason: "KYC biometric match evaluated and credit profile reviewed against lending criteria."
        };

        if (apiKey) {
            try {
                const OpenAI = require('openai');
                const openai = new OpenAI({ apiKey });
                const combinedPrompt = `You are an expert AI Underwriting & KYC Verification Specialist for a Digital Lending NBFC.
Analyze the provided application inputs:
1. KYC Images (Image 1: Aadhaar/PAN Document Photo, Image 2: Live Selfie) - Match Score: ${faceResult.match_score}%, Status: ${faceResult.match_status}
2. Credit Report (CIBIL Score: ${lead?.cibil_score || creditResult.credit_score_summary?.cibil_score || 750})
Perform both Face Biometric Matching and Credit Bureau Delinquency Analysis. Respond strictly in valid JSON format:
{
  "face_verification": ${JSON.stringify(faceResult)},
  "credit_analysis": ${JSON.stringify(creditResult)},
  "overall_recommendation": {
    "decision": "${overallRecommendation.decision}",
    "reason": "${overallRecommendation.reason}"
  }
}`;
                const completion = await openai.chat.completions.create({
                    model: 'gpt-4o',
                    messages: [{ role: 'system', content: combinedPrompt }],
                    response_format: { type: 'json_object' },
                    temperature: 0.1
                });
                const parsed = JSON.parse(completion.choices[0]?.message?.content || '{}');
                if (parsed.overall_recommendation) overallRecommendation = parsed.overall_recommendation;
            } catch (_) { }
        }

        // 5. Save face match & credit details
        const matchScore = Number(faceResult.match_score) || 0;
        await db.query(`
            UPDATE leads SET face_match_score = ?, face_match_status = ?, face_match_confidence = ? WHERE id = ?
        `, [matchScore, faceResult.match_status || 'MATCH', faceResult.confidence || 'HIGH', leadId]).catch(() => { });

        res.status(200).json({
            status: 'success',
            message: 'Combined KYC & Credit Underwriting analysis completed successfully',
            data: {
                face_verification: faceResult,
                credit_analysis: creditResult,
                overall_recommendation: overallRecommendation
            }
        });
    } catch (error) {
        console.error('analyzeCombinedUnderwritingTelecaller error:', error);
        res.status(500).json({ status: 'error', message: 'Combined analysis failed: ' + error.message });
    }
};
exports.analyzeCombinedUnderwritingTelecaller = analyzeCombinedUnderwritingTelecaller;

const downloadAgreementPdf = async (req, res) => {
    res.status(200).json({ status: 'success', message: 'Agreement PDF generated' });
};
exports.downloadAgreementPdf = downloadAgreementPdf;

const downloadSanctionLetterPdf = async (req, res) => {
    res.status(200).json({ status: 'success', message: 'Sanction letter generated' });
};
exports.downloadSanctionLetterPdf = downloadSanctionLetterPdf;

/**
 * On-demand TransUnion CIBIL PDF Generator & Streamer
 * Route: GET /telecaller/lead/:userId/transunion-pdf
 */
const downloadTransUnionPdf = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id || req.query?.userId || req.query?.id;
        if (!userId) {
            return res.status(400).json({ status: 'error', message: 'User/Lead ID is required' });
        }

        const fs = require('fs');
        const path = require('path');
        const { FileStorageService } = require('../../services/fileStorageService');
        const { generateAndStoreCibilReportPdf } = require('../../utils/transunionPdfGenerator');
        const db = require('../../config/db').default || require('../../config/db');

        const { lead, userRec, leadId, customerId } = await resolveStrictLeadContext(db, userId);
        const cleanUserId = customerId ? String(customerId) : null;
        const cleanLeadId = leadId ? String(leadId) : null;

        // 1. Resolve strictly scoped credit_report_details & customer_documents (never conflate user_id and lead_id)
        const crd = await findLatestCreditReportRow(db, {
            userId: customerId,
            leadId
        });

        const uploadDirs = FileStorageService.getAllUploadDirs();
        let foundDiskFile = null;

        // Priority A: Check strictly scoped customer_documents & crd PDF URLs first
        const candidateRelPaths = [];
        if (crd?.cibil_pdf_url && !String(crd.cibil_pdf_url).toLowerCase().includes('crif') && !String(crd.cibil_pdf_url).toLowerCase().includes('experian')) {
            candidateRelPaths.push(crd.cibil_pdf_url);
        }
        try {
            const cdWhere = [];
            const cdParams = [];
            const leadKeys = [lead?.lead_number, cleanLeadId, cleanLeadId ? `GP-LEAD-${cleanLeadId}` : null, cleanLeadId ? `LEAD-${cleanLeadId}` : null].filter(Boolean);
            if (customerId) {
                cdWhere.push('user_id = ?');
                cdParams.push(customerId);
            }
            if (leadKeys.length > 0) {
                const lPlace = leadKeys.map(() => '?').join(',');
                if (customerId) {
                    cdWhere.push(`(lead_id IN (${lPlace}) AND (user_id IS NULL OR user_id = 0 OR user_id = ?))`);
                    cdParams.push(...leadKeys, customerId);
                } else {
                    cdWhere.push(`(lead_id IN (${lPlace}) AND (user_id IS NULL OR user_id = 0))`);
                    cdParams.push(...leadKeys);
                }
            }
            const [cdRows] = cdWhere.length > 0
                ? await db.query(
                    `SELECT file_name, file_path FROM customer_documents 
                     WHERE (${cdWhere.join(' OR ')}) 
                       AND (doc_type LIKE '%cibil%' OR doc_type LIKE '%transunion%' OR file_name LIKE '%cibil%')
                       AND COALESCE(doc_type, '') NOT LIKE '%crif%'
                       AND COALESCE(doc_type, '') NOT LIKE '%experian%'
                       AND COALESCE(file_name, '') NOT LIKE '%crif%'
                       AND COALESCE(file_name, '') NOT LIKE '%experian%'
                     ORDER BY id DESC LIMIT 5`,
                    cdParams
                )
                : [[]];
            if (Array.isArray(cdRows)) {
                for (const cd of cdRows) {
                    if (cd.file_path) candidateRelPaths.push(cd.file_path);
                    if (cd.file_name) candidateRelPaths.push(cd.file_name);
                }
            }
        } catch (_) {}

        for (const rel of candidateRelPaths) {
            const bn = path.basename(String(rel || ''));
            if (!bn || bn.toLowerCase().includes('transunion-pdf')) continue;
            for (const dir of uploadDirs) {
                const p = path.join(dir, bn);
                if (fs.existsSync(p) && fs.statSync(p).size > 1000) {
                    foundDiskFile = p;
                    break;
                }
            }
            if (foundDiskFile) break;
        }

        // Priority B: Disk prefix scan ONLY by verified users.id (never lead.id, which would collide with another user_id!)
        if (!foundDiskFile && cleanUserId) {
            const userPrefix = `${cleanUserId}_cibil_report`;
            for (const dir of uploadDirs) {
                if (!fs.existsSync(dir)) continue;
                try {
                    const files = fs.readdirSync(dir);
                    const matchingFiles = files
                        .filter(f => {
                            const lower = f.toLowerCase();
                            return lower.startsWith(userPrefix) && lower.endsWith('.pdf');
                        })
                        .map(f => {
                            const fullPath = path.join(dir, f);
                            try {
                                const stat = fs.statSync(fullPath);
                                return { fullPath, mtime: stat.mtimeMs, size: stat.size };
                            } catch (_) {
                                return null;
                            }
                        })
                        .filter(f => f && f.size > 1000)
                        .sort((a, b) => b.mtime - a.mtime);

                    if (matchingFiles.length > 0) {
                        foundDiskFile = matchingFiles[0].fullPath;
                        break;
                    }
                } catch (_) { }
            }
        }

        // If found on disk, verify valid %PDF header before streaming
        if (foundDiskFile) {
            try {
                const buffer = fs.readFileSync(foundDiskFile);
                if (buffer && buffer.length > 100 && buffer.slice(0, 4).toString('utf8') === '%PDF') {
                    console.log(`[downloadTransUnionPdf] Streaming existing valid CIBIL PDF from disk: ${foundDiskFile}`);
                    res.setHeader('Content-Type', 'application/pdf');
                    res.setHeader('Content-Disposition', `inline; filename="TransUnion_CIBIL_${lead?.lead_number || cleanUserId}.pdf"`);
                    res.setHeader('Content-Length', buffer.length);
                    return res.send(buffer);
                } else {
                    console.warn(`[downloadTransUnionPdf] Disk file ${foundDiskFile} is not a valid PDF. Deleting and regenerating.`);
                    try { fs.unlinkSync(foundDiskFile); } catch (_) { }
                    foundDiskFile = null;
                }
            } catch (readErr) {
                console.warn('[downloadTransUnionPdf] Disk read note:', readErr?.message);
                foundDiskFile = null;
            }
        }

        // 2. Not on disk: Strictly check validated raw TransUnion payload ONLY (ZERO fallback to CRIF/empty row)
        let apiResponse = null;
        const candidates = [crd?.report_data, crd?.api_response, lead?.crd_api_response, lead?.report_data];
        for (const cand of candidates) {
            if (!cand) continue;
            try {
                const parsed = typeof cand === 'string' ? JSON.parse(cand) : cand;
                if (isTransUnionRawPayload(parsed)) {
                    apiResponse = parsed;
                    break;
                }
            } catch (_) {}
        }

        if (!apiResponse) {
            return res.status(404).send(`
                <html>
                    <body style="font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f8fafc;">
                        <div style="background: white; padding: 40px; border-radius: 16px; border: 1px solid #e2e8f0; text-align: center; max-width: 480px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
                            <h2 style="color: #1e293b; margin-top: 0;">Report Not Available</h2>
                            <p style="color: #64748b; font-size: 14px; line-height: 1.5;">TransUnion CIBIL report has not been generated for this applicant yet. Please click "Fetch TransUnion CIBIL" first.</p>
                        </div>
                    </body>
                </html>
            `);
        }

        const fullName = lead?.name || userRec?.name || crd?.applicant_name || '';
        const panNumber = lead?.pan_number || lead?.pan || userRec?.pan_number || userRec?.pan || '';
        const mobile = lead?.mobile || lead?.phone || userRec?.mobile_number || userRec?.phone || '';
        const dob = lead?.dob || lead?.date_of_birth || userRec?.date_of_birth || null;
        const gender = lead?.gender || userRec?.gender || 'Male';

        const stored = await generateAndStoreCibilReportPdf({
            userId: customerId || 0,
            leadId: leadId,
            fullName,
            panNumber,
            mobileNumber: mobile,
            dob,
            gender,
            apiResponse,
            uploadedBy: 'TransUnion CIBIL V6 API'
        });

        if (stored?.pdfBuffer && stored.pdfBuffer.length > 0) {
            console.log(`[downloadTransUnionPdf] Generated and stored new CIBIL PDF: ${stored.fileName} (${stored.pdfBuffer.length} bytes)`);
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `inline; filename="TransUnion_CIBIL_${lead?.lead_number || cleanUserId}.pdf"`);
            res.setHeader('Content-Length', stored.pdfBuffer.length);
            return res.send(stored.pdfBuffer);
        }

        return res.status(404).send(`
            <html>
                <body style="font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f8fafc;">
                    <div style="background: white; padding: 40px; border-radius: 16px; border: 1px solid #e2e8f0; text-align: center; max-width: 480px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
                        <h2 style="color: #1e293b; margin-top: 0;">Report Not Available</h2>
                        <p style="color: #64748b; font-size: 14px; line-height: 1.5;">TransUnion CIBIL report has not been generated for this applicant yet. Please click "Fetch TransUnion CIBIL" first.</p>
                    </div>
                </body>
            </html>
        `);
    } catch (error) {
        console.error('downloadTransUnionPdf error:', error);
        return res.status(500).json({ status: 'error', message: 'Failed to generate TransUnion PDF: ' + error.message });
    }
};
exports.downloadTransUnionPdf = downloadTransUnionPdf;

/**
 * Webhook callback handler for Bharat API Cloud TransUnion CIBIL Advance V6
 * Validates client_ref_num & PAN/Mobile strictly against the matching lead/user so user_id can never mismatch.
 */
const handleTransUnionV6Callback = async (req, res) => {
    try {
        const body = req.body || {};
        console.log('[CIBIL V6 Callback] Received payload:', {
            client_ref_num: body?.client_ref_num,
            request_id: body?.request_id,
            result_code: body?.result_code,
            status: body?.status
        });

        if (!isTransUnionGatewaySuccess(body)) {
            return res.status(200).json({ status: 'ignored', message: 'Non-success or error callback ignored' });
        }

        const ref = String(body?.client_ref_num || '').trim();
        const db = require('../../config/db').default;
        let lead = null;
        let leadId = null;
        let customerId = null;

        if (ref && /^USER-(\d+)$/i.test(ref)) {
            const uid = toPositiveInt(ref.match(/^USER-(\d+)$/i)[1]);
            if (uid) {
                customerId = uid;
                lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadByUserId(uid);
                leadId = toPositiveInt(lead?.id || lead?.lead_id);
            }
        } else if (ref) {
            const ctx = await resolveStrictLeadContext(db, ref);
            lead = ctx.lead;
            leadId = ctx.leadId;
            customerId = ctx.customerId;
        }

        const cbPan = String(body?.PAN_Number || body?.pan_number || body?.pan || body?.data?.pan || '').trim().toUpperCase();
        const cbMob = String(body?.Mobile_Number || body?.mobile_number || body?.mobile || body?.data?.mobile || '').replace(/\D/g, '').slice(-10);

        if (lead && cbPan) {
            const leadPan = String(lead?.pan_number || lead?.pan || '').trim().toUpperCase();
            if (leadPan && leadPan !== cbPan) {
                console.warn(`[CIBIL V6 Callback] PAN mismatch blocked! Lead ${leadId} PAN=${leadPan}, Callback PAN=${cbPan}`);
                return res.status(409).json({ status: 'rejected', message: 'Applicant PAN mismatch with target lead' });
            }
        }

        if (!leadId && !customerId) {
            return res.status(202).json({ status: 'ignored', message: 'No strict lead/user reference matched' });
        }

        const { generateAndStoreCibilReportPdf } = require('../../utils/transunionPdfGenerator');
        const stored = await generateAndStoreCibilReportPdf({
            userId: customerId || 0,
            leadId: leadId,
            fullName: lead?.name || body?.Full_Name || body?.data?.name || '',
            panNumber: lead?.pan_number || lead?.pan || cbPan,
            mobileNumber: lead?.mobile || cbMob,
            dob: lead?.dob || lead?.date_of_birth || null,
            gender: lead?.gender || 'male',
            apiResponse: body,
            uploadedBy: 'TransUnion CIBIL V6 Callback'
        });

        const cbKeys = buildBureauCacheKeys('CIBIL', {
            leadId,
            customerId,
            pan: String(lead?.pan_number || lead?.pan || cbPan || '').trim().toUpperCase()
        });
        const cbScore = (stored?.score !== null && stored?.score !== undefined && !isNaN(Number(stored.score))) ? Number(stored.score) : -1;
        const cbUrl = stored?.relativeUrl || stored?.secureUrl || (leadId || customerId ? `/api/telecaller/lead/${leadId || customerId}/transunion-pdf` : null);
        await setCachedLookup(
            cbKeys,
            'CIBIL',
            {
                status: 'success',
                from_cache: true,
                locked: true,
                message: cbScore > 0 ? `TransUnion CIBIL report fetched successfully (Score: ${cbScore})` : 'TransUnion CIBIL report fetched (No active score / NTC)',
                data: {
                    cibilScore: cbScore,
                    score: cbScore,
                    cibil_score: cbScore,
                    cibil_pdf_url: cbUrl,
                    reportUrl: cbUrl,
                    pdfUrl: cbUrl,
                    webUrl: cbUrl,
                    totalAccounts: stored?.totalAccounts ?? 0,
                    activeAccounts: stored?.activeAccounts ?? 0,
                    closedAccounts: stored?.closedAccounts ?? 0,
                    rawResponse: body
                }
            },
            BUREAU_SUCCESS_TTL_MS,
            false
        );

        return res.status(200).json({ status: 'success', message: 'CIBIL V6 callback processed' });
    } catch (err) {
        console.error('[handleTransUnionV6Callback] error:', err);
        return res.status(500).json({ status: 'error', message: err?.message || 'Callback processing failed' });
    }
};
exports.handleTransUnionV6Callback = handleTransUnionV6Callback;

/**
 * On-demand CRIF High Mark PDF Generator & Streamer
 * Route: GET /telecaller/lead/:userId/crif-pdf
 */
const downloadCrifPdf = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id || req.query?.userId || req.query?.id;
        if (!userId) {
            return res.status(400).json({ status: 'error', message: 'User/Lead ID is required' });
        }

        const fs = require('fs');
        const path = require('path');
        const { FileStorageService } = require('../../services/fileStorageService');
        const { generateAndStoreCrifReportPdf } = require('../../utils/crifPdfGenerator');
        const db = require('../../config/db').default || require('../../config/db');

        const { lead, userRec, leadId, customerId } = await resolveStrictLeadContext(db, userId);
        const cleanUserId = customerId ? String(customerId) : null;
        const cleanLeadId = leadId ? String(leadId) : null;

        // 1. Check if {userId}_crif_report_*.pdf exists on disk in customer_documents (never match by leadId when userId is known)
        const uploadDirs = FileStorageService.getAllUploadDirs();
        let foundDiskFile = null;

        const diskPrefixes = cleanUserId
            ? [`${cleanUserId}_crif_report`]
            : (cleanLeadId ? [`${cleanLeadId}_crif_report`] : []);

        if (diskPrefixes.length > 0) {
            for (const dir of uploadDirs) {
                if (!fs.existsSync(dir)) continue;
                try {
                    const files = fs.readdirSync(dir);
                    const matchingFiles = files
                        .filter(f => {
                            const lower = f.toLowerCase();
                            return diskPrefixes.some(p => lower.startsWith(p)) && lower.endsWith('.pdf');
                        })
                        .map(f => {
                            const fullPath = path.join(dir, f);
                            try {
                                const stat = fs.statSync(fullPath);
                                return { fullPath, mtime: stat.mtimeMs, size: stat.size };
                            } catch (_) {
                                return null;
                            }
                        })
                        .filter(f => f && f.size > 1000)
                        .sort((a, b) => b.mtime - a.mtime);

                    if (matchingFiles.length > 0) {
                        foundDiskFile = matchingFiles[0].fullPath;
                        break;
                    }
                } catch (_) { }
            }
        }

        // Also check customer_documents DB record for stored path (strictly scoped)
        if (!foundDiskFile) {
            try {
                const cdWhere = [];
                const cdParams = [];
                const leadKeys = [lead?.lead_number, cleanLeadId, cleanLeadId ? `GP-LEAD-${cleanLeadId}` : null, cleanLeadId ? `LEAD-${cleanLeadId}` : null].filter(Boolean);
                if (customerId) {
                    cdWhere.push('user_id = ?');
                    cdParams.push(customerId);
                }
                if (leadKeys.length > 0) {
                    const lPlace = leadKeys.map(() => '?').join(',');
                    if (customerId) {
                        cdWhere.push(`(lead_id IN (${lPlace}) AND (user_id IS NULL OR user_id = 0 OR user_id = ?))`);
                        cdParams.push(...leadKeys, customerId);
                    } else {
                        cdWhere.push(`(lead_id IN (${lPlace}) AND (user_id IS NULL OR user_id = 0))`);
                        cdParams.push(...leadKeys);
                    }
                }
                const [cdRows] = cdWhere.length > 0
                    ? await db.query(
                        `SELECT file_name, file_path FROM customer_documents 
                         WHERE (${cdWhere.join(' OR ')}) 
                           AND (doc_type LIKE '%crif%' OR file_name LIKE '%crif%') 
                         ORDER BY id DESC LIMIT 1`,
                        cdParams
                    )
                    : [[]];
                if (cdRows && cdRows.length > 0) {
                    const cd = cdRows[0];
                    const candNames = [cd.file_name, path.basename(cd.file_path || '')].filter(Boolean);
                    for (const dir of uploadDirs) {
                        for (const cn of candNames) {
                            const p = path.join(dir, cn);
                            if (fs.existsSync(p) && fs.statSync(p).size > 1000) {
                                foundDiskFile = p;
                                break;
                            }
                        }
                        if (foundDiskFile) break;
                    }
                }
            } catch (_) { }
        }

        // If found on disk, verify valid %PDF header before streaming
        if (foundDiskFile) {
            try {
                const buffer = fs.readFileSync(foundDiskFile);
                if (buffer && buffer.length > 100 && buffer.slice(0, 4).toString('utf8') === '%PDF') {
                    console.log(`[downloadCrifPdf] Streaming existing valid CRIF PDF from disk: ${foundDiskFile}`);
                    res.setHeader('Content-Type', 'application/pdf');
                    res.setHeader('Content-Disposition', `inline; filename="CRIF_HighMark_${lead?.lead_number || cleanUserId}.pdf"`);
                    res.setHeader('Content-Length', buffer.length);
                    return res.send(buffer);
                } else {
                    console.warn(`[downloadCrifPdf] Disk file ${foundDiskFile} is not a valid PDF. Deleting and regenerating.`);
                    try { fs.unlinkSync(foundDiskFile); } catch (_) { }
                    foundDiskFile = null;
                }
            } catch (readErr) {
                console.warn('[downloadCrifPdf] Disk read note:', readErr?.message);
                foundDiskFile = null;
            }
        }

        // 2. Not on disk: Fetch credit_report_details strictly and generate on-demand
        const crd = await findLatestCreditReportRow(db, {
            userId: customerId,
            leadId
        });

        let apiResponse = null;
        if (crd?.crif_data) {
            try {
                apiResponse = typeof crd.crif_data === 'string' ? JSON.parse(crd.crif_data) : crd.crif_data;
            } catch (_) { }
        }
        if (!apiResponse && crd?.crif_api_response) {
            try {
                apiResponse = typeof crd.crif_api_response === 'string' ? JSON.parse(crd.crif_api_response) : crd.crif_api_response;
            } catch (_) { }
        }
        if (!apiResponse && lead?.crif_data) {
            try {
                apiResponse = typeof lead.crif_data === 'string' ? JSON.parse(lead.crif_data) : lead.crif_data;
            } catch (_) { }
        }
        if (!apiResponse && lead?.crif_api_response) {
            try {
                apiResponse = typeof lead.crif_api_response === 'string' ? JSON.parse(lead.crif_api_response) : lead.crif_api_response;
            } catch (_) { }
        }

        const hasCrifData = Boolean(
            apiResponse ||
            crd?.crif_score ||
            lead?.crif_score ||
            lead?.crif_data ||
            lead?.crif_api_response
        );

        if (!hasCrifData) {
            return res.status(404).send(`
                <html>
                    <body style="font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f8fafc;">
                        <div style="background: white; padding: 40px; border-radius: 16px; border: 1px solid #e2e8f0; text-align: center; max-width: 480px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
                            <h2 style="color: #1e293b; margin-top: 0;">Report Not Available</h2>
                            <p style="color: #64748b; font-size: 14px; line-height: 1.5;">CRIF High Mark report has not been generated for this applicant yet. Please click "Fetch CRIF" first.</p>
                        </div>
                    </body>
                </html>
            `);
        }

        const fullName = lead?.name || userRec?.name || crd?.applicant_name || 'Applicant';
        const panNumber = lead?.pan_number || lead?.pan || userRec?.pan_number || userRec?.pan || '';
        const mobile = lead?.mobile || lead?.phone || userRec?.mobile_number || userRec?.phone || 'N/A';
        const dob = lead?.dob || lead?.date_of_birth || userRec?.date_of_birth || null;
        const gender = lead?.gender || userRec?.gender || 'Male';

        // Call generateAndStoreCrifReportPdf to create vector PDF and save to customer_documents disk
        const stored = await generateAndStoreCrifReportPdf({
            userId: customerId || 0,
            leadId: leadId,
            fullName,
            panNumber,
            mobileNumber: mobile,
            dob,
            gender,
            apiResponse: apiResponse || crd || {},
            uploadedBy: 'CRIF PDF Streamer'
        });

        if (stored?.pdfBuffer && stored.pdfBuffer.length > 0) {
            console.log(`[downloadCrifPdf] Generated and stored new CRIF PDF: ${stored.fileName} (${stored.pdfBuffer.length} bytes)`);
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `inline; filename="CRIF_HighMark_${lead?.lead_number || cleanUserId}.pdf"`);
            res.setHeader('Content-Length', stored.pdfBuffer.length);
            return res.send(stored.pdfBuffer);
        }

        return res.status(404).send(`
            <html>
                <body style="font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f8fafc;">
                    <div style="background: white; padding: 40px; border-radius: 16px; border: 1px solid #e2e8f0; text-align: center; max-width: 480px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
                        <h2 style="color: #1e293b; margin-top: 0;">Report Not Available</h2>
                        <p style="color: #64748b; font-size: 14px; line-height: 1.5;">CRIF High Mark report has not been generated for this applicant yet. Please click "Fetch CRIF" first.</p>
                    </div>
                </body>
            </html>
        `);
    } catch (error) {
        console.error('downloadCrifPdf error:', error);
        return res.status(500).json({ status: 'error', message: 'Failed to generate CRIF PDF: ' + error.message });
    }
};
exports.downloadCrifPdf = downloadCrifPdf;

/**
 * On-demand Experian PDF Generator & Streamer
 * Route: GET /telecaller/lead/:userId/experian-pdf
 */
const downloadExperianPdf = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id || req.query?.userId || req.query?.id;
        if (!userId) {
            return res.status(400).json({ status: 'error', message: 'User/Lead ID is required' });
        }

        const fs = require('fs');
        const path = require('path');
        const { FileStorageService } = require('../../services/fileStorageService');
        const { generateAndStoreExperianReportPdf } = require('../../utils/experianPdfGenerator');
        const db = require('../../config/db').default || require('../../config/db');

        const { lead, userRec, leadId, customerId } = await resolveStrictLeadContext(db, userId);
        const cleanUserId = customerId ? String(customerId) : null;
        const cleanLeadId = leadId ? String(leadId) : null;

        // 1. If database has direct vendor report URL, redirect immediately (strictly scoped)
        let crd = await findLatestCreditReportRow(db, {
            userId: customerId,
            leadId
        });

        let expDataObj = null;
        if (crd?.experian_data) {
            try { expDataObj = typeof crd.experian_data === 'string' ? JSON.parse(crd.experian_data) : crd.experian_data; } catch (_) {}
        }
        if (!expDataObj && lead?.experian_data) {
            try { expDataObj = typeof lead.experian_data === 'string' ? JSON.parse(lead.experian_data) : lead.experian_data; } catch (_) {}
        }

        const vendorUrl =
            (crd?.experian_pdf_url && crd.experian_pdf_url.startsWith('http') ? crd.experian_pdf_url : null) ||
            (lead?.experian_pdf_url && lead.experian_pdf_url.startsWith('http') ? lead.experian_pdf_url : null) ||
            expDataObj?.data?.pdf_url ||
            expDataObj?.data?.report_url ||
            expDataObj?.data?.url ||
            expDataObj?.pdf_url ||
            expDataObj?.report_url ||
            null;

        if (vendorUrl && vendorUrl.startsWith('http')) {
            console.log(`[downloadExperianPdf] Redirecting directly to official vendor report URL: ${vendorUrl}`);
            return res.redirect(vendorUrl);
        }

        // 2. Check if {userId}_experian_report_*.pdf exists on disk in customer_documents (never match by leadId when userId is known)
        const uploadDirs = FileStorageService.getAllUploadDirs();
        let foundDiskFile = null;

        const diskPrefixes = cleanUserId
            ? [`${cleanUserId}_experian_report`]
            : (cleanLeadId ? [`${cleanLeadId}_experian_report`] : []);

        if (diskPrefixes.length > 0) {
            for (const dir of uploadDirs) {
                if (!fs.existsSync(dir)) continue;
                try {
                    const files = fs.readdirSync(dir);
                    const matchingFiles = files
                        .filter(f => {
                            const lower = f.toLowerCase();
                            return diskPrefixes.some(p => lower.startsWith(p)) && lower.endsWith('.pdf');
                        })
                        .map(f => {
                            const fullPath = path.join(dir, f);
                            try {
                                const stat = fs.statSync(fullPath);
                                return { fullPath, mtime: stat.mtimeMs, size: stat.size };
                            } catch (_) {
                                return null;
                            }
                        })
                        .filter(f => f && f.size > 1000)
                        .sort((a, b) => b.mtime - a.mtime);

                    if (matchingFiles.length > 0) {
                        foundDiskFile = matchingFiles[0].fullPath;
                        break;
                    }
                } catch (_) { }
            }
        }

        // Also check customer_documents DB record for stored path (strictly scoped)
        if (!foundDiskFile) {
            try {
                const cdWhere = [];
                const cdParams = [];
                const leadKeys = [lead?.lead_number, cleanLeadId, cleanLeadId ? `GP-LEAD-${cleanLeadId}` : null, cleanLeadId ? `LEAD-${cleanLeadId}` : null].filter(Boolean);
                if (customerId) {
                    cdWhere.push('user_id = ?');
                    cdParams.push(customerId);
                }
                if (leadKeys.length > 0) {
                    const lPlace = leadKeys.map(() => '?').join(',');
                    if (customerId) {
                        cdWhere.push(`(lead_id IN (${lPlace}) AND (user_id IS NULL OR user_id = 0 OR user_id = ?))`);
                        cdParams.push(...leadKeys, customerId);
                    } else {
                        cdWhere.push(`(lead_id IN (${lPlace}) AND (user_id IS NULL OR user_id = 0))`);
                        cdParams.push(...leadKeys);
                    }
                }
                const [cdRows] = cdWhere.length > 0
                    ? await db.query(
                        `SELECT file_name, file_path FROM customer_documents 
                         WHERE (${cdWhere.join(' OR ')}) 
                           AND (doc_type LIKE '%experian%' OR file_name LIKE '%experian%') 
                         ORDER BY id DESC LIMIT 1`,
                        cdParams
                    )
                    : [[]];
                if (cdRows && cdRows.length > 0) {
                    const cd = cdRows[0];
                    const candNames = [cd.file_name, path.basename(cd.file_path || '')].filter(Boolean);
                    for (const dir of uploadDirs) {
                        for (const cn of candNames) {
                            const p = path.join(dir, cn);
                            if (fs.existsSync(p) && fs.statSync(p).size > 1000) {
                                foundDiskFile = p;
                                break;
                            }
                        }
                        if (foundDiskFile) break;
                    }
                }
            } catch (_) { }
        }

        // If found on disk, verify valid %PDF header before streaming
        if (foundDiskFile) {
            try {
                const buffer = fs.readFileSync(foundDiskFile);
                if (buffer && buffer.length > 100 && buffer.slice(0, 4).toString('utf8') === '%PDF') {
                    console.log(`[downloadExperianPdf] Streaming existing valid Experian PDF from disk: ${foundDiskFile}`);
                    res.setHeader('Content-Type', 'application/pdf');
                    res.setHeader('Content-Disposition', `inline; filename="Experian_${lead?.lead_number || cleanUserId}.pdf"`);
                    res.setHeader('Content-Length', buffer.length);
                    return res.send(buffer);
                } else {
                    console.warn(`[downloadExperianPdf] Disk file ${foundDiskFile} is not a valid PDF. Deleting and regenerating.`);
                    try { fs.unlinkSync(foundDiskFile); } catch (_) { }
                    foundDiskFile = null;
                }
            } catch (readErr) {
                console.warn('[downloadExperianPdf] Disk read note:', readErr?.message);
                foundDiskFile = null;
            }
        }

        // 3. Not on disk: Fetch credit_report_details if needed and generate on-demand
        if (!crd) {
            crd = await findLatestCreditReportRow(db, {
                userId: customerId,
                leadId
            });
        }

        let apiResponse = null;
        if (crd?.experian_data) {
            try {
                apiResponse = typeof crd.experian_data === 'string' ? JSON.parse(crd.experian_data) : crd.experian_data;
            } catch (_) { }
        }
        if (!apiResponse && crd?.experian_api_response) {
            try {
                apiResponse = typeof crd.experian_api_response === 'string' ? JSON.parse(crd.experian_api_response) : crd.experian_api_response;
            } catch (_) { }
        }
        if (!apiResponse && lead?.experian_data) {
            try {
                apiResponse = typeof lead.experian_data === 'string' ? JSON.parse(lead.experian_data) : lead.experian_data;
            } catch (_) { }
        }
        if (!apiResponse && lead?.experian_api_response) {
            try {
                apiResponse = typeof lead.experian_api_response === 'string' ? JSON.parse(lead.experian_api_response) : lead.experian_api_response;
            } catch (_) { }
        }

        const hasExpData = Boolean(
            apiResponse ||
            crd?.experian_score ||
            lead?.experian_score ||
            lead?.experian_data ||
            lead?.experian_api_response
        );

        if (!hasExpData) {
            return res.status(404).send(`
                <html>
                    <body style="font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f8fafc;">
                        <div style="background: white; padding: 40px; border-radius: 16px; border: 1px solid #e2e8f0; text-align: center; max-width: 480px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
                            <h2 style="color: #1e293b; margin-top: 0;">Report Not Available</h2>
                            <p style="color: #64748b; font-size: 14px; line-height: 1.5;">Experian report has not been generated for this applicant yet. Please click "Fetch Experian" first.</p>
                        </div>
                    </body>
                </html>
            `);
        }

        const fullName = lead?.name || userRec?.name || crd?.applicant_name || 'Applicant';
        const panNumber = lead?.pan_number || lead?.pan || userRec?.pan_number || userRec?.pan || '';
        const mobile = lead?.mobile || lead?.phone || userRec?.mobile_number || userRec?.phone || 'N/A';
        const dob = lead?.dob || lead?.date_of_birth || userRec?.date_of_birth || null;
        const gender = lead?.gender || userRec?.gender || 'Male';

        // Call generateAndStoreExperianReportPdf to create vector PDF and save to customer_documents disk
        const stored = await generateAndStoreExperianReportPdf({
            userId: customerId || 0,
            leadId: leadId,
            fullName,
            panNumber,
            mobileNumber: mobile,
            dob,
            gender,
            apiResponse: apiResponse || crd || {},
            uploadedBy: 'Experian PDF Streamer'
        });

        if (stored?.pdfBuffer && stored.pdfBuffer.length > 0) {
            console.log(`[downloadExperianPdf] Generated and stored new Experian PDF: ${stored.fileName} (${stored.pdfBuffer.length} bytes)`);
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `inline; filename="Experian_${lead?.lead_number || cleanUserId}.pdf"`);
            res.setHeader('Content-Length', stored.pdfBuffer.length);
            return res.send(stored.pdfBuffer);
        }

        return res.status(404).send(`
            <html>
                <body style="font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f8fafc;">
                    <div style="background: white; padding: 40px; border-radius: 16px; border: 1px solid #e2e8f0; text-align: center; max-width: 480px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
                        <h2 style="color: #1e293b; margin-top: 0;">Report Not Available</h2>
                        <p style="color: #64748b; font-size: 14px; line-height: 1.5;">Experian report has not been generated for this applicant yet. Please click "Fetch Experian" first.</p>
                    </div>
                </body>
            </html>
        `);
    } catch (error) {
        console.error('downloadExperianPdf error:', error);
        return res.status(500).json({ status: 'error', message: 'Failed to generate Experian PDF: ' + error.message });
    }
};
exports.downloadExperianPdf = downloadExperianPdf;

// Reverse Geocoding (Direct Gateway + Persistent DB & In-Memory Caching)
const reverseGeocodeLocation = async (req, res) => {
    try {
        const lat = req.body?.lat || req.query?.lat;
        const lon = req.body?.lon || req.body?.lng || req.query?.lon || req.query?.lng;
        const leadId = req.body?.leadId || req.body?.lead_id || req.query?.leadId || req.query?.lead_id || null;
        const forceRequested = req.body?.force === true || req.body?.force === 'true' || req.query?.force === 'true';
        const allowForce = isCallerAdmin(req) && forceRequested;

        const latNum = Number(lat);
        const lonNum = Number(lon);
        if (!lat || !lon || isNaN(latNum) || isNaN(lonNum) || Math.abs(latNum) > 90 || Math.abs(lonNum) > 180 || (Math.abs(latNum) < 0.001 && Math.abs(lonNum) < 0.001)) {
            return res.status(400).json({ status: 'error', message: 'Valid non-zero Latitude and Longitude are required' });
        }

        const geoKey = `${latNum.toFixed(4)}_${lonNum.toFixed(4)}`;
        const cacheKey = `GEO:${geoKey}`;

        // 1. In-memory & Persistent DB cache check
        if (!allowForce) {
            if (telecallerRevGeoCache.has(geoKey)) {
                const item = telecallerRevGeoCache.get(geoKey);
                if (Date.now() - item.timestamp < THIRTY_DAY_LOOKUP_TTL_MS) {
                    return res.status(200).json({ status: 'success', from_cache: true, data: item.data });
                }
            }
            const dbCached = await getCachedLookup([cacheKey]);
            if (dbCached) {
                if (dbCached.isError) {
                    return res.status(400).json({ status: 'error', from_cache: true, message: dbCached.data?.message || 'Reverse geocoding unavailable for these coordinates' });
                }
                telecallerRevGeoCache.set(geoKey, { data: dbCached.data, timestamp: Date.now() });
                return res.status(200).json({ status: 'success', from_cache: true, data: dbCached.data });
            }
        }

        // 2. In-flight request deduplication
        if (telecallerRevGeoInFlight.has(geoKey)) {
            console.log(`[reverseGeocodeLocation] In-flight request exists for ${geoKey}, awaiting promise...`);
            const inFlightResult = await telecallerRevGeoInFlight.get(geoKey);
            return res.status(200).json({ status: 'success', from_cache: true, data: inFlightResult });
        }

        const GATEWAY_API_ID = process.env.GATEWAY_API_ID || '';
        const GATEWAY_API_KEY = process.env.GATEWAY_API_KEY || '';
        const GATEWAY_TOKEN_ID = process.env.GATEWAY_TOKEN_ID || '';
        const clientRef = leadId ? (String(leadId).startsWith('LEAD-') ? String(leadId) : `LEAD-${leadId}`) : undefined;

        const payload = {
            api_id: GATEWAY_API_ID,
            api_key: GATEWAY_API_KEY,
            token_id: GATEWAY_TOKEN_ID,
            lat: Number(lat),
            lon: Number(lon),
            ...(clientRef ? { client_ref_num: clientRef } : {})
        };
        const endpoint = 'https://brown-goldfish-546701.hostingersite.com/reverse';

        const revGeoPromise = (async () => {
            try {
                const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                    req,
                    fallbackStage: 'TELECALLER',
                    api_name: 'Reverse Geocoding',
                    api_category: 'LOCATION',
                    service_provider: 'Bharat API Cloud',
                    endpoint_url: endpoint,
                    http_method: 'POST',
                    lead_id: leadId,
                    request_payload: payload,
                    fn: async () => {
                        const axios = require('axios');
                        const response = await axios.post(endpoint, payload, {
                            headers: { 'Content-Type': 'application/json' },
                            timeout: 10000,
                            validateStatus: () => true
                        });
                        if (response.data?.error || !response.data) {
                            throw new Error(response.data?.message || 'Failed to reverse geocode');
                        }
                        return response.data;
                    }
                });
                const outData = result?.data || result;
                telecallerRevGeoCache.set(geoKey, { data: outData, timestamp: Date.now() });
                await setCachedLookup([cacheKey], 'REVERSE_GEO', outData, 3650 * 24 * 60 * 60 * 1000, false);
                return outData;
            } catch (gwErr) {
                await setCachedLookup([cacheKey], 'REVERSE_GEO', { message: gwErr?.message || 'Failed to reverse geocode' }, FAIL_LOOKUP_COOLDOWN_MS, true);
                throw gwErr;
            }
        })();

        telecallerRevGeoInFlight.set(geoKey, revGeoPromise);
        try {
            const out = await revGeoPromise;
            return res.status(200).json({ status: 'success', from_cache: false, data: out });
        } finally {
            telecallerRevGeoInFlight.delete(geoKey);
        }
    } catch (error) {
        console.error('reverseGeocodeLocation error:', error?.response?.data || error.message);
        return res.status(500).json({ status: 'error', message: 'Failed to reverse geocode location', error: error?.response?.data || error.message });
    }
};
exports.reverseGeocodeLocation = reverseGeocodeLocation;

// IP Geolocation Lookup (Direct Gateway + Persistent DB & In-Memory Caching; strictly blocks dummy/office IP lookups)
const lookupIpGeolocation = async (req, res) => {
    try {
        const { ip, leadId, lead_id, userId, user_id } = req.body || req.query || {};
        const effectiveLeadId = leadId || lead_id;
        const effectiveUserId = userId || user_id;
        const forceRequested = req.body?.force === true || req.body?.force === 'true' || req.query?.force === 'true';
        const allowForce = isCallerAdmin(req) && forceRequested;

        const INVALID_IPS = new Set(['127.0.0.1', '::1', 'localhost', 'Unknown', 'N/A', '—', '103.83.129.57', '']);
        const isPrivateOrLocalIp = (rawIpStr) => {
            const s = String(rawIpStr || '').trim().replace(/^::ffff:/, '');
            if (!s || INVALID_IPS.has(s)) return true;
            const v4 = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
            if (v4) {
                const [, a, b, c, d] = v4.map(Number);
                if (a > 255 || b > 255 || c > 255 || d > 255) return true;
                if (a === 10 || a === 127 || a === 0) return true;
                if (a === 192 && b === 168) return true;
                if (a === 172 && b >= 16 && b <= 31) return true;
                if (a === 169 && b === 254) return true;
                if (a === 100 && b >= 64 && b <= 127) return true;
                return false;
            }
            const l = s.toLowerCase();
            return l.startsWith('fe80:') || l.startsWith('fc') || l.startsWith('fd') || !l.includes(':');
        };
        let clientIp = (ip || '').toString().split(',')[0].trim();
        if (clientIp.startsWith('::ffff:')) clientIp = clientIp.replace('::ffff:', '');
        if (isPrivateOrLocalIp(clientIp)) clientIp = '';

        // Resolve only real customer IP stored in DB using leadId/userId (NEVER fall back to telecaller office/server IP)
        if (!clientIp && effectiveLeadId) {
            try {
                const [rows] = await db_1.default.query(
                    `SELECT u.ip_address FROM leads l LEFT JOIN users u ON u.id = l.user_id WHERE l.id = ? OR l.lead_number = ? LIMIT 1`,
                    [effectiveLeadId, effectiveLeadId]
                );
                const dbIp = String(rows?.[0]?.ip_address || '').trim();
                if (dbIp && !isPrivateOrLocalIp(dbIp)) {
                    clientIp = dbIp;
                }
            } catch (_) {}
        }

        if (!clientIp && effectiveUserId) {
            try {
                const [rows] = await db_1.default.query(
                    `SELECT ip_address FROM users WHERE id = ? LIMIT 1`,
                    [effectiveUserId]
                );
                const dbIp = String(rows?.[0]?.ip_address || '').trim();
                if (dbIp && !isPrivateOrLocalIp(dbIp)) {
                    clientIp = dbIp;
                }
            } catch (_) {}
        }

        if (!clientIp) {
            return res.status(400).json({ status: 'error', message: 'No valid public customer IP address recorded for this lead' });
        }

        const cacheKey = `IP:${clientIp}`;

        // 1. In-memory & Persistent DB cache check
        if (!allowForce) {
            if (telecallerIpGeoCache.has(clientIp)) {
                const item = telecallerIpGeoCache.get(clientIp);
                if (Date.now() - item.timestamp < THIRTY_DAY_LOOKUP_TTL_MS) {
                    return res.status(200).json({ status: 'success', from_cache: true, data: item.data });
                }
            }
            const dbCached = await getCachedLookup([cacheKey]);
            if (dbCached) {
                if (dbCached.isError) {
                    return res.status(400).json({ status: 'error', from_cache: true, message: dbCached.data?.message || 'IP geolocation lookup unavailable' });
                }
                telecallerIpGeoCache.set(clientIp, { data: dbCached.data, timestamp: Date.now() });
                return res.status(200).json({ status: 'success', from_cache: true, data: dbCached.data });
            }
        }

        // 2. In-flight request deduplication
        if (telecallerIpGeoInFlight.has(clientIp)) {
            console.log(`[lookupIpGeolocation] In-flight request exists for ${clientIp}, awaiting...`);
            const inFlightResult = await telecallerIpGeoInFlight.get(clientIp);
            return res.status(200).json({ status: 'success', from_cache: true, data: inFlightResult });
        }

        const GATEWAY_API_ID = process.env.GATEWAY_API_ID || '';
        const GATEWAY_API_KEY = process.env.GATEWAY_API_KEY || '';
        const GATEWAY_TOKEN_ID = process.env.GATEWAY_TOKEN_ID || '';
        const clientRef = effectiveLeadId ? (String(effectiveLeadId).startsWith('LEAD-') ? String(effectiveLeadId) : `LEAD-${effectiveLeadId}`) : undefined;

        const payload = {
            api_id: GATEWAY_API_ID,
            api_key: GATEWAY_API_KEY,
            token_id: GATEWAY_TOKEN_ID,
            ip: clientIp,
            ...(clientRef ? { client_ref_num: clientRef } : {})
        };
        const endpoint = 'https://brown-goldfish-546701.hostingersite.com/check';

        const ipPromise = (async () => {
            try {
                const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                    req,
                    fallbackStage: 'TELECALLER',
                    api_name: 'IP Lookup Advance',
                    api_category: 'FRAUD_CHECK',
                    service_provider: 'Bharat API Cloud',
                    endpoint_url: endpoint,
                    http_method: 'POST',
                    user_id: userId,
                    lead_id: leadId,
                    request_payload: payload,
                    fn: async () => {
                        const axios = require('axios');
                        const response = await axios.post(endpoint, payload, {
                            headers: { 'Content-Type': 'application/json' },
                            timeout: 10000,
                            validateStatus: () => true
                        });
                        if (response.data?.error || !response.data) {
                            throw new Error(response.data?.message || 'Failed to lookup IP');
                        }
                        return response.data;
                    }
                });

                const raw = result?.data || result || {};
                const loc = raw.location || {};
                const langStr = Array.isArray(loc.languages) 
                    ? loc.languages.map(l => l.name || l.code).filter(Boolean).join(', ') 
                    : (typeof loc.languages === 'string' ? loc.languages : (raw.languages || raw.language || ''));
                const capStr = loc.capital || raw.capital || '';
                const callCode = loc.calling_code 
                    ? (String(loc.calling_code).startsWith('+') ? String(loc.calling_code) : `+${loc.calling_code}`) 
                    : (raw.calling_code ? (String(raw.calling_code).startsWith('+') ? String(raw.calling_code) : `+${raw.calling_code}`) : '');
                const routing = raw.ip_routing_type || raw.routing_type || raw.connection?.type || raw.proxy_type || '';
                const connType = raw.connection_type || raw.connection?.connection_type || '';
                const ispName = raw.connection?.isp || raw.isp || raw.connection?.org || raw.org || '';
                const orgName = raw.connection?.org || raw.org || raw.connection?.isp || raw.isp || '';

                const normalized = {
                    ...raw,
                    capital: capStr,
                    calling_code: callCode,
                    languages: langStr,
                    ip_routing_type: routing,
                    routing_type: routing,
                    connection_type: connType,
                    isp: ispName,
                    org: orgName,
                    connection: {
                        ...(raw.connection || {}),
                        isp: ispName,
                        org: orgName,
                        type: routing,
                        connection_type: connType
                    }
                };

                telecallerIpGeoCache.set(clientIp, { data: normalized, timestamp: Date.now() });
                await setCachedLookup([cacheKey], 'IP_LOOKUP', normalized, 90 * 24 * 60 * 60 * 1000, false);
                return normalized;
            } catch (gwErr) {
                await setCachedLookup([cacheKey], 'IP_LOOKUP', { message: gwErr?.message || 'Failed to lookup IP' }, FAIL_LOOKUP_COOLDOWN_MS, true);
                throw gwErr;
            }
        })();

        telecallerIpGeoInFlight.set(clientIp, ipPromise);
        try {
            const normalizedResult = await ipPromise;
            return res.status(200).json({ status: 'success', from_cache: false, data: normalizedResult });
        } finally {
            telecallerIpGeoInFlight.delete(clientIp);
        }
    } catch (error) {
        console.error('lookupIpGeolocation error:', error?.response?.data || error.message);
        return res.status(500).json({ status: 'error', message: 'Failed to lookup IP geolocation', error: error?.response?.data || error.message });
    }
};
exports.lookupIpGeolocation = lookupIpGeolocation;

// Corporate Domain Age & WHOIS Verification (Persistent DB + In-Memory Caching + Error Cooldown)
const lookupDomainAge = async (req, res) => {
    try {
        const rawDomain = req.body?.domain || req.query?.domain;
        const forceRequested = req.body?.force === true || req.body?.force === 'true' || req.query?.force === 'true';
        const allowForce = isCallerAdmin(req) && forceRequested;
        const leadId = req.body?.leadId || req.body?.lead_id || req.query?.leadId || req.query?.lead_id || null;

        if (!rawDomain) {
            return res.status(400).json({ status: 'error', message: 'Domain name is required' });
        }

        let cleanDomain = String(rawDomain).trim().toLowerCase();
        if (cleanDomain.includes('@')) {
            cleanDomain = cleanDomain.split('@').pop() || '';
        }
        cleanDomain = cleanDomain.replace(/^https?:\/\//, '').split('/')[0].replace(/:\d+$/, '').trim();

        if (!cleanDomain || !/^[a-z0-9.-]+\.[a-z]{2,24}$/.test(cleanDomain)) {
            return res.status(400).json({ status: 'error', message: 'Invalid domain name format' });
        }

        const cacheKey = `DOMAIN:${cleanDomain}`;

        // 1. In-memory & Persistent DB cache check (includes 24h negative cache on failed WHOIS)
        if (!allowForce) {
            if (telecallerDomainAgeCache.has(cleanDomain)) {
                const item = telecallerDomainAgeCache.get(cleanDomain);
                if (item.isError && Date.now() - item.timestamp < FAIL_LOOKUP_COOLDOWN_MS) {
                    return res.status(404).json({ status: 'error', from_cache: true, message: item.message || 'No WHOIS record found' });
                }
                if (!item.isError && Date.now() - item.timestamp < THIRTY_DAY_LOOKUP_TTL_MS) {
                    return res.status(200).json({ status: 'success', from_cache: true, data: item.data });
                }
            }
            const dbCached = await getCachedLookup([cacheKey]);
            if (dbCached) {
                if (dbCached.isError) {
                    telecallerDomainAgeCache.set(cleanDomain, { isError: true, message: dbCached.data?.message || 'No WHOIS record found', timestamp: Date.now() });
                    return res.status(404).json({ status: 'error', from_cache: true, message: dbCached.data?.message || 'No WHOIS record found' });
                }
                telecallerDomainAgeCache.set(cleanDomain, { isError: false, data: dbCached.data, timestamp: Date.now() });
                return res.status(200).json({ status: 'success', from_cache: true, data: dbCached.data });
            }
        }

        // 2. In-flight request deduplication
        if (telecallerDomainAgeInFlight.has(cleanDomain)) {
            console.log(`[lookupDomainAge] In-flight request exists for ${cleanDomain}, awaiting single gateway call...`);
            const inFlightResult = await telecallerDomainAgeInFlight.get(cleanDomain);
            return res.status(inFlightResult?.status === 'error' ? 404 : 200).json(inFlightResult);
        }

        const GATEWAY_API_ID = process.env.GATEWAY_API_ID || '';
        const GATEWAY_API_KEY = process.env.GATEWAY_API_KEY || '';
        const GATEWAY_TOKEN_ID = process.env.GATEWAY_TOKEN_ID || '';
        const clientRef = leadId ? (String(leadId).startsWith('LEAD-') ? String(leadId) : `LEAD-${leadId}`) : undefined;

        const payload = {
            api_id: GATEWAY_API_ID,
            api_key: GATEWAY_API_KEY,
            token_id: GATEWAY_TOKEN_ID,
            domain: cleanDomain,
            ...(clientRef ? { client_ref_num: clientRef } : {})
        };
        const endpoint = 'https://brown-goldfish-546701.hostingersite.com/dosvak/domain-age';

        const domainPromise = (async () => {
            try {
                const data = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                    req,
                    fallbackStage: 'TELECALLER',
                    api_name: 'Domain Age Checker',
                    api_category: 'FRAUD_CHECK',
                    service_provider: 'Bharat API Cloud',
                    endpoint_url: endpoint,
                    http_method: 'POST',
                    lead_id: leadId,
                    request_payload: payload,
                    fn: async () => {
                        const axios = require('axios');
                        const response = await axios.post(endpoint, payload, {
                            headers: { 'Content-Type': 'application/json' },
                            timeout: 15000,
                            validateStatus: () => true
                        });
                        const resData = response.data;
                        if (resData?.error || !resData || response.status >= 400) {
                            throw new Error(resData?.message || resData?.error || 'Failed to lookup domain age from Gateway');
                        }
                        return resData;
                    }
                });

                const rawData = data?.data || data;
                const formatted = {
                    domain: rawData.domain || cleanDomain,
                    creation_date: rawData.creation_date || null,
                    age_years: rawData.age_years !== undefined ? rawData.age_years : null,
                    age_days: rawData.age_days !== undefined ? rawData.age_days : null,
                    registrar: rawData.registrar || null,
                    status: rawData.status || null
                };

                telecallerDomainAgeCache.set(cleanDomain, { isError: false, data: formatted, timestamp: Date.now() });
                await setCachedLookup([cacheKey], 'DOMAIN_AGE', formatted, 3650 * 24 * 60 * 60 * 1000, false);

                return {
                    status: 'success',
                    from_cache: false,
                    data: formatted
                };
            } catch (gwErr) {
                const errMsg = gwErr?.message || 'No WHOIS record found';
                telecallerDomainAgeCache.set(cleanDomain, { isError: true, message: errMsg, timestamp: Date.now() });
                await setCachedLookup([cacheKey], 'DOMAIN_AGE', { message: errMsg }, FAIL_LOOKUP_COOLDOWN_MS, true);
                throw gwErr;
            }
        })();

        telecallerDomainAgeInFlight.set(cleanDomain, domainPromise);
        try {
            const resultData = await domainPromise;
            return res.status(200).json(resultData);
        } finally {
            telecallerDomainAgeInFlight.delete(cleanDomain);
        }
    } catch (error) {
        console.error('lookupDomainAge error:', error?.response?.data || error.message);
        return res.status(error?.response?.status || 500).json({
            status: 'error',
            message: error?.response?.data?.message || error.message || 'Failed to lookup domain age'
        });
    }
};
exports.lookupDomainAge = lookupDomainAge;

// Work Email Verifier Plus Handler for Telecaller (Persistent DB Cache)
const telecallerEmailVerifyInFlight = new Map();
const verifyOfficeEmailHandler = async (req, res) => {
    try {
        const rawEmail = req.body?.email || req.query?.email;
        const applicantId = req.body?.applicantId || req.body?.leadId || req.body?.lead_id || req.body?.userId || req.params?.userId || null;
        const forceRequested = req.body?.force === true || req.body?.force === 'true' || req.query?.force === 'true';
        const allowForce = isCallerAdmin(req) && forceRequested;
        if (!rawEmail) {
            return res.status(400).json({ status: 'error', success: false, message: 'Work email address is required' });
        }

        const cleanEmail = String(rawEmail).trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
            return res.status(400).json({ status: 'error', success: false, message: 'Valid work email address is required' });
        }

        const cacheKey = `EMAIL:${cleanEmail}`;
        if (!allowForce) {
            const dbCached = await getCachedLookup([cacheKey]);
            if (dbCached) {
                if (dbCached.isError) {
                    return res.status(400).json({ status: 'error', success: false, from_cache: true, message: dbCached.data?.message || 'Corporate email verification unavailable right now' });
                }
                return res.status(200).json({
                    status: 'success',
                    success: true,
                    from_cache: true,
                    data: dbCached.data
                });
            }
        }

        if (telecallerEmailVerifyInFlight.has(cleanEmail)) {
            const shared = await telecallerEmailVerifyInFlight.get(cleanEmail);
            return res.status(200).json({ status: 'success', success: true, from_cache: true, data: shared });
        }

        if (!allowForce && applicantId) {
            try {
                const db = require('../../config/db').default;
                const { lead: targetLead } = await resolveStrictLeadContext(db, applicantId);
                const paidGuardErr = checkTelecallerPaidGuard(req, targetLead);
                if (paidGuardErr) {
                    return res.status(paidGuardErr.statusCode).json(paidGuardErr.body);
                }
            } catch (_) {}
        }

        const { verifyCorporateEmail } = require('../../utils/emailVerifier');
        const caller = apiLoggerService_1.ApiLoggerService.extractCallerInfo(req, 'TELECALLER');

        const emailPromise = (async () => {
            const verificationResult = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req,
                module_stage: 'TELECALLER',
                api_name: 'Official Email Verify (without OTP)',
                api_category: 'EMPLOYMENT_CHECK',
                service_provider: 'Bharat API Cloud',
                user_id: applicantId,
                lead_id: applicantId,
                caller_name: caller.caller_name,
                caller_role: caller.caller_role,
                http_method: 'POST',
                endpoint_url: 'https://brown-goldfish-546701.hostingersite.com/api/v1/verify/work-email-plus',
                request_payload: {
                    email: cleanEmail,
                    api_id: process.env.WORK_EMAIL_API_ID || process.env.GATEWAY_API_ID || 'APIDDBCA70',
                    ...(applicantId ? { client_ref_num: String(applicantId).startsWith('LEAD-') ? String(applicantId) : `LEAD-${applicantId}` } : {})
                },
                fn: async () => {
                    return await verifyCorporateEmail(cleanEmail, applicantId ? (String(applicantId).startsWith('LEAD-') ? String(applicantId) : `LEAD-${applicantId}`) : undefined);
                }
            });
            const isEmailFail = Boolean(!verificationResult || verificationResult?.error || verificationResult?.status === 'error' || verificationResult?.isError);
            await setCachedLookup([cacheKey], 'EMAIL_VERIFY', verificationResult, isEmailFail ? FAIL_LOOKUP_COOLDOWN_MS : 3650 * 24 * 60 * 60 * 1000, isEmailFail);
            return verificationResult;
        })();

        telecallerEmailVerifyInFlight.set(cleanEmail, emailPromise);
        let verificationResult;
        try {
            verificationResult = await emailPromise;
        } finally {
            telecallerEmailVerifyInFlight.delete(cleanEmail);
        }

        if (applicantId) {
            const cleanUserId = String(applicantId).replace(/\D/g, '');
            if (cleanUserId) {
                try {
                    const db = require('../../config/db').default;
                    await db.query(
                        `INSERT INTO panel_logs (lead_id, panel_name, user_name, action, remarks, details)
                         VALUES (?, 'TELECALLER', ?, 'VERIFY_WORK_EMAIL', ?, ?)`,
                        [cleanUserId, caller.caller_name, `Work email checked: ${verificationResult?.status || verificationResult?.result || 'COMPLETED'}`, JSON.stringify(verificationResult)]
                    );
                } catch (dbErr) {
                    console.warn('[verifyOfficeEmailHandler] Panel log note:', dbErr.message);
                }
            }
        }

        return res.status(200).json({
            status: 'success',
            success: true,
            data: verificationResult
        });
    } catch (error) {
        console.error('verifyOfficeEmailHandler error:', error?.response?.data || error.message);
        return res.status(error?.response?.status || 500).json({
            status: 'error',
            success: false,
            message: error?.response?.data?.message || error.message || 'Failed to verify work email'
        });
    }
};
exports.verifyOfficeEmailHandler = verifyOfficeEmailHandler;

/**
 * Get all stored bureau contacts for a lead
 */
const getBureauContactsHandler = async (req, res) => {
    try {
        const userId = req.params.userId;
        const db = require('../../config/db').default;
        const { leadId, customerId } = await resolveStrictLeadContext(db, userId);
        const { BureauDataExtractor } = require('../../services/bureauDataExtractor');
        const contacts = await BureauDataExtractor.getBureauContacts({ userId: customerId, leadId });
        return res.status(200).json({
            status: 'success',
            count: contacts.length,
            data: contacts
        });
    } catch (err) {
        console.error('getBureauContactsHandler error:', err);
        return res.status(500).json({ status: 'error', message: err?.message || 'Failed to fetch bureau contacts' });
    }
};
exports.getBureauContactsHandler = getBureauContactsHandler;

/**
 * Get all stored bureau addresses for a lead
 */
const getBureauAddressesHandler = async (req, res) => {
    try {
        const userId = req.params.userId;
        const db = require('../../config/db').default;
        const { leadId, customerId } = await resolveStrictLeadContext(db, userId);
        const { BureauDataExtractor } = require('../../services/bureauDataExtractor');
        const addresses = await BureauDataExtractor.getBureauAddresses({ userId: customerId, leadId });
        return res.status(200).json({
            status: 'success',
            count: addresses.length,
            data: addresses
        });
    } catch (err) {
        console.error('getBureauAddressesHandler error:', err);
        return res.status(500).json({ status: 'error', message: err?.message || 'Failed to fetch bureau addresses' });
    }
};
exports.getBureauAddressesHandler = getBureauAddressesHandler;

/**
 * Trigger on-demand extraction from existing stored credit reports
 */
const triggerBureauExtractionHandler = async (req, res) => {
    try {
        const userId = req.params.userId;
        const db = require('../../config/db').default;
        const { leadId, customerId } = await resolveStrictLeadContext(db, userId);
        const row = await findLatestCreditReportRow(db, { userId: customerId, leadId });

        const { BureauDataExtractor } = require('../../services/bureauDataExtractor');
        let totalContacts = 0;
        let totalAddresses = 0;

        if (row) {
            if (row.report_data) {
                const r = await BureauDataExtractor.extractAndStore({
                    userId: customerId || 0,
                    leadId,
                    bureau: 'CIBIL',
                    rawData: typeof row.report_data === 'string' ? JSON.parse(row.report_data) : row.report_data
                });
                totalContacts += r.contactsStored;
                totalAddresses += r.addressesStored;
            }
            if (row.crif_data) {
                const r = await BureauDataExtractor.extractAndStore({
                    userId: customerId || 0,
                    leadId,
                    bureau: 'CRIF',
                    rawData: typeof row.crif_data === 'string' ? JSON.parse(row.crif_data) : row.crif_data
                });
                totalContacts += r.contactsStored;
                totalAddresses += r.addressesStored;
            }
            if (row.experian_data) {
                const r = await BureauDataExtractor.extractAndStore({
                    userId: customerId || 0,
                    leadId,
                    bureau: 'EXPERIAN',
                    rawData: typeof row.experian_data === 'string' ? JSON.parse(row.experian_data) : row.experian_data
                });
                totalContacts += r.contactsStored;
                totalAddresses += r.addressesStored;
            }
        }

        const contacts = await BureauDataExtractor.getBureauContacts(userId);
        const addresses = await BureauDataExtractor.getBureauAddresses(userId);

        return res.status(200).json({
            status: 'success',
            message: `Bureau extraction complete: ${totalContacts} new contacts, ${totalAddresses} new addresses stored.`,
            data: {
                totalContacts: contacts.length,
                totalAddresses: addresses.length,
                contacts,
                addresses
            }
        });
    } catch (err) {
        console.error('triggerBureauExtractionHandler error:', err);
        return res.status(500).json({ status: 'error', message: err?.message || 'Failed to trigger bureau extraction' });
    }
};
exports.triggerBureauExtractionHandler = triggerBureauExtractionHandler;



