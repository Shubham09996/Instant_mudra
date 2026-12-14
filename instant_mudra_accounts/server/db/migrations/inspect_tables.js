const { pool } = require('../../config/db');

async function inspectSchema() {
  try {
    const tables = ['leads', 'panel_users', 'telecaller_sessions', 'telecaller_panel_logs', 'cam_details', 'collections'];
    for (const t of tables) {
      try {
        const [desc] = await pool.query(`DESCRIBE \`${t}\``);
        console.log(`Table: ${t} EXISTS. Columns:`, desc.map(c => c.Field).join(', '));
        const [idx] = await pool.query(`SHOW INDEX FROM \`${t}\``);
        console.log(`Table: ${t} Indexes:`, [...new Set(idx.map(i => i.Key_name))].join(', '));
      } catch (err) {
        console.log(`Table: ${t} NOT FOUND or error: ${err.message}`);
      }
    }

    // Check GLOBAL variables
    try {
      const [vars] = await pool.query("SHOW VARIABLES LIKE '%connections%'");
      console.log('Connection variables:', vars);
      const [timeoutVars] = await pool.query("SHOW VARIABLES LIKE '%timeout%'");
      console.log('Timeout variables:', timeoutVars.filter(v => ['wait_timeout', 'interactive_timeout'].includes(v.Variable_name)));
    } catch(err) {
      console.log('Error checking variables:', err.message);
    }
  } catch(e) {
    console.error('Fatal inspect error:', e);
  } finally {
    process.exit(0);
  }
}

inspectSchema();
