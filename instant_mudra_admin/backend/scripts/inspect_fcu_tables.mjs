import pool from '../src/config/db.js';

async function main() {
  try {
    const fcuTables = [
      'fcu_case_workflows',
      'fcu_document_reviews',
      'fcu_case_history',
      'fcu_aadhaar_fetches',
      'fcu_bank_penny_verifications',
      'fcu_corporate_email_verifications',
      'fcu_document_requests',
      'fcu_field_verifications',
      'customer_documents'
    ];

    for (const t of fcuTables) {
      try {
        const [cnt] = await pool.query(`SELECT COUNT(*) as count FROM \`${t}\``);
        console.log(`Table ${t}: ${cnt[0].count} rows`);
        if (cnt[0].count > 0) {
          const [sample] = await pool.query(`SELECT * FROM \`${t}\` LIMIT 3`);
          console.log(`Sample from ${t}:`, sample);
        }
      } catch (e) {
        console.log(`Error on ${t}:`, e.message);
      }
    }

    // Check how the live FCU panel calculates:
    // Look at customer_documents verified_by / fcu status
    const [docCols] = await pool.query('DESCRIBE customer_documents');
    console.log('\n--- customer_documents columns ---', docCols.map(c => c.Field).join(', '));

    // Check distinct reviewed_by / verified_by / statuses in customer_documents
    const [docStats] = await pool.query(`
      SELECT verification_status, verified_by, COUNT(*) as cnt 
      FROM customer_documents 
      GROUP BY verification_status, verified_by 
      LIMIT 20
    `);
    console.log('\ncustomer_documents verification_status & verified_by:');
    console.table(docStats);

    // Let's check application_logs by Kalam
    const [kalamActions] = await pool.query(`
      SELECT action, status, COUNT(*) as cnt 
      FROM application_logs 
      WHERE performed_by_name LIKE '%kalam%' OR officer_name LIKE '%kalam%' OR details LIKE '%kalam%'
      GROUP BY action, status
      ORDER BY cnt DESC
    `);
    console.log('\napplication_logs for Kalam:');
    console.table(kalamActions);

    // Let's check user_id distinct counts for Kalam actions in application_logs
    const [uniqueUsersKalam] = await pool.query(`
      SELECT COUNT(DISTINCT user_id) as total_users
      FROM application_logs
      WHERE performed_by_name LIKE '%kalam%' OR officer_name LIKE '%kalam%' OR details LIKE '%kalam%'
    `);
    console.log('\nUnique user_ids worked on by Kalam in application_logs:', uniqueUsersKalam[0].total_users);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
