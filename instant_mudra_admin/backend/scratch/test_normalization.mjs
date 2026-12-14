import pool from '../src/config/db.js';

async function testNormalization() {
  try {
    console.log('Testing rate card mapping with normalized names:');

    // 1. Aadhar -> Aadhaar DigiLocker
    const [aadhaarFix] = await pool.query(`
      SELECT COUNT(*) as c FROM api_logs WHERE api_name IN ('Aadhar DigiLocker', 'Aadhaar DigiLocker')
    `);
    console.log('Aadhaar DigiLocker total hits:', aadhaarFix[0].c);

    // 2. Statement Analyzer AI
    const [statementFix] = await pool.query(`
      SELECT COUNT(*) as c, SUM(base_cost) as b FROM api_logs WHERE api_name LIKE '%Statement Analyzer%'
    `);
    console.log('Statement Analyzer total hits:', statementFix[0]);

    // 3. Email Verify
    const [emailFix] = await pool.query(`
      SELECT COUNT(*) as c FROM api_logs WHERE api_name IN ('Work Email Verifier Plus', 'Official Email Verify (without OTP)')
    `);
    console.log('Email Verify total hits:', emailFix[0].c);

    // 4. Telecaller Mobile Ref Verify
    const [mobileRefFix] = await pool.query(`
      SELECT COUNT(*) as c FROM api_logs WHERE module_stage = 'TELECALLER' AND api_name LIKE '%Mobile%'
    `);
    console.log('Telecaller Mobile Intelligence total hits:', mobileRefFix[0].c);

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

testNormalization();
