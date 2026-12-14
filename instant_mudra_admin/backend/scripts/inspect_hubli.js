import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'friendly_salary'
  });

  const [cols] = await conn.query('DESCRIBE leads');
  console.log('ALL leads columns:');
  for (const c of cols) {
    if (c.Field.includes('stage') || c.Field.includes('assign') || c.Field.includes('sanction') || c.Field.includes('credit') || c.Field.includes('account') || c.Field.includes('collect') || c.Field.includes('branch') || c.Field.includes('leader')) {
      console.log(` - ${c.Field} (${c.Type})`);
    }
  }

  const [sample] = await conn.query('SELECT id, user_id, current_stage, status, branch_id, team_leader_id, assigned_to, sanction_assigned_to FROM leads LIMIT 10');
  console.log('Sample leads:', sample);

  await conn.end();
}

main().catch(console.error);
