const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function deepAuditCreditDocs() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  // Let's get all distinct doc_type in customer_documents
  const [docTypes] = await conn.query('SELECT DISTINCT doc_type FROM customer_documents');
  console.log('All doc_types present in DB:', docTypes.map(d => d.doc_type));

  // Let's check all leads sent to credit
  const [leads] = await conn.query(`
    SELECT 
      l.id,
      l.lead_number,
      l.name,
      l.mobile,
      l.status,
      l.assigned_to,
      pu.name as rm_name,
      pu.role as rm_role,
      b.name as branch_name,
      tl.name as tl_name,
      l.created_at,
      l.updated_at
    FROM leads l
    LEFT JOIN panel_users pu ON l.assigned_to = pu.id
    LEFT JOIN branches b ON pu.branch_id = b.id
    LEFT JOIN panel_users tl ON pu.team_leader_id = tl.id
    WHERE l.status IN ('SENT_TO_CREDIT', 'SENT_TO_SANCTION', 'CAM_SAVED', 'CREDIT_HOLD', 'SANCTION_ACCEPTED')
      AND l.assigned_to IS NOT NULL
    ORDER BY l.id DESC
  `);

  console.log(`\nAuditing ${leads.length} leads sent to Credit...`);

  const results = [];

  for (const l of leads) {
    // Fetch docs for this lead
    const [docs] = await conn.query(`
      SELECT doc_type, file_name, file_path, uploaded_by, created_at 
      FROM customer_documents 
      WHERE lead_id = ? OR lead_id = ? OR (user_id = (SELECT user_id FROM leads WHERE id = ?) AND user_id IS NOT NULL)
    `, [l.id, String(l.id), l.id]);

    const allTypes = docs.map(d => d.doc_type);
    
    // Check real customer documents vs automated bureau/system reports
    const customerDocs = docs.filter(d => {
      const t = (d.doc_type || '').toUpperCase();
      return !t.includes('CRIF') && !t.includes('CIBIL') && !t.includes('BUREAU') && !t.includes('CAM');
    });

    const hasBankStatement = allTypes.some(t => t.includes('BANK') || t.includes('STATEMENT'));
    const hasSalarySlip = allTypes.some(t => t.includes('SALARY') || t.includes('PAYSLIP'));
    const hasKyc = allTypes.some(t => t.includes('AADHAAR') || t.includes('PAN') || t.includes('SELFIE') || t.includes('VOTER'));

    results.push({
      lead_id: l.id,
      lead_number: l.lead_number,
      customer: l.name,
      mobile: l.mobile,
      status: l.status,
      rm_name: l.rm_name || `RM #${l.assigned_to}`,
      branch: l.branch_name || 'N/A',
      tl: l.tl_name || 'N/A',
      total_docs: docs.length,
      real_customer_docs_count: customerDocs.length,
      real_doc_types: customerDocs.map(d => d.doc_type).join(', ') || 'NONE',
      has_bank_statement: hasBankStatement,
      has_salary_slip: hasSalarySlip,
      has_kyc: hasKyc,
      sent_at: l.updated_at
    });
  }

  // 1. Completely ZERO real customer documents (only CRIF or completely empty)
  const zeroRealDocs = results.filter(r => r.real_customer_docs_count === 0);
  console.log(`\n=== 1. CASES SENT TO CREDIT WITH ZERO REAL CUSTOMER DOCUMENTS (${zeroRealDocs.length} Cases) ===`);
  console.table(zeroRealDocs.map(r => ({
    Lead: r.lead_id,
    Customer: r.customer,
    Mobile: r.mobile,
    RM: r.rm_name,
    Branch: r.branch,
    TL: r.tl,
    TotalDocs: r.total_docs,
    RealDocs: r.real_customer_docs_count,
    Status: r.status
  })));

  // 2. Cases with NO Bank Statement (Critical for salary/credit check)
  const noBankStatement = results.filter(r => !r.has_bank_statement);
  console.log(`\n=== 2. CASES SENT TO CREDIT WITHOUT BANK STATEMENT (${noBankStatement.length} Cases) ===`);
  console.table(noBankStatement.map(r => ({
    Lead: r.lead_id,
    Customer: r.customer,
    Mobile: r.mobile,
    RM: r.rm_name,
    Branch: r.branch,
    TL: r.tl,
    RealDocs: r.real_doc_types,
    Status: r.status
  })));

  // 3. Cases with NO Salary Slip & NO Bank Statement (Zero Income Proof)
  const noIncomeProof = results.filter(r => !r.has_bank_statement && !r.has_salary_slip);
  console.log(`\n=== 3. CASES SENT TO CREDIT WITH ZERO INCOME PROOF (NO BANK STATEMENT & NO SALARY SLIP) (${noIncomeProof.length} Cases) ===`);
  console.table(noIncomeProof.map(r => ({
    Lead: r.lead_id,
    Customer: r.customer,
    Mobile: r.mobile,
    RM: r.rm_name,
    Branch: r.branch,
    TL: r.tl,
    RealDocs: r.real_doc_types,
    Status: r.status
  })));

  await conn.end();
}

deepAuditCreditDocs().catch(console.error);
