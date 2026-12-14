"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function (o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
        desc = { enumerable: true, get: function () { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function (o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function (o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function (o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function (o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generate14PageSanctionPdf = generate14PageSanctionPdf;
exports.generate18PageSanctionPdf = generate14PageSanctionPdf; // Backwards compatible alias
exports.generateSanctionPdf = generate14PageSanctionPdf;
exports.generateLoanAgreementPdf = generate14PageSanctionPdf;
exports.generate8PageLoanAgreementPdf = generate14PageSanctionPdf;

const pdf_lib_1 = require("pdf-lib");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const db_1 = __importDefault(require("../config/db"));
const documentStorage_1 = require("./documentStorage");
const fileUtils_1 = require("./fileUtils");
const aprCalculator_1 = require("./aprCalculator");

// A4 dimensions in PDF points (72 pt per inch)
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_LEFT = 40;
const MARGIN_RIGHT = 555;
const CONTENT_WIDTH = MARGIN_RIGHT - MARGIN_LEFT; // 515 pt

// Colors
const COLOR_BLACK = (0, pdf_lib_1.rgb)(0, 0, 0);
const COLOR_DARK = (0, pdf_lib_1.rgb)(0.1, 0.1, 0.1);
const COLOR_BORDER = (0, pdf_lib_1.rgb)(0.2, 0.2, 0.2);
const COLOR_HEADER_BG = (0, pdf_lib_1.rgb)(0.91, 0.91, 0.91);
const COLOR_WHITE = (0, pdf_lib_1.rgb)(1, 1, 1);
const COLOR_MUTED = (0, pdf_lib_1.rgb)(0.35, 0.35, 0.35);

/**
 * Main function to generate the dynamic 14-page Sanction Letter and Loan Agreement PDF
 * Supports real CAM parameters from database or optional customCamValues parameter.
 */
async function generate14PageSanctionPdf(leadId, customCamValues = {}) {
    const rawId = String(leadId || '').trim();
    if (!rawId) {
        throw new Error('leadId is required to generate Sanction Letter');
    }
    const cleanNum = Number(rawId.replace(/\D/g, '')) || 0;

    // 1. Fetch Lead context with resilient matching across all identifier variations
    const [leadRows] = await db_1.default.query(
        `SELECT l.*, l.id as lead_pk
         FROM leads l
         WHERE l.id = ? OR l.user_id = ? OR l.lead_number = ? OR l.lead_number = CONCAT('LEAD-', ?) OR l.lead_number LIKE CONCAT('%', ?)
         ORDER BY l.id DESC LIMIT 1`,
        [cleanNum, cleanNum, rawId, cleanNum, rawId]
    );
    const foundLead = Array.isArray(leadRows) && leadRows.length > 0 ? leadRows[0] : null;
    const resolvedUserId = foundLead?.user_id || cleanNum || 0;

    // 2. Fetch User, User Profile, Aadhaar, PAN, and Bank details
    let userData = null;
    let userProf = null;
    let aadhaarData = null;
    let panData = null;
    let appData = null;

    if (resolvedUserId) {
        const [uRows] = await db_1.default.query(`SELECT * FROM users WHERE id = ? LIMIT 1`, [resolvedUserId]);
        if (Array.isArray(uRows) && uRows.length > 0) userData = uRows[0];
    }
    if (!userData && rawId) {
        const [uRows2] = await db_1.default.query(`SELECT * FROM users WHERE mobile_number = ? LIMIT 1`, [rawId]);
        if (Array.isArray(uRows2) && uRows2.length > 0) userData = uRows2[0];
    }

    const uid = userData?.id || resolvedUserId;
    if (userData || foundLead) {
        userProf = {
            full_name: userData?.name || [userData?.first_name, userData?.last_name].filter(Boolean).join(' ') || foundLead?.name || 'Customer',
            personal_email: userData?.email || foundLead?.email,
            address: userData?.current_address,
            city: userData?.city,
            state: userData?.state,
            pincode: userData?.pincode,
            dob: userData?.date_of_birth,
            gender: userData?.gender
        };
        aadhaarData = {
            aadhaar_number: userData?.aadhaar_number,
            name: userData?.aadhaar_name || userProf.full_name,
            address: userData?.current_address
        };
        panData = {
            pan_number: userData?.pan_number || foundLead?.pan_number,
            pan_name: userProf.full_name
        };
        appData = {
            id: foundLead?.id,
            loan_amount: foundLead?.approved_amount || foundLead?.requested_amount,
            tenure_days: Number(foundLead?.tenure_days || 0) || undefined,
            status: foundLead?.status
        };
    }

    // 3. Fetch CAM Details (Source of Truth for Financials, scoped by loan cycle)
    const requestedCycle = String(customCamValues?.reloanCycle || '').toUpperCase();
    const isCycleR0 = requestedCycle === 'R0' || requestedCycle === 'FRESH';

    let reloanRecord = null;
    try {
        const [rRows] = await db_1.default.query(
            `SELECT * FROM reloans WHERE lead_id = ? OR reloan_number = ? OR (user_id = ? AND user_id > 0) ORDER BY id DESC LIMIT 1`,
            [foundLead?.id || cleanNum, String(foundLead?.lead_number || rawId), uid || 0]
        );
        if (Array.isArray(rRows) && rRows.length > 0) {
            reloanRecord = rRows[0];
        }
    } catch { }

    const isReloanCtx = Boolean(
        !isCycleR0 && (
            customCamValues?.isReloan ||
            requestedCycle.startsWith('R') ||
            foundLead?.is_reloan ||
            reloanRecord
        )
    );

    let dbCam = null;
    if (isReloanCtx && reloanRecord?.created_at) {
        const [camRows] = await db_1.default.query(
            `SELECT * FROM cam_details 
             WHERE (user_id = ? OR user_id = ? OR lead_id = ? OR lead_id = ? OR lead_id = CONCAT('LEAD-', ?) OR lead_id LIKE CONCAT('%', ?) OR application_id = ? OR application_id = ?)
               AND (created_at >= ? OR updated_at >= ?)
             ORDER BY id DESC LIMIT 1`,
            [uid || cleanNum, foundLead?.user_id || 0, String(foundLead?.lead_number || rawId), rawId, cleanNum, rawId, appData?.id || cleanNum, foundLead?.id || cleanNum, reloanRecord.created_at, reloanRecord.created_at]
        );
        if (Array.isArray(camRows) && camRows.length > 0) {
            dbCam = camRows[0];
        }
    } else if (isCycleR0 && reloanRecord?.created_at) {
        const [camRows] = await db_1.default.query(
            `SELECT * FROM cam_details 
             WHERE (user_id = ? OR user_id = ? OR lead_id = ? OR lead_id = ? OR lead_id = CONCAT('LEAD-', ?) OR lead_id LIKE CONCAT('%', ?) OR application_id = ? OR application_id = ?)
               AND created_at <= ?
             ORDER BY id ASC LIMIT 1`,
            [uid || cleanNum, foundLead?.user_id || 0, String(foundLead?.lead_number || rawId), rawId, cleanNum, rawId, appData?.id || cleanNum, foundLead?.id || cleanNum, reloanRecord.created_at]
        );
        if (Array.isArray(camRows) && camRows.length > 0) {
            dbCam = camRows[0];
        }
    } else {
        const [camRows] = await db_1.default.query(
            `SELECT * FROM cam_details 
             WHERE user_id = ? OR user_id = ? OR lead_id = ? OR lead_id = ? OR lead_id = CONCAT('LEAD-', ?) OR lead_id LIKE CONCAT('%', ?) OR application_id = ? OR application_id = ? 
             ORDER BY id DESC LIMIT 1`,
            [uid || cleanNum, foundLead?.user_id || 0, String(foundLead?.lead_number || rawId), rawId, cleanNum, rawId, appData?.id || cleanNum, foundLead?.id || cleanNum]
        );
        if (Array.isArray(camRows) && camRows.length > 0) {
            dbCam = camRows[0];
        }
    }

    // Resilient fallback when CAM details record is not in database yet:
    if (!dbCam) {
        let parsedLeadCam = null;
        if (foundLead?.cam_data_json) {
            try {
                parsedLeadCam = typeof foundLead.cam_data_json === 'string' ? JSON.parse(foundLead.cam_data_json) : foundLead.cam_data_json;
            } catch { }
        }
        if (!parsedLeadCam && !isCycleR0 && foundLead?.notes && typeof foundLead.notes === 'string') {
            const camMatch = foundLead.notes.match(/\[CAM_DATA\]([\s\S]*?)\[\/CAM_DATA\]/);
            if (camMatch && camMatch[1]) {
                try {
                    parsedLeadCam = JSON.parse(camMatch[1]);
                } catch { }
            }
        }
        const fallbackLoanAmt = Number(
            customCamValues?.loanApproved ||
            customCamValues?.loanAmount ||
            customCamValues?.loanRecommended ||
            parsedLeadCam?.loanApproved ||
            parsedLeadCam?.loanAmount ||
            (isReloanCtx ? (reloanRecord?.approved_amount || reloanRecord?.requested_amount) : 0) ||
            foundLead?.approved_amount ||
            foundLead?.requested_amount ||
            0
        );
        const fallbackTenure = Number(
            customCamValues?.tenure ||
            customCamValues?.tenureDays ||
            parsedLeadCam?.tenure ||
            parsedLeadCam?.tenureDays ||
            parsedLeadCam?.tenure_days ||
            (isReloanCtx ? reloanRecord?.tenure_days : 0) ||
            foundLead?.tenure_days ||
            30
        ) || 30;
        const fallbackRoi = Number(
            customCamValues?.roiDailyPercent ||
            parsedLeadCam?.roiDailyPercent ||
            (isReloanCtx ? reloanRecord?.interest_rate : 0) ||
            foundLead?.roi ||
            1
        ) || 1;
        const fallbackProcFee = Number(customCamValues?.processingFee || parsedLeadCam?.processingFee || (fallbackLoanAmt > 0 ? Number((fallbackLoanAmt * 0.10).toFixed(2)) : 0));
        const fallbackGst = Number(customCamValues?.gstOnProcessingFee || parsedLeadCam?.gstOnProcessingFee || (fallbackProcFee > 0 ? Number((fallbackProcFee * 0.18).toFixed(2)) : 0));
        const fallbackDocCharges = Number(customCamValues?.documentationCharges ?? parsedLeadCam?.documentationCharges ?? 0);
        const fallbackGstDoc = Number(customCamValues?.gstOnDocumentationCharges ?? (fallbackDocCharges > 0 ? Number((fallbackDocCharges * 0.18).toFixed(2)) : 0));
        const fallbackCfCharges = Number(customCamValues?.otherCharges ?? customCamValues?.cfCharges ?? parsedLeadCam?.otherCharges ?? 0);
        const fallbackGstCf = Number(customCamValues?.gstOnOtherCharges ?? (fallbackCfCharges > 0 ? Number((fallbackCfCharges * 0.18).toFixed(2)) : 0));
        const fallbackDisbDate = String(customCamValues?.disbursalDate || parsedLeadCam?.disbursalDate || '');
        const fallbackRepDate = String(customCamValues?.repayDate || parsedLeadCam?.repayDate || '');

        const fallbackAprCalc = (0, aprCalculator_1.calculateLoanApr)({
            loanAmount: fallbackLoanAmt,
            roiDailyPercent: fallbackRoi,
            tenureDays: fallbackTenure,
            processingFee: fallbackProcFee,
            gstOnProcessingFee: fallbackGst,
            documentationCharges: fallbackDocCharges,
            gstOnDocumentationCharges: fallbackGstDoc,
            otherCharges: fallbackCfCharges,
            gstOnOtherCharges: fallbackGstCf,
            disbursalDate: fallbackDisbDate,
            repayDate: fallbackRepDate,
            repaymentFrequency: 'Bullet'
        });

        dbCam = {
            loan_approved: fallbackLoanAmt,
            loan_amount: fallbackLoanAmt,
            loan_recommended: fallbackLoanAmt,
            tenure_days: fallbackAprCalc.validated.tenureDays,
            roi_daily_percent: fallbackRoi,
            interest_amount: fallbackAprCalc.validated.interestAmount,
            processing_fee: fallbackAprCalc.validated.processingFee,
            gst_on_processing_fee: fallbackAprCalc.validated.gstOnProcessingFee,
            insurance_charges: 0,
            documentation_charges: 0,
            gst_on_documentation_charges: 0,
            other_charges: 0,
            gst_on_other_charges: 0,
            net_disbursed_amount: fallbackAprCalc.validated.netDisbursedAmount,
            total_amount_payable: fallbackAprCalc.validated.totalAmountPayable,
            apr_percent: fallbackAprCalc.aprPercent,
            repayment_frequency: 'Bullet',
            disbursal_date: fallbackDisbDate,
            repay_date: fallbackRepDate
        };
    }

    let loanAmt = Number(
        customCamValues?.loanApproved ||
        customCamValues?.loanAmount ||
        customCamValues?.loanRecommended ||
        dbCam.loan_approved ||
        dbCam.loan_amount ||
        dbCam.loan_recommended ||
        0
    );
    if (!loanAmt || loanAmt <= 0) {
        loanAmt = Number(foundLead?.approved_amount || foundLead?.requested_amount || 0);
    }

    let tenureDays = Number(
        customCamValues?.tenure ||
        customCamValues?.tenureDays ||
        dbCam.tenure_days ||
        (isReloanCtx ? reloanRecord?.tenure_days : 0) ||
        foundLead?.tenure_days ||
        30
    );
    if (!tenureDays || tenureDays <= 0) tenureDays = 30;

    const rawRoiVal = Number(customCamValues?.roiDailyPercent ?? dbCam.roi_daily_percent);
    const roiDailyPercent = rawRoiVal > 0 ? rawRoiVal : 1;

    // 1. Processing Fee (10% of Loan Amount) and 18% GST on PF
    const procFee = customCamValues?.processingFee !== undefined
        ? Number(customCamValues.processingFee)
        : Number(Number(dbCam.processing_fee) > 0 ? dbCam.processing_fee : (loanAmt > 0 ? Number((loanAmt * 0.10).toFixed(2)) : 0));

    const gstOnProc = customCamValues?.gstOnProcessingFee !== undefined
        ? Number(customCamValues.gstOnProcessingFee)
        : Number(Number(dbCam.gst_on_processing_fee) > 0 ? dbCam.gst_on_processing_fee : (procFee > 0 ? Number((procFee * 0.18).toFixed(2)) : 0));

    // 2. Documentation Charges (strictly 0)
    const docCharges = 0;
    const gstOnDoc = 0;

    // 3. Other Charges (strictly 0)
    const cfCharges = 0;
    const gstOnCf = 0;

    const insuranceCharges = 0;

    const disbursalDate = String(customCamValues?.disbursalDate || dbCam.disbursal_date || new Date().toISOString().slice(0, 10));
    let repayDate = String(customCamValues?.repayDate || '');
    if (!repayDate) {
        if (customCamValues?.tenure || customCamValues?.tenureDays || !dbCam.repay_date) {
            const d = (0, aprCalculator_1.parseDateSafe)(disbursalDate);
            if (d && !isNaN(d.getTime())) {
                const r = new Date(d.getTime() + (tenureDays * 86400000));
                repayDate = r.toISOString().slice(0, 10);
            }
        } else {
            repayDate = String(dbCam.repay_date || '');
        }
    }
    const repaymentFrequency = String(customCamValues?.repaymentFrequency || dbCam.repayment_frequency || 'Bullet');
    const penalRoiStr = String(customCamValues?.penalRoi || dbCam.penal_roi || '2% Per Day');

    // Centralized RBI-prescribed APR calculation and mathematical consistency validation
    const aprCalc = (0, aprCalculator_1.calculateLoanApr)({
        loanAmount: loanAmt,
        roiDailyPercent,
        tenureDays,
        processingFee: procFee,
        gstOnProcessingFee: gstOnProc,
        documentationCharges: docCharges,
        gstOnDocumentationCharges: gstOnDoc,
        otherCharges: cfCharges,
        gstOnOtherCharges: gstOnCf,
        insuranceCharges,
        interestAmount: (loanAmt > 0 && roiDailyPercent > 0 && tenureDays > 0)
            ? Number((loanAmt * (roiDailyPercent / 100) * tenureDays).toFixed(2))
            : (customCamValues?.interestAmount ? Number(customCamValues.interestAmount) : (Number(dbCam.interest_amount) > 0 ? Number(dbCam.interest_amount) : 0)),
        disbursalDate,
        repayDate,
        repaymentFrequency,
        repaymentSchedule: customCamValues?.repaymentSchedule || dbCam?.repayment_schedule
    });

    // Mathematically validated figures for PDF rendering
    const procFeeInclusive = Number((aprCalc.validated.processingFee + aprCalc.validated.gstOnProcessingFee).toFixed(2));
    const docChargesInclusive = Number((docCharges + gstOnDoc).toFixed(2));
    const cfChargesInclusive = Number((cfCharges + gstOnCf).toFixed(2));
    const totalUpfrontCharges = aprCalc.validated.totalUpfrontCharges;
    const netDisb = aprCalc.validated.netDisbursedAmount;
    const interestAmt = aprCalc.validated.interestAmount;
    const totalPayable = aprCalc.validated.totalAmountPayable;
    const aprPercent = aprCalc.aprPercent;

    // Resolution of Borrower Details
    const borrowerName = String(userData?.name || foundLead?.name || userProf?.full_name || aadhaarData?.full_name || panData?.pan_name || customCamValues?.borrowerName || 'Valued Customer').trim();

    const applicationNo = String(foundLead?.lead_number || userData?.lead_number || rawId);
    const loanIdStr = String(foundLead?.id || appData?.id || userData?.id || cleanNum);
    const panNumber = String(userData?.pan_number || panData?.pan_number || foundLead?.pan_number || '').trim();
    const aadhaarNumber = String(userData?.aadhaar_number || aadhaarData?.aadhaar_number || '').trim();
    const mobileNumber = String(userData?.mobile_number || foundLead?.mobile || userProf?.personal_mobile || '').trim();
    const alternateMobile = String(userData?.phone || userData?.reference1_phone || '').trim();
    const emailAddress = String(userData?.email || foundLead?.email || userProf?.personal_email || '').trim();
    const residentialAddress = String(userData?.current_address || aadhaarData?.address || userProf?.address || '').trim();
    const employerName = String(userData?.employer_name || '').trim();
    const officeAddress = employerName ? `${employerName}, ${residentialAddress}` : residentialAddress;
    let dobStr = '';
    const rawDob = userData?.date_of_birth;
    if (rawDob) {
        if (typeof rawDob === 'string') {
            const cleanDob = rawDob.trim();
            if (/^\d{4}-\d{2}-\d{2}/.test(cleanDob)) {
                const [y, m, d] = cleanDob.slice(0, 10).split('-');
                dobStr = `${d}-${m}-${y}`;
            } else if (/^\d{2}[-/]\d{2}[-/]\d{4}/.test(cleanDob)) {
                dobStr = cleanDob.replace(/\//g, '-');
            } else {
                dobStr = cleanDob;
            }
        } else if (rawDob instanceof Date) {
            const d = String(rawDob.toLocaleDateString('en-GB', { day: '2-digit', timeZone: 'Asia/Kolkata' }));
            const m = String(rawDob.toLocaleDateString('en-GB', { month: '2-digit', timeZone: 'Asia/Kolkata' }));
            const y = String(rawDob.toLocaleDateString('en-GB', { year: 'numeric', timeZone: 'Asia/Kolkata' }));
            dobStr = `${d}-${m}-${y}`;
        }
    }
    if (!dobStr && userData?.pan_data) {
        try {
            const parsedPan = typeof userData.pan_data === 'string' ? JSON.parse(userData.pan_data) : userData.pan_data;
            const pDob = parsedPan?.data?.dob || parsedPan?.dob;
            if (pDob) dobStr = String(pDob).replace(/\//g, '-');
        } catch { }
    }
    if (!dobStr && userData?.aadhaar_data) {
        try {
            const parsedAadhaar = typeof userData.aadhaar_data === 'string' ? JSON.parse(userData.aadhaar_data) : userData.aadhaar_data;
            const aDob = parsedAadhaar?.aadhaar_xml_data?.dob || parsedAadhaar?.digilocker_metadata?.dob || parsedAadhaar?.dob;
            if (aDob) dobStr = String(aDob).replace(/\//g, '-');
        } catch { }
    }
    const formatAadhaarDisplay = (val) => {
        if (!val) return 'NA';
        const str = String(val).trim();
        if (!str || str.toUpperCase() === 'NA') return 'NA';
        const last4Match = str.match(/\d{4}$/);
        if (last4Match) {
            return `XXXX-XXXX-${last4Match[0]}`;
        }
        const clean = str.replace(/[\s-]/g, '');
        if (clean.length >= 4) {
            return `XXXX-XXXX-${clean.slice(-4)}`;
        }
        return `XXXX-XXXX-${clean}`;
    };

    const maritalStatus = String(userData?.marital_status || '').trim();
    const genderStr = String(userData?.gender || '').toUpperCase().trim();
    const monthlyIncome = String(dbCam.appraised_salary || userData?.monthly_income || foundLead?.monthly_income || '0');
    const residenceType = String(userData?.residence_type || 'OWNED').toUpperCase();

    // Residence Since: Fetch strictly from DB (do NOT use date of application / created_at)
    let residenceSince = '';
    const rawResSince = userData?.residence_since || userData?.residenceSince || userData?.staying_since || foundLead?.residence_since || customCamValues?.residenceSince || '';
    if (rawResSince) {
        try {
            const d = new Date(rawResSince);
            if (!isNaN(d.getTime())) {
                const day = String(d.getDate()).padStart(2, '0');
                const month = String(d.getMonth() + 1).padStart(2, '0');
                const year = d.getFullYear();
                residenceSince = `${day}-${month}-${year}`;
            } else {
                residenceSince = String(rawResSince).trim();
            }
        } catch {
            residenceSince = String(rawResSince).trim();
        }
    } else if (uid) {
        try {
            const [bRows] = await db_1.default.query(
                `SELECT reported_date FROM bureau_addresses WHERE user_id = ? AND reported_date IS NOT NULL ORDER BY id DESC LIMIT 1`,
                [uid]
            );
            if (Array.isArray(bRows) && bRows.length > 0 && bRows[0].reported_date) {
                const bDate = new Date(bRows[0].reported_date);
                if (!isNaN(bDate.getTime())) {
                    const day = String(bDate.getDate()).padStart(2, '0');
                    const month = String(bDate.getMonth() + 1).padStart(2, '0');
                    const year = bDate.getFullYear();
                    residenceSince = `${day}-${month}-${year}`;
                }
            }
        } catch { }
    }
    const cityStr = String(userData?.city || 'Hyderabad').trim();
    const stateStr = String(userData?.state || 'Telangana').trim();
    const pincodeStr = String(userData?.pincode || '').trim();
    const purposeOfLoan = String(dbCam.end_use || foundLead?.loan_purpose || 'PERSONAL').toUpperCase();

    // Bank Details
    const bankName = String(userData?.bank_name || '').trim();
    const accountNumber = String(userData?.account_number || '').trim();
    const ifscCode = String(userData?.ifsc_code || '').trim();
    const branchAddress = String(userData?.branch_name || '').trim();
    const accountType = String(userData?.account_type || 'Savings').trim();

    // Digital Acceptance Audit Log
    let slRecord = null;
    try {
        const slCandidates = [applicationNo, String(uid), rawId, String(cleanNum), `LEAD-${cleanNum}`].filter(Boolean);
        const [slRows] = await db_1.default.query(
            `SELECT * FROM sanction_letters WHERE lead_id IN (?) ORDER BY id DESC LIMIT 1`,
            [slCandidates]
        );
        if (Array.isArray(slRows) && slRows.length > 0) slRecord = slRows[0];
    } catch (e) { }

    const otpSentTo = slRecord?.otp_sent_to || mobileNumber;
    const otpEnteredAt = slRecord?.accepted_at
        ? new Date(slRecord.accepted_at).toISOString().replace('T', ' ').slice(0, 19)
        : '-';
    const deviceUsed = slRecord?.device_used || userData?.device_model || '-';
    const ipAddress = slRecord?.ip_address || userData?.ip_address || '-';

    // 4. Create PDF Document
    const pdfDoc = await pdf_lib_1.PDFDocument.create();
    const fontRegular = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.HelveticaBold);
    const fontItalic = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.HelveticaOblique);

    // Try to load borrower selfie/aadhaar photo if available
    let selfieImage = null;
    try {
        let selfieBuffer = null;

        // 1. Check borrower Aadhaar data in userData or users table
        let rawAadhaar = userData?.aadhaar_data;
        if (!rawAadhaar && uid) {
            try {
                const [uRows] = await db_1.default.query(`SELECT aadhaar_data FROM users WHERE id = ? LIMIT 1`, [uid]);
                if (Array.isArray(uRows) && uRows.length > 0) rawAadhaar = uRows[0].aadhaar_data;
            } catch (e) { }
        }
        if (rawAadhaar) {
            try {
                const parsed = typeof rawAadhaar === 'string' ? JSON.parse(rawAadhaar) : rawAadhaar;
                const b64 = parsed?.aadhaar_xml_data?.profile_image || parsed?.profile_image || parsed?.photo || parsed?.image;
                if (b64 && typeof b64 === 'string') {
                    const cleanB64 = b64.replace(/^data:image\/[a-zA-Z]+;base64,/, '').trim();
                    selfieBuffer = Buffer.from(cleanB64, 'base64');
                }
            } catch (e) { }
        }

        // 2. If not found in Aadhaar, check user selfie_url from filesystem
        if (!selfieBuffer && userData?.selfie_url) {
            const candidatePaths = [
                userData.selfie_url,
                path.join((0, fileUtils_1.getUploadsBaseDir)(), path.basename(userData.selfie_url)),
                path.resolve(process.cwd(), userData.selfie_url.replace(/^\//, ''))
            ];
            for (const p of candidatePaths) {
                if (fs.existsSync(p)) {
                    selfieBuffer = fs.readFileSync(p);
                    break;
                }
            }
        }

        // 3. Fallback to customer_documents
        if (!selfieBuffer && uid) {
            const [docRows] = await db_1.default.query(
                `SELECT file_path, file_name FROM customer_documents 
                 WHERE user_id = ? AND (doc_type LIKE '%SELFIE%' OR doc_type LIKE '%PHOTO%') 
                 ORDER BY id DESC LIMIT 1`,
                [uid]
            );
            if (Array.isArray(docRows) && docRows.length > 0) {
                const docPath = docRows[0].file_path || docRows[0].file_name;
                const candidatePaths = [
                    docPath,
                    path.join((0, fileUtils_1.getUploadsBaseDir)(), path.basename(docPath)),
                    path.resolve(process.cwd(), String(docPath).replace(/^\//, ''))
                ];
                for (const p of candidatePaths) {
                    if (fs.existsSync(p)) {
                        selfieBuffer = fs.readFileSync(p);
                        break;
                    }
                }
            }
        }

        if (selfieBuffer && selfieBuffer.length > 0) {
            const uint8 = new Uint8Array(selfieBuffer);
            if (uint8[0] === 0xFF && uint8[1] === 0xD8) {
                selfieImage = await pdfDoc.embedJpg(uint8);
            } else if (uint8[0] === 0x89 && uint8[1] === 0x50) {
                selfieImage = await pdfDoc.embedPng(uint8);
            }
        }
    } catch (photoErr) {
        console.warn('[sanctionPdfGenerator] Note on borrower photo embed:', photoErr.message);
    }

    // Embed Waqt Finance Header Logo
    let waqtLogoImage = null;
    try {
        let logoBuffer = null;
        try {
            const { WAQT_LOGO_BASE64 } = require('../assets/waqtAssets');
            if (WAQT_LOGO_BASE64) logoBuffer = Buffer.from(WAQT_LOGO_BASE64, 'base64');
        } catch (e) { }

        if (!logoBuffer) {
            const logoPath = path.resolve(__dirname, '../assets/waqt_logo.png');
            if (fs.existsSync(logoPath)) logoBuffer = fs.readFileSync(logoPath);
        }

        if (logoBuffer && logoBuffer.length > 0) {
            waqtLogoImage = await pdfDoc.embedPng(new Uint8Array(logoBuffer));
        }
    } catch (assetErr) {
        console.warn('[sanctionPdfGenerator] Note on Waqt Finance logo embed:', assetErr.message);
    }

    // --- Helper Drawing Utilities ---
    const drawParagraph = (page, text, startY, fontSize = 8, lineHeight = 11, maxWidth = CONTENT_WIDTH, leftX = MARGIN_LEFT, font = fontRegular, color = COLOR_DARK) => {
        const words = String(text).split(' ');
        let line = '';
        let currentY = startY;
        for (let n = 0; n < words.length; n++) {
            const testLine = line + words[n] + ' ';
            const testWidth = font.widthOfTextAtSize(testLine, fontSize);
            if (testWidth > maxWidth && n > 0) {
                page.drawText(line.trim(), { x: leftX, y: currentY, size: fontSize, font, color });
                line = words[n] + ' ';
                currentY -= lineHeight;
            } else {
                line = testLine;
            }
        }
        if (line.trim().length > 0) {
            page.drawText(line.trim(), { x: leftX, y: currentY, size: fontSize, font, color });
            currentY -= lineHeight;
        }
        return currentY;
    };

    const drawWaqtHeader = (page, pageNum, totalPages) => {
        // Logo in top-left corner
        const logoY = pageNum === 1 ? 802 : 804;
        if (waqtLogoImage) {
            const logoW = 28;
            const logoH = 28;
            page.drawImage(waqtLogoImage, {
                x: MARGIN_LEFT,
                y: logoY - 2,
                width: logoW,
                height: logoH
            });
            page.drawText("WAQT FINANCE PVT LTD", {
                x: MARGIN_LEFT + 34,
                y: logoY + 7,
                size: 9.5,
                font: fontBold,
                color: (0, pdf_lib_1.rgb)(0.08, 0.2, 0.45)
            });
        } else {
            page.drawText("WAQT FINANCE PVT LTD", {
                x: MARGIN_LEFT,
                y: 811,
                size: 10,
                font: fontBold,
                color: (0, pdf_lib_1.rgb)(0.08, 0.2, 0.45)
            });
        }

        // Header separator line and subtle section label on subsequent pages
        if (pageNum > 1) {
            page.drawLine({
                start: { x: MARGIN_LEFT, y: 798 },
                end: { x: MARGIN_RIGHT, y: 798 },
                thickness: 0.5,
                color: (0, pdf_lib_1.rgb)(0.85, 0.85, 0.85)
            });
            let sectionTitle = "WAQT FINANCE PVT LTD";
            if (pageNum <= 3) sectionTitle = "KEY FACT STATEMENT & SCHEDULE";
            else if (pageNum <= 11) sectionTitle = "OFFICIAL LOAN AGREEMENT";
            else sectionTitle = "SCHEDULES & AUDIT TRAIL";

            page.drawText(sectionTitle, {
                x: MARGIN_RIGHT - fontBold.widthOfTextAtSize(sectionTitle, 6.5),
                y: 806,
                size: 6.5,
                font: fontBold,
                color: COLOR_MUTED
            });
        }
    };

    const drawWaqtFooter = (page, pageNum, totalPages) => {
        // Horizontal separator line above footer
        page.drawLine({
            start: { x: MARGIN_LEFT, y: 68 },
            end: { x: MARGIN_RIGHT, y: 68 },
            thickness: 0.5,
            color: (0, pdf_lib_1.rgb)(0.82, 0.82, 0.82)
        });

        const titleText = "WAQT FINANCE PVT LTD";
        const lineOffice = "Office: BSI Business Park, Sector 63, Noida, UP - 201301";
        const lineContact = "Helpline: +91 92170 86610  |  Email: customercare@waqtfinance.com  |  Website: www.waqtfinance.com";
        const lineLsp = "Lending Service Provider: Friendly Salary (support@friendlysalary.com | 7669100120)";

        const titleSize = 8.5;
        const bodySize = 5.8;
        const colorBlue = (0, pdf_lib_1.rgb)(0.08, 0.2, 0.45);
        const colorGray = (0, pdf_lib_1.rgb)(0.35, 0.35, 0.35);

        // Left-aligned brand header & address information
        const textLeftX = MARGIN_LEFT;
        page.drawText(titleText, {
            x: textLeftX,
            y: 56,
            size: titleSize,
            font: fontBold,
            color: colorBlue
        });

        page.drawText(lineOffice, {
            x: textLeftX,
            y: 45,
            size: bodySize,
            font: fontRegular,
            color: colorGray
        });

        page.drawText(lineContact, {
            x: textLeftX,
            y: 35.5,
            size: bodySize,
            font: fontRegular,
            color: colorGray
        });

        page.drawText(lineLsp, {
            x: textLeftX,
            y: 26,
            size: bodySize,
            font: fontRegular,
            color: colorGray
        });

        // Vertical divider separating address block from page number
        const dividerX = 490;
        page.drawLine({
            start: { x: dividerX, y: 64 },
            end: { x: dividerX, y: 22 },
            thickness: 0.5,
            color: (0, pdf_lib_1.rgb)(0.82, 0.82, 0.82)
        });

        // Page Numbering vertically centered to the right of the vertical divider
        const pageText = `Page ${pageNum} of ${totalPages}`;
        const pageTextWidth = fontRegular.widthOfTextAtSize(pageText, 7.0);
        page.drawText(pageText, {
            x: dividerX + ((MARGIN_RIGHT - dividerX) / 2) - (pageTextWidth / 2),
            y: 42,
            size: 7.0,
            font: fontRegular,
            color: (0, pdf_lib_1.rgb)(0.45, 0.45, 0.45)
        });
    }

    const drawGridTable = (page, { x = MARGIN_LEFT, startY, colWidths, headers = [], rows = [], fontSize = 7.5, headerHeight = 20, defaultRowHeight = 18 }) => {
        const totalWidth = colWidths.reduce((a, b) => a + b, 0);
        let currentY = startY;

        // Draw Headers if provided
        if (headers && headers.length > 0) {
            page.drawRectangle({
                x,
                y: currentY - headerHeight,
                width: totalWidth,
                height: headerHeight,
                color: COLOR_HEADER_BG,
                borderWidth: 0.6,
                borderColor: COLOR_BORDER
            });
            let colX = x;
            headers.forEach((h, idx) => {
                if (idx > 0) {
                    page.drawLine({
                        start: { x: colX, y: currentY },
                        end: { x: colX, y: currentY - headerHeight },
                        thickness: 0.6,
                        color: COLOR_BORDER
                    });
                }
                page.drawText(String(h), {
                    x: colX + 5,
                    y: currentY - headerHeight + 6,
                    size: fontSize,
                    font: fontBold,
                    color: COLOR_BLACK
                });
                colX += colWidths[idx];
            });
            currentY -= headerHeight;
        }

        // Draw Rows
        for (const row of rows) {
            const cells = row.cells || row;
            // Pre-process all cells to calculate wrapped lines and actual needed height
            const preparedCells = cells.map((cell, idx) => {
                const cellVal = typeof cell === 'object' ? cell.text : String(cell !== undefined && cell !== null ? cell : '');
                const isBold = typeof cell === 'object' && cell.bold;
                const cellFont = isBold ? fontBold : fontRegular;
                const cellColor = (typeof cell === 'object' && cell.color) || COLOR_BLACK;
                const maxCellWidth = Math.max(20, (colWidths[idx] || 100) - 10);

                const rawSegments = String(cellVal).split('\n');
                let lines = [];
                rawSegments.forEach(seg => {
                    const words = seg.trim().split(/\s+/);
                    let curLine = '';
                    words.forEach(w => {
                        if (!w) return;
                        const candidate = curLine ? `${curLine} ${w}` : w;
                        if (cellFont.widthOfTextAtSize(candidate, fontSize) > maxCellWidth) {
                            if (curLine) {
                                lines.push(curLine);
                                curLine = '';
                            }
                            if (cellFont.widthOfTextAtSize(w, fontSize) > maxCellWidth) {
                                let subWord = '';
                                for (const char of w) {
                                    if (cellFont.widthOfTextAtSize(subWord + char, fontSize) > maxCellWidth) {
                                        if (subWord) lines.push(subWord);
                                        subWord = char;
                                    } else {
                                        subWord += char;
                                    }
                                }
                                curLine = subWord;
                            } else {
                                curLine = w;
                            }
                        } else {
                            curLine = candidate;
                        }
                    });
                    if (curLine) lines.push(curLine);
                });
                if (lines.length === 0) lines = [''];

                return {
                    lines,
                    cellFont,
                    cellColor
                };
            });

            const maxLines = Math.max(...preparedCells.map(c => c.lines.length), 1);
            const lineSpacing = fontSize + 2.5;
            const minHeightForLines = (maxLines * lineSpacing) + 8;
            const rHeight = Math.max(row.height || defaultRowHeight, minHeightForLines);

            page.drawRectangle({
                x,
                y: currentY - rHeight,
                width: totalWidth,
                height: rHeight,
                color: row.bg || COLOR_WHITE,
                borderWidth: 0.6,
                borderColor: COLOR_BORDER
            });

            let colX = x;
            preparedCells.forEach((prepCell, idx) => {
                if (idx > 0) {
                    page.drawLine({
                        start: { x: colX, y: currentY },
                        end: { x: colX, y: currentY - rHeight },
                        thickness: 0.6,
                        color: COLOR_BORDER
                    });
                }

                const totalTextHeight = prepCell.lines.length * lineSpacing;
                let textY = currentY - ((rHeight - totalTextHeight) / 2) - (fontSize * 0.85);

                prepCell.lines.forEach(l => {
                    page.drawText(l.trim(), {
                        x: colX + 5,
                        y: textY,
                        size: fontSize,
                        font: prepCell.cellFont,
                        color: prepCell.cellColor
                    });
                    textY -= lineSpacing;
                });

                colX += colWidths[idx];
            });

            currentY -= rHeight;
        }
        return currentY;
    };

    // ═══════════════════════════════════════════════════════════════════════════
    // PAGE 1: KEY FACT STATEMENT & SCHEDULE
    // ═══════════════════════════════════════════════════════════════════════════
    const p1 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    let y = 800;

    // Main Title
    const title1 = "KEY FACT STATEMENT";
    p1.drawText(title1, {
        x: (PAGE_WIDTH / 2) - (fontBold.widthOfTextAtSize(title1, 14) / 2),
        y,
        size: 14,
        font: fontBold,
        color: COLOR_BLACK
    });
    y -= 18;

    const sub1 = "NAME OF REGULATED ENTITY: WAQT FINANCE PVT LTD";
    p1.drawText(sub1, {
        x: (PAGE_WIDTH / 2) - (fontBold.widthOfTextAtSize(sub1, 9) / 2),
        y,
        size: 9,
        font: fontBold,
        color: COLOR_BLACK
    });
    y -= 22;

    // Header Grey Banner: SCHEDULE-CUM-KEY FACT STATEMENT
    const bannerH = 22;
    p1.drawRectangle({
        x: MARGIN_LEFT,
        y: y - bannerH,
        width: CONTENT_WIDTH,
        height: bannerH,
        color: COLOR_HEADER_BG,
        borderWidth: 0.6,
        borderColor: COLOR_BORDER
    });
    const bannerText = "SCHEDULE-CUM-KEY FACT STATEMENT";
    p1.drawText(bannerText, {
        x: (PAGE_WIDTH / 2) - (fontBold.widthOfTextAtSize(bannerText, 10) / 2),
        y: y - bannerH + 7,
        size: 10,
        font: fontBold,
        color: COLOR_BLACK
    });
    y -= bannerH;

    // Metadata Grid (2 rows) with photo spanning on right
    // Width breakdown: col1: 85, col2: 110, col3: 80, col4: 155, col5(photo): 85 (Total = 515)
    const metaRowH = 34;
    const gridTop = y;
    p1.drawRectangle({
        x: MARGIN_LEFT,
        y: gridTop - (metaRowH * 2),
        width: CONTENT_WIDTH,
        height: metaRowH * 2,
        color: COLOR_WHITE,
        borderWidth: 0.6,
        borderColor: COLOR_BORDER
    });
    // Horizontal divider between rows 1 and 2
    p1.drawLine({
        start: { x: MARGIN_LEFT, y: gridTop - metaRowH },
        end: { x: MARGIN_LEFT + CONTENT_WIDTH - 85, y: gridTop - metaRowH },
        thickness: 0.6,
        color: COLOR_BORDER
    });
    // Vertical dividers
    const gridCols = [85, 110, 80, 155, 85];
    let gx = MARGIN_LEFT;
    for (let i = 0; i < gridCols.length - 1; i++) {
        gx += gridCols[i];
        p1.drawLine({
            start: { x: gx, y: gridTop },
            end: { x: gx, y: gridTop - (metaRowH * 2) },
            thickness: 0.6,
            color: COLOR_BORDER
        });
    }

    // Row 1 text (spans gridTop to gridTop - metaRowH = 34pt high)
    // Col 1: Date of Signing (DD/MM/YYYY)
    p1.drawText("Date of Signing", { x: MARGIN_LEFT + 5, y: gridTop - 12.5, size: 7, font: fontRegular, color: COLOR_BLACK });
    p1.drawText("(DD/MM/YYYY)", { x: MARGIN_LEFT + 5, y: gridTop - 22.5, size: 6.5, font: fontRegular, color: COLOR_BLACK });

    // Col 2: Disbursal Date
    p1.drawText(disbursalDate, { x: MARGIN_LEFT + 90, y: gridTop - 19.5, size: 7.5, font: fontRegular, color: COLOR_BLACK });

    // Col 3: Name of Borrower
    p1.drawText("Name of", { x: MARGIN_LEFT + 200, y: gridTop - 12.5, size: 7, font: fontRegular, color: COLOR_BLACK });
    p1.drawText("Borrower", { x: MARGIN_LEFT + 200, y: gridTop - 22.5, size: 7, font: fontRegular, color: COLOR_BLACK });

    // Col 4: Borrower Name
    p1.drawText(borrowerName.toUpperCase(), { x: MARGIN_LEFT + 280, y: gridTop - 19.5, size: 7.5, font: fontBold, color: COLOR_BLACK });

    // Row 2 text (spans gridTop - metaRowH to gridTop - 2*metaRowH = 34pt high)
    // Col 1: NBFC Name
    p1.drawText("NBFC Name", { x: MARGIN_LEFT + 5, y: gridTop - metaRowH - 19.5, size: 7.5, font: fontRegular, color: COLOR_BLACK });

    // Col 2: WAQT FINANCE PVT LTD
    p1.drawText("WAQT FINANCE", { x: MARGIN_LEFT + 90, y: gridTop - metaRowH - 12.5, size: 7, font: fontRegular, color: COLOR_BLACK });
    p1.drawText("PVT LTD", { x: MARGIN_LEFT + 90, y: gridTop - metaRowH - 22.5, size: 7, font: fontRegular, color: COLOR_BLACK });

    // Col 3: Borrower Application No.
    p1.drawText("Borrower", { x: MARGIN_LEFT + 200, y: gridTop - metaRowH - 12.5, size: 7, font: fontRegular, color: COLOR_BLACK });
    p1.drawText("Application No.", { x: MARGIN_LEFT + 200, y: gridTop - metaRowH - 22.5, size: 7, font: fontRegular, color: COLOR_BLACK });

    // Col 4: Application No.
    p1.drawText(applicationNo, { x: MARGIN_LEFT + 280, y: gridTop - metaRowH - 19.5, size: 7.5, font: fontRegular, color: COLOR_BLACK });

    // Photo on right spanning rows 1 & 2
    const photoBoxX = MARGIN_LEFT + CONTENT_WIDTH - 85;
    if (selfieImage) {
        try {
            const pW = 46;
            const pH = 56;
            const pX = photoBoxX + (85 - pW) / 2;
            const pY = gridTop - (metaRowH * 2) + ((metaRowH * 2) - pH) / 2;
            p1.drawImage(selfieImage, {
                x: pX,
                y: pY,
                width: pW,
                height: pH
            });
        } catch (e) {
            console.error('[sanctionPdfGenerator] Error drawing selfieImage:', e);
        }
    } else {
        p1.drawText("Borrower", {
            x: photoBoxX + 24,
            y: gridTop - metaRowH + 4,
            size: 7,
            font: fontItalic,
            color: COLOR_MUTED
        });
        p1.drawText("Photo", {
            x: photoBoxX + 30,
            y: gridTop - metaRowH - 6,
            size: 7,
            font: fontItalic,
            color: COLOR_MUTED
        });
    }
    y = gridTop - (metaRowH * 2) - 14;

    // Parameter Table
    const p1ColWidths = [35, 345, 135];
    const p1Headers = ["S.No", "Parameter", "Details"];
    const otherUpfrontLabel = "Other up-front charges, if any (break-up of each component is given\nbelow) (in INR)";
    const aprLabel = "Annual Percentage Rate (APR WITH GST) - Effective annualized interest\nrate (in percentage) (computed on net disbursed amount using IRR\napproach and reducing balance method)";
    const totalBorrowerLabel = "Total amount to be paid by the borrower (sum of (i), (ii), and (iii)) (in\nINR)";
    const p1Rows = [
        { cells: ["(i)", "Total Loan Amount (in INR)", `${loanAmt}/-`], height: 18 },
        { cells: ["(ii)", "Total interest charge during the entire tenure of the Loan (in INR)", `${interestAmt}/-`], height: 18 },
        { cells: ["(iii)", otherUpfrontLabel, totalUpfrontCharges.toFixed(2)], height: 26 },
        { cells: ["(a)", "(a) Processing Fees (in INR)", `${procFeeInclusive.toFixed(2)} (inclusive of GST)`], height: 18 },
        { cells: ["(b)", "(b) Insurance charges (in INR)", insuranceCharges > 0 ? `${insuranceCharges.toFixed(2)}` : "NA"], height: 18 },
        { cells: ["(c)", "(c) Documentation Charges (in INR)", `${docChargesInclusive.toFixed(2)} (inclusive of GST)`], height: 18 },
        { cells: ["(d)", "(d) Others (if any) (in INR)", `${cfChargesInclusive.toFixed(2)} (inclusive of GST)`], height: 18 },
        { cells: ["(iv)", "Net disbursed amount ((i)-(iii)) (in INR)", `${netDisb}/-`], height: 18 },
        { cells: ["(v)", totalBorrowerLabel, `${totalPayable}/-`], height: 26 },
        { cells: ["(vi)", aprLabel, aprPercent], height: 36 },
        { cells: ["(vii)", "Tenure of the Loan (in Days/Weeks/Months/Years)", `${tenureDays} Days`], height: 18 },
        { cells: ["(viii)", "Repayment frequency by the Borrower\n(Daily/Weekly/Monthly/Bullet/Quarterly)", repaymentFrequency], height: 24 },
        { cells: ["(ix)", "Number of installments of repayment", "1"], height: 18 },
        { cells: ["(x)", "Amount of each installment of repayment (in INR)", totalPayable.toFixed(2)], height: 18 }
    ];

    drawGridTable(p1, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: p1ColWidths,
        headers: p1Headers,
        rows: p1Rows,
        fontSize: 7,
        headerHeight: 18
    });

    // ═══════════════════════════════════════════════════════════════════════════
    // PAGE 2: DETAILS ABOUT CONTINGENT CHARGES & OTHER DISCLOSURES
    // ═══════════════════════════════════════════════════════════════════════════
    const p2 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;

    // Table 1: Contingent Charges
    const p2cColWidths = [45, 295, 175];
    const p2cHeaders = ["Item", "DETAILS ABOUT CONTINGENT CHARGES", ""];
    const p2cRows = [
        { cells: ["(xi)", "Penal charges in case of delayed payments (in INR) (if any)", penalRoiStr], height: 20 },
        { cells: ["(xii)", "Payment Bounce charges (Cheque / ECS / SI Return charges) (in INR) (if\nany)", "INR 118 for each Bounce"], height: 26 },
        { cells: ["(xiii)", "Flexible Repayment Convenience Charges (if any)", "NA"], height: 20 }
    ];

    y = drawGridTable(p2, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: p2cColWidths,
        headers: p2cHeaders,
        rows: p2cRows,
        fontSize: 7.5,
        headerHeight: 20
    });

    y -= 14;

    // Table 2: Other Disclosures & Grievance Officers
    // Outer table for other disclosures
    const otherDisclHeight = 300;
    p2.drawRectangle({
        x: MARGIN_LEFT,
        y: y - otherDisclHeight,
        width: CONTENT_WIDTH,
        height: otherDisclHeight,
        color: COLOR_WHITE,
        borderWidth: 0.6,
        borderColor: COLOR_BORDER
    });
    // Header
    p2.drawRectangle({
        x: MARGIN_LEFT,
        y: y - 20,
        width: CONTENT_WIDTH,
        height: 20,
        color: COLOR_HEADER_BG,
        borderWidth: 0.6,
        borderColor: COLOR_BORDER
    });
    p2.drawText("Item", { x: MARGIN_LEFT + 6, y: y - 14, size: 7.5, font: fontBold, color: COLOR_BLACK });
    p2.drawText("OTHER DISCLOSURES", { x: MARGIN_LEFT + 55, y: y - 14, size: 7.5, font: fontBold, color: COLOR_BLACK });
    p2.drawLine({ start: { x: MARGIN_LEFT + 45, y }, end: { x: MARGIN_LEFT + 45, y: y - otherDisclHeight }, thickness: 0.6, color: COLOR_BORDER });

    // Item (xiv): Cooling off
    let rowY = y - 20;
    p2.drawText("(xiv)", { x: MARGIN_LEFT + 6, y: rowY - 14, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    p2.drawText("Cooling-off/look-off period (The Borrower can within the cooling-off/", { x: MARGIN_LEFT + 52, y: rowY - 13, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    p2.drawText("lookup period, exit the loan by paying the principal and the", { x: MARGIN_LEFT + 52, y: rowY - 23, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    p2.drawText("proportionate APR without any penalty.)", { x: MARGIN_LEFT + 52, y: rowY - 33, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    p2.drawLine({ start: { x: MARGIN_LEFT + 340, y: rowY }, end: { x: MARGIN_LEFT + 340, y: rowY - 45 }, thickness: 0.6, color: COLOR_BORDER });
    p2.drawText("3 Days", { x: MARGIN_LEFT + 350, y: rowY - 24, size: 7.5, font: fontBold, color: COLOR_BLACK });
    p2.drawLine({ start: { x: MARGIN_LEFT, y: rowY - 45 }, end: { x: MARGIN_RIGHT, y: rowY - 45 }, thickness: 0.6, color: COLOR_BORDER });

    // Item (xvi): Nodal Grievance Redressal
    rowY -= 45;
    p2.drawText("(xvi)", { x: MARGIN_LEFT + 6, y: rowY - 14, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    let gy = rowY - 12;
    gy = drawParagraph(p2, "Name, designation, address and phone number of nodal grievance redressal officer designated specifically, to deal with FinTech/Digital Lending Related Complaints/Issues:", gy, 7.5, 10, CONTENT_WIDTH - 55, MARGIN_LEFT + 52, fontBold);
    gy -= 2;
    p2.drawText("For WAQT FINANCE PVT LTD (Regulated Entity / NBFC):", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontBold, color: COLOR_BLACK });
    gy -= 11;
    p2.drawText("Nodal Grievance Redressal Officer of NBFC:", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontBold, color: COLOR_BLACK });
    gy -= 11;
    p2.drawText("Helpline: +91 92170 86610", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    gy -= 11;
    p2.drawText("Email ID: customercare@waqtfinance.com", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    gy -= 11;
    p2.drawText("Office Address: BSI Business Park, Sector 63, Noida, UP - 201301", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    gy -= 11;
    p2.drawText("Website: www.waqtfinance.com", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontRegular, color: (0, pdf_lib_1.rgb)(0.1, 0.25, 0.7) });
    gy -= 14;
    p2.drawText("Lending Service Provider (LSP) / Digital Lending App (Friendly Salary):", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontBold, color: COLOR_BLACK });
    gy -= 11;
    p2.drawText("Name of Grievance Officer: HIMANSHU NEGI", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    gy -= 11;
    p2.drawText("Grievance Phone: 93104 70684", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    gy -= 11;
    p2.drawText("Grievance Email: himanshu.negi@friendlysalary.com", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    gy -= 11;
    p2.drawText("Customer Care Helpline: 7669100120  |  Email: support@friendlysalary.com", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontRegular, color: COLOR_BLACK });
    gy -= 11;
    p2.drawText("Office Address: Plot no 61-A office no 07 , A Block Noida Sec 63 Uttar Pradesh 201301", { x: MARGIN_LEFT + 52, y: gy, size: 7.5, font: fontRegular, color: COLOR_BLACK });

    // ═══════════════════════════════════════════════════════════════════════════
    // PAGE 3: DETAILED REPAYMENT SCHEDULE & DIGITAL ACCEPTANCE
    // ═══════════════════════════════════════════════════════════════════════════
    const p3 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;

    const schedTitle = "DETAILED REPAYMENT SCHEDULE";
    p3.drawText(schedTitle, {
        x: (PAGE_WIDTH / 2) - (fontBold.widthOfTextAtSize(schedTitle, 12) / 2),
        y,
        size: 12,
        font: fontBold,
        color: COLOR_BLACK
    });
    y -= 25;

    // Repayment Schedule Table
    const p3ColWidths = [85, 120, 95, 105, 110];
    const p3Headers = ["Installment No.", "Outstanding Principal (in INR)", "Principal (in INR)", "Interest Charge (in INR)", "Installment (in INR)"];
    const p3Rows = [
        { cells: ["1", `${loanAmt.toFixed(2)}`, `${loanAmt.toFixed(2)}`, `${interestAmt.toFixed(2)}`, `${totalPayable.toFixed(2)}`], height: 20 }
    ];

    y = drawGridTable(p3, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: p3ColWidths,
        headers: p3Headers,
        rows: p3Rows,
        fontSize: 7.5,
        headerHeight: 22
    });

    y -= 25;
    p3.drawText(`Digitally accepted By: ${borrowerName.toUpperCase()}`, {
        x: MARGIN_LEFT,
        y,
        size: 8,
        font: fontBold,
        color: COLOR_BLACK
    });
    y -= 14;

    // Consent Table
    const consentCols = [95, 95, 145, 80, 100];
    const consentHeaders = ["Consent Mode", "OTP Send To", "OTP Entered On App At", "Device Used", "IP Address"];
    const consentRows = [
        { cells: ["OTP", otpSentTo, otpEnteredAt, deviceUsed, ipAddress], height: 20 }
    ];

    drawGridTable(p3, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: consentCols,
        headers: consentHeaders,
        rows: consentRows,
        fontSize: 7.5,
        headerHeight: 20
    });

    // ═══════════════════════════════════════════════════════════════════════════
    // PAGES 4 TO 11: OFFICIAL LOAN AGREEMENT
    // ═══════════════════════════════════════════════════════════════════════════

    // Helper to add heading & body text
    const renderSectionHeader = (page, text, currentY) => {
        page.drawText(text, { x: MARGIN_LEFT, y: currentY, size: 8.5, font: fontBold, color: COLOR_BLACK });
        return currentY - 13;
    };

    // --- PAGE 4 ---
    const p4 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;
    const agTitle = "LOAN AGREEMENT";
    p4.drawText(agTitle, { x: (PAGE_WIDTH / 2) - (fontBold.widthOfTextAtSize(agTitle, 11) / 2), y, size: 11, font: fontBold, color: COLOR_BLACK });
    y -= 20;

    y = drawParagraph(p4, 'THIS LOAN AGREEMENT ("Agreement") is made at the place and on the date as stated in the Schedule 2 hereunder written', y, 7.5, 10.5, CONTENT_WIDTH, MARGIN_LEFT, fontBold);
    y -= 5;
    y = renderSectionHeader(p4, "BETWEEN", y);
    y = drawParagraph(p4, 'WAQT FINANCE PVT LTD (hereinafter referred to as "WAQT FINANCE", "Lender"), a non-banking finance company ("NBFC") registered with the Reserve Bank of India ("RBI") having its office at BSI Business Park, Sector 63, Noida, UP - 201301 which shall, unless it be repugnant to the subject or context thereof, mean and include its successors, transferees and assigns of the First Part (hereinafter referred to as the "Lender" or "Us" or "We");', y, 7, 9.8);
    y -= 4;
    y = renderSectionHeader(p4, "AND", y);
    y = drawParagraph(p4, 'The Borrower, as described in Schedule 1 (hereinafter referred to as the "Borrower", "You", "We"), which expression shall be deemed to mean and include his/her/their respective heirs, administrators, executors, legal representatives of the Second Part; AND', y, 7, 9.8);
    y -= 4;
    y = drawParagraph(p4, "Each is hereinafter be referred to individually as 'Party' or collectively as 'Parties.' Any reference to singular includes plural.", y, 7, 9.8);
    y -= 5;
    y = renderSectionHeader(p4, "WHEREAS:", y);
    y = drawParagraph(p4, 'A. The Borrower intends to avail the loan up to an amount ("Loan") for the purposes ("Purpose") as set out in Schedule 2.WAQT FINANCE PVT LTD has conducted the requisite due diligence of the ("Borrowers") and credit assessment and risk profiling of the Borrower and has agreed to grant the Loan on the terms and conditions stated in this Agreement, including Schedules hereof.', y, 7, 9.8);
    y -= 4;
    y = drawParagraph(p4, 'B. The loan is facilitated through the digital lending application and website "Friendly Salary" (www.friendlysalary.com) with corporate office at Plot no 61-A office no 07 , A Block Noida Sec 63 Uttar Pradesh 201301 (Phone: 7669100120, Email: support@friendlysalary.com), acting as a lending service provider ("LSP") for the Lender for the servicing of the loan and shall be valid and remain in force until all amount payable under these loan terms is repaid in full by You to Us.', y, 7, 9.8);
    y -= 5;
    y = renderSectionHeader(p4, "NOW, THEREFORE, THE PARTIES HEREBY AGREE AS UNDER:", y);
    y = renderSectionHeader(p4, "DEFINITIONS AND INTERPRETATIONS:", y);
    y = renderSectionHeader(p4, "Definitions:", y);
    y = drawParagraph(p4, 'Unless otherwise defined in this Agreement, the capitalized terms listed below shall have the following meanings: "Agreement" means this agreement and includes the schedules and annexures attached hereto and any documents included by reference. It shall include any addendum, supplemental agreements, further schedules, annexure, documents and amendments which may be made from time to time in accordance with the terms of this Agreement; "Applicable Law" and "Law" means all applicable statutes, enactments or acts of any legislative body, laws, ordinances, rules, bye-laws, regulations, notifications, guidelines, policies, directions, directives and orders of any regulatory authority, statutory authority, tribunal, board, court or recognized stock exchange governing the operations and business of the Parties and any modifications or re-enactments thereof;', y, 7, 9.5);
    y -= 3;
    y = drawParagraph(p4, '"Associate company", as per the Company Act, is a company in which another company has a significant influence, but which is not a subsidiary company of the company having such influence and includes a joint venture company; "Borrower Dues" or "Outstanding Amount" means all sums payable by the Borrower to WAQT FINANCE, including outstanding loan amount, interest, and all other charges, if any, costs and expenses;', y, 7, 9.5);
    y -= 3;
    y = drawParagraph(p4, '"Companies in the group or Group Company" shall mean an arrangement involving two or more entities related to each other through any of the following relationships: Subsidiary–parent (defined in terms of AS 21), Joint venture (defined in terms of AS 27), Associate (defined in terms of AS 23), Promoter-promotee (as provided in the SEBI (Acquisition of Shares and Takeover) Regulations, 1997) for listed companies, a related party (defined in terms of AS 18), Common brand name, and investment in equity shares of 20 percent and above.', y, 7, 9.5);
    y -= 3;
    y = drawParagraph(p4, '"Due Date" means the date on or before which any amount is payable by the Borrower to WAQT FINANCE. "Loan" shall mean the unsecured loan availed by the Borrower from the Lender. "Notices" shall have the meaning ascribed to the term in Clause 16.9(Notices); "Person" means any natural person, limited or unlimited liability company, corporation, partnership (whether limited or unlimited), proprietorship, Hindu undivided family, trust, union, association, thereof or any other entity that may be treated as a person under the Applicable Law; "Product" means product purchased or to be purchased by the Borrower from Vendor or/and Service Provider.', y, 7, 9.5);
    y -= 3;
    y = drawParagraph(p4, '"RBI" means the Reserve Bank of India; "Representative" means in relation to each of the Parties, its directors, officers, managers, employees and staff (including those on secondment), legal, financial and professional advisors;; "Service" means services purchased or to be purchased by the Borrower from Vendor or/and Service Provider. "Vendor"or "Service Provider" shall means the person from whom any product and/or service is purchased and/or availed by Borrower, where the loan amount or part thereof is transferred to such vendor or service provider as specified in Schedule 2 on behalf of the Borrower.', y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p4, "Interpretation:", y);
    y = drawParagraph(p4, 'In this Agreement: a. WAQT FINANCE or WAQT FINANCE can be used interchangeably to provide services, rights and responsibilities. b. the recitals and schedules shall constitute an integral and operative part of this Agreement; c. all references to agreements, documents or other instruments include (subject to all relevant approvals) a reference to that agreement, document or instrument as amended, supplemented, substituted, novated or assigned from time to time; d. unless the context otherwise requires, the singular includes the plural and vice versa; the words \'hereof\', \'herein\', and \'hereto\' and words of similar import when used with reference to a specific clause in, or schedule to, this Agreement shall refer to such Clause in, or schedule to, this Agreement, and when used otherwise than in connection with specific clauses or schedules, shall refer to the Agreement as a whole; e. headings and the use of bold typeface shall be ignored in its construction; f. words importing the singular, include the plural and vice versa; g. "he," "she," or "it" is interchangeable, without gender-specific intent, and parties may request pronoun modifications for clarity, constituting reasonable cause for an amendment.', y, 7, 9.5);
    y -= 5;
    y = renderSectionHeader(p4, "AMOUNT OF LOAN:", y);

    // --- PAGE 5 ---
    const p5 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;
    y = drawParagraph(p5, "1. Subject to and upon the terms and conditions contained herein, the Lender agrees to make the Loan available to the Borrower, and the Borrower agrees to avail the Loan from the Lender as per the terms specified in Schedule 2. The proceeds of all disbursements of the Loan shall be utilized solely for the Purpose as stated in Schedule 2.", y, 7, 9.5);
    y -= 3;
    y = drawParagraph(p5, "2. The Borrower has requested the Lender to disburse the Loan. The disbursement of the Loan may be made to the Borrower by the Lender in a lump sum or in such instalments subject to the terms and conditions contained herein and, in any manner as mutually agreed between the Parties, including but not limited to direct disbursals towards the fulfilment of Purpose.", y, 7, 9.5);
    y -= 3;
    y = drawParagraph(p5, "3. The Loan amount may, at the request of the Borrower, be disbursed by WAQT FINANCE directly to the Vendor or/and Service Provider, and such disbursement shall be deemed to be disbursement to the Borrower.", y, 7, 9.5);
    y -= 3;
    y = drawParagraph(p5, "4. The disbursement of the Loan shall be made through normal banking channels during normal banking hours. WAQT FINANCE shall not, in any event, or circumstance whatsoever, be liable or be construed as being liable in case there are any delays in disbursement or/and non-disbursement of the Loan on account of any technical or system errors or for any other reason.", y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p5, "5. COVENANTS, TERMS AND CONDITIONS:", y);
    y = drawParagraph(p5, '5.1 The Borrower is liable to repay the Outstanding Amount as per the repayment schedule specified in Schedule 2 and the Key Fact Statement ("KFS") made available to the Borrower, whether any demand for the same is raised by the Lender or not.', y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.2 The Borrower shall be liable to pay respective taxes which may be applicable from time to time.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.3 The Borrower shall at all times adhere to the terms and conditions set out in this Agreement and any amendments hereto.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.4 The Borrower shall notify WAQT FINANCE in writing of all changes in the location/address of office/residence/place of business or any change/resignation/termination/closure of employment/profession/business.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.5 The Borrower shall ensure the deposit of salary and/or business proceeds in the bank account from which the ECS/NACH/UPI mandate has been issued to WAQT FINANCE.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.6 The Borrower shall always comply with applicable laws, including the Prevention of Money Laundering Act, 2002.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.7 WAQT FINANCE shall have the right to appropriate the amounts paid by the Borrower in such manner as WAQT FINANCE may, in its sole discretion, deem fit and appropriate.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.9 WAQT FINANCE shall have the right to make disclosure of any information relating to the Borrower, including personal information, details in relation to loans, defaults, etc. to the credit information companies/Transunion CIBIL Limited (CIBIL) and/or any other governmental/regulatory/statutory or private agency/entity, credit bureau, RBI, the Lender or/and or other branches/Group/Associate companies/rating agencies, service providers, other banks/financial institutions, any third parties, any assigns/potential assignees or transferees, who may need, process and publish the information in such manner and through such medium as it may be deemed necessary by the publisher/Lender/RBI/ including publishing the name as part of willful defaulter's list from time to time, as also use for KYC information verification, credit risk analysis, or for other related purposes.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.10 Nothing contained herein shall prejudice or adversely affect any general or special lien or right to set off to which the Lender is or may by law or otherwise be entitled or any rights or remedies of the Lender.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.11 It is hereby accepted by the Parties that the amount stated by the Lender and/or WAQT FINANCE as due from the Borrower as maintained by WAQT FINANCE Platform shall be final and conclusive proof of the correctness of any sum claimed by the Lender to be due from the Borrower in respect of this Agreement, a statement of account made out from the books of the Lender, without production of any voucher, documents or other papers whether in support thereof or otherwise and the Parties hereby agree that the same shall not be disputed by the Borrower, other than for any manifest errors therein.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.12 The right of the Lender to recover the Borrower's Dues from the Borrower shall be exercised either by Lender, its authorized representatives, or any collection agency appointed for the purpose, and the Borrower hereby agrees to the same. The Borrower hereby agrees to be contacted by the collection agencies through any mode decided by the collection agency at its sole discretion and to cooperate with the collection agency to ensure repayment of the Loan.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.13 The Borrower shall permit WAQT FINANCE, or any other person authorize by WAQT FINANCE, to inspect the place of business/residence of the Borrower and agrees to produce any documents or/and additional documents as may be required by the Lender from time to time during business hours. Further, the Borrower hereby agrees to permit the WAQT FINANCE and its authorized representatives to contact/meet the Borrower at their place of residence and/or employment and/or any other place for collection of dues under this Agreement.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.14 Interest and all other charge shall accrue from day to day and shall be computed on the basis of the actual number of days elapsed / actual number of days in a year.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.15 The Borrower agrees and undertakes that the said Loan shall be utilized exclusively for the purpose set forth in the Borrower's proposal and for no other purpose.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.16 The Borrower will furnish WAQT FINANCE with all such information as WAQT FINANCE may reasonably require for its' satisfaction as due compliance with the terms of the advance and all such periodical reports and information at such times, in such form and containing such particulars as WAQT FINANCE may call for, for the purpose of ascertaining the results of the utilization of the said Loan.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.17 That the Borrower mutually agrees that each one or any of them are authorized and empowered by the others to appoint and acknowledge the Borrower's individual and collective liability to WAQT FINANCE by any payment into the account or by way of express writing in any manner or otherwise and any such admission and acknowledgement of the liability by one or more of them shall be construed and deemed to have been made on behalf of each and all of them jointly and severally.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.18 In case of Borrower being a company/firm/partnership (as the case may be) duly incorporated under the laws of India and has the power, capacity, and authority to enter into this Agreement and execute all documents related to the Loan and to exercise its rights and perform its obligations under this Agreement. Further, all action required to authorize the execution of and performance of obligations under this Agreement has been duly undertaken.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p5, "5.19 In case of Borrower being a company, it has not taken any corporate action nor have any other steps been taken or legal proceedings been commenced or, to the best of its knowledge and belief, threatened against the Borrower for its winding-up, dissolution, administration or re-organization or for the appointment of a", y, 7, 9.5);

    // --- PAGE 6 ---
    const p6 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;
    y = drawParagraph(p6, "receiver, administrator, administrative receiver, trustee or similar officer in respect of the Borrower or any or all of its assets or revenues.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "5.20 In case of Borrower being a partnership firm, no disputes exist between the partners or between present partners and legal heirs of deceased partners for dissolution or accounts of the firm and no proceedings have been commenced against the Borrower or any of its partners for dissolution of the firm or appointment of a receiver or trustee in respect of all or any part of its assets or revenues.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "5.21 The Borrower, including directors, partners or proprietors, shall not leave India for employment, business or long-term stay abroad or permanently without fully repaying all Borrower's Dues.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "5.22 General Terms: Save and except to the extent already disclosed in writing by the Borrower/s to WAQT FINANCE, the Borrower/s hereby warrants and undertakes as follows:", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "a. Each Borrower is a Major and is competent in law to execute this agreement.", y, 7, 9.5, CONTENT_WIDTH - 15, MARGIN_LEFT + 15);
    y -= 2;
    y = drawParagraph(p6, "b. The Borrower is not a party to litigation of a material character, and the Borrower are not aware of any facts likely to give rise. to such litigation or to material claims against the Borrower.", y, 7, 9.5, CONTENT_WIDTH - 15, MARGIN_LEFT + 15);
    y -= 2;
    y = drawParagraph(p6, "c. The Borrower has disclosed all facts relating to its income or assets to WAQT FINANCE.", y, 7, 9.5, CONTENT_WIDTH - 15, MARGIN_LEFT + 15);
    y -= 2;
    y = drawParagraph(p6, "d. The Borrower agrees to furnish his income details as and when sought for by WAQT FINANCE, and any change in employment or income source also shall be intimated to WAQT FINANCE.", y, 7, 9.5, CONTENT_WIDTH - 15, MARGIN_LEFT + 15);
    y -= 4;
    y = renderSectionHeader(p6, "6. REPAYMENT OF LOAN:", y);
    y = drawParagraph(p6, "6.1 The Borrower agrees to pay the instalment for the repayment of the Outstanding Amount, as per the Repayment Schedule set out in KFS, and shall also be liable to pay any and all overdue interest arising out of the default in repayment of instalments, any other charges, fees, etc., as per Schedule 2from time to time.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "6.2 The Borrower hereby confirms that he has perused and understood that the interest is applied as per Schedule 2 on the principal on a daily basis and agreed to the method of computation of the instalment amount and the rate of interest as stipulated in Schedule 2.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "6.3 The instalment amount shall automatically change upon a change in any rates, taxes, charges, levies and monies whatsoever that are or may be levied on the instalment amount or the transaction contemplated hereunder or may become payable by the Borrower by virtue of this Agreement. As stated above, such changes in the instalment amount shall be affected only prospectively, and the same shall automatically form part of the Loan.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "6.4 The Borrower hereby confirms to have provided details of the bank account of the Borrower where all the receipts/receivables/income of the Borrower is being credited and confirms that he shall issue binding irrevocable instructions to the said bank to debit the instalment account periodically that are due to the Lender. The Borrower covenants to maintain sufficient balance in the account to enable the facilitation of debit of such amounts.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "6.5 The Borrower hereby confirms that he will not divert his income/inflow to any other bank account till such time the dues under this agreement are paid in full.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "6.6 The Borrower confirms having perused, understood and agreed to such mode/method of calculating the interest/instalments.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "6.7 The Borrower undertakes to deliver to WAQT FINANCE ENACH, NACH, or UPI mandates any other instrument acceptable to WAQT FINANCE Platform towards the repayment obligations. The Borrower confirms that the aforesaid instruments are issued towards repayment of the instalment amounts, and the delivery of such instruments to WAQT FINANCE shall be deemed to be an unconditional and irrevocable authority given by the Borrower to WAQT FINANCE to present such instrument for repayment on their respective due dates. The Borrower confirms that such instrument shall be honoured on its first presentation, and the Borrower shall not issue any contrary instructions to the relevant bank.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "6.8 If the Borrower wishes to modify the payment mechanism to the Lender, the Borrower may seek the permission of WAQT FINANCE and, subject to the sole discretion of WAQT FINANCE, may switch to another mode of payment towards discharge of liability, along with all applicable charges that may be associated with the change.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "6.9 In the event of any delay by the Borrower in payment of any dues under this Agreement, whether by way of repayment of Loan, payment of interest or other charges payable hereunder, WAQT FINANCE reserves the right to charge additional charges as described in the Schedule 2 on the amount in arrears, from the due date of such payment till the date of realization of payment as the case may be.", y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p6, "7. COOLING–OFF PERIOD:", y);
    y = drawParagraph(p6, 'The Borrower shall have the option to exit the Loan by paying the principal and the proportionate APR ("Annual Percentage Rate") without any penalty during the Cooling-off Period. The Borrower continuing with the Loan after the Cooling-off Period shall be required to pay the charges and fees as per KFS. The Borrower is entitled to a cooling off period of 3 days during which the Borrower can decide whether they want to continue with the Loan or not ("Cooling Off Period").', y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p6, "8. PRE-PAYMENT OF LOAN:", y);
    y = drawParagraph(p6, "8.1 WAQT FINANCE may, at its discretion, accept the full pre-payment of the Outstanding Dues and foreclose the Loan if the Borrower has paid the instalment as per schedule 2.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "8.2 The Borrower acknowledges that the flexibility in the repayment schedule for advancing the repayment shall be subject to the Flexible Repayment Convenience Charges as specified by KFS.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "8.3 The amount pre-paid shall be first used to credit the overdue interest, bank charges, legal expenses, if any, arrears of instalments, interest due up to date for the current month, the current month instalment, Flexible Repayment Convenience Charges and other expenses due as mentioned in this Agreement. If any amount remains unadjusted after meeting the aforesaid charges/amounts, then it shall be adjusted towards the outstanding principal amount. If the entire amount due for prepayment is not remitted, then the amount so received by the WAQT FINANCE would be treated as an advance payment of future instalment and will be adjusted to instalment month on month, as and when the instalment falls due for payment. The Borrower hereby agrees that the WAQT FINANCE is not obliged to reverse the interest that may accrue on account of advance payment. The amount due under foreclosure should be paid in full by the Borrower in the Escrow Account maintained by the WAQT FINANCE to qualify the account for foreclosure.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p6, "8.4 The Borrower confirms that none of such instruments is a security and shall not be treated as such in the event of any dispute.", y, 7, 9.5);

    // --- PAGE 7 ---
    const p7 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;
    y = drawParagraph(p7, "8.5 The Borrower authorizes the WAQT FINANCE to deduct the amount under the Loan from the POS payments/QR Transactions of the Borrower/other payments collected from the Borrower for the repayment of the Borrower Dues.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p7, "8.6 Any dispute or difference of any nature whatsoever shall not entitle the Borrower to withhold or delay payment of any instalment amount or another sum.", y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p7, "9. FEES, COSTS AND EXPENSES:", y);
    y = drawParagraph(p7, "9.1 The Borrower hereby agrees to pay WAQT FINANCE the fees in the quantum and manner set out in Schedule 2 of this Agreement. The Borrower hereby authorize the WAQT FINANCE to deduct these amounts together from the Loan Amount and pay to the Borrower/Vendor/Service provider, as the case may be, only the balance amount. The Borrower hereby confirms that irrespective of deduction of such fees, the Borrower's obligation to repay to the Lender shall be of the entire Loan Amount along with interest and other charges in terms of this Agreement. The fees paid to/deducted by the Lender are non-refundable/non-adjustable.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p7, "9.2 The Borrower shall also pay all third-party costs and expenses on an actual basis, including legal expenses, incurred in connection with the processing, negotiation, documentation, and placement of the Loan, whether or not the disbursement occurs. In addition, the Borrower shall also be responsible for all charges as well as any and all registration charges in relation to the execution and delivery of the agreement and related transaction documents. The Borrower shall pay all costs, charges, and expenses incurred by the WAQT FINANCE, including travelling and other allowances of their officers, on solicitors/advocates/company secretaries employed by them, for protection and preservation of rights/remedies arising out of the agreement and related documents.", y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p7, "10. SECURITY:", y);
    y = drawParagraph(p7, "The Loan is unsecured, and no security has been provided by the Borrower to the Lender to secure his/their repayment/payment obligations in terms of this Agreement.", y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p7, "11. EVENTS OF DEFAULT AND CONSEQUENCES:", y);
    y = drawParagraph(p7, "11.1 The following shall amount to an Event of Default:", y, 7, 9.5);
    y = drawParagraph(p7, "a) Non-compliance/breach by the Borrower of any of the terms and conditions of this Agreement, any other document entered into in respect of this Loan, or any other financial assistance availed of by the Borrower under this agreement.;", y, 7, 9.5);
    y = drawParagraph(p7, "b) Non-adherence to the repayment schedule;", y, 7, 9.5);
    y = drawParagraph(p7, "c) Any filing for insolvency, bankruptcy, winding up, dissolution of the Borrower or inability of the Borrower to repay his debts;", y, 7, 9.5);
    y = drawParagraph(p7, "d) Concealment of any material document, information or event by the Borrower;", y, 7, 9.5);
    y = drawParagraph(p7, "e) Submission of any forged document or any misrepresentation by the Borrower;", y, 7, 9.5);
    y = drawParagraph(p7, "f) Death, mental incapacity or other disability of the Borrower;", y, 7, 9.5);
    y = drawParagraph(p7, "g) If any representation, warranty or statement on the part of the Borrower of any credit information is or is found to be incorrect or misleading (whether by reason of omission to state a material fact or otherwise);", y, 7, 9.5);
    y = drawParagraph(p7, "h) If Borrower fails to furnish the papers or documents required by WAQT FINANCE or fails to furnish the information called for by the WAQT FINANCE from time to time;", y, 7, 9.5);
    y = drawParagraph(p7, "i) If any of the representations, undertakings and/or declarations made in this Agreement and/or Loan application are found to be false or incorrect or not complied with;", y, 7, 9.5);
    y = drawParagraph(p7, "j) The Borrower utilizes the Loan for any purpose other than the Purpose mentioned in Schedule 2;", y, 7, 9.5);
    y = drawParagraph(p7, "k) Occurrence of any events, conditions or circumstances (including any change in law) which, in the sole and absolute opinion of the WAQT FINANCE, could have a material adverse effect, including limitation of any proceedings or action for bankruptcy/liquidation/insolvency of the Borrower or attachment/restraint of any of Borrower's assets;", y, 7, 9.5);
    y = drawParagraph(p7, "l) Any other event which is the sole opinion/discretion of the WAQT FINANCE, would endanger the repayment of the Loan.", y, 7, 9.5);
    y = drawParagraph(p7, "m) Any default by the Borrower under any other agreement or arrangement or other indebtedness of the Borrower with the WAQT FINANCE or its group/associate companies shall constitute an event of default under this Agreement and vice-versa.", y, 7, 9.5);
    y = drawParagraph(p7, "n) The decision of the WAQT FINANCE as to whether or not an Event of Default has occurred shall be final and binding on the Borrower.", y, 7, 9.5);
    y -= 3;
    y = drawParagraph(p7, "11.2 If there is an Event of Default, the following consequences may be applicable to the Borrower, at the discretion of the WAQT FINANCE notwithstanding any and all remedies that the Lender may have in law:", y, 7, 9.5);
    y = drawParagraph(p7, "a) shall have the right to recall the entire Outstanding Amount, as mentioned in Schedule 2 hereunder, and the same shall accordingly become immediately due and payable.", y, 7, 9.5);
    y = drawParagraph(p7, "b) shall be entitled to proceed against and take any action against the Borrower in order to realize the amounts due and payable by the Borrower, whether with or without the intervention of the Courts.", y, 7, 9.5);
    y = drawParagraph(p7, "c) shall be entitled to initiate criminal proceedings or any other appropriate actions against the Borrower if at any time the Lender, at its sole discretion, has sufficient grounds to believe that the Borrower has made any misrepresentations and/or submitted any forged documents or fabricated data.", y, 7, 9.5);
    y = drawParagraph(p7, "d) shall have rights and powers conferred on the Lender under this Agreement shall be in addition and supplemental to any rights the Lender has as a creditor against the Borrower under any law for the time being in force and shall not be in derogation thereof.", y, 7, 9.5);
    y = drawParagraph(p7, "e) shall have a paramount right of set-off, and in the exercise of the WAQT FINANCE's general lien under law, the WAQT FINANCE shall also have a paramount right of lien on all monies, accounts, securities, deposits, goods and other assets and properties belonging to the Borrower or standing to the Borrower's credit (whether singly or jointly with other person/s) which are or may at any time with or in possession or control of any group/associate companies of the WAQT FINANCE for any reason or purpose whatsoever.", y, 7, 9.5);
    y = drawParagraph(p7, "f) The Borrower shall bear all legal and other costs and expenses resulting from the foregoing defaults or the exercise of any remedies by WAQT FINANCE.", y, 7, 9.5);

    // --- PAGE 8 ---
    const p8 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;
    y = renderSectionHeader(p8, "12. REPRESENTATIONS & WARRANTIES OF THE BORROWER:", y);
    y = drawParagraph(p8, "12.1 The Borrower represents and warrants that:", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.1 the execution, delivery, and performance of this Agreement are within his powers, do not contravene any contract binding on or affecting his or any of his properties, and do not violate any applicable law or regulations;", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.2 this Agreement is valid and binding upon the Borrower;", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.3 there is no pending or threatened action which may materially adversely affect the validity or enforceability of this Agreement;", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.4 is not prohibited by any law or order of any court/forum from entering into this Agreement and performing all obligations.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.5 No event has occurred which affects/shall prejudicially affect the interest of WAQT FINANCE or affect the financial conditions of Borrower or its ability to perform all obligations.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.6 The Borrower is not in default of payment of any taxes or government dues.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.7 The Borrower will do all other acts, deeds and things, as required by WAQT FINANCE, to further protect the interests of WAQT FINANCE and Lenders.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.8 No bankruptcy or insolvency proceedings are pending in respect of the Borrower.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.9 The Borrower expressly consents to WAQT FINANCE to collect, disclose, store and share the information provided by the Borrower or otherwise procured by WAQT FINANCE in such manner if it deems fit.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.10 The Borrower will not seek to claim or recover from the Lender and/or WAQT FINANCE, on any grounds whatsoever and/or in any circumstances whatsoever(whether now or hereafter existing), any purported damages or compensation, direct, indirect or consequential, for any acts or actions whatsoever of the Lender and/or WAQT FINANCE hereunder and/or in respect of the Loan, taken or omitted by the Lender and/or WAQT FINANCE in terms hereof and/or pursuant hereto and/or to protect any of its interests and rights as the lender or a creditor or a service provider, and the Borrower hereby expressly waives any right to seek or make any such claim or recovery on any grounds whatsoever.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.11 The Borrower shall bear all costs and other expenses incurred in relation to the Loan and in complying with the terms and conditions in respect thereof, including any and all costs incurred in connection with this Agreement.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.12 The Borrower hereby confirms his liability and shall reimburse or pay any applicable tax that the Lender/WAQT FINANCE may have to pay to the government regarding the Loan.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.13 The Borrower hereby authorizes the Lender and/or WAQT FINANCE, at the cost and risk of the Borrower, to engage one or more persons and/or agencies to verify any fact or information furnished by, concerning and pertaining to the Borrower and collect the outstanding amount and may furnish to such persons such documents, information, facts and figures as it may deem fit.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.14 Any claims, demands, actions, costs, expenses and liabilities incurred or suffered by the Lender and/or WAQT FINANCE by reason of non-payment or insufficient payment of stamp duty on this Agreement and any documents and other writings which may be executed by the Borrower pursuant to or in relation to the Loan, will be to the cost of the Borrower.", y, 7, 9.5);
    y = drawParagraph(p8, '12.1.15 The Borrower expressly consents to WAQT FINANCE to download their data from the Central KYC Registry ("CKYCR") for the purpose of Know Your Customer ("KYC") verification and compliance with regulatory requirements.', y, 7, 9.5);
    y = drawParagraph(p8, "12.1.16 The Borrower expressly give consent to WAQT FINANCE to share and disclose the Borrower's information with third parties only for the purpose of the Loan on a need-to-know basis.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.17 All information provided by the Borrower to WAQT FINANCE or its authorized representative under or with respect to this Agreement is correct and true and is not misleading in any respect.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.18 The execution and performance of this Agreement by the Borrower constitutes, and the exercise by the Borrower of his rights and performance of his obligations hereunder shall constitute private and commercial acts done and performed for private and commercial purposes. The Borrower will not seek to claim or recover from the Lender and/or WAQT FINANCE, on any grounds whatsoever and/or in any circumstances whatsoever (whether now or hereafter existing), any purported damages or compensation, direct, indirect or consequential, for any acts or actions whatsoever of the Lender and/or WAQT FINANCE hereunder and/or in respect of the Loan, taken or omitted by the Lender and/or WAQT FINANCE in terms hereof and/or pursuant hereto and/or to protect any of its interests and rights as the Lender or a creditor or a Service Provider, and the Borrower hereby expressly waives any right to seek or make any such claim or recovery on any grounds whatsoever.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.19 The Borrower hereby accepts and confirms that it has no objection to the Lender administering the Loan through third Parties, including WAQT FINANCE. The Borrower confirms that the Lender may, either partly or in full, delegate such activities to any third party (including WAQT FINANCE) as it may think fit in the circumstances. Such delegation of work would include the right and authority to collect the outstanding on behalf of the Lender, the dues and unpaid instalments and other amounts due from the Borrower and to perform and execute all lawful acts, deeds and matters and things connected therewith and incidental thereto including sending notices to the Borrower, receiving cash against the issue of the receipt, cheques, and drafts. For the purpose aforesaid as also for any other purposes, at the sole discretion of the Lender and/or WAQT FINANCE, the Lender and/or WAQT FINANCE shall be entitled to disclose to the third party the details of the Borrower, Loan and the Outstanding Amount and any other information for effectively discharging the work assigned to the third Party and the Borrower hereby consents to such disclosure by the Lender. Notwithstanding any such delegation by the Lender and/or WAQT FINANCE, neither the Lender nor WAQT FINANCE shall be responsible and/or liable for any unlawful acts, deeds, matters and things done by such third parties.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.20 The Borrower hereby authorizes Lender and/or WAQT FINANCE, at the cost and risk of the Borrower, to engage one or more person and/or agencies to verify any fact or information furnished by, concerning and pertaining to the Borrower and collect the outstanding amount and may furnish to such person/s such documents, information, facts and figures as it may deem fit.", y, 7, 9.5);
    y = drawParagraph(p8, "12.1.21 Changes to the Loan amount or partial loan cancellation: In case of partial cancellation of the Loan by the Borrower or any other changes to the Loan amount, WAQT FINANCE may formulate a new repayment schedule based on the new amount and charges applicable thereof. Where the Repayment Schedule is amended as herein, WAQT FINANCE shall update the instruments provided by the Borrower for repayment under Clause 6 of this agreement along with amounts and dates thereof.", y, 7, 9.5);
    y -= 3;
    y = drawParagraph(p8, "12.2 In the event the Loan is for the purchase of any Product and/ Services, the Borrower also undertakes and covenants as below:", y, 7, 9.5);

    // --- PAGE 9 ---
    const p9 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;
    y = drawParagraph(p9, "12.2.1 The Vendor/Service Provider shall be exclusively responsible for the delivery of the Product and/ Services to the Borrower and WAQT FINANCE shall not be liable for any delay in delivery or non-delivery other Products and/ Services and/or with respect to the quality, condition, fitness, suitability or otherwise whatsoever of the Product.", y, 7, 9.5);
    y = drawParagraph(p9, "12.2.2 In the case of cancellation of order for the Product and/ Services, WAQT FINANCE will treat the relevant Loan repaid only if the Vendor/Service Provider refunds the amount directly to WAQT FINANCE upon compliance by the Borrower with the refund policy of the Vendor/Service Provider. In case of such refund, WAQT FINANCE shall refund the monies if any, paid by the Borrower, less interest and other charges if any for the period between the date of the loan disbursement and refund, and treat the Loan at WAQT FINANCE option as fully discharged. The processing charges will not be reimbursed and will be adjusted against the refund, if any.", y, 7, 9.5);
    y = drawParagraph(p9, "12.2.3 The Borrower will not give part possession or ownership of the product or service or create any third-party rights thereon without the consent of WAQT FINANCE.", y, 7, 9.5);
    y = drawParagraph(p9, "12.2.4 The Borrower shall not use the Product and/or Services for unlawful or antisocial purposes and will use the same only for its own use and not for resale, barter exchange or the like.", y, 7, 9.5);
    y = drawParagraph(p9, "12.2.5 The Borrower shall not be entitled to any increase in the Loan amount by reason of any increase in the purchase price. However, in the event of any decrease in the purchase price, WAQT FINANCE may, at its discretion, reduce the principal amount of the loan.", y, 7, 9.5);
    y = drawParagraph(p9, "12.2.6 The Borrower shall not use or permit the use of Product for any purpose not permitted by the insurance policy's terms, if any, or warranty and not do or permit to be done any act or thing which might render the insurance or warranty invalid.", y, 7, 9.5);
    y = drawParagraph(p9, "12.2.7 In the instance Vendor/Service Providers or the Borrower reschedules the service towards which the Loan has been disbursed, the Borrower shall immediately inform WAQT FINANCE of such rescheduling.", y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p9, "13. UNDERTAKINGS BY THE BORROWER:", y);
    y = drawParagraph(p9, "13.1 The Borrower undertake and agrees with the WAQT FINANCE throughout the term of this Agreement He shall:", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.1 apply for a Loan through WAQT FINANCE as stated in this Agreement.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.2 declare that all the particulars, information and details provided in this agreement and the documents submitted are true, correct, complete and up-to-date in all respects and", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.3 be competent to contract and that no insolvency proceedings or suits for recovery of outstanding dues, monies, or property(ies) and/or any criminal proceedings have been initiated and/or are pending.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.4 agreeing to initiate the process for availing the Loan through WAQT FINANCE,", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.5 explicitly provide his consent to WAQT FINANCE to access his credit information from the relevant agencies/authorities.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.6 hereby consent to and authorize WAQT FINANCE to increase or decrease the credit limit assigned to him from time to time. He shall not raise any objection or dispute with regard to the same at any point of time.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.7 agrees to limit his obligations to a maximum of INR 10 lakhs across all peer-to-peer platforms within India.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.8 understand that his WAQT FINANCE account login credentials, including login and transaction password issued by WAQT FINANCE from time to time, constitute confidential information;", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.9 agree to keep the same secure and confidential to prevent any authorize use/misuse.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.10 expressly authorizes WAQT FINANCE to send him communications regarding Loans, insurance and other products from WAQT FINANCE, its group companies and/or third parties through telephone calls/SMSs/emails/post or any other mode including but not limited to promotional communications.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.11 provide a valid email address and contact telephone and/or mobile number to WAQT FINANCE for the purpose.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.12 confirm that receipt of such communications shall not be treated by him as unsolicited communication, as defined under TRAI Regulations on Unsolicited Commercial Communications.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.13 hereby consent and authorize WAQT FINANCE to send notifications and updates regarding his Loan using WhatsApp.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.14 acknowledge and confirm that the Loans may be disbursed into the third party's bank account (Vendor and/or Service Provider) as per the instructions provided by him in the disbursement request.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.15 agree to provide specific consent for the Online Know Your Customer process, specifically the authentication through One-Time Password. (OTP).", y, 7, 9.5);
    y = drawParagraph(p9, '13.1.16 declare and undertake that neither he has opened, nor will he open, any other account using OTP-based KYC in a non-face-to-face mode with any other regulated entity ("RE")furthermore, He acknowledges and understands that while uploading his KYC information to the Central KYC Registry (CKYCR), the RE facilitating this process shall explicitly indicate that the account has been opened using OTP-based e-KYC, and he shall commit to the understanding that other REs shall not open accounts based on the KYC information provided for accounts opened using the OTP-based e-KYC procedure in a non-face-to-face mode.', y, 7, 9.5);
    y = drawParagraph(p9, "13.1.17 declare that any additional information deemed necessary beyond the specifications outlined in the internal KYC Policy of WAQT FINANCE will be obtained with his explicit consent, as required.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.18 understands and agrees that this additional information may be collected to enhance the due diligence process and compliance efforts of WAQT FINANCE.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.19 agree that there is no impediment or restriction (whether legal or judicial) against him and/or his asset filed/reported by any other bank/financer.", y, 7, 9.5);
    y = drawParagraph(p9, "13.1.20 agree that he has read the entire Agreement, including the Loan details and the terms of repayment, the fees, costs, charges, and expenses payable as clearly enumerated in Schedule 2 to this Agreement or as communicated separately to the Borrower. The Borrower further confirms that the entire Agreement is filled in their presence and that the contents provided herein are explained in the language understood by the Borrower. The Borrower further confirms having executed the Agreement and agrees to remit the dues in terms of Schedules hereunder.", y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p9, "14. INDEMNIFICATION:", y);

    // --- PAGE 10 ---
    const p10 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;
    y = drawParagraph(p10, "14.1 The Borrower shall indemnify and hold harmless WAQT FINANCE, along with its directors, officers, employees, agents, and advisers, against any losses, claims, liabilities, or damages arising from any acts, errors, or omissions by the Borrower, its agents, or assignees, or from improper performance or non-performance related to the Loan, this Agreement, or any other document executed in connection with this Agreement.", y, 7, 9.5);
    y = drawParagraph(p10, "14.2 The Borrower hereby agrees to indemnify, the WAQT FINANCE and their officers, representatives and agents against any loss or expenses sustained or incurred by them as a result of:", y, 7, 9.5);
    y = drawParagraph(p10, "14.2.1 the Borrower failing to take necessary action to protect the WAQT FINANCE's interests;", y, 7, 9.5);
    y = drawParagraph(p10, "14.2.2 default on the part of the Borrower in complying with the provisions of any Agreement or related documents;", y, 7, 9.5);
    y = drawParagraph(p10, "14.2.3 the occurrence of any Event of Default;", y, 7, 9.5);
    y = drawParagraph(p10, "14.2.4 any delay in payment of any sums payable or reimbursable by the Borrower under or pursuant to any agreement or related documents;", y, 7, 9.5);
    y = drawParagraph(p10, "14.2.5 levy by any Government authority of any charge, tax, penalty, or any other amount in connection with regularizing or perfecting any of the agreement or related documents as may be required under law at any time during the currency of the Loan or getting any of the documents admitted into evidence, or relying on any transaction document for proving any claim.", y, 7, 9.5);
    y = drawParagraph(p10, "14.2.6 The exercise of any rights by WAQT FINANCE under this Agreement or any related document shall be at its sole discretion and shall not require prior notice to or consent from the Borrower.", y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p10, "15. TERM AND TERMINATION:", y);
    y = drawParagraph(p10, "15.1 This Agreement shall become effective on execution and shall stand terminated on the date the Borrower has repaid the Loan in full along with interest, bank charges and any other costs, charges and expenses as mentioned herein and fulfilled all other obligations under the Agreement to the satisfaction of the WAQT FINANCE.", y, 7, 9.5);
    y = drawParagraph(p10, "15.2 The Borrower does not have the right to terminate this Agreement in any situation except with the written consent of the WAQT FINANCE by repaying the entire amounts due under this Agreement.", y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p10, "16. MISCELLANEOUS:", y);
    y = drawParagraph(p10, "16.1 Assignment: It is expressly agreed that the Borrower shall not assign, either directly or indirectly, any of the rights or obligations set forth in this Agreement. However, WAQT FINANCE is entitled to assign its rights and obligations under this Agreement, in whole or in part, to any third party. WAQT FINANCE may, at any time and without reference to the Borrower, sell, assign, or transfer its rights and obligations under this Agreement in any manner it deems appropriate. The Borrower acknowledges and agrees that any such sale, assignment, or transfer shall be binding upon them conclusively.", y, 7, 9.5);
    y = drawParagraph(p10, "16.2 Waiver: Any omission or delay on the part of WAQT FINANCE in exercising any of its rights, powers or remedy, upon failure by the Borrower in the due and punctual fulfilment of the obligations of the Borrower hereunder shall not be deemed to constitute a waiver by WAQT FINANCE of any of its rights to require such due, punctual and full performance by the Borrower.", y, 7, 9.5);
    y = drawParagraph(p10, "16.3 Severability: If any provision in this Agreement shall be found or be held to be invalid or unenforceable, then the meaning of said provision shall be construed, to the extent feasible, so as to render the provision enforceable, and, if no feasible interpretation would save such provision, it shall be severed from the remainder of this Agreement and in such an event, the Parties shall use best efforts to negotiate, in good faith, a substitute, valid and enforceable provision or agreement, which most nearly reflects the Parties' intent in entering into this Agreement.", y, 7, 9.5);
    y = drawParagraph(p10, "16.4 Authorization: The persons signing this Agreement on behalf of the Parties represent and covenant that they have the requisite authority to so sign and execute this Agreement on behalf of the Parties for whom they are signing.", y, 7, 9.5);
    y = drawParagraph(p10, "16.5 Variation: No variation of this Agreement shall be valid unless it is in writing (which, for this purpose, also includes email) and signed by or on behalf of each of the Parties. The expression 'variation' includes any variation, amendments, supplement, deletion or replacement however effected. In case of any variation through email, the variation shall be deemed to have been accepted by the Borrower if so, communicated by the email provided by the Borrower for availing the Loan.", y, 7, 9.5);
    y = drawParagraph(p10, "16.6 Entire Agreement: This Agreement, together with the documents executed/exchanged by the Parties in relation to the Loan, supersede all prior discussions and agreements (whether oral or written, including all correspondence) between the Parties with respect to, or in relation to the Loan, and this Agreement, along with the Schedules hereto, together with the documents executed/exchanged by the Parties in relation to the Loan, contains the sole and entire agreement between the Parties with respect to the Loan.", y, 7, 9.5);
    y = drawParagraph(p10, "16.7 Governing Law & Arbitration:", y, 7, 9.5, CONTENT_WIDTH, MARGIN_LEFT, fontBold);
    y = drawParagraph(p10, "a. This Agreement shall be governed and construed in accordance with the substantive laws of India, and the Parties hereto submit to the exclusive jurisdiction of the Courts situated at Gurugram, Haryana. The Parties irrevocably waive any objection, now or in the future, to laying the venue of any proceedings in the courts and tribunals at Haryana.", y, 7, 9.5);
    y = drawParagraph(p10, "b. Nothing contained in this Clause 16.7 shall limit any right of the Lender and/or WAQT FINANCE to take proceedings (including criminal proceedings under the Payment and Settlement Systems Act 2007 or Negotiable Instruments Act, 1881) in any other court or tribunal of competent jurisdiction, nor shall the taking of proceedings in one or more jurisdictions preclude the taking of proceedings in any other jurisdiction whether concurrently or not and the Parties irrevocably submit to and accept for themselves and in respect of their property, generally and unconditionally, the jurisdiction of such court or tribunal, and the Parties irrevocably waive any objection they may have now or in the future to the laying of the venue of any proceedings and any claim that any such proceedings have been brought in an inconvenient forum.", y, 7, 9.5);
    y = drawParagraph(p10, "c. Any disputes, differences, controversies and questions directly or indirectly arising at any time hereafter between the Parties or their respective representatives or assigns, arising out of or in connection with this Agreement (or the subject matter of this Agreement), including, without limitation, any question regarding its existence, validity, interpretation, construction, performance, enforcement, rights and liabilities of the Parties, or termination (\"Dispute\"), shall be referred to a sole arbitrator duly appointed by Parties. The seat and venue of the arbitration shall be in Gurugram, and the language of proceedings shall be in English. The award rendered shall be in writing and shall set out the reasons for the arbitrator's decision. The costs and expenses of the arbitration shall be borne equally by each Party, with each Party paying for its fees and costs, including attorney fees, except as may be determined by the arbitration", y, 7, 9.5);

    // --- PAGE 11 ---
    const p11 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;
    y = drawParagraph(p11, "tribunal. Any award by the arbitration tribunal shall be final and binding.", y, 7, 9.5);
    y -= 3;
    y = drawParagraph(p11, "16.8 Specific Performance: The Parties agree that damages may not be an adequate remedy, and the Parties shall be entitled to seek an injunction, restraining order, right for recovery, suit for specific performance, or such other equitable relief as a court of competent jurisdiction may deem necessary or appropriate to restrain the other Parties from committing any violation or enforce the performance of the covenants and obligations contained in this Agreement. These injunctive remedies are cumulative and are in addition to any other rights and remedies the Parties may have at law or in equity.", y, 7, 9.5);
    y -= 3;
    y = drawParagraph(p11, "16.9 Notices: Every notice, request, demand or other communication under this Agreement shall:", y, 7, 9.5);
    y = drawParagraph(p11, "a. be in writing, delivered by hand, or by registered post/speed post, acknowledgement due, or by courier or any other mode as decided by WAQT FINANCE;", y, 7, 9.5);
    y = drawParagraph(p11, "b. be deemed to have been received by the Borrower when delivered by hand, at the time so delivered, and if given by registered post acknowledgement due 72 hours after it has been put into the post;", y, 7, 9.5);
    y = drawParagraph(p11, "c. be sent to the Borrower to the address mentioned in Schedule 1 hereto or to such other address as either Party may notify the other Party in writing hereafter.", y, 7, 9.5);
    y = drawParagraph(p11, "d. Be sent to the Lender: WAQT FINANCE PVT LTD, BSI Business Park, Sector 63, Noida, UP - 201301 (Contact: +91 92170 86610 | Email: customercare@waqtfinance.com); or to the Lending Service Provider (LSP) Friendly Salary: Plot no 61-A office no 07 , A Block Noida Sec 63 Uttar Pradesh 201301 (Phone: 7669100120 | Email: support@friendlysalary.com | Grievance Officer: HIMANSHU NEGI - 93104 70684 / himanshu.negi@friendlysalary.com).", y, 7, 9.5);
    y = drawParagraph(p11, "e. The Borrower hereby agrees to pay the postal and other charges as mentioned in Schedule 2 here for each of the notices being sent to him.", y, 7, 9.5);
    y -= 4;
    y = renderSectionHeader(p11, "17. DISCLOSURE OF INFORMATION:", y);
    y = drawParagraph(p11, "17.1 The Borrower acknowledges, agrees, and consents to WAQT FINANCE's right to disclose and share any and all information and data pertaining to the Borrower, including but not limited to details of the facilities availed, transactions conducted with WAQT FINANCE, the Borrower's account, and any agreements and documents related to the Loans and transactions. This includes information regarding any defaults by the Borrower in fulfilling their obligations related to the Loan or other transactions.WAQT FINANCE may disclose such information as it deems necessary and appropriate to the Reserve Bank of India (RBI), credit information companies, any other relevant agency or body, and potential assignees, professional advisers, consultants, and service providers engaged by WAQT FINANCE in connection with the Loan. Additionally, this information may be shared with the Borrower's acquaintances, as required by law or any applicable regulations, or upon the order or request of a court of law, or any statutory, regulatory, or supervisory authority 1st Floor, Commerz II, CTS No 95 4 B 3 & 4 590, Oberoi Garden City, Off Western Express Highway, Goregaon (e), Goregaon East, Mumbai, Goregaon East, Maharashtra, india, 400063.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p11, "17.2 The Borrower undertakes and agrees to provide all requested information, including details of any other credit facilities currently held by the Borrower, as and when required by WAQT FINANCE. The Borrower further declares that all information furnished to WAQT FINANCE from time to time is and will remain true, accurate, and complete.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p11, "17.3 The Borrower hereby further agrees that in case the Borrower fails to pay the dues herein or commits default in the repayment of the Loan instalments or interest thereon on the due date(s), or the account of the Borrower becomes non-performing assets as per the RBI's norms, WAQT FINANCE will be at liberty to disclose or publish in print and/or electronic media the photograph(s), name(s) and address(es) of the Borrower as willful defaulter along with the details of outstanding dues payable.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p11, "17.4 The Borrower acknowledges and accepts that the Reserve Bank of India (RBI), Credit Information Companies, or any other authorized agency, as well as any statutory, regulatory, or supervisory authority, may use, process, and disseminate the information and data disclosed by WAQT FINANCE in any manner they deem appropriate. The Borrower further agrees that WAQT FINANCE shall not be held responsible or liable for any such use, processing, or dissemination of the information.", y, 7, 9.5);
    y -= 2;
    y = drawParagraph(p11, "17.5 WAQT FINANCE may disclose to the Borrower all such information relating to the Loan, as may be reasonably requested by it, in accordance with the applicable laws.", y, 7, 9.5);
    y -= 14;

    // Execution & Signature Block
    p11.drawText("Signed, Sealed and delivered, WAQT FINANCE PVT LTD", { x: MARGIN_LEFT, y, size: 8, font: fontBold, color: COLOR_BLACK });
    y -= 20;
    p11.drawText("Borrower Name:", { x: MARGIN_LEFT, y, size: 8, font: fontBold, color: COLOR_BLACK });
    y -= 12;
    p11.drawText(borrowerName.toUpperCase(), { x: MARGIN_LEFT, y, size: 8, font: fontRegular, color: COLOR_BLACK });
    y -= 14;
    p11.drawText("Date:", { x: MARGIN_LEFT, y, size: 8, font: fontBold, color: COLOR_BLACK });
    y -= 12;
    p11.drawText(disbursalDate, { x: MARGIN_LEFT, y, size: 8, font: fontRegular, color: COLOR_BLACK });
    y -= 14;
    p11.drawText("Digitally accepted By :", { x: MARGIN_LEFT, y, size: 8, font: fontBold, color: COLOR_BLACK });
    y -= 12;
    p11.drawText(borrowerName.toUpperCase(), { x: MARGIN_LEFT, y, size: 8, font: fontRegular, color: COLOR_BLACK });

    // ═══════════════════════════════════════════════════════════════════════════
    // PAGE 12: SCHEDULE 1 (DESCRIPTION OF BORROWER) & SCHEDULE 2 (TERMS PART 1)
    // ═══════════════════════════════════════════════════════════════════════════
    const p12 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;

    // Top Consent Table
    y = drawGridTable(p12, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: consentCols,
        headers: consentHeaders,
        rows: consentRows,
        fontSize: 7.5,
        headerHeight: 20
    });
    y -= 20;

    p12.drawText("DESCRIPTION OF THE BORROWER", { x: MARGIN_LEFT, y, size: 9, font: fontBold, color: COLOR_BLACK });
    y -= 13;
    p12.drawText("SCHEDULE 1", { x: MARGIN_LEFT, y, size: 9, font: fontBold, color: COLOR_BLACK });
    y -= 12;

    const sched1ColWidths = [230, 293.28];
    const sched1Headers = ["Description", "Particulars"];
    const sched1RowsPartA = [
        { cells: ["Name", borrowerName.toUpperCase()], height: 18 },
        { cells: ["Co applicant name", "NA"], height: 18 },
        { cells: ["Aadhar Number", formatAadhaarDisplay(aadhaarNumber)], height: 18 }
    ];

    y = drawGridTable(p12, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: sched1ColWidths,
        headers: sched1Headers,
        rows: sched1RowsPartA,
        fontSize: 7.5,
        headerHeight: 20
    });
    y -= 14;

    const sched1RowsPartB = [
        { cells: ["PAN Number", panNumber || "NA"], height: 18 },
        { cells: ["Mobile Number", mobileNumber || "NA"], height: 18 },
        { cells: ["Alternate Mobile\nNumber", alternateMobile || "NA"], height: 24 },
        { cells: ["Email Address", emailAddress || "NA"], height: 18 },
        { cells: ["Residential\nAddress", residentialAddress || "NA"], height: 32 },
        { cells: ["Office Address", officeAddress || "NA"], height: 32 }
    ];

    y = drawGridTable(p12, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: sched1ColWidths,
        headers: sched1Headers,
        rows: sched1RowsPartB,
        fontSize: 7.5,
        headerHeight: 20
    });
    y -= 20;

    p12.drawText("TERMS OF THE LOAN", { x: MARGIN_LEFT, y, size: 9, font: fontBold, color: COLOR_BLACK });
    y -= 13;
    p12.drawText("SCHEDULE 2", { x: MARGIN_LEFT, y, size: 9, font: fontBold, color: COLOR_BLACK });
    y -= 12;

    const roiPA = `${(roiDailyPercent * 365).toFixed(0)}% Per Annum`;
    const sched2Part1Rows = [
        { cells: ["Loan ID", loanIdStr], height: 18 },
        { cells: ["Date of Execution", disbursalDate], height: 18 },
        { cells: ["Place of Execution", "Gurugram"], height: 18 },
        { cells: ["Purpose of Loan", purposeOfLoan], height: 18 },
        { cells: ["Sanction Amount", `${loanAmt}`], height: 18 },
        { cells: ["Tenure", `${tenureDays} Days`], height: 18 },
        { cells: ["Rate of Interest (ROI) (Annual)", roiPA], height: 18 }
    ];

    drawGridTable(p12, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: sched1ColWidths,
        headers: sched1Headers,
        rows: sched2Part1Rows,
        fontSize: 7.5,
        headerHeight: 20
    });

    // ═══════════════════════════════════════════════════════════════════════════
    // PAGE 13: SCHEDULE 2 (PART 2) & LOAN APPLICATION & PERSONAL DETAILS
    // ═══════════════════════════════════════════════════════════════════════════
    const p13 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;

    const otherChargesP13 = Number((docChargesInclusive + cfChargesInclusive).toFixed(2));
    const sched2Part2Rows = [
        { cells: ["Installment Amount", `${totalPayable}`], height: 18 },
        { cells: ["Installment Start Date", repayDate || disbursalDate], height: 18 },
        { cells: ["Repayment Frequency", repaymentFrequency], height: 18 },
        { cells: ["Vendor/Service Provider", "Tisya capital solutions private limited"], height: 18 },
        { cells: ["Lending Service Provider", "Tisya capital solutions private limited"], height: 18 },
        { cells: ["Repayment Schedule", "As per KFS"], height: 18 },
        { cells: ["Disbursement Account", accountNumber || "NA"], height: 18 },
        { cells: ["Processing Fees (in INR)", `${procFeeInclusive.toFixed(2)} (inclusive of GST)`], height: 18 },
        { cells: ["Documentation Charges (in INR)", `${docChargesInclusive.toFixed(2)} (inclusive of GST)`], height: 18 },
        { cells: ["Others (if any) (in INR)", `${cfChargesInclusive.toFixed(2)} (inclusive of GST)`], height: 18 },
        { cells: ["Flexible Repayment Convenience Charges", "0"], height: 18 },
        { cells: ["Penal Charges", penalRoiStr], height: 18 },
        { cells: ["Total Upfront Deductions", `${totalUpfrontCharges.toFixed(2)} (inclusive of GST)`], height: 18 },
        { cells: ["Net Disbursed Amount", `${netDisb}/-`], height: 18 },
        { cells: ["Payment Bounce Charges\n(Cheque / NACH Return Charges)", "Rs 518 (inclusive of GST)"], height: 26 }
    ];

    y = drawGridTable(p13, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: sched1ColWidths,
        headers: sched1Headers,
        rows: sched2Part2Rows,
        fontSize: 7.5,
        headerHeight: 20
    });
    y -= 14;

    p13.drawText("Applied Loan Amount: LOAN APPLICATION", { x: MARGIN_LEFT, y, size: 8, font: fontBold, color: COLOR_BLACK });
    y -= 16;
    p13.drawText("PERSONAL DETAILS:", { x: MARGIN_LEFT, y, size: 9, font: fontBold, color: COLOR_BLACK });
    y -= 12;

    const personalDetailsRows = [
        { cells: ["Name", borrowerName.toUpperCase()], height: 18 },
        { cells: ["Date of Birth", dobStr || "NA"], height: 18 },
        { cells: ["Marital Status", maritalStatus || "NA"], height: 18 },
        { cells: ["Gender", genderStr || "NA"], height: 18 },
        { cells: ["Pan Number", panNumber || "NA"], height: 18 },
        { cells: ["Aadhar Number", formatAadhaarDisplay(aadhaarNumber)], height: 18 }
    ];

    y = drawGridTable(p13, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: sched1ColWidths,
        headers: sched1Headers,
        rows: personalDetailsRows,
        fontSize: 7.5,
        headerHeight: 20
    });
    y -= 14;

    const incomeRows = [
        { cells: ["Net Monthly income", monthlyIncome], height: 18 }
    ];
    y = drawGridTable(p13, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: sched1ColWidths,
        headers: sched1Headers,
        rows: incomeRows,
        fontSize: 7.5,
        headerHeight: 20
    });
    y -= 14;

    // ═══════════════════════════════════════════════════════════════════════════
    // PAGE 14: CONTACT DETAILS & BANK DETAILS & DISBURSEMENT ACCOUNT
    // ═══════════════════════════════════════════════════════════════════════════
    const p14 = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = 780;
    p14.drawText("CONTACT DETAILS:", { x: MARGIN_LEFT, y, size: 9, font: fontBold, color: COLOR_BLACK });
    y -= 14;

    const contactDetailsRows = [
        { cells: ["Residence Type:", residenceType], height: 18 },
        { cells: ["Residence since:", residenceSince || "NA"], height: 18 },
        { cells: ["House & Building No.:", residentialAddress || "NA"], height: 18 },
        { cells: ["Street Name:", residentialAddress || "NA"], height: 18 },
        { cells: ["City:", cityStr], height: 18 },
        { cells: ["State:", stateStr], height: 18 },
        { cells: ["Locality:", residentialAddress || cityStr], height: 18 },
        { cells: ["Pin Code:", pincodeStr || "NA"], height: 18 },
        { cells: ["Email ID:", emailAddress || "NA"], height: 18 },
        { cells: ["Mobile:", mobileNumber || "NA"], height: 18 }
    ];

    y = drawGridTable(p14, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: sched1ColWidths,
        headers: sched1Headers,
        rows: contactDetailsRows,
        fontSize: 7.5,
        headerHeight: 20
    });
    y -= 20;

    p14.drawText("Bank Details:", { x: MARGIN_LEFT, y, size: 9, font: fontBold, color: COLOR_BLACK });
    y -= 12;

    const bankDetailsRows = [
        { cells: ["Bank Name", bankName || "NA"], height: 18 },
        { cells: ["Account Number", accountNumber || "NA"], height: 18 },
        { cells: ["IFSC Code", ifscCode || "NA"], height: 18 },
        { cells: ["Branch Address", branchAddress || "NA"], height: 18 },
        { cells: ["Account Type", accountType], height: 18 }
    ];

    y = drawGridTable(p14, {
        x: MARGIN_LEFT,
        startY: y,
        colWidths: sched1ColWidths,
        headers: sched1Headers,
        rows: bankDetailsRows,
        fontSize: 7.5,
        headerHeight: 20
    });
    y -= 25;

    p14.drawText("DISBURSEMENT ACCOUNT: Loan will be disbursed in MY BANK ACCOUNT", {
        x: MARGIN_LEFT,
        y,
        size: 8.5,
        font: fontBold,
        color: COLOR_BLACK
    });

    // 5. Apply WAQT FINANCE Header and Footer to all pages
    const allPages = pdfDoc.getPages();
    const totalPages = allPages.length;
    allPages.forEach((p, idx) => {
        const pageNum = idx + 1;
        drawWaqtHeader(p, pageNum, totalPages);
        drawWaqtFooter(p, pageNum, totalPages);
    });

    // 6. Finalize and Save
    const pdfBytes = await pdfDoc.save();
    const buffer = Buffer.from(pdfBytes);

    // Save copy to document storage ONLY if the sanction letter or agreement has been accepted/signed by the customer
    try {
        const candidateIds = [
            applicationNo,
            String(uid),
            String(cleanNum),
            `LEAD-${cleanNum}`,
            `GP-LEAD-${cleanNum}`,
            ...(isReloanCtx && requestedCycle ? [`${applicationNo}-${requestedCycle}`, `${cleanNum}-${requestedCycle}`, `APP-${cleanNum}-${requestedCycle}`] : [])
        ].filter(Boolean);

        // 1. Save Sanction Letter to physical cPanel disk and customer_documents table ONLY when accepted
        const [slRows] = await db_1.default.query(
            `SELECT id, status, accepted_at FROM sanction_letters WHERE lead_id IN (?) ORDER BY id DESC LIMIT 1`,
            [candidateIds]
        );
        const isSanctionAccepted = Array.isArray(slRows) && slRows.length > 0 && String(slRows[0].status).toUpperCase() === 'ACCEPTED';
        if (isSanctionAccepted) {
            const fileName = `${uid || 1}_sanction_letter_accepted.pdf`;
            try {
                await (0, documentStorage_1.saveCustomerDocument)({
                    userId: uid,
                    leadId: applicationNo,
                    docType: 'SANCTION_LETTER',
                    fileName,
                    pdfBuffer: buffer,
                    metadata: {
                        status: 'ACCEPTED',
                        acceptedAt: slRows[0].accepted_at || new Date().toISOString(),
                        generatedAt: new Date().toISOString(),
                        leadId: applicationNo,
                        customerName: borrowerName,
                        mobile: mobileNumber,
                        email: emailAddress,
                        pan: panNumber,
                        loanAmount: loanAmt,
                        roiDailyPercent,
                        roiAnnualPercent: (roiDailyPercent * 365),
                        tenureDays,
                        processingFee: procFee,
                        gst: gstOnProc,
                        documentationCharges: docCharges,
                        gstOnDocumentationCharges: gstOnDoc,
                        cfCharges: cfCharges,
                        gstOnCfCharges: gstOnCf,
                        totalUpfrontCharges,
                        netDisbursed: netDisb,
                        totalPayable,
                        disbursalDate,
                        repayDate,
                        apr: aprPercent
                    }
                });
                console.log(`✓ [sanctionPdfGenerator] Successfully persisted accepted sanction letter to disk for Lead ${applicationNo} / User ${uid}`);
            } catch (saveErr) {
                console.warn('[sanctionPdfGenerator] Document storage save note (sanction):', saveErr.message);
            }
        }

        // 2. Check if Loan Agreement is signed / accepted
        const [laRows] = await db_1.default.query(
            `SELECT id, status, signed_at FROM loan_agreements WHERE lead_id IN (?) ORDER BY id DESC LIMIT 1`,
            [candidateIds]
        );
        const isAgreementSigned = Array.isArray(laRows) && laRows.length > 0 &&
            ['SIGNED', 'ACCEPTED'].includes(String(laRows[0].status).toUpperCase());
        if (isAgreementSigned) {
            const agreementFileName = `${uid || 1}_signed_loan_agreement.pdf`;
            try {
                await (0, documentStorage_1.saveCustomerDocument)({
                    userId: uid,
                    leadId: applicationNo,
                    docType: 'LOAN_AGREEMENT',
                    fileName: agreementFileName,
                    pdfBuffer: buffer,
                    metadata: {
                        status: 'SIGNED',
                        signedAt: laRows[0].signed_at || new Date().toISOString(),
                        leadId: applicationNo,
                        customerName: borrowerName,
                        mobile: mobileNumber,
                        email: emailAddress,
                        pan: panNumber,
                        loanAmount: loanAmt,
                        roiDailyPercent,
                        roiAnnualPercent: (roiDailyPercent * 365),
                        tenureDays,
                        processingFee: procFee,
                        gst: gstOnProc,
                        documentationCharges: docCharges,
                        gstOnDocumentationCharges: gstOnDoc,
                        cfCharges: cfCharges,
                        gstOnCfCharges: gstOnCf,
                        totalUpfrontCharges,
                        netDisbursed: netDisb,
                        totalPayable,
                        disbursalDate,
                        repayDate,
                        apr: aprPercent
                    }
                });
                console.log(`✓ [sanctionPdfGenerator] Successfully persisted loan agreement to disk for Lead ${applicationNo} / User ${uid}`);
            } catch (saveErr) {
                console.warn('[sanctionPdfGenerator] Document storage save note (agreement):', saveErr.message);
            }
        }
    } catch (saveErr) {
        console.warn('[sanctionPdfGenerator] Document storage check note:', saveErr.message);
    }

    return buffer;
}
