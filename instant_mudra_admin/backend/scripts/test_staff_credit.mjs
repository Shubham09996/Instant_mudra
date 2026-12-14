import staffModel from '../src/models/staffModel.js';

async function test() {
  const data = await staffModel.getCreditCommandCenter();
  console.log('Roster count:', data.roster.length);
  console.log('Roster members:', data.roster.map(m => ({ id: m.id, name: m.name, role: m.role, assigned: m.assigned })));
  console.log('Total cases:', data.cases.length);
  data.cases.forEach(c => {
    console.log(`- ID: ${c.dbId}, Num: ${c.leadNumber}, Name: ${c.name}, Status: ${c.status}, Manager: ${c.creditManagerName}`);
  });
  console.log('Global metrics tabs:', Object.fromEntries(Object.entries(data.leadMetrics.tabs).filter(([_, v]) => v > 0)));
  process.exit(0);
}

test().catch(console.error);
