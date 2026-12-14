const { pool } = require('../config/db');

/**
 * Service to safely log Collection Manager and Collection Team activities
 * directly into the centralized `panel_logs` table.
 */

function extractClientIp(req) {
  if (!req) return null;
  const forwarded = req.headers ? (req.headers['x-forwarded-for'] || req.headers['x-real-ip']) : null;
  if (forwarded) {
    return String(forwarded).split(',')[0].trim();
  }
  return req.socket ? req.socket.remoteAddress : (req.ip || null);
}

function extractUserAgent(req) {
  if (!req || !req.headers) return null;
  return req.headers['user-agent'] || null;
}

function safeJson(data) {
  if (data === undefined || data === null) return null;
  if (typeof data === 'object') return data;
  if (typeof data === 'string') {
    try {
      return JSON.parse(data);
    } catch {
      return { info: data };
    }
  }
  return { value: data };
}

async function resolveLeadId(loanId, borrowerName = null, phone = null) {
  if (loanId) {
    const cleanId = String(loanId).trim();
    // 1. Try exact match in leads
    try {
      const [matchedLead] = await pool.query(
        'SELECT id FROM leads WHERE id = ? OR lead_number = ? OR loan_id = ? LIMIT 1',
        [cleanId, cleanId, cleanId]
      );
      if (matchedLead && matchedLead.length > 0) {
        return matchedLead[0].id;
      }
    } catch (_) {}

    // 2. Try match via loan_accounts
    try {
      const [loanMatch] = await pool.query(
        'SELECT borrower, phone FROM loan_accounts WHERE id = ? LIMIT 1',
        [cleanId]
      );
      if (loanMatch && loanMatch.length > 0) {
        if (!phone && loanMatch[0].phone) phone = loanMatch[0].phone;
        if (!borrowerName && loanMatch[0].borrower) borrowerName = loanMatch[0].borrower;
      }
    } catch (_) {}
  }

  // 3. Try match by phone in leads
  if (phone) {
    try {
      const cleanPhone = String(phone).replace(/\D/g, '').slice(-10);
      if (cleanPhone) {
        const [phoneLead] = await pool.query(
          'SELECT id FROM leads WHERE mobile LIKE ? OR mobile = ? LIMIT 1',
          [`%${cleanPhone}%`, cleanPhone]
        );
        if (phoneLead && phoneLead.length > 0) {
          return phoneLead[0].id;
        }
      }
    } catch (_) {}
  }

  // 4. Try match by borrowerName in leads
  if (borrowerName) {
    try {
      const cleanName = String(borrowerName).trim();
      if (cleanName) {
        const [nameLead] = await pool.query(
          'SELECT id FROM leads WHERE LOWER(TRIM(name)) = ? LIMIT 1',
          [cleanName.toLowerCase()]
        );
        if (nameLead && nameLead.length > 0) {
          return nameLead[0].id;
        }
      }
    } catch (_) {}
  }

  // 5. Try numeric extraction
  if (loanId) {
    const numericOnly = String(loanId).replace(/\D/g, '');
    if (numericOnly && Number(numericOnly) > 0) {
      try {
        const [checkLead] = await pool.query('SELECT id FROM leads WHERE id = ? LIMIT 1', [Number(numericOnly)]);
        if (checkLead && checkLead.length > 0) {
          return checkLead[0].id;
        }
      } catch (_) {}
    }
  }

  return null;
}

async function resolvePanelUserId(userId, email) {
  try {
    if (userId && Number(userId) > 0) {
      const [checkUser] = await pool.query('SELECT id FROM panel_users WHERE id = ? LIMIT 1', [Number(userId)]);
      if (checkUser && checkUser.length > 0) {
        return checkUser[0].id;
      }
    }

    if (email && String(email).trim() !== '') {
      const [checkEmail] = await pool.query('SELECT id FROM panel_users WHERE LOWER(TRIM(email)) = ? LIMIT 1', [String(email).toLowerCase().trim()]);
      if (checkEmail && checkEmail.length > 0) {
        return checkEmail[0].id;
      }
    }
  } catch (_) {}

  return null;
}

const CollectionAuditService = {
  /**
   * Core unified writer that dual-writes to:
   * 1. `collection_panel_logs` (Dedicated structured table matching credit/fcu/telecaller panel logs)
   * 2. `panel_logs` (Centralized table for legacy compatibility)
   */
  async recordLogEntry({
    leadId = null,
    loanId = null,
    panelUserId = null,
    userName = 'Collection Officer',
    userEmail = null,
    panelRole = 'Collection Officer',
    action,
    borrowerName = null,
    channel = 'call',
    outcome = 'reached',
    ptpDate = null,
    ptpAmount = null,
    waiverAmount = null,
    settlementAmount = null,
    oldStatus = null,
    newStatus = null,
    remarks = null,
    details = null,
    ip = null,
    userAgent = null,
  }) {
    const detailsObj = safeJson(details) || {};
    if (loanId && !detailsObj.loanId) detailsObj.loanId = loanId;
    if (borrowerName && !detailsObj.borrowerName) detailsObj.borrowerName = borrowerName;
    if (userEmail && !detailsObj.userEmail) detailsObj.userEmail = userEmail;
    if (userAgent && !detailsObj.userAgent) detailsObj.userAgent = userAgent;

    const actionStr = String(action || 'COLLECTION_ACTION').toUpperCase();
    const finalRemarks = remarks || `Collection action (${actionStr}) on loan ${loanId || ''}`.trim();

    // 1. Dual Write: collection_panel_logs (Dedicated Table)
    try {
      await pool.query(
        `INSERT INTO collection_panel_logs 
          (lead_id, loan_id, panel_user_id, user_name, user_email, panel_role, action, borrower_name, channel, outcome, ptp_date, ptp_amount, waiver_amount, settlement_amount, old_status, new_status, remarks, details, ip_address, user_agent, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          leadId || null,
          loanId || null,
          panelUserId || null,
          userName || 'Collection Officer',
          userEmail || null,
          panelRole || 'Collection Officer',
          actionStr,
          borrowerName || null,
          channel || 'call',
          outcome || 'reached',
          ptpDate || null,
          ptpAmount !== null && ptpAmount !== undefined ? Number(ptpAmount) : null,
          waiverAmount !== null && waiverAmount !== undefined ? Number(waiverAmount) : null,
          settlementAmount !== null && settlementAmount !== undefined ? Number(settlementAmount) : null,
          oldStatus || null,
          newStatus || null,
          finalRemarks,
          JSON.stringify(detailsObj),
          ip || null,
          userAgent || null,
        ]
      );
    } catch (cplErr) {
      console.warn('Notice [CollectionAuditService -> collection_panel_logs]:', cplErr.message);
    }

    // 2. Dual Write: panel_logs (Centralized Table for Backwards-Compatibility)
    try {
      await pool.query(
        `INSERT INTO panel_logs 
          (lead_id, panel_user_id, panel_name, user_name, action, old_status, new_status, remarks, details, ip_address, created_at)
         VALUES (?, ?, 'COLLECTION', ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          leadId || null,
          panelUserId || null,
          userName || 'Collection Officer',
          actionStr,
          oldStatus || null,
          newStatus || null,
          finalRemarks,
          JSON.stringify(detailsObj),
          ip || null,
        ]
      );
    } catch (plErr) {
      console.warn('Notice [CollectionAuditService -> panel_logs]:', plErr.message);
    }
  },

  /**
   * Log an action performed by a Collection Manager
   */
  async logManagerActivity({
    managerId = null,
    managerName = 'Collection Manager',
    managerEmail = null,
    actionType,
    loanId = null,
    borrowerName = null,
    description = null,
    details = null,
    oldStatus = null,
    newStatus = null,
    req = null,
  }) {
    try {
      const ip = extractClientIp(req);
      const userAgent = extractUserAgent(req);
      const leadId = await resolveLeadId(loanId, borrowerName);
      const panelUserId = await resolvePanelUserId(managerId, managerEmail || 'manager@friendlysalary.com');

      const detailsObj = safeJson(details) || {};
      const channel = detailsObj.channel || (actionType === 'ASSIGN_FIELD_VISIT' ? 'field_visit' : 'portal');
      const outcome = detailsObj.outcome || 'manager_approved';

      await this.recordLogEntry({
        leadId,
        loanId,
        panelUserId,
        userName: managerName || 'Collection Manager',
        userEmail: managerEmail,
        panelRole: 'Collection Manager',
        action: actionType || 'COLLECTION_MANAGER_ACTION',
        borrowerName,
        channel,
        outcome,
        ptpDate: detailsObj.ptpDate || null,
        ptpAmount: detailsObj.ptpAmount || null,
        waiverAmount: detailsObj.waiverAmount || detailsObj.waiver_amount || null,
        settlementAmount: detailsObj.settlementAmount || detailsObj.settlement_amount || null,
        oldStatus,
        newStatus,
        remarks: description,
        details: detailsObj,
        ip,
        userAgent,
      });
    } catch (err) {
      console.warn('Notice [CollectionAuditService.logManagerActivity]:', err.message);
    }
  },

  /**
   * Log an action performed by a Collection Team Member
   */
  async logTeamActivity({
    memberId = null,
    memberName = 'Collection Executive',
    memberEmail = null,
    actionType,
    loanId = null,
    borrowerName = null,
    description = null,
    details = null,
    oldStatus = null,
    newStatus = null,
    req = null,
  }) {
    try {
      const ip = extractClientIp(req);
      const userAgent = extractUserAgent(req);
      const leadId = await resolveLeadId(loanId, borrowerName);
      const panelUserId = await resolvePanelUserId(memberId, memberEmail || 'team@friendlysalary.com');

      const detailsObj = safeJson(details) || {};
      const channel = detailsObj.channel || 'call';
      const outcome = detailsObj.outcome || 'reached';

      await this.recordLogEntry({
        leadId,
        loanId,
        panelUserId,
        userName: memberName || 'Collection Executive',
        userEmail: memberEmail,
        panelRole: 'Collection Executive',
        action: actionType || 'COLLECTION_TEAM_ACTION',
        borrowerName,
        channel,
        outcome,
        ptpDate: detailsObj.ptpDate || null,
        ptpAmount: detailsObj.ptpAmount || null,
        waiverAmount: detailsObj.waiverAmount || null,
        settlementAmount: detailsObj.settlementAmount || null,
        oldStatus,
        newStatus,
        remarks: description,
        details: detailsObj,
        ip,
        userAgent,
      });
    } catch (err) {
      console.warn('Notice [CollectionAuditService.logTeamActivity]:', err.message);
    }
  },

  /**
   * Auto-detect role / panel and log unified entry
   */
  async logCollectionAction(req, {
    actionType,
    loanId = null,
    borrowerName = null,
    description = null,
    details = null,
    officerId = null,
    officerName = null,
    officerEmail = null,
    oldStatus = null,
    newStatus = null,
    panel = null,
  }) {
    try {
      const user = req && req.user ? req.user : {};
      const resolvedId = officerId || user.id || null;
      const resolvedName = officerName || user.name || 'Collection Officer';
      const resolvedEmail = officerEmail || user.email || null;

      const panelType = String(
        panel ||
        (req && req.headers ? (req.headers['x-panel-type'] || req.headers['x-panel']) : '') ||
        (user && user.rawRole) ||
        (user && user.role) ||
        ''
      ).toLowerCase();

      const isManager =
        panelType === 'manager' ||
        panelType === 'clnmanagement' ||
        panelType === 'collection_management' ||
        panelType === 'collection manager' ||
        panelType === 'admin' ||
        (resolvedEmail && (resolvedEmail.toLowerCase() === 'manager@friendlysalary.com' || resolvedEmail.toLowerCase().includes('manager')));

      if (isManager) {
        await this.logManagerActivity({
          managerId: resolvedId,
          managerName: resolvedName,
          managerEmail: resolvedEmail,
          actionType,
          loanId,
          borrowerName,
          description,
          details,
          oldStatus,
          newStatus,
          req,
        });
      } else {
        await this.logTeamActivity({
          memberId: resolvedId,
          memberName: resolvedName,
          memberEmail: resolvedEmail,
          actionType,
          loanId,
          borrowerName,
          description,
          details,
          oldStatus,
          newStatus,
          req,
        });
      }
    } catch (err) {
      console.warn('Notice [CollectionAuditService.logCollectionAction]:', err.message);
    }
  },

  /**
   * Retrieve structured paginated logs from `collection_panel_logs`
   * with full multi-attribute filtering (loanId, action, officerName, date ranges)
   */
  async getCollectionPanelLogs({
    limit = 50,
    offset = 0,
    loanId = null,
    action = null,
    officerName = null,
    startDate = null,
    endDate = null,
    channel = null,
    outcome = null,
  } = {}) {
    try {
      const whereClauses = ['1=1'];
      const params = [];

      if (loanId) {
        const cleanId = String(loanId).trim();
        whereClauses.push('(loan_id = ? OR loan_id LIKE ?)');
        params.push(cleanId, `%${cleanId}%`);
      }

      if (action) {
        whereClauses.push('action = ?');
        params.push(String(action).toUpperCase());
      }

      if (officerName) {
        whereClauses.push('(LOWER(TRIM(user_name)) = LOWER(TRIM(?)) OR user_name LIKE ?)');
        params.push(officerName, `%${officerName}%`);
      }

      if (channel) {
        whereClauses.push('channel = ?');
        params.push(String(channel).toLowerCase());
      }

      if (outcome) {
        whereClauses.push('outcome = ?');
        params.push(String(outcome).toLowerCase());
      }

      if (startDate) {
        whereClauses.push('created_at >= ?');
        params.push(startDate.includes(' ') ? startDate : `${startDate} 00:00:00`);
      }

      if (endDate) {
        whereClauses.push('created_at <= ?');
        params.push(endDate.includes(' ') ? endDate : `${endDate} 23:59:59`);
      }

      const whereSql = whereClauses.join(' AND ');

      // Total count query
      const [countRows] = await pool.query(
        `SELECT COUNT(*) as total FROM collection_panel_logs WHERE ${whereSql}`,
        params
      );
      const total = countRows && countRows[0] ? countRows[0].total : 0;

      // Paginated rows query
      const queryParams = [...params, parseInt(limit, 10) || 50, parseInt(offset, 10) || 0];
      const [rows] = await pool.query(
        `SELECT id, lead_id, loan_id, panel_user_id, user_name, user_email, panel_role,
                action, borrower_name, channel, outcome, ptp_date, ptp_amount,
                waiver_amount, settlement_amount, old_status, new_status,
                remarks, details, ip_address, created_at
         FROM collection_panel_logs
         WHERE ${whereSql}
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`,
        queryParams
      );

      return {
        total,
        logs: rows || [],
      };
    } catch (err) {
      console.warn('Notice [CollectionAuditService.getCollectionPanelLogs]:', err.message);
      return { total: 0, logs: [] };
    }
  },

  /**
   * Retrieve aggregated activity metrics for collection panel
   */
  async getCollectionLogStats({ startDate = null, endDate = null, officerName = null } = {}) {
    try {
      const whereClauses = ['1=1'];
      const params = [];

      if (officerName) {
        whereClauses.push('(LOWER(TRIM(user_name)) = LOWER(TRIM(?)) OR user_name LIKE ?)');
        params.push(officerName, `%${officerName}%`);
      }

      if (startDate) {
        whereClauses.push('created_at >= ?');
        params.push(startDate.includes(' ') ? startDate : `${startDate} 00:00:00`);
      }

      if (endDate) {
        whereClauses.push('created_at <= ?');
        params.push(endDate.includes(' ') ? endDate : `${endDate} 23:59:59`);
      }

      const whereSql = whereClauses.join(' AND ');

      const [statRows] = await pool.query(
        `SELECT 
          COUNT(*) as total_logs,
          SUM(CASE WHEN action IN ('LOG_CALL', 'CALL') THEN 1 ELSE 0 END) as calls_count,
          SUM(CASE WHEN action IN ('LOG_PTP', 'PROMISE_TO_PAY', 'PTP') THEN 1 ELSE 0 END) as ptp_count,
          SUM(COALESCE(ptp_amount, 0)) as total_ptp_amount,
          SUM(CASE WHEN action IN ('ASSIGN_FIELD_VISIT', 'FIELD_VISIT') THEN 1 ELSE 0 END) as field_visits_count,
          SUM(CASE WHEN action IN ('APPLY_WAIVER', 'GENERATE_OTS') THEN 1 ELSE 0 END) as waivers_count,
          SUM(COALESCE(waiver_amount, 0)) as total_waiver_discount,
          SUM(CASE WHEN action IN ('REASSIGN_LEADS', 'REASSIGN') THEN 1 ELSE 0 END) as reassignments_count,
          SUM(CASE WHEN action IN ('RECORD_PAYMENT', 'SETTLEMENT_PAYMENT') THEN 1 ELSE 0 END) as payments_logged,
          COUNT(DISTINCT user_name) as active_officers_count
         FROM collection_panel_logs
         WHERE ${whereSql}`,
        params
      );

      return statRows && statRows[0] ? statRows[0] : {};
    } catch (err) {
      console.warn('Notice [CollectionAuditService.getCollectionLogStats]:', err.message);
      return {};
    }
  },

  /**
   * Retrieve recent Manager logs from `panel_logs` (backward compatibility)
   */
  async getManagerLogs({ limit = 50, offset = 0, loanId = null, actionType = null } = {}) {
    try {
      let query = "SELECT * FROM panel_logs WHERE panel_name IN ('COLLECTION', 'ADMIN')";
      const params = [];

      if (loanId) {
        query += " AND (lead_id = ? OR JSON_EXTRACT(details, '$.loanId') = ?)";
        params.push(loanId, loanId);
      }
      if (actionType) {
        query += ' AND action = ?';
        params.push(actionType);
      }

      query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
      params.push(parseInt(limit, 10) || 50, parseInt(offset, 10) || 0);

      const [rows] = await pool.query(query, params);
      return rows;
    } catch (err) {
      console.warn('Notice [CollectionAuditService.getManagerLogs]:', err.message);
      return [];
    }
  },

  /**
   * Retrieve recent Team logs from `panel_logs` (backward compatibility)
   */
  async getTeamLogs({ limit = 50, offset = 0, loanId = null, actionType = null, memberId = null } = {}) {
    try {
      let query = "SELECT * FROM panel_logs WHERE panel_name IN ('COLLECTION', 'TELECALLER')";
      const params = [];

      if (loanId) {
        query += " AND (lead_id = ? OR JSON_EXTRACT(details, '$.loanId') = ?)";
        params.push(loanId, loanId);
      }
      if (actionType) {
        query += ' AND action = ?';
        params.push(actionType);
      }
      if (memberId) {
        query += ' AND panel_user_id = ?';
        params.push(memberId);
      }

      query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
      params.push(parseInt(limit, 10) || 50, parseInt(offset, 10) || 0);

      const [rows] = await pool.query(query, params);
      return rows;
    } catch (err) {
      console.warn('Notice [CollectionAuditService.getTeamLogs]:', err.message);
      return [];
    }
  },
  resolveLeadId,
};

module.exports = CollectionAuditService;
