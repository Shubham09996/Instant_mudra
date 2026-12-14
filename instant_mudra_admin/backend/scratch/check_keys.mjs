import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkKeys() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [tablesWithNoPk] = await connection.query(`
    SELECT t.table_name
    FROM information_schema.tables t
    LEFT JOIN information_schema.table_constraints tc
      ON t.table_schema = tc.table_schema
      AND t.table_name = tc.table_name
      AND tc.constraint_type IN ('PRIMARY KEY', 'UNIQUE')
    WHERE t.table_schema = ?
    GROUP BY t.table_name
    HAVING COUNT(tc.constraint_name) = 0
  `, [process.env.DB_NAME || 'salary_backend']);

  console.log('Tables without PRIMARY KEY or UNIQUE constraints:', tablesWithNoPk.map(r => r.TABLE_NAME || r.table_name));

  // Also check if any table in live DB is missing from the dump
  const [liveTables] = await connection.query(`SHOW TABLES`);
  const liveTableNames = liveTables.map(r => Object.values(r)[0]);
  console.log('Total live tables:', liveTableNames.length);

  await connection.end();
}

checkKeys().catch(console.error);
