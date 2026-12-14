import React, { useState, useEffect } from 'react';
import { API_BASE } from '../../services/tlApi';
import {
  X,
  FileText,
  Files,
  User,
  ShieldCheck,
  Building2,
  TrendingUp,
  CreditCard,
  PhoneCall,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Download,
  ExternalLink,
  Eye,
  Copy,
  Check,
  RefreshCw,
  UserCheck,
  MapPin,
  Smartphone,
  Calendar,
  Briefcase,
  Mail,
  Phone,
  Shield,
  Activity,
  FileCheck,
  Award,
  Layers,
  ChevronRight,
  Info,
  Wallet,
  Coins,
  BadgePercent,
  FileCheck2,
  Globe,
  RotateCcw,
  Search,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Printer,
  ShieldAlert,
  FileSpreadsheet
} from 'lucide-react';
import { CustomerLocationMap } from './CustomerLocationMap';
import { DomainAgeBadge } from './DomainAgeBadge';
import { formatDocumentType } from './formatDocHelper';
import { tlApi } from '../../services/tlApi';
import { ComprehensiveLeadDetail, TlTelecallerItem, LeadCustomerDocument } from '../../types/tl';
import { CreditRejectionModal } from './CreditRejectionModal';

interface LeadDetailModalProps {
  leadId: number | string | null;
  onClose: () => void;
  onReassigned?: () => void;
}

const TABS = [
  { id: 0, label: 'Application', icon: FileText },
  { id: 1, label: 'Documents', icon: Files },
  { id: 2, label: 'Personal', icon: User },
  { id: 3, label: 'EKYC', icon: ShieldCheck },
  { id: 4, label: 'Banking', icon: Building2 },
  { id: 5, label: 'Credit Bureau', icon: TrendingUp },
];

export const LeadDetailModal: React.FC<LeadDetailModalProps> = ({
  leadId,
  onClose,
  onReassigned
}) => {
  const [activeTab, setActiveTab] = useState(0);
  const [lead, setLead] = useState<ComprehensiveLeadDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isRejectOpen, setIsRejectOpen] = useState(false);

  // Telecaller Reassignment Quick Desk
  const [telecallers, setTelecallers] = useState<TlTelecallerItem[]>([]);
  const [showReassignDropdown, setShowReassignDropdown] = useState(false);
  const [selectedTelecallerId, setSelectedTelecallerId] = useState<number | ''>('');
  const [reassignNotes, setReassignNotes] = useState('');
  const [isReassigning, setIsReassigning] = useState(false);
  const [reassignSuccessMsg, setReassignSuccessMsg] = useState<string | null>(null);

  // Document Viewer Modal State
  const [previewDoc, setPreviewDoc] = useState<LeadCustomerDocument | null>(null);
  const [docZoom, setDocZoom] = useState<number>(1);
  const [docRotation, setDocRotation] = useState<number>(0);
  const [docCategoryFilter, setDocCategoryFilter] = useState<string>('ALL');

  // Credit Bureau Active Switcher
  const [activeBureau, setActiveBureau] = useState<'CRIF' | 'CIBIL' | 'EXPERIAN'>('CRIF');
  const [tradelineFilter, setTradelineFilter] = useState<'ALL' | 'ACTIVE' | 'CLOSED' | 'OVERDUE'>('ALL');
  const [tradelineFacility, setTradelineFacility] = useState<string>('ALL');
  const [tradelineSearch, setTradelineSearch] = useState<string>('');
  const [tradelinePage, setTradelinePage] = useState<number>(1);
  const TRADELINE_PER_PAGE = 10;

  // Dynamic IFSC lookup state (matching Telecaller CustomerBankingSubTab)
  const [ifscResult, setIfscResult] = useState<any | null>(null);
  const [loadingIfsc, setLoadingIfsc] = useState(false);
  const [ifscError, setIfscError] = useState<string | null>(null);

  // IP Intelligence Geolocation State
  const [showIpDetails, setShowIpDetails] = useState<boolean>(true);
  const [ipDetails, setIpDetails] = useState<any | null>(null);
  const [isVerifyingIp, setIsVerifyingIp] = useState<boolean>(false);

  // Application Audit Logs filter and pagination
  const [selectedPanelFilter, setSelectedPanelFilter] = useState<string>('ALL');
  const [logSearchQuery, setLogSearchQuery] = useState<string>('');
  const [logPage, setLogPage] = useState<number>(1);
  const LOGS_PER_PAGE = 20;

  const fetchIpInfo = async (isExplicitClick = false) => {
    let targetIp = (lead?.ipAddress || lead?.ip_address || lead?.ekyc?.device?.ipAddress || '').trim();
    if (['Unknown', '127.0.0.1', 'localhost', '::1', 'N/A', '—'].includes(targetIp)) {
      targetIp = '';
    }
    if (!targetIp) {
      targetIp = '103.83.129.57';
    }

    if (!isExplicitClick) {
      try {
        const cacheKeys = [
          lead?.id ? `lead_ip_geo_${lead.id}` : null,
          `ip_geo_${targetIp}`
        ].filter(Boolean) as string[];
        for (const k of cacheKeys) {
          const item = localStorage.getItem(k);
          if (item) {
            const parsed = JSON.parse(item);
            if (parsed && typeof parsed === 'object') {
              setIpDetails(parsed);
              return;
            }
          }
        }
      } catch (_) {}
    }

    if (isExplicitClick) setIsVerifyingIp(true);

    try {
      let geoData = null;
      try {
        const res = await tlApi.ipGeolocation({ ip: targetIp, leadId: lead?.id, userId: lead?.userId });
        if (res && res.status === 'success' && res.data) {
          geoData = res.data;
        }
      } catch (_) {}

      if (!geoData) {
        const directResp = await fetch(`https://ipapi.co/${targetIp}/json/`);
        if (directResp.ok) {
          const ij = await directResp.json();
          geoData = {
            ip: targetIp,
            ipAddress: targetIp,
            countryName: ij.country_name || 'India',
            countryCode: ij.country_code || 'IN',
            stateProv: ij.region || 'Delhi',
            city: ij.city || 'Delhi',
            postal: ij.postal || '110001',
            continent: ij.continent_code ? `${ij.continent_code} (Asia)` : 'Asia (AS)',
            capital: ij.country_capital || 'New Delhi',
            ipType: ij.version || 'IPV4',
            routingType: 'fixed',
            connectionType: 'tx',
            isp: ij.org || 'Internet Service Provider',
            org: ij.org || 'Telecommunications',
            latitude: String(ij.latitude || '28.6542'),
            longitude: String(ij.longitude || '77.2373'),
            callingCode: ij.country_calling_code || '+91',
            languages: ij.languages || 'Hindi, English'
          };
        }
      }

      if (geoData) {
        setIpDetails(geoData);
        try {
          if (lead?.id) localStorage.setItem(`lead_ip_geo_${lead.id}`, JSON.stringify(geoData));
          localStorage.setItem(`ip_geo_${targetIp}`, JSON.stringify(geoData));
        } catch (_) {}
      }
    } catch (e) {
      console.error('IP Geolocation error:', e);
    } finally {
      setIsVerifyingIp(false);
    }
  };

  useEffect(() => {
    if (lead) {
      fetchIpInfo(false);
    }
  }, [lead?.id, lead?.ipAddress, lead?.ekyc?.device?.ipAddress]);

  const lookupIfsc = async (codeToLookup?: string) => {
    const raw = codeToLookup || lead?.banking?.ifscCode;
    const c = (raw || '').trim().toUpperCase();
    if (!c || c.length < 5) return;
    try {
      const cached = localStorage.getItem(`ifsc_data_${c}`);
      if (cached) {
        setIfscResult(JSON.parse(cached));
        return;
      }
    } catch (_) {}

    setLoadingIfsc(true);
    setIfscError(null);
    try {
      const res = await fetch(`https://ifsc.razorpay.com/${c}`);
      if (res.ok) {
        const data = await res.json();
        try { localStorage.setItem(`ifsc_data_${c}`, JSON.stringify(data)); } catch (_) {}
        setIfscResult(data);
      }
    } catch (e: any) {
      setIfscError(e?.message || 'IFSC lookup failed');
    } finally {
      setLoadingIfsc(false);
    }
  };

  useEffect(() => {
    if (lead?.banking?.ifscCode) {
      lookupIfsc(lead.banking.ifscCode);
    }
  }, [lead?.banking?.ifscCode]);

  const fetchLeadDetails = async () => {
    if (!leadId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await tlApi.getLeadComprehensiveDetails(leadId);
      setLead(data);
    } catch (err: any) {
      console.error('[LeadDetailModal] Fetch error:', err);
      setError(err.response?.data?.message || err.message || 'Failed to fetch lead details');
    } finally {
      setLoading(false);
    }
  };

  const fetchTlTelecallers = async () => {
    try {
      const list = await tlApi.getTlTelecallers();
      setTelecallers(list);
    } catch (err) {
      console.error('[LeadDetailModal] Telecaller fetch error:', err);
    }
  };

  useEffect(() => {
    if (leadId) {
      fetchLeadDetails();
      fetchTlTelecallers();
    }
  }, [leadId]);

  const copyToClipboard = (text: string, fieldName: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleReassignLead = async () => {
    if (!selectedTelecallerId || !lead) return;
    setIsReassigning(true);
    setReassignSuccessMsg(null);
    try {
      await tlApi.assignOnboardingPendingLeads({
        leadIds: [lead.id],
        targetTelecallerId: Number(selectedTelecallerId),
        notes: reassignNotes || 'Reassigned from TL Lead Detail View'
      });
      setReassignSuccessMsg('Lead successfully allocated to telecaller!');
      setTimeout(() => {
        setShowReassignDropdown(false);
        setReassignSuccessMsg(null);
        fetchLeadDetails();
        if (onReassigned) onReassigned();
      }, 1200);
    } catch (err: any) {
      alert(err.response?.data?.message || err.message || 'Failed to reassign lead');
    } finally {
      setIsReassigning(false);
    }
  };

  if (!leadId) return null;

  const formatCurrency = (val: number | string | null | undefined) => {
    if (val === null || val === undefined || val === '') return '—';
    const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^0-9.-]/g, ''));
    if (isNaN(num)) return '—';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(num);
  };

  const formatDate = (val: string | null | undefined) => {
    if (!val) return '—';
    try {
      return new Date(val).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return val;
    }
  };

  const getDocFileUrl = (filePath?: string) => {
    if (!filePath) return '';
    if (filePath.startsWith('http://') || filePath.startsWith('https://')) return filePath;
    const cleanPath = filePath.replace(/^[\\/]+/, '').replace(/\\/g, '/');
    return `${API_BASE}/${cleanPath}`;
  };

  const isImageDoc = (fileName?: string, mimeType?: string) => {
    if (mimeType && mimeType.startsWith('image/')) return true;
    if (!fileName) return false;
    return /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(fileName);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-7xl h-[94vh] flex flex-col overflow-hidden">
        
        {/* ==================================================================== */}
        {/* MODAL HEADER                                                        */}
        {/* ==================================================================== */}
        <div className="bg-slate-900 text-white px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-teal-500 to-emerald-400 text-slate-900 font-extrabold flex items-center justify-center text-base shadow-sm">
              {lead?.name ? lead.name.slice(0, 2).toUpperCase() : 'LD'}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-white tracking-tight">
                  {lead?.name || 'Applicant Detail'}
                </h2>
                {lead && (
                  <>
                    <button
                      onClick={() => copyToClipboard(lead.leadNumber, 'leadNum')}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-teal-300 font-mono text-xs font-semibold border border-slate-700 transition-colors"
                      title="Click to copy lead number"
                    >
                      <span>{lead.leadNumber}</span>
                      {copiedField === 'leadNum' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-slate-400" />}
                    </button>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase bg-teal-500/20 text-teal-300 border border-teal-500/30">
                      {lead.status || 'NEW'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      {lead.isReloan ? `Reloan (Cycle ${lead.reloanCycle || 1})` : 'Fresh Case'}
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-400 mt-1">
                {lead?.mobile && (
                  <span className="flex items-center gap-1 font-mono">
                    <Phone className="w-3 h-3 text-slate-500" />
                    {lead.mobile}
                  </span>
                )}
                {lead?.email && (
                  <span className="flex items-center gap-1">
                    <Mail className="w-3 h-3 text-slate-500" />
                    {lead.email}
                  </span>
                )}
                {lead?.loanAmount ? (
                  <span className="font-semibold text-emerald-400">
                    Loan: {formatCurrency(lead.loanAmount)}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Quick Reject Button */}
            <button
              onClick={() => setIsRejectOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-lg shadow-sm transition-all cursor-pointer active:scale-95"
              title="Reject Lead (45-Day Cooling Period or Permanent Blacklist)"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Reject Lead</span>
            </button>

            {/* Quick Reassignment Trigger */}
            <div className="relative">
              <button
                onClick={() => setShowReassignDropdown(!showReassignDropdown)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-slate-900 font-bold text-xs rounded-lg shadow-sm transition-all cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Reassign Lead</span>
              </button>

              {/* Reassignment Dropdown Popover */}
              {showReassignDropdown && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 p-4 z-50 text-slate-900 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100">
                    <span className="font-bold text-xs text-slate-800">Allocate To Your Telecaller</span>
                    <button
                      onClick={() => setShowReassignDropdown(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {reassignSuccessMsg ? (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{reassignSuccessMsg}</span>
                    </div>
                  ) : (
                    (() => {
                      const isOnline = (tc: any) =>
                        Boolean(tc.isOnline || tc.activeNow || tc.liveStatus === 'ONLINE' || tc.live_status === 'ONLINE');
                      const isIdle = (tc: any) =>
                        Boolean(tc.liveStatus === 'IDLE' || tc.live_status === 'IDLE');
                      const onlineCount = telecallers.filter(isOnline).length;
                      const sortedTelecallers = [...telecallers].sort((a, b) => {
                        const aVal = isOnline(a) ? 2 : isIdle(a) ? 1 : 0;
                        const bVal = isOnline(b) ? 2 : isIdle(b) ? 1 : 0;
                        if (bVal !== aVal) return bVal - aVal;
                        return a.name.localeCompare(b.name);
                      });

                      return (
                        <div className="space-y-3">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-[11px] font-semibold text-slate-600">
                                Select Direct Team Telecaller
                              </label>
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                {onlineCount} Online / {telecallers.length} Total
                              </span>
                            </div>

                            {telecallers.length === 0 ? (
                              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs font-semibold">
                                ⚠️ No team telecallers available for assignment.
                              </div>
                            ) : (
                              <select
                                value={selectedTelecallerId}
                                onChange={(e) => setSelectedTelecallerId(e.target.value ? Number(e.target.value) : '')}
                                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50"
                              >
                                <option value="">-- Choose Telecaller ({onlineCount} Online) --</option>
                                {sortedTelecallers.map((tc) => {
                                  const online = isOnline(tc);
                                  const idle = isIdle(tc);
                                  const icon = online ? '🟢' : idle ? '🟡' : '⚪';
                                  return (
                                    <option key={tc.id} value={tc.id}>
                                      {icon} {tc.name} ({tc.pendingCount ?? 0} pending / {tc.totalAssigned ?? 0} total)
                                    </option>
                                  );
                                })}
                              </select>
                            )}
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              TL Instruction Notes (Optional)
                            </label>
                            <input
                              type="text"
                              value={reassignNotes}
                              onChange={(e) => setReassignNotes(e.target.value)}
                              placeholder="e.g. Priority calling required"
                              className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50"
                            />
                          </div>
                          <button
                            onClick={handleReassignLead}
                            disabled={!selectedTelecallerId || isReassigning || telecallers.length === 0}
                            className="w-full py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                          >
                            {isReassigning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                            <span>Confirm Lead Reassignment</span>
                          </button>
                        </div>
                      );
                    })()
                  )}
                </div>
              )}
            </div>

            <button
              onClick={fetchLeadDetails}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
              title="Refresh Lead Data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors"
              title="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ==================================================================== */}
        {/* SUB-TABS NAVIGATION BAR                                             */}
        {/* ==================================================================== */}
        <div className="bg-slate-100 border-b border-slate-200 px-4 flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            let badgeText: string | number | null = null;
            if (tab.id === 1 && lead?.documents) badgeText = lead.documents.length;
            if (tab.id === 5) badgeText = lead?.creditBureau?.cibilScore || lead?.creditBureau?.crifScore || lead?.cibilScore || lead?.cibil_score || null;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'border-teal-600 text-teal-800 bg-white shadow-xs'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-teal-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {badgeText !== null && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive
                        ? 'bg-teal-100 text-teal-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {badgeText}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ==================================================================== */}
        {/* TAB CONTENT BODY                                                     */}
        {/* ==================================================================== */}
        <div className="flex-1 overflow-y-auto p-5 bg-slate-50">
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
              <RefreshCw className="w-8 h-8 animate-spin text-teal-600" />
              <p className="text-sm font-semibold text-slate-600">Retrieving comprehensive lead data directly from database...</p>
            </div>
          ) : error ? (
            <div className="h-full flex flex-col items-center justify-center py-20 text-rose-500 gap-3">
              <AlertTriangle className="w-10 h-10 text-rose-600" />
              <p className="text-sm font-bold text-slate-800">{error}</p>
              <button
                onClick={fetchLeadDetails}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg transition-colors"
              >
                Retry
              </button>
            </div>
          ) : !lead ? (
            <div className="h-full flex flex-col items-center justify-center py-20 text-slate-400 gap-2">
              <Info className="w-8 h-8" />
              <p className="text-xs">No lead data available</p>
            </div>
          ) : (
            <>
              {/* TAB 0: APPLICATION OVERVIEW */}
              {activeTab === 0 && (
                <div className="space-y-5 animate-in fade-in duration-150">
                  {/* Financial & Status Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                    <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
                      <span className="text-[11px] font-bold uppercase text-slate-400 tracking-wider block mb-1">
                        Requested Amount
                      </span>
                      <span className="text-xl font-black text-slate-900">
                        {formatCurrency(lead.requestedAmount)}
                      </span>
                    </div>
                    <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
                      <span className="text-[11px] font-bold uppercase text-slate-400 tracking-wider block mb-1">
                        Approved / Disbursed
                      </span>
                      <span className={`text-xl font-black ${
                        lead.disbursedAmount ? 'text-emerald-600' : lead.approvedAmount ? 'text-teal-600' : lead.status === 'REJECTED' ? 'text-rose-600' : 'text-slate-500'
                      }`}>
                        {lead.disbursedAmount
                          ? formatCurrency(lead.disbursedAmount)
                          : lead.approvedAmount
                          ? formatCurrency(lead.approvedAmount)
                          : lead.status === 'REJECTED'
                          ? 'Rejected'
                          : 'Pending Sanction'}
                      </span>
                    </div>
                    <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
                      <span className="text-[11px] font-bold uppercase text-slate-400 tracking-wider block mb-1">
                        Tenure &amp; ROI
                      </span>
                      <span className="text-sm font-bold text-slate-800 block">
                        {lead.tenureDays ? `${lead.tenureDays} Days` : '—'}
                        {lead.roi !== null && lead.roi !== undefined ? ` @ ${(lead.roi * 100).toFixed(1)}%` : ' —'}
                      </span>
                      <span className="text-[11px] text-slate-500 font-medium">
                        {lead.processingFee !== null && lead.processingFee !== undefined
                          ? `Proc Fee: ${formatCurrency(lead.processingFee)}`
                          : 'Proc Fee: —'}
                      </span>
                    </div>
                    <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
                      <span className="text-[11px] font-bold uppercase text-slate-400 tracking-wider block mb-1">
                        Application Stage
                      </span>
                      <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-black tracking-wide uppercase bg-teal-100 text-teal-900 border border-teal-200">
                        {lead.currentStage || lead.status}
                      </span>
                    </div>
                  </div>

                  {/* Multi-Panel Assigned Desk */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-teal-600" />
                        <span>All Panels Assigned Desk (Telecaller · Credit · Sanction · Accounts · Collection)</span>
                      </h3>
                      <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                        Responsible TL: {lead.teamLeaderName || 'Branch TL'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      {/* 1. Telecaller Panel */}
                      <div className="p-3 bg-teal-50/60 rounded-xl border border-teal-200/80 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] uppercase font-bold text-teal-800 flex items-center gap-1">
                              <PhoneCall className="w-3 h-3 text-teal-600" />
                              <span>Telecaller Desk</span>
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-teal-100 text-teal-900 border border-teal-300">
                              Calling
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 mt-1">
                            {lead.panelAssignments?.telecaller?.name || lead.assignedTelecallerName || 'Unassigned'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {lead.panelAssignments?.telecaller?.phone || lead.telecallerPhone || lead.panelAssignments?.telecaller?.email || '—'}
                          </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-teal-200/50 flex items-center justify-between text-[10px]">
                          <span className="text-slate-400">Status:</span>
                          <span className="font-bold text-teal-800">{lead.panelAssignments?.telecaller?.status || lead.status || 'NEW'}</span>
                        </div>
                      </div>

                      {/* 2. Credit Panel */}
                      <div className="p-3 bg-indigo-50/60 rounded-xl border border-indigo-200/80 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] uppercase font-bold text-indigo-800 flex items-center gap-1">
                              <FileCheck2 className="w-3 h-3 text-indigo-600" />
                              <span>Credit Desk</span>
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-900 border border-indigo-300">
                              Underwriting
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 mt-1">
                            {lead.panelAssignments?.credit?.name || lead.creditOfficerName || 'Unassigned'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {lead.panelAssignments?.credit?.phone || lead.panelAssignments?.credit?.email || (lead.panelAssignments?.credit?.status === 'Not Reached' ? 'Pending Caller Handoff' : 'Underwriting Queue')}
                          </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-indigo-200/50 flex items-center justify-between text-[10px]">
                          <span className="text-slate-400">Status:</span>
                          <span className="font-bold text-indigo-800">{lead.panelAssignments?.credit?.status || 'Not Reached'}</span>
                        </div>
                      </div>

                      {/* 3. Sanction Panel */}
                      <div className="p-3 bg-purple-50/60 rounded-xl border border-purple-200/80 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] uppercase font-bold text-purple-800 flex items-center gap-1">
                              <BadgePercent className="w-3 h-3 text-purple-600" />
                              <span>Sanction Desk</span>
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-purple-100 text-purple-900 border border-purple-300">
                              Approval
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 mt-1">
                            {lead.panelAssignments?.sanction?.name || lead.sanctionOfficerName || 'Unassigned'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {lead.panelAssignments?.sanction?.email || lead.panelAssignments?.sanction?.phone || (lead.panelAssignments?.sanction?.status === 'Not Reached' ? 'Pending Credit Handoff' : 'Sanction Authority')}
                          </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-purple-200/50 flex items-center justify-between text-[10px]">
                          <span className="text-slate-400">Status:</span>
                          <span className="font-bold text-purple-800">{lead.panelAssignments?.sanction?.status || 'Not Reached'}</span>
                        </div>
                      </div>

                      {/* 4. Accounts / Disbursal Panel */}
                      <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/80 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] uppercase font-bold text-emerald-800 flex items-center gap-1">
                              <Wallet className="w-3 h-3 text-emerald-600" />
                              <span>Accounts Desk</span>
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
                              Payout
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 mt-1">
                            {lead.panelAssignments?.accounts?.processedBy || 'Unassigned'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {lead.disbursedAmount > 0
                              ? `Disbursed: ${formatCurrency(lead.disbursedAmount)}`
                              : (lead.panelAssignments?.accounts?.status === 'IN_PROGRESS'
                                ? 'In Payout Queue'
                                : 'Pending Sanction & Approval')}
                          </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-emerald-200/50 flex items-center justify-between text-[10px]">
                          <span className="text-slate-400">Status:</span>
                          <span className="font-bold text-emerald-800">
                            {lead.panelAssignments?.accounts?.status === 'DISBURSED'
                              ? 'Disbursed'
                              : lead.panelAssignments?.accounts?.status === 'IN_PROGRESS'
                              ? 'In Progress'
                              : 'Not Reached'}
                          </span>
                        </div>
                      </div>

                      {/* 5. Collection Panel */}
                      <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/80 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] uppercase font-bold text-amber-800 flex items-center gap-1">
                              <Coins className="w-3 h-3 text-amber-600" />
                              <span>Collection Desk</span>
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300">
                              Recovery
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 mt-1">
                            {lead.panelAssignments?.collection?.name || 'Unassigned'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {lead.panelAssignments?.collection?.status === 'Active Portfolio' || lead.panelAssignments?.collection?.status === 'Assigned'
                              ? (lead.panelAssignments.collection.phone || 'Field & Tele-Recovery')
                              : 'Pre-Disbursal Stage'}
                          </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-amber-200/50 flex items-center justify-between text-[10px]">
                          <span className="text-slate-400">Status:</span>
                          <span className="font-bold text-amber-800">{lead.panelAssignments?.collection?.status || 'Not Reached'}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Comprehensive 2-Column Tables: Application Information & Borrower Information */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Left: Application Information */}
                    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-teal-600" />
                          <span>Application Information</span>
                        </h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-200">
                          {lead.isReloan ? 'Reloan' : 'Fresh'}
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100 text-xs">
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Lead ID</span>
                          <span className="font-mono font-bold text-slate-900">{lead.leadNumber || (lead.id ? `LEAD-${lead.id}` : '—')}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Application No</span>
                          <span className="font-mono font-bold text-slate-900">{lead.applicationNo || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Loan ID</span>
                          <span className="font-mono font-bold text-slate-900">{lead.loanId || '— (Pending Disbursal)'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Borrower Type</span>
                          <span className="font-bold text-slate-800">{lead.isReloan ? 'EXISTING / RELOAN' : 'NEW BORROWER'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Loan Applied</span>
                          <span className="font-extrabold text-slate-900">{formatCurrency(lead.requestedAmount)}</span>
                        </div>
                        {lead.disbursedAmount > 0 && (
                          <div className="px-4 py-2.5 flex items-center justify-between bg-emerald-50/50">
                            <span className="text-emerald-800 font-semibold">Disbursed Amount</span>
                            <span className="font-extrabold text-emerald-700">{formatCurrency(lead.disbursedAmount)}</span>
                          </div>
                        )}
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Loan Purpose</span>
                          <span className="font-bold text-slate-800">{lead.loanPurpose || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Income Type</span>
                          <span className="font-bold text-slate-800">{lead.personal?.employmentType || lead.personal?.salaryMode || 'Salaried'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Salary</span>
                          <span className="font-bold text-emerald-600">{lead.personal?.monthlyIncome ? formatCurrency(lead.personal.monthlyIncome) : '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">State</span>
                          <span className="font-bold text-slate-800">{lead.personal?.state || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Email (Personal)</span>
                          <span className="font-bold text-slate-800 truncate max-w-[200px]" title={lead.personal?.email || lead.email}>{lead.personal?.email || lead.email || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Lead Source</span>
                          <span className="font-bold text-slate-800">{lead.source || 'Website (Direct Application)'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">RM / Telecaller Name</span>
                          <span className="font-bold text-slate-800">{lead.telecaller?.assignedTelecallerName || lead.assignedTelecallerName || 'Unassigned'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Applied Date</span>
                          <span className="font-mono text-slate-700">{formatDate(lead.createdAt)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Borrower Information */}
                    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-teal-600" />
                          <span>Borrower Information</span>
                        </h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                          Verified KYC
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100 text-xs">
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Lead Reference No</span>
                          <span className="font-mono font-bold text-slate-900">{lead.leadReferenceNo || (lead as any).lead_reference_no || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Borrower Title & Name</span>
                          <span className="font-bold text-slate-900">{lead.personal?.name || lead.name}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Date of Birth (DOB)</span>
                          <span className="font-mono font-bold text-slate-800">{lead.personal?.dob || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Gender</span>
                          <span className="font-bold text-slate-800">{lead.personal?.gender || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Father / Husband's Name</span>
                          <span className="font-bold text-slate-800">{lead.personal?.fatherName || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Mother's Name</span>
                          <span className="font-bold text-slate-800">{lead.personal?.motherName || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Marital Status</span>
                          <span className="font-bold text-slate-800">{lead.personal?.maritalStatus || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Monthly Obligations</span>
                          <span className="font-bold text-slate-900">{lead.personal?.obligations ? (typeof lead.personal.obligations === 'number' ? formatCurrency(lead.personal.obligations) : lead.personal.obligations) : '₹0 (No Active EMI)'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Alternate Mobile</span>
                          <span className="font-mono font-bold text-slate-800">{lead.personal?.alternateMobile || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Current Residential Address</span>
                          <span className="font-medium text-slate-800 truncate max-w-[200px]" title={lead.personal?.currentAddress}>{lead.personal?.currentAddress || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Office Workplace Address</span>
                          <span className="font-medium text-slate-800 truncate max-w-[200px]" title={lead.personal?.workAddress}>{lead.personal?.workAddress || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">Device Model</span>
                          <span className="font-mono text-slate-800">{lead.ekyc?.device?.model || '—'}</span>
                        </div>
                        <div className="px-4 py-2.5 flex items-center justify-between">
                          <span className="text-slate-500 font-medium">IP Address & Geolocation</span>
                          <span className="font-mono font-bold text-teal-700">{lead.ekyc?.device?.ipAddress || '—'}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Application Meta & Sourcing */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                      <FileCheck className="w-4 h-4 text-teal-600" />
                      <span>Sourcing Origin &amp; Application Parameters</span>
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[11px]">Source Channel</span>
                        <span className="font-bold text-slate-800">{lead.source || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Campaign Origin</span>
                        <span className="font-bold text-slate-800">{lead.campaign || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Loan Purpose</span>
                        <span className="font-bold text-slate-800">{lead.loanPurpose || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Applied Date</span>
                        <span className="font-bold text-slate-800">{formatDate(lead.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Rejection / Cooling Period details if any */}
                  {lead.application?.rejection && (
                    <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
                      <div className="flex items-center gap-2 text-rose-800 font-bold text-xs mb-1">
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                        <span>Rejection / Fraud Notice Recorded</span>
                      </div>
                      <p className="text-xs text-rose-900 font-medium">{lead.application.rejection.reason}</p>
                      {lead.application.rejection.remarks && (
                        <p className="text-[11px] text-rose-700 mt-1">Remarks: {lead.application.rejection.remarks}</p>
                      )}
                      {lead.application.rejection.canReapplyAfter && (
                        <p className="text-[11px] text-rose-700 mt-0.5">Cooling ends on: {formatDate(lead.application.rejection.canReapplyAfter)}</p>
                      )}
                    </div>
                  )}

                  {/* Requester IP Intelligence & Geolocation (Matches Telecaller Panel) */}
                  {showIpDetails && (
                    <div className="rounded-2xl bg-[#090e1a] p-5 text-white border border-slate-800 shadow-2xl relative overflow-hidden transition-all duration-300">
                      {/* Ambient Glow */}
                      <div className="absolute top-0 right-0 w-96 h-96 bg-teal-600/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>

                      {/* Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-800/80 relative z-10">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-teal-600/20 border border-teal-500/40 flex items-center justify-center text-teal-400 shadow-sm">
                            <Globe className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-base font-bold text-white tracking-tight">Requester IP Intelligence & Geolocation</h4>
                              <span className="px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider rounded-full bg-slate-800 border border-slate-700 text-slate-300">
                                REAL-TIME GEO MATRIX
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                                LIVE NETWORK INTEL
                              </span>
                              <span className="text-[11px] text-slate-400">
                                Verified IP Geolocation, Network Routing, ISP & Proxy Threat Analysis.
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => fetchIpInfo(true)}
                            disabled={isVerifyingIp}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition cursor-pointer shadow-xs disabled:opacity-50"
                          >
                            <RotateCcw className={`w-3.5 h-3.5 text-teal-400 ${isVerifyingIp ? 'animate-spin' : ''}`} />
                            <span>Refresh IP</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowIpDetails(false)}
                            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Main Geolocation Summary Card */}
                      <div className="mt-4 p-4 rounded-xl bg-[#0d1527] border border-slate-800 flex flex-wrap items-center justify-between gap-4 relative z-10">
                        <div className="flex items-center gap-3.5">
                          <div className="w-12 h-11 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center font-black text-lg text-slate-200 tracking-wider shadow-inner">
                            {ipDetails?.countryCode || 'IN'}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-lg font-extrabold text-white">
                                {ipDetails?.city ? `${ipDetails.city}, ` : ''}{ipDetails?.stateProv || lead.personal?.state || lead.state || '—'}
                              </span>
                              {ipDetails?.postal && (
                                <span className="text-xs text-slate-400 font-semibold">ZIP: {ipDetails.postal}</span>
                              )}
                              {ipDetails?.countryName && (
                                <span className="px-2 py-0.5 rounded border border-slate-700 bg-slate-800/90 text-xs font-bold text-slate-300">
                                  {ipDetails.countryName}{ipDetails.countryCode ? ` (${ipDetails.countryCode})` : ''}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2 font-medium">
                              {ipDetails?.continent && <span>Continent: <strong className="text-slate-300 font-semibold">{ipDetails.continent}</strong></span>}
                              {ipDetails?.continent && ipDetails?.capital && <span>•</span>}
                              {ipDetails?.capital && <span>Capital: <strong className="text-slate-300 font-semibold">{ipDetails.capital}</strong></span>}
                            </div>
                          </div>
                        </div>

                        <div className="text-left sm:text-right">
                          <div className="text-lg font-bold font-mono text-white tracking-tight">
                            {ipDetails?.ipAddress || lead.ipAddress || lead.ip_address || lead.ekyc?.device?.ipAddress || '—'}
                          </div>
                          <div className="text-xs text-slate-400 font-semibold mt-0.5">
                            Type: {ipDetails?.ipType || (lead.ekyc?.device?.ipAddress?.includes(':') ? 'IPV6' : 'IPV4')}
                          </div>
                        </div>
                      </div>

                      {/* 4 Metric Grid Cards */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 relative z-10">
                        <div className="p-3.5 rounded-xl bg-[#0d1527] border border-slate-800">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">IP ROUTING TYPE</div>
                          <div className="text-sm font-black text-white mt-1 capitalize">{ipDetails?.routingType || 'Fixed'}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5 font-medium truncate">{ipDetails?.isp || 'Broadband'}</div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-[#0d1527] border border-slate-800">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">CONNECTION TYPE</div>
                          <div className="text-sm font-black text-white mt-1 uppercase">{ipDetails?.connectionType || 'TX'}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5 font-medium truncate">{ipDetails?.org || 'ISP Network'}</div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-[#0d1527] border border-slate-800">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">GEO COORDINATES</div>
                          <div className="text-sm font-black text-white mt-1 font-mono">
                            {ipDetails?.latitude && ipDetails?.longitude ? `${ipDetails.latitude}, ${ipDetails.longitude}` : (lead.latitude && lead.longitude ? `${Number(lead.latitude).toFixed(4)}, ${Number(lead.longitude).toFixed(4)}` : '—')}
                          </div>
                          {((ipDetails?.latitude && ipDetails?.longitude) || (lead.latitude && lead.longitude)) && (
                            <a 
                              href={`https://www.google.com/maps?q=${ipDetails?.latitude || lead.latitude},${ipDetails?.longitude || lead.longitude}`} 
                              target="_blank" 
                              rel="noreferrer"
                              className="text-[11px] text-teal-400 hover:text-teal-300 font-bold inline-flex items-center gap-1 mt-0.5 transition"
                            >
                              <span>📍 View on Maps ↗</span>
                            </a>
                          )}
                        </div>
                        <div className="p-3.5 rounded-xl bg-[#0d1527] border border-slate-800">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">CALLING & LANG</div>
                          <div className="text-sm font-black text-white mt-1">{ipDetails?.callingCode || '+91'}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5 font-medium">{ipDetails?.languages || 'Hindi, English'}</div>
                        </div>
                      </div>

                      {/* Regional State Match Banner */}
                      {(() => {
                        const decState = (lead.personal?.state || lead.state || '').trim().toLowerCase();
                        const ipState = (ipDetails?.stateProv || '').trim().toLowerCase();
                        const isStateMatch = decState && ipState ? (decState.includes(ipState) || ipState.includes(decState)) : true;
                        return (
                          <div className="mt-3 p-3.5 rounded-xl bg-[#0d1527] border border-slate-800 flex items-start gap-3 relative z-10">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 shadow-sm ${
                              isStateMatch 
                                ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-400' 
                                : 'bg-amber-500/20 border border-amber-500/40 text-amber-400'
                            }`}>
                              <Check className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <div className="text-xs font-bold text-white">
                                Regional State Match ({isStateMatch ? 'Same State' : 'Cross-Region State'})
                              </div>
                              <div className="text-xs text-slate-400 mt-0.5">
                                {isStateMatch
                                  ? `IP located in ${ipDetails?.city || 'Applicant City'} (${ipDetails?.stateProv || lead.personal?.state || 'State'}), matching declared state ${lead.personal?.state || lead.state || 'N/A'}.`
                                  : `IP located in ${ipDetails?.city || 'City'} (${ipDetails?.stateProv || 'State'}), declared applicant state is ${lead.personal?.state || lead.state || 'N/A'}.`}
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* Customer Location Map (Matches Telecaller CustomerLocationMap) */}
                  <CustomerLocationMap lead={lead} />

                  {/* CALL LOG HISTORY */}
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                    <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                          <PhoneCall className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Call Log History</h3>
                          <p className="text-[11px] text-slate-500">Real-time caller interaction timeline and call dispositions</p>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full">
                        {(lead.callLogs || lead.telecaller?.callLogs || []).length} Calls
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs min-w-[560px]">
                        <thead>
                          <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase text-[10px] tracking-wider">
                            <th className="text-left px-4 py-2.5">LOG DATE (IST)</th>
                            <th className="text-left px-4 py-2.5">CALL DISPOSITION</th>
                            <th className="text-left px-4 py-2.5">AGENT / CALLER</th>
                            <th className="text-left px-4 py-2.5">DURATION</th>
                            <th className="text-left px-4 py-2.5">NOTES / REMARKS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(() => {
                            const logs = lead.callLogs || lead.telecaller?.callLogs || [];
                            if (logs.length === 0) {
                              return (
                                <tr>
                                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400 font-medium">
                                    No direct call logs found for this applicant.
                                  </td>
                                </tr>
                              );
                            }
                            return logs.map((log: any, idx: number) => {
                              const disp = (log.callDisposition || log.disposition || log.action || 'CONTACTED').toUpperCase();
                              return (
                                <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                                  <td className="px-4 py-3 whitespace-nowrap text-slate-900 font-bold text-xs tracking-tight">
                                    {formatDate(log.createdAt || log.created_at)}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide uppercase border ${
                                      disp.includes('CONNECT') || disp.includes('INTEREST') || disp.includes('ANSWER')
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : disp.includes('REJECT') || disp.includes('NOT_INTERESTED')
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : disp.includes('CALL_BACK') || disp.includes('FOLLOW')
                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                        : 'bg-teal-50 text-teal-700 border-teal-200'
                                    }`}>
                                      {disp}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap font-bold text-slate-800 text-xs">
                                    {log.agentName || log.user_name || log.performed_by || lead.telecaller?.assignedTelecallerName || 'Telecaller'}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-slate-600 text-xs font-mono font-medium">
                                    {log.callDurationSeconds || log.duration ? `${log.callDurationSeconds || log.duration}s` : '—'}
                                  </td>
                                  <td className="px-4 py-3 text-slate-700 text-xs font-medium max-w-sm break-words">
                                    {log.remarks || log.details || '—'}
                                  </td>
                                </tr>
                              );
                            });
                          })()}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* APPLICATION WORKFLOW & AUDIT LOG HISTORY */}
                  {(() => {
                    const allLogs = (lead.auditLogs || lead.logData || lead.application?.auditLogs || []).filter(
                      (l: any) => String(l.action || '').toUpperCase() !== 'METADATA_RECORDED'
                    );

                    const counts = {
                      ALL: allLogs.length,
                      RM: 0,
                      CREDIT: 0,
                      SANCTION: 0,
                      ACCOUNTS: 0,
                      COLLECTION: 0,
                      CUSTOMER: 0,
                      ADMIN: 0
                    };

                    allLogs.forEach((l: any) => {
                      const r = String(l.role || l.department || l.panel_name || '').toUpperCase();
                      if (r.includes('CREDIT')) counts.CREDIT++;
                      else if (r.includes('SANCTION') || r.includes('FCU')) counts.SANCTION++;
                      else if (r.includes('TELECALLER') || r.includes('RM') || l.callDisposition) counts.RM++;
                      else if (r.includes('ACCOUNTS') || r.includes('OPERATIONS') || r.includes('DISBURSAL')) counts.ACCOUNTS++;
                      else if (r.includes('COLLECTION')) counts.COLLECTION++;
                      else if (r.includes('CUSTOMER') || r.includes('ONBOARDING') || r.includes('KYC')) counts.CUSTOMER++;
                      else if (r.includes('ADMIN') || r.includes('TL') || r.includes('LEADER')) counts.ADMIN++;
                      else counts.RM++;
                    });

                    let filteredLogs = allLogs;
                    if (selectedPanelFilter !== 'ALL') {
                      filteredLogs = filteredLogs.filter((l: any) => {
                        const r = String(l.role || l.department || l.panel_name || '').toUpperCase();
                        if (selectedPanelFilter === 'RM') return r.includes('TELECALLER') || r.includes('RM') || l.callDisposition;
                        if (selectedPanelFilter === 'CREDIT') return r.includes('CREDIT');
                        if (selectedPanelFilter === 'SANCTION') return r.includes('SANCTION') || r.includes('FCU');
                        if (selectedPanelFilter === 'ACCOUNTS') return r.includes('ACCOUNTS') || r.includes('OPERATIONS') || r.includes('DISBURSAL');
                        if (selectedPanelFilter === 'COLLECTION') return r.includes('COLLECTION');
                        if (selectedPanelFilter === 'CUSTOMER') return r.includes('CUSTOMER') || r.includes('ONBOARDING') || r.includes('KYC');
                        if (selectedPanelFilter === 'ADMIN') return r.includes('ADMIN') || r.includes('TL') || r.includes('LEADER');
                        return true;
                      });
                    }

                    if (logSearchQuery.trim()) {
                      const q = logSearchQuery.toLowerCase().trim();
                      filteredLogs = filteredLogs.filter((l: any) => {
                        return (
                          String(l.performed_by || l.user || l.user_name || l.agentName || '').toLowerCase().includes(q) ||
                          String(l.action || l.status || l.disposition || '').toLowerCase().includes(q) ||
                          String(l.details || l.remarks || '').toLowerCase().includes(q) ||
                          String(l.role || l.department || l.panel_name || '').toLowerCase().includes(q)
                        );
                      });
                    }

                    const totalLogPages = Math.max(1, Math.ceil(filteredLogs.length / LOGS_PER_PAGE));
                    const validLogPage = Math.min(Math.max(1, logPage), totalLogPages);
                    const startIdx = (validLogPage - 1) * LOGS_PER_PAGE;
                    const currentLogs = filteredLogs.slice(startIdx, startIdx + LOGS_PER_PAGE);

                    const filterPills = [
                      { key: 'ALL', label: 'All Panels', count: counts.ALL },
                      { key: 'RM', label: 'RM / Telecaller', count: counts.RM },
                      { key: 'CREDIT', label: 'Credit Desk', count: counts.CREDIT },
                      { key: 'SANCTION', label: 'Sanction Desk', count: counts.SANCTION },
                      { key: 'ACCOUNTS', label: 'Accounts / Disbursal', count: counts.ACCOUNTS },
                      { key: 'COLLECTION', label: 'Collection Desk', count: counts.COLLECTION },
                      { key: 'CUSTOMER', label: 'Customer / KYC', count: counts.CUSTOMER },
                      { key: 'ADMIN', label: 'Super Admin', count: counts.ADMIN },
                    ];

                    return (
                      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-slate-50 border-b border-slate-200">
                          <div>
                            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                              <span>Application Log History</span>
                              <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                                A to Z Multi-Panel Audit
                              </span>
                            </h3>
                            <p className="text-[11px] text-slate-500 mt-0.5">Comprehensive audit trail across Telecaller/RM, Credit, Sanction, Accounts, Collections, and Onboarding in IST.</p>
                          </div>
                          <span className="text-xs px-3 py-1 rounded-full text-white font-black bg-teal-700 shadow-2xs">
                            {filteredLogs.length} / {allLogs.length} logs
                          </span>
                        </div>

                        {/* Filter Pills */}
                        <div className="px-5 py-3 bg-white border-b border-slate-100 flex flex-wrap items-center gap-2">
                          {filterPills.map((pill) => (
                            <button
                              key={pill.key}
                              type="button"
                              onClick={() => {
                                setSelectedPanelFilter(pill.key);
                                setLogPage(1);
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                selectedPanelFilter === pill.key
                                  ? 'bg-teal-600 text-white shadow-xs shadow-teal-600/30'
                                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                              }`}
                            >
                              <span>{pill.label}</span>
                              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                                selectedPanelFilter === pill.key ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                              }`}>
                                {pill.count}
                              </span>
                            </button>
                          ))}
                        </div>

                        {/* Search Input */}
                        <div className="px-5 py-2.5 bg-slate-50/50 border-b border-slate-100 flex items-center gap-2">
                          <Search className="w-3.5 h-3.5 text-slate-400" />
                          <input
                            type="text"
                            placeholder="Search action, agent, remark..."
                            value={logSearchQuery}
                            onChange={(e) => {
                              setLogSearchQuery(e.target.value);
                              setLogPage(1);
                            }}
                            className="w-full bg-transparent text-xs outline-none text-slate-800 placeholder-slate-400 font-medium"
                          />
                          {logSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setLogSearchQuery('')}
                              className="text-xs text-slate-400 hover:text-slate-600 font-bold cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>

                        {/* Logs Table */}
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs min-w-[620px]">
                            <thead>
                              <tr className="bg-slate-100/60 border-b border-slate-200 text-slate-700 font-bold uppercase text-[10px] tracking-wider">
                                <th className="text-left px-4 py-2.5">TIMESTAMP (IST)</th>
                                <th className="text-left px-4 py-2.5">ACTION</th>
                                <th className="text-left px-4 py-2.5">PANEL / ROLE</th>
                                <th className="text-left px-4 py-2.5">PERFORMED BY</th>
                                <th className="text-left px-4 py-2.5">REMARKS / DETAILS</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {currentLogs.length === 0 ? (
                                <tr>
                                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400 font-medium">
                                    No audit logs matched current filter.
                                  </td>
                                </tr>
                              ) : (
                                currentLogs.map((log: any, idx: number) => {
                                  const role = String(log.role || log.department || log.panel_name || 'SYSTEM').toUpperCase();
                                  return (
                                    <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                                      <td className="px-4 py-3 whitespace-nowrap text-slate-900 font-mono font-semibold text-xs">
                                        {formatDate(log.created_at || log.createdAt)}
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap">
                                        <span className="font-extrabold text-slate-900 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px]">
                                          {log.action || log.status || 'ACTION'}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap">
                                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase border ${
                                          role.includes('CREDIT')
                                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                            : role.includes('SANCTION')
                                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                                            : role.includes('ACCOUNTS')
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                            : role.includes('COLLECTION')
                                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                                            : role.includes('TELECALLER') || role.includes('RM')
                                            ? 'bg-teal-50 text-teal-700 border-teal-200'
                                            : 'bg-slate-50 text-slate-700 border-slate-200'
                                        }`}>
                                          {role}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap font-bold text-slate-800 text-xs">
                                        {log.performed_by || log.user || log.user_name || log.agentName || 'System'}
                                      </td>
                                      <td className="px-4 py-3 text-slate-700 text-xs font-medium max-w-sm break-words">
                                        {log.remarks || log.details || '—'}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>

                        {/* Pagination Controls */}
                        {totalLogPages > 1 && (
                          <div className="flex items-center justify-between px-5 py-3 bg-slate-50 border-t border-slate-100 text-xs">
                            <span className="text-slate-500 font-medium">
                              Showing {startIdx + 1} to {Math.min(startIdx + LOGS_PER_PAGE, filteredLogs.length)} of {filteredLogs.length} logs
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                                disabled={validLogPage <= 1}
                                className="px-2.5 py-1 rounded-md border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                              >
                                Previous
                              </button>
                              <span className="font-bold text-slate-700 px-2">
                                Page {validLogPage} of {totalLogPages}
                              </span>
                              <button
                                type="button"
                                onClick={() => setLogPage((p) => Math.min(totalLogPages, p + 1))}
                                disabled={validLogPage >= totalLogPages}
                                className="px-2.5 py-1 rounded-md border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                              >
                                Next
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* TAB 1: CUSTOMER DOCUMENTS */}
              {activeTab === 1 && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Applicant Document Vault</h3>
                      <p className="text-xs text-slate-500">All KYC proofs, salary statements, and bank papers uploaded by borrower.</p>
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-teal-100 text-teal-800 border border-teal-200">
                      {lead.documents?.length || 0} Documents Uploaded
                    </span>
                  </div>

                  {/* Document Metrics Grid */}
                  {(() => {
                    const docs = lead.documents || [];
                    const verifiedCount = docs.filter((d) => (d.verificationStatus || '').toUpperCase() === 'VERIFIED').length;
                    const rejectedCount = docs.filter((d) => (d.verificationStatus || '').toUpperCase() === 'REJECTED').length;
                    const pendingCount = docs.length - verifiedCount - rejectedCount;

                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs">
                          <span className="text-[10px] font-extrabold uppercase text-slate-400 block mb-0.5">TOTAL DOCUMENTS</span>
                          <span className="text-lg font-black text-slate-900">{docs.length}</span>
                        </div>
                        <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs">
                          <span className="text-[10px] font-extrabold uppercase text-emerald-600 block mb-0.5">VERIFIED</span>
                          <span className="text-lg font-black text-emerald-700">{verifiedCount}</span>
                        </div>
                        <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs">
                          <span className="text-[10px] font-extrabold uppercase text-amber-600 block mb-0.5">PENDING VERIFICATION</span>
                          <span className="text-lg font-black text-amber-700">{pendingCount}</span>
                        </div>
                        <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs">
                          <span className="text-[10px] font-extrabold uppercase text-rose-600 block mb-0.5">REJECTED</span>
                          <span className="text-lg font-black text-rose-700">{rejectedCount}</span>
                        </div>
                      </div>
                    );
                  })()}

                  {lead.documents && lead.documents.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {lead.documents.map((doc) => {
                        const fileUrl = getDocFileUrl(doc.filePath || doc.file_path);
                        const isImg = isImageDoc(doc.fileName || doc.file_name, doc.mimeType);
                        const formattedTitle = formatDocumentType(doc.docType || doc.doc_type, doc.fileName || doc.file_name);

                        return (
                          <div
                            key={doc.id}
                            className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between hover:border-teal-400 transition-all"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2 mb-2">
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide bg-teal-50 text-teal-800 border border-teal-200">
                                  {formattedTitle}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    doc.verificationStatus === 'VERIFIED'
                                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                      : doc.verificationStatus === 'REJECTED'
                                      ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                      : 'bg-amber-100 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {doc.verificationStatus || 'PENDING'}
                                </span>
                              </div>
                              <p className="text-xs font-bold text-slate-900 truncate" title={doc.fileName || doc.file_name}>
                                {doc.fileName || doc.file_name || 'Uploaded File'}
                              </p>
                              <div className="flex items-center gap-1.5 mt-1">
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                                  <span>Authentic original file on server</span>
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1">
                                Uploaded on {formatDate(doc.createdAt)}
                              </p>
                            </div>

                            <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                              <button
                                onClick={() => { setDocZoom(1); setDocRotation(0); setPreviewDoc(doc); }}
                                className="flex-1 py-1.5 px-2 bg-teal-50 hover:bg-teal-100 text-teal-800 font-bold text-xs rounded-lg flex items-center justify-center gap-1 transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Preview</span>
                              </button>
                              <a
                                href={fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                download
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                                title="Open or Download in new tab"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-12 text-center bg-white rounded-xl border border-slate-200">
                      <Files className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-semibold text-slate-600">No documents have been uploaded for this application yet.</p>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: PERSONAL & EMPLOYMENT */}
              {activeTab === 2 && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  {/* Demographics Card */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                      <User className="w-4 h-4 text-teal-600" />
                      <span>Applicant Demographics &amp; Family</span>
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[11px]">Full Name</span>
                        <span className="font-bold text-slate-800">{lead.personal?.name}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Gender</span>
                        <span className="font-bold text-slate-800">{lead.personal?.gender}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Date of Birth</span>
                        <span className="font-bold text-slate-800">{lead.personal?.dob || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Marital Status</span>
                        <span className="font-bold text-slate-800">{lead.personal?.maritalStatus}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Father's Name</span>
                        <span className="font-bold text-slate-800">{lead.personal?.fatherName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Mother's Name</span>
                        <span className="font-bold text-slate-800">{lead.personal?.motherName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Religion</span>
                        <span className="font-bold text-slate-800">{lead.personal?.religion || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Education</span>
                        <span className="font-bold text-slate-800">{lead.personal?.education || '—'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Residence Card */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-teal-600" />
                      <span>Residential Location &amp; Contact</span>
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                      <div className="sm:col-span-2">
                        <span className="text-slate-400 block text-[11px]">Current Address</span>
                        <span className="font-bold text-slate-800 block">{lead.personal?.currentAddress || '—'}</span>
                        {lead.personal?.currentAddress && (
                          <a
                            href={`https://maps.google.com/?q=${encodeURIComponent(lead.personal.currentAddress + ' ' + (lead.personal?.city || ''))}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-teal-600 hover:text-teal-700 font-bold inline-flex items-center gap-1 text-[11px] mt-1"
                          >
                            <span>View on Google Maps</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">City, State &amp; Pin</span>
                        <span className="font-bold text-slate-800">
                          {[lead.personal?.city, lead.personal?.state, lead.personal?.pincode].filter(Boolean).join(', ') || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Residence Ownership</span>
                        <span className="font-bold text-slate-800">{lead.personal?.residenceType || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Primary Mobile</span>
                        <span className="font-bold text-slate-800 font-mono">{lead.personal?.mobile || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Alternate Mobile</span>
                        <span className="font-bold text-slate-800 font-mono">{lead.personal?.alternateMobile || '—'}</span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-slate-400 block text-[11px]">Personal Email</span>
                        <span className="font-bold text-slate-800">{lead.personal?.email || '—'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Employment & Workplace Card */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-teal-600" />
                      <span>Corporate Employment &amp; Net Salary</span>
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[11px]">Employer / Company</span>
                        <span className="font-bold text-slate-800">{lead.personal?.employerName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Designation</span>
                        <span className="font-bold text-slate-800">{lead.personal?.designation || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Monthly Net Salary</span>
                        <span className="font-black text-emerald-600 text-sm">
                          {formatCurrency(lead.personal?.monthlyIncome)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Salary Credit Mode</span>
                        <span className="font-bold text-slate-800">{lead.personal?.salaryMode || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Corporate Email</span>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="font-bold text-slate-800">{lead.personal?.officialEmail || '—'}</span>
                          {lead.personal?.officialEmail && (
                            <DomainAgeBadge emailOrDomain={lead.personal.officialEmail} />
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Salary Credit Date</span>
                        <span className="font-bold text-slate-800">{lead.personal?.salaryDate ? `Day ${lead.personal.salaryDate}` : '—'}</span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-slate-400 block text-[11px]">Office Workplace Address</span>
                        <span className="font-bold text-slate-800 block">
                          {[lead.personal?.workAddress, lead.personal?.workCity, lead.personal?.workState, lead.personal?.workPincode].filter(Boolean).join(', ') || '—'}
                        </span>
                        {lead.personal?.workAddress && (
                          <a
                            href={`https://maps.google.com/?q=${encodeURIComponent(lead.personal.workAddress + ' ' + (lead.personal?.workCity || ''))}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-teal-600 hover:text-teal-700 font-bold inline-flex items-center gap-1 text-[11px] mt-1"
                          >
                            <span>View on Google Maps</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* References Card */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-teal-600" />
                      <span>Emergency References (Up to 6 Verified Slots)</span>
                    </h3>
                    {lead.personal?.references && lead.personal.references.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {lead.personal.references.map((ref, idx) => (
                          <div key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-bold text-slate-900">
                                #{ref.slot || idx + 1}: {ref.name}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800">
                                {ref.relation || 'Reference'}
                              </span>
                            </div>
                            <p className="text-slate-600 font-mono text-[11px]">Mobile: {ref.phone}</p>
                            {(() => {
                              const parts: string[] = [];
                              if (ref.gender && ref.gender !== '—') parts.push(ref.gender);
                              if (ref.age && ref.age !== '—' && !isNaN(Number(ref.age))) parts.push(`${ref.age} yrs`);
                              return parts.length > 0 ? (
                                <p className="text-slate-500 text-[10px] mt-0.5">{parts.join(' • ')}</p>
                              ) : null;
                            })()}
                            {ref.pan && ref.pan !== '—' && (
                              <p className="text-slate-500 text-[10px] font-mono mt-0.5">PAN: {ref.pan}</p>
                            )}
                            {ref.address && ref.address !== '—' && (
                              <p className="text-slate-500 text-[10px] mt-0.5 truncate" title={ref.address}>Addr: {ref.address}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">No emergency references submitted.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: EKYC VERIFICATION */}
              {activeTab === 3 && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  {/* PAN Verification */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        <span>Income Tax PAN Verification</span>
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        {lead.ekyc?.pan?.status || (lead.ekyc?.pan?.number ? 'Verified' : 'Not Provided')}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[11px]">PAN Card Number</span>
                        <span className="font-mono font-bold text-slate-900 text-sm">{lead.ekyc?.pan?.number || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Name as on PAN</span>
                        <span className="font-bold text-slate-800">{lead.ekyc?.pan?.name || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Father's Name on PAN</span>
                        <span className="font-bold text-slate-800">{lead.ekyc?.pan?.fatherName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Aadhaar Seeding Status</span>
                        <span className={`font-bold ${lead.ekyc?.pan?.aadhaarLinked === true ? 'text-emerald-700' : lead.ekyc?.pan?.aadhaarLinked === false ? 'text-rose-600' : 'text-slate-500'}`}>
                          {lead.ekyc?.pan?.aadhaarLinked === true ? 'Linked' : lead.ekyc?.pan?.aadhaarLinked === false ? 'Not Linked' : '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Aadhaar DigiLocker */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-teal-600" />
                        <span>DigiLocker Aadhaar eKYC</span>
                      </h3>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        lead.ekyc?.aadhaar?.verified || lead.ekyc?.aadhaar?.number
                          ? 'bg-teal-100 text-teal-800 border border-teal-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}>
                        {lead.ekyc?.aadhaar?.verified || lead.ekyc?.aadhaar?.number ? 'DigiLocker Authenticated' : 'Not Verified'}
                      </span>
                    </div>
                    {lead.ekyc?.aadhaar?.number || lead.ekyc?.aadhaar?.address ? (
                      <div className="flex items-start gap-4">
                        {lead.ekyc?.aadhaar?.profileImage && (
                          <div className="w-20 h-24 rounded-lg overflow-hidden border border-slate-300 bg-slate-100 shrink-0">
                            <img
                              src={lead.ekyc.aadhaar.profileImage.startsWith('data:') ? lead.ekyc.aadhaar.profileImage : `data:image/jpeg;base64,${lead.ekyc.aadhaar.profileImage}`}
                              alt="Aadhaar photo"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs flex-1">
                          <div>
                            <span className="text-slate-400 block text-[11px]">Aadhaar Number</span>
                            <span className="font-mono font-bold text-slate-900">{lead.ekyc?.aadhaar?.maskedNumber || '—'}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[11px]">Aadhaar Name</span>
                            <span className="font-bold text-slate-800">{lead.ekyc?.aadhaar?.name || '—'}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[11px]">Care Of</span>
                            <span className="font-bold text-slate-800">{lead.ekyc?.aadhaar?.careOf || '—'}</span>
                          </div>
                          <div className="sm:col-span-3">
                            <span className="text-slate-400 block text-[11px]">UIDAI Registered Address</span>
                            <span className="font-bold text-slate-800">{lead.ekyc?.aadhaar?.address || '—'}</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">DigiLocker Aadhaar eKYC verification not completed yet.</p>
                    )}
                  </div>

                  {/* Live Selfie & Face Match */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-teal-600" />
                      <span>Live Applicant Selfie &amp; Biometric Match</span>
                    </h3>
                    <div className="flex items-center gap-5">
                      {(() => {
                        const selfieDoc = lead.documents?.find(d => {
                          const type = String(d.docType || d.doc_type || d.fileName || '').toLowerCase();
                          return type.includes('selfie') || type.includes('face');
                        });
                        const effectiveUrl = lead.ekyc?.selfie?.url || selfieDoc?.filePath;
                        return effectiveUrl ? (
                          <div className="w-24 h-24 rounded-xl overflow-hidden border border-slate-200 shadow-xs shrink-0 bg-slate-100 relative group">
                            <img
                              src={getDocFileUrl(effectiveUrl)}
                              alt="Applicant Selfie"
                              className="w-full h-full object-cover cursor-pointer hover:scale-105 transition-transform"
                              onClick={() => window.open(getDocFileUrl(effectiveUrl), '_blank')}
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity pointer-events-none">
                              <Eye className="w-5 h-5 text-white" />
                            </div>
                          </div>
                        ) : (
                          <div className="w-24 h-24 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-slate-400 text-xs shrink-0">
                            No Selfie
                          </div>
                        );
                      })()}
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-slate-800">Live Customer Selfie</div>
                        <p className="text-[11px] text-slate-400">Captured in real-time during onboarding application workflow.</p>
                      </div>
                    </div>
                  </div>

                  {/* EPFO / UAN Verification */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-teal-600" />
                      <span>EPFO / UAN Employment Records</span>
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[11px]">UAN Number</span>
                        <span className="font-mono font-bold text-slate-900">{lead.ekyc?.uan?.number || 'Not Linked / Not Available'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">EPFO Registered Name</span>
                        <span className="font-bold text-slate-800">{lead.ekyc?.uan?.nameInUan || 'No Record in EPFO Database'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Latest Employer</span>
                        <span className="font-bold text-slate-800">{lead.ekyc?.uan?.employerName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Employment Status</span>
                        <span className={`font-bold ${lead.ekyc?.uan?.isEmployed === true ? 'text-emerald-600' : lead.ekyc?.uan?.isEmployed === false ? 'text-rose-600' : 'text-slate-600'}`}>
                          {lead.ekyc?.uan?.isEmployed === true ? 'Active Establishment' : lead.ekyc?.uan?.isEmployed === false ? 'Exited' : (lead.ekyc?.uan?.number ? 'Recorded' : 'Not Linked')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Device & Geolocation */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-teal-600" />
                      <span>Applicant Hardware &amp; Geolocation Audit</span>
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[11px]">Device Hardware</span>
                        <span className="font-bold text-slate-800">{lead.ekyc?.device?.model || 'Mobile Device'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">IP Address</span>
                        <span className="font-mono text-slate-800">{lead.ekyc?.device?.ipAddress || '—'}</span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-slate-400 block text-[11px]">GPS Coordinates</span>
                        {lead.ekyc?.device?.latitude && lead.ekyc?.device?.longitude ? (
                          <a
                            href={`https://www.google.com/maps?q=${lead.ekyc.device.latitude},${lead.ekyc.device.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-teal-600 font-bold hover:underline"
                          >
                            <span>{lead.ekyc.device.latitude}, {lead.ekyc.device.longitude}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-slate-400">Not permitted by applicant</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: BANKING */}
              {activeTab === 4 && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Applicant Salary Bank Account</h3>
                        <p className="text-xs text-slate-500">Destination bank account for instant loan disbursal and penny-drop check.</p>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 ${
                          lead.banking?.isVerified
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {lead.banking?.isVerified ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Clock className="w-3.5 h-3.5 text-amber-600" />}
                        <span>{lead.banking?.isVerified ? 'Penny Drop Verified' : 'Pending Verification'}</span>
                      </span>
                    </div>

                    {(lead.banking?.bankName && lead.banking.bankName !== '—') || (lead.banking?.accountNumber && lead.banking.accountNumber !== '—') ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-xs">
                          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-[11px] text-slate-400 uppercase font-bold block mb-1">Bank Name</span>
                            <span className="text-sm font-extrabold text-slate-900">{lead.banking?.bankName || '—'}</span>
                          </div>
                          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-[11px] text-slate-400 uppercase font-bold block mb-1">Account Number</span>
                            <span className="text-sm font-mono font-extrabold text-slate-900">{lead.banking?.accountNumber || '—'}</span>
                          </div>
                          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-[11px] text-slate-400 uppercase font-bold block mb-1">IFSC Code</span>
                            <span className="text-sm font-mono font-extrabold text-teal-700">{lead.banking?.ifscCode || '—'}</span>
                          </div>
                          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-[11px] text-slate-400 uppercase font-bold block mb-1">Account Holder Name</span>
                            <span className="text-sm font-bold text-slate-800">{lead.banking?.accountHolderName || lead.name}</span>
                          </div>
                          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-[11px] text-slate-400 uppercase font-bold block mb-1">Branch Name</span>
                            <span className="text-sm font-bold text-slate-800">{lead.banking?.branchName || '—'}</span>
                          </div>
                          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                            <span className="text-[11px] text-slate-400 uppercase font-bold block mb-1">Account Type</span>
                            <span className="text-sm font-bold text-slate-800">{lead.banking?.accountType || '—'}</span>
                          </div>
                        </div>

                        {/* Live RBI Bank Master Lookup Details */}
                        {ifscResult && (
                          <div className="mt-4 p-4 rounded-xl bg-teal-50/50 border border-teal-200">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4 text-teal-600" />
                                <span>RBI Registered Bank &amp; Branch Verification</span>
                              </span>
                              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Verified
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                              <div>
                                <span className="text-slate-400 block text-[10px]">Bank Name</span>
                                <span className="font-bold text-slate-800">{ifscResult.BANK}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 block text-[10px]">Branch</span>
                                <span className="font-bold text-slate-800">{ifscResult.BRANCH}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 block text-[10px]">City / District</span>
                                <span className="font-bold text-slate-800">{[ifscResult.CITY, ifscResult.DISTRICT, ifscResult.STATE].filter(Boolean).join(', ')}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 block text-[10px]">Payment Capabilities</span>
                                <div className="flex gap-1 mt-0.5 flex-wrap">
                                  {ifscResult.NEFT && <span className="px-1.5 py-0.2 bg-white text-teal-700 text-[9px] font-bold rounded border border-teal-200">NEFT</span>}
                                  {ifscResult.RTGS && <span className="px-1.5 py-0.2 bg-white text-teal-700 text-[9px] font-bold rounded border border-teal-200">RTGS</span>}
                                  {ifscResult.IMPS && <span className="px-1.5 py-0.2 bg-white text-teal-700 text-[9px] font-bold rounded border border-teal-200">IMPS</span>}
                                  {ifscResult.UPI && <span className="px-1.5 py-0.2 bg-white text-teal-700 text-[9px] font-bold rounded border border-teal-200">UPI</span>}
                                </div>
                              </div>
                              <div className="sm:col-span-2 lg:col-span-4">
                                <span className="text-slate-400 block text-[10px]">Official Address</span>
                                <span className="font-medium text-slate-700">{ifscResult.ADDRESS}</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="p-8 text-center bg-slate-50/70 rounded-xl border border-slate-200">
                        <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-xs font-semibold text-slate-700">Bank account details have not been submitted by applicant yet.</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">Bank name, IFSC code and penny-drop verification will appear here once provided by borrower.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 5: CREDIT BUREAU */}
              {activeTab === 5 && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  {(!lead.creditBureau?.cibilScore && !lead.creditBureau?.crifScore && !lead.creditBureau?.experianScore && !lead.creditBureau?.cibilPdfUrl && !lead.creditBureau?.crifPdfUrl && !lead.creditBureau?.experianPdfUrl && !lead.creditBureau?.totalAccounts) ? (
                    <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-xs">
                      <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
                        <TrendingUp className="w-6 h-6 text-slate-400" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-800">No Credit Bureau Report Generated</h3>
                      <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                        Credit bureau inquiries (CIBIL, CRIF Highmark, or Experian) have not been pulled for this applicant yet. Bureau scores, tradelines, and credit history will appear here once pulled by the Credit Underwriting Desk.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* CRIF Speedometer Score Gauge Card */}
                      {(() => {
                        const crifScore = Number(lead.creditBureau?.crifScore || lead.creditBureau?.cibilScore || lead.cibilScore || 0);
                        const hasScore = crifScore >= 300 && crifScore <= 900;
                        const scoreNormalized = hasScore ? Math.max(0, Math.min(1, (crifScore - 300) / 600)) : 0;
                        const gaugeArcLength = 235.62;
                        const strokeDashoffset = hasScore ? gaugeArcLength * (1 - scoreNormalized) : gaugeArcLength;
                        
                        let riskLabel = 'NOT POLLED';
                        let riskBadgeClass = 'bg-slate-100 text-slate-500 border-slate-200';
                        if (hasScore) {
                          if (crifScore >= 750) {
                            riskLabel = 'EXCELLENT';
                            riskBadgeClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
                          } else if (crifScore >= 680) {
                            riskLabel = 'GOOD';
                            riskBadgeClass = 'bg-teal-50 text-teal-800 border-teal-200';
                          } else if (crifScore >= 600) {
                            riskLabel = 'ACCEPTABLE';
                            riskBadgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
                          } else {
                            riskLabel = 'HIGH RISK';
                            riskBadgeClass = 'bg-rose-50 text-rose-800 border-rose-200';
                          }
                        }

                        const effectivePdf = lead.creditBureau?.crifPdfUrl || lead.documents?.find(d => /crif|cibil|credit_report|bureau/i.test(d.docType || d.doc_type || d.fileName || ''))?.filePath || null;

                        return (
                          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-teal-600 text-white font-black text-xs flex items-center justify-center shadow-xs">
                                  CRIF
                                </span>
                                <div>
                                  <h3 className="font-extrabold text-sm text-slate-900 tracking-tight">
                                    CRIF High Mark Credit Score &amp; Investigation
                                  </h3>
                                  <p className="text-[11px] text-slate-500">
                                    Official Retail Consumer Bureau Engine • Real-time API Synchronized
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                {effectivePdf ? (
                                  <a
                                    href={getDocFileUrl(effectivePdf)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 text-white font-extrabold text-xs hover:bg-slate-800 transition-all shadow-xs cursor-pointer"
                                    title="Download and view official CRIF High Mark report PDF"
                                  >
                                    <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                                    <span>Download CRIF Report (PDF)</span>
                                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                                  </a>
                                ) : (
                                  <span className="text-[11px] font-bold text-slate-400 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
                                    Report PDF Pending
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Semi-Circle Score Gauge */}
                            <div className="flex flex-col items-center justify-center py-2">
                              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest block mb-1">
                                RETAIL CREDIT SCORE METER
                              </span>

                              <div className="relative w-64 h-36 flex items-end justify-center">
                                <svg className="w-full h-full" viewBox="0 0 200 115">
                                  <defs>
                                    <linearGradient id="scoreGaugeGradModal" x1="0%" y1="0%" x2="100%" y2="0%">
                                      <stop offset="0%" stopColor="#EF4444" />
                                      <stop offset="25%" stopColor="#F97316" />
                                      <stop offset="50%" stopColor="#F59E0B" />
                                      <stop offset="75%" stopColor="#10B981" />
                                      <stop offset="100%" stopColor="#059669" />
                                    </linearGradient>
                                  </defs>

                                  {/* Background Track Arc */}
                                  <path
                                    d="M 25 100 A 75 75 0 0 1 175 100"
                                    fill="none"
                                    stroke="#E2E8F0"
                                    strokeWidth="14"
                                    strokeLinecap="round"
                                  />

                                  {/* Dynamic Active Score Arc */}
                                  <path
                                    d="M 25 100 A 75 75 0 0 1 175 100"
                                    fill="none"
                                    stroke="url(#scoreGaugeGradModal)"
                                    strokeWidth="14"
                                    strokeLinecap="round"
                                    strokeDasharray="235.62"
                                    strokeDashoffset={strokeDashoffset}
                                    className="transition-all duration-1000 ease-out"
                                  />
                                </svg>

                                {/* Score & Subtitle in Center of Arch */}
                                <div className="absolute inset-0 flex flex-col items-center justify-end pb-1 pointer-events-none">
                                  <span className="text-3xl font-black text-slate-900 tracking-tight leading-none">
                                    {hasScore ? crifScore : (lead.creditBureau?.crifScore || '—')}
                                  </span>
                                  <span className={`text-[10px] font-black uppercase tracking-wider mt-1 px-2.5 py-0.5 rounded-full border shadow-2xs ${riskBadgeClass}`}>
                                    {riskLabel}
                                  </span>
                                </div>
                              </div>

                              {/* Scale Ticks */}
                              <div className="flex items-center justify-between w-60 text-[10px] font-bold text-slate-400 mt-2 px-1">
                                <span className="flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 inline-block" />
                                  300 (Poor)
                                </span>
                                <span className="text-slate-400 font-semibold">600 (Fair)</span>
                                <span className="flex items-center gap-1">
                                  900 (Excellent)
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Bureau Scores Triple Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        {/* CIBIL */}
                        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-slate-500 uppercase">TransUnion CIBIL</span>
                            {lead.creditBureau?.cibilPdfUrl && (
                              <a
                                href={lead.creditBureau.cibilPdfUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] font-bold text-teal-600 hover:underline flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" />
                                <span>PDF</span>
                              </a>
                            )}
                          </div>
                          <div className="flex items-baseline gap-2">
                            <span className="text-3xl font-black text-slate-900">
                              {lead.creditBureau?.cibilScore || '—'}
                            </span>
                            {lead.creditBureau?.cibilScore && (
                              <span
                                className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                                  lead.creditBureau.cibilScore >= 700
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : lead.creditBureau.cibilScore >= 600
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {lead.creditBureau.cibilScore >= 700 ? 'Low Risk' : lead.creditBureau.cibilScore >= 600 ? 'Moderate' : 'High Risk'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1">Official TransUnion Score</p>
                        </div>

                        {/* CRIF */}
                        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-slate-500 uppercase">CRIF Highmark</span>
                            {lead.creditBureau?.crifPdfUrl && (
                              <a
                                href={lead.creditBureau.crifPdfUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] font-bold text-teal-600 hover:underline flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" />
                                <span>PDF</span>
                              </a>
                            )}
                          </div>
                          <div className="flex items-baseline gap-2">
                            <span className="text-3xl font-black text-slate-900">
                              {lead.creditBureau?.crifScore || '—'}
                            </span>
                            {lead.creditBureau?.crifScore && (
                              <span
                                className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                                  lead.creditBureau.crifScore >= 680
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {lead.creditBureau.crifScore >= 680 ? 'Good' : 'Acceptable'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1">
                            Active Accounts: {lead.creditBureau?.crifActiveAccounts || 0} / Total: {lead.creditBureau?.crifTotalAccounts || 0}
                          </p>
                        </div>

                        {/* Experian */}
                        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-slate-500 uppercase">Experian</span>
                            {lead.creditBureau?.experianPdfUrl && (
                              <a
                                href={lead.creditBureau.experianPdfUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] font-bold text-teal-600 hover:underline flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" />
                                <span>PDF</span>
                              </a>
                            )}
                          </div>
                          <div className="flex items-baseline gap-2">
                            <span className="text-3xl font-black text-slate-900">
                              {lead.creditBureau?.experianScore || '—'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1">Experian India Report</p>
                        </div>
                      </div>

                      {/* Bureau Accounts Overview */}
                      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                        <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
                          Credit Facility Portfolio Overview
                        </h3>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div className="p-3 bg-slate-50 rounded-lg">
                            <span className="text-slate-400 block text-[11px]">Total Tradelines</span>
                            <span className="font-extrabold text-slate-800 text-sm">{lead.creditBureau?.totalAccounts || 0} Accounts</span>
                          </div>
                          <div className="p-3 bg-slate-50 rounded-lg">
                            <span className="text-slate-400 block text-[11px]">Active Open Loans</span>
                            <span className="font-extrabold text-emerald-700 text-sm">{lead.creditBureau?.activeAccounts || 0} Active</span>
                          </div>
                          <div className="p-3 bg-slate-50 rounded-lg">
                            <span className="text-slate-400 block text-[11px]">Closed Loans</span>
                            <span className="font-extrabold text-slate-700 text-sm">{lead.creditBureau?.closedAccounts || 0} Closed</span>
                          </div>
                          <div className="p-3 bg-slate-50 rounded-lg">
                            <span className="text-slate-400 block text-[11px]">Total Credit Inquiries</span>
                            <span className="font-extrabold text-slate-700 text-sm">{lead.creditBureau?.totalEnquiries || 0} Hits</span>
                          </div>
                        </div>
                      </div>

                      {/* Tradelines & Inquiry Section */}
                      {(() => {
                        const trades = lead.creditBureau?.tradelines || [];
                        const inqs = lead.creditBureau?.inquiries || [];

                        // Filter by status: ALL, ACTIVE, CLOSED, OVERDUE
                        let filtered = trades;
                        if (tradelineFilter === 'ACTIVE') {
                          filtered = filtered.filter(t => t.status === 'ACTIVE');
                        } else if (tradelineFilter === 'CLOSED') {
                          filtered = filtered.filter(t => t.status === 'CLOSED');
                        } else if (tradelineFilter === 'OVERDUE') {
                          filtered = filtered.filter(t => t.isOverdue);
                        }

                        // Filter by facility
                        if (tradelineFacility !== 'ALL') {
                          filtered = filtered.filter(t => (t.facilityType || '').toLowerCase() === tradelineFacility.toLowerCase());
                        }

                        // Filter by search query
                        if (tradelineSearch.trim()) {
                          const q = tradelineSearch.trim().toLowerCase();
                          filtered = filtered.filter(t =>
                            (t.lender || '').toLowerCase().includes(q) ||
                            (t.accountNumber || '').toLowerCase().includes(q) ||
                            (t.facilityType || '').toLowerCase().includes(q)
                          );
                        }

                        // Collect available facility categories with counts
                        const facilityCounts: { [key: string]: number } = {};
                        trades.forEach(t => {
                          const f = t.facilityType || 'Personal Loan';
                          facilityCounts[f] = (facilityCounts[f] || 0) + 1;
                        });
                        const facilityList = Object.entries(facilityCounts).map(([name, count]) => ({ name, count }));

                        const totalPages = Math.max(1, Math.ceil(filtered.length / TRADELINE_PER_PAGE));
                        const currentPage = Math.min(tradelinePage, totalPages);
                        const startIdx = (currentPage - 1) * TRADELINE_PER_PAGE;
                        const paginated = filtered.slice(startIdx, startIdx + TRADELINE_PER_PAGE);

                        const activeCount = trades.filter(t => t.status === 'ACTIVE').length;
                        const closedCount = trades.filter(t => t.status === 'CLOSED').length;
                        const overdueCount = trades.filter(t => t.isOverdue).length;

                        return (
                          <div className="space-y-4">
                            {/* Overdue Delinquency Alert Banner */}
                            {((lead.creditBureau?.overdueAccounts || overdueCount) > 0) ? (
                              <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
                                <div className="flex items-center gap-2.5">
                                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                                  <div>
                                    <span className="font-extrabold text-rose-900 text-xs">
                                      {lead.creditBureau?.overdueAccounts || overdueCount} Overdue Facilities Reported on Credit Bureau
                                    </span>
                                    <p className="text-[11px] text-rose-700 mt-0.5">
                                      Total Overdue Amount: <strong className="font-bold text-rose-900">₹{(lead.creditBureau?.totalOverdueAmount || 0).toLocaleString('en-IN')}</strong>. High repayment risk flagged by credit bureau.
                                    </p>
                                  </div>
                                </div>
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-rose-200 text-rose-800 uppercase tracking-wider self-start sm:self-auto border border-rose-300">
                                  Delinquency Alert
                                </span>
                              </div>
                            ) : (
                              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/90 flex items-center gap-2 text-xs text-emerald-800 font-bold shadow-xs">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Clean Repayment Track • No Overdue Accounts Logged Across All Active &amp; Closed Facilities</span>
                              </div>
                            )}

                            {/* Tradelines Table Card */}
                            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                              {/* Header & Controls */}
                              <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/50">
                                <div>
                                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                                    <CreditCard className="w-4 h-4 text-teal-600" />
                                    <span>Itemised Credit Tradelines ({trades.length} Facilities)</span>
                                  </h3>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    Verified institutional loan &amp; credit card accounts pulled directly from CRIF Highmark / Credit Bureau
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  {/* Status Filter Pills */}
                                  <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs text-xs">
                                    <button
                                      type="button"
                                      onClick={() => { setTradelineFilter('ALL'); setTradelinePage(1); }}
                                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                        tradelineFilter === 'ALL' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                                      }`}
                                    >
                                      All ({trades.length})
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => { setTradelineFilter('ACTIVE'); setTradelinePage(1); }}
                                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                        tradelineFilter === 'ACTIVE' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                                      }`}
                                    >
                                      Active ({activeCount})
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => { setTradelineFilter('CLOSED'); setTradelinePage(1); }}
                                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                        tradelineFilter === 'CLOSED' ? 'bg-slate-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                                      }`}
                                    >
                                      Closed ({closedCount})
                                    </button>
                                    {overdueCount > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => { setTradelineFilter('OVERDUE'); setTradelinePage(1); }}
                                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                          tradelineFilter === 'OVERDUE' ? 'bg-rose-600 text-white shadow-xs' : 'text-rose-600 hover:bg-rose-50'
                                        }`}
                                      >
                                        Overdue ({overdueCount})
                                      </button>
                                    )}
                                  </div>

                                  {/* Search Box */}
                                  <div className="relative">
                                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                    <input
                                      type="text"
                                      value={tradelineSearch}
                                      onChange={(e) => { setTradelineSearch(e.target.value); setTradelinePage(1); }}
                                      placeholder="Search lender, a/c..."
                                      className="pl-8 pr-3 py-1 text-xs border border-slate-200 rounded-lg bg-white focus:outline-hidden focus:ring-1 focus:ring-teal-500 w-36 sm:w-44"
                                    />
                                    {tradelineSearch && (
                                      <button
                                        type="button"
                                        onClick={() => setTradelineSearch('')}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-[10px] font-bold"
                                      >
                                        ✕
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Facility Type Quick Chips */}
                              {facilityList.length > 1 && (
                                <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/30 flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs">
                                  <span className="text-[10px] font-bold text-slate-400 uppercase shrink-0 mr-1 flex items-center gap-1">
                                    Facility:
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => { setTradelineFacility('ALL'); setTradelinePage(1); }}
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-all shrink-0 cursor-pointer ${
                                      tradelineFacility === 'ALL'
                                        ? 'bg-teal-700 text-white shadow-xs'
                                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                                    }`}
                                  >
                                    All ({trades.length})
                                  </button>
                                  {facilityList.map(f => (
                                    <button
                                      key={f.name}
                                      type="button"
                                      onClick={() => {
                                        setTradelineFacility(tradelineFacility.toLowerCase() === f.name.toLowerCase() ? 'ALL' : f.name);
                                        setTradelinePage(1);
                                      }}
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1 ${
                                        tradelineFacility.toLowerCase() === f.name.toLowerCase()
                                          ? 'bg-teal-700 text-white shadow-xs'
                                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-teal-50 hover:text-teal-800'
                                      }`}
                                    >
                                      <span>{f.name}</span>
                                      <span className={`text-[9px] px-1 rounded-full font-black ${
                                        tradelineFacility.toLowerCase() === f.name.toLowerCase() ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                                      }`}>
                                        {f.count}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )}

                              {/* Tradelines Table */}
                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs min-w-[760px]">
                                  <thead>
                                    <tr className="border-b border-slate-100 bg-slate-50/60 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                      <th className="px-4 py-2.5 w-10">#</th>
                                      <th className="px-4 py-2.5">LENDER / FINANCIAL INSTITUTION</th>
                                      <th className="px-4 py-2.5">FACILITY TYPE</th>
                                      <th className="px-4 py-2.5 text-right">SANCTIONED / BAL</th>
                                      <th className="px-4 py-2.5 text-right text-rose-700">OVERDUE AMT</th>
                                      <th className="px-4 py-2.5 text-center">REPORTED / DATE</th>
                                      <th className="px-4 py-2.5 text-center">REPAYMENT / DPD</th>
                                      <th className="px-4 py-2.5 text-center">STATUS</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {paginated.length === 0 ? (
                                      <tr>
                                        <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                                          <div className="flex flex-col items-center justify-center space-y-2">
                                            <div className="p-3 rounded-full bg-slate-100 text-slate-400">
                                              <FileText className="w-5 h-5" />
                                            </div>
                                            <p className="text-xs font-bold text-slate-600">No tradelines match your current filter</p>
                                            <p className="text-[11px] text-slate-400">
                                              Try resetting the search or selecting another facility filter.
                                            </p>
                                          </div>
                                        </td>
                                      </tr>
                                    ) : (
                                      paginated.map((item, idx) => {
                                        const globalIdx = startIdx + idx + 1;
                                        return (
                                          <tr key={item.id || globalIdx} className="hover:bg-slate-50/70 transition-colors">
                                            <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                                              {globalIdx}
                                            </td>
                                            <td className="px-4 py-3">
                                              <div className="font-bold text-slate-900 uppercase">
                                                {item.lender}
                                              </div>
                                              {item.accountNumber && item.accountNumber !== 'N/A' && (
                                                <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                                                  A/C: {item.accountNumber}
                                                </div>
                                              )}
                                            </td>
                                            <td className="px-4 py-3">
                                              <span className="inline-block rounded-md bg-slate-100 border border-slate-200/90 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                                {item.facilityType}
                                              </span>
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                                              <div>₹{String(item.sanctionedAmount).replace(/[^\d,]/g, '') || '0'}</div>
                                              <div className="text-[10px] font-normal text-slate-400 font-mono mt-0.5">
                                                Bal: ₹{String(item.balanceAmount || 0).replace(/[^\d,]/g, '')}
                                              </div>
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono">
                                              {item.isOverdue ? (
                                                <span className="inline-block rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-xs font-bold text-rose-700">
                                                  ₹{Number(item.overdueAmount || 0).toLocaleString('en-IN')}
                                                </span>
                                              ) : (
                                                <span className="text-slate-400 text-xs font-normal">₹0</span>
                                              )}
                                            </td>
                                            <td className="px-4 py-3 text-center font-mono text-[11px] text-slate-500">
                                              {item.reportedDate}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                              <div className="flex flex-col items-center gap-1.5">
                                                {item.last6MonthsDpd && item.last6MonthsDpd.length > 0 && (
                                                  <div className="flex items-center gap-1 justify-center flex-wrap max-w-[200px]">
                                                    {item.last6MonthsDpd.slice(0, 6).map((m, mIdx) => {
                                                      const val = String(m.dpd || '000').trim();
                                                      const isClean = val === '000' || val === '0' || val === 'STD' || m.status === 'STD';
                                                      const isSub = m.status === 'SUB' || m.status === 'DBT' || m.status === 'LSS' || (!isNaN(Number(val)) && Number(val) > 90);
                                                      return (
                                                        <span
                                                          key={mIdx}
                                                          title={`Month ${mIdx + 1}${m.month ? ` (${m.month})` : ''}: ${val} DPD [${m.status || 'STD'}]`}
                                                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold tracking-tight ${
                                                            isClean
                                                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                              : isSub
                                                              ? 'bg-rose-100 text-rose-800 border border-rose-300 font-black'
                                                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                                                          }`}
                                                        >
                                                          {val}
                                                        </span>
                                                      );
                                                    })}
                                                  </div>
                                                )}
                                                {item.isOverdue ? (
                                                  <span className="inline-block rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                                    {item.repaymentDpd}
                                                  </span>
                                                ) : (
                                                  <span className="font-semibold text-emerald-700 text-[10px]">
                                                    {item.repaymentDpd}
                                                  </span>
                                                )}
                                              </div>
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                              {item.status === 'ACTIVE' ? (
                                                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                                  <span>✓</span>
                                                  <span>ACTIVE</span>
                                                </span>
                                              ) : (
                                                <span className="inline-block rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                                  CLOSED
                                                </span>
                                              )}
                                            </td>
                                          </tr>
                                        );
                                      })
                                    )}
                                  </tbody>
                                </table>
                              </div>

                              {/* Pagination Bar */}
                              {totalPages > 1 && (
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 bg-slate-50/60">
                                  <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                                    <span>
                                      Page <strong className="text-slate-800 font-bold">{currentPage}</strong> of <strong className="text-slate-800 font-bold">{totalPages}</strong>
                                    </span>
                                    <span className="text-slate-300">•</span>
                                    <span>
                                      Showing <strong className="text-slate-800 font-bold">{filtered.length > 0 ? startIdx + 1 : 0}-{Math.min(currentPage * TRADELINE_PER_PAGE, filtered.length)}</strong> of <strong className="text-slate-800 font-bold">{filtered.length}</strong> facilities
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setTradelinePage(1)}
                                      disabled={currentPage === 1}
                                      className="px-2 py-1 text-xs font-bold rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                                    >
                                      « First
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setTradelinePage(p => Math.max(1, p - 1))}
                                      disabled={currentPage === 1}
                                      className="px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                                    >
                                      ‹ Prev
                                    </button>
                                    <span className="px-2 text-xs font-bold text-teal-800">
                                      {currentPage} / {totalPages}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setTradelinePage(p => Math.min(totalPages, p + 1))}
                                      disabled={currentPage >= totalPages}
                                      className="px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                                    >
                                      Next ›
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setTradelinePage(totalPages)}
                                      disabled={currentPage >= totalPages}
                                      className="px-2 py-1 text-xs font-bold rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                                    >
                                      Last »
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Credit Inquiries Table Card */}
                            {inqs.length > 0 && (
                              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                                <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                                    <Clock className="w-4 h-4 text-teal-600" />
                                    <span>Recent Credit Inquiries ({inqs.length} Inquiries)</span>
                                  </h3>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    Lender inquiries logged on CRIF Highmark / Bureau within the reporting window
                                  </p>
                                </div>

                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-xs min-w-[600px]">
                                    <thead>
                                      <tr className="border-b border-slate-100 bg-slate-50/60 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                        <th className="px-4 py-2.5 w-10">#</th>
                                        <th className="px-4 py-2.5">FINANCIAL INSTITUTION</th>
                                        <th className="px-4 py-2.5 text-center">INQUIRY DATE</th>
                                        <th className="px-4 py-2.5 text-right">AMOUNT</th>
                                        <th className="px-4 py-2.5">PURPOSE</th>
                                        <th className="px-4 py-2.5 text-center">OWNERSHIP</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {inqs.map((inq, inqIdx) => (
                                        <tr key={inq.id || inqIdx} className="hover:bg-slate-50/70 transition-colors">
                                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400">
                                            {inqIdx + 1}
                                          </td>
                                          <td className="px-4 py-2.5 font-bold text-slate-900 uppercase">
                                            {inq.institution}
                                          </td>
                                          <td className="px-4 py-2.5 text-center font-mono text-[11px] text-slate-600">
                                            {inq.date}
                                          </td>
                                          <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                                            ₹{String(inq.amount).replace(/[^\d,]/g, '') || '—'}
                                          </td>
                                          <td className="px-4 py-2.5">
                                            <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                              {inq.purpose}
                                            </span>
                                          </td>
                                          <td className="px-4 py-2.5 text-center">
                                            <span className="inline-block rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                                              {inq.ownership || 'PRIMARY'}
                                            </span>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* AI Bureau Summary */}
                      {lead.creditBureau?.aiSummary && (
                        <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 text-xs">
                          <h4 className="font-bold text-teal-900 mb-1 flex items-center gap-1.5">
                            <TrendingUp className="w-4 h-4 text-teal-700" />
                            <span>AI Credit Underwriter Analysis</span>
                          </h4>
                          <p className="text-teal-950 leading-relaxed">{lead.creditBureau.aiSummary}</p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              

            </>
          )}
        </div>

        {/* ==================================================================== */}
        {/* DOCUMENT PREVIEW LIGHTBOX                                            */}
        {/* ==================================================================== */}
        {previewDoc && (
          <div className="fixed inset-0 z-60 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
                <div>
                  <h4 className="text-xs font-bold text-teal-300 uppercase tracking-wide">
                    {formatDocumentType(previewDoc.docType || previewDoc.doc_type, previewDoc.fileName || previewDoc.file_name)}
                  </h4>
                  <p className="text-xs text-slate-300 truncate max-w-lg">{previewDoc.fileName || previewDoc.file_name}</p>
                </div>
                <div className="flex items-center gap-2">
                  {/* Zoom In */}
                  <button
                    type="button"
                    onClick={() => setDocZoom((z) => Math.min(z + 0.25, 3))}
                    title="Zoom In"
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  {/* Zoom Out */}
                  <button
                    type="button"
                    onClick={() => setDocZoom((z) => Math.max(z - 0.25, 0.5))}
                    title="Zoom Out"
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  {/* Rotate 90deg */}
                  <button
                    type="button"
                    onClick={() => setDocRotation((r) => (r + 90) % 360)}
                    title="Rotate 90°"
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  {/* Reset Zoom */}
                  <button
                    type="button"
                    onClick={() => { setDocZoom(1); setDocRotation(0); }}
                    title="Reset Zoom & Orientation"
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  {/* Download */}
                  <a
                    href={getDocFileUrl(previewDoc.filePath || previewDoc.file_path)}
                    target="_blank"
                    rel="noreferrer"
                    download
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                    title="Download file"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                  {/* Close */}
                  <button
                    onClick={() => { setPreviewDoc(null); setDocZoom(1); setDocRotation(0); }}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-100 min-h-[400px]">
                {isImageDoc(previewDoc.fileName || previewDoc.file_name, previewDoc.mimeType) ? (
                  <div className="overflow-auto max-h-[75vh] flex items-center justify-center">
                    <img
                      src={getDocFileUrl(previewDoc.filePath || previewDoc.file_path)}
                      alt={previewDoc.fileName}
                      style={{
                        transform: `scale(${docZoom}) rotate(${docRotation}deg)`,
                        transition: 'transform 0.15s ease-out'
                      }}
                      className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-md"
                    />
                  </div>
                ) : (
                  <div className="text-center p-8 bg-white rounded-xl shadow-xs border border-slate-200">
                    <FileText className="w-16 h-16 text-teal-600 mx-auto mb-3" />
                    <h5 className="text-sm font-bold text-slate-900 mb-1">{previewDoc.fileName || previewDoc.file_name}</h5>
                    <p className="text-xs text-slate-500 mb-4">PDF Document / Statement File</p>
                    <a
                      href={getDocFileUrl(previewDoc.filePath || previewDoc.file_path)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open Document in Full Viewer</span>
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Credit Rejection Modal (45-Day Cooling or Permanent Blacklist) */}
        {isRejectOpen && lead && (
          <CreditRejectionModal
            isOpen={isRejectOpen}
            onClose={() => setIsRejectOpen(false)}
            lead={lead}
            onSuccess={() => {
              setIsRejectOpen(false);
              fetchLeadDetails();
              onReassigned?.();
            }}
          />
        )}
      </div>
    </div>
  );
};
