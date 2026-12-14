import staffModel from '../src/models/staffModel.js';

async function main() {
  const data = await staffModel.getCreditCommandCenter();
  console.log('=== CREDIT ROSTER ===');
  console.log(data.roster);

  console.log('=== KPI CARDS ===');
  console.log(data.kpi);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
