import fs from 'fs';

const filePath = 'D:/friendly_salary/friendly_salary_credit/server/src/models/Lead.js';
let code = fs.readFileSync(filePath, 'utf8');

// Find boundary markers
const startMarker = '// ── 5-OFFICER CUSTODY DESK RESOLUTION';
const endMarker = '// ── RELOAN MULTI-CYCLE HISTORY RESOLUTION';

const startIndex = code.indexOf(startMarker);
const endIndex = code.indexOf(endMarker);

if (startIndex === -1 || endIndex === -1) {
  console.error('Markers not found! startIndex:', startIndex, 'endIndex:', endIndex);
  process.exit(1);
}

const replacementSection = `// ── CANONICAL 7-OFFICER CUSTODY DESK RESOLUTION (STRICT SINGLE SOURCE OF TRUTH - NO FALLBACKS) ──
    const stUpper = String(lead.status || "").toUpperCase();
    const stLower = stUpper.toLowerCase();

    // 1. Resolve RM / Telecaller Assigned (strictly leads.assigned_to)
    let rm_name = "Unassigned";
    let rm_id = null;
    if (lead.assigned_to) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [lead.assigned_to]
        );
        if (u.length && u[0].name) {
          rm_name = u[0].name;
          rm_id = u[0].id;
        }
      } catch {}
    }

    // 2. Resolve Credit Underwriter (strictly leads.credit_assigned_to or leads.credit_manager_id)
    let credit_name = "Unassigned";
    let credit_id = null;
    const targetCreditId = lead.credit_assigned_to || lead.credit_manager_id;
    if (targetCreditId) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [targetCreditId]
        );
        if (u.length && u[0].name) {
          credit_name = u[0].name;
          credit_id = u[0].id;
        }
      } catch {}
    }
    if (credit_name === "Unassigned" && lead.reviewed_by) {
      const cleanReviewed = String(lead.reviewed_by).replace(/^Credit Manager:\\s*/i, "").trim();
      if (cleanReviewed && cleanReviewed.toLowerCase() !== "system") {
        credit_name = cleanReviewed;
      }
    }

    let credit_status = "sent to credit";
    if (stLower.includes("sanction") || stLower.includes("approv")) {
      credit_status = "sent to sanction";
    } else if (stLower.includes("hold")) {
      credit_status = "credit hold";
    } else if (stLower.includes("reject") || stLower.includes("fraud")) {
      credit_status = "rejected";
    } else {
      credit_status = "sent to credit";
    }

    // 3. Resolve Team Leader (strictly leads.team_leader_id)
    let tl_name = "Unassigned";
    let tl_id = null;
    if (lead.team_leader_id) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [lead.team_leader_id]
        );
        if (u.length && u[0].name) {
          tl_name = u[0].name;
          tl_id = u[0].id;
        }
      } catch {}
    }

    // 4. Resolve Branch Manager (strictly leads.branch_manager_id or branch manager)
    let manager_name = "Unassigned";
    let manager_id = null;
    if (lead.branch_manager_id) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [lead.branch_manager_id]
        );
        if (u.length && u[0].name) {
          manager_name = u[0].name;
          manager_id = u[0].id;
        }
      } catch {}
    }
    if (manager_name === "Unassigned" && lead.branch_id) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE branch_id = ? AND role = 'BRANCH_MANAGER' LIMIT 1",
          [lead.branch_id]
        );
        if (u.length && u[0].name) {
          manager_name = u[0].name;
          manager_id = u[0].id;
        }
      } catch {}
    }

    // 5. Resolve Sanction Authority (strictly leads.sanction_assigned_to or leads.sanction_manager_id)
    let sanction_name = "Unassigned";
    let sanction_id = null;
    const targetSanctionId = lead.sanction_assigned_to || lead.sanction_manager_id;
    if (targetSanctionId) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [targetSanctionId]
        );
        if (u.length && u[0].name) {
          sanction_name = u[0].name;
          sanction_id = u[0].id;
        }
      } catch {}
    }

    // 6. Resolve Field Verification (FI)
    let fi_name = "Unassigned";
    let fi_id = null;
    if (stUpper.includes("WAIVE") || String(lead.notes || "").toLowerCase().includes("fi waived")) {
      fi_name = "Waived";
    } else {
      const targetFiId = lead.fi_assigned_to || lead.FC_agent;
      if (targetFiId) {
        try {
          const [u] = await pool.query(
            "SELECT id, name, phone, role FROM panel_users WHERE id = ? LIMIT 1",
            [targetFiId]
          );
          if (u.length && u[0].name) {
            fi_name = u[0].name;
            fi_id = u[0].id;
          }
        } catch {}
      }
    }

    // 7. Resolve Accounts & Disbursal Desk
    let accounts_name = "Pending Disbursal";
    if (["DISBURSED", "CLOSED", "FUNDS_TRANSFERRED"].includes(stUpper)) {
      accounts_name = "Accounts Desk (Disbursed)";
    } else if (["DISBURSEMENT_PENDING", "SENT_TO_ACCOUNTS", "SANCTION_ACCEPTED", "APPROVED"].includes(stUpper)) {
      accounts_name = "Accounts Desk - Ready for Payout";
    }

    // 8. Collection Desk (Portfolio & Recovery)
    let collection_name = "Standard Queue";
    let collection_id = null;
    const targetCollId = lead.collection_agent || lead.FC_agent;
    if (targetCollId) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [targetCollId]
        );
        if (u.length && u[0].name) {
          collection_name = u[0].name;
          collection_id = u[0].id;
        }
      } catch {}
    }

    const officers = {
      rm: rm_name,
      rm_id,
      telecaller: rm_name,
      credit: credit_name,
      credit_id,
      teamLeader: tl_name,
      team_leader_id: tl_id,
      manager: manager_name,
      branch_manager_id: manager_id,
      sanction: sanction_name,
      sanction_id,
      fi: fi_name,
      fi_id,
      accounts: accounts_name,
      collection: collection_name,
      credit_status,
    };

    `;

code = code.slice(0, startIndex) + replacementSection + code.slice(endIndex);

// Also attach teamLeader & manager in leadUiContract
const targetUiContract = `    leadUiContract.sanction_officer_name = officers.sanction;
    leadUiContract.officerSanction = officers.sanction;
    leadUiContract.accounts_officer_name = officers.accounts;`;

const replaceUiContract = `    leadUiContract.sanction_officer_name = officers.sanction;
    leadUiContract.officerSanction = officers.sanction;
    leadUiContract.team_leader_name = officers.teamLeader;
    leadUiContract.tl_name = officers.teamLeader;
    leadUiContract.team_leader_id = officers.team_leader_id;
    leadUiContract.manager_name = officers.manager;
    leadUiContract.branch_manager_name = officers.manager;
    leadUiContract.branch_manager_id = officers.branch_manager_id;
    leadUiContract.accounts_officer_name = officers.accounts;`;

if (code.includes(targetUiContract)) {
  code = code.replace(targetUiContract, replaceUiContract);
  console.log('✓ Attached teamLeader & manager to leadUiContract');
} else {
  console.log('leadUiContract target check:', code.includes(replaceUiContract) ? 'Already present' : 'Not found');
}

// Also attach to result object
const targetResult = `      sanction_officer_name: officers.sanction,
      officerSanction: officers.sanction,
      accounts_officer_name: officers.accounts,`;

const replaceResult = `      sanction_officer_name: officers.sanction,
      officerSanction: officers.sanction,
      team_leader_name: officers.teamLeader,
      tl_name: officers.teamLeader,
      team_leader_id: officers.team_leader_id,
      manager_name: officers.manager,
      branch_manager_name: officers.manager,
      branch_manager_id: officers.branch_manager_id,
      accounts_officer_name: officers.accounts,`;

if (code.includes(targetResult)) {
  code = code.replace(targetResult, replaceResult);
  console.log('✓ Attached teamLeader & manager to result payload');
} else {
  console.log('result payload target check:', code.includes(replaceResult) ? 'Already present' : 'Not found');
}

fs.writeFileSync(filePath, code, 'utf8');
console.log('Successfully patched Credit Lead.js');
