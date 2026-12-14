import zlib from 'zlib';

async function run() {
  const res = await fetch('https://friendlysalary.site/customer_documents/640_crif_report_1795160075.pdf');
  const buf = Buffer.from(await res.arrayBuffer());

  // Search for /Count in Pages object
  const text = buf.toString('latin1');
  const countMatches = text.match(/\/Count\s+(\d+)/g);
  console.log('/Count matches:', countMatches);

  // Search for /Type /Pages
  const pagesMatches = text.match(/\/Type\s*\/Pages[^>]*\/Count\s+(\d+)/g);
  console.log('/Pages count:', pagesMatches);

  console.log('File size in KB:', Math.round(buf.length / 1024));
}
run();
