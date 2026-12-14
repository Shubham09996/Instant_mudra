import { LeadModel } from "../src/models/Lead.js";
import { pool, testConnection } from "../src/config/db.js";

async function main() {
  await testConnection();
  const mockOfficer = { id: 39, name: "Tejas Sarang", email: "tejas.sarang@friendlysalary.com", role: "CREDIT" };

  const summary = await LeadModel.getDashboardSummary("This Month", mockOfficer);
  console.log("Dashboard tabCounts:", summary.tabCounts);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
