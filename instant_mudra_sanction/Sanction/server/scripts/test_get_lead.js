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
      console.log("Status Code:", this.statusCode || 200);
      console.log("Success:", data.success || data.status);
      const lead = data.data || data.lead || data;
      console.log("Lead summary:", {
        id: lead.id,
        lead_number: lead.lead_number,
        name: lead.name,
        full_name: lead.full_name,
        father_name: lead.father_name,
        mother_name: lead.mother_name,
        pan_number: lead.pan_number,
        aadhaar_number: lead.aadhaar_number,
        mobile: lead.mobile,
        primary_bank_name: lead.primary_bank_name,
        bank_name: lead.bank_name,
        bank_account_number: lead.bank_account_number,
        is_reloan: lead.is_reloan,
        reloan_cycle: lead.reloan_cycle,
        bsa_file_name: lead.bsa_file_name,
        statement_analyzed: lead.statement_analyzed,
        bsa_status: lead.bsa_status,
        has_bsa_metrics: Boolean(lead.bsa_metrics),
        has_brs_data: Boolean(lead.brs_data),
        has_fiu_data: Boolean(lead.fiu_data),
        fresh_references: lead.fresh_references,
        reloan_references: lead.reloan_references
      });
      process.exit(0);
    }
  };

  try {
    await getLeadById(req, res);
  } catch (err) {
    console.error("Error:", err);
    process.exit(1);
  }
}

test();
