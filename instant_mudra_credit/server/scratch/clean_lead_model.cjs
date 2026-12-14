const fs = require('fs');
const path = require('path');

const targetPath = path.resolve('server/src/models/Lead.js');
let content = fs.readFileSync(targetPath, 'utf8');

// Find the first updateLeadField block
const markerStart = '  // ── 5C. DIRECT EDIT FIELD(S) ACROSS LEADS, USERS, & CAM (LIVE DATABASE UPDATE) ──\n  async updateLeadField({';
const markerEnd = '  // ── 5. EXECUTE OFFICER ACTION (APPROVE / FIELD_VERIFICATION / WAIVE / REJECT / FRAUD / SENT_TO_CREDIT / REMARKS) ──';

const startIdx = content.indexOf(markerStart);
const endIdx = content.indexOf(markerEnd);

if (startIdx === -1 || endIdx === -1) {
  console.error("Could not find start or end marker:", { startIdx, endIdx });
  process.exit(1);
}

console.log(`Found duplicate updateLeadField between ${startIdx} and ${endIdx}. Removing...`);
content = content.slice(0, startIdx) + content.slice(endIdx);

fs.writeFileSync(targetPath, content, 'utf8');
console.log("Successfully removed duplicate updateLeadField from Lead.js!");
