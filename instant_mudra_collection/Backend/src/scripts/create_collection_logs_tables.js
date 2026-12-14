const { pool, testConnection } = require('../config/db');

async function runMigration() {
  console.log('Connecting to database...');
  const ok = await testConnection();
  if (!ok) {
    throw new Error('Database connection failed');
  }

  const sqlManagerLogs = `
    CREATE TABLE IF NOT EXISTS \`collection_manager_logs\` (
      \`id\` int(11) NOT NULL AUTO_INCREMENT,
      \`manager_id\` int(11) DEFAULT NULL,
      \`manager_name\` varchar(150) NOT NULL,
      \`manager_email\` varchar(150) DEFAULT NULL,
      \`action_type\` varchar(100) NOT NULL,
      \`loan_id\` varchar(100) DEFAULT NULL,
      \`borrower_name\` varchar(150) DEFAULT NULL,
      \`description\` text DEFAULT NULL,
      \`details_json\` longtext DEFAULT NULL,
      \`ip_address\` varchar(100) DEFAULT NULL,
      \`user_agent\` text DEFAULT NULL,
      \`created_at\` timestamp NULL DEFAULT current_timestamp(),
      PRIMARY KEY (\`id\`),
      KEY \`idx_cm_logs_manager_id\` (\`manager_id\`),
      KEY \`idx_cm_logs_action_type\` (\`action_type\`),
      KEY \`idx_cm_logs_loan_id\` (\`loan_id\`),
      KEY \`idx_cm_logs_created_at\` (\`created_at\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `;

  const sqlTeamLogs = `
    CREATE TABLE IF NOT EXISTS \`collection_team_logs\` (
      \`id\` int(11) NOT NULL AUTO_INCREMENT,
      \`team_member_id\` int(11) DEFAULT NULL,
      \`member_name\` varchar(150) NOT NULL,
      \`member_email\` varchar(150) DEFAULT NULL,
      \`action_type\` varchar(100) NOT NULL,
      \`loan_id\` varchar(100) DEFAULT NULL,
      \`borrower_name\` varchar(150) DEFAULT NULL,
      \`description\` text DEFAULT NULL,
      \`details_json\` longtext DEFAULT NULL,
      \`ip_address\` varchar(100) DEFAULT NULL,
      \`user_agent\` text DEFAULT NULL,
      \`created_at\` timestamp NULL DEFAULT current_timestamp(),
      PRIMARY KEY (\`id\`),
      KEY \`idx_ct_logs_member_id\` (\`team_member_id\`),
      KEY \`idx_ct_logs_action_type\` (\`action_type\`),
      KEY \`idx_ct_logs_loan_id\` (\`loan_id\`),
      KEY \`idx_ct_logs_created_at\` (\`created_at\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `;

  console.log('Creating table collection_manager_logs if not exists...');
  await pool.query(sqlManagerLogs);
  console.log('✅ collection_manager_logs ready.');

  console.log('Creating table collection_team_logs if not exists...');
  await pool.query(sqlTeamLogs);
  console.log('✅ collection_team_logs ready.');

  const [t1] = await pool.query('DESCRIBE collection_manager_logs');
  console.log('\n--- collection_manager_logs Schema ---');
  console.table(t1);

  const [t2] = await pool.query('DESCRIBE collection_team_logs');
  console.log('\n--- collection_team_logs Schema ---');
  console.table(t2);

  process.exit(0);
}

runMigration().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
