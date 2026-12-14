import pool from '../src/config/db.js';

async function main() {
  try {
    const [tables] = await pool.query('SHOW TABLES');
    console.log('TABLES:', tables.map(t => Object.values(t)[0]));

    const [fcuUsers] = await pool.query('SELECT * FROM fcu_users');
    console.log('\n--- FCU USERS ---');
    console.table(fcuUsers);

    console.log('\n--- LEADS STATUS BREAKDOWN ---');
    const [leadsStatus] = await pool.query(`
      SELECT status, COUNT(*) as count 
      FROM leads 
      GROUP BY status 
      ORDER BY count DESC
    `);
    console.table(leadsStatus);

    console.log('\n--- LEADS FC_agent BREAKDOWN ---');
    const [agents] = await pool.query(`
      SELECT FC_agent, COUNT(*) as count 
      FROM leads 
      GROUP BY FC_agent 
      ORDER BY count DESC
    `);
    console.table(agents);

    console.log('\n--- LEADS reviewed_by BREAKDOWN ---');
    const [reviewers] = await pool.query(`
      SELECT reviewed_by, COUNT(*) as count 
      FROM leads 
      GROUP BY reviewed_by 
      ORDER BY count DESC
    `);
    console.table(reviewers);

    console.log('\n--- LEADS WHERE FC_agent OR reviewed_by OR status HAS KALAM/FCU ---');
    const [kalamStats] = await pool.query(`
      SELECT status, COUNT(*) as count
      FROM leads
      WHERE FC_agent LIKE '%kalam%' OR reviewed_by LIKE '%kalam%'
      GROUP BY status
    `);
    console.table(kalamStats);

    const [totalKalam] = await pool.query(`
      SELECT COUNT(*) as total
      FROM leads
      WHERE FC_agent LIKE '%kalam%' OR reviewed_by LIKE '%kalam%'
    `);
    console.log('Total Kalam Leads:', totalKalam[0].total);

    // Let's check other tables for kalam:
    console.log('\n--- SEARCHING FOR "KALAM" IN OTHER TABLES ---');
    for (const row of tables) {
      const tableName = Object.values(row)[0];
      try {
        const [cols] = await pool.query(`DESCRIBE \`${tableName}\``);
        const textCols = cols.filter(c => c.Type.includes('varchar') || c.Type.includes('text') || c.Type.includes('char')).map(c => c.Field);
        if (textCols.length > 0) {
          const whereClause = textCols.map(c => `\`${c}\` LIKE '%kalam%'`).join(' OR ');
          const [match] = await pool.query(`SELECT COUNT(*) as cnt FROM \`${tableName}\` WHERE ${whereClause}`);
          if (match[0].cnt > 0) {
            console.log(`Table ${tableName} has ${match[0].cnt} records matching "kalam"`);
          }
        }
      } catch (e) {
        // ignore
      }
    }

    // Let's inspect application_logs for FCU / Kalam
    const [appLogsKalam] = await pool.query(`
      SELECT action, status, performed_by_name, officer_name, performed_by_role, COUNT(*) as cnt
      FROM application_logs
      WHERE performed_by_name LIKE '%kalam%' OR officer_name LIKE '%kalam%' OR details LIKE '%kalam%' OR action LIKE '%FCU%'
      GROUP BY action, status, performed_by_name, officer_name, performed_by_role
      LIMIT 20
    `);
    console.log('\n--- APPLICATION LOGS FOR FCU / KALAM ---');
    console.table(appLogsKalam);

    // Let's inspect users table if there are fcu fields or kalam
    const [userCols] = await pool.query('DESCRIBE users');
    console.log('\n--- USERS COLUMNS ---');
    console.log(userCols.map(c => c.Field).join(', '));

    // Let's inspect leads columns
    const [leadCols] = await pool.query('DESCRIBE leads');
    console.log('\n--- LEADS COLUMNS ---');
    console.log(leadCols.map(c => c.Field).join(', '));

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
