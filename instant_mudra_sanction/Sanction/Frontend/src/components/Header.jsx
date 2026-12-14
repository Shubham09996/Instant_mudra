import React, { useState, useEffect } from 'react';
import friendlySalaryLogo, { LOGO_DATA_URI } from '../assets/logo';
import {
  LayoutDashboard,
  UserCheck,
  FileText,
  CheckCircle2,
  FolderArchive,
  CheckSquare,
  XCircle,
  PauseCircle,
  LogOut,
  X,
  Menu
} from 'lucide-react';
import { useLeads } from '../context/LeadsContext';
import { getSanctionRoleLabel } from '../utils/permissions';

const tabIcons = {
  dashboard: <LayoutDashboard size={13} />,
  leads: <UserCheck size={13} />,
  applications: <FileText size={13} />,
  approved: <CheckCircle2 size={13} />,
  active_loans: <FolderArchive size={13} />,
  closed_loans: <CheckSquare size={13} />,
  rejected: <XCircle size={13} />,
  hold: <PauseCircle size={13} />
};

const navTabs = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'leads', label: 'Leads' },
  { id: 'applications', label: 'Applications' },
  { id: 'approved', label: 'Approved' },
  { id: 'active_loans', label: 'Active Loans' },
  { id: 'closed_loans', label: 'Closed Loans' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'hold', label: 'Hold' }
];

export default function Header({ activeTab, onTabChange, onLogout }) {
  const { tabCounts, currentUser } = useLeads();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const handleNavClick = (tabId) => {
    setMobileMenuOpen(false);
    if (onTabChange) onTabChange(tabId);
  };
  return (
    <header
      style={{
        backgroundColor: '#042f2e',
        backgroundImage: 'linear-gradient(135deg, #022c22 0%, #064e3b 50%, #042f2e 100%)',
        borderBottom: '1px solid rgba(13, 148, 136, 0.35)'
      }}
      className="sticky top-0 z-50 shadow-md w-full"
    >
      <div className="w-full px-3 sm:px-6 py-2 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Mobile Hamburger + Logo */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden flex items-center justify-center w-9 h-9 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-all active:scale-95"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

          <div
            className="flex items-center flex-shrink-0 cursor-pointer select-none sm:mr-2"
            onClick={() => handleNavClick('dashboard')}
          >
            <div
              style={{
                height: '36px',
                minWidth: '108px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#ffffff',
                padding: '3px 10px',
                borderRadius: '10px',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
              }}
            >
              <img
                src={friendlySalaryLogo || LOGO_DATA_URI}
                alt="Friendly Salary"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = LOGO_DATA_URI;
                }}
                style={{
                  height: '24px',
                  width: 'auto',
                  maxWidth: '130px',
                  objectFit: 'contain',
                  display: 'block'
                }}
              />
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="hidden lg:flex items-center gap-1 flex-1 justify-start mx-1 overflow-x-auto max-w-full min-w-0 py-1">
          {navTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const count = tab.id !== 'dashboard' ? (tabCounts?.[tab.id] ?? 0) : null;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                style={
                  isActive
                    ? {
                        background: 'linear-gradient(135deg, #0d9488 0%, #0d9488 100%)',
                        color: '#ffffff',
                        border: '1px solid rgba(255, 255, 255, 0.4)',
                        boxShadow: '0 2px 10px rgba(13, 148, 136, 0.45)'
                      }
                    : {
                        backgroundColor: 'rgba(255, 255, 255, 0.08)',
                        border: '1px solid rgba(255, 255, 255, 0.16)',
                        color: '#f8fafc'
                      }
                }
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold flex-shrink-0 transition-all rounded-lg cursor-pointer hover:bg-white/20 hover:border-white/35 active:scale-95"
              >
                {tabIcons[tab.id]}
                <span className="whitespace-nowrap tracking-tight text-white">{tab.label}</span>
                {count !== null && (
                  <span
                    style={
                      isActive
                        ? {
                            backgroundColor: 'rgba(0, 0, 0, 0.3)',
                            color: '#ffffff'
                          }
                        : {
                            backgroundColor: 'rgba(255, 255, 255, 0.2)',
                            color: '#ffffff',
                            border: '1px solid rgba(255, 255, 255, 0.25)'
                          }
                    }
                    className="text-[10px] font-black px-1.5 py-0.2 rounded-full leading-tight ml-0.5"
                  >
                    {count}
                  </span>
                )}
                {tab.id === 'hold' && (tabCounts?.dueHold ?? 0) > 0 && (
                  <span
                    title={`${tabCounts.dueHold} Hold Reminder(s) Expired/Due!`}
                    className="text-[9px] font-black px-1.5 py-0.2 rounded-full bg-amber-400 text-amber-950 animate-pulse border border-amber-200 ml-0.5 shadow-xs"
                  >
                    ⏰{tabCounts.dueHold}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Section: Live Online, Staff Badge & Logout */}
        <div className="flex items-center gap-2.5 flex-shrink-0">
          <div
            style={{
              alignItems: 'center',
              gap: '6px',
              backgroundColor: 'rgba(16, 185, 129, 0.15)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              padding: '4px 11px',
              borderRadius: '9999px',
              flexShrink: 0
            }}
            className="hidden md:inline-flex"
          >
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                backgroundColor: '#10b981',
                boxShadow: '0 0 8px #10b981',
                display: 'inline-block'
              }}
            />
            <span
              style={{
                fontSize: '11px',
                fontWeight: '800',
                color: '#6ee7b7',
                letterSpacing: '0.02em'
              }}
            >
              Live Online
            </span>
          </div>

          {/* Logged in Staff Badge */}
          {currentUser && (
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-white/10 border border-white/15 text-white">
              <div className="w-5 h-5 rounded-full bg-[#00df9a] text-slate-950 flex items-center justify-center text-[10px] font-black uppercase shadow-sm">
                {(currentUser?.name || 'S')[0]}
              </div>
              <div className="text-left">
                <div className="text-[11px] font-bold leading-tight truncate max-w-[120px]">
                  {currentUser?.name || 'Sanction Staff'}
                </div>
                <div className="text-[9px] text-teal-300 font-semibold leading-tight uppercase">
                  {getSanctionRoleLabel(currentUser)}
                </div>
              </div>
            </div>
          )}

          <button
            onClick={onLogout}
            style={{
              backgroundColor: 'rgba(225, 29, 72, 0.22)',
              border: '1px solid rgba(244, 63, 94, 0.5)',
              color: '#ffffff'
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all hover:bg-rose-600/40 cursor-pointer active:scale-95"
          >
            <LogOut size={13} />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Hamburger Drawer (All Sections + Profile) */}
      {mobileMenuOpen && (
        <div
          style={{
            backgroundColor: '#022c22',
            borderTop: '1px solid rgba(13, 148, 136, 0.35)'
          }}
          className="lg:hidden px-3 py-3 space-y-3 max-h-[82vh] overflow-y-auto shadow-2xl"
        >

          {/* All Sanction Panel Sections */}
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-200/70 px-1 mb-1.5">
              Sanction Panel Sections
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {navTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                const count = tab.id !== 'dashboard' ? (tabCounts?.[tab.id] ?? 0) : null;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleNavClick(tab.id)}
                    style={
                      isActive
                        ? {
                            background: 'linear-gradient(135deg, #0d9488 0%, #0d9488 100%)',
                            color: '#ffffff',
                            border: '1px solid rgba(255, 255, 255, 0.45)'
                          }
                        : {
                            backgroundColor: 'rgba(255, 255, 255, 0.08)',
                            border: '1px solid rgba(255, 255, 255, 0.16)',
                            color: '#f8fafc'
                          }
                    }
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all active:scale-95"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="flex-shrink-0">{tabIcons[tab.id]}</span>
                      <span className="truncate">{tab.label}</span>
                    </span>
                    <span className="flex items-center gap-1 flex-shrink-0">
                      {count !== null && (
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-black/25 text-white">
                          {count}
                        </span>
                      )}
                      {tab.id === 'hold' && (tabCounts?.dueHold ?? 0) > 0 && (
                        <span className="text-[9px] font-black px-1 py-0.5 rounded-full bg-amber-400 text-amber-950">
                          {tabCounts.dueHold}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Staff Info Bar */}
          {currentUser && (
            <div className="sm:hidden flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded-full bg-[#00df9a] text-slate-950 flex items-center justify-center text-[11px] font-black uppercase flex-shrink-0">
                  {(currentUser?.name || 'S')[0]}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{currentUser?.name || 'Sanction Staff'}</div>
                  <div className="text-[10px] text-teal-300 font-semibold uppercase">{getSanctionRoleLabel(currentUser)}</div>
                </div>
              </div>
              <span className="text-[10px] font-extrabold text-emerald-300 bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 rounded-full flex-shrink-0">
                ● Live Online
              </span>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
