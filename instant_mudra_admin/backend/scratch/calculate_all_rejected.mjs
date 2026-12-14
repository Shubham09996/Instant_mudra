import pool from '../src/config/db.js';

async function calculateAll() {
  const timeframes = ['today', 'yesterday', 'this_week', 'this_month', 'this_year', 'all'];
  const results = {};

  for (const tf of timeframes) {
    let dateCondition = '';
    if (tf === 'today') dateCondition = 'AND DATE(l.created_at) = CURDATE()';
    else if (tf === 'yesterday') dateCondition = 'AND DATE(l.created_at) = DATE_SUB(CURDATE(), INTERVAL 1 DAY)';
    else if (tf === 'this_week') dateCondition = 'AND DATE(l.created_at) >= DATE_SUB(CURDATE(), INTERVAL (WEEKDAY(CURDATE())) DAY)';
    else if (tf === 'this_month') dateCondition = "AND DATE_FORMAT(l.created_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')";
    else if (tf === 'this_year') dateCondition = 'AND YEAR(l.created_at) = YEAR(CURDATE())';

    const [rej] = await pool.query(`
      SELECT 
        COUNT(DISTINCT ld.id) as rejected_accounts,
        COUNT(l.id) as rejected_checks,
        COALESCE(SUM(l.base_cost), 0) as rejected_base_spent,
        COALESCE(SUM(l.unit_cost), 0) as rejected_total_spent
      FROM api_logs l
      JOIN leads ld ON (l.user_id = ld.user_id OR l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%' ${dateCondition}
    `);

    const [tot] = await pool.query(`
      SELECT COALESCE(SUM(unit_cost), 0) as total_spent
      FROM api_logs l
      WHERE 1=1 ${dateCondition}
    `);

    const rBase = parseFloat(rej[0].rejected_base_spent || 0);
    const rTotal = parseFloat(rej[0].rejected_total_spent || 0);
    const rGst = parseFloat((rTotal - rBase).toFixed(2));
    const rAcc = parseInt(rej[0].rejected_accounts || 0, 10);
    const rChk = parseInt(rej[0].rejected_checks || 0, 10);
    const tTot = parseFloat(tot[0].total_spent || 0);
    const share = tTot > 0 ? parseFloat(((rTotal / tTot) * 100).toFixed(1)) : 0;

    results[tf] = {
      accountsCount: rAcc,
      totalChecks: rChk,
      baseSpent: rBase,
      gstSpent: rGst,
      totalSpent: rTotal,
      sharePct: share,
      avgPerLead: rAcc > 0 ? parseFloat((rTotal / rAcc).toFixed(2)) : 0
    };
  }

  console.log('REJECTED STATS ALL TIMEFRAMES:');
  console.log(JSON.stringify(results, null, 2));
  process.exit(0);
}

calculateAll().catch(e => { console.error(e); process.exit(1); });
