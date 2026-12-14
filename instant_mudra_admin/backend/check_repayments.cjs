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

  const [lead] = await pool.query("SELECT id, user_id, lead_number, status FROM leads WHERE id = 559");
  console.log("--- LEAD 559 ---");
  console.table(lead);

  const tables = ['loan_repayments', 'customer_repayments', 'payment_records', 'payments', 'collections', 'cashfree_payment_links', 'disbursements'];
  for (const t of tables) {
    try {
      const [rows] = await pool.query(`SELECT * FROM \`${t}\` WHERE lead_id = 559 OR user_id = 559`);
      console.log(`--- ${t} (Count: ${rows.length}) ---`);
      if (rows.length > 0) console.table(rows);
    } catch (e) {
      console.log(`Error reading ${t}:`, e.message);
    }
  }

  await pool.end();
})().catch(err => {
  console.error(err);
});
