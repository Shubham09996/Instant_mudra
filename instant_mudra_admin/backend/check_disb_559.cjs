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

  const [disb] = await pool.query("SELECT * FROM disbursements WHERE user_id = 559");
  console.log("--- disbursements for 559 ---");
  console.table(disb);

  const [cr] = await pool.query("SELECT * FROM customer_repayments WHERE user_id = 559");
  console.log("--- customer_repayments for 559 ---");
  console.table(cr);

  const [lr] = await pool.query("SELECT * FROM loan_repayments WHERE user_id = 559 OR loan_id = 107");
  console.log("--- loan_repayments for 559/107 ---");
  console.table(lr);

  await pool.end();
})().catch(err => {
  console.error(err);
});
