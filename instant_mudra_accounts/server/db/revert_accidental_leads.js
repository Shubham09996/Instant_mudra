const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const TARGET_USERS = [
  { id: 187, name: 'DHWAJ JHA', leadId: 'GP-LEAD-4008', phone: '9112503333' },
  { id: 207, name: 'SHALINI MUKHERJEE', leadId: 'GP-LEAD-3998', phone: '9971093139' },
  { id: 208, name: 'ANOOP CHAND', leadId: 'GP-LEAD-1608', phone: '7838831631' },
  { id: 221, name: 'SUJIT SAKA', leadId: 'GP-LEAD-2234', phone: '7989016667' },
  { id: 183, name: 'GAURAV RATHORE', leadId: 'GP-LEAD-4223', phone: '7665580555', loanId: 'LN-4223' },
];

async function revertAccidentalLeads() {
  const hosts = [process.env.DB_HOST || 'localhost', '103.234.186.75'].filter(Boolean);
  let conn = null;

  for (const host of hosts) {
    try {
      console.log(`Connecting to database at ${host}...`);
      conn = await mysql.createConnection({
        host,
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        connectTimeout: 10000,
      });
      console.log(`✅ Connected successfully to ${host}`);
      break;
    } catch (err) {
      console.warn(`Connection to ${host} failed: ${err.message}`);
    }
  }

  if (!conn) {
    throw new Error('Could not connect to MySQL on any candidate host.');
  }

  try {
    await conn.beginTransaction();

    const userIds = TARGET_USERS.map(u => u.id);
    const loanIds = ['LN-4223', 'LN-2026-170'];

    console.log('🔄 Reverting accidental UTR submissions & repayments for:', TARGET_USERS.map(u => u.name).join(', '));

    // 1. Clear accidental UTR numbers from bank_details
    const [bRes] = await conn.query(
      'UPDATE bank_details SET utr_number = NULL WHERE user_id IN (?);',
      [userIds]
    );
    console.log(`1. Cleared UTR from bank_details (affected: ${bRes.affectedRows} rows)`);

    // 2. Remove from disbursements table
    const [dRes] = await conn.query(
      'DELETE FROM disbursements WHERE user_id IN (?);',
      [userIds]
    );
    console.log(`2. Removed from disbursements table (affected: ${dRes.affectedRows} rows)`);

    // 3. Remove fake / accidental loan_accounts records
    const [laRes] = await conn.query(
      'DELETE FROM loan_accounts WHERE id IN (?) OR phone IN (?) OR borrower LIKE ?;',
      [loanIds, TARGET_USERS.map(u => u.phone), '%GAURAV RATHORE%']
    );
    console.log(`3. Removed from loan_accounts (affected: ${laRes.affectedRows} rows)`);

    // 4. Remove fake repayments from loan_repayments
    const [lrRes] = await conn.query(
      'DELETE FROM loan_repayments WHERE user_id IN (?) OR loan_id IN (?);',
      [userIds, loanIds]
    );
    console.log(`4. Removed fake repayments from loan_repayments (affected: ${lrRes.affectedRows} rows)`);

    // 5. Remove any payment records & repayment schedules for these loan IDs
    const [prRes] = await conn.query(
      'DELETE FROM payment_records WHERE loan_id IN (?);',
      [loanIds]
    );
    console.log(`5. Removed from payment_records (affected: ${prRes.affectedRows} rows)`);

    const [rsRes] = await conn.query(
      'DELETE FROM repayment_schedules WHERE loan_id IN (?);',
      [loanIds]
    );
    console.log(`6. Removed from repayment_schedules (affected: ${rsRes.affectedRows} rows)`);

    // 6. Remove from disbursal_batch_users if any exist
    const [dbuRes] = await conn.query(
      'DELETE FROM disbursal_batch_users WHERE id IN (?) OR name IN (?);',
      [TARGET_USERS.map(u => `U${String(u.id).padStart(3, '0')}`), TARGET_USERS.map(u => u.name)]
    );
    console.log(`7. Removed from disbursal_batch_users (affected: ${dbuRes.affectedRows} rows)`);

    // 7. Reset leads table: set status to 'SENT_TO_ACCOUNTS' and clear loan_id
    for (const u of TARGET_USERS) {
      await conn.query(
        'UPDATE leads SET loan_id = NULL, status = ?, updated_at = NOW() WHERE user_id = ? OR lead_id = ?;',
        ['SENT_TO_ACCOUNTS', u.id, u.leadId]
      );
    }
    console.log(`8. Reset leads status to 'SENT_TO_ACCOUNTS' and cleared loan_id`);

    // 8. Revert telecaller_stage in users table
    const [uRes] = await conn.query(
      "UPDATE users SET telecaller_stage = 'SENT TO CREDIT', updated_at = NOW() WHERE id IN (?);",
      [userIds]
    );
    console.log(`9. Reverted users telecaller_stage to 'SENT TO CREDIT' (affected: ${uRes.affectedRows} rows)`);

    await conn.commit();
    console.log('🎉 Successfully committed all reverts to the database!');

    // 9. Verify current status of each user
    console.log('\n=== CURRENT VERIFIED STATE ===');
    for (const u of TARGET_USERS) {
      const [uRows] = await conn.query(
        'SELECT u.id, u.lead_number, u.telecaller_stage, up.full_name, b.utr_number, l.status AS lead_status, l.loan_id ' +
        'FROM users u ' +
        'LEFT JOIN user_profiles up ON up.user_id = u.id ' +
        'LEFT JOIN bank_details b ON b.user_id = u.id ' +
        'LEFT JOIN leads l ON (l.user_id = u.id OR l.lead_id = u.lead_number) ' +
        'WHERE u.id = ?;',
        [u.id]
      );
      console.log(uRows[0]);
    }

  } catch (err) {
    if (conn) await conn.rollback();
    console.error('❌ Reversion failed:', err.message);
    throw err;
  } finally {
    if (conn) await conn.end();
  }
}

if (require.main === module) {
  revertAccidentalLeads()
    .then(() => process.exit(0))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}

module.exports = { revertAccidentalLeads };
