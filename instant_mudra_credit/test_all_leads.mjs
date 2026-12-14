async function test() {
  const loginRes = await fetch('http://localhost:5000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'mohd.azad@friendlysalary.com', password: 'FriendlySalary@2026' })
  });
  const { token } = await loginRes.json();

  const leadsRes = await fetch('http://localhost:5000/api/leads?assignedTo=all', {
    headers: { 'Authorization': 'Bearer ' + token }
  });
  const leadsData = await leadsRes.json();
  console.log('All Credit leads count:', leadsData.data?.length);
  if (leadsData.data?.length > 0) {
    console.log('Leads:', leadsData.data.slice(0, 5).map(l => ({ id: l.id, leadId: l.leadId, name: l.name, pan: l.pan, amount: l.amount, status: l.status })));
  }
}
test();
