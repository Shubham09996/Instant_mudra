import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  staffLoginActivityService,
  StaffLoginRecord,
  StaffLoginStats,
  RoleBreakdownItem,
  StaffDropdownItem
} from '../services/staffLoginActivityService';
import { branchService } from '../services/branchService';
import { CanonicalBranch, sortBranchesAlphabetically } from '../utils/branchUtils';

// Ultra-robust date parser ensuring NO NaN or invalid date crashes
function parseSafeDate(val: any): Date | null {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  const str = String(val).trim();
  if (!str || str === 'null' || str === 'undefined' || str === '—' || str === '-') return null;

  // Replace SQL space with T if needed (e.g. "2026-11-22 06:12:16" -> "2026-11-22T06:12:16")
  const isoStr = str.includes(' ') && !str.includes('T') ? str.replace(' ', 'T') : str;
  const d = new Date(isoStr);
  if (!isNaN(d.getTime())) return d;

  const d2 = new Date(str);
  if (!isNaN(d2.getTime())) return d2;

  return null;
}

// Format IST Date String (e.g. "22 Nov 2026, 01:40 PM")
function formatIstDateTime(dateVal: any): string {
  const d = parseSafeDate(dateVal);
  if (!d) return '—';
  try {
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return '—';
  }
}

// Relative Time Helper (e.g. "Just now", "5m ago", "2h ago", "Yesterday") - NEVER returns NaN
function getRelativeTime(dateVal: any): string {
  const d = parseSafeDate(dateVal);
  if (!d) return '';
  const now = Date.now();
  const diffMs = now - d.getTime();
  if (isNaN(diffMs)) return '';

  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays}d ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
}

// Clean Pastel Role Badges (Tailored for Light Theme)
const ROLE_BADGE_CONFIG: Record<string, { bg: string; color: string; border: string; icon: string }> = {
  SUPERADMIN: { bg: '#F5F3FF', color: '#6D28D9', border: '#DDD6FE', icon: '👑' },
  ADMIN: { bg: '#F5F3FF', color: '#6D28D9', border: '#DDD6FE', icon: '👑' },
  TELECALLER: { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE', icon: '📞' },
  CREDIT: { bg: '#FFFBEB', color: '#B45309', border: '#FDE68A', icon: '🔎' },
  SANCTION: { bg: '#EEF2FF', color: '#4338CA', border: '#C7D2FE', icon: '🏦' },
  ACCOUNTANT: { bg: '#ECFDF5', color: '#047857', border: '#A7F3D0', icon: '💸' },
  TEAM_LEADER: { bg: '#F0F9FF', color: '#0369A1', border: '#BAE6FD', icon: '👔' },
  BRANCH_MANAGER: { bg: '#FFF1F2', color: '#BE123C', border: '#FECDD3', icon: '🏢' },
  COLLECTION_TEAM_LEADER: { bg: '#FDF4FF', color: '#A21CAF', border: '#F5D0FE', icon: '⚖️' },
  COLLECTION_TEAM: { bg: '#FFF1F2', color: '#E11D48', border: '#FECDD3', icon: '📞' },
  COLLECTION_MANAGEMENT: { bg: '#FAF5FF', color: '#7E22CE', border: '#E9D5FF', icon: '📊' },
  MIS: { bg: '#ECFEFF', color: '#0E7490', border: '#A5F3FC', icon: '📈' },
  HR: { bg: '#F0FDFA', color: '#0F766E', border: '#99F6E4', icon: '👥' },
  FIELD: { bg: '#FEFCE8', color: '#A16207', border: '#FEF08A', icon: '🗺️' }
};

const DEFAULT_ROLE_STYLE = { bg: '#F8FAFC', color: '#475569', border: '#E2E8F0', icon: '👤' };

export function StaffLoginActivityPage() {
  // Filter States
  const [selectedRole, setSelectedRole] = useState<string>('ALL');
  const [selectedStaffId, setSelectedStaffId] = useState<string>('ALL');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('ALL');
  const [branches, setBranches] = useState<CanonicalBranch[]>([]);

  useEffect(() => {
    branchService.getBranches().then(res => {
      if (res?.data) {
        setBranches(sortBranchesAlphabetically(res.data));
      }
    }).catch(() => {});
  }, []);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [quickDate, setQuickDate] = useState<string>('today');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  // Pagination
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(50);

  // Data
  const [records, setRecords] = useState<StaffLoginRecord[]>([]);
  const [stats, setStats] = useState<StaffLoginStats>({
    totalLoginsToday: 0,
    uniqueIpsToday: 0,
    activeStaffToday: 0,
    onlineNow: 0,
    failedAttemptsToday: 0
  });
  const [roleBreakdown, setRoleBreakdown] = useState<RoleBreakdownItem[]>([]);
  const [staffDropdown, setStaffDropdown] = useState<StaffDropdownItem[]>([]);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalRecords, setTotalRecords] = useState<number>(0);

  // UI States
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [copyToast, setCopyToast] = useState<string | null>(null);

  // Fetch Staff Dropdown once
  useEffect(() => {
    staffLoginActivityService.getStaffDropdown().then(setStaffDropdown);
  }, []);

  // Fetch Records
  const fetchData = useCallback(
    async (isBackground = false) => {
      if (!isBackground) setRefreshing(true);
      try {
        const result = await staffLoginActivityService.getActivities({
          role: selectedRole,
          staffId: selectedStaffId,
          branchId: selectedBranchId,
          status: statusFilter,
          quickDate: dateFrom || dateTo ? '' : quickDate,
          dateFrom,
          dateTo,
          search: searchQuery,
          page,
          limit
        });

        if (result) {
          setRecords(result.records || []);
          setStats(result.stats);
          setRoleBreakdown(result.roleBreakdown || []);
          setTotalPages(result.pagination.totalPages || 1);
          setTotalRecords(result.pagination.total || 0);
        }
      } catch (err) {
        console.error('Error fetching staff login activities:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedRole, selectedStaffId, selectedBranchId, statusFilter, quickDate, dateFrom, dateTo, searchQuery, page, limit]
  );

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Heartbeat ping
  useEffect(() => {
    staffLoginActivityService.sendHeartbeat();
    const interval = setInterval(() => {
      staffLoginActivityService.sendHeartbeat();
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  // 15-second Auto-refresh
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchData(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchData]);

  // Copy IP handler
  const handleCopyIp = (ip: string) => {
    if (!ip) return;
    navigator.clipboard.writeText(ip);
    setCopyToast(`Copied IP: ${ip}`);
    setTimeout(() => setCopyToast(null), 2500);
  };

  // Staff list for dropdown filtered by selected role
  const availableStaffForDropdown = useMemo(() => {
    if (selectedRole === 'ALL') return staffDropdown;
    return staffDropdown.filter(
      s => s.role.toUpperCase() === selectedRole.toUpperCase() ||
        (selectedRole === 'SUPERADMIN' && s.role.toUpperCase() === 'ADMIN')
    );
  }, [staffDropdown, selectedRole]);

  // Role Pill Configs
  const ROLE_PILLS = [
    { key: 'ALL', label: 'All Roles', icon: '🌐' },
    { key: 'SUPERADMIN', label: 'SuperAdmin / Admin', icon: '👑' },
    { key: 'TELECALLER', label: 'Telecaller / RM', icon: '📞' },
    { key: 'CREDIT', label: 'Credit Underwriting', icon: '🔎' },
    { key: 'SANCTION', label: 'Sanction Authority', icon: '🏦' },
    { key: 'ACCOUNTANT', label: 'Accounts & Disbursal', icon: '💸' },
    { key: 'TEAM_LEADER', label: 'Team Leader (TL)', icon: '👔' },
    { key: 'BRANCH_MANAGER', label: 'Branch Manager', icon: '🏢' },
    { key: 'COLLECTION_TEAM_LEADER', label: 'Collection TL', icon: '⚖️' },
    { key: 'COLLECTION_TEAM', label: 'Collection Team', icon: '📞' },
    { key: 'COLLECTION_MANAGEMENT', label: 'Collection Manager', icon: '📊' },
    { key: 'MIS', label: 'MIS Panel', icon: '📈' },
    { key: 'HR', label: 'HR Operations', icon: '👥' },
    { key: 'FIELD', label: 'Field Verification', icon: '🗺️' }
  ];

  return (
    <div className="page-container fade-in" style={{ paddingBottom: 60 }}>
      {/* Toast Notification */}
      {copyToast && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            background: '#0F172A',
            color: '#FFFFFF',
            padding: '10px 18px',
            borderRadius: 8,
            boxShadow: '0 10px 25px rgba(0,0,0,0.25)',
            fontSize: '0.8125rem',
            fontWeight: 700,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            border: '1px solid #1E293B',
            animation: 'fadeIn 0.2s ease-out'
          }}
        >
          <span>✓</span>
          <span>{copyToast}</span>
        </div>
      )}

      {/* Top Header Banner Card */}
      <div
        className="card"
        style={{
          padding: 'clamp(16px, 2vw, 24px)',
          marginBottom: 16,
          background: 'linear-gradient(135deg, #042f2e 0%, #0d9488 50%, #0f766e 100%)',
          color: '#FFFFFF',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          borderRadius: 14,
          boxShadow: '0 4px 20px rgba(4, 47, 46, 0.25)'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 900, letterSpacing: '-0.02em', color: '#FFFFFF' }}>
              🌐 Staff Login &amp; Session Activity Monitor
            </h2>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                background: 'rgba(255, 255, 255, 0.2)',
                color: '#FFFFFF',
                border: '1px solid rgba(255, 255, 255, 0.35)',
                borderRadius: 20,
                padding: '2px 9px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#34D399', display: 'inline-block' }} />
              LIVE TELEMETRY
            </span>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: '0.8125rem', color: '#E0F2FE', maxWidth: 750, lineHeight: 1.4 }}>
            Real-time audit log of multi-role employee sessions, IP tracking, browser telemetry and live presence across branches.
          </p>
        </div>

        {/* Top Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {/* Auto-Refresh Toggle */}
          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className="btn btn-sm"
            style={{
              background: autoRefresh ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.25)',
              color: '#FFFFFF',
              border: '1px solid rgba(255, 255, 255, 0.3)',
              fontSize: '0.75rem',
              fontWeight: 700,
              padding: '6px 14px',
              borderRadius: 8,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6
            }}
            title="Auto-refresh log feed every 15 seconds"
          >
            <span>{autoRefresh ? '🟢 Auto-Sync ON (15s)' : '⚪ Auto-Sync OFF'}</span>
          </button>

          {/* Refresh Now */}
          <button
            type="button"
            onClick={() => fetchData()}
            disabled={refreshing}
            className="btn btn-sm"
            style={{
              background: 'rgba(255, 255, 255, 0.15)',
              color: '#FFFFFF',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              fontSize: '0.75rem',
              fontWeight: 700,
              padding: '6px 14px',
              borderRadius: 8,
              cursor: refreshing ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            <span style={{ display: 'inline-block', transform: refreshing ? 'rotate(180deg)' : 'none', transition: 'transform 0.4s ease' }}>
              🔄
            </span>
            <span>{refreshing ? 'Updating...' : 'Refresh'}</span>
          </button>

          {/* Export CSV Audit */}
          <a
            href={staffLoginActivityService.getExportCsvUrl({
              role: selectedRole,
              staffId: selectedStaffId,
              branchId: selectedBranchId,
              status: statusFilter,
              quickDate: dateFrom || dateTo ? '' : quickDate,
              dateFrom,
              dateTo,
              search: searchQuery
            })}
            target="_blank"
            rel="noreferrer"
            download
            className="btn btn-sm"
            style={{
              background: '#FFFFFF',
              color: '#0F766E',
              border: '1px solid #FFFFFF',
              fontSize: '0.75rem',
              fontWeight: 800,
              padding: '6px 14px',
              borderRadius: 8,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 2px 6px rgba(0,0,0,0.1)'
            }}
          >
            <span>📥</span>
            <span>Export CSV Audit</span>
          </a>
        </div>
      </div>

      {/* 5 KPI Metric Cards Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 12,
          marginBottom: 16
        }}
      >
        {/* Card 1: Today's Logins */}
        <div
          className="card"
          style={{
            padding: '16px 18px',
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 12,
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              ⚡ Today's Logins
            </span>
            <span style={{ fontSize: 18 }}>📅</span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#1E3A8A' }}>
            {stats.totalLoginsToday.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600, marginTop: 4 }}>
            Sessions registered today
          </div>
        </div>

        {/* Card 2: Currently Online Staff */}
        <div
          className="card"
          style={{
            padding: '16px 18px',
            background: '#ECFDF5',
            border: '1px solid #A7F3D0',
            borderRadius: 12,
            boxShadow: '0 2px 6px rgba(16, 185, 129, 0.08)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#065F46', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              🟢 Currently Online
            </span>
            <span style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: '#10B981',
              boxShadow: '0 0 8px #10B981',
              display: 'inline-block'
            }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#047857' }}>
            {stats.onlineNow}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#065F46', fontWeight: 700, marginTop: 4 }}>
            Active within last 15 min
          </div>
        </div>

        {/* Card 3: Unique IP Addresses */}
        <div
          className="card"
          style={{
            padding: '16px 18px',
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 12,
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              🌐 Unique IPs Today
            </span>
            <span style={{ fontSize: 18 }}>📍</span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#6D28D9' }}>
            {stats.uniqueIpsToday}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600, marginTop: 4 }}>
            Distinct network locations
          </div>
        </div>

        {/* Card 4: Active Personnel Today */}
        <div
          className="card"
          style={{
            padding: '16px 18px',
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 12,
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              👥 Active Personnel
            </span>
            <span style={{ fontSize: 18 }}>🛡️</span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0F766E' }}>
            {stats.activeStaffToday}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600, marginTop: 4 }}>
            Unique staff accounts today
          </div>
        </div>

        {/* Card 5: Security Audit / Failed Attempts */}
        <div
          className="card"
          style={{
            padding: '16px 18px',
            background: stats.failedAttemptsToday > 0 ? '#FEF2F2' : '#FFFFFF',
            border: stats.failedAttemptsToday > 0 ? '1px solid #FECACA' : '1px solid #E2E8F0',
            borderRadius: 12,
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: stats.failedAttemptsToday > 0 ? '#991B1B' : '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              🛡️ Failed Attempts
            </span>
            <span style={{ fontSize: 18 }}>🔒</span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: stats.failedAttemptsToday > 0 ? '#DC2626' : '#059669' }}>
            {stats.failedAttemptsToday}
          </div>
          <div style={{ fontSize: '0.72rem', color: stats.failedAttemptsToday > 0 ? '#DC2626' : '#059669', fontWeight: 700, marginTop: 4 }}>
            {stats.failedAttemptsToday > 0 ? 'Suspicious attempts' : 'All logins authentic'}
          </div>
        </div>
      </div>

      {/* Role Filter Pills Card */}
      <div
        className="card"
        style={{
          padding: '14px 18px',
          marginBottom: 16,
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: 12,
          boxShadow: '0 1px 4px rgba(0,0,0,0.03)'
        }}
      >
        <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
          Filter by Staff Role / Department:
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 4,
            scrollbarWidth: 'thin'
          }}
        >
          {ROLE_PILLS.map(rp => {
            const isSelected = selectedRole === rp.key;
            const bd = roleBreakdown.find(r => r.role.toUpperCase() === rp.key.toUpperCase());
            const countLabel = bd ? bd.total_count : null;

            return (
              <button
                key={rp.key}
                type="button"
                onClick={() => {
                  setSelectedRole(rp.key);
                  setSelectedStaffId('ALL');
                  setPage(1);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: isSelected ? '#0d9488' : '#F8FAFC',
                  border: isSelected ? '1px solid #0f766e' : '1px solid #E2E8F0',
                  color: isSelected ? '#FFFFFF' : '#334155',
                  borderRadius: 20,
                  padding: '6px 13px',
                  fontSize: '0.74rem',
                  fontWeight: isSelected ? 800 : 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  boxShadow: isSelected ? '0 2px 8px rgba(13, 148, 136, 0.25)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{rp.icon}</span>
                <span>{rp.label}</span>
                {countLabel !== null && (
                  <span
                    style={{
                      background: isSelected ? 'rgba(255, 255, 255, 0.25)' : '#E2E8F0',
                      color: isSelected ? '#FFFFFF' : '#475569',
                      borderRadius: 10,
                      padding: '1px 6px',
                      fontSize: '0.64rem',
                      fontWeight: 800
                    }}
                  >
                    {countLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Advanced Filter Bar Card */}
      <div
        className="card"
        style={{
          padding: '16px 18px',
          marginBottom: 16,
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: 12,
          boxShadow: '0 1px 4px rgba(0,0,0,0.03)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          {/* Quick Date Range Selector */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: '#F1F5F9',
              padding: 3,
              borderRadius: 8,
              border: '1px solid #E2E8F0'
            }}
          >
            {[
              { k: 'today', label: 'Today' },
              { k: 'yesterday', label: 'Yesterday' },
              { k: '7days', label: '7 Days' },
              { k: '30days', label: '30 Days' },
              { k: '', label: 'All Time' }
            ].map(d => {
              const active = !dateFrom && !dateTo && quickDate === d.k;
              return (
                <button
                  key={d.k}
                  type="button"
                  onClick={() => {
                    setQuickDate(d.k);
                    setDateFrom('');
                    setDateTo('');
                    setPage(1);
                  }}
                  style={{
                    background: active ? '#0F766E' : 'transparent',
                    color: active ? '#FFFFFF' : '#475569',
                    border: 'none',
                    borderRadius: 6,
                    padding: '5px 11px',
                    fontSize: '0.74rem',
                    fontWeight: active ? 700 : 600,
                    cursor: 'pointer',
                    transition: 'all 0.12s ease'
                  }}
                >
                  {d.label}
                </button>
              );
            })}
          </div>

          {/* Individual Staff Dropdown Filter ("superadmin me bhi agar alg alg staff hai to name wise show hoga") */}
          <div style={{ minWidth: 240, flex: '1 1 240px' }}>
            <select
              className="select"
              value={selectedStaffId}
              onChange={e => {
                setSelectedStaffId(e.target.value);
                setPage(1);
              }}
              style={{
                width: '100%',
                background: '#FFFFFF',
                border: '1px solid #CBD5E1',
                color: '#0F172A',
                borderRadius: 8,
                padding: '7px 12px',
                fontSize: '0.78rem',
                fontWeight: 600
              }}
            >
              <option value="ALL">👤 All Staff Members (Including Each SuperAdmin)</option>
              {availableStaffForDropdown.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.roleDisplay || s.role} — {s.branchName || '—'})
                </option>
              ))}
            </select>
          </div>

          {/* Branch Filter */}
          <div style={{ minWidth: 160, flex: '0 1 180px' }}>
            <select
              className="select"
              value={selectedBranchId}
              onChange={e => {
                setSelectedBranchId(e.target.value);
                setPage(1);
              }}
              style={{
                width: '100%',
                background: '#FFFFFF',
                border: '1px solid #CBD5E1',
                color: '#0F172A',
                borderRadius: 8,
                padding: '7px 12px',
                fontSize: '0.78rem',
                fontWeight: 600
              }}
            >
              <option value="ALL">🏢 All Branches (A to Z)</option>
              {branches.map(b => (
                <option key={b.id} value={String(b.id)}>
                  {b.name} {b.code ? `(${b.code})` : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Live Presence Filter */}
          <div style={{ minWidth: 140, flex: '0 1 160px' }}>
            <select
              className="select"
              value={statusFilter}
              onChange={e => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              style={{
                width: '100%',
                background: '#FFFFFF',
                border: '1px solid #CBD5E1',
                color: '#0F172A',
                borderRadius: 8,
                padding: '7px 12px',
                fontSize: '0.78rem',
                fontWeight: 600
              }}
            >
              <option value="ALL">Live Presence: All</option>
              <option value="ONLINE">🟢 Online Now</option>
              <option value="OFFLINE">⚪ Offline / Inactive</option>
              <option value="LOGGED_OUT">🚪 Logged Out</option>
            </select>
          </div>

          {/* Clear Filters Button */}
          {(selectedRole !== 'ALL' || selectedStaffId !== 'ALL' || selectedBranchId !== 'ALL' || statusFilter !== 'ALL' || searchQuery || quickDate !== 'today') && (
            <button
              type="button"
              onClick={() => {
                setSelectedRole('ALL');
                setSelectedStaffId('ALL');
                setSelectedBranchId('ALL');
                setStatusFilter('ALL');
                setSearchQuery('');
                setQuickDate('today');
                setDateFrom('');
                setDateTo('');
                setPage(1);
              }}
              style={{
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#DC2626',
                borderRadius: 8,
                padding: '7px 12px',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              ✕ Clear Filters
            </button>
          )}
        </div>

        {/* Search Input Row */}
        <div style={{ position: 'relative', width: '100%' }}>
          <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748B', fontSize: '0.85rem' }}>
            🔍
          </span>
          <input
            className="input"
            type="text"
            placeholder="Search by IP address (e.g. 103.83...), Staff Name, Email, Phone, Browser, OS..."
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            style={{
              width: '100%',
              paddingLeft: 34,
              paddingRight: searchQuery ? 32 : 12,
              background: '#FFFFFF',
              border: '1px solid #CBD5E1',
              borderRadius: 8,
              fontSize: '0.78rem',
              color: '#0F172A'
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => { setSearchQuery(''); setPage(1); }}
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: '#94A3B8',
                cursor: 'pointer',
                fontWeight: 700
              }}
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Main Data Table Card */}
      <div
        className="card"
        style={{
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: 12,
          overflow: 'hidden',
          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
        }}
      >
        <div className="table-responsive">
          <table className="admin-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.78rem' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                <th style={{ padding: '12px 14px', width: 55, color: '#475569', fontWeight: 800 }}>#</th>
                <th style={{ padding: '12px 14px', color: '#475569', fontWeight: 800 }}>Staff Member &amp; Identity</th>
                <th style={{ padding: '12px 14px', color: '#475569', fontWeight: 800 }}>Role / Department</th>
                <th style={{ padding: '12px 14px', color: '#475569', fontWeight: 800 }}>Branch</th>
                <th style={{ padding: '12px 14px', color: '#475569', fontWeight: 800 }}>IP Address</th>
                <th style={{ padding: '12px 14px', color: '#475569', fontWeight: 800 }}>Device, Browser &amp; OS</th>
                <th style={{ padding: '12px 14px', color: '#475569', fontWeight: 800 }}>Login Time (IST)</th>
                <th style={{ padding: '12px 14px', color: '#475569', fontWeight: 800 }}>Last Active</th>
                <th style={{ padding: '12px 14px', textAlign: 'center', color: '#475569', fontWeight: 800 }}>Presence Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '60px 20px', color: '#64748B' }}>
                    <div style={{ fontSize: '1.8rem', marginBottom: 8 }}>🔄</div>
                    <div style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.88rem' }}>Loading staff login telemetry...</div>
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '60px 20px', color: '#64748B' }}>
                    <div style={{ fontSize: '2.2rem', marginBottom: 8 }}>🔍</div>
                    <div style={{ fontWeight: 800, color: '#0F172A', fontSize: '0.92rem', marginBottom: 4 }}>
                      No staff login records found
                    </div>
                    <div style={{ fontSize: '0.78rem' }}>Try clearing filters or selecting a wider date range</div>
                  </td>
                </tr>
              ) : (
                records.map((r, idx) => {
                  const roleStyle = ROLE_BADGE_CONFIG[r.role.toUpperCase()] || DEFAULT_ROLE_STYLE;
                  const isOnline = r.live_presence === 'ONLINE';
                  const isFailed = r.login_status === 'FAILED';
                  const isLoggedOut = r.live_presence === 'LOGGED_OUT';

                  const loginFormatted = formatIstDateTime(r.login_at);
                  const loginRelative = getRelativeTime(r.login_at);
                  const lastSeenFormatted = formatIstDateTime(r.last_seen_at);
                  const lastSeenRelative = getRelativeTime(r.last_seen_at);

                  return (
                    <tr
                      key={r.id}
                      style={{
                        borderBottom: '1px solid #F1F5F9',
                        background: idx % 2 === 0 ? '#FFFFFF' : '#FBFDFF',
                        transition: 'background 0.1s ease'
                      }}
                      onMouseEnter={e => (e.currentTarget.style.background = '#F8FAFC')}
                      onMouseLeave={e => (e.currentTarget.style.background = idx % 2 === 0 ? '#FFFFFF' : '#FBFDFF')}
                    >
                      {/* ID */}
                      <td style={{ padding: '12px 14px', color: '#94A3B8', fontWeight: 700 }}>
                        {r.id}
                      </td>

                      {/* Staff Member & Identity ("superadmin me bhi agar alg alg staff hai to name wise show hoga") */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: '50%',
                              background: roleStyle.bg,
                              border: `1px solid ${roleStyle.border}`,
                              color: roleStyle.color,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: '0.8rem',
                              flexShrink: 0
                            }}
                          >
                            {r.staff_name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, color: '#0F172A', fontSize: '0.84rem' }}>
                              {r.staff_name}
                            </div>
                            <div style={{ color: '#64748B', fontSize: '0.72rem', display: 'flex', gap: 6, alignItems: 'center', marginTop: 1 }}>
                              <span>{r.email || r.username || `EMP-${r.user_id}`}</span>
                              {r.phone && <span>· {r.phone}</span>}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Role / Department */}
                      <td style={{ padding: '12px 14px' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            background: roleStyle.bg,
                            color: roleStyle.color,
                            border: `1px solid ${roleStyle.border}`,
                            borderRadius: 6,
                            padding: '3px 8px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <span>{roleStyle.icon}</span>
                          <span>{r.role_display}</span>
                        </span>
                      </td>

                      {/* Branch */}
                      <td style={{ padding: '12px 14px' }}>
                        {r.role === 'SUPERADMIN' || r.role === 'ADMIN' || (r.branch_name && r.branch_name.includes('Head Office')) ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              background: '#F5F3FF',
                              color: '#6D28D9',
                              border: '1px solid #DDD6FE',
                              borderRadius: 6,
                              padding: '3px 8px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              whiteSpace: 'nowrap'
                            }}
                          >
                            <span>🌐</span>
                            <span>Head Office (All Branches)</span>
                          </span>
                        ) : (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              background: '#F1F5F9',
                              color: '#334155',
                              border: '1px solid #E2E8F0',
                              borderRadius: 6,
                              padding: '3px 8px',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              whiteSpace: 'nowrap'
                            }}
                          >
                            <span>🏢</span>
                            <span>{r.branch_name || '—'}</span>
                          </span>
                        )}
                      </td>

                      {/* IP Address */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span
                            style={{
                              fontFamily: 'JetBrains Mono, monospace',
                              color: '#0F766E',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              background: '#F0FDFA',
                              border: '1px solid #CCFBF1',
                              padding: '2px 7px',
                              borderRadius: 4
                            }}
                          >
                            {r.ip_address}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyIp(r.ip_address)}
                            title="Copy IP Address"
                            style={{
                              background: '#F1F5F9',
                              border: '1px solid #E2E8F0',
                              borderRadius: 4,
                              color: '#64748B',
                              padding: '2px 5px',
                              fontSize: '0.68rem',
                              cursor: 'pointer'
                            }}
                          >
                            📋
                          </button>
                        </div>
                      </td>

                      {/* Device, Browser & OS */}
                      <td style={{ padding: '12px 14px' }}>
                        <div>
                          <div style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <span>{r.device_type === 'Mobile' ? '📱' : '💻'}</span>
                            <span>{r.browser}</span>
                          </div>
                          <div style={{ color: '#64748B', fontSize: '0.7rem', marginTop: 1 }}>
                            {r.os} ({r.device_type})
                          </div>
                        </div>
                      </td>

                      {/* Login Time */}
                      <td style={{ padding: '12px 14px' }}>
                        <div>
                          <div style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.76rem' }}>
                            {loginFormatted}
                          </div>
                          {loginRelative && (
                            <div style={{ color: '#64748B', fontSize: '0.7rem', marginTop: 1 }}>
                              {loginRelative}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Last Active */}
                      <td style={{ padding: '12px 14px' }}>
                        <div>
                          <div style={{ fontWeight: 700, color: isOnline ? '#059669' : '#0F172A', fontSize: '0.76rem' }}>
                            {lastSeenFormatted}
                          </div>
                          <div style={{ color: isOnline ? '#059669' : '#64748B', fontSize: '0.7rem', marginTop: 1, fontWeight: isOnline ? 700 : 500 }}>
                            {isOnline ? '🟢 active just now' : lastSeenRelative}
                          </div>
                        </div>
                      </td>

                      {/* Presence Status */}
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        {isFailed ? (
                          <span
                            title={r.failure_reason || 'Failed login attempt'}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              background: '#FEF2F2',
                              color: '#DC2626',
                              border: '1px solid #FECACA',
                              borderRadius: 20,
                              padding: '3px 9px',
                              fontSize: '0.68rem',
                              fontWeight: 800
                            }}
                          >
                            ⚠️ FAILED
                          </span>
                        ) : isOnline ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              background: '#ECFDF5',
                              color: '#065F46',
                              border: '1px solid #A7F3D0',
                              borderRadius: 20,
                              padding: '3px 10px',
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              boxShadow: '0 0 8px rgba(16, 185, 129, 0.2)'
                            }}
                          >
                            <span
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                background: '#10B981',
                                display: 'inline-block'
                              }}
                            />
                            ONLINE
                          </span>
                        ) : isLoggedOut ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              background: '#FFF7ED',
                              color: '#C2410C',
                              border: '1px solid #FFEDD5',
                              borderRadius: 20,
                              padding: '3px 9px',
                              fontSize: '0.68rem',
                              fontWeight: 700
                            }}
                          >
                            LOGGED OUT
                          </span>
                        ) : (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              background: '#F1F5F9',
                              color: '#64748B',
                              border: '1px solid #E2E8F0',
                              borderRadius: 20,
                              padding: '3px 9px',
                              fontSize: '0.68rem',
                              fontWeight: 700
                            }}
                          >
                            OFFLINE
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
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '14px 18px',
            background: '#F8FAFC',
            borderTop: '1px solid #E2E8F0'
          }}
        >
          <div style={{ color: '#64748B', fontSize: '0.76rem' }}>
            Showing{' '}
            <strong style={{ color: '#0F172A' }}>
              {records.length > 0 ? (page - 1) * limit + 1 : 0}
            </strong>{' '}
            to{' '}
            <strong style={{ color: '#0F172A' }}>
              {Math.min(page * limit, totalRecords)}
            </strong>{' '}
            of <strong style={{ color: '#0F172A' }}>{totalRecords}</strong> login sessions
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.76rem', color: '#64748B' }}>
              <span>Per page:</span>
              <select
                className="select"
                value={limit}
                onChange={e => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  color: '#0F172A',
                  borderRadius: 6,
                  padding: '3px 8px',
                  fontSize: '0.76rem'
                }}
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page <= 1}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  color: page <= 1 ? '#94A3B8' : '#0F172A',
                  borderRadius: 6,
                  padding: '4px 12px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: page <= 1 ? 'not-allowed' : 'pointer'
                }}
              >
                ◀ Prev
              </button>
              <span style={{ fontSize: '0.76rem', color: '#334155', fontWeight: 600, padding: '0 6px' }}>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPage(Math.min(totalPages, page + 1))}
                disabled={page >= totalPages}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  color: page >= totalPages ? '#94A3B8' : '#0F172A',
                  borderRadius: 6,
                  padding: '4px 12px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: page >= totalPages ? 'not-allowed' : 'pointer'
                }}
              >
                Next ▶
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default StaffLoginActivityPage;
