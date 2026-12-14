const db = require('../dist/config/db').default;

async function check() {
  try {
    const [rows] = await db.query("SELECT id, module_stage, caller_name, caller_role, caller_ip, endpoint_url, created_at FROM api_logs WHERE id BETWEEN 6758 AND 6766");
    console.log(rows);
  } catch (e) {
    console.error(e.message);
  }
  process.exit(0);
}

check();
