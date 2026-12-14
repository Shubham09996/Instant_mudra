async function test() {
  const loginRes = await fetch('https://admin.friendlysalary.com/api/auth/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile: '8287270925', otp: '123456', isLogin: true })
  });
  const auth = await loginRes.json();
  console.log('Login success:', auth.status, 'Token length:', auth.token?.length);
  const token = auth.token;

  // Test 1: Fetch with only Bearer token (no custom header)
  const res1 = await fetch('https://admin.friendlysalary.com/documents/file/1_sanction_letter_accepted.pdf', {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });
  console.log('Test 1 (Bearer only) status:', res1.status, res1.headers.get('content-type'));

  // Test 2: Fetch with Bearer token AND x-friendlysalary-client-key
  const res2 = await fetch('https://admin.friendlysalary.com/documents/file/1_sanction_letter_accepted.pdf', {
    headers: {
      'Authorization': `Bearer ${token}`,
      'x-friendlysalary-client-key': 'FriendlySalarySecureClientKey2026_LiveVault!'
    }
  });
  console.log('Test 2 (Bearer + Client Key) status:', res2.status, res2.headers.get('content-type'));

  // Test 3: Loan agreement
  const res3 = await fetch('https://admin.friendlysalary.com/documents/file/1_signed_loan_agreement.pdf', {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });
  console.log('Test 3 (Loan agreement) status:', res3.status, res3.headers.get('content-type'));
}
test().catch(console.error);
