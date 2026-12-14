"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncAllLeads = exports.syncLeadData = void 0;
const db_1 = __importDefault(require("../../config/db"));
const crypto_1 = __importDefault(require("crypto"));
const { autoAssignLeadToSanction, autoAssignUnassignedSanctionLeads } = require("../../services/leadAssignmentService");
/**
 * Map external API statuses to internal DB status values.
 * Preserves finalized and workflow statuses (sent_to_accounts, approved, disbursed, rejected, cam_saved, etc.)
 */
const normalizeApiStatus = (rawStatus) => {
    const s = String(rawStatus || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (['sent_to_accounts', 'sent_to_account'].includes(s))
        return 'sent_to_accounts';
    if (s === 'approved')
        return 'approved';
    if (s === 'disbursed')
        return 'disbursed';
    if (s === 'closed')
        return 'closed';
    if (['rejected', 'loan_reject', 'forwarded_reject'].includes(s))
        return 'rejected';
    if (s.startsWith('rejected_by_') || s.startsWith('rejected by'))
        return s;
    if ([
        'cam_saved',
        'sanction_sent',
        'sanction_accepted',
        'agreement_sent',
        'agreement_signed',
        'video_kyc_sent',
        'video_kyc_approved',
        'enach_initiated',
        'enach_active'
    ].includes(s)) {
        return s;
    }
    if (['pending', 'in_review', 'submitted', 'under_review', 'sent_to_credit'].includes(s)) {
        return 'sent_to_credit';
    }
    return s || 'sent_to_credit';
};
const getCandidateAdmins = async () => {
    try {
        const [pu] = await db_1.default.query("SELECT id, name, email FROM panel_users WHERE status = 'active' ORDER BY id ASC");
        if (Array.isArray(pu) && pu.length > 0) return pu;
    } catch {}
    try {
        const [cm] = await db_1.default.query("SELECT id, name, email FROM credit_managers WHERE status = 'active' ORDER BY id ASC");
        if (Array.isArray(cm) && cm.length > 0) return cm;
    } catch {}
    return [];
};

const syncLeadData = async (req, res) => {
    try {
        const { leadId, name = '', mobile = '', email, city = '', state = '', loanAmount = 0, purpose = 'Personal Loan', employmentType = 'salaried', monthlyIncome = 0, cibilScore = null, status = 'pending' } = req.body;
        // 1. Find active credit manager / panel staff
        const candidateAdmins = await getCandidateAdmins();
        let chosenAdminId = null;
        let chosenAdminName = 'Unassigned';
        if (candidateAdmins.length > 0) {
            const candidateIds = candidateAdmins.map((a) => a.id);
            let counts = [];
            try {
                const [c] = await db_1.default.query(`
                    SELECT pu.id, pu.name, COUNT(l.id) as total_leads
                    FROM panel_users pu
                    LEFT JOIN leads l ON l.assigned_to = pu.id
                    WHERE pu.id IN (?)
                    GROUP BY pu.id, pu.name
                    ORDER BY total_leads ASC, pu.id ASC
                `, [candidateIds]);
                counts = c;
            } catch {
                try {
                    const [c] = await db_1.default.query(`
                        SELECT cm.id, cm.name, COUNT(u.id) as total_leads
                        FROM credit_managers cm
                        LEFT JOIN users u ON u.credit_manager_id = cm.id
                        WHERE cm.id IN (?)
                        GROUP BY cm.id, cm.name
                        ORDER BY total_leads ASC, cm.id ASC
                    `, [candidateIds]);
                    counts = c;
                } catch {}
            }
            if (counts && counts.length > 0) {
                chosenAdminId = counts[0].id;
                chosenAdminName = counts[0].name;
            }
            else {
                chosenAdminId = candidateAdmins[0].id;
                chosenAdminName = candidateAdmins[0].name;
            }
        }
        // 2. Create or find User record
        const targetLeadNumber = leadId || `GP-SYNC-${Date.now().toString().slice(-6)}`;
        const targetMobile = mobile || `98${Math.floor(10000000 + Math.random() * 90000000)}`;
        const [existingUsers] = await db_1.default.query('SELECT id FROM users WHERE mobile_number = ? LIMIT 1', [targetMobile]);
        let userId;
        if (existingUsers.length > 0) {
            userId = existingUsers[0].id;
            await db_1.default.query('UPDATE users SET name = COALESCE(?, name), email = COALESCE(?, email), city = COALESCE(?, city), state = COALESCE(?, state), updated_at = NOW() WHERE id = ?', [name, email, city, state, userId]);
        }
        else {
            const [insertUser] = await db_1.default.query('INSERT INTO users (name, mobile_number, email, city, state, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, "active", NOW(), NOW())', [name, targetMobile, email, city, state]);
            userId = insertUser.insertId;
        }

        // 3. Upsert Lead directly into native leads table
        const normalizedStatus = normalizeApiStatus(status);
        const [existingLeads] = await db_1.default.query('SELECT id FROM leads WHERE lead_number = ? OR user_id = ? ORDER BY id DESC LIMIT 1', [targetLeadNumber, userId]);
        let applicationId;
        if (existingLeads.length > 0) {
            applicationId = existingLeads[0].id;
            await db_1.default.query('UPDATE leads SET requested_amount = ?, loan_purpose = ?, status = ? WHERE id = ?', [loanAmount, purpose, normalizedStatus, applicationId]);
        }
        else {
            const [insertLead] = await db_1.default.query('INSERT INTO leads (lead_number, user_id, name, mobile, email, requested_amount, loan_purpose, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())', [targetLeadNumber, userId, name, targetMobile, email, loanAmount, purpose, normalizedStatus]);
            applicationId = insertLead.insertId;
        }

        // 5. Upsert Credit Manager Lead Workflow & Leads Table for mutual sync
        if (userId) {
            await db_1.default.query(`
                INSERT INTO credit_manager_lead_workflows 
                (user_id, application_id, credit_manager_id, workflow_status, case_status) 
                VALUES (?, ?, ?, ?, ?) 
                ON DUPLICATE KEY UPDATE 
                application_id = COALESCE(VALUES(application_id), application_id),
                credit_manager_id = COALESCE(VALUES(credit_manager_id), credit_manager_id),
                workflow_status = VALUES(workflow_status),
                case_status = VALUES(case_status),
                updated_at = NOW()
            `, [userId, applicationId, chosenAdminId, normalizedStatus, normalizedStatus.toUpperCase()]);

            try {
                await db_1.default.query(`
                    INSERT INTO leads 
                    (user_id, lead_id, lead_number, name, mobile, email, status, loan_amount)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE
                    name = VALUES(name),
                    mobile = VALUES(mobile),
                    email = VALUES(email),
                    status = VALUES(status),
                    loan_amount = VALUES(loan_amount),
                    updated_at = NOW()
                `, [userId, targetLeadNumber, targetLeadNumber, name, targetMobile, email || `${targetLeadNumber.toLowerCase()}@example.com`, normalizedStatus, loanAmount]);
            } catch (lErr) {}
        }

        // 6. Update Employment Details in users table
        await db_1.default.query(`
            UPDATE users 
            SET employment_type = COALESCE(?, employment_type),
                monthly_income = COALESCE(?, monthly_income),
                updated_at = NOW()
            WHERE id = ?
        `, [employmentType, monthlyIncome, userId]);
        // 6. Upsert Credit Report
        if (cibilScore) {
            const [existingCr] = await db_1.default.query(`SELECT id FROM credit_report_details WHERE user_id = ? ORDER BY id DESC LIMIT 1`, [userId]);
            if (Array.isArray(existingCr) && existingCr.length > 0) {
                await db_1.default.query(`UPDATE credit_report_details SET score = ?, cibil_score = ?, bureau = 'CIBIL', updated_at = NOW() WHERE id = ?`, [cibilScore, cibilScore, existingCr[0].id]);
            } else {
                await db_1.default.query(`INSERT INTO credit_report_details (user_id, score, cibil_score, bureau, created_at, updated_at) VALUES (?, ?, ?, 'CIBIL', NOW(), NOW())`, [userId, cibilScore, cibilScore]);
            }
        }
        // 7. Insert Audit Log
        try {
            await db_1.default.query('INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, new_status, remarks, created_at) VALUES (?, ?, ?, "LEAD_SYNCED", ?, ?, NOW())', [applicationId || 1, chosenAdminId || null, chosenAdminName || 'System', status, `Lead synced into Credit Management. Assigned to Credit Manager: ${chosenAdminName} (ID: ${chosenAdminId || 'None'})`]);
        }
        catch {
            // Ignore if error
        }
        try {
            if (applicationId) {
                await autoAssignLeadToSanction(applicationId);
            }
        } catch {}
        res.status(200).json({
            status: 'success',
            message: 'Lead data synced and assigned successfully',
            data: {
                userId,
                leadId: targetLeadNumber,
                name,
                assignedToAdminId: chosenAdminId,
                assignedToAdminName: chosenAdminName,
                activeAdminsCount: candidateAdmins.length
            }
        });
    }
    catch (error) {
        console.error('Error syncing lead data:', error);
        res.status(500).json({ status: 'error', message: 'Failed to sync lead data', error: error?.message });
    }
};
exports.syncLeadData = syncLeadData;
/** Shared lead-sync logic reused by both single and bulk endpoints */
const syncOneLead = async (leadPayload, candidateAdmins) => {
    const { leadId, name = '', mobile = '', email, city = '', state = '', loanAmount = 0, purpose = 'Personal Loan', employmentType = 'salaried', monthlyIncome = 0, cibilScore = null, status = 'pending', salary, incomeType, } = leadPayload;
    // Prefer salary / incomeType field names coming from the external API
    const resolvedIncome = salary ?? monthlyIncome ?? 0;
    const resolvedEmploymentType = incomeType ?? employmentType ?? 'salaried';
    const normalizedStatus = normalizeApiStatus(status);
    try {
        // Pick credit manager with fewest leads
        let chosenAdminId = null;
        let chosenAdminName = 'Unassigned';
        if (candidateAdmins.length > 0) {
            const candidateIds = candidateAdmins.map((a) => a.id);
            let counts = [];
            try {
                const [c] = await db_1.default.query(`
                    SELECT pu.id, pu.name, COUNT(l.id) as total_leads
                    FROM panel_users pu
                    LEFT JOIN leads l ON l.assigned_to = pu.id
                    WHERE pu.id IN (?)
                    GROUP BY pu.id, pu.name
                    ORDER BY total_leads ASC, pu.id ASC
                `, [candidateIds]);
                counts = c;
            } catch {
                try {
                    const [c] = await db_1.default.query('SELECT cm.id, cm.name, COUNT(u.id) as total_leads ' +
                        'FROM credit_managers cm LEFT JOIN users u ON u.credit_manager_id = cm.id ' +
                        'WHERE cm.id IN (?) GROUP BY cm.id, cm.name ORDER BY total_leads ASC, cm.id ASC', [candidateIds]);
                    counts = c;
                } catch {}
            }
            if (counts && counts.length > 0) {
                chosenAdminId = counts[0].id;
                chosenAdminName = counts[0].name;
            }
            else {
                chosenAdminId = candidateAdmins[0].id;
                chosenAdminName = candidateAdmins[0].name;
            }
        }
        const targetLeadNumber = leadId || `GP-SYNC-${Date.now().toString().slice(-6)}`;
        const targetMobile = mobile || `98${Math.floor(10000000 + Math.random() * 90000000)}`;
        const [existingUsers] = await db_1.default.query('SELECT id FROM users WHERE mobile_number = ? LIMIT 1', [targetMobile]);
        let userId;
        if (existingUsers.length > 0) {
            userId = existingUsers[0].id;
            await db_1.default.query('UPDATE users SET name = COALESCE(?, name), email = COALESCE(?, email), city = COALESCE(?, city), state = COALESCE(?, state), updated_at = NOW() WHERE id = ?', [name, email, city, state, userId]);
        }
        else {
            const [insertUser] = await db_1.default.query('INSERT INTO users (name, mobile_number, email, city, state, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, "active", NOW(), NOW())', [name, targetMobile, email, city, state]);
            userId = insertUser.insertId;
        }

        const [existingLeads] = await db_1.default.query('SELECT id FROM leads WHERE lead_number = ? OR user_id = ? ORDER BY id DESC LIMIT 1', [targetLeadNumber, userId]);
        let applicationId;
        if (existingLeads.length > 0) {
            applicationId = existingLeads[0].id;
            await db_1.default.query('UPDATE leads SET requested_amount = ?, loan_purpose = ?, status = ? WHERE id = ?', [loanAmount, purpose, normalizedStatus, applicationId]);
        }
        else {
            const [insertLead] = await db_1.default.query('INSERT INTO leads (lead_number, user_id, name, mobile, email, requested_amount, loan_purpose, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())', [targetLeadNumber, userId, name, targetMobile, email, loanAmount, purpose, normalizedStatus]);
            applicationId = insertLead.insertId;
        }

        if (userId) {
            await db_1.default.query(`
                INSERT INTO credit_manager_lead_workflows 
                (user_id, application_id, credit_manager_id, workflow_status, case_status) 
                VALUES (?, ?, ?, ?, ?) 
                ON DUPLICATE KEY UPDATE 
                application_id = COALESCE(VALUES(application_id), application_id),
                credit_manager_id = COALESCE(VALUES(credit_manager_id), credit_manager_id),
                workflow_status = VALUES(workflow_status),
                case_status = VALUES(case_status),
                updated_at = NOW()
            `, [userId, applicationId, chosenAdminId, normalizedStatus, normalizedStatus.toUpperCase()]);

            try {
                await db_1.default.query(`
                    INSERT INTO leads 
                    (user_id, lead_id, lead_number, name, mobile, email, status, loan_amount)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE
                    name = VALUES(name),
                    mobile = VALUES(mobile),
                    email = VALUES(email),
                    status = VALUES(status),
                    loan_amount = VALUES(loan_amount),
                    updated_at = NOW()
                `, [userId, targetLeadNumber, targetLeadNumber, name, targetMobile, email || `${targetLeadNumber.toLowerCase()}@example.com`, normalizedStatus, loanAmount]);
            } catch (lErr) {}
        }

        await db_1.default.query(`
            UPDATE users 
            SET employment_type = COALESCE(?, employment_type),
                monthly_income = COALESCE(?, monthly_income),
                updated_at = NOW()
            WHERE id = ?
        `, [resolvedEmploymentType, resolvedIncome, userId]);

        if (cibilScore) {
            const [existingCr] = await db_1.default.query(`SELECT id FROM credit_report_details WHERE user_id = ? ORDER BY id DESC LIMIT 1`, [userId]);
            if (Array.isArray(existingCr) && existingCr.length > 0) {
                await db_1.default.query(`UPDATE credit_report_details SET score = ?, cibil_score = ?, bureau = 'CIBIL', updated_at = NOW() WHERE id = ?`, [cibilScore, cibilScore, existingCr[0].id]);
            } else {
                await db_1.default.query(`INSERT INTO credit_report_details (user_id, score, cibil_score, bureau, created_at, updated_at) VALUES (?, ?, ?, 'CIBIL', NOW(), NOW())`, [userId, cibilScore, cibilScore]);
            }
        }
        try {
            await db_1.default.query('INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, new_status, remarks, created_at) VALUES (?, ?, ?, "LEAD_SYNCED", ?, ?, NOW())', [applicationId || 1, chosenAdminId || null, chosenAdminName || 'System', normalizedStatus, `Lead synced (bulk). Assigned to: ${chosenAdminName} (ID: ${chosenAdminId || 'None'})`]);
        }
        catch { /* ignore */ }
        return { success: true, leadId: targetLeadNumber, userId };
    }
    catch (err) {
        return { success: false, leadId: String(leadId || 'unknown'), error: err?.message };
    }
};
/**
 * POST /api/credit-management/sync-all-leads
 * Body: { leads: Lead[] }  — array of lead objects from the external API
 * Syncs every lead in the array into the credit-manager DB tables.
 */
const syncAllLeads = async (req, res) => {
    try {
        const { leads } = req.body;
        if (!Array.isArray(leads) || leads.length === 0) {
            res.status(400).json({ status: 'error', message: 'No leads provided. Send { leads: [...] } in the request body.' });
            return;
        }
        // Resolve credit managers once for the whole batch
        let candidateAdmins = await getCandidateAdmins();
        const results = await Promise.allSettled(leads.map((lead) => syncOneLead(lead, candidateAdmins)));
        const summary = results.map((r) => r.status === 'fulfilled' ? r.value : { success: false, leadId: 'unknown', error: r.reason?.message });
        try {
            await autoAssignUnassignedSanctionLeads(100);
        } catch {}
        const succeeded = summary.filter((s) => s.success).length;
        const failed = summary.filter((s) => !s.success).length;
        res.status(200).json({
            status: 'success',
            message: `Bulk sync complete. ${succeeded} synced, ${failed} failed.`,
            data: { total: leads.length, succeeded, failed, results: summary }
        });
    }
    catch (error) {
        console.error('Error in bulk sync:', error);
        res.status(500).json({ status: 'error', message: 'Bulk sync failed', error: error?.message });
    }
};
exports.syncAllLeads = syncAllLeads;
