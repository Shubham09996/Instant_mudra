const db = require('./config/db');

async function run() {
  await db.testConnection();

  // 1. Check sanction panel users
  const [sanctionUsers] = await db.pool.query(
    "SELECT id, name, email, role, status FROM panel_users WHERE role = 'SANCTION' OR role = 'ADMIN'"
  );
  console.log('Sanction / Admin Users in panel_users:');
  console.log(sanctionUsers);

  // 2. Check all distinct statuses in leads
  const [statuses] = await db.pool.query("SELECT DISTINCT status FROM leads");
  console.log('Statuses in leads:', statuses.map(s => s.status));

  // 3. Check leads where status like SANCTION or sanction_assigned_to
  const [sanctionLeads] = await db.pool.query(
    "SELECT id, user_id, lead_number, status, credit_status, sanction_assigned_to, sanction_manager_id, credit_assigned_to, credit_manager_id FROM leads WHERE status LIKE '%SANCTION%' OR status LIKE '%APPROVED%' OR sanction_assigned_to IS NOT NULL OR sanction_manager_id IS NOT NULL"
  );
  console.log('Sanction / Approved leads count:', sanctionLeads.length);
  console.log('Leads:', sanctionLeads);

  // 4. Check how /api/credit-management/leads fetches leads in leadsController.js
  process.exit();
}

run();
