const db = require('../config/db').default;

async function check() {
  await new Promise(r => setTimeout(r, 1200));
  const [rows] = await db.query("SELECT * FROM bank_statement_analysis WHERE status = 'COMPLETED'");
  console.log('Completed rows:', rows.length);
  for (const row of rows) {
    console.log(`\n=== ROW id: ${row.id}, lead_id: ${row.lead_id}, file_name: ${row.file_name} ===`);
    let parsed = row.analysis_data;
    if (typeof parsed === 'string') parsed = JSON.parse(parsed);
    const data = parsed?.data || parsed || {};
    console.log('Top keys in data:', Object.keys(data));
    if (data.analysis_data) {
      console.log('analysis_data keys:', Object.keys(data.analysis_data));
    }
    if (data.fraud_analysis) {
      console.log('fraud_analysis keys:', Object.keys(data.fraud_analysis));
      console.log('fraud_analysis sample:', data.fraud_analysis);
    }
    if (data.salary_analysis) {
      console.log('salary_analysis count:', data.salary_analysis.length);
      console.log('salary_analysis first 3:', data.salary_analysis.slice(0, 3));
    }
    if (data.loan_analysis) {
      console.log('loan_analysis count:', data.loan_analysis.length);
      console.log('loan_analysis first 3:', data.loan_analysis.slice(0, 3));
    }
    if (data.top_spent_categories) {
      console.log('top_spent_categories:', data.top_spent_categories);
    }
  }
  process.exit(0);
}

check().catch(e => { console.error(e); process.exit(1); });
