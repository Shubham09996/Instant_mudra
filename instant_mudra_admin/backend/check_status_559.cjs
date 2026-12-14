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

  const [panelLogs] = await pool.query("SELECT * FROM panel_logs WHERE lead_id = 559 ORDER BY id DESC LIMIT 10");
  console.log("--- panel_logs for 559 ---");
  console.table(panelLogs);

  const [loans] = await pool.query("SELECT * FROM loans WHERE lead_id = 559 OR user_id = 559");
  console.log("--- loans for 559 ---");
  console.table(loans);

  const [lead] = await pool.query("SELECT * FROM leads WHERE id = 559");
  console.log("--- lead 559 status ---");
  console.log("status:", lead[0].status, "current_stage:", lead[0].current_stage);

  // Check any other loans in the system to see how closed loans look!
  const [closedLoans] = await pool.query("SELECT id, loan_account_number, lead_id, user_id, principal_amount, total_payable, status, created_at, updated_at FROM loans WHERE status = 'CLOSED' OR status = 'Closed' LIMIT 5");
  console.log("--- CLOSED LOANS IN DB ---");
  console.table(closedLoans);

  // Check all distinct statuses in loans
  const [loanStatuses] = await pool.query("SELECT status, count(*) as count FROM loans GROUP BY status");
  console.log("--- LOAN STATUSES ---");
  console.table(loanStatuses);

  // Check all distinct statuses in leads
  const [leadStatuses] = await pool.query("SELECT status, count(*) as count FROM leads WHERE status LIKE '%CLOSE%' OR status LIKE '%SETTLE%' OR status LIKE '%PAID%' GROUP BY status");
  console.log("--- CLOSED/SETTLED LEAD STATUSES ---");
  console.table(leadStatuses);

  await pool.end();
})().catch(err => {
  console.error(err);
});
