async function check() {
  const r = await fetch('https://friendlysalary.com/admin/');
  const t = await r.text();
  const m = t.match(/src="([^"]+)"/g);
  console.log('Script tags:', m);
}
check();
