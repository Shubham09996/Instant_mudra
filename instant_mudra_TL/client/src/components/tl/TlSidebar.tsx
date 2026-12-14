import React from 'react';
import logoWhite from '../../assets/friendlysalary-logo.png';
import logoIcon from '../../assets/apple-touch-icon.png';
import {
  LayoutDashboard,
  Users,
  Layers,
  PhoneCall,
  Clock,
  FileCheck2,
  BadgePercent,
  Coins,
  Wallet,
  UserCheck,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Trophy,
  AlertTriangle,
  X,
  Building2,
  ShieldAlert,
  ShieldCheck,
  Activity,
  Radio,
  Sparkles,
  UserX
} from 'lucide-react';
import { TlTab } from './TlNavbar';

interface TlSidebarProps {
  activeTab: TlTab;
  onTabChange: (tab: TlTab) => void;
  user?: {
    id?: number;
    name: string;
    email: string;
    role: string;
    branch_id?: number | null;
    branch_name?: string | null;
    branch_code?: string | null;
  } | null;
  onLogout?: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenLeaderboard?: () => void;
  onOpenWatchdog?: () => void;
  idleAlertCount?: number;
  freshOnboardingCount?: number;
  pendingOnboardingCount?: number;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const TlSidebar: React.FC<TlSidebarProps> = ({
  activeTab,
  onTabChange,
  user,
  onLogout,
  isCollapsed,
  onToggleCollapse,
  onOpenLeaderboard,
  onOpenWatchdog,
  idleAlertCount = 0,
  freshOnboardingCount = 0,
  pendingOnboardingCount = 0,
  mobileOpen = false,
  onCloseMobile
}) => {
  const handleTabClick = (tab: TlTab) => {
    onTabChange(tab);
    onCloseMobile?.();
  };

  const userRole = String(user?.role || '').toUpperCase();
  const isCreditTL = userRole.includes('CREDIT') || userRole === 'CREDIT_TEAM_LEADER' || userRole === 'CREDIT_TL';

  const defaultNavGroups = [
    {
      group: 'OVERVIEW & MONITORING',
      items: [
        {
          id: 'overview' as TlTab,
          label: 'Operations Hub',
          icon: LayoutDashboard,
          badge: 'LIVE'
        },
        {
          id: 'matrix' as TlTab,
          label: 'Live Staff Matrix',
          icon: Activity,
          badge: null
        }
      ]
    },
    {
      group: 'TELECALLING & LEADS',
      items: [
        {
          id: 'onboarding' as TlTab,
          label: 'Fresh Onboarded Leads',
          icon: Sparkles,
          badge: freshOnboardingCount > 0 ? `${freshOnboardingCount} NEW` : null
        },
        {
          id: 'onboarding_pending' as TlTab,
          label: 'Onboarding Pending',
          icon: UserX,
          badge: pendingOnboardingCount > 0 ? `${pendingOnboardingCount} DROP` : null
        },
        {
          id: 'telecallers' as TlTab,
          label: 'Attendance & Sessions',
          icon: Clock,
          badge: null
        },
        {
          id: 'leads' as TlTab,
          label: 'Reassign Leads Desk',
          icon: UserCheck,
          badge: null
        }
      ]
    },
    {
      group: 'CREDIT & SANCTIONS',
      items: [
        {
          id: 'credit' as TlTab,
          label: 'Credit Underwriting Desk',
          icon: FileCheck2,
          badge: null
        },
        {
          id: 'sanction' as TlTab,
          label: 'Sanction Desk Monitor',
          icon: BadgePercent,
          badge: null
        }
      ]
    },
    {
      group: 'ACCOUNTS & RECOVERY',
      items: [
        {
          id: 'accounts' as TlTab,
          label: 'Disbursal Settlement',
          icon: Wallet,
          badge: null
        },
        {
          id: 'collections' as TlTab,
          label: 'Collection Buckets',
          icon: Coins,
          badge: null
        }
      ]
    },
    {
      group: 'STAFF & GOVERNANCE',
      items: [
        {
          id: 'team' as TlTab,
          label: 'Branch Team Directory',
          icon: Users,
          badge: null
        },
        {
          id: 'history' as TlTab,
          label: 'Staff Audit Trails',
          icon: ClipboardList,
          badge: null
        }
      ]
    }
  ];

  const creditNavGroups = [
    {
      group: 'CREDIT COMMAND DESK',
      items: [
        {
          id: 'credit' as TlTab,
          label: 'Credit Underwriting Desk',
          icon: ShieldCheck,
          badge: 'ACTIVE'
        },
        {
          id: 'leads' as TlTab,
          label: 'Credit Leads Caseload',
          icon: UserCheck,
          badge: null
        },
        {
          id: 'matrix' as TlTab,
          label: 'Underwriters Matrix',
          icon: Activity,
          badge: null
        }
      ]
    },
    {
      group: 'CREDIT PIPELINE',
      items: [
        {
          id: 'overview' as TlTab,
          label: 'Credit Pipeline Stats',
          icon: LayoutDashboard,
          badge: null
        }
      ]
    },
    {
      group: 'CREDIT GOVERNANCE',
      items: [
        {
          id: 'telecallers' as TlTab,
          label: 'Officer Attendance & Shifts',
          icon: Clock,
          badge: null
        },
        {
          id: 'team' as TlTab,
          label: 'Credit Team Members',
          icon: Users,
          badge: null
        },
        {
          id: 'history' as TlTab,
          label: 'Credit Action Trails',
          icon: ClipboardList,
          badge: null
        }
      ]
    }
  ];

  const navGroups = isCreditTL ? creditNavGroups : defaultNavGroups;

  const sidebarContent = (collapsed: boolean, isMobile: boolean = false) => (
    <div className="flex flex-col h-full select-none text-slate-200">
      {/* Brand Header */}
      <div className="p-3.5 border-b border-white/10 bg-[#021f1e]/90 backdrop-blur-md">
        {!collapsed ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col gap-1 min-w-0">
              <img
                src={logoWhite}
                alt="Friendly Salary"
                className="h-7 w-auto object-contain drop-shadow-sm"
              />
              <div className="flex items-center gap-1.5 pl-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[9px] font-black uppercase tracking-wider text-teal-300/90 font-mono">
                  TL Operations Desk
                </span>
              </div>
            </div>

            {isMobile ? (
              <button
                onClick={onCloseMobile}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            ) : (
              <button
                onClick={onToggleCollapse}
                title="Collapse sidebar"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 border border-white/10 transition cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
          </div>
        ) : (
          <div className="w-full flex flex-col items-center gap-2">
            <div
              onClick={onToggleCollapse}
              className="w-10 h-10 rounded-xl bg-teal-900/40 border border-teal-500/30 flex items-center justify-center cursor-pointer hover:bg-teal-800/50 transition p-1.5 shadow-sm"
              title="Expand sidebar"
            >
              <img src={logoIcon} alt="FS" className="w-full h-full object-contain rounded-lg" />
            </div>
            <button
              onClick={onToggleCollapse}
              title="Expand sidebar"
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Branch Banner */}
      {!collapsed && user?.branch_name && (
        <div className="mx-3 mt-3 px-3 py-2 rounded-xl bg-[#032524] border border-teal-500/20 flex items-center gap-2.5 text-xs shadow-inner">
          <Building2 className="w-4 h-4 text-teal-400 flex-shrink-0" />
          <div className="flex flex-col min-w-0">
            <span className="text-[9px] text-teal-300/80 font-bold tracking-wider uppercase">
              Supervising Branch
            </span>
            <span className="font-bold text-white truncate text-[11px]">
              {user.branch_name}
            </span>
          </div>
          {user.branch_code && (
            <span className="ml-auto px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-teal-500/25 text-teal-200 border border-teal-400/40 font-mono">
              {user.branch_code}
            </span>
          )}
        </div>
      )}

      {/* Navigation Group Items */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4 text-xs font-medium scrollbar-thin scrollbar-thumb-teal-900/40">
        {navGroups.map((grp) => (
          <div key={grp.group}>
            {!collapsed && (
              <div className="px-2.5 pb-1 text-[9px] font-black tracking-wider text-teal-200/60 uppercase">
                {grp.group}
              </div>
            )}
            <div className="space-y-0.5">
              {grp.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleTabClick(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl transition-all duration-150 cursor-pointer text-left relative group ${
                      isActive
                        ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white font-bold shadow-[0_4px_16px_rgba(13,148,136,0.35)] ring-1 ring-teal-400/40'
                        : 'text-slate-300 hover:text-white hover:bg-white/8'
                    } ${collapsed ? 'justify-center px-2' : ''}`}
                  >
                    {isActive && (
                      <span className="absolute left-1 top-2 bottom-2 w-1 rounded-full bg-amber-400 shadow-sm" />
                    )}
                    <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-teal-300'}`} />
                    {!collapsed && (
                      <span className="truncate text-[12px] tracking-tight flex-1">{item.label}</span>
                    )}
                    {!collapsed && item.badge && (
                      <span className="px-1.5 py-0.2 rounded text-[8px] font-black uppercase bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* TL Quick Monitoring Tools */}
        <div className="pt-2 border-t border-white/10">
          {!collapsed && (
            <div className="px-2.5 pb-1 text-[9px] font-black tracking-wider text-teal-200/60 uppercase">
              TL Floor Watchdog
            </div>
          )}
          <div className="space-y-1">
            <button
              onClick={() => {
                onOpenLeaderboard?.();
                onCloseMobile?.();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-300 hover:text-amber-300 hover:bg-amber-500/10 transition cursor-pointer text-left group"
              title="Floor Leaderboard"
            >
              <Trophy className="w-4 h-4 text-amber-400 flex-shrink-0 group-hover:scale-110 transition-transform" />
              {!collapsed && (
                <div className="flex items-center justify-between flex-1">
                  <span className="text-[12px] font-semibold">Floor Leaderboard</span>
                  <span className="text-[9px] font-bold text-amber-400/90 bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-500/30">
                    Live
                  </span>
                </div>
              )}
            </button>

            <button
              onClick={() => {
                onOpenWatchdog?.();
                onCloseMobile?.();
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-slate-300 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer text-left group"
              title="Idle Watchdog"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 group-hover:scale-110 transition-transform" />
                {!collapsed && <span className="text-[12px] font-semibold">Inactivity Watchdog</span>}
              </div>
              {!collapsed && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    idleAlertCount > 0
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {idleAlertCount > 0 ? `${idleAlertCount} IDLE` : 'OK'}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* User Footer Card */}
      <div className="p-3 border-t border-white/10 bg-[#021817]/95">
        {!collapsed ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-teal-600 to-emerald-500 border border-teal-400/40 text-white flex items-center justify-center font-bold text-xs flex-shrink-0 shadow-sm">
                {(user?.name || 'TL').substring(0, 2).toUpperCase()}
              </div>
              <div className="flex flex-col truncate">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-[12px] text-white truncate">
                    {user?.name || 'Team Leader'}
                  </span>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-emerald-500/40 flex-shrink-0 animate-pulse" />
                </div>
                <span className="text-[10px] text-teal-300/80 truncate">
                  {user?.email || ''}
                </span>
              </div>
            </div>
            <button
              onClick={onLogout}
              title="Sign Out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={onLogout}
              title="Sign Out"
              className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden md:block flex-shrink-0 transition-all duration-200 border-r border-teal-950/60 sidebar-gradient ${
          isCollapsed ? 'w-16' : 'w-64'
        }`}
      >
        {sidebarContent(isCollapsed, false)}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10 sidebar-gradient">
            {sidebarContent(false, true)}
          </div>
        </div>
      )}
    </>
  );
};
