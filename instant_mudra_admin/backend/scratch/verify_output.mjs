import userModel from '../src/models/userModel.js';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function test() {
  const res = await userModel.getCustomers();
  const list = res.data || res;
  console.log('Total customers:', list.length);
  console.table(list.slice(0, 10).map(c => ({
    id: c.id,
    name: c.name,
    city: c.city,
    branchName: c.branchName || 'NO BRANCH',
    branchCode: c.branchCode || 'NO CODE'
  })));
  process.exit(0);
}

test().catch(err => {
  console.error(err);
  process.exit(1);
});
