const db = require('../dist/config/db').default;
const { BureauDataExtractor } = require('../dist/services/bureauDataExtractor');

async function migrateBureauContacts() {
  console.log('================================================================');
  console.log('🚀 STARTING HISTORICAL BUREAU CONTACT & ADDRESS EXTRACTION');
  console.log('================================================================');

  let totalReportsProcessed = 0;
  let totalLogsProcessed = 0;
  let totalContactsCreated = 0;
  let totalContactsUpdated = 0;
  let totalAddressesCreated = 0;
  let totalAddressesUpdated = 0;

  try {
    // -------------------------------------------------------------
    // PHASE 1: Migrate from credit_report_details
    // -------------------------------------------------------------
    console.log('\n[Phase 1] Scanning credit_report_details table...');
    const [crdRows] = await db.query(`
      SELECT id, user_id, lead_id, bureau, report_data, crif_data, experian_data
      FROM credit_report_details
      WHERE (report_data IS NOT NULL AND report_data != '')
         OR (crif_data IS NOT NULL AND crif_data != '')
         OR (experian_data IS NOT NULL AND experian_data != '')
      ORDER BY id ASC
    `);

    console.log(`Found ${crdRows.length} credit_report_details rows with raw report payloads.`);

    for (const row of crdRows) {
      const uId = row.user_id;
      const lId = row.lead_id;

      // 1. CIBIL Report Data
      if (row.report_data) {
        try {
          const parsed = typeof row.report_data === 'string' ? JSON.parse(row.report_data) : row.report_data;
          const res = await BureauDataExtractor.extractAndStore({
            userId: uId,
            leadId: lId,
            bureau: 'CIBIL',
            rawData: parsed,
            sourceStage: 'HISTORICAL_MIGRATION_CRD_CIBIL'
          });
          totalContactsCreated += res.contactsStored;
          totalContactsUpdated += res.contactsUpdated;
          totalAddressesCreated += res.addressesStored;
          totalAddressesUpdated += res.addressesUpdated;
          totalReportsProcessed++;
        } catch (err) {
          console.warn(`[Phase 1] Failed parsing CIBIL data for row #${row.id}:`, err.message);
        }
      }

      // 2. CRIF Data
      if (row.crif_data) {
        try {
          const parsed = typeof row.crif_data === 'string' ? JSON.parse(row.crif_data) : row.crif_data;
          const res = await BureauDataExtractor.extractAndStore({
            userId: uId,
            leadId: lId,
            bureau: 'CRIF',
            rawData: parsed,
            sourceStage: 'HISTORICAL_MIGRATION_CRD_CRIF'
          });
          totalContactsCreated += res.contactsStored;
          totalContactsUpdated += res.contactsUpdated;
          totalAddressesCreated += res.addressesStored;
          totalAddressesUpdated += res.addressesUpdated;
          totalReportsProcessed++;
        } catch (err) {
          console.warn(`[Phase 1] Failed parsing CRIF data for row #${row.id}:`, err.message);
        }
      }

      // 3. Experian Data
      if (row.experian_data) {
        try {
          const parsed = typeof row.experian_data === 'string' ? JSON.parse(row.experian_data) : row.experian_data;
          const res = await BureauDataExtractor.extractAndStore({
            userId: uId,
            leadId: lId,
            bureau: 'EXPERIAN',
            rawData: parsed,
            sourceStage: 'HISTORICAL_MIGRATION_CRD_EXPERIAN'
          });
          totalContactsCreated += res.contactsStored;
          totalContactsUpdated += res.contactsUpdated;
          totalAddressesCreated += res.addressesStored;
          totalAddressesUpdated += res.addressesUpdated;
          totalReportsProcessed++;
        } catch (err) {
          console.warn(`[Phase 1] Failed parsing Experian data for row #${row.id}:`, err.message);
        }
      }
    }

    // -------------------------------------------------------------
    // PHASE 2: Migrate from api_logs bureau calls
    // -------------------------------------------------------------
    console.log('\n[Phase 2] Scanning api_logs table for raw bureau gateway responses...');
    const [apiLogRows] = await db.query(`
      SELECT id, user_id, lead_id, api_name, response_payload, created_at
      FROM api_logs
      WHERE (api_category = 'BUREAU_PULL'
         OR api_name LIKE '%cibil%'
         OR api_name LIKE '%crif%'
         OR api_name LIKE '%experian%')
        AND response_payload IS NOT NULL
        AND response_payload != ''
      ORDER BY id ASC
    `);

    console.log(`Found ${apiLogRows.length} api_logs bureau records to evaluate.`);

    for (const log of apiLogRows) {
      try {
        let payload = typeof log.response_payload === 'string' ? JSON.parse(log.response_payload) : log.response_payload;
        if (!payload) continue;

        let detectedBureau = 'CIBIL';
        const nameUpper = String(log.api_name || '').toUpperCase();
        if (nameUpper.includes('CRIF')) detectedBureau = 'CRIF';
        else if (nameUpper.includes('EXPERIAN')) detectedBureau = 'EXPERIAN';
        else detectedBureau = 'CIBIL';

        const cleanUserId = log.user_id ? parseInt(String(log.user_id).replace(/\D/g, ''), 10) : null;
        const cleanLeadId = log.lead_id ? parseInt(String(log.lead_id).replace(/\D/g, ''), 10) : null;

        const res = await BureauDataExtractor.extractAndStore({
          userId: cleanUserId,
          leadId: cleanLeadId,
          bureau: detectedBureau,
          rawData: payload,
          sourceStage: 'HISTORICAL_MIGRATION_API_LOGS'
        });

        totalContactsCreated += res.contactsStored;
        totalContactsUpdated += res.contactsUpdated;
        totalAddressesCreated += res.addressesStored;
        totalAddressesUpdated += res.addressesUpdated;
        totalLogsProcessed++;
      } catch (logErr) {
        console.warn(`[Phase 2] Notice on api_logs #${log.id}:`, logErr.message);
      }
    }

    // -------------------------------------------------------------
    // FINAL VERIFICATION & REPORT
    // -------------------------------------------------------------
    const [contactCount] = await db.query('SELECT COUNT(*) as c FROM bureau_contacts');
    const [addressCount] = await db.query('SELECT COUNT(*) as c FROM bureau_addresses');

    const [contactsSample] = await db.query(`
      SELECT id, user_id, lead_id, bureau, phone_number, phone_type, source_institution, reported_date
      FROM bureau_contacts
      ORDER BY id DESC
      LIMIT 10
    `);

    const [addressesSample] = await db.query(`
      SELECT id, user_id, lead_id, bureau, address_line, category, city, state, pincode, source_institution, reported_date
      FROM bureau_addresses
      ORDER BY id DESC
      LIMIT 10
    `);

    console.log('\n================================================================');
    console.log('📊 BUREAU MIGRATION COMPLETED SUCCESSFULLY');
    console.log('================================================================');
    console.log(`Credit Report Rows Processed:   ${totalReportsProcessed}`);
    console.log(`API Logs Evaluated:             ${totalLogsProcessed}`);
    console.log(`New Bureau Contacts Stored:     ${totalContactsCreated}`);
    console.log(`Bureau Contacts Deduplicated:   ${totalContactsUpdated}`);
    console.log(`New Bureau Addresses Stored:    ${totalAddressesCreated}`);
    console.log(`Bureau Addresses Deduplicated:  ${totalAddressesUpdated}`);
    console.log(`----------------------------------------------------------------`);
    console.log(`Total Stored in bureau_contacts:  ${contactCount[0].c}`);
    console.log(`Total Stored in bureau_addresses: ${addressCount[0].c}`);
    console.log('================================================================');

    console.log('\nSample Bureau Contacts Stored:');
    console.table(contactsSample);

    console.log('\nSample Bureau Addresses Stored:');
    console.table(addressesSample);

  } catch (err) {
    console.error('❌ Migration failed:', err);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

migrateBureauContacts();
