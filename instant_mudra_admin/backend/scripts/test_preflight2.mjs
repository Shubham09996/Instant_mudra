async function testBearerOnlyPreflight() {
  const res = await fetch('https://admin.friendlysalary.com/documents/file/1_sanction_letter_accepted.pdf', {
    method: 'OPTIONS',
    headers: {
      'Origin': 'http://localhost',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'authorization'
    }
  });
  console.log('OPTIONS status for authorization only:', res.status);
  console.log('Access-Control-Allow-Headers:', res.headers.get('access-control-allow-headers'));
  console.log('Access-Control-Allow-Origin:', res.headers.get('access-control-allow-origin'));
}
testBearerOnlyPreflight().catch(console.error);
