const db = require('../server/dist/config/db.js').default;
async function run() {
  const [cols] = await db.query("SHOW COLUMNS FROM loans WHERE Field = 'status'");
  console.log('loans.status:', cols);
  process.exit(0);
}
run();
