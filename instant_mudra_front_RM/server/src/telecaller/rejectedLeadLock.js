"use strict";
const db_1 = require("../config/db");

function isLeadRejectedRecord(lead) {
    if (!lead || typeof lead !== "object") return false;
    const statusStr = String(
        lead.status ||
        lead.lead_status ||
        lead.application_status ||
        lead.file_stage ||
        ""
    ).toUpperCase().trim();
    const stageStr = String(lead.current_stage || lead.stage || "").toUpperCase().trim();
    const fraudStr = String(lead.fraud_status || lead.rejection?.fraudStatus || "").toUpperCase().trim();

    return (
        statusStr.includes("REJECT") ||
        statusStr.includes("BLACKLIST") ||
        statusStr.includes("FRAUD") ||
        stageStr.includes("REJECT") ||
        stageStr.includes("BLACKLIST") ||
        stageStr.includes("FRAUD") ||
        fraudStr === "REPORT_FRAUD" ||
        Boolean(lead.is_fraud)
    );
}

async function resolveLeadLockRow({ identifier, docId, fileName } = {}) {
    const db = db_1.default || db_1;
    let resolvedIdentifier = identifier ? String(identifier).trim() : "";

    if (!resolvedIdentifier && (docId || fileName)) {
        const cleanDocId = docId ? String(docId).replace(/^CD-/i, "").trim() : "";
        const numDocId = /^\d+$/.test(cleanDocId) ? Number(cleanDocId) : null;
        const cleanFile = fileName ? String(fileName).trim() : (typeof docId === "string" && docId.includes(".") ? docId.trim() : "");

        const conditions = [];
        const params = [];
        if (numDocId) {
            conditions.push("id = ?");
            params.push(numDocId);
        }
        if (cleanFile) {
            conditions.push("file_name = ?");
            params.push(cleanFile);
        }
        if (conditions.length > 0) {
            const [docRows] = await db.query(
                `SELECT lead_id, user_id FROM customer_documents WHERE ${conditions.join(" OR ")} ORDER BY id DESC LIMIT 1`,
                params
            );
            if (docRows && docRows[0]) {
                resolvedIdentifier = String(docRows[0].lead_id || docRows[0].user_id || "").trim();
            }
        }
    }

    if (!resolvedIdentifier || ["undefined", "null"].includes(resolvedIdentifier.toLowerCase())) {
        return null;
    }

    const cleanDigits = resolvedIdentifier.replace(/\D/g, "");
    const numId = /^\d+$/.test(resolvedIdentifier) ? Number(resolvedIdentifier) : (/^\d+$/.test(cleanDigits) && resolvedIdentifier.toUpperCase().startsWith("LEAD-") ? Number(cleanDigits) : null);

    // Priority 1: Exact lead id / lead_number / application_no match
    const p1Conds = ["lead_number = ?", "application_no = ?"];
    const p1Params = [resolvedIdentifier, resolvedIdentifier];
    if (numId) {
        p1Conds.unshift("id = ?");
        p1Params.unshift(numId);
    }
    const [leadRows] = await db.query(
        `SELECT id, user_id, lead_number, status, current_stage
         FROM leads
         WHERE ${p1Conds.join(" OR ")}
         ORDER BY id DESC LIMIT 1`,
        p1Params
    );
    if (leadRows && leadRows[0]) {
        return leadRows[0];
    }

    // Priority 2: Lookup by customer user_id
    if (/^\d+$/.test(resolvedIdentifier)) {
        const [userLeadRows] = await db.query(
            `SELECT id, user_id, lead_number, status, current_stage
             FROM leads
             WHERE user_id = ?
             ORDER BY id DESC LIMIT 1`,
            [Number(resolvedIdentifier)]
        );
        if (userLeadRows && userLeadRows[0]) {
            return userLeadRows[0];
        }
    }

    return null;
}

const requireNotRejectedLead = async (req, res, next) => {
    try {
        const ignored = new Set([
            "ip-geolocation", "reverse-geocode", "domain-age", "verify-work-email",
            "verify-corporate-email", "reference-prefill", "stats", "export",
            "all", "search", "list", "undefined", "null"
        ]);
        const paramId = req.params?.userId || req.params?.id;
        const bodyLeadId = req.body?.leadId || req.body?.lead_id || req.body?.applicantId || req.body?.userId || req.body?.user_id;
        const queryLeadId = req.query?.leadId || req.query?.lead_id || req.query?.userId || req.query?.user_id;

        const rawIdentifier = (paramId && !ignored.has(String(paramId).toLowerCase()))
            ? paramId
            : (bodyLeadId || queryLeadId || null);

        const docId = req.params?.docId || req.body?.docId || null;
        const fileName = req.body?.fileName || req.body?.name || null;

        if (!rawIdentifier && !docId && !fileName) {
            return next();
        }

        const lead = await resolveLeadLockRow({ identifier: rawIdentifier, docId, fileName });
        if (lead && isLeadRejectedRecord(lead)) {
            return res.status(403).json({
                status: "error",
                code: "LEAD_LOCKED_REJECTED",
                locked: true,
                message: "This lead is rejected. All actions and external API calls are permanently locked."
            });
        }
        return next();
    } catch (err) {
        console.error("[requireNotRejectedLead] Error:", err);
        return next();
    }
};

module.exports = {
    isLeadRejectedRecord,
    resolveLeadLockRow,
    requireNotRejectedLead
};
