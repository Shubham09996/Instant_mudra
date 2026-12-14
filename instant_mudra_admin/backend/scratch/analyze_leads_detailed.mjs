import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function analyzeAllLeads() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  const [leads] = await conn.query(`
    SELECT 
      l.id, 
      l.user_id, 
      l.lead_number, 
      l.name, 
      l.mobile, 
      l.pan_number, 
      l.monthly_income, 
      l.requested_amount, 
      l.source, 
      l.status, 
      l.current_stage,
      l.created_at,
      u.id as user_table_id,
      u.name as user_name,
      u.employer_name,
      u.bank_name,
      u.account_number,
      (SELECT COUNT(*) FROM customer_documents cd WHERE cd.user_id = l.user_id OR cd.lead_id = l.id OR cd.lead_id = l.lead_number) as doc_count
    FROM leads l
    LEFT JOIN users u ON u.id = l.user_id
    ORDER BY l.id ASC
  `);

  console.log(`Total Leads in DB: ${leads.length}\n`);
  for (const l of leads) {
    console.log(
      `ID: ${String(l.id).padEnd(4)} | ` +
      `LeadNum: ${String(l.lead_number).padEnd(12)} | ` +
      `User: ${String(l.user_id).padEnd(4)} | ` +
      `Name: ${String(l.name).padEnd(32)} | ` +
      `Mobile: ${String(l.mobile).padEnd(11)} | ` +
      `PAN: ${String(l.pan_number).padEnd(11)} | ` +
      `Income: ${String(l.monthly_income || '-').padEnd(9)} | ` +
      `Docs: ${String(l.doc_count).padEnd(2)} | ` +
      `Status: ${String(l.status).padEnd(18)} | ` +
      `Created: ${new Date(l.created_at).toISOString().replace('.000Z', '')}`
    );
  }

  await conn.end();
}

analyzeAllLeads().catch(console.error);
