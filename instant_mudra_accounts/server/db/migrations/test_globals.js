const { pool } = require('../../config/db');

async function testGlobals() {
  const connection = await pool.getConnection();
  try {
    const commands = [
      'SET GLOBAL max_connections = 1000',
      'SET GLOBAL thread_cache_size = 64',
      'SET GLOBAL wait_timeout = 600',
      'SET GLOBAL interactive_timeout = 600'
    ];

    for (const cmd of commands) {
      try {
        await connection.query(cmd);
        console.log(`Executed: ${cmd}`);
      } catch (err) {
        console.warn(`Could not execute "${cmd}": ${err.message}`);
      }
    }

    const [vars] = await connection.query("SHOW VARIABLES LIKE 'max_connections'");
    console.log('Current max_connections:', vars);
    const [threadVars] = await connection.query("SHOW VARIABLES LIKE 'thread_cache_size'");
    console.log('Current thread_cache_size:', threadVars);
    const [timeoutVars] = await connection.query("SHOW VARIABLES LIKE '%timeout%'");
    console.log('Current timeouts:', timeoutVars.filter(v => ['wait_timeout', 'interactive_timeout'].includes(v.Variable_name)));
  } catch(e) {
    console.error('Error:', e);
  } finally {
    connection.release();
    process.exit(0);
  }
}

testGlobals();
