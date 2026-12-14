import fs from 'fs';

const code = fs.readFileSync('d:/friendly_salary/friendly_salary_admin/frontend/src/components/common/DashboardDrilldownModal.tsx', 'utf8');

const lines = code.split('\n');
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (line.includes('<thead>') || line.includes('metric ===')) {
    console.log(`${i+1}: ${line.trim()}`);
  }
}
