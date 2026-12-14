const { pool } = require('../config/db');

async function inspectTables() {
  const tables = [
    'loan_accounts',
    'collections',
    'emi_collections',
    'enach_mandates',
    'repayment_schedules',
    'loan_repayments',
    'payment_records',
    'collection_officers',
    'cam_details'
  ];

  for (const t of tables) {
    try {
      const [cols] = await pool.query(`DESCRIBE ${t}`);
      const [count] = await pool.query(`SELECT COUNT(*) as c FROM ${t}`);
      const [sample] = await pool.query(`SELECT * FROM ${t} LIMIT 2`);
      console.log(`\n================== TABLE: ${t} (Rows: ${count[0].c}) ==================`);
      console.log('Columns:', cols.map((c) => c.Field).join(', '));
      if (sample.length > 0) {
        console.log('Sample Row 1:', sample[0]);
      }
    } catch (e) {
      console.log(`\n================== TABLE: ${t} ERROR: ${e.message} ==================`);
    }
  }

  process.exit(0);
}

inspectTables();
