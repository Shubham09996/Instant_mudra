import pool from '../config/db.js';

export const searchModel = {
  async universalSearch(query, branchId = null) {
    if (!query || query.trim().length < 2) {
      return { customers: [], loans: [], applications: [], staff: [] };
    }

    const s = `%${query.trim()}%`;

    // 1. Search Customers from live users table (filtered by branch if provided)
    const [customers] = await pool.query(`
      SELECT 
        u.id,
        u.mobile_number,
        u.name,
        u.city,
        u.email,
        u.pan_number as pan,
        u.created_at
      FROM users u
      WHERE (u.mobile_number LIKE ? 
         OR u.name LIKE ? 
         OR u.email LIKE ?
         OR u.pan_number LIKE ?
         OR u.id LIKE ?)
         ${branchId ? `AND EXISTS (SELECT 1 FROM leads lb WHERE (lb.user_id = u.id OR lb.mobile = u.mobile_number) AND lb.branch_id = ${Number(branchId)})` : ''}
      LIMIT 10
    `, [s, s, s, s, s]);

    // 2. Search Loans directly from live leads table (branch isolated)
    const [loans] = await pool.query(`
      SELECT 
        l.id as lead_db_id,
        COALESCE(ln.loan_account_number, l.lead_number) as id,
        COALESCE(l.name, u.name, 'Customer') as customer,
        COALESCE(l.mobile, u.mobile_number, '—') as phone,
        COALESCE(l.loan_purpose, 'Personal Loan') as product,
        CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) as applied,
        CAST(COALESCE(ln.total_payable, (COALESCE(ln.principal_amount, l.approved_amount, 0) * 1.08), 0) AS DECIMAL(15,2)) as outstanding,
        CASE WHEN l.status IN ('CLOSED', 'COMPLETED') THEN 'Closed' ELSE 'Active' END as status,
        l.user_id
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN loans ln ON ln.lead_id = l.id
      WHERE (
        l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED')
        OR l.current_stage = 'DISBURSED'
        OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED')
      ) AND (
        l.name LIKE ? 
        OR u.name LIKE ? 
        OR l.id LIKE ? 
        OR l.lead_number LIKE ? 
        OR l.loan_purpose LIKE ? 
        OR l.mobile LIKE ?
        OR u.mobile_number LIKE ?
      )
      ${branchId ? `AND l.branch_id = ${Number(branchId)}` : ''}
      LIMIT 10
    `, [s, s, s, s, s, s, s]);

    // 3. Search Applications from live leads table (branch isolated)
    const [applications] = await pool.query(`
      SELECT 
        l.id,
        l.lead_number,
        l.user_id,
        l.requested_amount as amount,
        l.approved_amount,
        l.loan_purpose as product,
        l.status as stage,
        COALESCE(l.name, u.name, u.mobile_number) as customer,
        COALESCE(l.mobile, u.mobile_number) as mobile_number,
        l.created_at
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      WHERE (l.id LIKE ? 
         OR l.lead_number LIKE ?
         OR l.loan_purpose LIKE ? 
         OR l.name LIKE ? 
         OR l.mobile LIKE ?
         OR u.name LIKE ?)
         ${branchId ? `AND l.branch_id = ${Number(branchId)}` : ''}
      LIMIT 10
    `, [s, s, s, s, s, s]);

    // 4. Search Staff from live panel_users table (branch isolated)
    const [staff] = await pool.query(`
      SELECT id, name, email, phone, role
      FROM panel_users
      WHERE (name LIKE ? OR email LIKE ? OR phone LIKE ? OR role LIKE ?)
      ${branchId ? `AND (branch_id = ${Number(branchId)} OR branch_manager_id = (SELECT manager_id FROM branches WHERE id = ${Number(branchId)} LIMIT 1))` : ''}
      LIMIT 10
    `, [s, s, s, s]);

    return {
      customers: customers.map(c => ({
        id: `CUST-${String(c.id).padStart(3, '0')}`,
        dbId: c.id,
        userId: c.id,
        leadNumber: `LEAD-${c.id}`,
        name: c.name || `User ${c.mobile_number}`,
        mobile: c.mobile_number,
        phone: c.mobile_number,
        city: c.city || '—',
        email: c.email || '—',
        pan: c.pan || '—',
        createdAt: c.created_at
      })),
      loans: loans.map(l => ({
        id: l.id,
        leadDbId: l.lead_db_id,
        customer: l.customer,
        phone: l.phone,
        product: l.product,
        applied: Number(l.applied || 0),
        outstanding: Number(l.outstanding || 0),
        status: l.status
      })),
      applications: applications.map(a => ({
        id: a.lead_number || `LEAD-${a.id}`,
        leadDbId: a.id,
        customer: a.customer,
        phone: a.mobile_number,
        amount: Number(a.approved_amount || a.amount || 0),
        product: a.product || 'Personal Loan',
        stage: a.stage
      })),
      staff: staff.map(st => ({
        id: `EMP-${st.id}`,
        dbId: st.id,
        name: st.name,
        email: st.email,
        phone: st.phone,
        role: st.role
      }))
    };
  }
};

export default searchModel;
