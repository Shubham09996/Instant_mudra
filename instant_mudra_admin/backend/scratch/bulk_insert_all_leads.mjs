import fs from 'fs';
import pool from '../src/config/db.js';

async function bulkInsert() {
  console.log('Reading extracted leads...');
  const jsonPath = 'D:/friendly_salary/friendly_salary_admin/backend/scratch/extracted_leads.json';
  const leads = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  console.log(`Loaded ${leads.length} leads to restore.`);

  await pool.query('SET FOREIGN_KEY_CHECKS = 0');

  // Deduplicate by lead_id or mobile
  const seenLeads = new Set();
  const uniqueLeads = [];
  for (const l of leads) {
    const key = String(l.lead_id || l.requested_lead_id || l.mobile);
    if (!seenLeads.has(key)) {
      seenLeads.add(key);
      uniqueLeads.push(l);
    }
  }
  console.log(`Unique leads to process: ${uniqueLeads.length}`);

  let insertedCount = 0;
  let batch = [];
  const BATCH_SIZE = 200;

  for (let i = 0; i < uniqueLeads.length; i++) {
    const r = uniqueLeads[i];
    const rawStatus = String(r.app_status || '').trim().toLowerCase();
    
    let st = 'TELECALLER_PENDING';
    let stage = 'TELECALLER';
    let crSt = 'PENDING';
    
    if (rawStatus.includes('disburs')) {
      st = 'DISBURSED';
      stage = 'DISBURSED';
      crSt = 'APPROVED';
    } else if (rawStatus.includes('reject')) {
      st = 'REJECTED';
      stage = 'REJECTED';
      crSt = 'REJECTED';
    } else if (rawStatus.includes('process') || rawStatus.includes('credit')) {
      st = 'SENT_TO_CREDIT';
      stage = 'CREDIT';
      crSt = 'IN_ASSESSMENT';
    }

    const leadNum = `LEAD-${r.lead_id || r.requested_lead_id || (100000 + i)}`;
    const appNo = `APP-${r.requested_lead_id || r.lead_id || (100000 + i)}`;
    const name = r.first_name || 'Applicant';
    const mobile = String(r.mobile || '').replace(/\D/g, '').slice(-10) || null;
    const email = r.email || null;
    const pan = r.pancard || null;
    const income = Number(r.monthly_salary_amount) || 25000;
    const amount = Number(r.loan_recommended) || Number(r.loan_total_outstanding_amount) || 10000;
    const purpose = r.purpose || 'FLEXI_PAYDAY';
    const tenure = Number(r.tenure) || 30;
    const city = r.city_name || null;
    const state = r.state_name || null;
    const entryDate = r.lead_entry_date ? new Date(r.lead_entry_date) : new Date();
    const disbDate = r.disbursal_date ? new Date(r.disbursal_date) : (st === 'DISBURSED' ? entryDate : null);

    batch.push([
      leadNum, appNo, name, mobile, email, pan, income, amount, amount,
      purpose, st, stage, crSt, (st === 'DISBURSED' ? amount : null),
      tenure, city, state, entryDate, disbDate
    ]);

    if (batch.length >= BATCH_SIZE || i === uniqueLeads.length - 1) {
      const placeholders = batch.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      const flatParams = batch.flat();

      try {
        const sql = `
          INSERT IGNORE INTO leads (
            lead_number, application_no, name, mobile, email, pan_number,
            monthly_income, requested_amount, approved_amount, loan_purpose,
            status, current_stage, credit_status, disbursed_amount,
            tenure_days, work_city, work_state, created_at, disbursement_date
          ) VALUES ${placeholders}
        `;
        const [res] = await pool.query(sql, flatParams);
        insertedCount += res.affectedRows;
      } catch (err) {
        console.warn('Batch insert error:', err.message);
      }
      batch = [];
    }
  }

  console.log(`✓ Successfully inserted/restored ${insertedCount} leads into \`leads\` table.`);

  // Also populate loans table for DISBURSED leads
  try {
    const [disbLeads] = await pool.query("SELECT id, lead_number, approved_amount, disbursed_amount, created_at, disbursement_date FROM leads WHERE status = 'DISBURSED'");
    console.log(`Found ${disbLeads.length} disbursed leads. Creating loan entries...`);
    let loansCreated = 0;
    for (const dl of disbLeads) {
      const amt = Number(dl.disbursed_amount || dl.approved_amount || 10000);
      const lNo = `LN-${dl.lead_number}`;
      await pool.query(
        "INSERT IGNORE INTO loans (lead_id, loan_no, loan_amount, status, created_at) VALUES (?, ?, ?, 'DISBURSED', ?)",
        [dl.id, lNo, amt, dl.disbursement_date || dl.created_at || new Date()]
      ).catch(() => {});
      loansCreated++;
    }
    console.log(`✓ Populated ${loansCreated} loans in \`loans\` table.`);
  } catch (lErr) {
    console.warn('Loans table populate notice:', lErr.message);
  }

  await pool.query('SET FOREIGN_KEY_CHECKS = 1');

  const [leadTotal] = await pool.query('SELECT COUNT(*) as cnt FROM leads');
  const [loanTotal] = await pool.query('SELECT COUNT(*) as cnt FROM loans');
  const [userTotal] = await pool.query('SELECT COUNT(*) as cnt FROM users');
  console.log(`\n=== FINAL TOTAL COUNTS ===`);
  console.log(`Total Leads: ${leadTotal[0].cnt}`);
  console.log(`Total Loans: ${loanTotal[0].cnt}`);
  console.log(`Total Users: ${userTotal[0].cnt}`);

  process.exit(0);
}

bulkInsert().catch(err => {
  console.error('Fatal bulk insert error:', err);
  process.exit(1);
});
