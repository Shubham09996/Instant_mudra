"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TelecallerLeadModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const emailService_1 = require("../../utils/emailService");
const creditReportHelper_1 = require("../../utils/creditReportHelper");
class TelecallerLeadModel {
    /**
     * Get all leads for telecaller dashboard
     */
    static async getLeads(telecallerInfo, referralCode, isAdmin = false) {
        const conditions = [];
        const queryParams = [];
        let telecallerId = null;
        let telecallerName = '';
        let telecallerEmail = '';
        let telecallerRole = '';
        let branchId = null;
        if (typeof telecallerInfo === 'object' && telecallerInfo !== null) {
            telecallerId = telecallerInfo.id || telecallerInfo.userId || telecallerInfo.telecallerId || null;
            telecallerName = String(telecallerInfo.name || telecallerInfo.fullName || telecallerInfo.username || '').trim();
            telecallerEmail = String(telecallerInfo.email || '').trim().toLowerCase();
            telecallerRole = String(telecallerInfo.role || telecallerInfo.role_name || '').trim().toUpperCase();
            branchId = telecallerInfo.branch_id || telecallerInfo.branchId || null;
        }
        else if (typeof telecallerInfo === 'string' || typeof telecallerInfo === 'number') {
            const str = String(telecallerInfo).trim();
            if (/^\d+$/.test(str)) {
                telecallerId = parseInt(str, 10);
            }
            else {
                telecallerName = str;
            }
        }
        // Auto-resolve missing name, id, role or branch from database
        if (!telecallerRole || (!telecallerId && telecallerName) || (!telecallerName && telecallerId) || (!telecallerId && telecallerEmail)) {
            try {
                const [pUsers] = await db_1.default.query('SELECT id, name, email, role, branch_id FROM panel_users WHERE (id = ? AND ? > 0) OR (name = ? AND ? != "") OR (email = ? AND ? != "") LIMIT 1', [telecallerId || 0, telecallerId || 0, telecallerName || '', telecallerName || '', telecallerEmail || '', telecallerEmail || '']);
                if (pUsers && pUsers.length > 0) {
                    if (!telecallerId)
                        telecallerId = pUsers[0].id;
                    if (!telecallerName)
                        telecallerName = pUsers[0].name;
                    if (!telecallerEmail)
                        telecallerEmail = pUsers[0].email;
                    if (!telecallerRole && pUsers[0].role)
                        telecallerRole = String(pUsers[0].role).trim().toUpperCase();
                    if (!branchId && pUsers[0].branch_id)
                        branchId = pUsers[0].branch_id;
                }
            }
            catch (_) { }
        }
        if (referralCode) {
            conditions.push('(l.source_reference = ? OR l.dsa_code = ?)');
            queryParams.push(referralCode, referralCode);
        }
        if (!isAdmin) {
            if (telecallerRole === 'TEAM_LEADER' || telecallerRole === 'TL' || telecallerRole === 'RM_TL' || telecallerRole === 'TELECALLER_TL') {
                // RM Team Leader Scoping:
                // TL sees:
                // 1) Leads directly assigned to this TL (l.team_leader_id = TL.id) - includes newly onboarded unassigned leads!
                // 2) Leads assigned to telecallers/RMs under this TL's team
                // 3) Leads directly assigned to or touched by this TL
                // 4) Any unassigned, unrouted leads in this branch/pool awaiting TL allocation
                conditions.push(`(
                    l.team_leader_id = ? 
                    OR l.team_leader_id = CAST(? AS CHAR) 
                    OR l.assigned_to = ? 
                    OR l.assigned_to = CAST(? AS CHAR) 
                    OR l.assigned_to IN (SELECT id FROM panel_users WHERE team_leader_id = ?)
                    OR EXISTS (SELECT 1 FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND tpl.panel_user_id = ?)
                    OR (
                        (l.team_leader_id IS NULL OR TRIM(l.team_leader_id) = '' OR l.team_leader_id = '0')
                        AND (l.assigned_to IS NULL OR TRIM(l.assigned_to) = '' OR l.assigned_to = '0' OR LOWER(TRIM(l.assigned_to)) = 'unassigned')
                        AND (? IS NULL OR l.branch_id = ? OR l.branch_id IS NULL OR l.branch_id = 0)
                    )
                )`);
                queryParams.push(telecallerId, telecallerId, telecallerId, telecallerId, telecallerId, telecallerId, branchId || null, branchId || null);
            }
            else if ((telecallerRole === 'BRANCH_MANAGER' || telecallerRole === 'BM') && branchId) {
                // Branch Manager Scoping
                conditions.push(`(l.branch_id = ? OR l.branch_manager_id = ?)`);
                queryParams.push(branchId, telecallerId);
            }
            else {
                // Telecaller / RM Scoping:
                // STRICT ISOLATION: An RM ONLY sees leads explicitly assigned to them by Team Leader.
                // Unassigned leads NEVER go to RMs / Agent CRM - they route exclusively to RM Team Leader for manual allocation.
                const isLeadAssignedClause = `(l.assigned_to IS NOT NULL AND TRIM(CAST(l.assigned_to AS CHAR)) != '' AND TRIM(CAST(l.assigned_to AS CHAR)) != '0' AND LOWER(TRIM(CAST(l.assigned_to AS CHAR))) != 'unassigned')`;
                const matchParts = [];
                const matchParams = [];
                if (telecallerId) {
                    matchParts.push(`(${isLeadAssignedClause} AND (l.assigned_to = ? OR l.assigned_to = CAST(? AS CHAR)))`);
                    matchParams.push(telecallerId, telecallerId);
                }
                if (telecallerName) {
                    matchParts.push(`(${isLeadAssignedClause} AND l.assigned_to = ?)`);
                    matchParams.push(telecallerName);
                }
                if (telecallerName) {
                    matchParts.push(`(${isLeadAssignedClause} AND l.source = 'Telecaller Referral' AND l.source_reference = ?)`);
                    matchParams.push(telecallerName);
                }
                if (matchParts.length > 0) {
                    conditions.push(`(${matchParts.join(' OR ')})`);
                    queryParams.push(...matchParams);
                }
                else {
                    conditions.push('1 = 0');
                }
            }
        }
        // Incomplete / Half-filled onboarding leads MUST NEVER reach Telecallers or Team Leaders
        conditions.push("l.status != 'ONBOARDING_PENDING'");
        conditions.push("(u.id IS NULL OR u.onboarding_completed = 1 OR l.status NOT IN ('DRAFT', 'ONBOARDING_PENDING'))");
        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const [rows] = await db_1.default.query(`
            SELECT 
                l.id,
                l.id as lead_id,
                l.lead_number,
                l.lead_number as leadId,
                COALESCE(l.application_no, CONCAT('APP-', l.id)) as application_no,
                COALESCE(l.application_no, CONCAT('APP-', l.id)) as applicationNo,
                COALESCE(l.lead_reference_no, CONCAT('BLP1MP0', l.id)) as lead_reference_no,
                COALESCE(l.lead_reference_no, CONCAT('BLP1MP0', l.id)) as leadReferenceNo,
                l.source as lead_source,
                COALESCE(NULLIF(l.status, ''), 'NEW_LEAD') as lead_status,
                COALESCE(NULLIF(l.status, ''), 'NEW_LEAD') as application_status,
                COALESCE(NULLIF(l.status, ''), 'NEW_LEAD') as status,
                l.priority,
                l.is_reloan,
                l.reloan_cycle,
                l.reloan_amount,
                l.previous_loan_id,
                COALESCE(
                    CASE 
                        WHEN UPPER(COALESCE(l.status, '')) IN ('CLOSED', 'DISBURSED', 'SETTLED', 'ACTIVE', 'SANCTIONED', 'APPROVED') 
                             OR UPPER(COALESCE(ln.status, '')) IN ('CLOSED', 'DISBURSED', 'SETTLED', 'ACTIVE', 'SANCTIONED', 'APPROVED')
                             OR (ln.id IS NOT NULL AND ln.principal_amount > 0)
                        THEN COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount)
                        ELSE l.requested_amount
                    END,
                    l.requested_amount,
                    0
                ) as loanAmount,
                COALESCE(l.requested_amount, 0) as requested_amount,
                COALESCE(l.requested_amount, 0) as app_requested_amount,
                COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount, 0) as approved_amount,
                CASE 
                    WHEN UPPER(COALESCE(l.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID') 
                      OR UPPER(COALESCE(ln.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID')
                    THEN COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount, 0)
                    ELSE 0
                END as disbursed_amount,
                CASE 
                    WHEN UPPER(COALESCE(l.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID') 
                      OR UPPER(COALESCE(ln.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID')
                    THEN COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount, 0)
                    ELSE 0
                END as disbursed,
                l.loan_purpose,
                l.existing_loan,
                l.notes,
                l.rejection_reason,
                l.rejected_by,
                l.rejected_at,
                l.is_viewed,
                l.viewed_at,
                DATE_FORMAT(l.created_at, '%d-%m-%Y') as receivedOn,
                DATE_FORMAT(l.created_at, '%d-%m-%Y') as appliedOn,
                l.created_at as raw_created_at,
                COALESCE(u.id, l.user_id) as customer_id,
                COALESCE(u.id, l.user_id) as user_id,
                CASE 
                    WHEN u.name IS NOT NULL AND u.name != '' AND u.name != 'Applicant' THEN u.name 
                    WHEN l.name IS NOT NULL AND l.name != '' AND l.name != 'Applicant' THEN l.name 
                    ELSE 'Applicant' 
                END as name,
                COALESCE(u.first_name, SUBSTRING_INDEX(COALESCE(u.name, l.name, 'Applicant'), ' ', 1)) as first_name,
                COALESCE(u.last_name, CASE WHEN INSTR(COALESCE(u.name, l.name, ''), ' ') > 0 THEN SUBSTRING(COALESCE(u.name, l.name, ''), INSTR(COALESCE(u.name, l.name, ''), ' ') + 1) ELSE '' END) as last_name,
                u.gender,
                COALESCE(DATE_FORMAT(u.date_of_birth, '%d-%m-%Y'), DATE_FORMAT(u.date_of_birth, '%Y-%m-%d')) as dob,
                u.date_of_birth,
                COALESCE(u.mobile_number, u.phone, l.mobile) as mobile,
                COALESCE(u.mobile_number, u.phone, l.mobile) as phone,
                COALESCE(u.alternate_mobile, l.alternate_mobile, '') as alternate_mobile,
                COALESCE(u.alternate_mobile, l.alternate_mobile, '') as alternateMobile,
                COALESCE(u.is_whatsapp, l.is_whatsapp, 1) as is_whatsapp,
                COALESCE(u.is_whatsapp, l.is_whatsapp, 1) as isWhatsapp,
                COALESCE(u.whatsapp_number, l.whatsapp_number, u.alternate_mobile, l.alternate_mobile, '') as whatsapp_number,
                COALESCE(u.whatsapp_number, l.whatsapp_number, u.alternate_mobile, l.alternate_mobile, '') as whatsappNumber,
                COALESCE(u.email, l.email) as email,
                COALESCE(NULLIF(TRIM(u.pan_number), ''), NULLIF(TRIM(l.pan_number), '')) as pan_number,
                COALESCE(u.aadhaar_number, '') as aadhaar_number,
                COALESCE(RIGHT(u.aadhaar_number, 4), '') as aadhaar_last4,
                u.city,
                u.state,
                u.pincode,
                u.current_address,
                u.current_address as address,
                u.address_line2,
                COALESCE(l.work_address, u.work_address, '') as work_address,
                COALESCE(l.work_address, u.work_address, '') as office_address,
                COALESCE(l.work_address, u.work_address, '') as officeAddress,
                COALESCE(l.work_address, u.work_address, '') as workplace_address,
                COALESCE(l.work_address, u.work_address, '') as employer_address,
                COALESCE(l.work_city, u.work_city, '') as work_city,
                COALESCE(l.work_city, u.work_city, '') as office_city,
                COALESCE(l.work_city, u.work_city, '') as officeCity,
                COALESCE(l.work_state, u.work_state, '') as work_state,
                COALESCE(l.work_state, u.work_state, '') as office_state,
                COALESCE(l.work_state, u.work_state, '') as officeState,
                COALESCE(l.work_pincode, u.work_pincode, '') as work_pincode,
                COALESCE(l.work_pincode, u.work_pincode, '') as office_pincode,
                COALESCE(l.work_pincode, u.work_pincode, '') as officePincode,
                u.employment_type,
                COALESCE(u.employer_name, '') as company_name,
                COALESCE(u.employer_name, '') as employer_name,
                u.company_type,
                u.industry,
                u.designation,
                u.employed_since,
                u.official_email,
                u.official_email as corporateEmail,
                u.salary_date,
                u.salary_mode,
                COALESCE(u.monthly_income, l.monthly_income, 0) as monthly_income,
                COALESCE(u.monthly_income, l.monthly_income, 0) as salary,
                COALESCE(u.monthly_income, l.monthly_income, 0) as income,
                u.bank_name,
                u.account_number,
                u.account_number as bank_account_number,
                u.ifsc_code,
                u.ifsc_code as bank_ifsc,
                u.account_holder_name,
                u.account_holder_name as bank_account_name,
                u.branch_name,
                u.branch_name as bank_branch,
                u.account_type,
                u.account_type as bank_account_type,
                u.father_name,
                u.mother_name,
                u.marital_status,
                u.religion,
                u.education,
                u.residence_type,
                u.residence_since,
                u.uan,
                u.pan_data,
                u.aadhaar_data,
                u.aadhaar_name,
                u.care_of,
                NULL as aadhaar_verified_on,
                u.uan_data,
                u.selfie_url,
                u.selfie_url as selfie_path,
                u.latitude,
                u.longitude,
                u.mobile_prefill_data,
                u.reference1_name,
                u.reference1_phone,
                u.reference1_relation,
                u.reference1_dob,
                u.reference1_age,
                u.reference1_gender,
                u.reference1_pan,
                u.reference1_email,
                u.reference1_address,
                u.reference1_loan_id,
                u.reference1_score,
                u.reference1_api_response,
                u.reference1_status,
                u.reference2_name,
                u.reference2_phone,
                u.reference2_relation,
                u.reference2_dob,
                u.reference2_age,
                u.reference2_gender,
                u.reference2_pan,
                u.reference2_email,
                u.reference2_address,
                u.reference2_loan_id,
                u.reference2_score,
                u.reference2_api_response,
                u.reference2_status,
                u.reference3_name,
                u.reference3_phone,
                u.reference3_relation,
                u.reference3_dob,
                u.reference3_age,
                u.reference3_gender,
                u.reference3_pan,
                u.reference3_email,
                u.reference3_address,
                u.reference3_loan_id,
                u.reference3_score,
                u.reference3_api_response,
                u.reference3_status,
                u.reference4_name,
                u.reference4_phone,
                u.reference4_relation,
                u.reference4_dob,
                u.reference4_age,
                u.reference4_gender,
                u.reference4_pan,
                u.reference4_email,
                u.reference4_address,
                u.reference4_loan_id,
                u.reference4_score,
                u.reference4_api_response,
                u.reference4_status,
                u.status as user_status,
                COALESCE(u.face_match_score, l.face_match_score, fmd.match_score) as face_match_score,
                COALESCE(u.face_match_status, l.face_match_status, fmd.match_status) as face_match_status,
                COALESCE(u.face_match_confidence, l.face_match_confidence, fmd.confidence) as face_match_confidence,
                COALESCE(u.face_match_details, fmd.analysis_json) as face_match_details,
                COALESCE(crd.cibil_score, l.cibil_score) as cibil_score,
                COALESCE(crd.crif_score, l.crif_score) as crif_score,
                COALESCE(crd.experian_score, l.experian_score) as experian_score,
                COALESCE(crd.cibil_pdf_url, CASE WHEN UPPER(COALESCE(crd.bureau, '')) NOT IN ('CRIF', 'EXPERIAN') THEN COALESCE(crd.report_url, crd.report_pdf_path) ELSE NULL END, l.cibil_pdf_url) as cibil_pdf_url,
                COALESCE(crd.cibil_pdf_url, CASE WHEN UPPER(COALESCE(crd.bureau, '')) NOT IN ('CRIF', 'EXPERIAN') THEN COALESCE(crd.report_url, crd.report_pdf_path) ELSE NULL END, l.cibil_pdf_url) as report_url,
                COALESCE(crd.crif_pdf_url, l.crif_pdf_url) as crif_pdf_url,
                COALESCE(crd.experian_pdf_url, l.experian_pdf_url) as experian_pdf_url,
                crd.cibil_report_date,
                crd.crif_report_date,
                crd.experian_report_date,
                crd.crif_total_accounts,
                crd.crif_active_accounts,
                crd.crif_data,
                crd.experian_total_accounts,
                crd.experian_active_accounts,
                crd.experian_data,
                crd.ai_summary,
                crd.ai_key_factors,
                crd.ai_dpd_analysis,
                crd.ai_active_loans,
                crd.ai_closed_loans,
                crd.ai_score_interpretation,
                crd.ai_score_date,
                crd.ai_risk_flag,
                crd.ai_severity,
                crd.ai_explanation,
                crd.total_accounts,
                crd.active_accounts,
                crd.closed_accounts,
                crd.report_data,
                NULL as crd_api_response,
                COALESCE(u.device_model, '') as device_model,
                COALESCE(u.device_type, '') as device_type,
                COALESCE(u.browser, '') as browser,
                COALESCE(u.ip_address, '') as ip_address,
                COALESCE(u.user_agent, '') as user_agent,
                l.loan_id as loan_id,
                l.loan_id as loan_account_number,
                (CASE WHEN u.account_number IS NOT NULL AND u.account_number != '' THEN 1 ELSE 0 END) as bank_verified,
                ln.disbursement_date,
                ln.maturity_date,
                l.id as application_id,
                l.lead_number as application_number,
                l.source,
                l.campaign,
                l.source_reference,
                l.dsa_code,
                l.dsa_id,
                COALESCE(pu_dsa.name, pu_dsa.agency_name) as dsa_name,
                cam.appraised_obligations,
                cam.end_use,
                l.team_leader_id,
                NULL as team_leader_name,
                NULL as branch_manager_name,
                NULL as credit_officer_name,
                NULL as sanction_officer_name,
                NULL as assigned_agent_name,
                l.assigned_to,
                l.assigned_to as telecaller_id,
                l.branch_manager_id,
                l.team_member_id,
                l.created_by_user_id,
                l.credit_assigned_to,
                l.credit_manager_id,
                l.sanction_assigned_to,
                l.sanction_manager_id,
                l.fi_assigned_to,
                l.FC_agent,
                l.collection_agent
            FROM leads l
            LEFT JOIN users u ON l.user_id = u.id
            LEFT JOIN panel_users pu_dsa ON (l.dsa_id = pu_dsa.id OR l.dsa_code = pu_dsa.dsa_code OR l.dsa_code = pu_dsa.referral_code)
            LEFT JOIN cam_details cam ON cam.lead_id = l.id
            LEFT JOIN face_match_details fmd ON fmd.lead_id = l.id
            LEFT JOIN credit_report_details crd ON crd.id = (
                SELECT c.id FROM credit_report_details c
                WHERE (
                    (COALESCE(l.user_id, u.id) IS NOT NULL AND COALESCE(l.user_id, u.id) > 0 AND c.user_id = COALESCE(l.user_id, u.id))
                    OR (c.lead_id = l.id AND (c.user_id IS NULL OR c.user_id = 0 OR COALESCE(l.user_id, u.id) IS NULL OR COALESCE(l.user_id, u.id) = 0))
                )
                ORDER BY (c.lead_id = l.id AND c.user_id = COALESCE(l.user_id, u.id)) DESC, (c.lead_id = l.id) DESC, c.updated_at DESC, c.id DESC
                LIMIT 1
            )
            LEFT JOIN loans ln ON ln.lead_id = l.id
            ${whereClause}
            ORDER BY l.created_at DESC
        `, queryParams);
        const uniqueRows = Array.from(new Map((rows || []).map(r => [r.id, r])).values());
        try {
            const [pUsers] = await db_1.default.query('SELECT id, name, role FROM panel_users');
            const isTcRole = (r) => ['TELECALLER', 'TELLECALLER', 'RM', 'CALLER', 'RELATIONSHIP'].some(k => String(r || '').toUpperCase().includes(k));
            const isCrRole = (r) => ['CREDIT', 'UNDERWRITER'].some(k => String(r || '').toUpperCase().includes(k));
            const isAccRole = (r) => ['ACCOUNT', 'OPERATIONS', 'DISBURS', 'PAYOUT'].some(k => String(r || '').toUpperCase().includes(k));
            const uMap = new Map((pUsers || []).map(u => [Number(u.id), u]));
            const tcById = new Map((pUsers || []).filter(u => isTcRole(u.role)).map(u => [Number(u.id), u.name]));
            const tcByName = new Map((pUsers || []).filter(u => isTcRole(u.role)).map(u => [String(u.name || '').trim().toLowerCase(), u]));
            const leadIds = uniqueRows.map(r => r.id).filter(Boolean);
            const tcLogByLead = new Map();
            if (leadIds.length > 0) {
                const placeholders = leadIds.map(() => '?').join(',');
                const [tcLogs] = await db_1.default.query(`SELECT lead_id, panel_user_id, user_name FROM telecaller_panel_logs
                     WHERE lead_id IN (${placeholders}) AND user_name IS NOT NULL AND user_name != '' AND user_name NOT IN ('System', 'Admin')
                     ORDER BY (action = 'STATUS_UPDATE' AND new_status = 'SENT_TO_CREDIT') DESC, id DESC`, leadIds).catch(() => [[]]);
                for (const tl of (tcLogs || [])) {
                    if (tcLogByLead.has(tl.lead_id))
                        continue;
                    const byId = tl.panel_user_id ? uMap.get(Number(tl.panel_user_id)) : null;
                    const byName = tl.user_name ? tcByName.get(String(tl.user_name).trim().toLowerCase()) : null;
                    if (byId && isTcRole(byId.role)) {
                        tcLogByLead.set(tl.lead_id, { id: byId.id, name: byId.name });
                    }
                    else if (byName) {
                        tcLogByLead.set(tl.lead_id, { id: byName.id, name: byName.name });
                    }
                }
            }
            uniqueRows.forEach(l => {
                const rawSt = String(l.status || '').toUpperCase();
                const isDisb = ['DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID', 'SENT_TO_ACCOUNTS', 'DISBURSEMENT_IN_PROCESS'].includes(rawSt);
                const crId = Number(l.credit_assigned_to || l.credit_manager_id);
                const crUser = crId ? uMap.get(crId) : null;
                let crName = l.credit_officer_name || ((crUser && isCrRole(crUser.role)) ? crUser.name : 'Unassigned');
                if ((!crName || crName === 'Unassigned') && l.reviewed_by) {
                    const cleanRev = String(l.reviewed_by).replace(/^Credit Manager:\s*/i, '').trim();
                    const revUser = cleanRev ? (uMap.get(Number(cleanRev)) || (pUsers || []).find(u => String(u.name || '').trim().toLowerCase() === cleanRev.toLowerCase())) : null;
                    if (cleanRev && cleanRev !== 'Unassigned' && (!revUser || isCrRole(revUser.role)))
                        crName = revUser ? revUser.name : cleanRev;
                }
                const fiId = Number(l.fi_assigned_to);
                const fiUser = fiId ? uMap.get(fiId) : null;
                const fiName = fiUser ? fiUser.name : (l.FC_agent && String(l.FC_agent).trim() !== '' && String(l.FC_agent).trim() !== 'Unassigned' ? String(l.FC_agent).trim() : 'Unassigned');
                const rmId = Number(l.assigned_to);
                const rmUser = rmId ? uMap.get(rmId) : (l.assigned_to ? (pUsers || []).find(u => String(u.name || '').trim().toLowerCase() === String(l.assigned_to).trim().toLowerCase()) : null);
                let rmName = 'Unassigned';
                if (l.assigned_agent_name && l.assigned_agent_name !== 'Unassigned') {
                    rmName = l.assigned_agent_name;
                }
                else if (rmUser && isTcRole(rmUser.role)) {
                    rmName = rmUser.name;
                }
                else if (rmId && tcById.has(rmId)) {
                    rmName = tcById.get(rmId);
                }
                else if (tcLogByLead.has(l.id)) {
                    rmName = tcLogByLead.get(l.id).name;
                }
                const tlUser = l.team_leader_id ? uMap.get(Number(l.team_leader_id)) : null;
                const bmUser = l.branch_manager_id ? uMap.get(Number(l.branch_manager_id)) : null;
                const saId = Number(l.sanction_assigned_to || l.sanction_manager_id);
                const saUser = saId ? uMap.get(saId) : null;
                const tlName = l.team_leader_name || (tlUser ? tlUser.name : 'Unassigned');
                const bmName = l.branch_manager_name || (bmUser ? bmUser.name : 'Unassigned');
                const saName = l.sanction_officer_name || (saUser ? saUser.name : 'Unassigned');
                const accUser = rmId ? uMap.get(rmId) : null;
                const accName = (accUser && isAccRole(accUser.role)) ? accUser.name : (isDisb ? 'Accounts Desk (Disbursed)' : 'Pending Disbursal');
                const colName = (l.collection_agent && String(l.collection_agent).trim() !== '' && String(l.collection_agent).trim().toLowerCase() !== 'null' && String(l.collection_agent).trim() !== 'unassigned') ? String(l.collection_agent).trim() : 'Unassigned';
                l.credit_officer_name = crName;
                l.fcu_officer_name = fiName;
                l.accounts_officer_name = accName;
                l.collection_officer_name = colName;
                l.rm_name = rmName;
                l.assigned_agent_name = rmName;
                l.team_leader_name = tlName;
                l.branch_manager_name = bmName;
                l.manager_name = bmName;
                l.sanction_officer_name = saName;
                l.officers = {
                    rm: rmName,
                    telecaller: rmName,
                    credit: crName,
                    teamLeader: tlName,
                    manager: bmName,
                    sanction: saName,
                    fcu: fiName,
                    accounts: accName,
                    collection: colName
                };
            });
        }
        catch (_) { }
        // Batch Rejection History & 45-Day Cooling Re-application Mapping (Batch-optimized)
        try {
            if (uniqueRows.length > 0) {
                const userIds = [...new Set(uniqueRows.map(l => l.user_id).filter(Boolean))];
                const mobiles = [...new Set(uniqueRows.map(l => (l.mobile || '').replace(/\D/g, '').slice(-10)).filter(m => m.length === 10))];
                const pans = [...new Set(uniqueRows.map(l => (l.pan_number || '').trim().toUpperCase()).filter(p => p.length === 10))];
                const whereClauses = [];
                const whereParams = [];
                if (userIds.length > 0) {
                    whereClauses.push(`user_id IN (${userIds.map(() => '?').join(',')})`);
                    whereParams.push(...userIds);
                }
                if (mobiles.length > 0) {
                    whereClauses.push(`RIGHT(mobile, 10) IN (${mobiles.map(() => '?').join(',')})`);
                    whereParams.push(...mobiles);
                }
                if (pans.length > 0) {
                    whereClauses.push(`UPPER(pan_number) IN (${pans.map(() => '?').join(',')})`);
                    whereParams.push(...pans);
                }
                if (whereClauses.length > 0) {
                    const [allRejectedRows] = await db_1.default.query(`
                        SELECT id, lead_number, user_id, RIGHT(mobile, 10) as mobile_10, UPPER(pan_number) as pan_clean,
                               rejection_reason, rejected_by, rejected_at, created_at, updated_at
                        FROM leads
                        WHERE status = 'REJECTED' AND (${whereClauses.join(' OR ')})
                        ORDER BY COALESCE(rejected_at, updated_at, created_at) DESC
                    `, whereParams);
                    const rejByUserId = new Map();
                    const rejByMobile = new Map();
                    const rejByPan = new Map();
                    for (const r of (allRejectedRows || [])) {
                        if (r.user_id && !rejByUserId.has(Number(r.user_id)))
                            rejByUserId.set(Number(r.user_id), r);
                        if (r.mobile_10 && !rejByMobile.has(r.mobile_10))
                            rejByMobile.set(r.mobile_10, r);
                        if (r.pan_clean && !rejByPan.has(r.pan_clean))
                            rejByPan.set(r.pan_clean, r);
                    }
                    uniqueRows.forEach(l => {
                        const curId = Number(l.id);
                        const uId = l.user_id ? Number(l.user_id) : null;
                        const mob = (l.mobile || '').replace(/\D/g, '').slice(-10);
                        const pan = (l.pan_number || '').trim().toUpperCase();
                        // If this lead itself is marked REJECTED
                        if (String(l.status || '').toUpperCase() === 'REJECTED') {
                            const rejTime = new Date(l.rejected_at || l.updated_at || l.created_at).getTime();
                            const days = Math.floor((Date.now() - rejTime) / (1000 * 60 * 60 * 24));
                            l.days_since_rejection = days;
                            l.is_cooling_completed = days >= 45;
                            return;
                        }
                        // Check if applicant was previously rejected on a different lead
                        const prev = (uId && rejByUserId.get(uId)?.id !== curId && rejByUserId.get(uId)) ||
                            (mob && rejByMobile.get(mob)?.id !== curId && rejByMobile.get(mob)) ||
                            (pan && rejByPan.get(pan)?.id !== curId && rejByPan.get(pan));
                        if (prev && Number(prev.id) !== curId) {
                            const prevTime = new Date(prev.rejected_at || prev.updated_at || prev.created_at).getTime();
                            const days = Math.floor((Date.now() - prevTime) / (1000 * 60 * 60 * 24));
                            l.is_cooling_reapplied = true;
                            l.cooling_fulfilled = days >= 45;
                            l.days_since_rejection = days;
                            l.previous_rejection_reason = prev.rejection_reason || 'Declined under credit underwriting criteria';
                            l.previous_rejected_by = prev.rejected_by || 'Credit Officer';
                            l.previous_rejected_at = prev.rejected_at || prev.updated_at || prev.created_at;
                            l.previous_lead_number = prev.lead_number;
                            l.previous_rejection = {
                                id: prev.id,
                                lead_number: prev.lead_number,
                                rejection_reason: prev.rejection_reason,
                                rejected_by: prev.rejected_by,
                                rejected_at: prev.rejected_at || prev.updated_at,
                                days_since_rejection: days,
                                cooling_fulfilled: days >= 45
                            };
                        }
                    });
                }
            }
        }
        catch (batchRejErr) {
            console.warn('[getLeads] batch rejection history mapping warning:', batchRejErr?.message);
        }
        return uniqueRows;
    }
    /**
     * Get single lead by Identifier (ID, lead_number, or mobile)
     */
    static async getLeadById(identifier) {
        const clean = String(identifier || '').trim();
        const cleanMobile = clean.replace(/\D/g, '').slice(-10);
        const cleanDigits = clean.replace(/\D/g, '');
        const cleanUpper = clean.toUpperCase();
        const altLead1 = cleanDigits ? `LEAD-${cleanDigits}` : clean;
        const altLead2 = cleanDigits ? `GP-LEAD-${cleanDigits}` : clean;
        const altApp = cleanDigits ? `APP-${cleanDigits}` : clean;
        let [rows] = await db_1.default.query(`
            SELECT 
                l.id,
                l.id as lead_id,
                l.lead_number,
                l.lead_number as leadId,
                COALESCE(l.application_no, CONCAT('APP-', l.id)) as application_no,
                COALESCE(l.application_no, CONCAT('APP-', l.id)) as applicationNo,
                COALESCE(l.lead_reference_no, CONCAT('BLP1MP0', l.id)) as lead_reference_no,
                COALESCE(l.lead_reference_no, CONCAT('BLP1MP0', l.id)) as leadReferenceNo,
                l.source as lead_source,
                COALESCE(NULLIF(l.status, ''), 'NEW_LEAD') as lead_status,
                COALESCE(NULLIF(l.status, ''), 'NEW_LEAD') as application_status,
                COALESCE(NULLIF(l.status, ''), 'NEW_LEAD') as status,
                l.priority,
                l.is_reloan,
                l.reloan_cycle,
                l.reloan_amount,
                l.previous_loan_id,
                COALESCE(
                    CASE 
                        WHEN UPPER(COALESCE(l.status, '')) IN ('CLOSED', 'DISBURSED', 'SETTLED', 'ACTIVE', 'SANCTIONED', 'APPROVED') 
                             OR UPPER(COALESCE(ln.status, '')) IN ('CLOSED', 'DISBURSED', 'SETTLED', 'ACTIVE', 'SANCTIONED', 'APPROVED')
                             OR (ln.id IS NOT NULL AND ln.principal_amount > 0)
                        THEN COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount)
                        ELSE l.requested_amount
                    END,
                    l.requested_amount,
                    0
                ) as loanAmount,
                COALESCE(l.requested_amount, 0) as requested_amount,
                COALESCE(l.requested_amount, 0) as app_requested_amount,
                COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount, 0) as approved_amount,
                CASE 
                    WHEN UPPER(COALESCE(l.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID') 
                      OR UPPER(COALESCE(ln.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID')
                    THEN COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount, 0)
                    ELSE 0
                END as disbursed_amount,
                CASE 
                    WHEN UPPER(COALESCE(l.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID') 
                      OR UPPER(COALESCE(ln.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID')
                    THEN COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount, 0)
                    ELSE 0
                END as disbursed,
                l.loan_purpose,
                l.existing_loan,
                l.notes,
                l.rejection_reason,
                l.rejected_by,
                l.rejected_at,
                l.is_viewed,
                l.viewed_at,
                DATE_FORMAT(l.created_at, '%d-%m-%Y') as receivedOn,
                DATE_FORMAT(l.created_at, '%d-%m-%Y') as appliedOn,
                l.created_at as raw_created_at,
                COALESCE(u.id, l.user_id) as customer_id,
                COALESCE(u.id, l.user_id) as user_id,
                CASE 
                    WHEN u.name IS NOT NULL AND u.name != '' AND u.name != 'Applicant' THEN u.name 
                    WHEN l.name IS NOT NULL AND l.name != '' AND l.name != 'Applicant' THEN l.name 
                    ELSE 'Applicant' 
                END as name,
                COALESCE(u.first_name, SUBSTRING_INDEX(COALESCE(u.name, l.name, 'Applicant'), ' ', 1)) as first_name,
                COALESCE(u.last_name, CASE WHEN INSTR(COALESCE(u.name, l.name, ''), ' ') > 0 THEN SUBSTRING(COALESCE(u.name, l.name, ''), INSTR(COALESCE(u.name, l.name, ''), ' ') + 1) ELSE '' END) as last_name,
                u.gender,
                COALESCE(DATE_FORMAT(u.date_of_birth, '%d-%m-%Y'), DATE_FORMAT(u.date_of_birth, '%Y-%m-%d')) as dob,
                u.date_of_birth,
                COALESCE(u.mobile_number, u.phone, l.mobile) as mobile,
                COALESCE(u.mobile_number, u.phone, l.mobile) as phone,
                COALESCE(u.alternate_mobile, l.alternate_mobile, '') as alternate_mobile,
                COALESCE(u.alternate_mobile, l.alternate_mobile, '') as alternateMobile,
                COALESCE(u.is_whatsapp, l.is_whatsapp, 1) as is_whatsapp,
                COALESCE(u.is_whatsapp, l.is_whatsapp, 1) as isWhatsapp,
                COALESCE(u.whatsapp_number, l.whatsapp_number, u.alternate_mobile, l.alternate_mobile, '') as whatsapp_number,
                COALESCE(u.whatsapp_number, l.whatsapp_number, u.alternate_mobile, l.alternate_mobile, '') as whatsappNumber,
                COALESCE(u.email, l.email) as email,
                COALESCE(u.email, l.email) as personal_email,
                COALESCE(NULLIF(TRIM(u.pan_number), ''), NULLIF(TRIM(l.pan_number), '')) as pan_number,
                COALESCE(u.aadhaar_number, '') as aadhaar_number,
                COALESCE(RIGHT(u.aadhaar_number, 4), '') as aadhaar_last4,
                u.city,
                u.state,
                u.pincode,
                u.current_address,
                u.current_address as address,
                u.address_line2,
                COALESCE(l.work_address, u.work_address, '') as work_address,
                COALESCE(l.work_address, u.work_address, '') as office_address,
                COALESCE(l.work_address, u.work_address, '') as officeAddress,
                COALESCE(l.work_address, u.work_address, '') as workplace_address,
                COALESCE(l.work_address, u.work_address, '') as employer_address,
                COALESCE(l.work_city, u.work_city, '') as work_city,
                COALESCE(l.work_city, u.work_city, '') as office_city,
                COALESCE(l.work_city, u.work_city, '') as officeCity,
                COALESCE(l.work_state, u.work_state, '') as work_state,
                COALESCE(l.work_state, u.work_state, '') as office_state,
                COALESCE(l.work_state, u.work_state, '') as officeState,
                COALESCE(l.work_pincode, u.work_pincode, '') as work_pincode,
                COALESCE(l.work_pincode, u.work_pincode, '') as office_pincode,
                COALESCE(l.work_pincode, u.work_pincode, '') as officePincode,
                u.employment_type,
                COALESCE(u.employer_name, '') as company_name,
                COALESCE(u.employer_name, '') as employer_name,
                u.company_type,
                u.industry,
                u.designation,
                u.employed_since,
                u.official_email,
                u.official_email as corporateEmail,
                u.salary_date,
                u.salary_mode,
                COALESCE(u.monthly_income, l.monthly_income, 0) as monthly_income,
                COALESCE(u.monthly_income, l.monthly_income, 0) as salary,
                COALESCE(u.monthly_income, l.monthly_income, 0) as income,
                u.bank_name,
                u.account_number,
                u.account_number as bank_account_number,
                u.ifsc_code,
                u.ifsc_code as bank_ifsc,
                u.account_holder_name,
                u.account_holder_name as bank_account_name,
                u.branch_name,
                u.branch_name as bank_branch,
                u.account_type,
                u.account_type as bank_account_type,
                u.father_name,
                u.mother_name,
                u.marital_status,
                u.religion,
                u.education,
                u.residence_type,
                u.residence_since,
                u.uan,
                u.pan_data,
                u.aadhaar_data,
                u.aadhaar_name,
                u.care_of,
                NULL as aadhaar_verified_on,
                u.uan_data,
                u.selfie_url,
                u.selfie_url as selfie_path,
                u.latitude,
                u.longitude,
                u.mobile_prefill_data,
                u.reference1_name,
                u.reference1_phone,
                u.reference1_relation,
                u.reference1_dob,
                u.reference1_age,
                u.reference1_gender,
                u.reference1_pan,
                u.reference1_email,
                u.reference1_address,
                u.reference1_loan_id,
                u.reference1_score,
                u.reference1_api_response,
                u.reference1_status,
                u.reference2_name,
                u.reference2_phone,
                u.reference2_relation,
                u.reference2_dob,
                u.reference2_age,
                u.reference2_gender,
                u.reference2_pan,
                u.reference2_email,
                u.reference2_address,
                u.reference2_loan_id,
                u.reference2_score,
                u.reference2_api_response,
                u.reference2_status,
                u.reference3_name,
                u.reference3_phone,
                u.reference3_relation,
                u.reference3_dob,
                u.reference3_age,
                u.reference3_gender,
                u.reference3_pan,
                u.reference3_email,
                u.reference3_address,
                u.reference3_loan_id,
                u.reference3_score,
                u.reference3_api_response,
                u.reference3_status,
                u.reference4_name,
                u.reference4_phone,
                u.reference4_relation,
                u.reference4_dob,
                u.reference4_age,
                u.reference4_gender,
                u.reference4_pan,
                u.reference4_email,
                u.reference4_address,
                u.reference4_loan_id,
                u.reference4_score,
                u.reference4_api_response,
                u.reference4_status,
                u.status as user_status,
                COALESCE(u.face_match_score, l.face_match_score, fmd.match_score) as face_match_score,
                COALESCE(u.face_match_status, l.face_match_status, fmd.match_status) as face_match_status,
                COALESCE(u.face_match_confidence, l.face_match_confidence, fmd.confidence) as face_match_confidence,
                COALESCE(u.face_match_details, fmd.analysis_json) as face_match_details,
                COALESCE(crd.cibil_score, l.cibil_score) as cibil_score,
                COALESCE(crd.crif_score, l.crif_score) as crif_score,
                COALESCE(crd.experian_score, l.experian_score) as experian_score,
                COALESCE(crd.cibil_pdf_url, CASE WHEN UPPER(COALESCE(crd.bureau, '')) NOT IN ('CRIF', 'EXPERIAN') THEN COALESCE(crd.report_url, crd.report_pdf_path) ELSE NULL END, l.cibil_pdf_url) as cibil_pdf_url,
                COALESCE(crd.cibil_pdf_url, CASE WHEN UPPER(COALESCE(crd.bureau, '')) NOT IN ('CRIF', 'EXPERIAN') THEN COALESCE(crd.report_url, crd.report_pdf_path) ELSE NULL END, l.cibil_pdf_url) as report_url,
                COALESCE(crd.crif_pdf_url, l.crif_pdf_url) as crif_pdf_url,
                COALESCE(crd.experian_pdf_url, l.experian_pdf_url) as experian_pdf_url,
                crd.cibil_report_date,
                crd.crif_report_date,
                crd.experian_report_date,
                crd.crif_total_accounts,
                crd.crif_active_accounts,
                crd.crif_data,
                crd.experian_total_accounts,
                crd.experian_active_accounts,
                crd.experian_data,
                crd.ai_summary,
                crd.ai_key_factors,
                crd.ai_dpd_analysis,
                crd.ai_active_loans,
                crd.ai_closed_loans,
                crd.ai_score_interpretation,
                crd.ai_score_date,
                crd.ai_risk_flag,
                crd.ai_severity,
                crd.ai_explanation,
                crd.total_accounts,
                crd.active_accounts,
                crd.closed_accounts,
                crd.report_data,
                NULL as crd_api_response,
                COALESCE(u.device_model, '') as device_model,
                COALESCE(u.device_type, '') as device_type,
                COALESCE(u.browser, '') as browser,
                COALESCE(u.ip_address, '') as ip_address,
                COALESCE(u.user_agent, '') as user_agent,
                l.loan_id as loan_id,
                l.loan_id as loan_account_number,
                (CASE WHEN u.account_number IS NOT NULL AND u.account_number != '' THEN 1 ELSE 0 END) as bank_verified,
                ln.disbursement_date,
                ln.maturity_date,
                l.id as application_id,
                l.lead_number as application_number,
                l.source,
                l.campaign,
                l.source_reference,
                l.dsa_code,
                l.dsa_id,
                COALESCE(pu_dsa.name, pu_dsa.agency_name) as dsa_name,
                cam.appraised_obligations,
                cam.end_use,
                cam.loan_recommended,
                l.team_leader_id,
                pu_tl.name as team_leader_name,
                pu_bm.name as branch_manager_name,
                pu_cr.name as credit_officer_name,
                pu_sa.name as sanction_officer_name,
                pu.name as assigned_agent_name,
                l.assigned_to,
                l.assigned_to as telecaller_id,
                l.branch_manager_id,
                l.credit_assigned_to,
                l.credit_manager_id,
                l.sanction_assigned_to,
                l.sanction_manager_id,
                l.fi_assigned_to,
                l.FC_agent,
                l.collection_agent
            FROM leads l
            LEFT JOIN users u ON l.user_id = u.id
            LEFT JOIN panel_users pu ON (
              (l.assigned_to = pu.id OR (l.assigned_to REGEXP '^[0-9]+$' AND CAST(l.assigned_to AS UNSIGNED) = pu.id))
              AND UPPER(pu.role) IN ('TELECALLER', 'TELLECALLER', 'RM', 'CALLER', 'RELATIONSHIP_MANAGER')
            )
            LEFT JOIN panel_users pu_tl ON (l.team_leader_id = pu_tl.id OR (l.team_leader_id REGEXP '^[0-9]+$' AND CAST(l.team_leader_id AS UNSIGNED) = pu_tl.id))
            LEFT JOIN panel_users pu_bm ON (l.branch_manager_id = pu_bm.id)
            LEFT JOIN panel_users pu_cr ON (l.credit_assigned_to = pu_cr.id OR (l.credit_assigned_to REGEXP '^[0-9]+$' AND CAST(l.credit_assigned_to AS UNSIGNED) = pu_cr.id))
            LEFT JOIN panel_users pu_sa ON (l.sanction_assigned_to = pu_sa.id OR (l.sanction_assigned_to REGEXP '^[0-9]+$' AND CAST(l.sanction_assigned_to AS UNSIGNED) = pu_sa.id))
            LEFT JOIN panel_users pu_dsa ON (l.dsa_id = pu_dsa.id OR l.dsa_code = pu_dsa.dsa_code OR l.dsa_code = pu_dsa.referral_code)
            LEFT JOIN cam_details cam ON cam.lead_id = l.id
            LEFT JOIN face_match_details fmd ON fmd.lead_id = l.id
            LEFT JOIN credit_report_details crd ON crd.id = (
                SELECT c.id FROM credit_report_details c
                WHERE (
                    (COALESCE(l.user_id, u.id) IS NOT NULL AND COALESCE(l.user_id, u.id) > 0 AND c.user_id = COALESCE(l.user_id, u.id))
                    OR (c.lead_id = l.id AND (c.user_id IS NULL OR c.user_id = 0 OR COALESCE(l.user_id, u.id) IS NULL OR COALESCE(l.user_id, u.id) = 0))
                )
                ORDER BY (c.lead_id = l.id AND c.user_id = COALESCE(l.user_id, u.id)) DESC, (c.lead_id = l.id) DESC, c.updated_at DESC, c.id DESC
                LIMIT 1
            )
            LEFT JOIN loans ln ON ln.lead_id = l.id
            WHERE l.lead_number = ? 
               OR l.id = ? 
               OR l.lead_number = ? 
               OR l.lead_number = ? 
               OR l.lead_number = ?
               OR l.application_no = ?
               OR l.application_no = ?
               OR (l.user_id = ? AND ? != '')
            ORDER BY (
                l.lead_number = ?
                OR l.id = ?
                OR l.lead_number = ?
                OR l.lead_number = ?
                OR l.lead_number = ?
                OR l.application_no = ?
                OR l.application_no = ?
            ) DESC, l.id DESC
            LIMIT 1
        `, [
            clean, cleanDigits || clean, cleanUpper, altLead1, altLead2, clean, altApp, cleanDigits || 0, cleanDigits,
            clean, cleanDigits || clean, cleanUpper, altLead1, altLead2, clean, altApp
        ]);
        if (rows.length === 0) {
            const [fallbackRows] = await db_1.default.query(`
                SELECT 
                    l.id,
                    l.id as lead_id,
                    l.lead_number,
                    l.lead_number as leadId,
                    l.source as lead_source,
                    COALESCE(NULLIF(l.status, ''), 'NEW_LEAD') as lead_status,
                    COALESCE(NULLIF(l.status, ''), 'NEW_LEAD') as application_status,
                    COALESCE(NULLIF(l.status, ''), 'NEW_LEAD') as status,
                    l.priority,
                    l.is_reloan,
                    l.reloan_cycle,
                    l.reloan_amount,
                    l.previous_loan_id,
                    COALESCE(
                        CASE 
                            WHEN UPPER(COALESCE(l.status, '')) IN ('CLOSED', 'DISBURSED', 'SETTLED', 'ACTIVE', 'SANCTIONED', 'APPROVED') 
                                 OR UPPER(COALESCE(ln.status, '')) IN ('CLOSED', 'DISBURSED', 'SETTLED', 'ACTIVE', 'SANCTIONED', 'APPROVED')
                                 OR (ln.id IS NOT NULL AND ln.principal_amount > 0)
                            THEN COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount)
                            ELSE l.requested_amount
                        END,
                        l.requested_amount,
                        0
                    ) as loanAmount,
                    COALESCE(l.requested_amount, 0) as requested_amount,
                    COALESCE(l.requested_amount, 0) as app_requested_amount,
                    COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount, 0) as approved_amount,
                    CASE 
                        WHEN UPPER(COALESCE(l.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID') 
                          OR UPPER(COALESCE(ln.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID')
                        THEN COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount, 0)
                        ELSE 0
                    END as disbursed_amount,
                    CASE 
                        WHEN UPPER(COALESCE(l.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID') 
                          OR UPPER(COALESCE(ln.status, '')) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID')
                        THEN COALESCE(ln.principal_amount, NULLIF(l.approved_amount, 0), l.requested_amount, 0)
                        ELSE 0
                    END as disbursed,
                    l.loan_purpose,
                    l.existing_loan,
                    l.notes,
                    l.rejection_reason,
                    l.rejected_by,
                    l.rejected_at,
                    l.is_viewed,
                    l.viewed_at,
                    DATE_FORMAT(l.created_at, '%d-%m-%Y') as receivedOn,
                    DATE_FORMAT(l.created_at, '%d-%m-%Y') as appliedOn,
                    l.created_at as raw_created_at,
                    COALESCE(u.id, l.user_id) as customer_id,
                    COALESCE(u.id, l.user_id) as user_id,
                    CASE 
                        WHEN u.name IS NOT NULL AND u.name != '' AND u.name != 'Applicant' THEN u.name 
                        WHEN l.name IS NOT NULL AND l.name != '' AND l.name != 'Applicant' THEN l.name 
                        ELSE 'Applicant' 
                    END as name,
                    COALESCE(u.first_name, SUBSTRING_INDEX(COALESCE(u.name, l.name, 'Applicant'), ' ', 1)) as first_name,
                    COALESCE(u.last_name, CASE WHEN INSTR(COALESCE(u.name, l.name, ''), ' ') > 0 THEN SUBSTRING(COALESCE(u.name, l.name, ''), INSTR(COALESCE(u.name, l.name, ''), ' ') + 1) ELSE '' END) as last_name,
                    u.gender,
                    COALESCE(DATE_FORMAT(u.date_of_birth, '%d-%m-%Y'), DATE_FORMAT(u.date_of_birth, '%Y-%m-%d')) as dob,
                    u.date_of_birth,
                    COALESCE(u.mobile_number, u.phone, l.mobile) as mobile,
                    COALESCE(u.mobile_number, u.phone, l.mobile) as phone,
                    COALESCE(u.email, l.email) as email,
                    COALESCE(u.email, l.email) as personal_email,
                    COALESCE(NULLIF(TRIM(u.pan_number), ''), NULLIF(TRIM(l.pan_number), '')) as pan_number,
                    COALESCE(u.aadhaar_number, '') as aadhaar_number,
                    COALESCE(RIGHT(u.aadhaar_number, 4), '') as aadhaar_last4,
                    u.city,
                    u.state,
                    u.pincode,
                    u.current_address,
                    u.current_address as address,
                    u.address_line2,
                    COALESCE(l.work_address, u.work_address, '') as work_address,
                    COALESCE(l.work_address, u.work_address, '') as office_address,
                    COALESCE(l.work_address, u.work_address, '') as officeAddress,
                    COALESCE(l.work_address, u.work_address, '') as workplace_address,
                    COALESCE(l.work_address, u.work_address, '') as employer_address,
                    COALESCE(l.work_city, u.work_city, '') as work_city,
                    COALESCE(l.work_city, u.work_city, '') as office_city,
                    COALESCE(l.work_city, u.work_city, '') as officeCity,
                    COALESCE(l.work_state, u.work_state, '') as work_state,
                    COALESCE(l.work_state, u.work_state, '') as office_state,
                    COALESCE(l.work_state, u.work_state, '') as officeState,
                    COALESCE(l.work_pincode, u.work_pincode, '') as work_pincode,
                    COALESCE(l.work_pincode, u.work_pincode, '') as office_pincode,
                    COALESCE(l.work_pincode, u.work_pincode, '') as officePincode,
                    u.employment_type,
                    COALESCE(u.employer_name, '') as company_name,
                    COALESCE(u.employer_name, '') as employer_name,
                    u.company_type,
                    u.industry,
                    u.designation,
                    u.employed_since,
                    u.official_email,
                    u.official_email as corporateEmail,
                    u.salary_date,
                    u.salary_mode,
                    COALESCE(u.monthly_income, l.monthly_income, 0) as monthly_income,
                    COALESCE(u.monthly_income, l.monthly_income, 0) as salary,
                    COALESCE(u.monthly_income, l.monthly_income, 0) as income,
                    u.bank_name,
                    u.account_number,
                    u.account_number as bank_account_number,
                    u.ifsc_code,
                    u.ifsc_code as bank_ifsc,
                    u.account_holder_name,
                    u.account_holder_name as bank_account_name,
                    u.branch_name,
                    u.branch_name as bank_branch,
                    u.account_type,
                    u.account_type as bank_account_type,
                    u.father_name,
                    u.mother_name,
                    u.marital_status,
                    u.religion,
                    u.education,
                    u.residence_type,
                    u.residence_since,
                    u.uan,
                    NULL as pan_data,
                    NULL as aadhaar_data,
                    u.aadhaar_name,
                    u.care_of,
                    NULL as aadhaar_verified_on,
                    NULL as uan_data,
                    u.selfie_url,
                    u.selfie_url as selfie_path,
                    u.latitude,
                    u.longitude,
                    NULL as mobile_prefill_data,
                    u.reference1_name,
                    u.reference1_phone,
                    u.reference1_relation,
                    u.reference1_dob,
                    u.reference1_age,
                    u.reference1_gender,
                    u.reference1_pan,
                    u.reference1_email,
                    u.reference1_address,
                    u.reference1_loan_id,
                    u.reference1_score,
                    NULL as reference1_api_response,
                    u.reference1_status,
                    u.reference2_name,
                    u.reference2_phone,
                    u.reference2_relation,
                    u.reference2_dob,
                    u.reference2_age,
                    u.reference2_gender,
                    u.reference2_pan,
                    u.reference2_email,
                    u.reference2_address,
                    u.reference2_loan_id,
                    u.reference2_score,
                    NULL as reference2_api_response,
                    u.reference2_status,
                    u.reference3_name,
                    u.reference3_phone,
                    u.reference3_relation,
                    u.reference3_dob,
                    u.reference3_age,
                    u.reference3_gender,
                    u.reference3_pan,
                    u.reference3_email,
                    u.reference3_address,
                    u.reference3_loan_id,
                    u.reference3_score,
                    NULL as reference3_api_response,
                    u.reference3_status,
                    u.reference4_name,
                    u.reference4_phone,
                    u.reference4_relation,
                    u.reference4_dob,
                    u.reference4_age,
                    u.reference4_gender,
                    u.reference4_pan,
                    u.reference4_email,
                    u.reference4_address,
                    u.reference4_loan_id,
                    u.reference4_score,
                    NULL as reference4_api_response,
                    u.reference4_status,
                    u.status as user_status,
                    COALESCE(u.face_match_score, l.face_match_score, fmd.match_score) as face_match_score,
                    COALESCE(u.face_match_status, l.face_match_status, fmd.match_status) as face_match_status,
                    COALESCE(u.face_match_confidence, l.face_match_confidence, fmd.confidence) as face_match_confidence,
                    NULL as face_match_details,
                    COALESCE(crd.cibil_score, l.cibil_score) as cibil_score,
                    COALESCE(crd.crif_score, l.crif_score) as crif_score,
                    COALESCE(crd.experian_score, l.experian_score) as experian_score,
                    COALESCE(crd.cibil_pdf_url, CASE WHEN UPPER(COALESCE(crd.bureau, '')) NOT IN ('CRIF', 'EXPERIAN') THEN COALESCE(crd.report_url, crd.report_pdf_path) ELSE NULL END, l.cibil_pdf_url) as cibil_pdf_url,
                    COALESCE(crd.cibil_pdf_url, CASE WHEN UPPER(COALESCE(crd.bureau, '')) NOT IN ('CRIF', 'EXPERIAN') THEN COALESCE(crd.report_url, crd.report_pdf_path) ELSE NULL END, l.cibil_pdf_url) as report_url,
                    crd.crif_pdf_url,
                    crd.experian_pdf_url,
                    crd.cibil_report_date,
                    crd.crif_report_date,
                    crd.experian_report_date,
                    crd.crif_total_accounts,
                    crd.crif_active_accounts,
                    NULL as crif_data,
                    crd.experian_total_accounts,
                    crd.experian_active_accounts,
                    NULL as experian_data,
                    crd.ai_summary,
                    crd.ai_key_factors,
                    crd.ai_dpd_analysis,
                    crd.ai_active_loans,
                    crd.ai_closed_loans,
                    crd.ai_score_interpretation,
                    crd.ai_score_date,
                    crd.ai_risk_flag,
                    crd.ai_severity,
                    crd.ai_explanation,
                    crd.total_accounts,
                    crd.active_accounts,
                    crd.closed_accounts,
                    NULL as report_data,
                    NULL as crd_api_response,
                    COALESCE(u.device_model, '') as device_model,
                    COALESCE(u.device_type, '') as device_type,
                    COALESCE(u.browser, '') as browser,
                    COALESCE(u.ip_address, '') as ip_address,
                    COALESCE(u.user_agent, '') as user_agent,
                    l.loan_id as loan_id,
                    l.loan_id as loan_account_number,
                    (CASE WHEN u.account_number IS NOT NULL AND u.account_number != '' THEN 1 ELSE 0 END) as bank_verified,
                    ln.disbursement_date,
                    ln.maturity_date,
                    l.id as application_id,
                    l.lead_number as application_number,
                    l.source,
                    l.campaign,
                    l.source_reference,
                    l.dsa_code,
                    l.dsa_id,
                    COALESCE(pu_dsa.name, pu_dsa.agency_name) as dsa_name,
                    cam.appraised_obligations,
                    cam.end_use,
                    cam.loan_recommended,
                    COALESCE(
                      (CASE WHEN UPPER(pu.role) IN ('TELECALLER', 'TELLECALLER', 'RM', 'CALLER', 'RELATIONSHIP_MANAGER') THEN pu.name ELSE NULL END),
                      (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu2 ON tpl.panel_user_id = pu2.id WHERE tpl.lead_id = l.id AND tpl.user_name IS NOT NULL AND tpl.user_name != '' AND (pu2.id IS NULL OR UPPER(pu2.role) IN ('TELECALLER', 'TELLECALLER', 'RM', 'CALLER', 'RELATIONSHIP_MANAGER')) ORDER BY (tpl.action = 'STATUS_UPDATE' AND tpl.new_status = 'SENT_TO_CREDIT') DESC, tpl.id DESC LIMIT 1),
                      'Unassigned'
                    ) as assigned_agent_name,
                    COALESCE((CASE WHEN UPPER(pu.role) IN ('TELECALLER', 'TELLECALLER', 'RM', 'CALLER', 'RELATIONSHIP_MANAGER') THEN pu.id ELSE NULL END), (SELECT panel_user_id FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND tpl.panel_user_id IS NOT NULL ORDER BY (tpl.action = 'STATUS_UPDATE' AND tpl.new_status = 'SENT_TO_CREDIT') DESC, tpl.id DESC LIMIT 1), pu.id, l.assigned_to) as assigned_to,
                    l.credit_assigned_to,
                    l.credit_manager_id,
                    l.fi_assigned_to,
                    l.FC_agent,
                    l.collection_agent
                FROM leads l
                LEFT JOIN users u ON (l.user_id = u.id OR (l.user_id IS NULL AND l.mobile IS NOT NULL AND TRIM(l.mobile) != '' AND (l.mobile = u.mobile_number OR l.mobile = u.phone)))
                LEFT JOIN panel_users pu ON (l.assigned_to = CAST(pu.id AS CHAR) OR l.assigned_to COLLATE utf8mb4_unicode_ci = pu.name COLLATE utf8mb4_unicode_ci)
                LEFT JOIN panel_users pu_dsa ON (l.dsa_id = pu_dsa.id OR l.dsa_code COLLATE utf8mb4_unicode_ci = pu_dsa.dsa_code COLLATE utf8mb4_unicode_ci OR l.dsa_code COLLATE utf8mb4_unicode_ci = pu_dsa.referral_code COLLATE utf8mb4_unicode_ci)
                LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR (cam.user_id IS NOT NULL AND cam.user_id = u.id))
                LEFT JOIN face_match_details fmd ON (fmd.lead_id = l.id OR (fmd.user_id IS NOT NULL AND fmd.user_id = u.id))
                LEFT JOIN credit_report_details crd ON crd.id = (
                    SELECT c.id FROM credit_report_details c
                    WHERE (
                        (COALESCE(l.user_id, u.id) IS NOT NULL AND COALESCE(l.user_id, u.id) > 0 AND c.user_id = COALESCE(l.user_id, u.id))
                        OR (c.lead_id = l.id AND (c.user_id IS NULL OR c.user_id = 0 OR COALESCE(l.user_id, u.id) IS NULL OR COALESCE(l.user_id, u.id) = 0))
                    )
                    ORDER BY (c.lead_id = l.id AND c.user_id = COALESCE(l.user_id, u.id)) DESC, (c.lead_id = l.id) DESC, c.updated_at DESC, c.id DESC
                    LIMIT 1
                )
                LEFT JOIN loans ln ON (ln.lead_id = l.id OR (ln.user_id IS NOT NULL AND ln.user_id = u.id))
                WHERE l.user_id = ? 
                   OR l.mobile = ? 
                   OR (? != '' AND (u.mobile_number = ? OR u.phone = ?))
                   OR l.lead_number = ?
                   OR l.lead_number = ?
                   OR l.id = ?
                ORDER BY (
                    l.id = ?
                    OR l.lead_number = ?
                    OR l.lead_number = ?
                ) DESC, l.created_at DESC
                LIMIT 1
            `, [clean, cleanMobile, cleanMobile, cleanMobile, cleanMobile, altLead1, altLead2, cleanDigits || 0, cleanDigits || 0, altLead1, altLead2]);
            rows = fallbackRows;
        }
        if (rows.length === 0)
            return null;
        const lead = rows[0];
        // Fetch extracted credit bureau contacts & addresses first for reference enrichment
        try {
            const realUserId = (lead.user_id && Number(lead.user_id) > 0) ? Number(lead.user_id) : null;
            const { BureauDataExtractor } = require('../../services/bureauDataExtractor');
            lead.bureau_contacts = await BureauDataExtractor.getBureauContacts({ userId: realUserId, leadId: lead.id });
            lead.bureau_addresses = await BureauDataExtractor.getBureauAddresses({ userId: realUserId, leadId: lead.id });
        }
        catch (bureauErr) {
            console.warn('[getLeadById] bureau data fetch warning:', bureauErr?.message);
            lead.bureau_contacts = [];
            lead.bureau_addresses = [];
        }
        // Assemble all references (Slots 1-8: 2 initial onboarding + up to 6 telecaller-added extra refs; exclude CRIF/Bureau/Prefill discovered contacts)
        const isExcludedBureauOrPrefillRef = (ref) => {
            if (!ref)
                return true;
            const idStr = String(ref.id || '').trim();
            const rel = String(ref.relationship || ref.reference || ref.relation || '').trim();
            const nm = String(ref.name || ref.reference_name || '').trim();
            if (/^(bureau_|prefill_)/i.test(idStr))
                return true;
            if (/(crif|cibil|experian|bureau)\s*contact/i.test(rel))
                return true;
            if (/^(discovered\s*(contact|mobile(\s*record)?)|alternate\s*contact)$/i.test(rel))
                return true;
            if (/\((CRIF|CIBIL|EXPERIAN|Bureau)\)\s*$/i.test(nm))
                return true;
            return false;
        };
        const assembledRefs = [];
        const parseApiHelper = (apiStr) => {
            if (!apiStr)
                return {};
            let obj = {};
            try {
                obj = typeof apiStr === 'string' ? JSON.parse(apiStr) : apiStr;
            }
            catch (_) {
                return {};
            }
            const raw = obj?.data || obj?.result || obj || {};
            const primary = raw?.primary_result || (Array.isArray(raw?.results) && raw.results[0]) || (Array.isArray(raw?.records) && raw.records[0]) || raw;
            const records = Array.isArray(raw?.results) ? raw.results : (Array.isArray(raw?.records) ? raw.records : []);
            return {
                ...obj,
                _raw: obj,
                _parsed: {
                    verified_name: primary?.name || raw?.name || obj?.name || null,
                    father_name: primary?.fname || raw?.fname || raw?.father_name || null,
                    alt_phone: primary?.alt || primary?.alt_mobile || raw?.alt || raw?.alt_mobile || null,
                    gov_id: primary?.id || raw?.id || null,
                    circle: primary?.circle || raw?.circle || null,
                    country: primary?.country || raw?.country || 'India 🇮🇳 (+91)',
                    match_score: primary?.match_score || raw?.match_score || null,
                    confidence: primary?.confidence !== undefined ? primary.confidence : raw?.confidence,
                    email: primary?.email || raw?.email || null,
                    dob: raw?.dob || raw?.date_of_birth || primary?.dob || null,
                    age: raw?.age || primary?.age || null,
                    gender: primary?.gender || raw?.gender || null,
                    pan: raw?.pan || raw?.pan_number || (primary?.id && /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(String(primary.id).trim()) ? String(primary.id).trim().toUpperCase() : null),
                    address: primary?.address || raw?.address || null,
                    records: records,
                    total_records: raw?.total_records || raw?.records_count || (records.length > 0 ? records.length : 1)
                }
            };
        };
        const leadMob = String(lead.mobile || lead.phone || '').replace(/\D/g, '').slice(-10);
        const hasNumber = (num) => {
            const cleanNum = String(num || '').replace(/\D/g, '').slice(-10);
            if (!cleanNum || cleanNum.length !== 10)
                return true;
            if (cleanNum === leadMob)
                return true;
            return assembledRefs.some(r => String(r.mobile || r.mobile_number || '').replace(/\D/g, '').slice(-10) === cleanNum);
        };
        // 1. Users table slots 1 to 6
        for (let s = 1; s <= 6; s++) {
            const rName = lead[`reference${s}_name`];
            const rPhone = lead[`reference${s}_phone`];
            if (rName || rPhone) {
                const candidateRef = {
                    id: s,
                    sr: assembledRefs.length + 1,
                    slot_index: s,
                    name: rName,
                    relationship: lead[`reference${s}_relation`]
                };
                if (isExcludedBureauOrPrefillRef(candidateRef))
                    continue;
                const aApi = parseApiHelper(lead[`reference${s}_api_response`]);
                const p = aApi._parsed || {};
                assembledRefs.push({
                    id: s,
                    sr: assembledRefs.length + 1,
                    slot_index: s,
                    name: rName || p.verified_name || '—',
                    reference_name: rName || p.verified_name || '—',
                    verified_name: p.verified_name || null,
                    mobile: rPhone || p.alt_phone || '—',
                    mobile_number: rPhone || p.alt_phone || '—',
                    relationship: lead[`reference${s}_relation`] || (s <= 2 ? 'Primary Reference' : 'Extra Reference'),
                    reference: lead[`reference${s}_relation`] || (s <= 2 ? 'Primary Reference' : 'Extra Reference'),
                    dob: lead[`reference${s}_dob`] || p.dob || '—',
                    age: lead[`reference${s}_age`] || p.age || '—',
                    gender: lead[`reference${s}_gender`] || p.gender || '—',
                    pan: lead[`reference${s}_pan`] || p.pan || '—',
                    email: lead[`reference${s}_email`] || p.email || '—',
                    address: lead[`reference${s}_address`] || p.address || '—',
                    selected_address: lead[`reference${s}_address`] || p.address || '—',
                    loanId: lead[`reference${s}_loan_id`] || '—',
                    score: lead[`reference${s}_score`] || p.match_score || '—',
                    alt_phone: p.alt_phone || '—',
                    father_name: p.father_name || '—',
                    gov_id: p.gov_id || '—',
                    circle: p.circle || '—',
                    country: p.country || 'India 🇮🇳 (+91)',
                    match_score: p.match_score || '—',
                    records_count: p.total_records || 1,
                    records: p.records || [],
                    api_response: lead[`reference${s}_api_response`] || null,
                    status: lead[`reference${s}_status`] || (lead[`reference${s}_api_response`] ? 'VERIFIED' : 'PENDING')
                });
            }
        }
        // 2. Extra references from lead_references table
        try {
            const customerId = lead.customer_id || lead.user_id || lead.id;
            const [extraRefRows] = await db_1.default.query(`SELECT * FROM lead_references 
                 WHERE user_id = ? OR (lead_id IS NOT NULL AND lead_id = ?) 
                 ORDER BY slot_index ASC, id ASC`, [customerId, lead.id]);
            if (extraRefRows && extraRefRows.length > 0) {
                for (const row of extraRefRows) {
                    if (isExcludedBureauOrPrefillRef(row))
                        continue;
                    const rowApi = parseApiHelper(row.api_response);
                    const rp = rowApi._parsed || {};
                    const cleanRowMob = String(row.mobile || '').replace(/\D/g, '').slice(-10);
                    const alreadyExists = assembledRefs.some(r => {
                        const rMob = String(r.mobile || '').replace(/\D/g, '').slice(-10);
                        return (rMob && cleanRowMob && rMob === cleanRowMob) || (r.slot_index && row.slot_index && r.slot_index === row.slot_index);
                    });
                    if (!alreadyExists && assembledRefs.length < 8) {
                        const nextSr = assembledRefs.length + 1;
                        assembledRefs.push({
                            id: row.id,
                            sr: nextSr,
                            slot_index: row.slot_index || nextSr,
                            name: row.name || rp.verified_name || '—',
                            reference_name: row.name || rp.verified_name || '—',
                            verified_name: rp.verified_name || null,
                            mobile: row.mobile || rp.alt_phone || '—',
                            mobile_number: row.mobile || rp.alt_phone || '—',
                            relationship: row.relationship || 'Extra Reference',
                            reference: row.relationship || 'Extra Reference',
                            dob: row.dob || rp.dob || '—',
                            age: row.age || rp.age || '—',
                            gender: row.gender || rp.gender || '—',
                            pan: row.pan || rp.pan || '—',
                            email: row.email || rp.email || '—',
                            address: row.address || row.selected_address || rp.address || '—',
                            selected_address: row.selected_address || row.address || rp.address || '—',
                            loanId: row.loan_id || '—',
                            score: row.score || rp.match_score || '—',
                            alt_phone: rp.alt_phone || '—',
                            father_name: rp.father_name || '—',
                            gov_id: rp.gov_id || '—',
                            circle: rp.circle || '—',
                            country: rp.country || 'India 🇮🇳 (+91)',
                            match_score: rp.match_score || '—',
                            records_count: rp.total_records || 1,
                            records: rp.records || [],
                            api_response: row.api_response || null,
                            status: row.status || (row.api_response ? 'VERIFIED' : 'PENDING')
                        });
                    }
                }
            }
        }
        catch (extraRefErr) {
            console.warn('[getLeadById] lead_references fetch warning:', extraRefErr?.message);
        }
        // Keep bureau_contacts strictly in Bureau Contacts tab (never inject CRIF/Bureau or Mobile Prefill contacts into references)
        lead.references = assembledRefs.map((ref, idx) => ({ ...ref, sr: idx + 1 }));
        // Fetch notes from panel_notes
        try {
            const [notes] = await db_1.default.query(`SELECT pn.*, pn.user_name as author_name 
                 FROM panel_notes pn
                 WHERE pn.lead_id = ?
                 ORDER BY pn.created_at DESC`, [lead.id]);
            lead.application_notes = notes;
        }
        catch (_) {
            lead.application_notes = [];
        }
        // Hydrate optional extended columns safely (tolerates older DB schemas)
        const optUserId = lead.customer_id || lead.user_id;
        if (optUserId) {
            const optUserCols = ['account_type', 'address_line2', 'employed_since'];
            for (const col of optUserCols) {
                try {
                    const [rows] = await db_1.default.query(`SELECT ${col} FROM users WHERE id = ? LIMIT 1`, [optUserId]);
                    if (rows && rows[0] && rows[0][col] !== undefined && rows[0][col] !== null) {
                        lead[col] = rows[0][col];
                    }
                }
                catch (_) { }
            }
            if (lead.account_type !== undefined)
                lead.bank_account_type = lead.account_type;
            if (lead.employed_since !== undefined)
                lead.employedSince = lead.employed_since;
        }
        if (lead.id) {
            try {
                const [tRows] = await db_1.default.query('SELECT tenure_days FROM leads WHERE id = ? LIMIT 1', [lead.id]);
                if (tRows && tRows[0] && tRows[0].tenure_days !== undefined && tRows[0].tenure_days !== null) {
                    lead.tenure_days = tRows[0].tenure_days;
                    if (!lead.tenure)
                        lead.tenure = tRows[0].tenure_days;
                }
            }
            catch (_) { }
        }
        // -------------------------------------------------------------------------
        // 1. Resolve Dedicated Officers across 5 Departments: RM, Credit, FCU, Accounts, Collection
        // -------------------------------------------------------------------------
        try {
            const officers = {
                rm: 'Unassigned',
                credit: 'Unassigned',
                fcu: 'Unassigned',
                accounts: 'Unassigned',
                collection: 'Unassigned',
                rm_id: null,
                credit_id: null,
                fcu_id: null,
                accounts_id: null,
                collection_id: null,
            };
            // 1. RM / Telecaller (Strictly RM/Telecaller roles — never Credit/Sanction/Accounts)
            const isTcRole = (r) => ['TELECALLER', 'TELLECALLER', 'RM', 'CALLER', 'RELATIONSHIP'].some(k => String(r || '').toUpperCase().includes(k));
            if (lead.assigned_agent_name && lead.assigned_agent_name !== 'Unassigned' && !/^\d+$/.test(String(lead.assigned_agent_name))) {
                const [chk] = await db_1.default.query('SELECT id, name, role FROM panel_users WHERE name = ? LIMIT 1', [lead.assigned_agent_name]).catch(() => [[]]);
                if (!chk?.[0] || isTcRole(chk[0].role)) {
                    officers.rm = lead.assigned_agent_name;
                    officers.rm_id = chk?.[0]?.id || lead.assigned_to;
                }
            }
            if (officers.rm === 'Unassigned' && lead.assigned_to) {
                const assignedVal = String(lead.assigned_to).trim();
                const [rmUsers] = await db_1.default.query(`SELECT id, name, role FROM panel_users WHERE (id = CAST(NULLIF(?, '') AS UNSIGNED) AND CAST(NULLIF(?, '') AS UNSIGNED) > 0) OR name = ? LIMIT 1`, [assignedVal, assignedVal, assignedVal]);
                if (rmUsers && rmUsers.length > 0 && isTcRole(rmUsers[0].role)) {
                    officers.rm = rmUsers[0].name;
                    officers.rm_id = rmUsers[0].id;
                }
            }
            if (officers.rm === 'Unassigned' && lead.id) {
                const [tcLogs] = await db_1.default.query(`SELECT tpl.panel_user_id, tpl.user_name, pu.role
                     FROM telecaller_panel_logs tpl
                     LEFT JOIN panel_users pu ON tpl.panel_user_id = pu.id
                     WHERE tpl.lead_id = ? AND tpl.user_name IS NOT NULL AND tpl.user_name != '' AND tpl.user_name NOT IN ('System', 'Admin')
                     ORDER BY (tpl.action = 'STATUS_UPDATE' AND tpl.new_status = 'SENT_TO_CREDIT') DESC, tpl.id DESC LIMIT 5`, [lead.id]).catch(() => [[]]);
                for (const tl of (tcLogs || [])) {
                    if (!tl.role || isTcRole(tl.role)) {
                        officers.rm = tl.user_name;
                        officers.rm_id = tl.panel_user_id || null;
                        break;
                    }
                }
            }
            if (officers.rm === 'Unassigned' && lead.id) {
                const [pLogs] = await db_1.default.query(`SELECT pl.panel_user_id, pl.user_name, pu.role
                     FROM panel_logs pl
                     LEFT JOIN panel_users pu ON pl.panel_user_id = pu.id
                     WHERE pl.lead_id = ? AND UPPER(pl.panel_name) = 'TELECALLER'
                       AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name NOT IN ('System', 'Admin')
                     ORDER BY pl.id DESC LIMIT 5`, [lead.id]).catch(() => [[]]);
                for (const pl of (pLogs || [])) {
                    if (!pl.role || isTcRole(pl.role)) {
                        officers.rm = pl.user_name;
                        officers.rm_id = pl.panel_user_id || null;
                        break;
                    }
                }
            }
            // 2. Credit Officer / Underwriter
            const creditId = lead.credit_assigned_to || lead.credit_manager_id;
            if (lead.credit_officer_name && lead.credit_officer_name !== 'Unassigned') {
                officers.credit = lead.credit_officer_name;
                officers.credit_id = creditId;
            }
            else if (creditId) {
                const [crUsers] = await db_1.default.query(`SELECT id, name FROM panel_users WHERE id = ? OR name = ? LIMIT 1`, [creditId, creditId]);
                if (crUsers && crUsers.length > 0) {
                    officers.credit = crUsers[0].name;
                    officers.credit_id = crUsers[0].id;
                }
                else {
                    officers.credit = String(creditId);
                }
            }
            else if (lead.reviewed_by) {
                const cleanRev = String(lead.reviewed_by).replace(/^Credit Manager:\s*/i, '').trim();
                if (cleanRev && cleanRev !== 'Unassigned') {
                    officers.credit = cleanRev;
                }
            }
            else {
                officers.credit = 'Unassigned';
                officers.credit_id = null;
            }
            // 2.5 Team Leader & Branch Manager & Sanction
            officers.teamLeader = lead.team_leader_name || 'Unassigned';
            officers.team_leader_id = lead.team_leader_id || null;
            officers.manager = lead.branch_manager_name || 'Unassigned';
            officers.branch_manager_id = lead.branch_manager_id || null;
            officers.sanction = lead.sanction_officer_name || 'Unassigned';
            officers.sanction_id = lead.sanction_assigned_to || lead.sanction_manager_id || null;
            // 3. FCU Officer
            if (lead.fi_assigned_to) {
                const [fiUsers] = await db_1.default.query(`SELECT id, name FROM panel_users WHERE id = ? OR name = ? LIMIT 1`, [lead.fi_assigned_to, lead.fi_assigned_to]);
                if (fiUsers && fiUsers.length > 0) {
                    officers.fcu = fiUsers[0].name;
                    officers.fcu_id = fiUsers[0].id;
                }
                else {
                    officers.fcu = String(lead.fi_assigned_to);
                }
            }
            else if (lead.FC_agent && String(lead.FC_agent).trim() !== '' && String(lead.FC_agent).trim() !== 'Unassigned') {
                officers.fcu = String(lead.FC_agent).trim();
            }
            else {
                officers.fcu = 'Unassigned';
                officers.fcu_id = null;
            }
            // 4. Accounts Desk
            const rawSt = String(lead.status || '').toUpperCase();
            const isDisb = ['DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID', 'SENT_TO_ACCOUNTS', 'DISBURSEMENT_IN_PROCESS', 'PAYOUT_INITIATED'].includes(rawSt);
            if (isDisb) {
                const [accLogs] = await db_1.default.query(`SELECT user_name FROM panel_logs WHERE lead_id = ? AND panel_name IN ('OPERATIONS', 'ACCOUNTS') AND user_name NOT IN ('System', 'Admin') ORDER BY id DESC LIMIT 1`, [lead.id]);
                if (accLogs && accLogs.length > 0 && accLogs[0].user_name) {
                    officers.accounts = accLogs[0].user_name;
                }
                else {
                    officers.accounts = 'Charanjeet';
                }
            }
            else {
                officers.accounts = 'Pending Disbursal';
            }
            // 5. Collection Officer
            if (lead.collection_agent && String(lead.collection_agent).trim() !== '' && String(lead.collection_agent).trim().toLowerCase() !== 'null' && String(lead.collection_agent).trim() !== 'unassigned') {
                officers.collection = String(lead.collection_agent).trim();
            }
            else {
                officers.collection = 'Unassigned';
                officers.collection_id = null;
            }
            lead.officers = officers;
            lead.rm_name = officers.rm;
            lead.credit_officer_name = officers.credit;
            lead.fcu_officer_name = officers.fcu;
            lead.accounts_officer_name = officers.accounts;
            lead.collection_officer_name = officers.collection;
            lead.assigned_agent_name = officers.rm;
        }
        catch (officerErr) {
            console.warn('[getLeadById] officer resolution warning:', officerErr?.message);
            lead.officers = {
                rm: 'Unassigned',
                credit: 'Unassigned',
                fcu: lead.FC_agent || 'Unassigned',
                accounts: 'Pending Disbursal',
                collection: lead.collection_agent ? String(lead.collection_agent) : 'Unassigned'
            };
            lead.rm_name = lead.officers.rm;
            lead.credit_officer_name = 'Unassigned';
            lead.fcu_officer_name = lead.officers.fcu;
            lead.accounts_officer_name = 'Pending Disbursal';
            lead.collection_officer_name = lead.officers.collection;
        }
        // -------------------------------------------------------------------------
        // 2. Fetch Reloan History & Multi-Cycle Breakdown (R1, R2, R3...)
        // -------------------------------------------------------------------------
        try {
            const reloanCycles = [];
            const userId = lead.customer_id || lead.user_id;
            // Fetch from reloans table
            const [reloanRows] = await db_1.default.query(`SELECT r.*, 
                        DATE_FORMAT(r.created_at, '%d-%m-%Y') as formatted_date 
                 FROM reloans r 
                 WHERE (r.lead_id = ? OR (r.user_id IS NOT NULL AND r.user_id = ? AND ? > 0)) 
                 ORDER BY r.id ASC`, [lead.id, userId || 0, userId || 0]);
            // Fetch from loans table (completed / active loans for this user/lead)
            const [loanRows] = await db_1.default.query(`SELECT ln.*, 
                        DATE_FORMAT(ln.disbursement_date, '%d-%m-%Y') as formatted_disb_date,
                        DATE_FORMAT(ln.created_at, '%d-%m-%Y') as formatted_date 
                 FROM loans ln 
                 WHERE (ln.lead_id = ? OR (ln.user_id IS NOT NULL AND ln.user_id = ? AND ? > 0))
                 ORDER BY ln.id ASC`, [lead.id, userId || 0, userId || 0]);
            // Map existing reloans records into cycle format
            if (Array.isArray(reloanRows) && reloanRows.length > 0) {
                for (let i = 0; i < reloanRows.length; i++) {
                    const r = reloanRows[i];
                    const cycleCode = r.reloan_cycle || `R${i + 1}`;
                    reloanCycles.push({
                        id: r.id,
                        cycle: cycleCode,
                        reloan_number: r.reloan_number || `${cycleCode}-${r.id}`,
                        loan_account_number: r.reloan_number,
                        requested_amount: Number(r.requested_amount || 0),
                        approved_amount: Number(r.approved_amount || r.requested_amount || 0),
                        principal_amount: Number(r.approved_amount || r.requested_amount || 0),
                        tenure_days: Number(r.tenure_days || 30),
                        interest_rate: Number(r.interest_rate || 1),
                        status: r.status || 'APPROVED',
                        applied_on: r.formatted_date || r.created_at,
                        disbursed_on: r.formatted_date || r.created_at,
                        previous_loan_id: r.previous_loan_id || null,
                        is_current: (lead.is_reloan && lead.reloan_cycle === cycleCode),
                        source_table: 'reloans'
                    });
                }
            }
            // If customer has previous disbursed loans, reflect them as cycles
            if (Array.isArray(loanRows) && loanRows.length > 0) {
                loanRows.forEach((ln, idx) => {
                    const existingMatch = reloanCycles.find(c => c.id === ln.id && c.source_table === 'loans');
                    if (!existingMatch) {
                        const cycleCode = idx === 0 ? 'Fresh (Initial)' : `R${idx}`;
                        reloanCycles.push({
                            id: ln.id,
                            cycle: cycleCode,
                            reloan_number: ln.loan_account_number || `LN-${ln.id}`,
                            loan_account_number: ln.loan_account_number || `LN-${ln.id}`,
                            requested_amount: Number(ln.principal_amount || 0),
                            approved_amount: Number(ln.principal_amount || 0),
                            principal_amount: Number(ln.principal_amount || 0),
                            tenure_days: Number(ln.tenure_days || 30),
                            interest_rate: Number(ln.interest_rate || 1),
                            status: ln.status || 'ACTIVE',
                            applied_on: ln.formatted_date,
                            disbursed_on: ln.formatted_disb_date || ln.formatted_date,
                            previous_loan_id: null,
                            is_current: (lead.loan_id === ln.loan_account_number || lead.id === ln.lead_id),
                            source_table: 'loans'
                        });
                    }
                });
            }
            // Also check if current lead itself has is_reloan or reloan_cycle set
            if (lead.is_reloan || lead.reloan_cycle) {
                const currentCycle = lead.reloan_cycle || 'R1';
                const exists = reloanCycles.some(c => c.cycle === currentCycle);
                if (!exists) {
                    reloanCycles.push({
                        id: lead.id,
                        cycle: currentCycle,
                        reloan_number: lead.application_no || `APP-${lead.id}-${currentCycle}`,
                        loan_account_number: lead.loan_id || null,
                        requested_amount: Number(lead.reloan_amount || lead.requested_amount || lead.loanAmount || 0),
                        approved_amount: Number(lead.approved_amount || lead.loanAmount || 0),
                        principal_amount: Number(lead.approved_amount || lead.loanAmount || 0),
                        tenure_days: Number(lead.tenure_days || 30),
                        interest_rate: 1,
                        status: lead.status || 'IN_PROGRESS',
                        applied_on: lead.appliedOn || lead.receivedOn,
                        disbursed_on: null,
                        previous_loan_id: lead.previous_loan_id || null,
                        is_current: true,
                        source_table: 'leads'
                    });
                }
            }
            lead.reloan_cycles = reloanCycles;
            lead.reloan_count = reloanCycles.length;
        }
        catch (reloanErr) {
            console.warn('[getLeadById] reloan fetch warning:', reloanErr?.message);
            lead.reloan_cycles = [];
            lead.reloan_count = 0;
        }
        // Rejection History & 45-Day Cooling Period Re-application Verification
        try {
            const curLeadId = Number(lead.id || lead.lead_id || 0);
            const curUserId = lead.user_id ? Number(lead.user_id) : null;
            const curMobile = String(lead.mobile || lead.phone || lead.mobile_number || '').replace(/\D/g, '').slice(-10);
            const curPan = String(lead.pan_number || lead.pan || '').trim().toUpperCase();
            // 1. Current lead rejection status & cooling calculation
            const isCurRejected = String(lead.status || '').toUpperCase() === 'REJECTED';
            const curRejDate = lead.rejected_at || lead.updated_at || lead.created_at;
            const curDaysSinceRej = Math.floor((Date.now() - new Date(curRejDate).getTime()) / (1000 * 60 * 60 * 24));
            lead.days_since_current_rejection = curDaysSinceRej;
            lead.is_cooling_completed = isCurRejected && curDaysSinceRej >= 45;
            // 2. Lookup PREVIOUS rejected lead for this applicant
            const matchClauses = [];
            const matchParams = [curLeadId];
            if (curUserId) {
                matchClauses.push('user_id = ?');
                matchParams.push(curUserId);
            }
            if (curMobile && curMobile.length === 10) {
                matchClauses.push('RIGHT(mobile, 10) = ?');
                matchParams.push(curMobile);
            }
            if (curPan && curPan.length === 10) {
                matchClauses.push('UPPER(pan_number) = ?');
                matchParams.push(curPan);
            }
            if (matchClauses.length > 0) {
                const [prevRejRows] = await db_1.default.query(`
                    SELECT id, lead_number, user_id, name, mobile, pan_number, status,
                           rejection_reason, rejected_by, rejected_at, created_at, updated_at
                    FROM leads
                    WHERE status = 'REJECTED'
                      AND id != ?
                      AND (${matchClauses.join(' OR ')})
                    ORDER BY COALESCE(rejected_at, updated_at, created_at) DESC
                    LIMIT 1
                `, matchParams);
                if (prevRejRows && prevRejRows.length > 0) {
                    const prevRej = prevRejRows[0];
                    const prevDate = prevRej.rejected_at || prevRej.updated_at || prevRej.created_at;
                    const prevDaysSince = Math.floor((Date.now() - new Date(prevDate).getTime()) / (1000 * 60 * 60 * 24));
                    const isCoolingFulfilled = prevDaysSince >= 45;
                    lead.is_cooling_reapplied = true;
                    lead.cooling_fulfilled = isCoolingFulfilled;
                    lead.days_since_rejection = prevDaysSince;
                    lead.previous_rejection_reason = prevRej.rejection_reason || 'Declined under credit underwriting criteria';
                    lead.previous_rejected_by = prevRej.rejected_by || 'Credit Officer';
                    lead.previous_rejected_at = prevDate;
                    lead.previous_lead_number = prevRej.lead_number;
                    lead.previous_lead_id = prevRej.id;
                    lead.previous_rejection = {
                        id: prevRej.id,
                        lead_number: prevRej.lead_number,
                        rejection_reason: prevRej.rejection_reason,
                        rejected_by: prevRej.rejected_by,
                        rejected_at: prevDate,
                        days_since_rejection: prevDaysSince,
                        cooling_fulfilled: isCoolingFulfilled
                    };
                }
                else {
                    lead.is_cooling_reapplied = false;
                    lead.previous_rejection = null;
                    lead.previous_rejection_reason = null;
                }
            }
            else {
                lead.is_cooling_reapplied = false;
                lead.previous_rejection = null;
                lead.previous_rejection_reason = null;
            }
        }
        catch (prevRejErr) {
            console.warn('[getLeadById] rejection history check warning:', prevRejErr?.message);
            lead.is_cooling_reapplied = false;
            lead.previous_rejection = null;
            lead.previous_rejection_reason = null;
        }
        return lead;
    }
    /**
     * Strict Branch-Aware Credit Officer Assignment
     * Ensures leads sent to credit are ONLY assigned to credit staff in the EXACT SAME BRANCH.
     * Never assigns across different branches.
     */
    static async assignCreditOfficerByBranch(leadId, changedBy = null) {
        if (!leadId)
            return null;
        try {
            const [curLead] = await db_1.default.query('SELECT id, credit_assigned_to, credit_manager_id, branch_id, assigned_to, team_leader_id FROM leads WHERE id = ? LIMIT 1', [leadId]);
            if (!curLead || curLead.length === 0)
                return null;
            const lead = curLead[0];
            let branchId = lead.branch_id || null;
            // 1. If branch_id is not set directly on lead, resolve from the assigned telecaller/RM
            if (!branchId && lead.assigned_to) {
                const [tcRows] = await db_1.default.query('SELECT branch_id FROM panel_users WHERE (id = ? OR name = ?) AND branch_id IS NOT NULL LIMIT 1', [lead.assigned_to, lead.assigned_to]);
                if (tcRows.length > 0 && tcRows[0].branch_id) {
                    branchId = tcRows[0].branch_id;
                }
            }
            // 2. If still no branch_id, resolve from the staff who triggered the action (changedBy)
            if (!branchId && changedBy) {
                const [cbRows] = await db_1.default.query('SELECT branch_id FROM panel_users WHERE (id = ? OR name = ?) AND branch_id IS NOT NULL LIMIT 1', [changedBy, changedBy]);
                if (cbRows.length > 0 && cbRows[0].branch_id) {
                    branchId = cbRows[0].branch_id;
                }
            }
            // 3. If still no branch_id, resolve from team_leader_id
            if (!branchId && lead.team_leader_id) {
                const [tlRows] = await db_1.default.query('SELECT branch_id FROM panel_users WHERE (id = ? OR name = ?) AND branch_id IS NOT NULL LIMIT 1', [lead.team_leader_id, lead.team_leader_id]);
                if (tlRows.length > 0 && tlRows[0].branch_id) {
                    branchId = tlRows[0].branch_id;
                }
            }
            // Permanently tag branch_id on the lead if resolved
            if (branchId && !lead.branch_id) {
                await db_1.default.query('UPDATE leads SET branch_id = ? WHERE id = ?', [branchId, leadId]).catch(() => { });
            }
            // 4. Verify existing assignment
            const currentCr = lead.credit_assigned_to || lead.credit_manager_id;
            if (currentCr) {
                if (branchId) {
                    const [crBranchRows] = await db_1.default.query('SELECT branch_id, status FROM panel_users WHERE (id = ? OR name = ?) LIMIT 1', [currentCr, currentCr]);
                    // If current credit staff belongs to the SAME branch and is active, keep assignment!
                    if (crBranchRows.length > 0 &&
                        Number(crBranchRows[0].branch_id) === Number(branchId) &&
                        (crBranchRows[0].status === 'ACTIVE' || crBranchRows[0].status === '1')) {
                        return { assigned: true, status: 'EXISTING_BRANCH_STAFF', staffId: currentCr };
                    }
                    // Mismatched branch or inactive staff! Reset so it reassigns strictly to the correct branch
                    console.log(`[assignCreditOfficerByBranch] Reassigning lead #${leadId}: previous credit staff (${currentCr}) was not in branch #${branchId}`);
                }
                else {
                    return { assigned: true, status: 'EXISTING_NO_BRANCH', staffId: currentCr };
                }
            }
            // 5. Query active credit staff belonging STRICTLY to this branch
            let assignedCr = null;
            if (branchId) {
                const [crOfficers] = await db_1.default.query(`SELECT pu.id, pu.name, pu.branch_id, COUNT(l.id) as case_count
                     FROM panel_users pu
                     LEFT JOIN leads l ON (
                         (l.credit_assigned_to = pu.id OR l.credit_manager_id = pu.id OR l.credit_assigned_to = pu.name) 
                         AND l.status IN ('SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'CREDIT_IN_PROGRESS', 'PROCEED_TO_CAM')
                     )
                     WHERE (pu.role IN ('CREDIT', 'CREDIT_MANAGER', 'CREDIT_OFFICER'))
                       AND (pu.status = 'ACTIVE' OR pu.status = '1')
                       AND pu.branch_id = ?
                     GROUP BY pu.id, pu.name, pu.branch_id
                     ORDER BY case_count ASC, pu.id ASC
                     LIMIT 1`, [branchId]);
                if (crOfficers && crOfficers.length > 0) {
                    assignedCr = crOfficers[0];
                }
                else {
                    console.warn(`[assignCreditOfficerByBranch] No active credit staff found in branch #${branchId} for lead #${leadId}. Keeping lead in branch pool without cross-branch assignment.`);
                    // User requirement: "ensure ki jis brnach me case hai usi brnach ke credit staff ko assign ho... kisi other brnach ke credit staff ko nhi"
                    // NEVER assign to another branch! Clear any previous cross-branch assignment.
                    await db_1.default.query('UPDATE leads SET credit_assigned_to = NULL, credit_manager_id = NULL, reviewed_by = NULL WHERE id = ?', [leadId]);
                    return { assigned: false, reason: `No credit staff in branch #${branchId}` };
                }
            }
            else {
                // Lead has no branch anywhere: check central credit staff (branch_id IS NULL)
                const [crOfficers] = await db_1.default.query(`SELECT pu.id, pu.name, pu.branch_id, COUNT(l.id) as case_count
                     FROM panel_users pu
                     LEFT JOIN leads l ON (
                         (l.credit_assigned_to = pu.id OR l.credit_manager_id = pu.id OR l.credit_assigned_to = pu.name) 
                         AND l.status IN ('SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'CREDIT_IN_PROGRESS', 'PROCEED_TO_CAM')
                     )
                     WHERE (pu.role IN ('CREDIT', 'CREDIT_MANAGER', 'CREDIT_OFFICER'))
                       AND (pu.status = 'ACTIVE' OR pu.status = '1')
                       AND (pu.branch_id IS NULL OR pu.branch_id = 0)
                     GROUP BY pu.id, pu.name, pu.branch_id
                     ORDER BY case_count ASC, pu.id ASC
                     LIMIT 1`);
                if (crOfficers && crOfficers.length > 0) {
                    assignedCr = crOfficers[0];
                }
            }
            if (assignedCr) {
                await db_1.default.query('UPDATE leads SET credit_assigned_to = ?, credit_manager_id = ?, reviewed_by = ?, credit_assigned_at = CURRENT_TIMESTAMP WHERE id = ?', [assignedCr.id, assignedCr.id, assignedCr.name, leadId]);
                console.log(`[assignCreditOfficerByBranch] Lead #${leadId} (Branch #${branchId}) assigned to Credit Officer: ${assignedCr.name} (ID: ${assignedCr.id})`);
                return { assigned: true, creditOfficer: assignedCr, branchId };
            }
        }
        catch (err) {
            console.error('[assignCreditOfficerByBranch] Error:', err);
        }
        return null;
    }
    /**
     * Validate all mandatory documents & details before forwarding a case to Credit.
     */
    static async validateMandatoryCreditRequirements(leadId, lead, pendingOverrides = {}) {
        const { DocumentModel } = require('../../user/models/DocumentModel');
        const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        let leadPan = String(pendingOverrides.pan_number ?? pendingOverrides.pan ?? lead?.pan_number ?? lead?.pan ?? '').trim().toUpperCase();
        let officialEmail = String(pendingOverrides.official_email ?? pendingOverrides.corporateEmail ?? pendingOverrides.work_email ??
            lead?.official_email ?? lead?.corporateEmail ?? lead?.work_email ?? '').trim();
        let residenceType = String(pendingOverrides.residence_type ?? pendingOverrides.residenceType ??
            lead?.residence_type ?? lead?.residenceType ?? lead?.address_type ?? '').trim();
        const uId = lead?.user_id || lead?.customer_id || null;
        const mob = String(lead?.mobile || lead?.phone || '').replace(/\D/g, '').slice(-10);
        if (uId && (!panRegex.test(leadPan) || !officialEmail || !residenceType)) {
            try {
                const [uRows] = await db_1.default.query('SELECT pan_number, pan, official_email, residence_type FROM users WHERE id = ? LIMIT 1', [uId]);
                if (uRows && uRows[0]) {
                    if (!panRegex.test(leadPan) && (uRows[0].pan_number || uRows[0].pan)) {
                        leadPan = String(uRows[0].pan_number || uRows[0].pan).trim().toUpperCase();
                    }
                    if (!officialEmail && uRows[0].official_email) {
                        officialEmail = String(uRows[0].official_email).trim();
                    }
                    if (!residenceType && uRows[0].residence_type) {
                        residenceType = String(uRows[0].residence_type).trim();
                    }
                }
            }
            catch (_) { }
        }
        if (!panRegex.test(leadPan) && (uId || mob)) {
            try {
                const [lRows] = await db_1.default.query('SELECT pan_number, pan FROM leads WHERE (user_id = ? OR mobile LIKE ?) AND pan_number IS NOT NULL AND pan_number != "" ORDER BY id DESC LIMIT 1', [uId || 0, `%${mob}`]);
                if (lRows?.[0]?.pan_number || lRows?.[0]?.pan) {
                    const foundPan = String(lRows[0].pan_number || lRows[0].pan).trim().toUpperCase();
                    if (panRegex.test(foundPan)) {
                        leadPan = foundPan;
                        await db_1.default.query('UPDATE leads SET pan_number = ? WHERE id = ?', [foundPan, leadId]).catch(() => { });
                    }
                }
            }
            catch (_) { }
        }
        const customerId = uId || lead?.id || leadId;
        const targetLeadId = lead?.lead_number || lead?.leadId || lead?.id || leadId;
        let docs = [];
        try {
            docs = await DocumentModel.getDocuments(customerId, targetLeadId);
        }
        catch (docErr) {
            console.warn('[validateMandatoryCreditRequirements] Document load warning:', docErr?.message);
        }
        const validDocs = (Array.isArray(docs) ? docs : []).filter((d) => {
            const st = String(d?.panel_verification_status || d?.panelVerificationStatus || d?.status || '').toUpperCase().trim();
            return st !== 'REJECTED';
        });
        const getDocText = (d) => `${d?.doc_type || d?.docType || d?.type || ''} ${d?.name || ''} ${d?.fileName || d?.file_name || ''} ${d?.storedFilename || d?.stored_filename || ''} ${d?.file_path || d?.filePath || ''}`.toLowerCase();
        const hasAadhaarFront = validDocs.some((d) => {
            const t = getDocText(d);
            return (t.includes('aadhaar') || t.includes('aadhar')) && t.includes('front');
        });
        const hasAadhaarBack = validDocs.some((d) => {
            const t = getDocText(d);
            return (t.includes('aadhaar') || t.includes('aadhar')) && t.includes('back');
        });
        const hasPanDoc = validDocs.some((d) => {
            const t = getDocText(d);
            return t.includes('pan') && !t.includes('company') && !t.includes('panel');
        });
        const hasValidPanNum = panRegex.test(leadPan);
        const hasExplicit3MonthSalary = validDocs.some((d) => {
            const t = getDocText(d);
            const isSal = t.includes('salary') || t.includes('payslip') || t.includes('pay_slip');
            return isSal && (t.includes('3 month') || t.includes('3_month') || t.includes('3month') || t.includes('three month') || t.includes('last 3') || t.includes('last_3'));
        });
        const individualSalarySlips = validDocs.filter((d) => {
            const t = getDocText(d);
            return (t.includes('salary') || t.includes('payslip') || t.includes('pay_slip')) &&
                !t.includes('salary_certificate') && !t.includes('salary certificate');
        });
        const hasLast3MonthsSalarySlip = hasExplicit3MonthSalary || individualSalarySlips.length >= 3;
        const hasLast6MonthsBankStatement = validDocs.some((d) => {
            const t = getDocText(d);
            const isBank = t.includes('bank') || t.includes('statement') || t.includes('stmt') || t.includes('passbook');
            return isBank && (t.includes('6 month') || t.includes('6_month') || t.includes('6month') ||
                t.includes('six month') || t.includes('last 6') || t.includes('last_6') || t.includes('last6'));
        });
        const isRentedProfile = /rent/i.test(residenceType);
        const hasOwnershipProof = validDocs.some((d) => {
            const t = getDocText(d);
            return t.includes('ownership') || t.includes('utility') || t.includes('electric') ||
                t.includes('water') || t.includes('gas') || t.includes('wifi') || t.includes('wi-fi') ||
                t.includes('broadband') || t.includes('internet_bill') || t.includes('internet bill') ||
                t.includes('power_bill') || t.includes('light_bill');
        });
        const hasRentAgreement = validDocs.some((d) => {
            const t = getDocText(d);
            return t.includes('rent') || t.includes('lease');
        });
        const hasOfferOrCompanyId = validDocs.some((d) => {
            const t = getDocText(d);
            return t.includes('offer') || t.includes('joining') || t.includes('employment_letter') ||
                t.includes('employment letter') || t.includes('appointment') ||
                t.includes('company_id') || t.includes('company id') ||
                t.includes('employee_id') || t.includes('employee id') ||
                t.includes('office_id') || t.includes('office id') ||
                t.includes('id_card') || t.includes('id card');
        });
        const hasCancelledCheque = validDocs.some((d) => {
            const t = getDocText(d);
            return t.includes('cancelled_cheque') || t.includes('canceled_cheque') ||
                t.includes('cancel_cheque') || t.includes('cancel cheque') ||
                t.includes('cheque') || t.includes('check_leaf');
        });
        const hasOfficialEmailDoc = validDocs.some((d) => {
            const t = getDocText(d);
            return t.includes('official') && (t.includes('mail') || t.includes('email'));
        });
        const hasOfficialEmail = (officialEmail && officialEmail !== '—' && officialEmail.toUpperCase() !== 'N/A' && emailRegex.test(officialEmail)) || hasOfficialEmailDoc;
        const missingDocs = [];
        if (!hasAadhaarFront)
            missingDocs.push('KYC Aadhaar (Front)');
        if (!hasAadhaarBack)
            missingDocs.push('KYC Aadhaar (Back)');
        if (!hasPanDoc)
            missingDocs.push('PAN Card Document');
        if (!hasValidPanNum)
            missingDocs.push('Valid 10-character PAN Number');
        if (!hasLast3MonthsSalarySlip)
            missingDocs.push('Last 3 Months Salary Slip');
        if (!hasLast6MonthsBankStatement)
            missingDocs.push('Last 6 Months Bank Statement');
        if (isRentedProfile) {
            if (!hasRentAgreement)
                missingDocs.push('Rent Agreement (Required for Rented Profile)');
        }
        else {
            if (!hasOwnershipProof)
                missingDocs.push('Ownership Proof (Electricity / Water / Gas / WIFI Bill)');
        }
        if (!hasOfferOrCompanyId)
            missingDocs.push('Offer Letter / Company ID Card');
        if (!hasCancelledCheque)
            missingDocs.push('Cancelled Cheque');
        if (!hasOfficialEmail)
            missingDocs.push('Official Mail ID');
        if (missingDocs.length > 0) {
            const err = new Error(`Cannot send case to Credit Panel. Missing mandatory documents/details: ${missingDocs.join(', ')}`);
            err.statusCode = 400;
            err.missingDocs = missingDocs;
            throw err;
        }
        return { ok: true, missingDocs: [], isRentedProfile };
    }
    /**
     * Update lead stage/status
     */
    static async updateStatus(leadId, newStatus, changedBy = null, remarks = null, data = null) {
        const lead = await this.getLeadById(leadId);
        if (!lead)
            return false;
        const oldStatus = lead.application_status || lead.lead_status || 'NEW_LEAD';
        // Map status to valid leads table ENUM
        let validStatus = 'NEW_LEAD';
        const clean = String(newStatus || '').toUpperCase().trim();
        const validEnums = [
            'NEW_LEAD', 'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'TELECALLER_COMPLETED', 'SENT_TO_FCU',
            'FCU_APPROVED', 'FCU_FIELD_VERIFICATION', 'FCU_FIELD_WAIVE',
            'SENT_TO_FIELDVERIFICATION', 'Sent_to_fieldverification',
            'WAIVE_FIELDVERIFICATION', 'Waive_fieldverification', 'Waive_fieldverificationl',
            'FI_COMPLETE', 'Fi_complete', 'SENT_TO_CREDIT_BY_FCU',
            'SENT_TO_CREDIT', 'SENT_TO_FCU_BY_CREDIT', 'PROCEED_TO_CAM', 'CAM_SAVED',
            'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED',
            'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'ENACH_PENDING', 'ENACH_ACTIVE',
            'SENT_TO_ACCOUNTS', 'DISBURSED', 'REJECTED', 'CLOSED'
        ];
        if (validEnums.includes(clean)) {
            validStatus = clean;
        }
        else if (clean === 'NEW' || clean === 'NEW LEAD') {
            validStatus = 'NEW_LEAD';
        }
        else if (clean === 'COMPLETED' || clean === 'TELECALLER_COMPLETED' || (clean.includes('COMPLETED') && !clean.includes('CREDIT') && !clean.includes('REVIEW') && !clean.includes('FCU') && !clean.includes('FI'))) {
            validStatus = 'TELECALLER_COMPLETED';
        }
        else if (clean.includes('SENT_TO_CREDIT_BY_FCU')) {
            validStatus = 'SENT_TO_CREDIT_BY_FCU';
        }
        else if (clean.includes('SENT_TO_CREDIT') || clean === 'SENT TO CREDIT' || clean.includes('CREDIT_PENDING') || clean.includes('REVIEW') || clean.includes('SUBMITTED TO REVIEW') || clean.includes('SENT_TO_FCU') || clean === 'SENT TO FCU' || clean.includes('FCU')) {
            validStatus = 'SENT_TO_CREDIT';
        }
        else if (clean.includes('PROCEED_TO_CAM') || clean.includes('CREDIT_APPROVED') || clean === 'APPROVED' || clean.includes('SENT_TO_SANCTION') || clean === 'SENT TO SANCTION') {
            validStatus = 'PROCEED_TO_CAM';
        }
        else if (clean.includes('CAM_SAVED') || clean.includes('CAM SAVED')) {
            validStatus = 'CAM_SAVED';
        }
        else if (clean.includes('SANCTION_ACCEPTED')) {
            validStatus = 'SANCTION_ACCEPTED';
        }
        else if (clean.includes('SANCTION_SENT') || clean.includes('SANCTION')) {
            validStatus = 'SANCTION_SENT';
        }
        else if (clean.includes('AGREEMENT_ACCEPTED')) {
            validStatus = 'AGREEMENT_ACCEPTED';
        }
        else if (clean.includes('AGREEMENT_SENT') || clean.includes('AGREEMENT')) {
            validStatus = 'AGREEMENT_SENT';
        }
        else if (clean.includes('VIDEO_KYC_ACCEPTED')) {
            validStatus = 'VIDEO_KYC_ACCEPTED';
        }
        else if (clean.includes('VIDEO_KYC_SENT') || clean.includes('VIDEO_KYC') || clean.includes('VKYC')) {
            validStatus = 'VIDEO_KYC_SENT';
        }
        else if (clean.includes('ENACH_ACTIVE')) {
            validStatus = 'ENACH_ACTIVE';
        }
        else if (clean.includes('ENACH_PENDING') || clean.includes('ENACH') || clean.includes('NACH')) {
            validStatus = 'ENACH_PENDING';
        }
        else if (clean.includes('SENT_TO_ACCOUNTS') || clean.includes('ACCOUNTS') || clean.includes('DISBURSEMENT_PENDING')) {
            validStatus = 'SENT_TO_ACCOUNTS';
        }
        else if (clean.includes('REJECT')) {
            validStatus = 'REJECTED';
        }
        else if (clean.includes('DISBURSE')) {
            validStatus = 'DISBURSED';
        }
        else if (clean.includes('CLOSE')) {
            validStatus = 'CLOSED';
        }
        else if (clean.includes('IN_PROGRESS') || clean.includes('IN PROGRESS') || clean.includes('FOLLOW')) {
            validStatus = 'TELECALLER_IN_PROGRESS';
        }
        else if (clean.includes('HOLD') || clean.includes('PENDING')) {
            validStatus = 'TELECALLER_PENDING';
        }
        else {
            validStatus = 'TELECALLER_PENDING';
        }
        // Strict Requirement: Never allow forwarding to Credit without all mandatory KYC/income/residency/employment docs
        if (validStatus === 'SENT_TO_CREDIT' || validStatus === 'SENT_TO_CREDIT_BY_FCU' || validStatus === 'CREDIT_PENDING') {
            await this.validateMandatoryCreditRequirements(leadId, lead, data || {});
        }
        // Only update loan_id if provided manually by credit manager / staff
        if (data && data.loan_id !== undefined) {
            const manualLoanId = data.loan_id && String(data.loan_id).trim() !== '' ? String(data.loan_id).trim() : null;
            await db_1.default.query('UPDATE leads SET status = ?, loan_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [validStatus, manualLoanId, leadId]);
        }
        else {
            await db_1.default.query('UPDATE leads SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [validStatus, leadId]);
        }
        // Also sync applications table
        try {
            await db_1.default.query('UPDATE applications SET current_status = ?, updated_at = CURRENT_TIMESTAMP WHERE lead_id = ? OR id = ?', [validStatus, leadId, lead.application_id || leadId]);
        }
        catch (_) { }
        // Auto-assign credit officer strictly within the same branch if status is SENT_TO_CREDIT / SENT_TO_CREDIT_BY_FCU
        if (validStatus === 'SENT_TO_CREDIT' || validStatus === 'SENT_TO_CREDIT_BY_FCU') {
            // Ensure the submitting RM remains permanently tagged as assigned_to so it never disappears from their Approved tab
            if (changedBy && (!lead.assigned_to || lead.assigned_to === '0' || String(lead.assigned_to).toLowerCase() === 'unassigned')) {
                await db_1.default.query('UPDATE leads SET assigned_to = ? WHERE id = ?', [changedBy, leadId]).catch(() => { });
            }
            await this.assignCreditOfficerByBranch(leadId, changedBy);
        }
        // Record in telecaller_panel_logs
        let staffName = 'Telecaller';
        if (changedBy) {
            try {
                const [pu] = await db_1.default.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [changedBy]);
                if (pu.length > 0)
                    staffName = pu[0].name;
            }
            catch (_) { }
        }
        try {
            await db_1.default.query(`INSERT INTO telecaller_panel_logs (
                    lead_id, panel_user_id, user_name, action, old_status, new_status, remarks
                ) VALUES (?, ?, ?, 'STATUS_UPDATE', ?, ?, ?)`, [leadId, changedBy || null, staffName, oldStatus, validStatus, remarks || `Status updated to ${validStatus}`]);
        }
        catch (_) { }
        // Also track in unified panel_logs
        try {
            await db_1.default.query(`INSERT INTO panel_logs (
                    lead_id, panel_user_id, panel_name, user_name, action, old_status, new_status, remarks
                ) VALUES (?, ?, 'TELECALLER', ?, 'STATUS_UPDATE', ?, ?, ?)`, [leadId, changedBy || null, staffName, oldStatus, validStatus, remarks || `Status updated to ${validStatus}`]);
        }
        catch (_) { }
        // Send rejection email if status is changed to REJECTED
        if (validStatus === 'REJECTED') {
            try {
                const rejReason = remarks || (data && (data.rejectionReasons || data.rejectionReason || data.reason)) || null;
                await db_1.default.query('UPDATE leads SET rejection_reason = COALESCE(?, rejection_reason), rejected_by = COALESCE(?, rejected_by), rejected_at = CURRENT_TIMESTAMP WHERE id = ?', [rejReason, staffName, leadId]).catch(() => { });
                let userEmail = lead.email || lead.personal_email || lead.user_email || '';
                let customerName = lead.name || lead.first_name || 'Applicant';
                if (!userEmail) {
                    try {
                        const cleanMob = String(lead.mobile || '').replace(/\D/g, '').slice(-10);
                        const [uRows] = await db_1.default.query('SELECT email, personal_email, name, first_name, last_name FROM users WHERE id = ? OR id = ? OR (mobile_number = ? AND ? != "") OR (phone = ? AND ? != "") LIMIT 1', [lead.customer_id || 0, lead.user_id || 0, cleanMob, cleanMob, cleanMob, cleanMob]);
                        if (uRows.length > 0) {
                            userEmail = uRows[0].email || uRows[0].personal_email || '';
                            if (uRows[0].name)
                                customerName = uRows[0].name;
                        }
                    }
                    catch (_) { }
                }
                if (userEmail) {
                    const appId = lead.application_number || lead.lead_number || `FL-${String(lead.id).padStart(6, '0')}`;
                    const reqAmount = lead.loan_amount || lead.amount || lead.monthly_income || 50000;
                    const appDate = lead.appliedOn || lead.receivedOn || null;
                    (0, emailService_1.sendApplicationRejectionEmail)(userEmail, appId, customerName, reqAmount, appDate, null).then(sent => {
                        console.log(`[Manual Rejection Email] 📧 Dispatched to ${userEmail} for lead #${leadId} (Result: ${sent})`);
                    }).catch(err => {
                        console.warn('[Manual Rejection Email Error]:', err.message);
                    });
                }
            }
            catch (rejErr) {
                console.warn('[Manual Rejection Handler Error]:', rejErr.message);
            }
        }
        return true;
    }
    /**
     * Add call log to telecaller_panel_logs
     */
    static async addCallLog(leadId, agentId, disposition, durationSeconds = 0, remarks = null) {
        let staffName = 'Telecaller';
        if (agentId) {
            try {
                const [pu] = await db_1.default.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [agentId]);
                if (pu.length > 0)
                    staffName = pu[0].name;
            }
            catch (_) { }
        }
        const [result] = await db_1.default.query(`INSERT INTO telecaller_panel_logs (
                lead_id, panel_user_id, user_name, action,
                call_disposition, call_duration_seconds, remarks
            ) VALUES (?, ?, ?, 'CALL_LOG', ?, ?, ?)`, [
            leadId,
            agentId || null,
            staffName,
            disposition || 'CONTACTED',
            Number(durationSeconds) || 0,
            remarks || null
        ]);
        // Also record in unified panel_logs (where all staff logs are aggregated)
        try {
            await db_1.default.query(`INSERT INTO panel_logs (
                    lead_id, panel_user_id, panel_name, user_name, action, remarks, details
                ) VALUES (?, ?, 'TELECALLER', ?, 'CALL_LOG', ?, ?)`, [
                leadId,
                agentId || null,
                staffName,
                remarks || `Call Logged: ${disposition || 'CONTACTED'} (${durationSeconds}s)`,
                JSON.stringify({ disposition, durationSeconds, panel: 'TELECALLER' })
            ]);
        }
        catch (_) { }
        return result.insertId;
    }
    /**
     * Get call logs for a lead from telecaller_panel_logs
     */
    static async getCallLogs(leadId) {
        const [rows] = await db_1.default.query(`SELECT * FROM telecaller_panel_logs
             WHERE lead_id = ?
             ORDER BY created_at DESC`, [leadId]);
        return rows;
    }
    /**
     * Assign lead to telecaller
     */
    static async assignLead(leadId, telecallerId, assignedBy = null) {
        await db_1.default.query('UPDATE leads SET assigned_to = ? WHERE id = ?', [telecallerId, leadId]);
        try {
            let staffName = 'Admin';
            if (assignedBy) {
                const [pu] = await db_1.default.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [assignedBy]);
                if (pu.length > 0)
                    staffName = pu[0].name;
            }
            await db_1.default.query(`INSERT INTO panel_notes (lead_id, panel_user_id, panel_name, user_name, note)
                 VALUES (?, ?, 'ADMIN', ?, ?)`, [leadId, assignedBy || null, staffName, `Assigned lead to agent ID ${telecallerId}`]);
        }
        catch (_) { }
    }
    static async updateLeadLoanId(leadId, loanId) {
        const cleanLoanId = loanId && String(loanId).trim() !== '' ? String(loanId).trim() : null;
        await db_1.default.query('UPDATE leads SET loan_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? OR lead_number = ?', [cleanLoanId, leadId, leadId]);
        // Record in unified panel_logs
        try {
            await db_1.default.query(`INSERT INTO panel_logs (lead_id, panel_name, user_name, action, remarks, details)
                 VALUES (?, 'TELECALLER', 'Telecaller', 'LOAN_ID_UPDATED', ?, ?)`, [leadId, `[TELECALLER] Loan ID updated to ${cleanLoanId || 'None'}`, JSON.stringify({ loan_id: cleanLoanId, panel: 'TELECALLER' })]);
        }
        catch (_) { }
        // Also synchronize to loans table
        if (cleanLoanId) {
            try {
                const [existingLoans] = await db_1.default.query('SELECT id, status FROM loans WHERE lead_id = ? OR loan_account_number = ? LIMIT 1', [leadId, cleanLoanId]);
                const [leadRows] = await db_1.default.query('SELECT * FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [leadId, leadId]);
                if (leadRows.length > 0) {
                    const ld = leadRows[0];
                    const isDisbursed = (String(ld.status || '').toUpperCase() === 'DISBURSED' ||
                        String(ld.current_stage || '').toUpperCase() === 'DISBURSED');
                    if (existingLoans.length > 0) {
                        // Ensure loan is only ACTIVE if the lead is actually DISBURSED!
                        const targetStatus = isDisbursed ? 'ACTIVE' : (existingLoans[0].status === 'ACTIVE' ? 'PENDING' : (existingLoans[0].status || 'PENDING'));
                        const disbDate = isDisbursed ? (ld.disbursed_at || new Date().toISOString().slice(0, 10)) : null;
                        await db_1.default.query('UPDATE loans SET loan_account_number = ?, status = ?, disbursement_date = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [cleanLoanId, targetStatus, disbDate, existingLoans[0].id]);
                    }
                    else {
                        const [cams] = await db_1.default.query('SELECT loan_recommended, loan_approved, loan_amount, tenure_days, roi_daily_percent, processing_fee, total_amount_payable, interest_amount FROM cam_details WHERE lead_id = ? OR user_id = ? ORDER BY id DESC LIMIT 1', [ld.id, ld.user_id]).catch(() => [[]]);
                        const cam = cams && cams[0] ? cams[0] : {};
                        const principal = Number(ld.approved_amount || cam.loan_recommended || cam.loan_approved || cam.loan_amount || 5000);
                        const dailyRoi = Number(cam.roi_daily_percent || ld.daily_roi || ld.roi || 1.0);
                        const tenureDays = Number(cam.tenure_days || ld.tenure_days || 8);
                        const interest = Number(cam.interest_amount || Math.round(principal * (dailyRoi / 100) * tenureDays));
                        const fees = Number(cam.processing_fee || ld.processing_fee || ld.fees_amount || 500);
                        const totalPayable = Number(cam.total_amount_payable || (principal + interest));
                        const loanStatus = isDisbursed ? 'ACTIVE' : 'PENDING';
                        const disbDate = isDisbursed ? (ld.disbursed_at || new Date().toISOString().slice(0, 10)) : null;
                        await db_1.default.query(`INSERT INTO loans (
                                loan_account_number, lead_id, user_id,
                                principal_amount, interest_amount, fees_amount, total_payable,
                                tenure_days, interest_rate, disbursement_date, maturity_date,
                                status
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? IS NOT NULL THEN DATE_ADD(?, INTERVAL ? DAY) ELSE NULL END, ?)
                            ON DUPLICATE KEY UPDATE 
                                loan_account_number = VALUES(loan_account_number), 
                                principal_amount = VALUES(principal_amount), 
                                total_payable = VALUES(total_payable), 
                                status = VALUES(status),
                                disbursement_date = VALUES(disbursement_date),
                                maturity_date = VALUES(maturity_date),
                                updated_at = CURRENT_TIMESTAMP`, [
                            cleanLoanId,
                            ld.id,
                            ld.user_id,
                            principal,
                            interest,
                            fees,
                            totalPayable,
                            tenureDays,
                            dailyRoi,
                            disbDate,
                            disbDate,
                            disbDate,
                            tenureDays,
                            loanStatus
                        ]);
                    }
                }
            }
            catch (err) {
                console.error('[updateLeadLoanId] Error syncing to loans table:', err);
            }
        }
        return { success: true, loan_id: cleanLoanId };
    }
    static async ensureOptionalEditableColumns() {
        if (this._optionalEditableColumnsEnsured)
            return;
        this._optionalEditableColumnsEnsured = true;
        try {
            const [uCols] = await db_1.default.query('SHOW COLUMNS FROM users');
            const [lCols] = await db_1.default.query('SHOW COLUMNS FROM leads');
            const existingUsersCols = new Set((uCols || []).map((c) => String(c.Field)));
            const existingLeadsCols = new Set((lCols || []).map((c) => String(c.Field)));
            const needed = [
                { tbl: 'users', col: 'alternate_mobile', ddl: 'ALTER TABLE users ADD COLUMN alternate_mobile VARCHAR(30) NULL' },
                { tbl: 'users', col: 'address_line2', ddl: 'ALTER TABLE users ADD COLUMN address_line2 VARCHAR(255) NULL' },
                { tbl: 'users', col: 'employed_since', ddl: 'ALTER TABLE users ADD COLUMN employed_since VARCHAR(100) NULL' },
                { tbl: 'users', col: 'account_type', ddl: 'ALTER TABLE users ADD COLUMN account_type VARCHAR(50) NULL' },
                { tbl: 'users', col: 'reference1_address', ddl: 'ALTER TABLE users ADD COLUMN reference1_address TEXT NULL' },
                { tbl: 'users', col: 'reference2_address', ddl: 'ALTER TABLE users ADD COLUMN reference2_address TEXT NULL' },
                { tbl: 'leads', col: 'alternate_mobile', ddl: 'ALTER TABLE leads ADD COLUMN alternate_mobile VARCHAR(30) NULL' },
                { tbl: 'leads', col: 'tenure_days', ddl: 'ALTER TABLE leads ADD COLUMN tenure_days INT NULL' },
                { tbl: 'leads', col: 'application_no', ddl: 'ALTER TABLE leads ADD COLUMN application_no VARCHAR(100) NULL' },
                { tbl: 'leads', col: 'lead_reference_no', ddl: 'ALTER TABLE leads ADD COLUMN lead_reference_no VARCHAR(100) NULL' }
            ];
            for (const item of needed) {
                const colSet = item.tbl === 'users' ? existingUsersCols : existingLeadsCols;
                if (!colSet.has(item.col)) {
                    try {
                        await db_1.default.query(item.ddl);
                    }
                    catch (_) { }
                }
            }
        }
        catch (_) { }
    }
    /**
     * Master Multi-Table Lead and Customer Details Update (RM Universal Editor)
     */
    static async updateLeadFields(identifier, payload, editorInfo = {}) {
        if (!identifier || !payload || typeof payload !== 'object') {
            throw new Error('Invalid update parameters');
        }
        await this.ensureOptionalEditableColumns();
        const lead = await this.getLeadById(identifier);
        if (!lead) {
            throw new Error('Lead not found in database');
        }
        const leadId = lead.id || lead.lead_id;
        const currentUserId = lead.user_id || lead.customer_id;
        // Extract and normalize all possible editable fields
        const { 
        // Personal
        name, first_name, last_name, gender, date_of_birth, dob, mobile, mobile_number, phone, alternate_mobile, alternateMobile, whatsapp_number, whatsappNumber, email, personal_email, personalEmail, father_name, mother_name, marital_status, religion, education, residence_type, residence_since, 
        // Address
        current_address, address, address_line1, address_line2, address_line_2, city, state, pincode, 
        // Identification / KYC
        pan_number, pan, pan_name, name_on_pan, pan_dob, aadhaar_number, aadhaar, aadhaar_name, care_of, aadhaar_address, aadhaar_district, aadhaar_state, aadhaar_pincode, aadhaar_verified_on, uan, uan_employer, uan_designation, uan_establishment_id, uan_member_id, uan_joined_on, uan_exit_date, uan_date_of_exit_marked, uan_office_location, uan_employment_type, uan_name, uan_mobile, uan_gender, uan_dob, uan_is_employed, uan_leave_reason, uan_verified_on, uan_count, uan_previous_employer, 
        // Employment
        employment_type, employer_name, company_name, company_type, industry, designation, employed_since, employedSince, official_email, corporateEmail, work_email, salary_date, salary_mode, monthly_income, salary, income, work_address, workplace_address, office_address, workAddress, work_city, office_city, workCity, work_state, office_state, workState, work_pincode, office_pincode, workPincode, 
        // Banking
        bank_name, account_number, bank_account_number, ifsc_code, bank_ifsc, account_holder_name, bank_account_name, branch_name, bank_branch, bank_account_type, account_type, accountType, 
        // Loan / Pipeline
        application_no, applicationNo, lead_reference_no, leadReferenceNo, requested_amount, loan_amount, loanAmount, approved_amount, sanctioned_amount, loan_purpose, purpose, existing_loan, obligations, appraised_obligations, tenure, tenure_days, tenureDays, loan_id, loanId, status, lead_status, stage, priority, source, campaign, source_reference, assigned_to, cibil_score, crif_score, experian_score, notes, remarks, rejection_reason, 
        // References (Slots 1 to 8)
        reference1_name, reference1_phone, reference1_relation, reference1_address, reference2_name, reference2_phone, reference2_relation, reference2_address, reference3_name, reference3_phone, reference3_relation, reference3_address, reference4_name, reference4_phone, reference4_relation, reference4_address, reference5_name, reference5_phone, reference5_relation, reference5_address, reference6_name, reference6_phone, reference6_relation, reference6_address, reference7_name, reference7_phone, reference7_relation, reference7_address, reference8_name, reference8_phone, reference8_relation, reference8_address, references } = payload;
        const effectiveName = (name !== undefined ? name : (first_name ? `${first_name} ${last_name || ''}`.trim() : undefined));
        const effectiveMobile = (mobile !== undefined ? mobile : (mobile_number !== undefined ? mobile_number : phone));
        const effectiveAltMobile = (alternate_mobile !== undefined ? alternate_mobile : alternateMobile);
        const effectiveWhatsapp = (whatsapp_number !== undefined ? whatsapp_number : whatsappNumber);
        const effectiveEmail = (email !== undefined ? email : (personal_email !== undefined ? personal_email : personalEmail));
        const effectivePan = (pan_number !== undefined ? pan_number : pan);
        const effectiveAadhaar = (aadhaar_number !== undefined ? aadhaar_number : aadhaar);
        const effectiveDob = (date_of_birth !== undefined ? date_of_birth : dob);
        const effectiveAddress = (current_address !== undefined ? current_address : (address !== undefined ? address : address_line1));
        const effectiveAddressLine2 = (address_line2 !== undefined ? address_line2 : address_line_2);
        const effectiveEmployer = (employer_name !== undefined ? employer_name : company_name);
        const effectiveEmployedSince = (employed_since !== undefined ? employed_since : employedSince);
        const effectiveWorkEmail = (official_email !== undefined ? official_email : (corporateEmail !== undefined ? corporateEmail : work_email));
        const effectiveIncome = (monthly_income !== undefined ? monthly_income : (salary !== undefined ? salary : income));
        const effectiveReqAmount = (requested_amount !== undefined ? requested_amount : (loan_amount !== undefined ? loan_amount : loanAmount));
        const effectiveApprAmount = (approved_amount !== undefined ? approved_amount : sanctioned_amount);
        const effectiveLoanPurpose = (loan_purpose !== undefined ? loan_purpose : purpose);
        const effectiveObligations = (appraised_obligations !== undefined ? appraised_obligations : (obligations !== undefined ? obligations : existing_loan));
        const effectiveTenure = (tenure_days !== undefined ? tenure_days : (tenureDays !== undefined ? tenureDays : tenure));
        const effectiveAppNo = (application_no !== undefined ? application_no : applicationNo);
        const effectiveLeadRefNo = (lead_reference_no !== undefined ? lead_reference_no : leadReferenceNo);
        const effectiveLoanId = (loan_id !== undefined ? loan_id : loanId);
        const effectiveNotes = (notes !== undefined ? notes : remarks);
        const effectiveWorkAddress = (work_address !== undefined ? work_address : (workplace_address !== undefined ? workplace_address : (office_address !== undefined ? office_address : workAddress)));
        const effectiveWorkCity = (work_city !== undefined ? work_city : (office_city !== undefined ? office_city : workCity));
        const effectiveWorkState = (work_state !== undefined ? work_state : (office_state !== undefined ? office_state : workState));
        const effectiveWorkPincode = (work_pincode !== undefined ? work_pincode : (office_pincode !== undefined ? office_pincode : workPincode));
        const effectiveAccountNumber = (account_number !== undefined ? account_number : bank_account_number);
        const effectiveIfsc = (ifsc_code !== undefined ? ifsc_code : bank_ifsc);
        const effectiveAccountHolder = (account_holder_name !== undefined ? account_holder_name : bank_account_name);
        const effectiveBranchName = (branch_name !== undefined ? branch_name : bank_branch);
        const effectiveBankAccountType = (bank_account_type !== undefined ? bank_account_type : (account_type !== undefined ? account_type : accountType));
        // 1. UPDATE LEADS TABLE
        const leadUpdates = [];
        const leadParams = [];
        if (effectiveName !== undefined) {
            leadUpdates.push('name = ?');
            leadParams.push(effectiveName ? String(effectiveName).trim() : null);
        }
        if (effectiveMobile !== undefined) {
            const cleanMob = String(effectiveMobile).replace(/\D/g, '').slice(-10);
            leadUpdates.push('mobile = ?');
            leadParams.push(cleanMob || String(effectiveMobile).trim());
        }
        if (effectiveAltMobile !== undefined) {
            const cleanAlt = String(effectiveAltMobile).replace(/\D/g, '').slice(-10);
            leadUpdates.push('alternate_mobile = ?');
            leadParams.push(cleanAlt || (effectiveAltMobile ? String(effectiveAltMobile).trim() : null));
        }
        if (effectiveEmail !== undefined) {
            leadUpdates.push('email = ?');
            leadParams.push(effectiveEmail ? String(effectiveEmail).trim().toLowerCase() : null);
        }
        if (effectivePan !== undefined) {
            leadUpdates.push('pan_number = ?');
            leadParams.push(effectivePan ? String(effectivePan).trim().toUpperCase() : null);
        }
        if (effectiveIncome !== undefined) {
            leadUpdates.push('monthly_income = ?');
            leadParams.push(effectiveIncome !== '' && !isNaN(Number(effectiveIncome)) ? Number(effectiveIncome) : null);
        }
        if (effectiveAppNo !== undefined) {
            leadUpdates.push('application_no = ?');
            leadParams.push(effectiveAppNo ? String(effectiveAppNo).trim() : null);
        }
        if (effectiveLeadRefNo !== undefined) {
            leadUpdates.push('lead_reference_no = ?');
            leadParams.push(effectiveLeadRefNo ? String(effectiveLeadRefNo).trim() : null);
        }
        if (effectiveReqAmount !== undefined) {
            leadUpdates.push('requested_amount = ?');
            leadParams.push(effectiveReqAmount !== '' && !isNaN(Number(effectiveReqAmount)) ? Number(effectiveReqAmount) : null);
        }
        if (effectiveApprAmount !== undefined) {
            leadUpdates.push('approved_amount = ?');
            leadParams.push(effectiveApprAmount !== '' && !isNaN(Number(effectiveApprAmount)) ? Number(effectiveApprAmount) : null);
        }
        if (effectiveLoanPurpose !== undefined) {
            leadUpdates.push('loan_purpose = ?');
            leadParams.push(effectiveLoanPurpose ? String(effectiveLoanPurpose).trim() : null);
        }
        if (effectiveObligations !== undefined) {
            leadUpdates.push('existing_loan = ?');
            leadParams.push(effectiveObligations !== '' && effectiveObligations !== null ? String(effectiveObligations).replace(/[^\d.]/g, '').trim() || String(effectiveObligations).trim() : null);
        }
        if (effectiveTenure !== undefined) {
            const numTenure = parseInt(String(effectiveTenure).replace(/\D/g, ''), 10);
            leadUpdates.push('tenure_days = ?');
            leadParams.push(!isNaN(numTenure) && numTenure > 0 ? numTenure : null);
        }
        if (priority !== undefined) {
            leadUpdates.push('priority = ?');
            leadParams.push(priority ? String(priority).trim().toUpperCase() : null);
        }
        if (source !== undefined) {
            leadUpdates.push('source = ?');
            leadParams.push(source ? String(source).trim() : null);
        }
        if (campaign !== undefined) {
            leadUpdates.push('campaign = ?');
            leadParams.push(campaign ? String(campaign).trim() : null);
        }
        if (source_reference !== undefined) {
            leadUpdates.push('source_reference = ?');
            leadParams.push(source_reference ? String(source_reference).trim() : null);
        }
        if (effectiveLoanId !== undefined) {
            leadUpdates.push('loan_id = ?');
            leadParams.push(effectiveLoanId ? String(effectiveLoanId).trim() : null);
        }
        if (effectiveNotes !== undefined) {
            leadUpdates.push('notes = ?');
            leadParams.push(effectiveNotes ? String(effectiveNotes).trim() : null);
        }
        if (rejection_reason !== undefined) {
            leadUpdates.push('rejection_reason = ?');
            leadParams.push(rejection_reason ? String(rejection_reason).trim() : null);
        }
        if (assigned_to !== undefined) {
            leadUpdates.push('assigned_to = ?');
            leadParams.push(assigned_to ? String(assigned_to).trim() : null);
        }
        if (cibil_score !== undefined) {
            leadUpdates.push('cibil_score = ?');
            leadParams.push(cibil_score !== '' && !isNaN(Number(cibil_score)) ? Number(cibil_score) : null);
        }
        if (crif_score !== undefined) {
            leadUpdates.push('crif_score = ?');
            leadParams.push(crif_score !== '' && !isNaN(Number(crif_score)) ? Number(crif_score) : null);
        }
        if (experian_score !== undefined) {
            leadUpdates.push('experian_score = ?');
            leadParams.push(experian_score !== '' && !isNaN(Number(experian_score)) ? Number(experian_score) : null);
        }
        if (effectiveWorkAddress !== undefined) {
            leadUpdates.push('work_address = ?');
            leadParams.push(effectiveWorkAddress ? String(effectiveWorkAddress).trim() : null);
        }
        if (effectiveWorkCity !== undefined) {
            leadUpdates.push('work_city = ?');
            leadParams.push(effectiveWorkCity ? String(effectiveWorkCity).trim() : null);
        }
        if (effectiveWorkState !== undefined) {
            leadUpdates.push('work_state = ?');
            leadParams.push(effectiveWorkState ? String(effectiveWorkState).trim() : null);
        }
        if (effectiveWorkPincode !== undefined) {
            leadUpdates.push('work_pincode = ?');
            leadParams.push(effectiveWorkPincode ? String(effectiveWorkPincode).trim() : null);
        }
        // Sanitize status enum (only update status when client intentionally modified status/stage)
        const changedFieldsList = Array.isArray(payload._changedFields)
            ? payload._changedFields
            : (Array.isArray(payload.changedFields) ? payload.changedFields : null);
        const didChangeStatus = !changedFieldsList || changedFieldsList.some((f) => ['status', 'lead_status', 'stage', 'file_stage'].includes(String(f)));
        const rawStatus = didChangeStatus
            ? (status !== undefined ? status : (lead_status !== undefined ? lead_status : stage))
            : undefined;
        if (rawStatus !== undefined) {
            const validStatusList = [
                'PENDING', 'NEW', 'NEW_LEAD', 'ONBOARDING_PENDING', 'ONBOARDING_COMPLETED',
                'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'TELECALLER_COMPLETED',
                'FOLLOW_UP', 'CALL_BACK', 'NOT_INTERESTED', 'WRONG_NUMBER', 'BUSY',
                'NUMBER_NOT_REACHABLE', 'SENT_TO_FCU', 'FCU_PENDING', 'FCU_IN_PROGRESS',
                'FCU_APPROVED', 'FCU_REJECTED', 'FCU_FIELD_VERIFICATION', 'FCU_FIELD_WAIVE',
                'SENT_TO_FIELDVERIFICATION', 'Sent_to_fieldverification',
                'WAIVE_FIELDVERIFICATION', 'Waive_fieldverification', 'Waive_fieldverificationl',
                'FI_COMPLETE', 'Fi_complete',
                'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT', 'SENT_TO_FCU_BY_CREDIT',
                'CREDIT_REVIEW', 'CREDIT_PENDING', 'CREDIT_IN_PROGRESS', 'CREDIT_APPROVED',
                'CREDIT_REJECTED', 'CREDIT_HOLD', 'HOLD', 'PROCEED_TO_CAM', 'CAM_PENDING',
                'CAM_SAVED', 'CAM_APPROVED', 'SANCTION_PENDING', 'SANCTION_SENT',
                'SANCTION_ACCEPTED', 'SANCTION_REJECTED', 'AGREEMENT_PENDING', 'AGREEMENT_SENT',
                'AGREEMENT_ACCEPTED', 'LOAN_AGREEMENT_SENT', 'LOAN_AGREEMENT_ACCEPTED',
                'VIDEO_KYC_PENDING', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED',
                'VIDEO_KYC_REJECTED', 'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACCEPTED',
                'ENACH_ACTIVE', 'ENACH_FAILED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT',
                'DISBURSEMENT_PENDING', 'DISBURSEMENT_INITIATED', 'DISBURSED',
                'FUNDS_TRANSFERRED', 'ACTIVE', 'REPAID', 'CLOSED', 'REJECTED',
                'CANCELLED', 'EXPIRED', 'DROPPED', 'DUPLICATE', 'FRAUD', 'PERMANENT_BAN'
            ];
            let cleanStatus = String(rawStatus).toUpperCase().trim().replace(/[\s-]+/g, '_');
            if (validStatusList.includes(cleanStatus)) {
                leadUpdates.push('status = ?');
                leadParams.push(cleanStatus);
            }
            else if (cleanStatus === 'COMPLETED') {
                leadUpdates.push('status = ?');
                leadParams.push('TELECALLER_COMPLETED');
            }
            else if (cleanStatus.includes('IN_PROGRESS')) {
                leadUpdates.push('status = ?');
                leadParams.push('TELECALLER_IN_PROGRESS');
            }
            else if (cleanStatus.includes('APPROVED') || cleanStatus.includes('SANCTION')) {
                leadUpdates.push('status = ?');
                leadParams.push('SANCTION_SENT');
            }
            else if (cleanStatus.includes('DISBURSE')) {
                leadUpdates.push('status = ?');
                leadParams.push('DISBURSED');
            }
            else if (cleanStatus.includes('REJECT')) {
                leadUpdates.push('status = ?');
                leadParams.push('REJECTED');
            }
        }
        // Enforce Credit document gate ONLY when transitioning into a Credit stage from a non-Credit stage
        let nextResolvedStatus = null;
        const statusUpdateIdx = leadUpdates.findIndex(u => u.startsWith('status'));
        if (statusUpdateIdx !== -1) {
            nextResolvedStatus = String(leadParams[statusUpdateIdx] || '').toUpperCase().trim();
        }
        const incomingFileStage = didChangeStatus ? String(payload?.file_stage || '').toUpperCase().trim() : '';
        const prevLeadStatusUpper = String(lead.application_status || lead.lead_status || lead.status || '').toUpperCase().trim();
        const isAlreadyCreditOrDownstream = prevLeadStatusUpper.includes('CREDIT') ||
            prevLeadStatusUpper.includes('CAM') ||
            prevLeadStatusUpper.includes('SANCTION') ||
            prevLeadStatusUpper.includes('AGREEMENT') ||
            prevLeadStatusUpper.includes('ACCOUNTS') ||
            prevLeadStatusUpper.includes('DISBURS') ||
            prevLeadStatusUpper === 'PROCEED_TO_CAM';
        const isTargetCreditStage = didChangeStatus &&
            !isAlreadyCreditOrDownstream &&
            (nextResolvedStatus === 'SENT_TO_CREDIT' ||
                nextResolvedStatus === 'SENT_TO_CREDIT_BY_FCU' ||
                nextResolvedStatus === 'CREDIT_PENDING' ||
                nextResolvedStatus === 'CREDIT_REVIEW' ||
                incomingFileStage === 'SUBMITTED TO REVIEW' ||
                incomingFileStage === 'SENT_TO_CREDIT' ||
                incomingFileStage === 'SENT TO CREDIT');
        if (isTargetCreditStage) {
            await this.validateMandatoryCreditRequirements(leadId, lead, payload);
        }
        if (leadUpdates.length > 0) {
            const leadParamsWithId = [...leadParams, leadId];
            try {
                await db_1.default.query(`UPDATE leads SET ${leadUpdates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, leadParamsWithId);
            }
            catch (leadUpdateErr) {
                try {
                    await db_1.default.query(`UPDATE leads SET ${leadUpdates.join(', ')} WHERE id = ?`, leadParamsWithId);
                }
                catch (_fallbackErr) {
                    for (let idx = 0; idx < leadUpdates.length; idx++) {
                        try {
                            await db_1.default.query(`UPDATE leads SET ${leadUpdates[idx]} WHERE id = ?`, [leadParams[idx], leadId]);
                        }
                        catch (_) { }
                    }
                }
            }
            // If status changed to credit, run branch-aware assignment
            const statusUpdated = leadUpdates.some(u => u.startsWith('status'));
            if (statusUpdated && rawStatus) {
                const sUpper = String(rawStatus).toUpperCase();
                if (sUpper.includes('CREDIT') || sUpper.includes('REVIEW')) {
                    await this.assignCreditOfficerByBranch(leadId, editorInfo.id || null);
                }
            }
        }
        // 2. RESOLVE OR UPDATE USERS TABLE
        let resolvedUserId = currentUserId;
        if (resolvedUserId) {
            try {
                const [uCheck] = await db_1.default.query('SELECT id FROM users WHERE id = ? LIMIT 1', [resolvedUserId]);
                if (!uCheck || uCheck.length === 0) {
                    resolvedUserId = null;
                }
            }
            catch (_) { }
        }
        const lookupMobile = effectiveMobile || lead.mobile || lead.phone;
        if (!resolvedUserId && lookupMobile) {
            const cleanMob = String(lookupMobile).replace(/\D/g, '').slice(-10);
            if (cleanMob) {
                const [userByMob] = await db_1.default.query('SELECT id FROM users WHERE mobile_number LIKE ? OR phone LIKE ? LIMIT 1', [`%${cleanMob}%`, `%${cleanMob}%`]);
                if (userByMob && userByMob.length > 0) {
                    resolvedUserId = userByMob[0].id;
                    await db_1.default.query('UPDATE leads SET user_id = ? WHERE id = ?', [resolvedUserId, leadId]).catch(() => { });
                }
            }
        }
        if (resolvedUserId) {
            const userUpdates = [];
            const userParams = [];
            if (effectiveName !== undefined) {
                userUpdates.push('name = ?');
                userParams.push(effectiveName ? String(effectiveName).trim() : null);
                const nParts = String(effectiveName || '').trim().split(/\s+/);
                if (first_name === undefined) {
                    userUpdates.push('first_name = ?');
                    userParams.push(nParts[0] || null);
                }
                if (last_name === undefined) {
                    userUpdates.push('last_name = ?');
                    userParams.push(nParts.length > 1 ? nParts.slice(1).join(' ') : null);
                }
            }
            if (first_name !== undefined) {
                userUpdates.push('first_name = ?');
                userParams.push(first_name ? String(first_name).trim() : null);
            }
            if (last_name !== undefined) {
                userUpdates.push('last_name = ?');
                userParams.push(last_name ? String(last_name).trim() : null);
            }
            if (gender !== undefined) {
                const gUpper = String(gender || '').toUpperCase().trim();
                const cleanG = (gUpper === 'M' || gUpper === 'MALE') ? 'Male' : (gUpper === 'F' || gUpper === 'FEMALE') ? 'Female' : (gender ? String(gender).trim() : null);
                userUpdates.push('gender = ?');
                userParams.push(cleanG);
            }
            if (effectiveDob !== undefined) {
                let formattedDob = null;
                if (effectiveDob) {
                    const dobStr = String(effectiveDob).trim();
                    if (/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) {
                        formattedDob = dobStr;
                    }
                    else if (/^\d{2}-\d{2}-\d{4}$/.test(dobStr)) {
                        const [d, m, y] = dobStr.split('-');
                        formattedDob = `${y}-${m}-${d}`;
                    }
                    else if (/^\d{2}\/\d{2}\/\d{4}$/.test(dobStr)) {
                        const [d, m, y] = dobStr.split('/');
                        formattedDob = `${y}-${m}-${d}`;
                    }
                    else {
                        try {
                            const dObj = new Date(dobStr);
                            if (!isNaN(dObj.getTime()))
                                formattedDob = dObj.toISOString().split('T')[0];
                        }
                        catch (_) { }
                    }
                }
                userUpdates.push('date_of_birth = ?');
                userParams.push(formattedDob);
            }
            if (effectiveMobile !== undefined) {
                const cleanMob = String(effectiveMobile).replace(/\D/g, '').slice(-10);
                userUpdates.push('mobile_number = ?', 'phone = ?');
                userParams.push(cleanMob || String(effectiveMobile).trim(), cleanMob || String(effectiveMobile).trim());
            }
            if (effectiveAltMobile !== undefined) {
                const cleanAlt = String(effectiveAltMobile).replace(/\D/g, '').slice(-10);
                userUpdates.push('alternate_mobile = ?');
                userParams.push(cleanAlt || (effectiveAltMobile ? String(effectiveAltMobile).trim() : null));
            }
            if (effectiveWhatsapp !== undefined) {
                const cleanWa = String(effectiveWhatsapp).replace(/\D/g, '').slice(-10);
                userUpdates.push('whatsapp_number = ?');
                userParams.push(cleanWa || (effectiveWhatsapp ? String(effectiveWhatsapp).trim() : null));
            }
            if (effectiveEmail !== undefined) {
                userUpdates.push('email = ?');
                userParams.push(effectiveEmail ? String(effectiveEmail).trim().toLowerCase() : null);
            }
            if (effectivePan !== undefined) {
                userUpdates.push('pan_number = ?');
                userParams.push(effectivePan ? String(effectivePan).trim().toUpperCase() : null);
            }
            if (effectiveAadhaar !== undefined) {
                userUpdates.push('aadhaar_number = ?');
                userParams.push(effectiveAadhaar ? String(effectiveAadhaar).trim() : null);
            }
            if (aadhaar_name !== undefined) {
                userUpdates.push('aadhaar_name = ?');
                userParams.push(aadhaar_name ? String(aadhaar_name).trim() : null);
            }
            if (care_of !== undefined) {
                userUpdates.push('care_of = ?');
                userParams.push(care_of ? String(care_of).trim() : null);
            }
            if (uan !== undefined) {
                userUpdates.push('uan = ?');
                userParams.push(uan ? String(uan).trim() : null);
            }
            if (city !== undefined) {
                userUpdates.push('city = ?');
                userParams.push(city ? String(city).trim() : null);
            }
            if (state !== undefined) {
                userUpdates.push('state = ?');
                userParams.push(state ? String(state).trim() : null);
            }
            if (pincode !== undefined) {
                userUpdates.push('pincode = ?');
                userParams.push(pincode ? String(pincode).trim() : null);
            }
            if (effectiveAddress !== undefined) {
                userUpdates.push('current_address = ?');
                userParams.push(effectiveAddress ? String(effectiveAddress).trim() : null);
            }
            if (effectiveAddressLine2 !== undefined) {
                userUpdates.push('address_line2 = ?');
                userParams.push(effectiveAddressLine2 ? String(effectiveAddressLine2).trim() : null);
            }
            if (employment_type !== undefined) {
                userUpdates.push('employment_type = ?');
                userParams.push(employment_type ? String(employment_type).trim() : null);
            }
            if (effectiveIncome !== undefined) {
                userUpdates.push('monthly_income = ?');
                userParams.push(effectiveIncome !== '' && !isNaN(Number(effectiveIncome)) ? Number(effectiveIncome) : null);
            }
            if (effectiveEmployer !== undefined) {
                userUpdates.push('employer_name = ?');
                userParams.push(effectiveEmployer ? String(effectiveEmployer).trim() : null);
            }
            if (company_type !== undefined) {
                userUpdates.push('company_type = ?');
                userParams.push(company_type ? String(company_type).trim() : null);
            }
            if (industry !== undefined) {
                userUpdates.push('industry = ?');
                userParams.push(industry ? String(industry).trim() : null);
            }
            if (designation !== undefined) {
                userUpdates.push('designation = ?');
                userParams.push(designation ? String(designation).trim() : null);
            }
            if (effectiveEmployedSince !== undefined) {
                userUpdates.push('employed_since = ?');
                userParams.push(effectiveEmployedSince ? String(effectiveEmployedSince).trim() : null);
            }
            if (effectiveWorkEmail !== undefined) {
                userUpdates.push('official_email = ?');
                userParams.push(effectiveWorkEmail ? String(effectiveWorkEmail).trim().toLowerCase() : null);
            }
            if (effectiveWorkAddress !== undefined) {
                userUpdates.push('work_address = ?');
                userParams.push(effectiveWorkAddress ? String(effectiveWorkAddress).trim() : null);
            }
            if (effectiveWorkCity !== undefined) {
                userUpdates.push('work_city = ?');
                userParams.push(effectiveWorkCity ? String(effectiveWorkCity).trim() : null);
            }
            if (effectiveWorkState !== undefined) {
                userUpdates.push('work_state = ?');
                userParams.push(effectiveWorkState ? String(effectiveWorkState).trim() : null);
            }
            if (effectiveWorkPincode !== undefined) {
                userUpdates.push('work_pincode = ?');
                userParams.push(effectiveWorkPincode ? String(effectiveWorkPincode).trim() : null);
            }
            if (salary_date !== undefined) {
                userUpdates.push('salary_date = ?');
                userParams.push(salary_date ? String(salary_date).trim() : null);
            }
            if (salary_mode !== undefined) {
                userUpdates.push('salary_mode = ?');
                userParams.push(salary_mode ? String(salary_mode).trim() : null);
            }
            if (bank_name !== undefined) {
                userUpdates.push('bank_name = ?');
                userParams.push(bank_name ? String(bank_name).trim() : null);
            }
            if (effectiveAccountNumber !== undefined) {
                userUpdates.push('account_number = ?');
                userParams.push(effectiveAccountNumber ? String(effectiveAccountNumber).trim() : null);
            }
            if (effectiveIfsc !== undefined) {
                userUpdates.push('ifsc_code = ?');
                userParams.push(effectiveIfsc ? String(effectiveIfsc).trim().toUpperCase() : null);
            }
            if (effectiveAccountHolder !== undefined) {
                userUpdates.push('account_holder_name = ?');
                userParams.push(effectiveAccountHolder ? String(effectiveAccountHolder).trim() : null);
            }
            if (effectiveBranchName !== undefined) {
                userUpdates.push('branch_name = ?');
                userParams.push(effectiveBranchName ? String(effectiveBranchName).trim() : null);
            }
            if (effectiveBankAccountType !== undefined) {
                userUpdates.push('account_type = ?');
                userParams.push(effectiveBankAccountType ? String(effectiveBankAccountType).trim() : null);
            }
            if (father_name !== undefined) {
                userUpdates.push('father_name = ?');
                userParams.push(father_name ? String(father_name).trim() : null);
            }
            if (mother_name !== undefined) {
                userUpdates.push('mother_name = ?');
                userParams.push(mother_name ? String(mother_name).trim() : null);
            }
            if (marital_status !== undefined) {
                userUpdates.push('marital_status = ?');
                userParams.push(marital_status ? String(marital_status).trim() : null);
            }
            if (religion !== undefined) {
                userUpdates.push('religion = ?');
                userParams.push(religion ? String(religion).trim() : null);
            }
            if (education !== undefined) {
                userUpdates.push('education = ?');
                userParams.push(education ? String(education).trim() : null);
            }
            if (residence_type !== undefined) {
                userUpdates.push('residence_type = ?');
                userParams.push(residence_type ? String(residence_type).trim() : null);
            }
            if (residence_since !== undefined) {
                userUpdates.push('residence_since = ?');
                userParams.push(residence_since ? String(residence_since).trim() : null);
            }
            if (reference1_name !== undefined) {
                userUpdates.push('reference1_name = ?');
                userParams.push(reference1_name ? String(reference1_name).trim() : null);
            }
            if (reference1_phone !== undefined) {
                userUpdates.push('reference1_phone = ?');
                userParams.push(reference1_phone ? String(reference1_phone).trim() : null);
            }
            if (reference1_relation !== undefined) {
                userUpdates.push('reference1_relation = ?');
                userParams.push(reference1_relation ? String(reference1_relation).trim() : null);
            }
            if (reference1_address !== undefined) {
                userUpdates.push('reference1_address = ?');
                userParams.push(reference1_address ? String(reference1_address).trim() : null);
            }
            if (reference2_name !== undefined) {
                userUpdates.push('reference2_name = ?');
                userParams.push(reference2_name ? String(reference2_name).trim() : null);
            }
            if (reference2_phone !== undefined) {
                userUpdates.push('reference2_phone = ?');
                userParams.push(reference2_phone ? String(reference2_phone).trim() : null);
            }
            if (reference2_relation !== undefined) {
                userUpdates.push('reference2_relation = ?');
                userParams.push(reference2_relation ? String(reference2_relation).trim() : null);
            }
            if (reference2_address !== undefined) {
                userUpdates.push('reference2_address = ?');
                userParams.push(reference2_address ? String(reference2_address).trim() : null);
            }
            let nextPanJsonStr = null;
            if (effectivePan !== undefined || pan_name !== undefined || name_on_pan !== undefined || pan_dob !== undefined || effectiveDob !== undefined || father_name !== undefined) {
                try {
                    const [panRows] = await db_1.default.query('SELECT pan_data FROM users WHERE id = ? LIMIT 1', [resolvedUserId]);
                    let existingPanJson = {};
                    if (panRows && panRows[0]?.pan_data) {
                        try {
                            existingPanJson = typeof panRows[0].pan_data === 'string' ? JSON.parse(panRows[0].pan_data) : (panRows[0].pan_data || {});
                        }
                        catch (_) { }
                    }
                    const nextPanJson = (existingPanJson && typeof existingPanJson === 'object') ? { ...existingPanJson } : {};
                    const panTargets = [nextPanJson];
                    if (nextPanJson.data && typeof nextPanJson.data === 'object')
                        panTargets.push(nextPanJson.data);
                    if (nextPanJson.result && typeof nextPanJson.result === 'object')
                        panTargets.push(nextPanJson.result);
                    if (nextPanJson.data?.result && typeof nextPanJson.data.result === 'object')
                        panTargets.push(nextPanJson.data.result);
                    if (nextPanJson.rawApiResponse?.data && typeof nextPanJson.rawApiResponse.data === 'object')
                        panTargets.push(nextPanJson.rawApiResponse.data);
                    const effectivePanName = pan_name !== undefined ? pan_name : name_on_pan;
                    const effectivePanDobVal = pan_dob !== undefined ? pan_dob : effectiveDob;
                    for (const targetNode of panTargets) {
                        if (effectivePan !== undefined) {
                            const cleanP = effectivePan ? String(effectivePan).trim().toUpperCase() : null;
                            targetNode.pan = cleanP;
                            targetNode.pan_number = cleanP;
                            targetNode.panNumber = cleanP;
                        }
                        if (effectivePanName !== undefined) {
                            const cleanPN = effectivePanName ? String(effectivePanName).trim().toUpperCase() : null;
                            targetNode.fullname = cleanPN;
                            targetNode.full_name = cleanPN;
                            targetNode.name = cleanPN;
                        }
                        if (effectivePanDobVal !== undefined && effectivePanDobVal) {
                            targetNode.dob = String(effectivePanDobVal).trim();
                        }
                        if (father_name !== undefined && father_name) {
                            targetNode.father_name = String(father_name).trim().toUpperCase();
                        }
                    }
                    nextPanJsonStr = JSON.stringify(nextPanJson);
                    userUpdates.push('pan_data = ?');
                    userParams.push(nextPanJsonStr);
                }
                catch (_) { }
            }
            // Merge Aadhaar KYC & Address changes into users.aadhaar_data
            const hasAadhaarJsonEdits = [
                effectiveAadhaar, aadhaar_name, care_of, gender, effectiveDob,
                aadhaar_address, aadhaar_district, aadhaar_state, aadhaar_pincode, aadhaar_verified_on
            ].some(v => v !== undefined);
            if (hasAadhaarJsonEdits) {
                try {
                    const [aadRows] = await db_1.default.query('SELECT aadhaar_data FROM users WHERE id = ? LIMIT 1', [resolvedUserId]);
                    let existingAadJson = {};
                    if (aadRows && aadRows[0]?.aadhaar_data) {
                        try {
                            existingAadJson = typeof aadRows[0].aadhaar_data === 'string' ? JSON.parse(aadRows[0].aadhaar_data) : (aadRows[0].aadhaar_data || {});
                        }
                        catch (_) { }
                    }
                    const nextAadJson = (existingAadJson && typeof existingAadJson === 'object') ? { ...existingAadJson } : {};
                    if (!nextAadJson.aadhaar_xml_data || typeof nextAadJson.aadhaar_xml_data !== 'object') {
                        nextAadJson.aadhaar_xml_data = {};
                    }
                    const xmlNode = nextAadJson.aadhaar_xml_data;
                    const aadTargets = [nextAadJson, xmlNode];
                    if (nextAadJson.data && typeof nextAadJson.data === 'object') {
                        aadTargets.push(nextAadJson.data);
                        if (nextAadJson.data.aadhaar_xml_data && typeof nextAadJson.data.aadhaar_xml_data === 'object') {
                            aadTargets.push(nextAadJson.data.aadhaar_xml_data);
                        }
                        if (nextAadJson.data.digilocker_metadata && typeof nextAadJson.data.digilocker_metadata === 'object') {
                            aadTargets.push(nextAadJson.data.digilocker_metadata);
                        }
                    }
                    if (nextAadJson.digilocker_metadata && typeof nextAadJson.digilocker_metadata === 'object')
                        aadTargets.push(nextAadJson.digilocker_metadata);
                    for (const node of aadTargets) {
                        if (effectiveAadhaar !== undefined && effectiveAadhaar) {
                            const digits = String(effectiveAadhaar).replace(/\D/g, '');
                            if (digits.length >= 4)
                                node.masked_aadhaar = `XXXX-XXXX-${digits.slice(-4)}`;
                        }
                        if (aadhaar_name !== undefined) {
                            const cleanAN = aadhaar_name ? String(aadhaar_name).trim() : null;
                            node.full_name = cleanAN;
                            node.name = cleanAN;
                        }
                        if (care_of !== undefined) {
                            node.care_of = care_of ? String(care_of).trim() : null;
                        }
                        if (gender !== undefined && gender) {
                            node.gender = String(gender).trim();
                        }
                        if (effectiveDob !== undefined && effectiveDob) {
                            node.dob = String(effectiveDob).trim();
                        }
                        if (aadhaar_address !== undefined) {
                            const cleanAddr = aadhaar_address ? String(aadhaar_address).trim() : '';
                            node.full_address = cleanAddr;
                            if (typeof node.address === 'string' || node.address === undefined) {
                                node.address = cleanAddr;
                            }
                            else if (node.address && typeof node.address === 'object') {
                                node.address.house = cleanAddr;
                            }
                        }
                        if (aadhaar_district !== undefined) {
                            const cleanDist = aadhaar_district ? String(aadhaar_district).trim() : '';
                            node.district = cleanDist;
                            node.dist = cleanDist;
                            if (node.address && typeof node.address === 'object') {
                                node.address.dist = cleanDist;
                                node.address.district = cleanDist;
                            }
                        }
                        if (aadhaar_state !== undefined) {
                            const cleanSt = aadhaar_state ? String(aadhaar_state).trim() : '';
                            node.state = cleanSt;
                            if (node.address && typeof node.address === 'object')
                                node.address.state = cleanSt;
                        }
                        if (aadhaar_pincode !== undefined) {
                            const cleanPin = aadhaar_pincode ? String(aadhaar_pincode).trim() : '';
                            node.pincode = cleanPin;
                            node.zip = cleanPin;
                            if (node.address && typeof node.address === 'object') {
                                node.address.pincode = cleanPin;
                                node.address.zip = cleanPin;
                                node.address.postal_code = cleanPin;
                                node.address.pc = cleanPin;
                            }
                        }
                        if (aadhaar_verified_on !== undefined) {
                            node.verified_on = aadhaar_verified_on ? String(aadhaar_verified_on).trim() : '';
                        }
                    }
                    userUpdates.push('aadhaar_data = ?');
                    userParams.push(JSON.stringify(nextAadJson));
                }
                catch (_) { }
            }
            // Merge UAN & UAN Employment changes into users.uan_data
            const hasUanJsonEdits = [
                uan, uan_employer, uan_designation, uan_establishment_id, uan_member_id,
                uan_joined_on, uan_exit_date, uan_date_of_exit_marked, uan_office_location,
                uan_employment_type, uan_name, uan_mobile, uan_gender, uan_dob,
                uan_is_employed, uan_leave_reason, uan_verified_on, uan_count, uan_previous_employer
            ].some(v => v !== undefined);
            if (hasUanJsonEdits) {
                try {
                    const [uanRows] = await db_1.default.query('SELECT uan, uan_data FROM users WHERE id = ? LIMIT 1', [resolvedUserId]);
                    let existingUanJson = {};
                    if (uanRows && uanRows[0]?.uan_data) {
                        try {
                            existingUanJson = typeof uanRows[0].uan_data === 'string' ? JSON.parse(uanRows[0].uan_data) : (uanRows[0].uan_data || {});
                        }
                        catch (_) { }
                    }
                    const nextUanJson = (existingUanJson && typeof existingUanJson === 'object') ? { ...existingUanJson } : {};
                    if (!nextUanJson.data || typeof nextUanJson.data !== 'object')
                        nextUanJson.data = {};
                    const uData = nextUanJson.data;
                    if (!uData.summary || typeof uData.summary !== 'object')
                        uData.summary = {};
                    if (!uData.summary.recent_employer_data || typeof uData.summary.recent_employer_data !== 'object')
                        uData.summary.recent_employer_data = {};
                    if (!uData.uan_details || typeof uData.uan_details !== 'object')
                        uData.uan_details = {};
                    const activeUanKey = String(uan || uanRows?.[0]?.uan || Object.keys(uData.uan_details)[0] || 'primary').trim();
                    if (!uData.uan_details[activeUanKey] || typeof uData.uan_details[activeUanKey] !== 'object') {
                        uData.uan_details[activeUanKey] = {};
                    }
                    const detailNode = uData.uan_details[activeUanKey];
                    if (!detailNode.basic_details || typeof detailNode.basic_details !== 'object')
                        detailNode.basic_details = {};
                    if (!detailNode.employment_details || typeof detailNode.employment_details !== 'object')
                        detailNode.employment_details = {};
                    const recentEmp = uData.summary.recent_employer_data;
                    const basicDet = detailNode.basic_details;
                    const empDet = detailNode.employment_details;
                    if (uan !== undefined && uan) {
                        const cleanUan = String(uan).trim();
                        uData.uan = [cleanUan];
                        nextUanJson.uan = cleanUan;
                    }
                    if (uan_employer !== undefined) {
                        const val = uan_employer ? String(uan_employer).trim() : '';
                        recentEmp.establishment_name = val;
                        empDet.establishment_name = val;
                        if (effectiveEmployer === undefined) {
                            userUpdates.push('employer_name = ?');
                            userParams.push(val || null);
                        }
                    }
                    if (uan_designation !== undefined) {
                        const val = uan_designation ? String(uan_designation).trim() : '';
                        recentEmp.designation = val;
                        empDet.designation = val;
                        if (designation === undefined) {
                            userUpdates.push('designation = ?');
                            userParams.push(val || null);
                        }
                    }
                    if (uan_employment_type !== undefined) {
                        const val = uan_employment_type ? String(uan_employment_type).trim() : '';
                        uData.employment_type = val;
                        empDet.employment_type = val;
                        if (employment_type === undefined) {
                            userUpdates.push('employment_type = ?');
                            userParams.push(val || null);
                        }
                    }
                    if (uan_establishment_id !== undefined) {
                        const val = uan_establishment_id ? String(uan_establishment_id).trim() : '';
                        recentEmp.establishment_id = val;
                        empDet.establishment_id = val;
                    }
                    if (uan_member_id !== undefined) {
                        const val = uan_member_id ? String(uan_member_id).trim() : '';
                        recentEmp.member_id = val;
                        empDet.member_id = val;
                    }
                    if (uan_joined_on !== undefined) {
                        const val = uan_joined_on ? String(uan_joined_on).trim() : '';
                        recentEmp.date_of_joining = val;
                        empDet.date_of_joining = val;
                        if (effectiveEmployedSince === undefined) {
                            userUpdates.push('employed_since = ?');
                            userParams.push(val || null);
                        }
                    }
                    if (uan_exit_date !== undefined) {
                        const val = uan_exit_date ? String(uan_exit_date).trim() : '';
                        recentEmp.date_of_exit = val;
                        empDet.date_of_exit = val;
                    }
                    if (uan_date_of_exit_marked !== undefined) {
                        const isMarked = typeof uan_date_of_exit_marked === 'boolean' ? uan_date_of_exit_marked : /^(true|yes|1)$/i.test(String(uan_date_of_exit_marked).trim());
                        uData.summary.date_of_exit_marked = isMarked;
                    }
                    if (uan_office_location !== undefined) {
                        const val = uan_office_location ? String(uan_office_location).trim() : '';
                        recentEmp.establishment_address = val;
                        empDet.establishment_address = val;
                    }
                    if (uan_is_employed !== undefined) {
                        const isEmp = typeof uan_is_employed === 'boolean' ? uan_is_employed : /^(true|yes|1|active)$/i.test(String(uan_is_employed).trim());
                        uData.summary.is_employed = isEmp;
                    }
                    if (uan_leave_reason !== undefined) {
                        const val = uan_leave_reason ? String(uan_leave_reason).trim() : '';
                        recentEmp.leave_reason = val;
                        empDet.leave_reason = val;
                    }
                    if (uan_previous_employer !== undefined) {
                        const val = uan_previous_employer ? String(uan_previous_employer).trim() : '';
                        recentEmp.previous_employer = val;
                        empDet.previous_employer = val;
                    }
                    if (uan_verified_on !== undefined) {
                        const val = uan_verified_on ? String(uan_verified_on).trim() : '';
                        uData.summary.verified_on = val;
                        uData.verified_on = val;
                    }
                    if (uan_name !== undefined) {
                        basicDet.name = uan_name ? String(uan_name).trim() : '';
                    }
                    if (uan_mobile !== undefined) {
                        basicDet.mobile = uan_mobile ? String(uan_mobile).trim() : '';
                    }
                    if (uan_gender !== undefined) {
                        basicDet.gender = uan_gender ? String(uan_gender).trim() : '';
                    }
                    if (uan_dob !== undefined) {
                        basicDet.date_of_birth = uan_dob ? String(uan_dob).trim() : '';
                    }
                    if (uan_count !== undefined && uan_count !== '') {
                        const cnt = Number(uan_count);
                        if (!isNaN(cnt))
                            uData.summary.uan_count = cnt;
                    }
                    userUpdates.push('uan_data = ?');
                    userParams.push(JSON.stringify(nextUanJson));
                }
                catch (_) { }
            }
            if (userUpdates.length > 0) {
                const userParamsWithId = [...userParams, resolvedUserId];
                try {
                    await db_1.default.query(`UPDATE users SET ${userUpdates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, userParamsWithId);
                }
                catch (userUpdateErr) {
                    // Fallback: retry without updated_at, and isolate critical PAN/KYC updates if another optional column errors
                    try {
                        await db_1.default.query(`UPDATE users SET ${userUpdates.join(', ')} WHERE id = ?`, userParamsWithId);
                    }
                    catch (_fallbackErr) {
                        for (let idx = 0; idx < userUpdates.length; idx++) {
                            try {
                                await db_1.default.query(`UPDATE users SET ${userUpdates[idx]} WHERE id = ?`, [userParams[idx], resolvedUserId]);
                            }
                            catch (_) { }
                        }
                    }
                }
            }
            if (effectivePan !== undefined) {
                const cleanPanSync = effectivePan ? String(effectivePan).trim().toUpperCase() : null;
                if (cleanPanSync) {
                    await db_1.default.query(`UPDATE leads SET pan_number = ? WHERE user_id = ? AND (pan_number IS NULL OR TRIM(pan_number) = '')`, [cleanPanSync, resolvedUserId]).catch(() => { });
                }
            }
            // Sync extra reference slots (3 to 8) to lead_references table
            const extraRefSlots = [
                { slot: 3, name: reference3_name, phone: reference3_phone, relation: reference3_relation, address: reference3_address },
                { slot: 4, name: reference4_name, phone: reference4_phone, relation: reference4_relation, address: reference4_address },
                { slot: 5, name: reference5_name, phone: reference5_phone, relation: reference5_relation, address: reference5_address },
                { slot: 6, name: reference6_name, phone: reference6_phone, relation: reference6_relation, address: reference6_address },
                { slot: 7, name: reference7_name, phone: reference7_phone, relation: reference7_relation, address: reference7_address },
                { slot: 8, name: reference8_name, phone: reference8_phone, relation: reference8_relation, address: reference8_address }
            ];
            for (const item of extraRefSlots) {
                if (item.name !== undefined || item.phone !== undefined || item.relation !== undefined || item.address !== undefined) {
                    const cleanPhone = item.phone ? String(item.phone).replace(/\D/g, '').slice(-10) : null;
                    const refName = item.name ? String(item.name).trim() : null;
                    const refRel = item.relation ? String(item.relation).trim() : null;
                    const refAddr = item.address ? String(item.address).trim() : null;
                    const [existingRows] = await db_1.default.query('SELECT id FROM lead_references WHERE (user_id = ? OR lead_id = ?) AND slot_index = ? LIMIT 1', [resolvedUserId, leadId, item.slot]);
                    if (existingRows && existingRows.length > 0) {
                        const refUpdates = [];
                        const refParams = [];
                        if (item.name !== undefined) {
                            refUpdates.push('name = ?');
                            refParams.push(refName);
                        }
                        if (item.phone !== undefined) {
                            refUpdates.push('mobile = ?');
                            refParams.push(cleanPhone);
                        }
                        if (item.relation !== undefined) {
                            refUpdates.push('relationship = ?');
                            refParams.push(refRel);
                        }
                        if (item.address !== undefined) {
                            refUpdates.push('address = ?');
                            refParams.push(refAddr);
                        }
                        if (refUpdates.length > 0) {
                            refParams.push(existingRows[0].id);
                            await db_1.default.query(`UPDATE lead_references SET ${refUpdates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, refParams).catch(() => { });
                        }
                    }
                    else if (refName || cleanPhone) {
                        await db_1.default.query(`INSERT INTO lead_references (lead_id, user_id, slot_index, name, mobile, relationship, address, status)
                             VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING')`, [leadId, resolvedUserId, item.slot, refName || null, cleanPhone || null, refRel || null, refAddr || null]).catch(() => { });
                    }
                }
            }
            // Support array updates for references ([{ id, slot, name, mobile/phone, relationship/relation, address }])
            if (Array.isArray(references) && references.length > 0) {
                for (const r of references) {
                    if (!r || typeof r !== 'object')
                        continue;
                    const rSlot = Number(r.slot || r.slot_index || r.sr);
                    const rName = r.name !== undefined ? String(r.name).trim() : undefined;
                    const rPhoneRaw = r.mobile !== undefined ? r.mobile : r.phone;
                    const rPhone = rPhoneRaw !== undefined ? (String(rPhoneRaw).replace(/\D/g, '').slice(-10) || String(rPhoneRaw).trim()) : undefined;
                    const rRelRaw = r.relationship !== undefined ? r.relationship : r.relation;
                    const rRel = rRelRaw !== undefined ? String(rRelRaw).trim() : undefined;
                    const rAddr = r.address !== undefined ? String(r.address).trim() : undefined;
                    if (rSlot >= 1 && rSlot <= 6) {
                        const uRefUpdates = [];
                        const uRefParams = [];
                        if (rName !== undefined) {
                            uRefUpdates.push(`reference${rSlot}_name = ?`);
                            uRefParams.push(rName || null);
                        }
                        if (rPhone !== undefined) {
                            uRefUpdates.push(`reference${rSlot}_phone = ?`);
                            uRefParams.push(rPhone || null);
                        }
                        if (rRel !== undefined) {
                            uRefUpdates.push(`reference${rSlot}_relation = ?`);
                            uRefParams.push(rRel || null);
                        }
                        if (rAddr !== undefined) {
                            uRefUpdates.push(`reference${rSlot}_address = ?`);
                            uRefParams.push(rAddr || null);
                        }
                        if (uRefUpdates.length > 0) {
                            uRefParams.push(resolvedUserId);
                            await db_1.default.query(`UPDATE users SET ${uRefUpdates.join(', ')} WHERE id = ?`, uRefParams).catch(() => { });
                        }
                    }
                    if (rSlot >= 3 && ((r.id && !String(r.id).startsWith('prefill_')) || (rSlot >= 3 && rSlot <= 8))) {
                        const [existRows] = r.id && !isNaN(Number(r.id))
                            ? await db_1.default.query('SELECT id FROM lead_references WHERE id = ? LIMIT 1', [Number(r.id)])
                            : await db_1.default.query('SELECT id FROM lead_references WHERE (user_id = ? OR lead_id = ?) AND slot_index = ? LIMIT 1', [resolvedUserId, leadId, rSlot]);
                        if (existRows && existRows.length > 0) {
                            const rUpdates = [];
                            const rParams = [];
                            if (rName !== undefined) {
                                rUpdates.push('name = ?');
                                rParams.push(rName || null);
                            }
                            if (rPhone !== undefined) {
                                rUpdates.push('mobile = ?');
                                rParams.push(rPhone || null);
                            }
                            if (rRel !== undefined) {
                                rUpdates.push('relationship = ?');
                                rParams.push(rRel || null);
                            }
                            if (rAddr !== undefined) {
                                rUpdates.push('address = ?');
                                rParams.push(rAddr || null);
                            }
                            if (rUpdates.length > 0) {
                                rParams.push(existRows[0].id);
                                await db_1.default.query(`UPDATE lead_references SET ${rUpdates.join(', ')} WHERE id = ?`, rParams).catch(() => { });
                            }
                        }
                        else if (rSlot >= 3 && rSlot <= 8 && (rName || rPhone)) {
                            await db_1.default.query(`INSERT INTO lead_references (lead_id, user_id, slot_index, name, mobile, relationship, address, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING')`, [leadId, resolvedUserId, rSlot, rName || null, rPhone || null, rRel || null, rAddr || null]).catch(() => { });
                        }
                    }
                }
            }
        }
        // Sync appraised_obligations into cam_details if row exists
        if (effectiveObligations !== undefined) {
            try {
                const numOb = Number(String(effectiveObligations).replace(/[^\d.]/g, ''));
                if (!isNaN(numOb)) {
                    await db_1.default.query('UPDATE cam_details SET appraised_obligations = ? WHERE lead_id = ?', [numOb, leadId]);
                }
            }
            catch (_) { }
        }
        // 3. SYNC TO LOANS TABLE IF LOAN ID OR LOAN DETAILS PRESENT
        if (effectiveLoanId) {
            try {
                await this.updateLeadLoanId(leadId, effectiveLoanId);
            }
            catch (_) { }
        }
        // 4. SYNC TO CREDIT REPORT DETAILS IF SCORES EDITED
        if (cibil_score !== undefined || crif_score !== undefined || experian_score !== undefined) {
            try {
                const parseScoreNum = (val) => (val !== undefined && val !== '' && val !== null && !isNaN(Number(val)) ? Number(val) : null);
                const existingCrd = await creditReportHelper_1.findLatestCreditReportRow(db_1.default, { leadId, userId: resolvedUserId });
                if (existingCrd && existingCrd.id) {
                    const crdUpdates = [];
                    const crdParams = [];
                    if (cibil_score !== undefined) {
                        crdUpdates.push('cibil_score = ?');
                        crdParams.push(parseScoreNum(cibil_score));
                    }
                    if (crif_score !== undefined) {
                        crdUpdates.push('crif_score = ?');
                        crdParams.push(parseScoreNum(crif_score));
                    }
                    if (experian_score !== undefined) {
                        crdUpdates.push('experian_score = ?');
                        crdParams.push(parseScoreNum(experian_score));
                    }
                    if (crdUpdates.length > 0) {
                        crdParams.push(existingCrd.id);
                        await db_1.default.query(`UPDATE credit_report_details SET ${crdUpdates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, crdParams);
                    }
                }
                else {
                    await db_1.default.query(`INSERT INTO credit_report_details (lead_id, user_id, cibil_score, crif_score, experian_score)
                         VALUES (?, ?, ?, ?, ?)`, [
                        leadId,
                        (resolvedUserId && Number(resolvedUserId) > 0) ? Number(resolvedUserId) : 0,
                        parseScoreNum(cibil_score),
                        parseScoreNum(crif_score),
                        parseScoreNum(experian_score)
                    ]);
                }
            }
            catch (_) { }
        }
        // 5. AUDIT LOG (Record in both telecaller_panel_logs AND unified panel_logs)
        try {
            const editorName = editorInfo.name || editorInfo.email || 'RM / Telecaller';
            const editorId = editorInfo.id || null;
            // Check if client explicitly sent _changedFields (the exact fields the user typed/modified)
            const explicitChanged = Array.isArray(payload._changedFields)
                ? payload._changedFields.filter(Boolean)
                : (Array.isArray(payload.changedFields) ? payload.changedFields.filter(Boolean) : null);
            const fieldLabels = {
                first_name: 'First Name',
                last_name: 'Last Name',
                name: 'Full Name',
                gender: 'Gender',
                date_of_birth: 'Date of Birth',
                dob: 'Date of Birth',
                mobile: 'Mobile Number',
                mobile_number: 'Mobile Number',
                phone: 'Phone Number',
                alternate_mobile: 'Alternate Mobile',
                email: 'Personal Email',
                personal_email: 'Personal Email',
                father_name: "Father's Name",
                mother_name: "Mother's Name",
                marital_status: 'Marital Status',
                religion: 'Religion',
                education: 'Education Qualification',
                residence_type: 'Residence Type',
                residence_since: 'Residence Since',
                current_address: 'Current Address',
                address: 'Current Address',
                city: 'City',
                state: 'State',
                pincode: 'Pincode',
                pan_number: 'PAN Number',
                pan: 'PAN Number',
                aadhaar_number: 'Aadhaar Number',
                aadhaar: 'Aadhaar Number',
                employer_name: 'Employer / Company Name',
                company_name: 'Company Name',
                company_type: 'Company Type',
                industry: 'Industry',
                designation: 'Designation',
                official_email: 'Official Work Email',
                monthly_income: 'Monthly Income',
                salary: 'Monthly Income',
                income: 'Monthly Income',
                salary_date: 'Salary Date',
                salary_mode: 'Salary Mode',
                bank_name: 'Bank Name',
                account_number: 'Account Number',
                ifsc_code: 'IFSC Code',
                account_holder_name: 'Account Holder Name',
                branch_name: 'Branch Name',
                bank_account_type: 'Bank Account Type',
                account_type: 'Bank Account Type',
                application_no: 'Application Number',
                lead_reference_no: 'Lead Reference Number',
                tenure: 'Loan Tenure',
                tenure_days: 'Loan Tenure (Days)',
                obligations: 'Obligations',
                appraised_obligations: 'Obligations',
                existing_loan: 'Obligations',
                address_line2: 'Address Line 2',
                employed_since: 'Employed Since',
                aadhaar_address: 'Aadhaar Address',
                aadhaar_district: 'Aadhaar District',
                aadhaar_state: 'Aadhaar State',
                aadhaar_pincode: 'Aadhaar Pincode',
                uan: 'UAN Number',
                uan_employer: 'UAN Employer Name',
                uan_designation: 'UAN Designation',
                uan_joined_on: 'UAN Joined On',
                uan_establishment_id: 'UAN Establishment ID',
                uan_member_id: 'UAN Member ID',
                requested_amount: 'Requested Amount',
                loan_amount: 'Loan Amount',
                approved_amount: 'Approved Amount',
                loan_purpose: 'Loan Purpose',
                loan_id: 'Loan ID',
                status: 'Lead Status',
                cibil_score: 'CIBIL Score'
            };
            const changes = [];
            const keysToInspect = explicitChanged || Object.keys(payload).filter(k => payload[k] !== undefined && payload[k] !== '');
            for (const key of keysToInspect) {
                if (key === 'references' || key === '_changedFields' || key === 'changedFields' || key === 'id' || key === 'lead_id' || key === 'user_id' || key === 'customer_id')
                    continue;
                const newVal = payload[key];
                if (newVal === undefined)
                    continue;
                const oldVal = lead[key] !== undefined ? lead[key] : (lead.personal && lead.personal[key]);
                let strOld = oldVal !== null && oldVal !== undefined ? String(oldVal).trim() : '';
                let strNew = String(newVal).trim();
                // If explicitChanged list is provided, user intentionally touched this field!
                if (explicitChanged) {
                    if (strOld !== strNew) {
                        const label = fieldLabels[key] || key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
                        changes.push({
                            field: key,
                            label,
                            oldValue: strOld || '—',
                            newValue: strNew
                        });
                    }
                }
                else {
                    // Fallback smart normalization if _changedFields wasn't provided
                    // 1. Numeric check: 25000.00 vs 25000
                    if (strOld !== '' && strNew !== '' && !isNaN(Number(strOld)) && !isNaN(Number(strNew)) && Number(strOld) === Number(strNew)) {
                        continue;
                    }
                    // 2. Case-insensitive check
                    if (strOld.toLowerCase() === strNew.toLowerCase()) {
                        continue;
                    }
                    // 3. Date check
                    if (/^\d{4}-\d{2}-\d{2}$/.test(strOld) || /^\d{2}-\d{2}-\d{4}$/.test(strOld)) {
                        const d1 = strOld.replace(/(\d{2})-(\d{2})-(\d{4})/, '$3-$2-$1');
                        const d2 = strNew.replace(/(\d{2})-(\d{2})-(\d{4})/, '$3-$2-$1');
                        if (d1 === d2)
                            continue;
                    }
                    // 4. Default enum/placeholder check
                    const defaultPlaceholders = ['single', 'male', 'owned', 'private ltd', 'bank transfer', 'website', 'personal loan', 'medium', 'new_lead'];
                    if ((strOld === '' || strOld === '—') && defaultPlaceholders.includes(strNew.toLowerCase())) {
                        continue;
                    }
                    if (strOld !== strNew && strNew !== '') {
                        const label = fieldLabels[key] || key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
                        changes.push({
                            field: key,
                            label,
                            oldValue: strOld || '—',
                            newValue: strNew
                        });
                    }
                }
            }
            if (changes.length > 0) {
                const summaryNote = `RM ${editorName} updated lead fields: ${changes.map(c => c.label).join(', ')}`;
                // Save to telecaller_panel_logs
                try {
                    await db_1.default.query(`INSERT INTO telecaller_panel_logs (lead_id, panel_user_id, user_name, action, remarks)
                         VALUES (?, ?, ?, 'LEAD_FIELD_EDIT', ?)`, [leadId, editorId, editorName, summaryNote]);
                }
                catch (_) { }
                // Save only the actually modified fields into unified panel_logs
                for (const ch of changes) {
                    const remark = `[TELECALLER] ${editorName} modified ${ch.label}: "${ch.oldValue}" ➔ "${ch.newValue}"`;
                    try {
                        await db_1.default.query(`INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, details)
                             VALUES (?, ?, 'TELECALLER', ?, 'FIELD_EDITED', ?, ?)`, [
                            leadId,
                            editorId,
                            editorName,
                            remark,
                            JSON.stringify({
                                panel: 'TELECALLER',
                                action: 'FIELD_EDITED',
                                changes: [ch],
                                userName: editorName,
                                timestamp: new Date().toISOString()
                            })
                        ]);
                    }
                    catch (_) { }
                }
            }
        }
        catch (_) { }
        // Fetch fresh updated lead
        const updatedLead = await this.getLeadById(leadId);
        return updatedLead;
    }
}
exports.TelecallerLeadModel = TelecallerLeadModel;
