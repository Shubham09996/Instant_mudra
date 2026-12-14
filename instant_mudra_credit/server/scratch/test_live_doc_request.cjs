(async () => {
  console.log('Testing document-request on live credit.friendlysalary.site...');
  try {
    const res = await fetch('https://credit.friendlysalary.site/api/leads/573/document-request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        documentNames: ['PAN Card', 'Aadhaar Card (Front & Back)'],
        customerEmail: 'omk200622@gmail.com',
        sendEmail: true,
        expiryDays: 7
      })
    });
    
    console.log('Status:', res.status);
    const data = await res.json();
    console.log('Response:', data);
  } catch (err) {
    console.error('Fetch error:', err);
  }
  process.exit(0);
})();
