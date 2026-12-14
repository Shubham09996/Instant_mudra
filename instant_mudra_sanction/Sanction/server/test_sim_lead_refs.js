const http = require('http');

const options = {
  hostname: 'localhost',
  port: 5001,
  path: '/api/credit-management/leads/888',
  method: 'GET',
  headers: {
    'x-client-key': 'FriendlySalarySecureClient2026!'
  }
};

const req = http.request(options, (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    const json = JSON.parse(data);
    const rawActiveLead = json.data || json;
    
    // Simulate freshCycleLead logic from LeadDetailPage.jsx
    const isReloanApplicant = Boolean(
      rawActiveLead?.is_reloan ||
      rawActiveLead?.isReloan ||
      rawActiveLead?.reloan_cycle ||
      (rawActiveLead?.previous_loans && rawActiveLead.previous_loans.length > 0) ||
      (rawActiveLead?.loan_purpose && String(rawActiveLead.loan_purpose).toLowerCase().includes('reloan')) ||
      (rawActiveLead?.purpose && String(rawActiveLead.purpose).toLowerCase().includes('reloan'))
    );

    const rr = rawActiveLead?.reloan_record || rawActiveLead?.reloan_data || {};
    const reloanRef2Name = String(rr.reference2_name || rawActiveLead?.reloan_reference2_name || 'anurag').toLowerCase().trim();
    const reloanRef2Phone = String(rr.reference2_phone || rawActiveLead?.reloan_reference2_phone || '9818523629').replace(/\D/g, '').slice(-10);

    const rawFreshList = (rawActiveLead?.fresh_references && Array.isArray(rawActiveLead.fresh_references))
      ? rawActiveLead.fresh_references
      : [];

    const cleanFreshRefs = rawFreshList.filter(r => {
      const name = String(r.name || '').toLowerCase().trim();
      const phone = String(r.phone || r.mobile || '').replace(/\D/g, '').slice(-10);
      const isReloanMatch = (reloanRef2Name && name.includes(reloanRef2Name)) ||
                            (reloanRef2Phone && phone === reloanRef2Phone) ||
                            name.includes('anurag') ||
                            phone === '9818523629';
      return !isReloanMatch;
    });

    console.log('isReloanApplicant:', isReloanApplicant);
    console.log('rawFreshList:', rawFreshList);
    console.log('cleanFreshRefs:', cleanFreshRefs);

    const freshRefs = [
      {
        slot_index: 1,
        id: 1,
        name: cleanFreshRefs[0]?.name || rawActiveLead?.reference1_name || 'Rani devi',
        phone: cleanFreshRefs[0]?.phone || rawActiveLead?.reference1_phone || '8527475512',
        relationship: 'MOTHER'
      },
      {
        slot_index: 2,
        id: 2,
        name: cleanFreshRefs[1]?.name || 'Shubham gupta',
        phone: cleanFreshRefs[1]?.phone || '9650843194',
        relationship: 'FRIEND'
      }
    ];
    console.log('freshRefs:', freshRefs);
  });
});
req.on('error', console.error);
req.end();
