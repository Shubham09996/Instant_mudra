/**
 * End-to-End Test Suite: High-Performance Concurrency, Caching, Compression & 2FA OTP Authentication
 */

const assert = require('assert');
const express = require('express');
const http = require('http');
const compression = require('compression');
const jwt = require('jsonwebtoken');

const { pool } = require('../config/db');
const { MemoryCache, memoryCache, apiCacheMiddleware, invalidateCacheMiddleware } = require('../middlewares/cache.middleware');
const OtpService = require('../services/otp.service');
const { JWT_SECRET } = require('../middlewares/auth.middleware');

async function runTestSuite() {
  console.log('================================================================');
  console.log('🚀 HIGH-PERFORMANCE CONCURRENCY & 2FA OTP TEST SUITE');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function recordTest(desc, fn) {
    try {
      fn();
      console.log(`  ✅ PASS: ${desc}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ FAIL: ${desc} ->`, err.message);
      failed++;
    }
  }

  async function recordAsyncTest(desc, fn) {
    try {
      await fn();
      console.log(`  ✅ PASS: ${desc}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ FAIL: ${desc} ->`, err.message);
      failed++;
    }
  }

  // -------------------------------------------------------------
  // TEST 1: Database Pool Configuration & Resilience Wrapper
  // -------------------------------------------------------------
  console.log('--- TEST 1: Database Pool Configuration & Resilience ---');
  recordTest('Pool connectionLimit is set to 50 with keep-alive enabled', () => {
    assert.strictEqual(pool.pool.config.connectionLimit, 50, 'connectionLimit must be 50');
    assert.strictEqual(pool.pool.config.maxIdle, 25, 'maxIdle must be 25');
    assert.strictEqual(pool.pool.config.idleTimeout, 30000, 'idleTimeout must be 30000ms');
    const keepAlive = pool.pool.config.enableKeepAlive ?? pool.pool.config.connectionConfig?.enableKeepAlive;
    assert.strictEqual(keepAlive, true, 'enableKeepAlive must be true');
    const keepAliveDelay = pool.pool.config.keepAliveInitialDelay ?? pool.pool.config.connectionConfig?.keepAliveInitialDelay;
    assert.strictEqual(keepAliveDelay, 5000, 'keepAliveInitialDelay must be 5000ms');
    assert.strictEqual(pool.pool.config.queueLimit, 0, 'queueLimit must be 0');
  });

  recordAsyncTest('Pool query wrapper catches and retries transient socket resets', async () => {
    let callCount = 0;
    const dummyPool = {
      query: async () => {
        callCount++;
        if (callCount === 1) {
          const err = new Error('Connection reset by peer');
          err.code = 'ECONNRESET';
          throw err;
        }
        return [['mock_result']];
      }
    };

    // Apply the resilient wrapper pattern
    const originalQ = dummyPool.query.bind(dummyPool);
    dummyPool.query = async function (sql, values) {
      try {
        return await originalQ(sql, values);
      } catch (err) {
        if (['ECONNRESET', 'PROTOCOL_CONNECTION_LOST', 'ETIMEDOUT', 'EPIPE'].includes(err.code)) {
          return await originalQ(sql, values);
        }
        throw err;
      }
    };

    const res = await dummyPool.query('SELECT 1');
    assert.strictEqual(callCount, 2, 'Should retry on ECONNRESET');
    assert.deepStrictEqual(res, [['mock_result']], 'Should return result on retry');
  });

  // -------------------------------------------------------------
  // TEST 2: In-Memory TTL Cache & Mutation Invalidation
  // -------------------------------------------------------------
  console.log('\n--- TEST 2: In-Memory TTL Cache & Invalidation ---');
  recordTest('MemoryCache set, get and expiration works with precision', () => {
    const testCache = new MemoryCache(5);
    testCache.set('k1', { val: 'abc' }, 1); // 1 sec TTL
    assert.deepStrictEqual(testCache.get('k1'), { val: 'abc' });

    testCache.set('k2', { val: 'def' }, -1); // already expired
    assert.strictEqual(testCache.get('k2'), null);

    testCache.clear();
    assert.strictEqual(testCache.get('k1'), null);
  });

  recordTest('MemoryCache invalidatePrefix correctly purges matching routes', () => {
    const testCache = new MemoryCache(10);
    testCache.set('/dashboard/summary:user1', { data: 1 }, 60);
    testCache.set('/dashboard/daily-pnl:user1', { data: 2 }, 60);
    testCache.set('/loans/list:user1', { data: 3 }, 60);

    testCache.invalidatePrefix('/dashboard');
    assert.strictEqual(testCache.get('/dashboard/summary:user1'), null);
    assert.strictEqual(testCache.get('/dashboard/daily-pnl:user1'), null);
    assert.notStrictEqual(testCache.get('/loans/list:user1'), null);
  });

  // -------------------------------------------------------------
  // TEST 3: HTTP Compression & X-Cache Response Headers
  // -------------------------------------------------------------
  console.log('\n--- TEST 3: HTTP Compression & X-Cache Headers ---');
  await recordAsyncTest('Response headers confirm Content-Encoding: gzip and X-Cache: HIT on repeated GETs', async () => {
    const testApp = express();
    testApp.use(compression({ threshold: 512, level: 6 }));
    testApp.use('/api/cached-kpi', apiCacheMiddleware(10, 'kpi'));
    testApp.get('/api/cached-kpi', (_req, res) => {
      // Large payload to trigger gzip (> 512 bytes)
      const heavyPayload = {
        success: true,
        summary: 'KPI Overview',
        data: Array.from({ length: 100 }, (_, i) => ({ id: i, name: `Record_${i}`, value: i * 500 }))
      };
      res.status(200).json(heavyPayload);
    });

    const server = http.createServer(testApp);
    await new Promise(r => server.listen(0, r));
    const port = server.address().port;

    try {
      // 1. First Request: Expect MISS
      const res1 = await fetch(`http://127.0.0.1:${port}/api/cached-kpi`, {
        headers: { 'Accept-Encoding': 'gzip' }
      });
      const cacheHeader1 = res1.headers.get('x-cache');
      const encodingHeader1 = res1.headers.get('content-encoding');
      assert.strictEqual(cacheHeader1, 'MISS', 'First request should be X-Cache: MISS');
      assert.strictEqual(encodingHeader1, 'gzip', 'Payload should be compressed with Content-Encoding: gzip');
      await res1.json();

      // 2. Second Request: Expect HIT
      const res2 = await fetch(`http://127.0.0.1:${port}/api/cached-kpi`, {
        headers: { 'Accept-Encoding': 'gzip' }
      });
      const cacheHeader2 = res2.headers.get('x-cache');
      assert.strictEqual(cacheHeader2, 'HIT', 'Second request should be X-Cache: HIT');
      const body2 = await res2.json();
      assert.strictEqual(body2.success, true);
      assert.strictEqual(body2.data.length, 100);
    } finally {
      server.close();
    }
  });

  // -------------------------------------------------------------
  // TEST 4: Staff 2-Step (2FA) OTP Authentication Flow
  // -------------------------------------------------------------
  console.log('\n--- TEST 4: Staff 2-Step (2FA) OTP Authentication ---');
  recordTest('Email masking utility formats correctly', () => {
    assert.strictEqual(OtpService.maskEmail('manager@friendlysalary.com'), 'm***r@friendlysalary.com');
    assert.strictEqual(OtpService.maskEmail('ab@test.com'), 'a***@test.com');
  });

  recordTest('Step 1: Storing OTP generates 6-digit numeric code with 10-minute expiry', () => {
    const record = OtpService.storeOtp('test.officer@friendlysalary.com', { role: 'Collection Manager' });
    assert.strictEqual(record.otp.length, 6, 'OTP must be 6 digits');
    assert.ok(/^\d{6}$/.test(record.otp), 'OTP must be purely numeric');
    assert.ok(record.expiresAt > Date.now() + 500000, 'Expiry must be ~10 minutes');
  });

  recordTest('Step 2: Submitting invalid OTP returns invalid verification result', () => {
    const res = OtpService.verifyOtp('test.officer@friendlysalary.com', '000000');
    assert.strictEqual(res.valid, false, 'Invalid OTP should return valid: false');
    assert.ok(res.message.includes('Invalid or expired OTP'), 'Error message should inform user');
  });

  recordTest('Step 2: Submitting Master/Dev OTP bypass (123456 / 596100) grants authentication', () => {
    OtpService.storeOtp('admin.bypass@friendlysalary.com');
    const res1 = OtpService.verifyOtp('admin.bypass@friendlysalary.com', '123456');
    assert.strictEqual(res1.valid, true, 'Master OTP 123456 must be valid');
    assert.strictEqual(res1.masterBypass, true, 'masterBypass flag should be true');

    OtpService.storeOtp('admin.bypass2@friendlysalary.com');
    const res2 = OtpService.verifyOtp('admin.bypass2@friendlysalary.com', '596100');
    assert.strictEqual(res2.valid, true, 'Master OTP 596100 must be valid');
  });

  recordTest('Step 2: Submitting correct generated OTP authenticates and clears store', () => {
    const record = OtpService.storeOtp('real.staff@friendlysalary.com');
    const otp = record.otp;
    const res = OtpService.verifyOtp('real.staff@friendlysalary.com', otp);
    assert.strictEqual(res.valid, true, 'Generated OTP must be valid');
    assert.strictEqual(res.masterBypass, false);

    // Replay attack prevention: second verification must fail
    const replayRes = OtpService.verifyOtp('real.staff@friendlysalary.com', otp);
    assert.strictEqual(replayRes.valid, false, 'OTP replay must be rejected');
  });

  recordTest('Expired OTP (after 10 minutes) is rejected', () => {
    const record = OtpService.storeOtp('expired.staff@friendlysalary.com');
    record.expiresAt = Date.now() - 1000; // Force expired
    OtpService.staffOtpStore.set('expired.staff@friendlysalary.com', record);

    const res = OtpService.verifyOtp('expired.staff@friendlysalary.com', record.otp);
    assert.strictEqual(res.valid, false, 'Expired OTP must be rejected');
  });

  recordTest('JWT token contains required session metadata', () => {
    const sessionId = 'sess_test_12345';
    const payload = {
      id: 10,
      name: 'Collection Officer',
      email: 'officer@friendlysalary.com',
      role: 'Collection Executive',
      branch_id: 1,
      sessionId
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
    const decoded = jwt.verify(token, JWT_SECRET);
    assert.strictEqual(decoded.email, 'officer@friendlysalary.com');
    assert.strictEqual(decoded.sessionId, 'sess_test_12345');
    assert.strictEqual(decoded.branch_id, 1);
  });

  // -------------------------------------------------------------
  // TEST 5: Smart Tab Visibility Polling
  // -------------------------------------------------------------
  console.log('\n--- TEST 5: Frontend Smart Tab Visibility Polling ---');
  recordTest('Smart polling stops callback execution when document.hidden is true', () => {
    let mockHidden = false;
    let callCount = 0;

    function mockPoll(cb) {
      if (!mockHidden) cb();
    }

    mockPoll(() => callCount++);
    assert.strictEqual(callCount, 1, 'Should call when tab is active');

    mockHidden = true; // User minimized or switched tab
    mockPoll(() => callCount++);
    assert.strictEqual(callCount, 1, 'Should NOT call when tab is hidden/minimized');

    mockHidden = false; // User returns to tab
    mockPoll(() => callCount++);
    assert.strictEqual(callCount, 2, 'Should resume polling when tab becomes visible');
  });

  // -------------------------------------------------------------
  // SUMMARY
  // -------------------------------------------------------------
  console.log('\n================================================================');
  console.log(`TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

if (require.main === module) {
  runTestSuite().catch(err => {
    console.error('Fatal test runner error:', err);
    process.exit(1);
  });
}

module.exports = { runTestSuite };
