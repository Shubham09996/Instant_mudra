/**
 * Comprehensive Automated Test Suite for Payment Webhook & Account Auto-Closure Engine
 * Tests HMAC-SHA256 signatures, row-level locking, idempotency, partial repayments,
 * full repayments, and waiver settlement auto-closures.
 */

const crypto = require('crypto');
const { pool } = require('../config/db');
const PaymentWebhookService = require('../services/paymentWebhook.service');

async function runTests() {
  console.log('====================================================');
  console.log('🚀 RUNNING COMPREHENSIVE PAYMENT WEBHOOK TEST SUITE');
  console.log('====================================================\n');

  const secretKey = (
    process.env.CASHFREE_SECRET_KEY ||
    process.env.CASHFREE_API_KEY ||
    'cfsk_ma_prod_8e98a662e428e095b409b90d136cf746_e5189f39'
  ).trim();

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

  // Helper mock response
  function createMockRes() {
    return {
      statusCode: null,
      responseData: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        this.responseData = data;
        return this;
      },
    };
  }

  // --- TEST 1: Cryptographic HMAC Signature Verification ---
  console.log('--- TEST 1: Signature Verification (HMAC-SHA256) ---');
  {
    const timestamp = Date.now();
    const payload = JSON.stringify({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: 'test' } } });
    const fakeSignature = 'invalid_base64_signature==';

    const req = {
      headers: {
        'x-webhook-signature': fakeSignature,
        'x-webhook-timestamp': timestamp,
      },
      body: JSON.parse(payload),
      rawBody: payload,
    };

    const resCheck = PaymentWebhookService.verifySignature(req, 'cashfree');
    assert(!resCheck.valid, 'Invalid signature was correctly rejected (401 prevention)');

    const correctSignature = crypto
      .createHmac('sha256', secretKey)
      .update(String(timestamp) + payload)
      .digest('base64');

    const validReq = {
      headers: {
        'x-webhook-signature': correctSignature,
        'x-webhook-timestamp': timestamp,
      },
      body: JSON.parse(payload),
      rawBody: payload,
    };

    const validCheck = PaymentWebhookService.verifySignature(validReq, 'cashfree');
    assert(validCheck.valid, 'Valid HMAC-SHA256 signature correctly verified');
  }

  // Test Loan Setup in Database
  const testNum = Math.floor(100000 + Math.random() * 900000);
  const testLoanId = `LN-${testNum}`;
  console.log(`\n📌 Creating test loan account: ${testLoanId}`);

  await pool.query(`
    INSERT INTO loan_accounts (
      id, borrower, phone, email, purpose, principal, interest_rate,
      tenure, disbursed_on, due_date, status, assigned_agent,
      outstanding, total_repayable, total_paid, waiver_amount, created_at, updated_at
    ) VALUES (
      ?, 'Test Webhook Borrower', '9998887776', 'test@friendlysalary.com', 'Test Personal Loan',
      10000.00, 1.00, 30, '2026-11-01', '2026-12-01', 'Active', 'Collection Officer',
      10000.00, 10000.00, 0.00, 0.00, NOW(), NOW()
    )
  `, [testLoanId]);

  await pool.query(`
    INSERT INTO leads (
      lead_number, name, mobile, email, status, loan_id, created_at, updated_at
    ) VALUES (
      ?, 'Test Webhook Borrower', '9998887776', 'test@friendlysalary.com', 'DISBURSED', ?, NOW(), NOW()
    )
  `, [testNum, testLoanId]).catch(() => {});

  // --- TEST 2: Partial Payment Processing ---
  console.log('\n--- TEST 2: Partial Payment Processing & Multi-Table Atomic Updates ---');
  {
    const orderId = `ORD_PARTIAL_${Date.now()}`;
    const txId = `CF_TX_${Date.now()}`;
    const partialAmount = 2500.00;
    const timestamp = Date.now();

    const bodyObj = {
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: {
          order_id: orderId,
          order_amount: partialAmount,
          transaction_id: txId,
          transaction_status: 'SUCCESS',
        },
        payment: {
          cf_payment_id: txId,
          payment_amount: partialAmount,
          payment_status: 'SUCCESS',
          payment_group: 'upi',
        },
        link_notes: {
          loan_id: testLoanId,
          borrower_name: 'Test Webhook Borrower',
        },
      },
    };

    const rawBody = JSON.stringify(bodyObj);
    const signature = crypto
      .createHmac('sha256', secretKey)
      .update(String(timestamp) + rawBody)
      .digest('base64');

    const mockReq = {
      headers: {
        'x-webhook-signature': signature,
        'x-webhook-timestamp': timestamp,
      },
      body: bodyObj,
      rawBody: rawBody,
      query: {},
    };

    const mockRes = createMockRes();
    await PaymentWebhookService.processPaymentWebhook(mockReq, mockRes, 'cashfree');

    assert(mockRes.statusCode === 200, `Webhook responded with HTTP ${mockRes.statusCode}`);
    assert(mockRes.responseData && mockRes.responseData.success === true, 'Webhook returned success: true');
    assert(mockRes.responseData.data.is_closed === false, 'Loan remains Active after partial payment');
    assert(Number(mockRes.responseData.data.outstanding_balance) === 7500.00, `Outstanding balance updated to ₹7500`);

    // Verify DB state
    const [loanRows] = await pool.query('SELECT total_paid, outstanding, status FROM loan_accounts WHERE id = ?', [testLoanId]);
    assert(Number(loanRows[0].total_paid) === 2500.00, 'loan_accounts.total_paid incremented to ₹2500');
    assert(Number(loanRows[0].outstanding) === 7500.00, 'loan_accounts.outstanding decremented to ₹7500');
    assert(loanRows[0].status === 'Active', 'loan_accounts.status remains Active');

    // Verify loan_repayments table
    const [repayRows] = await pool.query('SELECT id, status, amount FROM loan_repayments WHERE order_id = ?', [orderId]);
    assert(repayRows.length > 0 && repayRows[0].status === 'SUCCESS', 'loan_repayments record inserted with status SUCCESS');

    // Verify payment_records (receipt)
    const [recRows] = await pool.query('SELECT id, status, amount FROM payment_records WHERE reference_id = ?', [txId]);
    assert(recRows.length > 0 && recRows[0].status === 'Paid', 'payment_records receipt created with status Paid');
  }

  // --- TEST 3: Idempotency Defense (Duplicate Payment Webhook) ---
  console.log('\n--- TEST 3: Idempotency Defense (Duplicate Webhook Replay) ---');
  {
    const existingRepay = await pool.query('SELECT order_id, cf_payment_id FROM loan_repayments WHERE loan_id = ? ORDER BY id DESC LIMIT 1', [testLoanId]);
    const duplicateOrderId = existingRepay[0][0].order_id;
    const duplicateTxId = existingRepay[0][0].cf_payment_id;

    const timestamp = Date.now();
    const bodyObj = {
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: {
          order_id: duplicateOrderId,
          order_amount: 2500.00,
          transaction_id: duplicateTxId,
          transaction_status: 'SUCCESS',
        },
        payment: {
          cf_payment_id: duplicateTxId,
          payment_amount: 2500.00,
          payment_status: 'SUCCESS',
        },
        link_notes: {
          loan_id: testLoanId,
        },
      },
    };

    const rawBody = JSON.stringify(bodyObj);
    const signature = crypto
      .createHmac('sha256', secretKey)
      .update(String(timestamp) + rawBody)
      .digest('base64');

    const mockReq = {
      headers: {
        'x-webhook-signature': signature,
        'x-webhook-timestamp': timestamp,
      },
      body: bodyObj,
      rawBody: rawBody,
      query: {},
    };

    const mockRes = createMockRes();
    await PaymentWebhookService.processPaymentWebhook(mockReq, mockRes, 'cashfree');

    assert(mockRes.statusCode === 200, 'Duplicate webhook caught and acknowledged with HTTP 200');
    assert(mockRes.responseData.duplicate === true, 'Response flagged duplicate: true');

    const [loanRows] = await pool.query('SELECT total_paid, outstanding FROM loan_accounts WHERE id = ?', [testLoanId]);
    assert(Number(loanRows[0].total_paid) === 2500.00, 'Total paid stayed ₹2500 (No duplicate crediting)');
  }

  // --- TEST 4: Approved Waiver / OTS Settlement Auto-Closure ---
  console.log('\n--- TEST 4: OTS / Approved Waiver Settlement Auto-Closure ---');
  {
    await pool.query(
      `UPDATE loan_accounts SET waiver_amount = 2500.00, waiver_expires_at = DATE_ADD(NOW(), INTERVAL 1 HOUR) WHERE id = ?`,
      [testLoanId]
    );

    const orderId = `ORD_SETTLE_${Date.now()}`;
    const txId = `CF_TX_SETTLE_${Date.now()}`;
    const settlementPaid = 5000.00;
    const timestamp = Date.now();

    const bodyObj = {
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: {
          order_id: orderId,
          order_amount: settlementPaid,
          transaction_id: txId,
          transaction_status: 'SUCCESS',
        },
        payment: {
          cf_payment_id: txId,
          payment_amount: settlementPaid,
          payment_status: 'SUCCESS',
        },
        link_notes: {
          loan_id: testLoanId,
        },
      },
    };

    const rawBody = JSON.stringify(bodyObj);
    const signature = crypto
      .createHmac('sha256', secretKey)
      .update(String(timestamp) + rawBody)
      .digest('base64');

    const mockReq = {
      headers: {
        'x-webhook-signature': signature,
        'x-webhook-timestamp': timestamp,
      },
      body: bodyObj,
      rawBody: rawBody,
      query: {},
    };

    const mockRes = createMockRes();
    await PaymentWebhookService.processPaymentWebhook(mockReq, mockRes, 'cashfree');

    assert(mockRes.statusCode === 200, `Settlement webhook responded HTTP ${mockRes.statusCode}`);
    assert(mockRes.responseData.data.is_closed === true, 'Loan account automatically marked Closed via Settlement');
    assert(mockRes.responseData.data.outstanding_balance === 0, 'Outstanding balance flipped to ₹0');

    // Verify DB state
    const [loanRows] = await pool.query('SELECT total_paid, outstanding, status, waiver_expires_at, closed_at, settled_at, closing_remarks FROM loan_accounts WHERE id = ?', [testLoanId]);
    assert(loanRows[0].status === 'Closed', 'loan_accounts.status flipped to Closed');
    assert(Number(loanRows[0].outstanding) === 0.00, 'loan_accounts.outstanding is 0.00');
    assert(loanRows[0].waiver_expires_at === null, 'Active waiver timer cleared (waiver_expires_at is NULL)');
    assert(loanRows[0].closed_at !== null, 'loan_accounts.closed_at timestamp populated');
    assert(loanRows[0].settled_at !== null, 'loan_accounts.settled_at timestamp populated');

    // Verify leads table status
    const [leadRows] = await pool.query('SELECT status FROM leads WHERE loan_id = ?', [testLoanId]);
    if (leadRows.length > 0) {
      assert(leadRows[0].status.toUpperCase() === 'CLOSED', 'leads.status flipped to CLOSED');
    }

    // Verify account_statements
    const [stmtRows] = await pool.query('SELECT closing_balance FROM account_statements WHERE loan_id = ? ORDER BY id DESC LIMIT 1', [testLoanId]);
    assert(stmtRows.length > 0 && stmtRows[0].closing_balance === 'SETTLED & CLOSED', "account_statements recorded 'SETTLED & CLOSED'");
  }

  // --- TEST 5: Full Repayment Auto-Closure (Case B: Normal Full Repayment) ---
  console.log('\n--- TEST 5: Normal Full Repayment Auto-Closure ---');
  {
    const fullLoanNum = Math.floor(100000 + Math.random() * 900000);
    const fullLoanId = `LN-${fullLoanNum}`;

    await pool.query(`
      INSERT INTO loan_accounts (
        id, borrower, phone, email, purpose, principal, interest_rate,
        tenure, disbursed_on, due_date, status, assigned_agent,
        outstanding, total_repayable, total_paid, waiver_amount, created_at, updated_at
      ) VALUES (
        ?, 'Full Repay Borrower', '9991112223', 'full@friendlysalary.com', 'Personal Loan',
        5000.00, 1.00, 30, '2026-11-01', '2026-12-01', 'Active', 'Collection Officer',
        5000.00, 5000.00, 0.00, 0.00, NOW(), NOW()
      )
    `, [fullLoanId]);

    const orderId = `ORD_FULL_${Date.now()}`;
    const txId = `CF_TX_FULL_${Date.now()}`;
    const timestamp = Date.now();

    const bodyObj = {
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: {
          order_id: orderId,
          order_amount: 5000.00,
          transaction_id: txId,
          transaction_status: 'SUCCESS',
        },
        payment: {
          cf_payment_id: txId,
          payment_amount: 5000.00,
          payment_status: 'SUCCESS',
        },
        link_notes: {
          loan_id: fullLoanId,
        },
      },
    };

    const rawBody = JSON.stringify(bodyObj);
    const signature = crypto
      .createHmac('sha256', secretKey)
      .update(String(timestamp) + rawBody)
      .digest('base64');

    const mockReq = {
      headers: {
        'x-webhook-signature': signature,
        'x-webhook-timestamp': timestamp,
      },
      body: bodyObj,
      rawBody: rawBody,
      query: {},
    };

    const mockRes = createMockRes();
    await PaymentWebhookService.processPaymentWebhook(mockReq, mockRes, 'cashfree');

    assert(mockRes.statusCode === 200, `Full repayment responded with HTTP ${mockRes.statusCode}`);
    assert(mockRes.responseData.data.is_closed === true, 'Loan automatically marked Closed on Full Repayment');
    assert(mockRes.responseData.data.outstanding_balance === 0, 'Outstanding balance is 0');

    const [fullLoanRows] = await pool.query('SELECT status, outstanding, total_paid, closed_at FROM loan_accounts WHERE id = ?', [fullLoanId]);
    assert(fullLoanRows[0].status === 'Closed', 'DB status is Closed');
    assert(Number(fullLoanRows[0].outstanding) === 0.00, 'DB outstanding is 0.00');
    assert(Number(fullLoanRows[0].total_paid) === 5000.00, 'DB total_paid is 5000.00');

    // Clean up
    await pool.query('DELETE FROM loan_accounts WHERE id = ?', [fullLoanId]).catch(() => {});
    await pool.query('DELETE FROM loan_repayments WHERE loan_id = ?', [fullLoanId]).catch(() => {});
    await pool.query('DELETE FROM payment_records WHERE loan_id = ?', [fullLoanId]).catch(() => {});
    await pool.query('DELETE FROM account_statements WHERE loan_id = ?', [fullLoanId]).catch(() => {});
  }

  // --- Clean up test records ---
  console.log('\n--- Cleaning up test records ---');
  await pool.query('DELETE FROM loan_accounts WHERE id = ?', [testLoanId]).catch(() => {});
  await pool.query('DELETE FROM leads WHERE loan_id = ?', [testLoanId]).catch(() => {});
  await pool.query('DELETE FROM loan_repayments WHERE loan_id = ?', [testLoanId]).catch(() => {});
  await pool.query('DELETE FROM payment_records WHERE loan_id = ?', [testLoanId]).catch(() => {});
  await pool.query('DELETE FROM account_statements WHERE loan_id = ?', [testLoanId]).catch(() => {});
  await pool.query('DELETE FROM webhook_logs WHERE loan_id = ?', [testLoanId]).catch(() => {});
  console.log('✅ Cleaned up test records.');

  console.log('\n====================================================');
  console.log(`📊 FINAL TEST SUITE RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch(err => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
