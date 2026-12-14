import pool from '../src/config/db.js';

async function updateData() {
  console.log('Starting lead restoration...');

  // 1. Lead 305 (LEAD-566732) - Ravindra Vinayak Angal
  await pool.query(
    `UPDATE leads 
     SET name = 'RAVINDRA VINAYAK ANGAL', 
         mobile = '9822316542', 
         email = 'ravindraangal@gmail.com',
         monthly_income = 89000.00,
         pan_number = 'ADDPA8112B',
         work_address = 'Plot No. E-79, MIDC, Ambad, Nashik',
         work_city = 'Nashik',
         work_state = 'Maharashtra',
         work_pincode = '422010'
     WHERE id = 305`
  );
  await pool.query(
    `UPDATE users 
     SET name = 'RAVINDRA VINAYAK ANGAL',
         mobile_number = '9822316542',
         phone = '9822316542',
         email = 'ravindraangal@gmail.com',
         pan_number = 'ADDPA8112B',
         monthly_income = 89000.00,
         employer_name = 'CTR MANUFACTURING INDUSTRIES PRIVATE LIMITED',
         city = 'Nashik'
     WHERE id = 305`
  );
  console.log('✓ Lead 305 & User 305 updated: RAVINDRA VINAYAK ANGAL (9822316542)');

  // 2. Lead 113 (LEAD-416389) - Suresh Keshariya
  await pool.query(
    `UPDATE leads 
     SET name = 'SURESH KESHARIYA', 
         mobile = '7600071571', 
         email = 'suresh.kesaria@gmail.com',
         monthly_income = 130000.00,
         pan_number = 'ASYPK1827B'
     WHERE id = 113`
  );
  await pool.query(
    `UPDATE users 
     SET name = 'SURESH KESHARIYA',
         mobile_number = '7600071571',
         phone = '7600071571',
         email = 'suresh.kesaria@gmail.com',
         pan_number = 'ASYPK1827B',
         monthly_income = 130000.00,
         city = 'Indore'
     WHERE id = 113`
  );
  console.log('✓ Lead 113 & User 113 updated: SURESH KESHARIYA (7600071571)');

  // 3. Lead 198 (LEAD-571499) - Anirban Dutta (User 606)
  await pool.query(
    `UPDATE leads 
     SET user_id = 606,
         name = 'ANIRBAN DUTTA', 
         mobile = '9007095648', 
         email = 'adjhalmal@gmail.com',
         monthly_income = 106000.00,
         pan_number = 'AEZPD3362F'
     WHERE id = 198`
  );
  await pool.query(
    `UPDATE users 
     SET name = 'ANIRBAN DUTTA',
         mobile_number = '9007095648',
         phone = '9007095648',
         email = 'adjhalmal@gmail.com',
         pan_number = 'AEZPD3362F',
         monthly_income = 106000.00,
         city = 'Kolkata'
     WHERE id = 606`
  );
  console.log('✓ Lead 198 & User 606 updated: ANIRBAN DUTTA (9007095648)');

  // 4. Lead 207 (LEAD-688193) - Rajanikanta Tripathy (User 619)
  await pool.query(
    `UPDATE leads 
     SET user_id = 619,
         name = 'RAJANIKANTA TRIPATHY', 
         mobile = '9949001531', 
         email = 'tripathyrk@gmail.com',
         monthly_income = 102000.00,
         pan_number = 'ADEPT2039H'
     WHERE id = 207`
  );
  await pool.query(
    `UPDATE users 
     SET name = 'RAJANIKANTA TRIPATHY',
         mobile_number = '9949001531',
         phone = '9949001531',
         email = 'tripathyrk@gmail.com',
         pan_number = 'ADEPT2039H',
         monthly_income = 102000.00
     WHERE id = 619`
  );
  console.log('✓ Lead 207 & User 619 updated: RAJANIKANTA TRIPATHY (9949001531)');

  // 5. Lead 235 (LEAD-183913) - Sameer Anil Tembre
  await pool.query(
    `UPDATE leads 
     SET name = 'SAMEER ANIL TEMBRE', 
         mobile = '8796506302', 
         email = 'sameertembre@gmail.com',
         pan_number = 'AFWPT4543E'
     WHERE id = 235`
  );
  const [u235] = await pool.query('SELECT id FROM users WHERE id = 235');
  if (u235.length > 0) {
    await pool.query(
      `UPDATE users 
       SET name = 'SAMEER ANIL TEMBRE',
           mobile_number = '8796506302',
           phone = '8796506302',
           email = 'sameertembre@gmail.com',
           pan_number = 'AFWPT4543E',
           city = 'Pune'
       WHERE id = 235`
    );
  } else {
    await pool.query(
      `INSERT INTO users (id, name, mobile_number, phone, email, pan_number, city, status, created_at, updated_at)
       VALUES (235, 'SAMEER ANIL TEMBRE', '8796506302', '8796506302', 'sameertembre@gmail.com', 'AFWPT4543E', 'Pune', 'ACTIVE', NOW(), NOW())`
    );
  }
  console.log('✓ Lead 235 & User 235 updated: SAMEER ANIL TEMBRE (8796506302)');

  // 6. Lead 694 (LEAD-188588) - Vishwanath Naik
  await pool.query(
    `UPDATE leads 
     SET name = 'Vishwanath Naik',
         mobile = '7483123854',
         email = 'vishwa.ankola@outlook.com',
         pan_number = 'AFXPN7443L',
         monthly_income = 242530.00
     WHERE id = 694`
  );
  await pool.query(
    `UPDATE users 
     SET name = 'Vishwanath Naik'
     WHERE id = 694`
  );
  console.log('✓ Lead 694 & User 694 updated: Vishwanath Naik (7483123854)');

  console.log('\nAll 6 orphan leads and users successfully updated with verified real data!');
  process.exit(0);
}

updateData().catch(err => {
  console.error('Error updating data:', err);
  process.exit(1);
});
