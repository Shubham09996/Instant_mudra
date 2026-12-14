import pool from '../src/config/db.js';

async function check() {
  const [indexes] = await pool.query("SHOW INDEX FROM panel_users");
  console.log("Indexes on panel_users:", indexes.map(i => `${i.Key_name}: ${i.Column_name} (Unique: ${i.Non_unique === 0})`));
  process.exit(0);
}
check();
