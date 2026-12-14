import staffModel from '../src/models/staffModel.js';

async function test() {
  const staff = await staffModel.getAllEmployees();
  console.log('Total staff returned:', staff.length);
  const admins = staff.filter(s => s.role === 'ADMIN' || s.role === 'SUPERADMIN' || s.panel === 'admin');
  console.log('Admins found in staff master:');
  console.table(admins);
  process.exit(0);
}

test().catch(console.error);
