const db = require('../config/db');

async function run() {
  try {
    const [reloansCols] = await db.query("DESCRIBE reloans").catch(e => [[{ Field: 'ERROR: ' + e.message }]]);
    console.log("=== RELOANS COLUMNS ===");
    console.log(reloansCols.map(c => c.Field));

    const [bsaCols] = await db.query("DESCRIBE bank_statement_analysis").catch(e => [[{ Field: 'ERROR: ' + e.message }]]);
    console.log("=== BSA COLUMNS ===");
    console.log(bsaCols.map(c => c.Field));

    const [docsCols] = await db.query("DESCRIBE customer_documents").catch(e => [[{ Field: 'ERROR: ' + e.message }]]);
    console.log("=== CUSTOMER_DOCUMENTS COLUMNS ===");
    console.log(docsCols.map(c => c.Field));

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

run();
