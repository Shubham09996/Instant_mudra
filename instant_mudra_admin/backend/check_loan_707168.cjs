const mysql = require("mysql2/promise");
require("dotenv").config({ path: __dirname + "/.env" });

(async () => {
  const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  // 1. Search for lead 707168 in leads
  const [leads] = await pool.query("SELECT * FROM leads WHERE lead_number LIKE '%707168%' OR id = 707168");
  console.log("--- LEADS ---");
  console.table(leads);

  if (leads.length > 0) {
    const lead = leads[0];
    const userId = lead.user_id;
    console.log("Found lead, user_id:", userId);

    // Check loans table if exists
    try {
      const [loans] = await pool.query("SELECT * FROM loans WHERE lead_id = ? OR user_id = ?", [lead.id, userId]);
      console.log("--- LOANS ---");
      console.table(loans);
    } catch (e) {
      console.log("No loans table or error:", e.message);
    }

    // Check loan_details
    try {
      const [loanDetails] = await pool.query("SELECT * FROM loan_details WHERE lead_id = ? OR user_id = ?", [lead.id, userId]);
      console.log("--- LOAN_DETAILS ---");
      console.table(loanDetails);
    } catch (e) {
      console.log("No loan_details table or error:", e.message);
    }

    // Check repayments or payments or transactions
    const [tables] = await pool.query("SHOW TABLES");
    const tableNames = tables.map(t => Object.values(t)[0]);
    const payTables = tableNames.filter(t => /repay|pay|transact|collect|clos|disburs|settle/i.test(t));
    console.log("Matching tables:", payTables);

    for (const t of payTables) {
      try {
        const [rows] = await pool.query(`SELECT * FROM \`${t}\` WHERE lead_id = ? OR user_id = ? LIMIT 5`, [lead.id, userId]);
        if (rows.length > 0) {
          console.log(`--- ${t} (matches: ${rows.length}) ---`);
          console.table(rows);
        }
      } catch (e) {}
    }
  }

  await pool.end();
})().catch(err => {
  console.error(err);
  process.exit(1);
});
