import fs from "fs";
import path from "path";
import { LeadModel } from "../models/Lead.js";
import { UserModel } from "../models/User.js";
import { ApiLogModel } from "../models/ApiLog.js";
import { pool } from "../config/db.js";
import { IdspayService, IDSPAY_CONFIG } from "../config/idspay.js";
import {
  getCustomerDocuments,
  updateCustomerDocumentStatus,
  recordCustomerDocument,
} from "../services/customerDocumentService.js";
import { isCloudinaryConfigured, fetchCloudinaryBuffer } from "../services/cloudinaryService.js";

async function getValidPanelUserId(client, panelUserId) {
  if (!panelUserId || isNaN(Number(panelUserId)) || Number(panelUserId) <= 0) return null;
  try {
    const [rows] = await client.query("SELECT id FROM panel_users WHERE id = ? LIMIT 1", [panelUserId]);
    return rows && rows.length > 0 ? rows[0].id : null;
  } catch {
    return null;
  }
}

function sanitizeGatewayText(msg, fallback = "Verification service temporarily unavailable") {
  if (!msg) return fallback;
  if (/wallet|balance|recharge|insufficient/i.test(String(msg))) {
    return fallback;
  }
  return String(msg);
}

export function isLeadAccessibleByStaff(user, leadObj) {
  if (!user) return false;
  const userRole = String(user.dbRole || user.role || "").toUpperCase();
  const isAdmin = ["ADMIN", "SUPER_ADMIN", "SUPERADMIN", "DIRECTOR"].some(r => userRole === r || userRole.includes(r));
  if (isAdmin) return true;

  if (!leadObj) return false;
  const userId = String(user.id || "").trim();
  const userName = String(user.name || "").trim().toLowerCase();
  const userEmail = String(user.email || "").trim().toLowerCase();

  const cAssigned = String(leadObj.credit_assigned_to || "").trim().toLowerCase();
  const cManager = String(leadObj.credit_manager_id || "").trim().toLowerCase();
  const sAssigned = String(leadObj.sanction_assigned_to || "").trim().toLowerCase();
  const sManager = String(leadObj.sanction_manager_id || "").trim().toLowerCase();
  const sOfficer = String(leadObj.sanction_officer_name || "").trim().toLowerCase();
  const tcAssigned = String(leadObj.assigned_to || "").trim().toLowerCase();
  const tlId = String(leadObj.team_leader_id || "").trim().toLowerCase();
  const bmId = String(leadObj.branch_manager_id || "").trim().toLowerCase();
  const bId = String(leadObj.branch_id || "").trim().toLowerCase();

  // Role: CREDIT LEADERSHIP (Credit Manager, Team Leader)
  if (
    userRole === "CREDIT_MANAGER" ||
    userRole === "CREDIT_TEAM_LEADER" ||
    userRole.includes("MANAGER") ||
    userRole.includes("TEAM_LEADER") ||
    userRole.includes("TL")
  ) {
    return true;
  }

  // Role: CREDIT ANALYST / UNDERWRITER - strictly assigned leads
  if (
    userRole === "CREDIT" ||
    userRole.includes("CREDIT") ||
    userRole.includes("ANALYST") ||
    userRole.includes("OFFICER") ||
    userRole.includes("UNDERWRITER")
  ) {
    return (
      cAssigned === userId ||
      (cAssigned && (cAssigned === userName || cAssigned === userEmail))
    );
  }

  // Role: SANCTION (Sanction & Disbursal Authority)
  if (userRole === "SANCTION") {
    return (
      sAssigned === userId ||
      (sAssigned && (sAssigned === userName || sAssigned === userEmail)) ||
      (sOfficer && (sOfficer === userName || sOfficer === userEmail))
    );
  }

  // Role: CREDIT TEAM LEADER / MANAGER
  if (userRole === "CREDIT_TEAM_LEADER" || userRole === "CREDIT_MANAGER") {
    return cManager === userId || cAssigned === userId;
  }

  // Role: TELECALLER (Sales / Lead Generation)
  if (userRole === "TELECALLER") {
    return tcAssigned === userId || (tcAssigned && (tcAssigned === userName || tcAssigned === userEmail));
  }

  // Role: TEAM LEADER
  if (userRole === "TEAM_LEADER") {
    return tlId === userId;
  }

  // Role: BRANCH MANAGER
  if (userRole === "BRANCH_MANAGER") {
    return bmId === userId || (user.branch_id && bId === String(user.branch_id));
  }

  // General fallback: strictly checks all primary assignment fields for this user ID
  return (
    cAssigned === userId ||
    sAssigned === userId ||
    tcAssigned === userId
  );
}

export const LeadController = {
  // GET /api/leads?tab=applications&search=&risk=ALL&assignedTo=
  async listLeads(req, res) {
    try {
      const { tab = "applications", search = "", risk = "ALL", assignedTo = "" } = req.query;
      const leads = await LeadModel.getLeadsByTab({
        tab,
        search,
        risk,
        user: req.user,
        assignedTo,
      });
      return res.status(200).json({
        success: true,
        count: leads.length,
        data: leads,
      });
    } catch (err) {
      console.error("List Leads Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to query leads from database",
        error: err.message,
      });
    }
  },

  // GET /api/leads/:id
  async getLead(req, res) {
    try {
      const { id } = req.params;
      const detail = await LeadModel.getLeadDetailById(id);
      if (!detail) {
        return res.status(404).json({
          success: false,
          message: `Lead #${id} not found in database`,
        });
      }

      if (!isLeadAccessibleByStaff(req.user, detail.lead)) {
        return res.status(403).json({
          success: false,
          message: "Access denied. This application is assigned to another credit officer.",
        });
      }

      return res.status(200).json({
        success: true,
        data: detail,
        lead: detail.lead,
        creditReport: detail.creditReport,
        documents: detail.documents,
        logs: detail.logs,
        officers: detail.officers,
        rm_name: detail.rm_name,
        credit_officer_name: detail.credit_officer_name,
        credit_officer_name: detail.credit_officer_name,
        accounts_officer_name: detail.accounts_officer_name,
        collection_officer_name: detail.collection_officer_name,
        is_reloan: detail.is_reloan,
        reloan_cycle: detail.reloan_cycle,
        reloan_cycles: detail.reloan_cycles,
      });
    } catch (err) {
      console.error("Get Lead Detail Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to retrieve lead details",
        error: err.message,
      });
    }
  },

  // GET /api/leads/:id/field-details OR /api/credit/leads/:id/field-details
  async getFieldDetails(req, res) {
    try {
      const { id } = req.params;
      const data = await LeadModel.getFieldDetails(id);
      if (!data || !data.found) {
        return res.status(404).json({
          success: false,
          message: `Lead #${id} not found in database`,
        });
      }
      return res.status(200).json({
        success: true,
        data,
      });
    } catch (err) {
      console.error("Get Field Details Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to retrieve field investigation details",
        error: err.message,
      });
    }
  },

  // POST /api/leads/:id/action
  async takeAction(req, res) {
    const startTime = Date.now();
    const clientIp =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      req.ip ||
      "127.0.0.1";
    try {
      const { id } = req.params;
      const { action, remarks, reasonCode, riskGrade, camData, dbId, agentId, fiAgentId } = req.body;

      if (!action) {
        return res.status(400).json({
          success: false,
          message: "Action is required (e.g. APPROVE, REJECT, FRAUD, REMARKS)",
        });
      }

      const userRole = String(req.user?.dbRole || req.user?.role || "CREDIT").toUpperCase();

      // Check ownership if operational staff
      const currentDetail = await LeadModel.getLeadDetailById(id);
      if (!currentDetail) {
        return res.status(404).json({
          success: false,
          message: `Lead #${id} not found in database`,
        });
      }
      if (!isLeadAccessibleByStaff(req.user, currentDetail.lead)) {
        return res.status(403).json({
          success: false,
          message: "Access denied. You can only perform actions on applications assigned to you.",
        });
      }

      const result = await LeadModel.executeLeadAction({
        leadId: id,
        dbId: dbId || req.body?.id || null,
        panelUserId: req.user?.id || null,
        userName: req.user?.name || req.user?.email || "Credit Officer",
        userRole,
        action,
        remarks,
        riskGrade,
        reasonCode,
        camData: null,
        agentId: agentId || fiAgentId || null,
        clientIp: clientIp || null,
      });

      return res.status(200).json({
        success: true,
        message: `Action ${action} recorded successfully in database`,
        data: result,
      });
    } catch (err) {
      console.error("Execute Lead Action Error:", err);
      const isForbidden = err.message && (err.message.includes("locked") || err.message.includes("Unauthorized") || err.message.includes("finalized"));
      const isNotFound = err.message && err.message.toLowerCase().includes("not found");

      return res.status(isNotFound ? 404 : (isForbidden ? 403 : 500)).json({
        success: false,
        message: err.message || "Failed to record credit action",
        error: err.message,
      });
    }
  },

  // POST /api/leads/:id/cam (Update CAM underwriting values and optional return to credit)
  async updateCam(req, res) {
    try {
      const { id } = req.params;
      const currentDetail = await LeadModel.getLeadDetailById(id);
      if (!currentDetail) {
        return res.status(404).json({
          success: false,
          message: `Lead #${id} not found in database`,
        });
      }
      if (!isLeadAccessibleByStaff(req.user, currentDetail.lead)) {
        return res.status(403).json({
          success: false,
          message: "Access denied. You can only update CAM for leads assigned to you.",
        });
      }

      const userRole = String(req.user?.dbRole || req.user?.role || "CREDIT").toUpperCase();

      const result = await LeadModel.updateCamDetails({
        ...req.body,
        leadId: id,
        panelUserId: req.user?.id || null,
        userName: req.user?.name || "Credit Underwriter",
        userRole,
        sendBackToCredit: Boolean(req.body?.sendBackToCredit || req.body?.sendToSanction),
        sendToSanction: Boolean(req.body?.sendToSanction || req.body?.sendBackToCredit),
      });

      return res.status(200).json({
        success: true,
        message: result.message,
        data: result,
      });
    } catch (err) {
      console.error("Update CAM Details Error:", err);
      const isForbidden = err.message && (err.message.includes("locked") || err.message.includes("Unauthorized") || err.message.includes("finalized") || err.message.includes("cannot modify"));

      return res.status(isForbidden ? 403 : 500).json({
        success: false,
        message: err.message || "Failed to update CAM underwriting details",
        error: err.message,
      });
    }
  },

  // POST /api/leads/:id/update-field (Directly edit any lead, user, or CAM field in database)
  async updateField(req, res) {
    try {
      const { id } = req.params;
      const { field, value, fields, dbId } = req.body;
      const userRole = String(req.user?.dbRole || req.user?.role || "CREDIT").toUpperCase();

      const currentDetail = await LeadModel.getLeadDetailById(id);
      if (!currentDetail) {
        return res.status(404).json({
          success: false,
          message: `Lead #${id} not found in database`,
        });
      }
      if (!isLeadAccessibleByStaff(req.user, currentDetail.lead)) {
        return res.status(403).json({
          success: false,
          message: "Access denied. You can only update applications assigned to you.",
        });
      }

      const result = await LeadModel.updateLeadField({
        leadId: id,
        dbId: dbId || req.body?.id || null,
        field,
        value,
        fields,
        panelUserId: req.user?.id || null,
        userName: req.user?.name || "Credit Officer",
        userRole,
      });

      return res.status(200).json({
        success: true,
        message: result.message || "Field updated directly in database",
        data: result,
      });
    } catch (err) {
      console.error("Direct Field Update Error:", err);
      return res.status(500).json({
        success: false,
        message: err.message || "Failed to update field in database",
        error: err.message,
      });
    }
  },

  // POST /api/leads/:id/fetch-aadhaar (Uses centralized IDSPay Service)
  async fetchAadhaar(req, res) {
    const startTime = Date.now();
    const clientIp =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      req.ip ||
      "127.0.0.1";
    try {
      const { id } = req.params;
      const { aadhaarNumber, relation = "SELF" } = req.body;

      if (!aadhaarNumber) {
        return res.status(400).json({
          success: false,
          message: "Aadhaar number is required",
        });
      }

      const cleanAadhaar = String(aadhaarNumber).replace(/\D/g, "");
      if (cleanAadhaar.length !== 12) {
        return res.status(400).json({
          success: false,
          message: "Aadhaar number must be exactly 12 digits",
        });
      }

      // Call centralized verification service
      const fullName = req.body?.name || req.body?.fullName || null;
      const leadRef = id ? `LEAD-${String(id).replace('APP-', '').trim()}` : null;
      const { status, data: result } = await IdspayService.verifyAadhaar(cleanAadhaar, fullName, leadRef);
      const isSuccess =
        (status === 200 || result?.http_response_code === 200 || result?.statusCode === 200) &&
        result?.status?.type !== "error" &&
        result?.status !== "error" &&
        (result?.success === true || !!result?.data || !!result?.result || result?.status?.code === 200);

      const requestId = result?.request_id || `REQ-AADHAAR-${Date.now()}`;
      const rawMessage = sanitizeGatewayText(
        result?.message || result?.status?.message || (isSuccess ? "Aadhaar verified successfully." : "Failed to fetch Aadhaar details"),
        "Failed to fetch Aadhaar details"
      );

      // Log third-party API hit into api_logs
      ApiLogModel.log({
        requestId,
        moduleStage: "CREDIT",
        apiCategory: "KYC_VERIFICATION",
        apiName: "Aadhar without OTP",
        serviceProvider: "Credit Gateway",
        leadId: id,
        applicationId: parseInt(id, 10) || null,
        callerName: req.user?.name || "Credit Officer",
        callerRole: String(req.user?.dbRole || req.user?.role || "CREDIT").toUpperCase(),
        callerIp: clientIp,
        httpMethod: "POST",
        endpointUrl: IDSPAY_CONFIG.endpoints.aadhaar,
        requestPayload: {
          aadhaarNumber: cleanAadhaar ? cleanAadhaar.slice(0, 4) + "XXXX" + cleanAadhaar.slice(8) : null,
          relation,
        },
        responsePayload: result,
        responseStatusCode: status || (isSuccess ? 200 : 400),
        status: isSuccess ? "SUCCESS" : "FAILED",
        errorMessage: isSuccess ? null : rawMessage,
        executionTimeMs: Date.now() - startTime,
      }).catch(() => {});

      if (isSuccess) {
        const data = result?.data || result?.result || {};

        await LeadModel.recordAadhaarFetchResult({
          leadId: id,
          panelUserId: req.user?.id || null,
          userName: req.user?.name || null,
          relation,
          aadhaarNumber: cleanAadhaar,
          apiResponse: result,
        });

        return res.status(200).json({
          success: true,
          message: rawMessage,
          data: data,
          relation,
        });
      } else {
        return res.status(400).json({
          success: false,
          message: rawMessage,
          error: result,
        });
      }
    } catch (err) {
      console.error("Fetch Aadhaar Error:", err);
      ApiLogModel.log({
        requestId: `REQ-AADHAAR-${Date.now()}`,
        moduleStage: "CREDIT",
        apiCategory: "KYC_VERIFICATION",
        apiName: "Aadhar without OTP",
        serviceProvider: "Credit Gateway",
        leadId: req.params?.id,
        applicationId: parseInt(req.params?.id, 10) || null,
        callerName: req.user?.name || "Credit Officer",
        callerRole: String(req.user?.dbRole || req.user?.role || "CREDIT").toUpperCase(),
        callerIp: clientIp,
        httpMethod: "POST",
        endpointUrl: IDSPAY_CONFIG.endpoints.aadhaar,
        requestPayload: { relation: req.body?.relation },
        responseStatusCode: 500,
        status: "ERROR",
        errorMessage: err.message,
        executionTimeMs: Date.now() - startTime,
      }).catch(() => {});

      return res.status(500).json({
        success: false,
        message: "Failed to connect to Aadhaar provider API",
        error: err.message,
      });
    }
  },

  // POST /api/leads/:id/verify-bank-penny
  async verifyBankPenny(req, res) {
    const startTime = Date.now();
    const clientIp =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      req.ip ||
      "127.0.0.1";
    const { id } = req.params;
    const cleanId = String(id || "").replace("APP-", "").trim();
    try {
      // Resolve lead and user context
      const leadDetail = await LeadModel.getLeadDetailById(cleanId);
      const lead = leadDetail?.lead;
      const userId = lead?.userId || leadDetail?.rawUser?.user_id;

      let accountNumber = req.body.accountNumber;
      if (!accountNumber || String(accountNumber).includes('•') || String(accountNumber).includes('*') || String(accountNumber).includes('.')) {
        accountNumber = lead?.accountNoFull || leadDetail?.rawUser?.account_number || leadDetail?.lead?.account_number || leadDetail?.lead?.accountNo;
      }
      let ifscCode = req.body.ifscCode || lead?.ifsc || leadDetail?.rawUser?.ifsc_code;

      if (!accountNumber || !ifscCode) {
        return res.status(400).json({
          success: false,
          message: "Both accountNumber and ifscCode are required for bank penny drop verification",
        });
      }

      accountNumber = String(accountNumber).trim();
      ifscCode = String(ifscCode).trim().toUpperCase();

      const { status: httpStatus, data: result } = await IdspayService.verifyBankPenny({
        accountNumber,
        ifscCode,
        name: lead?.name || leadDetail?.rawUser?.name || "Customer",
        mobile: lead?.phone || leadDetail?.rawUser?.mobile || "9999999999",
        clientReference: cleanId ? `LEAD-${cleanId}` : null,
      });

      const resultData = result?.data || result?.result || result || {};
      const beneData = resultData?.beneValidationResp?.resourceData || resultData?.resourceData || resultData;
      const metaData = resultData?.beneValidationResp?.metaData || {};

      const creditorName =
        resultData?.account_holder ||
        beneData?.account_holder ||
        beneData?.creditorName ||
        resultData?.creditorName ||
        resultData?.beneficiary_name ||
        resultData?.account_holder_name ||
        resultData?.name_at_bank ||
        resultData?.full_name ||
        resultData?.name ||
        result?.result?.beneficiary_name ||
        result?.result?.name_at_bank ||
        result?.result?.creditorName ||
        "";

      const bankName =
        resultData?.bank_name ||
        beneData?.bank_name ||
        result?.data?.bank_name ||
        "";

      const branchName =
        resultData?.branch_name ||
        beneData?.branch_name ||
        result?.data?.branch_name ||
        "";

      const branchState =
        resultData?.branch_state ||
        beneData?.branch_state ||
        result?.data?.branch_state ||
        "";

      const nameMatchScore =
        resultData?.name_match_score ||
        beneData?.name_match_score ||
        null;

      const verifiedAt =
        resultData?.verified_at ||
        new Date().toISOString();

      const utr =
        resultData?.order_id ||
        result?.data?.order_id ||
        beneData?.transactionReferenceNumber ||
        beneData?.rrn ||
        resultData?.utr ||
        resultData?.rrn ||
        resultData?.reference_id ||
        resultData?.transaction_id ||
        resultData?.transactionReferenceNumber ||
        result?.result?.utr ||
        result?.result?.rrn ||
        "";

      const requestId =
        result?.request_id ||
        resultData?.order_id ||
        beneData?.transactionReferenceNumber ||
        beneData?.clientRefNum ||
        beneData?.transactionId ||
        `REQ-PENNY-${Date.now()}`;

      const isSuccess =
        (httpStatus === 200 || result?.http_response_code === 200 || result?.statusCode === 200) &&
        (result?.success === true ||
          result?.status === "SUCCESS" ||
          result?.status === "success" ||
          metaData?.status === "SUCCESS" ||
          result?.result_code === 101 ||
          result?.status?.code === 200 ||
          !!creditorName) &&
        result?.status !== "error" &&
        !result?.error;

      const rawMsg =
        result?.message ||
        result?.status_message ||
        result?.error ||
        metaData?.message ||
        beneData?.message ||
        result?.status?.message;

      const message = sanitizeGatewayText(
        rawMsg || (isSuccess ? "Bank account verified successfully via Penny Drop" : "Penny drop verification failed"),
        "Penny drop verification temporarily unavailable"
      );

      // Log third-party API hit into api_logs
      ApiLogModel.log({
        requestId,
        moduleStage: "CREDIT",
        apiCategory: "BANK_VERIFICATION",
        apiName: "Bank Penny Drop",
        serviceProvider: "Credit Gateway",
        userId: userId || null,
        leadId: leadDetail?.lead?.lead_number || `LEAD-${cleanId}` || cleanId,
        applicationId: parseInt(leadDetail?.lead?.dbId || cleanId, 10) || null,
        callerName: req.user?.name || "Credit Officer",
        callerRole: String(req.user?.dbRole || req.user?.role || "CREDIT").toUpperCase(),
        callerIp: clientIp,
        httpMethod: "POST",
        endpointUrl: IDSPAY_CONFIG.endpoints.bankPenny,
        requestPayload: {
          accountNumber: accountNumber ? accountNumber.slice(0, 3) + "XXXX" + accountNumber.slice(-4) : "",
          ifscCode,
        },
        responsePayload: result,
        responseStatusCode: httpStatus || (isSuccess ? 200 : 400),
        status: isSuccess ? "SUCCESS" : "FAILED",
        errorMessage: isSuccess ? null : message,
        executionTimeMs: Date.now() - startTime,
      }).catch(() => {});

      // Persist to users & log into credit_panel_logs
      if (userId && isSuccess) {
        try {
          await pool.query(
            `UPDATE users 
             SET bank_name = COALESCE(?, bank_name), 
                 account_number = COALESCE(?, account_number), 
                 ifsc_code = COALESCE(?, ifsc_code), 
                 account_holder_name = COALESCE(?, account_holder_name), 
                 updated_at = NOW() 
             WHERE id = ?`,
            [leadDetail?.rawUser?.bank_name || null, accountNumber, ifscCode, creditorName || null, userId]
          );
        } catch (dbErr) {
          console.error("Failed to update users bank info:", dbErr.message);
        }
      }

      // Audit log into credit_panel_logs
      try {
        const validPanelUserId = await getValidPanelUserId(pool, req.user?.id);
        await pool.query(
          `INSERT INTO credit_panel_logs 
           (lead_id, panel_user_id, user_name, action, new_status, remarks, created_at)
           VALUES (?, ?, ?, 'BANK_PENNY_DROP', ?, ?, NOW())`,
          [
            leadDetail?.lead?.dbId || cleanId,
            validPanelUserId,
            req.user?.name || "Credit Officer",
            isSuccess ? "VERIFIED" : "FAILED",
            `Penny Drop ${isSuccess ? 'Verified' : 'Failed'}: ${creditorName ? creditorName + ' ' : ''}(UTR: ${utr || '—'})`,
          ]
        );
      } catch (logErr) {
        console.error("Audit log error:", logErr.message);
      }

      // Persist to credit_bank_penny_verifications
      try {
        await pool.query(
          `INSERT INTO credit_bank_penny_verifications 
           (lead_id, account_number, ifsc, beneficiary_name, status, response_payload, verified_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            leadDetail?.lead?.dbId || cleanId,
            accountNumber,
            ifscCode,
            creditorName || null,
            isSuccess ? "VERIFIED" : "FAILED",
            JSON.stringify(result || {}),
            req.user?.name || "Credit Officer",
          ]
        );
      } catch (pvErr) {
        console.error("Failed to insert credit_bank_penny_verifications:", pvErr.message);
      }

      return res.status(200).json({
        success: isSuccess,
        data: result,
        creditorName,
        account_holder: creditorName,
        name_at_bank: creditorName,
        verifiedName: creditorName,
        bank_name: bankName,
        branch_name: branchName,
        branch_state: branchState,
        name_match_score: nameMatchScore,
        account_number: accountNumber,
        ifsc_code: ifscCode,
        utr,
        order_id: utr,
        verified_at: verifiedAt,
        isVerified: isSuccess,
        message,
      });
    } catch (err) {
      console.error("Verify Bank Penny Error:", err);
      ApiLogModel.log({
        requestId: `REQ-PENNY-${Date.now()}`,
        moduleStage: "CREDIT",
        apiCategory: "BANK_VERIFICATION",
        apiName: "Bank Penny Drop",
        serviceProvider: "Credit Gateway",
        leadId: cleanId,
        applicationId: parseInt(cleanId, 10) || null,
        callerName: req.user?.name || "Credit Officer",
        callerRole: String(req.user?.dbRole || req.user?.role || "CREDIT").toUpperCase(),
        callerIp: clientIp,
        httpMethod: "POST",
        endpointUrl: IDSPAY_CONFIG.endpoints.bankPenny,
        responseStatusCode: 500,
        status: "ERROR",
        errorMessage: err.message,
        executionTimeMs: Date.now() - startTime,
      }).catch(() => {});

      return res.status(500).json({
        success: false,
        message: "Failed to execute bank penny verification",
        error: err.message,
      });
    }
  },

  // POST /api/leads/:id/verify-mobile-bank
  async verifyMobileBank(req, res) {
    const startTime = Date.now();
    const clientIp =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      req.ip ||
      "127.0.0.1";
    const { id } = req.params;
    const cleanId = String(id || "").replace("APP-", "").trim();
    try {
      let leadDetail = null;
      try {
        leadDetail = await LeadModel.getLeadDetailById(cleanId);
      } catch (err) {
        console.warn("getLeadDetailById warning in verifyMobileBank:", err.message);
      }

      const lead = leadDetail?.lead;
      const userId = lead?.userId || leadDetail?.rawUser?.user_id;

      let mobile = req.body?.mobile;
      if (!mobile) {
        mobile = lead?.phone || lead?.mobile || leadDetail?.rawUser?.mobile || leadDetail?.rawUser?.phone;
      }
      if (!mobile) {
        return res.status(200).json({ success: false, message: "Customer mobile number is required to fetch linked bank accounts." });
      }

      mobile = String(mobile).replace(/\D/g, "").slice(-10);
      if (mobile.length !== 10) {
        return res.status(200).json({ success: false, message: "A valid 10-digit mobile number is required." });
      }

      const leadRef = cleanId ? `LEAD-${cleanId}` : null;
      const { status: httpStatus, data: result } = await IdspayService.verifyMobileToBank(mobile, leadRef);
      const resultData = result?.data || result?.result || result || {};
      let bankAccountData =
        resultData?.bank_account_data ||
        resultData?.bankAccounts ||
        resultData?.accounts ||
        resultData?.data ||
        result?.result?.bank_account_data ||
        result?.result?.accounts ||
        resultData;

      if (Array.isArray(bankAccountData) && bankAccountData.length > 0) {
        bankAccountData = bankAccountData[0];
      }

      const rawMessage =
        result?.message ||
        result?.status_message ||
        result?.status?.message ||
        resultData?.message ||
        "Data extracted.";

      // Check if upstream provider failed or returned an error
      const isUpstreamError =
        httpStatus === 500 ||
        httpStatus === 502 ||
        httpStatus === 504 ||
        result?.error?.error?.code === "UPSTREAM_INTERNAL_SERVER_ERROR" ||
        String(result?.message || "").toLowerCase().includes("upstream") ||
        String(result?.status?.message || "").toLowerCase().includes("request failed");

      // Check if provider returned 1031 (no bank account found)
      const isNotFound =
        resultData?.code === "1031" ||
        result?.data?.code === "1031" ||
        String(resultData?.message || "").toLowerCase().includes("not found");

      const hasValidAccount = !!(
        bankAccountData?.account_number ||
        bankAccountData?.accountNumber ||
        bankAccountData?.account_no ||
        (Array.isArray(bankAccountData?._x?.ifsc) && bankAccountData._x.ifsc.length > 0)
      );

      const isOk = !isUpstreamError && !isNotFound && hasValidAccount;

      let message = "Data extracted.";
      if (isUpstreamError) {
        message = "Upstream NPCI / banking aggregator returned a temporary internal server error for mobile-to-bank lookup. Please use Bank Penny Drop or Mobile-to-UPI instead.";
      } else if (isNotFound || !hasValidAccount) {
        message = `No linked bank accounts found in banking registry for mobile ${mobile}.`;
      } else {
        message = "Linked bank accounts fetched successfully!";
      }

      // Log third-party API hit into api_logs
      ApiLogModel.log({
        requestId: result?.request_id || `REQ-MBANK-${Date.now()}`,
        moduleStage: "CREDIT",
        apiCategory: "BANK_VERIFICATION",
        apiName: "Mobile to Bank Account",
        serviceProvider: "Credit Gateway",
        userId: userId || null,
        leadId: leadDetail?.lead?.lead_number || `LEAD-${cleanId}` || cleanId,
        applicationId: parseInt(leadDetail?.lead?.dbId || cleanId, 10) || null,
        callerName: req.user?.name || "Credit Officer",
        callerRole: String(req.user?.dbRole || req.user?.role || "CREDIT").toUpperCase(),
        callerIp: clientIp,
        httpMethod: "POST",
        endpointUrl: IDSPAY_CONFIG.endpoints.mobileToBank,
        requestPayload: { mobile },
        responsePayload: result,
        responseStatusCode: httpStatus || (isOk ? 200 : 400),
        status: isOk ? "SUCCESS" : "FAILED",
        errorMessage: isOk ? null : message,
        executionTimeMs: Date.now() - startTime,
      }).catch(() => {});

      // Audit log into credit_panel_logs (safe non-blocking)
      try {
        const leadNumericId = parseInt(leadDetail?.lead?.dbId || cleanId, 10);
        if (!isNaN(leadNumericId) && leadNumericId > 0) {
          const validPanelUserId = await getValidPanelUserId(pool, req.user?.id);
          await pool.query(
            `INSERT INTO credit_panel_logs 
             (lead_id, panel_user_id, user_name, action, new_status, remarks, created_at)
             VALUES (?, ?, ?, 'MOBILE_BANK_FETCH', ?, ?, NOW())`,
            [
              leadNumericId,
              validPanelUserId,
              req.user?.name || "Credit Officer",
              isOk ? "VERIFIED" : "FAILED",
              `Fetched linked bank accounts for mobile ${mobile}: ${message}`,
            ]
          );
        }
      } catch (logErr) {
        console.error("Audit log error:", logErr.message);
      }

      return res.status(200).json({
        success: isOk,
        data: result,
        bankAccountData: isOk ? bankAccountData : null,
        message,
      });
    } catch (err) {
      console.error("Verify Mobile Bank Error:", err);
      return res.status(200).json({ success: false, message: err.message || "Failed to query linked bank accounts." });
    }
  },

  async verifyMobileUpi(req, res) {
    const startTime = Date.now();
    const clientIp =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      req.ip ||
      "127.0.0.1";
    const { id } = req.params;
    const cleanId = String(id || "").replace("APP-", "").trim();
    try {
      const leadDetail = await LeadModel.getLeadDetailById(cleanId);
      const lead = leadDetail?.lead;
      const userId = lead?.userId || leadDetail?.rawUser?.user_id;

      let mobile = req.body.mobile || lead?.phone || leadDetail?.rawUser?.mobile;
      if (!mobile) {
        return res.status(400).json({ success: false, message: "Mobile number is required" });
      }

      mobile = String(mobile).replace(/\D/g, "").slice(-10);

      const leadRef = cleanId ? `LEAD-${cleanId}` : null;
      const { status: httpStatus, data: result } = await IdspayService.verifyMobileToUpi(mobile, leadRef);
      const resultData = result?.result || result?.data || result || {};
      const vpa = resultData?.vpa || resultData?.upi_id || resultData?.upi || "";
      const mobileLinkedName = resultData?.mobile_linked_name || resultData?.name || resultData?.account_holder_name || "";
      const clientRefNum = result?.client_ref_num || resultData?.client_ref_num || "";
      const requestId = result?.request_id || resultData?.request_id || clientRefNum || `REQ-UPI-${Date.now()}`;
      const resultCode = result?.result_code || resultData?.result_code || result?.status?.code || httpStatus;
      const isSuccess =
        (httpStatus === 200 || result?.http_response_code === 200) &&
        (result?.result_code === 101 || !!vpa || result?.status === "SUCCESS" || result?.success === true);

      // Log third-party API hit into api_logs
      ApiLogModel.log({
        requestId,
        moduleStage: "CREDIT",
        apiCategory: "UPI_VERIFICATION",
        apiName: "Mobile UPI Lookup",
        serviceProvider: "Credit Gateway",
        userId: userId || null,
        leadId: leadDetail?.lead?.lead_number || `LEAD-${cleanId}` || cleanId,
        applicationId: parseInt(leadDetail?.lead?.dbId || cleanId, 10) || null,
        callerName: req.user?.name || "Credit Officer",
        callerRole: String(req.user?.dbRole || req.user?.role || "CREDIT").toUpperCase(),
        callerIp: clientIp,
        httpMethod: "POST",
        endpointUrl: IDSPAY_CONFIG.endpoints.mobileToUpi,
        requestPayload: { mobile },
        responsePayload: result,
        responseStatusCode: httpStatus || 200,
        status: isSuccess ? "SUCCESS" : "FAILED",
        errorMessage: isSuccess ? null : (result?.message || result?.status_message || "UPI verification failed"),
        executionTimeMs: Date.now() - startTime,
      }).catch(() => {});

      // Audit log into credit_panel_logs
      try {
        const validPanelUserId = await getValidPanelUserId(pool, req.user?.id);
        await pool.query(
          `INSERT INTO credit_panel_logs 
           (lead_id, panel_user_id, user_name, action, new_status, remarks, created_at)
           VALUES (?, ?, ?, 'MOBILE_UPI_FETCH', ?, ?, NOW())`,
          [
            leadDetail?.lead?.dbId || cleanId,
            validPanelUserId,
            req.user?.name || "Credit Officer",
            isSuccess ? "VERIFIED" : "FAILED",
            `Fetched linked UPI for mobile ${mobile}: ${vpa || 'None found'} (${mobileLinkedName || 'No Name'})`,
          ]
        );
      } catch (logErr) {
        console.error("Audit log error:", logErr.message);
      }

      return res.status(200).json({
        success: isSuccess,
        data: result,
        vpa,
        mobileLinkedName,
      });
    } catch (err) {
      console.error("Verify Mobile UPI Error:", err);
      ApiLogModel.log({
        requestId: `REQ-UPI-${Date.now()}`,
        moduleStage: "CREDIT",
        apiCategory: "UPI_VERIFICATION",
        apiName: "Mobile UPI Lookup",
        serviceProvider: "Credit Gateway",
        leadId: cleanId,
        applicationId: parseInt(cleanId, 10) || null,
        callerName: req.user?.name || "Credit Officer",
        callerRole: String(req.user?.dbRole || req.user?.role || "CREDIT").toUpperCase(),
        callerIp: clientIp,
        httpMethod: "POST",
        endpointUrl: IDSPAY_CONFIG.endpoints.mobileToUpi,
        responseStatusCode: 500,
        status: "ERROR",
        errorMessage: err.message,
        executionTimeMs: Date.now() - startTime,
      }).catch(() => {});

      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // POST /api/leads/:id/verify-uan-employment
  // Direct DB Synchronization: Fetches EPFO UAN details directly from uan_details & users table (recorded by telecaller panel)
  // Completely eliminates third-party vendor API calls & vendor balance billing errors
  async verifyUanEmployment(req, res) {
    const startTime = Date.now();
    const clientIp =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      req.ip ||
      "127.0.0.1";
    const { id } = req.params;
    const cleanId = String(id || "").replace("APP-", "").trim();
    try {
      const leadDetail = await LeadModel.getLeadDetailById(cleanId);
      const lead = leadDetail?.lead;
      const rawUser = leadDetail?.rawUser || {};
      const userId = lead?.userId || rawUser?.user_id || rawUser?.id;
      const numericLeadId = parseInt(leadDetail?.lead?.dbId || cleanId, 10) || null;

      let mobile = req.body.mobile || lead?.phone || rawUser?.mobile || rawUser?.mobile_number;
      mobile = mobile ? String(mobile).replace(/\D/g, "").slice(-10) : "";

      // 1. Direct query from uan_details table
      let uanRecord = null;
      try {
        const queryParams = [numericLeadId, userId || 0];
        let mobileClause = "";
        if (mobile) {
          mobileClause = " OR mobile_in_uan = ? ";
          queryParams.push(mobile);
        }
        const [rows] = await pool.query(
          `SELECT * FROM uan_details 
           WHERE (lead_id = ? OR user_id = ? ${mobileClause})
           ORDER BY (CASE WHEN uan IS NOT NULL AND uan != '' THEN 1 ELSE 0 END) DESC, id DESC LIMIT 1`,
          queryParams
        );
        if (rows && rows.length > 0) {
          uanRecord = rows[0];
        }
      } catch (dbErr) {
        console.warn("DB query uan_details error:", dbErr.message);
      }

      // 2. If not found in uan_details or uan is null, inspect users table uan & uan_data
      if (!uanRecord?.uan && userId) {
        try {
          const [uRows] = await pool.query(
            `SELECT id, uan, uan_data, employer_name, name, mobile_number, phone FROM users WHERE id = ?`,
            [userId]
          );
          if (uRows && uRows.length > 0) {
            const uUser = uRows[0];
            const uanFromUser = uUser.uan;
            let uanDataParsed = null;
            if (uUser.uan_data) {
              try {
                const p = typeof uUser.uan_data === 'string' ? JSON.parse(uUser.uan_data) : uUser.uan_data;
                uanDataParsed = p?.data?.details || p?.result || p?.data || p?.raw?.data || p;
              } catch {}
            }

            const summary = uanDataParsed?.summary || {};
            const recentEmp = summary?.recent_employer_data || {};
            const matchedUan = uanFromUser || summary?.matching_uan || (Array.isArray(uanDataParsed?.uan) ? uanDataParsed.uan[0] : uanDataParsed?.uan) || null;
            const employerName = recentEmp?.establishment_name || uanDataParsed?.employer_name || uUser.employer_name || lead?.employer || null;
            const establishmentId = recentEmp?.establishment_id || null;
            const memberId = recentEmp?.member_id || null;
            const joinedOn = recentEmp?.date_of_joining || null;
            const dateOfExit = recentEmp?.date_of_exit || null;
            const isEmployed = summary?.is_employed ? 1 : 0;
            const uanCount = summary?.uan_count || (matchedUan ? 1 : 0);
            const dateOfExitMarked = summary?.date_of_exit_marked ? 1 : 0;
            const firstUanKey = matchedUan || (uanDataParsed?.uan_details ? Object.keys(uanDataParsed.uan_details)[0] : null);
            const basicDetails = firstUanKey && uanDataParsed?.uan_details ? uanDataParsed.uan_details[firstUanKey]?.basic_details || {} : {};
            const nameInUan = basicDetails?.name || summary?.name || uUser.name || lead?.name || null;
            const gender = basicDetails?.gender || null;
            const dob = basicDetails?.date_of_birth || null;
            const isVerified = matchedUan ? 1 : 0;
            const kycStatus = isVerified ? 'VERIFIED' : 'NOT_FOUND';
            const claimStatus = isVerified ? 'VERIFIED' : 'NOT_FOUND';

            if (matchedUan || employerName) {
              uanRecord = {
                user_id: userId,
                lead_id: numericLeadId,
                uan: matchedUan,
                employer_name: employerName,
                claim_status: claimStatus,
                kyc_status: kycStatus,
                joined_on: joinedOn,
                is_verified: isVerified,
                is_employed: isEmployed,
                uan_count: uanCount,
                date_of_exit_marked: dateOfExitMarked,
                member_id: memberId,
                establishment_id: establishmentId,
                date_of_exit: dateOfExit,
                gender: gender,
                date_of_birth: dob,
                name_in_uan: nameInUan,
                mobile_in_uan: mobile || uUser.mobile_number,
                api_response: uUser.uan_data,
              };

              // Populate/seed uan_details table from users uan_data
              await pool.query(
                `INSERT INTO uan_details 
                 (user_id, lead_id, uan, employer_name, claim_status, kyc_status, joined_on, is_verified, is_employed, uan_count, date_of_exit_marked, member_id, establishment_id, date_of_exit, gender, date_of_birth, name_in_uan, mobile_in_uan, api_response, created_at, updated_at) 
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
                 ON DUPLICATE KEY UPDATE 
                   lead_id = COALESCE(VALUES(lead_id), lead_id),
                   uan = VALUES(uan),
                   employer_name = VALUES(employer_name),
                   claim_status = VALUES(claim_status),
                   kyc_status = VALUES(kyc_status),
                   joined_on = VALUES(joined_on),
                   is_verified = VALUES(is_verified),
                   is_employed = VALUES(is_employed),
                   uan_count = VALUES(uan_count),
                   date_of_exit_marked = VALUES(date_of_exit_marked),
                   member_id = VALUES(member_id),
                   establishment_id = VALUES(establishment_id),
                   date_of_exit = VALUES(date_of_exit),
                   gender = VALUES(gender),
                   date_of_birth = VALUES(date_of_birth),
                   name_in_uan = VALUES(name_in_uan),
                   mobile_in_uan = VALUES(mobile_in_uan),
                   api_response = VALUES(api_response),
                   updated_at = NOW()`,
                [
                  userId,
                  numericLeadId,
                  matchedUan,
                  employerName,
                  claimStatus,
                  kycStatus,
                  joinedOn,
                  isVerified,
                  isEmployed,
                  uanCount,
                  dateOfExitMarked,
                  memberId,
                  establishmentId,
                  dateOfExit,
                  gender,
                  dob,
                  nameInUan,
                  mobile || uUser.mobile_number || '',
                  typeof uUser.uan_data === 'string' ? uUser.uan_data : JSON.stringify(uUser.uan_data || {}),
                ]
              ).catch(() => {});
            }
          }
        } catch (uErr) {
          console.warn("User UAN query error:", uErr.message);
        }
      }

      const hasRecord = Boolean(uanRecord?.uan);
      const isVerified = (uanRecord?.is_verified === 1 || hasRecord) ? 1 : 0;
      const statusText = isVerified ? "VERIFIED" : (hasRecord ? "RECORD_FOUND" : "NO_RECORD_FOUND");
      const messageText = hasRecord 
        ? "EPFO UAN records synchronized from database successfully."
        : "No EPFO records found in database for this customer.";

      let parsedApiResponse = null;
      if (uanRecord?.api_response) {
        try {
          parsedApiResponse = typeof uanRecord.api_response === 'string' ? JSON.parse(uanRecord.api_response) : uanRecord.api_response;
        } catch {}
      }

      // Log hit to api_logs
      req._apiLogged = true;
      ApiLogModel.log({
        leadId: numericLeadId,
        userId: userId || null,
        panelUserId: req.user?.id || null,
        panelName: "CREDIT",
        userName: req.user?.name || "Credit Officer",
        apiName: "CREDIT_SYNC_UAN_EMPLOYMENT",
        serviceProvider: "Database Telecaller Records",
        endpoint: req.originalUrl,
        method: "POST",
        status: "SUCCESS",
        statusCode: 200,
        requestPayload: { mobile, uan: req.body?.uan },
        responsePayload: { status: statusText, uan: uanRecord?.uan, employer: uanRecord?.employer_name },
        errorMessage: null,
        executionTimeMs: Date.now() - startTime,
        ipAddress: clientIp,
      }).catch(() => {});

      // Audit log into credit_panel_logs
      try {
        const validPanelUserId = await getValidPanelUserId(pool, req.user?.id);
        await pool.query(
          `INSERT INTO credit_panel_logs 
           (lead_id, panel_user_id, user_name, action, new_status, remarks, created_at)
           VALUES (?, ?, ?, 'UAN_EMPLOYMENT', ?, ?, NOW())`,
          [
            numericLeadId || cleanId,
            validPanelUserId,
            req.user?.name || "Credit Officer",
            statusText,
            hasRecord
              ? `Synced UAN ${uanRecord.uan} from database: ${uanRecord.employer_name || 'Employer Record'} (Est: ${uanRecord.establishment_id || 'N/A'})`
              : `Checked UAN records in database for customer: No records found`,
          ]
        );
      } catch (logErr) {
        console.error("Audit log error:", logErr.message);
      }

      return res.status(200).json({
        success: true,
        isVerified: isVerified === 1,
        hasRecord,
        status: statusText,
        message: messageText,
        source: "DATABASE",
        data: parsedApiResponse,
        uan: uanRecord?.uan || null,
        employerName: uanRecord?.employer_name || null,
        establishmentId: uanRecord?.establishment_id || null,
        memberId: uanRecord?.member_id || null,
        joinedOn: uanRecord?.joined_on || null,
        dateOfExit: uanRecord?.date_of_exit || null,
        isEmployed: uanRecord?.is_employed ? 1 : 0,
        nameInUan: uanRecord?.name_in_uan || null,
        gender: uanRecord?.gender || null,
        dob: uanRecord?.date_of_birth || null,
      });
    } catch (err) {
      console.error("Sync UAN Employment Error:", err);
      req._apiLogged = true;
      ApiLogModel.log({
        leadId: parseInt(cleanId, 10) || null,
        panelUserId: req.user?.id || null,
        panelName: "CREDIT",
        userName: req.user?.name || "Credit Officer",
        apiName: "CREDIT_SYNC_UAN_EMPLOYMENT",
        serviceProvider: "Database Telecaller Records",
        endpoint: req.originalUrl,
        method: "POST",
        status: "ERROR",
        statusCode: 500,
        errorMessage: err.message,
        executionTimeMs: Date.now() - startTime,
        ipAddress: clientIp,
      }).catch(() => {});

      return res.status(500).json({ success: false, message: "Failed to read EPFO records from database." });
    }
  },

  // POST /api/leads/:id/search-ckyc
  async searchCkyc(req, res) {
    const startTime = Date.now();
    const clientIp =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      req.ip ||
      "127.0.0.1";
    try {
      const { pan } = req.body;
      if (!pan) {
        req._apiLogged = true;
        ApiLogModel.log({
          panelUserId: req.user?.id || null,
          panelName: "CREDIT",
          userName: req.user?.name || "Credit Officer",
          apiName: "CREDIT_SEARCH_CKYC",
          endpoint: req.originalUrl,
          method: "POST",
          status: "FAILED",
          statusCode: 400,
          requestPayload: req.body,
          errorMessage: "PAN is required for CKYC search",
          executionTimeMs: Date.now() - startTime,
          ipAddress: clientIp,
        }).catch(() => {});

        return res.status(400).json({ success: false, message: "PAN is required for CKYC search" });
      }

      const { data: result } = await IdspayService.searchCkyc(pan);
      const isSuccess = result?.status?.code === 200 || !!result?.data;

      req._apiLogged = true;
      ApiLogModel.log({
        panelUserId: req.user?.id || null,
        panelName: "CREDIT",
        userName: req.user?.name || "Credit Officer",
        apiName: "CREDIT_SEARCH_CKYC",
        endpoint: req.originalUrl,
        method: "POST",
        status: isSuccess ? "SUCCESS" : "FAILED",
        statusCode: isSuccess ? 200 : 400,
        requestPayload: { pan: pan ? pan.slice(0, 5) + "XXXX" + pan.slice(-1) : "" },
        responsePayload: result,
        errorMessage: isSuccess ? null : (result?.message || "CKYC search failed"),
        executionTimeMs: Date.now() - startTime,
        ipAddress: clientIp,
      }).catch(() => {});

      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      console.error("Search CKYC Error:", err);
      req._apiLogged = true;
      ApiLogModel.log({
        panelUserId: req.user?.id || null,
        panelName: "CREDIT",
        userName: req.user?.name || "Credit Officer",
        apiName: "CREDIT_SEARCH_CKYC",
        endpoint: req.originalUrl,
        method: "POST",
        status: "ERROR",
        statusCode: 500,
        errorMessage: err.message,
        executionTimeMs: Date.now() - startTime,
        ipAddress: clientIp,
      }).catch(() => {});

      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // POST /api/leads/:id/verify-reference
  async verifyReference(req, res) {
    const startTime = Date.now();
    const clientIp =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      req.ip ||
      "127.0.0.1";
    const { id } = req.params;
    const cleanId = String(id || "").replace("APP-", "").trim();
    const referenceIndex = parseInt(req.body.referenceIndex, 10) || 1;
    let mobile = req.body.mobile;

    try {
      const leadDetail = await LeadModel.getLeadDetailById(cleanId);
      const lead = leadDetail?.lead;
      const userId = lead?.userId || leadDetail?.rawUser?.user_id || leadDetail?.rawUser?.id;

      if (!mobile) {
        mobile = leadDetail?.rawUser?.[`reference${referenceIndex}_phone`];
      }
      if (!mobile) {
        return res.status(400).json({ success: false, message: "Reference phone number is required" });
      }

      const cleanPhone = String(mobile).replace(/\D/g, "").slice(-10);
      if (cleanPhone.length !== 10) {
        return res.status(400).json({ success: false, message: "Valid 10-digit mobile number required" });
      }

      // Query phone intelligence gateway
      const refLead = cleanId ? `LEAD-${cleanId}` : null;
      const { status: httpStatus, data: result } = await IdspayService.verifyMobileToBank(cleanPhone, refLead);

      const isOk =
        result?.result_code === 101 ||
        result?.status === "success" ||
        result?.status_message === "completed" ||
        httpStatus === 200;

      const primaryResult = result?.data?.primary_result || result?.result || null;
      const foundAddress = primaryResult?.address || leadDetail?.rawUser?.[`reference${referenceIndex}_address`] || null;
      const statusStr = isOk ? "VERIFIED" : "FAILED";

      if (userId && (referenceIndex >= 1 && referenceIndex <= 4)) {
        try {
          const colStatus = `reference${referenceIndex}_status`;
          const colAddress = `reference${referenceIndex}_address`;
          const colApi = `reference${referenceIndex}_api_response`;
          await pool.query(
            `UPDATE users SET ${colStatus} = ?, ${colAddress} = COALESCE(?, ${colAddress}), ${colApi} = ? WHERE id = ?`,
            [statusStr, foundAddress, JSON.stringify(result || {}), userId]
          );
        } catch (dbErr) {
          console.warn("Could not persist reference verification in users:", dbErr.message);
        }
      }

      // Audit log into credit_panel_logs
      try {
        const leadNumericId = parseInt(leadDetail?.lead?.dbId || cleanId, 10);
        if (!isNaN(leadNumericId) && leadNumericId > 0) {
          const validPanelUserId = await getValidPanelUserId(pool, req.user?.id);
          await pool.query(
            `INSERT INTO credit_panel_logs 
             (lead_id, panel_user_id, user_name, action, new_status, remarks, created_at)
             VALUES (?, ?, ?, 'REFERENCE_VERIFICATION', ?, ?, NOW())`,
            [
              leadNumericId,
              validPanelUserId,
              req.user?.name || "Credit Officer",
              statusStr,
              `Verified Reference ${referenceIndex} (${cleanPhone}): ${primaryResult?.name || 'Checked'} - Address: ${foundAddress || 'None'}`,
            ]
          );
        }
      } catch (logErr) {
        console.warn("Audit log error:", logErr.message);
      }

      return res.status(200).json({
        success: isOk,
        status: statusStr,
        data: result,
        primaryResult,
        address: foundAddress,
        message: isOk ? "Reference phone verified successfully" : "Lookup completed with status response",
      });
    } catch (err) {
      console.error("verifyReference Error:", err);
      return res.status(500).json({ success: false, message: err.message || "Failed to verify reference" });
    }
  },

  // POST /api/leads/:id/reloan-fast-track
  async fastTrackReloan(req, res) {
    const startTime = Date.now();
    const clientIp =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      req.ip ||
      "127.0.0.1";
    try {
      const { id } = req.params;
      const cleanId = String(id).replace("APP-", "");
      const leadDetail = await LeadModel.getLeadDetailById(cleanId);

      if (!leadDetail) {
        return res.status(404).json({ success: false, message: `Lead #${id} not found` });
      }

      const cycle = leadDetail.cycleNumber || 2;
      const remarks =
        req.body?.remarks ||
        `Reloan Fast-Track Clearance: Repeat borrower Cycle #${cycle}, prior loan closed ON-TIME (0 DPD), KYC & bank account matched. Fast-tracked to Credit.`;
      const userRole = String(req.user?.dbRole || req.user?.role || "CREDIT").toUpperCase();

      // Check ownership if operational staff
      const currentDetail = await LeadModel.getLeadDetailById(id);
      if (!currentDetail) {
        return res.status(404).json({
          success: false,
          message: `Lead #${id} not found in database`,
        });
      }
      if (!isLeadAccessibleByStaff(req.user, currentDetail.lead)) {
        return res.status(403).json({
          success: false,
          message: "Access denied. You can only perform actions on applications assigned to you.",
        });
      }

      const result = await LeadModel.executeLeadAction({
        leadId: cleanId,
        dbId: leadDetail.lead?.dbId || cleanId,
        panelUserId: req.user?.id || null,
        userName: req.user?.name || "Credit Officer",
        userRole,
        action: "RELOAN_FAST_TRACK",
        remarks,
        riskGrade: "LOW",
        reasonCode: "RELOAN_FAST_TRACK",
        camData: null,
      });

      req._apiLogged = true;
      ApiLogModel.log({
        leadId: parseInt(leadDetail.lead?.dbId || cleanId, 10) || null,
        userId: leadDetail.lead?.userId || null,
        panelUserId: req.user?.id || null,
        panelName: "CREDIT",
        userName: req.user?.name || "Credit Officer",
        apiName: "CREDIT_RELOAN_FAST_TRACK",
        endpoint: req.originalUrl,
        method: "POST",
        status: "SUCCESS",
        statusCode: 200,
        requestPayload: { remarks },
        responsePayload: result,
        executionTimeMs: Date.now() - startTime,
        ipAddress: clientIp,
      }).catch(() => {});

      return res.status(200).json({
        success: true,
        message: `Reloan Cycle #${cycle} Fast-Track Clearance approved and routed directly to Credit!`,
        data: result,
      });
    } catch (err) {
      console.error("Fast Track Reloan Error:", err);
      req._apiLogged = true;
      ApiLogModel.log({
        panelUserId: req.user?.id || null,
        panelName: "CREDIT",
        userName: req.user?.name || "Credit Officer",
        apiName: "CREDIT_RELOAN_FAST_TRACK",
        endpoint: req.originalUrl,
        method: "POST",
        status: "ERROR",
        statusCode: 500,
        errorMessage: err.message,
        executionTimeMs: Date.now() - startTime,
        ipAddress: clientIp,
      }).catch(() => {});

      return res.status(500).json({
        success: false,
        message: err.message || "Failed to execute reloan fast-track clearance",
      });
    }
  },

  // GET /api/team (Works seamlessly with panel_users in friendlysalary_db - High-Performance Batch Aggregation)
  async getTeam(req, res) {
    try {
      const users = await UserModel.getAll();
      const userIds = users.map((u) => u.id).filter(Boolean);

      const clearedMap = new Map();
      const pendingMap = new Map();

      if (userIds.length > 0) {
        try {
          const [clearedRows] = await pool.query(
            `SELECT panel_user_id, COUNT(*) as cleared 
             FROM credit_panel_logs 
             WHERE panel_user_id IN (?) AND action IN ('APPROVE', 'VERIFY')
             GROUP BY panel_user_id`,
            [userIds]
          );
          (clearedRows || []).forEach((r) => {
            clearedMap.set(Number(r.panel_user_id), Number(r.cleared || 0));
          });
        } catch (cErr) {
          console.warn("[getTeam] Cleared aggregation notice:", cErr.message);
        }

        try {
          const [pendingRows] = await pool.query(
            `SELECT assigned_to, COUNT(*) as pending 
             FROM leads 
             WHERE assigned_to IN (?) AND UPPER(status) = 'SENT_TO_CREDIT'
             GROUP BY assigned_to`,
            [userIds]
          );
          (pendingRows || []).forEach((r) => {
            pendingMap.set(Number(r.assigned_to), Number(r.pending || 0));
          });
        } catch (pErr) {
          console.warn("[getTeam] Pending aggregation notice:", pErr.message);
        }
      }

      const enriched = users.map((u) => {
        const uId = Number(u.id);
        const cleared = clearedMap.get(uId) || 0;
        const pending = pendingMap.get(uId) || 0;
        const total = cleared + pending;
        const pct = total > 0 ? Math.round((cleared / total) * 100) : 100;

        const initials = (u.name || "FC")
          .split(" ")
          .map((n) => n[0])
          .join("")
          .slice(0, 2)
          .toUpperCase();

        return {
          id: u.id,
          name: u.name,
          role: u.role || "Credit Underwriting Lead",
          email: u.email,
          phone: u.phone,
          cases: total,
          cleared,
          pending,
          pct,
          status: "Active Investigation",
          avatar: initials,
          color: (u.role || "").includes("Manager") ? "#EA580C" : "#2563EB",
        };
      });

      return res.status(200).json({
        success: true,
        count: enriched.length,
        data: enriched,
      });
    } catch (err) {
      console.error("Get Team Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to retrieve panel team from database",
        error: err.message,
      });
    }
  },

  // GET /api/leads/field-agents (Retrieve active Field Verification officers with pre-aggregated workload metrics)
  async getFieldAgents(req, res) {
    try {
      const [agents] = await pool.query(
        `SELECT id, name, email, phone, city, status, role
         FROM panel_users
         WHERE LOWER(role) IN ('fieldverification', 'field_verification', 'field_officer', 'field_agent')
           AND UPPER(status) = 'ACTIVE'
         ORDER BY id ASC`
      );

      const agentList = agents || [];
      const agentIds = agentList.map((ag) => ag.id).filter(Boolean);
      const workloadMap = new Map();

      if (agentIds.length > 0) {
        try {
          const [workloadRows] = await pool.query(
            `SELECT fi_assigned_to,
               SUM(CASE WHEN LOWER(status) LIKE '%field%' AND LOWER(status) NOT LIKE '%waiv%' THEN 1 ELSE 0 END) as active_cases,
               SUM(CASE WHEN LOWER(status) LIKE '%fi completed%' OR LOWER(status) LIKE '%fi_completed%' OR LOWER(status) LIKE '%credit%' THEN 1 ELSE 0 END) as completed_cases
             FROM leads
             WHERE fi_assigned_to IN (?)
             GROUP BY fi_assigned_to`,
            [agentIds]
          );
          (workloadRows || []).forEach((r) => {
            workloadMap.set(Number(r.fi_assigned_to), {
              activeCases: Number(r.active_cases || 0),
              completedCases: Number(r.completed_cases || 0),
            });
          });
        } catch (wErr) {
          console.warn("[getFieldAgents] Workload aggregation notice:", wErr.message);
        }
      }

      const enriched = agentList.map((ag) => {
        const stats = workloadMap.get(Number(ag.id)) || { activeCases: 0, completedCases: 0 };
        const cleanName = (ag.name || "Field Officer")
          .replace(/\(.*?\)/g, "")
          .trim();

        const initials = cleanName
          .split(" ")
          .map((n) => n[0])
          .join("")
          .slice(0, 2)
          .toUpperCase() || "FO";

        return {
          id: ag.id,
          name: ag.name,
          cleanName,
          email: ag.email,
          phone: ag.phone || "+91 98559 65898",
          city: ag.city || "Delhi NCR",
          territory: ag.city || "Delhi NCR",
          status: ag.status || "ACTIVE",
          activeCases: stats.activeCases,
          completedCases: stats.completedCases,
          initials,
          rating: "4.9",
        };
      });

      return res.status(200).json({
        success: true,
        count: enriched.length,
        data: enriched,
      });
    } catch (err) {
      console.error("Get Field Agents Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to load field verification officers",
        error: err.message,
      });
    }
  },

  // GET /api/leads/:id/documents
  async getDocuments(req, res) {
    try {
      const { id } = req.params;
      const rawId = String(id).trim();
      const numOnly = rawId.replace(/\D/g, "");
      const [leads] = await pool.query(
        `SELECT l.*, 
                COALESCE(l.name, u.name) as applicant_name,
                COALESCE(l.email, u.email) as applicant_email,
                COALESCE(l.mobile, u.mobile_number, u.phone) as applicant_phone,
                COALESCE(l.pan_number, u.pan_number) as applicant_pan,
                u.selfie_url as user_selfie_url,
                u.aadhaar_data as user_aadhaar_data,
                u.pan_data as user_pan_data
         FROM leads l
         LEFT JOIN users u ON l.user_id = u.id
         WHERE l.id = ? OR l.lead_number = ? OR l.lead_number = ? OR l.lead_number = ? OR l.lead_number = ? LIMIT 1`,
        [numOnly || rawId, rawId, numOnly ? `FL-LEAD-${numOnly}` : rawId, numOnly ? `LEAD-${numOnly}` : rawId, numOnly ? `FS-LEAD-${numOnly}` : rawId]
      );
      if (!leads || leads.length === 0) {
        return res.status(404).json({ success: false, message: "Lead not found" });
      }
      const lead = leads[0];
      const docs = await getCustomerDocuments(lead.user_id, {
        id: lead.id,
        lead_id: lead.lead_number || lead.id,
        lead_number: lead.lead_number,
        name: lead.applicant_name || lead.name,
        pan: lead.applicant_pan || lead.pan_number,
        phone: lead.applicant_phone || lead.mobile,
        email: lead.applicant_email || lead.email,
        amount: lead.approved_amount || lead.requested_amount || lead.loan_amount,
        selfie_url: lead.selfie_url || lead.user_selfie_url,
        pan_card_url: lead.pan_card_url,
        aadhaar_front_url: lead.aadhaar_front_url,
        aadhaar_back_url: lead.aadhaar_back_url,
        bank_statement_url: lead.bank_statement_url,
        salary_slip_url: lead.salary_slip_url,
        crif_pdf_url: lead.crif_pdf_url,
      });

      return res.status(200).json({
        success: true,
        count: docs.length,
        data: docs,
      });
    } catch (err) {
      console.error("Get Documents Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to retrieve customer documents",
        error: err.message,
      });
    }
  },

  // POST /api/leads/:id/documents/:docId/status
  async updateDocumentStatus(req, res) {
    try {
      const { docId } = req.params;
      const { status, rejectionReason } = req.body;
      const verifiedBy = req.user?.name || "Credit Specialist";

      try {
        await updateCustomerDocumentStatus(docId, { status, rejectionReason, verifiedBy });
      } catch (dbErr) {
        console.warn(`[updateDocumentStatus] Warning updating DB status for doc ${docId}:`, dbErr.message);
      }

      return res.status(200).json({
        success: true,
        message: `Document #${docId} status updated to ${status}`,
      });
    } catch (err) {
      console.error("Update Document Status Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to update document verification status",
        error: err.message,
      });
    }
  },

  // POST /api/leads/:id/documents/:docId/rename
  async renameDocument(req, res) {
    try {
      const { docId } = req.params;
      const { title, docType } = req.body;
      const newTitle = String(title || docType || "").trim();
      if (!newTitle) {
        return res.status(400).json({ success: false, message: "New document title is required" });
      }

      await pool.query(
        "UPDATE customer_documents SET doc_type = ?, updated_at = NOW() WHERE id = ?",
        [newTitle, docId]
      );

      return res.status(200).json({
        success: true,
        message: `Document #${docId} renamed to "${newTitle}"`,
        title: newTitle,
      });
    } catch (err) {
      console.error("Rename Document Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to rename document",
        error: err.message,
      });
    }
  },

  // POST /api/leads/:id/documents/upload
  async uploadDocument(req, res) {
    try {
      const { id } = req.params;
      const rawId = String(id).trim();
      const numOnly = rawId.replace(/\D/g, "");
      const intNum = numOnly ? parseInt(numOnly, 10) : null;
      const [leads] = await pool.query(
        `SELECT l.*, 
                COALESCE(l.name, u.name) as applicant_name,
                COALESCE(l.email, u.email) as applicant_email,
                COALESCE(l.mobile, u.mobile_number, u.phone) as applicant_phone,
                COALESCE(l.pan_number, u.pan_number) as applicant_pan
         FROM leads l
         LEFT JOIN users u ON l.user_id = u.id
         WHERE l.lead_number = ? OR l.id = ? OR l.lead_number IN (?, ?, ?, ?) OR l.id = ? LIMIT 1`,
        [rawId, intNum || 0, `FL-LEAD-${numOnly}`, `LEAD-${numOnly}`, `fl-lead-${numOnly}`, numOnly, rawId]
      );
      if (!leads || leads.length === 0) {
        return res.status(404).json({ success: false, message: "Lead not found" });
      }
      const lead = leads[0];

      const rawDocType = req.body.docType || req.body.doc_type || req.body.document_type || "OTHER DOCUMENT";
      const docType = String(rawDocType).trim();
      const rawFilePassword = req.body.filePassword || req.body.file_password || null;
      const filePassword = rawFilePassword ? String(rawFilePassword).trim() : null;
      const uploadedBy = req.body.uploadedBy || req.body.uploaded_by || req.user?.name || "Credit Specialist";
      const file = req.file;
      if (!file) {
        return res.status(400).json({ success: false, message: "No file uploaded" });
      }

      // Rule 1: Document naming starts with lead.user_id, then document name, then timestamp
      const resolvedUserId =
        lead.user_id ||
        req.body.userId ||
        req.body.user_id ||
        (lead.lead_number ? String(lead.lead_number).replace(/\D/g, "") : lead.id);

      const ext = (
        file.originalname.includes(".") ? file.originalname.split(".").pop() : "pdf"
      ).toLowerCase().replace(/^\./, "");
      const cleanDocName = docType
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "") || "document";
      const timestamp = Date.now();
      const fileName = `${resolvedUserId}_${cleanDocName}_${timestamp}.${ext}`;

      // Rule 2: Comprehensive metadata containing all lead data
      const metadata = {
        userId: resolvedUserId,
        leadId: lead.lead_number || `LEAD-${lead.id}`,
        leadDbId: lead.id,
        applicationId: lead.id,
        customerName: lead.applicant_name || lead.name || "",
        loanAmount: lead.approved_amount || lead.requested_amount || lead.loan_amount || "",
        pan: lead.applicant_pan || lead.pan_number || "",
        mobile: lead.applicant_phone || lead.mobile || "",
        email: lead.applicant_email || lead.email || "",
        docType: docType,
        originalFileName: file.originalname,
        uploadedBy: uploadedBy,
        uploadedAt: new Date().toISOString(),
        panelSource: "CREDIT_PANEL",
        filePassword: filePassword,
      };

      const docId = await recordCustomerDocument({
        userId: resolvedUserId,
        leadId: lead.lead_number || `LEAD-${lead.id}`,
        applicationId: lead.id,
        docType: docType,
        fileName,
        filePassword: filePassword,
        uploadedBy: uploadedBy,
        tamperStatus: "ORIGINAL",
        fileBuffer: file.buffer,
        fileSize: file.size,
        mimeType: file.mimetype,
        panelSource: "CREDIT_PANEL",
        metadata,
      });

      // Explicitly write file buffer to disk storage locations across all cPanel paths
      if (file && file.buffer) {
        const diskLocations = [
          process.env.DOCUMENT_STORAGE_PATH,
          path.join(process.cwd(), "customer_documents"),
          path.resolve("./customer_documents"),
          path.resolve("../customer_documents"),
          path.join(process.cwd(), "public", "customer_documents"),
          path.join(process.cwd(), "uploads"),
        ].filter(Boolean);
        for (const d of diskLocations) {
          try {
            if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
            fs.writeFileSync(path.join(d, fileName), file.buffer);
          } catch {}
        }
      }

      const docBase = (process.env.DOCUMENT_BASE_URL || "").replace(/\/+$/, "");
      let url = `${docBase}/customer_documents/${fileName}`;
      try {
        if (docId) {
          const [savedRows] = await pool.query("SELECT file_path FROM customer_documents WHERE id = ? LIMIT 1", [docId]);
          if (savedRows && savedRows[0] && savedRows[0].file_path && String(savedRows[0].file_path).startsWith("http")) {
            url = String(savedRows[0].file_path).trim();
          }
        }
      } catch {}

      return res.status(201).json({
        success: true,
        message: "Document uploaded and registered successfully",
        docId,
        fileName,
        url,
        docType,
        filePassword: filePassword,
        metadata,
      });
    } catch (err) {
      console.error("Upload Document Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to upload customer document",
        error: err.message,
      });
    }
  },

  // POST /api/leads/:id/document-request (Authenticated)
  async createDocumentRequest(req, res) {
    try {
      const { id } = req.params;
      const docs = req.body.documentNames || req.body.documents || [];
      const sendMail = req.body.sendEmail !== undefined
        ? (String(req.body.sendEmail).toLowerCase() === "true" || req.body.sendEmail === true || req.body.sendEmail === 1)
        : true;
      const customerEmail = req.body.customerEmail || req.body.email || null;
      const expiryDays = req.body.expiryDays || 7;
      const clientOrigin = req.headers.origin || req.headers.referer;

      const result = await LeadModel.createDocumentRequest({
        leadId: id,
        documentNames: docs,
        panelUserId: req.user?.id || 1,
        userName: req.user?.name || "Credit Manager",
        sendEmail: sendMail,
        customerEmail,
        expiryDays,
        clientOrigin,
      });

      return res.status(200).json({
        success: true,
        token: result.token,
        uploadUrl: result.uploadUrl,
        emailSent: result.emailSent,
        emailError: result.emailError,
        recipientEmail: result.recipientEmail,
        message: result.emailSent
          ? `Document upload request generated and email dispatched successfully${result.recipientEmail ? ` to ${result.recipientEmail}` : ""}!`
          : `Document upload request link generated successfully!${result.emailError ? ` (Note: Email delivery failed: ${result.emailError})` : ""}`,
        data: result,
      });
    } catch (err) {
      console.error("Create Document Request Error:", err);
      return res.status(500).json({
        success: false,
        message: err.message || "Failed to generate document request",
      });
    }
  },

  // GET /api/leads/public-upload/:token (Public)
  async getPublicDocumentRequest(req, res) {
    try {
      const { token } = req.params;
      const data = await LeadModel.getDocumentRequestByToken(token);

      if (!data) {
        return res.status(404).json({
          success: false,
          message: "Invalid or expired document upload link",
        });
      }

      if (data.request?.isExpired) {
        return res.status(410).json({
          success: false,
          message: "This document upload link has expired. Please contact your loan manager to generate a new link.",
          data,
        });
      }

      return res.status(200).json({
        success: true,
        data,
      });
    } catch (err) {
      console.error("Get Public Document Request Error:", err);
      return res.status(500).json({
        success: false,
        message: err.message || "Failed to load document request",
      });
    }
  },

  // POST /api/leads/public-upload/:token (Public - Multer any)
  async uploadPublicDocuments(req, res) {
    try {
      const { token } = req.params;
      const files = req.files || (req.file ? [req.file] : []);
      let passwords = {};
      try {
        if (typeof req.body.passwords === "string") {
          passwords = JSON.parse(req.body.passwords);
        } else if (typeof req.body.passwords === "object") {
          passwords = req.body.passwords || {};
        }
      } catch {
        passwords = {};
      }
      for (const [k, v] of Object.entries(req.body || {})) {
        if (k.startsWith("password_") && v) {
          const id = k.replace("password_", "");
          passwords[id] = v;
        }
      }

      const clientIp = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || req.ip || "127.0.0.1";
      const userAgent = req.headers["user-agent"] || "Unknown";

      const result = await LeadModel.processPublicDocumentUpload({
        token,
        files,
        passwords,
        body: req.body || {},
        clientIp,
        userAgent,
      });

      return res.status(200).json({
        success: true,
        message: "Documents uploaded successfully",
        data: result,
      });
    } catch (err) {
      console.error("Upload Public Documents Error:", err);
      return res.status(400).json({
        success: false,
        message: err.message || "Failed to process customer document upload",
      });
    }
  },

  // GET /api/leads/documents/file/:fileName (Stream from /home/friendlysalary/customer_documents & uploads)
  async serveDocumentFile(req, res) {
    try {
      let rawFileName = req.params.fileName || "";
      if (!rawFileName) {
        return res.status(400).json({ success: false, message: "File name is required" });
      }

      // Prevent directory traversal but safely obtain basename
      const fileName = path.basename(decodeURIComponent(rawFileName).trim());
      if (!fileName || fileName.includes("..") || fileName.startsWith(".")) {
        return res.status(400).json({ success: false, message: "Invalid file name" });
      }

      const fiHomeStorage = process.env.FI_DOCUMENT_STORAGE_PATH || (fs.existsSync("/home/salary/fi_documents") ? "/home/salary/fi_documents" : "/home/friendlysalary/fi_documents");
      const customerDocsStorage = process.env.DOCUMENT_STORAGE_PATH || (fs.existsSync("/home/salary/customer_documents") ? "/home/salary/customer_documents" : "./customer_documents");

      const possibleDirs = [
        fiHomeStorage,
        customerDocsStorage,
        "/home/salary/customer_documents",
        "/home/salary/public_html/customer_documents",
        "/home/salary/telecaller/customer_documents",
        "/home/salary/telecaller/uploads",
        "/home/salary/public_html/telecaller/customer_documents",
        "/home/salary/public_html/telecaller/uploads",
        "/home/salary/public_html/credit.friendlysalary.site/customer_documents",
        "/home/salary/public_html/friendlysalary.site/customer_documents",
        "/home/salary/uploads",
        "/home/salary/public_html/uploads",
        "/home/salary/public_html/credit.friendlysalary.site/uploads",
        "/home/salary/fi_documents",
        "/home/salary/public_html/fi_documents",
        "/home/friendlysalary/fi_documents",
        "/home/friendlysalary/customer_documents",
        "/home/friendlysalary/telecaller/customer_documents",
        "/home/friendlysalary/public_html/telecaller/customer_documents",
        "/home/friendlysalary/public_html/fi_documents",
        "/home/friendlysalary/public_html/customer_documents",
        "/home/friendlysalary/public_html/credit.friendlysalary.site/customer_documents",
        "/home/friendlysalary/public_html/uploads",
        "/home/friendlysalary/uploads",
        "/home/friendlysalary/customer_documents/uploads",
        path.join(process.cwd(), "customer_documents"),
        path.resolve("./customer_documents"),
        path.resolve("../customer_documents"),
        path.join(process.cwd(), "public", "customer_documents"),
        path.join(process.cwd(), "fi_documents"),
        path.join(process.cwd(), "uploads"),
        path.resolve("./uploads"),
        path.join(process.cwd(), "public", "uploads"),
        path.join(process.cwd(), "..", "customer_documents"),
        path.join(process.cwd(), "..", "uploads"),
      ].filter(Boolean);

      let targetPath = null;
      let requestedUserId = req.params.userId || req.params.subDir || req.query.userId || null;

      // If requestedUserId not directly supplied, attempt automatic resolution from filename (e.g. LEAD-813765)
      if (!requestedUserId) {
        const leadMatch = fileName.match(/(?:LEAD|lead)[-_]?([0-9]{3,10})/i);
        if (leadMatch && leadMatch[1]) {
          try {
            const [lRows] = await pool.query(
              `SELECT user_id FROM leads WHERE lead_number LIKE ? OR id = ? LIMIT 1`,
              [`%${leadMatch[1]}%`, leadMatch[1]]
            );
            if (lRows && lRows.length > 0 && lRows[0].user_id) {
              requestedUserId = lRows[0].user_id;
            }
          } catch {}
        }
      }

      if (!requestedUserId) {
        const prefixMatch = fileName.match(/^(\d{1,10})_/);
        if (prefixMatch && prefixMatch[1]) {
          requestedUserId = prefixMatch[1];
        }
      }

      const userVariants = [];
      if (requestedUserId) {
        const rawUId = String(requestedUserId).trim();
        const numOnly = rawUId.replace(/\D/g, "");
        userVariants.push(rawUId);
        if (numOnly) {
          userVariants.push(`userID${numOnly}`);
          userVariants.push(`user_${numOnly}`);
          userVariants.push(`user${numOnly}`);
          userVariants.push(numOnly);
        }
      }

      // Check primary dynamic fi_documents folder first (/home/friendlysalary/fi_documents/userIDXX/...)
      const fiBases = [fiHomeStorage, "/home/friendlysalary/fi_documents", "/home/friendlysalary/public_html/fi_documents"].filter(Boolean);
      for (const fiBase of fiBases) {
        if (fs.existsSync(fiBase)) {
          if (userVariants.length > 0) {
            for (const uVar of userVariants) {
              const uPath = path.join(fiBase, uVar, fileName);
              if (fs.existsSync(uPath)) {
                targetPath = uPath;
                break;
              }
            }
            if (targetPath) break;
          }
          // Direct file check in base
          const directFi = path.join(fiBase, fileName);
          if (fs.existsSync(directFi)) {
            targetPath = directFi;
            break;
          }
          // Scan all dynamic user subdirectories inside fi_documents (e.g. userID37, userID12)
          try {
            const subdirs = fs.readdirSync(fiBase);
            for (const sub of subdirs) {
              const subCand = path.join(fiBase, sub, fileName);
              if (fs.existsSync(subCand)) {
                targetPath = subCand;
                break;
              }
            }
            if (targetPath) break;
          } catch {}
        }
      }

      // If not yet found in fi_documents, check all other storage directories
      if (!targetPath) {
        for (const d of possibleDirs) {
          if (userVariants.length > 0) {
            for (const uVar of userVariants) {
              const userCand = path.join(d, uVar, fileName);
              if (fs.existsSync(userCand)) {
                targetPath = userCand;
                break;
              }
            }
            if (targetPath) break;
          }
          const candidate1 = path.join(d, fileName);
          if (fs.existsSync(candidate1)) {
            targetPath = candidate1;
            break;
          }
          const candidate2 = path.join(d, "uploads", fileName);
          if (fs.existsSync(candidate2)) {
            targetPath = candidate2;
            break;
          }
        }
      }

      // Deep scan all subdirectories if still not found
      if (!targetPath) {
        for (const fiBase of possibleDirs) {
          if (fs.existsSync(fiBase)) {
            try {
              const subdirs = fs.readdirSync(fiBase);
              for (const sub of subdirs) {
                const cand = path.join(fiBase, sub, fileName);
                if (fs.existsSync(cand)) {
                  targetPath = cand;
                  break;
                }
              }
              if (targetPath) break;
            } catch {}
          }
        }
      }

      // Check customer_documents DB for explicit file_path if still not found on disk
      if (!targetPath) {
        try {
          const [dRows] = await pool.query(
            `SELECT file_path, file_name FROM customer_documents WHERE file_name = ? OR file_path LIKE ? LIMIT 1`,
            [fileName, `%${fileName}`]
          );
          if (dRows && dRows.length > 0 && dRows[0].file_path) {
            const rawDbPath = String(dRows[0].file_path).trim();
            if (rawDbPath.startsWith("http://") || rawDbPath.startsWith("https://")) {
              const ext = path.extname(fileName).toLowerCase();
              const mime = ext === ".pdf" ? "application/pdf" : ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : (ext === ".mp4" ? "video/mp4" : ext === ".webm" ? "video/webm" : "image/jpeg");
              if (rawDbPath.includes("res.cloudinary.com") && isCloudinaryConfigured()) {
                const cldBuf = await fetchCloudinaryBuffer(rawDbPath);
                if (cldBuf && cldBuf.length > 0) {
                  res.removeHeader("X-Frame-Options");
                  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
                  res.setHeader("Access-Control-Allow-Origin", "*");
                  res.setHeader("Content-Type", mime);
                  res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(fileName)}"`);
                  res.setHeader("Cache-Control", "public, max-age=86400");
                  return res.send(cldBuf);
                }
              }
              try {
                const rResp = await fetch(rawDbPath, { redirect: "follow" });
                if (rResp.ok) {
                  const buf = Buffer.from(await rResp.arrayBuffer());
                  if (buf.length > 0) {
                    res.removeHeader("X-Frame-Options");
                    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
                    res.setHeader("Access-Control-Allow-Origin", "*");
                    res.setHeader("Content-Type", rResp.headers.get("content-type") || mime);
                    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(fileName)}"`);
                    res.setHeader("Cache-Control", "public, max-age=86400");
                    return res.send(buf);
                  }
                }
              } catch {}
              return res.redirect(rawDbPath);
            }
            const dbCandidates = [
              rawDbPath,
              path.join("/home/salary", rawDbPath),
              path.join("/home/salary/public_html", rawDbPath),
              path.join("/home/salary/public_html/credit.friendlysalary.site", rawDbPath),
              path.join("/home/friendlysalary", rawDbPath),
              path.join("/home/friendlysalary/public_html", rawDbPath),
              path.join(customerDocsStorage, path.basename(rawDbPath)),
              path.join(fiHomeStorage, path.basename(rawDbPath)),
            ];
            for (const cand of dbCandidates) {
              if (fs.existsSync(cand)) {
                targetPath = cand;
                break;
              }
            }
          }
        } catch {}
      }

      // ── CHECK 1: Official DigiLocker XML / JSON Identity Documents (AADHAAR_*.json/html, PAN_*.json/html) ──
      const jsonMatch = fileName.match(/^(PAN|AADHAAR|pan|aadhaar)_(\d+)(?:_([a-z0-9]+))?\.(json|html|htm|png|jpe?g)$/i);
      if (jsonMatch) {
        const docType = jsonMatch[1].toUpperCase();
        const userId = jsonMatch[2];
        const requestedExt = (jsonMatch[4] || "html").toLowerCase();

        // 1. Check if caller explicitly requested raw JSON via query param or programmatic header
        const wantsJson = (req.query.format === "json" || req.query.format === "raw") ||
          (req.headers.accept === "application/json" && !req.headers.accept.includes("text/html"));

        if (wantsJson && targetPath) {
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
          res.setHeader("Cache-Control", "public, max-age=86400");
          return fs.createReadStream(targetPath).pipe(res);
        }

        try {
          let parsed = null;
          let user = null;

          // Check if file exists on disk and parse it
          if (targetPath) {
            try {
              const fileContent = fs.readFileSync(targetPath, "utf8");
              parsed = JSON.parse(fileContent);
            } catch {}
          }

          // Fetch user record from database
          const [users] = await pool.query(
            `SELECT * FROM users WHERE id = ? LIMIT 1`,
            [userId]
          );
          if (users && users.length > 0) {
            user = users[0];
            if (!parsed) {
              const rawData = docType === "PAN" ? user.pan_data : user.aadhaar_data;
              if (rawData) {
                try {
                  parsed = typeof rawData === "string" ? JSON.parse(rawData) : rawData;
                } catch {
                  parsed = null;
                }
              }
            }
          }

          if (wantsJson && parsed) {
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Cache-Control", "public, max-age=86400");
            return res.send(typeof parsed === "string" ? parsed : JSON.stringify(parsed));
          }

          // 2. If requesting raw photo directly (.jpg, .png, or ?format=image)
          const wantsImage = requestedExt === "png" || requestedExt === "jpg" || requestedExt === "jpeg" || req.query.format === "image";
          if (wantsImage && docType === "AADHAAR") {
            const b64 = parsed?.aadhaar_xml_data?.profile_image || parsed?.data?.profile_image || parsed?.profile_image;
            if (b64 && typeof b64 === "string") {
              const cleanB64 = b64.replace(/^data:image\/\w+;base64,/, "");
              const imgBuffer = Buffer.from(cleanB64, "base64");
              res.setHeader("Content-Type", "image/jpeg");
              res.setHeader("Content-Disposition", `inline; filename="AADHAAR_${userId}.jpg"`);
              res.setHeader("Cache-Control", "public, max-age=86400");
              return res.send(imgBuffer);
            }
          }

          // 3. Default: Render an official, authentic Government of India E-Aadhaar or E-PAN HTML Card!
          if (docType === "AADHAAR" && (parsed || user)) {
            const xml = parsed?.aadhaar_xml_data || parsed?.data?.aadhaar_xml_data || parsed || {};
            const fullName = xml.full_name || parsed?.digilocker_metadata?.name || user?.aadhaar_name || user?.name || "Aadhaar Card Holder";
            const dob = xml.dob || parsed?.digilocker_metadata?.dob || user?.dob || "—";
            const rawGender = xml.gender || parsed?.digilocker_metadata?.gender || user?.gender || "M";
            const genderText = String(rawGender).toUpperCase().startsWith("M") ? "पुरुष / Male" : String(rawGender).toUpperCase().startsWith("F") ? "महिला / Female" : rawGender;
            const careOf = xml.care_of || user?.father_name || "—";
            
            let fullAddress = xml.full_address || "";
            if (!fullAddress && xml.address && typeof xml.address === "object") {
              fullAddress = Object.values(xml.address).filter(Boolean).join(", ");
            }
            if (!fullAddress && user) {
              fullAddress = [user.current_address, user.city, user.state, user.pincode].filter(Boolean).join(", ");
            }
            if (!fullAddress) {
              fullAddress = "Address registered in UIDAI Central Database";
            }

            const zip = xml.zip || xml.address?.pc || user?.pincode || "—";
            const maskedAadhaar = xml.masked_aadhaar || (user?.aadhaar_number ? `XXXX XXXX ${String(user.aadhaar_number).slice(-4)}` : "XXXX XXXX 1181");
            const b64Photo = xml.profile_image || parsed?.profile_image || parsed?.data?.profile_image || "";
            const photoSrc = b64Photo ? (b64Photo.startsWith("data:") ? b64Photo : `data:image/jpeg;base64,${b64Photo}`) : "";

            const aadhaarHtml = renderAadhaarCardHtml({
              fullName,
              dob,
              genderText,
              careOf,
              fullAddress,
              zip,
              maskedAadhaar,
              photoSrc,
              userId,
              verifiedAt: new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
            });

            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "public, max-age=86400");
            return res.send(aadhaarHtml);
          } else if (docType === "PAN" && (parsed || user)) {
            const panNum = user?.pan_number || parsed?.pan_number || parsed?.pan || "—";
            const fullName = parsed?.name || user?.name || "PAN Card Holder";
            const fatherName = parsed?.father_name || user?.father_name || "—";
            const dob = parsed?.dob || user?.dob || "—";

            const panHtml = renderPanCardHtml({
              fullName,
              fatherName,
              dob,
              panNum,
              userId,
              verifiedAt: new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
            });

            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "public, max-age=86400");
            return res.send(panHtml);
          }
        } catch (dbErr) {
          console.warn("Dynamic ID Card stream error:", dbErr.message);
        }
      }

      // If file exists on disk, stream it
      if (targetPath) {
        const ext = path.extname(fileName).toLowerCase();
        const mimeTypes = {
          ".pdf": "application/pdf",
          ".png": "image/png",
          ".jpg": "image/jpeg",
          ".jpeg": "image/jpeg",
          ".webp": "image/webp",
          ".gif": "image/gif",
          ".svg": "image/svg+xml",
          ".json": "application/json",
          ".mp4": "video/mp4",
          ".webm": "video/webm",
          ".mp3": "audio/mpeg",
        };

        const contentType = mimeTypes[ext] || "application/octet-stream";
        res.setHeader("Content-Type", contentType);
        res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
        res.setHeader("Cache-Control", "public, max-age=86400");

        const stream = fs.createReadStream(targetPath);
        return stream.pipe(res);
      }

      // B. If file is a selfie, search disk for user's actual selfie variations (e.g. slight timestamp differences)
      const selfieMatch = fileName.match(/selfie_(\d+)/i) || fileName.match(/(\d+).*selfie/i);
      const targetUserId = selfieMatch ? selfieMatch[1] : null;

      if (targetUserId) {
        try {
          // 1. Check if user's selfie_url in database has another specific filename on disk
          const [uRows] = await pool.query(
            `SELECT selfie_url FROM users WHERE id = ? LIMIT 1`,
            [targetUserId]
          );
          if (uRows.length > 0 && uRows[0].selfie_url) {
            const dbSelfieName = path.basename(uRows[0].selfie_url.trim());
            if (dbSelfieName && dbSelfieName !== fileName) {
              for (const d of possibleDirs) {
                const altPath1 = path.join(d, dbSelfieName);
                if (fs.existsSync(altPath1)) {
                  res.setHeader("Content-Type", "image/webp");
                  res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
                  res.setHeader("Cache-Control", "public, max-age=86400");
                  return fs.createReadStream(altPath1).pipe(res);
                }
                const altPath2 = path.join(d, "uploads", dbSelfieName);
                if (fs.existsSync(altPath2)) {
                  res.setHeader("Content-Type", "image/webp");
                  res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
                  res.setHeader("Cache-Control", "public, max-age=86400");
                  return fs.createReadStream(altPath2).pipe(res);
                }
              }
            }
          }

          // 2. Search possibleDirs for any file matching selfie_${targetUserId}_* or ${targetUserId}_selfie_*
          for (const d of possibleDirs) {
            if (fs.existsSync(d)) {
              try {
                const files = fs.readdirSync(d);
                const matched = files.find(
                  (f) =>
                    f.startsWith(`selfie_${targetUserId}_`) ||
                    f.startsWith(`${targetUserId}_selfie_`) ||
                    f.toLowerCase().includes(`selfie_${targetUserId}`)
                );
                if (matched) {
                  const altPath = path.join(d, matched);
                  const ext = path.extname(matched).toLowerCase() || ".webp";
                  const ct =
                    ext === ".png"
                      ? "image/png"
                      : ext === ".jpg" || ext === ".jpeg"
                      ? "image/jpeg"
                      : "image/webp";
                  res.setHeader("Content-Type", ct);
                  res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
                  res.setHeader("Cache-Control", "public, max-age=86400");
                  return fs.createReadStream(altPath).pipe(res);
                }
              } catch {}
            }
          }
        } catch (dbErr) {
          console.warn("Selfie disk search error:", dbErr.message);
        }
      }

      // If file not found in local disk paths, optional remote proxy if DOCUMENT_BASE_URL is configured
      try {
        const encodedFileName = encodeURIComponent(fileName);
        const docBase = (process.env.DOCUMENT_BASE_URL || "").replace(/\/+$/, "");
        const liveCandidates = docBase ? [
          `${docBase}/customer_documents/${encodedFileName}`,
          `${docBase}/uploads/${encodedFileName}`,
        ] : [];
        const proxyHeaders = {
          "User-Agent": "Mozilla/5.0",
        };
        const ext = path.extname(fileName).toLowerCase();
        const mimeTypes = {
          ".pdf": "application/pdf",
          ".png": "image/png",
          ".jpg": "image/jpeg",
          ".jpeg": "image/jpeg",
          ".webp": "image/webp",
          ".gif": "image/gif",
          ".svg": "image/svg+xml",
        };

        for (const liveCpanelUrl of liveCandidates) {
          try {
            const liveRes = await fetch(liveCpanelUrl, { headers: proxyHeaders, redirect: "follow" });
            const ct = (liveRes.headers.get("content-type") || "").toLowerCase();
            if (liveRes.ok && liveRes.body && (!ct.includes("text/html") || ext === ".html")) {
              const contentType = liveRes.headers.get("content-type") || mimeTypes[ext] || "application/octet-stream";
              res.setHeader("Content-Type", contentType);
              res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
              res.setHeader("Cache-Control", "public, max-age=86400");
              const buffer = Buffer.from(await liveRes.arrayBuffer());
              return res.send(buffer);
            }
          } catch {}
        }
      } catch (proxyErr) {
        console.warn("Proxying live document error:", proxyErr.message);
      }

      return res.status(404).json({
        success: false,
        message: "Document file not found in storage",
        fileName,
      });
    } catch (err) {
      console.error("Serve Document File Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to stream document file",
        error: err.message,
      });
    }
  },

  // GET /api/leads/:id/followups
  async getLeadFollowups(req, res) {
    try {
      const { id } = req.params;
      const followups = await LeadModel.getFollowupsByLeadId(id);
      return res.status(200).json({
        success: true,
        data: followups,
      });
    } catch (err) {
      console.error("getLeadFollowups Error:", err);
      return res.status(500).json({ success: false, message: err.message || "Failed to fetch follow-ups" });
    }
  },

  // POST /api/leads/:id/followups
  async createLeadFollowup(req, res) {
    try {
      const { id } = req.params;
      const { followup_time, purpose, remarks, priority } = req.body;
      const followup = await LeadModel.createLeadFollowup({
        leadId: id,
        panelUserId: req.user?.id || null,
        officerName: req.user?.name || "Credit Officer",
        officerRole: req.user?.role || "Credit Officer",
        followupTime: followup_time,
        purpose,
        remarks,
        priority,
      });
      return res.status(201).json({
        success: true,
        message: "Follow-up reminder scheduled successfully!",
        data: followup,
      });
    } catch (err) {
      console.error("createLeadFollowup Error:", err);
      return res.status(400).json({ success: false, message: err.message || "Failed to schedule follow-up" });
    }
  },

  // PATCH /api/leads/followups/:followupId
  async updateLeadFollowup(req, res) {
    try {
      const { followupId } = req.params;
      const { status, followup_time, remarks } = req.body;
      await LeadModel.updateLeadFollowup(followupId, {
        status,
        followupTime: followup_time,
        remarks,
      });
      return res.status(200).json({
        success: true,
        message: "Follow-up reminder updated successfully!",
      });
    } catch (err) {
      console.error("updateLeadFollowup Error:", err);
      return res.status(400).json({ success: false, message: err.message || "Failed to update follow-up" });
    }
  },

  // GET /api/leads/followups/due
  async getDueFollowups(req, res) {
    try {
      const resObj = await LeadModel.getDueFollowups(req.user);
      const due = resObj?.due || [];
      const allPending = resObj?.allPending || [];
      return res.status(200).json({
        success: true,
        data: due,
        due,
        allPending,
        totalDue: due.length,
        unnotifiedCount: due.filter((f) => !f.is_notified).length,
      });
    } catch (err) {
      console.error("getDueFollowups Error:", err);
      return res.status(500).json({ success: false, message: err.message || "Failed to check due follow-ups" });
    }
  },

  // POST /api/leads/followups/:followupId/mark-notified
  async markFollowupNotified(req, res) {
    try {
      const { followupId } = req.params;
      await LeadModel.markFollowupNotified(followupId);
      return res.status(200).json({ success: true });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

};
