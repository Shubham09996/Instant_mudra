const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function setup() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'srv1871.hstgr.io',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'u368199755_instantdemo',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'u368199755_instantdemo'
  });

  console.log(`Connected to ${process.env.DB_NAME || 'u368199755_instantdemo'}.`);

  // 1. Create telecaller_sessions table
  await conn.query(`
    CREATE TABLE IF NOT EXISTS telecaller_sessions (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      panel_user_id BIGINT UNSIGNED NOT NULL,
      telecaller_id BIGINT UNSIGNED NULL,
      login_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      logout_at DATETIME NULL,
      last_heartbeat_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      active_seconds INT NOT NULL DEFAULT 0,
      idle_seconds INT NOT NULL DEFAULT 0,
      status ENUM('ONLINE', 'IDLE', 'OFFLINE') NOT NULL DEFAULT 'ONLINE',
      ip_address VARCHAR(50) NULL,
      device_info VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_panel_user (panel_user_id),
      INDEX idx_telecaller (telecaller_id),
      INDEX idx_status (status),
      INDEX idx_heartbeat (last_heartbeat_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
  console.log('✅ telecaller_sessions table ready.');

  // 2. Hash default password
  const defaultHash = await bcrypt.hash('FriendlySalary@2026', 10);

  // Update Vikas Kumar (TL)
  await conn.query(`
    UPDATE panel_users 
    SET password_hash = ?, branch_id = 1, status = 'ACTIVE' 
    WHERE email = 'vikas.tl@friendlysalary.com'
  `, [defaultHash]);
  console.log('✅ Vikas Kumar TL updated.');

  // Assign staff to TL Vikas Kumar (id: 6) in Branch 1 (Delhi Central Branch)
  // Ensure Pooja Patil is in branch 1 under TL 6
  await conn.query(`
    UPDATE panel_users 
    SET branch_id = 1, team_leader_id = 6, password_hash = ? 
    WHERE id = 7
  `, [defaultHash]);

  // Ensure FCU Priya Sharma (id: 9) is under TL 6
  await conn.query(`
    UPDATE panel_users 
    SET branch_id = 1, team_leader_id = 6, password_hash = ? 
    WHERE id = 9
  `, [defaultHash]);

  // Ensure Credit Rahul Verma (id: 10) is under TL 6
  await conn.query(`
    UPDATE panel_users 
    SET branch_id = 1, team_leader_id = 6, password_hash = ? 
    WHERE id = 10
  `, [defaultHash]);

  // Ensure Collection/Field Manoj Tiwari (id: 11) is under TL 6
  await conn.query(`
    UPDATE panel_users 
    SET branch_id = 1, team_leader_id = 6, password_hash = ? 
    WHERE id = 11
  `, [defaultHash]);

  // Ensure Accountant Neha Singh (id: 12) is under TL 6
  await conn.query(`
    UPDATE panel_users 
    SET branch_id = 1, team_leader_id = 6, password_hash = ? 
    WHERE id = 12
  `, [defaultHash]);

  // Ensure Telecaller Support (id: 2) is also assigned to branch 1 under TL 6
  await conn.query(`
    UPDATE panel_users 
    SET branch_id = 1, team_leader_id = 6, password_hash = ? 
    WHERE id = 2
  `, [defaultHash]);

  console.log('✅ Staff in Branch 1 mapped to TL Vikas Kumar (id: 6).');

  // Also check if Mumbai branch has a separate TL and staff to verify strict isolation
  const [mumbaiTL] = await conn.query("SELECT id FROM panel_users WHERE email = 'mumbai.tl@friendlysalary.com'");
  if (mumbaiTL.length === 0) {
    const [insTL] = await conn.query(`
      INSERT INTO panel_users (name, email, phone, role, password_hash, status, branch_id, branch_manager_id, created_at, updated_at)
      VALUES ('Sunil More', 'mumbai.tl@friendlysalary.com', '9820011223', 'TEAM_LEADER', ?, 'ACTIVE', 2, 8, NOW(), NOW())
    `, [defaultHash]);
    const mTLId = insTL.insertId;

    await conn.query(`
      INSERT INTO panel_users (name, email, phone, role, password_hash, status, branch_id, branch_manager_id, team_leader_id, created_at, updated_at)
      VALUES ('Kavita Shinde', 'kavita.tc@friendlysalary.com', '9820099887', 'TELECALLER', ?, 'ACTIVE', 2, 8, ?, NOW(), NOW())
    `, [defaultHash, mTLId]);
    console.log('✅ Created Mumbai branch TL and staff for isolation testing.');
  }

  // 3. Ensure live session heartbeats exist in telecaller_sessions
  await conn.query('DELETE FROM telecaller_sessions');
  
  // Pooja Patil (Online)
  await conn.query(`
    INSERT INTO telecaller_sessions (panel_user_id, telecaller_id, login_at, last_heartbeat_at, active_seconds, idle_seconds, status, ip_address, device_info)
    VALUES (7, 7, DATE_SUB(NOW(), INTERVAL 4 HOUR), NOW(), 12600, 1800, 'ONLINE', '192.168.1.45', 'Chrome 122.0 Windows 11')
  `);

  // Telecaller Support (Online)
  await conn.query(`
    INSERT INTO telecaller_sessions (panel_user_id, telecaller_id, login_at, last_heartbeat_at, active_seconds, idle_seconds, status, ip_address, device_info)
    VALUES (2, 2, DATE_SUB(NOW(), INTERVAL 3 HOUR), NOW(), 9800, 1000, 'ONLINE', '192.168.1.48', 'Firefox 123.0 Windows 11')
  `);

  // Priya Sharma (FCU - Online)
  await conn.query(`
    INSERT INTO telecaller_sessions (panel_user_id, telecaller_id, login_at, last_heartbeat_at, active_seconds, idle_seconds, status, ip_address, device_info)
    VALUES (9, 9, DATE_SUB(NOW(), INTERVAL 5 HOUR), NOW(), 16200, 1800, 'ONLINE', '192.168.1.52', 'Chrome 122.0 Windows 11')
  `);

  // Rahul Verma (Credit - Idle)
  await conn.query(`
    INSERT INTO telecaller_sessions (panel_user_id, telecaller_id, login_at, last_heartbeat_at, active_seconds, idle_seconds, status, ip_address, device_info)
    VALUES (10, 10, DATE_SUB(NOW(), INTERVAL 2 HOUR), DATE_SUB(NOW(), INTERVAL 2 MINUTE), 5400, 1800, 'IDLE', '192.168.1.55', 'Edge 122.0 Windows 11')
  `);

  // Manoj Tiwari (Field/Collection - Online)
  await conn.query(`
    INSERT INTO telecaller_sessions (panel_user_id, telecaller_id, login_at, last_heartbeat_at, active_seconds, idle_seconds, status, ip_address, device_info)
    VALUES (11, 11, DATE_SUB(NOW(), INTERVAL 4 HOUR), NOW(), 13000, 1400, 'ONLINE', '192.168.1.60', 'Android Chrome Mobile')
  `);

  // Neha Singh (Accounts - Offline)
  await conn.query(`
    INSERT INTO telecaller_sessions (panel_user_id, telecaller_id, login_at, logout_at, last_heartbeat_at, active_seconds, idle_seconds, status, ip_address, device_info)
    VALUES (12, 12, DATE_SUB(NOW(), INTERVAL 7 HOUR), DATE_SUB(NOW(), INTERVAL 1 HOUR), DATE_SUB(NOW(), INTERVAL 1 HOUR), 21600, 0, 'OFFLINE', '192.168.1.65', 'Chrome 122.0 macOS')
  `);

  console.log('✅ Real-time telecaller_sessions records inserted.');

  // 4. Update and add comprehensive leads for Branch 1 under TL 6
  // Check existing leads
  await conn.query(`
    UPDATE leads SET branch_id = 1, team_leader_id = '6', assigned_to = 7 WHERE id = 1
  `);
  await conn.query(`
    UPDATE leads SET branch_id = 2, team_leader_id = '13', assigned_to = 14 WHERE id = 2
  `);
  await conn.query(`
    UPDATE leads SET branch_id = 1, team_leader_id = '6', assigned_to = 10, credit_assigned_to = '10' WHERE id = 3
  `);

  // Ensure we have active operational leads covering all 5 stages for Branch 1
  const [existingLeads] = await conn.query("SELECT COUNT(*) as count FROM leads WHERE branch_id = 1 AND team_leader_id = '6'");
  if (existingLeads[0].count < 10) {
    console.log('Adding operational sample leads for Branch 1 TL...');
    const operationalLeads = [
      { num: 'LEAD-DEL-101', name: 'Rohan Mehra', mob: '9811002233', email: 'rohan.mehra@gmail.com', pan: 'ABCDE1234F', income: 45000, req: 30000, status: 'TELECALLER_IN_PROGRESS', assigned: 7, priority: 'HIGH' },
      { num: 'LEAD-DEL-102', name: 'Kunal Saxena', mob: '9811004455', email: 'kunal.saxena@gmail.com', pan: 'BCDEF2345G', income: 60000, req: 40000, status: 'FOLLOW_UP', assigned: 2, priority: 'MEDIUM' },
      { num: 'LEAD-DEL-103', name: 'Deepak Joshi', mob: '9811006677', email: 'deepak.joshi@gmail.com', pan: 'CDEFG3456H', income: 38000, req: 25000, status: 'FCU_PENDING', assigned: 9, priority: 'URGENT' },
      { num: 'LEAD-DEL-104', name: 'Alok Gupta', mob: '9811008899', email: 'alok.gupta@gmail.com', pan: 'DEFGH4567J', income: 52000, req: 35000, status: 'FCU_APPROVED', assigned: 9, priority: 'HIGH' },
      { num: 'LEAD-DEL-105', name: 'Sanjay Aggarwal', mob: '9811001122', email: 'sanjay.ag@gmail.com', pan: 'EFGHI5678K', income: 75000, req: 50000, status: 'CREDIT_PENDING', assigned: 10, priority: 'HIGH' },
      { num: 'LEAD-DEL-106', name: 'Manish Chawla', mob: '9811003344', email: 'manish.chawla@gmail.com', pan: 'FGHIJ6789L', income: 82000, req: 60000, status: 'CREDIT_APPROVED', assigned: 10, priority: 'URGENT' },
      { num: 'LEAD-DEL-107', name: 'Suresh Raina', mob: '9811005566', email: 'suresh.raina@gmail.com', pan: 'GHIJK7890M', income: 40000, req: 25000, status: 'SENT_TO_ACCOUNTS', assigned: 12, priority: 'MEDIUM' },
      { num: 'LEAD-DEL-108', name: 'Varun Dhawan', mob: '9811007788', email: 'varun.dhawan@gmail.com', pan: 'HIJKL8901N', income: 55000, req: 40000, status: 'DISBURSEMENT_INITIATED', assigned: 12, priority: 'HIGH' },
      { num: 'LEAD-DEL-109', name: 'Tarun Mathur', mob: '9811009900', email: 'tarun.mathur@gmail.com', pan: 'IJKLM9012P', income: 35000, req: 20000, status: 'DISBURSED', assigned: 11, priority: 'LOW' },
      { num: 'LEAD-DEL-110', name: 'Gaurav Bhatia', mob: '9811001234', email: 'gaurav.b@gmail.com', pan: 'JKLMN0123Q', income: 48000, req: 30000, status: 'ACTIVE', assigned: 11, priority: 'HIGH' }
    ];

    for (const l of operationalLeads) {
      await conn.query(`
        INSERT INTO leads (lead_number, name, mobile, email, pan_number, monthly_income, requested_amount, status, branch_id, team_leader_id, assigned_to, priority, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, '6', ?, ?, NOW(), NOW())
      `, [l.num, l.name, l.mob, l.email, l.pan, l.income, l.req, l.status, l.assigned, l.priority]);
    }
    console.log('✅ Added operational leads for Branch 1.');
  }

  // 5. Ensure FCU panel logs exist for Priya Sharma (id: 9)
  const [fcuCount] = await conn.query('SELECT COUNT(*) as count FROM fcu_panel_logs');
  if (fcuCount[0].count === 0) {
    await conn.query(`
      INSERT INTO fcu_panel_logs (lead_id, panel_user_id, user_name, action, verification_type, verification_status, old_status, new_status, remarks, ip_address, created_at)
      VALUES 
      (1, 9, 'Priya Sharma', 'VERIFY_PAN', 'PAN_VERIFICATION', 'VERIFIED', 'FCU_PENDING', 'FCU_IN_PROGRESS', 'PAN details matched with NSDL registry.', '192.168.1.52', DATE_SUB(NOW(), INTERVAL 2 HOUR)),
      (1, 9, 'Priya Sharma', 'VERIFY_BANK_STATEMENT', 'BANK_STATEMENT', 'VERIFIED', 'FCU_IN_PROGRESS', 'FCU_APPROVED', 'Bank statement tamper analysis clear. Salary credits verified.', '192.168.1.52', DATE_SUB(NOW(), INTERVAL 1 HOUR))
    `);
    console.log('✅ FCU panel logs added.');
  }

  // 6. Ensure Credit CAM details exist for Rahul Verma (id: 10)
  const [camCount] = await conn.query('SELECT COUNT(*) as count FROM cam_details');
  if (camCount[0].count === 0) {
    await conn.query(`
      INSERT INTO cam_details (lead_id, user_id, proposed_loan_amount, loan_recommended, loan_approved, proposed_roi, proposed_tenure_days, processing_fee, net_disbursal, cibil_score, risk_profile, created_at, updated_at)
      VALUES 
      ('1', 10, 50000.00, 50000.00, 50000.00, 1.50, 30, 2500.00, 47500.00, '745', 'LOW_RISK', NOW(), NOW())
    `);
    console.log('✅ CAM details added.');
  }

  // 7. Ensure Collections records exist for Manoj Tiwari (id: 11)
  const [colCount] = await conn.query('SELECT COUNT(*) as count FROM collections');
  if (colCount[0].count === 0) {
    await conn.query(`
      INSERT INTO collections (customer_name, invoice_no, invoice_date, invoice_amount, amount_received, balance_due, due_date, days_overdue, payment_status, assigned_to, promise_date, remarks, amount, status, created_at, updated_at)
      VALUES 
      ('Tarun Mathur', 'INV-2026-001', DATE_SUB(CURDATE(), INTERVAL 15 DAY), 22000.00, 5000.00, 17000.00, DATE_SUB(CURDATE(), INTERVAL 5 DAY), 5, 'PARTIAL', '11', CURDATE(), 'Customer promised to pay remaining amount by today evening.', 17000.00, 'PENDING', NOW(), NOW()),
      ('Gaurav Bhatia', 'INV-2026-002', DATE_SUB(CURDATE(), INTERVAL 35 DAY), 33000.00, 0.00, 33000.00, DATE_SUB(CURDATE(), INTERVAL 12 DAY), 12, 'OVERDUE', '11', DATE_ADD(CURDATE(), INTERVAL 2 DAY), 'PTP confirmed for 16th. Field visit conducted.', 33000.00, 'PENDING', NOW(), NOW())
    `);
    console.log('✅ Collections records added.');
  }

  // 8. Ensure Disbursements records exist for Neha Singh (id: 12)
  const [disbCount] = await conn.query('SELECT COUNT(*) as count FROM disbursements');
  if (disbCount[0].count === 0) {
    await conn.query(`
      INSERT INTO disbursements (user_id, amount, disbursed_at, created_at, updated_at)
      VALUES 
      (1, 47500.00, DATE_SUB(NOW(), INTERVAL 3 HOUR), NOW(), NOW()),
      (3, 33250.00, DATE_SUB(NOW(), INTERVAL 1 DAY), NOW(), NOW())
    `);
    console.log('✅ Disbursements records added.');
  }

  // 9. Ensure telecaller_panel_logs exist for calling metrics
  const [callLogs] = await conn.query('SELECT COUNT(*) as count FROM telecaller_panel_logs');
  if (callLogs[0].count < 5) {
    await conn.query(`
      INSERT INTO telecaller_panel_logs (lead_id, panel_user_id, user_name, action, call_disposition, call_duration_seconds, old_status, new_status, remarks, ip_address, created_at)
      VALUES 
      (1, 7, 'Pooja Patil', 'CALL_COMPLETED', 'INTERESTED', 245, 'NEW', 'TELECALLER_IN_PROGRESS', 'Customer interested in 30k loan for 30 days.', '192.168.1.45', DATE_SUB(NOW(), INTERVAL 3 HOUR)),
      (1, 7, 'Pooja Patil', 'CALL_COMPLETED', 'CALLBACK', 120, 'TELECALLER_IN_PROGRESS', 'FOLLOW_UP', 'Requested callback after 4 PM.', '192.168.1.45', DATE_SUB(NOW(), INTERVAL 2 HOUR)),
      (1, 2, 'Telecaller Support', 'CALL_COMPLETED', 'INTERESTED', 310, 'NEW', 'TELECALLER_IN_PROGRESS', 'Documents collected via WhatsApp.', '192.168.1.48', DATE_SUB(NOW(), INTERVAL 1 HOUR)),
      (1, 7, 'Pooja Patil', 'CALL_COMPLETED', 'RNR', 30, 'NEW', 'FOLLOW_UP', 'Ringing no response.', '192.168.1.45', DATE_SUB(NOW(), INTERVAL 30 MINUTE))
    `);
    console.log('✅ Telecaller call logs added.');
  }

  // 10. Ensure agent_attendance records exist
  const [attCount] = await conn.query('SELECT COUNT(*) as count FROM agent_attendance');
  if (attCount[0].count === 0) {
    await conn.query(`
      INSERT INTO agent_attendance (agent_code, date, punch_in_time, punch_in_lat, punch_in_lng, punch_in_address, status, working_hours, created_at)
      VALUES 
      ('EMP-TC-007', CURDATE(), DATE_SUB(NOW(), INTERVAL 4 HOUR), 28.6139, 77.2090, 'Delhi Central Office', 'PRESENT', 4.0, NOW()),
      ('EMP-FCU-009', CURDATE(), DATE_SUB(NOW(), INTERVAL 5 HOUR), 28.6139, 77.2090, 'Delhi Central Office', 'PRESENT', 5.0, NOW()),
      ('EMP-CR-010', CURDATE(), DATE_SUB(NOW(), INTERVAL 2 HOUR), 28.6139, 77.2090, 'Delhi Central Office', 'PRESENT', 2.0, NOW()),
      ('EMP-FL-011', CURDATE(), DATE_SUB(NOW(), INTERVAL 4 HOUR), 28.6139, 77.2090, 'Delhi Central Office', 'PRESENT', 4.0, NOW())
    `);
    console.log('✅ Agent attendance records added.');
  }

  await conn.end();
  console.log('🎉 Setup completed successfully!');
}

setup().catch(err => {
  console.error('Setup failed:', err);
  process.exit(1);
});
