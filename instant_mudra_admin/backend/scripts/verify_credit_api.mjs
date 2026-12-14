import dotenv from 'dotenv';
dotenv.config({ path: './.env' });
import staffModel from '../src/models/staffModel.js';

async function main() {
  const data = await staffModel.getCreditCommandCenter();
  console.log('=== VERIFYING getCreditCommandCenter OUTPUT ===');
  console.log('Total Queue Length:', data.queue.length);
  console.log('Roster:');
  for (const r of data.roster) {
    console.log(`- ${r.name} (${r.id}): Assigned=${r.assigned}, Closed=${r.closed}, Pending=${r.pending}`);
  }
  const totalRosterAssigned = data.roster.reduce((acc, r) => acc + r.assigned, 0);
  console.log('Total Roster Assigned:', totalRosterAssigned);
  console.log('Matches Queue?:', data.queue.length === totalRosterAssigned);
  process.exit(0);
}

main();
