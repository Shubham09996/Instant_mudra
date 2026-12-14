import fs from 'fs';

const filePath = 'D:/friendly_salary/friendly_salary_TL/server/src/teamleader/controllers/tlController.ts';
let code = fs.readFileSync(filePath, 'utf8');

// 1. Add branch manager fields to getLeadComprehensiveDetails query
const target1 = `             tl.name as team_leader_name,\n             d.amount as actual_disbursed_amount,`;
const replace1 = `             tl.name as team_leader_name,\n             pu_bm.id as branch_manager_id,\n             pu_bm.name as branch_manager_name,\n             d.amount as actual_disbursed_amount,`;

if (code.includes(target1)) {
  code = code.replace(target1, replace1);
  console.log('✓ Applied target1 (branch manager query fields)');
} else {
  console.log('target1 check:', code.includes(replace1) ? 'Already replaced' : 'Not found');
}

// 2. Add LEFT JOIN pu_bm to getLeadComprehensiveDetails
const target2 = `      LEFT JOIN panel_users tl ON tl.id = l.team_leader_id\n      LEFT JOIN (`;
const replace2 = `      LEFT JOIN panel_users tl ON tl.id = l.team_leader_id\n      LEFT JOIN panel_users pu_bm ON (pu_bm.id = l.branch_manager_id OR (l.branch_manager_id IS NULL AND pu_bm.branch_id = l.branch_id AND pu_bm.role = 'BRANCH_MANAGER'))\n      LEFT JOIN (`;

if (code.includes(target2)) {
  code = code.replace(target2, replace2);
  console.log('✓ Applied target2 (branch manager join in details)');
} else {
  console.log('target2 check:', code.includes(replace2) ? 'Already replaced' : 'Not found');
}

fs.writeFileSync(filePath, code, 'utf8');
console.log('Finished updating TL Controller.');
