/**
 * ==============================================================================
 * Domain Age & Email Verification Service
 * Retrieves domain registration date, domain age, expiry, and registrar via RDAP
 * ==============================================================================
 */

const domainCache = new Map();

// Common public webmail providers
const PUBLIC_EMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'yahoo.in',
  'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
  'icloud.com', 'me.com', 'mac.com',
  'rediffmail.com', 'zoho.com', 'protonmail.com', 'mail.com',
  'yandex.com', 'aol.com', 'gmx.com'
]);

/**
 * Extracts a clean domain name from an email address or URL
 */
function extractDomain(input) {
  if (!input || typeof input !== 'string') return null;
  let s = input.trim().toLowerCase();
  if (s.includes('@')) {
    s = s.split('@')[1];
  }
  s = s.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split(':')[0].trim();
  return s || null;
}

/**
 * Calculate human-readable duration between date and now
 */
function calculateAge(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;

  const now = new Date();
  let years = now.getFullYear() - d.getFullYear();
  let months = now.getMonth() - d.getMonth();
  let days = now.getDate() - d.getDate();

  if (days < 0) {
    months--;
    const prevMonthLastDay = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years--;
    months += 12;
  }

  let textParts = [];
  if (years > 0) textParts.push(`${years} ${years === 1 ? 'yr' : 'yrs'}`);
  if (months > 0) textParts.push(`${months} ${months === 1 ? 'mo' : 'mos'}`);
  if (years === 0 && days > 0) textParts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  if (textParts.length === 0) textParts.push('Less than 1 day');

  return {
    years,
    months,
    days,
    text: textParts.join(', '),
    formattedDate: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  };
}

/**
 * Looks up domain registration details via RDAP with caching
 */
async function lookupDomainAge(emailOrDomain) {
  const domain = extractDomain(emailOrDomain);
  if (!domain) {
    return {
      success: false,
      error: 'Invalid domain or email provided',
      domain: null,
      domainAge: 'N/A',
      riskBadge: 'No Domain',
      riskColor: '#6b7280'
    };
  }

  // Check 24-hour cache
  if (domainCache.has(domain)) {
    const cached = domainCache.get(domain);
    if (Date.now() - cached.timestamp < 24 * 60 * 60 * 1000) {
      return { success: true, ...cached.data, cached: true };
    }
  }

  const isPublic = PUBLIC_EMAIL_DOMAINS.has(domain);

  try {
    const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json'
      },
      signal: AbortSignal.timeout(6000)
    });

    let registrationDate = null;
    let expirationDate = null;
    let registrar = null;

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      const events = data.events || [];
      const regEvent = events.find(e => e.eventAction === 'registration');
      const expEvent = events.find(e => e.eventAction === 'expiration');
      if (regEvent) registrationDate = regEvent.eventDate;
      if (expEvent) expirationDate = expEvent.eventDate;

      // Extract entity/registrar
      if (Array.isArray(data.entities)) {
        const registrarEntity = data.entities.find(e => Array.isArray(e.roles) && e.roles.includes('registrar'));
        if (registrarEntity && registrarEntity.vcardArray) {
          const fn = (registrarEntity.vcardArray[1] || []).find(v => v[0] === 'fn');
          if (fn) registrar = fn[3];
        }
      }
    }

    const age = calculateAge(registrationDate);
    const exp = calculateAge(expirationDate);

    let riskLevel = 'LOW';
    let riskBadge = 'Established Domain';
    let riskColor = '#059669'; // Emerald

    if (isPublic) {
      riskLevel = 'MODERATE';
      riskBadge = 'Public Email Provider';
      riskColor = '#d97706'; // Amber
    } else if (age) {
      if (age.years < 1) {
        riskLevel = 'HIGH';
        riskBadge = 'Newly Registered (< 1 Year)';
        riskColor = '#dc2626'; // Red
      } else if (age.years < 2) {
        riskLevel = 'MEDIUM';
        riskBadge = 'Recent Domain (1-2 Years)';
        riskColor = '#d97706'; // Amber
      } else {
        riskLevel = 'LOW';
        riskBadge = `Established (${age.years}+ Years)`;
        riskColor = '#059669'; // Emerald
      }
    } else {
      riskLevel = 'UNKNOWN';
      riskBadge = 'Domain Info Unreachable';
      riskColor = '#6b7280'; // Gray
    }

    const resultData = {
      domain,
      isPublicProvider: isPublic,
      registrationDate,
      expirationDate,
      registeredOn: age?.formattedDate || null,
      expiresOn: exp?.formattedDate || null,
      domainAge: age?.text || (isPublic ? 'Public Webmail' : 'Unknown'),
      ageYears: age?.years ?? null,
      ageMonths: age?.months ?? null,
      registrar: registrar || 'ICANN Accredited Registrar',
      riskLevel,
      riskBadge,
      riskColor,
      status: 'Active'
    };

    domainCache.set(domain, { timestamp: Date.now(), data: resultData });
    return { success: true, ...resultData };
  } catch (err) {
    const fallbackData = {
      domain,
      isPublicProvider: isPublic,
      registrationDate: null,
      expirationDate: null,
      registeredOn: null,
      expiresOn: null,
      domainAge: isPublic ? 'Public Webmail' : 'Lookup timeout',
      ageYears: null,
      ageMonths: null,
      registrar: null,
      riskLevel: isPublic ? 'MODERATE' : 'UNKNOWN',
      riskBadge: isPublic ? 'Public Email Provider' : 'RDAP Timeout',
      riskColor: isPublic ? '#d97706' : '#6b7280',
      status: 'Active'
    };
    return { success: true, ...fallbackData, error: err.message };
  }
}

module.exports = {
  extractDomain,
  calculateAge,
  lookupDomainAge,
  PUBLIC_EMAIL_DOMAINS
};

