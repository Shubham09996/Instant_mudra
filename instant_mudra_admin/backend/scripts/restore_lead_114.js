import { pool } from '../src/config/db.js';

async function restoreLead() {
  console.log('--- Starting Lead 114 Restoration for 9234284801 ---');
  const conn = await pool.getConnection();

  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');

    // 1. Users table
    await conn.query(`
      INSERT INTO users (
        id, name, first_name, last_name, gender, date_of_birth,
        mobile_number, email, phone, pan_number, aadhaar_number,
        aadhaar_name, pan_data, uan, uan_data, employer_name,
        employment_type, official_email, designation, monthly_income,
        city, state, selfie_url, ip_address, status, created_at, updated_at
      ) VALUES (
        114, 'ASMIT RAJ', 'ASMIT', 'RAJ', 'MALE', '2004-04-07',
        '9234284801', 'rajasmit23@gmail.com', '9234284801', 'HCRPR7511D', '9422',
        'ASMIT RAJ',
        ?,
        '102219458334',
        ?,
        'EDGEWISE INSIGHT PRIVATE LIMITED', 'Salaried', 'rajasmit23@edgewisein.com', 'Telecaller', 25000.00,
        'Ranchi', 'Jharkhand', '/customer_documents/114_selfie_1794901262070.webp', '49.37.66.120', 'ACTIVE',
        '2026-11-17 07:25:54', NOW()
      )
      ON DUPLICATE KEY UPDATE
        name = VALUES(name), phone = VALUES(phone), email = VALUES(email),
        pan_number = VALUES(pan_number), updated_at = NOW()
    `, [
      JSON.stringify({
        status: { code: 200, type: 'success', message: 'Pan details validation successful.' },
        message: 'Pan details validation successful.',
        data: {
          pan: 'HCRPR7511D',
          pan_type: 'Individual',
          fullname: 'ASMIT RAJ',
          first_name: 'ASMIT',
          middle_name: '',
          last_name: 'RAJ',
          gender: 'male',
          aadhaar_number: '99XXXXXXXX22',
          aadhaar_linked: true,
          dob: '07/04/2004',
          is_salaried: 'Y',
          pan_status: 'Active and operative',
          pan_allotment_date: '05/04/2024'
        }
      }),
      JSON.stringify({
        mobile: '9234284801',
        uan_list: ['102219458334'],
        primary_uan: '102219458334',
        details: {
          uan: ['102219458334'],
          summary: {
            recent_employer_data: {
              establishment_name: 'EDGEWISE INSIGHT PRIVATE LIMITED',
              establishment_id: 'JHRAN3172267000',
              member_id: 'JHRAN31722670000010121',
              date_of_joining: '2026-10-31'
            },
            matching_uan: '102219458334',
            is_employed: true
          }
        }
      })
    ]);
    console.log('✓ Restored user 114 in users table');

    // 2. Leads table
    await conn.query(`
      INSERT INTO leads (
        id, lead_number, application_no, lead_reference_no, user_id,
        name, mobile, email, pan_number, monthly_income, source,
        requested_amount, loan_purpose, status, current_stage,
        branch_id, branch_manager_id, team_leader_id, assigned_to,
        notes, is_whatsapp, whatsapp_number, created_at, updated_at
      ) VALUES (
        114, 'LEAD-163315', 'APP-114-3315', 'FL-LEAD-114', 114,
        'ASMIT RAJ', '9234284801', 'rajasmit23@gmail.com', 'HCRPR7511D', 25000.00, 'Website',
        15000.00, 'Personal', 'NEW_LEAD', 'TELECALLER',
        1, 23, '33', 191,
        'Restored lead for 9234284801 (ASMIT RAJ)', 1, '9234284801',
        '2026-11-17 07:25:54', NOW()
      )
      ON DUPLICATE KEY UPDATE
        lead_number = VALUES(lead_number), name = VALUES(name), mobile = VALUES(mobile),
        status = VALUES(status), updated_at = NOW()
    `);
    console.log('✓ Restored lead 114 in leads table');

    // 3. Customer Documents
    const docs = [
      [114, 'FL-LEAD-114', 'PAN', '114_pan_1794900544075.jpg', '/customer_documents/114_pan_1794900544075.jpg', 'Customer', 'VERIFIED'],
      [114, 'FL-LEAD-GP-LEAD-114', 'AADHAAR_PHOTO', '114_aadhaar_photo_1794900761648.jpg', '/customer_documents/114_aadhaar_photo_1794900761648.jpg', 'UIDAI', 'VERIFIED'],
      [114, 'FL-LEAD-114', 'AADHAAR_FRONT', '114_aadhaar_front_1794900826147.jpg', '/customer_documents/114_aadhaar_front_1794900826147.jpg', 'Customer', 'VERIFIED'],
      [114, 'FL-LEAD-114', 'AADHAAR_BACK', '114_aadhaar_back_1794900826153.jpg', '/customer_documents/114_aadhaar_back_1794900826153.jpg', 'Customer', 'VERIFIED'],
      [114, 'FL-LEAD-GP-LEAD-114', 'SELFIE', '114_selfie_1794901262070.webp', '/customer_documents/114_selfie_1794901262070.webp', 'Customer', 'VERIFIED']
    ];

    for (const d of docs) {
      await conn.query(`
        INSERT INTO customer_documents (user_id, lead_id, doc_type, file_name, file_path, uploaded_by, panel_verification_status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
      `, d);
    }
    console.log('✓ Restored 5 documents in customer_documents table');

    // 4. Pan Card Details
    await conn.query(`
      INSERT INTO pan_card_details (
        user_id, pan_number, pan_name, dob, pan_status, pan_type,
        is_salaried, aadhaar_linked, pan_allotment_date, is_verified, created_at, updated_at
      ) VALUES (
        114, 'HCRPR7511D', 'ASMIT RAJ', '2004-04-07', 'Active and operative', 'Individual',
        'Y', 1, '2024-04-05', 1, '2026-11-17 07:26:08', NOW()
      )
      ON DUPLICATE KEY UPDATE pan_name = VALUES(pan_name), updated_at = NOW()
    `);
    console.log('✓ Restored pan_card_details');

    // 5. UAN Details
    await conn.query(`
      INSERT INTO uan_details (
        user_id, lead_id, uan, employer_name, kyc_status, joined_on,
        is_verified, is_employed, uan_count, date_of_exit_marked, member_id, establishment_id,
        gender, name_in_uan, mobile_in_uan, created_at, updated_at
      ) VALUES (
        114, 114, '102219458334', 'EDGEWISE INSIGHT PRIVATE LIMITED', 'VERIFIED', '2026-10-31',
        1, 1, 1, 0, 'JHRAN31722670000010121', 'JHRAN3172267000',
        'MALE', 'Asmit Raj', '9234284801', '2026-11-17 07:36:20', NOW()
      )
      ON DUPLICATE KEY UPDATE uan = VALUES(uan), updated_at = NOW()
    `);
    console.log('✓ Restored uan_details');

    // 6. Logging
    await conn.query(`
      INSERT INTO panel_logs (
        lead_id, panel_user_id, panel_name, user_name, action,
        old_status, new_status, remarks, ip_address, created_at
      ) VALUES (
        114, 1, 'ADMIN', 'Super Administrator', 'LEAD_RESTORED',
        'DELETED', 'NEW_LEAD', 'Lead 114 (9234284801) successfully restored from API audit trail.', '127.0.0.1', NOW()
      )
    `);

    await conn.query(`
      INSERT INTO audit_logs (
        user_id, action, entity_type, entity_id, details, ip_address, created_at
      ) VALUES (
        1, 'CUSTOMER_RESTORED', 'LEAD', 114, '{"action":"LEAD_RESTORED","phone":"9234284801","lead_number":"LEAD-163315","name":"ASMIT RAJ"}', '127.0.0.1', NOW()
      )
    `);
    console.log('✓ Recorded restoration in panel_logs & audit_logs');

    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('\n🎉 LEAD 114 (9234284801) RESTORED SUCCESSFULLY!');
  } finally {
    conn.release();
  }
}

restoreLead().then(() => process.exit(0)).catch(err => {
  console.error('Restoration error:', err);
  process.exit(1);
});
