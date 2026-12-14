import { staffLoginActivityModel } from '../src/models/staffLoginActivityModel.js';

async function testModel() {
  console.log('Testing staffLoginActivityModel.getLoginActivities()...');
  const result = await staffLoginActivityModel.getLoginActivities({ page: 1, limit: 10 });
  
  console.log('Stats:');
  console.log(result.stats);

  console.log('\nTop 5 records:');
  for (const r of result.records.slice(0, 5)) {
    console.log(`- #${r.id} | ${r.staff_name.padEnd(25)} | Role: ${r.role_display.padEnd(20)} | Branch: ${r.branch_name.padEnd(28)} | Presence: ${r.live_presence}`);
  }

  // Check superadmin specifically
  const saResult = await staffLoginActivityModel.getLoginActivities({ role: 'SUPERADMIN', limit: 5 });
  console.log('\nSuperAdmin records:');
  for (const r of saResult.records) {
    console.log(`- #${r.id} | ${r.staff_name.padEnd(25)} | Role: ${r.role_display.padEnd(20)} | Branch: ${r.branch_name.padEnd(28)} | Presence: ${r.live_presence}`);
  }

  process.exit(0);
}

testModel().catch(err => {
  console.error(err);
  process.exit(1);
});
