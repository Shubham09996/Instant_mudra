try {
  require('archiver');
  console.log('archiver available');
} catch(e) {
  console.log('archiver NOT available:', e.message);
}
