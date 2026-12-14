import dbModule from '../src/config/db.js';
const pool = dbModule.pool || dbModule.default?.pool || dbModule.default;

async function run() {
  try {
    const [tables] = await pool.query("SHOW TABLES LIKE '%follow%'");
    console.log('Followup tables:', tables);
    const [allRows] = await pool.query("SELECT * FROM lead_followups");
    console.log('All rows count in lead_followups:', allRows.length);
    if (allRows.length > 0) {
      console.log('Last row:', allRows[allRows.length - 1]);
    }

    const [allT] = await pool.query("SHOW TABLES");
    console.log('All tables matching follow/call/remind:', allT.map(r => Object.values(r)[0]).filter(t => t.includes('follow') || t.includes('call') || t.includes('remind')));
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    process.exit(0);
  }
}
run();
