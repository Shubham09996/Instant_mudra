const db = require('../config/db').default;

async function check() {
  await new Promise(r => setTimeout(r, 1200));
  const [rows] = await db.query('SELECT * FROM bank_statement_analysis WHERE lead_id = ?', ['LEAD-707168']);
  if (rows.length > 0) {
    const json = JSON.parse(rows[0].analysis_data);
    const data = json.data || json;
    console.log('Overall metrics:', data.analysis_data?.Overall);
    console.log('Salary analysis sample:', data.salary_analysis ? data.salary_analysis.slice(0, 3) : null);
    console.log('Loan analysis sample:', data.loan_analysis ? data.loan_analysis.slice(0, 3) : null);
  }
  process.exit(0);
}

check().catch(e => { console.error(e); process.exit(1); });
