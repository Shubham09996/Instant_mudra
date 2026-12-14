import { LeadModel } from "../src/models/Lead.js";
import { pool, testConnection } from "../src/config/db.js";

async function main() {
  await testConnection();
  try {
    const res = await LeadModel.executeLeadAction({
      leadId: 573,
      dbId: 573,
      panelUserId: 39,
      userName: "Tejas Sarang",
      userRole: "CREDIT",
      action: "HOLD",
      remarks: "Test hold action",
    });
    console.log("Execute lead action success:", res);
  } catch (err) {
    console.error("Execute lead action error:", err);
  }
  process.exit(0);
}

main();
