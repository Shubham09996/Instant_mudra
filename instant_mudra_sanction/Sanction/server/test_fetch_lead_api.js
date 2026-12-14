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
    try {
      const json = JSON.parse(data);
      const lead = json.data || json;
      console.log('HTTP Status:', res.statusCode);
      console.log('lead.references:', lead.references);
      console.log('lead.fresh_references:', lead.fresh_references);
      console.log('lead.reloan_references:', lead.reloan_references);
      console.log('lead.reference1_name:', lead.reference1_name);
      console.log('lead.reference1_phone:', lead.reference1_phone);
      console.log('lead.reference1_relation:', lead.reference1_relation);
      console.log('lead.reference1_prefill:', lead.reference1_prefill);
      console.log('lead.reference2_name:', lead.reference2_name);
      console.log('lead.reference2_phone:', lead.reference2_phone);
      console.log('lead.reference2_relation:', lead.reference2_relation);
      console.log('lead.reference2_prefill:', lead.reference2_prefill);
    } catch (e) {
      console.log('Parse error or raw data:', data.slice(0, 500));
    }
  });
});
req.on('error', console.error);
req.end();
