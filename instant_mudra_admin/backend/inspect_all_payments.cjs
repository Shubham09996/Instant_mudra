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

  const checkTables = [
    'loan_repayments',
    'customer_repayments',
    'payment_records',
    'payments',
    'collections',
    'cashfree_payment_links',
    'disbursements',
    'collection_customers',
    'loans'
  ];

  for (const t of checkTables) {
    try {
      const [cols] = await pool.query(`DESCRIBE \`${t}\``);
      console.log(`\n=== Table: ${t} ===`);
      console.log(cols.map(c => c.Field).join(', '));
      
      // Look for any records matching 559 or 107 (the loan id) or 707168
      const colNames = cols.map(c => c.Field);
      const conditions = [];
      const vals = [];
      for (const col of colNames) {
        if (col.includes('loan_id')) {
          conditions.push(`\`${col}\` = 107`);
        }
        if (col.includes('lead')) {
          conditions.push(`\`${col}\` = 559 OR \`${col}\` LIKE '%707168%'`);
        }
        if (col.includes('user_id') || col.includes('customer_id')) {
          conditions.push(`\`${col}\` = 559`);
        }
        if (col.includes('loan_account') || col.includes('account_number')) {
          conditions.push(`\`${col}\` LIKE '%707168%'`);
        }
      }
      if (conditions.length > 0) {
        const sql = `SELECT * FROM \`${t}\` WHERE ${conditions.join(' OR ')} LIMIT 5`;
        const [rows] = await pool.query(sql);
        console.log(`Matching rows in ${t}:`, rows.length);
        if (rows.length > 0) console.table(rows);
      }
    } catch (e) {
      console.log(`Error in ${t}:`, e.message);
    }
  }

  await pool.end();
})().catch(err => {
  console.error(err);
});
