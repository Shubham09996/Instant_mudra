(async () => {
  const { testConnection } = await import('../src/config/db.js');
  const { LeadModel } = await import('../src/models/Lead.js');
  await testConnection();
  
  console.log('Testing updateLeadField with leadId = "LEAD-620444"...');
  try {
    const res = await LeadModel.updateLeadField({
      leadId: 'LEAD-620444',
      field: 'notes',
      value: 'Testing lead_number lookup - SUCCESS',
      panelUserId: 1,
      userName: 'Tejas Sarang',
      userRole: 'CREDIT'
    });
    console.log('SUCCESS message:', res.message);
  } catch (e) {
    console.error('Failed with error:', e.message);
  }
  process.exit(0);
})();
