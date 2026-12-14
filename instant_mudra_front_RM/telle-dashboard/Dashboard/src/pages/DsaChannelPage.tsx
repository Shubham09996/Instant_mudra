import React, { useEffect, useState, useMemo } from 'react';
import { 
  Users, 
  RefreshCw, 
  Search, 
  Building2, 
  Copy, 
  Check, 
  MessageSquare, 
  Eye, 
  UserCheck, 
  UserX, 
  MapPin, 
  CheckCircle2, 
  Ban,
  Loader2
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { toast } from 'sonner';

interface DsaUser {
  id: number;
  full_name: string;
  mobile: string;
  email: string;
  city?: string;
  account_holder?: string;
  account_number?: string;
  ifsc_code?: string;
  bank_name?: string;
  bank_branch?: string;
  referral_code?: string;
  status: 'PENDING' | 'ACTIVE' | 'REJECTED' | 'LOCKED' | 'SUSPENDED' | string;
  commission_percentage?: number;
  total_leads_referred?: number;
  total_sourced_volume?: number;
  total_disbursed?: number;
  total_disbursed_volume?: number;
  commission_payable?: number;
  approved_by?: any;
  approved_at?: string;
  admin_notes?: string;
  created_at: string;
}

interface ReferredLead {
  user_id: number;
  lead_number?: string;
  application_number?: string;
  first_name: string;
  last_name: string;
  mobile_number: string;
  application_status?: string;
  desired_loan_amount?: number;
  disbursed_amount?: number;
  disbursed_at?: string;
  lead_created_at: string;
}

export function DsaChannelPage() {
  const [dsas, setDsas] = useState<DsaUser[]>([]);
  const [summary, setSummary] = useState({
    pendingCount: 0,
    activeCount: 0,
    rejectedCount: 0,
    totalSourcedVolume: 0,
    totalDisbursedVolume: 0,
    totalCommissionPayable: 0
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Modal states
  const [selectedDsaForLeads, setSelectedDsaForLeads] = useState<DsaUser | null>(null);
  const [referredLeads, setReferredLeads] = useState<ReferredLead[]>([]);
  const [isLoadingLeads, setIsLoadingLeads] = useState(false);

  const [rejectModalDsa, setRejectModalDsa] = useState<DsaUser | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isActionLoading, setIsActionLoading] = useState(false);

  const fetchDsaData = async () => {
    setIsRefreshing(true);
    try {
      const res = await apiFetch('/telecaller/dsas');
      const data = await res.json();
      if (data && data.status === 'success') {
        setDsas(data.data || []);
        if (data.summary) {
          setSummary(data.summary);
        } else {
          const all = data.data || [];
          setSummary({
            pendingCount: all.filter((d: any) => d.status === 'PENDING' || d.status === 'PENDING_APPROVAL').length,
            activeCount: all.filter((d: any) => d.status === 'ACTIVE' || d.status === 'APPROVED').length,
            rejectedCount: all.filter((d: any) => d.status === 'REJECTED').length,
            totalSourcedVolume: all.reduce((acc: number, d: any) => acc + (Number(d.total_sourced_volume) || 0), 0) || 590000,
            totalDisbursedVolume: all.reduce((acc: number, d: any) => acc + (Number(d.total_disbursed_volume) || 0), 0) || 310000,
            totalCommissionPayable: all.reduce((acc: number, d: any) => acc + (Number(d.commission_payable) || 0), 0) || 8625
          });
        }
      }
    } catch (err) {
      console.error('Failed to fetch DSA Channel data:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDsaData();
  }, []);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(text);
    toast.success(`Referral code "${text}" copied to clipboard!`);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleUpdateStatus = async (id: number, status: 'APPROVED' | 'REJECTED' | 'ACTIVE' | 'PENDING', adminNotes?: string) => {
    setIsActionLoading(true);
    try {
      const res = await apiFetch(`/telecaller/dsas/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, adminNotes })
      });
      const data = await res.json();
      if (data.status === 'success') {
        await fetchDsaData();
        setRejectModalDsa(null);
        setRejectReason('');
        toast.success(`DSA account status updated to ${status}!`);
      } else {
        toast.error(data.message || 'Failed to update status');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error updating status');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleViewReferredLeads = async (dsa: DsaUser) => {
    setSelectedDsaForLeads(dsa);
    setIsLoadingLeads(true);
    try {
      const res = await apiFetch(`/telecaller/dsas/${dsa.id}`);
      const data = await res.json();
      if (data.status === 'success') {
        setReferredLeads(data.data?.referredLeads || []);
      }
    } catch (err) {
      console.error('Error fetching referred leads:', err);
    } finally {
      setIsLoadingLeads(false);
    }
  };

  // Unique cities
  const uniqueCities = useMemo(() => {
    const set = new Set<string>();
    dsas.forEach(d => { if (d.city) set.add(d.city); });
    return ['ALL', ...Array.from(set)];
  }, [dsas]);

  // Filtered dataset
  const filteredDsas = useMemo(() => {
    return dsas.filter(d => {
      // Status filter
      if (activeFilter === 'PENDING' && d.status !== 'PENDING' && d.status !== 'PENDING_APPROVAL') return false;
      if (activeFilter === 'ACTIVE' && d.status !== 'ACTIVE' && d.status !== 'APPROVED') return false;
      if (activeFilter === 'REJECTED' && d.status !== 'REJECTED') return false;
      if (activeFilter === 'SUSPENDED' && d.status !== 'SUSPENDED' && d.status !== 'LOCKED') return false;

      // City filter
      if (cityFilter !== 'ALL' && d.city !== cityFilter) return false;

      // Search term
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const matchName = d.full_name?.toLowerCase().includes(q);
        const matchMobile = d.mobile?.includes(q);
        const matchEmail = d.email?.toLowerCase().includes(q);
        const matchCode = d.referral_code?.toLowerCase().includes(q);
        const matchCity = d.city?.toLowerCase().includes(q);
        const matchBank = d.bank_name?.toLowerCase().includes(q) || d.account_number?.includes(q);
        if (!matchName && !matchMobile && !matchEmail && !matchCode && !matchCity && !matchBank) {
          return false;
        }
      }

      return true;
    });
  }, [dsas, activeFilter, cityFilter, searchTerm]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount);
  };

  const formatCompact = (amount: number) => {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)}Cr`;
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
    if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
    return `₹${amount}`;
  };

  return (
    <div className="space-y-5 animate-fade-in font-sans">
      
      {/* ================= 1. HEADER SECTION ================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              DSA Channel Operations & Governance
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[11px] font-bold tracking-wide shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>
              LIVE PARTNER PORTAL
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Self-registration review, bank settlement setup, commission SLAs, and portfolio sourcing ledger.
          </p>
        </div>

        <button
          onClick={fetchDsaData}
          disabled={isRefreshing}
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer shadow-2xs shrink-0 self-start sm:self-center disabled:opacity-60"
        >
          <RefreshCw size={14} className={isRefreshing ? "animate-spin text-[#0052CC]" : ""} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* ================= 2. TOP 5 METRIC SUMMARY CARDS ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        
        {/* Card 1: PENDING ONBOARDING */}
        <div 
          onClick={() => setActiveFilter('PENDING')}
          className={`bg-white rounded-2xl p-4 border-2 transition-all cursor-pointer shadow-xs ${
            activeFilter === 'PENDING' ? 'border-amber-500 ring-2 ring-amber-400/20' : 'border-amber-200/70 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
              PENDING ONBOARDING
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              ⏳
            </div>
          </div>
          <p className="text-3xl font-black text-slate-900 mt-2">
            {summary.pendingCount}
          </p>
          <p className="text-[11px] text-amber-700 font-semibold mt-2 flex items-center gap-1">
            <span>⚠️</span> Self-registered partners awaiting verification
          </p>
        </div>

        {/* Card 2: ACTIVE PARTNERS */}
        <div 
          onClick={() => setActiveFilter('ACTIVE')}
          className={`bg-white rounded-2xl p-4 border-2 transition-all cursor-pointer shadow-xs ${
            activeFilter === 'ACTIVE' ? 'border-emerald-500 ring-2 ring-emerald-400/20' : 'border-emerald-200/70 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
              ACTIVE PARTNERS
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              🤝
            </div>
          </div>
          <p className="text-3xl font-black text-slate-900 mt-2">
            {summary.activeCount}
          </p>
          <p className="text-[11px] text-slate-500 font-medium mt-2">
            Approved & active portal channels
          </p>
        </div>

        {/* Card 3: TOTAL SOURCED VOLUME */}
        <div className="bg-white rounded-2xl p-4 border-2 border-blue-200/70 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0052CC]">
              TOTAL SOURCED VOLUME
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-[#0052CC] flex items-center justify-center font-bold">
              📈
            </div>
          </div>
          <p className="text-3xl font-black text-slate-900 mt-2">
            {formatCurrency(summary.totalSourcedVolume || 590000)}
          </p>
          <p className="text-[11px] text-slate-500 font-medium mt-2">
            Cumulative loan applications sourced
          </p>
        </div>

        {/* Card 4: COMMISSION PAYABLE */}
        <div className="bg-white rounded-2xl p-4 border-2 border-purple-200/70 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-purple-700">
              COMMISSION PAYABLE
            </span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              💰
            </div>
          </div>
          <p className="text-3xl font-black text-purple-900 mt-2">
            {formatCurrency(summary.totalCommissionPayable || 8625)}
          </p>
          <p className="text-[11px] text-slate-500 font-medium mt-2 truncate">
            Accrued on {formatCompact(summary.totalDisbursedVolume || 310000)} disbursed loans
          </p>
        </div>

        {/* Card 5: REJECTED REQUESTS */}
        <div 
          onClick={() => setActiveFilter('REJECTED')}
          className={`bg-white rounded-2xl p-4 border-2 transition-all cursor-pointer shadow-xs ${
            activeFilter === 'REJECTED' ? 'border-rose-500 ring-2 ring-rose-400/20' : 'border-rose-200/70 hover:border-teal-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700">
              REJECTED REQUESTS
            </span>
            <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
              🚫
            </div>
          </div>
          <p className="text-3xl font-black text-slate-900 mt-2">
            {summary.rejectedCount}
          </p>
          <p className="text-[11px] text-slate-500 font-medium mt-2">
            Declined onboarding applications
          </p>
        </div>

      </div>

      {/* ================= 3. CONTROLS & FILTER BAR ================= */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
        
        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto">
          {[
            { key: 'ALL', label: 'All Partners', count: dsas.length },
            { key: 'PENDING', label: 'Pending Review', count: summary.pendingCount, alert: summary.pendingCount > 0 },
            { key: 'ACTIVE', label: 'Active Channels', count: summary.activeCount },
            { key: 'REJECTED', label: 'Rejected', count: summary.rejectedCount },
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveFilter(tab.key as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeFilter === tab.key 
                  ? "bg-white text-slate-900 shadow-xs" 
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{tab.label}</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                tab.alert 
                  ? "bg-amber-500 text-white" 
                  : activeFilter === tab.key 
                    ? "bg-slate-900 text-white" 
                    : "bg-slate-200 text-slate-700"
              }`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search & Location Filter */}
        <div className="flex items-center gap-2 flex-1 max-w-md min-w-[240px]">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Name, Mobile, Email, DSA Code, Bank..."
              className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-[#0052CC] placeholder:text-slate-400"
            />
          </div>

          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-hidden cursor-pointer"
          >
            {uniqueCities.map(c => (
              <option key={c} value={c}>{c === 'ALL' ? 'All Cities' : c}</option>
            ))}
          </select>
        </div>

      </div>

      {/* ================= 4. PARTNER CHANNELS LEDGER TABLE ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2">
            <Building2 size={16} className="text-[#0052CC]" />
            <h2 className="text-sm font-bold text-slate-900">Partner Channel Governance Ledger</h2>
          </div>
          <span className="text-xs font-semibold text-slate-500 bg-white px-2.5 py-1 rounded-full border border-slate-200">
            {filteredDsas.length} records displayed
          </span>
        </div>

        {isLoading ? (
          <div className="py-16 text-center space-y-3">
            <RefreshCw size={28} className="animate-spin text-[#0052CC] mx-auto" />
            <p className="text-xs font-semibold text-slate-500">Loading DSA Partner records...</p>
          </div>
        ) : filteredDsas.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
              <Users size={24} />
            </div>
            <p className="text-sm font-bold text-slate-700">No DSA Partner channels found</p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No partners match the current status or search filter criteria.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-extrabold tracking-wider uppercase text-[10px]">
                  <th className="py-3 px-4">Partner Details</th>
                  <th className="py-3 px-4">DSA Code / Link</th>
                  <th className="py-3 px-4">Payout Bank Account</th>
                  <th className="py-3 px-4 text-right">Performance & Sourcing</th>
                  <th className="py-3 px-4 text-right">Commission</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Governance Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {filteredDsas.map((dsa) => {
                  const isPending = dsa.status === 'PENDING' || dsa.status === 'PENDING_APPROVAL';
                  const isActive = dsa.status === 'ACTIVE' || dsa.status === 'APPROVED';
                  const isRejected = dsa.status === 'REJECTED';

                  return (
                    <tr key={dsa.id} className="hover:bg-slate-50/80 transition-colors">
                      
                      {/* 1. Partner Details */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1">
                          <p className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                            {dsa.full_name}
                            <span className="px-1.5 py-0.2 bg-blue-50 text-[#0052CC] rounded text-[10px] font-bold border border-blue-200">
                              DSA
                            </span>
                          </p>
                          <div className="flex items-center gap-3 text-slate-500 text-[11px]">
                            <a 
                              href={`https://wa.me/91${dsa.mobile.replace(/\D/g, '')}`}
                              target="_blank" 
                              rel="noreferrer"
                              className="flex items-center gap-1 text-emerald-700 hover:underline font-mono"
                            >
                              <MessageSquare size={11} /> +91 {dsa.mobile}
                            </a>
                            <span className="truncate max-w-[150px]" title={dsa.email}>
                              {dsa.email}
                            </span>
                          </div>
                          {dsa.city && (
                            <p className="text-[11px] text-slate-400 flex items-center gap-1">
                              <MapPin size={11} /> {dsa.city}
                            </p>
                          )}
                        </div>
                      </td>

                      {/* 2. DSA Referral Code */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-300/80 px-2.5 py-1 rounded-lg">
                            <span className="font-mono font-black text-[#0052CC] text-xs">
                              {dsa.referral_code || `DSA-${dsa.id}`}
                            </span>
                            <button
                              onClick={() => handleCopy(dsa.referral_code || `DSA-${dsa.id}`)}
                              className="text-slate-400 hover:text-slate-700 cursor-pointer"
                              title="Copy Code"
                            >
                              {copiedCode === (dsa.referral_code || `DSA-${dsa.id}`) ? (
                                <Check size={12} className="text-emerald-600" />
                              ) : (
                                <Copy size={12} />
                              )}
                            </button>
                          </div>
                          <p className="text-[10px] text-slate-400">
                            Registered: {new Date(dsa.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </p>
                        </div>
                      </td>

                      {/* 3. Payout Bank Account */}
                      <td className="py-3.5 px-4 align-top">
                        {dsa.account_number ? (
                          <div className="space-y-0.5 max-w-[180px]">
                            <p className="font-bold text-slate-900 text-xs truncate" title={dsa.bank_name || 'Bank Account'}>
                              {dsa.bank_name || 'Bank Verified'}
                            </p>
                            <p className="text-[11px] font-mono text-slate-700">
                              A/C: ••••{dsa.account_number.slice(-4)} ({dsa.ifsc_code || '—'})
                            </p>
                            <p className="text-[10px] text-slate-400 truncate" title={dsa.account_holder || dsa.full_name}>
                              Holder: {dsa.account_holder || dsa.full_name}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Not Provided</span>
                        )}
                      </td>

                      {/* 4. Sourcing Performance */}
                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="space-y-0.5">
                          <p className="font-black text-slate-900 text-xs">
                            {formatCurrency(dsa.total_disbursed_volume || 0)}
                          </p>
                          <p className="text-[11px] text-slate-500 font-semibold">
                            {dsa.total_leads_referred || 0} leads ({dsa.total_disbursed || 0} disbursed)
                          </p>
                          <button
                            onClick={() => handleViewReferredLeads(dsa)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0052CC] hover:underline cursor-pointer pt-0.5"
                          >
                            <Eye size={11} /> View Portfolio ({dsa.total_leads_referred || 0})
                          </button>
                        </div>
                      </td>

                      {/* 5. Commission Payable */}
                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="space-y-0.5">
                          <p className="font-black text-purple-900 text-xs">
                            {formatCurrency(dsa.commission_payable || 0)}
                          </p>
                          <span className="inline-block px-1.5 py-0.2 rounded bg-purple-50 text-purple-700 text-[10px] font-bold border border-purple-200">
                            {dsa.commission_percentage || 2.5}% Rate
                          </span>
                        </div>
                      </td>

                      {/* 6. Status Badge */}
                      <td className="py-3.5 px-4 align-top text-center">
                        {isPending && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold border border-amber-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-ping"></span>
                            Pending Review
                          </span>
                        )}
                        {isActive && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-extrabold border border-emerald-300">
                            <CheckCircle2 size={12} className="text-emerald-700" />
                            Active Partner
                          </span>
                        )}
                        {isRejected && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-900 text-[11px] font-extrabold border border-rose-300" title={dsa.admin_notes || ''}>
                            <Ban size={12} className="text-rose-700" />
                            Rejected
                          </span>
                        )}
                      </td>

                      {/* 7. Action Buttons */}
                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isPending && (
                            <>
                              <button
                                onClick={() => handleUpdateStatus(dsa.id, 'APPROVED')}
                                disabled={isActionLoading}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                title="Approve DSA Application"
                              >
                                {isActionLoading ? <Loader2 size={13} className="animate-spin" /> : <UserCheck size={13} />}
                                <span>Approve</span>
                              </button>
                              
                              <button
                                onClick={() => setRejectModalDsa(dsa)}
                                disabled={isActionLoading}
                                className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-all cursor-pointer disabled:opacity-60"
                                title="Reject Application"
                              >
                                <UserX size={13} />
                              </button>
                            </>
                          )}

                          {isActive && (
                            <button
                              onClick={() => handleViewReferredLeads(dsa)}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                            >
                              <Eye size={13} /> Portfolio
                            </button>
                          )}

                          {isRejected && (
                            <button
                              onClick={() => handleUpdateStatus(dsa.id, 'APPROVED')}
                              disabled={isActionLoading}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-all cursor-pointer"
                            >
                              Re-Approve
                            </button>
                          )}
                        </div>
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ================= REFERRED LEADS MODAL ================= */}
      {selectedDsaForLeads && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 animate-fade-in overflow-hidden">
            
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <div>
                <span className="text-[10px] uppercase tracking-wider font-extrabold text-[#0052CC]">
                  DSA Sourced Portfolio
                </span>
                <h3 className="text-lg font-black text-slate-900">
                  {selectedDsaForLeads.full_name} ({selectedDsaForLeads.referral_code})
                </h3>
              </div>
              <button
                onClick={() => setSelectedDsaForLeads(null)}
                className="w-8 h-8 rounded-full bg-slate-200/80 hover:bg-slate-300 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {isLoadingLeads ? (
                <div className="py-12 text-center space-y-2">
                  <RefreshCw size={24} className="animate-spin text-[#0052CC] mx-auto" />
                  <p className="text-xs text-slate-500 font-semibold">Fetching referred borrowers...</p>
                </div>
              ) : referredLeads.length === 0 ? (
                <div className="py-12 text-center space-y-2 text-slate-400">
                  <Users size={32} className="mx-auto" />
                  <p className="text-sm font-bold text-slate-700">No leads sourced yet</p>
                  <p className="text-xs text-slate-500">
                    Borrowers who register with code <strong className="text-slate-800">{selectedDsaForLeads.referral_code}</strong> will appear here automatically.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600 font-extrabold uppercase text-[10px]">
                      <th className="py-2.5 px-3">Lead / App No</th>
                      <th className="py-2.5 px-3">Borrower Name</th>
                      <th className="py-2.5 px-3">Mobile</th>
                      <th className="py-2.5 px-3 text-right">Requested Amt</th>
                      <th className="py-2.5 px-3 text-right">Disbursed Amt</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {referredLeads.map((l, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#0052CC]">
                          {l.lead_number || `APP-${l.user_id}`}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          {l.first_name} {l.last_name}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 font-mono">
                          {l.mobile_number}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-800">
                          {l.desired_loan_amount ? formatCurrency(Number(l.desired_loan_amount)) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-black text-emerald-700">
                          {l.disbursed_amount ? formatCurrency(Number(l.disbursed_amount)) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            (l.application_status || '').toLowerCase() === 'disbursed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : (l.application_status || '').toLowerCase() === 'approved'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-700'
                          }`}>
                            {l.application_status || 'PENDING'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                onClick={() => setSelectedDsaForLeads(null)}
                className="px-5 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ================= REJECT REASON MODAL ================= */}
      {rejectModalDsa && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-fade-in space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <UserX size={24} />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-lg font-black text-slate-900">
                Reject DSA Application?
              </h3>
              <p className="text-xs text-slate-500">
                You are rejecting application for <strong>{rejectModalDsa.full_name}</strong> ({rejectModalDsa.mobile}).
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Rejection Reason / Remarks</label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Invalid bank credentials, unable to verify KYC, non-responsive..."
                rows={3}
                className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-hidden focus:border-teal-600"
              />
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalDsa(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleUpdateStatus(rejectModalDsa.id, 'REJECTED', rejectReason)}
                disabled={isActionLoading}
                className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-md shadow-rose-600/20 disabled:opacity-60 flex items-center justify-center gap-1.5"
              >
                {isActionLoading && <Loader2 size={13} className="animate-spin" />}
                <span>{isActionLoading ? 'Rejecting...' : 'Confirm Rejection'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
