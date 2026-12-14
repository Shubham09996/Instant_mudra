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

const { getDocumentsForLeadOrUser } = require('./controllers/documentController');

async function testDocs() {
  const req = {
    params: { userId: '888' },
    headers: { 'x-client-key': 'FriendlySalarySecureClient2026!' },
    user: { id: 221, role: 'SANCTION', name: 'Joti Jaipal' }
  };
  let result = null;
  const res = {
    status: (code) => ({
      json: (data) => {
        result = { code, data };
        return result;
      }
    })
  };

  await getDocumentsForLeadOrUser(req, res);
  console.log('Result status:', result.code);
  const docs = result.data.data;
  console.log('Returned docs count:', docs.length);
  for (const d of docs) {
    console.log(`ID: ${d.id} | Name: ${d.name} | Type: ${d.type} | Cycle: ${d.cycle} | isReloanDoc: ${d.isReloanDoc} | Display: ${d.displayName}`);
  }
  process.exit(0);
}

testDocs().catch(console.error);
