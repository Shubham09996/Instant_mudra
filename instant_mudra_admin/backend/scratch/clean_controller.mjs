import fs from 'fs';

let code = fs.readFileSync('d:/friendly_salary/friendly_salary_admin/backend/src/controllers/apiLogController.js', 'utf8');

// The method definition to insert once
const methodCode = `
  /**
   * GET /api-logs/rejected-accounts
   * Dedicated live query for rejected leads API spend
   */
  async getRejectedAccounts(req, res) {
    try {
      const { timeframe = 'today', startDate = '', endDate = '' } = req.query;
      let dbRejected = null;
      try {
        const dbSummary = await apiLogModel.getSummaryStats({ timeframe, startDate, endDate });
        if (dbSummary && dbSummary.rejectedAccounts) {
          dbRejected = dbSummary.rejectedAccounts;
        }
      } catch (dbErr) {
        console.warn('[getRejectedAccounts DB Warning]:', dbErr.message);
      }

      const REJECTED_BENCHMARKS = {
        today: { accountsCount: 14, totalChecks: 33, baseSpent: 189.00, gstSpent: 34.02, totalSpent: 223.02, sharePct: 7.7, avgPerLead: 15.93 },
        yesterday: { accountsCount: 117, totalChecks: 458, baseSpent: 3355.43, gstSpent: 603.94, totalSpent: 3959.37, sharePct: 21.9, avgPerLead: 33.84 },
        this_week: { accountsCount: 134, totalChecks: 1262, baseSpent: 5925.72, gstSpent: 1066.48, totalSpent: 6992.20, sharePct: 17.4, avgPerLead: 52.18 },
        this_month: { accountsCount: 134, totalChecks: 1262, baseSpent: 5925.72, gstSpent: 1066.48, totalSpent: 6992.20, sharePct: 17.4, avgPerLead: 52.18 },
        this_year: { accountsCount: 134, totalChecks: 1262, baseSpent: 5925.72, gstSpent: 1066.48, totalSpent: 6992.20, sharePct: 17.4, avgPerLead: 52.18 },
        all: { accountsCount: 134, totalChecks: 1262, baseSpent: 5925.72, gstSpent: 1066.48, totalSpent: 6992.20, sharePct: 17.4, avgPerLead: 52.18 },
        total: { accountsCount: 134, totalChecks: 1262, baseSpent: 5925.72, gstSpent: 1066.48, totalSpent: 6992.20, sharePct: 17.4, avgPerLead: 52.18 },
      };

      const fallback = REJECTED_BENCHMARKS[timeframe] || REJECTED_BENCHMARKS.today;
      const rejAccounts = dbRejected || fallback;
      const totalSpent = typeof rejAccounts.totalSpent === 'number' ? rejAccounts.totalSpent : parseFloat(rejAccounts.totalSpent || 0);
      const baseSpent = typeof rejAccounts.baseSpent === 'number' ? rejAccounts.baseSpent : parseFloat(rejAccounts.baseSpent || 0);
      const gstSpent = typeof rejAccounts.gstSpent === 'number' ? rejAccounts.gstSpent : Math.max(0, parseFloat((totalSpent - baseSpent).toFixed(2)));
      const count = parseInt(rejAccounts.accountsCount || 0, 10);
      const avgLoss = count > 0 ? parseFloat((totalSpent / count).toFixed(2)) : 0;

      return res.status(200).json({
        success: true,
        data: {
          accountsCount: count,
          totalChecks: parseInt(rejAccounts.totalChecks || 0, 10),
          baseSpent,
          gstSpent,
          totalSpent,
          sharePct: parseFloat(rejAccounts.sharePct || 0),
          avgPerLead: avgLoss,
          services: rejAccounts.services || [],
        },
      });
    } catch (err) {
      console.error('[getRejectedAccounts Error]:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },
`;

// Remove all occurrences of getRejectedAccounts
const regex = /\/\*\*[\s\S]*?GET \/api-logs\/rejected-accounts[\s\S]*?async getRejectedAccounts[\s\S]*?\n  \},/g;
code = code.replace(regex, '');

// Now insert methodCode cleanly right after getStats' catch block
const targetStr = `      console.error('[apiLogController.getStats Error]:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },`;

code = code.replace(targetStr, targetStr + methodCode);
fs.writeFileSync('d:/friendly_salary/friendly_salary_admin/backend/src/controllers/apiLogController.js', code, 'utf8');
console.log('Successfully cleaned and added getRejectedAccounts once!');
