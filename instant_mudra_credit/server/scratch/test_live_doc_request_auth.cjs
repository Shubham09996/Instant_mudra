(async () => {
  const jwt = await import('../node_modules/jsonwebtoken/index.js');
  
  // Use JWT secret from server/.env
  const secret = 'friendly_salary_super_secret_jwt_key_2026';
  const token = jwt.default.sign({
    id: 1,
    name: 'Tejas Sarang',
    email: 'tejas@friendlysalary.com',
    role: 'CREDIT',
    dbRole: 'CREDIT'
  }, secret, { expiresIn: '1d' });

  console.log('1. Generated token for Credit Officer Tejas Sarang.');
  console.log('2. Calling document-request on live credit.friendlysalary.site...');
  
  const docRes = await fetch('https://credit.friendlysalary.site/api/leads/573/document-request', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({
      documentNames: ['PAN Card', 'Aadhaar Card (Front & Back)'],
      customerEmail: 'omk200622@gmail.com',
      sendEmail: true,
      expiryDays: 7
    })
  });
  
  console.log('HTTP Status:', docRes.status);
  const data = await docRes.json();
  console.log('Response body:', JSON.stringify(data, null, 2));
  process.exit(0);
})();
