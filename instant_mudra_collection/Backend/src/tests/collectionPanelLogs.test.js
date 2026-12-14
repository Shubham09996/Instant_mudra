/**
 * Automated Test Suite for Collection Panel Logs System
 * Verifies table existence, dual-write consistency, event types,
 * multi-attribute filtering, and statistical aggregations.
 */

const { pool } = require('../config/db');
const CollectionAuditService = require('../services/collectionAudit.service');

async function runCollectionLogsTests() {
  console.log('====================================================');
  console.log('🚀 RUNNING COLLECTION PANEL LOGS ENGINE TEST SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  // --- TEST 1: Schema Verification ---
  console.log('--- TEST 1: Schema Verification for collection_panel_logs ---');
  {
    const [tables] = await pool.query("SHOW TABLES LIKE 'collection_panel_logs'");
    assert(tables && tables.length > 0, "Table 'collection_panel_logs' exists in database");

    const [columns] = await pool.query('DESCRIBE collection_panel_logs');
    const colNames = columns.map(c => c.Field);
    
    assert(colNames.includes('id'), "Column 'id' present");
    assert(colNames.includes('lead_id'), "Column 'lead_id' present");
    assert(colNames.includes('loan_id'), "Column 'loan_id' present");
    assert(colNames.includes('panel_user_id'), "Column 'panel_user_id' present");
    assert(colNames.includes('user_name'), "Column 'user_name' present");
    assert(colNames.includes('panel_role'), "Column 'panel_role' present");
    assert(colNames.includes('action'), "Column 'action' present");
    assert(colNames.includes('channel'), "Column 'channel' present");
    assert(colNames.includes('outcome'), "Column 'outcome' present");
    assert(colNames.includes('ptp_date'), "Column 'ptp_date' present");
    assert(colNames.includes('ptp_amount'), "Column 'ptp_amount' present");
    assert(colNames.includes('waiver_amount'), "Column 'waiver_amount' present");
    assert(colNames.includes('remarks'), "Column 'remarks' present");
    assert(colNames.includes('details'), "Column 'details' present");
    assert(colNames.includes('ip_address'), "Column 'ip_address' present");
    assert(colNames.includes('created_at'), "Column 'created_at' present");
  }

  // Test identifiers
  const testLoanId = `LN-TEST-LOG-${Date.now().toString().slice(-6)}`;
  const testOfficer = 'Test Collection Officer';

  // --- TEST 2: Dual-Write for Call Interaction ---
  console.log('\n--- TEST 2: Recording Call Interaction Log ---');
  {
    await CollectionAuditService.recordLogEntry({
      loanId: testLoanId,
      userName: testOfficer,
      userEmail: 'team@friendlysalary.com',
      panelRole: 'Collection Executive',
      action: 'LOG_CALL',
      borrowerName: 'Test Borrower A',
      channel: 'call',
      outcome: 'reached',
      remarks: 'Customer answered call, discussed repayment terms.',
      details: {
        loanId: testLoanId,
        callDurationSec: 145,
        notes: 'Customer answered call, discussed repayment terms.'
      },
      ip: '103.21.12.88'
    });

    const [cplRows] = await pool.query(
      "SELECT * FROM collection_panel_logs WHERE loan_id = ? AND action = 'LOG_CALL'",
      [testLoanId]
    );
    assert(cplRows.length > 0, 'Log successfully written to collection_panel_logs');
    assert(cplRows[0].channel === 'call', 'Channel correctly stored as call');
    assert(cplRows[0].outcome === 'reached', 'Outcome correctly stored as reached');
    assert(cplRows[0].user_name === testOfficer, 'Officer name matches');

    const [plRows] = await pool.query(
      "SELECT * FROM panel_logs WHERE panel_name = 'COLLECTION' AND user_name = ? AND action = 'LOG_CALL'",
      [testOfficer]
    );
    assert(plRows.length > 0, 'Dual-write successfully updated centralized panel_logs');
  }

  // --- TEST 3: Promise to Pay (PTP) Commitment ---
  console.log('\n--- TEST 3: Recording PTP Commitment Log ---');
  {
    const futureDate = new Date(Date.now() + 3 * 86400000);
    await CollectionAuditService.recordLogEntry({
      loanId: testLoanId,
      userName: testOfficer,
      userEmail: 'team@friendlysalary.com',
      panelRole: 'Collection Executive',
      action: 'LOG_PTP',
      borrowerName: 'Test Borrower A',
      channel: 'call',
      outcome: 'ptp',
      ptpDate: futureDate,
      ptpAmount: 6500.00,
      remarks: 'Customer committed to pay ₹6,500 on scheduled date',
      details: {
        loanId: testLoanId,
        ptpDate: futureDate.toISOString(),
        ptpAmount: 6500.00
      },
      ip: '103.21.12.88'
    });

    const [ptpRows] = await pool.query(
      "SELECT * FROM collection_panel_logs WHERE loan_id = ? AND action = 'LOG_PTP'",
      [testLoanId]
    );
    assert(ptpRows.length > 0, 'PTP log found in collection_panel_logs');
    assert(Number(ptpRows[0].ptp_amount) === 6500.00, 'ptp_amount stored accurately (₹6500)');
    assert(ptpRows[0].ptp_date !== null, 'ptp_date timestamp populated');
  }

  // --- TEST 4: Field Visit Assignment ---
  console.log('\n--- TEST 4: Recording Field Visit Assignment ---');
  {
    await CollectionAuditService.logManagerActivity({
      managerName: 'Collection Manager',
      managerEmail: 'manager@friendlysalary.com',
      actionType: 'ASSIGN_FIELD_VISIT',
      loanId: testLoanId,
      borrowerName: 'Test Borrower A',
      description: 'Assigned field recovery agent Rahul Verma for home visit',
      details: {
        loanId: testLoanId,
        fcAgent: 'Rahul Verma',
        channel: 'field_visit',
        outcome: 'field_assigned'
      }
    });

    const [fvRows] = await pool.query(
      "SELECT * FROM collection_panel_logs WHERE loan_id = ? AND action = 'ASSIGN_FIELD_VISIT'",
      [testLoanId]
    );
    assert(fvRows.length > 0, 'Field visit log found in collection_panel_logs');
    assert(fvRows[0].panel_role === 'Collection Manager', 'Manager role logged');
    assert(fvRows[0].channel === 'field_visit', 'Channel is field_visit');
  }

  // --- TEST 5: Waiver & OTS Offer Logging ---
  console.log('\n--- TEST 5: Recording Waiver & OTS Discount ---');
  {
    await CollectionAuditService.recordLogEntry({
      loanId: testLoanId,
      userName: 'Collection Manager',
      userEmail: 'manager@friendlysalary.com',
      panelRole: 'Collection Manager',
      action: 'APPLY_WAIVER',
      borrowerName: 'Test Borrower A',
      channel: 'portal',
      outcome: 'waiver_granted',
      waiverAmount: 1800.00,
      settlementAmount: 4700.00,
      remarks: 'Applied supervisor approved waiver of ₹1,800. Payable: ₹4,700',
      details: {
        loanId: testLoanId,
        waiverAmount: 1800.00,
        settlementAmount: 4700.00,
        supervisorCode: 'SUP-CREDIT-9901'
      }
    });

    const [wRows] = await pool.query(
      "SELECT * FROM collection_panel_logs WHERE loan_id = ? AND action = 'APPLY_WAIVER'",
      [testLoanId]
    );
    assert(wRows.length > 0, 'Waiver action log stored');
    assert(Number(wRows[0].waiver_amount) === 1800.00, 'Waiver discount recorded (₹1800)');
    assert(Number(wRows[0].settlement_amount) === 4700.00, 'Settlement amount recorded (₹4700)');
  }

  // --- TEST 6: Filtered Retrieval Query (getCollectionPanelLogs) ---
  console.log('\n--- TEST 6: Filtered Retrieval Query (getCollectionPanelLogs) ---');
  {
    // Filter by Loan ID
    const loanFilter = await CollectionAuditService.getCollectionPanelLogs({ loanId: testLoanId });
    assert(loanFilter.total >= 4, `Filtered by loanId returned ${loanFilter.total} logs`);

    // Filter by Action
    const actionFilter = await CollectionAuditService.getCollectionPanelLogs({
      loanId: testLoanId,
      action: 'LOG_PTP'
    });
    assert(actionFilter.logs.length === 1, 'Filtered by action LOG_PTP returned exact 1 record');

    // Filter by Officer
    const officerFilter = await CollectionAuditService.getCollectionPanelLogs({
      loanId: testLoanId,
      officerName: testOfficer
    });
    assert(officerFilter.logs.length >= 2, `Filtered by officerName returned ${officerFilter.logs.length} records`);
  }

  // --- TEST 7: Aggregated Stats Calculation (getCollectionLogStats) ---
  console.log('\n--- TEST 7: Aggregated Statistics Calculation ---');
  {
    const stats = await CollectionAuditService.getCollectionLogStats({
      officerName: testOfficer
    });
    assert(Number(stats.calls_count) >= 1, `Calls count aggregated (${stats.calls_count})`);
    assert(Number(stats.ptp_count) >= 1, `PTP count aggregated (${stats.ptp_count})`);
    assert(Number(stats.total_ptp_amount) >= 6500.00, `Total PTP amount aggregated (₹${stats.total_ptp_amount})`);
  }

  // --- Clean up test logs ---
  console.log('\n--- Cleaning up test records ---');
  await pool.query("DELETE FROM collection_panel_logs WHERE loan_id = ?", [testLoanId]);
  await pool.query("DELETE FROM panel_logs WHERE user_name = ? AND action IN ('LOG_CALL', 'LOG_PTP')", [testOfficer]);
  console.log('✅ Cleaned up temporary test logs.');

  console.log('\n====================================================');
  console.log(`📊 FINAL TEST SUITE RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runCollectionLogsTests().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});

