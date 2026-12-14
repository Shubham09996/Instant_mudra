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

  const [cr] = await pool.query("SELECT * FROM customer_repayments WHERE user_id = 559 OR loan_id LIKE '%707168%'");
  console.log("--- customer_repayments ---");
  console.log(JSON.stringify(cr, null, 2));

  const [pr] = await pool.query("SELECT * FROM payment_records WHERE user_id = 559 OR loan_id LIKE '%707168%' OR account_number LIKE '%707168%'");
  console.log("--- payment_records ---");
  console.log(JSON.stringify(pr, null, 2));

  const [p] = await pool.query("SELECT * FROM payments WHERE lead_id = 559 OR loan_id LIKE '%707168%' OR loan_id = 107");
  console.log("--- payments ---");
  console.log(JSON.stringify(p, null, 2));

  const [col] = await pool.query("SELECT * FROM collections WHERE lead_id = 559 OR user_id = 559");
  console.log("--- collections ---");
  console.log(JSON.stringify(col, null, 2));

  const [disb] = await pool.query("SELECT * FROM disbursements WHERE lead_id = 559 OR user_id = 559");
  console.log("--- disbursements ---");
  console.log(JSON.stringify(disb, null, 2));

  await pool.end();
})().catch(err => {
  console.error(err);
});
