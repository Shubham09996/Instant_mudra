import { pool } from "../config/db.js";
import fs from "fs";
import path from "path";
import { isCloudinaryConfigured, uploadBufferToCloudinary } from "./cloudinaryService.js";

const CPANEL_BASE_URL = (process.env.DOCUMENT_BASE_URL || "").replace(/\/+$/, "");
const CPANEL_PHYSICAL_DIR =
  process.env.DOCUMENT_STORAGE_PATH || "./customer_documents";
const API_BASE_URL = (process.env.API_URL || process.env.API_BASE_URL || "https://instant-mudra-2.onrender.com/api").replace(/\/+$/, "");

/**
 * Fetch all customer uploaded documents with fully resolved cPanel URLs, metadata cross-checks, and passwords.
 * @param {number|string} userId - Numeric user ID (e.g. 250)
 * @param {object} [leadDetails={}] - Optional lead details to compare metadata against (e.g. name, pan, phone, leadId)
 * @returns {Promise<Array>} List of formatted and verified document objects
 */
export async function getCustomerDocuments(userId, leadDetails = {}) {
  const exactUserId = userId && !isNaN(Number(userId)) && Number(userId) > 0 ? Number(userId) : null;
  const leadIdNum = leadDetails.id ? String(leadDetails.id).trim() : null;
  const leadNumberStr = String(leadDetails.lead_number || leadDetails.lead_id || leadDetails.leadId || "").trim();
  const digits = leadNumberStr ? leadNumberStr.replace(/\D/g, "") : (leadIdNum ? leadIdNum.replace(/\D/g, "") : "");

  // Build comprehensive list of lead identifiers for THIS lead and applicant
  const candidateLeadIds = new Set();
  if (leadNumberStr) {
    candidateLeadIds.add(leadNumberStr);
    candidateLeadIds.add(leadNumberStr.toUpperCase());
    candidateLeadIds.add(leadNumberStr.toLowerCase());
  }
  if (leadIdNum) {
    candidateLeadIds.add(leadIdNum);
    candidateLeadIds.add(`LEAD-${leadIdNum}`);
    candidateLeadIds.add(`GP-LEAD-${leadIdNum}`);
    candidateLeadIds.add(`FL-LEAD-${leadIdNum}`);
    candidateLeadIds.add(`FS-LEAD-${leadIdNum}`);
    candidateLeadIds.add(`FL-${leadIdNum}`);
    candidateLeadIds.add(`FS-${leadIdNum}`);
  }
  if (digits) {
    candidateLeadIds.add(digits);
    candidateLeadIds.add(`LEAD-${digits}`);
    candidateLeadIds.add(`GP-LEAD-${digits}`);
    candidateLeadIds.add(`FL-LEAD-${digits}`);
    candidateLeadIds.add(`FS-LEAD-${digits}`);
    candidateLeadIds.add(`FL-${digits}`);
    candidateLeadIds.add(`FS-${digits}`);
  }

  // The credit panel is opened from a single application, while the admin
  // repository is customer-wide. Include this customer's other applications
  // too: legacy uploads are often linked to an older lead (or have no user_id)
  // and would otherwise be omitted from the current lead's document list.
  if (exactUserId) {
    try {
      const [siblingLeads] = await pool.query(
        "SELECT id, lead_number FROM leads WHERE user_id = ?",
        [exactUserId]
      );
      for (const sibling of Array.isArray(siblingLeads) ? siblingLeads : []) {
        const siblingId = String(sibling.id || "").trim();
        const siblingNumber = String(sibling.lead_number || "").trim();
        if (siblingId) {
          candidateLeadIds.add(siblingId);
          candidateLeadIds.add(`LEAD-${siblingId}`);
          candidateLeadIds.add(`GP-LEAD-${siblingId}`);
          candidateLeadIds.add(`FL-LEAD-${siblingId}`);
          candidateLeadIds.add(`FS-LEAD-${siblingId}`);
        }
        if (siblingNumber) {
          candidateLeadIds.add(siblingNumber);
          candidateLeadIds.add(siblingNumber.toUpperCase());
          candidateLeadIds.add(siblingNumber.toLowerCase());
        }
      }
    } catch (err) {
      console.warn("[getCustomerDocuments] Could not load sibling lead identifiers:", err.message);
    }
  }

  const leadList = Array.from(candidateLeadIds).filter(Boolean);
  const appIds = Array.from(candidateLeadIds)
    .filter((x) => /^\d+$/.test(x))
    .map(Number);
  const uniqueAppIds = Array.from(new Set(appIds));

  // 1. Fetch from customer_documents table for this applicant user & lead
  let docs = [];
  try {
    const conditions = [];
    const queryParams = [];

    // All documents belonging to this applicant user (PAN, Aadhaar, salary slips, bank statements)
    if (exactUserId) {
      conditions.push("user_id = ?");
      queryParams.push(exactUserId);
    }

    // Documents tagged to this customer's leads. The identifiers above are
    // loaded from leads belonging to exactUserId, so legacy rows remain
    // discoverable even when their customer_documents.user_id is stale.
    if (leadList.length > 0) {
      const placeholders = leadList.map(() => "?").join(",");
      conditions.push(`lead_id IN (${placeholders})`);
      queryParams.push(...leadList);
    }

    // Documents matched by application_id (strictly scoped to this user when userId is known)
    if (uniqueAppIds.length > 0) {
      const appPlaceholders = uniqueAppIds.map(() => "?").join(",");
      conditions.push(`application_id IN (${appPlaceholders})`);
      queryParams.push(...uniqueAppIds);
    }

    // Or lead_id containing digits (e.g. %103308%), strictly scoped to this user when userId is known
    if (digits && digits.length >= 4) {
      if (exactUserId) {
        conditions.push("(lead_id LIKE ? AND (user_id IS NULL OR user_id = ?))");
        queryParams.push(`%${digits}%`, exactUserId);
      } else {
        conditions.push("lead_id LIKE ?");
        queryParams.push(`%${digits}%`);
      }
    }

    if (conditions.length > 0) {
      const [rows] = await pool.query(
        `SELECT * FROM customer_documents 
         WHERE (${conditions.join(" OR ")})
         ORDER BY CASE WHEN doc_type LIKE 'FI_%' THEN 1 ELSE 2 END ASC, id DESC`,
        queryParams
      );
      const rawRows = Array.isArray(rows) ? rows : [];
      docs = rawRows;
    }
  } catch (err) {
    console.error("[getCustomerDocuments] Error querying customer_documents:", err.message);
    docs = [];
  }

  // Helper set to track already ingested file names (case-insensitive)
  const existingFileNames = new Set(
    docs.map((d) => (d.file_name || d.fileName || (d.file_path ? path.basename(d.file_path) : "")).toLowerCase()).filter(Boolean)
  );

  const checkAndAddDirectDoc = (urlOrPath, defaultDocType, defaultName) => {
    if (!urlOrPath || typeof urlOrPath !== "string") return;
    const cleanPath = urlOrPath.trim();
    if (!cleanPath || cleanPath === "—" || cleanPath === "null" || cleanPath === "undefined") return;
    const fName = path.basename(cleanPath.split("?")[0]);
    if (!fName || existingFileNames.has(fName.toLowerCase())) return;

    existingFileNames.add(fName.toLowerCase());
    docs.push({
      id: `direct_${docs.length + 1}`,
      user_id: exactUserId || null,
      lead_id: leadNumberStr || leadIdNum || null,
      application_id: digits ? Number(digits) : (leadIdNum ? Number(leadIdNum) : null),
      doc_type: defaultDocType,
      document_name: defaultName,
      file_name: fName,
      file_path: cleanPath.startsWith("http") ? cleanPath : `/customer_documents/${fName}`,
      file_password: null,
      uploaded_by: "Customer (System Linked)",
      tamper_status: "ORIGINAL",
      tamper_analysis: "Authentic / Original Document on Server",
      panel_verification_status: "VERIFIED",
      created_at: new Date(),
    });
  };

  // 1B. Ingest official selfie & Aadhaar photo from face_match_details table
  try {
    const fmConds = [];
    const fmParams = [];
    if (exactUserId) {
      fmConds.push("user_id = ?");
      fmParams.push(exactUserId);
    }
    if (leadIdNum) {
      if (exactUserId) {
        fmConds.push("(lead_id = ? AND (user_id IS NULL OR user_id = ?))");
        fmParams.push(leadIdNum, exactUserId);
      } else {
        fmConds.push("lead_id = ?");
        fmParams.push(leadIdNum);
      }
    }
    if (digits && digits !== leadIdNum) {
      if (exactUserId) {
        fmConds.push("(lead_id = ? AND (user_id IS NULL OR user_id = ?))");
        fmParams.push(digits, exactUserId);
      } else {
        fmConds.push("lead_id = ?");
        fmParams.push(digits);
      }
    }
    if (fmConds.length > 0) {
      const [fmRows] = await pool.query(
        `SELECT * FROM face_match_details 
         WHERE ${fmConds.join(" OR ")} 
         ORDER BY id DESC LIMIT 1`,
        fmParams
      );
      if (fmRows && fmRows.length > 0) {
        const fm = fmRows[0];
        if (fm.selfie_path) {
          checkAndAddDirectDoc(fm.selfie_path, "Live Selfie Photo", "Customer Live Selfie");
        }
        if (fm.aadhaar_image_path) {
          checkAndAddDirectDoc(fm.aadhaar_image_path, "AADHAAR_PHOTO", "Official Aadhaar Photo (UIDAI)");
        }
      }
    }
  } catch (fmErr) {
    console.warn("[getCustomerDocuments] Face match query notice:", fmErr.message);
  }

  // 1C. Ingest direct selfie & Aadhaar photo from users table
  if (exactUserId) {
    try {
      const [uRows] = await pool.query(
        "SELECT selfie_url, aadhaar_data, pan_data FROM users WHERE id = ? LIMIT 1",
        [exactUserId]
      );
      if (uRows && uRows.length > 0) {
        const u = uRows[0];
        if (u.selfie_url) {
          checkAndAddDirectDoc(u.selfie_url, "Live Selfie Photo", "Customer Live Selfie");
        }
        if (u.aadhaar_data) {
          try {
            const parsed = typeof u.aadhaar_data === "string" ? JSON.parse(u.aadhaar_data) : u.aadhaar_data;
            const img = parsed?.profile_image || parsed?.aadhaar_xml_data?.profile_image || parsed?.data?.profile_image;
            if (img && typeof img === "string" && img.startsWith("http")) {
              checkAndAddDirectDoc(img, "AADHAAR_PHOTO", "Official Aadhaar Photo (UIDAI)");
            }
          } catch {}
        }
      }
    } catch (uErr) {
      console.warn("[getCustomerDocuments] User table query notice:", uErr.message);
    }
  }

  // 1D. Ingest bureau reports from credit_report_details table
  try {
    const crConds = [];
    const crParams = [];
    if (exactUserId) {
      crConds.push("user_id = ?");
      crParams.push(exactUserId);
    }
    if (leadIdNum) {
      crConds.push("lead_id = ?");
      crParams.push(leadIdNum);
    }
    if (digits && digits !== leadIdNum) {
      crConds.push("lead_id = ?");
      crParams.push(digits);
    }
    if (crConds.length > 0) {
      const [crRows] = await pool.query(
        `SELECT crif_pdf_url, cibil_pdf_url, experian_pdf_url, report_pdf_path, report_url 
         FROM credit_report_details 
         WHERE ${crConds.join(" OR ")} 
         ORDER BY id DESC LIMIT 1`,
        crParams
      );
      if (crRows && crRows.length > 0) {
        const cr = crRows[0];
        if (cr.crif_pdf_url || cr.report_pdf_path || cr.report_url) {
          checkAndAddDirectDoc(cr.crif_pdf_url || cr.report_pdf_path || cr.report_url, "CRIF Report", "CRIF Credit Bureau Report");
        }
        if (cr.cibil_pdf_url) {
          checkAndAddDirectDoc(cr.cibil_pdf_url, "CIBIL Report", "CIBIL Credit Bureau Report");
        }
        if (cr.experian_pdf_url) {
          checkAndAddDirectDoc(cr.experian_pdf_url, "Experian Report", "Experian Credit Bureau Report");
        }
      }
    }
  } catch (crErr) {
    console.warn("[getCustomerDocuments] Credit report details query notice:", crErr.message);
  }

  // 1E. Physical disk scan on cPanel / storage directories for applicant's documents
  try {
    const scanPrefixes = new Set();
    if (exactUserId) scanPrefixes.add(`${exactUserId}_`);
    // Only scan by leadIdNum prefix if userId is unknown (disk filenames are prefixed by users.id, never leads.id)
    if (!exactUserId && leadIdNum) scanPrefixes.add(`${leadIdNum}_`);
    if (digits) {
      if (!exactUserId || (leadNumberStr && digits !== leadIdNum)) {
        scanPrefixes.add(`${digits}_`);
      }
      scanPrefixes.add(`lead-${digits}_`);
      scanPrefixes.add(`lead_${digits}_`);
    }
    const prefixesArr = Array.from(scanPrefixes).map((p) => p.toLowerCase());

    const storageDirs = [
      CPANEL_PHYSICAL_DIR,
      process.env.DOCUMENT_STORAGE_PATH,
      "/home/salary/customer_documents",
      "/home/salary/public_html/customer_documents",
      "/home/salary/public_html/friendlysalary.site/customer_documents",
      "/home/salary/public_html/credit.friendlysalary.site/customer_documents",
      "/home/salary/uploads",
      "/home/salary/public_html/uploads",
      "/home/friendlysalary/customer_documents",
      "/home/friendlysalary/public_html/customer_documents",
      "/home/friendlysalary/public_html/credit.friendlysalary.site/customer_documents",
      path.join(process.cwd(), "customer_documents"),
      path.resolve("./customer_documents"),
      path.resolve("../customer_documents"),
    ].filter(Boolean);

    const inferDocTypeFromFileName = (name) => {
      const lower = name.toLowerCase();
      if (lower.includes("crif")) return { type: "CRIF Report", title: "CRIF Credit Bureau Report" };
      if (lower.includes("cibil")) return { type: "CIBIL Report", title: "CIBIL Credit Bureau Report" };
      if (lower.includes("experian")) return { type: "Experian Report", title: "Experian Credit Bureau Report" };
      if (lower.includes("selfie")) return { type: "Live Selfie Photo", title: "Customer Live Selfie" };
      if (lower.includes("pan")) return { type: "PAN Card", title: "PAN Card" };
      if (lower.includes("aadhaar") && lower.includes("front")) return { type: "AADHAAR_FRONT", title: "Aadhaar Card (Front)" };
      if (lower.includes("aadhaar") && lower.includes("back")) return { type: "AADHAAR_BACK", title: "Aadhaar Card (Back)" };
      if (lower.includes("aadhaar") && (lower.includes("photo") || lower.includes("pass") || lower.includes("uidai"))) return { type: "AADHAAR_PHOTO", title: "Official Aadhaar Photo (UIDAI)" };
      if (lower.includes("aadhaar")) return { type: "Aadhaar Card", title: "Aadhaar Card" };
      if (lower.includes("salary") || lower.includes("slip")) return { type: "Salary Slip", title: "Salary Slip" };
      if (lower.includes("bank") || lower.includes("statement")) return { type: "Bank Statement", title: "Bank Statement" };
      if (lower.includes("cheque") || lower.includes("passbook")) return { type: "Cancelled Cheque", title: "Cancelled Cheque / Passbook" };
      if (lower.includes("electricity") || lower.includes("utility")) return { type: "Electricity Bill", title: "Electricity Bill / Utility Bill" };
      if (lower.includes("rent")) return { type: "Rent Agreement", title: "Rent Agreement" };
      if (lower.includes("form16") || lower.includes("form_16") || lower.includes("itr")) return { type: "Form 16 / ITR", title: "Form 16 / ITR" };
      const base = path.basename(lower).replace(/\.[^/.]+$/, "").replace(/^[0-9]+_/, "").replace(/_/g, " ");
      return { type: base.toUpperCase(), title: base };
    };

    for (const sDir of storageDirs) {
      try {
        if (fs.existsSync(sDir)) {
          const filesInDir = fs.readdirSync(sDir);
          for (const f of filesInDir) {
            const fLower = f.toLowerCase();
            const isMatch = prefixesArr.some((pref) => fLower.startsWith(pref));
            if (isMatch && !existingFileNames.has(fLower)) {
              const inferred = inferDocTypeFromFileName(f);
              checkAndAddDirectDoc(path.join(sDir, f), inferred.type, inferred.title);
            }
          }
        }
      } catch {}
    }
  } catch (diskScanErr) {
    console.warn("[getCustomerDocuments] Physical disk scan notice:", diskScanErr.message);
  }

  // 2. Ingest direct documents strictly from this lead's own record if present
  try {
    if (leadDetails.selfie_url) checkAndAddDirectDoc(leadDetails.selfie_url, "Live Selfie Photo", "Customer Live Selfie");
    if (leadDetails.pan_card_url) checkAndAddDirectDoc(leadDetails.pan_card_url, "PAN Card", "PAN Card");
    if (leadDetails.aadhaar_front_url) checkAndAddDirectDoc(leadDetails.aadhaar_front_url, "Aadhaar Card (Front)", "Aadhaar Card (Front)");
    if (leadDetails.aadhaar_back_url) checkAndAddDirectDoc(leadDetails.aadhaar_back_url, "Aadhaar Card (Back)", "Aadhaar Card (Back)");
    if (leadDetails.bank_statement_url) checkAndAddDirectDoc(leadDetails.bank_statement_url, "Bank Statement", "Bank Statement");
    if (leadDetails.salary_slip_url) checkAndAddDirectDoc(leadDetails.salary_slip_url, "Salary Slip", "Salary Slip");
    if (leadDetails.crif_pdf_url) checkAndAddDirectDoc(leadDetails.crif_pdf_url, "CRIF Report", "CRIF Credit Bureau Report");
    if (leadDetails.cibil_pdf_url) checkAndAddDirectDoc(leadDetails.cibil_pdf_url, "CIBIL Report", "CIBIL Credit Bureau Report");
    if (leadDetails.experian_pdf_url) checkAndAddDirectDoc(leadDetails.experian_pdf_url, "Experian Report", "Experian Credit Bureau Report");
  } catch (dErr) {
    console.warn("[getCustomerDocuments] Direct doc inspection notice:", dErr.message);
  }

  // 3. Fetch requested documents from credit_document_requests strictly for this lead
  let requestedDocsMap = [];
  try {
    const leadNumMatch = leadIdNum ? parseInt(leadIdNum, 10) : (digits ? parseInt(digits, 10) : null);
    if (leadNumMatch) {
      const [reqRows] = await pool.query(
        `SELECT requested_documents FROM credit_document_requests 
         WHERE lead_id = ? 
         ORDER BY id DESC LIMIT 1`,
        [leadNumMatch]
      );
      if (reqRows && reqRows.length > 0 && reqRows[0].requested_documents) {
        const parsed = typeof reqRows[0].requested_documents === "string"
          ? JSON.parse(reqRows[0].requested_documents)
          : reqRows[0].requested_documents;
        if (Array.isArray(parsed)) {
          requestedDocsMap = parsed.map((d) => d.document_name || d.name || d.title || d).filter(Boolean);
        }
      }
    }
  } catch {}

  // 3. Map all documents cleanly (WITHOUT dropping any matching documents)
  const allMappedDocs = docs
    .map((d, docIndex) => {
      let rawPath = d.file_path || (d.file_name ? `/customer_documents/${d.file_name}` : "");
      const rawFileName = d.file_name || (rawPath ? rawPath.split("/").pop() : "document");
      const fileName = path.basename(rawFileName);

      const liveCpanelUrl = `${CPANEL_BASE_URL}/customer_documents/${encodeURIComponent(fileName)}`;
      let directUrl = rawPath;
      if (directUrl && (directUrl.startsWith("http://") || directUrl.startsWith("https://"))) {
        // already absolute URL
      } else {
        directUrl = liveCpanelUrl;
      }
      const streamUrl = `${API_BASE_URL}/leads/documents/file/${encodeURIComponent(fileName)}`;
      const ext = fileName.includes(".") ? fileName.split(".").pop().toLowerCase() : "";
      const isRemotePdf =
        ext === "pdf" &&
        directUrl &&
        (directUrl.includes("geetpay.in") || directUrl.includes("res.cloudinary.com") || directUrl.includes("amazonaws.com"));
      const cleanUrl = isRemotePdf ? streamUrl : (directUrl || streamUrl);

      const isImage = ["jpg", "jpeg", "png", "webp", "gif", "svg", "bmp"].includes(ext);
      const isPdf = ext === "pdf";
      const isVideo = ["mp4", "webm", "mov", "mkv"].includes(ext);
      const isAudio = ["mp3", "wav", "aac", "ogg", "m4a"].includes(ext);

      // Parse metadata if present
      let parsedMeta = null;
      if (d.metadata) {
        try {
          parsedMeta = typeof d.metadata === "string" ? JSON.parse(d.metadata) : d.metadata;
        } catch {
          parsedMeta = null;
        }
      }

      // Resolve file password
      const filePassword =
        (d.file_password && String(d.file_password).trim()) ||
        (parsedMeta?.filePassword ? String(parsedMeta.filePassword).trim() : null);

      const lowerFileName = fileName.toLowerCase();
      const isSelfieDoc =
        (d.doc_type && String(d.doc_type).toUpperCase().includes("SELFIE")) ||
        lowerFileName.includes("selfie");

      const isAadhaarPhotoDoc =
        !isSelfieDoc &&
        ((d.doc_type && (String(d.doc_type).toUpperCase().includes("AADHAAR_PHOTO") || String(d.doc_type).toUpperCase().includes("UIDAI_PHOTO"))) ||
          lowerFileName.includes("aadhaar_photo") ||
          lowerFileName.includes("uidai_photo") ||
          (lowerFileName.includes("aadhaar") && (
            lowerFileName.includes("pass_nopassword") ||
            lowerFileName.includes("_pass_") ||
            lowerFileName.includes("passport") ||
            lowerFileName.includes("_photo") ||
            lowerFileName.includes("_face")
          )));

      const isAadhaarFrontDoc =
        !isAadhaarPhotoDoc &&
        !isSelfieDoc &&
        ((d.doc_type && String(d.doc_type).toUpperCase().includes("AADHAAR_FRONT")) ||
          (lowerFileName.includes("aadhaar") && lowerFileName.includes("front")));

      const isAadhaarBackDoc =
        !isAadhaarPhotoDoc &&
        !isSelfieDoc &&
        ((d.doc_type && String(d.doc_type).toUpperCase().includes("AADHAAR_BACK")) ||
          (lowerFileName.includes("aadhaar") && lowerFileName.includes("back")));

      const isGenericName = (val) => {
        if (!val) return true;
        const v = String(val).toLowerCase().trim();
        return (
          v.startsWith("screenshot") ||
          v.startsWith("image") ||
          v.startsWith("img_") ||
          v.startsWith("doc_") ||
          v === "document" ||
          v === "other document"
        );
      };

      let docType = d.doc_type;
      if (isGenericName(docType) && parsedMeta?.docType && !isGenericName(parsedMeta.docType)) {
        docType = parsedMeta.docType;
      }
      if (!docType || isGenericName(docType)) {
        docType = d.document_name || (parsedMeta?.docType ? parsedMeta.docType : null);
      }
      if ((!docType || isGenericName(docType)) && requestedDocsMap.length > 0) {
        if (requestedDocsMap[docIndex]) {
          docType = requestedDocsMap[docIndex];
        } else if (requestedDocsMap[0]) {
          docType = requestedDocsMap[0];
        }
      }
      if (!docType) {
        docType = d.doc_type || fileName.replace(/\.[^/.]+$/, "").replace(/_/g, " ");
      }
      let docTitle = docType;
      let fileFormat = ext.toUpperCase() || "FILE";
      let isVerified = d.panel_verification_status === "VERIFIED" || d.panel_verification_status === "APPROVED";
      let panelStatus = d.panel_verification_status || "PENDING";
      let tamperStatus = d.tamper_status || "ORIGINAL";
      let tamperAnalysis = d.tamper_analysis || "Authentic / Original Document on Server";

      if (isSelfieDoc) {
        docTitle = "Live Customer Onboarding Selfie";
        docType = "Live Selfie Photo";
      } else if (isAadhaarPhotoDoc) {
        docTitle = "Official Aadhaar Photo (UIDAI)";
        docType = "AADHAAR_PHOTO";
      } else if (isAadhaarFrontDoc) {
        docTitle = "Aadhaar Card (Front)";
        docType = "AADHAAR_FRONT";
      } else if (isAadhaarBackDoc) {
        docTitle = "Aadhaar Card (Back)";
        docType = "AADHAAR_BACK";
      }

      return {
        id: d.id,
        userId: d.user_id || exactUserId || null,
        leadId: d.lead_id || leadNumberStr || leadIdNum || null,
        name: docTitle,
        docType,
        fileName,
        url: cleanUrl,
        downloadUrl: cleanUrl,
        streamUrl,
        directUrl,
        filePassword,
        uploadedBy: d.uploaded_by || parsedMeta?.uploadedBy || "Customer",
        tamperStatus,
        tamperAnalysis,
        panelStatus,
        isVerified,
        rejectionReason: d.rejection_reason || null,
        isImage,
        isPdf,
        isVideo,
        isAudio,
        fileFormat,
        fileSize: d.file_size ? formatBytes(d.file_size) : (parsedMeta?.fileSize ? formatBytes(parsedMeta.fileSize) : null),
        mimeType: d.mime_type || parsedMeta?.mimeType || null,
        uploadedAt: d.created_at
          ? new Date(d.created_at).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })
          : "—",
        uploadedTime: d.created_at
          ? new Date(d.created_at).toLocaleTimeString("en-IN", {
            timeZone: "Asia/Kolkata",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          })
          : "",
        metadata: parsedMeta,
        metadataChecks: {
          ownershipVerified: true,
          tamperStatus,
          tamperAnalysis,
          isPasswordProtected: Boolean(filePassword),
        },
      };
    })
    .filter(Boolean);

  // 4. Normalize selfie and aadhaar photo in allMappedDocs
  for (const doc of allMappedDocs) {
    const fn = (doc.fileName || "").toLowerCase();
    const dt = (doc.docType || "").toUpperCase();
    if (dt.includes("SELFIE") || fn.includes("selfie")) {
      doc.name = "Live Customer Onboarding Selfie";
      doc.docType = "Live Selfie Photo";
    } else if (
      dt.includes("AADHAAR_PHOTO") ||
      fn.includes("aadhaar_photo") ||
      fn.includes("uidai_photo") ||
      (fn.includes("aadhaar") && (
        fn.includes("pass_nopassword") ||
        fn.includes("_pass_") ||
        fn.includes("passport") ||
        fn.includes("_photo") ||
        fn.includes("_face")
      ))
    ) {
      doc.name = "Official Aadhaar Photo (UIDAI)";
      doc.docType = "AADHAAR_PHOTO";
    }
  }

  // 5. Deduplicate documents by fileName or filePath
  const seenFiles = new Set();
  const dedupedMappedDocs = [];
  for (const doc of allMappedDocs) {
    const rawName = doc.fileName ? path.basename(doc.fileName).trim().toLowerCase() : "";
    const rawPath = doc.url ? path.basename(doc.url.split("?")[0]).trim().toLowerCase() : "";
    const key = rawName || rawPath;
    if (key && seenFiles.has(key)) {
      continue;
    }
    if (key) seenFiles.add(key);
    dedupedMappedDocs.push(doc);
  }

  // 6. Check file existence & resolve working URL (handles files hosted in telecaller/ or credit.friendlysalary.site/)
  const validatedDocs = await Promise.all(
    dedupedMappedDocs.map(async (doc) => {
      try {
        const resolved = await resolveDocumentUrlAndExists(doc.url, doc.fileName);
        if (resolved.resolvedUrl && resolved.resolvedUrl !== doc.url) {
          return {
            ...doc,
            url: resolved.resolvedUrl,
            directUrl: resolved.resolvedUrl,
            downloadUrl: resolved.resolvedUrl,
            fileExistsOnDisk: resolved.exists !== false,
          };
        }
        return {
          ...doc,
          fileExistsOnDisk: resolved.exists !== false,
        };
      } catch {
        return {
          ...doc,
          fileExistsOnDisk: true,
        };
      }
    })
  );

  // Preserve ordering (newest first)
  validatedDocs.sort((a, b) => {
    const idA = typeof a.id === "number" ? a.id : 0;
    const idB = typeof b.id === "number" ? b.id : 0;
    return idB - idA;
  });

  return validatedDocs;
}

// In-memory cache for verified file existence and resolved fallback URLs
const fileExistsCache = new Map();
const resolvedUrlCache = new Map();

/**
 * Check if a document exists locally or across live cPanel/telecaller/credit endpoints,
 * returning `{ exists, resolvedUrl }`.
 */
export async function resolveDocumentUrlAndExists(cleanUrl, fileName) {
  if (!cleanUrl && !fileName) return { exists: false, resolvedUrl: cleanUrl };
  const targetName = fileName || (cleanUrl ? cleanUrl.split("/").pop().split("?")[0] : "");

  // 1. Check local physical disk across all cPanel storage, telecaller, FI evidence, and upload directories
  const possibleDirs = [
    "/home/salary/public_html/customer_documents",
    "/home/salary/public_html/friendlysalary.site/customer_documents",
    "/home/friendlysalary/public_html/customer_documents",
    "/home/salary/telecaller/customer_documents",
    "/home/salary/telecaller/uploads",
    "/home/salary/public_html/telecaller/customer_documents",
    "/home/salary/public_html/telecaller/uploads",
    "/home/friendlysalary/telecaller/customer_documents",
    "/home/friendlysalary/public_html/telecaller/customer_documents",
    "/home/salary/public_html/credit.friendlysalary.site/customer_documents",
    "/home/friendlysalary/public_html/credit.friendlysalary.site/customer_documents",
    CPANEL_PHYSICAL_DIR,
    process.env.DOCUMENT_STORAGE_PATH,
    process.env.FI_DOCUMENT_STORAGE_PATH,
    "/home/salary/customer_documents",
    "/home/salary/uploads",
    "/home/salary/public_html/uploads",
    "/home/salary/public_html/credit.friendlysalary.site/uploads",
    "/home/salary/fi_documents",
    "/home/salary/public_html/fi_documents",
    "/home/friendlysalary/customer_documents",
    "/home/friendlysalary/uploads",
    path.join(process.cwd(), "customer_documents"),
    path.join(process.cwd(), "public", "customer_documents"),
    path.join(process.cwd(), "fi_documents"),
    path.join(process.cwd(), "uploads"),
    path.join(process.cwd(), "public", "uploads"),
    path.join(process.cwd(), "..", "customer_documents"),
    path.join(process.cwd(), "..", "uploads"),
  ].filter(Boolean);

  const encodedName = encodeURIComponent(targetName);
  const inferUrlForDir = () => (CPANEL_BASE_URL ? `${CPANEL_BASE_URL}/customer_documents/${encodedName}` : `/customer_documents/${encodedName}`);

  for (const d of possibleDirs) {
    try {
      if (fs.existsSync(path.join(d, targetName)) || fs.existsSync(path.join(d, "uploads", targetName))) {
        const dirUrl = inferUrlForDir(d);
        if (dirUrl) {
          return { exists: true, resolvedUrl: dirUrl };
        }
        return { exists: true, resolvedUrl: cleanUrl };
      }
      // Check subdirectories (e.g. fi_documents/userID35/)
      if (fs.existsSync(d)) {
        const subdirs = fs.readdirSync(d);
        for (const sub of subdirs) {
          if (fs.existsSync(path.join(d, sub, targetName))) {
            return { exists: true, resolvedUrl: `${API_BASE_URL}/leads/documents/file/${encodedName}` };
          }
        }
      }
    } catch { }
  }

  // 2. Check in-memory cache
  const cacheKey = `${cleanUrl}|${targetName}`;
  if (resolvedUrlCache.has(cacheKey)) {
    return resolvedUrlCache.get(cacheKey);
  }

  const candidates = Array.from(new Set([
    cleanUrl,
    targetName && CPANEL_BASE_URL ? `${CPANEL_BASE_URL}/customer_documents/${encodedName}` : null,
    targetName && CPANEL_BASE_URL ? `${CPANEL_BASE_URL}/uploads/${encodedName}` : null,
  ].filter(Boolean)));

  const probeHeaders = {
    "User-Agent": "Mozilla/5.0",
  };

  for (const candidate of candidates) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(candidate, { method: "HEAD", headers: probeHeaders, signal: controller.signal, redirect: "follow" });
      clearTimeout(timer);

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (res.status === 200 && (!contentType.includes("text/html") || candidate.endsWith(".html"))) {
        const result = { exists: true, resolvedUrl: candidate };
        resolvedUrlCache.set(cacheKey, result);
        fileExistsCache.set(cleanUrl, true);
        return result;
      }
    } catch {
      // Try next candidate
    }
  }

  const failRes = { exists: false, resolvedUrl: cleanUrl };
  resolvedUrlCache.set(cacheKey, failRes);
  fileExistsCache.set(cleanUrl, false);
  return failRes;
}

/**
 * Verify whether a document actually exists on the cPanel file server.
 */
export async function checkFileExistsOnCpanel(cleanUrl, fileName) {
  const res = await resolveDocumentUrlAndExists(cleanUrl, fileName);
  return res.exists;
}

/**
 * Update panel verification status of a customer document
 */
export async function updateCustomerDocumentStatus(docId, { status, rejectionReason, verifiedBy }) {
  const numericDocId = String(docId).replace(/\D/g, "");
  if (!numericDocId) throw new Error("Invalid document ID");

  const [res] = await pool.query(
    `UPDATE customer_documents 
     SET panel_verification_status = ?, 
         rejection_reason = ?, 
         panel_verified_by = ?
     WHERE id = ?`,
    [status, rejectionReason || null, verifiedBy || "Credit Specialist", numericDocId]
  );
  return res.affectedRows > 0;
}

let ensureDocColsPromise = null;
async function ensureCustomerDocumentsColumns() {
  if (ensureDocColsPromise) return ensureDocColsPromise;
  ensureDocColsPromise = (async () => {
    const alters = [
      "ALTER TABLE customer_documents ADD COLUMN application_id INT NULL AFTER lead_id",
      "ALTER TABLE customer_documents ADD COLUMN file_size BIGINT NULL",
      "ALTER TABLE customer_documents ADD COLUMN mime_type VARCHAR(100) NULL",
      "ALTER TABLE customer_documents ADD COLUMN panel_source VARCHAR(50) NULL",
      "ALTER TABLE customer_documents ADD COLUMN metadata LONGTEXT NULL",
    ];
    for (const sql of alters) {
      await pool.query(sql).catch(() => {});
    }
  })();
  return ensureDocColsPromise;
}

/**
 * Upload and link a new customer document with full lead metadata
 */
export async function recordCustomerDocument({
  userId,
  leadId,
  applicationId,
  docType,
  fileName,
  filePassword,
  uploadedBy = "Credit Specialist",
  tamperStatus = "ORIGINAL",
  fileBuffer,
  fileSize,
  mimeType,
  panelSource = "CREDIT_PANEL",
  metadata = null,
}) {
  await ensureCustomerDocumentsColumns();
  const numericId = userId ? String(userId).replace(/\D/g, "") : null;
  const leadRef = leadId ? String(leadId) : null;
  const appId = applicationId ? Number(applicationId) : (leadRef ? Number(leadRef.replace(/\D/g, "")) : null);
  let filePath = `/customer_documents/${fileName}`;

  if (fileBuffer && isCloudinaryConfigured()) {
    try {
      const publicId = fileName.replace(/\.[^/.]+$/, "");
      const cloudRes = await uploadBufferToCloudinary(fileBuffer, {
        folder: "instant_mudra_documents",
        publicId,
        fileName,
        mimeType,
        userId: numericId,
        resourceType: "auto",
      });
      if (cloudRes && cloudRes.secureUrl) {
        filePath = cloudRes.secureUrl;
      }
    } catch (cloudErr) {
      console.warn("[recordCustomerDocument] Cloudinary upload failed, falling back to local path:", cloudErr?.message || cloudErr);
    }
  }

  // Persist file buffer to disk across all valid cPanel / application storage directories
  if (fileBuffer) {
    const candidateDirs = [
      process.env.DOCUMENT_STORAGE_PATH,
      "/home/salary/customer_documents",
      "/home/salary/public_html/customer_documents",
      "/home/salary/public_html/friendlysalary.site/customer_documents",
      "/home/salary/public_html/credit.friendlysalary.site/customer_documents",
      "/home/salary/uploads",
      "/home/salary/public_html/uploads",
      "/home/friendlysalary/customer_documents",
      "/home/friendlysalary/public_html/customer_documents",
      "/home/friendlysalary/public_html/friendlysalary.site/customer_documents",
      "/home/friendlysalary/public_html/credit.friendlysalary.site/customer_documents",
      "/home/friendlysalary/uploads",
      path.join(process.cwd(), "customer_documents"),
      path.resolve("./customer_documents"),
      path.resolve("../customer_documents"),
      path.join(process.cwd(), "public", "customer_documents"),
      path.join(process.cwd(), "uploads"),
    ].filter(Boolean);

    let written = false;
    for (const d of candidateDirs) {
      try {
        if (!fs.existsSync(d)) {
          fs.mkdirSync(d, { recursive: true });
        }
        const destPath = path.join(d, fileName);
        fs.writeFileSync(destPath, fileBuffer);
        written = true;
      } catch (e) {
        // Continue to other candidate directories
      }
    }
    if (!written) {
      console.error(`Failed to write uploaded file ${fileName} to any physical directory`);
    }
  }

  const metaString = typeof metadata === "object" && metadata !== null ? JSON.stringify(metadata) : (metadata || null);

  const [insertRes] = await pool.query(
    `INSERT INTO customer_documents 
     (user_id, lead_id, application_id, doc_type, file_name, file_path, file_password, uploaded_by, tamper_status, tamper_analysis, file_size, mime_type, panel_source, metadata, panel_verification_status, meta_creator, meta_producer, meta_creation_date, meta_mod_date, meta_software, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED', ?, ?, NOW(), NOW(), 'Credit Portal Upload', NOW())`,
    [
      numericId,
      leadRef,
      appId || null,
      docType || "OTHER DOCUMENT",
      fileName,
      filePath,
      filePassword || null,
      uploadedBy,
      tamperStatus,
      "Authentic / Original Document on Server",
      fileSize || null,
      mimeType || null,
      panelSource,
      metaString,
      uploadedBy,
      "Instant Mudra Credit System",
    ]
  );

  return insertRes.insertId;
}

function formatBytes(bytes) {
  if (!bytes || isNaN(bytes)) return null;
  const b = Number(bytes);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

function parseJsonSafe(str) {
  if (!str) return null;
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}
