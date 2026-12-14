const { TelecallerLeadModel } = require('../dist/telecaller/models/TelecallerLeadModel');

async function test() {
  const user = {
    id: 69,
    userId: 69,
    name: 'Anumati Gautam',
    role: 'TELECALLER'
  };

  try {
    const result = await TelecallerLeadModel.getLeads(user, null, false);
    console.log('Result for Anumati: total =', result ? (result.length || 0) : 0);
    if (result && Array.isArray(result)) {
      console.log('Leads count:', result.length);
      console.log('Leads:', result.map(l => ({ id: l.id, name: l.applicant_name, status: l.status, assigned_to: l.assigned_to })));
    } else {
      console.log('Result:', result);
    }
  } catch (err) {
    console.error('Error running getLeads:', err);
  }
  process.exit(0);
}

test();
