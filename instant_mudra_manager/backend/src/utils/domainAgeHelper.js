import pool from '../config/db.js';

const BHARAT_API_URL = 'https://brown-goldfish-546701.hostingersite.com/dosvak/domain-age';
const BHARAT_CREDENTIALS = {
  api_id: process.env.BHARAT_API_ID || process.env.GATEWAY_API_ID || '',
  api_key: process.env.BHARAT_API_KEY || process.env.GATEWAY_API_KEY || '',
  token_id: process.env.BHARAT_TOKEN_ID || process.env.GATEWAY_TOKEN_ID || ''
};

const PUBLIC_EMAIL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com',
  'icloud.com', 'mail.com', 'rediffmail.com', 'zoho.com',
  'gmail.con', 'company.con'
]);

/**
 * Extracts normalized domain from email
 * @param {string} email 
 * @returns {string|null}
 */
export function getDomainFromEmail(email) {
  if (!email || typeof email !== 'string') return null;
  const parts = email.trim().toLowerCase().split('@');
  if (parts.length < 2) return null;
  const domain = parts[1].trim();
  return domain && domain.includes('.') ? domain : null;
}

/**
 * Formats domain age directly from API results into human-readable string
 * e.g., "1.3 Yrs (Est. 2025)", "28.4 Yrs (Est. 1998)", "11 Mo (Est. 2025)"
 * @param {number|string} ageYears 
 * @param {string} [creationDate] 
 * @returns {string}
 */
export function formatDomainAge(ageYears, creationDate) {
  if (ageYears === null || ageYears === undefined || ageYears === '') {
    return 'Domain Age Pending';
  }
  const years = parseFloat(ageYears);
  if (isNaN(years)) return 'Domain Age Pending';

  let estYear = null;
  if (creationDate) {
    try {
      const d = new Date(creationDate);
      if (!isNaN(d.getTime())) {
        estYear = d.getFullYear();
      }
    } catch {}
  }

  let formatted = '';
  if (years >= 10) {
    const floorYears = Math.floor(years);
    formatted = `${floorYears}+ Yrs${estYear ? ` (Est. ${estYear})` : ''}`;
  } else if (years >= 1) {
    formatted = `${Number(years.toFixed(1))} Yrs${estYear ? ` (Est. ${estYear})` : ''}`;
  } else {
    const months = Math.max(1, Math.round(years * 12));
    formatted = `${months} Mo${estYear ? ` (Est. ${estYear})` : ''}`;
  }

  return formatted;
}

/**
 * Loads real domain age results directly from MySQL api_logs
 * @param {object} [dbPool]
 * @returns {Promise<{ domainMap: Map<string, object>, userDomainMap: Map<number, object> }>}
 */
export async function loadDomainAgeMap(dbPool = pool) {
  const domainMap = new Map();
  const userDomainMap = new Map();

  try {
    const [logs] = await dbPool.query(`
      SELECT id, user_id, lead_id, request_payload, response_payload, created_at 
      FROM api_logs 
      WHERE api_name LIKE '%Domain%' OR request_payload LIKE '%"domain":%'
      ORDER BY id ASC
    `);

    for (const log of logs) {
      let domain = null;
      let ageYears = null;
      let ageDays = null;
      let creationDate = null;

      try {
        const req = typeof log.request_payload === 'string' ? JSON.parse(log.request_payload) : log.request_payload;
        if (req && req.domain) {
          domain = String(req.domain).toLowerCase().trim();
        }
      } catch {}

      try {
        const res = typeof log.response_payload === 'string' ? JSON.parse(log.response_payload) : log.response_payload;
        if (res) {
          if (!domain) {
            domain = String(res.data?.domain || res.domain || '').toLowerCase().trim();
          }
          ageYears = res.data?.age_years !== undefined ? res.data?.age_years : res.age_years;
          ageDays = res.data?.age_days !== undefined ? res.data?.age_days : res.age_days;
          creationDate = res.data?.creation_date || res.creation_date;
        }
      } catch {}

      if (domain || ageYears !== null) {
        const parsedYears = ageYears !== null && ageYears !== undefined ? parseFloat(ageYears) : null;
        if (parsedYears !== null && !isNaN(parsedYears)) {
          const entry = {
            logId: log.id,
            domain: domain || null,
            ageYears: parsedYears,
            ageDays: ageDays !== null && !isNaN(Number(ageDays)) ? Number(ageDays) : null,
            creationDate: creationDate || null,
            formattedAge: formatDomainAge(parsedYears, creationDate),
            status: 'SUCCESS'
          };

          if (domain) {
            domainMap.set(domain, entry);
          }
          if (log.user_id) {
            userDomainMap.set(Number(log.user_id), entry);
          }
        }
      }
    }
  } catch (err) {
    console.error('[DomainAgeHelper] Error loading domain age from api_logs:', err.message);
  }

  return { domainMap, userDomainMap };
}

/**
 * Calls Bharat API Cloud live to get domain age and logs the real response to api_logs
 * @param {string} domain 
 * @param {number|null} userId 
 * @param {string|null} leadId 
 * @param {object} [dbPool] 
 * @returns {Promise<object|null>}
 */
export async function fetchLiveDomainAge(domain, userId = null, leadId = null, dbPool = pool) {
  if (!domain || typeof domain !== 'string') return null;
  const clean = domain.toLowerCase().trim();
  if (PUBLIC_EMAIL_DOMAINS.has(clean)) return null;

  try {
    const leadRef = leadId || (userId ? `LEAD-${userId}` : undefined);
    const payload = {
      ...BHARAT_CREDENTIALS,
      domain: clean,
      ...(leadRef ? { client_ref_num: String(leadRef) } : {})
    };

    const startTime = Date.now();
    const res = await fetch(BHARAT_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const executionTimeMs = Date.now() - startTime;
    const data = await res.json();

    const ageYears = data?.data?.age_years !== undefined ? data.data.age_years : data?.age_years;
    const creationDate = data?.data?.creation_date || data?.creation_date;
    const ageDays = data?.data?.age_days !== undefined ? data.data.age_days : data?.age_days;

    const parsedYears = ageYears !== null && ageYears !== undefined ? parseFloat(ageYears) : null;
    const isSuccess = data?.status === 'success' || data?.result_code === 101;

    // Log the real Bharat API transaction into api_logs
    const dbLeadRef = leadRef || (userId ? `LEAD-${userId}` : 'SYSTEM');
    try {
      await dbPool.query(`
        INSERT INTO api_logs (
          request_id, module_stage, api_category, api_name, service_provider,
          user_id, lead_id, caller_name, caller_role, caller_ip,
          http_method, endpoint_url, request_payload, response_payload,
          response_status_code, status, base_cost, unit_cost, execution_time_ms, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
      `, [
        `REQ-API-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
        'TELECALLER',
        'FRAUD_CHECK',
        'Domain Age Checker',
        'Bharat API Cloud',
        userId || null,
        dbLeadRef,
        'System / Credit Desk',
        'SYSTEM',
        '127.0.0.1',
        'POST',
        BHARAT_API_URL,
        JSON.stringify(payload),
        JSON.stringify(data),
        res.status || 200,
        isSuccess ? 'SUCCESS' : 'FAILED',
        2.00,
        2.36,
        executionTimeMs
      ]);
    } catch (dbErr) {
      console.warn('[DomainAgeHelper] Failed to persist api_log for domain', clean, dbErr.message);
    }

    if (parsedYears !== null && !isNaN(parsedYears)) {
      return {
        domain: clean,
        ageYears: parsedYears,
        ageDays: ageDays !== null && !isNaN(Number(ageDays)) ? Number(ageDays) : null,
        creationDate: creationDate || null,
        formattedAge: formatDomainAge(parsedYears, creationDate),
        status: 'SUCCESS'
      };
    }
  } catch (err) {
    console.error('[DomainAgeHelper] Error fetching live domain age from Bharat API:', err.message);
  }

  return null;
}

/**
 * Resolves domain info for a customer directly from API data
 * @param {string} officialEmail 
 * @param {number} userId 
 * @param {Map<string, object>} domainMap 
 * @param {Map<number, object>} userDomainMap 
 * @returns {object}
 */
export function resolveCustomerDomainInfo(officialEmail, userId, domainMap, userDomainMap) {
  const domain = getDomainFromEmail(officialEmail);
  let info = null;

  if (domain && domainMap?.has(domain)) {
    info = domainMap.get(domain);
  } else if (userId && userDomainMap?.has(Number(userId))) {
    info = userDomainMap.get(Number(userId));
  }

  const cleanDomain = domain || info?.domain || null;
  const isPersonal = cleanDomain && PUBLIC_EMAIL_DOMAINS.has(cleanDomain);

  const ageYears = info?.ageYears ?? null;
  const creationDate = info?.creationDate ?? null;
  const formattedAge = info?.formattedAge || (ageYears !== null ? formatDomainAge(ageYears, creationDate) : null);

  let finalDisplayAge = '—';
  if (formattedAge) {
    finalDisplayAge = formattedAge;
  } else if (isPersonal) {
    finalDisplayAge = 'Personal Email (Non-Corporate)';
  } else if (cleanDomain) {
    finalDisplayAge = 'Domain Age Pending';
  }

  return {
    officialEmail: officialEmail || null,
    professionalEmail: officialEmail || null,
    emailDomain: cleanDomain,
    domainAge: finalDisplayAge,
    domainAgeYears: ageYears,
    domainCreationDate: creationDate
  };
}
