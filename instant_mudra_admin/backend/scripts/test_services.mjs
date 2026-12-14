import { staffModel } from '../src/models/staffModel.js';
import { dashboardModel } from '../src/models/dashboardModel.js';

async function testServices() {
  console.log('=== 1. FCU Command Center ===');
  const fcu = await staffModel.getFcuCommandCenter();
  console.log('FCU Roster:', fcu.roster);
  console.log('FCU Summary:', fcu.summary);
  console.log('FCU Queue Total:', fcu.queue.length);

  console.log('=== 2. Telecaller Command Center ===');
  const tc = await staffModel.getTelecallerCommandCenter();
  console.log('TC Roster:', tc.roster);
  console.log('TC Summary:', tc.summary);
  console.log('TC Queue Total:', tc.queue.length);

  console.log('=== 3. Credit Command Center ===');
  const cr = await staffModel.getCreditCommandCenter();
  console.log('CR Roster:', cr.roster);
  console.log('CR Summary:', cr.summary);
  console.log('CR Queue Total:', cr.queue.length);

  console.log('=== 4. Field Command Center ===');
  const fi = await staffModel.getFieldCommandCenter();
  console.log('Field Roster:', fi.roster);
  console.log('Field Summary:', fi.summary);
  console.log('Field Queue Total:', fi.queue.length);

  console.log('=== 5. All Staff ===');
  const staff = await staffModel.getAllEmployees();
  console.log('Staff count by panel:');
  const byPanel = {};
  staff.forEach(s => {
    byPanel[s.panel] = (byPanel[s.panel] || []).concat({ name: s.name, cases: s.cases, closed: s.closed, perf: s.perf });
  });
  console.log(JSON.stringify(byPanel, null, 2));

  console.log('=== 6. Dashboard KPIs ===');
  const dash = await dashboardModel.getDashboardData();
  console.log('Dashboard KPIs:', dash.kpis);

  process.exit(0);
}

testServices().catch(e => {
  console.error(e);
  process.exit(1);
});
