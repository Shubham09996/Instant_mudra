import React, { useState, useEffect } from 'react';
import { Globe, RefreshCw, ShieldCheck, AlertTriangle, AlertCircle } from 'lucide-react';
import { API_BASE_URL, apiFetch } from '../../utils/api';
import { isRejectedLeadLocked } from '../../utils/helpers';

interface DomainAgeBadgeProps {
  emailOrDomain?: string | null;
  className?: string;
  loan?: any;
}

// Pure helper function outside component
function getCachedDomainData(cleanDomain: string) {
  if (!cleanDomain) return null;
  try {
    const item = localStorage.getItem(`domain_age_${cleanDomain}`);
    if (item) {
      const parsed = JSON.parse(item);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {
    console.warn('Error reading domain age from localStorage:', e);
  }
  return null;
}

function extractCleanDomain(emailOrDomain?: string | null): string {
  if (!emailOrDomain || typeof emailOrDomain !== 'string') return '';
  const rawClean = emailOrDomain.includes('@')
    ? emailOrDomain.split('@')[1].trim().toLowerCase()
    : emailOrDomain.replace(/^https?:\/\//, '').split('/')[0].trim().toLowerCase();
  return rawClean.replace(/:\d+$/, '');
}

const PERSONAL_PROVIDERS = new Set([
  'gmail.com',
  'yahoo.com',
  'yahoo.co.in',
  'outlook.com',
  'hotmail.com',
  'icloud.com',
  'rediffmail.com',
  'zoho.com',
  'proton.me',
  'protonmail.com',
  'mail.com'
]);

const pendingDomainRequests = new Map<string, Promise<any>>();
const DOMAIN_ERR_TTL_MS = 24 * 60 * 60 * 1000;

function getCachedDomainError(cleanDomain: string): string | null {
  if (!cleanDomain) return null;
  try {
    const raw = localStorage.getItem(`domain_age_err_${cleanDomain}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.ts && Date.now() - parsed.ts < DOMAIN_ERR_TTL_MS) {
      return parsed.message || 'No WHOIS record found';
    }
    localStorage.removeItem(`domain_age_err_${cleanDomain}`);
  } catch (_) {}
  return null;
}

export function DomainAgeBadge({ emailOrDomain, className = '', loan }: DomainAgeBadgeProps) {
  const isLeadLocked = isRejectedLeadLocked(loan);
  const cleanDomain = extractCleanDomain(emailOrDomain);
  const isPersonalProvider = PERSONAL_PROVIDERS.has(cleanDomain) || Array.from(PERSONAL_PROVIDERS).some(p => cleanDomain.endsWith('.' + p));
  const isValidFormat = Boolean(cleanDomain && /^[a-z0-9.-]+\.[a-z]{2,24}$/.test(cleanDomain));
  const isValidCorporateDomain = Boolean(isValidFormat && !isPersonalProvider);

  const [domainData, setDomainData] = useState<{
    domain?: string;
    created?: string;
    ageYears?: number;
    ageDays?: number;
    registrar?: string | null;
  } | null>(() => (isValidCorporateDomain ? getCachedDomainData(cleanDomain) : null));

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDomainAge = async (force: boolean = false) => {
    if (!isValidCorporateDomain || !cleanDomain) return;
    if (isLeadLocked) {
      const cached = getCachedDomainData(cleanDomain);
      if (cached) setDomainData(cached);
      setLoading(false);
      return;
    }

    if (!force) {
      const cached = getCachedDomainData(cleanDomain);
      if (cached) {
        setDomainData(cached);
        setLoading(false);
        return;
      }
      const cachedErr = getCachedDomainError(cleanDomain);
      if (cachedErr) {
        setError(cachedErr);
        setLoading(false);
        return;
      }
    }

    setLoading(true);
    setError(null);
    try {
      let reqPromise = !force ? pendingDomainRequests.get(cleanDomain) : undefined;
      if (!reqPromise) {
        reqPromise = apiFetch(`/telecaller/domain-age`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            domain: cleanDomain,
            force,
            leadId: loan?.id || loan?.lead_id || undefined
          })
        }).then((r) => r.json());
        pendingDomainRequests.set(cleanDomain, reqPromise);
        reqPromise.finally(() => pendingDomainRequests.delete(cleanDomain));
      }

      const json = await reqPromise;
      if (json.status === 'success' && json.data) {
        const d = json.data;
        let createdFormatted = '—';
        if (d.creation_date) {
          const dt = new Date(d.creation_date);
          createdFormatted = !isNaN(dt.getTime())
            ? dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
            : String(d.creation_date).split('T')[0];
        }

        const parsedYears = d.age_years !== null && d.age_years !== undefined
          ? Number(Number(d.age_years).toFixed(1))
          : undefined;

        const obj = {
          domain: d.domain || cleanDomain,
          created: createdFormatted,
          ageYears: parsedYears,
          ageDays: d.age_days ? Number(d.age_days) : undefined,
          registrar: d.registrar || null
        };

        try {
          localStorage.setItem(`domain_age_${cleanDomain}`, JSON.stringify(obj));
          localStorage.removeItem(`domain_age_err_${cleanDomain}`);
        } catch (e) {
          console.warn('Failed to cache domain age in localStorage:', e);
        }

        setDomainData(obj);
      } else {
        const errMsg = json.message || 'No WHOIS record found';
        setError(errMsg);
        try {
          localStorage.setItem(`domain_age_err_${cleanDomain}`, JSON.stringify({ message: errMsg, ts: Date.now() }));
        } catch (_) {}
      }
    } catch (err: any) {
      console.warn('Domain age fetch error:', err);
      setError(err?.message || 'Failed to check domain');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isValidCorporateDomain && cleanDomain) {
      const cached = getCachedDomainData(cleanDomain);
      if (cached) {
        setDomainData(cached);
      } else {
        fetchDomainAge(false);
      }
    } else {
      setDomainData(null);
    }
  }, [cleanDomain, isValidCorporateDomain]);

  if (!isValidCorporateDomain) {
    return null;
  }

  const ageYears = domainData?.ageYears ?? 0;
  const isEstablished = ageYears >= 2;
  const isModerate = ageYears >= 1 && ageYears < 2;

  return (
    <div className={`inline-flex items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white p-2.5 shadow-2xs font-sans text-xs ${className}`}>
      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 shrink-0">
        <Globe size={14} />
      </div>
      <div className="flex flex-col min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-bold text-slate-900 tracking-tight">{cleanDomain}</span>
          {loading ? (
            <span className="text-[10px] text-blue-600 font-medium animate-pulse">Checking WHOIS...</span>
          ) : domainData ? (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                isEstablished
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : isModerate
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {isEstablished ? <ShieldCheck size={11} /> : isModerate ? <ShieldCheck size={11} /> : <AlertTriangle size={11} />}
              <span>
                {domainData.ageYears !== undefined
                  ? `${domainData.ageYears} Years ${domainData.ageDays ? `(${domainData.ageDays.toLocaleString('en-IN')} Days)` : ''}`
                  : 'Active'}
              </span>
            </span>
          ) : error ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
              <AlertCircle size={11} />
              <span>{error}</span>
            </span>
          ) : null}
        </div>
        {domainData?.created && domainData.created !== '—' && (
          <span className="text-[10px] text-slate-500 font-medium mt-0.5">
            Registered: <strong className="text-slate-700 font-semibold">{domainData.created}</strong>
            {domainData.registrar ? ` • ${domainData.registrar}` : ''}
          </span>
        )}
      </div>
      {!isLeadLocked && (
        <button
          type="button"
          onClick={() => fetchDomainAge(true)}
          disabled={loading}
          title="Re-check Domain Age & WHOIS"
          className="ml-auto p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin text-blue-600' : ''} />
        </button>
      )}
    </div>
  );
}
export default DomainAgeBadge;
