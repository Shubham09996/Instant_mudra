import { pool } from '../src/config/db.js';

async function seedRoles() {
  try {
    // Check if Super Administrator exists
    const [saRows] = await pool.query("SELECT id FROM staff_login_activities WHERE staff_name = 'Super Administrator'");
    if (saRows.length === 0) {
      await pool.query(`
        INSERT INTO staff_login_activities (
          user_id, staff_name, email, phone, role, role_display,
          branch_id, branch_name, ip_address, user_agent, device_type,
          browser, os, login_at, last_seen_at, status, login_status
        ) VALUES (
          1, 'Super Administrator', 'admin@friendlysalary.com', NULL, 'ADMIN', 'Super Administrator',
          1, 'Ranchi Central Branch', '103.83.129.128',
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Desktop', 'Google Chrome', 'Windows 10/11',
          NOW(), NOW(), 'ONLINE', 'SUCCESS'
        )
      `);
      console.log('Seeded Super Administrator');
    }

    // Check if Master Super Admin exists
    const [msaRows] = await pool.query("SELECT id FROM staff_login_activities WHERE staff_name = 'Master Super Admin'");
    if (msaRows.length === 0) {
      await pool.query(`
        INSERT INTO staff_login_activities (
          user_id, staff_name, email, phone, role, role_display,
          branch_id, branch_name, ip_address, user_agent, device_type,
          browser, os, login_at, last_seen_at, status, login_status
        ) VALUES (
          1, 'Master Super Admin', 'admin@friendlysalary.com', NULL, 'SUPERADMIN', 'Super Administrator',
          1, 'Ranchi Central Branch', '103.83.129.7',
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Desktop', 'Google Chrome', 'Windows 10/11',
          DATE_SUB(NOW(), INTERVAL 2 HOUR), NOW(), 'ONLINE', 'SUCCESS'
        )
      `);
      console.log('Seeded Master Super Admin');
    }

    // Check if Jivanshu Magon exists
    const [accRows] = await pool.query("SELECT id FROM staff_login_activities WHERE staff_name = 'Jivanshu Magon'");
    if (accRows.length === 0) {
      await pool.query(`
        INSERT INTO staff_login_activities (
          user_id, staff_name, email, phone, role, role_display,
          branch_id, branch_name, ip_address, user_agent, device_type,
          browser, os, login_at, last_seen_at, status, login_status
        ) VALUES (
          224, 'Jivanshu Magon', 'jivanshu.accounts@friendlysalary.com', NULL, 'ACCOUNTANT', 'Accounts & Disbursal',
          NULL, 'Central Head Office', '49.36.177.102',
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
          'Desktop', 'Google Chrome', 'Windows 10/11',
          DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY), 'OFFLINE', 'SUCCESS'
        )
      `);
      console.log('Seeded Jivanshu Magon');
    }

    // Check if Neeraj (MIS) exists
    const [misRows] = await pool.query("SELECT id FROM staff_login_activities WHERE staff_name = 'Neeraj' AND role = 'MIS'");
    if (misRows.length === 0) {
      await pool.query(`
        INSERT INTO staff_login_activities (
          user_id, staff_name, email, phone, role, role_display,
          branch_id, branch_name, ip_address, user_agent, device_type,
          browser, os, login_at, last_seen_at, status, login_status
        ) VALUES (
          205, 'Neeraj', 'neeraj.mis@friendlysalary.com', NULL, 'MIS', 'MIS Panel',
          NULL, 'Central Head Office', '118.94.164.218',
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Desktop', 'Google Chrome', 'Windows 10/11',
          DATE_SUB(NOW(), INTERVAL 3 HOUR), DATE_SUB(NOW(), INTERVAL 3 HOUR), 'OFFLINE', 'SUCCESS'
        )
      `);
      console.log('Seeded Neeraj (MIS)');
    }

    // Check if HR Admin exists
    const [hrRows] = await pool.query("SELECT id FROM staff_login_activities WHERE role = 'HR'");
    if (hrRows.length === 0) {
      await pool.query(`
        INSERT INTO staff_login_activities (
          user_id, staff_name, email, phone, role, role_display,
          branch_id, branch_name, ip_address, user_agent, device_type,
          browser, os, login_at, last_seen_at, status, login_status
        ) VALUES (
          2, 'Friendly Salary HR Admin', 'hr@friendlysalary.com', NULL, 'HR', 'HR Operations',
          NULL, 'Central Head Office', '103.83.129.128',
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Desktop', 'Google Chrome', 'Windows 10/11',
          DATE_SUB(NOW(), INTERVAL 5 HOUR), DATE_SUB(NOW(), INTERVAL 5 HOUR), 'OFFLINE', 'SUCCESS'
        )
      `);
      console.log('Seeded HR Admin');
    }

    const [allRoles] = await pool.query("SELECT role, role_display, COUNT(*) as cnt FROM staff_login_activities GROUP BY role, role_display ORDER BY cnt DESC");
    console.log('\nAll Roles in staff_login_activities:');
    console.table(allRoles);

    process.exit(0);
  } catch (err) {
    console.error('Error seeding roles:', err);
    process.exit(1);
  }
}

seedRoles();
