(async () => {
  const { EmailService } = await import('../src/services/emailService.js');
  
  console.log('Testing EmailService.sendDocumentRequestEmail...');
  try {
    const res = await EmailService.sendDocumentRequestEmail({
      to: 'omk200622@gmail.com',
      name: 'OM KUMAR JHA',
      link: 'https://friendlysalary.com/creditpanel/#/upload/test1234567890abcdef',
      documents: ['PAN Card', 'Aadhaar Card (Front & Back)'],
      leadId: 'LEAD-620444',
      token: 'test1234567890abcdef',
      expiryDays: 7
    });
    console.log('Email Send Result:', res);
  } catch (err) {
    console.error('Email error:', err);
  }
  process.exit(0);
})();
