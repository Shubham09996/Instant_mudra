import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function testTimeframes() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const periods = ['today', 'yesterday', 'this_week', 'this_month', 'previous_month', 'this_year', 'total'];
  
  function getTimeframeFilter(col, period) {
    if (period === 'today') return `DATE(${col}) = CURDATE()`;
    if (period === 'yesterday') return `DATE(${col}) = DATE_SUB(CURDATE(), INTERVAL 1 DAY)`;
    if (period === 'this_week') return `YEARWEEK(${col}, 1) = YEARWEEK(CURDATE(), 1)`;
    if (period === 'this_month') return `MONTH(${col}) = MONTH(CURDATE()) AND YEAR(${col}) = YEAR(CURDATE())`;
    if (period === 'previous_month') {
      return `(${col} >= DATE_FORMAT(CURDATE() - INTERVAL 1 MONTH, '%Y-%m-01') AND ${col} < DATE_FORMAT(CURDATE(), '%Y-%m-01'))`;
    }
    if (period === 'this_year') {
      return `(${col} >= DATE_FORMAT(CURDATE(), '%Y-01-01') AND ${col} < DATE_FORMAT(CURDATE() + INTERVAL 1 YEAR, '%Y-01-01'))`;
    }
    return '1=1';
  }

  console.log('Comparing leads count vs users count for each timeframe:');
  for (const p of periods) {
    const [lRes] = await connection.query(`SELECT COUNT(*) as c FROM leads WHERE ${getTimeframeFilter('created_at', p)}`);
    const [uRes] = await connection.query(`SELECT COUNT(*) as c FROM users WHERE ${getTimeframeFilter('created_at', p)}`);
    console.log(`- ${p.padEnd(15)}: leads = ${lRes[0].c} | users = ${uRes[0].c}`);
  }

  await connection.end();
}

testTimeframes().catch(console.error);
