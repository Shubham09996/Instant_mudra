import { staffModel } from '../src/models/staffModel.js';
import pool from '../src/config/db.js';

async function test() {
  try {
    console.log("Testing staffModel.createEmployee for ADMIN...");
    // Check if test user already exists
    const [existing] = await pool.query("SELECT id FROM panel_users WHERE email = 'test_admin_probe@friendlysalary.com'");
    if (existing.length) {
      await pool.query("DELETE FROM panel_users WHERE id = ?", [existing[0].id]);
    }

    const res = await staffModel.createEmployee({
      name: "Test Admin Probe",
      email: "test_admin_probe@friendlysalary.com",
      phone: "9876543210",
      role: "ADMIN",
      panel: "admin",
      password: "TestPass@123",
      branch_id: null,
      team_leader_id: null,
      branch_manager_id: null
    });
    console.log("Create result:", res);

    // Verify it can be retrieved
    const [u] = await pool.query("SELECT id, name, email, role, status, branch_id FROM panel_users WHERE id = ?", [res.id]);
    console.log("Retrieved created admin:", u[0]);

    // Clean up test record
    await pool.query("DELETE FROM panel_users WHERE id = ?", [res.id]);
    console.log("Cleaned up test record.");
    process.exit(0);
  } catch (err) {
    console.error("Test failed with error:", err);
    process.exit(1);
  }
}
test();
