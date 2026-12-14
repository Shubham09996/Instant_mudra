const fs = require('fs');

const code = fs.readFileSync('D:/friendly_salary/friendly_salary_credit/scratch/comp12.js', 'utf8');

// Find all tabs or links
const tabMatches = [...code.matchAll(/activeTab\s*===\s*[`'"]([a-zA-Z0-9_-]+)[`'"]|r\s*===\s*[`'"]([a-zA-Z0-9_-]+)[`'"]/g)];
const tabs = new Set(tabMatches.map(m => m[1] || m[2]));
console.log('Tabs used in conditional rendering:', Array.from(tabs));

// Find subtabs
const subtabMatches = [...code.matchAll(/N\s*===\s*[`'"]([a-zA-Z0-9_-]+)[`'"]/g)];
const subtabs = new Set(subtabMatches.map(m => m[1]));
console.log('Subtabs in detail modal:', Array.from(subtabs));

// Let's find sidebar navigation items array
const sideNavMatch = code.match(/\[\s*\{\s*id:\s*[`'"]dashboard[`'"][\s\S]{1,600}\]/);
if (sideNavMatch) {
  console.log('Sidebar nav array:', sideNavMatch[0]);
} else {
  // search for dashboard nav
  const idx = code.indexOf('id: `dashboard`');
  if (idx !== -1) {
    console.log('Found dashboard id:', code.slice(idx - 50, idx + 400));
  }
}
