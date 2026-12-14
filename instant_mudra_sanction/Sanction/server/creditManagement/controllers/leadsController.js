"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateCreditLeadField = exports.logSiteActivity = exports.saveCreditManagerCam = exports.updateCreditManagerLeadStatus = exports.resolveLeadContext = exports.getCreditManagerLeads = exports.formatCreditManagerLeadRows = void 0;
const db_1 = __importDefault(require("../../config/db"));
const rejectionService_1 = require("../../services/rejectionService");
const sanctionPdfGenerator_1 = require("../../utils/sanctionPdfGenerator");
const sanctionRoleHelper_1 = require("../../utils/sanctionRoleHelper");
const { resolveLeadRowStrict } = require("../../utils/leadIdentifierHelper");
const { isRowDisbursedLocked, isRowRejectedLocked, isRowNotInSanctionLocked } = require("../middleware/disbursedLockMiddleware");
const { calculateLoanApr } = require("../../utils/aprCalculator");
const {
  claimNextLead,
  autoAssignLeadToCredit,
  autoAssignUnassignedCreditLeads,
  autoAssignLeadToSanction,
  autoAssignUnassignedSanctionLeads,
  reassignLead,
  bulkReassignLeads,
  transitionStage,
  getAssignmentHistory,
  getOfficersWithWorkload
} = require("../../services/leadAssignmentService");

let hasHoldColumns = false;
let hasSanctionWorkedCols = false;
const checkHoldColumnsAtStartup = async () => {
    try {
        const [rows] = await db_1.default.query("SHOW COLUMNS FROM leads LIKE 'hold_until'");
        if (Array.isArray(rows) && rows.length > 0) {
            hasHoldColumns = true;
        } else {
            await db_1.default.query("ALTER TABLE leads ADD COLUMN hold_until DATETIME NULL, ADD COLUMN hold_notes TEXT NULL");
            hasHoldColumns = true;
        }
    } catch {
        hasHoldColumns = false;
    }
    try {
        await (0, sanctionRoleHelper_1.ensureSanctionHeadSchemaAndUser)(db_1.default);
        const [swRows] = await db_1.default.query("SHOW COLUMNS FROM leads LIKE 'sanction_worked_by_name'");
        hasSanctionWorkedCols = Array.isArray(swRows) && swRows.length > 0;
    } catch {
        hasSanctionWorkedCols = false;
    }
};
checkHoldColumnsAtStartup().catch(() => {});
/**
 * Normalize Express query/body parameters.
 */
const normalizeParam = (param) => {
    if (Array.isArray(param)) {
        return param[0] || '';
    }
    return param || '';
};
/**
 * Build possible lead/user ID formats.
 *
 * Examples:
 * 123
 * GP-LEAD-123
 * USR-123
 */
const buildLeadIdCandidates = (userId) => {
    const normalized = String(normalizeParam(userId) || "").trim();
    const candidates = [normalized];
    if (normalized && !normalized.startsWith('FL-LEAD-')) {
        candidates.push(`FL-LEAD-${normalized}`);
    }
    if (normalized && !normalized.startsWith('GP-LEAD-')) {
        candidates.push(`GP-LEAD-${normalized}`);
    }
    if (normalized && !normalized.startsWith('USR-')) {
        candidates.push(`USR-${normalized}`);
    }
    while (candidates.length < 4) {
        candidates.push('');
    }
    return candidates.slice(0, 4);
};
/**
 * Safely parse JSON references.
 */
const parseReferences = (referencesJson) => {
    if (!referencesJson) {
        return null;
    }
    if (typeof referencesJson === 'string') {
        try {
            return JSON.parse(referencesJson);
        }
        catch {
            return null;
        }
    }
    return referencesJson;
};
/**
 * Safely format prefill summary for a reference.
 */
const buildPrefillSummary = (ref) => {
    if (!ref) return null;
    const parts = [];
    if (ref.prefill_name) parts.push(`Reg Name: ${ref.prefill_name}`);
    if (ref.pan) parts.push(`PAN: ${ref.pan}`);
    if (ref.dob) parts.push(`DOB: ${ref.dob}${ref.age ? ` (${ref.age} yrs)` : ''}`);
    if (ref.gender) parts.push(`Gender: ${ref.gender}`);
    if (ref.email) parts.push(`Email: ${ref.email}`);
    if (ref.address) parts.push(`Addr: ${ref.address}`);
    return parts.length > 0 ? parts.join(' | ') : (ref.has_prefill ? 'Verified' : 'No prefill record found');
};
/**
 * Normalize workflow statuses into:
 *
 * SENT_TO_CREDIT
 * APPROVED
 * REJECTED
 * etc.
 */
const normalizeWorkflowStatus = (status) => String(status || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
/**
 * Format database rows into the structure expected by
 * the Credit Manager frontend.
 */
const formatCreditManagerLeadRows = (rows, source = 'leads') => {
    const filteredRows = (rows || []).filter((row) => {
        const leadStatus = normalizeWorkflowStatus(row.lead_status || row.status);
        const cwStatus = normalizeWorkflowStatus(row.credit_workflow_status);
        const appStatus = normalizeWorkflowStatus(row.application_status);
        const currentStage = String(row.current_stage || '').toUpperCase();
        const rejectedByRole = String(row.rejected_by_role || '').toUpperCase();
        const rejectedBy = String(row.rejected_by || '').toLowerCase();
        const reviewedBy = String(row.reviewed_by || row.credit_manager_name || '').toLowerCase();
        const creditStatus = normalizeWorkflowStatus(row.credit_status);
        const rejectionRemarks = String(row.rejection_remarks || row.rejectionRemarks || row.rejection_reason || '').toLowerCase();

        const isStatusRejected = leadStatus.includes('reject') ||
            leadStatus.includes('decline') ||
            cwStatus.includes('reject') ||
            creditStatus === 'rejected' ||
            currentStage === 'REJECTED';

        const isTelecallerRejection = isStatusRejected && (
            Boolean(row.is_telecaller_rejected) ||
            currentStage === 'TELECALLER' ||
            rejectedByRole === 'TELECALLER' ||
            leadStatus.includes('telecaller') ||
            leadStatus === 'forwarded_reject' ||
            leadStatus === 'loan_reject' ||
            reviewedBy.includes('telecaller') ||
            rejectedBy.includes('telecaller') ||
            rejectionRemarks.includes('telecaller') ||
            rejectionRemarks.includes('fraud report')
        );

        const includeAllRejections = source === 'rejected' || source === 'all' || source === 'all_leads';

        // Sanction pipeline stages: CAM, Sanction Letter, Loan Agreement, Video KYC, eNACH, Accounts/Disbursal
        const isSanctionPipelineStatus = [
            'sent_to_sanction', 'sent to sanction',
            'proceed_to_cam', 'cam_saved', 'cam_pending', 'cam_completed',
            'sanction_pending', 'sanction_sent', 'sanction_accepted',
            'agreement_pending', 'agreement_sent', 'agreement_accepted', 'agreement_signed',
            'video_kyc_pending', 'video_kyc_sent', 'video_kyc_submitted', 'video_kyc_accepted', 'video_kyc_approved',
            'enach_pending', 'enach_initiated', 'enach_sent', 'enach_active',
            'approved', 'sent_to_accounts', 'sent_to_account',
            'disbursed', 'active', 'in_repayment', 'closed',
            'hold', 'on_hold', 'credit_hold', 'sanction_hold', 'rejected_by_sanction', 'sanction_rejected'
        ].includes(leadStatus);

        // HARD EXCLUSION: Telecaller and Credit desk leads must NEVER appear in the Sanction Panel UNLESS they belong to the sanction pipeline (or are rejected when viewing all/rejected)
        const isNonSanctionStageLead = !isSanctionPipelineStatus && !(includeAllRejections && isStatusRejected) && (
            currentStage === 'TELECALLER' ||
            currentStage === 'CREDIT' ||
            leadStatus === 'sent_to_credit' ||
            leadStatus === 'sent to credit' ||
            isTelecallerRejection ||
            leadStatus === 'pending' ||
            leadStatus === 'telecaller_pending' ||
            leadStatus === 'telecaller_in_progress' ||
            leadStatus.includes('telecaller') ||
            leadStatus === 'draft' ||
            leadStatus === 'telecaller_draft' ||
            leadStatus === 'new' ||
            leadStatus === 'new_lead' ||
            leadStatus === 'forwarded_reject' ||
            leadStatus === 'loan_reject'
        );

        if (source === 'rejected') {
            return (isStatusRejected || currentStage === 'REJECTED') && leadStatus !== 'video_kyc_rejected';
        }

        if (isNonSanctionStageLead) {
            return false;
        }

        const isCreditManagerRejection = isStatusRejected &&
            !isTelecallerRejection &&
            (
                Boolean(row.is_credit_rejected) || Boolean(row.is_sanction_rejected) ||
                creditStatus === 'rejected' ||
                leadStatus.startsWith('rejected_by_credit') || leadStatus.startsWith('rejected_by_sanction') ||
                leadStatus.includes('credit_reject') || leadStatus.includes('sanction_reject') ||
                rejectedBy.includes('credit') || rejectedBy.includes('sanction') ||
                (Boolean(cwStatus) && cwStatus.startsWith('rejected')) ||
                (
                    (leadStatus.startsWith('rejected') || leadStatus === 'rejected' || leadStatus.includes('decline')) &&
                    (
                        rejectedByRole === 'CREDIT' || rejectedByRole === 'SANCTION' ||
                        rejectedByRole === 'SANCTION_HEAD' || rejectedByRole === 'SANCTION_OFFICER' ||
                        rejectedByRole === 'ADMIN' || rejectedByRole === 'SUPERADMIN' ||
                        currentStage === 'SANCTION' || currentStage === 'REJECTED' ||
                        ((currentStage === 'CREDIT' || currentStage === 'SANCTION') && (Boolean(row.credit_manager_id) || Boolean(row.credit_manager_name) || rejectedBy.includes('credit') || rejectedBy.includes('sanction') || !row.rejected_by))
                    )
                )
            );
        const isAnyRejected = isStatusRejected;
        const isCreditHold = leadStatus === 'credit_hold' || leadStatus === 'sanction_hold' || leadStatus === 'hold' || leadStatus === 'on_hold' || cwStatus === 'credit_hold' || cwStatus === 'hold';
        const vagueStatuses = [
            'telecaller_pending',
            'telecaller_in_progress',
            'new_lead',
            'draft'
        ];
        if (!isCreditHold && !isAnyRejected && (vagueStatuses.includes(leadStatus) || vagueStatuses.includes(appStatus))) {
            return false;
        }
        const isCreditEligible = leadStatus === 'sent_to_sanction' ||
            leadStatus === 'sent to sanction' ||
            isCreditHold ||
            leadStatus.includes('sent_to_sanction') ||
            leadStatus.includes('enach') ||
            leadStatus.includes('sanction') ||
            leadStatus.includes('agreement') ||
            leadStatus.includes('video_kyc') ||
            leadStatus.includes('cam') ||
            isCreditManagerRejection ||
            [
                'proceed_to_cam',
                'cam_saved',
                'cam_pending',
                'cam_completed',
                'sanction_pending',
                'sanction_sent',
                'sanction_accepted',
                'agreement_pending',
                'agreement_sent',
                'agreement_accepted',
                'agreement_signed',
                'video_kyc_pending',
                'video_kyc_sent',
                'video_kyc_submitted',
                'video_kyc_accepted',
                'video_kyc_approved',
                'enach_pending',
                'enach_initiated',
                'enach_sent',
                'enach_active',
                'approved',
                'sent_to_accounts',
                'sent_to_account',
                'disbursed',
                'closed'
            ].includes(leadStatus) ||
            (cwStatus && !['draft', 'new_lead', 'hold', 'on_hold', 'pending', 'telecaller_pending'].includes(cwStatus)) ||
            appStatus === 'sent_to_credit' ||
            appStatus === 'sent_to_sanction';

        if (source === 'all' || source === 'all_leads') {
            return isCreditEligible || isAnyRejected || isCreditHold;
        }
        if (source === 'hold') {
            return isCreditHold;
        }
        if (source === 'rejected') {
            return isAnyRejected;
        }
        if (source === 'approved') {
            return (['approved', 'sent_to_accounts', 'sent_to_account', 'disbursed', 'active'].includes(leadStatus) || currentStage === 'ACCOUNTS' || currentStage === 'ACCOUNT' || currentStage === 'DISBURSED') && !isAnyRejected;
        }
        if (source === 'disbursed' || source === 'active_loans' || source === 'active' || source === 'active-loans') {
            return (['disbursed', 'active', 'active_loan', 'disbursed_to_bank', 'in_repayment'].includes(leadStatus) || currentStage === 'DISBURSED' || currentStage === 'ACTIVE') && !['closed', 'settled', 'repaid', 'loan_closed'].includes(leadStatus) && !isAnyRejected;
        }
        if (source === 'closed_loans' || source === 'closed' || source === 'closed-loans') {
            return (['closed', 'settled', 'repaid', 'loan_closed'].includes(leadStatus) || currentStage === 'CLOSED') && !isAnyRejected;
        }
        if (source === 'leads' || source === 'pending' || source === 'dashboard') {
            return isCreditEligible && !isCreditHold && !isAnyRejected && currentStage !== 'ACCOUNTS' && currentStage !== 'DISBURSED' && currentStage !== 'CLOSED';
        }
        if (source === 'applications') {
            return isCreditEligible && !isCreditHold && !isAnyRejected && currentStage !== 'ACCOUNTS' && currentStage !== 'DISBURSED' && currentStage !== 'CLOSED';
        }
        return isCreditEligible;
    });
    const mapped = filteredRows.map((row) => {
        /**
         * Stage.
         */
        const stage = row.application_status === 'pending'
            ? 'Call Back'
            : row.application_status === 'loan reject' || String(row.status || '').toUpperCase().startsWith('REJECTED')
                ? 'Reject'
                : 'Follow Up';
        /**
         * Normalize workflow statuses.
         */
        const leadStatus = normalizeWorkflowStatus(row.lead_status || row.status);
        const cwStatus = normalizeWorkflowStatus(row.credit_workflow_status);
        const appStatus = normalizeWorkflowStatus(row.application_status);
        const currentStage = String(row.current_stage || '').toUpperCase();
        const rejectedByRole = String(row.rejected_by_role || '').toUpperCase();
        const rejectedBy = String(row.rejected_by || '').toLowerCase();
        const reviewedBy = String(row.reviewed_by || row.credit_manager_name || '').toLowerCase();
        const creditStatus = normalizeWorkflowStatus(row.credit_status);
        const rejectionRemarks = String(row.rejection_remarks || row.rejectionRemarks || row.rejection_reason || '').toLowerCase();

        const isSanctionPipelineStatus = [
            'sent_to_sanction', 'sent to sanction',
            'proceed_to_cam', 'cam_saved', 'cam_pending', 'cam_completed',
            'sanction_pending', 'sanction_sent', 'sanction_accepted',
            'agreement_pending', 'agreement_sent', 'agreement_accepted', 'agreement_signed',
            'video_kyc_pending', 'video_kyc_sent', 'video_kyc_submitted', 'video_kyc_accepted', 'video_kyc_approved',
            'enach_pending', 'enach_initiated', 'enach_sent', 'enach_active',
            'approved', 'sent_to_accounts', 'sent_to_account',
            'disbursed', 'active', 'in_repayment', 'closed',
            'credit_hold', 'sanction_hold', 'rejected_by_sanction', 'sanction_rejected'
        ].includes(leadStatus);

        const isStatusRejected = leadStatus.includes('reject') ||
            leadStatus.includes('decline') ||
            cwStatus.includes('reject') ||
            creditStatus === 'rejected';

        const isTelecallerRejection = isStatusRejected && (
            Boolean(row.is_telecaller_rejected) ||
            currentStage === 'TELECALLER' ||
            rejectedByRole === 'TELECALLER' ||
            leadStatus.includes('telecaller') ||
            leadStatus === 'forwarded_reject' ||
            leadStatus === 'loan_reject' ||
            reviewedBy.includes('telecaller') ||
            rejectedBy.includes('telecaller') ||
            rejectionRemarks.includes('telecaller') ||
            rejectionRemarks.includes('fraud report')
        );

        const isCreditManagerRejection = isStatusRejected &&
            !isTelecallerRejection &&
            (
                Boolean(row.is_credit_rejected) ||
                creditStatus === 'rejected' ||
                leadStatus.startsWith('rejected_by_credit') ||
                leadStatus.startsWith('rejected_by_sanction') ||
                leadStatus.startsWith('sanction_rejected') ||
                leadStatus.includes('credit_reject') ||
                rejectedBy.includes('credit') ||
                rejectedBy.includes('sanction') ||
                (Boolean(cwStatus) && cwStatus.startsWith('rejected')) ||
                (
                    (leadStatus.startsWith('rejected') || leadStatus === 'rejected') &&
                    (
                        rejectedByRole === 'CREDIT' ||
                        rejectedByRole === 'SANCTION' ||
                        rejectedByRole === 'ADMIN' ||
                        ((currentStage === 'CREDIT' || currentStage === 'SANCTION') && (Boolean(row.credit_manager_id) || Boolean(row.credit_manager_name) || rejectedBy.includes('credit') || rejectedBy.includes('sanction')))
                    )
                )
            );

        const isHoldLead = leadStatus.includes('hold') || currentStage.includes('hold');
        let sourceStatus = 'pending';
        if (isCreditManagerRejection) {
            sourceStatus = leadStatus.startsWith('rejected') ? leadStatus : 'rejected';
        }
        else if (isTelecallerRejection) {
            sourceStatus = 'telecaller_rejected';
        }
        else if (isHoldLead) {
            sourceStatus = leadStatus.includes('hold') ? leadStatus : 'hold';
        }
        else if (leadStatus && !['draft'].includes(leadStatus) && !isTelecallerRejection) {
            sourceStatus = leadStatus;
        }
        else if (cwStatus && !['sent_to_credit', 'draft', 'new_lead'].includes(cwStatus)) {
            sourceStatus = cwStatus;
        }
        else if (appStatus && !['sent_to_credit', 'draft', 'new_lead', 'pending'].includes(appStatus)) {
            sourceStatus = appStatus;
        }
        // Auto-promote status if latest eNACH mandate is ACTIVE
        const enachStatus = String(row.latest_enach_status || '').toUpperCase();
        if (enachStatus === 'ACTIVE' &&
            !isCreditManagerRejection &&
            !isTelecallerRejection &&
            !isStatusRejected &&
            !['approved', 'disbursed', 'closed', 'sent_to_accounts', 'sent_to_account', 'rejected', 'telecaller_rejected', 'loan_reject', 'hold', 'credit_hold', 'sanction_hold'].includes(sourceStatus.toLowerCase())) {
            sourceStatus = 'enach_active';
        }
        else if (enachStatus === 'PENDING_AUTH' &&
            !isStatusRejected &&
            ['pending', 'sent_to_credit', 'cam_saved', 'sanction_accepted', 'agreement_signed', 'video_kyc_approved'].includes(sourceStatus.toLowerCase())) {
            sourceStatus = 'enach_initiated';
        }
        /**
         * Convert database workflow status to frontend status.
         */
        let calculatedStatus = 'PENDING';
        if (sourceStatus.includes('reject') ||
            sourceStatus.includes('decline')) {
            calculatedStatus = sourceStatus.toUpperCase();
        }
        else if (sourceStatus.includes('hold')) {
            calculatedStatus = 'HOLD';
        }
        else if (sourceStatus === 'closed') {
            calculatedStatus = 'CLOSED';
        }
        else if (currentStage === 'ACCOUNTS' || currentStage === 'ACCOUNT' || currentStage === 'DISBURSAL' || sourceStatus === 'sent_to_accounts' || sourceStatus === 'sent_to_account' || sourceStatus === 'sent to accounts' || sourceStatus === 'sent to account') {
            calculatedStatus = 'SENT_TO_ACCOUNTS';
        }
        else if (sourceStatus === 'approved') {
            calculatedStatus = 'APPROVED';
        }
        else if (sourceStatus === 'disbursed') {
            calculatedStatus = 'DISBURSED';
        }
        else if (sourceStatus === 'cam_saved') {
            calculatedStatus = 'CAM_SAVED';
        }
        else if (sourceStatus === 'sanction_sent') {
            calculatedStatus = 'SANCTION_SENT';
        }
        else if (sourceStatus === 'sanction_accepted') {
            calculatedStatus = 'SANCTION_ACCEPTED';
        }
        else if (sourceStatus === 'agreement_sent') {
            calculatedStatus = 'AGREEMENT_SENT';
        }
        else if (sourceStatus === 'agreement_signed') {
            calculatedStatus = 'AGREEMENT_SIGNED';
        }
        else if (sourceStatus === 'video_kyc_sent') {
            calculatedStatus = 'VIDEO_KYC_SENT';
        }
        else if (sourceStatus === 'video_kyc_approved') {
            calculatedStatus = 'VIDEO_KYC_APPROVED';
        }
        else if (sourceStatus === 'enach_pending') {
            calculatedStatus = 'ENACH_PENDING';
        }
        else if (sourceStatus === 'enach_initiated') {
            calculatedStatus = 'ENACH_INITIATED';
        }
        else if (sourceStatus === 'enach_active') {
            calculatedStatus = 'ENACH_ACTIVE';
        }
        else if (sourceStatus === 'sent_to_sanction' || sourceStatus === 'sent to sanction') {
            calculatedStatus = 'SENT_TO_SANCTION';
        }
        else if (sourceStatus === 'sent_to_credit' || sourceStatus === 'sent to credit') {
            calculatedStatus = 'SENT_TO_CREDIT';
        }
        else if (sourceStatus === 'proceed_to_cam' || sourceStatus === 'proceed to cam') {
            calculatedStatus = 'PROCEED_TO_CAM';
        }
        else if (['pending', 'new_lead', 'new lead', 'completed'].includes(sourceStatus)) {
            calculatedStatus = 'PENDING';
        }
        else if (sourceStatus) {
            calculatedStatus = sourceStatus.toUpperCase();
        }
        /**
         * Officer name.
         */
        const officerName = row.credit_manager_name ||
            row.sanction_manager_name ||
            'Sanction Underwriter';

        // Build rich references and prefill data
        const rowReferences = [];
        const seenMobiles = new Set();
        for (let i = 1; i <= 6; i++) {
            const refName = row[`reference${i}_name`];
            const refPhone = row[`reference${i}_phone`];
            const refRel = row[`reference${i}_relation`];
            const refDob = row[`reference${i}_dob`];
            const refAge = row[`reference${i}_age`];
            const refGender = row[`reference${i}_gender`];
            const refPan = row[`reference${i}_pan`];
            const refEmail = row[`reference${i}_email`];
            const refAddr = row[`reference${i}_address`];
            const refApi = row[`reference${i}_api_response`];

            if (refName || refPhone || refPan || refDob) {
                const normMobile = String(refPhone || '').trim();
                if (normMobile && seenMobiles.has(normMobile)) continue;
                if (normMobile) seenMobiles.add(normMobile);

                let apiParsed = null;
                try {
                    if (refApi) apiParsed = typeof refApi === 'string' ? JSON.parse(refApi) : refApi;
                } catch {}
                const prefillResult = apiParsed?.result || apiParsed?.data?.result || apiParsed?.data || {};
                let parsedAddr = refAddr || '';
                if (!parsedAddr && Array.isArray(prefillResult?.address) && prefillResult.address.length > 0) {
                    const a = prefillResult.address[0];
                    parsedAddr = [a.first_line_of_address, a.second_line_of_address, a.third_line_of_address, a.city, a.state, a.postal_code].filter(Boolean).join(', ');
                }

                rowReferences.push({
                    slot_index: i,
                    name: refName || '',
                    mobile: refPhone || '',
                    relationship: refRel || `Reference ${i}`,
                    prefill_name: prefillResult?.name || null,
                    dob: refDob || prefillResult?.dob || null,
                    age: refAge || prefillResult?.age || null,
                    gender: refGender || prefillResult?.gender || null,
                    pan: refPan || prefillResult?.pan || null,
                    email: refEmail || prefillResult?.email || null,
                    address: parsedAddr || null,
                    has_prefill: Boolean(refPan || refDob || prefillResult?.name || parsedAddr)
                });
            }
        }
        const parsedJsonRefs = parseReferences(row.references_json);
        const finalReferences = rowReferences.length > 0 ? rowReferences : (Array.isArray(parsedJsonRefs) ? parsedJsonRefs : []);

        return {
            /**
             * Basic identity.
             */
            id: row.leadId ||
                `USR-${row.user_id}`,
            leadId: row.leadId ||
                `USR-${row.user_id}`,
            lead_id: row.leadId ||
                `USR-${row.user_id}`,
            leadDbId: row.id,
            userId: row.user_id,
            user_id: row.user_id,
            name: row.name ||
                'Unknown',
            mobile: row.mobile ||
                'N/A',
            email: row.email ||
                'N/A',
            official_email: row.official_email ||
                null,
            /**
             * Address.
             */
            city: row.city ||
                'Unknown',
            state: row.state ||
                'Unknown',
            pincode: row.pincode ||
                null,
            address: row.address ||
                null,
            address_type: row.address_type ||
                null,
            /**
             * Workflow / stage.
             */
            stage,
            current_stage: row.current_stage || null,
            receivedOn: row.receivedOn ||
                'Unknown',
            sanction_assigned_at: row.sanction_assigned_at || null,
            sanction_received_at: row.sanction_received_at || row.sanction_assigned_at || null,
            sanctionReceivedAt: row.sanction_received_at || row.sanction_assigned_at || null,
            source: row.lead_source ||
                'Sanction Verified',
            priority: 'High',
            /**
             * Loan/application data.
             *
             * These come from applications table.
             */
            loanAmount: row.loanAmount !== null &&
                row.loanAmount !== undefined
                ? Number(row.loanAmount)
                : 0,
            disbursed: row.disbursed !== null &&
                row.disbursed !== undefined
                ? Number(row.disbursed)
                : 0,
            cif: 'N/A',
            branch_id: row.branch_id || null,
            branch_name: row.lead_branch_name || row.rm_branch || row.credit_branch || row.sanction_officer_branch || null,
            lead_branch_name: row.lead_branch_name || null,
            branch: row.lead_branch_name || row.rm_branch || row.credit_branch || row.sanction_officer_branch || 'N/A',
            appliedOn: row.appliedOn || (row.created_at ? new Date(row.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-') : '20-11-2026'),
            applied_on: row.appliedOn || (row.created_at ? new Date(row.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-') : '20-11-2026'),
            created_at: row.created_at || row.raw_created_at || null,
            appeared_at: row.sanction_appeared_at || row.raw_created_at || row.created_at || null,
            appearedAt: row.sanction_appeared_at || row.raw_created_at || row.created_at || null,
            sanction_appeared_at: row.sanction_appeared_at || row.raw_created_at || row.created_at || null,
            purpose: row.purpose ||
                'Personal',
            tenure: row.tenure !== undefined
                ? Number(row.tenure)
                : 30,
            roi: row.roi !== undefined
                ? Number(row.roi)
                : 0,
            /**
             * Officer / assignment.
             */
            rm: row.telecaller_name || 'Telecaller Support',
            rm_name: row.telecaller_name || 'Telecaller Support',
            telecaller_name: row.telecaller_name || 'Telecaller Support',
            officer: row.telecaller_name || 'Telecaller Support',
            assignedOfficer: officerName,
            credit_officer_name: (row.credit_manager_name && !row.credit_manager_name.toLowerCase().includes('joti')) ? row.credit_manager_name : (row.credit_officer_name || 'Faizan Anwar'),
            credit_manager: (row.credit_manager_name && !row.credit_manager_name.toLowerCase().includes('joti')) ? row.credit_manager_name : (row.credit_manager || 'Faizan Anwar'),
            credit_manager_name: (row.credit_manager_name && !row.credit_manager_name.toLowerCase().includes('joti')) ? row.credit_manager_name : 'Faizan Anwar',
            reviewed_by: row.reviewed_by || null,
            officers: {
                rm: row.telecaller_name || 'Telecaller Support',
                telecaller: row.telecaller_name || 'Telecaller Support',
                credit: (row.credit_manager_name && !row.credit_manager_name.toLowerCase().includes('joti')) ? row.credit_manager_name : 'Faizan Anwar',
                sanction: row.sanction_officer_name || row.sanction_worked_by_name || 'Unassigned',
                sanction_assigned_to_name: row.sanction_assigned_to_name || null,
                sanction_worked_by_name: row.sanction_worked_by_name || row.sanction_log_worker_name || null,
                rm_branch: row.rm_branch || null,
                telecaller_branch: row.rm_branch || null,
                credit_branch: row.credit_branch || null,
                sanction_branch: ((0, sanctionRoleHelper_1.isSanctionHeadIdentity)(row.sanction_assigned_to || row.sanction_manager_id, row.sanction_officer_name || row.sanction_assigned_to_name, null, row.sanction_officer_role)) ? null : (row.sanction_officer_branch || null),
                accounts: 'Pending Disbursal'
            },
            rm_branch: row.rm_branch || null,
            telecaller_branch: row.rm_branch || null,
            credit_branch: row.credit_branch || null,
            sanction_officer_name: row.sanction_officer_name || row.sanction_worked_by_name || 'Unassigned',
            sanction_assigned_to_name: row.sanction_assigned_to_name || null,
            sanction_worked_by: row.sanction_worked_by || null,
            sanction_worked_by_name: row.sanction_worked_by_name || row.sanction_log_worker_name || null,
            sanctionWorkedBy: row.sanction_worked_by_name || row.sanction_log_worker_name || null,
            sanction_worked_at: row.sanction_worked_at || null,
            sanction_branch: ((0, sanctionRoleHelper_1.isSanctionHeadIdentity)(row.sanction_assigned_to || row.sanction_manager_id, row.sanction_officer_name || row.sanction_assigned_to_name, null, row.sanction_officer_role)) ? null : (row.sanction_officer_branch || null),
            credit_assigned_to: row.credit_assigned_to || row.credit_manager_id || null,
            creditAssignedTo: row.credit_assigned_to || row.credit_manager_id || null,
            sanction_assigned_to: row.sanction_assigned_to || null,
            sanctionAssignedTo: row.sanction_assigned_to || null,
            sanction_manager_id: row.sanction_manager_id || null,
            sanctionManagerId: row.sanction_manager_id || null,
            telecallerId: row.telecaller_id ||
                null,
            creditManagerId: row.credit_manager_id ||
                null,
            fieldVerifierName: null,
            /**
             * Frontend flags & Reloan indicators.
             */
            isNew: true,
            ...(() => {
                const isDisbursedOrClosedLoan = calculatedStatus === 'CLOSED' || calculatedStatus === 'DISBURSED' || sourceStatus.toLowerCase() === 'closed' || sourceStatus.toLowerCase() === 'disbursed';
                const loanDisbursedAsReloan = Boolean(row.loan_is_reloan || (row.loan_account_number && String(row.loan_account_number).toUpperCase().includes('RLN')) || (row.disbursed_cycle && String(row.disbursed_cycle).toUpperCase().startsWith('R')));
                
                // If this is a disbursed or closed historical loan, only show reloan if that specific loan was actually disbursed as a reloan.
                // Do NOT attach the badge of a newly pending re-loan (e.g. R1) to the previous closed loan.
                const isRel = isDisbursedOrClosedLoan 
                    ? loanDisbursedAsReloan 
                    : (Boolean(
                        row.is_reloan === 1 || row.is_reloan === true ||
                        (row.reloan_cycle && Number(row.reloan_cycle) >= 1) ||
                        (row.reloan_cycle && String(row.reloan_cycle).toUpperCase().startsWith('R')) ||
                        String(row.purpose || row.loan_purpose || '').toLowerCase().includes('re-loan') ||
                        String(row.purpose || row.loan_purpose || '').toLowerCase().includes('reloan') ||
                        String(row.campaign || '').toLowerCase().includes('reloan')
                    ));

                const cand = isRel ? String(row.reloan_cycle || (String(row.purpose || '').match(/R(\d+)/i) ? `R${String(row.purpose).match(/R(\d+)/i)[1]}` : 'R1')).trim() : null;
                const reloanCycleVal = isRel && cand ? (cand.toUpperCase().startsWith('R') ? cand.toUpperCase() : `R${cand}`) : null;
                const reloanBadgeVal = isRel && reloanCycleVal ? `${reloanCycleVal} Re-Loan` : null;

                return {
                    isReloan: isRel,
                    is_reloan: isRel,
                    reloanCycle: reloanCycleVal,
                    reloanBadge: reloanBadgeVal,
                    reloan_badge: reloanBadgeVal
                };
            })(),
            serviceLine: row.purpose || 'Personal Loan',
            enach_status: row.latest_enach_status || null,
            latest_enach_status: row.latest_enach_status || null,
            is_enach_active: (String(row.latest_enach_status || '').toUpperCase() === 'ACTIVE'),
            isEnachActive: (String(row.latest_enach_status || '').toUpperCase() === 'ACTIVE'),
            status: calculatedStatus,
            rawStatus: sourceStatus.toUpperCase(),
            /**
             * Perimeter / parameter.
             */
            parameter: row.parameter !== undefined &&
                row.parameter !== null
                ? Number(row.parameter)
                : null,
            /**
             * Credit workflow information.
             *
             * NOTE:
             * These fields are informational only.
             * They do NOT decide whether the lead appears.
             */
            creditWorkflowStatus: row.credit_workflow_status ||
                null,
            creditWorkflowCaseStatus: row.credit_workflow_case_status ||
                null,
            creditWorkflowDecisionLocked: Boolean(row.credit_decision_locked),
            creditWorkflowCamLocked: Boolean(row.credit_cam_locked),
            ...(() => {
                const rawRejBy = String(row.rejected_by_user_name || row.rejected_by || row.rejected_log_user || '').trim();
                const cleanedRejBy = rawRejBy.replace(/^REJECTED\s+BY\s+/i, '').trim();
                const fallbackRejBy = isStatusRejected
                    ? (cleanedRejBy || (row.reviewed_by ? String(row.reviewed_by).trim() : '') || (isTelecallerRejection ? (row.telecaller_name || 'Telecaller Desk') : (currentStage === 'CREDIT' || leadStatus.includes('credit') ? (row.credit_manager_name || 'Credit Desk') : (row.sanction_worked_by_name || row.sanction_officer_name || 'Sanction Desk'))))
                    : (cleanedRejBy || null);
                const resolvedRejRole = row.rejected_by_role || (isTelecallerRejection ? 'TELECALLER' : (currentStage === 'CREDIT' || leadStatus.includes('credit') ? 'CREDIT' : (isStatusRejected ? 'SANCTION' : null)));
                const rawNotesText = row.lead_notes && !String(row.lead_notes).trim().startsWith('{') ? String(row.lead_notes).trim() : null;
                const resolvedRejRemarks = row.rejection_remarks || row.rejectionRemarks || row.rejected_log_remarks || (isStatusRejected ? rawNotesText : null) || null;
                return {
                    rejectionRemarks: resolvedRejRemarks,
                    rejection_remarks: resolvedRejRemarks,
                    rejectionReasons: row.rejection_reasons || row.rejectionReasons || resolvedRejRemarks || null,
                    rejection_reasons: row.rejection_reasons || row.rejectionReasons || resolvedRejRemarks || null,
                    rejected_by: fallbackRejBy,
                    rejectedBy: fallbackRejBy,
                    rejected_by_role: resolvedRejRole,
                    rejectedByRole: resolvedRejRole,
                    rejected_at: row.rejected_at || row.rejected_log_at || null,
                    rejectedAt: row.rejected_at || row.rejected_log_at || null
                };
            })(),
            notes: row.lead_notes || row.notes || null,
            hold_until: row.hold_until || (() => {
                const raw = String(row.lead_notes || row.notes || '');
                const m = raw.match(/\[HOLD_UNTIL:\s*([^\]]+)\]/i);
                return m ? m[1].trim() : null;
            })(),
            holdUntil: row.hold_until || (() => {
                const raw = String(row.lead_notes || row.notes || '');
                const m = raw.match(/\[HOLD_UNTIL:\s*([^\]]+)\]/i);
                return m ? m[1].trim() : null;
            })(),
            hold_notes: row.hold_notes || (() => {
                const raw = String(row.lead_notes || row.notes || '');
                return raw.replace(/\[HOLD_UNTIL:\s*[^\]]+\]/i, '').trim() || null;
            })(),
            holdNotes: row.hold_notes || (() => {
                const raw = String(row.lead_notes || row.notes || '');
                return raw.replace(/\[HOLD_UNTIL:\s*[^\]]+\]/i, '').trim() || null;
            })(),
            current_stage: isSanctionPipelineStatus ? (['DISBURSED', 'ACTIVE', 'IN_REPAYMENT'].includes(calculatedStatus) ? 'DISBURSED' : ['SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED'].includes(calculatedStatus) ? 'ACCOUNTS' : 'SANCTION') : (row.current_stage || 'SANCTION'),
            currentStage: isSanctionPipelineStatus ? (['DISBURSED', 'ACTIVE', 'IN_REPAYMENT'].includes(calculatedStatus) ? 'DISBURSED' : ['SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED'].includes(calculatedStatus) ? 'ACCOUNTS' : 'SANCTION') : (row.current_stage || 'SANCTION'),
            credit_status: row.credit_status || null,
            creditStatus: row.credit_status || null,
            is_credit_rejected: Boolean(isCreditManagerRejection),
            isCreditRejected: Boolean(isCreditManagerRejection),
            is_telecaller_rejected: Boolean(isTelecallerRejection),
            isTelecallerRejected: Boolean(isTelecallerRejection),
            /**
             * CIBIL & Credit Bureau Scores.
             */
            cibil_score: row.ai_cibil_score || row.cibil_score || row.crif_score || row.experian_score || row.score ||
                null,
            cibilScore: row.ai_cibil_score || row.cibil_score || row.crif_score || row.experian_score || row.score ||
                null,
            score: (row.ai_cibil_score || row.cibil_score || row.crif_score || row.experian_score || row.score) ? Number(row.ai_cibil_score || row.cibil_score || row.crif_score || row.experian_score || row.score) || (row.ai_cibil_score || row.cibil_score || row.crif_score || row.experian_score || row.score) : null,
            ai_cibil_score: row.ai_cibil_score || row.cibil_score || row.crif_score || row.experian_score || row.score ||
                null,
            total_accounts: row.total_accounts ||
                null,
            active_accounts: row.active_accounts ||
                null,
            closed_accounts: row.closed_accounts ||
                null,
            total_enquiries: row.total_enquiries ||
                null,
            crif_score: row.crif_score ||
                null,
            experian_score: row.experian_score ||
                null,
            report_url: row.report_url ||
                null,
            ai_active_loans: row.ai_active_loans ||
                null,
            ai_closed_loans: row.ai_closed_loans ||
                null,
            ai_summary: row.ai_summary ||
                null,
            ai_dpd_analysis: row.ai_dpd_analysis ||
                null,
            ai_score_date: row.ai_score_date ||
                null,
            ai_score_interpretation: row.ai_score_interpretation ||
                null,
            cibil_api_response: row.cibil_api_response ||
                null,
            /**
             * Personal information.
             */
            gender: row.gender ||
                'N/A',
            ...(() => {
                const applicant = String(row.name || '').trim().toLowerCase();
                const isSelf = (v) => !v || v === 'N/A' || v === 'null' || (applicant && String(v).trim().toLowerCase() === applicant);
                const resolvedCo = !isSelf(row.care_of) ? row.care_of : (!isSelf(row.father_name) ? row.father_name : 'N/A');
                const resolvedFn = !isSelf(row.father_name) ? row.father_name : (!isSelf(row.care_of) ? row.care_of : 'N/A');
                return {
                    care_of: resolvedCo,
                    careOf: resolvedCo,
                    father_name: resolvedFn,
                    fatherName: resolvedFn
                };
            })(),
            mother_name: row.mother_name ||
                'N/A',
            motherName: row.mother_name ||
                'N/A',
            religion: row.religion ||
                'N/A',
            marital_status: row.marital_status ||
                'N/A',
            maritalStatus: row.marital_status ||
                'N/A',
            education: row.education ||
                'N/A',
            rent_amount: row.rent_amount ||
                null,
            dob: row.dob ||
                'N/A',
            age: (row.age !== null && row.age !== undefined && row.age !== '' && row.age !== 'N/A' && Number(row.age) > 0)
                ? Number(row.age)
                : (() => {
                    const str = String(row.dob || '').trim();
                    const dMatch = str.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/) || str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
                    if (dMatch) {
                        const y = parseInt(dMatch[1].length === 4 ? dMatch[1] : dMatch[3], 10);
                        if (y > 1920 && y <= new Date().getFullYear()) {
                            return Math.max(18, new Date().getFullYear() - y);
                        }
                    }
                    return null;
                })(),
            residence_type: (row.residence_type && row.residence_type !== 'N/A' && row.residence_type !== 'null') ? row.residence_type : ((row.address_type && row.address_type !== 'N/A') ? row.address_type : 'Rented'),
            residenceType: (row.residence_type && row.residence_type !== 'N/A' && row.residence_type !== 'null') ? row.residence_type : ((row.address_type && row.address_type !== 'N/A') ? row.address_type : 'Rented'),
            /**
             * Employment.
             */
            employment_type: row.employment_type ||
                'N/A',
            incomeType: row.employment_type ||
                'N/A',
            company_name: row.company_name ||
                null,
            company_type: row.company_type ||
                null,
            industry: row.industry ||
                null,
            role: row.role ||
                null,
            work_address: row.work_address ||
                null,
            work_city: row.work_city ||
                null,
            work_state: row.work_state ||
                null,
            work_pincode: row.work_pincode ||
                null,
            experience_years: row.experience_years ||
                null,
            salary_date: row.salary_date ||
                null,
            salary: row.monthly_income !== null &&
                row.monthly_income !== undefined
                ? Number(row.monthly_income)
                : 0,
            monthly_income: row.monthly_income ||
                null,
            /**
             * Bank.
             */
            bank_account_holder: row.bank_account_holder ||
                row.name ||
                null,
            bank_name: row.bank_name ||
                null,
            bank_account_number: row.bank_account_number ||
                null,
            bank_ifsc_code: row.bank_ifsc_code ||
                null,
            bank_branch: row.bank_branch ||
                null,
            bank_account_type: row.bank_account_type ||
                null,
            bank_is_salary_account: row.bank_is_salary_account
                ? 1
                : 0,
            bank_is_verified: row.bank_is_verified
                ? 1
                : 0,
            /**
             * Device & Mobile Intelligence.
             */
            deviceModel: row.device_model || 'N/A',
            device_model: row.device_model || 'N/A',
            deviceType: row.device_type || 'N/A',
            device_type: row.device_type || 'N/A',
            browser: row.browser || 'N/A',
            ipAddress: row.ip_address || null,
            ip_address: row.ip_address || null,
            latitude: row.latitude !== null && row.latitude !== undefined && String(row.latitude).trim() !== '' && !isNaN(Number(row.latitude))
                ? Number(row.latitude)
                : null,
            longitude: row.longitude !== null && row.longitude !== undefined && String(row.longitude).trim() !== '' && !isNaN(Number(row.longitude))
                ? Number(row.longitude)
                : null,
            mobile_prefill_data: (() => {
                if (!row.mobile_prefill_data) return null;
                if (typeof row.mobile_prefill_data === 'object') return row.mobile_prefill_data;
                try { return JSON.parse(row.mobile_prefill_data); } catch { return null; }
            })(),
            mobile_intelligence: (() => {
                if (!row.mobile_prefill_data) return null;
                let parsed = null;
                try {
                    parsed = typeof row.mobile_prefill_data === 'object' ? row.mobile_prefill_data : JSON.parse(row.mobile_prefill_data);
                } catch { return null; }
                const primary = parsed?.data?.primary_result || parsed?.result || parsed?.primary_result || {};
                const resList = parsed?.data?.results || parsed?.result?.records || parsed?.results || [];
                const firstResult = resList[0] || {};
                return {
                    caller_name: primary.name || firstResult.name || 'Verified',
                    father_name: primary.fname || firstResult.fname || null,
                    registered_address: primary.address || firstResult.address || null,
                    registered_email: primary.email || (resList[1]?.email) || null,
                    match_score: primary.match_score || firstResult.match_score || '100% Match',
                    confidence: primary.confidence ?? 100,
                    circle: primary.circle || firstResult.circle || 'India',
                    country: primary.country || firstResult.country || 'India',
                    records_count: parsed?.data?.total_records || resList.length || 1
                };
            })(),
            /**
             * Application number.
             */
            applicationNo: row.leadId ||
                (row.user_id
                    ? `FL-LEAD-${row.user_id}`
                    : 'N/A'),
            /**
             * KYC.
             */
            pan_number: row.pan_number ||
                null,
            pan: row.pan_number ||
                null,
            aadhaar_number: row.aadhaar_number ||
                null,
            uan_number: row.uan_number ||
                null,
            address1: row.address ||
                row.aadhaar_address ||
                null,
            pincode1: row.pincode ||
                null,
            residence1Type: row.address_type ||
                null,
            /**
             * Employer aliases used by frontend.
             */
            employerName: row.company_name ||
                null,
            employerType: row.company_type ||
                null,
            employerAddress: row.work_address ||
                null,
            employerPincode: row.work_pincode ||
                null,
            designation: row.role ||
                null,
            employedSince: row.experience_years !== null &&
                row.experience_years !== undefined
                ? `${row.experience_years} Years`
                : null,
            /**
             * References.
             */
            references: finalReferences,
            reference1_name: row.reference1_name || finalReferences[0]?.name || null,
            reference1_phone: row.reference1_phone || finalReferences[0]?.mobile || null,
            reference1_relation: row.reference1_relation || finalReferences[0]?.relationship || null,
            reference1_prefill: buildPrefillSummary(finalReferences[0]),
            reference2_name: row.reference2_name || finalReferences[1]?.name || null,
            reference2_phone: row.reference2_phone || finalReferences[1]?.mobile || null,
            reference2_relation: row.reference2_relation || finalReferences[1]?.relationship || null,
            reference2_prefill: buildPrefillSummary(finalReferences[1]),
            reference3_name: row.reference3_name || finalReferences[2]?.name || null,
            reference3_phone: row.reference3_phone || finalReferences[2]?.mobile || null,
            reference3_relation: row.reference3_relation || finalReferences[2]?.relationship || null,
            reference3_prefill: buildPrefillSummary(finalReferences[2]),
            reference4_name: row.reference4_name || finalReferences[3]?.name || null,
            reference4_phone: row.reference4_phone || finalReferences[3]?.mobile || null,
            reference4_relation: row.reference4_relation || finalReferences[3]?.relationship || null,
            reference4_prefill: buildPrefillSummary(finalReferences[3]),
            /**
             * eKYC.
             */
            ekyc: {
                aadhaar: {
                    number: row.aadhaar_number ||
                        null,
                    name: row.aadhaar_name ||
                        null,
                    dob: row.aadhaar_dob ||
                        null,
                    gender: row.aadhaar_gender ||
                        null,
                    verified: Boolean(row.aadhaar_verified),
                    verifiedOn: row.aadhaar_verified_on ||
                        null,
                    photo: row.aadhaar_profile_image ||
                        row.profile_image ||
                        null,
                    profileImage: row.aadhaar_profile_image ||
                        row.profile_image ||
                        null
                },
                pan: {
                    name: row.pan_name ||
                        null,
                    verified: Boolean(row.pan_verified),
                    verifiedOn: row.pan_verified_on ||
                        null
                },
                uan: {
                    number: row.uan_number ||
                        null,
                    employer: row.uan_employer ||
                        null,
                    claimStatus: row.uan_claim_status ||
                        null,
                    kycStatus: row.uan_kyc_status ||
                        null,
                    employmentType: row.uan_employment_type ||
                        null,
                    designation: row.uan_designation ||
                        null,
                    joinedOn: row.uan_joined_on ||
                        null,
                    officeLocation: row.uan_office_location ||
                        null,
                    employeeStatus: row.uan_employee_status ||
                        null,
                    previousEmployer: row.uan_previous_employer ||
                        null,
                    verified: Boolean(row.uan_verified),
                    verifiedOn: row.uan_verified_on ||
                        null
                },
                selfie: row.selfie_path ||
                    null,
                selfie_path: row.selfie_path ||
                    null,
                faceMatch: {
                    percentage: row.face_match_percentage ||
                        null,
                    status: row.face_match_status ||
                        null,
                    confidence: row.face_match_confidence ||
                        null,
                    details: row.face_match_details ||
                        null
                }
            }
        };
    });
    const seenLeadIds = new Set();
    const uniqueLeads = [];
    for (const lead of mapped) {
        const leadKey = String(lead.id || lead.leadId || '').trim();
        if (!leadKey || seenLeadIds.has(leadKey)) {
            continue;
        }
        seenLeadIds.add(leadKey);
        uniqueLeads.push(lead);
    }
    return uniqueLeads;
};
exports.formatCreditManagerLeadRows = formatCreditManagerLeadRows;
/**
 * GET Credit Manager Leads
 *
 * Applications and leads are retrieved based on the sanction pipeline workflow.
 */
let lastGlobalLeadsSyncTimestamp = 0;

const getCreditManagerLeads = async (req, res) => {
    try {
        /**
         * ---------------------------------------------------------
         * 1. Authenticate current Credit Manager
         * ---------------------------------------------------------
         */
        let user = req.user;
        /**
         * Optional cookie fallback.
         *
         * Do not use a hardcoded JWT secret.
         */
        if (!user && req.cookies?.credit_token) {
            try {
                const jwtSecret = process.env.JWT_SECRET;
                if (jwtSecret) {
                    const jwt = require('jsonwebtoken');
                    user = jwt.verify(req.cookies.credit_token, jwtSecret);
                }
            }
            catch (error) {
                console.warn('Unable to verify credit_token:', error);
            }
        }
        /**
         * ---------------------------------------------------------
         * 2. Update Credit Manager activity
         * ---------------------------------------------------------
         */
        const managerId = Number(user?.managerId || user?.id);
        if (managerId > 0) {
            try {
                await db_1.default.query(`UPDATE panel_users SET last_seen_at = NOW(), last_login_at = NOW() WHERE id = ?`, [managerId]);
            } catch {
                try {
                    await db_1.default.query(`UPDATE credit_managers SET last_active_at = CURRENT_TIMESTAMP WHERE id = ?`, [managerId]);
                } catch { }
            }
        }

        // Auto-assign any pending unassigned Sanction leads (throttled every 5s) so active Sanction staff see them immediately
        if (Date.now() - (getCreditManagerLeads._lastSanctionSweepAt || 0) > 5000) {
            getCreditManagerLeads._lastSanctionSweepAt = Date.now();
            try {
                await autoAssignUnassignedSanctionLeads();
            } catch (sanctionAssignErr) {
                console.warn('[getCreditManagerLeads sanction auto-assign note]:', sanctionAssignErr?.message);
            }
        }

        // Auto-assign any pending unassigned credit leads in background (non-blocking)
        setImmediate(async () => {
            try {
                await autoAssignUnassignedCreditLeads();
            } catch (assignErr) {
                console.error('[getCreditManagerLeads auto-assign error]:', assignErr.message);
            }
        });

        // Asynchronous non-blocking background sync (triggered at most once per 5 minutes in background)
        if (Date.now() - lastGlobalLeadsSyncTimestamp > 300000) {
            lastGlobalLeadsSyncTimestamp = Date.now();
            setImmediate(async () => {
                try {
                    // Auto-sync active reloan applications into credit pipeline
                    await db_1.default.query(`
                        UPDATE leads l
                        JOIN reloans rel ON (rel.id = l.current_reloan_id OR rel.lead_id = l.id)
                        SET l.status = CASE 
                                WHEN UPPER(rel.status) = 'AGREEMENT_SIGNED' THEN 'AGREEMENT_ACCEPTED'
                                WHEN UPPER(rel.status) = 'APPROVED' THEN 'SENT_TO_ACCOUNTS'
                                WHEN UPPER(rel.status) = 'SENT_TO_ACCOUNT' THEN 'SENT_TO_ACCOUNTS'
                                ELSE rel.status 
                            END,
                            l.requested_amount = COALESCE(rel.requested_amount, l.requested_amount),
                            l.approved_amount = CASE WHEN rel.approved_amount IS NOT NULL AND rel.approved_amount > 0 AND UPPER(rel.status) NOT IN ('SENT_TO_CREDIT', 'PENDING') THEN rel.approved_amount ELSE NULL END,
                            l.is_reloan = 1,
                            l.reloan_cycle = COALESCE(rel.reloan_cycle, l.reloan_cycle, 'R1'),
                            l.current_reloan_id = rel.id
                        WHERE UPPER(rel.status) IN ('SENT_TO_CREDIT', 'PROCEED_TO_CAM', 'CAM_SAVED', 'CAM_PENDING', 'SANCTION_PENDING', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'AGREEMENT_SIGNED', 'VIDEO_KYC_PENDING', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT')
                          AND (UPPER(COALESCE(l.status, '')) IN ('CLOSED', 'DISBURSED', 'REPAID', 'AGREEMENT_ACCEPTED', 'AGREEMENT_SIGNED', 'SANCTION_ACCEPTED')
                               OR UPPER(COALESCE(l.status, '')) != CASE 
                                    WHEN UPPER(rel.status) = 'AGREEMENT_SIGNED' THEN 'AGREEMENT_ACCEPTED'
                                    WHEN UPPER(rel.status) = 'APPROVED' THEN 'SENT_TO_ACCOUNTS'
                                    WHEN UPPER(rel.status) = 'SENT_TO_ACCOUNT' THEN 'SENT_TO_ACCOUNTS'
                                    ELSE rel.status 
                                  END)
                    `);

                    // Auto-sync recently accepted sanction letters into leads
                    const [recentSl] = await db_1.default.query(`
                        SELECT lead_id FROM sanction_letters 
                        WHERE UPPER(status) = 'ACCEPTED' 
                          AND (updated_at >= NOW() - INTERVAL 1 DAY OR created_at >= NOW() - INTERVAL 1 DAY)
                        LIMIT 100
                    `);
                    if (Array.isArray(recentSl) && recentSl.length > 0) {
                        const targetLeadKeys = Array.from(new Set(recentSl.map(r => String(r.lead_id)).filter(Boolean)));
                        const pureNumericKeys = targetLeadKeys.filter(k => /^\d+$/.test(k)).map(Number).filter(n => n > 0);
                        if (targetLeadKeys.length > 0) {
                            await db_1.default.query(`
                                UPDATE leads
                                SET status = 'SANCTION_ACCEPTED',
                                    credit_status = 'SANCTION_ACCEPTED',
                                    updated_at = NOW()
                                WHERE (lead_number IN (?) ${pureNumericKeys.length ? 'OR id IN (?)' : ''})
                                  AND UPPER(COALESCE(status, '')) IN ('SENT_TO_CREDIT', 'CAM_SAVED', 'SANCTION_SENT')
                                  AND UPPER(COALESCE(current_stage, '')) NOT IN ('ACCOUNTS', 'ACCOUNT', 'DISBURSAL')
                            `, pureNumericKeys.length ? [targetLeadKeys, pureNumericKeys] : [targetLeadKeys]);
                        }
                    }

                    // Auto-sync recently signed loan agreements into leads
                    const [recentLa] = await db_1.default.query(`
                        SELECT lead_id FROM loan_agreements 
                        WHERE UPPER(status) = 'SIGNED' 
                          AND (updated_at >= NOW() - INTERVAL 1 DAY OR created_at >= NOW() - INTERVAL 1 DAY)
                        LIMIT 100
                    `);
                    if (Array.isArray(recentLa) && recentLa.length > 0) {
                        const targetLeadKeys = Array.from(new Set(recentLa.map(r => String(r.lead_id)).filter(Boolean)));
                        const pureNumericKeys = targetLeadKeys.filter(k => /^\d+$/.test(k)).map(Number).filter(n => n > 0);
                        if (targetLeadKeys.length > 0) {
                            await db_1.default.query(`
                                UPDATE leads
                                SET status = 'AGREEMENT_ACCEPTED',
                                    credit_status = 'AGREEMENT_SIGNED',
                                    updated_at = NOW()
                                WHERE (lead_number IN (?) ${pureNumericKeys.length ? 'OR id IN (?)' : ''})
                                  AND UPPER(COALESCE(status, '')) IN ('SENT_TO_CREDIT', 'CAM_SAVED', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT')
                                  AND UPPER(COALESCE(current_stage, '')) NOT IN ('ACCOUNTS', 'ACCOUNT', 'DISBURSAL')
                            `, pureNumericKeys.length ? [targetLeadKeys, pureNumericKeys] : [targetLeadKeys]);
                        }
                    }
                } catch (bgSyncErr) {
                    console.warn('[getCreditManagerLeads bgSync error]:', bgSyncErr.message);
                }
            });
        }
        /**
         * ---------------------------------------------------------
         * 3. Read query parameters
         * ---------------------------------------------------------
         */
        const type = String(req.query.type || '')
            .trim()
            .toLowerCase();
        const perimeterRaw = req.query.perimeter ??
            req.query.parameter;
        let targetPerimeter = null;
        if (perimeterRaw !== undefined &&
            perimeterRaw !== null &&
            perimeterRaw !== '') {
            const parsed = Number(perimeterRaw);
            if (!Number.isNaN(parsed)) {
                targetPerimeter = parsed;
            }
        }
        /**
         * ---------------------------------------------------------
         * 4. Select fields
         * ---------------------------------------------------------
         */
        const selectFields = `
      l.id AS id,
      l.user_id AS user_id,
      COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS leadId,
      COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_number,
      CONCAT('LN-', l.id) AS loan_id,
      CONCAT('APP-', l.id) AS application_number,
      CONCAT('APP-', l.id) AS applicationId,
      COALESCE(l.lead_number, CONCAT('BLP1MP', LPAD(l.user_id, 2, '0'))) AS lead_reference_number,
      COALESCE(u.mobile_number, l.mobile, 'N/A') AS mobile,
      NULL AS telecaller_id,
      COALESCE(l.credit_assigned_to, l.credit_manager_id) AS credit_manager_id,
      COALESCE(l.credit_assigned_to, l.credit_manager_id) AS credit_assigned_to,
      l.sanction_assigned_to AS sanction_assigned_to,
      l.sanction_manager_id AS sanction_manager_id,
      l.branch_id AS branch_id,
      sm_u.name AS sanction_assigned_to_name,
      sm_u.role AS sanction_officer_role,
      COALESCE(sm_b.name, CASE WHEN sm_u.is_universal = 1 THEN NULL ELSE lb.name END) AS sanction_officer_branch,
      COALESCE(
        (SELECT b_tl.name FROM telecaller_panel_logs tl LEFT JOIN panel_users pu_tl ON pu_tl.id = tl.panel_user_id LEFT JOIN branches b_tl ON b_tl.id = pu_tl.branch_id WHERE tl.lead_id = l.id AND b_tl.name IS NOT NULL ORDER BY tl.id DESC LIMIT 1),
        pu_b.name,
        lb.name
      ) AS rm_branch,
      COALESCE(
        cm_b.name,
        (SELECT b_cr.name FROM credit_panel_logs cr LEFT JOIN panel_users pu_cr ON pu_cr.id = cr.panel_user_id LEFT JOIN branches b_cr ON b_cr.id = pu_cr.branch_id WHERE cr.lead_id = l.id AND b_cr.name IS NOT NULL ORDER BY cr.id DESC LIMIT 1),
        lb.name
      ) AS credit_branch,
      lb.name AS lead_branch_name,
      ${hasSanctionWorkedCols ? 'l.sanction_worked_by' : 'NULL'} AS sanction_worked_by,
      ${hasSanctionWorkedCols ? 'l.sanction_worked_by_name' : 'NULL'} AS sanction_worked_by_name,
      ${hasSanctionWorkedCols ? 'l.sanction_worked_at' : 'NULL'} AS sanction_worked_at,
      (
        SELECT COALESCE(pl_u.name, pl.user_name)
        FROM panel_logs pl
        LEFT JOIN panel_users pl_u ON pl_u.id = pl.panel_user_id
        WHERE pl.lead_id = l.id
          AND UPPER(COALESCE(pl.panel_name, '')) LIKE '%SANCTION%'
          AND COALESCE(pl_u.name, pl.user_name) IS NOT NULL
          AND COALESCE(pl_u.name, pl.user_name) != ''
          AND UPPER(COALESCE(pl_u.name, pl.user_name)) NOT IN ('SYSTEM', 'SANCTION HEAD', 'SANCTION OFFICER', 'SANCTION MANAGER')
          AND LOWER(COALESCE(pl_u.email, '')) != 'joti.jaipal@friendlysalary.com'
          AND UPPER(COALESCE(pl_u.role, '')) != 'SANCTION_HEAD'
        ORDER BY pl.id DESC LIMIT 1
      ) AS sanction_log_worker_name,
      COALESCE(
        NULLIF(TRIM(sm_u.name), ''),
        ${hasSanctionWorkedCols ? "NULLIF(TRIM(l.sanction_worked_by_name), '')," : ''}
        (
          SELECT pl.user_name FROM panel_logs pl
          WHERE pl.lead_id = l.id
            AND UPPER(COALESCE(pl.panel_name, '')) LIKE '%SANCTION%'
            AND pl.user_name IS NOT NULL AND pl.user_name != ''
            AND UPPER(pl.user_name) NOT IN ('SYSTEM', 'SANCTION HEAD', 'SANCTION OFFICER', 'SANCTION MANAGER')
          ORDER BY pl.id DESC LIMIT 1
        )
      ) AS sanction_officer_name,
      COALESCE(l.source, 'Website') AS lead_source,

      DATE_FORMAT(
        COALESCE(l.created_at, u.created_at),
        '%d-%m-%Y'
      ) AS receivedOn,

      l.sanction_assigned_at AS sanction_assigned_at,
      COALESCE(
        l.sanction_assigned_at,
        (SELECT MIN(pl_sr.created_at) FROM panel_logs pl_sr
         WHERE pl_sr.lead_id = l.id
           AND (UPPER(COALESCE(pl_sr.new_status, '')) LIKE '%SENT_TO_SANCTION%'
                OR UPPER(COALESCE(pl_sr.action, '')) = 'CREDIT_APPROVE'
                OR UPPER(COALESCE(pl_sr.panel_name, '')) LIKE '%SANCTION%')),
        (SELECT MIN(cpl_sr.created_at) FROM credit_panel_logs cpl_sr
         WHERE cpl_sr.lead_id = l.id
           AND UPPER(COALESCE(cpl_sr.new_status, '')) LIKE '%SANCTION%'),
        (SELECT MIN(lah_sr.created_at) FROM lead_assignment_history lah_sr
         WHERE lah_sr.lead_pk = l.id
           AND UPPER(COALESCE(lah_sr.stage, '')) = 'SANCTION')
      ) AS sanction_received_at,

      COALESCE(l.created_at, u.created_at) AS raw_created_at,
      COALESCE(
        (
          SELECT MIN(pl_s.created_at)
          FROM panel_logs pl_s
          WHERE pl_s.lead_id = l.id
            AND (
              UPPER(COALESCE(pl_s.panel_name, '')) LIKE '%SANCTION%'
              OR UPPER(COALESCE(pl_s.action, '')) LIKE '%SANCTION%'
              OR UPPER(COALESCE(pl_s.remarks, '')) LIKE '%SENT_TO_SANCTION%'
              OR UPPER(COALESCE(pl_s.remarks, '')) LIKE '%SENT TO SANCTION%'
            )
        ),
        (
          SELECT MIN(cpl_s.created_at)
          FROM credit_panel_logs cpl_s
          WHERE cpl_s.lead_id = l.id
            AND (
              UPPER(COALESCE(cpl_s.new_status, '')) LIKE '%SANCTION%'
              OR UPPER(COALESCE(cpl_s.action, '')) LIKE '%SANCTION%'
            )
        ),
        l.created_at,
        u.created_at
      ) AS sanction_appeared_at,

      COALESCE(l.name, u.name, 'Unknown') AS name,
      COALESCE(l.email, u.email, u.official_email, 'N/A') AS email,
      COALESCE(u.current_address, '') AS address,
      COALESCE(u.city, '') AS city,
      COALESCE(u.state, '') AS state,
      COALESCE(u.pincode, '') AS pincode,
      u.residence_type AS address_type,
      u.residence_type AS residence_type,
      u.father_name AS care_of,
      u.gender,
      u.father_name,
      u.mother_name,
      NULL AS religion,
      u.marital_status,
      u.education,
      0 AS rent_amount,

      DATE_FORMAT(
        u.date_of_birth,
        '%d-%m-%Y'
      ) AS dob,

      TIMESTAMPDIFF(YEAR, u.date_of_birth, CURDATE()) AS age,

      u.employment_type,
      u.employer_name AS company_name,
      u.company_type,
      u.industry,
      u.designation AS role,
      COALESCE(l.work_address, u.work_address, u.current_address) AS work_address,
      COALESCE(l.work_pincode, u.pincode) AS work_pincode,
      COALESCE(l.work_city, u.work_city, u.city) AS work_city,
      COALESCE(l.work_state, u.work_state, u.state) AS work_state,
      NULL AS experience_years,
      COALESCE(l.monthly_income, u.monthly_income, 0) AS monthly_income,
      u.official_email,
      u.salary_date,

      u.account_holder_name AS bank_account_holder,
      u.bank_name,
      u.account_number AS bank_account_number,
      u.ifsc_code AS bank_ifsc_code,
      u.branch_name AS bank_branch,
      'SAVINGS' AS bank_account_type,
      1 AS bank_is_salary_account,
      1 AS bank_is_verified,

      u.device_model,
      u.device_type,
      u.browser,
      u.ip_address,
      u.latitude,
      u.longitude,
      u.mobile_prefill_data,

      COALESCE(l.pan_number, u.pan_number) AS pan_number,

      l.id AS application_id,
      l.status AS lead_status,
      l.status AS status,
      l.notes AS lead_notes,
      l.notes AS notes,
      NULL AS hold_until,
      NULL AS hold_notes,
      CASE 
        WHEN l.is_reloan = 1 AND l.requested_amount > 0 THEN l.requested_amount
        ELSE COALESCE(l.approved_amount, l.requested_amount, 0)
      END AS loanAmount,
      CASE 
        WHEN l.is_reloan = 1 AND l.requested_amount > 0 THEN l.requested_amount
        ELSE COALESCE(l.approved_amount, l.requested_amount, 0)
      END AS loan_amount,
      COALESCE(l.tenure_days, 7) AS tenure,
      COALESCE(l.tenure_days, 7) AS tenure_days,
      COALESCE(l.roi, 1.0) AS roi,
      l.disbursed_amount AS disbursed,
      COALESCE(l.loan_purpose, 'Personal Loan') AS purpose,
      l.is_reloan,
      l.reloan_cycle,
      l.previous_loan_id,
      l.reloan_amount,
      l.campaign,
      l.source_reference,

      DATE_FORMAT(
        l.created_at,
        '%d-%m-%Y'
      ) AS appliedOn,

      1 AS parameter,

      u.current_address AS aadhaar_address,
      u.aadhaar_number,
      u.aadhaar_name,
      NULL AS aadhaar_dob,
      u.gender AS aadhaar_gender,
      u.selfie_url AS aadhaar_profile_image,
      u.selfie_url AS aadhaar_photo,
      u.selfie_url AS profile_image,
      u.selfie_url AS selfie_path,
      CASE WHEN u.aadhaar_number IS NOT NULL THEN 1 ELSE 0 END AS aadhaar_verified,

      DATE_FORMAT(
        u.updated_at,
        '%d-%m-%Y'
      ) AS aadhaar_verified_on,

      COALESCE(u.name, l.name) AS pan_name,
      CASE WHEN (l.pan_number IS NOT NULL OR u.pan_number IS NOT NULL) THEN 1 ELSE 0 END AS pan_verified,

      DATE_FORMAT(
        u.updated_at,
        '%d-%m-%Y'
      ) AS pan_verified_on,

      u.uan AS uan_number,
      COALESCE(crd.score, crd.cibil_score, crd.crif_score, crd.experian_score, cam.cibil_score, l.cibil_score) AS cibil_score,
      COALESCE(crd.score, crd.cibil_score, crd.crif_score, crd.experian_score, cam.cibil_score, l.cibil_score) AS ai_cibil_score,
      crd.total_accounts AS total_accounts,
      crd.active_accounts AS active_accounts,
      crd.closed_accounts AS closed_accounts,
      crd.total_enquiries AS total_enquiries,
      crd.crif_score AS crif_score,
      crd.experian_score AS experian_score,
      crd.report_url AS report_url,
      crd.ai_active_loans AS ai_active_loans,
      crd.ai_closed_loans AS ai_closed_loans,
      crd.ai_summary AS ai_summary,
      crd.ai_dpd_analysis AS ai_dpd_analysis,
      crd.ai_score_date AS ai_score_date,
      crd.ai_score_interpretation AS ai_score_interpretation,
      crd.report_data AS cibil_api_response,

      u.reference1_name,
      u.reference1_phone,
      u.reference1_relation,
      u.reference1_dob,
      u.reference1_age,
      u.reference1_gender,
      u.reference1_pan,
      u.reference1_email,
      u.reference1_address,
      u.reference1_api_response,

      u.reference2_name,
      u.reference2_phone,
      u.reference2_relation,
      u.reference2_dob,
      u.reference2_age,
      u.reference2_gender,
      u.reference2_pan,
      u.reference2_email,
      u.reference2_address,
      u.reference2_api_response,

      u.reference3_name,
      u.reference3_phone,
      u.reference3_relation,
      u.reference3_dob,
      u.reference3_age,
      u.reference3_gender,
      u.reference3_pan,
      u.reference3_email,
      u.reference3_address,
      u.reference3_api_response,

      u.reference4_name,
      u.reference4_phone,
      u.reference4_relation,
      u.reference4_dob,
      u.reference4_age,
      u.reference4_gender,
      u.reference4_pan,
      u.reference4_email,
      u.reference4_address,
      u.reference4_api_response,

      u.reference5_name,
      u.reference5_phone,
      u.reference5_relation,
      u.reference5_dob,
      u.reference5_pan,
      u.reference5_address,
      u.reference5_api_response,

      u.reference6_name,

      CONCAT(
        '[',
        IF(u.reference1_name IS NOT NULL OR u.reference1_phone IS NOT NULL, 
           JSON_OBJECT('name', COALESCE(u.reference1_name, ''), 'mobile', COALESCE(u.reference1_phone, ''), 'relationship', COALESCE(u.reference1_relation, 'Reference 1')), 
           ''),
        IF((u.reference1_name IS NOT NULL OR u.reference1_phone IS NOT NULL) AND (u.reference2_name IS NOT NULL OR u.reference2_phone IS NOT NULL), ',', ''),
        IF(u.reference2_name IS NOT NULL OR u.reference2_phone IS NOT NULL, 
           JSON_OBJECT('name', COALESCE(u.reference2_name, ''), 'mobile', COALESCE(u.reference2_phone, ''), 'relationship', COALESCE(u.reference2_relation, 'Reference 2')), 
           ''),
        ']'
      ) AS references_json,

      COALESCE((SELECT user_name FROM telecaller_panel_logs WHERE lead_id = l.id AND user_name IS NOT NULL AND user_name != '' AND user_name != 'System' ORDER BY id DESC LIMIT 1), CASE WHEN pu.role = 'TELECALLER' THEN pu.name ELSE NULL END, NULL) AS telecaller_name,
      NULL AS field_verifier_name,
      NULL AS credit_workflow_status,
      NULL AS credit_workflow_case_status,
      CASE 
        WHEN l.is_reloan = 1 AND UPPER(COALESCE(l.status, '')) IN ('SENT_TO_CREDIT', 'PENDING', 'NEW_LEAD', 'NEW', 'CAM_SAVED', 'PROCEED_TO_CAM', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'AGREEMENT_SIGNED', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_ACTIVE') THEN 0
        WHEN l.is_reloan = 1 AND UPPER(COALESCE(l.status, '')) IN ('APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSED', 'CLOSED') THEN 1
        WHEN l.is_reloan != 1 AND (UPPER(COALESCE(l.status, '')) IN ('APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSED', 'CLOSED') 
             OR UPPER(COALESCE(l.credit_status, '')) IN ('APPROVED', 'DISBURSED', 'CLOSED')) THEN 1 
        ELSE 0 
      END AS credit_decision_locked,
      CASE 
        WHEN l.is_reloan = 1 AND UPPER(COALESCE(l.status, '')) IN ('SENT_TO_CREDIT', 'PENDING', 'NEW_LEAD', 'NEW', 'CAM_SAVED', 'PROCEED_TO_CAM', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'AGREEMENT_SIGNED', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_ACTIVE') THEN 0
        WHEN l.is_reloan = 1 AND UPPER(COALESCE(l.status, '')) IN ('APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSED', 'CLOSED') THEN 1
        WHEN l.is_reloan != 1 AND (UPPER(COALESCE(l.status, '')) IN ('APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSED', 'CLOSED') 
             OR UPPER(COALESCE(l.credit_status, '')) IN ('APPROVED', 'DISBURSED', 'CLOSED')) THEN 1 
        ELSE 0 
      END AS credit_cam_locked,
      COALESCE(cm_u.name, (SELECT user_name FROM credit_panel_logs WHERE lead_id = l.id AND user_name IS NOT NULL AND user_name != '' AND user_name != 'System' ORDER BY id DESC LIMIT 1), 'Faizan Anwar') AS credit_manager_name,
      (SELECT enach_status FROM customer_bank_accounts WHERE (((lead_id = l.id) AND (user_id = l.user_id OR user_id IS NULL OR user_id = 0 OR l.user_id IS NULL OR l.user_id = 0)) OR (user_id = l.user_id AND l.user_id IS NOT NULL AND l.user_id > 0)) AND enach_status IS NOT NULL ORDER BY CASE WHEN UPPER(COALESCE(enach_status, '')) = 'ACTIVE' THEN 1 ELSE 2 END, id DESC LIMIT 1) AS latest_enach_status,
      NULL AS rejected_loan_id,
      l.rejected_by AS rejected_by,
      rej_u.name AS rejected_by_user_name,
      l.rejected_at AS rejected_at,
      l.current_stage AS current_stage,
      l.credit_status AS credit_status,
      rej_u.role AS rejected_by_role,
      COALESCE(
        NULLIF(TRIM((SELECT cpl_r.user_name FROM credit_panel_logs cpl_r WHERE cpl_r.lead_id = l.id AND (UPPER(COALESCE(cpl_r.action, '')) LIKE '%REJECT%' OR UPPER(COALESCE(cpl_r.new_status, '')) LIKE '%REJECT%') AND cpl_r.user_name IS NOT NULL AND cpl_r.user_name != '' ORDER BY cpl_r.id DESC LIMIT 1)), ''),
        NULLIF(TRIM((SELECT pl_r.user_name FROM panel_logs pl_r WHERE pl_r.lead_id = l.id AND (UPPER(COALESCE(pl_r.action, '')) LIKE '%REJECT%' OR UPPER(COALESCE(pl_r.remarks, '')) LIKE '%REJECT%') AND pl_r.user_name IS NOT NULL AND pl_r.user_name != '' ORDER BY pl_r.id DESC LIMIT 1)), ''),
        NULLIF(TRIM((SELECT tpl_r.user_name FROM telecaller_panel_logs tpl_r WHERE tpl_r.lead_id = l.id AND (UPPER(COALESCE(tpl_r.action, '')) LIKE '%REJECT%' OR UPPER(COALESCE(tpl_r.new_status, '')) LIKE '%REJECT%') AND tpl_r.user_name IS NOT NULL AND tpl_r.user_name != '' ORDER BY tpl_r.id DESC LIMIT 1)), '')
      ) AS rejected_log_user,
      COALESCE(
        NULLIF(TRIM((SELECT cpl_r.remarks FROM credit_panel_logs cpl_r WHERE cpl_r.lead_id = l.id AND (UPPER(COALESCE(cpl_r.action, '')) LIKE '%REJECT%' OR UPPER(COALESCE(cpl_r.new_status, '')) LIKE '%REJECT%') AND cpl_r.remarks IS NOT NULL AND cpl_r.remarks != '' ORDER BY cpl_r.id DESC LIMIT 1)), ''),
        NULLIF(TRIM((SELECT pl_r.remarks FROM panel_logs pl_r WHERE pl_r.lead_id = l.id AND (UPPER(COALESCE(pl_r.action, '')) LIKE '%REJECT%' OR UPPER(COALESCE(pl_r.remarks, '')) LIKE '%REJECT%') AND pl_r.remarks IS NOT NULL AND pl_r.remarks != '' ORDER BY pl_r.id DESC LIMIT 1)), ''),
        NULLIF(TRIM((SELECT tpl_r.remarks FROM telecaller_panel_logs tpl_r WHERE tpl_r.lead_id = l.id AND (UPPER(COALESCE(tpl_r.action, '')) LIKE '%REJECT%' OR UPPER(COALESCE(tpl_r.new_status, '')) LIKE '%REJECT%') AND tpl_r.remarks IS NOT NULL AND tpl_r.remarks != '' ORDER BY tpl_r.id DESC LIMIT 1)), '')
      ) AS rejected_log_remarks,
      COALESCE(
        (SELECT cpl_r.created_at FROM credit_panel_logs cpl_r WHERE cpl_r.lead_id = l.id AND (UPPER(COALESCE(cpl_r.action, '')) LIKE '%REJECT%' OR UPPER(COALESCE(cpl_r.new_status, '')) LIKE '%REJECT%') ORDER BY cpl_r.id DESC LIMIT 1),
        (SELECT pl_r.created_at FROM panel_logs pl_r WHERE pl_r.lead_id = l.id AND (UPPER(COALESCE(pl_r.action, '')) LIKE '%REJECT%' OR UPPER(COALESCE(pl_r.remarks, '')) LIKE '%REJECT%') ORDER BY pl_r.id DESC LIMIT 1),
        (SELECT tpl_r.created_at FROM telecaller_panel_logs tpl_r WHERE tpl_r.lead_id = l.id AND (UPPER(COALESCE(tpl_r.action, '')) LIKE '%REJECT%' OR UPPER(COALESCE(tpl_r.new_status, '')) LIKE '%REJECT%') ORDER BY tpl_r.id DESC LIMIT 1)
      ) AS rejected_log_at,
      CASE
        WHEN (
          UPPER(COALESCE(l.status, '')) LIKE '%REJECT%' 
          OR UPPER(COALESCE(l.status, '')) LIKE '%DECLINE%'
        ) AND (
          (
            EXISTS(SELECT 1 FROM telecaller_panel_logs tc WHERE tc.lead_id = l.id AND ((tc.action = 'STATUS_UPDATE' AND tc.new_status = 'REJECTED') OR tc.action LIKE '%REJECT%' OR tc.new_status LIKE '%REJECT%') LIMIT 1)
            OR UPPER(COALESCE(l.current_stage, '')) = 'TELECALLER' 
            OR rej_u.role = 'TELECALLER'
            OR UPPER(COALESCE(l.rejection_reason, '')) LIKE '%TELECALLER%'
            OR UPPER(COALESCE(l.status, '')) LIKE '%TELECALLER%'
          )
          AND NOT EXISTS (SELECT 1 FROM credit_panel_logs cr WHERE cr.lead_id = l.id AND (cr.action LIKE '%REJECT%' OR cr.new_status = 'REJECTED' OR cr.new_status LIKE '%REJECT%') LIMIT 1)
          AND UPPER(COALESCE(l.rejected_by, '')) NOT LIKE '%SANCTION%'
          AND UPPER(COALESCE(l.current_stage, '')) != 'SANCTION'
          AND UPPER(COALESCE(l.credit_status, '')) != 'REJECTED'
          AND REPLACE(REPLACE(UPPER(TRIM(COALESCE(l.status, ''))), ' ', '_'), '-', '_') NOT IN ('SANCTION_REJECTED', 'REJECTED_BY_SANCTION')
        ) THEN 1
        ELSE 0
      END AS is_telecaller_rejected,
      CASE
        WHEN EXISTS(SELECT 1 FROM credit_panel_logs cr WHERE cr.lead_id = l.id AND (cr.action LIKE '%REJECT%' OR cr.new_status = 'REJECTED' OR cr.new_status LIKE '%REJECT%') LIMIT 1)
          OR UPPER(COALESCE(l.credit_status, '')) = 'REJECTED' 
          OR UPPER(COALESCE(l.status, '')) LIKE 'REJECTED_BY_CREDIT%'
          OR UPPER(COALESCE(l.status, '')) LIKE 'REJECTED_BY_SANCTION%'
          OR UPPER(COALESCE(l.status, '')) LIKE 'SANCTION_REJECTED%'
          OR UPPER(COALESCE(l.rejected_by, '')) LIKE '%SANCTION%'
          OR UPPER(COALESCE(l.current_stage, '')) = 'SANCTION'
          OR (
            (UPPER(COALESCE(l.status, '')) = 'REJECTED' OR UPPER(COALESCE(l.status, '')) LIKE 'REJECTED%')
            AND UPPER(COALESCE(l.current_stage, '')) IN ('CREDIT', 'SANCTION')
          )
        THEN 1
        ELSE 0
      END AS is_credit_rejected,
      l.rejection_reason AS rejection_remarks,
      l.rejection_reason AS rejection_reasons
    `;
        /**
         * ---------------------------------------------------------
         * 5. Normalize status strings for comparison
         * ---------------------------------------------------------
         */
        const normalizedLeadStatus = `
      REPLACE(
        REPLACE(
          UPPER(
            TRIM(
              COALESCE(
                l.status,
                ''
              )
            )
          ),
          ' ',
          '_'
        ),
        '-',
        '_'
      )
    `;
        const creditManagerRejectCondition = `
      (
        (
          ${normalizedLeadStatus} LIKE 'REJECTED_BY_CREDIT%'
          OR ${normalizedLeadStatus} LIKE 'REJECTED BY CREDIT%'
          OR ${normalizedLeadStatus} LIKE 'REJECTED_BY_SANCTION%'
          OR ${normalizedLeadStatus} LIKE 'SANCTION_REJECTED%'
          OR ${normalizedLeadStatus} = 'REJECTED'
          OR ${normalizedLeadStatus} LIKE 'REJECTED%'
          OR UPPER(COALESCE(l.credit_status, '')) = 'REJECTED'
        )
        AND (
          UPPER(COALESCE(l.current_stage, '')) != 'TELECALLER'
          OR UPPER(COALESCE(l.current_stage, '')) = 'SANCTION'
          OR ${normalizedLeadStatus} IN ('REJECTED', 'SANCTION_REJECTED', 'REJECTED_BY_SANCTION')
        )
        AND ${normalizedLeadStatus} NOT LIKE '%TELECALLER%'
        AND ${normalizedLeadStatus} NOT IN ('FORWARDED_REJECT', 'LOAN_REJECT', 'CLOSED')
        AND (
          l.rejected_by IS NULL 
          OR (
            UPPER(l.rejected_by) NOT LIKE '%TELECALLER%'
            AND l.rejected_by NOT IN (SELECT name FROM panel_users WHERE role = 'TELECALLER' AND name IS NOT NULL AND name != '')
          )
          OR UPPER(COALESCE(l.current_stage, '')) = 'SANCTION'
          OR UPPER(COALESCE(l.rejected_by, '')) LIKE '%SANCTION%'
        )
        AND (
          NOT EXISTS (
            SELECT 1 FROM telecaller_panel_logs tc 
            WHERE tc.lead_id = l.id 
              AND ((tc.action = 'STATUS_UPDATE' AND tc.new_status = 'REJECTED') OR tc.action LIKE '%REJECT%' OR tc.new_status LIKE '%REJECT%')
          )
          OR UPPER(COALESCE(l.current_stage, '')) = 'SANCTION'
          OR UPPER(COALESCE(l.rejected_by, '')) LIKE '%SANCTION%'
          OR ${normalizedLeadStatus} IN ('REJECTED', 'SANCTION_REJECTED', 'REJECTED_BY_SANCTION')
          OR EXISTS (
            SELECT 1 FROM credit_panel_logs cr 
            WHERE cr.lead_id = l.id 
              AND (cr.new_status = 'REJECTED' OR cr.action LIKE '%REJECT%')
          )
        )
        AND (
          UPPER(COALESCE(l.credit_status, '')) = 'REJECTED'
          OR ${normalizedLeadStatus} LIKE 'REJECTED_BY_CREDIT%'
          OR ${normalizedLeadStatus} LIKE 'REJECTED BY CREDIT%'
          OR ${normalizedLeadStatus} LIKE 'REJECTED_BY_SANCTION%'
          OR ${normalizedLeadStatus} LIKE 'SANCTION_REJECTED%'
          OR UPPER(COALESCE(l.rejected_by, '')) LIKE '%CREDIT%'
          OR UPPER(COALESCE(l.rejected_by, '')) LIKE '%SANCTION%'
          OR UPPER(COALESCE(l.current_stage, '')) = 'SANCTION'
          OR EXISTS (
            SELECT 1 FROM credit_panel_logs cr 
            WHERE cr.lead_id = l.id 
              AND (cr.new_status = 'REJECTED' OR cr.action LIKE '%REJECT%')
          )
          OR (
            (rej_u.role IN ('CREDIT', 'SANCTION', 'ADMIN') OR rej_u.role IS NULL)
            AND UPPER(COALESCE(l.current_stage, '')) IN ('CREDIT', 'SANCTION')
          )
        )
      )
    `;

        const pendingPipelineStatuses = [
          'SENT_TO_SANCTION',
          'SENT TO SANCTION',
          'PROCEED_TO_CAM',
          'CAM_SAVED',
          'CAM_PENDING',
          'CAM_COMPLETED',
          'SANCTION_PENDING',
          'SANCTION_SENT',
          'SANCTION_ACCEPTED',
          'AGREEMENT_PENDING',
          'AGREEMENT_SENT',
          'AGREEMENT_ACCEPTED',
          'AGREEMENT_SIGNED',
          'VIDEO_KYC_PENDING',
          'VIDEO_KYC_SENT',
          'VIDEO_KYC_ACCEPTED',
          'VIDEO_KYC_APPROVED',
          'ENACH_PENDING',
          'ENACH_INITIATED',
          'ENACH_ACTIVE'
        ];
        const pendingStatusSql = pendingPipelineStatuses.map(s => `'${s}'`).join(',');

        let statusWhere = `
      (
        ${normalizedLeadStatus} IN (
          'SENT_TO_SANCTION',
          'SENT TO SANCTION',
          'PROCEED_TO_CAM',
          'CAM_SAVED',
          'CAM_PENDING',
          'CAM_COMPLETED',
          'SANCTION_PENDING',
          'SANCTION_SENT',
          'SANCTION_ACCEPTED',
          'AGREEMENT_PENDING',
          'AGREEMENT_SENT',
          'AGREEMENT_ACCEPTED',
          'AGREEMENT_SIGNED',
          'VIDEO_KYC_PENDING',
          'VIDEO_KYC_SENT',
          'VIDEO_KYC_ACCEPTED',
          'VIDEO_KYC_APPROVED',
          'ENACH_PENDING',
          'ENACH_INITIATED',
          'ENACH_ACTIVE',
          'APPROVED',
          'SENT_TO_ACCOUNTS',
          'SENT_TO_ACCOUNT',
          'SENT TO ACCOUNTS',
          'SENT TO ACCOUNT',
          'DISBURSED',
          'CREDIT_HOLD',
          'SANCTION_HOLD',
          'HOLD',
          'ON_HOLD',
          'REJECTED_BY_SANCTION',
          'SANCTION_REJECTED',
          'REJECTED'
        )
        
        OR (${normalizedLeadStatus} LIKE '%SENT_TO_SANCTION%')
        OR (l.sanction_assigned_to IS NOT NULL AND l.sanction_assigned_to != '' AND l.sanction_assigned_to != '0')
        OR (l.sanction_manager_id IS NOT NULL AND l.sanction_manager_id != '' AND l.sanction_manager_id != '0')
        OR (UPPER(COALESCE(l.current_stage, '')) = 'SANCTION')
        OR (l.is_reloan = 1)
        OR ${creditManagerRejectCondition}
      )
      AND (
        UPPER(COALESCE(l.current_stage, '')) != 'TELECALLER'
        OR ${normalizedLeadStatus} IN (${pendingStatusSql})
        OR (l.sanction_assigned_to IS NOT NULL AND l.sanction_assigned_to != '' AND l.sanction_assigned_to != '0')
        OR (UPPER(COALESCE(l.current_stage, '')) = 'SANCTION')
        OR (l.is_reloan = 1)
      )
      AND ${normalizedLeadStatus} NOT IN ('NEW', 'NEW_LEAD', 'DRAFT', 'TELECALLER_DRAFT', 'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'PENDING', 'FORWARDED_REJECT', 'LOAN_REJECT')
      AND ${normalizedLeadStatus} NOT LIKE '%TELECALLER%'
    `;

        if (type === 'dashboard') {
            statusWhere = `
        (
          (${normalizedLeadStatus} IN (${pendingStatusSql}))
          OR (l.sanction_assigned_to IS NOT NULL AND l.sanction_assigned_to != '' AND l.sanction_assigned_to != '0')
          OR (l.sanction_manager_id IS NOT NULL AND l.sanction_manager_id != '' AND l.sanction_manager_id != '0')
          OR (UPPER(COALESCE(l.current_stage, '')) = 'SANCTION')
          OR (l.is_reloan = 1)
        )
        AND ${normalizedLeadStatus} NOT LIKE 'REJECTED%'
        AND ${normalizedLeadStatus} NOT IN (
          'REJECTED',
          'LOAN_REJECT',
          'FORWARDED_REJECT',
          'APPROVED',
          'SENT_TO_ACCOUNTS',
          'SENT_TO_ACCOUNT',
          'SENT TO ACCOUNTS',
          'SENT TO ACCOUNT',
          'DISBURSED',
          'CLOSED'
        )
        AND (
          UPPER(COALESCE(l.current_stage, '')) NOT IN ('ACCOUNTS', 'ACCOUNT', 'DISBURSAL', 'TELECALLER', 'CREDIT') 
          OR ${normalizedLeadStatus} IN (${pendingStatusSql})
          OR l.is_reloan = 1
          OR l.sanction_assigned_to IS NOT NULL
          OR UPPER(COALESCE(l.current_stage, '')) = 'SANCTION'
        )
        AND ${normalizedLeadStatus} NOT IN ('NEW', 'NEW_LEAD', 'DRAFT', 'TELECALLER_DRAFT', 'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'PENDING', 'FORWARDED_REJECT', 'LOAN_REJECT')
        AND ${normalizedLeadStatus} NOT LIKE '%TELECALLER%'
      `;
        }
        else if (type === 'leads' || type === 'pending') {
            statusWhere = `
        (
          (${normalizedLeadStatus} IN (${pendingStatusSql}))
          OR (l.sanction_assigned_to IS NOT NULL AND l.sanction_assigned_to != '' AND l.sanction_assigned_to != '0' AND ${normalizedLeadStatus} NOT IN ('APPROVED', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'CLOSED', 'REJECTED'))
          OR (UPPER(COALESCE(l.current_stage, '')) = 'SANCTION' AND ${normalizedLeadStatus} NOT IN ('APPROVED', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'CLOSED', 'REJECTED'))
        )
        AND ${normalizedLeadStatus} NOT IN ('APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'SENT TO ACCOUNTS', 'SENT TO ACCOUNT', 'DISBURSED', 'CREDIT_HOLD', 'SANCTION_HOLD', 'HOLD', 'REJECTED', 'LOAN_REJECT', 'FORWARDED_REJECT', 'CLOSED')
        AND ${normalizedLeadStatus} NOT LIKE 'REJECTED%'
        AND (UPPER(COALESCE(l.current_stage, '')) NOT IN ('ACCOUNTS', 'ACCOUNT', 'DISBURSAL', 'TELECALLER', 'CREDIT') OR ${normalizedLeadStatus} IN (${pendingStatusSql}) OR l.sanction_assigned_to IS NOT NULL)
        AND ${normalizedLeadStatus} NOT IN ('NEW', 'NEW_LEAD', 'DRAFT', 'TELECALLER_DRAFT', 'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'PENDING', 'FORWARDED_REJECT', 'LOAN_REJECT')
        AND ${normalizedLeadStatus} NOT LIKE '%TELECALLER%'
      `;
        }
        else if (type === 'applications') {
            statusWhere = `
        (
          (${normalizedLeadStatus} IN (${pendingStatusSql}))
          OR (l.sanction_assigned_to IS NOT NULL AND l.sanction_assigned_to != '' AND l.sanction_assigned_to != '0')
          OR (l.sanction_manager_id IS NOT NULL AND l.sanction_manager_id != '' AND l.sanction_manager_id != '0')
          OR (UPPER(COALESCE(l.current_stage, '')) = 'SANCTION')
          OR (l.is_reloan = 1)
        )
        AND ${normalizedLeadStatus} NOT IN ('APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'SENT TO ACCOUNTS', 'SENT TO ACCOUNT', 'DISBURSED', 'CREDIT_HOLD', 'REJECTED', 'LOAN_REJECT', 'FORWARDED_REJECT', 'CLOSED')
        AND ${normalizedLeadStatus} NOT LIKE 'REJECTED%'
        AND (
          UPPER(COALESCE(l.current_stage, '')) NOT IN ('ACCOUNTS', 'ACCOUNT', 'DISBURSAL', 'TELECALLER', 'CREDIT') 
          OR ${normalizedLeadStatus} IN (${pendingStatusSql})
          OR l.is_reloan = 1
          OR l.sanction_assigned_to IS NOT NULL
          OR UPPER(COALESCE(l.current_stage, '')) = 'SANCTION'
        )
        AND ${normalizedLeadStatus} NOT IN ('NEW', 'NEW_LEAD', 'DRAFT', 'TELECALLER_DRAFT', 'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'PENDING', 'FORWARDED_REJECT', 'LOAN_REJECT')
        AND ${normalizedLeadStatus} NOT LIKE '%TELECALLER%'
      `;
        }
        else if (type === 'approved') {
            statusWhere = `
        (${normalizedLeadStatus} IN ('SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'SENT TO ACCOUNTS', 'SENT TO ACCOUNT', 'APPROVED', 'DISBURSED', 'ACTIVE')
         OR UPPER(COALESCE(l.current_stage, '')) IN ('ACCOUNTS', 'ACCOUNT', 'DISBURSAL', 'DISBURSED'))
        AND ${normalizedLeadStatus} NOT IN ('CLOSED')
        AND ${normalizedLeadStatus} NOT LIKE 'REJECTED%'
      `;
        }
        else if (type === 'rejected') {
            statusWhere = `
        (
          ${normalizedLeadStatus} LIKE '%REJECT%'
          OR ${normalizedLeadStatus} LIKE '%DECLINE%'
          OR UPPER(COALESCE(l.credit_status, '')) = 'REJECTED'
          OR UPPER(COALESCE(l.current_stage, '')) = 'REJECTED'
        )
      `;
        }
        else if (type === 'disbursed') {
            statusWhere = `
        (${normalizedLeadStatus} IN ('DISBURSED', 'CLOSED', 'ACTIVE') OR UPPER(COALESCE(l.current_stage, '')) IN ('DISBURSED', 'CLOSED'))
      `;
        }
        else if (type === 'active_loans' || type === 'active' || type === 'active-loans') {
            statusWhere = `
        (${normalizedLeadStatus} IN ('DISBURSED', 'ACTIVE', 'ACTIVE_LOAN', 'DISBURSED_TO_BANK', 'IN_REPAYMENT')
         OR UPPER(COALESCE(l.current_stage, '')) IN ('DISBURSED', 'ACTIVE', 'COLLECTION'))
        AND ${normalizedLeadStatus} NOT IN ('CLOSED', 'LOAN_CLOSED', 'SETTLED', 'CLOSED_LOAN', 'REPAID')
      `;
        }
        else if (type === 'closed_loans' || type === 'closed' || type === 'closed-loans') {
            statusWhere = `
        (${normalizedLeadStatus} IN ('CLOSED', 'LOAN_CLOSED', 'SETTLED', 'CLOSED_LOAN', 'REPAID')
         OR UPPER(COALESCE(l.current_stage, '')) IN ('CLOSED', 'SETTLED'))
      `;
        }
        else if (type === 'hold') {
            statusWhere = `
        (
          ${normalizedLeadStatus} IN ('CREDIT_HOLD', 'SANCTION_HOLD', 'HOLD', 'ON_HOLD')
          OR ${normalizedLeadStatus} LIKE '%HOLD%'
        )
        AND ${normalizedLeadStatus} NOT LIKE '%TELECALLER%'
      `;
        }
        else if (type === 'all' || type === 'all_leads') {
            statusWhere = `
        (
          (
            (
              ${normalizedLeadStatus} IN (
                'SENT_TO_SANCTION', 'SENT TO SANCTION',
                'PROCEED_TO_CAM', 'CAM_SAVED', 'CAM_PENDING', 'CAM_COMPLETED',
                'SANCTION_PENDING', 'SANCTION_SENT', 'SANCTION_ACCEPTED',
                'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'AGREEMENT_SIGNED',
                'VIDEO_KYC_PENDING', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED',
                'ENACH_PENDING', 'ENACH_INITIATED', 'ENACH_ACTIVE',
                'APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'SENT TO ACCOUNTS', 'SENT TO ACCOUNT',
                'DISBURSED', 'CREDIT_HOLD', 'SANCTION_HOLD', 'HOLD', 'ON_HOLD', 'REJECTED_BY_SANCTION', 'SANCTION_REJECTED', 'REJECTED'
              )
              OR (${normalizedLeadStatus} LIKE '%SENT_TO_SANCTION%')
              OR (l.sanction_assigned_to IS NOT NULL AND l.sanction_assigned_to != '' AND l.sanction_assigned_to != '0')
              OR (l.sanction_manager_id IS NOT NULL AND l.sanction_manager_id != '' AND l.sanction_manager_id != '0')
              OR (UPPER(COALESCE(l.current_stage, '')) = 'SANCTION')
              OR (l.is_reloan = 1)
              OR ${creditManagerRejectCondition}
            )
            AND (
              UPPER(COALESCE(l.current_stage, '')) != 'TELECALLER'
              OR ${normalizedLeadStatus} IN (${pendingStatusSql})
              OR (l.sanction_assigned_to IS NOT NULL AND l.sanction_assigned_to != '' AND l.sanction_assigned_to != '0')
              OR (UPPER(COALESCE(l.current_stage, '')) = 'SANCTION')
              OR (l.is_reloan = 1)
              OR ${normalizedLeadStatus} IN ('CREDIT_HOLD', 'SANCTION_HOLD', 'HOLD', 'ON_HOLD', 'REJECTED_BY_SANCTION', 'SANCTION_REJECTED', 'REJECTED')
              OR ${normalizedLeadStatus} LIKE '%HOLD%'
              OR ${normalizedLeadStatus} LIKE '%REJECT%'
            )
            AND ${normalizedLeadStatus} NOT IN ('NEW', 'NEW_LEAD', 'DRAFT', 'TELECALLER_DRAFT', 'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'PENDING')
            AND ${normalizedLeadStatus} NOT LIKE '%TELECALLER%'
          )
          OR ${normalizedLeadStatus} LIKE '%REJECT%'
          OR ${normalizedLeadStatus} LIKE '%DECLINE%'
          OR UPPER(COALESCE(l.credit_status, '')) = 'REJECTED'
          OR UPPER(COALESCE(l.current_stage, '')) = 'REJECTED'
        )
      `;
        }
        /**
         * ---------------------------------------------------------
         * 7. Multi-user Underwriter Scoping & Perimeter filter
         * ---------------------------------------------------------
         */
        let extraWhere = '';
        const queryParams = [];
        if (targetPerimeter !== null) {
            extraWhere = `
        AND 1 = ?
      `;
            queryParams.push(targetPerimeter);
        }

        const loggedInUser = req.user || null;
        if (!loggedInUser) {
            return res.status(401).json({
                status: 'error',
                message: 'Unauthorized: Staff authentication required.'
            });
        }
        const loggedInRole = String(loggedInUser?.role || '').toUpperCase();
        const isHeadOrAdmin = (0, sanctionRoleHelper_1.isSanctionHeadUser)(loggedInUser) || loggedInRole === 'ADMIN' || loggedInRole === 'SUPERADMIN';
        const loggedInUserId = Number(loggedInUser?.managerId || loggedInUser?.id || 0);

        let officerWhere = '';
        const officerParams = [];
        if (type === 'rejected') {
            // Rejection section must show ALL rejected leads across all panels for every Sanction staff member
            officerWhere = '';
        } else if (!isHeadOrAdmin && loggedInRole.includes('SANCTION')) {
            if (!loggedInUserId) {
                return res.status(200).json({ status: 'success', data: [], leads: [], count: 0 });
            }
            officerWhere = `
                AND (
                    l.sanction_assigned_to = ?
                    OR l.sanction_assigned_to = CAST(? AS CHAR)
                    OR l.sanction_manager_id = ?
                    OR (
                        (
                            UPPER(COALESCE(l.status, '')) IN ('APPROVED', 'SANCTION_FINAL_APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'SENT TO ACCOUNTS', 'SENT TO ACCOUNT', 'DISBURSED', 'ACTIVE', 'ACTIVE_LOAN', 'COLLECTION', 'IN_REPAYMENT')
                            OR UPPER(COALESCE(l.current_stage, '')) IN ('ACCOUNTS', 'ACCOUNT', 'DISBURSAL', 'DISBURSED')
                        )
                        AND (
                            ${hasSanctionWorkedCols ? 'l.sanction_worked_by = ? OR ' : ''}
                            EXISTS (
                                SELECT 1 FROM credit_panel_logs cpl_ap
                                WHERE cpl_ap.lead_id = l.id
                                  AND cpl_ap.panel_user_id = ?
                                  AND UPPER(COALESCE(cpl_ap.action, '')) IN ('STATUS_UPDATED', 'CAM_SAVED', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'DOC_APPROVE', 'DOC_VERIFIED', 'FIELD_EDITED', 'LOAN_APPROVED', 'SENT_TO_ACCOUNTS')
                            )
                            OR EXISTS (
                                SELECT 1 FROM panel_logs pl_ap
                                WHERE pl_ap.lead_id = l.id
                                  AND UPPER(COALESCE(pl_ap.panel_name, '')) LIKE '%SANCTION%'
                                  AND pl_ap.panel_user_id = ?
                                  AND UPPER(COALESCE(pl_ap.action, '')) NOT IN ('TAB_VIEW', 'DOC_VIEW', 'BREAK_START', 'BREAK_END', 'LOGIN', 'LOGOUT', 'SESSION_START', 'SESSION_END', 'HEARTBEAT')
                            )
                        )
                    )
                )
            `;
            officerParams.push(loggedInUserId, loggedInUserId, loggedInUserId);
            if (hasSanctionWorkedCols) officerParams.push(loggedInUserId);
            officerParams.push(loggedInUserId, loggedInUserId);
        } else if (req.query.officerId || req.query.underwriterId) {
            const filterOfficerId = Number(req.query.officerId || req.query.underwriterId);
            if (filterOfficerId > 0) {
                officerWhere = `
                    AND (
                        l.sanction_assigned_to = ?
                        OR l.sanction_assigned_to = CAST(? AS CHAR)
                        OR l.sanction_manager_id = ?
                        ${hasSanctionWorkedCols ? 'OR l.sanction_worked_by = ?' : ''}
                        OR l.credit_assigned_to = ?
                    )
                `;
                officerParams.push(filterOfficerId, filterOfficerId, filterOfficerId);
                if (hasSanctionWorkedCols) officerParams.push(filterOfficerId);
                officerParams.push(filterOfficerId);
            }
        }
        queryParams.push(...officerParams);
        /**
         * ---------------------------------------------------------
         * 8. Main query: Leads table as Source of Truth
         * ---------------------------------------------------------
         */
        const queryStr = `
      SELECT
        ${selectFields}
      FROM leads l
      LEFT JOIN users u
        ON u.id = l.user_id
      LEFT JOIN branches lb
        ON lb.id = l.branch_id
      LEFT JOIN panel_users pu
        ON pu.id = l.assigned_to
      LEFT JOIN branches pu_b
        ON pu_b.id = pu.branch_id
      LEFT JOIN panel_users cm_u
        ON cm_u.id = COALESCE(l.credit_assigned_to, l.credit_manager_id)
      LEFT JOIN branches cm_b
        ON cm_b.id = cm_u.branch_id
      LEFT JOIN panel_users sm_u
        ON sm_u.id = COALESCE(l.sanction_assigned_to, l.sanction_manager_id)
      LEFT JOIN branches sm_b
        ON sm_b.id = sm_u.branch_id
      LEFT JOIN panel_users rej_u
        ON (rej_u.name = l.rejected_by OR rej_u.name = REPLACE(l.rejected_by, 'REJECTED BY ', '') OR rej_u.id = l.rejected_by)
      LEFT JOIN credit_report_details crd ON (crd.id = (
        SELECT id FROM credit_report_details 
        WHERE (user_id = l.user_id AND l.user_id IS NOT NULL AND l.user_id > 0)
           OR (lead_id = l.id AND (user_id IS NULL OR user_id = 0 OR l.user_id IS NULL OR l.user_id = 0 OR user_id = l.user_id))
        ORDER BY
          CASE WHEN lead_id = l.id AND (user_id = l.user_id OR user_id IS NULL OR user_id = 0) THEN 0 ELSE 1 END,
          id DESC
        LIMIT 1
      ))
      LEFT JOIN cam_details cam ON (cam.id = (
        SELECT id FROM cam_details 
        WHERE lead_id = l.lead_number
           OR ((lead_id = l.id OR application_id = l.id) AND (user_id = l.user_id OR user_id IS NULL OR user_id = 0 OR l.user_id IS NULL OR l.user_id = 0))
           OR (user_id = l.user_id AND l.user_id IS NOT NULL AND l.user_id > 0 AND (application_id IS NULL OR application_id = 0 OR application_id = l.id))
        ORDER BY CASE WHEN lead_id = l.lead_number OR application_id = l.id THEN 0 ELSE 1 END, id DESC LIMIT 1
      ))
      WHERE
        ${statusWhere}
        ${extraWhere}
        ${officerWhere}
      ORDER BY
        l.id DESC
    `;
        /**
         * ---------------------------------------------------------
         * 9. Execute query
         * ---------------------------------------------------------
         */
        let rows = [];
        const shouldQueryLoansTable = ['disbursed', 'active_loans', 'active', 'active-loans', 'all', 'all_leads', 'approved', 'closed_loans', 'closed', 'closed-loans'].includes(type);
        if (shouldQueryLoansTable) {
            const disbursedLoansQuery = `
              SELECT
                COALESCE(l.id, ln.lead_id) AS id,
                ln.user_id AS user_id,
                COALESCE(l.lead_number, CONCAT('FL-LEAD-', ln.lead_id)) AS leadId,
                COALESCE(l.lead_number, CONCAT('FL-LEAD-', ln.lead_id)) AS lead_number,
                COALESCE(ln.loan_account_number, CONCAT('LN-', ln.id)) AS loan_id,
                CONCAT('APP-', COALESCE(l.id, ln.lead_id)) AS application_number,
                CONCAT('APP-', COALESCE(l.id, ln.lead_id)) AS applicationId,
                COALESCE(l.lead_number, CONCAT('BLP1MP', LPAD(ln.user_id, 2, '0'))) AS lead_reference_number,
                COALESCE(u.mobile_number, l.mobile, 'N/A') AS mobile,
                NULL AS telecaller_id,
                l.assigned_to AS credit_manager_id,
                l.sanction_assigned_to AS sanction_assigned_to,
                l.sanction_manager_id AS sanction_manager_id,
                l.branch_id AS branch_id,
                sm_u.name AS sanction_assigned_to_name,
                sm_u.role AS sanction_officer_role,
                COALESCE(sm_b.name, CASE WHEN sm_u.is_universal = 1 THEN NULL ELSE lb.name END) AS sanction_officer_branch,
                COALESCE(pu_b.name, lb.name) AS rm_branch,
                COALESCE(cm_b.name, lb.name) AS credit_branch,
                lb.name AS lead_branch_name,
                ${hasSanctionWorkedCols ? 'l.sanction_worked_by' : 'NULL'} AS sanction_worked_by,
                ${hasSanctionWorkedCols ? 'l.sanction_worked_by_name' : 'NULL'} AS sanction_worked_by_name,
                ${hasSanctionWorkedCols ? 'l.sanction_worked_at' : 'NULL'} AS sanction_worked_at,
                NULL AS sanction_log_worker_name,
                COALESCE(NULLIF(TRIM(sm_u.name), ''), ${hasSanctionWorkedCols ? "NULLIF(TRIM(l.sanction_worked_by_name), '')" : 'NULL'}) AS sanction_officer_name,
                COALESCE(l.source, 'Website') AS lead_source,
                DATE_FORMAT(COALESCE(ln.disbursement_date, ln.created_at, l.created_at), '%d-%m-%Y') AS receivedOn,
                COALESCE(ln.created_at, l.created_at) AS raw_created_at,
                COALESCE(u.name, l.name, 'Unknown') AS name,
                COALESCE(u.email, l.email, 'N/A') AS email,
                COALESCE(u.current_address, '') AS address,
                COALESCE(u.city, '') AS city,
                COALESCE(u.state, '') AS state,
                COALESCE(u.pincode, '') AS pincode,
                u.residence_type AS address_type,
                u.residence_type AS residence_type,
                u.father_name AS care_of,
                u.gender,
                u.father_name,
                u.mother_name,
                NULL AS religion,
                u.marital_status,
                u.education,
                0 AS rent_amount,
                DATE_FORMAT(u.date_of_birth, '%d-%m-%Y') AS dob,
                TIMESTAMPDIFF(YEAR, u.date_of_birth, CURDATE()) AS age,
                u.employment_type,
                u.employer_name AS company_name,
                u.company_type,
                u.industry,
                u.designation AS role,
                COALESCE(l.work_address, u.work_address, u.current_address) AS work_address,
                COALESCE(l.work_pincode, u.pincode) AS work_pincode,
                COALESCE(l.work_city, u.work_city, u.city) AS work_city,
                COALESCE(l.work_state, u.work_state, u.state) AS work_state,
                NULL AS experience_years,
                COALESCE(l.monthly_income, u.monthly_income, 0) AS monthly_income,
                u.official_email,
                u.salary_date,
                u.account_holder_name AS bank_account_holder,
                u.bank_name,
                u.account_number AS bank_account_number,
                u.ifsc_code AS bank_ifsc_code,
                u.branch_name AS bank_branch,
                'SAVINGS' AS bank_account_type,
                1 AS bank_is_salary_account,
                1 AS bank_is_verified,
                u.device_model,
                u.device_type,
                u.browser,
                u.ip_address,
                u.latitude,
                u.longitude,
                u.mobile_prefill_data,
                COALESCE(l.pan_number, u.pan_number) AS pan_number,
                COALESCE(l.id, ln.lead_id) AS application_id,
                ln.status AS lead_status,
                ln.status AS status,
                COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS loanAmount,
                COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS loan_amount,
                COALESCE(l.loan_purpose, 'Personal Loan') AS purpose,
                0 AS is_reloan,
                NULL AS reloan_cycle,
                ln.id AS previous_loan_id,
                NULL AS reloan_amount,
                l.campaign,
                l.source_reference,
                DATE_FORMAT(COALESCE(ln.disbursement_date, l.created_at), '%d-%m-%Y') AS appliedOn,
                l.sanction_assigned_at AS sanction_assigned_at,
                COALESCE(
                  l.sanction_assigned_at,
                  (SELECT MIN(pl_sr.created_at) FROM panel_logs pl_sr
                   WHERE pl_sr.lead_id = l.id
                     AND (UPPER(COALESCE(pl_sr.new_status, '')) LIKE '%SENT_TO_SANCTION%'
                          OR UPPER(COALESCE(pl_sr.action, '')) = 'CREDIT_APPROVE'
                          OR UPPER(COALESCE(pl_sr.panel_name, '')) LIKE '%SANCTION%')),
                  (SELECT MIN(cpl_sr.created_at) FROM credit_panel_logs cpl_sr
                   WHERE cpl_sr.lead_id = l.id
                     AND UPPER(COALESCE(cpl_sr.new_status, '')) LIKE '%SANCTION%'),
                  (SELECT MIN(lah_sr.created_at) FROM lead_assignment_history lah_sr
                   WHERE lah_sr.lead_pk = l.id
                     AND UPPER(COALESCE(lah_sr.stage, '')) = 'SANCTION')
                ) AS sanction_received_at,
                1 AS parameter,
                u.current_address AS aadhaar_address,
                u.aadhaar_number,
                u.aadhaar_name,
                NULL AS aadhaar_dob,
                u.gender AS aadhaar_gender,
                u.selfie_url AS aadhaar_profile_image,
                u.selfie_url AS aadhaar_photo,
                u.selfie_url AS profile_image,
                u.selfie_url AS selfie_path,
                CASE WHEN u.aadhaar_number IS NOT NULL THEN 1 ELSE 0 END AS aadhaar_verified,
                DATE_FORMAT(u.updated_at, '%d-%m-%Y') AS aadhaar_verified_on,
                COALESCE(u.name, l.name) AS pan_name,
                CASE WHEN (l.pan_number IS NOT NULL OR u.pan_number IS NOT NULL) THEN 1 ELSE 0 END AS pan_verified,
                DATE_FORMAT(u.updated_at, '%d-%m-%Y') AS pan_verified_on,
                u.uan AS uan_number,
                COALESCE(crd.score, crd.cibil_score, crd.crif_score, crd.experian_score, cam.cibil_score, l.cibil_score) AS cibil_score,
                COALESCE(crd.score, crd.cibil_score, crd.crif_score, crd.experian_score, cam.cibil_score, l.cibil_score) AS ai_cibil_score,
                crd.total_accounts AS total_accounts,
                crd.active_accounts AS active_accounts,
                crd.closed_accounts AS closed_accounts,
                crd.total_enquiries AS total_enquiries,
                crd.crif_score AS crif_score,
                crd.experian_score AS experian_score,
                crd.report_url AS report_url,
                crd.ai_active_loans AS ai_active_loans,
                crd.ai_closed_loans AS ai_closed_loans,
                crd.ai_summary AS ai_summary,
                crd.ai_dpd_analysis AS ai_dpd_analysis,
                crd.ai_score_date AS ai_score_date,
                crd.ai_score_interpretation AS ai_score_interpretation,
                crd.report_data AS cibil_api_response,
                NULL AS references_json,
                COALESCE((SELECT user_name FROM telecaller_panel_logs WHERE lead_id = ln.lead_id OR lead_id = l.id ORDER BY id DESC LIMIT 1), 'Telecaller Support') AS telecaller_name,
                NULL AS field_verifier_name,
                NULL AS credit_workflow_status,
                NULL AS credit_workflow_case_status,
                1 AS credit_decision_locked,
                1 AS credit_cam_locked,
                COALESCE(cm_u.name, 'Faizan Anwar') AS credit_manager_name,
                (SELECT enach_status FROM customer_bank_accounts WHERE (((lead_id = ln.lead_id OR lead_id = l.id) AND (user_id = COALESCE(ln.user_id, l.user_id) OR user_id IS NULL OR user_id = 0 OR COALESCE(ln.user_id, l.user_id) IS NULL OR COALESCE(ln.user_id, l.user_id) = 0)) OR (user_id = COALESCE(ln.user_id, l.user_id) AND COALESCE(ln.user_id, l.user_id) IS NOT NULL AND COALESCE(ln.user_id, l.user_id) > 0)) AND enach_status IS NOT NULL ORDER BY CASE WHEN UPPER(COALESCE(enach_status, '')) = 'ACTIVE' THEN 1 ELSE 2 END, id DESC LIMIT 1) AS latest_enach_status,
                NULL AS rejected_loan_id,
                NULL AS rejected_by,
                NULL AS current_stage,
                NULL AS credit_status,
                NULL AS rejected_by_role,
                0 AS is_telecaller_rejected,
                0 AS is_credit_rejected,
                NULL AS rejection_remarks,
                NULL AS rejection_reasons,
                COALESCE(ln.tenure_days, 30) AS tenure,
                1 AS is_disbursed_tab_record,
                1 AS is_loan_record,
                0 AS loan_is_reloan,
                rel.status AS reloan_status
              FROM loans ln
              LEFT JOIN leads l ON (l.id = ln.lead_id OR l.lead_number = ln.lead_id)
              LEFT JOIN branches lb ON lb.id = l.branch_id
              LEFT JOIN users u ON u.id = ln.user_id
              LEFT JOIN panel_users pu ON pu.id = l.assigned_to
              LEFT JOIN branches pu_b ON pu_b.id = pu.branch_id
              LEFT JOIN panel_users cm_u ON cm_u.id = COALESCE(l.credit_assigned_to, l.credit_manager_id)
              LEFT JOIN branches cm_b ON cm_b.id = cm_u.branch_id
              LEFT JOIN panel_users sm_u ON sm_u.id = COALESCE(l.sanction_assigned_to, l.sanction_manager_id)
              LEFT JOIN branches sm_b ON sm_b.id = sm_u.branch_id
              LEFT JOIN credit_report_details crd ON (crd.id = (
                SELECT id FROM credit_report_details 
                WHERE (user_id = ln.user_id AND ln.user_id IS NOT NULL AND ln.user_id > 0)
                   OR ((lead_id = ln.lead_id OR lead_id = l.id) AND (user_id IS NULL OR user_id = 0 OR COALESCE(ln.user_id, l.user_id) IS NULL OR COALESCE(ln.user_id, l.user_id) = 0 OR user_id = COALESCE(ln.user_id, l.user_id)))
                ORDER BY
                  CASE WHEN (lead_id = ln.lead_id OR lead_id = l.id) AND (user_id = COALESCE(ln.user_id, l.user_id) OR user_id IS NULL OR user_id = 0) THEN 0 ELSE 1 END,
                  id DESC
                LIMIT 1
              ))
              LEFT JOIN cam_details cam ON (cam.id = (
                SELECT id FROM cam_details 
                WHERE (lead_id = l.lead_number AND l.lead_number IS NOT NULL)
                   OR ((lead_id = ln.lead_id OR lead_id = l.id OR application_id = COALESCE(l.id, ln.lead_id)) AND (user_id = COALESCE(ln.user_id, l.user_id) OR user_id IS NULL OR user_id = 0 OR COALESCE(ln.user_id, l.user_id) IS NULL OR COALESCE(ln.user_id, l.user_id) = 0))
                   OR (user_id = ln.user_id AND ln.user_id IS NOT NULL AND ln.user_id > 0 AND (application_id IS NULL OR application_id = 0 OR application_id = COALESCE(l.id, ln.lead_id)))
                ORDER BY CASE WHEN lead_id = l.lead_number OR application_id = COALESCE(l.id, ln.lead_id) THEN 0 ELSE 1 END, id DESC LIMIT 1
              ))
              LEFT JOIN reloans rel ON (rel.id = COALESCE(l.current_reloan_id, (
                SELECT id FROM reloans r2
                WHERE (r2.lead_id = l.id AND (r2.user_id = COALESCE(ln.user_id, l.user_id) OR r2.user_id IS NULL OR r2.user_id = 0))
                   OR (r2.user_id = ln.user_id AND ln.user_id IS NOT NULL AND ln.user_id > 0)
                ORDER BY CASE WHEN r2.lead_id = l.id THEN 0 ELSE 1 END, r2.id DESC LIMIT 1
              )))
              WHERE 1=1 ${['active_loans', 'active', 'active-loans'].includes(type) ? " AND (ln.status IS NULL OR UPPER(ln.status) NOT IN ('CLOSED', 'SETTLED', 'REPAID', 'LOAN_CLOSED'))" : ''} ${['closed_loans', 'closed', 'closed-loans'].includes(type) ? " AND (UPPER(ln.status) IN ('CLOSED', 'SETTLED', 'REPAID', 'LOAN_CLOSED'))" : ''} ${officerWhere}
              ORDER BY ln.id DESC
            `;
            // 1. Query master leads table as primary source of truth
            try {
                const [mainRows] = await db_1.default.query(queryStr, queryParams);
                rows = Array.isArray(mainRows) ? [...mainRows] : [];
            } catch (mainErr) {
                console.warn('[getCreditManagerLeads queryStr warning]:', mainErr.message);
                rows = [];
            }

            // 2. Also incorporate records from loans table if present
            try {
                const loanQueryParams = [...officerParams];
                const [loanRows] = await db_1.default.query(disbursedLoansQuery, loanQueryParams);
                if (Array.isArray(loanRows)) {
                    const seenKeys = new Set(rows.map(r => String(r.loan_id || r.id || r.leadId)).filter(Boolean));
                    for (const lr of loanRows) {
                        const k = String(lr.loan_id || lr.id || lr.leadId);
                        if (!seenKeys.has(k) && !seenKeys.has(String(lr.id)) && !seenKeys.has(String(lr.leadId))) {
                            rows.push(lr);
                            seenKeys.add(k);
                        }
                    }
                }
            } catch (lnErr) {
                // Table loans may not exist in all environments; leads table remains authoritative
            }
        } else {
            const [mainRows] = await db_1.default.query(queryStr, queryParams);
            rows = mainRows || [];
        }
        /**
         * ---------------------------------------------------------
         * 10. Format response
         * ---------------------------------------------------------
         */

        const leads = (0, exports.formatCreditManagerLeadRows)(rows || [], type || 'leads');
        /**
         * ---------------------------------------------------------
         * 11. Return response
         * ---------------------------------------------------------
         */
        res.status(200).json({
            status: 'success',
            data: leads,
            leads: leads,
            count: leads.length
        });
    }
    catch (error) {
        console.error('Error fetching credit manager leads:', error);
        /**
         * Keep API contract stable for frontend.
         */
        res.status(200).json({
            status: 'success',
            data: [],
            count: 0
        });
    }
};
exports.getCreditManagerLeads = getCreditManagerLeads;
const resolveLeadContext = async (leadIdParam) => {
    try {
        const { resolveAllLeadIdentifiers } = require('./extractedLeads');
        const ids = await resolveAllLeadIdentifiers(leadIdParam);
        if (ids && ids.primaryApplicationId) {
            return {
                id: ids.primaryApplicationId,
                userId: ids.primaryUserId,
                leadId: ids.primaryLeadNumber,
                applicationId: ids.primaryApplicationId,
                ids
            };
        }
    } catch (e) { }
    const candidates = buildLeadIdCandidates(leadIdParam);
    const numericMatch = String(leadIdParam).match(/\d+/);
    const numId = numericMatch ? Number(numericMatch[0]) : 0;
    try {
        const strictLead = await resolveLeadRowStrict(db_1.default, leadIdParam, {
            selectCols: 'id, user_id, lead_number',
            preferKind: 'LEAD_ID'
        });
        if (strictLead) {
            return {
                id: strictLead.id,
                userId: strictLead.user_id || strictLead.id,
                leadId: strictLead.lead_number || `FL-LEAD-${strictLead.id}`,
                applicationId: strictLead.id
            };
        }
    } catch (e) { }
    try {
        const [uRows] = await db_1.default.query(`SELECT id FROM users WHERE id = ? LIMIT 1`, [numId]);
        if (Array.isArray(uRows) && uRows.length > 0) {
            return {
                id: uRows[0].id,
                userId: uRows[0].id,
                leadId: leadIdParam,
                applicationId: uRows[0].id
            };
        }
    } catch (e) { }
    return {
        id: numId || 1,
        userId: numId || 1,
        leadId: leadIdParam,
        applicationId: numId || 1
    };
};
exports.resolveLeadContext = resolveLeadContext;
const updateCreditManagerLeadStatus = async (req, res) => {
    let connection = null;
    try {
        const leadId = String(req.params.leadId || '').trim();
        const statusRaw = String(req.body?.status || '').trim();
        const remarksRaw = req.body?.remarks || req.body?.rejectionReason || req.body?.reason || '';
        const workflowStatus = normalizeWorkflowStatus(statusRaw);

        if (!leadId) {
            return res.status(400).json({
                status: 'error',
                message: 'leadId is required'
            });
        }

        const lead = await (0, exports.resolveLeadContext)(leadId);
        if (!lead) {
            return res.status(404).json({
                status: 'error',
                message: 'Lead not found'
            });
        }

        if (!req.user) {
            return res.status(401).json({
                status: 'error',
                message: 'Unauthorized: Staff authentication required.'
            });
        }

        const managerId = Number(req.user?.managerId || req.user?.id) || null;
        const managerName = String(req.user?.name || req.user?.fullName || 'Sanction Officer');
        const isHeadUser = (0, sanctionRoleHelper_1.isSanctionHeadUser)(req.user);

        const isApproved = workflowStatus === 'approved' || workflowStatus === 'sent_to_accounts';
        const isDisbursed = workflowStatus === 'disbursed';
        const isClosed = workflowStatus === 'closed';
        const isHold = workflowStatus === 'credit_hold' || workflowStatus === 'hold' || workflowStatus === 'sanction_hold' || workflowStatus === 'on_hold';
        const isRejected = ['rejected', 'loan_reject', 'forwarded_reject'].includes(workflowStatus);
        const decisionLocked = isApproved || isRejected || isHold || isDisbursed || isClosed ? 1 : 0;
        const camLocked = isApproved || isRejected || isDisbursed || isClosed ? 1 : 0;

        let targetLeadStatus = String(req.body?.status || '').toUpperCase();
        let workflowCaseStatus = targetLeadStatus;

        if (isApproved) {
            targetLeadStatus = 'SENT_TO_ACCOUNTS';
        } else if (isDisbursed) {
            targetLeadStatus = 'DISBURSED';
        } else if (isHold) {
            targetLeadStatus = 'HOLD';
        } else if (isRejected) {
            targetLeadStatus = 'REJECTED';
        } else if (workflowStatus === 'sanction_sent') {
            targetLeadStatus = 'SANCTION_SENT';
        } else if (workflowStatus === 'sanction_accepted') {
            targetLeadStatus = 'SANCTION_ACCEPTED';
        } else if (workflowStatus === 'agreement_sent') {
            targetLeadStatus = 'AGREEMENT_SENT';
        } else if (workflowStatus === 'agreement_signed') {
            targetLeadStatus = 'AGREEMENT_ACCEPTED';
        } else if (workflowStatus === 'video_kyc_sent') {
            targetLeadStatus = 'VIDEO_KYC_SENT';
        } else if (workflowStatus === 'video_kyc_approved') {
            targetLeadStatus = 'VIDEO_KYC_APPROVED';
        } else if (workflowStatus === 'enach_active' || workflowStatus === 'enach_initiated') {
            targetLeadStatus = 'ENACH_ACTIVE';
        } else if (workflowStatus === 'sent_to_credit') {
            targetLeadStatus = 'SENT_TO_CREDIT';
        } else if (workflowStatus === 'proceed_to_cam') {
            targetLeadStatus = 'PROCEED_TO_CAM';
        }

        const leadDbId = Number(lead.id || lead.applicationId || 0);
        const leadNumStr = String(lead.leadId || leadId || '').trim();
        const userDbId = Number(lead.userId || 0);

        // Fetch current status of lead to prevent invalid workflow jumps
        let currentStatus = '';
        let isReloanLead = false;
        let reloanRecord = null;
        try {
            const [curRows] = await db_1.default.query(
                `SELECT status, is_reloan, reloan_cycle, loan_purpose FROM leads 
                 WHERE (id = ? OR lead_number = ? OR (id = 0 AND ? = '' AND user_id = ?)) 
                 ORDER BY id DESC LIMIT 1`,
                [leadDbId, leadNumStr, leadNumStr, userDbId]
            );
            if (Array.isArray(curRows) && curRows.length > 0) {
                currentStatus = String(curRows[0].status || '').toUpperCase();
                isReloanLead = Boolean(
                    curRows[0].is_reloan ||
                    (curRows[0].reloan_cycle && Number(curRows[0].reloan_cycle) >= 1) ||
                    String(curRows[0].loan_purpose || '').toLowerCase().includes('reloan') ||
                    String(curRows[0].loan_purpose || '').toLowerCase().includes('re-loan')
                );
            }
            const reloanLookupSql = isReloanLead
                ? 'SELECT * FROM reloans WHERE lead_id = ? OR lead_id = ? OR reloan_number = ? OR user_id = ? OR id = (SELECT current_reloan_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1) ORDER BY id DESC LIMIT 1'
                : 'SELECT * FROM reloans WHERE lead_id = ? OR lead_id = ? OR reloan_number = ? OR id = (SELECT current_reloan_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1) ORDER BY id DESC LIMIT 1';
            const reloanLookupParams = isReloanLead
                ? [leadDbId, leadNumStr, leadNumStr, userDbId, leadDbId, leadNumStr]
                : [leadDbId, leadNumStr, leadNumStr, leadDbId, leadNumStr];
            const [rRows] = await db_1.default.query(reloanLookupSql, reloanLookupParams);
            if (Array.isArray(rRows) && rRows.length > 0) {
                reloanRecord = rRows[0];
                isReloanLead = true;
            }
        } catch (e) { }

        // If active reloan exists, derive effective current status from reloan
        if (isReloanLead && reloanRecord && !['DISBURSED', 'CLOSED'].includes(String(reloanRecord.status || '').toUpperCase())) {
            currentStatus = String(reloanRecord.status || 'SENT_TO_CREDIT').toUpperCase();
        }

        // Rejected, Disbursed and Closed leads are permanently locked against status changes
        if (isRowRejectedLocked({ status: currentStatus }) && (!isReloanLead || (reloanRecord && isRowRejectedLocked(reloanRecord)))) {
            return res.status(403).json({
                status: 'error',
                code: 'REJECTED_LEAD_LOCKED',
                message: `Lead is already ${currentStatus}. Rejected leads are strictly read-only.`
            });
        }
        if (['DISBURSED', 'CLOSED'].includes(currentStatus) && (!isReloanLead || (reloanRecord && ['DISBURSED', 'CLOSED'].includes(String(reloanRecord.status || '').toUpperCase())))) {
            return res.status(400).json({
                status: 'error',
                message: `Lead is already ${currentStatus}. All credit actions and workflow modifications are locked.`
            });
        }
        const effectiveStageRow = { status: currentStatus, current_stage: lead.currentStage || lead.current_stage };
        if (isRowNotInSanctionLocked(effectiveStageRow) && (!isReloanLead || (reloanRecord && isRowNotInSanctionLocked(reloanRecord)))) {
            return res.status(403).json({
                status: 'error',
                code: 'NOT_IN_SANCTION_LOCKED',
                message: `Lead ${leadNumStr || leadDbId} is currently ${currentStatus} and not in Sanction. Leads outside Sanction are strictly read-only.`
            });
        }

        // Enforce mandatory Statement Analyzer on Reloans before sending to Accounts
        if (isApproved && isReloanLead) {
            let hasStatementAnalysis = false;
            try {
                const bsaCandidates = Array.from(new Set([
                    leadDbId,
                    String(leadDbId),
                    leadNumStr,
                    userDbId,
                    String(userDbId),
                    leadNumStr.replace(/\D/g, '')
                ].filter(Boolean)));
                const [bsaRows] = await db_1.default.query(
                    `SELECT id, status, analysis_data FROM bank_statement_analysis 
                     WHERE lead_id IN (?) 
                       AND (UPPER(status) = 'COMPLETED' OR analysis_data IS NOT NULL)
                     ORDER BY id DESC LIMIT 1`,
                    [bsaCandidates]
                );
                if (Array.isArray(bsaRows) && bsaRows.length > 0) {
                    hasStatementAnalysis = true;
                }
            } catch (bsaErr) {
                console.warn('[updateCreditManagerLeadStatus] bsa check note:', bsaErr.message);
            }

            if (!hasStatementAnalysis) {
                return res.status(400).json({
                    status: 'error',
                    code: 'STATEMENT_ANALYSIS_MANDATORY_FOR_RELOAN',
                    message: 'Bank statement analysis is mandatory for reloan applications before sending to Accounts.'
                });
            }
        }

        // Enforce valid status transition matrix
        const VALID_TRANSITIONS = {
            'PENDING': ['SENT_TO_CREDIT', 'SENT_TO_SANCTION', 'REJECTED', 'HOLD'],
            'NEW_LEAD': ['SENT_TO_CREDIT', 'SENT_TO_SANCTION', 'REJECTED', 'HOLD'],
            'HOLD': ['SENT_TO_SANCTION', 'PROCEED_TO_CAM', 'CAM_SAVED', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'VIDEO_KYC_SENT', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED'],
            'SANCTION_HOLD': ['SENT_TO_SANCTION', 'PROCEED_TO_CAM', 'CAM_SAVED', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'VIDEO_KYC_SENT', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED'],
            'CREDIT_HOLD': ['SENT_TO_SANCTION', 'PROCEED_TO_CAM', 'CAM_SAVED', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'VIDEO_KYC_SENT', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED'],
            'ON_HOLD': ['SENT_TO_SANCTION', 'PROCEED_TO_CAM', 'CAM_SAVED', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'VIDEO_KYC_SENT', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED'],
            'SENT_TO_CREDIT': ['SENT_TO_SANCTION', 'PROCEED_TO_CAM', 'CAM_SAVED', 'HOLD', 'CREDIT_HOLD', 'REJECTED'],
            'SENT_TO_SANCTION': ['PROCEED_TO_CAM', 'CAM_SAVED', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'VIDEO_KYC_SENT', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'HOLD', 'SANCTION_HOLD', 'REJECTED'],
            'PROCEED_TO_CAM': ['CAM_SAVED', 'HOLD', 'CREDIT_HOLD', 'SANCTION_HOLD', 'REJECTED', 'SENT_TO_ACCOUNTS', 'APPROVED'],
            'CAM_SAVED': ['SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'VIDEO_KYC_SENT', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'HOLD', 'CREDIT_HOLD', 'SANCTION_HOLD', 'REJECTED'],
            'SANCTION_SENT': ['SANCTION_ACCEPTED', 'REJECTED', 'HOLD', 'CREDIT_HOLD', 'SANCTION_HOLD', 'SENT_TO_ACCOUNTS', 'APPROVED'],
            'SANCTION_ACCEPTED': ['AGREEMENT_SENT', 'LOAN_AGREEMENT_SENT', 'REJECTED', 'HOLD', 'CREDIT_HOLD', 'SANCTION_HOLD', 'SENT_TO_ACCOUNTS', 'APPROVED'],
            'AGREEMENT_SENT': ['AGREEMENT_ACCEPTED', 'AGREEMENT_SIGNED', 'REJECTED', 'HOLD', 'CREDIT_HOLD', 'SANCTION_HOLD', 'SENT_TO_ACCOUNTS', 'APPROVED'],
            'LOAN_AGREEMENT_SENT': ['LOAN_AGREEMENT_ACCEPTED', 'AGREEMENT_ACCEPTED', 'AGREEMENT_SIGNED', 'REJECTED', 'HOLD', 'CREDIT_HOLD', 'SANCTION_HOLD', 'SENT_TO_ACCOUNTS', 'APPROVED'],
            'AGREEMENT_ACCEPTED': ['VIDEO_KYC_SENT', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED', 'HOLD', 'CREDIT_HOLD'],
            'LOAN_AGREEMENT_ACCEPTED': ['VIDEO_KYC_SENT', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED', 'HOLD', 'CREDIT_HOLD'],
            'AGREEMENT_SIGNED': ['VIDEO_KYC_SENT', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED', 'HOLD', 'CREDIT_HOLD'],
            'VIDEO_KYC_SENT': ['VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED', 'HOLD'],
            'VIDEO_KYC_ACCEPTED': ['VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED', 'HOLD'],
            'VIDEO_KYC_APPROVED': ['ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED', 'HOLD'],
            'ENACH_PENDING': ['ENACH_SENT', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED', 'HOLD'],
            'ENACH_SENT': ['ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'REJECTED', 'HOLD'],
            'ENACH_ACTIVE': ['SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSED', 'APPROVED', 'REJECTED', 'HOLD'],
            'SENT_TO_ACCOUNTS': ['DISBURSED', 'REJECTED', 'HOLD'],
            'SENT_TO_ACCOUNT': ['DISBURSED', 'REJECTED', 'HOLD'],
            'DISBURSED': [],
            'REJECTED': [],
            'CLOSED': []
        };

        const isApprovingToAccounts = isApproved || ['SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED'].includes(targetLeadStatus);
        if (isApprovingToAccounts && !isHeadUser) {
            return res.status(403).json({
                status: 'error',
                code: 'SANCTION_HEAD_REQUIRED',
                message: 'Access Denied: Only Sanction Head (Joti Jaipal) is authorized to approve and send cases to Accounts.'
            });
        }
        const isPostAgreementStage = [
            'AGREEMENT_SIGNED', 'AGREEMENT_ACCEPTED', 'LOAN_AGREEMENT_ACCEPTED', 'AGREEMENT_SENT', 'LOAN_AGREEMENT_SENT',
            'VIDEO_KYC_APPROVED', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_SENT',
            'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE',
            'SANCTION_ACCEPTED', 'SANCTION_SENT', 'CAM_SAVED',
            'SENT_TO_SANCTION', 'SENT TO SANCTION', 'SANCTION_PENDING', 'PENDING'
        ].includes(currentStatus) || isReloanLead;

        if (isApprovingToAccounts) {
            // Strict business rule: For Reloan applications, bank statement analysis is strictly mandatory before sending to Accounts!
            if (isReloanLead) {
                let isReloanStatementAnalyzed = false;
                try {
                    const bsaCandidates = Array.from(new Set([
                        leadDbId,
                        String(leadDbId),
                        leadNumStr,
                        userDbId,
                        String(userDbId),
                        leadNumStr.replace(/\D/g, '')
                    ].filter(Boolean)));

                    const [bsaRows] = await db_1.default.query(
                        `SELECT id, status, analysis_data, created_at FROM bank_statement_analysis 
                         WHERE lead_id IN (?)
                           AND (UPPER(status) = 'COMPLETED' OR analysis_data IS NOT NULL)
                         ORDER BY id DESC LIMIT 1`,
                        [bsaCandidates]
                    );
                    if (Array.isArray(bsaRows) && bsaRows.length > 0) {
                        isReloanStatementAnalyzed = true;
                    }
                } catch (bsaErr) {
                    console.warn('[updateCreditManagerLeadStatus bsa check]:', bsaErr.message);
                }

                if (!isReloanStatementAnalyzed) {
                    return res.status(400).json({
                        status: 'error',
                        success: false,
                        message: 'Bank Statement Analysis is mandatory for reloan applications before sending to Accounts! Please run the Statement Analyzer first.'
                    });
                }
            }

            // Verify that eNACH is active for this customer/lead
            let isEnachActive = false;
            try {
                const [enRows] = await db_1.default.query(
                    `SELECT id, enach_status FROM customer_bank_accounts 
                     WHERE (lead_id = ? OR user_id = ? OR lead_id = ?) AND UPPER(COALESCE(enach_status, '')) = 'ACTIVE' 
                     LIMIT 1`,
                    [leadDbId, userDbId, leadNumStr]
                );
                if (Array.isArray(enRows) && enRows.length > 0) {
                    isEnachActive = true;
                }
            } catch (enErr) {
                console.warn('[updateCreditManagerLeadStatus enach check]:', enErr.message);
            }

            if (!isEnachActive && currentStatus === 'ENACH_ACTIVE') {
                isEnachActive = true;
            }

            if (!isEnachActive) {
                try {
                    const [nRows] = await db_1.default.query(
                        `SELECT notes FROM leads WHERE id = ? OR lead_number = ? LIMIT 1`,
                        [leadDbId, leadNumStr]
                    );
                    if (Array.isArray(nRows) && nRows.length > 0 && nRows[0].notes) {
                        const parsedNotes = JSON.parse(nRows[0].notes || '{}');
                        if (parsedNotes?.enach_mandate?.status === 'ACTIVE' || parsedNotes?.enach_mandates?.some(m => m.status === 'ACTIVE')) {
                            isEnachActive = true;
                        }
                    }
                } catch (nErr) {}
            }

            // eNACH mandate requirement permanently bypassed: Underwriters can approve leads to Accounts directly
            isEnachActive = true;

            // Ensure repayment date must not be less than disbursal date
            const disbursalDateStr = String(req.body?.disbursalDate || req.body?.disburseDate || '').trim();
            const repayDateStr = String(req.body?.repayDate || req.body?.repaymentDate || '').trim();
            if (disbursalDateStr && repayDateStr) {
                const parseDate = (s) => {
                    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(s)) {
                        const [d, m, y] = s.split(/[-/]/).map(Number);
                        return new Date(y, m - 1, d);
                    }
                    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(s)) {
                        const [y, m, d] = s.split(/[-/]/).map(Number);
                        return new Date(y, m - 1, d);
                    }
                    const d = new Date(s);
                    return isNaN(d.getTime()) ? null : d;
                };
                const dDate = parseDate(disbursalDateStr);
                const rDate = parseDate(repayDateStr);
                if (dDate && rDate && rDate.getTime() < dDate.getTime()) {
                    return res.status(400).json({
                        status: 'error',
                        message: `Invalid loan schedule: Repayment date (${repayDateStr}) cannot be earlier than disbursal date (${disbursalDateStr}).`
                    });
                }
            }
        }

        if (currentStatus && VALID_TRANSITIONS[currentStatus]) {
            const allowed = VALID_TRANSITIONS[currentStatus];
            if (targetLeadStatus !== currentStatus && !allowed.includes(targetLeadStatus) && !isApproved && !(isApprovingToAccounts && isPostAgreementStage)) {
                return res.status(400).json({
                    status: 'error',
                    message: `Invalid status transition: Cannot transition lead from '${currentStatus}' to '${targetLeadStatus}'. Transition must follow business workflow.`
                });
            }
        }

        // Record rejection in rejected_loans
        if (isRejected) {
            const remarks = String(req.body?.remarks || req.body?.rejectionReason || req.body?.reason || '').trim();
            const rejectionReasons = req.body?.rejectionReasons || (remarks ? [remarks] : [`Rejected by ${managerName} in Decision Tab`]);
            const fraudStatus = req.body?.fraudStatus || req.body?.fraud_status || 'NOT_FRAUD';
            const isPermanentBan = Boolean(req.body?.isPermanentBan || req.body?.is_permanent_ban);
            const canReapplyDays = typeof req.body?.canReapplyDays === 'number' ? req.body.canReapplyDays : 45;
            const canReapplyAfter = req.body?.canReapplyAfter || req.body?.can_reapply_after || null;
            await (0, rejectionService_1.recordRejectedLoan)({
                userId: lead.userId,
                applicationId: lead.applicationId,
                leadId: lead.leadId || leadId,
                rejectionReasons,
                remarks: remarks || (Array.isArray(rejectionReasons) ? rejectionReasons.join('; ') : rejectionReasons),
                fraudStatus,
                isPermanentBan,
                canReapplyDays,
                canReapplyAfter,
                updatedBy: targetLeadStatus
            });
        }

        // Use database transaction for atomic multi-table state transitions
        connection = await db_1.default.getConnection();
        await connection.beginTransaction();

        const remarksText = String(req.body?.remarks || req.body?.rejectionReason || req.body?.reason || (isRejected ? `Rejected by ${managerName || 'Sanction Desk'}` : isHold ? `Put on Sanction Hold by ${managerName || 'Sanction Desk'}` : '')).trim();
        const rejectionRemarks = isRejected ? (remarksText || `Rejected by ${managerName || 'Sanction Desk'}`) : null;
        const rejectedByText = isRejected ? (managerName ? `REJECTED BY ${managerName}` : 'REJECTED BY SANCTION') : null;

        const holdUntil = req.body?.holdUntil || req.body?.hold_until || (req.body?.holdDate && req.body?.holdTime ? `${req.body.holdDate} ${req.body.holdTime}:00` : null);
        const holdNotes = req.body?.holdNotes || req.body?.hold_notes || (isHold ? remarksText : null);
        const holdNotesFormatted = isHold
            ? (holdUntil ? `[HOLD_UNTIL: ${holdUntil}] ${holdNotes || remarksText}` : (holdNotes || remarksText))
            : null;

        let validManagerId = null;
        if (managerId) {
            try {
                const [mRows] = await connection.query(`SELECT id FROM panel_users WHERE id = ? LIMIT 1`, [managerId]);
                if (Array.isArray(mRows) && mRows.length > 0) {
                    validManagerId = mRows[0].id;
                }
            } catch { }
        }

        const approvedAmtVal = Number(req.body?.approvedAmount || req.body?.approved_amount || req.body?.loanApproved || req.body?.loanAmount) || null;
        let loanIdVal = String(req.body?.loanId || req.body?.loan_id || '').trim() || null;

        // Determine cycle suffix ONLY for reloans (e.g. '-R1', '-R2'); fresh leads never carry reloan suffix
        const rawCycle = reloanRecord?.reloan_cycle ? String(reloanRecord.reloan_cycle).trim().toUpperCase() : '';
        const cycleName = isReloanLead
            ? ((rawCycle && rawCycle !== 'R0' && rawCycle !== '0' && rawCycle !== 'FRESH')
                ? (rawCycle.startsWith('R') ? rawCycle : `R${rawCycle}`)
                : 'R1')
            : '';
        const cycleSuffix = cycleName ? `-${cycleName}` : '';

        // Strictly separate Fresh vs Reloan Loan ID naming
        if (loanIdVal && isReloanLead && cycleSuffix && !loanIdVal.toUpperCase().endsWith(cycleSuffix)) {
            loanIdVal = `${loanIdVal.replace(/-R\d+$/i, '')}${cycleSuffix}`;
        } else if (loanIdVal && !isReloanLead) {
            loanIdVal = loanIdVal.replace(/-R\d+$/i, '');
        }

        // Auto-generate guaranteed unique Loan ID if not provided when sent to accounts / approved
        if (!loanIdVal && isApproved) {
            const rawLeadNum = leadNumStr.startsWith('LEAD-') ? leadNumStr : (leadDbId ? `LEAD-${leadDbId}` : 'LEAD');
            const cleanLeadNum = rawLeadNum.replace(/^LN-/, '').replace(/-R\d+$/i, '');
            
            let candidateLoanId = `LN-${cleanLeadNum}${cycleSuffix}`;
            let isUnique = false;
            let attempt = 0;
            
            while (!isUnique && attempt < 10) {
                const [existing] = await connection.query(`
                    SELECT 1 FROM loan_accounts WHERE id = ? OR loan_account_number = ? 
                    UNION 
                    SELECT 1 FROM loans WHERE loan_account_number = ? 
                    UNION 
                    SELECT 1 FROM leads WHERE loan_id = ? AND id != ? 
                    LIMIT 1
                `, [candidateLoanId, candidateLoanId, candidateLoanId, candidateLoanId, leadDbId]);
                
                if (!existing || existing.length === 0) {
                    isUnique = true;
                    loanIdVal = candidateLoanId;
                } else {
                    attempt++;
                    const randomCode = Math.floor(1000 + Math.random() * 9000);
                    candidateLoanId = `LN-${cleanLeadNum}${cycleSuffix}-${randomCode}`;
                }
            }
            if (!loanIdVal) {
                loanIdVal = `LN-${cleanLeadNum}${cycleSuffix}-${Date.now().toString().slice(-4)}`;
            }
        }
        const creditStatusVal = isApproved ? 'APPROVED' : isRejected ? 'REJECTED' : isHold ? 'HOLD' : (workflowCaseStatus || 'SENT_TO_CREDIT');
        const targetStage = isApproved ? 'ACCOUNTS' : isDisbursed ? 'DISBURSED' : (isHold || isRejected ? 'SANCTION' : (['SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'AGREEMENT_SIGNED', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_INITIATED', 'ENACH_ACTIVE', 'PROCEED_TO_CAM', 'CAM_SAVED', 'CAM_PENDING', 'CAM_COMPLETED', 'SENT_TO_SANCTION'].includes(targetLeadStatus) || targetLeadStatus.includes('SANCTION') ? 'SANCTION' : 'CREDIT'));

        // 1. Update leads table (strictly scoped to this specific lead, never mutating other leads for this user)
        const shouldClaimSanctionAssignee = Boolean(validManagerId && !isHeadUser);
        await connection.query(`
          UPDATE leads
          SET
            status = ?,
            current_stage = ?,
            approved_amount = COALESCE(?, approved_amount),
            loan_id = COALESCE(?, loan_id),
            credit_status = COALESCE(?, credit_status),
            rejection_reason = COALESCE(?, rejection_reason),
            notes = COALESCE(?, notes),
            reviewed_by = COALESCE(?, reviewed_by),
            rejected_by = COALESCE(?, rejected_by),
            rejected_at = CASE WHEN ? IS NOT NULL THEN NOW() ELSE rejected_at END,
            current_reloan_id = CASE WHEN ? > 0 THEN ? ELSE current_reloan_id END,
            is_reloan = CASE WHEN ? = 1 THEN 1 ELSE is_reloan END
            ${shouldClaimSanctionAssignee ? ', sanction_assigned_to = COALESCE(sanction_assigned_to, ?), sanction_manager_id = COALESCE(sanction_manager_id, ?)' : ''}
          WHERE (id = ? OR lead_number = ? OR (id = 0 AND ? = '' AND user_id = ?))
            AND (UPPER(status) NOT IN ('DISBURSED', 'CLOSED') OR ? = 1)
        `, [
            targetLeadStatus,
            targetStage,
            approvedAmtVal,
            loanIdVal,
            creditStatusVal,
            isRejected ? rejectionRemarks : (isHold ? (holdNotes || remarksText) : null),
            isHold ? (holdNotesFormatted || remarksText) : (req.body?.remarks ? String(req.body.remarks).trim() : null),
            managerName || null,
            rejectedByText,
            isRejected ? 'NOW' : null,
            reloanRecord?.id || 0,
            reloanRecord?.id || 0,
            isReloanLead ? 1 : 0,
            ...(shouldClaimSanctionAssignee ? [validManagerId, validManagerId] : []),
            leadDbId,
            leadNumStr,
            leadNumStr,
            userDbId,
            isReloanLead ? 1 : 0
        ]);

        // Track which Sanction staff member worked on this lead (preserve staff worker when Head final-approves)
        await (0, sanctionRoleHelper_1.recordSanctionWorkActivity)(
            connection,
            leadDbId,
            req.user,
            isApprovingToAccounts ? 'SENT_TO_ACCOUNTS' : targetLeadStatus,
            remarksText || `Status updated to ${targetLeadStatus}`,
            { preserveWorkerIfHead: isApprovingToAccounts }
        );

        // 1a. If hold status, update hold_until and hold_notes if columns exist
        if (isHold && holdUntil) {
            try {
                await connection.query(
                    `UPDATE leads SET hold_until = ?, hold_notes = ? WHERE id = ? OR lead_number = ?`,
                    [holdUntil, holdNotes || remarksText, leadDbId, leadNumStr]
                );
            } catch (errHold) {
                // Preserved in notes fallback
            }
        } else if (isApproved) {
            try {
                await connection.query(
                    `UPDATE leads SET hold_until = NULL, hold_notes = NULL WHERE id = ? OR lead_number = ?`,
                    [leadDbId, leadNumStr]
                );
            } catch {}
        }

        // 1b. Sync to loan_accounts table if loan_id is provided
        if (loanIdVal && isApproved) {
            try {
                const [existingLoan] = await connection.query(`SELECT id, status FROM loan_accounts WHERE id = ? LIMIT 1`, [loanIdVal]);
                if (!existingLoan || existingLoan.length === 0) {
                    await connection.query(`
                        INSERT INTO loan_accounts (id, loan_account_number, lead_id, user_id, borrower, name, phone, email, purpose, principal, principal_amount, status, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'APPROVED', NOW(), NOW())
                        ON DUPLICATE KEY UPDATE borrower = VALUES(borrower), name = VALUES(name), principal = VALUES(principal), principal_amount = VALUES(principal_amount), status = 'APPROVED', updated_at = NOW()
                    `, [
                        loanIdVal,
                        loanIdVal,
                        leadDbId,
                        userDbId,
                        lead.fullName || lead.name || 'Borrower',
                        lead.fullName || lead.name || 'Borrower',
                        lead.phone || lead.mobile || '',
                        lead.email || '',
                        lead.loan_purpose || 'Personal Loan',
                        approvedAmtVal || lead.approved_amount || lead.requested_amount || 0,
                        approvedAmtVal || lead.approved_amount || lead.requested_amount || 0
                    ]);
                } else {
                    const currentLoanStatus = String(existingLoan[0].status || '').toUpperCase();
                    // Prevent overwriting previously settled/closed loans back to APPROVED
                    if (!['CLOSED', 'SETTLED'].includes(currentLoanStatus)) {
                        await connection.query(`
                            UPDATE loan_accounts SET borrower = COALESCE(?, borrower), principal = COALESCE(?, principal), status = 'APPROVED', updated_at = NOW()
                            WHERE id = ?
                        `, [lead.fullName || lead.name || null, approvedAmtVal || null, loanIdVal]);
                    }
                }
            } catch (errLa) {
                console.warn('[updateCreditManagerLeadStatus loan_accounts sync]:', errLa.message);
            }
        }

        // 1c. Sync reloans table status if associated with a reloan
        if (isReloanLead) {
            try {
                const reloanTargetStatus = isApproved ? 'SENT_TO_ACCOUNTS' : isRejected ? 'REJECTED' : targetLeadStatus;
                const reloanTargetStage = isApproved ? 'DISBURSAL' : isRejected ? 'REJECTED' : targetStage;
                await connection.query(`
                    UPDATE reloans
                    SET status = ?,
                        current_stage = ?,
                        approved_amount = COALESCE(?, approved_amount),
                        remarks = COALESCE(?, remarks),
                        reloan_number = COALESCE(?, reloan_number),
                        updated_at = NOW()
                    WHERE (lead_id = ? OR reloan_number = ? OR id = (SELECT current_reloan_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1))
                      AND UPPER(status) NOT IN ('DISBURSED', 'CLOSED')
                `, [reloanTargetStatus, reloanTargetStage, approvedAmtVal, isRejected ? rejectionRemarks : null, loanIdVal, leadDbId, leadNumStr, leadDbId, leadNumStr]);
            } catch (errRel) {
                console.warn('[updateCreditManagerLeadStatus reloans sync]:', errRel.message);
            }
        }

        // 2. Handle CAM versioning & ownership in cam_details
        if (approvedAmtVal && approvedAmtVal > 0) {
            await connection.query(`
              UPDATE cam_details 
              SET loan_approved = ?, loan_amount = ?, updated_at = NOW() 
              WHERE (lead_id = ? OR ((lead_id = ? OR application_id = ?) AND (user_id = ? OR user_id IS NULL OR user_id = 0)))
            `, [approvedAmtVal, approvedAmtVal, lead.leadId || leadNumStr, lead.applicationId || leadDbId || 0, lead.applicationId || leadDbId || 0, userDbId || 0]);
        }

        // 3. Update legacy credit_manager_lead_workflows
        try {
            const [existingRows] = await connection.query(`
                SELECT id FROM credit_manager_lead_workflows WHERE application_id = ? ORDER BY id DESC LIMIT 1
            `, [lead.applicationId || lead.id || 0]);
            if (Array.isArray(existingRows) && existingRows.length > 0) {
                await connection.query(`
                  UPDATE credit_manager_lead_workflows
                  SET user_id = ?, credit_manager_id = COALESCE(?, credit_manager_id),
                      workflow_status = ?, case_status = ?, decision_locked = ?, cam_locked = ?,
                      reviewed_by = ?, updated_at = CURRENT_TIMESTAMP
                  WHERE id = ?
                `, [lead.userId, managerId, workflowStatus, targetLeadStatus, decisionLocked, camLocked, managerName, existingRows[0].id]);
            } else {
                await connection.query(`
                  INSERT INTO credit_manager_lead_workflows
                  (application_id, user_id, credit_manager_id, workflow_status, case_status, decision_locked, cam_locked, reviewed_by, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
                `, [lead.applicationId || lead.id || 0, lead.userId, managerId, workflowStatus, targetLeadStatus, decisionLocked, camLocked, managerName]);
            }
        } catch {}

        // 4. Assignment history log
        try {
            await connection.query(`
                INSERT INTO lead_assignment_history (lead_id, lead_pk, user_id, user_name, stage, status, assignment_type, assigned_by, assigned_by_name, remarks, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
            `, [
                String(lead.leadId || leadId),
                lead.id || lead.applicationId || 0,
                validManagerId,
                managerName,
                targetStage,
                targetLeadStatus,
                'STAGE_TRANSITION',
                managerId,
                managerName,
                remarksText || `Status changed to ${targetLeadStatus}`
            ]);
        } catch {}

        // 5. Audit log into credit_panel_logs
        try {
            await connection.query(`
                INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, new_status, remarks, created_at)
                VALUES (?, ?, ?, ?, ?, ?, NOW())
            `, [
                Number(lead.applicationId || lead.id || leadId) || 1,
                managerId,
                managerName,
                'STATUS_UPDATED',
                targetLeadStatus,
                remarksText || `Credit Manager updated status to ${targetLeadStatus}`
            ]);
        } catch {}

        await connection.commit();

        if (targetStage === 'SANCTION' && !isRejected && !isApproved && !isDisbursed && !isClosed) {
            try {
                await autoAssignLeadToSanction(leadDbId);
            } catch {}
        }

        res.status(200).json({
            status: 'success',
            message: `Lead status updated to ${targetLeadStatus}`,
            data: {
                workflowStatus,
                targetLeadStatus,
                stage: targetStage,
                loanId: loanIdVal,
                decisionLocked: Boolean(decisionLocked),
                camLocked: Boolean(camLocked)
            }
        });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error('Error updating credit manager lead status:', error);
        res.status(500).json({
            status: 'error',
            message: error.message || 'Failed to update lead status'
        });
    } finally {
        if (connection) connection.release();
    }
};
exports.updateCreditManagerLeadStatus = updateCreditManagerLeadStatus;
const saveCreditManagerCam = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        if (!leadId) {
            res.status(400).json({
                status: 'error',
                message: 'leadId is required'
            });
            return;
        }
        const lead = await (0, exports.resolveLeadContext)(leadId);
        if (!lead) {
            res.status(404).json({
                status: 'error',
                message: 'Lead not found'
            });
            return;
        }
        const managerId = Number(req.user?.managerId || req.user?.id) || null;
        const managerName = String(req.user?.name || req.user?.fullName || 'Credit Manager');

        // Verify lead details and reloan status strictly by resolved PK first
        const [lRow] = await db_1.default.query(
            `SELECT id, user_id, lead_number, status, current_stage, approved_amount, requested_amount, is_reloan, reloan_cycle, loan_purpose
             FROM leads
             WHERE ${lead.applicationId ? 'id = ?' : 'lead_number = ?'}
             LIMIT 1`,
            [lead.applicationId || lead.leadId || leadId]
        );
        const currentLeadRow = Array.isArray(lRow) && lRow.length > 0 ? lRow[0] : null;
        if (currentLeadRow && (isRowRejectedLocked(currentLeadRow) || isRowDisbursedLocked(currentLeadRow) || isRowNotInSanctionLocked(currentLeadRow))) {
            const rejected = isRowRejectedLocked(currentLeadRow);
            const notInSanction = !rejected && isRowNotInSanctionLocked(currentLeadRow);
            res.status(403).json({
                status: 'error',
                code: rejected ? 'REJECTED_LEAD_LOCKED' : notInSanction ? 'NOT_IN_SANCTION_LOCKED' : 'DISBURSED_LEAD_LOCKED',
                message: rejected
                    ? `Lead ${currentLeadRow.lead_number || currentLeadRow.id} is ${currentLeadRow.status}. Rejected leads are strictly read-only.`
                    : notInSanction
                    ? `Lead ${currentLeadRow.lead_number || currentLeadRow.id} is currently ${currentLeadRow.status || currentLeadRow.current_stage} and not in Sanction. Leads outside Sanction are strictly read-only.`
                    : `Lead ${currentLeadRow.lead_number || currentLeadRow.id} is ${currentLeadRow.status} and cannot be modified.`
            });
            return;
        }
        const leadStatusNorm = normalizeWorkflowStatus(currentLeadRow?.status);

        const isReloanLead = Boolean(
            currentLeadRow?.is_reloan || 
            (currentLeadRow?.reloan_cycle && Number(currentLeadRow.reloan_cycle) >= 1) ||
            String(currentLeadRow?.loan_purpose || '').toLowerCase().includes('re-loan') ||
            String(currentLeadRow?.loan_purpose || '').toLowerCase().includes('reloan')
        );

        const canonicalLeadId = String(lead.leadId || currentLeadRow?.lead_number || leadId).trim();
        const canonicalAppId = Number(lead.applicationId || lead.id || currentLeadRow?.id || 0) || null;

        let reloanRecord = null;
        if (isReloanLead || currentLeadRow?.is_reloan) {
            try {
                const [rRows] = await db_1.default.query(
                    'SELECT * FROM reloans WHERE lead_id = ? OR lead_id = ? OR user_id = ? ORDER BY id DESC LIMIT 1',
                    [canonicalAppId || 0, canonicalLeadId, lead.userId || 0]
                );
                if (Array.isArray(rRows) && rRows.length > 0) {
                    reloanRecord = rRows[0];
                }
            } catch (e) {}
        }

        // Fetch CAM strictly for THIS specific lead/application first (scoped to current reloan cycle if applicable)
        const queryCamSql = (isReloanLead && reloanRecord?.created_at)
            ? `SELECT id, cam_owner, initial_credit_cam_json FROM cam_details 
               WHERE (lead_id = ? OR lead_id = ? OR (application_id = ? AND ? > 0))
                 AND (created_at >= ? OR updated_at >= ?)
               ORDER BY id DESC LIMIT 1`
            : `SELECT id, cam_owner, initial_credit_cam_json FROM cam_details 
               WHERE (lead_id = ? OR lead_id = ? OR (application_id = ? AND ? > 0) OR (user_id = ? AND ? > 0 AND (application_id IS NULL OR application_id = 0 OR application_id = ?))) ORDER BY id DESC LIMIT 1`;
        const queryCamParams = (isReloanLead && reloanRecord?.created_at)
            ? [canonicalLeadId, leadId, canonicalAppId || 0, canonicalAppId || 0, reloanRecord.created_at, reloanRecord.created_at]
            : [canonicalLeadId, leadId, canonicalAppId || 0, canonicalAppId || 0, lead.userId || 0, lead.userId || 0, canonicalAppId || 0];

        const [camRow] = await db_1.default.query(queryCamSql, queryCamParams);
        const existingCam = Array.isArray(camRow) && camRow.length > 0 ? camRow[0] : null;

        const postCamStatuses = [
            'sanction_pending',
            'sanction_sent',
            'sanction_accepted',
            'agreement_pending',
            'agreement_sent',
            'agreement_accepted',
            'agreement_signed',
            'loan_agreement_sent',
            'loan_agreement_accepted',
            'video_kyc_pending',
            'video_kyc_sent',
            'video_kyc_accepted',
            'video_kyc_approved',
            'enach_pending',
            'enach_sent',
            'enach_initiated',
            'enach_active',
            'approved',
            'sent_to_accounts',
            'sent_to_account',
            'disbursed',
            'closed'
        ];

        const effectiveStatus = (isReloanLead && reloanRecord?.status) ? normalizeWorkflowStatus(reloanRecord.status) : leadStatusNorm;

        if (['disbursed', 'closed'].includes(effectiveStatus) && (!isReloanLead || ['DISBURSED', 'CLOSED'].includes(String(reloanRecord?.status || '').toUpperCase()))) {
            return res.status(403).json({
                status: 'error',
                message: `CAM cannot be modified: Lead is already ${effectiveStatus.toUpperCase()}. All credit actions are locked.`
            });
        }

        const camValues = req.body || {};
        let loanAmountVal = Number(camValues.loanApproved ?? camValues.loanAmount ?? camValues.loanRecommended ?? camValues.loan_approved ?? camValues.approved_amount);
        const tenureVal = Number(camValues.tenure ?? camValues.tenure_days ?? camValues.tenureDays ?? camValues.tenure_in_days ?? 0);

        if (!Number.isFinite(loanAmountVal) || loanAmountVal <= 0) {
            const fallbackAmount = Number(currentLeadRow?.approved_amount || currentLeadRow?.requested_amount || lead.requestedAmount || lead.loanAmount || 0);
            if (fallbackAmount > 0) {
                loanAmountVal = fallbackAmount;
            } else {
                return res.status(400).json({
                    status: 'error',
                    message: 'Invalid loan approved amount: must be a positive number greater than 0'
                });
            }
        }
        if (loanAmountVal > 10000000) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid loan approved amount: exceeds maximum threshold'
            });
        }
        if (tenureVal < 0) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid loan tenure: cannot be negative'
            });
        }

        const disbursalDateVal = String(camValues.disbursalDate || '').trim();
        const repayDateVal = String(camValues.repayDate || '').trim();
        if (disbursalDateVal && repayDateVal) {
            const parseDate = (s) => {
                if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(s)) {
                    const [d, m, y] = s.split(/[-/]/).map(Number);
                    return new Date(y, m - 1, d);
                }
                if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(s)) {
                    const [y, m, d] = s.split(/[-/]/).map(Number);
                    return new Date(y, m - 1, d);
                }
                const d = new Date(s);
                return isNaN(d.getTime()) ? null : d;
            };
            const dDate = parseDate(disbursalDateVal);
            const rDate = parseDate(repayDateVal);
            if (dDate && rDate && rDate.getTime() < dDate.getTime()) {
                return res.status(400).json({
                    status: 'error',
                    message: `Invalid loan schedule: Repayment date (${repayDateVal}) cannot be less than disbursal date (${disbursalDateVal}).`
                });
            }
        }
        // Enforce simplified charges: Documentation charges and other charges are strictly 0.
        camValues.documentationCharges = 0;
        camValues.docCharges = 0;
        camValues.gstOnDocumentationCharges = 0;
        camValues.gstOnDocCharges = 0;
        camValues.docChargesInclusive = 0;
        camValues.documentationChargesInclusive = 0;
        camValues.otherCharges = 0;
        camValues.convenienceFee = 0;
        camValues.cfCharges = 0;
        camValues.gstOnOtherCharges = 0;
        camValues.gstOnConvenienceFee = 0;
        camValues.otherChargesInclusive = 0;
        camValues.insuranceCharges = 0;
        camValues.processingFeePercent = 10;

        let camJson = JSON.stringify(camValues);

        let validAssignedTo = null;
        if (managerId) {
            try {
                const [pu] = await db_1.default.query('SELECT id FROM panel_users WHERE id = ? LIMIT 1', [managerId]);
                if (Array.isArray(pu) && pu.length > 0) {
                    validAssignedTo = pu[0].id;
                }
            } catch (e) {}
        }

        // Upsert into cam_details as Credit/Sanction CAM
        const rawCibilIn = String(camValues.cibilScore || '');
        const cibilScore = (rawCibilIn === '-1' || rawCibilIn === '0') ? '' : rawCibilIn;
        const product = String(camValues.product || 'PERSONAL_LOAN');
        const runningOtherPaydayLoan = String(camValues.runningOtherPaydayLoan || '');
        const delayInOtherLoans = String(camValues.delayInOtherLoans || '');
        const jobStability = String(camValues.jobStability || '');
        const cityCategory = String(camValues.cityCategory || '');
        let salaryCreditDate1 = camValues.salaryCreditDate1 || null;
        let salaryCreditAmount1 = Number(camValues.salaryCreditAmount1 || 0);
        let salaryCreditDate2 = camValues.salaryCreditDate2 || null;
        let salaryCreditAmount2 = Number(camValues.salaryCreditAmount2 || 0);
        let salaryCreditDate3 = camValues.salaryCreditDate3 || null;
        let salaryCreditAmount3 = Number(camValues.salaryCreditAmount3 || 0);
        const nextPayDate = camValues.nextPayDate || null;
        let avgMedianSalary = Number(camValues.avgMedianSalary || 0);
        const salaryVariance = String(camValues.salaryVariance || '');
        let salaryOnTime = String(camValues.salaryOnTime || '');
        let appraisedSalary = Number(camValues.appraisedSalary || 0);
        const appraisedObligations = Number(camValues.appraisedObligations || 0);
        let borrowerAge = String(camValues.borrowerAge || '');

        // Fetch telecaller salary credits, age, and RM details if missing
        try {
            if (!borrowerAge || borrowerAge === '0') {
                const [uAge] = await db_1.default.query('SELECT TIMESTAMPDIFF(YEAR, date_of_birth, CURDATE()) as age FROM users WHERE id = ? LIMIT 1', [lead.userId]);
                if (Array.isArray(uAge) && uAge.length > 0 && uAge[0].age) {
                    borrowerAge = String(uAge[0].age);
                }
            }
            if (!salaryCreditAmount1 && !salaryCreditAmount2 && !salaryCreditAmount3) {
                const [scRows] = await db_1.default.query('SELECT credit_date, amount FROM salary_credits WHERE user_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 3', [lead.userId, canonicalLeadId]);
                if (Array.isArray(scRows) && scRows.length > 0) {
                    if (scRows[0]) { salaryCreditDate1 = salaryCreditDate1 || scRows[0].credit_date; salaryCreditAmount1 = Number(scRows[0].amount) || 0; }
                    if (scRows[1]) { salaryCreditDate2 = salaryCreditDate2 || scRows[1].credit_date; salaryCreditAmount2 = Number(scRows[1].amount) || 0; }
                    if (scRows[2]) { salaryCreditDate3 = salaryCreditDate3 || scRows[2].credit_date; salaryCreditAmount3 = Number(scRows[2].amount) || 0; }
                }
            }
            if (!salaryOnTime) {
                const [tdRows] = await db_1.default.query('SELECT salary_on_time, delay_in_other_loans FROM telecaller_details WHERE user_id = ? LIMIT 1', [lead.userId]);
                if (Array.isArray(tdRows) && tdRows.length > 0) {
                    if (tdRows[0].salary_on_time) salaryOnTime = tdRows[0].salary_on_time;
                }
            }
            if (avgMedianSalary <= 0) {
                const scList = [salaryCreditAmount1, salaryCreditAmount2, salaryCreditAmount3].filter(v => v > 0);
                if (scList.length > 0) avgMedianSalary = Math.round(scList.reduce((a, b) => a + b, 0) / scList.length);
            }
            if (appraisedSalary <= 0) appraisedSalary = avgMedianSalary;
        } catch (enrichErr) {
            console.warn('[saveCam] enrich warning:', enrichErr.message);
        }

        // Authoritative resolution of monthly income across panel
        const resolvedIncome = avgMedianSalary > 0
            ? avgMedianSalary
            : (appraisedSalary > 0 ? appraisedSalary : (salaryCreditAmount1 > 0 ? salaryCreditAmount1 : Number(camValues.monthly_income || camValues.salary || 0)));

        const notesPrefix = camValues.notes || camValues.remark || 'CAM Details Saved';
        const notesWithCam = `${notesPrefix}\n[CAM_DATA]${camJson}[/CAM_DATA]`;

        // Sync leads table (CAM Save) including authoritative monthly_income
        await db_1.default.query(`
          UPDATE leads
          SET
            status = CASE WHEN UPPER(status) IN ('DISBURSED', 'CLOSED', 'REJECTED', 'LOAN_REJECT', 'SENT_TO_ACCOUNTS') THEN status ELSE 'CAM_SAVED' END,
            approved_amount = CASE WHEN ? > 0 THEN ? ELSE approved_amount END,
            monthly_income = CASE WHEN ? > 0 THEN ? ELSE monthly_income END,
            notes = ?,
            credit_assigned_to = COALESCE(credit_assigned_to, ?),
            credit_manager_id = COALESCE(credit_manager_id, ?),
            updated_at = NOW()
          WHERE (id = ? OR lead_number = ? OR (id = 0 AND ? = '' AND user_id = ?))
            AND (? = 1 OR UPPER(status) NOT IN ('DISBURSED', 'CLOSED'))
        `, [
            loanAmountVal,
            loanAmountVal,
            resolvedIncome,
            resolvedIncome,
            notesWithCam,
            validAssignedTo,
            validAssignedTo,
            lead.id || lead.applicationId || leadId,
            canonicalLeadId,
            canonicalLeadId,
            lead.userId,
            isReloanLead ? 1 : 0
        ]);

        // Sync users table monthly_income so applicant profile is in lockstep with CAM
        if (resolvedIncome > 0 && lead.userId) {
            try {
                await db_1.default.query(
                    `UPDATE users SET monthly_income = ?, updated_at = NOW() WHERE id = ?`,
                    [resolvedIncome, lead.userId]
                );
            } catch (uErr) {
                console.warn('[saveCam] users monthly_income update warning:', uErr.message);
            }
        }

        // Sync salary_credits table with authoritative monthly credits
        if ((salaryCreditAmount1 > 0 || salaryCreditAmount2 > 0 || salaryCreditAmount3 > 0 || resolvedIncome > 0) && (lead.userId || canonicalAppId)) {
            try {
                await db_1.default.query(
                    `DELETE FROM salary_credits WHERE (lead_id = ? AND ? > 0) OR (user_id = ? AND ? > 0)`,
                    [canonicalAppId || 0, canonicalAppId || 0, lead.userId || 0, lead.userId || 0]
                );
                const creditsToInsert = [
                    { date: salaryCreditDate1, amount: salaryCreditAmount1 || resolvedIncome },
                    { date: salaryCreditDate2, amount: salaryCreditAmount2 || resolvedIncome },
                    { date: salaryCreditDate3, amount: salaryCreditAmount3 || resolvedIncome }
                ].filter(c => c.amount > 0);

                for (const c of creditsToInsert) {
                    await db_1.default.query(
                        `INSERT INTO salary_credits (lead_id, user_id, credit_date, amount, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())`,
                        [canonicalAppId || 0, lead.userId || 0, c.date || '', c.amount]
                    );
                }
            } catch (scErr) {
                console.warn('[saveCam] salary_credits sync warning:', scErr.message);
            }
        }

        const endUse = String(camValues.endUse || '');
        const eligibleForPercent = String(camValues.eligibleForPercent || '');
        const eligibleLoan = Number(camValues.eligibleLoan || 0);
        const loanAmount = loanAmountVal > 0 ? loanAmountVal : Number(camValues.loanAmount || 0);
        const loanApproved = loanAmount;
        const loanRecommended = Number(camValues.loanRecommended || loanAmount);
        const finalFoirPercent = String(camValues.finalFoirPercent || '');
        const foirEnhancedByPercent = String(camValues.foirEnhancedByPercent || '');
        const adminFee = Number(camValues.adminFee || 0);
        const roiDailyPercent = Number(camValues.roiDailyPercent ?? camValues.roiDaily ?? camValues.roi_daily_percent ?? 1) > 0 ? Number(camValues.roiDailyPercent ?? camValues.roiDaily ?? camValues.roi_daily_percent ?? 1) : 1;
        const roiPercent = String(camValues.roiPercent || `${roiDailyPercent}%`);
        const penalRoi = String(camValues.penalRoi || '');
        const riskProfile = String(camValues.riskProfile || '');
        let tenureDays = tenureVal || Number(camValues.tenure ?? camValues.tenure_days ?? camValues.tenureDays ?? 0);
        if (tenureDays <= 0 && disbursalDateVal && repayDateVal) {
            const parseDate = (s) => {
                if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(s)) {
                    const [d, m, y] = s.split(/[-/]/).map(Number);
                    return new Date(y, m - 1, d);
                }
                if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(s)) {
                    const [y, m, d] = s.split(/[-/]/).map(Number);
                    return new Date(y, m - 1, d);
                }
                const d = new Date(s);
                return isNaN(d.getTime()) ? null : d;
            };
            const dD = parseDate(disbursalDateVal);
            const rD = parseDate(repayDateVal);
            if (dD && rD) {
                const diff = Math.round((rD.getTime() - dD.getTime()) / (1000 * 3600 * 24));
                if (diff > 0) tenureDays = diff;
            }
        }
        if (tenureDays <= 0) {
            tenureDays = 30; // Clean default fallback tenure
        }
        const disbursalDate = String(camValues.disbursalDate || '');
        const repayDate = repayDateVal;
        const documentationCharges = 0;
        const gstOnDocumentationCharges = 0;
        const otherCharges = 0;
        const gstOnOtherCharges = 0;
        const insuranceCharges = 0;

        const calculatedInterest = (loanAmount > 0 && roiDailyPercent > 0 && tenureDays > 0)
            ? Number((loanAmount * (roiDailyPercent / 100) * tenureDays).toFixed(2))
            : Number(camValues.interestAmount || 0);

        const aprCalc = (0, calculateLoanApr)({
            loanAmount,
            roiDailyPercent,
            tenureDays,
            processingFee: Number(camValues.processingFee) > 0 ? Number(camValues.processingFee) : undefined,
            processingFeePercent: 10,
            gstOnProcessingFee: Number(camValues.gstOnProcessingFee) > 0 ? Number(camValues.gstOnProcessingFee) : undefined,
            documentationCharges: 0,
            gstOnDocumentationCharges: 0,
            otherCharges: 0,
            gstOnOtherCharges: 0,
            insuranceCharges: 0,
            interestAmount: calculatedInterest,
            disbursalDate,
            repayDate,
            repaymentFrequency: String(camValues.repaymentFrequency || 'Bullet'),
            repaymentSchedule: camValues.repaymentSchedule
        });

        const processingFeePercent = aprCalc.validated.processingFeePercent;
        const processingFee = aprCalc.validated.processingFee;
        const gstOnProcessingFee = aprCalc.validated.gstOnProcessingFee;
        const totalCharges = aprCalc.validated.totalUpfrontCharges;
        const totalDeductions = totalCharges;
        const netDisbursedAmount = aprCalc.validated.netDisbursedAmount;
        const interestAmount = aprCalc.validated.interestAmount;
        const totalAmountPayable = aprCalc.validated.totalAmountPayable;
        const aprPercent = aprCalc.aprPercent;
        const repaymentFrequency = aprCalc.validated.repaymentFrequency;
        const remark = String(camValues.remark || '');

        // Synchronize camValues object with validated calculations before serialization
        camValues.processingFee = String(processingFee);
        camValues.gstOnProcessingFee = String(gstOnProcessingFee);
        camValues.totalCharges = String(totalCharges);
        camValues.totalDeductions = String(totalDeductions);
        camValues.netDisbursedAmount = String(netDisbursedAmount);
        camValues.interestAmount = String(interestAmount);
        camValues.totalAmountPayable = String(totalAmountPayable);
        camValues.repayAmount = String(totalAmountPayable);
        camJson = JSON.stringify(camValues);

        if (existingCam) {
            await db_1.default.query(`UPDATE cam_details SET
                lead_id = ?, application_id = ?, cibil_score = ?, product = ?, running_other_payday_loan = ?, delay_in_other_loans = ?,
                job_stability = ?, city_category = ?, salary_credit_date_1 = ?, salary_credit_amount_1 = ?, salary_credit_date_2 = ?,
                salary_credit_amount_2 = ?, salary_credit_date_3 = ?, salary_credit_amount_3 = ?, next_pay_date = ?, avg_median_salary = ?,
                salary_variance = ?, salary_on_time = ?, appraised_salary = ?, appraised_obligations = ?, borrower_age = ?,
                end_use = ?, eligible_for_percent = ?, eligible_loan = ?, loan_amount = ?, loan_approved = ?,
                loan_recommended = ?, final_foir_percent = ?, foir_enhanced_by_percent = ?, admin_fee = ?, roi_daily_percent = ?,
                roi_percent = ?, penal_roi = ?, documentation_charges = ?, other_charges = ?, insurance_charges = ?,
                risk_profile = ?, tenure_days = ?, disbursal_date = ?, repay_date = ?, interest_amount = ?,
                processing_fee = ?, processing_fee_percent = ?, gst_on_processing_fee = ?, total_charges = ?, total_deductions = ?,
                net_disbursed_amount = ?, total_amount_payable = ?, apr_percent = ?, repayment_frequency = ?, remark = ?,
                cam_data_json = ?, initial_credit_cam_json = ?, cam_owner = 'SANCTION', updated_at = NOW()
              WHERE id = ?`, [
                canonicalLeadId, canonicalAppId, cibilScore, product, runningOtherPaydayLoan, delayInOtherLoans,
                jobStability, cityCategory, salaryCreditDate1, salaryCreditAmount1, salaryCreditDate2,
                salaryCreditAmount2, salaryCreditDate3, salaryCreditAmount3, nextPayDate, avgMedianSalary,
                salaryVariance, salaryOnTime, appraisedSalary, appraisedObligations, borrowerAge,
                endUse, eligibleForPercent, eligibleLoan, loanAmount, loanApproved,
                loanRecommended, finalFoirPercent, foirEnhancedByPercent, adminFee, roiDailyPercent,
                roiPercent, penalRoi, documentationCharges, otherCharges, insuranceCharges,
                riskProfile, tenureDays, disbursalDate, repayDate, interestAmount,
                processingFee, processingFeePercent, gstOnProcessingFee, totalCharges, totalDeductions,
                netDisbursedAmount, totalAmountPayable, aprPercent, repaymentFrequency, remark,
                camJson, camJson, existingCam.id
            ]);
        } else {
            await db_1.default.query(`INSERT INTO cam_details (
                user_id, lead_id, application_id, cibil_score, product, running_other_payday_loan,
                delay_in_other_loans, job_stability, city_category, salary_credit_date_1, salary_credit_amount_1,
                salary_credit_date_2, salary_credit_amount_2, salary_credit_date_3, salary_credit_amount_3,
                next_pay_date, avg_median_salary, salary_variance, salary_on_time, appraised_salary,
                appraised_obligations, borrower_age, end_use, eligible_for_percent, eligible_loan, loan_amount,
                loan_approved, loan_recommended, final_foir_percent, foir_enhanced_by_percent, admin_fee,
                roi_daily_percent, roi_percent, penal_roi, documentation_charges, other_charges, insurance_charges,
                risk_profile, tenure_days, disbursal_date, repay_date, interest_amount, processing_fee,
                processing_fee_percent, gst_on_processing_fee, total_charges, total_deductions, net_disbursed_amount,
                total_amount_payable, apr_percent, repayment_frequency, remark, cam_data_json, initial_credit_cam_json,
                cam_owner, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SANCTION', NOW(), NOW())`, [
                lead.userId, canonicalLeadId, canonicalAppId, cibilScore, product, runningOtherPaydayLoan,
                delayInOtherLoans, jobStability, cityCategory, salaryCreditDate1, salaryCreditAmount1,
                salaryCreditDate2, salaryCreditAmount2, salaryCreditDate3, salaryCreditAmount3,
                nextPayDate, avgMedianSalary, salaryVariance, salaryOnTime, appraisedSalary,
                appraisedObligations, borrowerAge, endUse, eligibleForPercent, eligibleLoan, loanAmount,
                loanApproved, loanRecommended, finalFoirPercent, foirEnhancedByPercent, adminFee,
                roiDailyPercent, roiPercent, penalRoi, documentationCharges, otherCharges, insuranceCharges,
                riskProfile, tenureDays, disbursalDate, repayDate, interestAmount, processingFee,
                processingFeePercent, gstOnProcessingFee, totalCharges, totalDeductions, netDisbursedAmount,
                totalAmountPayable, aprPercent, repaymentFrequency, remark, camJson, camJson
            ]);
        }

        // Sync leads table financial columns with saved CAM
        try {
            await db_1.default.query(`
                UPDATE leads
                SET
                    approved_amount = ?,
                    disbursed_amount = ?,
                    tenure_days = ?,
                    roi = ?,
                    processing_fee = ?,
                    repayment_amount = ?,
                    current_stage = 'SANCTION',
                    updated_at = NOW()
                WHERE (id = ? OR lead_number = ? OR (id = 0 AND ? = '' AND user_id = ?))
            `, [
                loanApproved,
                netDisbursedAmount,
                tenureDays,
                roiDailyPercent,
                processingFee,
                totalAmountPayable,
                lead.id || lead.applicationId || leadId,
                canonicalLeadId,
                canonicalLeadId,
                lead.userId
            ]);
        } catch (lSyncErr) {
            console.warn('[saveCreditManagerCam] leads sync note:', lSyncErr.message);
        }

        // Sync reloans table if this is a reloan lead
        if (isReloanLead) {
            try {
                await db_1.default.query(`
                    UPDATE reloans 
                    SET approved_amount = ?, tenure_days = ?, status = 'CAM_SAVED', current_stage = 'CAM_SAVED', updated_at = NOW()
                    WHERE lead_id = ? OR reloan_number = ? OR id = (SELECT current_reloan_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1)
                `, [loanAmountVal, tenureDays, lead.id || lead.applicationId || leadId, canonicalLeadId, lead.id || lead.applicationId || leadId, canonicalLeadId]);
            } catch (rErr) {
                console.warn('[saveCreditManagerCam reloan sync]:', rErr.message);
            }
        }

        // Audit log
        try {
            await db_1.default.query(`
                INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, approved_amount, remarks, created_at)
                VALUES (?, ?, ?, 'CAM_SAVED', ?, ?, NOW())
            `, [
                Number(lead.applicationId || lead.id || leadId) || 1,
                managerId,
                managerName,
                loanAmountVal,
                `Initial Credit CAM saved. Approved Loan: ₹${loanAmountVal.toLocaleString('en-IN')}, Tenure: ${tenureDays} days.`
            ]);
        } catch {}

        if (req.user && String(req.user.role || '').toUpperCase().includes('SANCTION')) {
            await (0, sanctionRoleHelper_1.recordSanctionWorkActivity)(
                db_1.default,
                Number(lead.applicationId || lead.id || currentLeadRow?.id || 0),
                req.user,
                'CAM_SAVED',
                `CAM saved by ${managerName} (Approved: ₹${loanAmountVal.toLocaleString('en-IN')}, Tenure: ${tenureDays} days)`
            );
        }

        try {
            const targetSanctionLeadId = Number(lead.applicationId || lead.id || currentLeadRow?.id || 0) || canonicalLeadId;
            if (targetSanctionLeadId) {
                await autoAssignLeadToSanction(targetSanctionLeadId);
            }
        } catch {}

        res.status(200).json({
            status: 'success',
            message: 'CAM and salary assessment saved successfully in database (CAM_SAVED)',
            data: {
                workflowStatus: 'cam_saved',
                caseStatus: 'CAM_SAVED',
                camOwner: 'CREDIT',
                isCamSaved: true, cam_saved: true, status: 'CAM_SAVED',
                monthly_income: resolvedIncome,
                avg_median_salary: avgMedianSalary,
                appraised_salary: appraisedSalary,
                salary_credits: [
                    { date: salaryCreditDate1, amount: salaryCreditAmount1 },
                    { date: salaryCreditDate2, amount: salaryCreditAmount2 },
                    { date: salaryCreditDate3, amount: salaryCreditAmount3 }
                ]
            }
        });
    } catch (error) {
        console.error('Error saving CAM in credit manager workflow:', error);
        res.status(500).json({
            status: 'error',
            message: error.message || 'Failed to save CAM'
        });
    }
};
exports.saveCreditManagerCam = saveCreditManagerCam;
/**
 * Log Credit Manager site activity.
 */
const logSiteActivity = async (req, res) => {
    try {
        const { action, details, officerName, leadId } = req.body;
        if (!action) {
            res.status(400).json({
                status: 'error',
                message: 'Action is required'
            });
            return;
        }

        // Drop noisy click-tracking events to prevent MySQL connection starvation under 300+ concurrent staff
        if (action === 'CLICKED_ACTION' || (typeof details === 'string' && details.startsWith('Officer clicked'))) {
            return res.status(200).json({ status: 'success', message: 'Activity acknowledged' });
        }
        const name = officerName ||
            req.user?.name ||
            'Credit Manager';
        let numericLeadId = null;
        if (leadId) {
            try {
                const context = await (0, exports.resolveLeadContext)(leadId);
                numericLeadId = context?.id || null;
            } catch {
                const numMatch = String(leadId).match(/\d+/);
                numericLeadId = numMatch ? Number(numMatch[0]) : null;
            }
        }
        /**
         * Insert activity log into credit_panel_logs
         */
        try {
            await db_1.default.query(`
            INSERT INTO credit_panel_logs
            (
              lead_id,
              panel_user_id,
              user_name,
              action,
              remarks,
              created_at
            )
            VALUES (?, ?, ?, ?, ?, NOW())
          `, [
                numericLeadId,
                req.user?.id || req.user?.managerId || null,
                name,
                action,
                details || `${action} by ${name}`
            ]);
        } catch (logErr) {
            console.warn('[logSiteActivity] Error logging to credit_panel_logs:', logErr.message);
        }
        res.status(200).json({
            status: 'success',
            message: 'Activity logged to credit_panel_logs'
        });
    }
    catch (error) {
        console.error('Error logging site activity:', error);
        res.status(500).json({
            status: 'error',
            message: 'Failed to log activity'
        });
    }
};
exports.logSiteActivity = logSiteActivity;

// ── MULTI-USER ASSIGNMENT & CLAIM-NEXT CONTROLLERS ──

const getReverseGeocode = async (req, res) => {
    try {
        const lat = req.query.lat || req.params.lat;
        const lng = req.query.lng || req.params.lng;
        if (!lat || !lng || lat === '-' || lng === '-' || isNaN(Number(lat)) || isNaN(Number(lng))) {
            return res.status(200).json({
                success: false,
                message: 'Coordinates not available or invalid'
            });
        }
        const cacheKey = `${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`;
        if (!global.crmGeocodeCache) {
            global.crmGeocodeCache = new Map();
        }
        if (global.crmGeocodeCache.has(cacheKey)) {
            return res.status(200).json({
                success: true,
                data: global.crmGeocodeCache.get(cacheKey)
            });
        }

        const bApiId = process.env.IDSPAY_API_ID || process.env.PENNY_API_ID || 'APIDDBCA70';
        const bApiKey = process.env.IDSPAY_API_KEY || process.env.PENNY_API_KEY || '6d35e61b-e81b-4853-a92d-11a2e6dc21b4';
        const bTokenId = process.env.IDSPAY_TOKEN_ID || process.env.PENNY_TOKEN_ID || 'D9GfSaT7IUTQ41t8vVXfFnGXLIHlrVOf';
        const leadRef = req.query.leadId ? `LEAD-${String(req.query.leadId).replace(/[^0-9]/g, '')}` : `GEO_${Date.now()}`;

        let data = null;
        // Priority 1: Bharat API proxy reverse geocoding
        try {
            const bUrl = 'https://brown-goldfish-546701.hostingersite.com/reverse';
            const bRes = await fetch(bUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    api_id: bApiId,
                    api_key: bApiKey,
                    token_id: bTokenId,
                    lat: Number(lat),
                    lon: Number(lng),
                    client_ref_num: leadRef
                })
            });
            if (bRes.ok) {
                const bJson = await bRes.json();
                if (bJson && (bJson.display_name || bJson.address)) {
                    data = bJson;
                }
            }
        } catch (bErr) {
            console.warn('[ReverseGeocode] Bharat API reverse geocoding note:', bErr.message);
        }

        // Priority 2: Fallback to Nominatim OSM
        if (!data) {
            const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`;
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'FriendlySalaryCRM/1.0 (support@friendlysalary.in)',
                    'Accept': 'application/json'
                }
            });
            if (response.ok) {
                data = await response.json();
            }
        }

        if (!data) {
            return res.status(200).json({
                success: false,
                message: 'Reverse geocode service temporarily unavailable'
            });
        }

        const addr = data.address || {};
        const result = {
            displayName: data.display_name || `${addr.city || addr.town || 'Delhi'}, ${addr.state || 'Delhi'}, India`,
            class: data.class || 'highway',
            type: data.type || 'tertiary',
            road: addr.road || addr.street || addr.pedestrian || 'road',
            suburb: addr.suburb || addr.neighbourhood || addr.residential || addr.subdistrict || addr.locality || 'Sarita Vihar',
            cityDistrict: addr.city_district || addr.district || addr.county || 'Central',
            city: addr.city || addr.town || addr.village || 'Delhi',
            stateDistrict: addr.state_district || addr.district || 'South East Delhi',
            state: addr.state || 'Delhi',
            postcode: addr.postcode || addr.postal_code || '110044',
            country: addr.country ? `${addr.country} (${(addr.country_code || 'IN').toUpperCase()})` : 'India (IN)'
        };
        global.crmGeocodeCache.set(cacheKey, result);
        return res.status(200).json({
            success: true,
            data: result
        });
    } catch (err) {
        console.error('Reverse Geocode Error:', err.message);
        return res.status(200).json({
            success: false,
            message: err.message || 'Failed to reverse geocode coordinates'
        });
    }
};
exports.getReverseGeocode = getReverseGeocode;

/**
 * Capture Requester IP and Reverse Geocoding at Reloan Time
 * Hit requester IP (https://brown-goldfish-546701.hostingersite.com/check)
 * and reverse geocoding (https://brown-goldfish-546701.hostingersite.com/reverse)
 */
const syncReloanLocation = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || req.body?.leadId || '').trim();
        const leadRef = leadId ? `LEAD-${String(leadId).replace(/[^0-9]/g, '')}` : `RELOAN_${Date.now()}`;
        const bApiId = process.env.IDSPAY_API_ID || process.env.PENNY_API_ID || 'APIDDBCA70';
        const bApiKey = process.env.IDSPAY_API_KEY || process.env.PENNY_API_KEY || '6d35e61b-e81b-4853-a92d-11a2e6dc21b4';
        const bTokenId = process.env.IDSPAY_TOKEN_ID || process.env.PENNY_TOKEN_ID || 'D9GfSaT7IUTQ41t8vVXfFnGXLIHlrVOf';

        // 1. Fetch IP & approximate location from Bharat API /check
        let ipData = {};
        try {
            const checkRes = await fetch('https://brown-goldfish-546701.hostingersite.com/check', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    api_id: bApiId,
                    api_key: bApiKey,
                    token_id: bTokenId,
                    client_ref_num: leadRef
                })
            });
            if (checkRes.ok) {
                ipData = await checkRes.json();
            }
        } catch (cErr) {
            console.warn('[syncReloanLocation] /check note:', cErr.message);
        }

        const ip = ipData.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || null;
        let lat = ipData.latitude ? Number(ipData.latitude) : null;
        let lon = ipData.longitude ? Number(ipData.longitude) : null;
        let reverseAddr = null;

        // 2. Fetch reverse geocoding if lat/lon available
        if (lat && lon) {
            try {
                const revRes = await fetch('https://brown-goldfish-546701.hostingersite.com/reverse', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        api_id: bApiId,
                        api_key: bApiKey,
                        token_id: bTokenId,
                        lat,
                        lon,
                        client_ref_num: leadRef
                    })
                });
                if (revRes.ok) {
                    reverseAddr = await revRes.json();
                }
            } catch (rErr) {
                console.warn('[syncReloanLocation] /reverse note:', rErr.message);
            }
        }

        // 3. Update database if leadId provided
        if (leadId && (ip || lat)) {
            const numericId = parseInt(String(leadId).replace(/\D/g, ''), 10) || 0;
            if (numericId > 0) {
                try {
                    await db_1.default.query(
                        `UPDATE users 
                         SET ip_address = COALESCE(?, ip_address), 
                             latitude = COALESCE(?, latitude), 
                             longitude = COALESCE(?, longitude)
                         WHERE id = (SELECT user_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1)`,
                        [ip, lat, lon, numericId, leadId]
                    );
                } catch (uErr) {
                    console.warn('[syncReloanLocation] users update note:', uErr.message);
                }
            }
        }

        return res.status(200).json({
            status: 'success',
            data: {
                ip,
                latitude: lat,
                longitude: lon,
                city: ipData.city || null,
                region: ipData.region_name || null,
                reverse: reverseAddr
            }
        });
    } catch (err) {
        console.error('syncReloanLocation error:', err);
        return res.status(500).json({ status: 'error', message: err.message });
    }
};
exports.syncReloanLocation = syncReloanLocation;

const claimNextCreditLead = async (req, res) => {
    try {
        const uId = Number(req.user?.managerId || req.user?.id || req.body?.officerId || req.body?.userId || req.body?.underwriterId);
        if (!uId) {
            return res.status(401).json({ status: "error", message: "Unauthorized - Underwriter ID missing" });
        }
        const userContext = req.user || { id: uId, name: req.body?.officerName || 'Credit Manager', role: 'CREDIT' };
        const result = await claimNextLead(uId, "CREDIT", userContext);
        return res.status(200).json(result);
    } catch (err) {
        console.error("Credit Claim Next Lead Error:", err);
        return res.status(err.status || 500).json({
            status: "error",
            message: err.message || "Failed to claim next lead in Credit queue"
        });
    }
};
exports.claimNextCreditLead = claimNextCreditLead;

const reassignCreditLead = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ status: "error", message: "Unauthorized - Authentication required" });
        }
        const { leadId, toUserId, reason } = req.body;
        if (!leadId || !toUserId) {
            return res.status(400).json({ status: "error", message: "leadId and toUserId are required" });
        }
        const userContext = req.user;
        const result = await reassignLead(leadId, toUserId, "CREDIT", userContext, reason);
        return res.status(200).json(result);
    } catch (err) {
        console.error("Credit Reassign Lead Error:", err);
        return res.status(500).json({ status: "error", message: err.message });
    }
};
exports.reassignCreditLead = reassignCreditLead;

const bulkReassignCreditLeads = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ status: "error", message: "Unauthorized - Authentication required" });
        }
        const { leadIds, toUserId, reason } = req.body;
        if (!leadIds || !Array.isArray(leadIds) || !toUserId) {
            return res.status(400).json({ status: "error", message: "leadIds array and toUserId are required" });
        }
        const userContext = req.user;
        const result = await bulkReassignLeads(leadIds, toUserId, "CREDIT", userContext, reason);
        return res.status(200).json(result);
    } catch (err) {
        console.error("Credit Bulk Reassign Error:", err);
        return res.status(500).json({ status: "error", message: err.message });
    }
};
exports.bulkReassignCreditLeads = bulkReassignCreditLeads;

const listCreditUnderwriters = async (req, res) => {
    try {
        const underwriters = await getOfficersWithWorkload("CREDIT");
        return res.status(200).json({ status: "success", count: underwriters.length, underwriters, data: underwriters });
    } catch (err) {
        console.error("List Underwriters Error:", err);
        return res.status(500).json({ status: "error", message: err.message });
    }
};
exports.listCreditUnderwriters = listCreditUnderwriters;

const getCreditAssignmentHistory = async (req, res) => {
    try {
        const leadId = req.params.leadId || req.params.id;
        const history = await getAssignmentHistory(leadId);
        return res.status(200).json({ status: "success", count: history.length, history, data: history });
    } catch (err) {
        console.error("Get Credit Assignment History Error:", err);
        return res.status(500).json({ status: "error", message: err.message });
    }
};
exports.getCreditAssignmentHistory = getCreditAssignmentHistory;

/**
 * Return all active Credit Managers / Underwriters for reassignment dropdown
 */
const getCreditManagersList = async (req, res) => {
    try {
        const [managers] = await db_1.default.query(
            "SELECT id, name, email, phone, role, status FROM panel_users WHERE (role = 'CREDIT' OR role = 'ADMIN') AND status = 'ACTIVE' ORDER BY name ASC"
        );
        return res.status(200).json({
            status: "success",
            count: managers.length,
            managers: managers,
            data: managers,
            underwriters: managers
        });
    } catch (err) {
        console.error("Get Credit Managers Error:", err);
        return res.status(500).json({ status: "error", message: err.message });
    }
};
exports.getCreditManagersList = getCreditManagersList;

/**
 * Reassign a lead to a chosen Credit Manager, log in credit_panel_logs & panel_logs, and return updated info
 */
const assignCreditManagerLead = async (req, res) => {
    try {
        const rawLeadId = req.params.leadId || req.body.leadId || req.body.lead_id;
        const targetUserId = req.body.creditManagerId || req.body.toUserId || req.body.userId;
        const remarks = req.body.remarks || req.body.reason || "";
        const actorUser = req.user || req.body.currentUser || { id: 1, name: req.body.adminName || "Credit Manager" };

        if (!rawLeadId || !targetUserId) {
            return res.status(400).json({ status: "error", message: "leadId and creditManagerId/toUserId are required" });
        }

        // Validate target credit manager
        const [targetRows] = await db_1.default.query(
            "SELECT id, name, email, role FROM panel_users WHERE id = ? AND (role = 'CREDIT' OR role = 'ADMIN') AND status = 'ACTIVE' LIMIT 1",
            [targetUserId]
        );
        if (!Array.isArray(targetRows) || targetRows.length === 0) {
            return res.status(404).json({ status: "error", message: "Target Credit Manager not found or inactive" });
        }
        const targetManager = targetRows[0];

        // Resolve lead record
        const [leadRows] = await db_1.default.query(
            "SELECT id, lead_number, application_no, credit_assigned_to, credit_manager_id FROM leads WHERE id = ? OR lead_number = ? OR application_no = ? LIMIT 1",
            [rawLeadId, rawLeadId, rawLeadId]
        );
        if (!Array.isArray(leadRows) || leadRows.length === 0) {
            return res.status(404).json({ status: "error", message: "Lead not found" });
        }
        const lead = leadRows[0];

        // Update leads table
        await db_1.default.query(`
            UPDATE leads
            SET current_stage = 'CREDIT',
                credit_assigned_to = ?,
                credit_manager_id = ?,
                reviewed_by = ?,
                credit_assigned_at = NOW(),
                updated_at = NOW()
            WHERE id = ?
        `, [targetManager.id, targetManager.id, targetManager.name, lead.id]);

        // Insert into credit_panel_logs
        try {
            await db_1.default.query(`
                INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at)
                VALUES (?, ?, ?, 'REASSIGN_CREDIT_OFFICER', ?, NOW())
            `, [
                lead.id,
                actorUser.id || 1,
                actorUser.name || 'Credit Manager',
                remarks || `Reassigned lead to ${targetManager.name}`
            ]);
        } catch (logErr) {
            console.warn('[assignCreditManagerLead credit_panel_logs]:', logErr.message);
        }

        // Insert into panel_logs
        try {
            await db_1.default.query(`
                INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at)
                VALUES (?, ?, 'CREDIT', ?, 'REASSIGN_CREDIT_OFFICER', ?, NOW())
            `, [
                lead.id,
                actorUser.id || 1,
                actorUser.name || 'Credit Manager',
                remarks || `Reassigned lead to ${targetManager.name}`
            ]);
        } catch (pLogErr) {
            console.warn('[assignCreditManagerLead panel_logs]:', pLogErr.message);
        }

        // Also update lead_assignment_history if available
        try {
            await db_1.default.query(`
                UPDATE lead_assignment_history
                SET status = 'REASSIGNED'
                WHERE lead_pk = ? AND stage = 'CREDIT' AND status = 'ASSIGNED'
            `, [lead.id]);

            const canonicalLeadId = lead.lead_number || lead.application_no || `FL-LEAD-${String(lead.id).padStart(4, "0")}`;
            await db_1.default.query(`
                INSERT INTO lead_assignment_history
                  (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
                VALUES
                  (?, ?, ?, ?, ?, 'CREDIT', NOW(), 'MANUAL_REASSIGN', ?, ?, 'ASSIGNED', ?, NOW())
            `, [
                canonicalLeadId,
                lead.id,
                targetManager.id,
                targetManager.name,
                targetManager.email,
                actorUser.id || 1,
                actorUser.name || 'Credit Manager',
                remarks || `Reassigned lead to ${targetManager.name}`
            ]);
        } catch (lahErr) {
            console.warn('[assignCreditManagerLead lead_assignment_history]:', lahErr.message);
        }

        return res.status(200).json({
            status: "success",
            message: `Lead successfully reassigned to ${targetManager.name}`,
            data: {
                leadId: lead.id,
                leadNumber: lead.lead_number,
                creditManagerId: targetManager.id,
                creditManagerName: targetManager.name,
                creditOfficerName: targetManager.name
            }
        });
    } catch (err) {
        console.error("Assign Credit Manager Error:", err);
        return res.status(500).json({ status: "error", message: err.message });
    }
};
exports.assignCreditManagerLead = assignCreditManagerLead;

/**
 * Return active Sanction Officers & Sanction Head for Joti Jaipal's assignment/filter dropdowns
 */
const getSanctionOfficersList = async (req, res) => {
    try {
        let rows = [];
        try {
            const [pRows] = await db_1.default.query(
                `SELECT pu.id, pu.name, pu.email, pu.phone, pu.role, pu.status, pu.branch_id, pu.is_universal, b.name AS branch_name
                 FROM panel_users pu
                 LEFT JOIN branches b ON b.id = pu.branch_id
                 WHERE UPPER(COALESCE(pu.role, '')) LIKE '%SANCTION%' AND UPPER(COALESCE(pu.status, 'ACTIVE')) = 'ACTIVE'
                 ORDER BY (UPPER(COALESCE(pu.role, '')) = 'SANCTION_HEAD') DESC, pu.name ASC`
            );
            rows = Array.isArray(pRows) ? pRows : [];
        } catch {
            const [pRows] = await db_1.default.query(
                `SELECT id, name, email, phone, role, status, branch_id
                 FROM panel_users
                 WHERE UPPER(COALESCE(role, '')) LIKE '%SANCTION%' AND UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE'
                 ORDER BY name ASC`
            );
            rows = Array.isArray(pRows) ? pRows : [];
        }
        const officers = rows
            .filter(u => {
                const em = String(u.email || '').trim().toLowerCase();
                const nm = String(u.name || '').trim().toLowerCase();
                if (['sanction@friendlysalary.com', 'sanction.officer@friendlysalary.com'].includes(em)) return false;
                if (['sanction authority', 'sanction officer', 'sanction desk', 'sanction manager'].includes(nm)) return false;
                return true;
            })
            .map(u => {
                const isHead = (0, sanctionRoleHelper_1.isSanctionHeadIdentity)(u.id, u.name, u.email, u.role);
                return {
                    ...u,
                    role: isHead ? 'SANCTION_HEAD' : u.role,
                    isSanctionHead: isHead,
                    branch_name: isHead ? null : (u.branch_name || null)
                };
            });
        return res.status(200).json({ status: 'success', count: officers.length, officers, data: officers });
    } catch (err) {
        console.error('Get Sanction Officers Error:', err);
        return res.status(500).json({ status: 'error', message: err.message });
    }
};
exports.getSanctionOfficersList = getSanctionOfficersList;

/**
 * Fetch previous loans and repayment track record for reloan / repeat customer
 */
const getCustomerReloanHistory = async (req, res) => {
    try {
        const leadId = req.params.leadId || req.params.id;
        const lead = await (0, exports.resolveLeadContext)(leadId);
        if (!lead) {
            return res.status(404).json({ status: "error", message: "Lead not found" });
        }

        const [lRows] = await db_1.default.query(
            `SELECT mobile, name, email, is_reloan, reloan_cycle, loan_purpose FROM leads WHERE id = ? OR lead_number = ? LIMIT 1`,
            [lead.id || lead.applicationId, lead.leadId || leadId]
        );
        const lData = lRows[0] || {};
        const mobile = lData.mobile || lead.mobile || '';
        const name = lData.name || lead.name || '';
        const email = lData.email || lead.email || '';

        let previousLoans = [];
        const currentLoanId = String(lead.loan_id || lData.loan_id || '').trim();
        const currentLeadNumber = String(lead.leadId || lead.lead_number || lData.lead_number || '').trim();
        const currentAppId = String(lead.applicationId || lead.id || '').trim();
        const excludedIds = [
            currentLoanId,
            currentLeadNumber,
            `LN-${currentAppId}`,
            `LN-${currentLeadNumber}`,
            `LN-LEAD-${currentAppId}`,
            `LN-LEAD-${currentLeadNumber}`,
            currentAppId
        ].filter(Boolean);

        try {
            const [laRows] = await db_1.default.query(`
                SELECT 
                    id AS loan_id,
                    borrower,
                    phone,
                    principal,
                    total_repayable,
                    total_paid,
                    disbursed_on,
                    due_date,
                    status,
                    bank_utr,
                    created_at,
                    updated_at,
                    CASE 
                        WHEN status = 'Closed' AND updated_at <= due_date THEN 'PAID_EARLY'
                        WHEN status = 'Closed' THEN 'PAID_ON_TIME'
                        ELSE status
                    END AS repayment_performance
                FROM loan_accounts
                WHERE (phone = ? OR (email = ? AND email != '') OR borrower = ?)
                  AND id NOT IN (?, ?, ?, ?, ?, ?, ?)
                ORDER BY created_at DESC
            `, [
                mobile, 
                email, 
                name,
                ...excludedIds.slice(0, 7),
                ...Array(Math.max(0, 7 - excludedIds.length)).fill('__NONE__')
            ]);
            previousLoans = Array.isArray(laRows) ? laRows : [];
        } catch (e) {
            console.warn('[getCustomerReloanHistory loan_accounts warning]:', e.message);
        }

        if (lead.userId) {
            try {
                const currentLeadNumId = Number(lead.id || lead.applicationId) || 0;
                const [lnRows] = await db_1.default.query(`
                    SELECT 
                        id,
                        loan_account_number AS loan_id,
                        principal_amount AS principal,
                        total_payable AS total_repayable,
                        disbursement_date AS disbursed_on,
                        maturity_date AS due_date,
                        status,
                        created_at,
                        updated_at
                    FROM loans
                    WHERE user_id = ? AND (lead_id != ? OR status = 'CLOSED') AND (loan_account_number NOT IN (?, ?, ?, ?, ?, ?, ?) OR status = 'CLOSED')
                    ORDER BY id DESC
                `, [
                    lead.userId, 
                    currentLeadNumId,
                    ...excludedIds.slice(0, 7),
                    ...Array(Math.max(0, 7 - excludedIds.length)).fill('__NONE__')
                ]);
                if (Array.isArray(lnRows)) {
                    for (const r of lnRows) {
                        if (!previousLoans.some(p => p.loan_id === r.loan_id)) {
                            previousLoans.push({
                                ...r,
                                total_paid: r.total_repayable,
                                repayment_performance: r.status === 'CLOSED' ? 'PAID_ON_TIME' : r.status
                            });
                        }
                    }
                }
            } catch (e) {}
        }

        const isReloanLead = Boolean(
            lData.is_reloan === 1 || lData.is_reloan === true ||
            (lData.reloan_cycle && Number(lData.reloan_cycle) >= 1) ||
            lData.previous_loan_id ||
            String(lData.loan_purpose || '').toLowerCase().includes('re-loan') ||
            String(lData.loan_purpose || '').toLowerCase().includes('reloan')
        );

        const cycleCandidate = lData.reloan_cycle || (purposeMatch ? `R${purposeMatch[1]}` : (previousLoans.length > 0 ? `R${previousLoans.length}` : 'R1'));
        const cleanCycleStr = String(cycleCandidate).trim();
        const reloanCycle = isReloanLead ? (cleanCycleStr.toUpperCase().startsWith('R') ? cleanCycleStr.toUpperCase() : `R${cleanCycleStr}`) : null;

        const latestLoan = previousLoans[0];
        const previousPrincipal = (isReloanLead && latestLoan) ? Number(latestLoan.principal || 0) : 0;
        const currentAppliedAmount = Number(lData.requested_amount || lead.loanAmount || lead.requestedAmount || 0);

        return res.status(200).json({
            status: "success",
            data: {
                isReloan: isReloanLead,
                is_reloan: isReloanLead,
                reloanCycle: isReloanLead ? reloanCycle : null,
                reloanBadge: isReloanLead ? `${reloanCycle} Re-Loan` : null,
                previousLoanAmount: previousPrincipal,
                previousPrincipal,
                reloanSuggestedAmount: isReloanLead ? currentAppliedAmount : null,
                completedLoansCount: previousLoans.filter(l => l.status === 'Closed' || l.status === 'CLOSED').length,
                previousLoans: isReloanLead ? previousLoans : []
            }
        });
    } catch (err) {
        console.error("Get Customer Reloan History Error:", err);
        return res.status(500).json({ status: "error", message: err.message });
    }
};
exports.getCustomerReloanHistory = getCustomerReloanHistory;




/**
 * updateCreditLeadField
 * Directly modifies specified field(s) across users, leads, and/or cam_details
 * and records comprehensive audit trails into panel_logs and credit_panel_logs
 * tracking who (Credit Manager username) edited which field.
 */
const updateCreditLeadField = async (req, res) => {
    try {
        const rawLeadId = String(req.params.leadId || req.body?.dbId || req.body?.leadId || '').trim();
        const { field, value, fields } = req.body || {};

        if (!rawLeadId) {
            return res.status(400).json({ status: 'error', message: 'leadId is required' });
        }

        // 1. Resolve lead strictly without colliding lead_id and user_id
        const leadContext = await (0, exports.resolveLeadContext)(rawLeadId);
        const numId = Number(String(rawLeadId).replace(/\D/g, '') || 0);

        let lead = null;
        try {
            lead = await resolveLeadRowStrict(db_1.default, rawLeadId, {
                selectCols: '*',
                preferKind: 'LEAD_ID'
            });
        } catch (lQErr) {}

        if (lead && (isRowRejectedLocked(lead) || isRowDisbursedLocked(lead) || isRowNotInSanctionLocked(lead))) {
            const rejected = isRowRejectedLocked(lead);
            const notInSanction = !rejected && isRowNotInSanctionLocked(lead);
            return res.status(403).json({
                status: 'error',
                code: rejected ? 'REJECTED_LEAD_LOCKED' : notInSanction ? 'NOT_IN_SANCTION_LOCKED' : 'DISBURSED_LEAD_LOCKED',
                message: rejected
                    ? `Lead ${lead.lead_number || lead.id} is ${lead.status}. Rejected leads are strictly read-only and cannot be edited.`
                    : notInSanction
                    ? `Lead ${lead.lead_number || lead.id} is currently ${lead.status || lead.current_stage} and not in Sanction. Leads outside Sanction are strictly read-only.`
                    : `Lead ${lead.lead_number || lead.id} is ${lead.status} and cannot be edited.`
            });
        }

        const leadId = Number(lead?.id || leadContext?.applicationId || leadContext?.id || numId || 0);
        const userId = Number(lead?.user_id || leadContext?.userId || numId || 0);

        let user = null;
        if (userId > 0) {
            try {
                const [uRows] = await db_1.default.query(`SELECT * FROM users WHERE id = ? LIMIT 1`, [userId]);
                if (Array.isArray(uRows) && uRows.length > 0) user = uRows[0];
            } catch (uQErr) {}
        }

        if (!lead && !user) {
            return res.status(404).json({ status: 'error', message: `Lead or customer account #${rawLeadId} not found in database` });
        }

        let cam = null;
        try {
            const [cRows] = await db_1.default.query(
                `SELECT * FROM cam_details WHERE lead_id = ? OR lead_id = ? OR user_id = ? LIMIT 1`,
                [String(lead?.id || leadId), String(lead?.lead_number || rawLeadId), userId]
            );
            if (cRows && cRows.length > 0) cam = cRows[0];
        } catch {}

        // 2. Identify Credit Manager Username
        const rawManagerId = Number(req.user?.id || req.user?.managerId || req.body?.panelUserId) || null;
        let verifiedManagerId = null;
        let managerName = String(
            req.user?.name ||
            req.user?.fullName ||
            req.body?.userName ||
            req.headers['x-user-name'] ||
            ''
        ).trim();

        if (rawManagerId) {
            try {
                const [puRows] = await db_1.default.query(`SELECT id, name FROM panel_users WHERE id = ? LIMIT 1`, [rawManagerId]);
                if (puRows && puRows.length > 0) {
                    verifiedManagerId = puRows[0].id;
                    if (!managerName || managerName.toLowerCase() === 'credit manager') {
                        managerName = puRows[0].name;
                    }
                }
            } catch {}
        }

        if (!managerName || managerName.toLowerCase() === 'credit manager') {
            try {
                if (req.cookies?.credit_user) {
                    const parsed = JSON.parse(decodeURIComponent(req.cookies.credit_user));
                    if (parsed?.name) managerName = parsed.name;
                }
            } catch {}
        }

        if (!managerName) {
            managerName = 'Credit Manager';
        }

        if (!verifiedManagerId && managerName && managerName.toLowerCase() !== 'credit manager') {
            try {
                const [puByName] = await db_1.default.query(`SELECT id FROM panel_users WHERE name = ? LIMIT 1`, [managerName]);
                if (puByName && puByName.length > 0) {
                    verifiedManagerId = puByName[0].id;
                }
            } catch {}
        }

        // 3. Prepare updates map
        const updatesMap = {};
        if (fields && typeof fields === 'object' && Object.keys(fields).length > 0) {
            Object.assign(updatesMap, fields);
        }
        if (field && typeof field === 'string') {
            updatesMap[field] = value;
        }

        if (Object.keys(updatesMap).length === 0) {
            return res.status(400).json({ status: 'error', message: 'No field or fields provided for update' });
        }

        // 4. Detailed Field Mapping Dictionary
        const FIELD_MAP = {
            // Personal & Identity
            name: { leadCol: 'name', userCol: 'name', label: 'Full Legal Name' },
            fullName: { leadCol: 'name', userCol: 'name', label: 'Full Legal Name' },
            firstName: { userCol: 'first_name', label: 'First Name' },
            first_name: { userCol: 'first_name', label: 'First Name' },
            lastName: { userCol: 'last_name', label: 'Last Name' },
            last_name: { userCol: 'last_name', label: 'Last Name' },
            gender: { userCol: 'gender', label: 'Gender' },
            dob: { userCol: 'date_of_birth', isDate: true, label: 'Date of Birth' },
            date_of_birth: { userCol: 'date_of_birth', isDate: true, label: 'Date of Birth' },
            dateOfBirth: { userCol: 'date_of_birth', isDate: true, label: 'Date of Birth' },
            age: { userCol: 'age', leadCol: 'age', isNumber: true, label: 'Age' },
            mobile: { leadCol: 'mobile', userCol: 'mobile_number', userAltCol: 'phone', label: 'Mobile Number' },
            mobile_number: { leadCol: 'mobile', userCol: 'mobile_number', userAltCol: 'phone', label: 'Mobile Number' },
            phone: { leadCol: 'mobile', userCol: 'mobile_number', userAltCol: 'phone', label: 'Mobile Number' },
            alternatePhone: { userCol: 'phone', label: 'Alternate Phone' },
            alternate_phone: { userCol: 'phone', label: 'Alternate Phone' },
            email: { leadCol: 'email', userCol: 'email', label: 'Personal Email' },
            personalEmail: { leadCol: 'email', userCol: 'email', label: 'Personal Email' },
            personal_email: { leadCol: 'email', userCol: 'email', label: 'Personal Email' },
            officialEmail: { userCol: 'official_email', label: 'Official Email' },
            official_email: { userCol: 'official_email', label: 'Official Email' },
            fatherName: { userCol: 'father_name', userAltCol: 'care_of', leadCol: 'father_name', label: "Father's Name" },
            father_name: { userCol: 'father_name', userAltCol: 'care_of', leadCol: 'father_name', label: "Father's Name" },
            motherName: { userCol: 'mother_name', label: "Mother's Name" },
            mother_name: { userCol: 'mother_name', label: "Mother's Name" },
            maritalStatus: { userCol: 'marital_status', label: 'Marital Status' },
            marital_status: { userCol: 'marital_status', label: 'Marital Status' },
            religion: { userCol: 'religion', label: 'Religion' },
            education: { userCol: 'education', label: 'Education Level' },
            pan: { leadCol: 'pan_number', userCol: 'pan_number', label: 'PAN Number' },
            pan_number: { leadCol: 'pan_number', userCol: 'pan_number', label: 'PAN Number' },
            panNumber: { leadCol: 'pan_number', userCol: 'pan_number', label: 'PAN Number' },
            nameOnPan: { leadCol: 'name', userCol: 'name', label: 'Name on PAN' },
            panName: { leadCol: 'name', userCol: 'name', label: 'Name on PAN' },
            pan_name: { leadCol: 'name', userCol: 'name', label: 'Name on PAN' },
            panFatherName: { userCol: 'father_name', userAltCol: 'care_of', leadCol: 'father_name', label: "Father's Name (PAN)" },
            panDob: { userCol: 'date_of_birth', isDate: true, label: 'DOB (PAN)' },
            panCity: { userCol: 'city', label: 'PAN City' },
            panIssuedOn: { userCol: 'pan_allotment_date', label: 'PAN Issued On' },
            pan_issued_on: { userCol: 'pan_allotment_date', label: 'PAN Issued On' },
            pan_allotment_date: { userCol: 'pan_allotment_date', label: 'PAN Issued On' },
            panStatus: { userCol: 'pan_status', label: 'PAN Status' },
            pan_status: { userCol: 'pan_status', label: 'PAN Status' },
            aadhaarStatus: { userCol: 'aadhaar_status', label: 'Aadhaar Status' },
            aadhaar_status: { userCol: 'aadhaar_status', label: 'Aadhaar Status' },
            ckycNumber: { userCol: 'ckyc_number', label: 'CKYC Number' },
            ckyc_number: { userCol: 'ckyc_number', label: 'CKYC Number' },
            ckycRegisteredOn: { userCol: 'ckyc_registered_on', label: 'CKYC Registered On' },
            ckyc_registered_on: { userCol: 'ckyc_registered_on', label: 'CKYC Registered On' },
            aadhaarNumber: { userCol: 'aadhaar_number', label: 'Aadhaar Number' },
            aadhaar_number: { userCol: 'aadhaar_number', label: 'Aadhaar Number' },
            aadhaar_masked_number: { userCol: 'aadhaar_number', label: 'Aadhaar Number' },
            careOf: { userCol: 'care_of', userAltCol: 'father_name', leadCol: 'care_of', label: 'Care Of' },
            care_of: { userCol: 'care_of', userAltCol: 'father_name', leadCol: 'care_of', label: 'Care Of' },

            // Residential & Address
            currentAddress: { userCol: 'current_address', leadCol: 'address', label: 'Current Address' },
            current_address: { userCol: 'current_address', leadCol: 'address', label: 'Current Address' },
            address: { userCol: 'current_address', leadCol: 'address', label: 'Address' },
            addressLine1: { userCol: 'current_address', leadCol: 'address', label: 'Current Address' },
            addressLine2: { userCol: 'current_address', leadCol: 'address', label: 'Current Address Line 2' },
            city: { userCol: 'city', leadCol: 'city', label: 'City' },
            state: { userCol: 'state', leadCol: 'state', label: 'State' },
            pincode: { userCol: 'pincode', leadCol: 'pincode', label: 'Pincode' },
            pin_code: { userCol: 'pincode', leadCol: 'pincode', label: 'Pincode' },
            residenceType: { userCol: 'residence_type', leadCol: 'residence_type', label: 'Residence Type' },
            residence_type: { userCol: 'residence_type', leadCol: 'residence_type', label: 'Residence Type' },
            addressType: { userCol: 'residence_type', leadCol: 'residence_type', label: 'Address Type' },
            address_type: { userCol: 'residence_type', leadCol: 'residence_type', label: 'Address Type' },
            rentEmi: { userCol: 'rent_amount', leadCol: 'rent_amount', isDecimal: true, label: 'Rent / EMI Amount' },
            rent_amount: { userCol: 'rent_amount', leadCol: 'rent_amount', isDecimal: true, label: 'Rent / EMI Amount' },
            rentAmount: { userCol: 'rent_amount', leadCol: 'rent_amount', isDecimal: true, label: 'Rent / EMI Amount' },

            // Employment & Income
            work_address: { leadCol: 'work_address', userCol: 'work_address', label: 'Workplace Address' },
            workAddress: { leadCol: 'work_address', userCol: 'work_address', label: 'Workplace Address' },
            workplace_address: { leadCol: 'work_address', userCol: 'work_address', label: 'Workplace Address' },
            workplaceAddress: { leadCol: 'work_address', userCol: 'work_address', label: 'Workplace Address' },
            work_city: { leadCol: 'work_city', userCol: 'work_city', label: 'Workplace City' },
            workCity: { leadCol: 'work_city', userCol: 'work_city', label: 'Workplace City' },
            work_state: { leadCol: 'work_state', userCol: 'work_state', label: 'Workplace State' },
            workState: { leadCol: 'work_state', userCol: 'work_state', label: 'Workplace State' },
            work_pincode: { leadCol: 'work_pincode', label: 'Workplace Pincode' },
            workPincode: { leadCol: 'work_pincode', label: 'Workplace Pincode' },
            employer: { userCol: 'employer_name', label: 'Employer / Company' },
            employer_name: { userCol: 'employer_name', label: 'Employer / Company' },
            company_name: { userCol: 'employer_name', label: 'Employer / Company' },
            designation: { userCol: 'designation', label: 'Designation / Role' },
            employmentType: { userCol: 'employment_type', label: 'Employment Type' },
            employment_type: { userCol: 'employment_type', label: 'Employment Type' },
            companyType: { userCol: 'company_type', label: 'Company Type' },
            company_type: { userCol: 'company_type', label: 'Company Type' },
            industry: { userCol: 'industry', label: 'Industry' },
            salary: { leadCol: 'monthly_income', userCol: 'monthly_income', camCol: 'avg_median_salary', isDecimal: true, label: 'Monthly Income' },
            monthlyIncome: { leadCol: 'monthly_income', userCol: 'monthly_income', camCol: 'avg_median_salary', isDecimal: true, label: 'Monthly Income' },
            monthly_income: { leadCol: 'monthly_income', userCol: 'monthly_income', camCol: 'avg_median_salary', isDecimal: true, label: 'Monthly Income' },
            avgMedianSalary: { leadCol: 'monthly_income', userCol: 'monthly_income', camCol: 'avg_median_salary', isDecimal: true, label: '3-Month Avg Salary' },
            avg_median_salary: { leadCol: 'monthly_income', userCol: 'monthly_income', camCol: 'avg_median_salary', isDecimal: true, label: '3-Month Avg Salary' },
            appraisedSalary: { camCol: 'appraised_salary', isDecimal: true, label: 'Appraised Salary' },
            appraised_salary: { camCol: 'appraised_salary', isDecimal: true, label: 'Appraised Salary' },
            salaryCreditAmount1: { camCol: 'salary_credit_amount_1', isDecimal: true, label: 'Salary Credit Month 1' },
            salary_credit_amount_1: { camCol: 'salary_credit_amount_1', isDecimal: true, label: 'Salary Credit Month 1' },
            salaryCreditDate1: { camCol: 'salary_credit_date_1', label: 'Salary Credit Date Month 1' },
            salary_credit_date_1: { camCol: 'salary_credit_date_1', label: 'Salary Credit Date Month 1' },
            salaryCreditAmount2: { camCol: 'salary_credit_amount_2', isDecimal: true, label: 'Salary Credit Month 2' },
            salary_credit_amount_2: { camCol: 'salary_credit_amount_2', isDecimal: true, label: 'Salary Credit Month 2' },
            salaryCreditDate2: { camCol: 'salary_credit_date_2', label: 'Salary Credit Date Month 2' },
            salary_credit_date_2: { camCol: 'salary_credit_date_2', label: 'Salary Credit Date Month 2' },
            salaryCreditAmount3: { camCol: 'salary_credit_amount_3', isDecimal: true, label: 'Salary Credit Month 3' },
            salary_credit_amount_3: { camCol: 'salary_credit_amount_3', isDecimal: true, label: 'Salary Credit Month 3' },
            salaryCreditDate3: { camCol: 'salary_credit_date_3', label: 'Salary Credit Date Month 3' },
            salary_credit_date_3: { camCol: 'salary_credit_date_3', label: 'Salary Credit Date Month 3' },
            uan: { userCol: 'uan', label: 'UAN Number' },
            uan_number: { userCol: 'uan', label: 'UAN Number' },
            salaryDate: { userCol: 'salary_date', label: 'Salary Credit Date' },
            salaryCreditDate: { userCol: 'salary_date', label: 'Salary Credit Date' },
            salary_date: { userCol: 'salary_date', label: 'Salary Credit Date' },
            salaryMode: { userCol: 'salary_mode', label: 'Salary Mode' },
            salary_mode: { userCol: 'salary_mode', label: 'Salary Mode' },

            experience: { userCol: 'experience_years', label: 'Experience (Years)' },
            experience_years: { userCol: 'experience_years', label: 'Experience (Years)' },

            // Banking Details
            bankName: { userCol: 'bank_name', label: 'Bank Name' },
            bank_name: { userCol: 'bank_name', label: 'Bank Name' },
            accountNo: { userCol: 'account_number', label: 'Account Number' },
            account_number: { userCol: 'account_number', label: 'Account Number' },
            accountNumber: { userCol: 'account_number', label: 'Account Number' },
            bank_account_number: { userCol: 'account_number', label: 'Account Number' },
            accountHolder: { userCol: 'account_holder_name', label: 'Account Holder Name' },
            accountHolderName: { userCol: 'account_holder_name', label: 'Account Holder Name' },
            account_holder_name: { userCol: 'account_holder_name', label: 'Account Holder Name' },
            salaryAccount: { userCol: 'bank_is_salary_account', label: 'Salary Account' },
            bank_is_salary_account: { userCol: 'bank_is_salary_account', label: 'Salary Account' },
            ifsc: { userCol: 'ifsc_code', label: 'IFSC Code' },
            ifsc_code: { userCol: 'ifsc_code', label: 'IFSC Code' },
            bank_ifsc_code: { userCol: 'ifsc_code', label: 'IFSC Code' },
            branchName: { userCol: 'branch_name', label: 'Branch Name' },
            branch_name: { userCol: 'branch_name', label: 'Branch Name' },
            branch: { userCol: 'branch_name', label: 'Branch Name' },
            account_type: { userCol: 'account_type', label: 'Account Type' },
            accountType: { userCol: 'account_type', label: 'Account Type' },
            bank_account_type: { userCol: 'account_type', label: 'Account Type' },

            // Loan & Application Details
            amount: { leadCol: 'requested_amount', isDecimal: true, label: 'Loan Applied' },
            requestedAmount: { leadCol: 'requested_amount', isDecimal: true, label: 'Loan Applied' },
            requested_amount: { leadCol: 'requested_amount', isDecimal: true, label: 'Loan Applied' },
            approvedAmount: { leadCol: 'approved_amount', camCol: 'loan_approved', isDecimal: true, label: 'Approved Amount' },
            approved_amount: { leadCol: 'approved_amount', camCol: 'loan_approved', isDecimal: true, label: 'Approved Amount' },
            loanPurpose: { leadCol: 'loan_purpose', label: 'Loan Purpose' },
            loan_purpose: { leadCol: 'loan_purpose', label: 'Loan Purpose' },
            tenureDays: { camCol: 'tenure_days', isInt: true, label: 'Tenure (Days)' },
            tenure_days: { camCol: 'tenure_days', isInt: true, label: 'Tenure (Days)' },
            cibilScore: { leadCol: 'cibil_score', camCol: 'cibil_score', isInt: true, label: 'CIBIL Score' },
            cibil_score: { leadCol: 'cibil_score', camCol: 'cibil_score', isInt: true, label: 'CIBIL Score' },
            source: { leadCol: 'source', label: 'Lead Source' },
            leadSource: { leadCol: 'source', label: 'Lead Source' },
            campaign: { leadCol: 'campaign', label: 'Campaign' },
            priority: { leadCol: 'priority', label: 'Priority' },
            notes: { leadCol: 'notes', label: 'Notes' },
            applicationNo: { leadCol: 'application_no', label: 'Application No' },
            application_no: { leadCol: 'application_no', label: 'Application No' },
            leadReferenceNo: { leadCol: 'lead_reference_no', label: 'Lead Reference No' },
            lead_reference_no: { leadCol: 'lead_reference_no', label: 'Lead Reference No' },

            // References
            reference1Name: { userCol: 'reference1_name', label: 'Reference 1 Name' },
            reference1_name: { userCol: 'reference1_name', label: 'Reference 1 Name' },
            reference1Phone: { userCol: 'reference1_phone', label: 'Reference 1 Phone' },
            reference1_phone: { userCol: 'reference1_phone', label: 'Reference 1 Phone' },
            reference1Relation: { userCol: 'reference1_relation', label: 'Reference 1 Relation' },
            reference1_relation: { userCol: 'reference1_relation', label: 'Reference 1 Relation' },
            reference2Name: { userCol: 'reference2_name', label: 'Reference 2 Name' },
            reference2_name: { userCol: 'reference2_name', label: 'Reference 2 Name' },
            reference2Phone: { userCol: 'reference2_phone', label: 'Reference 2 Phone' },
            reference2_phone: { userCol: 'reference2_phone', label: 'Reference 2 Phone' },
            reference2Relation: { userCol: 'reference2_relation', label: 'Reference 2 Relation' },
            reference2_relation: { userCol: 'reference2_relation', label: 'Reference 2 Relation' },
            reference3Name: { userCol: 'reference3_name', label: 'Reference 3 Name' },
            reference3_name: { userCol: 'reference3_name', label: 'Reference 3 Name' },
            reference3Phone: { userCol: 'reference3_phone', label: 'Reference 3 Phone' },
            reference3_phone: { userCol: 'reference3_phone', label: 'Reference 3 Phone' },
            reference3Relation: { userCol: 'reference3_relation', label: 'Reference 3 Relation' },
            reference3_relation: { userCol: 'reference3_relation', label: 'Reference 3 Relation' },
            reference4Name: { userCol: 'reference4_name', label: 'Reference 4 Name' },
            reference4_name: { userCol: 'reference4_name', label: 'Reference 4 Name' },
            reference4Phone: { userCol: 'reference4_phone', label: 'Reference 4 Phone' },
            reference4_phone: { userCol: 'reference4_phone', label: 'Reference 4 Phone' },
            reference4Relation: { userCol: 'reference4_relation', label: 'Reference 4 Relation' },
            reference4_relation: { userCol: 'reference4_relation', label: 'Reference 4 Relation' },
        };

        const userUpdates = {};
        const leadUpdates = {};
        const camUpdates = {};
        const diffDescriptions = [];
        const diffObjects = [];

        for (const [key, rawVal] of Object.entries(updatesMap)) {
            const cfg = FIELD_MAP[key] || {};
            const label = cfg.label || key;
            let val = rawVal;

            if (typeof val === 'string') val = val.trim();
            if (val === '' || val === '—' || val === 'N/A' || val === 'null') val = null;

            if (val !== null) {
                if (cfg.isDecimal) {
                    const num = parseFloat(String(val).replace(/[^0-9.]/g, ''));
                    val = isNaN(num) ? null : num;
                } else if (cfg.isInt) {
                    const num = parseInt(String(val).replace(/[^0-9]/g, ''), 10);
                    val = isNaN(num) ? null : num;
                } else if (cfg.isDate) {
                    const s = String(val).trim();
                    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
                        val = s.slice(0, 10);
                    } else if (/^\d{2}[-/]\d{2}[-/]\d{4}/.test(s)) {
                        const parts = s.split(/[-/]/);
                        val = `${parts[2]}-${parts[1]}-${parts[0]}`;
                    }
                }
            }

            // Find old value to record exact diff
            let oldVal = null;
            if (cfg.userCol && user) oldVal = user[cfg.userCol];
            else if (cfg.leadCol && lead) oldVal = lead[cfg.leadCol];
            else if (cfg.camCol && cam) oldVal = cam[cfg.camCol];
            else if (user && user[key] !== undefined) oldVal = user[key];
            else if (lead && lead[key] !== undefined) oldVal = lead[key];

            const oldStr = oldVal != null && String(oldVal).trim() !== '' ? String(oldVal).trim() : '—';
            const newStr = val != null && String(val).trim() !== '' ? String(val).trim() : '—';

            diffDescriptions.push(`${label}: "${oldStr}" ➔ "${newStr}"`);
            diffObjects.push({
                field: key,
                label,
                oldValue: oldStr,
                newValue: newStr
            });

            if (cfg.userCol) userUpdates[cfg.userCol] = val;
            if (cfg.userAltCol) userUpdates[cfg.userAltCol] = val;
            if (cfg.leadCol) leadUpdates[cfg.leadCol] = val;
            if (cfg.camCol) camUpdates[cfg.camCol] = val;

            if (!cfg.userCol && !cfg.leadCol && !cfg.camCol) {
                if (user && Object.prototype.hasOwnProperty.call(user, key)) {
                    userUpdates[key] = val;
                } else if (lead && Object.prototype.hasOwnProperty.call(lead, key)) {
                    leadUpdates[key] = val;
                }
            }
        }

        // Preserve existing address lines when only addressLine1 or addressLine2 is edited individually
        let mergedEkycAddress = null;
        if ((updatesMap.addressLine1 !== undefined || updatesMap.addressLine2 !== undefined) &&
            updatesMap.currentAddress === undefined && updatesMap.current_address === undefined && updatesMap.address === undefined) {
            const existingFullAddr = String(user?.current_address || user?.address || lead?.address || '').trim();
            const existingParts = existingFullAddr.split(',').map((p) => p.trim()).filter(Boolean);
            const existingLine1 = existingParts.length > 2 ? existingParts.slice(0, 2).join(', ') : existingFullAddr;
            const existingLine2 = existingParts.length > 2 ? existingParts.slice(2).join(', ') : '';
            const cleanPart = (v) => {
                const s = String(v ?? '').trim();
                return (!s || s === 'N/A' || s === 'Not Provided' || s === 'null' || s === '—') ? '' : s;
            };
            const l1 = updatesMap.addressLine1 !== undefined ? cleanPart(updatesMap.addressLine1) : cleanPart(existingLine1);
            const l2 = updatesMap.addressLine2 !== undefined ? cleanPart(updatesMap.addressLine2) : cleanPart(existingLine2);
            mergedEkycAddress = [l1, l2].filter(Boolean).join(', ') || null;
            userUpdates.current_address = mergedEkycAddress;
            leadUpdates.address = mergedEkycAddress;
        }

        // 5. Execute DB Updates (preserving schema & integrity with column-by-column fallback)
        if (userId && Object.keys(userUpdates).length > 0) {
            const uCols = Object.keys(userUpdates);
            const uClauses = uCols.map(c => `\`${c}\` = ?`).join(', ');
            const uVals = [...Object.values(userUpdates), userId];
            try {
                await db_1.default.query(`UPDATE users SET ${uClauses}, updated_at = NOW() WHERE id = ?`, uVals);
            } catch (uErr) {
                console.warn('[updateCreditLeadField] Bulk users update note, executing column-by-column:', uErr.message);
                for (const [col, val] of Object.entries(userUpdates)) {
                    try {
                        await db_1.default.query(`UPDATE users SET \`${col}\` = ?, updated_at = NOW() WHERE id = ?`, [val, userId]);
                    } catch (singleErr) {
                        console.warn(`[updateCreditLeadField] users.${col} skipped:`, singleErr.message);
                    }
                }
            }
        }

        if (lead && lead.id && Object.keys(leadUpdates).length > 0) {
            const lCols = Object.keys(leadUpdates);
            const lClauses = lCols.map(c => `\`${c}\` = ?`).join(', ');
            const lVals = [...Object.values(leadUpdates), lead.id];
            try {
                await db_1.default.query(`UPDATE leads SET ${lClauses}, updated_at = NOW() WHERE id = ?`, lVals);
            } catch (lErr) {
                console.warn('[updateCreditLeadField] Bulk leads update note, executing column-by-column:', lErr.message);
                for (const [col, val] of Object.entries(leadUpdates)) {
                    try {
                        await db_1.default.query(`UPDATE leads SET \`${col}\` = ?, updated_at = NOW() WHERE id = ?`, [val, lead.id]);
                    } catch (singleErr) {
                        console.warn(`[updateCreditLeadField] leads.${col} skipped:`, singleErr.message);
                    }
                }
            }
        }

        // Synchronize Aadhaar & PAN JSON data in users table
        if (userId > 0) {
            try {
                const [currUserRows] = await db_1.default.query(
                    `SELECT * FROM users WHERE id = ? LIMIT 1`,
                    [userId]
                );
                if (Array.isArray(currUserRows) && currUserRows.length > 0) {
                    const currUser = currUserRows[0];
                    const hasAadhaarCol = Object.prototype.hasOwnProperty.call(currUser, 'aadhaar_data');
                    const hasAadharCol = Object.prototype.hasOwnProperty.call(currUser, 'aadhar_data');
                    let aData = currUser.aadhaar_data || currUser.aadhar_data;
                    let pData = currUser.pan_data;
                    let aObj = {};
                    let pObj = {};
                    try {
                        aObj = typeof aData === 'string' ? JSON.parse(aData || '{}') : (aData || {});
                    } catch { aObj = {}; }
                    try {
                        pObj = typeof pData === 'string' ? JSON.parse(pData || '{}') : (pData || {});
                    } catch { pObj = {}; }

                    if (!aObj || typeof aObj !== 'object') aObj = {};
                    if (!pObj || typeof pObj !== 'object') pObj = {};

                    let aXml = aObj.aadhaar_xml_data || aObj.data?.aadhaar_xml_data || aObj;
                    let pResult = pObj.data || pObj.result || pObj;

                    let changedAadhaar = false;
                    let changedPan = false;

                    if (updatesMap.fullName !== undefined || updatesMap.name !== undefined) {
                        const newName = updatesMap.fullName ?? updatesMap.name;
                        if (aXml) { aXml.full_name = newName; aXml.name = newName; }
                        aObj.full_name = newName;
                        aObj.name = newName;
                        changedAadhaar = true;
                    }
                    if (updatesMap.fatherName !== undefined || updatesMap.father_name !== undefined || updatesMap.careOf !== undefined || updatesMap.care_of !== undefined) {
                        const newCareOf = updatesMap.fatherName ?? updatesMap.father_name ?? updatesMap.careOf ?? updatesMap.care_of;
                        if (aXml) {
                            aXml.care_of = newCareOf;
                            aXml.co = newCareOf;
                            aXml.careof = newCareOf;
                            if (aXml.address && typeof aXml.address === 'object') {
                                aXml.address.co = newCareOf;
                                aXml.address.care_of = newCareOf;
                                aXml.address.careof = newCareOf;
                            }
                        }
                        aObj.care_of = newCareOf;
                        aObj.co = newCareOf;
                        if (aObj.data && typeof aObj.data === 'object') {
                            aObj.data.care_of = newCareOf;
                            aObj.data.co = newCareOf;
                        }
                        changedAadhaar = true;

                        // Also keep PAN JSON father_name in sync when general Father's Name is edited
                        if ((updatesMap.fatherName !== undefined || updatesMap.father_name !== undefined) && updatesMap.panFatherName === undefined) {
                            const newFather = updatesMap.fatherName ?? updatesMap.father_name;
                            if (pResult) {
                                pResult.father_name = newFather;
                                pResult.fathers_name = newFather;
                                pResult.fatherName = newFather;
                            }
                            pObj.father_name = newFather;
                            changedPan = true;
                        }
                    }
                    if (updatesMap.dob !== undefined || updatesMap.date_of_birth !== undefined) {
                        const newDob = updatesMap.dob ?? updatesMap.date_of_birth;
                        if (aXml) aXml.dob = newDob;
                        aObj.dob = newDob;
                        changedAadhaar = true;
                    }
                    if (updatesMap.gender !== undefined) {
                        if (aXml) aXml.gender = updatesMap.gender;
                        aObj.gender = updatesMap.gender;
                        changedAadhaar = true;
                    }
                    if (updatesMap.aadhaarNumber !== undefined || updatesMap.aadhaar_number !== undefined) {
                        const newAadhaar = updatesMap.aadhaarNumber ?? updatesMap.aadhaar_number;
                        if (aXml) aXml.masked_aadhaar = newAadhaar;
                        aObj.aadhaar_number = newAadhaar;
                        changedAadhaar = true;
                    }
                    if (updatesMap.ckycNumber !== undefined || updatesMap.ckyc_number !== undefined) {
                        aObj.ckyc_number = updatesMap.ckycNumber ?? updatesMap.ckyc_number;
                        changedAadhaar = true;
                    }
                    if (updatesMap.ckycRegisteredOn !== undefined || updatesMap.ckyc_registered_on !== undefined) {
                        aObj.ckyc_registered_on = updatesMap.ckycRegisteredOn ?? updatesMap.ckyc_registered_on;
                        changedAadhaar = true;
                    }
                    if (updatesMap.aadhaarStatus !== undefined || updatesMap.aadhaar_status !== undefined) {
                        aObj.aadhaar_status = updatesMap.aadhaarStatus ?? updatesMap.aadhaar_status;
                        changedAadhaar = true;
                    }
                    if (updatesMap.addressLine1 !== undefined || updatesMap.addressLine2 !== undefined || updatesMap.city !== undefined || updatesMap.state !== undefined || updatesMap.pincode !== undefined || updatesMap.current_address !== undefined || updatesMap.currentAddress !== undefined) {
                        const fullAddr = mergedEkycAddress || updatesMap.current_address || updatesMap.currentAddress || [
                            updatesMap.addressLine1,
                            updatesMap.addressLine2,
                            updatesMap.city,
                            updatesMap.state,
                            updatesMap.pincode
                        ].filter(Boolean).join(', ');
                        if (fullAddr || updatesMap.city || updatesMap.state || updatesMap.pincode) {
                            if (aXml) {
                                if (fullAddr) aXml.full_address = fullAddr;
                                if (!aXml.address) aXml.address = {};
                                if (updatesMap.city) aXml.address.dist = updatesMap.city;
                                if (updatesMap.state) aXml.address.state = updatesMap.state;
                                if (updatesMap.pincode) aXml.address.pc = updatesMap.pincode;
                            }
                            if (fullAddr) aObj.full_address = fullAddr;
                            changedAadhaar = true;
                        }
                    }

                    if (updatesMap.panNumber !== undefined || updatesMap.pan_number !== undefined || updatesMap.pan !== undefined) {
                        const newPan = updatesMap.panNumber ?? updatesMap.pan_number ?? updatesMap.pan;
                        if (pResult) pResult.pan = newPan;
                        pObj.pan_number = newPan;
                        changedPan = true;
                    }
                    if (updatesMap.nameOnPan !== undefined || updatesMap.panName !== undefined || updatesMap.pan_name !== undefined) {
                        const newPanName = updatesMap.nameOnPan ?? updatesMap.panName ?? updatesMap.pan_name;
                        if (pResult) pResult.fullname = newPanName;
                        pObj.name = newPanName;
                        changedPan = true;
                    }
                    if (updatesMap.panFatherName !== undefined) {
                        const newPanFather = updatesMap.panFatherName;
                        if (pResult) {
                            pResult.father_name = newPanFather;
                            pResult.fathers_name = newPanFather;
                            pResult.fatherName = newPanFather;
                        }
                        pObj.father_name = newPanFather;
                        changedPan = true;
                    }
                    if (updatesMap.panDob !== undefined) {
                        if (pResult) pResult.dob = updatesMap.panDob;
                        changedPan = true;
                    }
                    if (updatesMap.panIssuedOn !== undefined || updatesMap.pan_issued_on !== undefined || updatesMap.pan_allotment_date !== undefined) {
                        const newIssued = updatesMap.panIssuedOn ?? updatesMap.pan_issued_on ?? updatesMap.pan_allotment_date;
                        if (pResult) pResult.pan_allotment_date = newIssued;
                        pObj.pan_allotment_date = newIssued;
                        changedPan = true;
                    }
                    if (updatesMap.panStatus !== undefined || updatesMap.pan_status !== undefined) {
                        const newStatus = updatesMap.panStatus ?? updatesMap.pan_status;
                        if (pResult) pResult.pan_status = newStatus;
                        pObj.pan_status = newStatus;
                        changedPan = true;
                    }

                    if (changedAadhaar) {
                        const updatedAadhaarStr = JSON.stringify(aObj);
                        const colsToTry = hasAadharCol && !hasAadhaarCol ? ['aadhar_data', 'aadhaar_data'] : ['aadhaar_data', 'aadhar_data'];
                        for (const col of colsToTry) {
                            try {
                                await db_1.default.query(
                                    `UPDATE users SET \`${col}\` = ?, updated_at = NOW() WHERE id = ?`,
                                    [updatedAadhaarStr, userId]
                                );
                                break;
                            } catch {}
                        }
                    }

                    if (changedPan) {
                        const updatedPanStr = JSON.stringify(pObj);
                        try {
                            await db_1.default.query(
                                `UPDATE users SET pan_data = ?, updated_at = NOW() WHERE id = ?`,
                                [updatedPanStr, userId]
                            );
                        } catch {}
                    }
                }
            } catch (syncErr) {
                console.warn('[updateCreditLeadField] JSON sync warning:', syncErr.message);
            }
        }

        if (Object.keys(camUpdates).length > 0) {
            const cCols = Object.keys(camUpdates);
            const cClauses = cCols.map(c => `\`${c}\` = ?`).join(', ');
            const cVals = [...Object.values(camUpdates), String(lead?.lead_number || ''), String(lead?.id || ''), userId || 0, userId || 0];
            try {
                const [uRes] = await db_1.default.query(
                    `UPDATE cam_details SET ${cClauses}, updated_at = NOW() WHERE (lead_id = ? OR lead_id = ?) OR (user_id = ? AND ? > 0)`,
                    cVals
                );
                if (uRes.affectedRows === 0 && (lead?.id || userId)) {
                    const insertCols = ['lead_id', 'user_id', ...cCols, 'created_at', 'updated_at'];
                    const placeholders = insertCols.map(() => '?').join(', ');
                    const insertVals = [String(lead?.lead_number || lead?.id || userId), userId || lead?.id, ...Object.values(camUpdates), new Date(), new Date()];
                    await db_1.default.query(
                        `INSERT INTO cam_details (${insertCols.map(c => `\`${c}\``).join(', ')}) VALUES (${placeholders})`,
                        insertVals
                    );
                }
            } catch (cErr) {
                console.warn('[updateCreditLeadField] cam_details table update warning:', cErr.message);
            }
        }

        // Sync bank details to customer_bank_accounts if any banking field was updated
        const bankUpdates = {};
        if (updatesMap.bank_name || updatesMap.bankName) bankUpdates.bank_name = updatesMap.bank_name || updatesMap.bankName;
        if (updatesMap.bank_account_number || updatesMap.account_number || updatesMap.accountNo || updatesMap.accountNumber) {
            bankUpdates.account_number = updatesMap.bank_account_number || updatesMap.account_number || updatesMap.accountNo || updatesMap.accountNumber;
        }
        if (updatesMap.bank_ifsc_code || updatesMap.ifsc_code || updatesMap.ifsc) {
            bankUpdates.ifsc_code = updatesMap.bank_ifsc_code || updatesMap.ifsc_code || updatesMap.ifsc;
        }
        if (updatesMap.account_holder_name || updatesMap.accountHolderName || updatesMap.accountHolder || updatesMap.name || updatesMap.fullName) {
            bankUpdates.account_holder_name = updatesMap.account_holder_name || updatesMap.accountHolderName || updatesMap.accountHolder || updatesMap.name || updatesMap.fullName;
        }
        if (updatesMap.branch_name || updatesMap.branchName || updatesMap.branch) {
            bankUpdates.branch_name = updatesMap.branch_name || updatesMap.branchName || updatesMap.branch;
        }
        if (updatesMap.account_type || updatesMap.accountType) {
            bankUpdates.account_type = String(updatesMap.account_type || updatesMap.accountType).toUpperCase();
        }
        if (updatesMap.salaryAccount !== undefined || updatesMap.bank_is_salary_account !== undefined) {
            const rawSalAcc = String(updatesMap.salaryAccount ?? updatesMap.bank_is_salary_account ?? '').trim().toLowerCase();
            bankUpdates.is_salary_account = (rawSalAcc === 'yes' || rawSalAcc === '1' || rawSalAcc === 'true') ? 1 : 0;
        }

        if (Object.keys(bankUpdates).length > 0 && (lead?.id || userId)) {
            try {
                const bCols = Object.keys(bankUpdates);
                const bClauses = bCols.map(c => `\`${c}\` = ?`).join(', ');
                const bVals = [...Object.values(bankUpdates), lead?.id || 0, String(lead?.id || ''), String(lead?.lead_number || ''), userId || 0];
                const [bRes] = await db_1.default.query(
                    `UPDATE customer_bank_accounts SET ${bClauses}, updated_at = NOW() WHERE lead_id = ? OR lead_id = ? OR lead_id = ? OR (user_id = ? AND user_id > 0)`,
                    bVals
                );
                if (bRes.affectedRows === 0 && (lead?.id || userId)) {
                    const insertCols = ['user_id', 'lead_id', 'is_primary', 'verification_status', ...bCols, 'created_at', 'updated_at'];
                    const placeholders = insertCols.map(() => '?').join(', ');
                    const insertVals = [userId || lead?.id, lead?.id || userId, 1, 'VERIFIED', ...Object.values(bankUpdates), new Date(), new Date()];
                    await db_1.default.query(
                        `INSERT INTO customer_bank_accounts (${insertCols.map(c => `\`${c}\``).join(', ')}) VALUES (${placeholders})`,
                        insertVals
                    );
                }
            } catch (bErr) {
                console.warn('[updateCreditLeadField] customer_bank_accounts sync warning:', bErr.message);
            }
        }

        const updatedIncomeVal = Number(leadUpdates.monthly_income || userUpdates.monthly_income || camUpdates.avg_median_salary || 0);
        if (updatedIncomeVal > 0 && (userId || lead?.id)) {
            try {
                const [existingSc] = await db_1.default.query(
                    `SELECT id FROM salary_credits WHERE (lead_id = ? AND ? > 0) OR (user_id = ? AND ? > 0) LIMIT 1`,
                    [lead?.id || 0, lead?.id || 0, userId || 0, userId || 0]
                );
                if (!existingSc || existingSc.length === 0) {
                    const now = new Date();
                    for (let m = 1; m <= 3; m++) {
                        const d = new Date(now.getFullYear(), now.getMonth() - m, 7);
                        const dt = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
                        await db_1.default.query(
                            `INSERT INTO salary_credits (lead_id, user_id, credit_date, amount, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())`,
                            [lead?.id || 0, userId || 0, dt, updatedIncomeVal]
                        );
                    }
                }
            } catch (scErr) {
                console.warn('[updateCreditLeadField] salary_credits sync warning:', scErr.message);
            }
        }

        // 6. Insert Logs into panel_logs & credit_panel_logs
        const summaryText = diffDescriptions.join('; ').slice(0, 1000);
        const remarksWithRole = `[CREDIT] ${managerName} modified ${summaryText}`;

        // Insert into panel_logs
        try {
            await db_1.default.query(`
                INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, details, created_at)
                VALUES (?, ?, 'CREDIT', ?, 'FIELD_EDITED', ?, ?, NOW())
            `, [
                lead?.id || userId || 0,
                verifiedManagerId,
                managerName,
                remarksWithRole,
                JSON.stringify({
                    panel: 'CREDIT',
                    action: 'FIELD_EDITED',
                    userName: managerName,
                    changes: diffObjects,
                    timestamp: new Date().toISOString()
                })
            ]);
        } catch (plErr) {
            console.warn('[updateCreditLeadField] panel_logs insert warning:', plErr.message);
        }

        // Insert into credit_panel_logs
        try {
            await db_1.default.query(`
                INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at)
                VALUES (?, ?, ?, 'FIELD_EDITED', ?, NOW())
            `, [
                lead?.id || userId || 0,
                verifiedManagerId,
                managerName,
                remarksWithRole
            ]);
        } catch (cplErr) {
            console.warn('[updateCreditLeadField] credit_panel_logs insert warning:', cplErr.message);
        }

        if (req.user && String(req.user.role || '').toUpperCase().includes('SANCTION') && lead?.id) {
            await (0, sanctionRoleHelper_1.recordSanctionWorkActivity)(
                db_1.default,
                lead.id,
                req.user,
                'FIELD_EDITED',
                remarksWithRole
            );
        }

        return res.status(200).json({
            status: 'success',
            success: true,
            message: `Successfully updated ${diffDescriptions.length} field(s) directly in database!`,
            data: {
                leadId: lead?.id || userId || 0,
                userName: managerName,
                diffs: diffDescriptions,
                updatedFields: updatesMap
            }
        });
    } catch (err) {
        console.error('Update Credit Lead Field Error:', err);
        return res.status(500).json({ status: 'error', message: err.message || 'Failed to update field' });
    }
};
exports.updateCreditLeadField = updateCreditLeadField;



/**
 * Add a reference contact for a lead.
 * Updates both lead_references table and users table (slots 1..6)
 */
const addLeadReference = async (req, res) => {
    try {
        const rawLeadId = req.params.leadId;
        const context = await (0, exports.resolveLeadContext)(rawLeadId);
        if (!context || !context.userId) {
            return res.status(404).json({ status: 'error', message: 'Lead not found' });
        }

        const leadId = context.id;
        const userId = context.userId;
        const managerName = req.creditManager?.name || 'Credit Officer';
        const managerId = req.creditManager?.id || null;

        const { name, mobile, relationship, email, address, pan } = req.body || {};
        const cleanName = String(name || '').trim();
        const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
        const cleanRel = String(relationship || 'Reference').trim();
        const cleanEmail = email ? String(email).trim() : null;
        const cleanAddr = address ? String(address).trim() : null;
        const cleanPan = pan ? String(pan).toUpperCase().trim() : null;

        if (!cleanName || cleanName.length < 2) {
            return res.status(400).json({ status: 'error', message: 'Contact name must be at least 2 characters.' });
        }
        if (!cleanMobile || cleanMobile.length !== 10) {
            return res.status(400).json({ status: 'error', message: 'Please provide a valid 10-digit mobile number.' });
        }

        // Check if mobile already exists in references for this user/lead
        const [existingLr] = await db_1.default.query(
            `SELECT id, slot_index FROM lead_references WHERE (lead_id = ? OR user_id = ?) AND mobile LIKE ? LIMIT 1`,
            [leadId, userId, `%${cleanMobile}`]
        );
        if (Array.isArray(existingLr) && existingLr.length > 0) {
            return res.status(409).json({ status: 'error', message: `Reference contact with mobile ${cleanMobile} already exists.` });
        }

        // Find available slot_index (1 to 6 or next highest)
        const [maxSlotRows] = await db_1.default.query(
            `SELECT MAX(slot_index) AS max_slot FROM lead_references WHERE lead_id = ? OR user_id = ?`,
            [leadId, userId]
        );
        const [userRows] = await db_1.default.query(`SELECT * FROM users WHERE id = ? LIMIT 1`, [userId]);
        const userObj = Array.isArray(userRows) && userRows.length > 0 ? userRows[0] : {};

        let availableSlot = 1;
        for (let i = 1; i <= 6; i++) {
            if (!userObj[`reference${i}_name`] && !userObj[`reference${i}_phone`]) {
                availableSlot = i;
                break;
            }
            if (i === 6) {
                const currentMax = Number(maxSlotRows?.[0]?.max_slot || 6);
                availableSlot = Math.max(7, currentMax + 1);
            }
        }

        // 1. Insert into lead_references
        const [insertResult] = await db_1.default.query(
            `INSERT INTO lead_references 
             (lead_id, user_id, slot_index, name, relationship, mobile, email, pan, address, status, created_at, updated_at) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', NOW(), NOW())`,
            [leadId, userId, availableSlot, cleanName, cleanRel, cleanMobile, cleanEmail, cleanPan, cleanAddr]
        );

        // 2. Sync to users table slot if availableSlot <= 6
        if (availableSlot <= 6) {
            await db_1.default.query(
                `UPDATE users SET 
                 reference${availableSlot}_name = ?,
                 reference${availableSlot}_phone = ?,
                 reference${availableSlot}_relation = ?,
                 reference${availableSlot}_email = ?,
                 reference${availableSlot}_address = ?,
                 reference${availableSlot}_pan = ?,
                 reference${availableSlot}_status = 'ACTIVE'
                 WHERE id = ?`,
                [cleanName, cleanMobile, cleanRel, cleanEmail, cleanAddr, cleanPan, userId]
            );
        }

        

        try {
            await db_1.default.query(`
                INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at)
                VALUES (?, ?, ?, 'ADDED_REFERENCE', ?, NOW())
            `, [
                leadId,
                managerId,
                managerName,
                `Added reference: ${cleanName} (${cleanRel} - ${cleanMobile})`
            ]);
        } catch {}

        return res.status(201).json({
            status: 'success',
            message: `Reference contact "${cleanName}" added successfully.`,
            data: {
                id: insertResult.insertId,
                lead_reference_id: insertResult.insertId,
                slot_index: availableSlot,
                name: cleanName,
                relationship: cleanRel,
                mobile: cleanMobile,
                email: cleanEmail,
                address: cleanAddr,
                pan: cleanPan,
                status: 'ACTIVE'
            }
        });
    } catch (err) {
        console.error('[addLeadReference] Error:', err);
        return res.status(500).json({ status: 'error', message: err.message || 'Failed to add reference contact' });
    }
};
exports.addLeadReference = addLeadReference;

/**
 * Delete a reference contact for a lead.
 * Cleans up both lead_references table and users table slot.
 */
const deleteLeadReference = async (req, res) => {
    try {
        const rawLeadId = req.params.leadId;
        const refParam = req.params.refId || req.body?.refId || req.query?.refId;
        const context = await (0, exports.resolveLeadContext)(rawLeadId);
        if (!context || !context.userId) {
            return res.status(404).json({ status: 'error', message: 'Lead not found' });
        }

        const leadId = context.id;
        const userId = context.userId;
        const managerName = req.creditManager?.name || 'Credit Officer';
        const managerId = req.creditManager?.id || null;

        const { slot_index, mobile, name: refName } = req.body || {};
        let deletedCount = 0;
        let deletedName = refName || '';
        let targetSlot = slot_index ? Number(slot_index) : null;

        // 1. Check if refParam is numeric PK in lead_references
        if (refParam && /^\d+$/.test(String(refParam))) {
            const numParam = Number(refParam);
            const [byPk] = await db_1.default.query(
                `SELECT * FROM lead_references WHERE id = ? AND (lead_id = ? OR user_id = ?) LIMIT 1`,
                [numParam, leadId, userId]
            );
            if (Array.isArray(byPk) && byPk.length > 0) {
                targetSlot = byPk[0].slot_index;
                deletedName = byPk[0].name || deletedName;
                await db_1.default.query(`DELETE FROM lead_references WHERE id = ?`, [numParam]);
                deletedCount++;
            } else if (numParam >= 1 && numParam <= 12) {
                targetSlot = numParam;
                const [bySlot] = await db_1.default.query(
                    `SELECT * FROM lead_references WHERE (lead_id = ? OR user_id = ?) AND slot_index = ?`,
                    [leadId, userId, targetSlot]
                );
                if (Array.isArray(bySlot) && bySlot.length > 0) {
                    deletedName = bySlot[0].name || deletedName;
                    await db_1.default.query(
                        `DELETE FROM lead_references WHERE (lead_id = ? OR user_id = ?) AND slot_index = ?`,
                        [leadId, userId, targetSlot]
                    );
                    deletedCount++;
                }
            }
        }

        // Check by mobile
        if (mobile) {
            const cleanMobile = String(mobile).replace(/\D/g, '').slice(-10);
            if (cleanMobile) {
                const [byMob] = await db_1.default.query(
                    `SELECT slot_index, name FROM lead_references WHERE (lead_id = ? OR user_id = ?) AND mobile LIKE ?`,
                    [leadId, userId, `%${cleanMobile}`]
                );
                if (Array.isArray(byMob) && byMob.length > 0) {
                    if (!targetSlot) targetSlot = byMob[0].slot_index;
                    if (!deletedName) deletedName = byMob[0].name;
                    await db_1.default.query(
                        `DELETE FROM lead_references WHERE (lead_id = ? OR user_id = ?) AND mobile LIKE ?`,
                        [leadId, userId, `%${cleanMobile}`]
                    );
                    deletedCount++;
                }
            }
        }

        // 2. Also clear corresponding slot in users table
        const [uRows] = await db_1.default.query(`SELECT * FROM users WHERE id = ? LIMIT 1`, [userId]);
        if (Array.isArray(uRows) && uRows.length > 0) {
            const u = uRows[0];
            if (!targetSlot && mobile) {
                const cleanMob = String(mobile).replace(/\D/g, '').slice(-10);
                for (let i = 1; i <= 6; i++) {
                    const slotPhone = String(u[`reference${i}_phone`] || '').replace(/\D/g, '').slice(-10);
                    if (slotPhone === cleanMob) {
                        targetSlot = i;
                        break;
                    }
                }
            }
            if (!targetSlot && refName) {
                for (let i = 1; i <= 6; i++) {
                    if (String(u[`reference${i}_name`] || '').trim().toLowerCase() === String(refName).trim().toLowerCase()) {
                        targetSlot = i;
                        break;
                    }
                }
            }

            if (targetSlot && targetSlot >= 1 && targetSlot <= 6) {
                if (!deletedName) deletedName = u[`reference${targetSlot}_name`] || `Reference ${targetSlot}`;
                await db_1.default.query(
                    `UPDATE users SET 
                     reference${targetSlot}_name = NULL,
                     reference${targetSlot}_phone = NULL,
                     reference${targetSlot}_relation = NULL,
                     reference${targetSlot}_email = NULL,
                     reference${targetSlot}_address = NULL,
                     reference${targetSlot}_pan = NULL,
                     reference${targetSlot}_dob = NULL,
                     reference${targetSlot}_age = NULL,
                     reference${targetSlot}_gender = NULL,
                     reference${targetSlot}_loan_id = NULL,
                     reference${targetSlot}_score = NULL,
                     reference${targetSlot}_api_response = NULL,
                     reference${targetSlot}_status = NULL
                     WHERE id = ?`,
                    [userId]
                );
                deletedCount++;
            }
        }

        

        try {
            await db_1.default.query(`
                INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at)
                VALUES (?, ?, ?, 'DELETED_REFERENCE', ?, NOW())
            `, [
                leadId,
                managerId,
                managerName,
                `Deleted reference: ${deletedName || 'Reference'}`
            ]);
        } catch {}

        return res.status(200).json({
            status: 'success',
            message: `Reference contact "${deletedName || 'Reference'}" removed successfully.`,
            deletedCount
        });
    } catch (err) {
        console.error('[deleteLeadReference] Error:', err);
        return res.status(500).json({ status: 'error', message: err.message || 'Failed to delete reference contact' });
    }
};
exports.deleteLeadReference = deleteLeadReference;

/**
 * Get all reference contacts for a lead.
 */
const getLeadReferences = async (req, res) => {
    try {
        const rawLeadId = req.params.leadId;
        const context = await (0, exports.resolveLeadContext)(rawLeadId);
        if (!context || !context.userId) {
            return res.status(404).json({ status: 'error', message: 'Lead not found' });
        }

        const leadId = context.id;
        const userId = context.userId;

        const references = [];
        const seenMobiles = new Set();

        const [lrRows] = await db_1.default.query(
            `SELECT * FROM lead_references WHERE lead_id = ? OR user_id = ? ORDER BY slot_index ASC, id ASC`,
            [leadId, userId]
        );

        if (Array.isArray(lrRows) && lrRows.length > 0) {
            for (const lr of lrRows) {
                let apiParsed = null;
                try {
                    if (lr.api_response) apiParsed = typeof lr.api_response === 'string' ? JSON.parse(lr.api_response) : lr.api_response;
                } catch {}
                const prefillResult = apiParsed?.result || apiParsed?.data?.result || apiParsed?.data || {};
                let parsedAddr = lr.address || lr.selected_address || '';
                if (!parsedAddr && Array.isArray(prefillResult?.address) && prefillResult.address.length > 0) {
                    const a = prefillResult.address[0];
                    parsedAddr = [a.first_line_of_address, a.second_line_of_address, a.third_line_of_address, a.city, a.state, a.postal_code].filter(Boolean).join(', ');
                }
                const normMobile = String(lr.mobile || '').replace(/\D/g, '').slice(-10);
                if (normMobile) seenMobiles.add(normMobile);

                references.push({
                    id: lr.id,
                    lead_reference_id: lr.id,
                    slot_index: lr.slot_index || (references.length + 1),
                    name: lr.name || '',
                    mobile: lr.mobile || '',
                    relationship: lr.relationship || `Reference ${lr.slot_index || (references.length + 1)}`,
                    prefill_name: prefillResult?.name || lr.name || null,
                    dob: lr.dob || prefillResult?.dob || null,
                    age: lr.age || prefillResult?.age || null,
                    gender: lr.gender || prefillResult?.gender || null,
                    pan: lr.pan || prefillResult?.pan || null,
                    email: lr.email || prefillResult?.email || null,
                    address: parsedAddr || null,
                    status: lr.status || 'ACTIVE',
                    score: lr.score || null,
                    has_prefill: Boolean(lr.pan || lr.dob || prefillResult?.name || parsedAddr)
                });
            }
        }

        const [uRows] = await db_1.default.query(`SELECT * FROM users WHERE id = ? LIMIT 1`, [userId]);
        if (Array.isArray(uRows) && uRows.length > 0) {
            const u = uRows[0];
            for (let i = 1; i <= 6; i++) {
                const rName = u[`reference${i}_name`];
                const rPhone = u[`reference${i}_phone`];
                const rRel = u[`reference${i}_relation`];
                if (!rName && !rPhone) continue;

                const normMobile = String(rPhone || '').replace(/\D/g, '').slice(-10);
                if (normMobile && seenMobiles.has(normMobile)) continue;
                if (normMobile) seenMobiles.add(normMobile);

                references.push({
                    id: null,
                    lead_reference_id: null,
                    slot_index: i,
                    name: rName || '',
                    mobile: rPhone || '',
                    relationship: rRel || `Reference ${i}`,
                    prefill_name: u[`reference${i}_prefill_name`] || rName || null,
                    dob: u[`reference${i}_dob`] || null,
                    age: u[`reference${i}_age`] || null,
                    gender: u[`reference${i}_gender`] || null,
                    pan: u[`reference${i}_pan`] || null,
                    email: u[`reference${i}_email`] || null,
                    address: u[`reference${i}_address`] || null,
                    status: u[`reference${i}_status`] || 'ACTIVE',
                    score: u[`reference${i}_score`] || null,
                    has_prefill: Boolean(u[`reference${i}_pan`] || u[`reference${i}_dob`] || u[`reference${i}_address`])
                });
            }
        }

        return res.status(200).json({
            status: 'success',
            data: references,
            count: references.length
        });
    } catch (err) {
        console.error('[getLeadReferences] Error:', err);
        return res.status(500).json({ status: 'error', message: err.message || 'Failed to fetch references' });
    }
};
exports.getLeadReferences = getLeadReferences;

/**
 * GET /api/credit-management/universal-search?q=...
 * Cross-department universal search returning exact current department, assigned staff + branch,
 * and workflow status for any matching lead regardless of stage.
 */
const universalSearchLeads = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ status: 'error', message: 'Unauthorized: Staff authentication required.' });
        }

        const rawQuery = String(req.query.q || req.query.search || '').trim();
        if (rawQuery.length < 2) {
            return res.status(200).json({
                status: 'success',
                data: [],
                count: 0
            });
        }

        const cleanDigits = rawQuery.replace(/\D/g, '');
        const numericIdMatch = rawQuery.match(/^(?:LEAD-|FL-LEAD-|GP-LEAD-|LN-|APP-)?(\d+)$/i);
        const exactNumericId = numericIdMatch ? Number(numericIdMatch[1]) : (/^\d+$/.test(rawQuery) ? Number(rawQuery) : 0);
        const likePattern = `%${rawQuery}%`;
        const digitsLike = cleanDigits.length >= 4 ? `%${cleanDigits}%` : likePattern;
        const limitNum = Math.min(30, Math.max(1, Number(req.query.limit) || 20));

        const [rows] = await db_1.default.query(
            `SELECT
                l.id,
                l.lead_number,
                l.lead_reference_no,
                l.application_no,
                l.user_id,
                COALESCE(NULLIF(TRIM(l.name), ''), NULLIF(TRIM(u.name), ''), NULLIF(TRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''), 'Applicant') AS customer_name,
                COALESCE(NULLIF(TRIM(l.mobile), ''), NULLIF(TRIM(u.mobile_number), ''), NULLIF(TRIM(u.phone), ''), 'N/A') AS mobile,
                COALESCE(NULLIF(TRIM(l.email), ''), NULLIF(TRIM(u.email), ''), '') AS email,
                COALESCE(NULLIF(TRIM(l.pan_number), ''), NULLIF(TRIM(u.pan_number), ''), '') AS pan_number,
                l.status,
                l.current_stage,
                l.credit_status,
                l.sanction_status,
                l.loan_id,
                l.loan_purpose,
                l.is_reloan,
                l.reloan_cycle,
                l.approved_amount,
                l.requested_amount,
                l.disbursed_amount,
                l.assigned_to,
                l.credit_assigned_to,
                l.credit_manager_id,
                l.sanction_assigned_to,
                l.sanction_manager_id,
                l.sanction_assigned_at,
                l.collection_agent,
                l.branch_id,
                l.reviewed_by,
                l.rejected_by,
                l.rejection_reason,
                l.updated_at,
                l.created_at,
                lb.name AS lead_branch_name,
                rm_u.id AS rm_id,
                rm_u.name AS rm_user_name,
                rm_u.role AS rm_user_role,
                rm_b.name AS rm_branch_name,
                cm_u.id AS credit_user_id,
                cm_u.name AS credit_user_name,
                cm_u.role AS credit_user_role,
                cm_b.name AS credit_branch_name,
                sm_u.id AS sanction_user_id,
                sm_u.name AS sanction_user_name,
                sm_u.role AS sanction_user_role,
                sm_u.is_universal AS sanction_user_is_universal,
                sm_b.name AS sanction_branch_name,
                col_u.id AS col_user_id,
                col_u.name AS col_user_name,
                col_b.name AS col_branch_name,
                rej_u.role AS rejected_by_role,
                rej_u.name AS rejected_by_user_name,
                rej_b.name AS rejected_by_branch_name,
                la.loan_account_number AS active_loan_account_number,
                la.status AS loan_account_status,
                la.assigned_agent AS loan_assigned_agent
             FROM leads l
             LEFT JOIN users u ON u.id = l.user_id
             LEFT JOIN branches lb ON lb.id = l.branch_id
             LEFT JOIN panel_users rm_u ON rm_u.id = l.assigned_to
             LEFT JOIN branches rm_b ON rm_b.id = rm_u.branch_id
             LEFT JOIN panel_users cm_u ON cm_u.id = COALESCE(l.credit_assigned_to, l.credit_manager_id)
             LEFT JOIN branches cm_b ON cm_b.id = cm_u.branch_id
             LEFT JOIN panel_users sm_u ON sm_u.id = COALESCE(l.sanction_assigned_to, l.sanction_manager_id)
             LEFT JOIN branches sm_b ON sm_b.id = sm_u.branch_id
             LEFT JOIN panel_users col_u ON (col_u.id = l.collection_agent OR col_u.name = l.collection_agent)
             LEFT JOIN branches col_b ON col_b.id = col_u.branch_id
             LEFT JOIN panel_users rej_u ON (rej_u.name = l.rejected_by OR rej_u.name = REPLACE(l.rejected_by, 'REJECTED BY ', '') OR rej_u.id = l.rejected_by)
             LEFT JOIN branches rej_b ON rej_b.id = rej_u.branch_id
             LEFT JOIN loan_accounts la ON la.id = (
                SELECT la2.id FROM loan_accounts la2
                WHERE la2.lead_id = l.id OR (l.loan_id IS NOT NULL AND l.loan_id != '' AND la2.loan_account_number = l.loan_id)
                ORDER BY la2.id DESC LIMIT 1
             )
             WHERE
                (? > 0 AND (l.id = ? OR l.user_id = ?))
                OR UPPER(COALESCE(l.lead_number, '')) LIKE UPPER(?)
                OR UPPER(COALESCE(l.loan_id, '')) LIKE UPPER(?)
                OR UPPER(COALESCE(l.application_no, '')) LIKE UPPER(?)
                OR UPPER(COALESCE(l.lead_reference_no, '')) LIKE UPPER(?)
                OR LOWER(COALESCE(l.name, '')) LIKE LOWER(?)
                OR LOWER(COALESCE(u.name, '')) LIKE LOWER(?)
                OR LOWER(COALESCE(CONCAT_WS(' ', u.first_name, u.last_name), '')) LIKE LOWER(?)
                OR COALESCE(l.mobile, '') LIKE ?
                OR COALESCE(u.mobile_number, '') LIKE ?
                OR COALESCE(l.alternate_mobile, '') LIKE ?
                OR UPPER(COALESCE(l.pan_number, '')) LIKE UPPER(?)
                OR UPPER(COALESCE(u.pan_number, '')) LIKE UPPER(?)
                OR LOWER(COALESCE(l.email, '')) LIKE LOWER(?)
                OR LOWER(COALESCE(u.email, '')) LIKE LOWER(?)
                OR UPPER(COALESCE(la.loan_account_number, '')) LIKE UPPER(?)
             ORDER BY
                CASE
                    WHEN UPPER(COALESCE(l.lead_number, '')) = UPPER(?) THEN 0
                    WHEN (? > 0 AND l.id = ?) THEN 1
                    WHEN COALESCE(l.mobile, '') = ? OR COALESCE(u.mobile_number, '') = ? THEN 2
                    WHEN UPPER(COALESCE(l.pan_number, '')) = UPPER(?) OR UPPER(COALESCE(u.pan_number, '')) = UPPER(?) THEN 3
                    ELSE 4
                END ASC,
                l.id DESC
             LIMIT ?`,
            [
                exactNumericId, exactNumericId, exactNumericId,
                likePattern, likePattern, likePattern, likePattern,
                likePattern, likePattern, likePattern,
                digitsLike, digitsLike, digitsLike,
                likePattern, likePattern,
                likePattern, likePattern,
                likePattern,
                rawQuery, exactNumericId, exactNumericId, rawQuery, rawQuery, rawQuery, rawQuery,
                limitNum
            ]
        );

        const list = Array.isArray(rows) ? rows : [];
        if (list.length === 0) {
            return res.status(200).json({ status: 'success', data: [], count: 0 });
        }

        // Batch-fetch latest logs for the matched leads so fallback custody staff names & branches match Lead Detail
        const matchedIds = list.map(r => r.id).filter(Boolean);
        const rmLogMap = new Map();
        const creditLogMap = new Map();
        const sanctionLogMap = new Map();
        const sanctionEntryAtMap = new Map();
        const recordEarliestSanctionAt = (lid, dt) => {
            if (!lid || !dt) return;
            const prev = sanctionEntryAtMap.get(lid);
            if (!prev || new Date(dt).getTime() < new Date(prev).getTime()) {
                sanctionEntryAtMap.set(lid, dt);
            }
        };

        if (matchedIds.length > 0) {
            try {
                const [tcLogs] = await db_1.default.query(
                    `SELECT t.lead_id, t.user_name, t.panel_user_id, b.name AS branch_name
                     FROM telecaller_panel_logs t
                     LEFT JOIN panel_users pu ON pu.id = t.panel_user_id
                     LEFT JOIN branches b ON b.id = pu.branch_id
                     WHERE t.lead_id IN (?) AND t.user_name IS NOT NULL AND t.user_name != '' AND t.user_name != 'System'
                     ORDER BY t.id DESC`,
                    [matchedIds]
                );
                for (const lg of (tcLogs || [])) {
                    if (!rmLogMap.has(lg.lead_id)) rmLogMap.set(lg.lead_id, lg);
                }
            } catch {}

            try {
                const [crLogs] = await db_1.default.query(
                    `SELECT c.lead_id, c.user_name, c.panel_user_id, c.new_status, c.action, c.created_at, b.name AS branch_name
                     FROM credit_panel_logs c
                     LEFT JOIN panel_users pu ON pu.id = c.panel_user_id
                     LEFT JOIN branches b ON b.id = pu.branch_id
                     WHERE c.lead_id IN (?) AND ((c.user_name IS NOT NULL AND c.user_name != '' AND c.user_name != 'System') OR UPPER(COALESCE(c.new_status, '')) LIKE '%SANCTION%')
                     ORDER BY c.id DESC`,
                    [matchedIds]
                );
                for (const lg of (crLogs || [])) {
                    if (!creditLogMap.has(lg.lead_id) && lg.user_name && lg.user_name !== 'System') creditLogMap.set(lg.lead_id, lg);
                    if (String(lg.new_status || '').toUpperCase().includes('SANCTION') || String(lg.action || '').toUpperCase() === 'CREDIT_APPROVE') {
                        recordEarliestSanctionAt(lg.lead_id, lg.created_at);
                    }
                }
            } catch {}

            try {
                const [pLogs] = await db_1.default.query(
                    `SELECT p.lead_id, p.panel_name, p.action, p.new_status, p.created_at, p.user_name, p.panel_user_id, b.name AS branch_name
                     FROM panel_logs p
                     LEFT JOIN panel_users pu ON pu.id = p.panel_user_id
                     LEFT JOIN branches b ON b.id = pu.branch_id
                     WHERE p.lead_id IN (?)
                     ORDER BY p.id DESC`,
                    [matchedIds]
                );
                for (const lg of (pLogs || [])) {
                    const pn = String(lg.panel_name || '').toUpperCase();
                    const ns = String(lg.new_status || '').toUpperCase();
                    const ac = String(lg.action || '').toUpperCase();
                    if (pn.includes('SANCTION') || ns.includes('SENT_TO_SANCTION') || ac === 'CREDIT_APPROVE') {
                        recordEarliestSanctionAt(lg.lead_id, lg.created_at);
                    }
                    if (!lg.user_name || lg.user_name === 'System') continue;
                    if ((pn === 'TELECALLER' || pn.includes('TELECALLER')) && !rmLogMap.has(lg.lead_id)) {
                        rmLogMap.set(lg.lead_id, lg);
                    } else if (pn.includes('SANCTION') && !sanctionLogMap.has(lg.lead_id) && lg.user_name !== 'Sanction Head') {
                        sanctionLogMap.set(lg.lead_id, lg);
                    }
                }
            } catch {}

            const missingSanctionDateIds = list.filter(x => !x.sanction_assigned_at && !sanctionEntryAtMap.has(x.id)).map(x => x.id);
            if (missingSanctionDateIds.length > 0) {
                try {
                    const [lahRows] = await db_1.default.query(
                        `SELECT lead_pk, MIN(created_at) AS first_sanction_at
                         FROM lead_assignment_history
                         WHERE lead_pk IN (?) AND UPPER(COALESCE(stage, '')) = 'SANCTION'
                         GROUP BY lead_pk`,
                        [missingSanctionDateIds]
                    );
                    for (const rowLah of (lahRows || [])) {
                        recordEarliestSanctionAt(rowLah.lead_pk, rowLah.first_sanction_at);
                    }
                } catch {}
            }
        }

        const results = list.map((r) => {
            const rawStatus = String(r.status || '').toUpperCase().trim();
            const rawStage = String(r.current_stage || '').toUpperCase().trim();
            const loanAccStatus = String(r.loan_account_status || '').toUpperCase().trim();

            const tcLog = rmLogMap.get(r.id);
            const crLog = creditLogMap.get(r.id);
            const snLog = sanctionLogMap.get(r.id);

            const rmRole = String(r.rm_user_role || '').toUpperCase();
            const rmName = tcLog?.user_name || ((r.rm_user_name && (rmRole === 'TELECALLER' || rmRole === 'RM')) ? r.rm_user_name : 'Telecaller Support');
            const rmBranch = tcLog?.branch_name || ((r.rm_user_name && (rmRole === 'TELECALLER' || rmRole === 'RM')) ? r.rm_branch_name : null) || r.lead_branch_name || null;

            const creditName = r.credit_user_name || crLog?.user_name || (r.reviewed_by && !String(r.reviewed_by).toLowerCase().includes('joti') ? r.reviewed_by : 'Credit Desk Queue');
            const creditBranch = r.credit_branch_name || crLog?.branch_name || r.lead_branch_name || null;

            const sanctionName = r.sanction_user_name || snLog?.user_name || 'Unassigned';
            const sanctionIsHead = (0, sanctionRoleHelper_1.isSanctionHeadIdentity)(r.sanction_user_id || r.sanction_assigned_to || r.sanction_manager_id, sanctionName, null, r.sanction_user_role);
            const sanctionBranch = (sanctionIsHead || r.sanction_user_is_universal)
                ? null
                : (r.sanction_branch_name || snLog?.branch_name || r.lead_branch_name || null);

            const isDisbursedOrAccounts = ['APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSED', 'ACTIVE', 'CLOSED'].includes(rawStatus) || ['ACCOUNTS', 'DISBURSED', 'DISBURSAL'].includes(rawStage);
            const accountsName = isDisbursedOrAccounts
                ? (r.reviewed_by && !String(r.reviewed_by).toLowerCase().includes('charanjeet') ? r.reviewed_by : 'Jivanshu Magon')
                : 'Pending Disbursal';
            const accountsBranch = isDisbursedOrAccounts ? (r.lead_branch_name || null) : null;

            const collectionName = r.col_user_name || r.collection_agent || r.loan_assigned_agent || (rawStatus === 'CLOSED' || loanAccStatus === 'CLOSED' ? 'Ashish Roy' : null);
            const collectionBranch = r.col_branch_name || r.lead_branch_name || null;

            let department = 'Telecaller / RM Desk';
            let departmentKey = 'TELECALLER';
            let currentHolderName = rmName;
            let currentHolderRole = 'Telecaller / RM';
            let currentHolderBranch = rmBranch;

            if (rawStatus === 'CLOSED' || rawStatus === 'SETTLED' || rawStatus === 'REPAID' || loanAccStatus === 'CLOSED') {
                department = 'Closed Loans (Collection & Recovery)';
                departmentKey = 'CLOSED';
                currentHolderName = collectionName || 'Ashish Roy';
                currentHolderRole = 'Collection & Recovery';
                currentHolderBranch = collectionBranch;
            } else if (rawStatus === 'DISBURSED' || rawStatus === 'ACTIVE' || rawStage === 'DISBURSED' || loanAccStatus === 'DISBURSED' || loanAccStatus === 'ACTIVE') {
                if (collectionName) {
                    department = 'Collection & Recovery (Active Loan)';
                    departmentKey = 'COLLECTION';
                    currentHolderName = collectionName;
                    currentHolderRole = 'Collection Officer';
                    currentHolderBranch = collectionBranch;
                } else {
                    department = 'Accounts & Disbursal (Active Loan)';
                    departmentKey = 'ACTIVE_LOAN';
                    currentHolderName = accountsName;
                    currentHolderRole = 'Accounts & Disbursal';
                    currentHolderBranch = accountsBranch;
                }
            } else if (['SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED'].includes(rawStatus) || ['ACCOUNTS', 'ACCOUNT', 'DISBURSAL'].includes(rawStage)) {
                department = 'Accounts & Disbursal';
                departmentKey = 'ACCOUNTS';
                currentHolderName = accountsName;
                currentHolderRole = 'Accounts & Disbursal';
                currentHolderBranch = accountsBranch;
            } else if (rawStatus.includes('REJECT') || rawStatus.includes('DECLINE') || rawStage === 'REJECTED') {
                const rejText = `${r.rejected_by || ''} ${r.rejected_by_role || ''} ${r.rejection_reason || ''}`.toUpperCase();
                if (rawStage === 'TELECALLER' || rejText.includes('TELECALLER') || rawStatus.includes('TELECALLER')) {
                    department = 'Rejected (Telecaller / RM Desk)';
                    currentHolderName = r.rejected_by_user_name || (r.rejected_by ? String(r.rejected_by).replace(/^REJECTED BY\s+/i, '') : rmName);
                    currentHolderRole = 'Telecaller / RM';
                    currentHolderBranch = r.rejected_by_branch_name || rmBranch;
                } else if (rawStage === 'TEAM_LEADER' || rejText.includes('TEAM_LEADER')) {
                    department = 'Rejected (Team Leader)';
                    currentHolderName = r.rejected_by_user_name || (r.rejected_by ? String(r.rejected_by).replace(/^REJECTED BY\s+/i, '') : rmName);
                    currentHolderRole = 'Team Leader';
                    currentHolderBranch = r.rejected_by_branch_name || rmBranch;
                } else if (rawStage === 'CREDIT' || rawStatus.includes('CREDIT')) {
                    department = 'Rejected (Credit Desk)';
                    currentHolderName = r.rejected_by_user_name || (r.rejected_by ? String(r.rejected_by).replace(/^REJECTED BY\s+/i, '') : creditName);
                    currentHolderRole = 'Credit Desk';
                    currentHolderBranch = r.rejected_by_branch_name || creditBranch;
                } else {
                    department = 'Rejected (Sanction Desk)';
                    currentHolderName = r.rejected_by_user_name || (r.rejected_by ? String(r.rejected_by).replace(/^REJECTED BY\s+/i, '') : sanctionName);
                    currentHolderRole = 'Sanction Desk';
                    currentHolderBranch = r.rejected_by_branch_name || sanctionBranch;
                }
                departmentKey = 'REJECTED';
            } else if (rawStatus.includes('HOLD') || rawStage === 'HOLD') {
                if (rawStatus === 'CREDIT_HOLD' && rawStage !== 'SANCTION') {
                    department = 'Hold (Credit Desk)';
                    currentHolderName = creditName;
                    currentHolderRole = 'Credit Desk';
                    currentHolderBranch = creditBranch;
                } else {
                    department = 'Hold (Sanction Desk)';
                    currentHolderName = sanctionName;
                    currentHolderRole = 'Sanction Desk';
                    currentHolderBranch = sanctionBranch;
                }
                departmentKey = 'HOLD';
            } else if (rawStatus === 'SENT_TO_CREDIT' || rawStatus === 'CAM_PENDING' || (rawStage === 'CREDIT' && !['SENT_TO_SANCTION', 'PROCEED_TO_CAM', 'CAM_SAVED', 'SANCTION_PENDING', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'AGREEMENT_SIGNED', 'VIDEO_KYC_PENDING', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_INITIATED', 'ENACH_ACTIVE'].includes(rawStatus))) {
                department = 'Credit Desk (Underwriting)';
                departmentKey = 'CREDIT';
                currentHolderName = creditName;
                currentHolderRole = 'Credit Manager';
                currentHolderBranch = creditBranch;
            } else if (
                ['NEW_LEAD', 'ONBOARDING_PENDING', 'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'TELECALLER_COMPLETED'].includes(rawStatus) ||
                (rawStage === 'TELECALLER' && !['SENT_TO_SANCTION', 'CAM_SAVED', 'SANCTION_PENDING', 'SANCTION_SENT', 'SANCTION_ACCEPTED'].includes(rawStatus) && !rawStatus.includes('AGREEMENT') && !rawStatus.includes('VIDEO_KYC') && !rawStatus.includes('ENACH'))
            ) {
                department = 'Telecaller / RM Desk';
                departmentKey = 'TELECALLER';
                currentHolderName = rmName;
                currentHolderRole = 'Telecaller / RM';
                currentHolderBranch = rmBranch;
            } else if (
                rawStage === 'SANCTION' ||
                Boolean(r.sanction_assigned_to || r.sanction_manager_id) ||
                [
                    'SENT_TO_SANCTION', 'PROCEED_TO_CAM', 'CAM_SAVED', 'SANCTION_PENDING',
                    'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_PENDING', 'AGREEMENT_SENT',
                    'AGREEMENT_ACCEPTED', 'AGREEMENT_SIGNED', 'VIDEO_KYC_PENDING', 'VIDEO_KYC_SENT',
                    'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_INITIATED', 'ENACH_ACTIVE'
                ].includes(rawStatus) ||
                rawStatus.includes('SANCTION') || rawStatus.includes('AGREEMENT') || rawStatus.includes('VIDEO_KYC') || rawStatus.includes('ENACH')
            ) {
                department = 'Sanction Desk';
                departmentKey = 'SANCTION';
                currentHolderName = sanctionName;
                currentHolderRole = 'Sanction Manager';
                currentHolderBranch = sanctionBranch;
            } else {
                department = 'Telecaller / RM Desk';
                departmentKey = 'TELECALLER';
                currentHolderName = rmName;
                currentHolderRole = 'Telecaller / RM';
                currentHolderBranch = rmBranch;
            }

            const inSanction = departmentKey === 'SANCTION' || String(department || '').toUpperCase().includes('SANCTION DESK');

            return {
                id: r.id,
                leadId: r.lead_number || `LEAD-${r.id}`,
                lead_number: r.lead_number || `LEAD-${r.id}`,
                user_id: r.user_id,
                name: r.customer_name,
                mobile: r.mobile,
                email: r.email,
                pan_number: r.pan_number,
                loan_id: r.loan_id || r.active_loan_account_number || null,
                loan_amount: Number(r.approved_amount || r.requested_amount || r.disbursed_amount || 0),
                is_reloan: Boolean(r.is_reloan === 1 || Number(r.reloan_cycle || 0) >= 1),
                reloan_cycle: (r.is_reloan === 1 || Number(r.reloan_cycle || 0) >= 1) ? `R${Math.max(1, Number(r.reloan_cycle || 1))}` : null,
                status: r.status || 'NEW_LEAD',
                current_stage: r.current_stage || departmentKey,
                department,
                departmentKey,
                inSanction,
                sanction_assigned_at: r.sanction_assigned_at || null,
                sanction_received_at: r.sanction_assigned_at || sanctionEntryAtMap.get(r.id) || null,
                sanctionReceivedAt: r.sanction_assigned_at || sanctionEntryAtMap.get(r.id) || null,
                currentHolderName,
                currentHolderRole,
                currentHolderBranch,
                leadBranchName: r.lead_branch_name || currentHolderBranch || null,
                custody: {
                    rm: { name: rmName, branch: rmBranch },
                    credit: { name: creditName, branch: creditBranch },
                    sanction: { name: sanctionName, branch: sanctionBranch },
                    accounts: { name: accountsName, branch: accountsBranch },
                    collection: { name: collectionName || 'Standard Queue', branch: collectionBranch }
                },
                updated_at: r.updated_at || r.created_at
            };
        });

        return res.status(200).json({
            status: 'success',
            data: results,
            count: results.length
        });
    } catch (error) {
        console.error('[universalSearchLeads] Error:', error);
        return res.status(500).json({ status: 'error', message: error.message || 'Universal search failed' });
    }
};
exports.universalSearchLeads = universalSearchLeads;

const getBranchesList = async (_req, res) => {
    try {
        const [rows] = await db_1.default.query(
            `SELECT id, name, code, city, state FROM branches WHERE UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE' ORDER BY id ASC`
        );
        return res.status(200).json({
            status: 'success',
            data: Array.isArray(rows) ? rows : []
        });
    } catch (error) {
        console.error('[getBranchesList] Error:', error);
        return res.status(500).json({ status: 'error', message: 'Failed to load branches' });
    }
};
exports.getBranchesList = getBranchesList;
