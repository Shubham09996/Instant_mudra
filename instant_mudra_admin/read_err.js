fetch('https://friendlysalary.site/admin/auth/login')
  .then(async r => {
    const html = await r.text();
    const idx = html.indexOf('"subprocess_output"');
    if (idx !== -1) {
      console.log('OUTPUT:', html.slice(idx, idx + 500));
    }
    const pIdx = html.indexOf('"problem_description"');
    if (pIdx !== -1) {
      console.log('PROBLEM:', html.slice(pIdx, pIdx + 500));
    }
  })
  .catch(console.error);
