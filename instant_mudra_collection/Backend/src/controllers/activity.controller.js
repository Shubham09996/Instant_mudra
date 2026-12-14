const { pool } = require('../config/db');
const CollectionAuditService = require('../services/collectionAudit.service');

const ActivityController = {
  /**
   * Log a new collection interaction note into dedicated table collection_interaction_logs
   */
  async logActivity(req, res) {
    try {
      const { loanId, type, notes, outcome, agentName, ptpDate, ptpAmount, fcAgent } = req.body;

      if (!notes || !String(notes).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Collector notes are required to record an interaction.',
        });
      }

      // 1. Resolve borrower name and user_id if available
      let borrowerName = 'Borrower';
      let userId = null;
      const cleanRef = String(loanId || '').replace(/\D/g, '');

      try {
        const [loanRows] = await pool.query(
          'SELECT borrower, phone FROM loan_accounts WHERE id = ? OR phone LIKE ? LIMIT 1',
          [loanId, `%${cleanRef}%`]
        );
        if (loanRows && loanRows.length > 0) {
          borrowerName = loanRows[0].borrower || 'Borrower';
          const [uRows] = await pool.query(
            'SELECT u.id FROM users u LEFT JOIN user_profiles up ON up.user_id = u.id WHERE up.full_name = ? OR u.mobile_number = ? LIMIT 1',
            [borrowerName, loanRows[0].phone]
          );
          if (uRows && uRows.length > 0) {
            userId = uRows[0].id;
          }
        }
      } catch (e) {
        console.warn('Notice resolving borrower for interaction log:', e.message);
      }

      const channelStr = String(type || 'call').toLowerCase();
      const outcomeStr = String(outcome || 'reached').toLowerCase();
      const officerStr = agentName || 'Collection Officer';
      const parsedPtpDate = ptpDate ? new Date(ptpDate) : null;
      const parsedPtpAmount = ptpAmount ? Number(ptpAmount) : null;

      // 1b. If Field Residence Visit / FC Agent is assigned, update leads table FC_agent ONLY
      if (fcAgent && String(fcAgent).trim() && String(fcAgent).trim() !== 'Unassigned') {
        const cleanFc = String(fcAgent).trim();
        const cleanId = String(loanId || '').replace(/^LN-/i, '').replace(/^GP-LEAD-/i, '').trim();
        try {
          await pool.query(
            `UPDATE leads 
             SET FC_agent = ?, updated_at = NOW() 
             WHERE loan_id = ? 
                OR loan_id = ? 
                OR loan_id LIKE ? 
                OR lead_id = ? 
                OR lead_id = ? 
                OR lead_id LIKE ? 
                ${userId ? 'OR user_id = ?' : ''}`,
            userId
              ? [cleanFc, loanId, `LN-${cleanId}`, `%${cleanId}%`, loanId, `GP-LEAD-${cleanId}`, `%${cleanId}%`, userId]
              : [cleanFc, loanId, `LN-${cleanId}`, `%${cleanId}%`, loanId, `GP-LEAD-${cleanId}`, `%${cleanId}%`]
          );

          // Update active_cases in field_agent table based strictly on FC_agent
          await pool.query(`
            UPDATE field_agent fa
            LEFT JOIN (
              SELECT TRIM(FC_agent) as agent_name, COUNT(*) as lead_count
              FROM leads
              WHERE FC_agent IS NOT NULL AND TRIM(FC_agent) != ''
              GROUP BY agent_name
            ) counts ON LOWER(TRIM(fa.name)) = LOWER(TRIM(counts.agent_name))
            SET fa.active_cases = COALESCE(counts.lead_count, 0)
          `);
        } catch (leadUpdateErr) {
          console.warn('Notice updating FC_agent in leads table:', leadUpdateErr.message);
        }
      }

      const finalNote = (fcAgent && String(fcAgent).trim() && String(fcAgent).trim() !== 'Unassigned')
        ? `[FIELD VISIT ASSIGNED: ${String(fcAgent).trim()}] ${String(notes).trim()}`
        : String(notes).trim();

      // 2. Insert interaction note directly into centralized panel_logs table
      let actionType = 'LOG_INTERACTION';
      if (fcAgent && String(fcAgent).trim() && String(fcAgent).trim() !== 'Unassigned') {
        actionType = 'ASSIGN_FIELD_VISIT';
      } else if (parsedPtpDate && parsedPtpAmount) {
        actionType = 'LOG_PTP';
      } else if (channelStr === 'call') {
        actionType = 'LOG_CALL';
      }

      const clientIp = (req && req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip']))
        ? String(req.headers['x-forwarded-for'] || req.headers['x-real-ip']).split(',')[0].trim()
        : (req ? req.ip : '127.0.0.1');

      const resolvedLeadId = await CollectionAuditService.resolveLeadId(loanId, borrowerName);
      const actorId = req.user?.id || userId || null;
      const actorName = officerStr || req.user?.name || 'Collection Officer';

      const detailsObj = {
        panel: 'COLLECTION',
        action: actionType,
        channel: channelStr,
        outcome: outcomeStr,
        notes: finalNote,
        ptpDate: parsedPtpDate ? parsedPtpDate.toISOString() : null,
        ptpAmount: parsedPtpAmount,
        fcAgent: fcAgent || null,
        loanId: loanId || `LN-${cleanRef}`,
        borrowerName: borrowerName,
        officerName: actorName,
        userName: actorName,
        timestamp: new Date().toISOString()
      };

      const remarks = `[${channelStr.toUpperCase()}] ${finalNote}`;

      // 2. Insert interaction note into both collection_panel_logs & panel_logs
      await CollectionAuditService.recordLogEntry({
        leadId: resolvedLeadId,
        loanId: loanId || `LN-${cleanRef}`,
        panelUserId: actorId,
        userName: actorName,
        userEmail: req.user?.email || null,
        panelRole: req.user?.role || 'Collection Executive',
        action: actionType,
        borrowerName: borrowerName,
        channel: channelStr,
        outcome: outcomeStr,
        ptpDate: parsedPtpDate,
        ptpAmount: parsedPtpAmount,
        remarks: remarks,
        details: detailsObj,
        ip: clientIp,
        userAgent: req.headers ? req.headers['user-agent'] : null,
      });

      // 2b. If PTP or scheduled follow-up, sync to collection_interaction_logs as well
      if (parsedPtpDate) {
        try {
          await pool.query(
            `INSERT INTO collection_interaction_logs (loan_id, borrower_name, officer_name, channel, ptp_date, ptp_amount, outcome, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
            [
              loanId || `LN-${cleanRef}`,
              borrowerName,
              actorName,
              channelStr,
              parsedPtpDate,
              parsedPtpAmount || 0,
              outcomeStr,
              finalNote
            ]
          );
        } catch (cilErr) {
          console.warn('Notice inserting into collection_interaction_logs:', cilErr.message);
        }
      }

      return res.status(201).json({
        success: true,
        message: 'Interaction note successfully saved in collection_panel_logs.',
        data: {
          id: `ACT-${Date.now()}`,
          loanId: loanId || `LN-${cleanRef}`,
          borrowerName: borrowerName,
          type: channelStr,
          datetime: new Date().toISOString(),
          agentName: actorName,
          notes: finalNote,
          outcome: outcomeStr,
          ptpDate: parsedPtpDate ? parsedPtpDate.toISOString() : null,
          ptpAmount: parsedPtpAmount,
        },
      });
    } catch (error) {
      console.error('Error in logActivity:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to save interaction note in database.',
        error: error.message,
      });
    }
  },

  /**
   * Get all activity records directly from panel_logs
   */
  async getActivities(req, res) {
    try {
      const { loanId } = req.query;
      let filterSql = '';
      const params = [];

      if (loanId) {
        const cleanLoanId = String(loanId).trim();
        const resolvedLeadId = await CollectionAuditService.resolveLeadId(cleanLoanId);
        filterSql = `
          WHERE (
            lead_id = ? 
            OR JSON_UNQUOTE(JSON_EXTRACT(details, '$.loanId')) = ?
            OR details LIKE ?
            OR details LIKE ?
          )
        `;
        params.push(resolvedLeadId, cleanLoanId, `%"loanId":"${cleanLoanId}"%`, `%"loan_id":"${cleanLoanId}"%`);
      } else {
        filterSql = `WHERE panel_name = 'COLLECTION' OR action = 'FIELD_EDITED'`;
      }

      const [rows] = await pool.query(
        `SELECT id, lead_id, panel_user_id, panel_name, user_name, action, remarks, details, ip_address, created_at
         FROM panel_logs
         ${filterSql}
         ORDER BY id DESC LIMIT 100`,
        params
      );

      const activities = (rows || []).map((row) => {
        let details = {};
        try {
          details = typeof row.details === 'object' && row.details !== null ? row.details : JSON.parse(row.details || '{}');
        } catch (_) {}

        let channel = details.channel || 'call';
        if (!details.channel) {
          if (row.action === 'FIELD_EDITED') channel = 'call';
          else if (row.action === 'APPLY_WAIVER' || row.action === 'CREATE_PAYMENT_LINK' || row.action === 'RECORD_PAYMENT') channel = 'promise_to_pay';
          else if (row.action === 'ASSIGN_FIELD_VISIT') channel = 'field_visit';
          else channel = 'call';
        }

        let outcome = details.outcome || 'reached';
        if (!details.outcome) {
          if (row.action === 'FIELD_EDITED') outcome = 'reached';
          else if (row.action === 'APPLY_WAIVER') outcome = 'promise_made';
          else if (row.action === 'RECORD_PAYMENT') outcome = 'paid';
          else outcome = 'reached';
        }

        const notes = details.notes || row.remarks || details.description || row.action;

        return {
          id: `ACT-${row.id}`,
          loanId: details.loanId || (loanId ? String(loanId) : String(row.lead_id)),
          borrowerName: details.borrowerName || row.user_name || 'Borrower',
          type: channel,
          datetime: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
          agentName: row.user_name || details.officerName || details.userName || 'Staff',
          notes: notes,
          outcome: outcome,
          ptpDate: details.ptpDate ? new Date(details.ptpDate).toISOString() : null,
          ptpAmount: details.ptpAmount ? Number(details.ptpAmount) : null,
        };
      });

      return res.status(200).json({
        success: true,
        data: activities,
      });
    } catch (error) {
      console.error('Error in getActivities:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve collection interaction logs.',
        error: error.message,
      });
    }
  },

  /**
   * Reassign loans to a collection officer with audit logging in collection_interaction_logs
   */
  async reassignLeads(req, res) {
    try {
      const { loanIds, fromOfficerName, toOfficerName, toOfficerId } = req.body;
      if (!loanIds || !Array.isArray(loanIds) || loanIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Please select at least one loan/lead to reassign.',
        });
      }
      if (!toOfficerName) {
        return res.status(400).json({
          success: false,
          message: 'Destination Collection Officer is required.',
        });
      }

      // 1. Check if toOfficerName is in field_agent table ONCE outside loop
      const [isFa] = await pool.query('SELECT id FROM field_agent WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1', [toOfficerName]).catch(() => [[]]);
      const hasFaRole = isFa && isFa.length > 0;

      // 2. Pre-generate all normalized loan and lead identifiers for single batch updates
      const allLoanIdsSet = new Set();
      const allLeadIdsSet = new Set();
      loanIds.forEach((lid) => {
        const rawId = String(lid).trim();
        const cleanId = rawId.replace(/^LN-/i, '');
        const prefixedId = `LN-${cleanId}`;
        const gpLeadId = `GP-LEAD-${cleanId}`;

        allLoanIdsSet.add(rawId);
        allLoanIdsSet.add(cleanId);
        allLoanIdsSet.add(prefixedId);

        allLeadIdsSet.add(rawId);
        allLeadIdsSet.add(cleanId);
        allLeadIdsSet.add(prefixedId);
        allLeadIdsSet.add(gpLeadId);
      });

      const allLoanIds = Array.from(allLoanIdsSet);
      const allLeadIds = Array.from(allLeadIdsSet);

      if (allLoanIds.length > 0) {
        // Batch update loan_accounts
        await pool.query(
          `UPDATE loan_accounts 
           SET assigned_agent = ?, updated_at = NOW() 
           WHERE id IN (?)`,
          [toOfficerName, allLoanIds]
        ).catch((err) => console.warn('Batch reassign loan_accounts warning:', err.message));

        // Batch update collections
        await pool.query(
          `UPDATE collections 
           SET assigned_to = ?, updated_at = NOW() 
           WHERE collection_id IN (?) OR invoice_no IN (?)`,
          [toOfficerName, allLoanIds, allLoanIds]
        ).catch(() => {});
      }

      if (allLeadIds.length > 0) {
        // Batch update leads collection_agent
        await pool.query(
          `UPDATE leads 
           SET collection_agent = ?, updated_at = NOW() 
           WHERE loan_id IN (?) OR lead_id IN (?)`,
          [toOfficerName, allLeadIds, allLeadIds]
        ).catch((err) => console.warn('Batch reassign leads warning:', err.message));

        if (hasFaRole) {
          await pool.query(
            `UPDATE leads 
             SET FC_agent = ?, updated_at = NOW() 
             WHERE loan_id IN (?) OR lead_id IN (?)`,
            [toOfficerName, allLeadIds, allLeadIds]
          ).catch(() => {});
        }
      }

      // Record in collection_manager_logs
      CollectionAuditService.logManagerActivity({
        managerId: req.user ? req.user.id : null,
        managerName: (req.user && req.user.name) || 'Collection Manager',
        managerEmail: req.user ? req.user.email : null,
        actionType: 'REASSIGN_LEADS',
        description: `Reassigned ${loanIds.length} lead(s) from ${fromOfficerName || 'Unassigned'} to ${toOfficerName}`,
        details: {
          loanIds,
          fromOfficerName: fromOfficerName || null,
          toOfficerName,
          toOfficerId: toOfficerId || null,
        },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Successfully reassigned ${loanIds.length} lead(s) to ${toOfficerName}.`,
        data: {
          reassignedCount: loanIds.length,
          loanIds,
          fromOfficerName,
          toOfficerName,
        },
      });
    } catch (error) {
      console.error('Error in reassignLeads:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to reassign leads.',
        error: error.message,
      });
    }
  },

  /**
   * GET /api/activities/logs
   * Retrieves structured, paginated collection panel logs with filtering
   */
  async getCollectionLogs(req, res) {
    try {
      const {
        loanId,
        action,
        officerName,
        startDate,
        endDate,
        channel,
        outcome,
        limit = 50,
        page = 1,
      } = req.query;

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
      const offset = (pageNum - 1) * limitNum;

      const result = await CollectionAuditService.getCollectionPanelLogs({
        limit: limitNum,
        offset,
        loanId,
        action,
        officerName,
        startDate,
        endDate,
        channel,
        outcome,
      });

      return res.status(200).json({
        success: true,
        pagination: {
          total: result.total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(result.total / limitNum) || 1,
        },
        data: result.logs,
      });
    } catch (error) {
      console.error('Error in getCollectionLogs:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve collection panel logs.',
        error: error.message,
      });
    }
  },

  /**
   * GET /api/activities/stats
   * Retrieves summary statistics of collection panel actions
   */
  async getCollectionLogStats(req, res) {
    try {
      const { startDate, endDate, officerName } = req.query;
      const stats = await CollectionAuditService.getCollectionLogStats({
        startDate,
        endDate,
        officerName,
      });

      return res.status(200).json({
        success: true,
        data: stats,
      });
    } catch (error) {
      console.error('Error in getCollectionLogStats:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve collection log statistics.',
        error: error.message,
      });
    }
  },
};

module.exports = ActivityController;
