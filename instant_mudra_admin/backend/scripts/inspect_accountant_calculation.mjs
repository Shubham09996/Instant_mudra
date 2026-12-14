import { pool } from '../src/config/db.js';

async function inspect() {
  try {
    console.log('=== 1. LOAN_ACCOUNTS RAW DATA ===');
    const [loans] = await pool.query(`
      SELECT *
      FROM loan_accounts
    `);
    console.log(`Found ${loans.length} loans in loan_accounts:`);
    console.table(loans);

    let sumPrincipal = 0;
    let sumDisbursed = 0;
    let sumTotalPaid = 0;
    let sumOutstanding = 0;

    for (const l of loans) {
      sumPrincipal += Number(l.principal || 0);
      sumDisbursed += Number(l.bank_disbursed_amount || l.principal || 0);
      sumTotalPaid += Number(l.total_paid || 0);
      sumOutstanding += Number(l.outstanding || 0);
    }

    console.log({
      sumPrincipal,
      sumDisbursed,
      sumTotalPaid,
      sumOutstanding
    });

    console.log('=== 2. LEADS DISBURSED / READY ===');
    const [leadsDisbursed] = await pool.query(`
      SELECT status, count(*) as count, sum(CAST(loan_applied AS DECIMAL(15,2))) as sum_applied
      FROM leads
      GROUP BY status
    `);
    console.table(leadsDisbursed);

    console.log('=== 3. CAM DETAILS SCHEMA & DATA ===');
    const [camCols] = await pool.query(`DESCRIBE cam_details`);
    console.table(camCols);



    console.log('=== 4. LOAN ACCOUNTS SCHEMA ===');
    const [loanCols] = await pool.query(`DESCRIBE loan_accounts`);
    console.table(loanCols);

    const [loanDetail] = await pool.query(`
      SELECT 
        id, 
        principal, 
        bank_disbursed_amount, 
        (principal - bank_disbursed_amount) as upfront_deduction,
        total_repayable,
        outstanding,
        total_paid
      FROM loan_accounts
    `);
    console.table(loanDetail);

    console.log('=== 5. AGGREGATES & SUMMARY ===');
    const [agg] = await pool.query(`
      SELECT 
        COUNT(*) as total_loans,
        SUM(principal) as total_principal,
        SUM(bank_disbursed_amount) as total_net_disbursed,
        SUM(principal - bank_disbursed_amount) as total_upfront_deductions,
        SUM(total_repayable) as total_repayable_amt,
        SUM(outstanding) as total_outstanding,
        SUM(total_paid) as total_paid
      FROM loan_accounts
    `);
    console.log('Loan Accounts Aggregates:', agg[0]);

    console.log('=== 6. FEE & GST CALCULATION TEST ===');
    const [camRows] = await pool.query(`
      SELECT 
        la.id as loan_id,
        la.principal,
        la.bank_disbursed_amount,
        (la.principal - la.bank_disbursed_amount) as deduction,
        l.id as lead_pk,
        l.lead_id,
        c.processing_fee,
        c.gst_on_processing_fee
      FROM loan_accounts la
      LEFT JOIN leads l ON (la.id = l.loan_id OR la.id = l.lead_id)
      LEFT JOIN cam_details c ON (l.lead_id = c.lead_id)
      WHERE la.status IN ('Active', 'OPEN', 'Closed', 'Overdue', 'Disbursed') OR la.bank_disbursed_on IS NOT NULL
    `);
    console.log(`Total joined rows: ${camRows.length}`);
    console.table(camRows);

    console.log('=== 7. DETAILED CHECK OF EVERY ROW ===');
    let totalCorrectPF = 0;
    let totalCorrectGST = 0;
    let totalDed = 0;
    let totalP = 0;
    let totalNetD = 0;

    for (const r of camRows) {
      const p = Number(r.principal);
      const d = Number(r.bank_disbursed_amount);
      const ded = p - d;
      const pf = Number(r.processing_fee);
      const gst = Number(r.gst_on_processing_fee);
      const expectedPF = p * 0.10;
      const expectedGST = expectedPF * 0.18;
      const expectedDed = expectedPF + expectedGST; // 11.8%

      if (pf !== expectedPF || Math.abs(gst - expectedGST) > 1 || Math.abs(ded - expectedDed) > 1) {
        console.log(`[ANOMALY] Loan ${r.loan_id} (${r.lead_id}):`);
        console.log(`  Principal: ${p}, NetDisbursed: ${d}, Deduction: ${ded}`);
        console.log(`  Stored PF: ${pf} (Expected: ${expectedPF})`);
        console.log(`  Stored GST: ${gst} (Expected: ${expectedGST})`);
        console.log(`  Expected Deduction: ${expectedDed}`);
      }

      totalCorrectPF += expectedPF;
      totalCorrectGST += expectedGST;
      totalDed += ded;
      totalP += p;
      totalNetD += d;
    }

    console.log({
      totalP,
      totalNetD,
      totalDed,
      totalCorrectPF,
      totalCorrectGST,
      sumExpectedDeduction: totalCorrectPF + totalCorrectGST
    });

    process.exit(0);





  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

inspect();
