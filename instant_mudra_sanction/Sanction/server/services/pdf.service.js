"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generatePdfFromPrintRoute = generatePdfFromPrintRoute;
const sanctionPdfGenerator_1 = require("../utils/sanctionPdfGenerator");
async function generatePdfFromPrintRoute(frontendUrl, loanId, printToken, timeout = 5000) {
    try {
        // Generate the complete 18-page dynamic Sanction Letter with embedded Friendly Salary branding and dynamic customer data
        return await (0, sanctionPdfGenerator_1.generate18PageSanctionPdf)(loanId);
    }
    catch (err) {
        console.error('[pdf.service] Error generating 18-page Sanction PDF:', err);
        throw err;
    }
}
