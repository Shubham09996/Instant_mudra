const mysql = require('mysql2/promise');
async function checkCollectionCust() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  const [cc] = await conn.execute("SELECT * FROM collection_customers WHERE name LIKE '%PRAGYAN%' OR loan_id LIKE '%235212%' OR id = 465");
  console.log('collection_customers for Pragyan:');
  console.log(JSON.stringify(cc, null, 2));

  await conn.end();
}
checkCollectionCust().catch(e => console.error(e));
