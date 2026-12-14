import { apiLogModel } from '../src/models/apiLogModel.js';
import apiLogController from '../src/controllers/apiLogController.js';

async function verify() {
  console.log('Testing apiLogController.getRejectedAccounts...');
  for (const tf of ['today', 'yesterday', 'this_week', 'all']) {
    let outputData = null;
    const req = { query: { timeframe: tf } };
    const res = {
      status(code) {
        return {
          json(data) {
            outputData = data;
            return data;
          }
        };
      }
    };
    await apiLogController.getRejectedAccounts(req, res);
    console.log(`\nTimeframe [${tf}]:`);
    console.log(`  Accounts: ${outputData?.data?.accountsCount} Leads`);
    console.log(`  Checks: ${outputData?.data?.totalChecks} Hits`);
    console.log(`  Base Spent: ₹${outputData?.data?.baseSpent}`);
    console.log(`  GST Spent: ₹${outputData?.data?.gstSpent}`);
    console.log(`  Total Spent: ₹${outputData?.data?.totalSpent}`);
  }
  process.exit(0);
}
verify().catch(e => { console.error(e); process.exit(1); });
