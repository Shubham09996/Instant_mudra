import { pool } from '../src/config/db.js';

async function check() {
  try {
    const [tables] = await pool.query("SHOW TABLES");
    const tableNames = tables.map(t => Object.values(t)[0]);
    console.log("All tables containing log / login / session / audit / user / staff:");
    const matched = tableNames.filter(name => /log|session|audit|user|staff|activity/i.test(name));
    console.log(matched);

    // Let's check panel_users columns
    const [panelUserCols] = await pool.query("DESCRIBE panel_users");
    console.log("\npanel_users columns:");
    console.table(panelUserCols.map(c => ({ Field: c.Field, Type: c.Type })));

    // Let's check roles in panel_users
    const [roles] = await pool.query("SELECT role, COUNT(*) as cnt FROM panel_users GROUP BY role");
    console.log("\nRoles in panel_users:");
    console.table(roles);

    // Let's check if admin_users exists and its columns
    if (tableNames.includes('admin_users')) {
      const [adminCols] = await pool.query("DESCRIBE admin_users");
      console.log("\nadmin_users columns:");
      console.table(adminCols.map(c => ({ Field: c.Field, Type: c.Type })));

      const [adminRows] = await pool.query("SELECT id, name, username, email, role FROM admin_users LIMIT 10");
      console.log("\nadmin_users rows:");
      console.table(adminRows);
    }

    process.exit(0);
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
}

check();
