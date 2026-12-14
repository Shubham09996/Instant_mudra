const fs = require('fs');

async function test() {
  const res = await fetch('https://friendlysalary.site/admin');
  const text = await res.text();
  fs.writeFileSync('temp_passenger.html', text);
  console.log('Saved temp_passenger.html, length:', text.length);
  
  const match = text.match(/window\.spec\s*=\s*(\{[\s\S]*?\n\s*\};)/);
  if (match) {
    fs.writeFileSync('temp_spec.js', match[1]);
    console.log('Saved temp_spec.js');
  }
}
test();
