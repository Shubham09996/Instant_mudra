"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateExperianReportPdf = generateExperianReportPdf;
exports.generateAndStoreExperianReportPdf = generateAndStoreExperianReportPdf;
const pdf_lib_1 = require("pdf-lib");
const axios_1 = __importDefault(require("axios"));
const fileStorageService_1 = require("../services/fileStorageService");
const CustomerDocumentModel_1 = require("../user/models/CustomerDocumentModel");
const bureauDataExtractor_1 = require("../services/bureauDataExtractor");
const db_1 = __importDefault(require("../config/db"));
const creditReportHelper_1 = require("./creditReportHelper");
function cleanText(val) {
    if (val === null || val === undefined || val === '')
        return '';
    return String(val)
        .replace(/₹/g, 'Rs. ')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/[^\x00-\x7F]/g, ' ')
        .trim();
}
function formatAmount(val) {
    if (val === null || val === undefined || val === '')
        return '0';
    const num = Number(String(val).replace(/,/g, '').replace(/[^\d.]/g, ''));
    if (isNaN(num))
        return String(val).replace(/₹/g, 'Rs. ');
    return num.toLocaleString('en-IN');
}
/**
 * Generate Authentic Experian Credit Report PDF
 */
async function generateExperianReportPdf(data) {
    const pdfDoc = await pdf_lib_1.PDFDocument.create();
    const fontRegular = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.HelveticaBold);
    const fontOblique = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.HelveticaOblique);
    const PAGE_WIDTH = 595.28;
    const PAGE_HEIGHT = 841.89;
    const MARGIN_LEFT = 30;
    const MARGIN_RIGHT = 30;
    const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT; // 535.28
    const BOTTOM_MARGIN = 28;
    // Experian Theme Colors
    const COLOR_EXP_BLUE = (0, pdf_lib_1.rgb)(0.008, 0.227, 0.498); // #023A7F (Experian Deep Blue)
    const COLOR_EXP_TEAL = (0, pdf_lib_1.rgb)(0.0, 0.584, 0.714); // #0095B6 (Experian Vibrant Teal)
    const COLOR_TH_BG = (0, pdf_lib_1.rgb)(0.925, 0.953, 0.984); // #ECF3FB (Light Ice Blue Table Header)
    const COLOR_BORDER = (0, pdf_lib_1.rgb)(0.812, 0.867, 0.929); // #CFDDEC (Grid Border)
    const COLOR_WHITE = (0, pdf_lib_1.rgb)(1, 1, 1);
    const COLOR_TEXT_DARK = (0, pdf_lib_1.rgb)(0.12, 0.15, 0.18);
    const COLOR_TEXT_MUTED = (0, pdf_lib_1.rgb)(0.4, 0.45, 0.5);
    const COLOR_ACTIVE_GREEN = (0, pdf_lib_1.rgb)(0.055, 0.478, 0.212);
    const COLOR_OVERDUE_RED = (0, pdf_lib_1.rgb)(0.773, 0.133, 0.122);
    let currentPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    let y = PAGE_HEIGHT - 30;
    function ensureSpace(neededHeight) {
        if (y - neededHeight < BOTTOM_MARGIN) {
            currentPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
            y = PAGE_HEIGHT - 30;
        }
    }
    function drawSectionHeader(title) {
        ensureSpace(24);
        currentPage.drawRectangle({
            x: MARGIN_LEFT,
            y: y - 14,
            width: CONTENT_WIDTH,
            height: 14,
            color: COLOR_EXP_BLUE
        });
        currentPage.drawText(title, {
            x: MARGIN_LEFT + 8,
            y: y - 10,
            size: 8,
            font: fontBold,
            color: COLOR_WHITE
        });
        y -= 18;
    }
    // =========================================================================
    // PAGE 1: HEADER SECTION
    // =========================================================================
    // Brand Header Bar
    currentPage.drawRectangle({
        x: MARGIN_LEFT,
        y: y - 36,
        width: CONTENT_WIDTH,
        height: 36,
        color: (0, pdf_lib_1.rgb)(0.96, 0.98, 1.0),
        borderColor: COLOR_BORDER,
        borderWidth: 0.5
    });
    // Experian Title
    currentPage.drawText('experian', {
        x: MARGIN_LEFT + 10,
        y: y - 22,
        size: 20,
        font: fontBold,
        color: COLOR_EXP_BLUE
    });
    currentPage.drawText('A World of Insight', {
        x: MARGIN_LEFT + 10,
        y: y - 31,
        size: 6.5,
        font: fontOblique,
        color: COLOR_EXP_TEAL
    });
    // Report Title Center
    const titleText = 'CREDIT INFORMATION REPORT';
    const titleWidth = fontBold.widthOfTextAtSize(titleText, 11);
    currentPage.drawText(titleText, {
        x: (PAGE_WIDTH - titleWidth) / 2,
        y: y - 20,
        size: 11,
        font: fontBold,
        color: COLOR_EXP_BLUE
    });
    // Metadata Right
    const metaX = PAGE_WIDTH - MARGIN_RIGHT - 140;
    let metaY = y - 12;
    const metaLines = [
        `Report Date: ${data.header.reportDate || new Date().toLocaleDateString('en-IN')}`,
        `Report #: ${data.header.reportNumber || 'EXP' + Date.now().toString().slice(-8)}`,
        `Generated For: ${cleanText(data.header.preparedFor || 'Friendly Salary')}`
    ];
    for (const line of metaLines) {
        currentPage.drawText(line, {
            x: metaX,
            y: metaY,
            size: 6.5,
            font: line.startsWith('Report Date') ? fontBold : fontRegular,
            color: COLOR_TEXT_DARK
        });
        metaY -= 9;
    }
    y -= 44;
    // =========================================================================
    // SECTION 1: APPLICANT DEMOGRAPHIC INFORMATION
    // =========================================================================
    drawSectionHeader('1. Personal & Contact Information');
    const demoHeight = 54;
    currentPage.drawRectangle({
        x: MARGIN_LEFT,
        y: y - demoHeight,
        width: CONTENT_WIDTH,
        height: demoHeight,
        color: COLOR_WHITE,
        borderColor: COLOR_BORDER,
        borderWidth: 0.5
    });
    let dY = y - 11;
    const col1 = MARGIN_LEFT + 8;
    const col2 = MARGIN_LEFT + 185;
    const col3 = MARGIN_LEFT + 360;
    // Row 1
    currentPage.drawText(`Applicant Name: ${cleanText(data.demographics.fullName || 'Valued Customer')}`, { x: col1, y: dY, size: 7, font: fontBold, color: COLOR_TEXT_DARK });
    currentPage.drawText(`PAN: ${cleanText(data.demographics.pan || 'N/A')}`, { x: col2, y: dY, size: 7, font: fontBold, color: COLOR_TEXT_DARK });
    currentPage.drawText(`DOB: ${cleanText(data.demographics.dob || 'N/A')}`, { x: col3, y: dY, size: 7, font: fontRegular, color: COLOR_TEXT_DARK });
    dY -= 12;
    // Row 2
    currentPage.drawText(`Mobile: ${cleanText(data.demographics.mobile || 'N/A')}`, { x: col1, y: dY, size: 7, font: fontRegular, color: COLOR_TEXT_DARK });
    currentPage.drawText(`Gender: ${cleanText(data.demographics.gender || 'Male')}`, { x: col2, y: dY, size: 7, font: fontRegular, color: COLOR_TEXT_DARK });
    currentPage.drawText(`Email: ${cleanText(data.demographics.email || 'N/A')}`, { x: col3, y: dY, size: 7, font: fontRegular, color: COLOR_TEXT_DARK });
    dY -= 12;
    // Row 3 Address
    const addr = cleanText(data.demographics.address || 'Address as reported to Experian member institutions.');
    currentPage.drawText(`Address: ${addr.slice(0, 110)}`, { x: col1, y: dY, size: 6.5, font: fontRegular, color: COLOR_TEXT_MUTED });
    y -= (demoHeight + 6);
    // =========================================================================
    // SECTION 2: EXPERIAN CREDIT SCORE SECTION
    // =========================================================================
    drawSectionHeader('2. Experian Credit Score Summary');
    const scoreBoxH = 38;
    currentPage.drawRectangle({
        x: MARGIN_LEFT,
        y: y - scoreBoxH,
        width: CONTENT_WIDTH,
        height: scoreBoxH,
        color: (0, pdf_lib_1.rgb)(0.97, 0.985, 1.0),
        borderColor: COLOR_BORDER,
        borderWidth: 0.5
    });
    const scoreVal = cleanText(data.scoreSection.score || '-');
    const scoreNum = Number(scoreVal);
    const isScored = !isNaN(scoreNum) && scoreNum >= 300 && scoreNum <= 900;
    // Score Number Block
    currentPage.drawText('EXPERIAN SCORE', { x: MARGIN_LEFT + 12, y: y - 12, size: 7, font: fontBold, color: COLOR_EXP_BLUE });
    currentPage.drawText(scoreVal, {
        x: MARGIN_LEFT + 12,
        y: y - 30,
        size: 18,
        font: fontBold,
        color: isScored ? (scoreNum >= 750 ? COLOR_ACTIVE_GREEN : scoreNum >= 650 ? COLOR_EXP_BLUE : COLOR_OVERDUE_RED) : COLOR_TEXT_MUTED
    });
    // Score Details Middle
    currentPage.drawLine({ start: { x: MARGIN_LEFT + 120, y: y }, end: { x: MARGIN_LEFT + 120, y: y - scoreBoxH }, color: COLOR_BORDER, thickness: 0.5 });
    currentPage.drawText(`Model: ${data.scoreSection.scoreName || 'Experian Bureau Score 2.0'}`, { x: MARGIN_LEFT + 130, y: y - 12, size: 7, font: fontBold, color: COLOR_TEXT_DARK });
    currentPage.drawText(`Score Range: 300 - 900`, { x: MARGIN_LEFT + 130, y: y - 22, size: 6.5, font: fontRegular, color: COLOR_TEXT_MUTED });
    currentPage.drawText(`Risk Band: ${data.scoreSection.riskCategory || (isScored ? (scoreNum >= 750 ? 'Prime / Low Risk' : scoreNum >= 650 ? 'Moderate Risk' : 'High Risk') : 'N/A')}`, { x: MARGIN_LEFT + 130, y: y - 31, size: 6.5, font: fontBold, color: COLOR_EXP_TEAL });
    // Right Tip
    currentPage.drawLine({ start: { x: MARGIN_LEFT + 340, y: y }, end: { x: MARGIN_LEFT + 340, y: y - scoreBoxH }, color: COLOR_BORDER, thickness: 0.5 });
    currentPage.drawText('Score Interpretation:', { x: MARGIN_LEFT + 348, y: y - 11, size: 6.5, font: fontBold, color: COLOR_EXP_BLUE });
    currentPage.drawText('Scores 750+ represent strong repayment records.', { x: MARGIN_LEFT + 348, y: y - 20, size: 5.5, font: fontRegular, color: COLOR_TEXT_DARK });
    currentPage.drawText('Scores below 650 indicate past delays or high credit utilization.', { x: MARGIN_LEFT + 348, y: y - 29, size: 5.5, font: fontRegular, color: COLOR_TEXT_DARK });
    y -= (scoreBoxH + 6);
    // =========================================================================
    // SECTION 3: ACCOUNT SUMMARY METRICS
    // =========================================================================
    drawSectionHeader('3. Credit Facilities Summary (CAIS Summary)');
    const sumCols = [
        { label: 'Total Accounts', val: String(data.summary.totalAccounts ?? data.accounts.length) },
        { label: 'Active Accounts', val: String(data.summary.activeAccounts ?? data.accounts.filter(a => a.status === 'ACTIVE').length) },
        { label: 'Closed Accounts', val: String(data.summary.closedAccounts ?? data.accounts.filter(a => a.status === 'CLOSED').length) },
        { label: 'Overdue Accounts', val: String(data.summary.overdueAccounts ?? data.accounts.filter(a => Number(String(a.overdueAmount).replace(/,/g, '')) > 0).length) },
        { label: 'Sanctioned Amount', val: `Rs. ${formatAmount(data.summary.totalSanctionedAmount)}` },
        { label: 'Current Balance', val: `Rs. ${formatAmount(data.summary.totalCurrentBalance)}` },
        { label: 'Total Overdue', val: `Rs. ${formatAmount(data.summary.totalOverdueAmount)}` }
    ];
    const sumColW = CONTENT_WIDTH / sumCols.length;
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 24, width: CONTENT_WIDTH, height: 24, color: COLOR_TH_BG, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    for (let c = 0; c < sumCols.length; c++) {
        if (c > 0) {
            currentPage.drawLine({ start: { x: MARGIN_LEFT + c * sumColW, y: y }, end: { x: MARGIN_LEFT + c * sumColW, y: y - 24 }, color: COLOR_BORDER, thickness: 0.5 });
        }
        currentPage.drawText(sumCols[c].label, { x: MARGIN_LEFT + c * sumColW + 2, y: y - 9, size: 5.2, font: fontBold, color: COLOR_EXP_BLUE });
        currentPage.drawText(sumCols[c].val, { x: MARGIN_LEFT + c * sumColW + 2, y: y - 19, size: 6, font: fontBold, color: sumCols[c].label.includes('Overdue') && sumCols[c].val !== '0' && sumCols[c].val !== 'Rs. 0' ? COLOR_OVERDUE_RED : COLOR_TEXT_DARK });
    }
    y -= 30;
    // =========================================================================
    // SECTION 4: TRADELINES & ACCOUNT DETAILS TABLE
    // =========================================================================
    drawSectionHeader('4. Credit Account Tradelines (CAIS Details)');
    const accHeaderCols = [
        { title: '#', width: 18 },
        { title: 'Credit Grantor', width: 130 },
        { title: 'Account Type', width: 95 },
        { title: 'Sanctioned', width: 65 },
        { title: 'Balance', width: 65 },
        { title: 'Overdue', width: 55 },
        { title: 'Opened', width: 52 },
        { title: 'Status', width: 55.28 }
    ];
    // Table Header
    ensureSpace(20);
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 12, width: CONTENT_WIDTH, height: 12, color: COLOR_TH_BG, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    let curX = MARGIN_LEFT;
    for (let c = 0; c < accHeaderCols.length; c++) {
        if (c > 0) {
            currentPage.drawLine({ start: { x: curX, y: y }, end: { x: curX, y: y - 12 }, color: COLOR_BORDER, thickness: 0.5 });
        }
        currentPage.drawText(accHeaderCols[c].title, { x: curX + 3, y: y - 9, size: 5.5, font: fontBold, color: COLOR_EXP_BLUE });
        curX += accHeaderCols[c].width;
    }
    y -= 12;
    if (data.accounts.length === 0) {
        ensureSpace(14);
        currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 14, width: CONTENT_WIDTH, height: 14, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
        currentPage.drawText('No credit account tradelines reported under this profile in Experian database.', {
            x: MARGIN_LEFT + 8,
            y: y - 10,
            size: 6,
            font: fontOblique,
            color: COLOR_TEXT_MUTED
        });
        y -= 18;
    }
    else {
        let idx = 1;
        for (const acc of data.accounts) {
            ensureSpace(14);
            const isOverdue = Number(String(acc.overdueAmount).replace(/,/g, '')) > 0;
            currentPage.drawRectangle({
                x: MARGIN_LEFT,
                y: y - 12,
                width: CONTENT_WIDTH,
                height: 12,
                color: COLOR_WHITE,
                borderColor: COLOR_BORDER,
                borderWidth: 0.5
            });
            let rX = MARGIN_LEFT;
            const rowValues = [
                String(idx++),
                cleanText(acc.lenderName || 'Member Bank').slice(0, 24),
                cleanText(acc.accountType || 'Personal Loan').slice(0, 18),
                `Rs. ${formatAmount(acc.sanctionedAmount)}`,
                `Rs. ${formatAmount(acc.currentBalance)}`,
                `Rs. ${formatAmount(acc.overdueAmount)}`,
                cleanText(acc.openDate || 'N/A').slice(0, 10),
                cleanText(acc.status || 'ACTIVE')
            ];
            for (let c = 0; c < accHeaderCols.length; c++) {
                if (c > 0) {
                    currentPage.drawLine({ start: { x: rX, y: y }, end: { x: rX, y: y - 12 }, color: COLOR_BORDER, thickness: 0.5 });
                }
                currentPage.drawText(rowValues[c], {
                    x: rX + 3,
                    y: y - 8.5,
                    size: 5.2,
                    font: c === 1 || c === 7 ? fontBold : fontRegular,
                    color: c === 5 && isOverdue ? COLOR_OVERDUE_RED : (c === 7 && rowValues[c] === 'ACTIVE' ? COLOR_ACTIVE_GREEN : COLOR_TEXT_DARK)
                });
                rX += accHeaderCols[c].width;
            }
            y -= 12;
        }
        y -= 6;
    }
    // =========================================================================
    // SECTION 5: RECENT CREDIT INQUIRIES (CAPS DETAILS)
    // =========================================================================
    drawSectionHeader('5. Recent Credit Inquiries (CAPS Inquiries)');
    const inqHeaders = [
        { title: '#', width: 20 },
        { title: 'Inquiring Institution', width: 220 },
        { title: 'Inquiry Purpose', width: 140 },
        { title: 'Date of Inquiry', width: 85 },
        { title: 'Amount', width: 70.28 }
    ];
    ensureSpace(20);
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 12, width: CONTENT_WIDTH, height: 12, color: COLOR_TH_BG, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    curX = MARGIN_LEFT;
    for (let c = 0; c < inqHeaders.length; c++) {
        if (c > 0) {
            currentPage.drawLine({ start: { x: curX, y: y }, end: { x: curX, y: y - 12 }, color: COLOR_BORDER, thickness: 0.5 });
        }
        currentPage.drawText(inqHeaders[c].title, { x: curX + 3, y: y - 9, size: 5.5, font: fontBold, color: COLOR_EXP_BLUE });
        curX += inqHeaders[c].width;
    }
    y -= 12;
    if (data.inquiries.length === 0) {
        ensureSpace(14);
        currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 14, width: CONTENT_WIDTH, height: 14, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
        currentPage.drawText('No commercial or consumer inquiries recorded in the last 24 months.', {
            x: MARGIN_LEFT + 8,
            y: y - 10,
            size: 6,
            font: fontOblique,
            color: COLOR_TEXT_MUTED
        });
        y -= 18;
    }
    else {
        let qIdx = 1;
        for (const inq of data.inquiries) {
            ensureSpace(14);
            currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 12, width: CONTENT_WIDTH, height: 12, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
            let qX = MARGIN_LEFT;
            const inqVals = [
                String(qIdx++),
                cleanText(inq.institution || 'Member Institution').slice(0, 42),
                cleanText(inq.purpose || 'Personal Loan').slice(0, 24),
                cleanText(inq.date || 'N/A').slice(0, 10),
                `Rs. ${formatAmount(inq.amount)}`
            ];
            for (let c = 0; c < inqHeaders.length; c++) {
                if (c > 0) {
                    currentPage.drawLine({ start: { x: qX, y: y }, end: { x: qX, y: y - 12 }, color: COLOR_BORDER, thickness: 0.5 });
                }
                currentPage.drawText(inqVals[c], {
                    x: qX + 3,
                    y: y - 8.5,
                    size: 5.2,
                    font: c === 1 ? fontBold : fontRegular,
                    color: COLOR_TEXT_DARK
                });
                qX += inqHeaders[c].width;
            }
            y -= 12;
        }
        y -= 6;
    }
    // Footer & Disclaimer
    ensureSpace(45);
    currentPage.drawText('- END OF EXPERIAN CREDIT REPORT -', { x: PAGE_WIDTH / 2 - 60, y: y - 8, size: 6.5, font: fontBold, color: COLOR_EXP_BLUE });
    y -= 16;
    currentPage.drawText('Disclaimer: This report is generated strictly from the data reported by member banks and credit institutions to Experian Credit Information Company of India Pvt. Ltd.', {
        x: MARGIN_LEFT,
        y: y - 6,
        size: 4.8,
        font: fontRegular,
        color: COLOR_TEXT_MUTED
    });
    currentPage.drawText('All credit decisions are at the sole discretion of the lending institution. (c) Experian Services. All Rights Reserved.', {
        x: MARGIN_LEFT,
        y: y - 13,
        size: 4.8,
        font: fontRegular,
        color: COLOR_TEXT_MUTED
    });
    const pdfBytes = await pdfDoc.save();
    return Buffer.from(pdfBytes);
}
/**
 * Parses Experian API JSON and generates/stores Experian Report PDF directly in cPanel customer_documents
 */
async function generateAndStoreExperianReportPdf(params) {
    const cleanUserId = String(params.userId).replace(/\D/g, '') || '0';
    let resp = params.apiResponse;
    if (typeof resp === 'string') {
        try {
            resp = JSON.parse(resp);
        }
        catch (_) { }
    }
    const rawApi = resp || {};
    const resultJson = rawApi?.data?.result_json || rawApi?.result_json || rawApi?.data || rawApi || {};
    const profileResp = resultJson?.INProfileResponse || rawApi?.INProfileResponse || {};
    const header = profileResp?.Header || {};
    const userProfile = profileResp?.User_Profile || {};
    const scoreObj = profileResp?.SCORE || {};
    const caisSummary = profileResp?.CAIS_Account?.CAIS_Summary || {};
    const creditAccountSum = caisSummary?.Credit_Account || {};
    const rawAccounts = profileResp?.CAIS_Account?.CAIS_Account_DETAILS || rawApi?.data?.accounts || rawApi?.accounts || [];
    const rawCaps = profileResp?.CAPS?.CAPS_Detail || rawApi?.data?.inquiries || rawApi?.inquiries || [];
    // 1. Extract Score
    let scoreVal = null;
    const directScore = rawApi?.data?.score ?? rawApi?.score ?? rawApi?.result?.score ?? rawApi?.data?.experian_score ?? rawApi?.experian_score;
    if (directScore !== undefined && directScore !== null && !isNaN(Number(directScore)) && Number(directScore) > 0) {
        scoreVal = Number(directScore);
    }
    if (scoreVal === null && scoreObj?.BureauScore) {
        const s = Number(String(scoreObj.BureauScore).replace(/[^\d]/g, ''));
        if (!isNaN(s) && s > 0) {
            scoreVal = s;
        }
    }
    // 2. Parse Accounts
    const accountsArr = Array.isArray(rawAccounts) ? rawAccounts : (rawAccounts ? [rawAccounts] : []);
    const accounts = accountsArr.map((acc) => {
        const isClosed = Boolean(acc.Date_Closed) || acc.Account_Status === 'Closed' || acc.Account_Status === '13' || String(acc.status || '').toLowerCase().includes('closed');
        const bal = acc.Current_Balance ?? acc.Highest_Credit_or_Original_Loan_Amount ?? acc.balance ?? '0';
        const overdue = Number(String(acc.Amount_Past_Due || acc.overdueAmount || 0).replace(/[^\d.]/g, ''));
        const isOverdue = overdue > 0;
        return {
            accountType: acc.Account_Type_Description || (acc.Account_Type === '03' ? 'Auto Loan (Personal)' : acc.Account_Type === '10' ? 'Credit Card' : acc.type || 'Personal Loan'),
            lenderName: acc.Subscriber_Name || acc.Subscriber || acc.bank || 'Member Bank',
            accountNumber: acc.Account_Number || acc.accountNumber || 'N/A',
            ownership: acc.Account_Holders_Type || 'Individual',
            sanctionedAmount: acc.Highest_Credit_or_Original_Loan_Amount || bal,
            currentBalance: bal,
            overdueAmount: overdue,
            openDate: acc.Open_Date || acc.date || 'N/A',
            closedDate: acc.Date_Closed || '',
            reportedDate: acc.Date_Reported || acc.Open_Date || 'N/A',
            status: isClosed ? 'CLOSED' : 'ACTIVE',
            repaymentDpd: isOverdue ? `Overdue: Rs. ${overdue.toLocaleString('en-IN')}` : 'Standard / 0 DPD'
        };
    });
    // 3. Parse Inquiries
    const inqArr = Array.isArray(rawCaps) ? rawCaps : (rawCaps ? [rawCaps] : []);
    const inquiries = inqArr.map((inq) => ({
        institution: inq.Subscriber_Name || inq.institution || inq.bank || 'Member Institution',
        purpose: inq.Finance_Purpose || inq.purpose || 'Personal Loan',
        date: inq.Date_Of_Request || inq.date || 'N/A',
        amount: inq.Amount_Financed || inq.amount || '0'
    }));
    const activeAccountsCount = accounts.filter(a => a.status === 'ACTIVE').length;
    const overdueAccountsCount = accounts.filter(a => Number(String(a.overdueAmount).replace(/,/g, '')) > 0).length;
    const applicantName = params.fullName || userProfile?.Name || 'Applicant';
    const applicantPan = params.panNumber || userProfile?.PAN || '';
    const applicantMobile = params.mobileNumber || userProfile?.Mobile_Phone_Number || '';
    const applicantDob = params.dob || userProfile?.Date_Of_Birth || '';
    const applicantGender = params.gender || (userProfile?.Gender === '2' ? 'Female' : 'Male');
    const expData = {
        header: {
            reportNumber: header?.ReportNumber || `EXP${Date.now().toString().slice(-8)}`,
            reportDate: header?.ReportDate ? `${header.ReportDate.substring(0, 4)}-${header.ReportDate.substring(4, 6)}-${header.ReportDate.substring(6, 8)}` : new Date().toLocaleDateString('en-IN'),
            reportTime: header?.ReportTime || '',
            preparedFor: 'Friendly Salary Live Bureau Verification'
        },
        demographics: {
            fullName: applicantName,
            pan: applicantPan,
            mobile: applicantMobile,
            dob: applicantDob,
            gender: applicantGender,
            email: userProfile?.Email_Address || '',
            address: userProfile?.Address || ''
        },
        scoreSection: {
            score: scoreVal !== null ? scoreVal : '-',
            scoreName: 'Experian Bureau Score 2.0',
            riskCategory: scoreVal && typeof scoreVal === 'number' ? (scoreVal >= 750 ? 'Prime / Low Risk' : scoreVal >= 650 ? 'Moderate Risk' : 'High Risk') : 'Not Available',
            confidenceLevel: scoreObj?.BureauScoreConfidLevel || '1'
        },
        summary: {
            totalAccounts: creditAccountSum?.CreditAccountTotal ?? accounts.length,
            activeAccounts: creditAccountSum?.CreditAccountActive ?? activeAccountsCount,
            closedAccounts: creditAccountSum?.CreditAccountClosed ?? (accounts.length - activeAccountsCount),
            overdueAccounts: creditAccountSum?.CreditAccountDefault ?? overdueAccountsCount,
            totalSanctionedAmount: creditAccountSum?.CreditAccountTotalSanctionAmount ?? accounts.reduce((sum, a) => sum + (Number(String(a.sanctionedAmount).replace(/,/g, '')) || 0), 0),
            totalCurrentBalance: creditAccountSum?.CreditAccountTotalBalanceAmount ?? accounts.reduce((sum, a) => sum + (Number(String(a.currentBalance).replace(/,/g, '')) || 0), 0),
            totalOverdueAmount: creditAccountSum?.CreditAccountTotalAmountPastDue ?? accounts.reduce((sum, a) => sum + (Number(String(a.overdueAmount).replace(/,/g, '')) || 0), 0),
            totalMonthlyPayment: creditAccountSum?.CreditAccountTotalMonthlyPaymentAmount ?? 0
        },
        accounts,
        inquiries
    };
    // Check Base64 PDF candidates from response
    let pdfBuffer = null;
    const b64Candidate = rawApi?.pdf_base64 ||
        rawApi?.data?.pdf_base64 ||
        rawApi?.data?.pdfBase64 ||
        rawApi?.base64 ||
        rawApi?.data?.base64 ||
        (typeof rawApi?.pdf === 'string' && (rawApi.pdf.startsWith('data:') || (rawApi.pdf.length > 500 && !rawApi.pdf.startsWith('http'))) ? rawApi.pdf : null) ||
        (typeof rawApi?.data?.pdf === 'string' && (rawApi.data.pdf.startsWith('data:') || (rawApi.data.pdf.length > 500 && !rawApi.data.pdf.startsWith('http'))) ? rawApi.data.pdf : null) ||
        rawApi?.result?.pdf_base64 ||
        rawApi?.result?.pdfBase64;
    if (b64Candidate && typeof b64Candidate === 'string') {
        try {
            const cleanB64 = b64Candidate.replace(/^data:[^;]+;base64,/, '').trim();
            const decoded = Buffer.from(cleanB64, 'base64');
            if (decoded.length > 100) {
                pdfBuffer = decoded;
                console.log(`[Experian Storage] Successfully decoded vendor Base64 PDF (${pdfBuffer.length} bytes)`);
            }
        }
        catch (b64Err) {
            console.warn('[Experian Storage] Base64 PDF decode note:', b64Err?.message);
        }
    }
    // Check Remote PDF URL candidates if not in Base64
    if (!pdfBuffer) {
        const urlCandidate = rawApi?.data?.report_url ||
            rawApi?.data?.pdf_url ||
            rawApi?.data?.experian_pdf_url ||
            rawApi?.data?.url ||
            rawApi?.report_url ||
            rawApi?.pdf_url ||
            rawApi?.experian_pdf_url ||
            (typeof rawApi?.pdf === 'string' && rawApi.pdf.startsWith('http') ? rawApi.pdf : null) ||
            (typeof rawApi?.data?.pdf === 'string' && rawApi.data.pdf.startsWith('http') ? rawApi.data.pdf : null);
        if (urlCandidate && typeof urlCandidate === 'string' && urlCandidate.startsWith('http')) {
            try {
                console.log(`[Experian Storage] Fetching official vendor PDF from URL: ${urlCandidate}`);
                const dlRes = await axios_1.default.get(urlCandidate, { responseType: 'arraybuffer', timeout: 30000 });
                if (dlRes?.data && dlRes.data.length > 100) {
                    const downloadedBuf = Buffer.from(dlRes.data);
                    if (downloadedBuf.slice(0, 4).toString('utf8') === '%PDF') {
                        pdfBuffer = downloadedBuf;
                        console.log(`[Experian Storage] Successfully downloaded official vendor PDF (${pdfBuffer.length} bytes)`);
                    }
                    else {
                        console.warn(`[Experian Storage] Remote URL returned non-PDF data (header: ${downloadedBuf.slice(0, 15).toString('utf8')}). Falling back to authentic Experian vector PDF generator.`);
                        pdfBuffer = null;
                    }
                }
            }
            catch (dlErr) {
                console.warn('[Experian Storage] PDF download from remote URL note:', dlErr?.message);
            }
        }
    }
    // Fallback to generating authentic Experian vector PDF
    if (!pdfBuffer) {
        pdfBuffer = await generateExperianReportPdf(expData);
    }
    // Write directly to centralized cPanel storage: customer_documents
    const fileName = fileStorageService_1.FileStorageService.formatMetadataFileName(cleanUserId, 'experian_report', 'pdf');
    const uploadResult = await fileStorageService_1.FileStorageService.uploadBuffer(pdfBuffer, {
        userId: cleanUserId,
        docType: 'experian_report',
        mimeType: 'application/pdf',
        fileName
    });
    // Save in customer_documents DB table
    try {
        await CustomerDocumentModel_1.CustomerDocumentModel.saveDocument({
            userId: cleanUserId,
            leadId: params.leadId || `GP-LEAD-${cleanUserId}`,
            docType: 'Experian Credit Report',
            fileName: uploadResult.file_name,
            filePath: uploadResult.file_path,
            uploadedBy: params.uploadedBy || 'Experian Live API',
            fileBuffer: pdfBuffer
        });
        console.log(`[Experian Storage] Customer document entry saved: ${uploadResult.file_name} -> ${uploadResult.secure_url}`);
    }
    catch (dbErr) {
        console.warn('[Experian Storage] saveDocument notice:', dbErr?.message);
    }
    const finalScore = typeof scoreVal === 'number' ? scoreVal : (scoreVal ? parseInt(String(scoreVal), 10) || null : null);
    const numericUserId = (0, creditReportHelper_1.toPositiveInt)(cleanUserId);
    const numericLeadId = (0, creditReportHelper_1.extractNumericLeadId)(params.leadId);
    // Update credit_report_details table strictly
    try {
        const existing = await (0, creditReportHelper_1.findLatestCreditReportRow)(db_1.default, {
            userId: numericUserId,
            leadId: numericLeadId
        });
        if (existing) {
            await db_1.default.query(`UPDATE credit_report_details 
         SET user_id = CASE WHEN (user_id IS NULL OR user_id = 0) AND ? > 0 THEN ? ELSE user_id END,
             lead_id = COALESCE(lead_id, ?),
             experian_score = COALESCE(?, experian_score),
             experian_pdf_url = COALESCE(?, experian_pdf_url),
             experian_report_date = COALESCE(?, experian_report_date),
             experian_data = COALESCE(?, experian_data),
             updated_at = CURRENT_TIMESTAMP 
         WHERE id = ?`, [numericUserId || 0, numericUserId || 0, numericLeadId, finalScore, uploadResult.secure_url, expData.header.reportDate, JSON.stringify(params.apiResponse), existing.id]);
        }
        else {
            await db_1.default.query(`INSERT INTO credit_report_details (
          user_id, lead_id, bureau, experian_score,
          experian_pdf_url, experian_report_date, experian_data
        ) VALUES (?, ?, 'EXPERIAN', ?, ?, ?, ?)`, [numericUserId || 0, numericLeadId, finalScore, uploadResult.secure_url, expData.header.reportDate, JSON.stringify(params.apiResponse)]);
        }
    }
    catch (dbErr) {
        console.warn('[ExperianPdfGenerator] update credit_report_details notice:', dbErr?.message);
    }
    // Update leads table strictly
    try {
        if (finalScore !== null) {
            await (0, creditReportHelper_1.updateLeadsBureauFieldsStrict)(db_1.default, {
                userId: numericUserId,
                leadId: numericLeadId,
                leadNumber: params.leadId,
                setClauses: ['experian_score = ?', 'experian_pdf_url = ?'],
                setParams: [finalScore, uploadResult.file_path]
            });
        }
    }
    catch (leadErr) {
        console.warn('[ExperianPdfGenerator] update leads notice:', leadErr?.message);
    }
    // Automated Bureau Contact & Address Extraction Engine
    try {
        await bureauDataExtractor_1.BureauDataExtractor.extractAndStore({
            userId: numericUserId || 0,
            leadId: numericLeadId || undefined,
            bureau: 'EXPERIAN',
            rawData: params.apiResponse,
            sourceStage: 'LIVE_EXPERIAN_PULL'
        });
    }
    catch (extErr) {
        console.warn('[ExperianPdfGenerator] BureauDataExtractor notice:', extErr?.message);
    }
    return {
        fileName: uploadResult.file_name,
        secureUrl: uploadResult.secure_url,
        relativeUrl: uploadResult.file_path,
        score: finalScore,
        totalAccounts: accounts.length,
        pdfBuffer
    };
}
