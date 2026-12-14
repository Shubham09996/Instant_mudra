async function runTests() {
  const tests = [
    { email: 'collection@friendlysalary.com', pass: 'Collection@123', panel: 'team', expected: 403, desc: 'collection@ in Team Panel' },
    { email: 'manager@friendlysalary.com', pass: 'Manager@123', panel: 'team', expected: 403, desc: 'manager@ in Team Panel' },
    { email: 'team@friendlysalary.com', pass: 'Team@123', panel: 'team', expected: 200, desc: 'team@ in Team Panel' },
    { email: 'officer@friendlysalary.com', pass: 'Officer@123', panel: 'team', expected: 200, desc: 'officer@ in Team Panel' },
    { email: 'collection@friendlysalary.com', pass: 'Collection@123', panel: 'manager', expected: 200, desc: 'collection@ in Manager Panel' },
    { email: 'manager@friendlysalary.com', pass: 'Manager@123', panel: 'manager', expected: 200, desc: 'manager@ in Manager Panel' },
    { email: 'team@friendlysalary.com', pass: 'Team@123', panel: 'manager', expected: 403, desc: 'team@ in Manager Panel' },
    { email: 'officer@friendlysalary.com', pass: 'Officer@123', panel: 'manager', expected: 403, desc: 'officer@ in Manager Panel' }
  ];

  console.log('🧪 RUNNING 8 AUTHENTICATION MATRIX TESTS:\n');
  for (const t of tests) {
    const res = await fetch('http://localhost:5000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-panel-type': t.panel },
      body: JSON.stringify({ email: t.email, password: t.pass, panel: t.panel })
    });
    const data = await res.json();
    const passed = res.status === t.expected;
    console.log(`${passed ? '✅ PASS' : '❌ FAIL'} [${t.desc}] -> Status: ${res.status} | Message: ${data.message}`);
  }
}
runTests();
