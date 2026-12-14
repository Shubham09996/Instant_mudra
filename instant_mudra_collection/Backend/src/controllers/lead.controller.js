const { pool } = require('../config/db');

/**
 * Lead Controller for DSA Partner Portal & Referral Tracking
 */

// 1. GET ALL LEADS FOR DSA PARTNER
exports.getLeads = async (req, res) => {
  try {
    const dsaCode = req.query.dsa_code || req.query.agent_code || req.query.code;
    const dsaName = req.query.dsa_name || req.query.agent_name || req.query.name;
    const dsaId = req.query.dsa_id || req.query.id;

    const identifiers = [dsaCode, dsaName, dsaId].filter(Boolean);

    let whereClause = '';
    let params = [];

    if (identifiers.length > 0) {
      const orConditions = [];
      identifiers.forEach(id => {
        orConditions.push('l.DSA_agent = ?');
        params.push(id);
        orConditions.push('l.referred_by LIKE ?');
        params.push(`%${id}%`);
        orConditions.push('l.source LIKE ?');
        params.push(`%${id}%`);
        orConditions.push('u.referral_code = ?');
        params.push(id);
        orConditions.push('u.lead_source LIKE ?');
        params.push(`%${id}%`);
      });
      whereClause = `WHERE ${orConditions.join(' OR ')}`;
    }

    const query = `
      SELECT 
        l.id,
        l.user_id,
        l.lead_id,
        l.loan_id,
        l.application_id,
        COALESCE(cam.loan_approved, l.loan_applied, 0) AS loan_amount,
        l.loan_applied,
        COALESCE(l.loan_purpose, cam.product) AS product_type,
        l.status,
        l.source,
        l.DSA_agent,
        COALESCE(crd.ai_cibil_score, crd.experian_score, crd.crif_score, cam.cibil_score, l.cibil_score, -1) AS credit_score,
        CASE 
          WHEN (pan.is_verified = 1 AND aadhaar.is_verified = 1) THEN 'Verified'
          WHEN (pan.is_verified = 1 OR aadhaar.is_verified = 1) THEN 'In Progress'
          ELSE 'Pending'
        END AS kyc_status,
        l.created_at,
        l.updated_at,
        l.referred_by,
        u.mobile_number,
        u.mobile_number AS phone,
        u.telecaller_id,
        u.telecaller_stage,
        u.application_number,
        u.lead_reference_number,
        u.referral_code,
        up.full_name AS contact_name,
        up.personal_email AS email,
        up.city,
        up.state,
        up.address,
        cam.loan_approved,
        cam.product AS cam_product
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN user_profiles up ON l.user_id = up.user_id
      LEFT JOIN cam_details cam ON l.user_id = cam.user_id
      LEFT JOIN credit_report_details crd ON l.user_id = crd.user_id
      LEFT JOIN pan_card_details pan ON l.user_id = pan.user_id
      LEFT JOIN aadhaar_card_details aadhaar ON l.user_id = aadhaar.user_id
      ${whereClause}
      ORDER BY l.id DESC
    `;

    const [leads] = await pool.query(query, params);

    return res.status(200).json({
      success: true,
      count: leads.length,
      total: leads.length,
      leads,
      data: leads,
    });
  } catch (error) {
    console.error('❌ Error in getLeads:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch leads',
      error: error.message,
      leads: [],
      data: [],
    });
  }
};

// 2. GET PARTNER DASHBOARD STATS
exports.getPartnerStats = async (req, res) => {
  try {
    const dsaCode = req.query.dsa_code || req.query.agent_code || req.query.code;
    const dsaName = req.query.dsa_name || req.query.agent_name || req.query.name;
    const dsaId = req.query.dsa_id || req.query.id;

    const identifiers = [dsaCode, dsaName, dsaId].filter(Boolean);

    let whereClause = '';
    let params = [];

    if (identifiers.length > 0) {
      const orConditions = [];
      identifiers.forEach(id => {
        orConditions.push('l.DSA_agent = ?');
        params.push(id);
        orConditions.push('l.referred_by LIKE ?');
        params.push(`%${id}%`);
        orConditions.push('l.source LIKE ?');
        params.push(`%${id}%`);
        orConditions.push('u.referral_code = ?');
        params.push(id);
        orConditions.push('u.lead_source LIKE ?');
        params.push(`%${id}%`);
      });
      whereClause = `WHERE ${orConditions.join(' OR ')}`;
    }

    const query = `
      SELECT 
        COUNT(*) AS total_leads,
        COUNT(CASE WHEN UPPER(COALESCE(l.status, '')) = 'DISBURSED' THEN 1 END) AS disbursed_count,
        COALESCE(SUM(CASE WHEN UPPER(COALESCE(l.status, '')) = 'DISBURSED' THEN COALESCE(cam.loan_approved, l.loan_applied, 0) ELSE 0 END), 0) AS total_disbursed_amount,
        COUNT(CASE WHEN l.status IN ('New Lead', 'new', 'New') THEN 1 END) AS new_count,
        COUNT(CASE WHEN l.status IN ('send_to_field_verification', 'Document Verification', 'Qualified') THEN 1 END) AS qualified_count,
        COUNT(CASE WHEN l.status IN ('Sent to FCU', 'In Progress', 'Follow Up', 'sent_to_account') THEN 1 END) AS in_progress_count,
        COUNT(CASE WHEN l.status IN ('rejected', 'Closed Lost') THEN 1 END) AS closed_lost_count
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN cam_details cam ON l.user_id = cam.user_id
      ${whereClause}
    `;

    const [rows] = await pool.query(query, params);
    const agg = rows && rows.length > 0 ? rows[0] : {};

    const totalLeads = Number(agg.total_leads) || 0;
    const activeLeadsCount = Number(agg.disbursed_count) || 0;
    const totalDisbursedAmount = Number(agg.total_disbursed_amount) || 0;

    // Commission rate: default 2%
    const totalCommission = Math.round(totalDisbursedAmount * 0.02);
    const conversionRate = totalLeads > 0 ? ((activeLeadsCount / totalLeads) * 100).toFixed(1) : '0.0';

    // Pipeline status mapping directly from DB aggregate
    const pipeline = {
      new: Number(agg.new_count) || 0,
      qualified: Number(agg.qualified_count) || 0,
      inProgress: Number(agg.in_progress_count) || 0,
      closedWon: activeLeadsCount,
      closedLost: Number(agg.closed_lost_count) || 0,
    };

    const pipelineStatus = [
      { name: 'New Leads', value: pipeline.new, count: pipeline.new, color: '#10B981' },
      { name: 'Qualified', value: pipeline.qualified, count: pipeline.qualified, color: '#3B82F6' },
      { name: 'In Progress', value: pipeline.inProgress, count: pipeline.inProgress, color: '#F59E0B' },
      { name: 'Closed Won', value: pipeline.closedWon, count: pipeline.closedWon, color: '#059669' },
      { name: 'Closed Lost', value: pipeline.closedLost, count: pipeline.closedLost, color: '#EF4444' },
    ];

    const monthlyPerformance = [
      { month: 'Mar', sales: 0, leads: 0, revenue: 0 },
      { month: 'Apr', sales: 0, leads: 0, revenue: 0 },
      { month: 'May', sales: 0, leads: 0, revenue: 0 },
      { month: 'Jun', sales: 0, leads: 0, revenue: 0 },
      { month: 'Jul', sales: 0, leads: 0, revenue: 0 },
      { month: 'Aug', sales: totalCommission, leads: totalLeads, revenue: totalDisbursedAmount },
    ];

    return res.status(200).json({
      success: true,
      // Exact keys expected by DSA Client Dashboard.tsx
      total_leads: totalLeads,
      disbursed_count: activeLeadsCount,
      total_commission: totalCommission,
      commission_percentage: 2.0,
      disbursed_loan_volume: totalDisbursedAmount,
      conversion_rate: `${conversionRate}`,
      pipeline_status: pipelineStatus,
      monthly_performance: monthlyPerformance,
      // Compatibility keys
      teamMembers: totalLeads,
      totalLeads,
      activeLeads: activeLeadsCount,
      totalCommission,
      conversionRate: parseFloat(conversionRate),
      pipeline,
      stats: {
        total_leads: totalLeads,
        disbursed_count: activeLeadsCount,
        total_commission: totalCommission,
        commission_percentage: 2.0,
        disbursed_loan_volume: totalDisbursedAmount,
        conversion_rate: `${conversionRate}`,
        pipeline_status: pipelineStatus,
        monthly_performance: monthlyPerformance,
        teamMembers: totalLeads,
        totalLeads,
        activeLeads: activeLeadsCount,
        totalCommission,
        conversionRate: parseFloat(conversionRate),
        pipeline,
      }
    });
  } catch (error) {
    console.error('❌ Error in getPartnerStats:', error.message);
    return res.status(200).json({
      success: true,
      total_leads: 0,
      disbursed_count: 0,
      total_commission: 0,
      commission_percentage: 2.0,
      disbursed_loan_volume: 0,
      conversion_rate: '0.0',
      pipeline_status: [],
      monthly_performance: [],
      stats: {
        total_leads: 0,
        disbursed_count: 0,
        total_commission: 0,
        commission_percentage: 2.0,
        disbursed_loan_volume: 0,
        conversion_rate: '0.0',
        pipeline_status: [],
        monthly_performance: [],
      }
    });
  }
};

// 3. GET REFERRAL STATS (FOR MODAL / COUNTERS)
exports.getReferralStats = async (req, res) => {
  try {
    const agentCode = req.query.agent_code || req.query.code || req.query.dsa_code;
    const agentName = req.query.agent_name || req.query.name || req.query.dsa_name;

    const identifiers = [agentCode, agentName].filter(Boolean);

    let whereClause = '';
    let params = [];

    if (identifiers.length > 0) {
      const orConditions = [];
      identifiers.forEach(id => {
        orConditions.push('l.DSA_agent = ?');
        params.push(id);
        orConditions.push('l.referred_by LIKE ?');
        params.push(`%${id}%`);
        orConditions.push('l.source LIKE ?');
        params.push(`%${id}%`);
        orConditions.push('u.referral_code = ?');
        params.push(id);
        orConditions.push('u.lead_source LIKE ?');
        params.push(`%${id}%`);
      });
      whereClause = `WHERE ${orConditions.join(' OR ')}`;
    }

    const query = `
      SELECT 
        l.id,
        l.status,
        COALESCE(cam.loan_approved, l.loan_applied, 0) AS loan_amount
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN cam_details cam ON l.user_id = cam.user_id
      ${whereClause}
    `;

    const [leads] = await pool.query(query, params);

    const totalReferred = leads.length;
    const disbursed = leads.filter(l => (l.status || '').toUpperCase() === 'DISBURSED').length;
    const inProgress = leads.filter(l => (l.status || '').toUpperCase() !== 'DISBURSED' && (l.status || '').toLowerCase() !== 'rejected').length;

    const refStats = {
      totalReferred,
      inProgress,
      disbursed,
      total_referred: totalReferred,
      in_progress: inProgress,
    };

    return res.status(200).json({
      success: true,
      stats: refStats,
      data: refStats,
      ...refStats,
    });
  } catch (error) {
    console.error('❌ Error in getReferralStats:', error.message);
    const fallbackRef = { totalReferred: 0, inProgress: 0, disbursed: 0, total_referred: 0, in_progress: 0 };
    return res.status(200).json({
      success: true,
      stats: fallbackRef,
      data: fallbackRef,
      ...fallbackRef,
    });
  }
};

// 4. SUBMIT REFERRAL LEAD
exports.submitReferralLead = async (req, res) => {
  try {
    const {
      contact_name,
      phone,
      email,
      product_type,
      loan_amount,
      referral_code,
    } = req.body;

    if (!contact_name || !phone) {
      return res.status(400).json({
        success: false,
        message: 'Name and Phone number are required',
      });
    }

    let assignedTo = 'DSA Partner';
    let referredBy = referral_code ? `${referral_code} (Referral)` : 'Referral Link';

    if (referral_code) {
      const [users] = await pool.query(
        'SELECT name, role, dsa_code FROM dsa_users WHERE dsa_code = ? OR agent_code = ? OR name LIKE ? LIMIT 1',
        [referral_code, referral_code, `%${referral_code}%`]
      );

      if (users && users.length > 0) {
        assignedTo = users[0].name;
        referredBy = `${users[0].name} (${users[0].dsa_code || referral_code})`;
      }
    }

    const [result] = await pool.query(
      `INSERT INTO leads 
      (loan_applied, loan_purpose, status, source, DSA_agent, referred_by) 
      VALUES (?, ?, ?, ?, ?, ?)`,
      [
        loan_amount || 10000,
        product_type || 'Personal Loan',
        'New Lead',
        `DSA Referral (${assignedTo})`,
        assignedTo,
        referredBy,
      ]
    );

    return res.status(201).json({
      success: true,
      message: `Lead successfully submitted and routed to ${assignedTo}!`,
      leadId: result.insertId,
      assigned_to: assignedTo,
      referred_by: referredBy,
      status: 'New Lead',
    });
  } catch (error) {
    console.error('❌ Error submitting referral lead:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to submit referral lead',
      error: error.message,
    });
  }
};

// 5. GET LEAD BY ID (WITH DTO SANITIZATION)
exports.getLeadById = async (req, res) => {
  try {
    const { userId, id } = req.params;
    const targetId = userId || id;

    if (!targetId) {
      return res.status(400).json({ success: false, message: 'Lead / User ID is required.' });
    }

    const [leads] = await pool.query(
      'SELECT id, user_id, loan_applied, loan_purpose, status, source, DSA_agent, created_at FROM leads WHERE id = ? OR user_id = ? LIMIT 1',
      [targetId, targetId]
    );

    if (!leads || leads.length === 0) {
      return res.status(404).json({ success: false, message: `Lead ${targetId} not found.` });
    }

    const lead = leads[0];
    return res.status(200).json({
      success: true,
      data: {
        id: lead.id,
        userId: lead.user_id,
        loanAmount: lead.loan_applied,
        loanPurpose: lead.loan_purpose,
        status: lead.status,
        source: lead.source,
        dsaAgent: lead.DSA_agent,
        createdAt: lead.created_at,
      },
    });
  } catch (error) {
    console.error('❌ Error in getLeadById:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve lead details.',
      error: error.message,
    });
  }
};
