import pool from '../src/config/db.js';

async function normalizeDatabaseLogs() {
  try {
    // 1. Clean duplicates from rate card
    await pool.query("DELETE FROM api_rate_card WHERE api_name = 'Aadhar DigiLocker'");

    // 2. Normalize api_logs names
    const [r1] = await pool.query("UPDATE api_logs SET api_name = 'Aadhaar DigiLocker', base_cost = 3.00, unit_cost = 3.54 WHERE api_name = 'Aadhar DigiLocker'");
    console.log('Aadhaar DigiLocker normalized:', r1.affectedRows);

    const [r2] = await pool.query("UPDATE api_logs SET api_name = 'Official Email Verify (without OTP)', base_cost = 2.00, unit_cost = 2.36 WHERE api_name IN ('Work Email Verifier Plus', 'Email Verification')");
    console.log('Official Email Verify normalized:', r2.affectedRows);

    const [r3] = await pool.query("UPDATE api_logs SET api_name = 'Statement Analyzer AI (Advance)', base_cost = 25.00, unit_cost = 29.50 WHERE api_name LIKE 'Statement Analyzer%'");
    console.log('Statement Analyzer AI normalized:', r3.affectedRows);

    const [r4] = await pool.query("UPDATE api_logs SET api_name = 'Mobile Number Intelligence (2 Reference Numbers Verify)', base_cost = 10.00, unit_cost = 11.80 WHERE api_name = 'Mobile Number Intelligence' AND module_stage = 'TELECALLER'");
    console.log('Telecaller Mobile Ref normalized:', r4.affectedRows);

    const [r5] = await pool.query("UPDATE api_logs SET base_cost = 2.00, unit_cost = 2.36 WHERE api_name = 'PAN Advance' AND (base_cost = 0 OR unit_cost = 0)");
    console.log('PAN Advance zero cost fixed:', r5.affectedRows);

    const [r6] = await pool.query("UPDATE api_logs SET base_cost = 2.79, unit_cost = 3.29 WHERE api_name = 'Get UAN' AND (base_cost = 0 OR unit_cost = 0)");
    console.log('Get UAN zero cost fixed:', r6.affectedRows);

    const [r7] = await pool.query("UPDATE api_logs SET base_cost = 5.00, unit_cost = 5.90 WHERE api_name = 'Mobile Number Intelligence' AND module_stage = 'ONBOARDING' AND (base_cost = 0 OR unit_cost = 0)");
    console.log('Mobile Number Intelligence zero cost fixed:', r7.affectedRows);

    const [r8] = await pool.query("UPDATE api_logs SET base_cost = 25.00, unit_cost = 29.50 WHERE api_name LIKE '%CIBIL%' AND (base_cost = 0 OR unit_cost = 0)");
    console.log('CIBIL zero cost fixed:', r8.affectedRows);

    // Test service breakdown with normalized data
    const [breakdown] = await pool.query(`
      SELECT 
        rc.api_name,
        rc.module_stage,
        rc.base_cost_inr,
        rc.default_cost_inr,
        COUNT(l.id) as hits,
        COALESCE(SUM(l.base_cost), 0) as base_spent,
        COALESCE(SUM(l.unit_cost), 0) as total_spent
      FROM api_rate_card rc
      LEFT JOIN api_logs l ON rc.api_name = l.api_name AND DATE(l.created_at) = CURDATE()
      WHERE rc.is_active = 1
      GROUP BY rc.id, rc.api_name, rc.module_stage, rc.base_cost_inr, rc.default_cost_inr
      ORDER BY 
        CASE rc.module_stage
          WHEN 'ONBOARDING' THEN 1
          WHEN 'TELECALLER' THEN 2
          WHEN 'SANCTION' THEN 3
          WHEN 'CREDIT' THEN 4
          ELSE 5
        END,
        rc.id
    `);

    console.log('\nTODAY SERVICE BREAKDOWN (Exact Bharat API match):');
    console.table(breakdown);

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

normalizeDatabaseLogs();
