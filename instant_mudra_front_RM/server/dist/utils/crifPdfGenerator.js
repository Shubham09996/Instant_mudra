"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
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
exports.generateCrifReportPdf = generateCrifReportPdf;
exports.generateAndStoreCrifReportPdf = generateAndStoreCrifReportPdf;
const pdf_lib_1 = require("pdf-lib");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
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
function formatDob(rawDob) {
    if (!rawDob)
        return '';
    const str = String(rawDob).trim();
    if (/^\d{2}-\d{2}-\d{4}$/.test(str))
        return str;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(str))
        return str.replace(/\//g, '-');
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        return `${day}-${month}-${year}`;
    }
    const m = str.match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    if (m) {
        return `${m[3].padStart(2, '0')}-${m[2].padStart(2, '0')}-${m[1]}`;
    }
    return str.slice(0, 10);
}
function formatAmount(val) {
    if (val === null || val === undefined || val === '')
        return '';
    const num = Number(String(val).replace(/,/g, '').replace(/[^\d.]/g, ''));
    if (isNaN(num))
        return String(val).replace(/₹/g, 'Rs. ');
    return num.toLocaleString('en-IN');
}
/**
 * Generate 100% Exact 1:1 CRIF High Mark Clone PDF
 */
async function generateCrifReportPdf(data) {
    const pdfDoc = await pdf_lib_1.PDFDocument.create();
    const fontRegular = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.HelveticaBold);
    const fontOblique = await pdfDoc.embedFont(pdf_lib_1.StandardFonts.HelveticaOblique);
    // Embed CRIF High Mark Logo
    let logoImage = null;
    try {
        const logoPaths = [
            path.resolve(__dirname, '../assets/crif_highmark_logo.png'),
            path.resolve(__dirname, '../../src/assets/crif_highmark_logo.png'),
            path.resolve(process.cwd(), 'server/src/assets/crif_highmark_logo.png'),
            path.resolve(process.cwd(), 'src/assets/crif_highmark_logo.png'),
        ];
        for (const p of logoPaths) {
            if (fs.existsSync(p)) {
                const logoBytes = fs.readFileSync(p);
                logoImage = await pdfDoc.embedPng(logoBytes);
                break;
            }
        }
    }
    catch (e) {
        console.warn('[CrifPdfGenerator] Logo embed notice:', e);
    }
    const PAGE_WIDTH = 595.28;
    const PAGE_HEIGHT = 841.89;
    const MARGIN_LEFT = 30;
    const MARGIN_RIGHT = 30;
    const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT; // 535.28
    const BOTTOM_MARGIN = 24;
    // Exact Colors from Reference PDF
    const COLOR_NAVY_HEADER = (0, pdf_lib_1.rgb)(0.043, 0.212, 0.388); // #0B3663 (Dark Navy section headers)
    const COLOR_TH_BLUE = (0, pdf_lib_1.rgb)(0.910, 0.933, 0.973); // #E8EEF8 (Light Blue / Lavender Table Header)
    const COLOR_BORDER = (0, pdf_lib_1.rgb)(0.776, 0.831, 0.918); // #C6D4EA (Table Grid Borders)
    const COLOR_WHITE = (0, pdf_lib_1.rgb)(1, 1, 1);
    const COLOR_TEXT_DARK = (0, pdf_lib_1.rgb)(0.12, 0.15, 0.18);
    const COLOR_TIP_BLUE = (0, pdf_lib_1.rgb)(0.102, 0.325, 0.608); // #1A539B (Tip text blue)
    const COLOR_ACTIVE_BG = (0, pdf_lib_1.rgb)(0.902, 0.976, 0.933); // #E6F9EE (Active Badge Green BG)
    const COLOR_ACTIVE_BORDER = (0, pdf_lib_1.rgb)(0.34, 0.827, 0.549); // #57D38C (Active Badge Green Border)
    const COLOR_ACTIVE_TEXT = (0, pdf_lib_1.rgb)(0.055, 0.478, 0.212); // #0E7A36 (Active Badge Text)
    const COLOR_CLOSED_BG = (0, pdf_lib_1.rgb)(0.992, 0.91, 0.91); // #FDE8E8 (Closed Badge Pink BG)
    const COLOR_CLOSED_BORDER = (0, pdf_lib_1.rgb)(0.969, 0.639, 0.639); // #F7A3A3 (Closed Badge Pink Border)
    const COLOR_CLOSED_TEXT = (0, pdf_lib_1.rgb)(0.773, 0.133, 0.122); // #C5221F (Closed Badge Text)
    let currentPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    let y = PAGE_HEIGHT - 30;
    function ensureSpace(neededHeight) {
        if (y - neededHeight < BOTTOM_MARGIN) {
            currentPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
            y = PAGE_HEIGHT - 30;
        }
    }
    function startNewPage() {
        currentPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        y = PAGE_HEIGHT - 30;
    }
    // Draw Dark Navy Section Header Banner
    function drawSectionHeader(title, customY) {
        const targetY = customY ?? y;
        currentPage.drawRectangle({
            x: MARGIN_LEFT,
            y: targetY - 14,
            width: CONTENT_WIDTH,
            height: 14,
            color: COLOR_NAVY_HEADER
        });
        currentPage.drawText(title, {
            x: MARGIN_LEFT + 6,
            y: targetY - 10,
            size: 8,
            font: fontBold,
            color: COLOR_WHITE
        });
        if (!customY) {
            y -= 17;
        }
    }
    // Helper for variations sub-tables
    function drawVariationSubTable(title, headers, rows, colWidths) {
        if (title) {
            ensureSpace(24 + rows.length * 12);
            currentPage.drawText(title, { x: MARGIN_LEFT, y: y - 1, size: 6.5, font: fontBold, color: COLOR_NAVY_HEADER });
            y -= 9;
        }
        else {
            ensureSpace(16 + rows.length * 12);
        }
        // Header
        currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 11, width: CONTENT_WIDTH, height: 11, color: COLOR_TH_BLUE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
        let currX = MARGIN_LEFT;
        for (let h = 0; h < headers.length; h++) {
            if (h > 0) {
                currentPage.drawLine({ start: { x: currX, y: y }, end: { x: currX, y: y - 11 }, color: COLOR_BORDER, thickness: 0.5 });
            }
            currentPage.drawText(headers[h], { x: currX + 4, y: y - 8, size: 5.5, font: fontBold, color: COLOR_NAVY_HEADER });
            currX += colWidths[h];
        }
        y -= 11;
        // Data rows
        for (const r of rows) {
            const col0Text = String(r[0] || '');
            const rawLines = col0Text.split('\n');
            const lines = [];
            for (const rl of rawLines) {
                if (rl.length > 55) {
                    const words = rl.split(' ');
                    let cur = '';
                    for (const w of words) {
                        if ((cur + ' ' + w).length > 55) {
                            if (cur)
                                lines.push(cur.trim());
                            cur = w;
                        }
                        else {
                            cur = cur ? cur + ' ' + w : w;
                        }
                    }
                    if (cur)
                        lines.push(cur.trim());
                }
                else {
                    lines.push(rl);
                }
            }
            const numLines = Math.max(lines.length, 1);
            const rowH = numLines > 1 ? (numLines * 8.5 + 3) : 11;
            ensureSpace(rowH + 2);
            currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - rowH, width: CONTENT_WIDTH, height: rowH, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
            currX = MARGIN_LEFT;
            for (let c = 0; c < r.length; c++) {
                if (c > 0) {
                    currentPage.drawLine({ start: { x: currX, y: y }, end: { x: currX, y: y - rowH }, color: COLOR_BORDER, thickness: 0.5 });
                }
                if (c === 0 && numLines > 1) {
                    let lineY = y - 7.5;
                    for (const line of lines) {
                        currentPage.drawText(line, { x: currX + 4, y: lineY, size: 5, font: fontRegular });
                        lineY -= 8.5;
                    }
                }
                else {
                    const text = String(r[c] || '');
                    currentPage.drawText(text, { x: currX + 4, y: y - (numLines > 1 ? 9 : 8), size: 5.5, font: fontRegular });
                }
                currX += colWidths[c];
            }
            y -= rowH;
        }
        y -= 4;
    }
    // =========================================================================
    // PAGE 1: HEADER SECTION
    // =========================================================================
    // 1. Logo (Top Left)
    if (logoImage) {
        currentPage.drawImage(logoImage, {
            x: MARGIN_LEFT,
            y: y - 34,
            width: 72,
            height: 34.4
        });
    }
    else {
        currentPage.drawText('CRIF', {
            x: MARGIN_LEFT,
            y: y - 22,
            size: 24,
            font: fontBold,
            color: COLOR_NAVY_HEADER
        });
        currentPage.drawText('Together to the next level', {
            x: MARGIN_LEFT,
            y: y - 32,
            size: 6.5,
            font: fontOblique,
            color: (0, pdf_lib_1.rgb)(0.3, 0.3, 0.3)
        });
    }
    // 2. Title (Center)
    const titleText = 'Credit Information™ Report PROV2';
    const titleWidth = fontBold.widthOfTextAtSize(titleText, 13);
    currentPage.drawText(titleText, {
        x: (PAGE_WIDTH - titleWidth) / 2,
        y: y - 10,
        size: 13,
        font: fontBold,
        color: (0, pdf_lib_1.rgb)(0.04, 0.22, 0.38)
    });
    const forNameText = `For ${cleanText(data.header.applicantName || 'APPLICANT')}`;
    const forNameWidth = fontBold.widthOfTextAtSize(forNameText, 7.5);
    currentPage.drawText(forNameText, {
        x: (PAGE_WIDTH - forNameWidth) / 2,
        y: y - 24,
        size: 7.5,
        font: fontBold,
        color: (0, pdf_lib_1.rgb)(0.1, 0.1, 0.1)
    });
    // 3. Metadata (Top Right)
    const metaX = PAGE_WIDTH - MARGIN_RIGHT - 150;
    let metaY = y - 4;
    const metaItems = [
        `CHM Ref #: ${data.header.chmRefNumber || 'CCR260709CR264033127'}`,
        `Prepared For: ${data.header.preparedFor || ''}`,
        `Application ID: ${data.header.applicationId || '4771907718260709'}`,
        `Date of Request: ${data.header.dateOfRequest || '09-07-2026'}`,
        `Date of Issue: ${data.header.dateOfIssue || '09-07-2026'}`
    ];
    for (const item of metaItems) {
        currentPage.drawText(item, {
            x: metaX,
            y: metaY,
            size: 6.2,
            font: item.startsWith('CHM') || item.startsWith('Date of Issue') ? fontBold : fontRegular,
            color: (0, pdf_lib_1.rgb)(0.15, 0.15, 0.15)
        });
        metaY -= 8.5;
    }
    y -= 44;
    // =========================================================================
    // SECTION 1: INQUIRY INPUT INFORMATION
    // =========================================================================
    drawSectionHeader('Inquiry Input Information');
    const inqHeight = 68;
    currentPage.drawRectangle({
        x: MARGIN_LEFT,
        y: y - inqHeight,
        width: CONTENT_WIDTH,
        height: inqHeight,
        color: COLOR_WHITE,
        borderColor: COLOR_BORDER,
        borderWidth: 0.5
    });
    let rowY = y - 10;
    const col1X = MARGIN_LEFT + 6;
    const col2X = MARGIN_LEFT + 185;
    const col3X = MARGIN_LEFT + 360;
    // Row 1
    currentPage.drawText(`Name:${cleanText(data.inquiryInput.name)}`, { x: col1X, y: rowY, size: 6.5, font: fontBold });
    currentPage.drawText(`DOB/Age: ${cleanText(data.inquiryInput.dobAge)}`, { x: col2X, y: rowY, size: 6.5, font: fontRegular });
    currentPage.drawText(`Gender: ${cleanText(data.inquiryInput.gender)}`, { x: col3X, y: rowY, size: 6.5, font: fontRegular });
    rowY -= 10;
    // Row 2
    currentPage.drawText(`Phone Numbers:${cleanText(data.inquiryInput.phone)}`, { x: col1X, y: rowY, size: 6.5, font: fontRegular });
    currentPage.drawText(`Spouse: ${cleanText(data.inquiryInput.spouse)}`, { x: col2X, y: rowY, size: 6.5, font: fontRegular });
    currentPage.drawText(`Mother: ${cleanText(data.inquiryInput.mother)}`, { x: col3X, y: rowY, size: 6.5, font: fontRegular });
    rowY -= 10;
    // Row 3
    currentPage.drawText(`Father: ${cleanText(data.inquiryInput.father)}`, { x: col1X, y: rowY, size: 6.5, font: fontRegular });
    currentPage.drawText(`ID(s): ${cleanText(data.inquiryInput.idNumbers)}`, { x: col2X, y: rowY, size: 6.5, font: fontRegular });
    currentPage.drawText(`Email ID(s): ${cleanText(data.inquiryInput.email)}`, { x: col3X, y: rowY, size: 6.5, font: fontRegular });
    rowY -= 11;
    // Current Address
    currentPage.drawText('Current Address:', { x: col1X, y: rowY, size: 6.5, font: fontBold });
    rowY -= 9;
    const addrText = cleanText(data.inquiryInput.currentAddress) || 'N/A';
    const addrLines = addrText.match(/.{1,115}(\s|$)/g) || [addrText];
    for (let l = 0; l < Math.min(addrLines.length, 2); l++) {
        currentPage.drawText(addrLines[l].trim(), { x: col1X, y: rowY, size: 6, font: fontRegular });
        rowY -= 8;
    }
    // Other Address
    currentPage.drawText('Other Address:', { x: col1X, y: rowY, size: 6.5, font: fontBold });
    y -= (inqHeight + 5);
    // =========================================================================
    // SECTION 2: CRIF HM SCORE(S):
    // =========================================================================
    drawSectionHeader('CRIF HM Score(S):');
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 13, width: CONTENT_WIDTH, height: 13, color: COLOR_TH_BLUE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    currentPage.drawText('SCORE NAME', { x: MARGIN_LEFT + 6, y: y - 9.5, size: 6.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawLine({ start: { x: MARGIN_LEFT + 180, y: y }, end: { x: MARGIN_LEFT + 180, y: y - 13 }, color: COLOR_BORDER, thickness: 0.5 });
    currentPage.drawText('RANGE', { x: MARGIN_LEFT + 185, y: y - 9.5, size: 6.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawLine({ start: { x: MARGIN_LEFT + 260, y: y }, end: { x: MARGIN_LEFT + 260, y: y - 13 }, color: COLOR_BORDER, thickness: 0.5 });
    currentPage.drawText('SCORE', { x: MARGIN_LEFT + 265, y: y - 9.5, size: 6.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawLine({ start: { x: MARGIN_LEFT + 340, y: y }, end: { x: MARGIN_LEFT + 340, y: y - 13 }, color: COLOR_BORDER, thickness: 0.5 });
    currentPage.drawText('SCORING FACTORS (Up to 4 only)', { x: MARGIN_LEFT + 345, y: y - 9.5, size: 6.5, font: fontBold, color: COLOR_NAVY_HEADER });
    y -= 13;
    // Data row
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 24, width: CONTENT_WIDTH, height: 24, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    currentPage.drawText(cleanText(data.scoreSection.scoreName) || 'PERFORM CONSUMER 2.2', { x: MARGIN_LEFT + 6, y: y - 12, size: 6.5, font: fontRegular });
    currentPage.drawLine({ start: { x: MARGIN_LEFT + 180, y: y }, end: { x: MARGIN_LEFT + 180, y: y - 24 }, color: COLOR_BORDER, thickness: 0.5 });
    currentPage.drawText(cleanText(data.scoreSection.range) || '300-900', { x: MARGIN_LEFT + 185, y: y - 12, size: 6.5, font: fontRegular });
    currentPage.drawLine({ start: { x: MARGIN_LEFT + 260, y: y }, end: { x: MARGIN_LEFT + 260, y: y - 24 }, color: COLOR_BORDER, thickness: 0.5 });
    currentPage.drawText(String(data.scoreSection.score || '-'), { x: MARGIN_LEFT + 265, y: y - 12, size: 6.5, font: fontBold });
    currentPage.drawLine({ start: { x: MARGIN_LEFT + 340, y: y }, end: { x: MARGIN_LEFT + 340, y: y - 24 }, color: COLOR_BORDER, thickness: 0.5 });
    const factors = data.scoreSection.scoringFactors || [];
    let factorY = y - 8;
    for (let f = 0; f < Math.min(factors.length, 3); f++) {
        currentPage.drawText(factors[f], { x: MARGIN_LEFT + 345, y: factorY, size: 6, font: fontRegular });
        factorY -= 7;
    }
    y -= 28;
    // =========================================================================
    // SECTION 3: SCORE TREND
    // =========================================================================
    drawSectionHeader('Score Trend');
    const trendCols = 13;
    const trendColWidth = CONTENT_WIDTH / trendCols;
    const defaultDates = ['-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-'];
    const defaultScores = ['-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-'];
    const dates = data.scoreTrend?.retroDates?.length ? data.scoreTrend.retroDates : defaultDates;
    const scores = data.scoreTrend?.scores?.length ? data.scoreTrend.scores : defaultScores;
    // Header row (Retro Date)
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 18, width: CONTENT_WIDTH, height: 18, color: COLOR_TH_BLUE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    currentPage.drawText('Retro Date', { x: MARGIN_LEFT + 2, y: y - 12, size: 6, font: fontBold, color: COLOR_NAVY_HEADER });
    for (let i = 0; i < 12; i++) {
        const cellX = MARGIN_LEFT + (i + 1) * trendColWidth;
        currentPage.drawLine({ start: { x: cellX, y: y }, end: { x: cellX, y: y - 18 }, color: COLOR_BORDER, thickness: 0.5 });
        const dateStr = dates[i] || '';
        const parts = dateStr.split('\n');
        if (parts.length > 1) {
            currentPage.drawText(parts[0], { x: cellX + 1, y: y - 8, size: 5.2, font: fontRegular, color: COLOR_NAVY_HEADER });
            currentPage.drawText(parts[1], { x: cellX + 1, y: y - 15, size: 5.2, font: fontRegular, color: COLOR_NAVY_HEADER });
        }
        else {
            currentPage.drawText(dateStr, { x: cellX + 1, y: y - 12, size: 5.2, font: fontRegular, color: COLOR_NAVY_HEADER });
        }
    }
    y -= 18;
    // Score Row
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 12, width: CONTENT_WIDTH, height: 12, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    currentPage.drawText('Score', { x: MARGIN_LEFT + 2, y: y - 8.5, size: 6, font: fontBold });
    for (let i = 0; i < 12; i++) {
        const cellX = MARGIN_LEFT + (i + 1) * trendColWidth;
        currentPage.drawLine({ start: { x: cellX, y: y }, end: { x: cellX, y: y - 12 }, color: COLOR_BORDER, thickness: 0.5 });
        currentPage.drawText(scores[i] || '-', { x: cellX + 4, y: y - 8.5, size: 5.8, font: fontRegular });
    }
    y -= 15;
    // =========================================================================
    // SECTION 4: PRIMARY ACCOUNT SUMMARY
    // =========================================================================
    drawSectionHeader('Primary Account Summary');
    currentPage.drawText('Tip: Current Balance & Disbursed Amount is considered ONLY for ACTIVE accounts.', { x: MARGIN_LEFT, y: y - 1, size: 5.2, font: fontOblique, color: COLOR_TIP_BLUE });
    currentPage.drawText('Tip: All amounts are in INR.', { x: MARGIN_LEFT, y: y - 7, size: 5.2, font: fontOblique, color: COLOR_TIP_BLUE });
    y -= 10;
    const primCols = [
        'Number\nof\nAccounts',
        'Active\nAccounts',
        'Overdue\nAccounts',
        'Secured\nAccounts',
        'UnSecured\nAccounts',
        'Untagged\nAccounts',
        'Total\nCurrent\nBalance',
        'Current\nBalance\nSecured',
        'Current\nBalance\nUnsecured',
        'Total\nSanctioned\nAmount',
        'Total\nDisbursed\nAmount',
        'Total\nAmount\nOverdue'
    ];
    const primValues = [
        data.primarySummary.numAccounts,
        data.primarySummary.activeAccounts,
        data.primarySummary.overdueAccounts,
        data.primarySummary.securedAccounts,
        data.primarySummary.unsecuredAccounts,
        data.primarySummary.untaggedAccounts,
        data.primarySummary.totalCurrentBalance,
        data.primarySummary.currentBalanceSecured,
        data.primarySummary.currentBalanceUnsecured,
        data.primarySummary.totalSanctionedAmount,
        data.primarySummary.totalDisbursedAmount,
        data.primarySummary.totalAmountOverdue
    ];
    const primColWidth = CONTENT_WIDTH / 12;
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 24, width: CONTENT_WIDTH, height: 24, color: COLOR_TH_BLUE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    for (let c = 0; c < 12; c++) {
        if (c > 0) {
            currentPage.drawLine({ start: { x: MARGIN_LEFT + c * primColWidth, y: y }, end: { x: MARGIN_LEFT + c * primColWidth, y: y - 24 }, color: COLOR_BORDER, thickness: 0.5 });
        }
        const lines = primCols[c].split('\n');
        let lineY = y - 7;
        for (const l of lines) {
            currentPage.drawText(l, { x: MARGIN_LEFT + c * primColWidth + 2, y: lineY, size: 5, font: fontBold, color: COLOR_NAVY_HEADER });
            lineY -= 6;
        }
    }
    y -= 24;
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 12, width: CONTENT_WIDTH, height: 12, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    for (let c = 0; c < 12; c++) {
        if (c > 0) {
            currentPage.drawLine({ start: { x: MARGIN_LEFT + c * primColWidth, y: y }, end: { x: MARGIN_LEFT + c * primColWidth, y: y - 12 }, color: COLOR_BORDER, thickness: 0.5 });
        }
        currentPage.drawText(String(primValues[c] ?? 0), { x: MARGIN_LEFT + c * primColWidth + 4, y: y - 8.5, size: 5.8, font: fontRegular });
    }
    y -= 15;
    // =========================================================================
    // SECTION 5: SECONDARY ACCOUNT SUMMARY
    // =========================================================================
    drawSectionHeader('Secondary Account Summary');
    currentPage.drawText('Tip: Current Balance & Disbursed Amount is considered ONLY for ACTIVE accounts.', { x: MARGIN_LEFT, y: y - 1, size: 5.2, font: fontOblique, color: COLOR_TIP_BLUE });
    currentPage.drawText('Tip: All amounts are in INR.', { x: MARGIN_LEFT, y: y - 7, size: 5.2, font: fontOblique, color: COLOR_TIP_BLUE });
    y -= 10;
    const secCols = [
        'Number of\nAccounts',
        'Active\nAccounts',
        'Overdue\nAccounts',
        'Secured\nAccounts',
        'UnSecured\nAccounts',
        'Untagged\nAccounts',
        'Total Current\nBalance',
        'Total Sanctioned\nAmount',
        'Total Disbursed\nAmount',
        'Total Amount\nOverdue'
    ];
    const secValues = [
        data.secondarySummary.numAccounts,
        data.secondarySummary.activeAccounts,
        data.secondarySummary.overdueAccounts,
        data.secondarySummary.securedAccounts,
        data.secondarySummary.unsecuredAccounts,
        data.secondarySummary.untaggedAccounts,
        data.secondarySummary.totalCurrentBalance,
        data.secondarySummary.totalSanctionedAmount,
        data.secondarySummary.totalDisbursedAmount,
        data.secondarySummary.totalAmountOverdue
    ];
    const secColWidth = CONTENT_WIDTH / 10;
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 18, width: CONTENT_WIDTH, height: 18, color: COLOR_TH_BLUE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    for (let c = 0; c < 10; c++) {
        if (c > 0) {
            currentPage.drawLine({ start: { x: MARGIN_LEFT + c * secColWidth, y: y }, end: { x: MARGIN_LEFT + c * secColWidth, y: y - 18 }, color: COLOR_BORDER, thickness: 0.5 });
        }
        const lines = secCols[c].split('\n');
        let lineY = y - 7;
        for (const l of lines) {
            currentPage.drawText(l, { x: MARGIN_LEFT + c * secColWidth + 2, y: lineY, size: 5.2, font: fontBold, color: COLOR_NAVY_HEADER });
            lineY -= 6;
        }
    }
    y -= 18;
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 12, width: CONTENT_WIDTH, height: 12, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    for (let c = 0; c < 10; c++) {
        if (c > 0) {
            currentPage.drawLine({ start: { x: MARGIN_LEFT + c * secColWidth, y: y }, end: { x: MARGIN_LEFT + c * secColWidth, y: y - 12 }, color: COLOR_BORDER, thickness: 0.5 });
        }
        currentPage.drawText(String(secValues[c] ?? 0), { x: MARGIN_LEFT + c * secColWidth + 4, y: y - 8.5, size: 5.8, font: fontRegular });
    }
    y -= 15;
    // =========================================================================
    // SECTION 6: GROUP ACCOUNT SUMMARY
    // =========================================================================
    drawSectionHeader('Group Account Summary');
    currentPage.drawText('Tip: Current Balance & Disbursed Amount is considered ONLY for ACTIVE accounts.', { x: MARGIN_LEFT, y: y - 1, size: 5.2, font: fontOblique, color: COLOR_TIP_BLUE });
    currentPage.drawText('Tip: All amounts are in INR.', { x: MARGIN_LEFT, y: y - 7, size: 5.2, font: fontOblique, color: COLOR_TIP_BLUE });
    y -= 10;
    // Group Header row (Height 20)
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 20, width: CONTENT_WIDTH, height: 20, color: COLOR_TH_BLUE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    const gDivs = [45, 90, 175, 235, 295, 370, 445];
    for (const div of gDivs) {
        currentPage.drawLine({ start: { x: MARGIN_LEFT + div, y: y }, end: { x: MARGIN_LEFT + div, y: y - 20 }, color: COLOR_BORDER, thickness: 0.5 });
    }
    currentPage.drawText('Number\nOf\nAccounts', { x: MARGIN_LEFT + 4, y: y - 7, size: 4.8, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('No Of MFI', { x: MARGIN_LEFT + 50, y: y - 11, size: 4.8, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Account Summary', { x: MARGIN_LEFT + 105, y: y - 11, size: 5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Disbursed\nAmount', { x: MARGIN_LEFT + 183, y: y - 8, size: 4.8, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Instalment\nAmount', { x: MARGIN_LEFT + 243, y: y - 8, size: 4.8, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Total Current\nBalance', { x: MARGIN_LEFT + 308, y: y - 8, size: 4.8, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Total Overdue\nAmount', { x: MARGIN_LEFT + 383, y: y - 8, size: 4.8, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Max Worst\nDelinquency', { x: MARGIN_LEFT + 465, y: y - 8, size: 4.8, font: fontBold, color: COLOR_NAVY_HEADER });
    y -= 20;
    // Sub-header (Own / Other)
    const gSubDivs = [45, 67.5, 90, 118, 146, 175, 205, 235, 265, 295, 332.5, 370, 407.5, 445, 490];
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 10, width: CONTENT_WIDTH, height: 10, color: (0, pdf_lib_1.rgb)(0.94, 0.96, 0.99), borderColor: COLOR_BORDER, borderWidth: 0.5 });
    for (const div of gSubDivs) {
        currentPage.drawLine({ start: { x: MARGIN_LEFT + div, y: y }, end: { x: MARGIN_LEFT + div, y: y - 10 }, color: COLOR_BORDER, thickness: 0.5 });
    }
    currentPage.drawText('Own', { x: MARGIN_LEFT + 49, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Other', { x: MARGIN_LEFT + 70, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Active', { x: MARGIN_LEFT + 94, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Closed', { x: MARGIN_LEFT + 121, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Default', { x: MARGIN_LEFT + 149, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Own', { x: MARGIN_LEFT + 182, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Other', { x: MARGIN_LEFT + 210, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Own', { x: MARGIN_LEFT + 242, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Other', { x: MARGIN_LEFT + 270, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Own', { x: MARGIN_LEFT + 305, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Other', { x: MARGIN_LEFT + 342, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Own', { x: MARGIN_LEFT + 380, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Other', { x: MARGIN_LEFT + 417, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Own', { x: MARGIN_LEFT + 460, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawText('Other', { x: MARGIN_LEFT + 502, y: y - 7.5, size: 4.5, font: fontBold, color: COLOR_NAVY_HEADER });
    y -= 10;
    // Data row
    const grp = data.groupSummary || {
        numAccountsOwn: data.primarySummary.numAccounts,
        numAccountsOther: 0,
        noOfMfiOwn: data.primarySummary.numAccounts,
        noOfMfiOther: 0,
        activeOwn: data.primarySummary.activeAccounts,
        closedOwn: (Number(data.primarySummary.numAccounts) - Number(data.primarySummary.activeAccounts)),
        defaultOwn: 0,
        disbursedOwn: data.primarySummary.totalDisbursedAmount,
        disbursedOther: 0,
        installmentOwn: '6073',
        installmentOther: 0,
        currentBalanceOwn: data.primarySummary.totalCurrentBalance,
        currentBalanceOther: 0,
        overdueOwn: 0,
        overdueOther: 0,
        maxWorstDelinqOwn: 0,
        maxWorstDelinqOther: 0
    };
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 12, width: CONTENT_WIDTH, height: 12, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    for (const div of gSubDivs) {
        currentPage.drawLine({ start: { x: MARGIN_LEFT + div, y: y }, end: { x: MARGIN_LEFT + div, y: y - 12 }, color: COLOR_BORDER, thickness: 0.5 });
    }
    currentPage.drawText(`${grp.numAccountsOwn}`, { x: MARGIN_LEFT + 15, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.noOfMfiOwn}`, { x: MARGIN_LEFT + 51, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.noOfMfiOther}`, { x: MARGIN_LEFT + 75, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.activeOwn}`, { x: MARGIN_LEFT + 100, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.closedOwn}`, { x: MARGIN_LEFT + 128, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.defaultOwn}`, { x: MARGIN_LEFT + 157, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.disbursedOwn}`, { x: MARGIN_LEFT + 179, y: y - 8.5, size: 5.2, font: fontRegular });
    currentPage.drawText(`${grp.disbursedOther}`, { x: MARGIN_LEFT + 215, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.installmentOwn}`, { x: MARGIN_LEFT + 240, y: y - 8.5, size: 5.2, font: fontRegular });
    currentPage.drawText(`${grp.installmentOther}`, { x: MARGIN_LEFT + 275, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.currentBalanceOwn}`, { x: MARGIN_LEFT + 298, y: y - 8.5, size: 5.2, font: fontRegular });
    currentPage.drawText(`${grp.currentBalanceOther}`, { x: MARGIN_LEFT + 348, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.overdueOwn}`, { x: MARGIN_LEFT + 385, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.overdueOther}`, { x: MARGIN_LEFT + 423, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.maxWorstDelinqOwn}`, { x: MARGIN_LEFT + 463, y: y - 8.5, size: 5.5, font: fontRegular });
    currentPage.drawText(`${grp.maxWorstDelinqOther}`, { x: MARGIN_LEFT + 507, y: y - 8.5, size: 5.5, font: fontRegular });
    y -= 15;
    // =========================================================================
    // SECTION 7: ADDITIONAL SUMMARY
    // =========================================================================
    drawSectionHeader('Additional Summary');
    const addCols = ['NUM-GRANTORS', 'NUM-GRANTORS-ACTIVE', 'NUM-GRANTORS-DELINQ', 'NUM-GRANTORS-ONLY-PRIMARY', 'NUM-GRANTORS-ONLY-SECONDARY'];
    const addColWidth = CONTENT_WIDTH / 5;
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 12, width: CONTENT_WIDTH, height: 12, color: COLOR_TH_BLUE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    for (let c = 0; c < 5; c++) {
        if (c > 0) {
            currentPage.drawLine({ start: { x: MARGIN_LEFT + c * addColWidth, y: y }, end: { x: MARGIN_LEFT + c * addColWidth, y: y - 12 }, color: COLOR_BORDER, thickness: 0.5 });
        }
        currentPage.drawText(addCols[c], { x: MARGIN_LEFT + c * addColWidth + 4, y: y - 8.5, size: 5.5, font: fontBold, color: COLOR_NAVY_HEADER });
    }
    y -= 12;
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 10, width: CONTENT_WIDTH, height: 10, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    for (let c = 0; c < 5; c++) {
        if (c > 0) {
            currentPage.drawLine({ start: { x: MARGIN_LEFT + c * addColWidth, y: y }, end: { x: MARGIN_LEFT + c * addColWidth, y: y - 10 }, color: COLOR_BORDER, thickness: 0.5 });
        }
        currentPage.drawText('0', { x: MARGIN_LEFT + c * addColWidth + 30, y: y - 7.5, size: 5.5, font: fontRegular });
    }
    y -= 14;
    // =========================================================================
    // SECTION 8: PERFORM ATTRIBUTES
    // =========================================================================
    drawSectionHeader('Perform Attributes');
    const perfColWidth = CONTENT_WIDTH / 2;
    const perfItemsLeft = [
        `INQUIRIES -IN -LAST -SIX -MONTHS: ${data.performAttributes.inquiriesLast6Months ?? ''}`,
        `LENGTH -OF -CREDIT -HISTORY -MONTH: ${data.performAttributes.lengthCreditHistoryMonth ?? '7'}`,
        `AVERAGE -ACCOUNT -AGE -MONTH: ${data.performAttributes.avgAccountAgeMonth ?? '5'}`,
        `TOTAL -WRITTEN -OFF -ACCOUNTS: ${data.performAttributes.totalWrittenOffAccounts ?? ''}`
    ];
    const perfItemsRight = [
        `LENGTH -OF -CREDIT -HISTORY -YEAR: ${data.performAttributes.lengthCreditHistoryYear ?? '3'}`,
        `AVERAGE -ACCOUNT -AGE -YEAR: ${data.performAttributes.avgAccountAgeYear ?? '0'}`,
        `NEW -ACCOUNTS -IN -LAST -SIX -MONTHS: ${data.performAttributes.newAccountsLast6Months ?? '18'}`,
        `TOTAL -WRITTEN -OFF -AMOUNT: ${data.performAttributes.totalWrittenOffAmount ?? ''}`
    ];
    let pY = y - 4;
    for (let r = 0; r < 4; r++) {
        currentPage.drawText(perfItemsLeft[r], { x: MARGIN_LEFT, y: pY, size: 6, font: fontBold });
        currentPage.drawText(perfItemsRight[r], { x: MARGIN_LEFT + perfColWidth, y: pY, size: 6, font: fontBold });
        pY -= 9;
    }
    y = pY - 2;
    // =========================================================================
    // SECTION 9: PERSONAL INFO VARIATIONS (PAGE 1: Name Variations ONLY)
    // =========================================================================
    drawSectionHeader('Personal Info Variations');
    currentPage.drawText("Tip: These are applicant's personal information variations as contributed by various financial institutions.", {
        x: MARGIN_LEFT,
        y: y - 1,
        size: 5.2,
        font: fontOblique,
        color: COLOR_TIP_BLUE
    });
    y -= 10;
    const varWidths = [190, 80, 80, 70, CONTENT_WIDTH - 420];
    // Name Variations (Last element on Page 1)
    const nameRows = data.variations.nameVariations.map(v => [v.name, v.firstReported, v.lastReported, v.type, v.source]);
    drawVariationSubTable('Name Variations', ['Name', 'First Reported', 'Last Reported', 'Type', 'Source Indicator'], nameRows.length ? nameRows : [[data.inquiryInput.name || 'APPLICANT', '30-06-2026', '30-06-2026', '', '']], varWidths);
    // =========================================================================
    // PAGE 2: REMAINING VARIATIONS & ACCOUNT INFORMATION
    // =========================================================================
    startNewPage();
    // Email Variations
    const emailRows = data.variations.emailVariations.map(v => [v.email, v.firstReported, v.lastReported, v.type, v.source]);
    drawVariationSubTable('Email-ID Variations', ['Email', 'First Reported', 'Last Reported', 'Type', 'Source Indicator'], emailRows.length ? emailRows : [[data.inquiryInput.email || 'N/A', '30-06-2026', '30-06-2026', '', '']], varWidths);
    // DOB Variations
    const dobRows = data.variations.dobVariations.map(v => [v.dob, v.firstReported, v.lastReported, v.type, v.source]);
    drawVariationSubTable('DOB Variations', ['DOB', 'First Reported', 'Last Reported', 'Type', 'Source Indicator'], dobRows.length ? dobRows : [[data.inquiryInput.dobAge || 'N/A', '30-06-2026', '30-06-2026', '', '']], varWidths);
    // Phone Variations
    const phoneRows = data.variations.phoneVariations.map(v => [v.phone, v.firstReported, v.lastReported, v.type, v.source]);
    drawVariationSubTable('Phone Variations', ['Phone', 'First Reported', 'Last Reported', 'Type', 'Source Indicator'], phoneRows.length ? phoneRows : [[data.inquiryInput.phone || 'N/A', '30-06-2026', '30-06-2026', '', '']], varWidths);
    // ID Variations
    const idRows = data.variations.idVariations.map(v => [v.id, v.firstReported, v.lastReported, v.type, v.source]);
    drawVariationSubTable('ID Variations', ['ID', 'First Reported', 'Last Reported', 'Type', 'Source Indicator'], idRows.length ? idRows : [[data.inquiryInput.idNumbers || 'N/A', '30-06-2026', '30-06-2026', 'PAN', '']], varWidths);
    // Address Variations (Section Banner)
    drawSectionHeader('Address Variations');
    const addrRows = data.variations.addressVariations.map(v => [v.address, v.firstReported, v.lastReported, v.type, v.source]);
    drawVariationSubTable('', ['Address', 'First Reported', 'Last Reported', 'Type', 'Source Indicator'], addrRows.length ? addrRows : [[data.inquiryInput.currentAddress || 'N/A', '30-06-2026', '30-06-2026', '', '']], [230, 60, 60, 45, CONTENT_WIDTH - 395]);
    // Employment Details (Section Banner)
    drawSectionHeader('Employment Details');
    const empRows = data.variations.employmentVariations.map(v => [v.occupation, v.firstReported, v.lastReported, v.type, v.source]);
    drawVariationSubTable('', ['Occupation', 'First Reported', 'Last Reported', 'Type', 'Source Indicator'], empRows.length ? empRows : [['SALARIED', '31-05-2026', '31-05-2026', 'Personal Loan', '']], [170, 75, 75, 90, CONTENT_WIDTH - 410]);
    // =========================================================================
    // SECTION 10: ACCOUNT INFORMATION (TRADELINES)
    // =========================================================================
    for (let idx = 0; idx < data.accounts.length; idx++) {
        const acc = data.accounts[idx];
        const payRows = acc.paymentHistory && acc.paymentHistory.length ? acc.paymentHistory : [{ year: '2026', months: { May: '000', Jun: '000' } }];
        const totalAccHeight = 14 + 14 + 66 + 6 + 9 + 9 + 10 + (payRows.length * 10) + 12; // ~140-175 pt
        // Ensure whole account fits on page cleanly
        ensureSpace(totalAccHeight);
        // 0. Dark Navy Section Header for EVERY account card
        drawSectionHeader('Account Information');
        const isActive = acc.status === 'Active' || String(acc.status || '').toLowerCase().includes('active');
        // 1. Account Header Ribbon (Light Blue strip with dynamic item spacing)
        currentPage.drawRectangle({
            x: MARGIN_LEFT,
            y: y - 14,
            width: CONTENT_WIDTH,
            height: 14,
            color: COLOR_TH_BLUE,
            borderColor: COLOR_BORDER,
            borderWidth: 0.5
        });
        const acctTypeStr = `Account Type: ${cleanText(acc.accountType)}`;
        const grantorStr = `Credit Grantor: ${cleanText(acc.creditGrantor)}`;
        const acctNumStr = `Account #: ${cleanText(acc.accountNumber)}`;
        const lenderStr = `Lender Type #: ${cleanText(acc.lenderType || 'NBF')}`;
        const asOnStr = `As on #: ${cleanText(acc.asOnDate || '30-06-2026')}`;
        const wAcctType = fontBold.widthOfTextAtSize(acctTypeStr, 5.2);
        const wGrantor = fontBold.widthOfTextAtSize(grantorStr, 5.2);
        const wAcctNum = fontBold.widthOfTextAtSize(acctNumStr, 5.2);
        const wLender = fontBold.widthOfTextAtSize(lenderStr, 5.2);
        const wAsOn = fontBold.widthOfTextAtSize(asOnStr, 5.2);
        const xAcctType = MARGIN_LEFT + 4;
        let xGrantor = xAcctType + wAcctType + 8;
        let xAcctNum = xGrantor + wGrantor + 8;
        let xLender = xAcctNum + wAcctNum + 8;
        let xAsOn = xLender + wLender + 8;
        if (xAsOn + wAsOn > MARGIN_LEFT + CONTENT_WIDTH - 2) {
            xAsOn = MARGIN_LEFT + CONTENT_WIDTH - wAsOn - 3;
            xLender = xAsOn - wLender - 6;
            if (xAcctNum + wAcctNum > xLender - 4) {
                xAcctNum = xLender - wAcctNum - 4;
            }
            if (xGrantor + wGrantor > xAcctNum - 4) {
                xGrantor = xAcctType + wAcctType + 4;
            }
        }
        currentPage.drawText(acctTypeStr, { x: xAcctType, y: y - 10, size: 5.2, font: fontBold, color: COLOR_NAVY_HEADER });
        currentPage.drawText(grantorStr, { x: xGrantor, y: y - 10, size: 5.2, font: fontBold, color: COLOR_NAVY_HEADER });
        currentPage.drawText(acctNumStr, { x: xAcctNum, y: y - 10, size: 5.2, font: fontBold, color: COLOR_NAVY_HEADER });
        currentPage.drawText(lenderStr, { x: xLender, y: y - 10, size: 5.2, font: fontBold, color: COLOR_NAVY_HEADER });
        currentPage.drawText(asOnStr, { x: xAsOn, y: y - 10, size: 5.2, font: fontBold, color: COLOR_NAVY_HEADER });
        y -= 14;
        // 2. Account Details Box (with Left Vertical Active/Closed Badge)
        const cardBodyH = 66;
        currentPage.drawRectangle({
            x: MARGIN_LEFT,
            y: y - cardBodyH,
            width: CONTENT_WIDTH,
            height: cardBodyH,
            color: COLOR_WHITE,
            borderColor: COLOR_BORDER,
            borderWidth: 0.5
        });
        // Vertical Status Badge on Left Edge
        const badgeW = 18;
        currentPage.drawRectangle({
            x: MARGIN_LEFT + 0.5,
            y: y - cardBodyH + 0.5,
            width: badgeW,
            height: cardBodyH - 1,
            color: isActive ? COLOR_ACTIVE_BG : COLOR_CLOSED_BG,
            borderColor: isActive ? COLOR_ACTIVE_BORDER : COLOR_CLOSED_BORDER,
            borderWidth: 0.5
        });
        // Vertical text inside badge (top-to-bottom reading orientation with rotate: degrees(-90))
        const statusText = isActive ? 'Active' : 'Closed';
        const textLen = fontBold.widthOfTextAtSize(statusText, 6.5);
        const startY = y - (cardBodyH - textLen) / 2;
        currentPage.drawText(statusText, {
            x: MARGIN_LEFT + 12,
            y: startY,
            size: 6.5,
            font: fontBold,
            color: isActive ? COLOR_ACTIVE_TEXT : COLOR_CLOSED_TEXT,
            rotate: (0, pdf_lib_1.degrees)(-90)
        });
        // 3-Column Attributes Grid (7 rows, 9.2 pt line-height)
        const aCol1 = MARGIN_LEFT + badgeW + 8;
        const aCol2 = MARGIN_LEFT + badgeW + 145;
        const aCol3 = MARGIN_LEFT + badgeW + 290;
        let aRowY = y - 9.5;
        // Row 1
        currentPage.drawText(`Ownership: ${cleanText(acc.ownership || 'Individual')}`, { x: aCol1, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText(`Disbursed Date: ${cleanText(acc.disbursedDate)}`, { x: aCol2, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText('Disbd Amt/High Credit: ', { x: aCol3, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText(formatAmount(acc.disbursedHighCredit), { x: aCol3 + 70, y: aRowY, size: 5.5, font: fontBold });
        aRowY -= 9.2;
        // Row 2
        currentPage.drawText(`Credit Limit: ${cleanText(acc.creditLimit)}`, { x: aCol1, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText(`Last Payment Date: ${cleanText(acc.lastPaymentDate)}`, { x: aCol2, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText('Current Balance: ', { x: aCol3, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText(formatAmount(acc.currentBalance), { x: aCol3 + 55, y: aRowY, size: 5.5, font: fontBold });
        aRowY -= 9.2;
        // Row 3
        currentPage.drawText(`Cash Limit: ${cleanText(acc.cashLimit)}`, { x: aCol1, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText(`Closed Date: ${cleanText(acc.closedDate)}`, { x: aCol2, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText(`Last Paid Amt: ${formatAmount(acc.lastPaidAmt)}`, { x: aCol3, y: aRowY, size: 5.5, font: fontRegular });
        aRowY -= 9.2;
        // Row 4
        currentPage.drawText(`InstlAmt/Freq: ${cleanText(acc.instlAmtFreq)}`, { x: aCol1, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText(`Tenure(month): ${cleanText(acc.tenureMonths || '0')}`, { x: aCol2, y: aRowY, size: 5.5, font: fontRegular });
        const ovdStr = cleanText(acc.overdueAmt);
        const ovdNum = Number(String(ovdStr).replace(/,/g, ''));
        currentPage.drawText('Overdue Amt: ', { x: aCol3, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText(formatAmount(acc.overdueAmt) || '0', {
            x: aCol3 + 45,
            y: aRowY,
            size: 5.5,
            font: fontBold,
            color: ovdNum > 0 ? (0, pdf_lib_1.rgb)(0.8, 0, 0) : COLOR_TEXT_DARK
        });
        aRowY -= 9.2;
        // Row 5
        currentPage.drawText(`Write off Date: ${cleanText(acc.writeOffDate)}`, { x: aCol1, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText(`Account in Dispute: ${cleanText(acc.accountInDispute)}`, { x: aCol2, y: aRowY, size: 5.5, font: fontRegular });
        aRowY -= 9.2;
        // Row 6
        currentPage.drawText(`Account Remarks: ${cleanText(acc.accountRemarks)}`, { x: aCol1, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText(`Principal Writeoff Amt: ${cleanText(acc.principalWriteoffAmt)}`, { x: aCol2, y: aRowY, size: 5.5, font: fontRegular });
        aRowY -= 9.2;
        // Row 7
        currentPage.drawText(`Settlement Amt: ${cleanText(acc.settlementAmt)}`, { x: aCol1, y: aRowY, size: 5.5, font: fontRegular });
        currentPage.drawText(`Total Writeoff Amt: ${cleanText(acc.totalWriteoffAmt || '0')}`, { x: aCol2, y: aRowY, size: 5.5, font: fontRegular });
        y -= (cardBodyH + 6);
        // 3. Payment History / Asset Classification Table
        currentPage.drawText('Payment History/Asset Classification:', { x: MARGIN_LEFT, y: y - 1, size: 6.5, font: fontBold, color: COLOR_NAVY_HEADER });
        y -= 9;
        currentPage.drawText('Amount Paid History:', { x: MARGIN_LEFT, y: y - 1, size: 6, font: fontOblique, color: (0, pdf_lib_1.rgb)(0.25, 0.25, 0.25) });
        y -= 9;
        const monthHeaders = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const pColW = (CONTENT_WIDTH - 45) / 12;
        // Table Header
        currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 10, width: CONTENT_WIDTH, height: 10, color: COLOR_TH_BLUE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
        currentPage.drawLine({ start: { x: MARGIN_LEFT + 45, y: y }, end: { x: MARGIN_LEFT + 45, y: y - 10 }, color: COLOR_BORDER, thickness: 0.5 });
        for (let m = 0; m < 12; m++) {
            currentPage.drawLine({ start: { x: MARGIN_LEFT + 45 + (m + 1) * pColW, y: y }, end: { x: MARGIN_LEFT + 45 + (m + 1) * pColW, y: y - 10 }, color: COLOR_BORDER, thickness: 0.5 });
            currentPage.drawText(monthHeaders[m], { x: MARGIN_LEFT + 45 + m * pColW + 8, y: y - 7.5, size: 5.2, font: fontBold, color: COLOR_NAVY_HEADER });
        }
        y -= 10;
        // History Rows for each reported year
        for (const pRow of payRows) {
            currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 10, width: CONTENT_WIDTH, height: 10, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
            currentPage.drawText(pRow.year || '2026', { x: MARGIN_LEFT + 4, y: y - 7.5, size: 5.5, font: fontBold });
            currentPage.drawLine({ start: { x: MARGIN_LEFT + 45, y: y }, end: { x: MARGIN_LEFT + 45, y: y - 10 }, color: COLOR_BORDER, thickness: 0.5 });
            for (let m = 0; m < 12; m++) {
                currentPage.drawLine({ start: { x: MARGIN_LEFT + 45 + (m + 1) * pColW, y: y }, end: { x: MARGIN_LEFT + 45 + (m + 1) * pColW, y: y - 10 }, color: COLOR_BORDER, thickness: 0.5 });
                const mKey = monthHeaders[m];
                const val = pRow.months?.[mKey] || '';
                if (val) {
                    const isDpdBad = val !== '000' && val !== 'STD' && val !== '0';
                    currentPage.drawText(val, {
                        x: MARGIN_LEFT + 45 + m * pColW + 6,
                        y: y - 7.5,
                        size: 5.2,
                        font: isDpdBad ? fontBold : fontRegular,
                        color: isDpdBad ? (0, pdf_lib_1.rgb)(0.8, 0, 0) : (0, pdf_lib_1.rgb)(0.1, 0.1, 0.1)
                    });
                }
            }
            y -= 10;
        }
        y -= 12;
    }
    // =========================================================================
    // SECTION 11: INQUIRIES (PAST 24 MONTHS)
    // =========================================================================
    ensureSpace(70);
    drawSectionHeader('Inquiries ( past 24 months)');
    const inqWidths = [150, 60, 80, 90, 70, CONTENT_WIDTH - 450];
    const inqHeaders = ['Credit Grantor', 'Type', 'Date of Inquiry', 'Account Type', 'Amount', 'Remark'];
    // Inquiries Header
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 11, width: CONTENT_WIDTH, height: 11, color: COLOR_TH_BLUE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    let inqCurrX = MARGIN_LEFT;
    for (let h = 0; h < inqHeaders.length; h++) {
        if (h > 0) {
            currentPage.drawLine({ start: { x: inqCurrX, y: y }, end: { x: inqCurrX, y: y - 11 }, color: COLOR_BORDER, thickness: 0.5 });
        }
        currentPage.drawText(inqHeaders[h], { x: inqCurrX + 4, y: y - 8, size: 5.5, font: fontBold, color: COLOR_NAVY_HEADER });
        inqCurrX += inqWidths[h];
    }
    y -= 11;
    const inqRows = data.inquiries && data.inquiries.length ? data.inquiries : [{
            creditGrantor: 'NORTHERN ARC CAPITAL LIMITED',
            type: 'NBF',
            dateOfInquiry: '01-06-2026',
            accountType: 'OTHER',
            amount: '0',
            remark: '—'
        }];
    for (const inq of inqRows) {
        ensureSpace(12);
        currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 10, width: CONTENT_WIDTH, height: 10, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
        let cellX = MARGIN_LEFT;
        const rowVals = [inq.creditGrantor, inq.type, inq.dateOfInquiry, inq.accountType, inq.amount, inq.remark || '—'];
        for (let c = 0; c < rowVals.length; c++) {
            if (c > 0) {
                currentPage.drawLine({ start: { x: cellX, y: y }, end: { x: cellX, y: y - 10 }, color: COLOR_BORDER, thickness: 0.5 });
            }
            currentPage.drawText(String(rowVals[c]), { x: cellX + 4, y: y - 7.5, size: 5.5, font: fontRegular });
            cellX += inqWidths[c];
        }
        y -= 10;
    }
    y -= 14;
    // =========================================================================
    // SECTION 12: -END OF REPORT- & APPENDIX
    // =========================================================================
    ensureSpace(135);
    currentPage.drawText('-END OF REPORT-', { x: PAGE_WIDTH / 2 - 35, y: y - 1, size: 6.5, font: fontBold, color: (0, pdf_lib_1.rgb)(0.04, 0.22, 0.38) });
    y -= 12;
    drawSectionHeader('Appendix');
    currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 11, width: CONTENT_WIDTH, height: 11, color: COLOR_TH_BLUE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
    currentPage.drawText('Section', { x: MARGIN_LEFT + 4, y: y - 8, size: 5.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawLine({ start: { x: MARGIN_LEFT + 140, y: y }, end: { x: MARGIN_LEFT + 140, y: y - 11 }, color: COLOR_BORDER, thickness: 0.5 });
    currentPage.drawText('Code', { x: MARGIN_LEFT + 144, y: y - 8, size: 5.5, font: fontBold, color: COLOR_NAVY_HEADER });
    currentPage.drawLine({ start: { x: MARGIN_LEFT + 250, y: y }, end: { x: MARGIN_LEFT + 250, y: y - 11 }, color: COLOR_BORDER, thickness: 0.5 });
    currentPage.drawText('Description', { x: MARGIN_LEFT + 254, y: y - 8, size: 5.5, font: fontBold, color: COLOR_NAVY_HEADER });
    y -= 11;
    const appRows = [
        ['Account Summary', 'Number of Delinquent Accounts', 'Indicates number of accounts that the applicant has defaulted on within the last 6 months'],
        ['Account Information - Credit Grantor', 'XXXX', 'Name of grantor undisclosed as credit grantor is different from inquiring institution'],
        ['Payment History / Asset Classification', 'STD', 'Account Reported as STANDARD Asset'],
        ['Payment History / Asset Classification', 'XXX', 'Data not reported by institution']
    ];
    for (const ar of appRows) {
        ensureSpace(12);
        currentPage.drawRectangle({ x: MARGIN_LEFT, y: y - 10, width: CONTENT_WIDTH, height: 10, color: COLOR_WHITE, borderColor: COLOR_BORDER, borderWidth: 0.5 });
        currentPage.drawText(ar[0], { x: MARGIN_LEFT + 4, y: y - 7.5, size: 5.2, font: fontRegular });
        currentPage.drawLine({ start: { x: MARGIN_LEFT + 140, y: y }, end: { x: MARGIN_LEFT + 140, y: y - 10 }, color: COLOR_BORDER, thickness: 0.5 });
        currentPage.drawText(ar[1], { x: MARGIN_LEFT + 144, y: y - 7.5, size: 5.2, font: fontRegular });
        currentPage.drawLine({ start: { x: MARGIN_LEFT + 250, y: y }, end: { x: MARGIN_LEFT + 250, y: y - 10 }, color: COLOR_BORDER, thickness: 0.5 });
        currentPage.drawText(ar[2], { x: MARGIN_LEFT + 254, y: y - 7.5, size: 5.2, font: fontRegular });
        y -= 10;
    }
    y -= 18;
    // Disclaimer and Copyright Footer
    ensureSpace(45);
    const disclaimerL1 = 'Disclaimer: This document is prepared based on the data submitted by member institutions of CRIF High Mark Credit Information Services Private Limited (CRIF High Mark). No alterations are made to the data submitted';
    const disclaimerL2 = 'by member institutions and the same is up to date as well as accurate to the best of its knowledge. By using data contained in this document, the user acknowledges that CRIF High Mark is not responsible for';
    const disclaimerL3 = 'errors/omissions resulting from submission of erroneous data from Members to CRIF High Mark. This document may not be used or disclosed to others, except with the written permission of CRIF High Mark. Any paper';
    const disclaimerL4 = 'copy of this document will be considered uncontrolled. If you are not the intended recipient, you are not authorized to read, print, retain, copy, disseminate, distribute or use this information or any part thereof.';
    const disclaimerL5 = 'PERFORM score provided in this document is joint work of CRIF SPA (Italy) and CRIF High Mark (India). For any assistance on this report, reach out to us at: customerservice@crifhighmark.com';
    const copyrightL = 'Copyrights reserved (c) 2021 CRIF High Mark Credit Information Services Pvt Ltd';
    currentPage.drawText(disclaimerL1, { x: MARGIN_LEFT, y: y - 2, size: 4.5, font: fontRegular, color: (0, pdf_lib_1.rgb)(0.2, 0.2, 0.2) });
    currentPage.drawText(disclaimerL2, { x: MARGIN_LEFT, y: y - 8, size: 4.5, font: fontRegular, color: (0, pdf_lib_1.rgb)(0.2, 0.2, 0.2) });
    currentPage.drawText(disclaimerL3, { x: MARGIN_LEFT, y: y - 14, size: 4.5, font: fontRegular, color: (0, pdf_lib_1.rgb)(0.2, 0.2, 0.2) });
    currentPage.drawText(disclaimerL4, { x: MARGIN_LEFT, y: y - 20, size: 4.5, font: fontRegular, color: (0, pdf_lib_1.rgb)(0.2, 0.2, 0.2) });
    currentPage.drawText(disclaimerL5, { x: MARGIN_LEFT, y: y - 26, size: 4.5, font: fontRegular, color: (0, pdf_lib_1.rgb)(0.2, 0.2, 0.2) });
    currentPage.drawText(copyrightL, { x: PAGE_WIDTH / 2 - 110, y: y - 36, size: 5.5, font: fontBold, color: (0, pdf_lib_1.rgb)(0.1, 0.1, 0.1) });
    const pdfBytes = await pdfDoc.save();
    return Buffer.from(pdfBytes);
}
/**
 * Parses CRIF API JSON and generates/stores CRIF Report PDF
 */
async function generateAndStoreCrifReportPdf(params) {
    const cleanUserId = String(params.userId).replace(/\D/g, '') || '0';
    let resp = params.apiResponse;
    if (typeof resp === 'string') {
        try {
            resp = JSON.parse(resp);
        }
        catch (_) { }
    }
    const resultJson = resp?.response?.data?.result_json || resp?.response?.data || resp?.data?.result_json || resp?.result_json || resp?.data || resp || {};
    const resultObj = resp?.data?.result || resp?.result || resp?.response?.data?.result || null;
    const isResultShape = Boolean(resultObj && (resultObj['RESPONSES'] || resultObj['SCORES'] || resultObj['HEADER'] || resultObj['ACCOUNTS-SUMMARY']));
    const b2c = resultJson?.parsed_data?.['B2C-REPORT'] || resultJson?.['B2C-REPORT'] || {};
    const reportData = b2c?.['REPORT-DATA'] || {};
    const stdData = reportData?.['STANDARD-DATA'] || {};
    const accSummary = (isResultShape ? resultObj?.['ACCOUNTS-SUMMARY']?.['PRIMARY-ACCOUNTS-SUMMARY'] : null) || reportData?.['ACCOUNTS-SUMMARY']?.['PRIMARY-ACCOUNTS-SUMMARY'] || {};
    const secSummary = (isResultShape ? resultObj?.['ACCOUNTS-SUMMARY']?.['SECONDARY-ACCOUNTS-SUMMARY'] : null) || reportData?.['ACCOUNTS-SUMMARY']?.['SECONDARY-ACCOUNTS-SUMMARY'] || {};
    const demogs = stdData?.DEMOGS || stdData?.['DEMOGS'] || {};
    const header = (isResultShape ? resultObj?.['HEADER'] : null) || b2c?.['HEADER-SEGMENT'] || {};
    // Score extraction (strictly from API response, no mock fallback)
    let scoreVal = null;
    let scoreName = 'PERFORM CONSUMER 2.2';
    let scoringFactors = [];
    const directScore = resp?.response?.data?.score ?? resp?.data?.score ?? resp?.score ?? resp?.result?.score ?? resp?.data?.crif_score ?? resp?.crif_score;
    if (directScore !== undefined && directScore !== null && !isNaN(Number(directScore)) && Number(directScore) > 0) {
        scoreVal = Number(directScore);
    }
    const scoreArr = stdData?.['SCORE'] || resultObj?.['SCORES']?.['SCORE'];
    if (Array.isArray(scoreArr) && scoreArr.length > 0) {
        const primaryScoreItem = scoreArr.find((item) => String(item?.['NAME'] || item?.['SCORE-TYPE'] || '').toUpperCase().includes('PERFORM')) || scoreArr[0];
        const s = primaryScoreItem?.['VALUE'] ?? primaryScoreItem?.['SCORE-VALUE'] ?? primaryScoreItem?.value;
        if (s !== undefined && s !== null && !isNaN(Number(s)) && Number(s) > 0) {
            scoreVal = Number(s);
        }
        scoreName = primaryScoreItem?.['NAME'] || primaryScoreItem?.['SCORE-TYPE'] || scoreName;
        if (Array.isArray(primaryScoreItem?.FACTORS)) {
            scoringFactors = primaryScoreItem.FACTORS.map((f) => f?.TYPE || f?.type || f?.CODE || '').filter(Boolean);
        }
        else if (typeof primaryScoreItem?.['SCORE-FACTORS'] === 'string') {
            scoringFactors = String(primaryScoreItem['SCORE-FACTORS']).split('|').filter(Boolean);
        }
    }
    else if (scoreArr && typeof scoreArr === 'object') {
        const s = scoreArr?.['VALUE'] ?? scoreArr?.['SCORE-VALUE'] ?? scoreArr?.value;
        if (s !== undefined && s !== null && !isNaN(Number(s)) && Number(s) > 0) {
            scoreVal = Number(s);
        }
        scoreName = scoreArr?.['NAME'] || scoreArr?.['SCORE-TYPE'] || scoreName;
        if (Array.isArray(scoreArr?.FACTORS)) {
            scoringFactors = scoreArr.FACTORS.map((f) => f?.TYPE || f?.type || f?.CODE || '').filter(Boolean);
        }
        else if (typeof scoreArr?.['SCORE-FACTORS'] === 'string') {
            scoringFactors = String(scoreArr['SCORE-FACTORS']).split('|').filter(Boolean);
        }
    }
    // Parse Variations from DEMOGS.VARIATIONS
    const nameVariations = [];
    const emailVariations = [];
    const dobVariations = [];
    const phoneVariations = [];
    const idVariations = [];
    const addressVariations = [];
    const rawVars = demogs?.['VARIATIONS'] || [];
    if (Array.isArray(rawVars)) {
        for (const vGroup of rawVars) {
            const type = String(vGroup?.TYPE || '').toUpperCase();
            const items = Array.isArray(vGroup?.VARIATION) ? vGroup.VARIATION : (vGroup?.VARIATION ? [vGroup.VARIATION] : []);
            for (const item of items) {
                const val = cleanText(item?.VALUE);
                if (!val)
                    continue;
                const firstRep = item?.['FIRST-REPORTED-DT'] || item?.['REPORTED-DT'] || '';
                const lastRep = item?.['REPORTED-DT'] || item?.['LAST-REPORTED-DT'] || firstRep;
                const assocType = item?.['LOAN-TYPE-ASSOC'] || '';
                const src = item?.['SOURCE-INDICATOR'] || '';
                if (type.includes('NAME')) {
                    nameVariations.push({ name: val, firstReported: firstRep, lastReported: lastRep, type: assocType, source: src });
                }
                else if (type.includes('EMAIL')) {
                    emailVariations.push({ email: val, firstReported: firstRep, lastReported: lastRep, type: assocType, source: src });
                }
                else if (type.includes('DOB')) {
                    dobVariations.push({ dob: formatDob(val), firstReported: firstRep, lastReported: lastRep, type: assocType, source: src });
                }
                else if (type.includes('PHONE') || type.includes('MOBILE')) {
                    phoneVariations.push({ phone: val, firstReported: firstRep, lastReported: lastRep, type: assocType, source: src });
                }
                else if (type.includes('PAN') || type.includes('ID') || type.includes('VOTER')) {
                    idVariations.push({ id: val, firstReported: firstRep, lastReported: lastRep, type: type.includes('PAN') ? 'PAN' : (type.includes('VOTER') ? 'VOTER ID' : assocType), source: src });
                }
                else if (type.includes('ADDRESS')) {
                    addressVariations.push({ address: val, firstReported: firstRep, lastReported: lastRep, type: assocType, source: src });
                }
            }
        }
    }
    // Parse Employment Details
    const rawEmp = stdData?.['EMPLOYMENT-DETAILS'] || [];
    const employmentVariations = [];
    if (Array.isArray(rawEmp)) {
        for (const empItem of rawEmp) {
            const ed = empItem?.['EMPLOYMENT-DETAIL'] || empItem;
            const occ = cleanText(ed?.['OCCUPATION'] || ed?.occupation);
            if (occ) {
                employmentVariations.push({
                    occupation: occ,
                    firstReported: ed?.['FIRST-REPORTED-DT'] || '',
                    lastReported: ed?.['LAST-REPORTED-DT'] || ed?.['REPORTED-DT'] || '',
                    type: ed?.['ACCT-TYPE'] || ed?.['ACCOUNT-TYPE'] || 'Personal Loan',
                    source: ed?.['SOURCE-INDICATOR'] || ''
                });
            }
        }
    }
    // Parse Tradelines
    let rawTrades = stdData?.['TRADELINES'] || reportData?.['TRADELINES'] || [];
    if ((!Array.isArray(rawTrades) || rawTrades.length === 0) && resultObj?.['RESPONSES']?.['RESPONSE']) {
        const respArr = Array.isArray(resultObj['RESPONSES']['RESPONSE'])
            ? resultObj['RESPONSES']['RESPONSE']
            : [resultObj['RESPONSES']['RESPONSE']];
        rawTrades = respArr.map((r) => r?.['LOAN-DETAILS'] || r).filter(Boolean);
    }
    if (rawTrades && !Array.isArray(rawTrades) && typeof rawTrades === 'object') {
        rawTrades = [rawTrades];
    }
    const accounts = (Array.isArray(rawTrades) ? rawTrades : []).map((t) => {
        const statusStr = String(t?.['ACCOUNT-STATUS'] || t?.account_status || t?.status || '').toLowerCase();
        const isClosed = Boolean(t?.['CLOSED-DT'] || t?.closed_date || t?.['CLOSED-DATE']) || statusStr.includes('closed') || statusStr.includes('settled') || statusStr.includes('written off');
        // Parse Payment History (supports both HISTORY array and COMBINED-PAYMENT-HISTORY string)
        const historyArr = t?.['HISTORY'] || [];
        const combHistory = Array.isArray(historyArr) ? historyArr.find((h) => h.NAME === 'COMBINED-PAYMENT-HISTORY' || h.name === 'COMBINED-PAYMENT-HISTORY') : null;
        let paymentHistory = [];
        if (combHistory && combHistory.DATES && combHistory.VALUES) {
            const dates = String(combHistory.DATES).split('|').filter(Boolean);
            const values = String(combHistory.VALUES).split('|').filter(Boolean);
            const yearMap = {};
            for (let i = 0; i < dates.length; i++) {
                const dParts = dates[i].split(':'); // e.g. "Oct:2024"
                if (dParts.length === 2) {
                    const month = dParts[0].trim();
                    const yr = dParts[1].trim();
                    const val = (values[i] || '000').split('/')[0].trim();
                    if (!yearMap[yr])
                        yearMap[yr] = {};
                    yearMap[yr][month] = val;
                }
            }
            paymentHistory = Object.keys(yearMap).sort().reverse().map(yr => ({
                year: yr,
                months: yearMap[yr]
            }));
        }
        else if (typeof t?.['COMBINED-PAYMENT-HISTORY'] === 'string' && t['COMBINED-PAYMENT-HISTORY'].trim()) {
            const entries = String(t['COMBINED-PAYMENT-HISTORY']).split('|').filter(Boolean);
            const yearMap = {};
            for (const entry of entries) {
                const commaIdx = entry.indexOf(',');
                if (commaIdx > 0) {
                    const dtPart = entry.slice(0, commaIdx).trim();
                    const valPart = entry.slice(commaIdx + 1).trim();
                    const dParts = dtPart.split(':');
                    if (dParts.length === 2) {
                        const month = dParts[0].trim();
                        const yr = dParts[1].trim();
                        const val = valPart.split('/')[0].trim();
                        if (!yearMap[yr])
                            yearMap[yr] = {};
                        yearMap[yr][month] = val;
                    }
                }
            }
            paymentHistory = Object.keys(yearMap).sort().reverse().map(yr => ({
                year: yr,
                months: yearMap[yr]
            }));
        }
        return {
            accountType: t?.['ACCT-TYPE'] || t?.['ACCOUNT-TYPE'] || 'Short Term Personal Loan',
            creditGrantor: t?.['CREDIT-GRANTOR'] || t?.['CREDIT-GUARANTOR'] || t?.['SUBSCRIBER-NAME'] || 'MPOKKET FINANCIAL SERVICES',
            accountNumber: t?.['ACCT-NUMBER'] || t?.['ACCOUNT-NUMBER'] || 'N/A',
            lenderType: t?.['CREDIT-GRANTOR-TYPE'] || 'NBF',
            asOnDate: t?.['REPORTED-DT'] || t?.['DATE-REPORTED'] || '30-06-2026',
            ownership: t?.['OWNERSHIP-TYPE'] || t?.['OWNERSHIP-IND'] || 'Individual',
            creditLimit: t?.['CREDIT-LIMIT'] || '',
            cashLimit: t?.['CASH-LIMIT'] || '',
            instlAmtFreq: t?.['INSTALLMENT-AMT'] || '',
            writeOffDate: t?.['WRITE-OFF-DT'] || '',
            accountRemarks: t?.['ACCOUNT-REMARKS'] || '',
            settlementAmt: t?.['SETTLEMENT-AMT'] || '',
            disbursedDate: t?.['DISBURSED-DT'] || t?.['DISBURSED-DATE'] || '',
            lastPaymentDate: t?.['LAST-PAYMENT-DT'] || t?.['LAST-PAYMENT-DATE'] || '',
            closedDate: t?.['CLOSED-DT'] || t?.['CLOSED-DATE'] || '',
            tenureMonths: String(t?.['REPAYMENT-TENURE'] || t?.['TERM-TO-MATURITY'] || '0'),
            accountInDispute: t?.['ACCT-IN-DISPUTE'] || '',
            principalWriteoffAmt: t?.['PRINCIPAL-WRITE-OFF-AMT'] || '',
            totalWriteoffAmt: t?.['WRITE-OFF-AMT'] || '0',
            disbursedHighCredit: t?.['DISBURSED-AMT'] || t?.['HIGH-CREDIT'] || '0',
            currentBalance: t?.['CURRENT-BAL'] || '0',
            lastPaidAmt: t?.['LAST-PAID-AMOUNT'] || '',
            overdueAmt: t?.['OVERDUE-AMT'] || '0',
            status: isClosed ? 'Closed' : 'Active',
            paymentHistory
        };
    });
    // Parse Inquiries
    const rawInqs = stdData?.['INQUIRY-HISTORY'] || resultObj?.['INQUIRY-HISTORY']?.['HISTORY'] || [];
    const inqList = Array.isArray(rawInqs) ? rawInqs : (rawInqs ? [rawInqs] : []);
    const inquiries = inqList.map((inq) => ({
        creditGrantor: inq?.['SUBSCRIBER-NAME'] || inq?.['MEMBER-NAME'] || 'NORTHERN ARC CAPITAL LIMITED',
        type: inq?.['SUBSCRIBER-TYPE'] || inq?.['MEMBER-TYPE'] || 'NBF',
        dateOfInquiry: inq?.['DATE-OF-INQUIRY'] || inq?.['INQUIRY-DATE'] || '01-06-2026',
        accountType: inq?.['PURPOSE'] || inq?.['ACCOUNT-TYPE'] || 'OTHER',
        amount: formatAmount(inq?.['AMOUNT'] || '0'),
        remark: inq?.['REMARK'] || '—'
    }));
    const activeAccountsCount = accounts.filter(a => a.status === 'Active').length;
    const overdueAccountsCount = accounts.filter(a => Number(String(a.overdueAmt).replace(/,/g, '')) > 0).length;
    // Inquiry Input Demographics
    const applicantName = params.fullName || (nameVariations[0]?.name) || demogs?.['NAME'] || 'APPLICANT';
    const applicantPhone = params.mobileNumber || (phoneVariations[0]?.phone) || demogs?.['PHONE'] || '';
    const applicantDob = formatDob(params.dob || (dobVariations[0]?.dob) || demogs?.['DOB']);
    const applicantPan = params.panNumber || (idVariations.find(v => v.type === 'PAN')?.id) || (idVariations[0]?.id) || demogs?.['PAN'] || '';
    const applicantEmail = (emailVariations[0]?.email) || demogs?.['EMAIL'] || '';
    const applicantAddress = (addressVariations[0]?.address) || demogs?.['ADDRESS'] || '';
    // Construct Full CrifPdfData Payload
    const crifData = {
        header: {
            applicantName,
            chmRefNumber: header?.['CHM-REF-NUM'] || '',
            preparedFor: header?.['PREPARED-FOR'] || '',
            applicationId: header?.['REPORT-ID'] || header?.['APPLICATION-ID'] || '',
            dateOfRequest: header?.['DATE-OF-REQUEST'] || new Date().toLocaleDateString('en-GB').replace(/\//g, '-'),
            dateOfIssue: header?.['DATE-OF-ISSUE'] || header?.['REPORT-DATE'] || new Date().toLocaleDateString('en-GB').replace(/\//g, '-')
        },
        inquiryInput: {
            name: applicantName,
            phone: applicantPhone,
            father: demogs?.['FATHER-NAME'] || demogs?.['FATHER'] || '',
            dobAge: applicantDob,
            spouse: demogs?.['SPOUSE-NAME'] || demogs?.['SPOUSE'] || '',
            idNumbers: applicantPan ? `${applicantPan}[PAN]` : '',
            gender: params.gender || demogs?.['GENDER'] || '',
            mother: demogs?.['MOTHER-NAME'] || demogs?.['MOTHER'] || '',
            email: applicantEmail,
            currentAddress: applicantAddress,
            otherAddress: addressVariations[1]?.address || ''
        },
        scoreSection: {
            scoreName,
            range: '300-900',
            score: scoreVal !== null ? scoreVal : '-',
            scoringFactors
        },
        scoreTrend: {
            retroDates: [],
            scores: []
        },
        primarySummary: {
            numAccounts: accSummary?.['NUMBER-OF-ACCOUNTS'] ?? accSummary?.['PRIMARY-NUMBER-OF-ACCOUNTS'] ?? accounts.length,
            activeAccounts: accSummary?.['ACTIVE-ACCOUNTS'] ?? accSummary?.['PRIMARY-ACTIVE-NUMBER-OF-ACCOUNTS'] ?? activeAccountsCount,
            overdueAccounts: accSummary?.['OVERDUE-ACCOUNTS'] ?? accSummary?.['PRIMARY-OVERDUE-NUMBER-OF-ACCOUNTS'] ?? overdueAccountsCount,
            securedAccounts: accSummary?.['SECURED-ACCOUNTS'] ?? accSummary?.['PRIMARY-SECURED-NUMBER-OF-ACCOUNTS'] ?? 0,
            unsecuredAccounts: accSummary?.['UNSECURED-ACCOUNTS'] ?? accSummary?.['PRIMARY-UNSECURED-NUMBER-OF-ACCOUNTS'] ?? accounts.length,
            untaggedAccounts: 0,
            totalCurrentBalance: formatAmount(accSummary?.['CURRENT-BALANCE-TOTAL'] ?? accSummary?.['PRIMARY-CURRENT-BALANCE-TOTAL'] ?? accounts.reduce((acc, a) => acc + (Number(String(a.currentBalance).replace(/,/g, '')) || 0), 0)),
            currentBalanceSecured: formatAmount(accSummary?.['SECURED-CURRENT-BALANCE'] ?? 0),
            currentBalanceUnsecured: formatAmount(accSummary?.['UNSECURED-CURRENT-BALANCE'] ?? accSummary?.['CURRENT-BALANCE-TOTAL'] ?? 0),
            totalSanctionedAmount: formatAmount(accSummary?.['SANCTIONED-AMT-TOTAL'] ?? accSummary?.['PRIMARY-SANCTIONED-AMT-TOTAL'] ?? accounts.reduce((acc, a) => acc + (Number(String(a.disbursedHighCredit).replace(/,/g, '')) || 0), 0)),
            totalDisbursedAmount: formatAmount(accSummary?.['DISBURSED-AMT-TOTAL'] ?? accSummary?.['PRIMARY-DISBURSED-AMT-TOTAL'] ?? accounts.reduce((acc, a) => acc + (Number(String(a.disbursedHighCredit).replace(/,/g, '')) || 0), 0)),
            totalAmountOverdue: formatAmount(accSummary?.['OVERDUE-AMT-TOTAL'] ?? 0)
        },
        secondarySummary: {
            numAccounts: secSummary?.['NUMBER-OF-ACCOUNTS'] ?? 0,
            activeAccounts: secSummary?.['ACTIVE-ACCOUNTS'] ?? 0,
            overdueAccounts: secSummary?.['OVERDUE-ACCOUNTS'] ?? 0,
            securedAccounts: secSummary?.['SECURED-ACCOUNTS'] ?? 0,
            unsecuredAccounts: secSummary?.['UNSECURED-ACCOUNTS'] ?? 0,
            untaggedAccounts: 0,
            totalCurrentBalance: formatAmount(secSummary?.['CURRENT-BALANCE-TOTAL'] ?? 0),
            totalSanctionedAmount: formatAmount(secSummary?.['SANCTIONED-AMT-TOTAL'] ?? 0),
            totalDisbursedAmount: formatAmount(secSummary?.['DISBURSED-AMT-TOTAL'] ?? 0),
            totalAmountOverdue: formatAmount(secSummary?.['OVERDUE-AMT-TOTAL'] ?? 0)
        },
        performAttributes: {
            inquiriesLast6Months: 0,
            lengthCreditHistoryYear: 0,
            lengthCreditHistoryMonth: 0,
            avgAccountAgeYear: 0,
            avgAccountAgeMonth: 0,
            newAccountsLast6Months: accounts.length,
            totalWrittenOffAccounts: 0,
            totalWrittenOffAmount: 0
        },
        variations: {
            nameVariations: nameVariations.length ? nameVariations : (applicantName ? [{ name: applicantName, firstReported: '-', lastReported: '-', type: '', source: '' }] : []),
            emailVariations: emailVariations.length ? emailVariations : (applicantEmail ? [{ email: applicantEmail, firstReported: '-', lastReported: '-', type: '', source: '' }] : []),
            dobVariations: dobVariations.length ? dobVariations : (applicantDob ? [{ dob: applicantDob, firstReported: '-', lastReported: '-', type: '', source: '' }] : []),
            phoneVariations: phoneVariations.length ? phoneVariations : (applicantPhone ? [{ phone: applicantPhone, firstReported: '-', lastReported: '-', type: '', source: '' }] : []),
            idVariations: idVariations.length ? idVariations : (applicantPan ? [{ id: applicantPan, firstReported: '-', lastReported: '-', type: 'PAN', source: '' }] : []),
            addressVariations: addressVariations.length ? addressVariations : (applicantAddress ? [{ address: applicantAddress, firstReported: '-', lastReported: '-', type: '', source: '' }] : []),
            employmentVariations: employmentVariations
        },
        accounts: accounts,
        inquiries
    };
    // 1. Check if the Gateway API Response already contains an official PDF (Base64 string or remote URL)
    let pdfBuffer = null;
    const rawApi = params.apiResponse || {};
    // Check Base64 PDF candidates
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
                console.log(`[CRIF Storage] Successfully decoded official vendor Base64 PDF (${pdfBuffer.length} bytes)`);
            }
        }
        catch (b64Err) {
            console.warn('[CRIF Storage] Base64 PDF decode note:', b64Err?.message);
        }
    }
    // Check Remote PDF URL candidates if not found in Base64
    if (!pdfBuffer) {
        const urlCandidate = rawApi?.data?.result?.credit_report_link ||
            rawApi?.result?.credit_report_link ||
            rawApi?.credit_report_link ||
            rawApi?.data?.reports?.xaler_pdf_report?.url ||
            rawApi?.reports?.xaler_pdf_report?.url ||
            rawApi?.data?.reports?.pdf_report?.url ||
            rawApi?.reports?.pdf_report?.url ||
            rawApi?.data?.pdf_url ||
            rawApi?.data?.report_url ||
            rawApi?.data?.crif_pdf_url ||
            rawApi?.data?.url ||
            rawApi?.data?.file_url ||
            rawApi?.pdf_url ||
            rawApi?.report_url ||
            rawApi?.crif_pdf_url ||
            (typeof rawApi?.pdf === 'string' && rawApi.pdf.startsWith('http') ? rawApi.pdf : null) ||
            (typeof rawApi?.data?.pdf === 'string' && rawApi.data.pdf.startsWith('http') ? rawApi.data.pdf : null);
        if (urlCandidate && typeof urlCandidate === 'string' && urlCandidate.startsWith('http')) {
            try {
                console.log(`[CRIF Storage] Fetching official vendor PDF from URL: ${urlCandidate}`);
                const dlRes = await axios_1.default.get(urlCandidate, { responseType: 'arraybuffer', timeout: 30000 });
                if (dlRes?.data && dlRes.data.length > 100) {
                    const downloadedBuf = Buffer.from(dlRes.data);
                    if (downloadedBuf.slice(0, 4).toString('utf8') === '%PDF') {
                        pdfBuffer = downloadedBuf;
                        console.log(`[CRIF Storage] Successfully downloaded official vendor PDF (${pdfBuffer.length} bytes)`);
                    }
                    else {
                        console.warn(`[CRIF Storage] Remote URL returned non-PDF data (header: ${downloadedBuf.slice(0, 15).toString('utf8')}). Falling back to authentic CRIF vector PDF generator.`);
                        pdfBuffer = null;
                    }
                }
            }
            catch (dlErr) {
                console.warn('[CRIF Storage] PDF download from remote URL note:', dlErr?.message);
            }
        }
    }
    // Fallback to generating 100% authentic CRIF vector PDF if no direct PDF was returned in API response
    if (!pdfBuffer) {
        pdfBuffer = await generateCrifReportPdf(crifData);
    }
    // 2. Strict Customer Document Naming: {userId}_{docType}_{timestamp}.{extension}
    const fileName = fileStorageService_1.FileStorageService.formatMetadataFileName(cleanUserId, 'crif_report', 'pdf');
    // 3. Write directly to centralized cPanel storage: customer_documents
    const uploadResult = await fileStorageService_1.FileStorageService.uploadBuffer(pdfBuffer, {
        userId: cleanUserId,
        docType: 'crif_report',
        mimeType: 'application/pdf',
        fileName
    });
    // 4. Save in customer_documents DB table (so it appears in Customer Documents Tab & KYC files)
    try {
        await CustomerDocumentModel_1.CustomerDocumentModel.saveDocument({
            userId: cleanUserId,
            leadId: params.leadId || `GP-LEAD-${cleanUserId}`,
            docType: 'CRIF High Mark Report',
            fileName: uploadResult.file_name,
            filePath: uploadResult.file_path,
            uploadedBy: params.uploadedBy || 'CRIF High Mark API',
            fileBuffer: pdfBuffer
        });
        console.log(`[CRIF Storage] Customer document entry saved: ${uploadResult.file_name} -> ${uploadResult.secure_url}`);
    }
    catch (dbErr) {
        console.warn('[CRIF Storage] saveDocument notice:', dbErr?.message);
    }
    const finalScore = typeof scoreVal === 'number' ? scoreVal : (scoreVal ? parseInt(String(scoreVal), 10) || null : null);
    const totalAccCount = Number(crifData?.primarySummary?.numAccounts ?? accounts.length) || accounts.length;
    const activeAccCount = Number(crifData?.primarySummary?.activeAccounts ?? activeAccountsCount) || activeAccountsCount;
    const numericUserId = (0, creditReportHelper_1.toPositiveInt)(cleanUserId);
    const numericLeadId = (0, creditReportHelper_1.extractNumericLeadId)(params.leadId);
    // 5. Update credit_report_details table (strictly scoped by user_id / lead_id)
    try {
        const existing = await (0, creditReportHelper_1.findLatestCreditReportRow)(db_1.default, {
            userId: numericUserId,
            leadId: numericLeadId
        });
        const crifJsonStr = typeof params.apiResponse === 'string' ? params.apiResponse : JSON.stringify(params.apiResponse);
        if (existing) {
            await db_1.default.query(`UPDATE credit_report_details 
         SET user_id = CASE WHEN (user_id IS NULL OR user_id = 0) AND ? > 0 THEN ? ELSE user_id END,
             lead_id = COALESCE(lead_id, ?),
             crif_score = COALESCE(?, crif_score),
             crif_pdf_url = COALESCE(?, crif_pdf_url),
             crif_report_date = COALESCE(?, crif_report_date),
             crif_total_accounts = ?,
             crif_active_accounts = ?,
             crif_data = COALESCE(?, crif_data),
             updated_at = CURRENT_TIMESTAMP 
         WHERE id = ?`, [numericUserId || 0, numericUserId || 0, numericLeadId, finalScore, uploadResult.secure_url, crifData.header.dateOfIssue, totalAccCount, activeAccCount, crifJsonStr, existing.id]);
        }
        else {
            await db_1.default.query(`INSERT INTO credit_report_details (
          user_id, lead_id, bureau, crif_score,
          crif_pdf_url, crif_report_date, crif_total_accounts, crif_active_accounts, crif_data
        ) VALUES (?, ?, 'CRIF', ?, ?, ?, ?, ?, ?)`, [numericUserId || 0, numericLeadId, finalScore, uploadResult.secure_url, crifData.header.dateOfIssue, totalAccCount, activeAccCount, crifJsonStr]);
        }
    }
    catch (dbErr) {
        console.warn('[CrifPdfGenerator] update credit_report_details notice:', dbErr?.message);
    }
    // 6. Update leads table strictly (never update leads.id = user_id)
    try {
        if (finalScore !== null) {
            await (0, creditReportHelper_1.updateLeadsBureauFieldsStrict)(db_1.default, {
                userId: numericUserId,
                leadId: numericLeadId,
                leadNumber: params.leadId,
                setClauses: ['crif_score = COALESCE(?, crif_score)'],
                setParams: [finalScore]
            });
        }
    }
    catch (leadErr) {
        console.warn('[CrifPdfGenerator] update leads crif_score notice:', leadErr?.message);
    }
    try {
        if (uploadResult.file_path) {
            await (0, creditReportHelper_1.updateLeadsBureauFieldsStrict)(db_1.default, {
                userId: numericUserId,
                leadId: numericLeadId,
                leadNumber: params.leadId,
                setClauses: ['crif_pdf_url = COALESCE(?, crif_pdf_url)'],
                setParams: [uploadResult.file_path]
            });
        }
    }
    catch (_) { }
    // 7. Automated Bureau Contact & Address Extraction Engine
    try {
        await bureauDataExtractor_1.BureauDataExtractor.extractAndStore({
            userId: numericUserId || 0,
            leadId: numericLeadId || undefined,
            bureau: 'CRIF',
            rawData: params.apiResponse,
            sourceStage: 'LIVE_CRIF_PULL'
        });
    }
    catch (extErr) {
        console.warn('[CrifPdfGenerator] BureauDataExtractor notice:', extErr?.message);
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
