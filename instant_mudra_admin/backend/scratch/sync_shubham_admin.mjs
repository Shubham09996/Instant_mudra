import pool from '../src/config/db.js';
import bcrypt from 'bcryptjs';

async function syncAdmin() {
  const hash = await bcrypt.hash("Shubham@123", 10);
  await pool.query(
    `INSERT INTO admin_users (name, email, phone, username, password, role, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'admin', 'Active', NOW(), NOW())
     ON DUPLICATE KEY UPDATE name = VALUES(name), phone = VALUES(phone), password = VALUES(password), status = 'Active', updated_at = NOW()`,
    ["shubham", "shubham123@gmail.com", "9650843196", "shubham123", hash]
  );
  console.log("Synchronized shubham to admin_users table successfully!");
  process.exit(0);
}
syncAdmin();
