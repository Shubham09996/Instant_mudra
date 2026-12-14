import staffModel from '../src/models/staffModel.js';

async function test() {
  const data = await staffModel.getFcuCommandCenter();
  console.log('FCU Roster:', data.roster);
  console.log('FCU Summary:', data.summary);
  console.log('FCU LeadMetrics:', data.leadMetrics);
  console.log('FCU Total Queue:', data.queue.length);
  process.exit(0);
}

test().catch(console.error);
