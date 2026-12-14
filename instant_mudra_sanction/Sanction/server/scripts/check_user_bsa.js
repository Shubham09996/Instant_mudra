const db = require('../config/db');

async function run() {
  try {
    const [rows] = await db.query("SELECT id, lead_number, full_name, name, mobile, mobile_number, status, created_at FROM leads ORDER BY id DESC LIMIT 15");
    console.log("Recent 15 leads in DB:");
    console.table(rows);

    const [bsaRows] = await db.query("SELECT id, lead_id, file_name, status, created_at FROM bank_statement_analysis ORDER BY id DESC LIMIT 10");
    console.log("Recent BSA in DB:");
    console.table(bsaRows);

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

run();
