"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });

const express_1 = __importDefault(require("express"));
const router = express_1.default.Router();
const db_1 = __importDefault(require("../../config/db"));
const { normalizeBsaInput } = require("../../services/bsaMapper");
const { calculateBRS } = require("../../services/brsCalculator");
const extractedLeads_1 = require("../controllers/extractedLeads");

/**
 * POST /api/brs/calculate
 * Accepts any BSA JSON structure, normalizes via bsaMapper, calculates BRS, and returns strict output.
 */
router.post('/calculate', (req, res) => {
    try {
        const rawPayload = req.body;
        if (!rawPayload || typeof rawPayload !== 'object') {
            return res.status(400).json({
                success: false,
                error: "Invalid request payload. Expected JSON body."
            });
        }

        const { normalized, unmapped } = normalizeBsaInput(rawPayload);
        const result = calculateBRS(normalized);

        return res.json({
            success: true,
            ...result,
            unmapped_fields: unmapped
        });
    } catch (err) {
        console.error("Error in /api/brs/calculate:", err);
        return res.status(500).json({
            success: false,
            error: err?.message || "Internal server error during BRS calculation"
        });
    }
});

/**
 * GET /api/brs/lead/:leadId
 * Retrieves real bank statement analysis for lead from database and computes BRS.
 * ZERO FALLBACK: Returns error if no completed statement analysis exists.
 */
router.get('/lead/:leadId', async (req, res) => {
    try {
        const { leadId } = req.params;
        const leadIdStr = Array.isArray(leadId) ? leadId[0] : String(leadId || '');
        const context = await (0, extractedLeads_1.resolveAllLeadIdentifiers)(leadIdStr);
        const { userIds, leadIds, cleanNumbers } = context;
        const allCandidates = Array.from(new Set([...leadIds, ...userIds.map(String), ...cleanNumbers, leadIdStr]));

        const [rows] = await db_1.default.query(`
            SELECT id, lead_id, source, file_name, request_id, status, analysis_data, created_at, completed_at
            FROM bank_statement_analysis 
            WHERE (lead_id IN (?) OR lead_id IN (?)) AND status = 'COMPLETED' AND analysis_data IS NOT NULL
            ORDER BY id DESC LIMIT 1
        `, [allCandidates, userIds.map(String)]);

        if (!Array.isArray(rows) || rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No completed bank statement analysis found for this lead. Zero-fallback policy active."
            });
        }

        const row = rows[0];
        let parsed = row.analysis_data;
        if (typeof parsed === 'string') {
            try { parsed = JSON.parse(parsed); } catch(e) {}
        }

        const payloadData = parsed?.data || parsed || {};
        const { normalized, unmapped } = normalizeBsaInput(payloadData);
        const brsResult = calculateBRS(normalized);

        return res.json({
            success: true,
            lead_id: leadIdStr,
            file_name: row.file_name,
            completed_at: row.completed_at || row.created_at,
            bsa_metrics: normalized,
            brs: brsResult,
            unmapped_fields: unmapped
        });
    } catch (err) {
        console.error("Error in /api/brs/lead/:leadId:", err);
        return res.status(500).json({
            success: false,
            error: err?.message || "Internal server error"
        });
    }
});

exports.default = router;
