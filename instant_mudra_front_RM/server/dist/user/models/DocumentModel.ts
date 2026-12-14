import db from '../../config/db';
import { FileStorageService, formatDocTypeTitle } from '../../services/fileStorageService';

export class DocumentModel {
  static async saveDocument(data: any): Promise<any> {
    const pool = db as any;
    const cleanUserId = String(data.customerId || data.userId || '0').replace(/\D/g, '') || String(data.customerId || data.userId);
    const leadId = data.leadId || `GP-LEAD-${cleanUserId}`;
    const docType = data.documentType || data.docType || 'OTHER';
    const fileName = data.storedFilename || data.fileName || data.file_name;
    const filePath = data.storagePath || data.filePath || data.url || `/customer_documents/${fileName}`;
    const filePassword = data.filePassword || null;
    const uploadedBy = data.uploadedBy || 'Customer';
    const verificationStatus = data.verificationStatus || 'VERIFIED';

    try {
      const [res] = await pool.query(
        `INSERT INTO customer_documents (
          user_id, lead_id, doc_type, file_name, file_path, file_password,
          uploaded_by, panel_verification_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [cleanUserId, leadId, docType, fileName, filePath, filePassword, uploadedBy, verificationStatus]
      );
      return res;
    } catch (err: any) {
      console.warn('[DocumentModel] DB insert note:', err?.message);
      return null;
    }
  }

  static async getDocumentsByCustomerId(customerId: string | number, applicationId?: any): Promise<any[]> {
    return this.getDocuments(customerId, applicationId);
  }

  static async getDocumentById(docId: string | number): Promise<any> {
    const pool = db as any;
    try {
      const [rows] = await pool.query(
        'SELECT * FROM customer_documents WHERE id = ? OR file_name = ? OR file_path LIKE ? LIMIT 1',
        [docId, docId, `%${docId}%`]
      );
      if (Array.isArray(rows) && rows.length > 0) {
        return rows[0];
      }
    } catch (_) {}
    return null;
  }

  static async getDocuments(userId: string | number, applicationId?: any): Promise<any[]> {
    if (!userId && !applicationId) return [];

    const rawInput = String(userId || applicationId || '').trim();
    const cleanUserId = String(userId || '').replace(/\D/g, '').trim();
    const pool = db as any;

    // 1. Resolve exact customer user_id and lead_number
    let resolvedUserId: number | null = /^\d+$/.test(cleanUserId) && cleanUserId !== '0' ? parseInt(cleanUserId, 10) : null;
    let resolvedLeadNum: string | null = null;
    let resolvedLeadId: number | null = null;

    try {
      const checkVal = resolvedUserId || rawInput;
      const [leadRows] = await pool.query(
        `SELECT id, user_id, lead_number 
         FROM leads 
         WHERE id = ? OR user_id = ? OR lead_number = ? OR lead_number = ?
         LIMIT 1`,
        [checkVal, checkVal, rawInput, applicationId || '']
      );
      if (Array.isArray(leadRows) && leadRows.length > 0) {
        const l = leadRows[0];
        if (l.user_id) resolvedUserId = Number(l.user_id);
        else if (l.id && !resolvedUserId) resolvedUserId = Number(l.id);
        resolvedLeadNum = l.lead_number || null;
        resolvedLeadId = l.id ? Number(l.id) : null;
      }
    } catch (_) {}

    if (!resolvedUserId) {
      try {
        const [userRows] = await pool.query('SELECT id FROM users WHERE id = ? LIMIT 1', [rawInput]);
        if (Array.isArray(userRows) && userRows.length > 0) {
          resolvedUserId = Number(userRows[0].id);
        }
      } catch (_) {}
    }

    // 2. Strict exact match candidates only (NEVER fuzzy LIKE on lead_id)
    const exactUserIds: number[] = [];
    if (resolvedUserId) exactUserIds.push(resolvedUserId);
    if (/^\d+$/.test(cleanUserId) && cleanUserId !== '0') {
      const n = parseInt(cleanUserId, 10);
      if (!exactUserIds.includes(n)) exactUserIds.push(n);
    }

    const exactLeadIds: string[] = [];
    if (resolvedUserId) {
      exactLeadIds.push(`GP-LEAD-${resolvedUserId}`);
      exactLeadIds.push(`LEAD-${resolvedUserId}`);
      exactLeadIds.push(`FL-LEAD-${resolvedUserId}`);
      exactLeadIds.push(String(resolvedUserId));
    }
    if (resolvedLeadNum && !exactLeadIds.includes(resolvedLeadNum)) {
      exactLeadIds.push(resolvedLeadNum);
    }
    if (resolvedLeadId && !exactLeadIds.includes(String(resolvedLeadId))) {
      exactLeadIds.push(String(resolvedLeadId));
    }
    if (applicationId) {
      const aStr = String(applicationId).trim();
      if (aStr && !exactLeadIds.includes(aStr) && !/^\d+$/.test(aStr)) {
        exactLeadIds.push(aStr);
      }
    }

    let dbDocs: any[] = [];
    try {
      const whereParts: string[] = [];
      const queryParams: any[] = [];

      if (exactUserIds.length > 0) {
        const uPlaceholders = exactUserIds.map(() => '?').join(',');
        whereParts.push(`user_id IN (${uPlaceholders})`);
        queryParams.push(...exactUserIds);
      }

      if (exactLeadIds.length > 0) {
        const lPlaceholders = exactLeadIds.map(() => '?').join(',');
        if (exactUserIds.length > 0) {
          const uPlaceholders = exactUserIds.map(() => '?').join(',');
          whereParts.push(`(lead_id IN (${lPlaceholders}) AND (user_id IS NULL OR user_id IN (${uPlaceholders})))`);
          queryParams.push(...exactLeadIds, ...exactUserIds);
        } else {
          whereParts.push(`lead_id IN (${lPlaceholders})`);
          queryParams.push(...exactLeadIds);
        }
      }

      if (whereParts.length > 0) {
        const [rows] = await pool.query(
          `SELECT * FROM customer_documents 
           WHERE ${whereParts.join(' OR ')}
           ORDER BY id DESC`,
          queryParams
        );
        if (Array.isArray(rows)) {
          dbDocs = rows;
        }
      }
    } catch (e: any) {
      console.warn('[DocumentModel] getDocuments db query note:', e?.message);
    }

    // Strict in-memory isolation check: reject any document recorded under a different user
    if (exactUserIds.length > 0) {
      dbDocs = dbDocs.filter(d => {
        if (!d.user_id) return true;
        return exactUserIds.includes(Number(d.user_id));
      });
    }

    const mergedList: any[] = [];
    const seenFileNames = new Set<string>();

    for (const d of dbDocs) {
      const fn = d.file_name || d.fileName || '';
      if (fn) seenFileNames.add(fn.toLowerCase());
      const rawType = d.doc_type || d.docType || d.document_type || '';
      const resolvedType = formatDocTypeTitle(rawType, fn);
      const filePath = d.file_path || d.filePath || (fn ? `/customer_documents/${fn}` : '');
      mergedList.push({
        id: d.id,
        docId: `CD-${d.id}`,
        leadId: d.lead_id || (resolvedUserId ? `GP-LEAD-${resolvedUserId}` : `GP-LEAD-${cleanUserId}`),
        userId: d.user_id || resolvedUserId || cleanUserId,
        docType: resolvedType,
        doc_type: resolvedType,
        type: resolvedType,
        fileName: fn,
        file_name: fn,
        name: fn,
        filePath: filePath,
        file_path: filePath,
        path: filePath,
        url: filePath,
        filePassword: d.file_password || d.filePassword || null,
        uploadedBy: d.uploaded_by || d.uploadedBy || (resolvedType.includes('UIDAI') ? 'UIDAI' : 'Customer'),
        uploadedOn: d.created_at ? new Date(d.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—',
        status: d.panel_verification_status || 'VERIFIED',
        panelVerificationStatus: d.panel_verification_status || 'VERIFIED',
        verifiedBy: d.verified_by || d.panel_verified_by || (resolvedType.includes('UIDAI') ? 'UIDAI Verified' : 'System'),
        rejectionReason: d.rejection_reason || null,
        createdAt: d.created_at
      });
    }

    // If genuine records exist in MySQL customer_documents, return ONLY those records
    if (mergedList.length > 0) {
      return mergedList;
    }

    // Fallback only if no database records exist at all (strict user ID disk scan)
    const diskIds = exactUserIds.length > 0 ? exactUserIds.map(String) : (cleanUserId && cleanUserId !== '0' ? [cleanUserId] : []);
    if (diskIds.length > 0) {
      const diskDocs = await FileStorageService.listCustomerDocuments(diskIds);
      for (const diskDoc of diskDocs) {
        const fn = diskDoc.fileName || diskDoc.file_name || '';
        if (fn && !seenFileNames.has(fn.toLowerCase())) {
          seenFileNames.add(fn.toLowerCase());
          const resolvedType = formatDocTypeTitle(diskDoc.docType, fn);
          mergedList.push({
            ...diskDoc,
            docType: resolvedType,
            doc_type: resolvedType,
            type: resolvedType
          });
        }
      }
    }

    return mergedList;
  }

  static async verifyDocument(docId: string | number, verifiedBy: any, status: string, remarks?: string | null, fileName?: string): Promise<void> {
    const targetStatus = (status || 'VERIFIED').toUpperCase();

    // 1. Save directly to cPanel disk storage (doc_verifications.json)
    if (fileName) {
      FileStorageService.saveDocumentVerification(fileName, targetStatus, verifiedBy, remarks);
    }
    if (docId) {
      FileStorageService.saveDocumentVerification(String(docId), targetStatus, verifiedBy, remarks);
    }

    // 2. Safe non-blocking update to database table if available
    const pool = db as any;
    try {
      if (typeof docId === 'number' || (typeof docId === 'string' && /^\d+$/.test(docId))) {
        await pool.query(
          `UPDATE customer_documents 
           SET panel_verification_status = ?, verified_by = ?, panel_verified_by = ?, rejection_reason = ? 
           WHERE id = ?`,
          [targetStatus, verifiedBy, verifiedBy, targetStatus === 'REJECTED' ? remarks : null, docId]
        );
      } else if (fileName) {
        await pool.query(
          `UPDATE customer_documents 
           SET panel_verification_status = ?, verified_by = ?, panel_verified_by = ?, rejection_reason = ? 
           WHERE file_name = ? OR file_path LIKE ?`,
          [targetStatus, verifiedBy, verifiedBy, targetStatus === 'REJECTED' ? remarks : null, fileName, `%${fileName}%`]
        );
      }
    } catch (e: any) {
      console.warn('[DocumentModel] verifyDocument DB update note:', e?.message);
    }
  }

  static async deleteDocument(docId: string | number, customerId?: string | number): Promise<void> {
    const pool = db as any;
    try {
      await pool.query('DELETE FROM customer_documents WHERE id = ?', [docId]);
      await pool.query('DELETE FROM panel_logs WHERE id = ?', [docId]);
    } catch (_) {}
  }

  static async saveCreditReport(
    userId: string | number,
    score: number | string | null,
    totalAccounts: number,
    activeAccounts: number,
    reportUrl: string,
    pdfPath: string,
    apiResponse: any
  ): Promise<void> {
    const pool = db as any;
    const cleanUserId = String(userId || '0').replace(/\D/g, '') || String(userId);
    const scoreVal = score !== null && score !== undefined && !isNaN(Number(score)) ? Number(score) : null;
    const respStr = typeof apiResponse === 'string' ? apiResponse : (apiResponse ? JSON.stringify(apiResponse) : null);
    const pdf = pdfPath || reportUrl || null;
    const repUrl = reportUrl || pdfPath || null;
    const total = totalAccounts || 0;
    const active = activeAccounts || 0;

    try {
      const [existing] = await pool.query(
        'SELECT id FROM credit_report_details WHERE user_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1',
        [cleanUserId, cleanUserId]
      );

      const numericLeadId = parseInt(String(cleanUserId).replace(/\D/g, ''), 10) || null;
      if (existing && existing.length > 0) {
        await pool.query(
          `UPDATE credit_report_details 
           SET score = COALESCE(?, score),
               cibil_score = COALESCE(?, cibil_score),
               total_accounts = COALESCE(?, total_accounts),
               active_accounts = COALESCE(?, active_accounts),
               report_url = COALESCE(?, report_url),
               cibil_pdf_url = COALESCE(?, cibil_pdf_url),
               report_pdf_path = COALESCE(?, report_pdf_path),
               report_data = COALESCE(?, report_data),
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [scoreVal, scoreVal, total, active, repUrl, pdf, pdf, respStr, existing[0].id]
        );
      } else {
        await pool.query(
          `INSERT INTO credit_report_details (
            user_id, lead_id, bureau, score, cibil_score,
            total_accounts, active_accounts, report_url, cibil_pdf_url, report_pdf_path, report_data
          ) VALUES (?, ?, 'CIBIL', ?, ?, ?, ?, ?, ?, ?, ?)`,
          [cleanUserId, numericLeadId, scoreVal, scoreVal, total, active, repUrl, pdf, pdf, respStr]
        );
      }

      if (scoreVal !== null || pdf) {
        await pool.query(
          'UPDATE leads SET cibil_score = COALESCE(?, cibil_score), cibil_pdf_url = COALESCE(?, cibil_pdf_url) WHERE user_id = ? OR id = ? OR lead_number = ?',
          [scoreVal, pdf, cleanUserId, cleanUserId, cleanUserId]
        );
      }

      // Automated Bureau Contact & Address Extraction Engine
      if (apiResponse) {
        try {
          const { BureauDataExtractor } = require('../../services/bureauDataExtractor');
          await BureauDataExtractor.extractAndStore({
            userId: cleanUserId,
            leadId: numericLeadId || cleanUserId,
            bureau: 'CIBIL',
            rawData: apiResponse,
            sourceStage: 'DOCUMENT_MODEL_SAVE'
          });
        } catch (extErr: any) {
          console.warn('[DocumentModel] BureauDataExtractor notice:', extErr?.message);
        }
      }
    } catch (err: any) {
      console.warn('[DocumentModel] saveCreditReport error:', err?.message);
    }
  }

  static async updateCreditReportAi(userId: string | number, aiData: Record<string, any> = {}): Promise<void> {
    const pool = db as any;
    const cleanUserId = String(userId || '0').replace(/\D/g, '') || String(userId);
    try {
      const [cols] = await pool.query('SHOW COLUMNS FROM credit_report_details');
      const validCols = new Set((cols || []).map((c: any) => c.Field));

      const fields: string[] = [];
      const values: any[] = [];
      for (const [key, val] of Object.entries(aiData)) {
        if (validCols.has(key)) {
          fields.push(`${key} = ?`);
          values.push(val);
        }
      }

      if (fields.length > 0) {
        const [existing] = await pool.query(
          'SELECT id FROM credit_report_details WHERE user_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1',
          [cleanUserId, cleanUserId]
        );
        if (existing && existing.length > 0) {
          values.push(existing[0].id);
          await pool.query(`UPDATE credit_report_details SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, values);
        } else {
          const numericLeadId = parseInt(String(cleanUserId).replace(/\D/g, ''), 10) || null;
          const insertObj: any = { user_id: cleanUserId, lead_id: numericLeadId, bureau: 'CIBIL', ...aiData };
          const insFields = Object.keys(insertObj).filter(k => validCols.has(k) || k === 'user_id' || k === 'lead_id');
          const placeholders = insFields.map(() => '?').join(', ');
          const insVals = insFields.map(k => insertObj[k]);
          await pool.query(`INSERT INTO credit_report_details (${insFields.join(', ')}) VALUES (${placeholders})`, insVals);
        }
      }
    } catch (err: any) {
      console.warn('[DocumentModel] updateCreditReportAi error:', err?.message);
    }
  }
}

export default DocumentModel;
