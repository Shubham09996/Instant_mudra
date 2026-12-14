/**
 * Automated Verification & Test Suite for Real-Time Portfolio Target & P&L Engine
 */

const { calculateDailyTargetAndPnL, getDailyTargetPnL } = require('../controllers/dashboard.controller');
const { CacheService, invalidateDashboardCache } = require('../services/cache.service');

async function runPnlTests() {
  console.log('====================================================');
  console.log('🚀 RUNNING LOAN PORTFOLIO TARGET & P&L ENGINE TESTS');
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

  // --- TEST 1: Default 'today' timeframe & agentName='ALL' ---
  console.log('--- TEST 1: Today Timeframe Portfolio Target & P&L ---');
  {
    const req = {
      query: { timeframe: 'today', agentName: 'ALL' },
      user: { role: 'COLLECTION_MANAGEMENT', name: 'Collection Manager' },
    };
    const res = createMockRes();

    await getDailyTargetPnL(req, res);

    assert(res.statusCode === 200, `API returned HTTP ${res.statusCode}`);
    assert(res.responseData && res.responseData.success === true, 'Response status is success: true');
    
    const data = res.responseData.data;
    assert(data.timeframe === 'today', `Timeframe is 'today' (received: ${data.timeframe})`);
    assert(data.assignedAgent === 'ALL', `Assigned agent is 'ALL'`);
    assert(typeof data.summary === 'object', 'Summary object exists');

    const s = data.summary;
    console.log('  📊 Today Portfolio Metrics:');
    console.log(`     - Daily Scheduled Target: ₹${s.dailyTarget}`);
    console.log(`     - Total Collected: ₹${s.totalCollected}`);
    console.log(`     - Left to Collect: ₹${s.amountLeftToCollect}`);
    console.log(`     - 10% Realized File Charge: ₹${s.fileChargeProfit10Pct}`);
    console.log(`     - Realized Accrued Interest: ₹${s.accruedInterestEarned}`);
    console.log(`     - Gross Profit: ₹${s.grossProfit}`);
    console.log(`     - Approved Waivers: ₹${s.totalWaiversGiven}`);
    console.log(`     - Net Profit/Loss: ₹${s.netProfitOrLoss} (${s.profitStatus})`);
    console.log(`     - Profit Margin: ${s.profitMarginPct}%`);
    console.log(`     - Recovery Rate: ${s.recoveryRatePct}%`);

    assert(typeof s.dailyTarget === 'number', 'summary.dailyTarget is a number');
    assert(typeof s.totalCollected === 'number', 'summary.totalCollected is a number');
    assert(typeof s.grossProfit === 'number', 'summary.grossProfit is a number');
    assert(s.grossProfit === Math.round((s.fileChargeProfit10Pct + s.accruedInterestEarned) * 100) / 100, 'Gross Profit equals Realized File Charge + Accrued Interest');
    assert(s.netProfitOrLoss === Math.round((s.grossProfit - s.totalWaiversGiven) * 100) / 100, 'Net P&L equals Gross Profit - Total Approved Waivers');
    assert(['PROFIT', 'LOSS'].includes(s.profitStatus), `Profit status is '${s.profitStatus}'`);
    assert(s.profitStatus === (s.netProfitOrLoss >= 0 ? 'PROFIT' : 'LOSS'), 'profitStatus matches Net P&L sign');
  }

  // --- TEST 2: Verify All 6 DPD Buckets ---
  console.log('\n--- TEST 2: 6-Tier DPD Bucket Segmentation ---');
  {
    const result = await calculateDailyTargetAndPnL('all_time', null, null, null, 'ALL');
    const buckets = result.buckets;

    assert(Array.isArray(buckets) && buckets.length === 6, `Exact 6 DPD buckets returned (found ${buckets.length})`);

    const expectedKeys = ['due_today', 'sma_0', 'sma_1', 'sma_2', 'npa', 'settled'];
    expectedKeys.forEach(k => {
      const b = buckets.find(x => x.key === k);
      assert(b !== undefined, `Bucket '${k}' exists`);
      if (b) {
        assert(typeof b.targetAmount === 'number', `Bucket '${k}'.targetAmount is numeric`);
        assert(typeof b.collectedAmount === 'number', `Bucket '${k}'.collectedAmount is numeric`);
        assert(typeof b.fileCharge10Pct === 'number', `Bucket '${k}'.fileCharge10Pct is numeric`);
        assert(typeof b.interestEarned === 'number', `Bucket '${k}'.interestEarned is numeric`);
        assert(typeof b.netProfitLoss === 'number', `Bucket '${k}'.netProfitLoss is numeric`);
        assert(typeof b.recoveryRatePct === 'number', `Bucket '${k}'.recoveryRatePct is numeric`);
      }
    });

    console.log('  🏷️ DPD Buckets Summary (All-Time):');
    buckets.forEach(b => {
      console.log(`     • [${b.range}] ${b.name}: ${b.count} loans | Target: ₹${b.targetAmount} | Coll: ₹${b.collectedAmount} | Net PnL: ₹${b.netProfitLoss}`);
    });
  }

  // --- TEST 3: Timeframe Support ---
  console.log('\n--- TEST 3: Multi-Timeframe Parsing & IST Date Ranges ---');
  const timeframesToTest = ['today', 'yesterday', 'this_week', 'this_month', 'last_month', 'all_time'];

  for (const tf of timeframesToTest) {
    const res = await calculateDailyTargetAndPnL(tf, null, null, null, 'ALL');
    assert(res.timeframe === tf, `Timeframe '${tf}' correctly processed`);
    assert(res.startDateStr && res.endDateStr, `Start (${res.startDateStr}) and End (${res.endDateStr}) date strings generated in IST`);
  }

  // Test single day by targetDate
  {
    const resDay = await calculateDailyTargetAndPnL('day', null, null, '2026-11-14', 'ALL');
    assert(resDay.timeframe === 'day', "Single day timeframe 'day' processed");
    assert(resDay.targetDate === '2026-11-14', 'Target date correctly matches 2026-11-14');
  }

  // Test custom range
  {
    const resCustom = await calculateDailyTargetAndPnL('custom', '2026-11-01', '2026-11-14', null, 'ALL');
    assert(resCustom.timeframe === 'custom', "Custom range timeframe 'custom' processed");
    assert(resCustom.startDateStr === '2026-11-01' && resCustom.endDateStr === '2026-11-14', 'Custom date bounds honored');
  }

  // --- TEST 4: High-Speed Caching & Invalidation (TTL 30s) ---
  console.log('\n--- TEST 4: High-Speed In-Memory Caching (30s TTL) & Cache Invalidation ---');
  {
    const req = {
      query: { timeframe: 'this_week', agentName: 'ALL' },
      user: { role: 'COLLECTION_MANAGEMENT' },
    };

    // First request: Cache Miss & Store
    const res1 = createMockRes();
    const t0 = Date.now();
    await getDailyTargetPnL(req, res1);
    const t1 = Date.now();

    // Second request: Cache Hit
    const res2 = createMockRes();
    const t2 = Date.now();
    await getDailyTargetPnL(req, res2);
    const t3 = Date.now();

    assert(res1.statusCode === 200 && res2.statusCode === 200, 'Both cached requests succeeded');
    assert(JSON.stringify(res1.responseData) === JSON.stringify(res2.responseData), 'Cache returned identical payload');
    console.log(`     - First call (DB compute): ${t1 - t0}ms`);
    console.log(`     - Second call (Cache hit): ${t3 - t2}ms`);

    // Invalidation Test
    invalidateDashboardCache('TEST-LOAN');
    const cacheKey = `pnl_this_week____ALL`;
    const inStore = CacheService.get(cacheKey);
    assert(inStore === null, 'Cache key cleared immediately upon invalidateDashboardCache()');
  }

  // --- TEST 5: Financial Realization Math Check ---
  console.log('\n--- TEST 5: Financial Realization Mathematical Assertions ---');
  {
    const allTime = await calculateDailyTargetAndPnL('all_time', null, null, null, 'ALL');
    const loans = allTime.loans;

    assert(Array.isArray(loans) && loans.length > 0, `Drilldown accounts list populated with ${loans.length} loans`);

    // Inspect first 3 loans for mathematical compliance
    loans.slice(0, 3).forEach((l, idx) => {
      const princ = l.principal;
      const expectedFc = Math.round(princ * 0.10 * 100) / 100;
      
      console.log(`     Loan ${idx + 1} (${l.loanId}): Principal: ₹${princ} | Collected: ₹${l.amountCollected} | FC (10%): ₹${l.fileCharge10Pct} | Int: ₹${l.accruedInterest} | Net PnL: ₹${l.netProfitLoss} | Bucket: ${l.bucketName}`);
      
      assert(l.fileCharge10Pct <= expectedFc, `File charge (₹${l.fileCharge10Pct}) does not exceed full 10% fee (₹${expectedFc})`);
      assert(l.grossProfit === Math.round((l.fileCharge10Pct + l.accruedInterest) * 100) / 100, `Loan gross profit equals FC + Interest`);
      assert(l.netProfitLoss === Math.round((l.grossProfit - l.waiverGiven) * 100) / 100, `Loan net profit equals gross profit - waiver`);
    });
  }

  console.log('\n====================================================');
  console.log(`📊 FINAL TARGET & P&L TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runPnlTests().catch(err => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});

