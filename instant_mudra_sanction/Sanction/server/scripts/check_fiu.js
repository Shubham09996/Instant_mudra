const db = require('../config/db').default;

async function check() {
  await new Promise(r => setTimeout(r, 1200));
  try {
    const [tables] = await db.query("SHOW TABLES");
    console.log('All tables:', tables.map(t => Object.values(t)[0]));
  } catch (e) {
    console.error(e);
  }
  process.exit(0);
}

check();
