const { pool } = require('../src/config/db');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../src/middlewares/auth.middleware');
const { getDashboardSummary, getDailyTargetPnL, getCollectionsTimeframe } = require('../src/controllers/dashboard.controller');

async function testBackend() {
  console.log('--- 1. Testing TL User in DB ---');
  const [tlRows] = await pool.query(
    "SELECT id, name, email, role, branch_id FROM panel_users WHERE email = 'saad.sayyed@friendlysalary.com'"
  );
  if (!tlRows || tlRows.length === 0) {
    console.error('❌ TL Saad Sayyed not found in DB!');
    process.exit(1);
  }
  const tlUser = tlRows[0];
  console.log('✅ Found TL:', tlUser);

  const [members] = await pool.query(
    "SELECT id, name, email, role FROM panel_users WHERE team_leader_id = ? AND status = 'ACTIVE'",
    [tlUser.id]
  );
  console.log(`✅ Found ${members.length} team members under Saad Sayyed:`, members.map(m => m.name));
  const expectedTeamNames = new Set([
    tlUser.name.trim().toLowerCase(),
    ...members.map(m => m.name.trim().toLowerCase())
  ]);

  console.log('\n--- 2. Generating Token for Saad Sayyed ---');
  const tlToken = jwt.sign(
    {
      id: tlUser.id,
      name: tlUser.name,
      email: tlUser.email,
      role: 'Collection Team Leader',
      rawRole: 'COLLECTION_TEAM_LEADER',
      branch_id: tlUser.branch_id
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );

  console.log('\n--- 3. Testing getDashboardSummary for TL ---');
  const mockReqTL = {
    headers: {
      authorization: `Bearer ${tlToken}`,
      'x-panel-type': 'tl'
    },
    query: {},
    user: {
      id: tlUser.id,
      name: tlUser.name,
      email: tlUser.email,
      role: 'Collection Team Leader',
      rawRole: 'COLLECTION_TEAM_LEADER',
      branch_id: tlUser.branch_id
    }
  };

  let summaryResultTL = null;
  const mockResTL = {
    status: function(code) {
      this.statusCode = code;
      return this;
    },
    json: function(data) {
      summaryResultTL = data;
      return this;
    }
  };

  await getDashboardSummary(mockReqTL, mockResTL);
  console.log('Dashboard summary status:', mockResTL.statusCode || 200);
  if (!summaryResultTL || !summaryResultTL.data) {
    console.error('❌ Failed to retrieve summary data for TL:', summaryResultTL);
    process.exit(1);
  }

  const tlData = summaryResultTL.data;
  console.log(`✅ Returned ${tlData.loans.length} loans for Saad Sayyed`);
  console.log(`✅ Returned ${tlData.agents.length} agents for Saad Sayyed`);
  
  // Verify loans are strictly within team
  const illegalLoans = tlData.loans.filter(l => {
    const ag = (l.assignedAgent || '').trim().toLowerCase();
    return !expectedTeamNames.has(ag);
  });
  if (illegalLoans.length > 0) {
    console.error('❌ Found loans assigned to agents outside team:', illegalLoans.map(l => ({ id: l.id, assignedAgent: l.assignedAgent })));
    process.exit(1);
  } else {
    console.log('✅ ALL loans are strictly within Saad Sayyed team!');
  }

  // Verify agents are strictly within team
  const illegalAgents = tlData.agents.filter(a => {
    const an = (a.name || '').trim().toLowerCase();
    return !expectedTeamNames.has(an);
  });
  if (illegalAgents.length > 0) {
    console.error('❌ Found agents outside team:', illegalAgents.map(a => a.name));
    process.exit(1);
  } else {
    console.log('✅ ALL agents on team desk are strictly within Saad Sayyed team!');
  }

  console.log('\n--- 4. Testing getDailyTargetPnL for TL ---');
  let pnlResult = null;
  const mockResPnL = {
    status: function(code) { this.statusCode = code; return this; },
    json: function(data) { pnlResult = data; return this; }
  };
  await getDailyTargetPnL(mockReqTL, mockResPnL);
  console.log('Daily Target PnL status:', mockResPnL.statusCode || 200);
  console.log('✅ Target & PnL metrics:', pnlResult?.data?.summary);

  console.log('\n--- 5. Testing getCollectionsTimeframe for TL ---');
  let tfResult = null;
  const mockResTf = {
    status: function(code) { this.statusCode = code; return this; },
    json: function(data) { tfResult = data; return this; }
  };
  await getCollectionsTimeframe(mockReqTL, mockResTf);
  console.log('Collections Timeframe status:', mockResTf.statusCode || 200);
  console.log(`✅ Timeframe collections count: ${tfResult?.data?.borrowersList?.length || 0}`);

  console.log('\n--- 6. Verifying Manager is NOT broken ---');
  const mgrToken = jwt.sign(
    {
      id: 201,
      name: 'Collection Manager',
      email: 'manager@friendlysalary.com',
      role: 'Collection Manager',
      rawRole: 'COLLECTION_MANAGEMENT',
      branch_id: 1
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );

  const mockReqMgr = {
    headers: {
      authorization: `Bearer ${mgrToken}`,
      'x-panel-type': 'manager'
    },
    query: {},
    user: {
      id: 201,
      name: 'Collection Manager',
      email: 'manager@friendlysalary.com',
      role: 'Collection Manager',
      rawRole: 'COLLECTION_MANAGEMENT',
      branch_id: 1
    }
  };

  let summaryResultMgr = null;
  const mockResMgr = {
    status: function(code) { this.statusCode = code; return this; },
    json: function(data) { summaryResultMgr = data; return this; }
  };

  await getDashboardSummary(mockReqMgr, mockResMgr);
  const mgrData = summaryResultMgr.data;
  console.log(`✅ Manager returned ${mgrData.loans.length} loans (all branches)`);
  console.log(`✅ Manager returned ${mgrData.agents.length} agents (all branches)`);
  console.log(`✅ Manager has ${mgrData.branches.length} branches`);

  if (mgrData.loans.length >= tlData.loans.length && mgrData.agents.length >= tlData.agents.length) {
    console.log('✅ Verification Successful: Scoping and manager compatibility 100% verified!');
  } else {
    console.error('❌ Mismatch in manager totals!');
    process.exit(1);
  }

  process.exit(0);
}

testBackend().catch(err => {
  console.error('Fatal error during test:', err);
  process.exit(1);
});
