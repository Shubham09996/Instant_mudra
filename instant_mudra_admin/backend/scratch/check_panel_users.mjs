import pool from '../src/config/db.js';

async function check() {
  try {
    const [cols] = await pool.query("DESCRIBE panel_users");
    console.log("panel_users columns:", cols.map(c => `${c.Field} (${c.Type}, Null: ${c.Null}, Default: ${c.Default})`));

    const [adminCols] = await pool.query("DESCRIBE admin_users").catch(() => [[]]);
    if (adminCols.length) {
      console.log("admin_users columns:", adminCols.map(c => `${c.Field} (${c.Type}, Null: ${c.Null})`));
    }

    const [branches] = await pool.query("SELECT id, name, code, city, manager_id FROM branches");
    console.log("Branches:", branches);

    process.exit(0);
  } catch (err) {
    console.error("Error:", err);
    process.exit(1);
  }
}
check();
