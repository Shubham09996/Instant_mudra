import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  const [rows] = await conn.query(`
    SELECT u.id, u.name, u.mobile_number, u.email, u.pan_number, u.aadhaar_number, u.employer_name, u.monthly_income, u.created_at
    FROM users u
    LEFT JOIN leads l ON l.user_id = u.id
    WHERE l.id IS NULL
    ORDER BY u.id DESC
  `);

  console.log('Total without lead:', rows.length);
  console.log('Last 20 created:');
  console.table(rows.slice(0, 20).map(r => ({
    id: r.id,
    name: r.name,
    mobile: r.mobile_number,
    pan: r.pan_number,
    aadhaar: r.aadhaar_number ? 'YES' : 'NO',
    emp: r.employer_name,
    income: r.monthly_income,
    created_at: r.created_at
  })));

  const [summary] = await conn.query(`
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN u.pan_number IS NOT NULL THEN 1 ELSE 0 END) as with_pan,
      SUM(CASE WHEN u.aadhaar_number IS NOT NULL THEN 1 ELSE 0 END) as with_aadhaar,
      SUM(CASE WHEN u.employer_name IS NOT NULL THEN 1 ELSE 0 END) as with_emp,
      SUM(CASE WHEN u.name = 'Applicant' THEN 1 ELSE 0 END) as applicant_name
    FROM users u
    LEFT JOIN leads l ON l.user_id = u.id
    WHERE l.id IS NULL
  `);
  console.log('Summary of users without leads:', summary[0]);

  // Check leads with missing user_id
  const [leadNoUsers] = await conn.query(`
    SELECT l.id, l.lead_number, l.user_id, l.name, l.mobile, l.pan_number, l.created_at
    FROM leads l
    LEFT JOIN users u ON u.id = l.user_id
    WHERE u.id IS NULL
  `);
  console.log('Leads with NO corresponding user in users table:', leadNoUsers.length);
  console.table(leadNoUsers);

  await conn.end();
}

main().catch(console.error);
