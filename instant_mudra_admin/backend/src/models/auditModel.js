import pool from '../config/db.js';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatISTTime(dateVal) {
  if (!dateVal) return { formatted: '—', timeAgo: '—', dateGroup: 'Older', dateKey: '' };
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return { formatted: '—', timeAgo: '—', dateGroup: 'Older', dateKey: '' };

  const istOffset = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(d.getTime() + istOffset);
  const now = new Date();
  const nowIST = new Date(now.getTime() + istOffset);

  const day = String(istDate.getUTCDate()).padStart(2, '0');
  const month = MONTH_NAMES[istDate.getUTCMonth()];
  const year = istDate.getUTCFullYear();
  let hours = istDate.getUTCHours();
  const minutes = String(istDate.getUTCMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12 || 12;
  const hourStr = String(hours).padStart(2, '0');
  const formatted = `${day} ${month} ${year}, ${hourStr}:${minutes} ${ampm}`;

  const dateKey = `${year}-${String(istDate.getUTCMonth() + 1).padStart(2, '0')}-${day}`;

  const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
  let timeAgo = 'Just now';
  if (diffSec < 60) {
    timeAgo = `${Math.max(1, diffSec)}s ago`;
  } else if (diffSec < 3600) {
    timeAgo = `${Math.floor(diffSec / 60)}m ago`;
  } else if (diffSec < 86400) {
    timeAgo = `${Math.floor(diffSec / 3600)}h ago`;
  } else if (diffSec < 172800) {
    timeAgo = 'Yesterday';
  } else {
    timeAgo = `${Math.floor(diffSec / 86400)}d ago`;
  }

  const isToday = istDate.getUTCFullYear() === nowIST.getUTCFullYear() &&
                  istDate.getUTCMonth() === nowIST.getUTCMonth() &&
                  istDate.getUTCDate() === nowIST.getUTCDate();

  const yest = new Date(nowIST.getTime() - 24 * 60 * 60 * 1000);
  const isYesterday = istDate.getUTCFullYear() === yest.getUTCFullYear() &&
                      istDate.getUTCMonth() === yest.getUTCMonth() &&
                      istDate.getUTCDate() === yest.getUTCDate();

  let dateGroup = `${day} ${month} ${year}`;
  if (isToday) dateGroup = 'Today';
  else if (isYesterday) dateGroup = 'Yesterday';

  return { formatted, timeAgo, dateGroup, dateKey };
}

export const auditModel = {
  async getAllLogs({
    page = 1,
    limit = 100,
    search = '',
    action = 'all',
    role = 'all',
    officer = 'all',
    timeframe = 'all',
    startDate = '',
    endDate = ''
  } = {}) {
    const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    
    // Union panel_logs, credit_panel_logs, telecaller_panel_logs, and audit_logs
    let baseQuery = `
      FROM (
        SELECT 
          pl.id,
          pl.lead_id,
          COALESCE(l.user_id, 0) as user_id,
          pl.action,
          CASE 
            WHEN pl.panel_name = 'SANCTION' THEN 'SANCTION'
            WHEN pl.panel_user_id IN (221, 222, 284) OR pl.user_name IN ('Rajesh Mishra', 'Joti Jaipal', 'Sanction Officer', 'Sanction Head', 'Sanction Manager', 'Sanction Authority') THEN 'SANCTION'
            WHEN pl.action LIKE '%SANCTION%' OR pl.action LIKE '%VIDEO_KYC%' OR pl.action LIKE '%VIDEO KYC%' THEN 'SANCTION'
            ELSE pl.panel_name 
          END as role,
          COALESCE(pl.user_name, 'Staff Officer') as officer,
          REPLACE(COALESCE(pl.remarks, pl.details, pl.action), '[CREDIT]', '[SANCTION]') as detail,
          pl.details as raw_details,
          COALESCE(pl.new_status, 'COMPLETED') as status,
          pl.ip_address,
          pl.created_at,
          COALESCE(l.name, u.name) as customer_name,
          COALESCE(l.mobile, u.mobile_number) as mobile_number,
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', pl.lead_id)) as lead_number,
          l.application_no as application_number
        FROM panel_logs pl
        LEFT JOIN leads l ON pl.lead_id = l.id
        LEFT JOIN users u ON l.user_id = u.id

        UNION ALL

        SELECT 
          cpl.id + 100000 as id,
          cpl.lead_id,
          COALESCE(l.user_id, 0) as user_id,
          cpl.action,
          CASE 
            WHEN cpl.panel_user_id IN (221, 222, 284) OR cpl.user_name IN ('Rajesh Mishra', 'Joti Jaipal', 'Sanction Officer', 'Sanction Head', 'Sanction Manager', 'Sanction Authority') THEN 'SANCTION'
            WHEN cpl.action LIKE '%SANCTION%' OR cpl.action LIKE '%VIDEO_KYC%' OR cpl.action LIKE '%VIDEO KYC%' THEN 'SANCTION'
            ELSE 'CREDIT'
          END as role,
          COALESCE(cpl.user_name, 'Credit Officer') as officer,
          COALESCE(cpl.remarks, CONCAT('Approved ₹', COALESCE(cpl.approved_amount, 0), ', Risk: ', COALESCE(cpl.risk_grade, 'A'))) as detail,
          NULL as raw_details,
          COALESCE(cpl.new_status, 'COMPLETED') as status,
          cpl.ip_address,
          cpl.created_at,
          COALESCE(l.name, u.name) as customer_name,
          COALESCE(l.mobile, u.mobile_number) as mobile_number,
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', cpl.lead_id)) as lead_number,
          l.application_no as application_number
        FROM credit_panel_logs cpl
        LEFT JOIN leads l ON cpl.lead_id = l.id
        LEFT JOIN users u ON l.user_id = u.id

        UNION ALL

        SELECT 
          spl.id + 300000 as id,
          spl.lead_id,
          COALESCE(l.user_id, 0) as user_id,
          spl.action,
          'SANCTION' as role,
          COALESCE(spl.user_name, 'Sanction Officer') as officer,
          COALESCE(spl.remarks, spl.action) as detail,
          NULL as raw_details,
          COALESCE(spl.new_status, 'COMPLETED') as status,
          spl.ip_address,
          spl.created_at,
          COALESCE(l.name, u.name) as customer_name,
          COALESCE(l.mobile, u.mobile_number) as mobile_number,
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', spl.lead_id)) as lead_number,
          l.application_no as application_number
        FROM sanction_panel_logs spl
        LEFT JOIN leads l ON spl.lead_id = l.id
        LEFT JOIN users u ON l.user_id = u.id

        UNION ALL

        SELECT 
          tpl.id + 200000 as id,
          tpl.lead_id,
          COALESCE(l.user_id, 0) as user_id,
          tpl.action,
          'TELECALLER' as role,
          COALESCE(tpl.user_name, 'Telecaller Officer') as officer,
          COALESCE(tpl.remarks, tpl.call_disposition, 'Call Logged') as detail,
          NULL as raw_details,
          COALESCE(tpl.new_status, 'COMPLETED') as status,
          tpl.ip_address,
          tpl.created_at,
          COALESCE(l.name, u.name) as customer_name,
          COALESCE(l.mobile, u.mobile_number) as mobile_number,
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', tpl.lead_id)) as lead_number,
          l.application_no as application_number
        FROM telecaller_panel_logs tpl
        LEFT JOIN leads l ON tpl.lead_id = l.id
        LEFT JOIN users u ON l.user_id = u.id
      ) combined
      WHERE 1=1
    `;

    const params = [];

    if (search) {
      baseQuery += ` AND (
        combined.action LIKE ? 
        OR combined.detail LIKE ? 
        OR combined.officer LIKE ? 
        OR combined.role LIKE ? 
        OR combined.mobile_number LIKE ? 
        OR combined.lead_number LIKE ? 
        OR combined.application_number LIKE ? 
        OR combined.customer_name LIKE ?
      ) `;
      const s = `%${search}%`;
      params.push(s, s, s, s, s, s, s, s);
    }

    if (action && action !== 'all') {
      baseQuery += ` AND combined.action = ? `;
      params.push(action);
    }

    if (role && role !== 'all') {
      baseQuery += ` AND (combined.role LIKE ? OR combined.role = ?) `;
      params.push(`%${role}%`, role);
    }

    if (officer && officer !== 'all') {
      baseQuery += ` AND combined.officer = ? `;
      params.push(officer);
    }

    // Timeframe filter in IST
    if (timeframe && timeframe !== 'all' && timeframe !== 'custom') {
      if (timeframe === 'today') {
        baseQuery += ` AND DATE(combined.created_at) = CURDATE() `;
      } else if (timeframe === 'yesterday') {
        baseQuery += ` AND DATE(combined.created_at) = DATE_SUB(CURDATE(), INTERVAL 1 DAY) `;
      } else if (timeframe === 'this_week') {
        baseQuery += ` AND DATE(combined.created_at) >= DATE_SUB(CURDATE(), INTERVAL (WEEKDAY(CURDATE())) DAY) `;
      } else if (timeframe === 'this_month') {
        baseQuery += ` AND DATE_FORMAT(combined.created_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') `;
      }
    } else if (startDate || endDate) {
      if (startDate) {
        baseQuery += ` AND DATE(combined.created_at) >= ? `;
        params.push(startDate);
      }
      if (endDate) {
        baseQuery += ` AND DATE(combined.created_at) <= ? `;
        params.push(endDate);
      }
    }

    // Total matching records count
    const [countResult] = await pool.query(`SELECT COUNT(*) as total ${baseQuery}`, params);
    const totalCount = countResult[0]?.total || 0;

    // Fetch paginated rows
    const dataQuery = `
      SELECT combined.*
      ${baseQuery}
      ORDER BY combined.created_at DESC, combined.id DESC 
      LIMIT ? OFFSET ?
    `;

    const dataParams = [...params, parseInt(limit, 10), parseInt(offset, 10)];
    const [rows] = await pool.query(dataQuery, dataParams);

    // Global Stats
    const [todayCountRows] = await pool.query(`SELECT COUNT(*) as c FROM panel_logs WHERE DATE(created_at) = CURDATE()`);
    const [yesterdayCountRows] = await pool.query(`SELECT COUNT(*) as c FROM panel_logs WHERE DATE(created_at) = DATE_SUB(CURDATE(), INTERVAL 1 DAY)`);
    const [thisWeekCountRows] = await pool.query(`SELECT COUNT(*) as c FROM panel_logs WHERE DATE(created_at) >= DATE_SUB(CURDATE(), INTERVAL (WEEKDAY(CURDATE())) DAY)`);
    const [activeOfficersTodayRows] = await pool.query(`SELECT COUNT(DISTINCT user_name) as c FROM panel_logs WHERE DATE(created_at) = CURDATE() AND user_name IS NOT NULL`);
    const [totalLogsRows] = await pool.query('SELECT (SELECT COUNT(*) FROM panel_logs) + (SELECT COUNT(*) FROM credit_panel_logs) + (SELECT COUNT(*) FROM telecaller_panel_logs) + (SELECT COUNT(*) FROM sanction_panel_logs) as c');

    // Distinct actions and active officers
    const [actions] = await pool.query('SELECT DISTINCT action FROM panel_logs WHERE action IS NOT NULL AND action != "" ORDER BY action ASC LIMIT 30');
    const [officers] = await pool.query(`
      SELECT user_name as name, COUNT(*) as cnt 
      FROM panel_logs 
      WHERE user_name IS NOT NULL AND user_name != ''
      GROUP BY user_name 
      ORDER BY cnt DESC 
      LIMIT 25
    `);

    return {
      data: rows.map(r => {
        const timeMeta = formatISTTime(r.created_at);
        let meta = null;
        if (r.raw_details) {
          try {
            meta = typeof r.raw_details === 'string' ? JSON.parse(r.raw_details) : r.raw_details;
          } catch {}
        }

        const resolvedCustomerName = r.customer_name || meta?.customer_name || null;
        const resolvedMobile = r.mobile_number || meta?.customer_mobile || null;
        const resolvedUserId = (r.user_id && r.user_id !== 0) ? r.user_id : (meta?.customer_id || null);
        const targetLead = (r.lead_id && r.lead_id !== 0 && r.lead_number && !String(r.lead_number).includes('null'))
          ? r.lead_number
          : (r.lead_id && r.lead_id !== 0 ? `FL-LEAD-${r.lead_id}` : (meta?.customer_id ? `CUST-${meta.customer_id}` : (r.action === 'BULK_LEADS_DELETED' ? `${meta?.deleted_count || 20} Leads` : null)));
        const targetApp = r.application_number || (resolvedUserId ? `APP-${resolvedUserId}` : null);

        let targetLabel = 'System Operation';
        if (r.action === 'BULK_LEADS_DELETED' || r.lead_id === 0) {
          targetLabel = meta?.customer_name || `Batch Purge (${meta?.deleted_count || 20} Leads)`;
        } else if (resolvedCustomerName) {
          targetLabel = `${resolvedCustomerName} (${resolvedMobile || (resolvedUserId ? 'CUST-' + resolvedUserId : targetLead || 'Applicant')})`;
        } else if (resolvedMobile) {
          targetLabel = `Applicant ${resolvedMobile}`;
        } else if (targetLead) {
          targetLabel = targetLead;
        } else if (resolvedUserId) {
          targetLabel = `User #${resolvedUserId}`;
        }

        return {
          id: `LOG-${String(r.id).padStart(5, '0')}`,
          dbId: r.id,
          userId: resolvedUserId,
          leadId: targetLead,
          appId: targetApp,
          action: r.action,
          module: (r.role || 'OPERATIONS').toUpperCase(),
          target: targetLabel,
          customerName: resolvedCustomerName,
          mobileNumber: resolvedMobile,
          detail: r.detail,
          officer: r.officer,
          role: r.role,
          status: r.status || 'SUCCESS',
          ip: r.ip_address || '127.0.0.1',
          time: timeMeta.formatted,
          timeAgo: timeMeta.timeAgo,
          dateGroup: timeMeta.dateGroup,
          dateKey: timeMeta.dateKey,
          rawTime: r.created_at
        };
      }),
      stats: {
        today: todayCountRows[0]?.c || 0,
        yesterday: yesterdayCountRows[0]?.c || 0,
        thisWeek: thisWeekCountRows[0]?.c || 0,
        activeOfficersToday: activeOfficersTodayRows[0]?.c || 0,
        total: totalLogsRows[0]?.c || 0
      },
      actions: actions.map(a => a.action),
      officers: officers.map(o => o.name),
      total: totalCount,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    };
  },

  async getLogs(params = {}) {
    return this.getAllLogs(params);
  },

  async getSummary() {
    const res = await this.getAllLogs({ limit: 1 });
    return res.stats;
  },

  async getDistinctFilterOptions() {
    const res = await this.getAllLogs({ limit: 1 });
    return {
      actions: res.actions,
      officers: res.officers
    };
  }
};

export default auditModel;
