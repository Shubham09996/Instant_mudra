const { pool } = require('./db');
const bcrypt = require('bcryptjs');

/**
 * Initializes and verifies collection accounts in panel_users table.
 * Drops legacy collection_manager and collection_team tables if present.
 */
async function initializeDatabase() {
  try {
    const connection = await pool.getConnection();

    // 1. Drop redundant legacy tables if they exist
    await connection.query('DROP TABLE IF EXISTS collection_manager');
    await connection.query('DROP TABLE IF EXISTS collection_team');

    // 2. Preserve all existing staff/panel accounts (No destructive deletes)

    // 3. Ensure ONLY Collection Manager account exists
    const [mgrs] = await connection.query('SELECT id, email FROM panel_users WHERE email = ?', ['manager@friendlysalary.com']);
    if (mgrs.length === 0) {
      const managerPass = await bcrypt.hash('Manager@123', 10);
      await connection.query(`
        INSERT INTO panel_users (name, email, phone, password_hash, role, status, created_at, updated_at)
        VALUES ('Collection Manager', 'manager@friendlysalary.com', '+91 98765 43210', ?, 'COLLECTION_MANAGEMENT', 'ACTIVE', NOW(), NOW())
      `, [managerPass]);
      console.log('✅ Seeded Manager: manager@friendlysalary.com | Password: Manager@123');
    }

    // 4. Ensure ONLY Collection Team Member account exists
    const [teamMembers] = await connection.query('SELECT id, email FROM panel_users WHERE email = ?', ['team@friendlysalary.com']);
    if (teamMembers.length === 0) {
      const teamPass = await bcrypt.hash('Team@123', 10);
      await connection.query(`
        INSERT INTO panel_users (name, email, phone, password_hash, role, status, created_at, updated_at)
        VALUES ('Collection Team Member', 'team@friendlysalary.com', '+91 99712 22197', ?, 'COLLECTION_TEAM', 'ACTIVE', NOW(), NOW())
      `, [teamPass]);
      console.log('✅ Seeded Team Member: team@friendlysalary.com | Password: Team@123');
    }

    // 4a. Ensure Collection Team Leader account exists
    const [tlUsers] = await connection.query('SELECT id, email FROM panel_users WHERE email = ?', ['collectiontl@friendlysalary.com']);
    if (tlUsers.length === 0) {
      const tlPass = await bcrypt.hash('collectiontl@123', 10);
      await connection.query(`
        INSERT INTO panel_users (name, email, phone, password_hash, role, branch_id, status, created_at, updated_at)
        VALUES ('Collection Team Leader', 'collectiontl@friendlysalary.com', '+91 98765 43219', ?, 'COLLECTION_TEAM_LEADER', 2, 'ACTIVE', NOW(), NOW())
      `, [tlPass]);
      console.log('✅ Seeded Team Leader: collectiontl@friendlysalary.com | Password: collectiontl@123');
    }

    // 4b. Ensure Rajeev Choudhary account exists as COLLECTION_MANAGEMENT (Collection Manager) and is ACTIVE
    try {
      const rcPass = await bcrypt.hash('FriendlySalary@2026', 10);
      const [rcUsers] = await connection.query(
        "SELECT id, name, email, role, status FROM panel_users WHERE LOWER(email) = 'rajeev.choudhary@friendlysalary.com' OR LOWER(name) LIKE '%rajeev%choudhary%' OR LOWER(email) LIKE '%rajeev%'"
      );
      if (!rcUsers || rcUsers.length === 0) {
        await connection.query(`
          INSERT INTO panel_users (name, email, phone, password_hash, role, branch_id, status, created_at, updated_at)
          VALUES ('Rajeev Choudhary', 'rajeev.choudhary@friendlysalary.com', '+91 98765 43220', ?, 'COLLECTION_MANAGEMENT', 1, 'ACTIVE', NOW(), NOW())
        `, [rcPass]);
        console.log('✅ Seeded Rajeev Choudhary as Collection Manager: rajeev.choudhary@friendlysalary.com | Password: FriendlySalary@2026');
      } else {
        for (const u of rcUsers) {
          await connection.query(
            "UPDATE panel_users SET name = 'Rajeev Choudhary', email = 'rajeev.choudhary@friendlysalary.com', password_hash = ?, role = 'COLLECTION_MANAGEMENT', status = 'ACTIVE', updated_at = NOW() WHERE id = ?",
            [rcPass, u.id]
          );
          console.log(`✅ Updated Rajeev Choudhary (id: ${u.id}) to COLLECTION_MANAGEMENT with password FriendlySalary@2026`);
        }
      }
    } catch (rcErr) {
      console.warn('Notice checking Rajeev Choudhary account in panel_users:', rcErr.message);
    }

    // 4. Ensure waiver_amount and waiver_expires_at columns exist on loan_accounts
    try {
      const [cols] = await connection.query("SHOW COLUMNS FROM loan_accounts LIKE 'waiver_expires_at'");
      if (!cols || cols.length === 0) {
        await connection.query("ALTER TABLE loan_accounts ADD COLUMN waiver_expires_at DATETIME NULL DEFAULT NULL AFTER waiver_amount");
      }
    } catch (colErr) {
      console.warn('⚠️ Column check warning for loan_accounts:', colErr.message);
    }

    // 4b. Ensure FC_agent, collection_agent, lead_id exist on leads
    try {
      const [leadCols] = await connection.query("SHOW COLUMNS FROM leads");
      const existingLeadCols = (leadCols || []).map((c) => c.Field);
      if (!existingLeadCols.includes('FC_agent')) {
        await connection.query("ALTER TABLE leads ADD COLUMN FC_agent VARCHAR(150) NULL DEFAULT NULL");
      }
      if (!existingLeadCols.includes('collection_agent')) {
        await connection.query("ALTER TABLE leads ADD COLUMN collection_agent VARCHAR(150) NULL DEFAULT NULL");
      }
      if (!existingLeadCols.includes('lead_id')) {
        await connection.query("ALTER TABLE leads ADD COLUMN lead_id VARCHAR(100) NULL DEFAULT NULL");
      }
    } catch (leadColErr) {
      console.warn('⚠️ Column check warning for leads:', leadColErr.message);
    }

    // 5. Ensure enach_mandates, field_agent, cashfree_payment_links, collection_interaction_logs exist
    try {
      await connection.query(`
        CREATE TABLE IF NOT EXISTS enach_mandates (
          id INT(11) NOT NULL AUTO_INCREMENT,
          mandate_id VARCHAR(100) DEFAULT NULL,
          customer_id VARCHAR(100) DEFAULT NULL,
          customer_name VARCHAR(150) DEFAULT NULL,
          customer_phone VARCHAR(50) DEFAULT NULL,
          bank_name VARCHAR(150) DEFAULT NULL,
          account_number VARCHAR(50) DEFAULT NULL,
          max_amount DECIMAL(15,2) DEFAULT 0.00,
          status VARCHAR(50) DEFAULT 'ACTIVE',
          matched_loan_id VARCHAR(100) DEFAULT NULL,
          created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS field_agent (
          id INT(11) NOT NULL AUTO_INCREMENT,
          name VARCHAR(150) NOT NULL,
          phone VARCHAR(50) DEFAULT NULL,
          email VARCHAR(150) DEFAULT NULL,
          active_cases INT(11) DEFAULT 0,
          monthly_target_amount DECIMAL(15,2) DEFAULT 500000.00,
          total_collected DECIMAL(15,2) DEFAULT 0.00,
          status VARCHAR(50) DEFAULT 'ACTIVE',
          created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS cashfree_payment_links (
          id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
          link_id VARCHAR(100) DEFAULT NULL,
          cf_link_id VARCHAR(100) DEFAULT NULL,
          loan_id VARCHAR(100) DEFAULT NULL,
          customer_id VARCHAR(100) DEFAULT NULL,
          installment_id VARCHAR(100) DEFAULT NULL,
          amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
          link_status VARCHAR(50) DEFAULT 'ACTIVE',
          link_url TEXT DEFAULT NULL,
          created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_cpl_loan (loan_id),
          KEY idx_cpl_link (link_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
      `);

      // Ensure cf_payment_id and cf_order_id exist on loan_repayments
      try {
        const [c1] = await connection.query("SHOW COLUMNS FROM loan_repayments LIKE 'cf_payment_id'");
        if (!c1 || c1.length === 0) {
          await connection.query("ALTER TABLE loan_repayments ADD COLUMN cf_payment_id VARCHAR(100) NULL AFTER order_id");
        }
        const [c2] = await connection.query("SHOW COLUMNS FROM loan_repayments LIKE 'cf_order_id'");
        if (!c2 || c2.length === 0) {
          await connection.query("ALTER TABLE loan_repayments ADD COLUMN cf_order_id VARCHAR(100) NULL AFTER cf_payment_id");
        }
      } catch (lrErr) {
        console.warn('⚠️ Column check warning for loan_repayments:', lrErr.message);
      }

      await connection.query(`
        CREATE TABLE IF NOT EXISTS repayment_schedules (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          loan_id VARCHAR(100) NOT NULL,
          installment_no INT DEFAULT 1,
          due_date VARCHAR(50) DEFAULT NULL,
          amount DECIMAL(15,2) DEFAULT 0.00,
          balance DECIMAL(15,2) DEFAULT 0.00,
          status VARCHAR(50) DEFAULT 'Pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_rs_loan (loan_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS account_statements (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          loan_id VARCHAR(100) NOT NULL,
          borrower_name VARCHAR(255) DEFAULT NULL,
          principal DECIMAL(15,2) DEFAULT 0.00,
          month VARCHAR(50) DEFAULT NULL,
          closing_balance VARCHAR(100) DEFAULT '0.00',
          due_date VARCHAR(50) DEFAULT NULL,
          is_ready TINYINT(1) DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_as_loan (loan_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS collection_interaction_logs (
          id INT(11) NOT NULL AUTO_INCREMENT,
          loan_id VARCHAR(100) DEFAULT NULL,
          officer_name VARCHAR(150) DEFAULT NULL,
          channel VARCHAR(50) DEFAULT 'call',
          ptp_date DATE DEFAULT NULL,
          ptp_amount DECIMAL(15,2) DEFAULT NULL,
          outcome VARCHAR(100) DEFAULT NULL,
          notes TEXT DEFAULT NULL,
          created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS collection_panel_logs (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          lead_id BIGINT UNSIGNED DEFAULT NULL,
          loan_id VARCHAR(64) DEFAULT NULL,
          panel_user_id BIGINT UNSIGNED DEFAULT NULL,
          user_name VARCHAR(150) DEFAULT NULL,
          user_email VARCHAR(150) DEFAULT NULL,
          panel_role VARCHAR(50) DEFAULT 'Collection Officer',
          action VARCHAR(100) NOT NULL,
          borrower_name VARCHAR(150) DEFAULT NULL,
          channel VARCHAR(50) DEFAULT 'call',
          outcome VARCHAR(50) DEFAULT 'reached',
          ptp_date DATETIME DEFAULT NULL,
          ptp_amount DECIMAL(15,2) DEFAULT NULL,
          waiver_amount DECIMAL(15,2) DEFAULT NULL,
          settlement_amount DECIMAL(15,2) DEFAULT NULL,
          old_status VARCHAR(50) DEFAULT NULL,
          new_status VARCHAR(50) DEFAULT NULL,
          remarks TEXT DEFAULT NULL,
          details JSON DEFAULT NULL,
          ip_address VARCHAR(50) DEFAULT NULL,
          user_agent TEXT DEFAULT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_cpl_lead_id (lead_id),
          KEY idx_cpl_loan_id (loan_id),
          KEY idx_cpl_user_id (panel_user_id),
          KEY idx_cpl_action (action),
          KEY idx_cpl_created_at (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
    } catch (tabErr) {
      console.warn('⚠️ Optional table creation skipped:', tabErr.message);
    }

    // 6. Automatic Data Restoration: Restore Pragyanjyoti Kalita overwritten fresh loan & ensure distinct reloan
    try {
      // Step A: Check if LN-LEAD-235212 has been overwritten with reloan principal (125000) or total_repayable (155000)
      const [pkRows] = await connection.query(
        "SELECT id, principal, total_repayable, total_paid, status FROM loan_accounts WHERE id IN ('LN-LEAD-235212', 'LEAD-235212')"
      );
      if (pkRows && pkRows.length > 0) {
        const pk = pkRows[0];
        if (Number(pk.principal) >= 120000 || Number(pk.total_repayable) >= 150000) {
          // Restore the Fresh loan to exact original verified state
          await connection.query(`
            UPDATE loan_accounts SET 
              principal = 100000.00,
              total_repayable = 107000.00,
              total_paid = 107000.00,
              outstanding = 0.00,
              tenure = 7,
              tenure_unit = 'days',
              interest_rate = 1.00,
              disbursed_on = '18-11-2026',
              due_date = '2026-11-25',
              status = 'Paid',
              purpose = 'Personal',
              bank_disbursed_amount = 88200.00,
              bank_disbursed_on = '18-11-2026',
              updated_at = NOW()
            WHERE id = ?
          `, [pk.id]);
          console.log(`✅ Restored Fresh loan for Pragyanjyoti Kalita (${pk.id}) to ₹1,00,000 principal / ₹1,07,000 paid in full`);
        }
      }

      // Step B: Ensure the Reloan (₹1,25,000 / ₹1,55,000 / 24 days) exists as its own separate loan account
      const [reloanRows] = await connection.query(
        "SELECT id FROM loan_accounts WHERE id IN ('LN-LEAD-235212-R1', 'LEAD-235212-R1')"
      );
      if (!reloanRows || reloanRows.length === 0) {
        await connection.query(`
          INSERT INTO loan_accounts (
            id, borrower, phone, email, purpose, principal, interest_rate, tenure, tenure_unit,
            disbursed_on, due_date, status, assigned_agent, outstanding, total_repayable, total_paid,
            next_due, next_amount, days_remaining, bank_disbursed_amount, bank_disbursed_on, created_at, updated_at
          ) VALUES (
            'LN-LEAD-235212-R1', 'PRAGYANJYOTI KALITA', '9953216168', 'k.pragyan@yahoo.com', 'Reloan (R1)',
            125000.00, 1.00, 24, 'days', '25-11-2026', '2026-12-19', 'Active', 'Mohammad Arshad',
            155000.00, 155000.00, 0.00, '19-12-2026', 155000.00, 19, 110250.00, '25-11-2026', NOW(), NOW()
          )
        `);
        console.log('✅ Created distinct Reloan account LN-LEAD-235212-R1 (₹1,25,000) for Pragyanjyoti Kalita');
      }
      // Step C: Ensure Om Kumar Jha Reloan is ₹63,800 principal / ₹82,940 repayable
      const [okjRows] = await connection.query(
        "SELECT id, principal, total_repayable FROM loan_accounts WHERE id IN ('LN-LEAD-918560-R1', 'LEAD-918560-R1')"
      );
      if (okjRows && okjRows.length > 0) {
        const okj = okjRows[0];
        if (Number(okj.principal) !== 63800) {
          await connection.query(`
            UPDATE loan_accounts SET 
              principal = 63800.00,
              total_repayable = 82940.00,
              outstanding = 82940.00,
              next_amount = 82940.00,
              total_paid = 0.00,
              tenure = 30,
              tenure_unit = 'days',
              interest_rate = 1.00,
              disbursed_on = '30-11-2026',
              due_date = '2026-12-30',
              status = 'Active',
              purpose = 'Reloan (R1)',
              bank_disbursed_amount = 56272.00,
              bank_disbursed_on = '30-11-2026',
              updated_at = NOW()
            WHERE id = ?
          `, [okj.id]);
          console.log(`✅ Updated Om Kumar Jha Reloan (${okj.id}) to ₹63,800 principal / ₹82,940 repayable`);
        }
      } else {
        await connection.query(`
          INSERT INTO loan_accounts (
            id, borrower, phone, email, purpose, principal, interest_rate, tenure, tenure_unit,
            disbursed_on, due_date, status, assigned_agent, outstanding, total_repayable, total_paid,
            next_due, next_amount, days_remaining, bank_disbursed_amount, bank_disbursed_on, created_at, updated_at
          ) VALUES (
            'LN-LEAD-918560-R1', 'OM KUMAR JHA', '8882746176', 'omkumarjha@gmail.com', 'Reloan (R1)',
            63800.00, 1.00, 30, 'days', '30-11-2026', '2026-12-30', 'Active', 'Manisha Kumari',
            82940.00, 82940.00, 0.00, '30-12-2026', 82940.00, 30, 56272.00, '30-11-2026', NOW(), NOW()
          )
        `);
        console.log('✅ Created distinct Reloan account LN-LEAD-918560-R1 (₹63,800) for Om Kumar Jha');
      }

      // Ensure Om Kumar Jha Fresh loan (LEAD-918560) is strictly Paid in full with original 58,000 / 75,400
      await connection.query(`
        UPDATE loan_accounts SET 
          principal = 58000.00,
          total_repayable = 75400.00,
          total_paid = 75400.00,
          outstanding = 0.00,
          status = 'Paid',
          purpose = 'Personal Loan',
          updated_at = NOW()
        WHERE id IN ('LEAD-918560', 'LN-LEAD-918560')
      `);
    } catch (restoreErr) {
      console.warn('Notice restoring loan records:', restoreErr.message);
    }

    connection.release();
    return true;
  } catch (error) {
    console.warn('⚠️ Database table auto-sync skipped:', error.message);
    return false;
  }
}

module.exports = {
  initializeDatabase,
};
