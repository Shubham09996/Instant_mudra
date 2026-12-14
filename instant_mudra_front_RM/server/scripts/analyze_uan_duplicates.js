const db = require('../dist/config/db').default;

(async () => {
  try {
    console.log('Querying api_logs for UAN calls...');
    
    // 1. Total UAN calls
    const [allUanLogs] = await db.query(
      `SELECT id, api_name, endpoint_url, user_id, lead_id, request_payload, response_payload, response_status_code, unit_cost, created_at 
       FROM api_logs 
       WHERE api_name = 'Get UAN' OR endpoint_url LIKE '%/srv3/uan-mobile%'
       ORDER BY id ASC`
    );
    
    console.log(`Total UAN logs recorded: ${allUanLogs.length}`);

    // Map by mobile number / lead / user
    const mobileMap = new Map();

    for (const log of allUanLogs) {
      let mob = null;
      try {
        if (typeof log.request_payload === 'string') {
          const parsed = JSON.parse(log.request_payload);
          mob = parsed.mobile || parsed.mobile_number || parsed.phone;
        } else if (log.request_payload && typeof log.request_payload === 'object') {
          mob = log.request_payload.mobile || log.request_payload.mobile_number || log.request_payload.phone;
        }
      } catch (_) {}

      const key = mob ? String(mob).replace(/\D/g, '').slice(-10) : (log.lead_id ? `LEAD_${log.lead_id}` : (log.user_id ? `USER_${log.user_id}` : `UNKNOWN_${log.id}`));

      if (!mobileMap.has(key)) {
        mobileMap.set(key, []);
      }
      mobileMap.get(key).push({
        id: log.id,
        created_at: log.created_at,
        user_id: log.user_id,
        lead_id: log.lead_id,
        status_code: log.status_code
      });
    }

    const totalUniqueNumbers = mobileMap.size;
    let duplicateCases = 0;
    let totalExtraCalls = 0;
    const multiCallList = [];

    for (const [key, calls] of mobileMap.entries()) {
      if (calls.length > 1) {
        duplicateCases++;
        const extra = calls.length - 1;
        totalExtraCalls += extra;
        multiCallList.push({
          mobileOrKey: key,
          count: calls.length,
          extraCalls: extra,
          extraCost: (extra * 3.29).toFixed(2),
          firstCall: calls[0].created_at,
          lastCall: calls[calls.length - 1].created_at,
          logs: calls.map(c => c.id)
        });
      }
    }

    // Sort by count descending
    multiCallList.sort((a, b) => b.count - a.count);

    console.log('\n================ UAN AUDIT SUMMARY ================');
    console.log(`Total UAN API calls made: ${allUanLogs.length}`);
    console.log(`Total unique mobile numbers / entities: ${totalUniqueNumbers}`);
    console.log(`Leads / numbers with DUPLICATE calls: ${duplicateCases}`);
    console.log(`Single-call (normal) leads: ${totalUniqueNumbers - duplicateCases}`);
    console.log(`Total redundant / duplicate API hits: ${totalExtraCalls}`);
    console.log(`Estimated extra cost incurred (@ ₹3.29/call): ₹${(totalExtraCalls * 3.29).toFixed(2)}`);
    console.log('===================================================\n');

    console.log('Top 15 leads with highest duplicate UAN hits:');
    console.table(multiCallList.slice(0, 15).map(m => ({
      'Mobile / Identifier': m.mobileOrKey,
      'Total Calls': m.count,
      'Extra Calls': m.extraCalls,
      'Extra Wasted': `₹${m.extraCost}`,
      'First Hit': m.firstCall,
      'Last Hit': m.lastCall
    })));

    process.exit(0);
  } catch (err) {
    console.error('Error during analysis:', err);
    process.exit(1);
  }
})();
