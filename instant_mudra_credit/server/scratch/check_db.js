import { pool, testConnection } from "../src/config/db.js";

async function main() {
  await testConnection();
  const [rows] = await pool.query(
    "SELECT id, lead_number, credit_assigned_to, assigned_to, status FROM leads WHERE id = 573 OR lead_number LIKE '%620444%'"
  );
  console.log("Lead 573 data:", rows);

  const [users] = await pool.query(
    "SELECT id, name, email, role FROM panel_users WHERE role = 'CREDIT' OR role = 'ADMIN' LIMIT 10"
  );
  console.log("Panel users:", users);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
