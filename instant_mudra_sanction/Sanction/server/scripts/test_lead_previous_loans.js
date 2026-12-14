const { getLeadById } = require('../creditManagement/controllers/extractedLeads');

async function test() {
  const req = {
    params: { id: 'LEAD-918560' },
    originalUrl: '/api/credit-management/leads/LEAD-918560',
    query: {},
    headers: {}
  };
  const res = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      const lead = data.data || data.lead || data;
      console.log("=== previous_loans ===");
      console.log(JSON.stringify(lead.previous_loans, null, 2));
      console.log("=== requested_amount / approved_amount ===");
      console.log("lead.requested_amount:", lead.requested_amount);
      console.log("lead.approved_amount:", lead.approved_amount);
      console.log("lead.loan_amount:", lead.loan_amount);
      console.log("lead.tenure_days:", lead.tenure_days);
      console.log("=== previous_cam ===");
      console.log(JSON.stringify(lead.previous_cam, null, 2));
      console.log("=== reloan_record ===");
      console.log(JSON.stringify(lead.reloan_record, null, 2));
      process.exit(0);
    }
  };

  try {
    await getLeadById(req, res);
  } catch (err) {
    console.error("Error:", err);
  }
}

test();
