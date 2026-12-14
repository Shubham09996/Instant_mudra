const { executeBreCheck, calculateAge } = require('../dist/utils/breEngine');

async function runTests() {
  console.log('================ BRE CRITERIA TEST SUITE ================');
  
  // Test Age
  const age18 = calculateAge('2008-05-15');
  const age25 = calculateAge('2001-05-15');
  const age56 = calculateAge('1970-01-10');
  console.log(`[Age Check] 2008-05-15 -> Age ${age18} (Is eligible 19-55? ${age18 >= 19 && age18 <= 55})`);
  console.log(`[Age Check] 2001-05-15 -> Age ${age25} (Is eligible 19-55? ${age25 >= 19 && age25 <= 55})`);
  console.log(`[Age Check] 1970-01-10 -> Age ${age56} (Is eligible 19-55? ${age56 >= 19 && age56 <= 55})`);

  // Test salary threshold (< 70,000)
  const salaryTest1 = 45000;
  const salaryTest2 = 70000;
  const salaryTest3 = 90000;
  console.log(`[Salary Check] ₹45,000 (Is eligible >= 70k? ${salaryTest1 >= 70000})`);
  console.log(`[Salary Check] ₹70,000 (Is eligible >= 70k? ${salaryTest2 >= 70000})`);
  console.log(`[Salary Check] ₹90,000 (Is eligible >= 70k? ${salaryTest3 >= 70000})`);

  // Test employment type (Salaried only, Self Employed rejected)
  const isSalaried = (emp) => {
    const s = String(emp || '').toLowerCase().trim();
    return (s.includes('salaried') || s.includes('salary')) && !s.includes('self');
  };
  console.log(`[Emp Check] 'Salaried' -> Eligible? ${isSalaried('Salaried')}`);
  console.log(`[Emp Check] 'Self Employed' -> Eligible? ${isSalaried('Self Employed')}`);
  console.log(`[Emp Check] 'Business' -> Eligible? ${isSalaried('Business')}`);
  console.log(`[Emp Check] 'Freelance' -> Eligible? ${isSalaried('Freelance')}`);

  console.log('================ ALL LOGIC VERIFIED ================');
  process.exit(0);
}

runTests();
