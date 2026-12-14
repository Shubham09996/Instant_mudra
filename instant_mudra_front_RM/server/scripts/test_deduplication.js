const db = require('../dist/config/db').default;
const enrichmentController = require('../dist/user/controllers/enrichmentController');
const telecallerSubController = require('../dist/telecaller/controllers/telecallerSubController');

async function testDeduplication() {
  console.log('--- Testing API Deduplication & Caching Pipeline ---');

  // Count initial api_logs
  const [initLogs] = await db.query('SELECT COUNT(*) as count FROM api_logs');
  const initialLogCount = initLogs[0].count;
  console.log(`Initial api_logs count: ${initialLogCount}`);

  // Test 1: PAN Gateway Deduplication
  console.log('\n[Test 1] Testing PAN Gateway Caching & In-flight Deduplication...');
  // Find a verified PAN in pan_card_details
  const [panRows] = await db.query('SELECT pan_number, is_verified FROM pan_card_details WHERE is_verified = 1 LIMIT 1');
  if (panRows.length > 0) {
    const testPan = panRows[0].pan_number;
    console.log(`Using existing verified PAN: ${testPan}`);
    const res1 = await enrichmentController.validatePanGateway({ pan: testPan });
    console.log('Call 1 result cached:', res1.cached === true ? 'PASS (from cache)' : 'Live');
    const res2 = await enrichmentController.validatePanGateway({ pan: testPan });
    console.log('Call 2 result cached:', res2.cached === true ? 'PASS (from cache)' : 'Failed to cache');
  } else {
    console.log('No verified PAN in DB, skipping DB cache hit test.');
  }

  // Test 2: Domain Age Caching
  console.log('\n[Test 2] Testing Domain Age Caching...');
  const mockReq1 = { body: { domain: 'tcs.com' }, query: {} };
  let json1 = null;
  const mockRes1 = {
    status: (code) => ({
      json: (data) => { json1 = data; return data; }
    })
  };
  await telecallerSubController.lookupDomainAge(mockReq1, mockRes1);
  console.log('Domain Age Call 1: from_cache =', json1?.from_cache);

  let json2 = null;
  const mockRes2 = {
    status: (code) => ({
      json: (data) => { json2 = data; return data; }
    })
  };
  await telecallerSubController.lookupDomainAge(mockReq1, mockRes2);
  console.log('Domain Age Call 2: from_cache =', json2?.from_cache === true ? 'PASS (from_cache: true)' : json2?.from_cache);

  // Test 3: Reverse Geocode Caching
  console.log('\n[Test 3] Testing Reverse Geocode Caching...');
  const mockGeoReq = { body: { lat: 28.6139, lon: 77.2090 }, query: {} };
  let geoJson1 = null;
  const mockGeoRes1 = {
    status: (code) => ({
      json: (data) => { geoJson1 = data; return data; }
    })
  };
  await telecallerSubController.reverseGeocodeLocation(mockGeoReq, mockGeoRes1);
  console.log('Reverse Geo Call 1: from_cache =', geoJson1?.from_cache);

  let geoJson2 = null;
  const mockGeoRes2 = {
    status: (code) => ({
      json: (data) => { geoJson2 = data; return data; }
    })
  };
  await telecallerSubController.reverseGeocodeLocation(mockGeoReq, mockGeoRes2);
  console.log('Reverse Geo Call 2: from_cache =', geoJson2?.from_cache === true ? 'PASS (from_cache: true)' : geoJson2?.from_cache);

  // Test 4: CRIF Telecaller Bureau Caching
  console.log('\n[Test 4] Testing CRIF Bureau DB Caching for Lead with existing score...');
  const testLeadId = 131;
  console.log(`Using Lead ID ${testLeadId} (previously had 17 duplicate calls)`);
  const mockCrifReq = {
    params: { userId: testLeadId },
    body: { force: false },
    query: {}
  };
  let crifJson = null;
  const mockCrifRes = {
    status: (code) => ({
      json: (data) => { crifJson = data; return data; }
    })
  };
  await telecallerSubController.checkCrifCibilTelecaller(mockCrifReq, mockCrifRes);
  console.log('CRIF Call: from_cache =', crifJson?.from_cache === true ? 'PASS (from_cache: true)' : crifJson?.from_cache, 'Score:', crifJson?.data?.score);


  // Count final api_logs
  const [finalLogs] = await db.query('SELECT COUNT(*) as count FROM api_logs');
  const finalLogCount = finalLogs[0].count;
  console.log(`\nFinal api_logs count: ${finalLogCount} (Added: ${finalLogCount - initialLogCount})`);

  console.log('--- Deduplication & Caching Test Complete ---');
  process.exit(0);
}

testDeduplication().catch(e => {
  console.error('Test error:', e);
  process.exit(1);
});
