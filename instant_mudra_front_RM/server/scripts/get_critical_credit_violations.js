const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function getCriticalCreditViolations() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const [leads] = await conn.query(`
    SELECT 
      l.id,
      l.lead_number,
      l.name,
      l.mobile,
      l.status,
      l.assigned_to,
      pu.name as rm_name,
      b.name as branch_name,
      tl.name as tl_name,
      DATE_FORMAT(CONVERT_TZ(l.updated_at, '+00:00', '+05:30'), '%d-%b-%Y %h:%i %p') as sent_at_ist
    FROM leads l
    LEFT JOIN panel_users pu ON l.assigned_to = pu.id
    LEFT JOIN branches b ON pu.branch_id = b.id
    LEFT JOIN panel_users tl ON pu.team_leader_id = tl.id
    WHERE l.status IN ('SENT_TO_CREDIT', 'SENT_TO_SANCTION', 'CAM_SAVED', 'CREDIT_HOLD')
      AND l.assigned_to IS NOT NULL
    ORDER BY l.id DESC
  `);

  const zeroDocsList = [];
  const noIncomeList = [];
  const noBankStatementList = [];

  for (const l of leads) {
    const [docs] = await conn.query(`
      SELECT doc_type, file_name, uploaded_by, created_at 
      FROM customer_documents 
      WHERE lead_id = ? OR lead_id = ? OR (user_id = (SELECT user_id FROM leads WHERE id = ?) AND user_id IS NOT NULL)
    `, [l.id, String(l.id), l.id]);

    const allTypes = docs.map(d => (d.doc_type || '').toLowerCase());
    
    // Customer docs (excluding bureau reports like CRIF/CIBIL)
    const customerDocs = docs.filter(d => {
      const t = (d.doc_type || '').toLowerCase();
      return !t.includes('crif') && !t.includes('cibil') && !t.includes('bureau') && !t.includes('cam');
    });

    const hasBank = allTypes.some(t => t.includes('bank') || t.includes('statement') || t.includes('bsa'));
    const hasSalary = allTypes.some(t => t.includes('salary') || t.includes('slip') || t.includes('payslip'));
    const hasKyc = allTypes.some(t => t.includes('pan') || t.includes('aadhaar') || t.includes('selfie') || t.includes('voter'));

    if (customerDocs.length === 0) {
      zeroDocsList.push({
        lead_id: l.id,
        lead_number: l.lead_number,
        customer: l.name,
        mobile: l.mobile,
        rm_name: l.rm_name || `RM #${l.assigned_to}`,
        branch: l.branch_name || 'N/A',
        tl: l.tl_name || 'N/A',
        status: l.status,
        sent_at: l.sent_at_ist,
        total_docs: docs.length,
        notes: docs.length === 0 ? 'Completely 0 documents' : 'Only System CRIF Report, 0 Customer Docs'
      });
    } else if (!hasBank && !hasSalary) {
      noIncomeList.push({
        lead_id: l.id,
        lead_number: l.lead_number,
        customer: l.name,
        mobile: l.mobile,
        rm_name: l.rm_name || `RM #${l.assigned_to}`,
        branch: l.branch_name || 'N/A',
        tl: l.tl_name || 'N/A',
        status: l.status,
        sent_at: l.sent_at_ist,
        existing_docs: customerDocs.map(d => d.doc_type).join(', '),
        notes: 'Only basic KYC uploaded; NO Bank Statement & NO Salary Slip'
      });
    } else if (!hasBank) {
      noBankStatementList.push({
        lead_id: l.id,
        lead_number: l.lead_number,
        customer: l.name,
        mobile: l.mobile,
        rm_name: l.rm_name || `RM #${l.assigned_to}`,
        branch: l.branch_name || 'N/A',
        tl: l.tl_name || 'N/A',
        status: l.status,
        sent_at: l.sent_at_ist,
        existing_docs: customerDocs.map(d => d.doc_type).join(', '),
        notes: 'NO Bank Statement uploaded'
      });
    }
  }

  console.log('=== 1. ZERO CUSTOMER DOCUMENTS UPLOADED (BLANK / ONLY CRIF) ===');
  console.table(zeroDocsList);

  console.log('\n=== 2. ZERO INCOME PROOF (NO BANK STATEMENT & NO SALARY SLIP) ===');
  console.table(noIncomeList);

  console.log('\n=== 3. NO BANK STATEMENT (CRITICAL DEFICIENCY) ===');
  console.table(noBankStatementList);

  await conn.end();
}

getCriticalCreditViolations().catch(console.error);
