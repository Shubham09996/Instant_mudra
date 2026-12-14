"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TelecallerSubModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const emailService_1 = require("../../utils/emailService");

const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const fileStorageService_1 = require("../../services/fileStorageService");
const shareLinkUrl_1 = require("../../utils/shareLinkUrl");

// In-memory customer document share links & telecaller case metadata
const activeShareLinks = new Map();
const telecallerMetadata = new Map();

// Helper to get persistent JSON path for share links
function getShareLinksJsonPath() {
    try {
        const uploadDir = fileStorageService_1.FileStorageService.getUploadBaseDir();
        return path_1.default.join(uploadDir, 'share_links.json');
    } catch (_) {
        return path_1.default.join(process.cwd(), 'customer_documents', 'share_links.json');
    }
}

// Helper to save all links to disk
function saveShareLinksToDisk() {
    try {
        const filePath = getShareLinksJsonPath();
        const dir = path_1.default.dirname(filePath);
        if (!fs_1.default.existsSync(dir)) fs_1.default.mkdirSync(dir, { recursive: true });
        const list = Array.from(activeShareLinks.values());
        fs_1.default.writeFileSync(filePath, JSON.stringify(list, null, 2), 'utf-8');
    } catch (e) {
        console.warn('[saveShareLinksToDisk] Warning:', e?.message || e);
    }
}

// Helper to load all links from disk on startup
function loadShareLinksFromDisk() {
    try {
        const filePath = getShareLinksJsonPath();
        if (fs_1.default.existsSync(filePath)) {
            const raw = fs_1.default.readFileSync(filePath, 'utf-8');
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                for (const item of parsed) {
                    if (item && item.id) {
                        if (item.link) {
                            item.link = (0, shareLinkUrl_1.normalizeCustomerUploadLink)(item.link);
                        }
                        activeShareLinks.set(String(item.id), item);
                    }
                }
            }
        }
    } catch (e) {
        console.warn('[loadShareLinksFromDisk] Warning:', e?.message || e);
    }
}

// Initialize disk cache immediately
loadShareLinksFromDisk();

// Ensure DB table exists
let isTableInitialized = false;
async function ensureShareLinksTable() {
    if (isTableInitialized) return;
    try {
        await db_1.default.query(`
            CREATE TABLE IF NOT EXISTS customer_share_links (
                id VARCHAR(100) PRIMARY KEY,
                user_id VARCHAR(100) NOT NULL,
                doc_types TEXT,
                status VARCHAR(50) DEFAULT 'PENDING',
                link VARCHAR(255),
                enabled TINYINT(1) DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);
        isTableInitialized = true;
    } catch (e) {
        // Table creation non-blocking
        console.warn('[ensureShareLinksTable] Note:', e?.message || e);
    }
}

class TelecallerSubModel {
    // --- SHARE LINKS ---
    static async getShareLinkByIdAndUser(linkId, userId) {
        return this.getShareLink(linkId);
    }

    static async getShareLinks(userId) {
        const cleanUserId = String(userId || '').replace(/^(GP-LEAD-|USR-|USER-|LEAD-)/i, '').trim();
        const links = [];
        const seenIds = new Set();

        // 1. In-memory
        for (const [_, l] of activeShareLinks.entries()) {
            const linkUid = String(l.user_id || l.userId || '').replace(/^(GP-LEAD-|USR-|USER-|LEAD-)/i, '').trim();
            if (linkUid === cleanUserId || String(l.user_id) === String(userId)) {
                if (!seenIds.has(l.id)) {
                    seenIds.add(l.id);
                    if (l.link) {
                        l.link = (0, shareLinkUrl_1.normalizeCustomerUploadLink)(l.link);
                    }
                    links.push(l);
                }
            }
        }

        // 2. Database
        try {
            await ensureShareLinksTable();
            const [rows] = await db_1.default.query(
                'SELECT * FROM customer_share_links WHERE user_id = ? OR user_id = ? ORDER BY created_at DESC',
                [userId, cleanUserId]
            );
            if (Array.isArray(rows)) {
                for (const r of rows) {
                    if (!seenIds.has(r.id)) {
                        seenIds.add(r.id);
                        let docTypes = [];
                        try {
                            docTypes = typeof r.doc_types === 'string' ? JSON.parse(r.doc_types) : (r.doc_types || []);
                        } catch (_) {
                            docTypes = r.doc_types ? [r.doc_types] : [];
                        }
                        const cleanLink = r.link ? (0, shareLinkUrl_1.normalizeCustomerUploadLink)(r.link) : '';
                        const linkObj = {
                            id: r.id,
                            user_id: r.user_id,
                            doc_types: docTypes,
                            status: r.status || 'PENDING',
                            created_on: r.created_at || new Date(),
                            link: cleanLink || r.link,
                            enabled: r.enabled !== 0 && r.enabled !== false ? 1 : 0
                        };
                        activeShareLinks.set(r.id, linkObj);
                        links.push(linkObj);
                    }
                }
            }
        } catch (e) {
            console.warn('[TelecallerSubModel.getShareLinks] DB query note:', e?.message || e);
        }

        return links;
    }

    static async addShareLink(data) {
        const linkId = String(data.id || `share-${Date.now()}`);
        let rawDocs = data.docTypesJson || data.doc_types || data.docTypes || [];
        if (typeof rawDocs === 'string') {
            try {
                rawDocs = JSON.parse(rawDocs);
            } catch (_) {
                rawDocs = [rawDocs];
            }
        }
        const docTypesArray = Array.isArray(rawDocs) ? rawDocs : [rawDocs];
        const cleanLink = data.link ? (0, shareLinkUrl_1.normalizeCustomerUploadLink)(data.link) : '';

        const linkObj = {
            id: linkId,
            user_id: data.userId,
            doc_types: docTypesArray,
            status: data.status || 'PENDING',
            created_on: data.created_on || new Date(),
            link: cleanLink || data.link,
            enabled: data.enabledFlag ?? (data.enabled !== false && data.enabled !== 0 ? 1 : 0)
        };

        // Save to in-memory map
        activeShareLinks.set(linkId, linkObj);

        // Save to JSON disk cache
        saveShareLinksToDisk();

        // Save to DB table
        try {
            await ensureShareLinksTable();
            await db_1.default.query(
                `INSERT INTO customer_share_links (id, user_id, doc_types, status, link, enabled)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE 
                    doc_types = VALUES(doc_types),
                    status = VALUES(status),
                    link = VALUES(link),
                    enabled = VALUES(enabled),
                    updated_at = CURRENT_TIMESTAMP`,
                [
                    linkId,
                    String(data.userId),
                    JSON.stringify(docTypesArray),
                    linkObj.status,
                    linkObj.link,
                    linkObj.enabled
                ]
            );
        } catch (e) {
            console.warn('[TelecallerSubModel.addShareLink] DB save note:', e?.message || e);
        }

        return linkObj;
    }

    static async getShareLink(linkId) {
        const cleanLinkId = String(linkId || '').trim();
        if (activeShareLinks.has(cleanLinkId)) {
            const cached = activeShareLinks.get(cleanLinkId);
            if (cached && cached.link) {
                cached.link = (0, shareLinkUrl_1.normalizeCustomerUploadLink)(cached.link);
            }
            return cached;
        }
        try {
            await ensureShareLinksTable();
            const [rows] = await db_1.default.query(
                'SELECT * FROM customer_share_links WHERE id = ? LIMIT 1',
                [cleanLinkId]
            );
            if (Array.isArray(rows) && rows.length > 0) {
                const r = rows[0];
                let docTypes = [];
                try {
                    docTypes = typeof r.doc_types === 'string' ? JSON.parse(r.doc_types) : (r.doc_types || []);
                } catch (_) {
                    docTypes = r.doc_types ? [r.doc_types] : [];
                }
                const cleanLink = r.link ? (0, shareLinkUrl_1.normalizeCustomerUploadLink)(r.link) : '';
                const linkObj = {
                    id: r.id,
                    user_id: r.user_id,
                    doc_types: docTypes,
                    status: r.status || 'PENDING',
                    created_on: r.created_at || new Date(),
                    link: cleanLink || r.link,
                    enabled: r.enabled !== 0 && r.enabled !== false ? 1 : 0
                };
                activeShareLinks.set(r.id, linkObj);
                return linkObj;
            }
        } catch (e) {
            console.warn('[TelecallerSubModel.getShareLink] DB query note:', e?.message || e);
        }
        return null;
    }

    static async updateShareLinkStatus(linkId, status, enabledFlag) {
        const cleanLinkId = String(linkId).trim();
        let link = activeShareLinks.get(cleanLinkId);
        if (!link) {
            link = await this.getShareLink(cleanLinkId);
        }
        if (link) {
            if (status !== undefined) link.status = status;
            if (enabledFlag !== undefined) link.enabled = enabledFlag !== false && enabledFlag !== 0 ? 1 : 0;
            activeShareLinks.set(cleanLinkId, link);
            saveShareLinksToDisk();
        }

        // DB update
        try {
            await ensureShareLinksTable();
            const updates = [];
            const params = [];
            if (status !== undefined) {
                updates.push('status = ?');
                params.push(status);
            }
            if (enabledFlag !== undefined) {
                updates.push('enabled = ?');
                params.push(enabledFlag !== false && enabledFlag !== 0 ? 1 : 0);
            }
            if (updates.length > 0) {
                params.push(cleanLinkId);
                await db_1.default.query(
                    `UPDATE customer_share_links SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
                    params
                );
            }
        } catch (e) {
            console.warn('[TelecallerSubModel.updateShareLinkStatus] DB update note:', e?.message || e);
        }
    }

    // --- FOLLOW UPS (mapped to telecaller_follow_ups & telecaller_panel_logs) ---
    static async getFollowUps(userIdOrAppId) {
        try {
            const [fuRows] = await db_1.default.query(
                `SELECT id, user_id as lead_id, telecaller_id, followed_by,
                        status, scheduled_on, initiated_on, mode, note, next_action, created_at
                 FROM telecaller_follow_ups
                 WHERE user_id = ?
                 ORDER BY scheduled_on DESC, id DESC`,
                [userIdOrAppId]
            );
            if (Array.isArray(fuRows) && fuRows.length > 0) return fuRows;
        } catch (_) {}

        const [rows] = await db_1.default.query(
            `SELECT id, lead_id, panel_user_id as telecaller_id, user_name as followed_by,
                    call_disposition as status, created_at as scheduled_on, remarks as note
             FROM telecaller_panel_logs
             WHERE lead_id = ?
             ORDER BY created_at DESC`,
            [userIdOrAppId]
        );
        return rows;
    }

    static async addFollowUp(userIdOrAppId, data) {
        let staffName = 'Telecaller';
        const agentId = data.assignedTo || data.telecallerId || null;
        if (agentId) {
            try {
                const [pu] = await db_1.default.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [agentId]);
                if (pu.length > 0) staffName = pu[0].name;
            } catch (_) {}
        }

        // Format scheduled_on DATETIME
        let scheduledDt = null;
        const sOn = data.scheduled_on || data.scheduledOn;
        const sTime = data.scheduled_time || data.scheduledTime || '10:00';
        if (sOn) {
            const timePart = sTime.includes(':') ? (sTime.split(':').length === 2 ? `${sTime}:00` : sTime) : `${sTime}:00:00`;
            scheduledDt = `${sOn} ${timePart}`;
        }

        let fuInsertId = null;
        try {
            const [fuRes] = await db_1.default.query(
                `INSERT INTO telecaller_follow_ups (
                    user_id, telecaller_id, followed_by, scheduled_on,
                    initiated_on, mode, status, note, next_action
                ) VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`,
                [
                    userIdOrAppId,
                    agentId,
                    staffName,
                    scheduledDt || new Date(),
                    data.initiated_on || new Date(),
                    data.mode || 'Call',
                    data.note || data.remarks || 'Follow-up scheduled',
                    data.next_action || data.nextAction || ''
                ]
            );
            fuInsertId = fuRes.insertId;
        } catch (fuErr) {
            console.warn('[TelecallerSubModel] telecaller_follow_ups insert note:', fuErr?.message);
        }

        const [result] = await db_1.default.query(
            `INSERT INTO telecaller_panel_logs (
                lead_id, panel_user_id, user_name, action,
                call_disposition, remarks
            ) VALUES (?, ?, ?, 'FOLLOW_UP', ?, ?)`,
            [
                userIdOrAppId,
                agentId,
                staffName,
                data.mode || 'CALL',
                data.note || data.remarks || 'Follow-up scheduled'
            ]
        );

        // Also record in unified panel_logs
        try {
            await db_1.default.query(
                `INSERT INTO panel_logs (
                    lead_id, panel_user_id, panel_name, user_name, action, remarks, details
                ) VALUES (?, ?, 'TELECALLER', ?, 'FOLLOW_UP', ?, ?)`,
                [
                    userIdOrAppId,
                    agentId,
                    staffName,
                    data.note || data.remarks || `Follow-up scheduled (${data.mode || 'CALL'})`,
                    JSON.stringify({ mode: data.mode || 'CALL', scheduledOn: sOn, scheduledTime: sTime, panel: 'TELECALLER' })
                ]
            );
        } catch (_) {}

        return fuInsertId || result.insertId;
    }

    // --- APPLICATION NOTES (panel_notes table) ---
    static async getNotes(appId, panelName = 'TELECALLER') {
        let query = `
            SELECT pn.*, pn.user_name as author_name 
            FROM panel_notes pn
            WHERE pn.lead_id = ?
        `;
        const params = [appId];
        if (panelName) {
            query += ` AND (pn.panel_name = ? OR pn.panel_name IS NULL)`;
            params.push(String(panelName).toUpperCase());
        }
        query += ` ORDER BY pn.created_at DESC`;
        const [rows] = await db_1.default.query(query, params);
        return rows.filter(r => {
            const noteText = String(r.note || '').trim();
            if (noteText.startsWith('RM ') && noteText.includes('updated lead fields:')) return false;
            if (noteText.startsWith('Bank Account Details:')) return false;
            if (noteText.startsWith('Assigned to staff') || noteText.startsWith('Assigned lead')) return false;
            if (noteText.includes('by Credit Manager from CAM')) return false;
            if (noteText.startsWith('Automated verification')) return false;
            return true;
        });
    }

    static async addNote(appId, userId, note, department = 'TELECALLER') {
        let staffName = 'Staff';
        if (userId) {
            try {
                const [pu] = await db_1.default.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [userId]);
                if (pu.length > 0) staffName = pu[0].name;
            } catch (_) {}
        }

        const validPanels = ['ADMIN', 'TELECALLER', 'FCU', 'CREDIT', 'COLLECTION', 'OPERATIONS'];
        const pName = validPanels.includes(String(department).toUpperCase()) ? String(department).toUpperCase() : 'TELECALLER';

        const [result] = await db_1.default.query(
            `INSERT INTO panel_notes (lead_id, panel_user_id, panel_name, user_name, note)
             VALUES (?, ?, ?, ?, ?)`,
            [appId, userId || null, pName, staffName, note || '']
        );
        return result.insertId;
    }

    // --- TELLECALLER CASE DETAILS (from leads table) ---
    static async getTelecallerDetails(userIdOrAppId) {
        const meta = telecallerMetadata.get(String(userIdOrAppId)) || {};
        try {
            const [rows] = await db_1.default.query(
                `SELECT l.id, l.status as lead_status,
                        l.notes as remarks, pu.name as assigned_agent_name, l.assigned_to
                 FROM leads l
                 LEFT JOIN panel_users pu ON l.assigned_to = pu.id
                 WHERE l.id = ?
                 LIMIT 1`,
                [userIdOrAppId]
            );

            if (rows.length > 0) {
                const row = rows[0];
                const rawStatus = String(row.lead_status || '').toUpperCase().trim();
                let defaultFileStage = "NEW";
                if (rawStatus.includes('IN_PROGRESS') || rawStatus.includes('IN PROGRESS')) defaultFileStage = "IN PROGRESS";
                else if (rawStatus.includes('COMPLETED')) defaultFileStage = "COMPLETED";
                else if (rawStatus.includes('PENDING') || rawStatus.includes('HOLD')) defaultFileStage = "ON HOLD";
                else if (rawStatus.includes('CREDIT') || rawStatus.includes('REVIEW')) defaultFileStage = "SUBMITTED TO REVIEW";
                else if (rawStatus.includes('REJECT')) defaultFileStage = "REJECTED";
                else if (rawStatus.includes('NEW')) defaultFileStage = "NEW";

                return {
                    id: row.id,
                    file_stage: meta.file_stage || defaultFileStage,
                    customer_status: meta.customer_status || row.lead_status || "NEW_LEAD",
                    last_contact: meta.last_contact || "Not contacted yet",
                    salary_on_time: meta.salary_on_time || "YES",
                    delay_in_other_loans: meta.delay_in_other_loans || "NO",
                    salary_submit_status: meta.salary_submit_status || "",
                    remarks: row.remarks || meta.remarks || "",
                    assigned_agent_name: row.assigned_agent_name,
                    assigned_to: row.assigned_to
                };
            }
        } catch (err) {
            console.error('[getTelecallerDetails] query error:', err);
        }

        return {
            id: userIdOrAppId,
            file_stage: meta.file_stage || "NEW",
            customer_status: meta.customer_status || "NEW_LEAD",
            last_contact: meta.last_contact || "Not contacted yet",
            salary_on_time: meta.salary_on_time || "YES",
            delay_in_other_loans: meta.delay_in_other_loans || "NO",
            salary_submit_status: meta.salary_submit_status || "",
            remarks: meta.remarks || ""
        };
    }

    static async updateDetails(userIdOrAppId, data) {
        const key = String(userIdOrAppId);
        const existing = telecallerMetadata.get(key) || {};
        telecallerMetadata.set(key, { ...existing, ...data });

        try {
            if (data.notes || data.remarks || data.note) {
                await db_1.default.query(
                    'UPDATE leads SET notes = COALESCE(?, notes), updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                    [data.notes || data.remarks || data.note, userIdOrAppId]
                );
            }

            if (data.file_stage || data.status) {
                const stageStr = String(data.file_stage || data.status).toUpperCase().trim();
                const validEnums = [
                    'NEW_LEAD', 'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'TELECALLER_COMPLETED', 'SENT_TO_FCU',
                    'FCU_APPROVED', 'FCU_FIELD_VERIFICATION', 'FCU_FIELD_WAIVE', 'SENT_TO_CREDIT_BY_FCU',
                    'SENT_TO_CREDIT', 'SENT_TO_FCU_BY_CREDIT', 'PROCEED_TO_CAM', 'CAM_SAVED',
                    'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED',
                    'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'ENACH_PENDING', 'ENACH_ACTIVE',
                    'SENT_TO_ACCOUNTS', 'DISBURSED', 'REJECTED', 'CLOSED'
                ];
                let validStatus = 'NEW_LEAD';
                if (validEnums.includes(stageStr)) {
                    validStatus = stageStr;
                } else if (stageStr.includes('IN PROGRESS') || stageStr.includes('IN_PROGRESS')) {
                    validStatus = 'TELECALLER_IN_PROGRESS';
                } else if (stageStr === 'COMPLETED' || stageStr === 'TELECALLER_COMPLETED' || (stageStr.includes('COMPLETED') && !stageStr.includes('CREDIT') && !stageStr.includes('REVIEW') && !stageStr.includes('FCU') && !stageStr.includes('FI'))) {
                    validStatus = 'TELECALLER_COMPLETED';
                } else if (stageStr.includes('CREDIT') || stageStr.includes('REVIEW') || stageStr.includes('SUBMITTED TO REVIEW') || stageStr.includes('SUBMITTED_TO_REVIEW') || stageStr.includes('FCU') || stageStr.includes('SENT_TO_FCU')) {
                    validStatus = 'SENT_TO_CREDIT';
                } else if (stageStr.includes('SANCTION')) {
                    validStatus = 'PROCEED_TO_CAM';
                } else if (stageStr.includes('HOLD') || stageStr.includes('PENDING')) {
                    validStatus = 'TELECALLER_PENDING';
                } else if (stageStr.includes('REJECT')) {
                    validStatus = 'REJECTED';
                } else if (stageStr.includes('NEW')) {
                    validStatus = 'NEW_LEAD';
                }

                await db_1.default.query(
                    'UPDATE leads SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                    [validStatus, userIdOrAppId]
                );

                // Auto-assign credit officer strictly within the same branch if status is SENT_TO_CREDIT / SENT_TO_CREDIT_BY_FCU
                if (validStatus === 'SENT_TO_CREDIT' || validStatus === 'SENT_TO_CREDIT_BY_FCU') {
                    try {
                        const { TelecallerLeadModel } = require('./TelecallerLeadModel');
                        if (TelecallerLeadModel && typeof TelecallerLeadModel.assignCreditOfficerByBranch === 'function') {
                            await TelecallerLeadModel.assignCreditOfficerByBranch(userIdOrAppId, null);
                        }
                    } catch (assignErr) {
                        console.warn('[TelecallerSubModel] Error in assignCreditOfficerByBranch:', assignErr.message);
                    }
                }

                // Send rejection email if status is changed to REJECTED
                if (validStatus === 'REJECTED') {
                    try {
                        const [leadRows] = await db_1.default.query(
                            'SELECT l.*, u.email as user_email, u.name as user_name, u.first_name, u.last_name FROM leads l LEFT JOIN users u ON l.user_id = u.id WHERE l.id = ? LIMIT 1',
                            [userIdOrAppId]
                        );
                        if (leadRows && leadRows.length > 0) {
                            const l = leadRows[0];
                            const userEmail = l.email || l.user_email;
                            if (userEmail) {
                                const customerName = l.name || l.user_name || l.first_name || 'Applicant';
                                const appId = l.lead_number || `FL-${String(userIdOrAppId).padStart(6, '0')}`;
                                const reqAmount = l.loan_amount || 50000;
                                const appDate = l.created_at ? new Date(l.created_at).toLocaleDateString('en-IN') : null;

                                (0, emailService_1.sendApplicationRejectionEmail)(userEmail, appId, customerName, reqAmount, appDate, null).then(sent => {
                                    console.log(`[TelecallerSubModel Rejection Email] 📧 Dispatched to ${userEmail} for lead #${userIdOrAppId} (Result: ${sent})`);
                                }).catch(err => {
                                    console.warn('[TelecallerSubModel Rejection Email Error]:', err.message);
                                });
                            }
                        }
                    } catch (_) {}
                }
            }
        } catch (err) {
            console.error('[TelecallerSubModel.updateDetails] DB update error:', err);
        }
    }

    // --- SALARY CREDITS ---
    static async getSalaryCredits(userIdOrAppId) {
        try {
            const [rows] = await db_1.default.query(
                `SELECT id, credit_date as date, amount, user_id, lead_id, created_at 
                 FROM salary_credits 
                 WHERE lead_id = ? OR user_id = ? 
                 ORDER BY id ASC`,
                [userIdOrAppId, userIdOrAppId]
            );
            return rows;
        } catch (err) {
            console.error('[TelecallerSubModel.getSalaryCredits] error:', err);
            return [];
        }
    }

    static async addSalaryCredit(leadId, userId, date, amount) {
        try {
            const [res] = await db_1.default.query(
                `INSERT INTO salary_credits (lead_id, user_id, credit_date, amount, created_at, updated_at) 
                 VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
                [leadId, userId || null, date, amount]
            );
            return res.insertId;
        } catch (err) {
            console.error('[TelecallerSubModel.addSalaryCredit] error:', err);
            throw err;
        }
    }

    static async updateSalaryCredit(creditId, date, amount) {
        try {
            await db_1.default.query(
                `UPDATE salary_credits SET credit_date = ?, amount = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
                [date, amount, creditId]
            );
            return true;
        } catch (err) {
            console.error('[TelecallerSubModel.updateSalaryCredit] error:', err);
            throw err;
        }
    }

    static async deleteSalaryCredit(creditId) {
        try {
            await db_1.default.query(
                `DELETE FROM salary_credits WHERE id = ?`,
                [creditId]
            );
            return true;
        } catch (err) {
            console.error('[TelecallerSubModel.deleteSalaryCredit] error:', err);
            throw err;
        }
    }
}

exports.TelecallerSubModel = TelecallerSubModel;

