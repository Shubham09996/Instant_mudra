const { pool } = require('../config/db');
const WaiverService = require('../services/waiver.service');
const PaymentWebhookService = require('../services/paymentWebhook.service');
const PaymentController = require('../controllers/payment.controller');

async function runWaiverTests() {
  console.log('====================================================');
  console.log('🚀 RUNNING TIME-LIMITED WAIVER & OTS MODULE TESTS');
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

  const testLoanId = `LN-WAIVER-TEST-${Math.floor(100000 + Math.random() * 900000)}`;
  const cleanId = testLoanId.replace('LN-', '');

  try {
    // SETUP: Create a test loan with 10,000 principal, 5,000 total repayable
    await pool.query(`
      INSERT INTO loan_accounts 
        (id, borrower, phone, email, purpose, principal, interest_rate, tenure, tenure_unit, disbursed_on, due_date, status, assigned_agent, outstanding, total_repayable, total_paid, created_at, updated_at)
      VALUES (?, 'Waiver Test Borrower', '9988776655', 'waiver.test@friendlysalary.com', 'OTS Test', 10000, 1.0, 10, 'days', '2026-11-01', '2026-11-10', 'Active', 'Supervisor Agent', 12000, 12000, 0, NOW(), NOW())
    `, [testLoanId]);

    console.log(`📌 Created test loan: ${testLoanId}`);

    // --- TEST 1: Financial Calculation Engine & Presets ---
    console.log('\n--- TEST 1: Financial Calculation Engine & Presets ---');
    const [loanRows] = await pool.query('SELECT * FROM loan_accounts WHERE id = ?', [testLoanId]);
    const loan = loanRows[0];

    // Presets
    const fin20 = WaiverService.calculateFinancials(loan, { preset: '20' });
    assert(fin20.waiverDiscount > 0, `20% preset generated discount (₹${fin20.waiverDiscount})`);
    assert(fin20.finalPayable === fin20.currentOutstanding - fin20.waiverDiscount, 'Payable matches outstanding minus discount');

    const fin35 = WaiverService.calculateFinancials(loan, { preset: '35' });
    assert(fin35.waiverDiscount > fin20.waiverDiscount, `35% discount (₹${fin35.waiverDiscount}) > 20% discount`);

    const fin50 = WaiverService.calculateFinancials(loan, { preset: '50' });
    assert(fin50.waiverDiscount > fin35.waiverDiscount, `50% discount (₹${fin50.waiverDiscount}) > 35% discount`);

    const finPrincipalOnly = WaiverService.calculateFinancials(loan, { preset: 'principal_only' });
    assert(finPrincipalOnly.waiverDiscount === finPrincipalOnly.totalAccruedInterest, 'Principal Only waives 100% of accrued interest & penal fees');
    assert(finPrincipalOnly.finalPayable >= finPrincipalOnly.principal, 'Final payable covers at least principal amount');

    // Custom waiver modes
    const finCustomPct = WaiverService.calculateFinancials(loan, { customPercent: 40 });
    assert(finCustomPct.waiverDiscount === Math.round(finCustomPct.currentOutstanding * 0.40), 'Custom 40% discount correctly calculated');

    const finCustomAmt = WaiverService.calculateFinancials(loan, { customAmount: 3000 });
    assert(finCustomAmt.waiverDiscount === 3000, 'Custom ₹3000 discount applied');
    assert(finCustomAmt.finalPayable === finCustomAmt.currentOutstanding - 3000, 'Custom payable matches');

    const finTargetPayable = WaiverService.calculateFinancials(loan, { targetPayable: 8000 });
    assert(finTargetPayable.finalPayable === 8000, 'Target payable ₹8000 honored');

    // Minimum Payable Rule: finalPayable = Math.max(1, currentOutstanding - waiverDiscount)
    const finZeroPayable = WaiverService.calculateFinancials(loan, { customAmount: 99999999 });
    assert(finZeroPayable.finalPayable >= 1, 'Minimum Payable rule prevents ₹0 (Math.max(1, ...))');
    assert(finZeroPayable.waiverDiscount <= finZeroPayable.currentOutstanding, 'Discount bounded by outstanding');

    // --- TEST 2: Supervisor Authorization & Input Validations ---
    console.log('\n--- TEST 2: Supervisor Authorization & Input Validations ---');
    try {
      await WaiverService.applyWaiverAndCreateLink({
        loan_id: testLoanId,
        payable_amount: 8000,
        waiver_amount: 4000,
        reason: 'Hardship',
        supervisor_code: '', // Missing supervisor code
      });
      assert(false, 'Should reject empty supervisor code');
    } catch (e) {
      assert(e.message.includes('Supervisor'), 'Correctly requires supervisor authorization code');
    }

    try {
      await WaiverService.applyWaiverAndCreateLink({
        loan_id: testLoanId,
        payable_amount: 8000,
        waiver_amount: 4000,
        reason: '', // Missing reason
        supervisor_code: 'SUP-CREDIT-9901',
      });
      assert(false, 'Should reject empty reason');
    } catch (e) {
      assert(e.message.includes('reason'), 'Correctly requires mandatory concession reason');
    }

    // --- TEST 3: Endpoint 1: Apply Waiver & Generate Payment Link ---
    console.log('\n--- TEST 3: Apply Waiver & Generate Payment Link ---');
    const applyRes = await WaiverService.applyWaiverAndCreateLink({
      loan_id: testLoanId,
      payable_amount: 8000,
      waiver_amount: 4000,
      reason: 'Financial Hardship / One-Time Settlement Concession',
      supervisor_code: 'SUP-CREDIT-9901',
    });

    assert(applyRes.success === true, 'API returned success: true');
    assert(applyRes.data.payableAmount === 8000, 'Payable amount is ₹8000');
    assert(applyRes.data.waiverAmount === 4000, 'Waiver amount is ₹4000');
    assert(applyRes.data.validityMinutes === 60, 'Validity is strictly 60 minutes');
    assert(typeof applyRes.data.linkUrl === 'string' && applyRes.data.linkUrl.length > 0, 'Generated valid payment link URL');
    assert(typeof applyRes.data.expiresAt === 'string', 'Returned ISO expiration timestamp');

    // Verify DB loan_accounts state
    const [updatedLoans] = await pool.query('SELECT * FROM loan_accounts WHERE id = ?', [testLoanId]);
    const updatedLoan = updatedLoans[0];
    assert(Number(updatedLoan.waiver_amount) === 4000, 'DB loan_accounts.waiver_amount set to ₹4000.00');
    assert(updatedLoan.waiver_expires_at !== null, 'DB loan_accounts.waiver_expires_at populated');

    // Verify cashfree_payment_links audit record
    const [cplRows] = await pool.query('SELECT * FROM cashfree_payment_links WHERE loan_id = ? ORDER BY created_at DESC LIMIT 1', [testLoanId]);
    assert(cplRows.length > 0, 'cashfree_payment_links table audit record inserted');
    assert(Number(cplRows[0].amount) === 8000, 'cashfree_payment_links amount is ₹8000');
    assert(cplRows[0].link_currency === 'INR', 'cashfree_payment_links currency is INR');
    assert(cplRows[0].link_purpose.includes('One-Time Settlement'), 'cashfree_payment_links link_purpose logged');

    // Verify webhook_logs audit trail
    const [wlRows] = await pool.query("SELECT * FROM webhook_logs WHERE event_type = 'WAIVER_PAYMENT_LINK_CREATED' AND link_id = ? LIMIT 1", [applyRes.data.linkId]);
    assert(wlRows.length > 0, "webhook_logs audit recorded with event 'WAIVER_PAYMENT_LINK_CREATED'");
    assert(wlRows[0].status === 'GENERATED', 'webhook_logs status is GENERATED');

    // --- TEST 4: Automatic Expiration & Cleanup Helper (cleanupExpiredWaivers) ---
    console.log('\n--- TEST 4: Automatic Expiration & Cleanup Helper ---');
    // Artificially expire the waiver by setting waiver_expires_at into the past (2 hours ago)
    await pool.query(`
      UPDATE loan_accounts 
      SET waiver_expires_at = DATE_SUB(NOW(), INTERVAL 2 HOUR) 
      WHERE id = ?
    `, [testLoanId]);

    const purgedCount = await WaiverService.cleanupExpiredWaivers();
    assert(purgedCount >= 1, `cleanupExpiredWaivers() purged ${purgedCount} expired record(s)`);

    const [purgedLoans] = await pool.query('SELECT waiver_amount, waiver_expires_at FROM loan_accounts WHERE id = ?', [testLoanId]);
    assert(purgedLoans[0].waiver_amount === null, 'waiver_amount reset to NULL');
    assert(purgedLoans[0].waiver_expires_at === null, 'waiver_expires_at reset to NULL');

    // --- TEST 5: Webhook Auto-Closure on Settlement Payment within 1-Hour ---
    console.log('\n--- TEST 5: Webhook Auto-Closure on Settlement Payment within 1-Hour ---');
    // Re-apply valid waiver for 1 hour
    await WaiverService.applyWaiverAndCreateLink({
      loan_id: testLoanId,
      payable_amount: 7500,
      waiver_amount: 4500,
      reason: 'OTS Approved',
      supervisor_code: 'SUP-CREDIT-9901',
    });

    // Mock incoming successful webhook for the discounted settlement amount (₹7500)
    const mockReq = {
      headers: {
        'x-webhook-signature': 'MOCK_SIG',
      },
      rawBody: JSON.stringify({
        data: {
          order: {
            order_id: `ORD_OTS_${Date.now()}`,
            order_amount: 7500,
            order_currency: 'INR',
          },
          payment: {
            cf_payment_id: `CF_OTS_${Date.now()}`,
            payment_status: 'SUCCESS',
            payment_amount: 7500,
            payment_method: 'UPI',
          },
        },
      }),
      body: {
        event_type: 'PAYMENT_SUCCESS_WEBHOOK',
        data: {
          order: {
            order_id: `ORD_OTS_${Date.now()}`,
            order_amount: 7500,
            order_currency: 'INR',
          },
          payment: {
            cf_payment_id: `CF_OTS_${Date.now()}`,
            payment_status: 'SUCCESS',
            payment_amount: 7500,
            payment_method: 'UPI',
          },
          customer_details: {
            customer_name: 'Waiver Test Borrower',
            customer_phone: '9988776655',
          },
        },
      },
      query: { loan_id: testLoanId },
    };

    let statusCode = 0;
    let resData = null;
    const mockRes = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        resData = data;
        return this;
      },
    };

    // Temporarily bypass HMAC for test
    const origVerify = PaymentWebhookService.verifySignature;
    PaymentWebhookService.verifySignature = () => ({ valid: true, gateway: 'cashfree' });

    await PaymentWebhookService.processPaymentWebhook(mockReq, mockRes, 'cashfree');
    PaymentWebhookService.verifySignature = origVerify;

    assert(statusCode === 200, 'Webhook processed with HTTP 200 OK');
    assert(resData && resData.success === true, 'Webhook returned success: true');

    // Check loan status in DB
    const [finalLoans] = await pool.query('SELECT status, outstanding, total_paid, waiver_amount, waiver_expires_at, closed_at FROM loan_accounts WHERE id = ?', [testLoanId]);
    const finalLoan = finalLoans[0];
    assert(finalLoan.status === 'Closed', "Loan automatically marked 'Closed' on OTS settlement");
    assert(Number(finalLoan.outstanding) === 0.00, 'Outstanding balance flipped to ₹0.00');
    assert(Number(finalLoan.total_paid) === 7500.00, 'Total paid accurately updated to ₹7500.00');
    assert(Number(finalLoan.waiver_amount) === 4500.00, 'Retained waiver_amount for accounting audit and P&L waiver-loss reports');
    assert(finalLoan.waiver_expires_at === null, 'waiver_expires_at cleared to NULL to freeze closure');
    assert(finalLoan.closed_at !== null, 'closed_at timestamp populated');

    // --- CLEANUP ---
    await pool.query('DELETE FROM cashfree_payment_links WHERE loan_id = ?', [testLoanId]);
    await pool.query('DELETE FROM loan_repayments WHERE loan_id = ?', [testLoanId]);
    await pool.query('DELETE FROM payment_records WHERE loan_id = ?', [testLoanId]);
    await pool.query('DELETE FROM webhook_logs WHERE raw_payload LIKE ?', [`%${testLoanId}%`]);
    await pool.query('DELETE FROM loan_accounts WHERE id = ?', [testLoanId]);
    console.log('✅ Cleaned up temporary test loan account.');

  } catch (err) {
    console.error('❌ Test encountered unexpected error:', err);
    failed++;
  } finally {
    console.log('\n====================================================');
    console.log(`📊 FINAL TEST SUITE RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('====================================================\n');
    process.exit(failed > 0 ? 1 : 0);
  }
}

runWaiverTests();

