import pool from '../src/config/db.js';
import fs from 'fs';
import path from 'path';

async function cleanup() {
  try {
    console.log('=== Cleaning up User 2 Documents in Database ===');

    const fakeFileNames = [
      '2_experian_report_1791267179.pdf',
      '2_experian_report_1791267577.pdf',
      '2_experian_report_1791267595.pdf',
      '2_experian_report_1791267636.pdf',
      '2_crif_report_1791267636.pdf',
      '2_cibil_report_1791267636.pdf',
      '2_experian_report_1791267655.pdf',
      '2_crif_report_1791267655.pdf',
      '2_cibil_report_1791267655.pdf',
      '2_bankstatement_pdf_1791278674664.pdf',
      '2_sanction_letter_accepted.pdf',
      '2_signed_loan_agreement.pdf',
      '2_video_kyc_webm_1791279619278.webm'
    ];

    // 1. Delete fake files
    const [delFake] = await pool.query(
      'DELETE FROM customer_documents WHERE user_id = 2 AND file_name IN (?)',
      [fakeFileNames]
    );
    console.log('1. Deleted fake/dummy rows:', delFake.affectedRows);

    // 2. Deduplicate remaining rows
    const [delDups] = await pool.query(`
      DELETE d1 FROM customer_documents d1
      INNER JOIN customer_documents d2 
      WHERE d1.user_id = 2 
        AND d2.user_id = 2 
        AND d1.file_name = d2.file_name 
        AND d1.id > d2.id
    `);
    console.log('2. Deleted duplicate rows:', delDups.affectedRows);

    // 3. Normalize doc_type names for the remaining genuine files
    await pool.query("UPDATE customer_documents SET doc_type = 'Aadhaar Card' WHERE user_id = 2 AND file_name LIKE '%aadhaar_card%'");
    await pool.query("UPDATE customer_documents SET doc_type = 'PAN Card' WHERE user_id = 2 AND file_name LIKE '%pan_card%'");
    await pool.query("UPDATE customer_documents SET doc_type = 'Voter ID' WHERE user_id = 2 AND file_name LIKE '%voter_id%'");
    await pool.query("UPDATE customer_documents SET doc_type = 'Driving License' WHERE user_id = 2 AND file_name LIKE '%driving_license%'");
    await pool.query("UPDATE customer_documents SET doc_type = 'Passport' WHERE user_id = 2 AND file_name LIKE '%passport%'");
    await pool.query("UPDATE customer_documents SET doc_type = 'Selfie' WHERE user_id = 2 AND file_name LIKE '%selfie%' AND file_name NOT LIKE '%reloan%'");
    await pool.query("UPDATE customer_documents SET doc_type = 'Reloan Live Selfie' WHERE user_id = 2 AND file_name LIKE '%reloan_selfie%'");
    await pool.query("UPDATE customer_documents SET doc_type = 'UIDAI Aadhaar Photo' WHERE user_id = 2 AND file_name LIKE '%aadhaar_photo%'");
    await pool.query("UPDATE customer_documents SET doc_type = 'CIBIL Credit Report' WHERE user_id = 2 AND file_name LIKE '%cibil%' AND file_name NOT LIKE '%reloan%'");
    await pool.query("UPDATE customer_documents SET doc_type = 'Reloan CIBIL Report' WHERE user_id = 2 AND file_name LIKE '%reloan_cibil%'");
    await pool.query("UPDATE customer_documents SET doc_type = 'CRIF Credit Report' WHERE user_id = 2 AND file_name LIKE '%crif%'");
    await pool.query("UPDATE customer_documents SET doc_type = 'Experian Credit Report' WHERE user_id = 2 AND file_name LIKE '%experian%'");

    // 4. Fetch clean final list
    const [finalDocs] = await pool.query(
      'SELECT id, doc_type, file_name, file_password, uploaded_by, created_at FROM customer_documents WHERE user_id = 2 ORDER BY id ASC'
    );
    console.log('=== Final Clean Documents for Piyush (User 2) ===');
    console.log('Total Count:', finalDocs.length);
    console.table(finalDocs);

    // 5. Clean local dummy test files in D:/home/friendlysalary/customer_documents if present
    const localDummyDir = 'D:/home/friendlysalary/customer_documents';
    if (fs.existsSync(localDummyDir)) {
      const files = fs.readdirSync(localDummyDir);
      for (const f of files) {
        if (f.startsWith('2_') && fakeFileNames.includes(f)) {
          try {
            fs.unlinkSync(path.join(localDummyDir, f));
            console.log('Removed local test file:', f);
          } catch {}
        }
      }
    }

  } catch (err) {
    console.error('Cleanup Error:', err);
  } finally {
    process.exit(0);
  }
}

cleanup();
