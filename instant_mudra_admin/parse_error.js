const fs = require('fs');
const html = fs.readFileSync('temp_passenger.html', 'utf8');

// Find where "The stdout/stderr output" or similar text is
const regexes = [
  /The stdout\/stderr output[^<]*/i,
  /\/bin\/sh[^\n<]*/g,
  /cannot execute[^\n<]*/g,
  /Too many levels[^\n<]*/g,
  /No such file[^\n<]*/g,
  /Error:[^\n<]*/g
];

for (const r of regexes) {
  const matches = html.match(r);
  console.log(r.source, '->', matches);
}

// Also let's search for "problem_description" or "summary"
const idx = html.indexOf('window.spec');
if (idx !== -1) {
  const slice = html.substring(idx, idx + 10000);
  // find stdout or stderr in slice
  const outIdx = slice.indexOf('output');
  if (outIdx !== -1) {
    console.log('OUTPUT in spec:', slice.substring(outIdx - 50, outIdx + 300));
  }
  const errIdx = slice.indexOf('stderr');
  if (errIdx !== -1) {
    console.log('STDERR in spec:', slice.substring(errIdx - 50, errIdx + 300));
  }
}
