import React, { useState, useEffect } from 'react';
import { Globe, RefreshCw, ShieldCheck, AlertTriangle } from 'lucide-react';
import { tlApi } from '../../services/tlApi';

interface DomainAgeBadgeProps {
  emailOrDomain?: string | null;
  className?: string;
}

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

export function DomainAgeBadge({ emailOrDomain, className = '' }: DomainAgeBadgeProps) {
  const cleanDomain = extractCleanDomain(emailOrDomain);
  const isPersonalProvider = PERSONAL_PROVIDERS.has(cleanDomain) || Array.from(PERSONAL_PROVIDERS).some(p => cleanDomain.endsWith('.' + p));
  const isValidCorporateDomain = Boolean(cleanDomain && !isPersonalProvider && cleanDomain.includes('.'));

  const [domainData, setDomainData] = useState<{
    domain?: string;
    created?: string;
    ageYears?: number;
    ageDays?: number;
    registrar?: string | null;
  } | null>(() => (isValidCorporateDomain ? getCachedDomainData(cleanDomain) : null));

  const [loading, setLoading] = useState(false);

  const fetchDomainAge = async (force: boolean = false) => {
    if (!isValidCorporateDomain || !cleanDomain) return;

    if (!force) {
      const cached = getCachedDomainData(cleanDomain);
      if (cached) {
        setDomainData(cached);
        setLoading(false);
        return;
      }
    }

    setLoading(true);
    try {
      const res = await tlApi.domainAge(cleanDomain);
      if (res && res.status === 'success' && res.data) {
        const d = res.data;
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

        const info = {
          domain: d.domain || cleanDomain,
          created: createdFormatted,
          ageYears: parsedYears,
          registrar: d.registrar || null
        };
        setDomainData(info);
        try {
          localStorage.setItem(`domain_age_${cleanDomain}`, JSON.stringify(info));
        } catch (_) {}
      }
    } catch (err) {
      console.warn('Failed to resolve domain age:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isValidCorporateDomain && !domainData) {
      fetchDomainAge(false);
    }
  }, [cleanDomain, isValidCorporateDomain]);

  if (!emailOrDomain || isPersonalProvider) {
    return null;
  }

  const isOldDomain = (domainData?.ageYears ?? 0) >= 2;

  return (
    <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border shadow-2xs ${
      isOldDomain
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : 'bg-amber-50 text-amber-700 border-amber-200'
    } ${className}`}>
      {loading ? (
        <RefreshCw className="w-3 h-3 animate-spin text-slate-400" />
      ) : isOldDomain ? (
        <ShieldCheck className="w-3 h-3 text-emerald-600" />
      ) : (
        <AlertTriangle className="w-3 h-3 text-amber-600" />
      )}
      <span>
        {loading
          ? 'Checking Domain Age...'
          : domainData?.ageYears !== undefined
          ? `${domainData.ageYears} Yrs Active (Est. ${domainData.created})`
          : `${cleanDomain} (Corporate)`}
      </span>
      <button
        type="button"
        onClick={() => fetchDomainAge(true)}
        disabled={loading}
        title="Refresh WHOIS Domain Age"
        className="text-slate-400 hover:text-slate-700 transition cursor-pointer ml-0.5"
      >
        <RefreshCw className={`w-2.5 h-2.5 ${loading ? 'animate-spin' : ''}`} />
      </button>
    </div>
  );
}

export default DomainAgeBadge;
