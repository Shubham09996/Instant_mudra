const fs = require('fs');
const path = require('path');
const envContent = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
const env = {};
envContent.split('\n').forEach(line => {
  const idx = line.indexOf('=');
  if (idx > -1) {
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    env[k] = v;
  }
});
for (const k in env) process.env[k] = env[k];

const db = require('./config/db');

async function testLead() {
  await db.testConnection();

  const { getLeadById } = require('./creditManagement/controllers/extractedLeads');
  
  const req = {
    params: { userId: '888' },
    headers: { 'x-client-key': 'FriendlySalarySecureClient2026!' },
    user: { id: 221, role: 'SANCTION', name: 'Joti Jaipal' }
  };
  
  let jsonResult = null;
  const res = {
    status: (code) => ({
      json: (data) => {
        jsonResult = { code, data };
        return jsonResult;
      }
    })
  };

  await getLeadById(req, res);
  const lead = jsonResult?.data?.data || jsonResult?.data;
  console.log('Result status:', jsonResult?.code);
  console.log('Lead Name:', lead?.name);
  console.log('Lead DOB:', lead?.dob);
  console.log('Lead Age:', lead?.age);
  console.log('Care Of:', lead?.care_of);
  console.log('Father Name:', lead?.father_name);
  console.log('Residence Type:', lead?.residence_type);
  console.log('Address Type:', lead?.address_type);
  process.exit(0);
}

testLead().catch(console.error);
