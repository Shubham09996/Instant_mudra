import pool from '../src/config/db.js';
import staffModel from '../src/models/staffModel.js';

async function main() {
  console.log('=== TESTING getCreditCommandCenter ===');
  const data = await staffModel.getCreditCommandCenter();
  console.log('Roster:');
  console.table(data.roster);

  console.log('\nQueue sample (first 5):');
  console.table(data.queue.slice(0, 5).map(q => ({
    appNo: q.appNumber,
    name: q.name,
    mobile: q.mobile,
    cmId: q.creditManagerId,
    cmName: q.creditManagerName,
    stage: q.stage
  })));

  console.log(`\nTotal queue items: ${data.queue.length}`);
  const sanjanaCases = data.queue.filter(q => q.creditManagerId === 2);
  const ritikCases = data.queue.filter(q => q.creditManagerId === 4);
  const unassignedCases = data.queue.filter(q => !q.creditManagerId || q.creditManagerName === 'Unassigned');

  console.log(`Sanjana cases: ${sanjanaCases.length}`);
  console.log(`Ritik cases: ${ritikCases.length}`);
  console.log(`Unassigned cases: ${unassignedCases.length}`);

  process.exit(0);
}

main();
