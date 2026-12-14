import pool from '../config/db.js';

const BHARAT_API_URL = 'https://brown-goldfish-546701.hostingersite.com/dosvak/domain-age';
const BHARAT_CREDENTIALS = {
  api_id: process.env.BHARAT_API_ID || process.env.GATEWAY_API_ID || 'APIDDBCA70',
  api_key: process.env.BHARAT_API_KEY || process.env.GATEWAY_API_KEY || '6d35e61b-e81b-4853-a92d-11a2e6dc21b4',
  token_id: process.env.BHARAT_TOKEN_ID || process.env.GATEWAY_TOKEN_ID || 'D9GfSaT7IUTQ41t8vVXfFnGXLIHlrVOf'
};

const PUBLIC_EMAIL_DOMAINS = new Set([
  'gmail.com', 'gmail.co', 'gmail.c', 'gmail.cm', 'gmail.om', 'gmail.con', 'gmai.com', 'gamil.com',
  'yahoo.com', 'yahoo.co', 'yahoo.in', 'yahoo.co.in', 'ymail.com',
  'hotmail.com', 'hotmail.co', 'outlook.com', 'outlook.co', 'live.com', 'msn.com',
  'icloud.com', 'me.com', 'mail.com', 'rediffmail.com', 'rediffmail.co', 'zoho.com',
  'aol.com', 'protonmail.com', 'proton.me'
]);

const PLACEHOLDER_DOMAINS = new Set([
  'company.com', 'company.con', 'example.com', 'test.com', 'demo.com', 'na.com', 'none.com', 'abc.com'
]);

const MULTI_PART_TLDS = new Set([
  'co.in', 'org.in', 'net.in', 'edu.in', 'ac.in', 'gov.in', 'res.in', 'firm.in', 'gen.in', 'ind.in',
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk',
  'com.au', 'net.au', 'org.au', 'edu.au',
  'co.jp', 'com.sg', 'com.my', 'co.nz', 'com.br', 'co.za'
]);

const KNOWN_RDAP_SERVERS = {
  com: 'https://rdap.verisign.com/com/v1/',
  net: 'https://rdap.verisign.com/net/v1/',
  org: 'https://rdap.publicinterestregistry.org/rdap/',
  in: 'https://rdap.nixiregistry.in/rdap/',
  io: 'https://rdap.identitydigital.services/rdap/',
  info: 'https://rdap.identitydigital.services/rdap/',
  co: 'https://rdap.nic.co/',
  ai: 'https://rdap.identitydigital.services/rdap/',
  edu: 'https://rdap.educause.edu/',
  au: 'https://rdap.auda.org.au/'
};

let ianaBootstrapPromise = null;
let ianaTldMap = null;
const runtimeDomainCache = new Map();
const RUNTIME_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

async function getRdapBaseForDomain(domain) {
  const tld = domain.split('.').pop()?.toLowerCase();
  if (!tld) return null;
  if (KNOWN_RDAP_SERVERS[tld]) return KNOWN_RDAP_SERVERS[tld];

  if (!ianaTldMap) {
    if (!ianaBootstrapPromise) {
      ianaBootstrapPromise = fetch('https://data.iana.org/rdap/dns.json', {
        headers: { 'User-Agent': 'FriendlySalary-Admin/1.0' },
        signal: AbortSignal.timeout(4000)
      })
        .then(r => (r.ok ? r.json() : null))
        .then(json => {
          const map = new Map();
          for (const [tlds, urls] of json?.services || []) {
            if (!Array.isArray(tlds) || !Array.isArray(urls) || !urls[0]) continue;
            const base = urls[0].endsWith('/') ? urls[0] : `${urls[0]}/`;
            for (const t of tlds) {
              map.set(String(t).toLowerCase(), base);
            }
          }
          ianaTldMap = map;
          return map;
        })
        .catch(() => null);
    }
    await ianaBootstrapPromise;
  }

  return ianaTldMap?.get(tld) || null;
}

/**
 * Extracts normalized domain from email
 * @param {string} email 
 * @returns {string|null}
 */
export function getDomainFromEmail(email) {
  if (!email || typeof email !== 'string') return null;
  const trimmed = email.trim().toLowerCase();
  if (!trimmed.includes('@')) return null;
  const parts = trimmed.split('@');
  if (parts.length < 2) return null;
  const domain = parts[parts.length - 1].trim().replace(/[>,;]+$/, '');
  return domain && domain.includes('.') ? domain : null;
}

export function isValidDomainFormat(domain) {
  if (!domain || typeof domain !== 'string') return false;
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain) &&
    /[a-z]{2,}$/.test(domain.split('.').pop() || '');
}

/**
 * Normalizes subdomains like in.ey.com -> ey.com or cb.amrita.edu -> amrita.edu
 * while keeping multi-part TLDs like zoehealthcare.co.in -> zoehealthcare.co.in
 */
export function getRegistrableDomain(domain) {
  if (!domain || !isValidDomainFormat(domain)) return domain;
  const parts = domain.toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  if (MULTI_PART_TLDS.has(lastTwo)) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
}

/**
 * Formats domain age directly from API results into human-readable string
 * e.g., "1.3 Yrs (Est. 2025)", "28+ Yrs (Est. 1998)", "11 Mo (Est. 2025)"
 * @param {number|string} ageYears 
 * @param {string} [creationDate] 
 * @returns {string}
 */
export function formatDomainAge(ageYears, creationDate) {
  if (ageYears === null || ageYears === undefined || ageYears === '') {
    return 'Domain Age Pending';
  }
  const years = parseFloat(ageYears);
  if (isNaN(years) || years < 0) return 'Domain Age Pending';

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

function buildEntryFromCreationDate(domain, creationDate, logId = null) {
  if (!creationDate) return null;
  const created = new Date(creationDate);
  if (isNaN(created.getTime())) return null;
  const ageDays = Math.max(0, Math.floor((Date.now() - created.getTime()) / (1000 * 60 * 60 * 24)));
  const ageYears = Math.round((ageDays / 365.25) * 10) / 10;
  return {
    logId,
    domain,
    ageYears,
    ageDays,
    creationDate: created.toISOString(),
    formattedAge: formatDomainAge(ageYears, created.toISOString()),
    status: 'SUCCESS'
  };
}

/**
 * Loads real domain age results directly from MySQL api_logs + in-memory cache
 * @param {object} [dbPool]
 * @returns {Promise<{ domainMap: Map<string, object>, userDomainMap: Map<number, object> }>}
 */
export async function loadDomainAgeMap(dbPool = pool) {
  const domainMap = new Map();
  const userDomainMap = new Map();

  try {
    const [logs] = await dbPool.query(`
      SELECT id, user_id, lead_id, status, response_status_code, request_payload, response_payload, created_at 
      FROM api_logs 
      WHERE api_name LIKE '%Domain%' OR endpoint_url LIKE '%domain%' OR request_payload LIKE '%"domain":%'
      ORDER BY id ASC
    `);

    for (const log of logs) {
      let domain = null;
      let ageYears = null;
      let ageDays = null;
      let creationDate = null;
      let isNotFound = false;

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
          const msg = String(res.message || res.status_message || '').toLowerCase();
          if (Number(log.response_status_code) === 404 || Number(res.http_response_code) === 404 || msg.includes('not registered') || msg.includes('not found') || msg.includes('no whois')) {
            isNotFound = true;
          }
        }
      } catch {}

      const rootDomain = domain && isValidDomainFormat(domain) ? getRegistrableDomain(domain) : domain;

      if (domain || ageYears !== null) {
        const parsedYears = ageYears !== null && ageYears !== undefined ? parseFloat(ageYears) : null;
        if (parsedYears !== null && !isNaN(parsedYears) && parsedYears >= 0) {
          const entry = {
            logId: log.id,
            domain: domain || null,
            ageYears: parsedYears,
            ageDays: ageDays !== null && !isNaN(Number(ageDays)) ? Number(ageDays) : null,
            creationDate: creationDate || null,
            formattedAge: formatDomainAge(parsedYears, creationDate),
            status: 'SUCCESS'
          };

          if (domain) domainMap.set(domain, entry);
          if (rootDomain && rootDomain !== domain && !domainMap.has(rootDomain)) {
            domainMap.set(rootDomain, entry);
          }
          if (log.user_id) {
            userDomainMap.set(Number(log.user_id), entry);
          }
        } else if (isNotFound && domain) {
          const nfEntry = {
            logId: log.id,
            domain,
            ageYears: null,
            ageDays: null,
            creationDate: null,
            formattedAge: 'Unregistered Domain',
            status: 'NOT_FOUND'
          };
          // Never overwrite a valid SUCCESS record
          if (!domainMap.has(domain) || domainMap.get(domain).status !== 'SUCCESS') {
            domainMap.set(domain, nfEntry);
          }
          if (log.user_id && (!userDomainMap.has(Number(log.user_id)) || userDomainMap.get(Number(log.user_id)).status !== 'SUCCESS')) {
            userDomainMap.set(Number(log.user_id), nfEntry);
          }
        }
      }
    }
  } catch (err) {
    console.error('[DomainAgeHelper] Error loading domain age from api_logs:', err.message);
  }

  // Merge in-memory runtime RDAP/API cache (respecting TTL, without overriding DB SUCCESS)
  const now = Date.now();
  for (const [dom, cached] of runtimeDomainCache.entries()) {
    if (now - cached.cachedAt > RUNTIME_CACHE_TTL_MS) {
      runtimeDomainCache.delete(dom);
      continue;
    }
    if (!domainMap.has(dom) || (domainMap.get(dom).status !== 'SUCCESS' && cached.entry.status === 'SUCCESS')) {
      domainMap.set(dom, cached.entry);
    }
  }

  return { domainMap, userDomainMap };
}

/**
 * Free direct Registry RDAP lookup (ICANN/Verisign/NIXI/PIR etc.)
 * Returns { status: 'SUCCESS', ... } or { status: 'NOT_FOUND', formattedAge: 'Unregistered Domain' } or null
 */
export async function fetchRdapDomainAge(rawDomain, timeoutMs = 4000) {
  if (!rawDomain || !isValidDomainFormat(rawDomain)) return null;
  const lookupDomain = getRegistrableDomain(rawDomain.toLowerCase().trim());

  const cached = runtimeDomainCache.get(lookupDomain);
  if (cached && (Date.now() - cached.cachedAt <= RUNTIME_CACHE_TTL_MS)) {
    return cached.entry;
  }

  const base = await getRdapBaseForDomain(lookupDomain);
  if (!base) return null;

  try {
    const res = await fetch(`${base}domain/${encodeURIComponent(lookupDomain)}`, {
      headers: {
        'User-Agent': 'FriendlySalary-Admin/1.0',
        'Accept': 'application/rdap+json, application/json'
      },
      signal: AbortSignal.timeout(timeoutMs)
    });

    if (res.status === 404) {
      const nf = {
        domain: lookupDomain,
        ageYears: null,
        ageDays: null,
        creationDate: null,
        formattedAge: 'Unregistered Domain',
        status: 'NOT_FOUND'
      };
      runtimeDomainCache.set(lookupDomain, { entry: nf, cachedAt: Date.now() });
      return nf;
    }

    if (res.ok) {
      const json = await res.json();
      const events = Array.isArray(json.events) ? json.events : [];
      const regEvent = events.find(e => String(e.eventAction || '').toLowerCase() === 'registration');
      if (regEvent?.eventDate) {
        const entry = buildEntryFromCreationDate(lookupDomain, regEvent.eventDate);
        if (entry) {
          runtimeDomainCache.set(lookupDomain, { entry, cachedAt: Date.now() });
          if (rawDomain !== lookupDomain) {
            runtimeDomainCache.set(rawDomain.toLowerCase().trim(), { entry, cachedAt: Date.now() });
          }
          return entry;
        }
      }
    }
  } catch {
    // Silent fallback to Bharat API
  }
  return null;
}

/**
 * Calls free Registry RDAP first, then Bharat API Cloud if needed, and logs Bharat responses to api_logs.
 */
export async function fetchLiveDomainAge(domain, userId = null, leadId = null, dbPool = pool, { persistBharatLog = true } = {}) {
  if (!domain || typeof domain !== 'string') return null;
  const clean = domain.toLowerCase().trim();
  if (!isValidDomainFormat(clean) || PUBLIC_EMAIL_DOMAINS.has(clean) || PLACEHOLDER_DOMAINS.has(clean)) return null;

  const lookupDomain = getRegistrableDomain(clean);

  // 1. Fast, free Registry RDAP check first (handles .com, .in, .co.in, .net, .org, .io, .edu, etc. + subdomains)
  const rdapRes = await fetchRdapDomainAge(lookupDomain, 4000);
  if (rdapRes) {
    if (rdapRes.status === 'SUCCESS' || rdapRes.status === 'NOT_FOUND') {
      if (rdapRes.status === 'SUCCESS' && dbPool && persistBharatLog) {
        // Persist a synthetic FREE RDAP cache row in api_logs only? Better: save via lightweight cache or api_logs if needed.
        // We already cache in runtimeDomainCache AND let's log 0-cost RDAP_CACHE row only when needed?
        // Wait: api_logs is audited for Bharat spend, so keep runtimeDomainCache for RDAP and only log real Bharat calls!
      }
      return rdapRes;
    }
  }

  // 2. Fall back to Bharat API Cloud with valid credentials
  try {
    const leadRef = leadId || (userId ? `LEAD-${userId}` : undefined);
    const payload = {
      ...BHARAT_CREDENTIALS,
      domain: lookupDomain,
      ...(leadRef ? { client_ref_num: String(leadRef) } : {})
    };

    const startTime = Date.now();
    const res = await fetch(BHARAT_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000)
    });

    const executionTimeMs = Date.now() - startTime;
    const data = await res.json().catch(() => null);

    const ageYears = data?.data?.age_years !== undefined ? data.data.age_years : data?.age_years;
    const creationDate = data?.data?.creation_date || data?.creation_date;
    const ageDays = data?.data?.age_days !== undefined ? data.data.age_days : data?.age_days;

    const parsedYears = ageYears !== null && ageYears !== undefined ? parseFloat(ageYears) : null;
    const isSuccess = data?.status === 'success' || data?.result_code === 101;
    const isNotFound = res.status === 404 || Number(data?.http_response_code) === 404;

    if (persistBharatLog && dbPool) {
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
        console.warn('[DomainAgeHelper] Failed to persist api_log for domain', lookupDomain, dbErr.message);
      }
    }

    if (parsedYears !== null && !isNaN(parsedYears) && parsedYears >= 0) {
      const entry = {
        domain: lookupDomain,
        ageYears: parsedYears,
        ageDays: ageDays !== null && !isNaN(Number(ageDays)) ? Number(ageDays) : null,
        creationDate: creationDate || null,
        formattedAge: formatDomainAge(parsedYears, creationDate),
        status: 'SUCCESS'
      };
      runtimeDomainCache.set(lookupDomain, { entry, cachedAt: Date.now() });
      return entry;
    }

    if (isNotFound) {
      const nf = {
        domain: lookupDomain,
        ageYears: null,
        ageDays: null,
        creationDate: null,
        formattedAge: 'Unregistered Domain',
        status: 'NOT_FOUND'
      };
      runtimeDomainCache.set(lookupDomain, { entry: nf, cachedAt: Date.now() });
      return nf;
    }
  } catch (err) {
    console.error('[DomainAgeHelper] Error fetching live domain age from Bharat API:', err.message);
  }

  return null;
}

/**
 * Batch-resolves pending unique corporate domains (for Customer List pages) via free Registry RDAP
 * with bounded concurrency and caching so list endpoints stay fast.
 */
export async function resolvePendingDomainsBatch(domains = [], maxUnique = 15, concurrency = 6) {
  const resolved = new Map();
  const unique = [];
  const seen = new Set();

  for (const raw of domains) {
    if (!raw || !isValidDomainFormat(raw)) continue;
    const root = getRegistrableDomain(raw.toLowerCase().trim());
    if (PUBLIC_EMAIL_DOMAINS.has(raw.toLowerCase().trim()) || PUBLIC_EMAIL_DOMAINS.has(root) || PLACEHOLDER_DOMAINS.has(root)) continue;
    if (seen.has(root)) continue;
    seen.add(root);
    unique.push(root);
    if (unique.length >= maxUnique) break;
  }

  for (let i = 0; i < unique.length; i += concurrency) {
    const chunk = unique.slice(i, i + concurrency);
    const results = await Promise.all(
      chunk.map(async (root) => {
        const entry = await fetchRdapDomainAge(root, 3500);
        return [root, entry];
      })
    );
    for (const [root, entry] of results) {
      if (entry) resolved.set(root, entry);
    }
  }

  return resolved;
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
  const rootDomain = domain && isValidDomainFormat(domain) ? getRegistrableDomain(domain) : null;
  let info = null;

  if (domain && domainMap?.has(domain)) {
    info = domainMap.get(domain);
  } else if (rootDomain && domainMap?.has(rootDomain)) {
    info = domainMap.get(rootDomain);
  } else if (userId && userDomainMap?.has(Number(userId))) {
    const userEntry = userDomainMap.get(Number(userId));
    // Only use userDomainMap if officialEmail is missing OR matches that domain/root
    if (!domain || !userEntry?.domain || userEntry.domain === domain || getRegistrableDomain(userEntry.domain) === rootDomain) {
      info = userEntry;
    }
  }

  const cleanDomain = domain || info?.domain || null;
  const hasInvalidEmail = Boolean(officialEmail && String(officialEmail).trim() && String(officialEmail).trim() !== '—' && (!cleanDomain || !isValidDomainFormat(cleanDomain)));
  const isPersonal = cleanDomain && (PUBLIC_EMAIL_DOMAINS.has(cleanDomain) || (rootDomain && PUBLIC_EMAIL_DOMAINS.has(rootDomain)));
  const isPlaceholder = cleanDomain && (PLACEHOLDER_DOMAINS.has(cleanDomain) || (rootDomain && PLACEHOLDER_DOMAINS.has(rootDomain)));

  const ageYears = info?.ageYears ?? null;
  const creationDate = info?.creationDate ?? null;
  const formattedAge = info?.status === 'NOT_FOUND'
    ? 'Unregistered Domain'
    : (info?.formattedAge && info.formattedAge !== 'Domain Age Pending'
      ? info.formattedAge
      : (ageYears !== null ? formatDomainAge(ageYears, creationDate) : null));

  let finalDisplayAge = '—';
  if (isPersonal) {
    finalDisplayAge = 'Personal Email (Non-Corporate)';
  } else if (isPlaceholder || hasInvalidEmail) {
    finalDisplayAge = 'Invalid / Placeholder Domain';
  } else if (formattedAge) {
    finalDisplayAge = formattedAge;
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
