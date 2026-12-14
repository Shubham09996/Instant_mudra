import fs from 'fs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function inspectMissingUsers() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const missingIds = new Set([
    404, 557, 593, 619, 624,
    627, 665, 668, 672, 698,
    701, 708, 712, 714, 719,
    736, 741, 743, 756, 763,
    775
  ]);

  // Read dump to find exact tuples for these 21 IDs
  const fileContent = fs.readFileSync('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', 'utf8');
  
  // Find each tuple by searching for (404, etc.
  for (const id of missingIds) {
    // regex to find tuple starting with (id,
    const regex = new RegExp(`\\(${id},([\\s\\S]*?)(?:\\),|\\);)`, 'g');
    const match = regex.exec(fileContent);
    if (match) {
      const tuple = `(${id},${match[1]})`;
      console.log(`\n--- Inspecting User ID ${id} ---`);
      
      // Try to test INSERT (without IGNORE) inside a transaction to see the EXACT error!
      await connection.query('START TRANSACTION');
      try {
        await connection.query(`INSERT INTO \`users\` VALUES ${tuple}`);
        console.log(`User ID ${id}: Can be inserted without error!`);
      } catch (err) {
        console.log(`User ID ${id} REJECTED due to: ${err.code} - ${err.message}`);
        // Let's see what row in DB caused the collision
        if (err.code === 'ER_DUP_ENTRY') {
          console.log(`  Duplicate details: ${err.message}`);
        }
      } finally {
        await connection.query('ROLLBACK');
      }
    }
  }

  await connection.end();
}

inspectMissingUsers().catch(console.error);
