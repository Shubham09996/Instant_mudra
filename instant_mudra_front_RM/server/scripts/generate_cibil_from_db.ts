import db from '../dist/config/db';
import { generateAndStoreCibilReportPdf } from '../src/utils/transunionPdfGenerator';
import * as fs from 'fs';
import * as path from 'path';

async function run() {
  const targetUserId = process.argv[2] || '31';
  console.log(`[CIBIL Generator] Fetching report and demographic data for user ${targetUserId} directly from DB...`);

  const pool: any = db;

  // 1. Fetch Lead / User Record
  let lead: any = null;
  let userRec: any = null;
  try {
    const [leads] = await pool.query(
      'SELECT * FROM leads WHERE id = ? OR user_id = ? OR lead_number = ? LIMIT 1',
      [targetUserId, targetUserId, targetUserId]
    );
    if (leads && leads.length > 0) lead = leads[0];
  } catch (_) {}

  try {
    const effUserId = lead?.user_id || targetUserId;
    const [users] = await pool.query(
      'SELECT * FROM users WHERE id = ? OR mobile_number = ? OR phone = ? OR pan_number = ? LIMIT 1',
      [effUserId, effUserId, effUserId, effUserId]
    );
    if (users && users.length > 0) userRec = users[0];
  } catch (_) {}

  // 2. Fetch CIBIL report_data
  const [rows] = await pool.query(
    'SELECT user_id, lead_id, score, cibil_score, report_data FROM credit_report_details WHERE user_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1',
    [targetUserId, targetUserId]
  );

  if (!rows || rows.length === 0 || !rows[0].report_data) {
    console.error(`[CIBIL Generator] No report_data found in DB for user ${targetUserId}`);
    process.exit(1);
  }

  let parsedData: any;
  try {
    parsedData = typeof rows[0].report_data === 'string' ? JSON.parse(rows[0].report_data) : rows[0].report_data;
  } catch (err) {
    console.error('[CIBIL Generator] Error parsing report_data JSON:', err);
    process.exit(1);
  }

  const fullName = lead?.name || userRec?.name || userRec?.account_holder_name || 'PIYUSH PANDEY';
  const fatherName = userRec?.father_name || lead?.father_name || '';
  const panNumber = userRec?.pan_number || userRec?.pan || lead?.pan_number || lead?.pan || 'GALPP3662J';
  const mobileNumber = userRec?.mobile_number || userRec?.phone || lead?.mobile_number || lead?.mobile || '8796878216';
  const dob = userRec?.dob || userRec?.date_of_birth || lead?.dob || '28-01-2006';
  const gender = userRec?.gender || lead?.gender || 'Male';
  const email = userRec?.email || userRec?.official_email || lead?.email || 'piyushpandey55236k@gmail.com';
  const address = userRec?.current_address 
    ? `${userRec.current_address}, ${userRec.city || ''} ${userRec.state || ''} - ${userRec.pincode || ''}`
    : (lead?.current_address || 'J 197 ROHINI NORTH WEST DELHI 110085');

  console.log('[CIBIL Generator] Demographic Profile:');
  console.log(`- Name:        ${fullName}`);
  console.log(`- Father:      ${fatherName || 'N/A'}`);
  console.log(`- PAN:         ${panNumber}`);
  console.log(`- Mobile:      ${mobileNumber}`);
  console.log(`- DOB:         ${dob}`);
  console.log(`- Email:       ${email}`);
  console.log(`- Address:     ${address}`);

  console.log('[CIBIL Generator] Executing generateAndStoreCibilReportPdf directly from src/utils/transunionPdfGenerator.ts...');
  const result = await generateAndStoreCibilReportPdf({
    userId: targetUserId,
    leadId: lead?.id || targetUserId,
    fullName,
    fatherName,
    panNumber,
    mobileNumber,
    dob,
    gender,
    email,
    address,
    apiResponse: parsedData,
    uploadedBy: 'TransUnion PDF Streamer'
  });

  console.log('----------------------------------------------------');
  console.log('✅ CIBIL PDF Generated and Stored Successfully!');
  console.log('File Name:       ', result.fileName);
  console.log('Relative URL:    ', result.relativeUrl);
  console.log('Secure URL:      ', result.secureUrl);
  console.log('Score:           ', result.score);
  console.log('Total Accounts:  ', result.totalAccounts);
  console.log('Active Accounts: ', result.activeAccounts);
  console.log('Closed Accounts: ', result.closedAccounts);
  console.log('PDF Buffer Size: ', result.pdfBuffer ? result.pdfBuffer.length : 0, 'bytes');
  console.log('----------------------------------------------------');

  process.exit(0);
}

run().catch((err) => {
  console.error('❌ Error during CIBIL generation:', err);
  process.exit(1);
});
