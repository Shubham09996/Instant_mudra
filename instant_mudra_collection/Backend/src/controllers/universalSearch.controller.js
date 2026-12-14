const { pool } = require('../config/db');
const { resolveAgentScope } = require('./dashboard.controller');

// Cache table column sets for 5 minutes so dynamic schema detection is fast and safe
let cachedSchemaMap = null;
let cachedSchemaExpiry = 0;

async function getSchemaColumnsMap() {
  if (cachedSchemaMap && Date.now() < cachedSchemaExpiry) {
    return cachedSchemaMap;
  }
  const targetTables = [
    'leads',
    'users',
    'user_profiles',
    'loan_accounts',
    'panel_users',
    'branches',
    'pan_card_details',
    'cam_details',
    'telecaller_panel_logs',
    'credit_panel_logs',
    'sanction_panel_logs',
    'panel_logs',
    'lead_assignment_history',
    'fcu_panel_logs',
    'collection_panel_logs',
  ];
  const map = {};
  targetTables.forEach((t) => { map[t] = new Set(); });
  try {
    const [rows] = await pool.query(
      `SELECT TABLE_NAME, COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (?)`,
      [targetTables]
    );
    (rows || []).forEach((r) => {
      const t = String(r.TABLE_NAME || '').toLowerCase();
      const c = String(r.COLUMN_NAME || '').toLowerCase();
      if (!map[t]) map[t] = new Set();
      map[t].add(c);
    });
  } catch (err) {
    console.warn('Notice inspecting schema columns in universalSearch:', err.message);
  }
  cachedSchemaMap = map;
  cachedSchemaExpiry = Date.now() + 5 * 60 * 1000;
  return map;
}

function hasCol(schema, table, col) {
  return Boolean(schema[table] && schema[table].has(String(col).toLowerCase()));
}

function hasTable(schema, table) {
  return Boolean(schema[table] && schema[table].size > 0);
}

function isBranchSuppressed(panelUser) {
  if (!panelUser) return false;
  if (Number(panelUser.is_universal) === 1 || panelUser.is_universal === true) return true;
  const roleStr = String(panelUser.role || '').toUpperCase();
  return roleStr === 'SANCTION' || (roleStr.includes('SANCTION') && (roleStr.includes('HEAD') || roleStr.includes('OFFICER') || roleStr.includes('MANAGER')));
}

function normalizeStaffMeta(staffRow, branchNameMap) {
  if (!staffRow) return null;
  const suppressed = isBranchSuppressed(staffRow);
  const bId = staffRow.branch_id;
  const branchName = suppressed ? null : (staffRow.branch_name || (bId && branchNameMap[bId]) || null);
  return {
    id: staffRow.id || null,
    name: staffRow.name ? String(staffRow.name).trim() : null,
    role: staffRow.role ? String(staffRow.role).trim() : null,
    branch: branchName,
    is_universal: Number(staffRow.is_universal) === 1,
  };
}

function resolveDepartmentInfo(row) {
  const leadStatus = String(row.lead_status || '').trim().toUpperCase();
  const stage = String(row.current_stage || '').trim().toUpperCase();
  const loanStatus = String(row.loan_status || '').trim().toUpperCase();
  const combined = `${leadStatus} ${stage} ${loanStatus}`;

  const isClosed = Boolean(
    row.closed_at ||
    row.settled_at ||
    ['CLOSED', 'PAID', 'SETTLED', 'FORECLOSED', 'WRITTEN_OFF'].includes(leadStatus) ||
    ['CLOSED', 'PAID', 'SETTLED', 'FORECLOSED', 'WRITTEN_OFF'].includes(loanStatus)
  );
  if (combined.includes('REJECT') || combined.includes('DECLIN')) {
    return { departmentKey: 'REJECTED', department: 'Rejected' };
  }
  if (combined.includes('HOLD')) {
    return { departmentKey: 'HOLD', department: 'On Hold' };
  }
  if (isClosed) {
    return { departmentKey: 'CLOSED', department: 'Closed' };
  }
  if (
    row.collection_agent ||
    row.la_assigned_agent ||
    ['COLLECTION', 'OVERDUE', 'SEVERE_OVERDUE', 'DEFAULTED', 'IN_COLLECTION', 'NPA'].some((k) => combined.includes(k))
  ) {
    return { departmentKey: 'COLLECTION', department: 'Collection' };
  }
  if (
    row.loan_account_pk ||
    ['DISBURSED', 'ACTIVE'].includes(leadStatus) ||
    ['DISBURSED', 'ACTIVE'].includes(loanStatus)
  ) {
    return { departmentKey: 'ACTIVE_LOAN', department: 'Active Loan' };
  }
  if (combined.includes('ACCOUNT') || combined.includes('DISBURSEMENT')) {
    return { departmentKey: 'ACCOUNTS', department: 'Accounts' };
  }
  if (combined.includes('SANCTION') || combined.includes('APPROV')) {
    return { departmentKey: 'SANCTION', department: 'Sanction' };
  }
  if (combined.includes('CREDIT') || row.credit_assigned_to) {
    return { departmentKey: 'CREDIT', department: 'Credit' };
  }
  return { departmentKey: 'TELECALLER', department: 'Telecaller / RM' };
}

function pickHolderInfo(departmentKey, custody, staffByName, fallbackBranchName) {
  const slotMap = {
    TELECALLER: { slot: custody.rm, defaultRole: 'Relationship Manager' },
    CREDIT: { slot: custody.credit, defaultRole: 'Credit Manager' },
    SANCTION: { slot: custody.sanction, defaultRole: 'Sanction Officer' },
    ACCOUNTS: { slot: custody.accounts, defaultRole: 'Accounts Officer' },
    ACTIVE_LOAN: { slot: custody.collection.name ? custody.collection : custody.accounts, defaultRole: 'Collection Officer' },
    COLLECTION: { slot: custody.collection, defaultRole: 'Collection Executive' },
    CLOSED: { slot: custody.collection.name ? custody.collection : custody.accounts, defaultRole: 'Collection Executive' },
    HOLD: { slot: custody.sanction.name ? custody.sanction : custody.credit, defaultRole: 'Review Officer' },
    REJECTED: { slot: custody.credit.name ? custody.credit : custody.rm, defaultRole: 'Review Officer' },
  };
  const chosen = slotMap[departmentKey] || { slot: custody.rm, defaultRole: 'Staff' };
  const name = chosen.slot && chosen.slot.name ? chosen.slot.name : null;
  const staffMeta = name ? staffByName[name.toLowerCase()] : null;
  const suppressed = staffMeta ? staffMeta.is_universal || isBranchSuppressed(staffMeta) : (chosen.slot === custody.sanction && (!staffMeta || !staffMeta.branch));
  return {
    currentHolderName: name || 'Unassigned',
    currentHolderRole: (staffMeta && staffMeta.role) || chosen.defaultRole,
    currentHolderBranch: suppressed ? null : ((chosen.slot && chosen.slot.branch) || (staffMeta && staffMeta.branch) || fallbackBranchName || null),
  };
}

function stripSearchPrefix(raw) {
  return String(raw || '')
    .trim()
    .replace(/^(?:FL-LEAD-|GP-LEAD-|LEAD-|LN-|APP-)+/i, '')
    .trim();
}

function extractReloanCycle(row) {
  if (row.reloan_cycle && String(row.reloan_cycle).trim()) {
    return String(row.reloan_cycle).trim().toUpperCase();
  }
  const lid = String(row.loan_id || row.loan_account_id || row.loan_account_number || '').toUpperCase();
  const m = lid.match(/-(R\d+)$/);
  if (m && Number(row.is_reloan) === 1) return m[1];
  return null;
}

/**
 * GET /api/leads/universal-search?q=...
 * GET /api/dashboard/universal-search?q=...
 * Cross-department search across leads, users, and loan_accounts with custody & branch visibility
 */
async function universalSearch(req, res) {
  try {
    const rawQ = String(req.query.q || '').trim();
    const limit = Math.min(30, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));

    if (rawQ.length < 2) {
      return res.json({
        success: true,
        query: rawQ,
        total: 0,
        results: [],
        data: [],
      });
    }

    const schema = await getSchemaColumnsMap();
    const scope = await resolveAgentScope(req);

    // Check current staff user's DB universal flag if panel_users exists
    let dbUserUniversal = Boolean(req.user && (req.user.is_universal === 1 || req.user.is_universal === true));
    if (!dbUserUniversal && req.user && req.user.id && hasTable(schema, 'panel_users') && hasCol(schema, 'panel_users', 'is_universal')) {
      const [uCheck] = await pool
        .query('SELECT is_universal, role FROM panel_users WHERE id = ? LIMIT 1', [req.user.id])
        .catch(() => [[]]);
      if (uCheck && uCheck[0]) {
        dbUserUniversal = Number(uCheck[0].is_universal) === 1;
      }
    }

    const strippedQ = stripSearchPrefix(rawQ);
    const isNumericOnly = /^\d+$/.test(strippedQ);
    const numericId = isNumericOnly ? parseInt(strippedQ, 10) : null;
    const digitsOnly = rawQ.replace(/\D/g, '');
    const likeRaw = `%${rawQ}%`;
    const likeStripped = strippedQ && strippedQ !== rawQ ? `%${strippedQ}%` : likeRaw;

    // Build dynamic SELECT expressions safely based on existing columns
    const leadCols = (c, alias) => (hasCol(schema, 'leads', c) ? `l.${c} AS ${alias}` : `NULL AS ${alias}`);
    const userCols = (c, alias) => (hasTable(schema, 'users') && hasCol(schema, 'users', c) ? `u.${c} AS ${alias}` : `NULL AS ${alias}`);
    const laCols = (c, alias) => (hasTable(schema, 'loan_accounts') && hasCol(schema, 'loan_accounts', c) ? `la.${c} AS ${alias}` : `NULL AS ${alias}`);

    const joinUsers = hasTable(schema, 'users') ? 'LEFT JOIN users u ON u.id = l.user_id' : '';
    const joinProfiles = hasTable(schema, 'user_profiles') ? 'LEFT JOIN user_profiles up ON up.user_id = l.user_id' : '';
    const joinBranches = hasTable(schema, 'branches') && hasCol(schema, 'leads', 'branch_id') ? 'LEFT JOIN branches lb ON lb.id = l.branch_id' : '';
    const joinPan = hasTable(schema, 'pan_card_details')
      ? 'LEFT JOIN (SELECT user_id, MAX(pan_number) AS pan_number FROM pan_card_details GROUP BY user_id) pan ON pan.user_id = l.user_id'
      : '';
    const joinCam = hasTable(schema, 'cam_details')
      ? (hasCol(schema, 'cam_details', 'loan_approved')
          ? 'LEFT JOIN (SELECT user_id, MAX(loan_approved) AS loan_approved FROM cam_details GROUP BY user_id) cam ON cam.user_id = l.user_id'
          : '')
      : '';

    let joinLoanAccounts = '';
    if (hasTable(schema, 'loan_accounts')) {
      const joinOnParts = [];
      if (hasCol(schema, 'loan_accounts', 'lead_id')) joinOnParts.push('la.lead_id = l.id');
      if (hasCol(schema, 'leads', 'loan_id')) {
        joinOnParts.push('(l.loan_id IS NOT NULL AND l.loan_id != "" AND la.id = l.loan_id)');
        if (hasCol(schema, 'loan_accounts', 'loan_account_number')) {
          joinOnParts.push('(l.loan_id IS NOT NULL AND l.loan_id != "" AND la.loan_account_number = l.loan_id)');
        }
      }
      if (hasCol(schema, 'loan_accounts', 'user_id') && hasCol(schema, 'leads', 'user_id')) {
        const noLeadMatch = hasCol(schema, 'loan_accounts', 'lead_id') ? 'la.lead_id IS NULL AND ' : '';
        const noLoanIdMatch = hasCol(schema, 'leads', 'loan_id') ? '(l.loan_id IS NULL OR l.loan_id = "") AND ' : '';
        joinOnParts.push(`(${noLeadMatch}${noLoanIdMatch}la.user_id = l.user_id)`);
      }
      if (joinOnParts.length > 0) {
        joinLoanAccounts = `LEFT JOIN loan_accounts la ON (${joinOnParts.join(' OR ')})`;
      }
    }

    const searchClauses = [];
    const searchParams = [];

    if (numericId && Number.isSafeInteger(numericId) && numericId > 0) {
      searchClauses.push('l.id = ?');
      searchParams.push(numericId);
      if (hasCol(schema, 'leads', 'user_id')) {
        searchClauses.push('l.user_id = ?');
        searchParams.push(numericId);
      }
    }

    const likeFields = [];
    for (const c of ['lead_number', 'lead_id', 'loan_id', 'application_no', 'application_id', 'lead_reference_no']) {
      if (hasCol(schema, 'leads', c)) likeFields.push({ expr: `l.${c}`, useStripped: true });
    }
    if (hasTable(schema, 'loan_accounts')) {
      if (hasCol(schema, 'loan_accounts', 'loan_account_number')) likeFields.push({ expr: 'la.loan_account_number', useStripped: true });
      likeFields.push({ expr: 'la.id', useStripped: true });
      if (hasCol(schema, 'loan_accounts', 'borrower')) likeFields.push({ expr: 'la.borrower', useStripped: false });
      if (hasCol(schema, 'loan_accounts', 'phone')) likeFields.push({ expr: 'la.phone', useStripped: false });
      if (hasCol(schema, 'loan_accounts', 'email')) likeFields.push({ expr: 'la.email', useStripped: false });
    }
    for (const c of ['name', 'mobile', 'alternate_mobile', 'pan_number', 'email']) {
      if (hasCol(schema, 'leads', c)) likeFields.push({ expr: `l.${c}`, useStripped: false });
    }
    if (hasTable(schema, 'users')) {
      for (const c of ['name', 'mobile_number', 'phone', 'pan_number', 'email', 'lead_number', 'application_number']) {
        if (hasCol(schema, 'users', c)) likeFields.push({ expr: `u.${c}`, useStripped: false });
      }
      if (hasCol(schema, 'users', 'first_name') || hasCol(schema, 'users', 'last_name')) {
        const fn = hasCol(schema, 'users', 'first_name') ? 'u.first_name' : "''";
        const ln = hasCol(schema, 'users', 'last_name') ? 'u.last_name' : "''";
        likeFields.push({ expr: `CONCAT_WS(' ', ${fn}, ${ln})`, useStripped: false });
      }
    }
    if (hasTable(schema, 'user_profiles')) {
      if (hasCol(schema, 'user_profiles', 'full_name')) likeFields.push({ expr: 'up.full_name', useStripped: false });
      if (hasCol(schema, 'user_profiles', 'personal_email')) likeFields.push({ expr: 'up.personal_email', useStripped: false });
    }
    if (hasTable(schema, 'pan_card_details')) {
      likeFields.push({ expr: 'pan.pan_number', useStripped: false });
    }

    likeFields.forEach(({ expr, useStripped }) => {
      searchClauses.push(`${expr} LIKE ?`);
      searchParams.push(likeRaw);
      if (useStripped && likeStripped !== likeRaw) {
        searchClauses.push(`${expr} LIKE ?`);
        searchParams.push(likeStripped);
      }
    });

    if (searchClauses.length === 0) {
      return res.json({ success: true, query: rawQ, total: 0, results: [], data: [] });
    }

    // Role / branch / assignment visibility filtering
    const visibilityClauses = [];
    const visibilityParams = [];
    if (!scope.isManager && !dbUserUniversal) {
      if (scope.isTL) {
        const tlNames = [scope.tlName, ...(scope.teamMemberNames || [])]
          .map((n) => String(n || '').trim().toLowerCase())
          .filter(Boolean);
        const tlBranchId = scope.branchId;
        const tlOrParts = [];
        if (tlBranchId && hasCol(schema, 'leads', 'branch_id')) {
          tlOrParts.push('l.branch_id = ?');
          visibilityParams.push(tlBranchId);
        }
        if (tlNames.length > 0) {
          if (hasCol(schema, 'leads', 'collection_agent')) {
            tlOrParts.push(`LOWER(TRIM(COALESCE(l.collection_agent, ''))) IN (${tlNames.map(() => '?').join(',')})`);
            visibilityParams.push(...tlNames);
          }
          if (joinLoanAccounts && hasCol(schema, 'loan_accounts', 'assigned_agent')) {
            tlOrParts.push(`LOWER(TRIM(COALESCE(la.assigned_agent, ''))) IN (${tlNames.map(() => '?').join(',')})`);
            visibilityParams.push(...tlNames);
          }
        }
        if (tlOrParts.length > 0) visibilityClauses.push(`(${tlOrParts.join(' OR ')})`);
      } else {
        const agentNameLower = String(scope.agentName || '').trim().toLowerCase();
        const agentOrParts = [];
        if (agentNameLower) {
          if (hasCol(schema, 'leads', 'collection_agent')) {
            agentOrParts.push("LOWER(TRIM(COALESCE(l.collection_agent, ''))) = ?");
            visibilityParams.push(agentNameLower);
          }
          if (joinLoanAccounts && hasCol(schema, 'loan_accounts', 'assigned_agent')) {
            agentOrParts.push("LOWER(TRIM(COALESCE(la.assigned_agent, ''))) = ?");
            visibilityParams.push(agentNameLower);
          }
          if (hasCol(schema, 'leads', 'FC_agent')) {
            agentOrParts.push("LOWER(TRIM(COALESCE(l.FC_agent, ''))) = ?");
            visibilityParams.push(agentNameLower);
          }
        }
        if (agentOrParts.length > 0) {
          visibilityClauses.push(`(${agentOrParts.join(' OR ')})`);
        } else {
          visibilityClauses.push('1 = 0');
        }
      }
    }

    const whereSqlParts = [`(${searchClauses.join(' OR ')})`];
    const whereParams = [...searchParams];
    if (visibilityClauses.length > 0) {
      whereSqlParts.push(...visibilityClauses);
      whereParams.push(...visibilityParams);
    }

    // Ranking expressions (exact lead_number -> exact numeric ID -> exact mobile -> exact PAN -> l.id DESC)
    const exactLeadParts = [];
    const exactLeadParams = [];
    for (const c of ['lead_number', 'lead_id', 'loan_id']) {
      if (hasCol(schema, 'leads', c)) {
        exactLeadParts.push(`UPPER(TRIM(COALESCE(l.${c}, ''))) = UPPER(?)`);
        exactLeadParams.push(rawQ);
      }
    }
    if (joinLoanAccounts) {
      if (hasCol(schema, 'loan_accounts', 'loan_account_number')) {
        exactLeadParts.push(`UPPER(TRIM(COALESCE(la.loan_account_number, ''))) = UPPER(?)`);
        exactLeadParams.push(rawQ);
      }
      exactLeadParts.push(`UPPER(TRIM(COALESCE(la.id, ''))) = UPPER(?)`);
      exactLeadParams.push(rawQ);
    }

    const exactMobileParts = [];
    const exactMobileParams = [];
    if (digitsOnly.length >= 6) {
      for (const c of ['mobile', 'alternate_mobile']) {
        if (hasCol(schema, 'leads', c)) {
          exactMobileParts.push(`TRIM(COALESCE(l.${c}, '')) = ?`);
          exactMobileParams.push(rawQ);
        }
      }
      if (hasTable(schema, 'users')) {
        for (const c of ['mobile_number', 'phone']) {
          if (hasCol(schema, 'users', c)) {
            exactMobileParts.push(`TRIM(COALESCE(u.${c}, '')) = ?`);
            exactMobileParams.push(rawQ);
          }
        }
      }
    }

    const exactPanParts = [];
    const exactPanParams = [];
    if (hasCol(schema, 'leads', 'pan_number')) {
      exactPanParts.push(`UPPER(TRIM(COALESCE(l.pan_number, ''))) = UPPER(?)`);
      exactPanParams.push(rawQ);
    }
    if (hasTable(schema, 'users') && hasCol(schema, 'users', 'pan_number')) {
      exactPanParts.push(`UPPER(TRIM(COALESCE(u.pan_number, ''))) = UPPER(?)`);
      exactPanParams.push(rawQ);
    }
    if (hasTable(schema, 'pan_card_details')) {
      exactPanParts.push(`UPPER(TRIM(COALESCE(pan.pan_number, ''))) = UPPER(?)`);
      exactPanParams.push(rawQ);
    }

    const rankWhenClauses = [];
    const rankParams = [];
    if (exactLeadParts.length > 0) {
      rankWhenClauses.push(`WHEN (${exactLeadParts.join(' OR ')}) THEN 0`);
      rankParams.push(...exactLeadParams);
    }
    if (numericId && numericId > 0) {
      const idParts = ['l.id = ?'];
      rankParams.push(numericId);
      if (hasCol(schema, 'leads', 'user_id')) {
        idParts.push('l.user_id = ?');
        rankParams.push(numericId);
      }
      rankWhenClauses.push(`WHEN (${idParts.join(' OR ')}) THEN 1`);
    }
    if (exactMobileParts.length > 0) {
      rankWhenClauses.push(`WHEN (${exactMobileParts.join(' OR ')}) THEN 2`);
      rankParams.push(...exactMobileParams);
    }
    if (exactPanParts.length > 0) {
      rankWhenClauses.push(`WHEN (${exactPanParts.join(' OR ')}) THEN 3`);
      rankParams.push(...exactPanParams);
    }
    const rankExpr = rankWhenClauses.length > 0
      ? `CASE ${rankWhenClauses.join(' ')} ELSE 4 END`
      : '4';

    const userFullNameExpr = hasTable(schema, 'users')
      ? `NULLIF(TRIM(CONCAT_WS(' ', ${hasCol(schema, 'users', 'first_name') ? 'u.first_name' : 'NULL'}, ${hasCol(schema, 'users', 'last_name') ? 'u.last_name' : 'NULL'})), '')`
      : 'NULL';

    const selectSql = `
      SELECT
        l.id AS lead_pk,
        ${leadCols('user_id', 'user_id')},
        ${leadCols('lead_number', 'lead_number')},
        ${leadCols('lead_id', 'lead_code')},
        ${leadCols('loan_id', 'loan_id')},
        ${leadCols('application_no', 'application_no')},
        ${leadCols('application_id', 'application_id')},
        ${leadCols('lead_reference_no', 'lead_reference_no')},
        ${leadCols('name', 'lead_name')},
        ${userCols('name', 'user_name')},
        ${userFullNameExpr} AS user_full_name,
        ${hasTable(schema, 'user_profiles') && hasCol(schema, 'user_profiles', 'full_name') ? 'up.full_name' : 'NULL'} AS profile_name,
        ${laCols('borrower', 'la_borrower')},
        ${leadCols('mobile', 'lead_mobile')},
        ${leadCols('alternate_mobile', 'alternate_mobile')},
        ${userCols('mobile_number', 'user_mobile_number')},
        ${userCols('phone', 'user_phone')},
        ${laCols('phone', 'la_phone')},
        ${leadCols('email', 'lead_email')},
        ${userCols('email', 'user_email')},
        ${laCols('email', 'la_email')},
        ${hasTable(schema, 'user_profiles') && hasCol(schema, 'user_profiles', 'personal_email') ? 'up.personal_email' : 'NULL'} AS profile_email,
        ${leadCols('pan_number', 'lead_pan')},
        ${userCols('pan_number', 'user_pan')},
        ${hasTable(schema, 'pan_card_details') ? 'pan.pan_number' : 'NULL'} AS pcd_pan,
        ${leadCols('branch_id', 'branch_id')},
        ${joinBranches ? 'lb.name' : 'NULL'} AS lead_branch_name,
        ${leadCols('status', 'lead_status')},
        ${leadCols('current_stage', 'current_stage')},
        ${leadCols('approved_amount', 'approved_amount')},
        ${leadCols('requested_amount', 'requested_amount')},
        ${leadCols('loan_applied', 'loan_applied')},
        ${joinCam ? 'cam.loan_approved' : 'NULL'} AS cam_loan_approved,
        ${leadCols('is_reloan', 'is_reloan')},
        ${leadCols('reloan_cycle', 'reloan_cycle')},
        ${leadCols('assigned_to', 'assigned_to')},
        ${leadCols('credit_assigned_to', 'credit_assigned_to')},
        ${leadCols('credit_manager_id', 'credit_manager_id')},
        ${leadCols('sanction_assigned_to', 'sanction_assigned_to')},
        ${leadCols('sanction_manager_id', 'sanction_manager_id')},
        ${leadCols('fi_assigned_to', 'fi_assigned_to')},
        ${leadCols('FC_agent', 'fc_agent')},
        ${leadCols('collection_agent', 'collection_agent')},
        ${leadCols('reviewed_by', 'reviewed_by')},
        ${joinLoanAccounts ? 'la.id' : 'NULL'} AS loan_account_pk,
        ${laCols('loan_account_number', 'loan_account_number')},
        ${laCols('principal', 'la_principal')},
        ${laCols('principal_amount', 'la_principal_amount')},
        ${laCols('status', 'loan_status')},
        ${laCols('assigned_agent', 'la_assigned_agent')},
        ${laCols('closed_at', 'closed_at')},
        ${laCols('settled_at', 'settled_at')},
        ${rankExpr} AS match_rank
      FROM leads l
      ${joinUsers}
      ${joinProfiles}
      ${joinBranches}
      ${joinPan}
      ${joinCam}
      ${joinLoanAccounts}
      WHERE ${whereSqlParts.join(' AND ')}
      ORDER BY match_rank ASC, l.id DESC
      LIMIT ?
    `;

    const finalParams = [...rankParams, ...whereParams, limit * 3];
    const [rawMatchedRows] = await pool.query(selectSql, finalParams);

    const seenLeadPks = new Set();
    const matchedRows = [];
    for (const r of rawMatchedRows || []) {
      if (seenLeadPks.has(r.lead_pk)) continue;
      seenLeadPks.add(r.lead_pk);
      matchedRows.push(r);
      if (matchedRows.length >= limit) break;
    }

    if (matchedRows.length === 0) {
      return res.json({
        success: true,
        query: rawQ,
        total: 0,
        results: [],
        data: [],
      });
    }

    // Batch-load branches, panel_users, and latest logs ONLY for matched leads
    const matchedLeadIds = [...new Set(matchedRows.map((r) => r.lead_pk).filter(Boolean))];
    const matchedStringKeys = [
      ...new Set(
        matchedRows
          .flatMap((r) => [
            r.lead_pk ? String(r.lead_pk) : null,
            r.lead_number,
            r.lead_code,
            r.loan_id,
            r.loan_account_pk,
            r.loan_account_number,
          ])
          .filter(Boolean)
          .map((v) => String(v).trim())
      ),
    ];

    const panelHasUniversal = hasCol(schema, 'panel_users', 'is_universal');
    const lahHasUserId = hasCol(schema, 'lead_assignment_history', 'user_id');
    const cplUserExpr = hasCol(schema, 'collection_panel_logs', 'user_name')
      ? 'user_name'
      : (hasCol(schema, 'collection_panel_logs', 'officer_name') ? 'officer_name AS user_name' : 'NULL AS user_name');
    const [
      [branchRows],
      [panelUserRows],
      [tlcLogs],
      [crdLogs],
      [sncPanelLogs],
      [panelLogs],
      [assignLogs],
      [collLogs],
    ] = await Promise.all([
      hasTable(schema, 'branches')
        ? pool.query('SELECT id, name, code FROM branches').catch(() => [[]])
        : Promise.resolve([[]]),
      hasTable(schema, 'panel_users')
        ? pool.query(`SELECT id, name, role, branch_id${panelHasUniversal ? ', is_universal' : ', 0 AS is_universal'} FROM panel_users`).catch(() => [[]])
        : Promise.resolve([[]]),
      hasTable(schema, 'telecaller_panel_logs') && matchedStringKeys.length > 0
        ? pool.query(
            `SELECT lead_id, panel_user_id, user_name, action, created_at
             FROM telecaller_panel_logs
             WHERE lead_id IN (?) AND user_name IS NOT NULL
             ORDER BY id DESC`,
            [matchedStringKeys]
          ).catch(() => [[]])
        : Promise.resolve([[]]),
      hasTable(schema, 'credit_panel_logs') && matchedStringKeys.length > 0
        ? pool.query(
            `SELECT lead_id, panel_user_id, user_name, action, created_at
             FROM credit_panel_logs
             WHERE lead_id IN (?) AND user_name IS NOT NULL
             ORDER BY id DESC`,
            [matchedStringKeys]
          ).catch(() => [[]])
        : Promise.resolve([[]]),
      hasTable(schema, 'sanction_panel_logs') && matchedStringKeys.length > 0
        ? pool.query(
            `SELECT lead_id, panel_user_id, user_name, action, created_at
             FROM sanction_panel_logs
             WHERE lead_id IN (?) AND user_name IS NOT NULL
             ORDER BY id DESC`,
            [matchedStringKeys]
          ).catch(() => [[]])
        : Promise.resolve([[]]),
      hasTable(schema, 'panel_logs') && matchedStringKeys.length > 0
        ? pool.query(
            `SELECT lead_id, ${hasCol(schema, 'panel_logs', 'panel_name') ? 'panel_name' : 'NULL AS panel_name'}, panel_user_id, user_name, action, created_at
             FROM panel_logs
             WHERE lead_id IN (?) AND user_name IS NOT NULL
             ORDER BY id DESC`,
            [matchedStringKeys]
          ).catch(() => [[]])
        : Promise.resolve([[]]),
      hasTable(schema, 'lead_assignment_history') && (matchedLeadIds.length > 0 || matchedStringKeys.length > 0)
        ? pool.query(
            `SELECT lead_pk, lead_id, stage, ${lahHasUserId ? 'user_id' : 'NULL AS user_id'}, user_name, created_at
             FROM lead_assignment_history
             WHERE (lead_pk IN (?) OR lead_id IN (?)) AND user_name IS NOT NULL
             ORDER BY id DESC`,
            [matchedLeadIds.length ? matchedLeadIds : [-1], matchedStringKeys.length ? matchedStringKeys : ['']]
          ).catch(() => [[]])
        : Promise.resolve([[]]),
      hasTable(schema, 'collection_panel_logs') && matchedStringKeys.length > 0
        ? pool.query(
            `SELECT loan_id, ${hasCol(schema, 'collection_panel_logs', 'panel_user_id') ? 'panel_user_id' : 'NULL AS panel_user_id'}, ${cplUserExpr}, action, created_at
             FROM collection_panel_logs
             WHERE loan_id IN (?)
             ORDER BY id DESC`,
            [matchedStringKeys]
          ).catch(() => [[]])
        : Promise.resolve([[]]),
    ]);

    const branchNameMap = {};
    (branchRows || []).forEach((b) => {
      branchNameMap[b.id] = b.name || b.code || `Branch #${b.id}`;
    });

    const staffById = {};
    const staffByName = {};
    (panelUserRows || []).forEach((pu) => {
      const meta = normalizeStaffMeta(pu, branchNameMap);
      if (meta && meta.id) staffById[meta.id] = meta;
      if (meta && meta.name) staffByName[meta.name.toLowerCase()] = meta;
    });

    const makeCustodyEntry = (rawRef, fallbackBranch) => {
      if (rawRef === null || rawRef === undefined || rawRef === '') {
        return { name: null, branch: null };
      }
      if (typeof rawRef === 'number' || /^\d+$/.test(String(rawRef).trim())) {
        const meta = staffById[Number(rawRef)];
        if (meta) return { name: meta.name, branch: meta.branch };
        return { name: null, branch: null };
      }
      const cleanName = String(rawRef).replace(/^(Credit Manager|Sanction Officer|Telecaller):\s*/i, '').trim();
      if (!cleanName || cleanName.toLowerCase() === 'unassigned') return { name: null, branch: null };
      const meta = staffByName[cleanName.toLowerCase()];
      if (meta) return { name: meta.name, branch: meta.branch };
      return { name: cleanName, branch: fallbackBranch || null };
    };

    const tlcByKey = {};
    (tlcLogs || []).forEach((log) => {
      const k = String(log.lead_id || '').trim();
      if (k && !tlcByKey[k]) tlcByKey[k] = log;
    });

    const crdByKey = {};
    (crdLogs || []).forEach((log) => {
      const k = String(log.lead_id || '').trim();
      if (k && !crdByKey[k]) crdByKey[k] = log;
    });

    const genericLogNames = new Set(['sanction officer', 'sanction manager', 'credit manager', 'telecaller', 'unassigned', 'rejected', 'approved']);
    const skipSanctionActions = new Set(['SANCTION_ACCEPTED', 'SANCTION_SENT', 'CREDIT_APPROVE', 'CREDIT_DECISION', 'DOC_VIEW']);
    const sncPanelByKey = {};
    (sncPanelLogs || []).forEach((log) => {
      const k = String(log.lead_id || '').trim();
      const act = String(log.action || '').toUpperCase();
      if (!k || skipSanctionActions.has(act)) return;
      const uName = String(log.user_name || '').trim().toLowerCase();
      if (!log.panel_user_id && genericLogNames.has(uName)) return;
      if (!sncPanelByKey[k]) sncPanelByKey[k] = log;
    });

    const panelByKeyStage = {};
    (panelLogs || []).forEach((log) => {
      const k = String(log.lead_id || '').trim();
      const pName = String(log.panel_name || log.action || '').toUpperCase();
      if (!k) return;
      if ((pName.includes('TELECALLER') || pName.includes('RM')) && !panelByKeyStage[`RM_${k}`]) panelByKeyStage[`RM_${k}`] = log;
      if (pName.includes('CREDIT') && !panelByKeyStage[`CREDIT_${k}`]) panelByKeyStage[`CREDIT_${k}`] = log;
      if (pName.includes('SANCTION') && !panelByKeyStage[`SANCTION_${k}`]) panelByKeyStage[`SANCTION_${k}`] = log;
      if (pName.includes('ACCOUNT') && !panelByKeyStage[`ACCOUNTS_${k}`]) panelByKeyStage[`ACCOUNTS_${k}`] = log;
      if (pName.includes('COLLECTION') && !panelByKeyStage[`COLLECTION_${k}`]) panelByKeyStage[`COLLECTION_${k}`] = log;
    });

    const assignByKeyStage = {};
    (assignLogs || []).forEach((log) => {
      const stage = String(log.stage || '').toUpperCase();
      for (const k of [log.lead_pk ? String(log.lead_pk) : null, log.lead_id ? String(log.lead_id).trim() : null].filter(Boolean)) {
        const compKey = `${stage}_${k}`;
        if (!assignByKeyStage[compKey]) assignByKeyStage[compKey] = log;
      }
    });

    const collByKey = {};
    (collLogs || []).forEach((log) => {
      const k = String(log.loan_id || '').trim();
      if (k && (log.user_name || log.officer_name || log.panel_user_id) && !collByKey[k]) collByKey[k] = log;
    });

    const findLog = (row, lookup, prefix = '') => {
      const keys = [
        row.lead_pk ? String(row.lead_pk) : null,
        row.lead_number,
        row.lead_code,
        row.loan_id,
        row.loan_account_pk,
        row.loan_account_number,
      ]
        .filter(Boolean)
        .map((v) => `${prefix}${String(v).trim()}`);
      for (const k of keys) {
        if (lookup[k]) return lookup[k];
      }
      return null;
    };

    const results = matchedRows.map((row) => {
      const leadBranchName = row.lead_branch_name || (row.branch_id && branchNameMap[row.branch_id]) || null;

      const tlcLog = findLog(row, tlcByKey) || findLog(row, panelByKeyStage, 'RM_') || findLog(row, assignByKeyStage, 'TELECALLER_');
      const crdLog = findLog(row, crdByKey) || findLog(row, panelByKeyStage, 'CREDIT_') || findLog(row, assignByKeyStage, 'CREDIT_');
      const sncPanelLog = findLog(row, sncPanelByKey);
      const sncAssignLog = findLog(row, assignByKeyStage, 'SANCTION_');
      const sncLog = findLog(row, panelByKeyStage, 'SANCTION_');
      const accLog = findLog(row, assignByKeyStage, 'ACCOUNTS_') || findLog(row, panelByKeyStage, 'ACCOUNTS_');
      const colLog = findLog(row, collByKey) || findLog(row, panelByKeyStage, 'COLLECTION_') || findLog(row, assignByKeyStage, 'COLLECTION_');

      const rmCustody = makeCustodyEntry(
        row.assigned_to || (tlcLog && (tlcLog.panel_user_id || tlcLog.user_name)),
        leadBranchName
      );
      const crdFallbackFromLead = (() => {
        const refId = row.credit_assigned_to || row.credit_manager_id;
        if (!refId) return null;
        const m = /^\d+$/.test(String(refId).trim()) ? staffById[Number(refId)] : null;
        // Avoid misattributing a SANCTION officer (stored in credit_assigned_to on older sanction rejects) as Credit
        if (m && String(m.role || '').toUpperCase().includes('SANCTION')) return null;
        return refId;
      })();
      const creditCustody = makeCustodyEntry(
        crdFallbackFromLead || (crdLog && (crdLog.panel_user_id || crdLog.user_name)) || row.reviewed_by,
        leadBranchName
      );
      const sncFromCreditField = (() => {
        const refId = row.credit_assigned_to || row.credit_manager_id;
        if (!refId || !/^\d+$/.test(String(refId).trim())) return null;
        const m = staffById[Number(refId)];
        return m && String(m.role || '').toUpperCase().includes('SANCTION') ? m.id : null;
      })();
      const sanctionRef =
        row.sanction_assigned_to ||
        row.sanction_manager_id ||
        (sncPanelLog && (sncPanelLog.panel_user_id || sncPanelLog.user_name)) ||
        (sncAssignLog && (sncAssignLog.panel_user_id || sncAssignLog.user_id || sncAssignLog.user_name)) ||
        (sncLog && (sncLog.panel_user_id || sncLog.user_name)) ||
        sncFromCreditField;
      const sanctionCustody = makeCustodyEntry(
        sanctionRef,
        null // Sanction head branch suppressed by policy
      );
      if (sanctionCustody.name) {
        const sMeta = staffByName[sanctionCustody.name.toLowerCase()];
        if (!sMeta || isBranchSuppressed(sMeta)) sanctionCustody.branch = null;
      }
      const accountsCustody = makeCustodyEntry(
        accLog && (accLog.panel_user_id || accLog.user_id || accLog.user_name),
        leadBranchName
      );
      const collectionCustody = makeCustodyEntry(
        row.collection_agent || row.la_assigned_agent || (colLog && (colLog.panel_user_id || colLog.officer_name || colLog.user_name)),
        leadBranchName
      );

      const custody = {
        rm: rmCustody,
        credit: creditCustody,
        sanction: sanctionCustody,
        accounts: accountsCustody,
        collection: collectionCustody,
      };

      const { departmentKey, department } = resolveDepartmentInfo(row);
      const holder = pickHolderInfo(departmentKey, custody, staffByName, leadBranchName);

      const reloanCycle = extractReloanCycle(row);
      const isReloan = Number(row.is_reloan) === 1 || (Boolean(reloanCycle) && Number(row.is_reloan) !== 0);

      const resolvedLoanId = row.loan_account_number || row.loan_account_pk || row.loan_id || null;
      const resolvedLeadNumber = row.lead_number || row.lead_code || `LEAD-${row.lead_pk}`;
      const resolvedName = row.lead_name || row.user_full_name || row.user_name || row.profile_name || row.la_borrower || 'Unknown Customer';
      const resolvedMobile = row.lead_mobile || row.user_mobile_number || row.user_phone || row.la_phone || row.alternate_mobile || '';
      const resolvedPan = row.lead_pan || row.user_pan || row.pcd_pan || '';
      const resolvedEmail = row.lead_email || row.user_email || row.profile_email || row.la_email || '';
      const resolvedAmount = Number(
        row.la_principal_amount ||
        row.la_principal ||
        row.approved_amount ||
        row.cam_loan_approved ||
        row.requested_amount ||
        row.loan_applied ||
        0
      ) || 0;

      return {
        id: row.lead_pk,
        leadId: row.lead_pk,
        lead_id: row.lead_pk,
        user_id: row.user_id || null,
        lead_number: resolvedLeadNumber,
        loan_id: resolvedLoanId,
        loan_account_number: row.loan_account_number || row.loan_account_pk || null,
        application_no: row.application_no || row.application_id || null,
        lead_reference_no: row.lead_reference_no || null,
        name: resolvedName,
        mobile: resolvedMobile,
        pan_number: resolvedPan,
        email: resolvedEmail,
        loan_amount: resolvedAmount,
        status: row.loan_status || row.lead_status || 'NEW',
        current_stage: row.current_stage || row.lead_status || 'NEW',
        is_reloan: isReloan,
        reloan_cycle: isReloan ? (reloanCycle || 'R1') : null,
        department,
        departmentKey,
        leadBranchName,
        currentHolderName: holder.currentHolderName,
        currentHolderRole: holder.currentHolderRole,
        currentHolderBranch: holder.currentHolderBranch,
        custody,
        inCollectionPanel: ['ACTIVE_LOAN', 'COLLECTION', 'CLOSED'].includes(departmentKey) && Boolean(resolvedLoanId),
      };
    });

    return res.json({
      success: true,
      query: rawQ,
      total: results.length,
      results,
      data: results,
    });
  } catch (error) {
    console.error('Universal Search Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to perform universal search',
      error: error.message,
    });
  }
}

module.exports = {
  universalSearch,
  resolveDepartmentInfo,
  stripSearchPrefix,
  pickHolderInfo,
};
