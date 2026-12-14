import { apiLogModel } from '../src/models/apiLogModel.js';

async function test() {
  for (const tf of ['today', 'yesterday', 'this_week', 'this_month', 'all']) {
    const res = await apiLogModel.getSummaryStats({ timeframe: tf });
    console.log(`\n=== TIMEFRAME: ${tf} ===`);
    console.log('Filtered hits:', res.filtered.totalHits, 'cost:', res.filtered.totalCost);
    console.log('Rejected accounts:', res.rejectedAccounts);
  }
  process.exit(0);
}
test().catch(e => { console.error(e); process.exit(1); });
