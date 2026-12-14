"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApplicationModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const crypto_1 = __importDefault(require("crypto"));
const emailService_1 = require("../../utils/emailService");

class ApplicationModel {
    /**
     * Map a lead row to application format for frontend/controller compatibility
     */
    static formatLeadAsApp(row) {
        if (!row) return null;
        return {
            ...row,
            id: row.id,
            lead_id: row.id,
            application_id: row.id,
            application_number: row.lead_number || `LEAD-${row.id}`,
            lead_number: row.lead_number || `LEAD-${row.id}`,
            status: row.status,
            current_status: row.status,
            lead_status: row.status,
            customer_id: row.user_id,
            user_id: row.user_id,
            loan_amount: row.requested_amount,
            requested_amount: row.requested_amount,
            approved_amount: row.approved_amount,
            is_reloan: Boolean(row.is_reloan === 1 || row.is_reloan === true || row.is_reloan === '1'),
            reloan_cycle: row.reloan_cycle || null,
            reloan_amount: row.reloan_amount || null,
            previous_loan_id: row.previous_loan_id || null,
            requested_tenure_days: 30,
            requested_interest_rate: 0.05
        };
    }

    /**
     * Get latest application/lead for a customer directly from leads table
     */
    static async getLatestApplication(customerId) {
        if (!customerId) return null;
        const cleanId = String(customerId).trim();

        // 1. Strictly match by user_id FIRST (never allow numeric customerId to match another customer's leads.id)
        let [rows] = await db_1.default.query(
            'SELECT * FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1',
            [cleanId]
        );

        // 2. If not found, resolve via users table (id / mobile / phone) -> match leads by user_id, mobile, or PAN
        if (rows.length === 0) {
            try {
                const [userRows] = await db_1.default.query(
                    'SELECT id, mobile_number, phone, email, pan_number FROM users WHERE id = ? OR mobile_number = ? OR phone = ? LIMIT 1',
                    [cleanId, cleanId, cleanId]
                );
                if (userRows.length > 0) {
                    const u = userRows[0];
                    const cleanMob = u.mobile_number ? String(u.mobile_number).replace(/\D/g, '').slice(-10) : '';
                    const phoneMob = u.phone ? String(u.phone).replace(/\D/g, '').slice(-10) : '';
                    const cleanPan = u.pan_number ? String(u.pan_number).trim() : '';
                    const [mobRows] = await db_1.default.query(
                        `SELECT * FROM leads
                         WHERE user_id = ?
                            OR (? != '' AND mobile = ?)
                            OR (? != '' AND mobile = ?)
                            OR (? != '' AND pan_number IS NOT NULL AND pan_number = ?)
                         ORDER BY id DESC LIMIT 1`,
                        [u.id, cleanMob, cleanMob, phoneMob, phoneMob, cleanPan, cleanPan]
                    );
                    rows = mobRows;
                } else if (/^LEAD-/i.test(cleanId)) {
                    const [leadRows] = await db_1.default.query(
                        'SELECT * FROM leads WHERE lead_number = ? ORDER BY id DESC LIMIT 1',
                        [cleanId]
                    );
                    rows = leadRows;
                }
            } catch (_) {}
        }

        return rows.length > 0 ? this.formatLeadAsApp(rows[0]) : null;
    }

    /**
     * Get all applications/leads for a customer
     */
    static async getAllApplications(customerId) {
        const [rows] = await db_1.default.query(
            'SELECT * FROM leads WHERE user_id = ? ORDER BY id DESC',
            [customerId]
        );
        return rows.map(r => this.formatLeadAsApp(r));
    }

    /**
     * Get application/lead by ID
     */
    static async getApplicationById(appId) {
        const [rows] = await db_1.default.query(
            'SELECT * FROM leads WHERE id = ? LIMIT 1',
            [appId]
        );
        return rows.length > 0 ? this.formatLeadAsApp(rows[0]) : null;
    }

    /**
     * Get application/lead by Number
     */
    static async getApplicationByNumber(appNum) {
        const clean = String(appNum).trim();
        const [rows] = await db_1.default.query(
            'SELECT * FROM leads WHERE lead_number = ? OR id = ? LIMIT 1',
            [clean, clean]
        );
        return rows.length > 0 ? this.formatLeadAsApp(rows[0]) : null;
    }

    /**
     * Create a new Lead (Supreme Master Pipeline record)
     */
    static async createLeadAndApplication(customerIdOrPayload, data = {}) {
        let actualCustomerId = null;
        let payload = {};

        if (typeof customerIdOrPayload === 'object' && customerIdOrPayload !== null) {
            payload = customerIdOrPayload;
            actualCustomerId = payload.customerId || payload.customer?.id || payload.userId || null;
        } else {
            actualCustomerId = customerIdOrPayload ? Number(customerIdOrPayload) : null;
            payload = data || {};
        }

        const leadInfo = payload.lead || payload;
        const custInfo = payload.customer || payload;

        // Auto-resolve or create user in users table if needed
        if (!actualCustomerId && (custInfo.mobile || custInfo.mobile_number || custInfo.phone)) {
            const cleanMob = String(custInfo.mobile || custInfo.mobile_number || custInfo.phone).replace(/\D/g, '').slice(-10);
            if (cleanMob) {
                try {
                    const [existing] = await db_1.default.query('SELECT id FROM users WHERE mobile_number = ? OR phone = ? LIMIT 1', [cleanMob, cleanMob]);
                    if (existing.length > 0) {
                        actualCustomerId = existing[0].id;
                    } else {
                        const [newUser] = await db_1.default.query(
                            `INSERT INTO users (name, mobile_number, phone, email, pan_number, monthly_income, employer_name, status)
                             VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
                            [
                                custInfo.name || 'Applicant',
                                cleanMob,
                                cleanMob,
                                custInfo.email || null,
                                custInfo.panNumber || custInfo.pan_number || null,
                                custInfo.monthlyIncome || custInfo.monthly_income || null,
                                custInfo.employerName || custInfo.employer_name || null
                            ]
                        );
                        actualCustomerId = newUser.insertId;
                    }
                } catch (_) {}
            }
        }

        const randNum = Math.floor(100000 + Math.random() * 900000);
        const leadNumber = `LEAD-${randNum}`;
        const requestedAmount = Number(leadInfo.requestedAmount || leadInfo.loanAmount || 50000);

        // Fetch customer details from users table to prefill lead
        let userName = custInfo.name || null;
        let userMobile = custInfo.mobile || custInfo.phone || null;
        let userEmail = custInfo.email || null;
        let userPan = custInfo.panNumber || custInfo.pan_number || null;
        let userIncome = custInfo.monthlyIncome || custInfo.monthly_income || null;

        if (actualCustomerId) {
            try {
                const [userRows] = await db_1.default.query('SELECT * FROM users WHERE id = ? LIMIT 1', [actualCustomerId]);
                if (userRows.length > 0) {
                    const u = userRows[0];
                    userName = userName || u.name;
                    userMobile = userMobile || u.mobile_number || u.phone;
                    userEmail = userEmail || u.email;
                    userPan = userPan || u.pan_number;
                    userIncome = userIncome || u.monthly_income;
                }
            } catch (_) {}
        }

        let leadId = actualCustomerId || null;
        let existingLead = null;
        try {
            const cleanMob = userMobile ? String(userMobile).replace(/\D/g, '').slice(-10) : null;
            const cleanPan = userPan ? String(userPan).trim().toUpperCase() : null;
            const queryParts = [];
            const queryParams = [];

            if (actualCustomerId) {
                queryParts.push('user_id = ?');
                queryParams.push(actualCustomerId);
            }
            if (cleanMob && cleanMob.length === 10) {
                queryParts.push('mobile = ?');
                queryParams.push(cleanMob);
            }
            if (cleanPan && cleanPan.length >= 10) {
                queryParts.push('(pan_number IS NOT NULL AND pan_number = ?)');
                queryParams.push(cleanPan);
            }

            if (queryParts.length > 0) {
                const [rows] = await db_1.default.query(
                    `SELECT id, lead_number, status, rejection_reason, rejected_at FROM leads WHERE (${queryParts.join(' OR ')}) ORDER BY id DESC LIMIT 1`,
                    queryParams
                );
                if (Array.isArray(rows) && rows.length > 0) {
                    existingLead = rows[0];
                    leadId = existingLead.id;
                }
            }
        } catch (_) {}

        let assignedTo = null;
        let dsaId = null;
        let dsaCode = null;
        let teamLeaderId = null;
        let teamMemberId = null;
        let resolvedSource = leadInfo.source || 'Website';
        let sourceRef = leadInfo.sourceReference || leadInfo.referralCode || leadInfo.payday || leadInfo.ref || null;

        if (sourceRef) {
            const cleanRef = String(sourceRef).trim();
            try {
                let tcId = null;
                const tcMatch = cleanRef.match(/^TC-[A-Za-z]+(\d+)$/i);
                if (tcMatch) {
                    tcId = tcMatch[1];
                }
                const [tcRows] = await db_1.default.query(
                    'SELECT id, name, referral_code FROM panel_users WHERE (id = ? OR referral_code = ? OR referral_code COLLATE utf8mb4_unicode_ci = ? OR LOWER(referral_code) = LOWER(?) OR name COLLATE utf8mb4_unicode_ci = ?) AND role IN ("TELECALLER", "TELLECALLER", "RM", "STAFF") LIMIT 1',
                    [tcId || -1, cleanRef, cleanRef, cleanRef, cleanRef]
                );
                if (tcRows && tcRows.length > 0) {
                    assignedTo = String(tcRows[0].id);
                    resolvedSource = 'Telecaller Referral';
                    sourceRef = cleanRef;
                }
            } catch (err) {
                console.error('[ApplicationModel Telecaller Referral Match Error]:', err);
            }

            if (!assignedTo) {
                try {
                    const stripped = cleanRef.replace(/^(DSA|TM)-?/i, '');
                    const withDsaPrefix = `DSA-${stripped}`;
                    const withTmPrefix = `TM-${stripped}`;

                    const [dsaRows] = await db_1.default.query(
                        `SELECT u.id, u.role, u.parent_dsa_id, u.team_leader_id, u.dsa_code, u.member_code, u.referral_code, u.name,
                                p.dsa_code AS parent_dsa_code
                         FROM panel_users u
                         LEFT JOIN panel_users p ON p.id = u.parent_dsa_id
                         WHERE u.dsa_code IN (?, ?, ?)
                            OR u.member_code IN (?, ?, ?)
                            OR u.referral_code IN (?, ?, ?)
                            OR (u.role = 'DSA' AND u.id = ?)
                         ORDER BY 
                            (u.member_code = ?) DESC,
                            (u.dsa_code = ?) DESC,
                            (u.member_code = ?) DESC,
                            (u.dsa_code = ?) DESC,
                            u.id DESC
                         LIMIT 1`,
                        [
                            cleanRef, withDsaPrefix, stripped,
                            cleanRef, withTmPrefix, stripped,
                            cleanRef, withDsaPrefix, stripped,
                            parseInt(stripped, 10) || -1,
                            cleanRef,
                            cleanRef,
                            withTmPrefix,
                            withDsaPrefix
                        ]
                    );

                    if (dsaRows && dsaRows.length > 0) {
                        const matchedUser = dsaRows[0];
                        resolvedSource = 'Website (Direct Application)';

                        if (matchedUser.role === 'DSA_TEAM_MEMBER' || matchedUser.role === 'TEAM_MEMBER') {
                            dsaId = matchedUser.parent_dsa_id;
                            dsaCode = matchedUser.parent_dsa_code || matchedUser.dsa_code;
                            teamLeaderId = matchedUser.team_leader_id;
                            teamMemberId = matchedUser.id;
                            sourceRef = matchedUser.member_code || cleanRef;
                        } else if (matchedUser.role === 'DSA_TEAM_LEADER' || matchedUser.role === 'TEAM_LEADER') {
                            dsaId = matchedUser.parent_dsa_id;
                            dsaCode = matchedUser.parent_dsa_code || matchedUser.dsa_code;
                            teamLeaderId = matchedUser.id;
                            teamMemberId = null;
                            sourceRef = matchedUser.member_code || cleanRef;
                        } else {
                            dsaId = matchedUser.id;
                            dsaCode = matchedUser.dsa_code || withDsaPrefix;
                            teamLeaderId = null;
                            teamMemberId = null;
                            sourceRef = matchedUser.dsa_code || cleanRef;
                        }
                    }
                } catch (e) {
                    console.error('[ApplicationModel DSA Referral Lookup Error]:', e);
                }
            }
        }

        let branchId = null;
        let branchManagerId = null;

        // Strict Branch Distribution & Team Leader Load-Balancing:
        // All incoming leads route to Team Leaders (TLs) based on branch percentages.
        // Direct auto-distribution to telecallers is completely prohibited!
        try {
            // 1. Pick branch via Weighted Deficit Round-Robin
            const [branches] = await db_1.default.query(`
                SELECT id, name, manager_id, CAST(lead_percentage AS DECIMAL(5,2)) as lead_percentage
                FROM branches
                WHERE status = 'ACTIVE' AND auto_distribution_enabled = 1 AND lead_percentage > 0
                ORDER BY id ASC
            `);

            let chosenBranch = null;
            if (branches && branches.length > 0) {
                const totalWeight = branches.reduce((sum, b) => sum + Number(b.lead_percentage || 0), 0);
                const [branchStats] = await db_1.default.query(`
                    SELECT branch_id, COUNT(*) as today_count
                    FROM leads
                    WHERE branch_id IS NOT NULL 
                      AND (created_at >= DATE_SUB(CURDATE(), INTERVAL 330 MINUTE) AND created_at < CURDATE() + INTERVAL 1 DAY)
                    GROUP BY branch_id
                `);
                const statsMap = new Map();
                let totalToday = 0;
                for (const s of branchStats) {
                    const c = Number(s.today_count || 0);
                    statsMap.set(Number(s.branch_id), c);
                    totalToday += c;
                }

                let maxDeficit = -Infinity;
                for (const b of branches) {
                    const targetRatio = Number(b.lead_percentage) / (totalWeight || 1);
                    const actualCount = statsMap.get(b.id) || 0;
                    const expected = (totalToday + 1) * targetRatio;
                    const deficit = expected - actualCount;
                    if (deficit > maxDeficit) {
                        maxDeficit = deficit;
                        chosenBranch = b;
                    }
                }
                if (!chosenBranch) chosenBranch = branches[0];
                branchId = chosenBranch.id;
                branchManagerId = chosenBranch.manager_id;
            }

            // 2. Select Active Team Leader with the lowest active leads
            if (!teamLeaderId) {
                let tlQuery = `
                    SELECT 
                        pu.id, pu.name, pu.branch_id, pu.branch_manager_id,
                        COALESCE(act.active_count, 0) as active_leads,
                        COALESCE(t_count.today_count, 0) as today_assigned
                    FROM panel_users pu
                    LEFT JOIN (
                        SELECT team_leader_id, COUNT(*) as active_count
                        FROM leads
                        WHERE status NOT IN ('REJECTED', 'CLOSED', 'DISBURSED')
                        GROUP BY team_leader_id
                    ) act ON (act.team_leader_id = pu.id OR act.team_leader_id = CAST(pu.id AS CHAR))
                    LEFT JOIN (
                        SELECT team_leader_id, COUNT(*) as today_count
                        FROM leads
                        WHERE (created_at >= DATE_SUB(CURDATE(), INTERVAL 330 MINUTE) AND created_at < CURDATE() + INTERVAL 1 DAY)
                        GROUP BY team_leader_id
                    ) t_count ON (t_count.team_leader_id = pu.id OR t_count.team_leader_id = CAST(pu.id AS CHAR))
                    WHERE pu.role IN ('TEAM_LEADER', 'TL', 'RM_TL', 'TELECALLER_TL') AND pu.status = 'ACTIVE'
                `;
                const tlParams = [];
                if (chosenBranch) {
                    tlQuery += ` AND pu.branch_id = ?`;
                    tlParams.push(chosenBranch.id);
                }
                tlQuery += ` ORDER BY active_leads ASC, today_assigned ASC, pu.id ASC LIMIT 1`;

                let [chosenTls] = await db_1.default.query(tlQuery, tlParams);

                if ((!chosenTls || chosenTls.length === 0) && chosenBranch) {
                    const [fallbackTls] = await db_1.default.query(`
                        SELECT 
                            pu.id, pu.name, pu.branch_id, pu.branch_manager_id,
                            COALESCE(act.active_count, 0) as active_leads,
                            COALESCE(t_count.today_count, 0) as today_assigned
                        FROM panel_users pu
                        LEFT JOIN (
                            SELECT team_leader_id, COUNT(*) as active_count
                            FROM leads
                            WHERE status NOT IN ('REJECTED', 'CLOSED', 'DISBURSED')
                            GROUP BY team_leader_id
                        ) act ON (act.team_leader_id = pu.id OR act.team_leader_id = CAST(pu.id AS CHAR))
                        LEFT JOIN (
                            SELECT team_leader_id, COUNT(*) as today_count
                            FROM leads
                            WHERE (created_at >= DATE_SUB(CURDATE(), INTERVAL 330 MINUTE) AND created_at < CURDATE() + INTERVAL 1 DAY)
                            GROUP BY team_leader_id
                        ) t_count ON (t_count.team_leader_id = pu.id OR t_count.team_leader_id = CAST(pu.id AS CHAR))
                        WHERE pu.role IN ('TEAM_LEADER', 'TL', 'RM_TL', 'TELECALLER_TL') AND pu.status = 'ACTIVE'
                        ORDER BY active_leads ASC, today_assigned ASC, pu.id ASC
                        LIMIT 1
                    `);
                    chosenTls = fallbackTls;
                }

                if (chosenTls && chosenTls.length > 0) {
                    teamLeaderId = String(chosenTls[0].id);
                    if (!branchId) branchId = chosenTls[0].branch_id;
                    if (!branchManagerId) branchManagerId = chosenTls[0].branch_manager_id;
                }
            }
        } catch (distErr) {
            console.warn('[ApplicationModel Branch & TL Distribution Note]:', distErr.message);
        }

        // Direct Telecaller assignment is strictly forbidden: All leads route to TLs
        assignedTo = null;

        if (existingLead) {
            await db_1.default.query(
                `UPDATE leads SET
                    name = COALESCE(?, name),
                    mobile = COALESCE(?, mobile),
                    email = COALESCE(?, email),
                    pan_number = COALESCE(?, pan_number),
                    monthly_income = COALESCE(?, monthly_income),
                    requested_amount = COALESCE(?, requested_amount),
                    loan_purpose = COALESCE(?, loan_purpose),
                    assigned_to = NULL,
                    dsa_id = COALESCE(?, dsa_id),
                    dsa_code = COALESCE(?, dsa_code),
                    team_leader_id = COALESCE(?, team_leader_id),
                    team_member_id = COALESCE(?, team_member_id),
                    branch_id = COALESCE(?, branch_id),
                    branch_manager_id = COALESCE(?, branch_manager_id),
                    source = CASE WHEN ? IS NOT NULL AND source = 'Website' THEN ? ELSE source END,
                    source_reference = COALESCE(?, source_reference),
                    notes = COALESCE(?, notes)
                 WHERE id = ?`,
                [
                    userName,
                    userMobile,
                    userEmail,
                    userPan,
                    userIncome,
                    requestedAmount,
                    leadInfo.loanPurpose || leadInfo.purpose || 'Personal',
                    dsaId,
                    dsaCode,
                    teamLeaderId,
                    teamMemberId,
                    branchId,
                    branchManagerId,
                    dsaId ? resolvedSource : null,
                    resolvedSource,
                    sourceRef,
                    leadInfo.notes || 'Application submitted via online onboarding',
                    existingLead.id
                ]
            );
        } else {
            // Strictly prevent duplicates: check if any lead exists for actualCustomerId OR userMobile before inserting
            let fallbackLead = null;
            const cleanPhone = userMobile ? String(userMobile).replace(/\D/g, '').slice(-10) : '';
            if (actualCustomerId || (cleanPhone && cleanPhone.length === 10)) {
                const [checkRows] = await db_1.default.query(
                    `SELECT id, lead_number, status FROM leads WHERE (user_id IS NOT NULL AND user_id = ?) OR (id = ?) OR (mobile IS NOT NULL AND mobile = ?) LIMIT 1`,
                    [actualCustomerId || -1, actualCustomerId || -1, cleanPhone || '']
                );
                if (checkRows && checkRows.length > 0) {
                    fallbackLead = checkRows[0];
                }
            }

            if (fallbackLead) {
                // Update the existing lead - NEVER insert a duplicate lead!
                await db_1.default.query(
                    `UPDATE leads SET
                        name = COALESCE(?, name),
                        mobile = COALESCE(?, mobile),
                        email = COALESCE(?, email),
                        pan_number = COALESCE(?, pan_number),
                        monthly_income = COALESCE(?, monthly_income),
                        requested_amount = COALESCE(?, requested_amount),
                        loan_purpose = COALESCE(?, loan_purpose),
                        dsa_id = COALESCE(?, dsa_id),
                        dsa_code = COALESCE(?, dsa_code),
                        team_leader_id = COALESCE(?, team_leader_id),
                        team_member_id = COALESCE(?, team_member_id),
                        branch_id = COALESCE(?, branch_id),
                        branch_manager_id = COALESCE(?, branch_manager_id),
                        notes = COALESCE(?, notes),
                        updated_at = NOW()
                     WHERE id = ?`,
                    [
                        userName,
                        userMobile,
                        userEmail,
                        userPan,
                        userIncome,
                        requestedAmount,
                        leadInfo.loanPurpose || leadInfo.purpose || 'Personal',
                        dsaId,
                        dsaCode,
                        teamLeaderId,
                        teamMemberId,
                        branchId,
                        branchManagerId,
                        leadInfo.notes || 'Application updated via online onboarding',
                        fallbackLead.id
                    ]
                );
                leadId = fallbackLead.id;
            } else {
                // Initial lead creation: insert ONE single lead row
                const appNo = leadInfo.applicationNo || leadInfo.application_no || `APP-${actualCustomerId || 'GUEST'}-${Date.now().toString().slice(-4)}`;
                const leadRefNo = leadInfo.leadReferenceNo || leadInfo.lead_reference_no || `BLP1MP0${actualCustomerId || 'G'}${Date.now().toString().slice(-4)}`;

                const [leadResult] = await db_1.default.query(
                    `INSERT INTO leads (
                        lead_number, application_no, lead_reference_no, user_id, name, mobile, email, pan_number, monthly_income,
                        source, campaign, source_reference, assigned_to, dsa_id, dsa_code, team_leader_id, team_member_id, requested_amount, loan_purpose, status, priority, notes, branch_id, branch_manager_id
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 'ONBOARDING_PENDING', 'MEDIUM', ?, ?, ?)`,
                    [
                        leadNumber,
                        appNo,
                        leadRefNo,
                        actualCustomerId,
                        userName,
                        userMobile,
                        userEmail,
                        userPan,
                        userIncome,
                        resolvedSource,
                        leadInfo.campaign || null,
                        sourceRef,
                        dsaId,
                        dsaCode,
                        teamLeaderId,
                        teamMemberId,
                        requestedAmount,
                        leadInfo.loanPurpose || leadInfo.purpose || 'Personal',
                        leadInfo.notes || 'Application submitted via online onboarding',
                        branchId,
                        branchManagerId
                    ]
                );
                leadId = leadResult.insertId;
            }
        }

        // Save device info to users table if provided
        if (actualCustomerId && (leadInfo.deviceModel || leadInfo.deviceType || leadInfo.browser || leadInfo.ipAddress || leadInfo.userAgent)) {
            try {
                await db_1.default.query(
                    `UPDATE users SET
                        device_model = COALESCE(?, device_model),
                        device_type = COALESCE(?, device_type),
                        browser = COALESCE(?, browser),
                        ip_address = COALESCE(?, ip_address),
                        user_agent = COALESCE(?, user_agent)
                     WHERE id = ?`,
                    [
                        leadInfo.deviceModel || leadInfo.device_model || null,
                        leadInfo.deviceType || leadInfo.device_type || null,
                        leadInfo.browser || null,
                        leadInfo.ipAddress || leadInfo.ip_address || null,
                        leadInfo.userAgent || leadInfo.user_agent || null,
                        actualCustomerId
                    ]
                );
            } catch (_) {}
        }

        // Record Initial Entry in panel_logs (Pending Onboarding)
        try {
            await db_1.default.query(
                `INSERT INTO panel_logs (
                    lead_id, panel_name, action, old_status, new_status, remarks
                ) VALUES (?, 'TELECALLER', 'LEAD_CREATED', NULL, 'ONBOARDING_PENDING', 'Initial applicant registration (onboarding pending)')`,
                [leadId]
            );
        } catch (_) {}


        return {
            leadId,
            appId: leadId,
            leadNumber,
            applicationNumber: leadNumber,
            leadUuid: leadNumber,
            appUuid: leadNumber
        };
    }

    /**
     * Activate a completed onboarding lead: assign TL and set status to NEW_LEAD
     */
    static async activateCompletedLead(customerId, appId) {
        if (!customerId) return null;
        try {
            const [users] = await db_1.default.query('SELECT * FROM users WHERE id = ? LIMIT 1', [customerId]);
            if (!users || users.length === 0) return null;
            const u = users[0];

            let lead = null;
            if (appId) {
                const [appRows] = await db_1.default.query('SELECT * FROM leads WHERE id = ? LIMIT 1', [appId]);
                if (appRows && appRows.length > 0) lead = appRows[0];
            }
            if (!lead) {
                const [leadRows] = await db_1.default.query('SELECT * FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1', [customerId]);
                if (leadRows && leadRows.length > 0) lead = leadRows[0];
            }
            if (!lead) return null;

            let teamLeaderId = lead.team_leader_id;
            let branchId = lead.branch_id;
            let branchManagerId = lead.branch_manager_id;

            // Round-robin assignment for TL if not assigned
            if (!teamLeaderId) {
                try {
                    let chosenBranch = null;
                    if (branchId) {
                        const [bRows] = await db_1.default.query('SELECT id, branch_manager_id FROM branches WHERE id = ? AND status = "ACTIVE" LIMIT 1', [branchId]);
                        if (bRows && bRows.length > 0) chosenBranch = bRows[0];
                    }
                    if (!chosenBranch) {
                        const [defBranches] = await db_1.default.query('SELECT id, branch_manager_id FROM branches WHERE status = "ACTIVE" ORDER BY id ASC LIMIT 1');
                        if (defBranches && defBranches.length > 0) chosenBranch = defBranches[0];
                    }

                    let tlQuery = `
                        SELECT 
                            pu.id, pu.name, pu.branch_id, pu.branch_manager_id,
                            COALESCE(act.active_count, 0) as active_leads,
                            COALESCE(t_count.today_count, 0) as today_assigned
                        FROM panel_users pu
                        LEFT JOIN (
                            SELECT team_leader_id, COUNT(*) as active_count
                            FROM leads
                            WHERE status NOT IN ('REJECTED', 'CLOSED', 'DISBURSED', 'ONBOARDING_PENDING')
                            GROUP BY team_leader_id
                        ) act ON (act.team_leader_id = pu.id OR act.team_leader_id = CAST(pu.id AS CHAR))
                        LEFT JOIN (
                            SELECT team_leader_id, COUNT(*) as today_count
                            FROM leads
                            WHERE (created_at >= DATE_SUB(CURDATE(), INTERVAL 330 MINUTE) AND created_at < CURDATE() + INTERVAL 1 DAY)
                               AND status NOT IN ('ONBOARDING_PENDING')
                            GROUP BY team_leader_id
                        ) t_count ON (t_count.team_leader_id = pu.id OR t_count.team_leader_id = CAST(pu.id AS CHAR))
                        WHERE pu.role IN ('TEAM_LEADER', 'TL', 'RM_TL', 'TELECALLER_TL') AND pu.status = 'ACTIVE'
                    `;
                    const tlParams = [];
                    if (chosenBranch) {
                        tlQuery += ` AND pu.branch_id = ?`;
                        tlParams.push(chosenBranch.id);
                    }
                    tlQuery += ` ORDER BY active_leads ASC, today_assigned ASC, pu.id ASC LIMIT 1`;

                    let [chosenTls] = await db_1.default.query(tlQuery, tlParams);
                    if ((!chosenTls || chosenTls.length === 0) && chosenBranch) {
                        const [fallbackTls] = await db_1.default.query(`
                            SELECT 
                                pu.id, pu.name, pu.branch_id, pu.branch_manager_id,
                                COALESCE(act.active_count, 0) as active_leads,
                                COALESCE(t_count.today_count, 0) as today_assigned
                            FROM panel_users pu
                            LEFT JOIN (
                                SELECT team_leader_id, COUNT(*) as active_count
                                FROM leads
                                WHERE status NOT IN ('REJECTED', 'CLOSED', 'DISBURSED', 'ONBOARDING_PENDING')
                                GROUP BY team_leader_id
                            ) act ON (act.team_leader_id = pu.id OR act.team_leader_id = CAST(pu.id AS CHAR))
                            LEFT JOIN (
                                SELECT team_leader_id, COUNT(*) as today_count
                                FROM leads
                                WHERE (created_at >= DATE_SUB(CURDATE(), INTERVAL 330 MINUTE) AND created_at < CURDATE() + INTERVAL 1 DAY)
                                   AND status NOT IN ('ONBOARDING_PENDING')
                                GROUP BY team_leader_id
                            ) t_count ON (t_count.team_leader_id = pu.id OR t_count.team_leader_id = CAST(pu.id AS CHAR))
                            WHERE pu.role IN ('TEAM_LEADER', 'TL', 'RM_TL', 'TELECALLER_TL') AND pu.status = 'ACTIVE'
                            ORDER BY active_leads ASC, today_assigned ASC, pu.id ASC
                            LIMIT 1
                        `);
                        chosenTls = fallbackTls;
                    }

                    if (chosenTls && chosenTls.length > 0) {
                        teamLeaderId = String(chosenTls[0].id);
                        if (!branchId) branchId = chosenTls[0].branch_id;
                        if (!branchManagerId) branchManagerId = chosenTls[0].branch_manager_id;
                    }
                } catch (distErr) {
                    console.warn('[activateCompletedLead TL Round-Robin error]:', distErr.message);
                }
            }

            const fullName = `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.name || lead.name;

            await db_1.default.query(
                `UPDATE leads SET
                    name = COALESCE(?, name),
                    mobile = COALESCE(?, mobile),
                    email = COALESCE(?, email),
                    pan_number = COALESCE(?, pan_number),
                    monthly_income = COALESCE(?, monthly_income),
                    team_leader_id = COALESCE(?, team_leader_id),
                    branch_id = COALESCE(?, branch_id),
                    branch_manager_id = COALESCE(?, branch_manager_id),
                    status = 'NEW_LEAD',
                    updated_at = NOW()
                 WHERE id = ?`,
                [
                    fullName,
                    u.mobile_number || u.phone || lead.mobile,
                    u.email || lead.email,
                    u.pan_number || lead.pan_number,
                    u.monthly_income || lead.monthly_income,
                    teamLeaderId,
                    branchId,
                    branchManagerId,
                    lead.id
                ]
            );

            // Log status change to panel_logs
            try {
                await db_1.default.query(
                    `INSERT INTO panel_logs (
                        lead_id, panel_name, action, old_status, new_status, remarks
                    ) VALUES (?, 'TELECALLER', 'LEAD_ONBOARDING_COMPLETED', 'ONBOARDING_PENDING', 'NEW_LEAD', 'Onboarding 100% completed by applicant')`,
                    [lead.id]
                );
                if (teamLeaderId) {
                    const [tlUser] = await db_1.default.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [teamLeaderId]);
                    const tlName = tlUser && tlUser[0] ? tlUser[0].name : 'Team Leader';
                    await db_1.default.query(
                        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "DISTRIBUTION", ?, "TL_ASSIGNED", ?, NOW())',
                        [lead.id, teamLeaderId, tlName, `Lead #${lead.id} allocated to Team Leader ${tlName} after onboarding completion.`]
                    );
                }
            } catch (_) {}

            return { leadId: lead.id, teamLeaderId, branchId };
        } catch (e) {
            console.error('[activateCompletedLead error]:', e);
            return null;
        }
    }

    /**
     * Update application/lead details
     */
    static async updateApplicationDetails(appId, data) {
        const fields = [];
        const params = [];

        if (data.name !== undefined && data.name) {
            fields.push('name = ?');
            params.push(String(data.name).trim());
        }
        if (data.mobile !== undefined && data.mobile) {
            const cleanM = String(data.mobile).replace(/\D/g, '').slice(-10);
            if (cleanM) {
                fields.push('mobile = ?');
                params.push(cleanM);
            }
        }
        if (data.email !== undefined && data.email) {
            fields.push('email = ?');
            params.push(String(data.email).trim().toLowerCase());
        }
        if (data.panNumber !== undefined || data.pan_number !== undefined) {
            const panVal = String(data.panNumber || data.pan_number || '').trim().toUpperCase();
            if (panVal) {
                fields.push('pan_number = ?');
                params.push(panVal);
            }
        }
        if (data.monthlyIncome !== undefined || data.monthly_income !== undefined) {
            const inc = Number(data.monthlyIncome || data.monthly_income);
            if (!isNaN(inc) && inc > 0) {
                fields.push('monthly_income = ?');
                params.push(inc);
            }
        }
        if (data.whatsappNumber !== undefined || data.whatsapp_number !== undefined) {
            const wp = String(data.whatsappNumber || data.whatsapp_number || '').replace(/\D/g, '').slice(-10);
            if (wp) {
                fields.push('whatsapp_number = ?');
                params.push(wp);
            }
        }
        if (data.alternateMobile !== undefined || data.alternate_mobile !== undefined) {
            const alt = String(data.alternateMobile || data.alternate_mobile || '').replace(/\D/g, '').slice(-10);
            if (alt) {
                fields.push('alternate_mobile = ?');
                params.push(alt);
            }
        }
        if (data.requestedAmount !== undefined || data.loanAmount !== undefined) {
            fields.push('requested_amount = ?');
            params.push(Number(data.requestedAmount || data.loanAmount));
        }
        if (data.approvedAmount !== undefined) {
            fields.push('approved_amount = ?');
            params.push(Number(data.approvedAmount));
        }
        if (data.loanPurpose !== undefined) {
            fields.push('loan_purpose = ?');
            params.push(data.loanPurpose);
        }
        if (data.priority !== undefined) {
            fields.push('priority = ?');
            params.push(data.priority);
        }
        if (data.rejectionReason !== undefined) {
            fields.push('rejection_reason = ?');
            params.push(data.rejectionReason);
        }
        if (data.notes !== undefined) {
            fields.push('notes = ?');
            params.push(data.notes);
        }

        if (fields.length > 0) {
            params.push(appId);
            await db_1.default.query(`UPDATE leads SET ${fields.join(', ')} WHERE id = ?`, params);
        }

        // Save device details to users table if present
        if (data.deviceModel || data.deviceType || data.browser || data.ipAddress || data.userAgent) {
            try {
                const [lRows] = await db_1.default.query('SELECT user_id FROM leads WHERE id = ? LIMIT 1', [appId]);
                if (lRows.length > 0 && lRows[0].user_id) {
                    await db_1.default.query(
                        `UPDATE users SET
                            device_model = COALESCE(?, device_model),
                            device_type = COALESCE(?, device_type),
                            browser = COALESCE(?, browser),
                            ip_address = COALESCE(?, ip_address),
                            user_agent = COALESCE(?, user_agent)
                         WHERE id = ?`,
                        [
                            data.deviceModel || data.device_model || null,
                            data.deviceType || data.device_type || null,
                            data.browser || data.browserInfo || null,
                            data.ipAddress || data.ip_address || null,
                            data.userAgent || data.user_agent || null,
                            lRows[0].user_id
                        ]
                    );
                }
            } catch (_) {}
        }
    }

    /**
     * Update lead status and record transition in panel_logs
     */
    static async updateApplicationStatus(appId, newStatus, changedBy = null, remarks = null) {
        const app = await this.getApplicationById(appId);
        if (!app) return false;

        const oldStatus = app.status || 'NEW_LEAD';

        // Normalize status to match schema ENUM
        let validStatus = newStatus;
        const statusMap = {
            'NEW': 'NEW_LEAD',
            'NEW_LEAD': 'NEW_LEAD',
            'PENDING': 'TELECALLER_PENDING',
            'TELECALLER_PENDING': 'TELECALLER_PENDING',
            'TELLECALLER_PENDING': 'TELECALLER_PENDING',
            'IN_PROGRESS': 'TELECALLER_IN_PROGRESS',
            'TELECALLER_IN_PROGRESS': 'TELECALLER_IN_PROGRESS',
            'TELLECALLER_IN_PROGRESS': 'TELECALLER_IN_PROGRESS',
            'COMPLETED': 'SENT_TO_CREDIT',
            'TELECALLER_COMPLETED': 'SENT_TO_CREDIT',
            'TELLECALLER_COMPLETED': 'SENT_TO_CREDIT',
            'ONBOARDING_COMPLETED': 'TELECALLER_PENDING',
            'SENT_TO_CREDIT': 'SENT_TO_CREDIT',
            'CREDIT_REVIEW': 'SENT_TO_CREDIT',
            'CREDIT_IN_PROGRESS': 'SENT_TO_CREDIT',
            'CREDIT_APPROVED': 'PROCEED_TO_CAM',
            'APPROVED': 'PROCEED_TO_CAM',
            'SENT_TO_FCU': 'SENT_TO_CREDIT',
            'FCU_PENDING': 'SENT_TO_CREDIT',
            'FCU_IN_PROGRESS': 'SENT_TO_CREDIT',
            'FCU_COMPLETED': 'PROCEED_TO_CAM',
            'FCU_APPROVED': 'PROCEED_TO_CAM',
            'FCU_FIELD_VERIFICATION': 'FCU_FIELD_VERIFICATION',
            'FCU_FIELD_WAIVE': 'FCU_FIELD_WAIVE',
            'SENT_TO_FIELDVERIFICATION': 'Sent_to_fieldverification',
            'Sent_to_fieldverification': 'Sent_to_fieldverification',
            'WAIVE_FIELDVERIFICATION': 'Waive_fieldverification',
            'Waive_fieldverification': 'Waive_fieldverification',
            'Waive_fieldverificationl': 'Waive_fieldverificationl',
            'FI_COMPLETE': 'Fi_complete',
            'Fi_complete': 'Fi_complete',
            'SENT_TO_CREDIT_BY_FCU': 'SENT_TO_CREDIT_BY_FCU',
            'SENT_TO_FCU_BY_CREDIT': 'SENT_TO_FCU_BY_CREDIT',
            'PROCEED_TO_CAM': 'PROCEED_TO_CAM',
            'CAM_SAVED': 'CAM_SAVED',
            'SANCTION_SENT': 'SANCTION_SENT',
            'SANCTION_ACCEPTED': 'SANCTION_ACCEPTED',
            'AGREEMENT_SENT': 'AGREEMENT_SENT',
            'AGREEMENT_ACCEPTED': 'AGREEMENT_ACCEPTED',
            'VIDEO_KYC_SENT': 'VIDEO_KYC_SENT',
            'VIDEO_KYC_ACCEPTED': 'VIDEO_KYC_ACCEPTED',
            'ENACH_PENDING': 'ENACH_PENDING',
            'ENACH_ACTIVE': 'ENACH_ACTIVE',
            'SENT_TO_ACCOUNTS': 'SENT_TO_ACCOUNTS',
            'DISBURSEMENT_PENDING': 'SENT_TO_ACCOUNTS',
            'DISBURSED': 'DISBURSED',
            'REJECTED': 'REJECTED',
            'CLOSED': 'CLOSED'
        };
        const upper = String(newStatus || '').toUpperCase().trim();
        if (statusMap[newStatus]) {
            validStatus = statusMap[newStatus];
        } else if (statusMap[upper]) {
            validStatus = statusMap[upper];
        }

        await db_1.default.query(
            'UPDATE leads SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [validStatus, appId]
        );

        // Record status transition in panel_logs
        try {
            await db_1.default.query(
                `INSERT INTO panel_logs (
                    lead_id, panel_user_id, panel_name, action, old_status, new_status, remarks
                ) VALUES (?, ?, 'TELECALLER', 'STATUS_CHANGE', ?, ?, ?)`,
                [appId, changedBy || null, oldStatus, validStatus, remarks || `Status changed to ${validStatus}`]
            );
        } catch (_) {}

        // Send rejection email if status changed to REJECTED
        if (validStatus === 'REJECTED' && oldStatus !== 'REJECTED') {
            try {
                const [leadRows] = await db_1.default.query(
                    'SELECT l.*, u.email as user_email, u.name as user_name, u.first_name, u.last_name FROM leads l LEFT JOIN users u ON l.user_id = u.id WHERE l.id = ? LIMIT 1',
                    [appId]
                );
                if (leadRows && leadRows.length > 0) {
                    const l = leadRows[0];
                    const userEmail = l.email || l.user_email;
                    if (userEmail) {
                        const customerName = l.name || l.user_name || l.first_name || 'Applicant';
                        const appNumber = l.lead_number || `FL-${String(appId).padStart(6, '0')}`;
                        const reqAmount = l.loan_amount || 50000;
                        const appDate = l.created_at ? new Date(l.created_at).toLocaleDateString('en-IN') : null;
                        (0, emailService_1.sendApplicationRejectionEmail)(userEmail, appNumber, customerName, reqAmount, appDate, null).then(sent => {
                            console.log(`[ApplicationModel Rejection Email] 📧 Dispatched to ${userEmail} for #${appId} (Result: ${sent})`);
                        }).catch(err => {
                            console.warn('[ApplicationModel Rejection Email Error]:', err.message);
                        });
                    }
                }
            } catch (err) {
                console.warn('[ApplicationModel Rejection Email Query Error]:', err.message);
            }
        }

        return true;
    }

    /**
     * Record status transition
     */
    static async addStatusHistory(appId, fromStatus, toStatus, changedBy, remarks) {
        try {
            await db_1.default.query(
                `INSERT INTO panel_logs (
                    lead_id, panel_user_id, panel_name, action, old_status, new_status, remarks
                ) VALUES (?, ?, 'TELECALLER', 'STATUS_HISTORY', ?, ?, ?)`,
                [appId, changedBy || null, fromStatus || null, toStatus || 'UPDATED', remarks || null]
            );
        } catch (_) {}
    }

    /**
     * Get status history for an application/lead from panel_logs
     */
    static async getStatusHistory(appId) {
        const [rows] = await db_1.default.query(
            `SELECT pl.*, pu.name as changed_by_name, pl.old_status as from_status, pl.new_status as to_status
             FROM panel_logs pl
             LEFT JOIN panel_users pu ON pl.panel_user_id = pu.id
             WHERE pl.lead_id = ?
             ORDER BY pl.created_at DESC`,
            [appId]
        );
        return rows;
    }

    /**
     * Assign staff to lead
     */
    static async assignDepartment(appId, department, assignedTo, assignedBy = null, reason = null) {
        await db_1.default.query('UPDATE leads SET assigned_to = ? WHERE id = ?', [assignedTo || null, appId]);
        try {
            await db_1.default.query(
                `INSERT INTO panel_notes (lead_id, panel_user_id, panel_name, user_name, note)
                 VALUES (?, ?, ?, 'System', ?)`,
                [appId, assignedBy || null, department || 'ADMIN', reason || `Assigned to staff ID ${assignedTo}`]
            );
        } catch (_) {}
        return appId;
    }

    /**
     * Add note to lead in panel_notes
     */
    static async addNote(appId, userId, department, note) {
        let staffName = 'Staff';
        if (userId) {
            try {
                const [uRows] = await db_1.default.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [userId]);
                if (uRows.length > 0) staffName = uRows[0].name;
            } catch (_) {}
        }

        const validPanels = ['ADMIN', 'TELECALLER', 'FCU', 'CREDIT', 'COLLECTION', 'OPERATIONS'];
        const pName = validPanels.includes(String(department).toUpperCase()) ? String(department).toUpperCase() : 'TELECALLER';

        const [result] = await db_1.default.query(
            `INSERT INTO panel_notes (
                lead_id, panel_user_id, panel_name, user_name, note
            ) VALUES (?, ?, ?, ?, ?)`,
            [appId, userId || null, pName, staffName, note || '']
        );
        return result.insertId;
    }

    /**
     * Get notes for an application/lead from panel_notes
     */
    static async getNotes(appId, panelName = null) {
        const cleanId = String(appId || '').replace(/\D/g, '');
        let query = `
            SELECT pn.*, pn.user_name as user_name, pn.created_at as created_at
            FROM panel_notes pn
            WHERE (pn.lead_id = ? OR (? != '' AND pn.lead_id = ?))
              AND pn.note IS NOT NULL AND TRIM(pn.note) != ''
        `;
        const params = [appId, cleanId, cleanId || 0];

        if (panelName) {
            query += ` AND (pn.panel_name = ? OR pn.panel_name IS NULL)`;
            params.push(String(panelName).toUpperCase());
        }

        query += ` ORDER BY pn.created_at DESC`;

        const [rows] = await db_1.default.query(query, params);
        return rows
            .filter(r => {
                const noteText = String(r.note || '').trim();
                // Never return automated system logs in user notes
                if (noteText.startsWith('RM ') && noteText.includes('updated lead fields:')) return false;
                if (noteText.startsWith('Bank Account Details:')) return false;
                if (noteText.startsWith('Assigned to staff') || noteText.startsWith('Assigned lead')) return false;
                if (noteText.includes('by Credit Manager from CAM')) return false;
                if (noteText.startsWith('Automated verification')) return false;
                return true;
            })
            .map(r => ({
                id: r.id,
                lead_id: r.lead_id,
                leadId: r.lead_id,
                panel_user_id: r.panel_user_id,
                panel_name: r.panel_name,
                user_name: r.user_name,
                userName: r.user_name,
                note: r.note,
                text: r.note,
                created_at: r.created_at,
                createdAt: r.created_at,
                created_on: r.created_at ? new Date(r.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '',
                createdOn: r.created_at ? new Date(r.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
            }));
    }

    /**
     * Create a Reloan (Routes directly to SENT_TO_CREDIT, stores in reloans table, avoids lead duplicate)
     */
    static async createReloanLead(customerId, reloanData = {}) {
        const { ReloanModel } = require('./ReloanModel');
        return await ReloanModel.applyReloan(customerId, reloanData);
    }
}

exports.ApplicationModel = ApplicationModel;

