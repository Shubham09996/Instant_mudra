import MisReportModel from '../src/models/misReportModel.js';

async function main() {
  const res = await MisReportModel.getReportData('LEAD_PROGRESSION_BRANCH_FUNNEL', { limit: 10, search: '231744' });
  console.log('Headers count:', res.headers.length);
  res.headers.forEach((h, i) => console.log(i, ':', h));
  console.log('Found rows:', res.rows.length);
  for (let r = 0; r < res.rows.length; r++) {
    console.log(`--- ROW ${r} ---`);
    res.rows[r].forEach((v, i) => console.log(`  ${i} (${res.headers[i]}): ${v}`));
  }
  process.exit(0);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
