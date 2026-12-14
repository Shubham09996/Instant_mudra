import React, { useEffect, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  Search,
  Building2,
  UserCheck,
  ShieldCheck,
  History,
  CreditCard,
  Briefcase,
  FileText,
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
  Landmark,
  AlertCircle,
  CheckCircle2,
  Clock,
  Cpu,
  User,
  Layers,
} from 'lucide-react';
import { MisNavbar } from '../components/layout/MisNavbar';
import { MisLayoutContextType } from '../components/layout/MisLayout';
import { misService, MisSearchMatch } from '../services/misService';
import { fmt } from '../utils/formatters';
import { formatToIST, formatDateIST } from '../utils/dateUtils';

type ProfileTab = 'logs' | 'loans' | 'kyc_bank' | 'docs_api';

export const MisLeadSearchPage: React.FC = () => {
  const outletContext = useOutletContext<MisLayoutContextType | undefined>();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlQuery = searchParams.get('q') || '';
  const urlId = searchParams.get('id') || '';
  const urlLeadId = searchParams.get('leadId') || '';

  const [inputQuery, setInputQuery] = useState<string>(urlQuery || urlId);
  const [searching, setSearching] = useState<boolean>(false);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [matches, setMatches] = useState<MisSearchMatch[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [authExpired, setAuthExpired] = useState<boolean>(false);

  // Profile Tabs & Log Filters
  const [activeTab, setActiveTab] = useState<ProfileTab>('logs');
  const [logPanelFilter, setLogPanelFilter] = useState<string>('ALL');
  const [logSearch, setLogSearch] = useState<string>('');

  const openProfile = async (identifier: string | number, leadId?: string | number | null) => {
    setProfileLoading(true);
    setErrorMsg(null);
    setAuthExpired(false);
    setLogPanelFilter('ALL');
    setLogSearch('');
    try {
      const { profile, status, error } = await misService.getLeadProfile(identifier, leadId);
      if (profile) {
        setSelectedProfile(profile);
      } else if (status === 401 || status === 403) {
        setSelectedProfile(null);
        setAuthExpired(true);
        setErrorMsg(`Authentication required (${error || 'Session expired'}). Please sign in again to access MIS records.`);
      } else if (status && status >= 500) {
        setSelectedProfile(null);
        setErrorMsg(`Server error (${status}): ${error || 'Unable to fetch lead profile.'}`);
      } else {
        setSelectedProfile(null);
        setErrorMsg(`No customer/lead profile found for "${identifier}".`);
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Failed to load full profile.');
    } finally {
      setProfileLoading(false);
    }
  };

  const runSearch = async (rawQuery: string, targetId?: string, targetLeadId?: string) => {
    const cleanQ = rawQuery.trim();
    if (!cleanQ && !targetId) {
      setMatches([]);
      setSelectedProfile(null);
      setErrorMsg(null);
      return;
    }

    setErrorMsg(null);

    if (targetId) {
      await openProfile(targetId, targetLeadId || null);
      if (cleanQ.length >= 2) {
        misService.universalSearch(cleanQ).then((r) => setMatches(r.results || []));
      }
      return;
    }

    if (cleanQ.length < 2) {
      setErrorMsg('Please enter at least 2 characters (Lead ID, Loan A/C, Mobile, PAN, or Name).');
      return;
    }

    setSearching(true);
    setAuthExpired(false);
    try {
      const res = await misService.universalSearch(cleanQ);
      if (res.status === 401 || res.status === 403) {
        setMatches([]);
        setSelectedProfile(null);
        setAuthExpired(true);
        setErrorMsg(`Authentication required (${res.error || 'Session expired'}). Please sign in again with your MIS account.`);
        return;
      }
      const list = res.results || [];
      setMatches(list);

      if (list.length === 1) {
        await openProfile(list[0].userId, list[0].leadId);
      } else if (list.length === 0) {
        // Direct lookup fallback (e.g., exact loan account / PAN / numeric ID)
        await openProfile(cleanQ, null);
      } else {
        // Check if query is an exact unique identifier match on row 0
        const upperQ = cleanQ.toUpperCase();
        const exactUnique = list.filter(
          (m) =>
            String(m.leadNumber || '').toUpperCase() === upperQ ||
            String(m.loanAccountNumber || '').toUpperCase() === upperQ ||
            String(m.pan || '').toUpperCase() === upperQ ||
            String(m.leadId || '') === cleanQ
        );
        if (exactUnique.length === 1) {
          await openProfile(exactUnique[0].userId, exactUnique[0].leadId);
        } else {
          setSelectedProfile(null);
        }
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    setInputQuery(urlQuery || urlId);
    if (urlQuery || urlId) {
      runSearch(urlQuery || urlId, urlId || undefined, urlLeadId || undefined);
    } else {
      setMatches([]);
      setSelectedProfile(null);
    }
  }, [urlQuery, urlId, urlLeadId]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = inputQuery.trim();
    if (!q) return;
    setSelectedProfile(null);
    setSearchParams({ q });
  };

  const handleSelectMatch = (m: MisSearchMatch) => {
    const next: Record<string, string> = {
      q: inputQuery.trim() || m.leadNumber || m.mobile || String(m.userId),
      id: String(m.userId),
    };
    if (m.leadId) next.leadId = String(m.leadId);
    setSearchParams(next);
  };

  // Timeline / A-to-Z Logs filtering
  const timeline: any[] = selectedProfile?.timeline || [];
  const panelCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: timeline.length,
      TELECALLER: 0,
      CREDIT: 0,
      SANCTION: 0,
      OPERATIONS: 0,
      COLLECTION: 0,
      ADMIN_SYSTEM: 0,
    };
    for (const ev of timeline) {
      const p = String(ev.panel || '').toUpperCase();
      if (p === 'TELECALLER') counts.TELECALLER++;
      else if (p === 'CREDIT' || p === 'FCU') counts.CREDIT++;
      else if (p === 'SANCTION' || String(ev.panelLabel || '').includes('Sanction')) counts.SANCTION++;
      else if (['OPERATIONS', 'LMS', 'ACCOUNTS', 'ACCOUNTANT'].includes(p)) counts.OPERATIONS++;
      else if (p.includes('COLLECT')) counts.COLLECTION++;
      else counts.ADMIN_SYSTEM++;
    }
    return counts;
  }, [timeline]);

  const filteredTimeline = useMemo(() => {
    return timeline.filter((ev) => {
      const p = String(ev.panel || '').toUpperCase();
      if (logPanelFilter === 'TELECALLER' && p !== 'TELECALLER') return false;
      if (logPanelFilter === 'CREDIT' && p !== 'CREDIT' && p !== 'FCU') return false;
      if (logPanelFilter === 'SANCTION' && p !== 'SANCTION' && !String(ev.panelLabel || '').includes('Sanction')) return false;
      if (logPanelFilter === 'OPERATIONS' && !['OPERATIONS', 'LMS', 'ACCOUNTS', 'ACCOUNTANT'].includes(p)) return false;
      if (logPanelFilter === 'COLLECTION' && !p.includes('COLLECT')) return false;
      if (logPanelFilter === 'ADMIN_SYSTEM' && (p === 'TELECALLER' || p === 'CREDIT' || p === 'FCU' || p === 'SANCTION' || ['OPERATIONS', 'LMS', 'ACCOUNTS', 'ACCOUNTANT'].includes(p) || p.includes('COLLECT'))) return false;

      if (logSearch.trim()) {
        const s = logSearch.toLowerCase();
        return (
          String(ev.action || '').toLowerCase().includes(s) ||
          String(ev.note || '').toLowerCase().includes(s) ||
          String(ev.officer || '').toLowerCase().includes(s) ||
          String(ev.status || '').toLowerCase().includes(s) ||
          String(ev.panelLabel || '').toLowerCase().includes(s)
        );
      }
      return true;
    });
  }, [timeline, logPanelFilter, logSearch]);

  const activeDesk = selectedProfile?.current_active_desk;
  const officers = selectedProfile?.officers || {};

  const custodyChain = [
    {
      key: 'TEAM_LEADER',
      title: 'Team Leader (First Custody)',
      name: selectedProfile?.tl_name || officers.tl || 'Unassigned',
      sub: selectedProfile?.tl_branch_name ? `${selectedProfile.tl_branch_name}${selectedProfile.tl_branch_code ? ` (${selectedProfile.tl_branch_code})` : ''}` : 'Branch Lead',
    },
    {
      key: 'RM',
      title: 'Telecaller / RM',
      name: officers.rm || selectedProfile?.rm_name || 'Unassigned',
      sub: 'Verification & Calling',
    },
    {
      key: 'CREDIT',
      title: 'Credit Underwriter',
      name: officers.credit || selectedProfile?.credit_officer_name || 'Unassigned',
      sub: 'Income & KYC Assessment',
    },
    {
      key: 'SANCTION',
      title: 'Sanction Team',
      name: officers.sanction || selectedProfile?.sanction_officer_name || 'Unassigned',
      sub: 'CAM, Approval & eSign',
    },
    {
      key: 'ACCOUNTS',
      title: 'Accounts & Disbursal',
      name: officers.accounts || selectedProfile?.accounts_officer_name || 'Unassigned',
      sub: 'eNACH & Payout UTR',
    },
    {
      key: 'COLLECTION',
      title: 'Collection & Recovery',
      name: officers.collection || selectedProfile?.collection_officer_name || 'Unassigned',
      sub: 'Repayment & DPD Tracking',
    },
  ];

  const deptMatchesActive = (deptKey: string) => {
    const activeDept = String(activeDesk?.department || '').toUpperCase();
    if (!activeDept) return false;
    if (deptKey === 'COLLECTION' && (activeDept === 'DISBURSED' || activeDept === 'COLLECTION')) return true;
    return activeDept === deptKey;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      <MisNavbar
        title="Universal Lead & Customer 360° Search"
        subtitle="Instant lookup by Lead ID, Loan Number, Mobile, PAN, Email or Name — Full Custody, Branch & A-to-Z Logs"
        onToggleSidebar={outletContext?.toggleSidebar}
        sidebarCollapsed={outletContext?.collapsed}
      />

      <div style={{ padding: '20px 24px 40px', maxWidth: 1440, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Search Bar Hero */}
        <div
          style={{
            background: 'linear-gradient(135deg, #042F2E 0%, #0F766E 65%, #0D9488 100%)',
            borderRadius: 16,
            padding: '22px 24px',
            color: '#FFFFFF',
            boxShadow: '0 10px 24px -6px rgba(4, 47, 46, 0.35)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#5EEAD4', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                360° ENTERPRISE LEAD INTELLIGENCE
              </div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '2px 0 0 0', letterSpacing: '-0.02em' }}>
                Search Any Customer, Lead, Loan Account or PAN
              </h2>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: '0.72rem', color: '#CCFBF1' }}>
              <span style={{ background: 'rgba(255,255,255,0.12)', padding: '4px 10px', borderRadius: 999 }}>Lead ID (e.g. LEAD-235212)</span>
              <span style={{ background: 'rgba(255,255,255,0.12)', padding: '4px 10px', borderRadius: 999 }}>Mobile (10 digits)</span>
              <span style={{ background: 'rgba(255,255,255,0.12)', padding: '4px 10px', borderRadius: 999 }}>PAN (e.g. ABCDE1234F)</span>
              <span style={{ background: 'rgba(255,255,255,0.12)', padding: '4px 10px', borderRadius: 999 }}>Loan No (LN-LEAD-...)</span>
            </div>
          </div>

          <form onSubmit={handleFormSubmit} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 320px' }}>
              <Search size={18} color="#0F766E" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
              <input
                type="text"
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                placeholder="Enter Lead ID, Mobile Number, PAN Number, Loan Account, Email, or Borrower Name..."
                style={{
                  width: '100%',
                  height: 46,
                  paddingLeft: 44,
                  paddingRight: 16,
                  borderRadius: 12,
                  border: '2px solid rgba(255,255,255,0.2)',
                  background: '#FFFFFF',
                  color: '#0F172A',
                  fontSize: '0.9375rem',
                  fontWeight: 600,
                  outline: 'none',
                }}
              />
            </div>
            <button
              type="submit"
              disabled={searching || profileLoading}
              style={{
                height: 46,
                padding: '0 24px',
                borderRadius: 12,
                border: 'none',
                background: '#F59E0B',
                color: '#0F172A',
                fontWeight: 800,
                fontSize: '0.875rem',
                cursor: searching || profileLoading ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
              }}
            >
              <Search size={16} />
              <span>{searching || profileLoading ? 'Searching...' : 'Find Profile'}</span>
            </button>
          </form>
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', padding: '12px 16px', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, fontSize: '0.85rem', fontWeight: 600 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <AlertCircle size={18} />
              <span>{errorMsg}</span>
            </div>
            {authExpired && (
              <a
                href="/mispanel/login"
                onClick={() => {
                  try {
                    localStorage.removeItem('friendly_salary_mis_token');
                    localStorage.removeItem('friendly_salary_admin_token');
                    localStorage.removeItem('token');
                  } catch (_) {}
                }}
                style={{
                  background: '#991B1B',
                  color: '#FFFFFF',
                  padding: '6px 14px',
                  borderRadius: 8,
                  fontSize: '0.78rem',
                  fontWeight: 800,
                }}
              >
                Sign In Again →
              </a>
            )}
          </div>
        )}

        {/* Loading State */}
        {(searching || profileLoading) && (
          <div style={{ background: '#FFFFFF', borderRadius: 14, border: '1px solid #E2E8F0', padding: 36, textAlign: 'center', color: '#475569' }}>
            <div style={{ width: 34, height: 34, border: '3px solid #0D9488', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }} />
            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Fetching Live Custody, Branch, Loans &amp; A-to-Z Logs...</div>
          </div>
        )}

        {/* Matching Results Selector (Shown when multiple matches exist and no single profile opened yet, or with Back button) */}
        {!searching && !profileLoading && !selectedProfile && matches.length > 0 && (
          <div style={{ background: '#FFFFFF', borderRadius: 14, border: '1px solid #E2E8F0', padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#0F172A' }}>
                Matching Records ({matches.length}) — Select a Lead to view full 360° profile
              </h3>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 12 }}>
              {matches.map((m, idx) => (
                <div
                  key={`${m.leadId || m.userId}-${idx}`}
                  onClick={() => handleSelectMatch(m)}
                  style={{
                    border: '1px solid #E2E8F0',
                    borderRadius: 12,
                    padding: 14,
                    background: '#F8FAFC',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#0D9488';
                    e.currentTarget.style.background = '#F0FDFA';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#E2E8F0';
                    e.currentTarget.style.background = '#F8FAFC';
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0F172A' }}>{m.name}</div>
                      <div style={{ fontSize: '0.75rem', color: '#0F766E', fontWeight: 700, fontFamily: 'var(--font-mono)', marginTop: 2 }}>
                        {m.leadNumber}{m.loanAccountNumber ? ` · ${m.loanAccountNumber}` : ''}
                      </div>
                    </div>
                    <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '3px 8px', borderRadius: 6, background: '#CCFBF1', color: '#0F766E' }}>
                      {m.status}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 10, fontSize: '0.75rem', color: '#475569' }}>
                    <div>📱 <strong>{m.mobile}</strong></div>
                    <div>🪪 PAN: <strong className="mono">{m.pan || '—'}</strong></div>
                    <div>🏢 Branch: <strong>{m.branchName}{m.branchCode ? ` (${m.branchCode})` : ''}</strong></div>
                    <div>💰 Req: <strong>{fmt(m.approvedAmount || m.requestedAmount || 0)}</strong></div>
                  </div>

                  <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed #CBD5E1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem' }}>
                    <span style={{ color: '#64748B' }}>Currently With:</span>
                    <strong style={{ color: '#042F2E' }}>
                      {m.activeDesk?.department_label || m.currentStage} · {m.activeDesk?.officer_name || 'Unassigned'}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Selected Full 360° Profile */}
        {!profileLoading && selectedProfile && (
          <>
            {matches.length > 1 && (
              <div>
                <button
                  type="button"
                  onClick={() => setSelectedProfile(null)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid #CBD5E1',
                    background: '#FFFFFF',
                    color: '#334155',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <ArrowLeft size={14} />
                  <span>All {matches.length} Search Results</span>
                </button>
              </div>
            )}

            {/* Primary Identity + Branch + Active Custodian Highlight */}
            <div style={{ background: '#FFFFFF', borderRadius: 16, border: '1px solid #E2E8F0', overflow: 'hidden', boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)' }}>
              <div style={{ padding: '18px 22px', background: 'linear-gradient(135deg, #F0FDFA 0%, #FFFFFF 100%)', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
                <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                  <div style={{ width: 52, height: 52, borderRadius: 14, background: 'linear-gradient(135deg, #0D9488 0%, #042F2E 100%)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem', fontWeight: 900, flexShrink: 0 }}>
                    {(selectedProfile.name || 'FS').slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, color: '#0F172A' }}>{selectedProfile.name}</h2>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#E0F2FE', color: '#0369A1', fontFamily: 'var(--font-mono)' }}>
                        {selectedProfile.id}
                      </span>
                      {selectedProfile.leadNumber && (
                        <span style={{ fontSize: '0.7rem', fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#CCFBF1', color: '#0F766E', fontFamily: 'var(--font-mono)' }}>
                          {selectedProfile.leadNumber}
                        </span>
                      )}
                      {selectedProfile.loanId && selectedProfile.loanId !== '—' && (
                        <span style={{ fontSize: '0.7rem', fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#EDE9FE', color: '#6D28D9', fontFamily: 'var(--font-mono)' }}>
                          {selectedProfile.loanId}
                        </span>
                      )}
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#FEF3C7', color: '#92400E' }}>
                        {selectedProfile.cycleTag || 'Cycle 1'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 6, fontSize: '0.8rem', color: '#475569' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Phone size={13} /> <strong>{selectedProfile.mobile}</strong></span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Mail size={13} /> {selectedProfile.email}</span>
                      <span>🪪 PAN: <strong className="mono">{selectedProfile.pan}</strong></span>
                      <span>🏛️ CIBIL: <strong style={{ color: '#0F766E' }}>{selectedProfile.cibilScore || '—'}</strong></span>
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>CURRENT STATUS</div>
                  <div style={{ marginTop: 4, display: 'inline-block', padding: '5px 12px', borderRadius: 999, background: '#0F766E', color: '#FFFFFF', fontWeight: 800, fontSize: '0.8rem' }}>
                    {selectedProfile.status}
                  </div>
                  {selectedProfile.rejectionReason && (
                    <div style={{ fontSize: '0.72rem', color: '#DC2626', fontWeight: 700, marginTop: 4, maxWidth: 280 }}>
                      Reason: {selectedProfile.rejectionReason}
                    </div>
                  )}
                </div>
              </div>

              {/* Quick Highlight Grid: Branch + Active Holder ("Kiske Pass Hai") + Portfolio */}
              <div style={{ padding: '16px 22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                {/* Card 1: Current Active Custodian */}
                <div style={{ background: '#FFFFFF', borderRadius: 12, padding: 14, border: '1.5px solid #0D9488' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#0D9488', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <UserCheck size={14} /> LEAD KISKE PASS HAI (CURRENT DESK)
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#0F172A', marginTop: 4 }}>
                    {activeDesk?.officer_name || selectedProfile.assignedOfficer || 'Unassigned'}
                  </div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0F766E', marginTop: 2 }}>
                    {activeDesk?.department_label || activeDesk?.department || selectedProfile.telecallerStage}
                  </div>
                  {activeDesk?.stage_description && (
                    <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: 4 }}>{activeDesk.stage_description}</div>
                  )}
                </div>

                {/* Card 2: Operational Branch */}
                <div style={{ background: '#FFFFFF', borderRadius: 12, padding: 14, border: '1px solid #CBD5E1' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#2563EB', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Building2 size={14} /> KIS BRANCH ME HAI (OPERATIONAL BRANCH)
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#0F172A', marginTop: 4 }}>
                    {selectedProfile.branchName || selectedProfile.tl_branch_name || 'Unassigned Branch'}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: 2 }}>
                    Code: <strong className="mono">{selectedProfile.branchCode || selectedProfile.tl_branch_code || '—'}</strong> · City: <strong>{selectedProfile.branchCity || selectedProfile.city || '—'}</strong>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: 4 }}>
                    Sourcing: <strong>{selectedProfile.leadSource || 'Direct'}</strong>
                  </div>
                </div>

                {/* Card 3: Portfolio & Financials */}
                <div style={{ background: '#FFFFFF', borderRadius: 12, padding: 14, border: '1px solid #CBD5E1' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#7C3AED', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CreditCard size={14} /> LOAN &amp; FINANCIAL SUMMARY
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginTop: 6 }}>
                    <div>
                      <div style={{ fontSize: '0.68rem', color: '#64748B' }}>Disbursed</div>
                      <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0F172A' }}>{fmt(selectedProfile.totalDisbursed || 0)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.68rem', color: '#64748B' }}>Repaid</div>
                      <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#059669' }}>{fmt(selectedProfile.totalPaid || 0)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.68rem', color: '#64748B' }}>Outstanding</div>
                      <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#D97706' }}>{fmt(selectedProfile.outstanding || 0)}</div>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: 6 }}>
                    Loans: <strong>{selectedProfile.total_loans || 0}</strong> ({selectedProfile.active_loans || 0} Active · {selectedProfile.closed_loans || 0} Closed)
                  </div>
                </div>
              </div>

              {/* 6-Department Custody Chain */}
              <div style={{ padding: '14px 22px', borderBottom: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 10 }}>
                  🏢 6-Department Officer Custody Chain (End-to-End Handling)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: 10 }}>
                  {custodyChain.map((dept) => {
                    const isCurrent = deptMatchesActive(dept.key);
                    const isAssigned = dept.name && dept.name !== 'Unassigned';
                    return (
                      <div
                        key={dept.key}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          border: isCurrent ? '2px solid #0D9488' : '1px solid #E2E8F0',
                          background: isCurrent ? '#F0FDFA' : isAssigned ? '#FFFFFF' : '#F8FAFC',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                          <span style={{ fontSize: '0.68rem', fontWeight: 800, color: isCurrent ? '#0F766E' : '#64748B', textTransform: 'uppercase' }}>
                            {dept.title}
                          </span>
                          {isCurrent && (
                            <span style={{ fontSize: '0.6rem', fontWeight: 800, background: '#0D9488', color: '#FFF', padding: '1px 6px', borderRadius: 4 }}>
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.88rem', fontWeight: 800, color: isAssigned ? '#0F172A' : '#94A3B8', marginTop: 4 }}>
                          {dept.name}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: '#64748B', marginTop: 2 }}>{dept.sub}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Navigation Tabs inside Profile */}
              <div style={{ display: 'flex', gap: 8, padding: '10px 22px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', flexWrap: 'wrap' }}>
                {[
                  { key: 'logs' as ProfileTab, label: `Logs A to Z (${timeline.length})`, icon: <History size={14} /> },
                  { key: 'loans' as ProfileTab, label: `Loans, Applications & Reloans (${(selectedProfile.loansList?.length || 0) + (selectedProfile.applicationsList?.length || 0)})`, icon: <CreditCard size={14} /> },
                  { key: 'kyc_bank' as ProfileTab, label: 'KYC, Employment, Bank & References', icon: <ShieldCheck size={14} /> },
                  { key: 'docs_api' as ProfileTab, label: `Documents (${selectedProfile.documents?.length || 0}) & API Logs (${selectedProfile.apiChecksCount || 0})`, icon: <FileText size={14} /> },
                ].map((t) => {
                  const active = activeTab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setActiveTab(t.key)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '8px 14px',
                        borderRadius: 9,
                        border: active ? '1px solid #0D9488' : '1px solid #E2E8F0',
                        background: active ? '#0D9488' : '#FFFFFF',
                        color: active ? '#FFFFFF' : '#334155',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {t.icon}
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: LOGS A TO Z */}
              {activeTab === 'logs' && (
                <div style={{ padding: '18px 22px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {[
                        { key: 'ALL', label: `All Logs (${panelCounts.ALL})` },
                        { key: 'TELECALLER', label: `Telecaller (${panelCounts.TELECALLER})` },
                        { key: 'CREDIT', label: `Credit (${panelCounts.CREDIT})` },
                        { key: 'SANCTION', label: `Sanction (${panelCounts.SANCTION})` },
                        { key: 'OPERATIONS', label: `Accounts / LMS (${panelCounts.OPERATIONS})` },
                        { key: 'COLLECTION', label: `Collection (${panelCounts.COLLECTION})` },
                        { key: 'ADMIN_SYSTEM', label: `Admin / System (${panelCounts.ADMIN_SYSTEM})` },
                      ].map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setLogPanelFilter(f.key)}
                          style={{
                            padding: '5px 11px',
                            borderRadius: 999,
                            border: logPanelFilter === f.key ? '1px solid #0F766E' : '1px solid #CBD5E1',
                            background: logPanelFilter === f.key ? '#0F766E' : '#FFFFFF',
                            color: logPanelFilter === f.key ? '#FFFFFF' : '#475569',
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Filter logs by action, officer, UTR, remarks..."
                      style={{
                        padding: '7px 12px',
                        borderRadius: 8,
                        border: '1px solid #CBD5E1',
                        fontSize: '0.8rem',
                        minWidth: 260,
                      }}
                    />
                  </div>

                  {filteredTimeline.length === 0 ? (
                    <div style={{ padding: 28, textAlign: 'center', color: '#64748B', fontSize: '0.85rem', background: '#F8FAFC', borderRadius: 10 }}>
                      No activity logs found for this filter.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {filteredTimeline.map((ev: any, i: number) => (
                        <div
                          key={ev.id || i}
                          style={{
                            border: '1px solid #E2E8F0',
                            borderLeft: `4px solid ${ev.color || '#0D9488'}`,
                            borderRadius: 10,
                            padding: '12px 16px',
                            background: '#FFFFFF',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: 14,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ flex: '1 1 360px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#F1F5F9', color: '#334155' }}>
                                {ev.icon} {ev.panelLabel || ev.panel}
                              </span>
                              <span style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0F172A' }}>{ev.action}</span>
                              {ev.status && (
                                <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '2px 7px', borderRadius: 6, background: '#ECFDF5', color: '#065F46' }}>
                                  {ev.status}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.8rem', color: '#334155', marginTop: 6, lineHeight: 1.45 }}>
                              {ev.note || '—'}
                            </div>
                          </div>

                          <div style={{ textAlign: 'right', minWidth: 190, fontSize: '0.75rem' }}>
                            <div style={{ fontWeight: 800, color: '#0F172A' }}>
                              👤 {ev.officer || 'System'}
                            </div>
                            {ev.empId && (
                              <div className="mono" style={{ fontSize: '0.7rem', color: '#64748B' }}>{ev.empId}</div>
                            )}
                            <div style={{ color: '#0F766E', fontWeight: 600, marginTop: 4 }}>
                              🕒 {ev.ts ? formatToIST(ev.ts) : '—'}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: LOANS, APPLICATIONS & RELOANS */}
              {activeTab === 'loans' && (
                <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 20 }}>
                  {/* Applications */}
                  <div>
                    <h4 style={{ margin: '0 0 10px 0', fontSize: '0.9rem', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Layers size={15} color="#0D9488" /> Loan Applications ({selectedProfile.applicationsList?.length || 0})
                    </h4>
                    <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: 10 }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                        <thead style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                          <tr>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Lead / App No</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Cycle</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Requested</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Approved Limit</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Stage / Status</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Assigned Officer</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(selectedProfile.applicationsList || []).length === 0 ? (
                            <tr><td colSpan={7} style={{ padding: 16, textAlign: 'center', color: '#64748B' }}>No applications recorded</td></tr>
                          ) : (selectedProfile.applicationsList || []).map((a: any, idx: number) => (
                            <tr key={a.id || idx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                              <td style={{ padding: '10px 12px', fontWeight: 700, fontFamily: 'var(--font-mono)', color: '#0F766E' }}>{a.id}</td>
                              <td style={{ padding: '10px 12px' }}>{a.cycleTag || 'Fresh'}</td>
                              <td style={{ padding: '10px 12px', fontWeight: 700 }}>{fmt(a.requestedAmount || a.amount || 0)}</td>
                              <td style={{ padding: '10px 12px', fontWeight: 700, color: '#059669' }}>{fmt(a.sanctionLimit || 0)}</td>
                              <td style={{ padding: '10px 12px' }}><span style={{ background: '#EFF6FF', color: '#1D4ED8', padding: '2px 8px', borderRadius: 6, fontWeight: 700, fontSize: '0.72rem' }}>{a.status}</span></td>
                              <td style={{ padding: '10px 12px' }}>{a.assignedOfficer || 'Unassigned'}</td>
                              <td style={{ padding: '10px 12px', color: '#64748B' }}>{a.appliedAt || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Active / Closed Loans */}
                  <div>
                    <h4 style={{ margin: '0 0 10px 0', fontSize: '0.9rem', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <CreditCard size={15} color="#7C3AED" /> Loans Book ({selectedProfile.loansList?.length || 0})
                    </h4>
                    <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: 10 }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                        <thead style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                          <tr>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Loan Account</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Cycle</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Sanctioned</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Disbursed</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Repaid</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Outstanding</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>DPD</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Due Date</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left' }}>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(selectedProfile.loansList || []).length === 0 ? (
                            <tr><td colSpan={9} style={{ padding: 16, textAlign: 'center', color: '#64748B' }}>No disbursed loans recorded</td></tr>
                          ) : (selectedProfile.loansList || []).map((ln: any, idx: number) => (
                            <tr key={ln.id || idx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                              <td style={{ padding: '10px 12px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#6D28D9' }}>{ln.id}</td>
                              <td style={{ padding: '10px 12px' }}>{ln.cycleTag || 'Fresh'}</td>
                              <td style={{ padding: '10px 12px', fontWeight: 700 }}>{fmt(ln.principal || 0)}</td>
                              <td style={{ padding: '10px 12px' }}>{fmt(ln.disbursed || 0)}</td>
                              <td style={{ padding: '10px 12px', color: '#059669', fontWeight: 700 }}>{fmt(ln.totalPaid || 0)}</td>
                              <td style={{ padding: '10px 12px', color: '#D97706', fontWeight: 700 }}>{fmt(ln.outstanding || 0)}</td>
                              <td style={{ padding: '10px 12px', fontWeight: 700, color: Number(ln.dpd || 0) > 0 ? '#DC2626' : '#059669' }}>{ln.dpd || 0}d</td>
                              <td style={{ padding: '10px 12px' }}>{ln.dueDate || '—'}</td>
                              <td style={{ padding: '10px 12px' }}><span style={{ background: ln.status === 'Closed' ? '#ECFDF5' : ln.status === 'Overdue' ? '#FEF2F2' : '#EFF6FF', color: ln.status === 'Closed' ? '#065F46' : ln.status === 'Overdue' ? '#DC2626' : '#1D4ED8', padding: '2px 8px', borderRadius: 6, fontWeight: 700, fontSize: '0.72rem' }}>{ln.status}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: KYC, EMPLOYMENT, BANK & REFERENCES */}
              {activeTab === 'kyc_bank' && (
                <div style={{ padding: '18px 22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
                  <div style={{ background: '#F8FAFC', borderRadius: 12, padding: 16, border: '1px solid #E2E8F0' }}>
                    <h4 style={{ margin: '0 0 12px 0', fontSize: '0.88rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <User size={15} color="#0D9488" /> Personal &amp; KYC Details
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.8rem' }}>
                      <div><strong>PAN:</strong> <span className="mono">{selectedProfile.pan}</span> ({selectedProfile.panVerified ? 'Verified ✓' : 'Pending'})</div>
                      <div><strong>Aadhaar:</strong> <span className="mono">{selectedProfile.aadhaar}</span> ({selectedProfile.aadhaarVerified ? 'Verified ✓' : 'Pending'})</div>
                      <div><strong>DOB / Gender:</strong> {selectedProfile.dob || '—'} · {selectedProfile.gender || '—'}</div>
                      <div><strong>Father / Mother:</strong> {selectedProfile.fatherName || '—'} / {selectedProfile.motherName || '—'}</div>
                      <div><strong>City / State / PIN:</strong> {selectedProfile.city || '—'}, {selectedProfile.state || '—'} - {selectedProfile.pincode || '—'}</div>
                      <div><strong>Address:</strong> {selectedProfile.address || '—'}</div>
                      <div><strong>Bureau Scores:</strong> CIBIL: <strong>{selectedProfile.cibilScore || '—'}</strong> · CRIF: <strong>{selectedProfile.crifScore || '—'}</strong> · Experian: <strong>{selectedProfile.experianScore || '—'}</strong></div>
                    </div>
                  </div>

                  <div style={{ background: '#F8FAFC', borderRadius: 12, padding: 16, border: '1px solid #E2E8F0' }}>
                    <h4 style={{ margin: '0 0 12px 0', fontSize: '0.88rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Briefcase size={15} color="#2563EB" /> Employment &amp; Income
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.8rem' }}>
                      <div><strong>Employer:</strong> {selectedProfile.employer || '—'}</div>
                      <div><strong>Designation / Role:</strong> {selectedProfile.role || '—'}</div>
                      <div><strong>Monthly Salary:</strong> <strong style={{ color: '#059669' }}>{fmt(selectedProfile.salary || 0)}</strong> (Date: {selectedProfile.salaryDate || '—'})</div>
                      <div><strong>Official Email:</strong> {selectedProfile.officialEmail || '—'}</div>
                      <div><strong>Email Domain Age:</strong> {selectedProfile.domainAge || '—'}</div>
                      <div><strong>UAN:</strong> <span className="mono">{selectedProfile.uan || '—'}</span> ({selectedProfile.uanVerified ? 'Verified ✓' : 'Unverified'})</div>
                    </div>
                  </div>

                  <div style={{ background: '#F8FAFC', borderRadius: 12, padding: 16, border: '1px solid #E2E8F0' }}>
                    <h4 style={{ margin: '0 0 12px 0', fontSize: '0.88rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Landmark size={15} color="#7C3AED" /> Bank &amp; References
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.8rem' }}>
                      <div><strong>Bank Name:</strong> {selectedProfile.bankName || '—'} ({selectedProfile.bankBranchName || '—'})</div>
                      <div><strong>Account Number:</strong> <span className="mono">{selectedProfile.accountNumber || '—'}</span></div>
                      <div><strong>IFSC Code:</strong> <span className="mono">{selectedProfile.ifscCode || '—'}</span></div>
                      <div><strong>Penny Drop / eNACH:</strong> {selectedProfile.pennyDropStatus || '—'} · eNACH: <strong>{selectedProfile.enachStatus || '—'}</strong></div>
                      <div style={{ marginTop: 6, paddingTop: 8, borderTop: '1px dashed #CBD5E1' }}>
                        <strong>References:</strong>
                        {(selectedProfile.references || []).length === 0 ? ' None recorded' : (
                          <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {(selectedProfile.references || []).map((r: any, idx: number) => (
                              <div key={idx}>• {r.name} ({r.relation || 'Ref'}) — <span className="mono">{r.phone || r.mobile}</span></div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: DOCUMENTS & API LOGS */}
              {activeTab === 'docs_api' && (
                <div style={{ padding: '18px 22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 18 }}>
                  <div>
                    <h4 style={{ margin: '0 0 10px 0', fontSize: '0.88rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <FileText size={15} color="#0D9488" /> Uploaded Documents ({selectedProfile.documents?.length || 0})
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {(selectedProfile.documents || []).length === 0 ? (
                        <div style={{ padding: 18, background: '#F8FAFC', borderRadius: 10, color: '#64748B', fontSize: '0.8rem' }}>No uploaded documents found.</div>
                      ) : (selectedProfile.documents || []).map((doc: any, idx: number) => (
                        <div key={doc.id || idx} style={{ border: '1px solid #E2E8F0', borderRadius: 10, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                          <div>
                            <div style={{ fontWeight: 700, color: '#0F172A' }}>{doc.name || doc.type}</div>
                            <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{doc.fileSize || doc.tamperAnalysis || 'Verified File'}</div>
                          </div>
                          <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: '#ECFDF5', color: '#059669' }}>
                            {doc.status || 'VERIFIED'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 style={{ margin: '0 0 10px 0', fontSize: '0.88rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Cpu size={15} color="#D97706" /> Third-Party API Verification Logs ({selectedProfile.apiUsage?.apiChecksCount || selectedProfile.apiChecksCount || 0} calls · ₹{selectedProfile.apiSpent || 0})
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {(selectedProfile.apiUsage?.logs || []).length === 0 ? (
                        <div style={{ padding: 18, background: '#F8FAFC', borderRadius: 10, color: '#64748B', fontSize: '0.8rem' }}>No Bharat API logs linked to this user.</div>
                      ) : (selectedProfile.apiUsage?.logs || []).map((api: any, idx: number) => (
                        <div key={api.id || idx} style={{ border: '1px solid #E2E8F0', borderRadius: 10, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                          <div>
                            <div style={{ fontWeight: 700, color: '#0F172A' }}>{api.apiName}</div>
                            <div style={{ fontSize: '0.7rem', color: '#64748B' }}>{api.createdAt} · {api.executionTimeMs || 0}ms</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontWeight: 800, color: '#0F766E' }}>₹{Number(api.unitCost || 0).toFixed(2)}</div>
                            <span style={{ fontSize: '0.68rem', fontWeight: 700, color: api.status === 'SUCCESS' ? '#059669' : '#DC2626' }}>{api.status}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default MisLeadSearchPage;
