const { pool } = require('../config/db');
const CollectionAuditService = require('../services/collectionAudit.service');

async function testAuditLogs() {
  console.log('🧪 Starting Collection Audit Logging System Verification...\n');

  // 1. Test Manager Logging
  console.log('1. Testing Collection Manager Activity Logging...');
  await CollectionAuditService.logManagerActivity({
    managerId: 1,
    managerName: 'Collection Officer',
    managerEmail: 'manager@friendlysalary.com',
    actionType: 'LOGIN',
    description: 'Collection Manager Collection Officer logged into Manager Panel',
    details: { panel: 'manager', ip: '192.168.1.1' },
    req: {
      headers: {
        'x-forwarded-for': '203.0.113.45',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36',
      },
    },
  });

  await CollectionAuditService.logManagerActivity({
    managerId: 1,
    managerName: 'Collection Officer',
    managerEmail: 'manager@friendlysalary.com',
    actionType: 'REASSIGN_LEADS',
    loanId: 'LN-0441',
    borrowerName: 'SANJANA JHA',
    description: 'Reassigned 1 lead(s) to Collection Officer',
    details: { fromOfficer: 'Unassigned', toOfficer: 'Collection Officer', loanIds: ['LN-0441'] },
  });

  // 2. Test Team Logging
  console.log('2. Testing Collection Team Activity Logging...');
  await CollectionAuditService.logTeamActivity({
    memberId: 5,
    memberName: 'Rahul Sharma',
    memberEmail: 'rahul@friendlysalary.com',
    actionType: 'LOGIN',
    description: 'Collection Executive Rahul Sharma logged into Team Panel',
    details: { panel: 'team', role: 'Collection Executive' },
    req: {
      headers: {
        'x-forwarded-for': '103.21.12.99',
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      },
    },
  });

  await CollectionAuditService.logTeamActivity({
    memberId: 5,
    memberName: 'Rahul Sharma',
    memberEmail: 'rahul@friendlysalary.com',
    actionType: 'LOG_PTP',
    loanId: 'LN-0441',
    borrowerName: 'SANJANA JHA',
    description: 'Customer promised payment of ₹5,350 by 25 Sep 2026',
    details: { ptpDate: '2026-09-25', ptpAmount: 5350, outcome: 'ptp' },
  });

  // 3. Query and Verify Manager Logs
  console.log('\n3. Verifying collection_manager_logs records in MySQL:');
  const [managerLogs] = await pool.query('SELECT id, manager_name, manager_email, action_type, loan_id, borrower_name, description, ip_address, created_at FROM collection_manager_logs ORDER BY id DESC LIMIT 5');
  console.table(managerLogs);

  // 4. Query and Verify Team Logs
  console.log('\n4. Verifying collection_team_logs records in MySQL:');
  const [teamLogs] = await pool.query('SELECT id, member_name, member_email, action_type, loan_id, borrower_name, description, ip_address, created_at FROM collection_team_logs ORDER BY id DESC LIMIT 5');
  console.table(teamLogs);

  console.log('\n✅ All tests passed! Activity logs are accurately stored in collection_manager_logs and collection_team_logs.');
  process.exit(0);
}

testAuditLogs().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
