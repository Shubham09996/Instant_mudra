import fs from 'fs';

const filePath = 'D:/friendly_salary/friendly_salary_front_RM/server/src/telecaller/controllers/telecallerSubController.js';
let content = fs.readFileSync(filePath, 'utf8');

const target = `        // Insert into telecaller_panel_logs`;

const addition = `        // Insert into lead_assignment_history
        try {
            await db_1.default.query(
                \`INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by, assigned_by_name, reason, remarks)
                 VALUES (?, 'TELECALLER', ?, ?, ?, ?, ?, ?)\`,
                [
                    lead.id,
                    targetUser.id,
                    targetUser.name,
                    assignedBy,
                    assignedByName,
                    remarks || 'RM reassignment',
                    assignmentNote
                ]
            );
        } catch (_) {}

`;

const normTarget = target.replace(/\r\n/g, '\n');
const normContent = content.replace(/\r\n/g, '\n');

if (normContent.includes(normTarget)) {
  content = normContent.replace(normTarget, addition + target);
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Successfully patched telecallerSubController.js');
} else {
  console.error('Target not found in telecallerSubController.js');
}
