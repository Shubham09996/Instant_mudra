import React from "react";
import {
  LayoutDashboard,
  Users,
  FileText,
  Clock,
  CheckCircle2,
  ShieldCheck,
  AlertOctagon,
  IndianRupee,
  XCircle,
  BarChart3,
  Search,
  Bell,
  ShieldAlert,
  Landmark,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  Share2,
  LogOut,
  X,
  Sparkles
} from "lucide-react";
import { FriendlySalaryLogo } from "../ui/FriendlySalaryLogo";

interface SidebarProps {
  activeMain: number;
  onSelectTab: (index: number) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  unreadNotifCount: number;
  leadCount?: number;
  onOpenReferralModal: () => void;
  onLogout: () => void;
  userEmail?: string;
  userName?: string;
  userRole?: string;
}

interface NavItem {
  index: number;
  label: string;
  icon: React.ReactNode;
  badge?: number | string;
  badgeColor?: string;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export function Sidebar({
  activeMain,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  unreadNotifCount,
  leadCount,
  onOpenReferralModal,
  onLogout,
  userEmail = "telecaller@friendlysalary.com",
  userName = "Executive Agent",
  userRole = "TELECALLER",
}: SidebarProps) {
  const role = String(userRole).toUpperCase();

  const sections: NavSection[] = React.useMemo(() => {
    if (role === "ADMIN" || role === "SUPER_ADMIN") {
      return [
        {
          title: "Executive Workspace",
          items: [
            { index: 0, label: "Dashboard", icon: <LayoutDashboard size={18} /> },
          ],
        },
        {
          title: "Lead Pipeline",
          items: [
            {
              index: 1,
              label: "Leads",
              icon: <Users size={18} />,
              badge: leadCount && leadCount > 0 ? leadCount : undefined,
              badgeColor: "bg-teal-500/20 text-teal-300 border-teal-500/30",
            },
            { index: 2, label: "Applications", icon: <FileText size={18} /> },
            { index: 3, label: "Pending", icon: <Clock size={18} /> },
          ],
        },
        {
          title: "Underwriting & Flow",
          items: [
            { index: 10, label: "Credit Unit", icon: <ShieldCheck size={18} /> },
            { index: 12, label: "Sanction Team", icon: <Landmark size={18} /> },
            { index: 4, label: "Approved", icon: <CheckCircle2 size={18} /> },
            { index: 5, label: "Disbursed", icon: <IndianRupee size={18} /> },
            { index: 6, label: "Rejected / Closed", icon: <XCircle size={18} /> },
            { index: 13, label: "DSA Partners", icon: <Share2 size={18} /> },
          ],
        },
        {
          title: "Tools & Analytics",
          items: [
            { index: 7, label: "Reports", icon: <BarChart3 size={18} /> },
            {
              index: 9,
              label: "Notifications",
              icon: <Bell size={18} />,
              badge: unreadNotifCount > 0 ? (unreadNotifCount > 99 ? "99+" : unreadNotifCount) : undefined,
              badgeColor: "bg-amber-400 text-slate-950 font-black",
            },
            { index: 8, label: "Quick Search", icon: <Search size={18} /> },
            { index: 11, label: "Admin Profile", icon: <UserCheck size={18} /> },
          ],
        },
      ];
    }

    if (role === "CREDIT" || role === "CREDIT_MANAGER") {
      return [
        {
          title: "Credit Underwriting",
          items: [
            { index: 10, label: "Credit Unit", icon: <ShieldCheck size={18} /> },
            { index: 12, label: "Sanction Team", icon: <Landmark size={18} /> },
          ],
        },
        {
          title: "Case Queues",
          items: [
            { index: 2, label: "Applications", icon: <FileText size={18} /> },
            { index: 3, label: "Pending Review", icon: <Clock size={18} /> },
            { index: 4, label: "Approved", icon: <CheckCircle2 size={18} /> },
            { index: 5, label: "Disbursed", icon: <IndianRupee size={18} /> },
            { index: 6, label: "Rejected / Closed", icon: <XCircle size={18} /> },
          ],
        },
        {
          title: "Tools & Reports",
          items: [
            { index: 7, label: "CAM Reports", icon: <BarChart3 size={18} /> },
            {
              index: 9,
              label: "Notifications",
              icon: <Bell size={18} />,
              badge: unreadNotifCount > 0 ? (unreadNotifCount > 99 ? "99+" : unreadNotifCount) : undefined,
              badgeColor: "bg-amber-400 text-slate-950 font-black",
            },
            { index: 8, label: "Quick Search", icon: <Search size={18} /> },
            { index: 11, label: "Credit Profile", icon: <UserCheck size={18} /> },
          ],
        },
      ];
    }

    if (role === "SANCTION" || role === "SANCTION_MANAGER" || role === "FCU" || role === "FCU_OFFICER") {
      return [
        {
          title: "Sanction Team",
          items: [
            { index: 12, label: "Sanction Team", icon: <Landmark size={18} /> },
            { index: 10, label: "Credit Unit", icon: <ShieldCheck size={18} /> },
          ],
        },
        {
          title: "Sanction Pipeline",
          items: [
            { index: 2, label: "Applications", icon: <FileText size={18} /> },
            { index: 4, label: "Approved", icon: <CheckCircle2 size={18} /> },
          ],
        },
        {
          title: "Tools & Reports",
          items: [
            { index: 7, label: "CAM Reports", icon: <BarChart3 size={18} /> },
            {
              index: 9,
              label: "Notifications",
              icon: <Bell size={18} />,
              badge: unreadNotifCount > 0 ? (unreadNotifCount > 99 ? "99+" : unreadNotifCount) : undefined,
              badgeColor: "bg-amber-400 text-slate-950 font-black",
            },
            { index: 8, label: "Quick Search", icon: <Search size={18} /> },
            { index: 11, label: "Sanction Profile", icon: <UserCheck size={18} /> },
          ],
        },
      ];
    }

    // Default: TELECALLER
    return [
      {
        title: "Calling Desk",
        items: [
          { index: 0, label: "Dashboard", icon: <LayoutDashboard size={18} /> },
        ],
      },
      {
        title: "Lead Pipeline",
        items: [
          {
            index: 1,
            label: "Leads",
            icon: <Users size={18} />,
            badge: leadCount && leadCount > 0 ? leadCount : undefined,
            badgeColor: "bg-teal-500/20 text-teal-300 border-teal-500/30",
          },
          { index: 2, label: "Applications", icon: <FileText size={18} /> },
          { index: 3, label: "Pending Follow-up", icon: <Clock size={18} /> },
          { index: 4, label: "Approved", icon: <CheckCircle2 size={18} /> },
          { index: 5, label: "Disbursed", icon: <IndianRupee size={18} /> },
          { index: 6, label: "Rejected / Closed", icon: <XCircle size={18} /> },
        ],
      },
      {
        title: "Tools",
        items: [
          { index: 7, label: "Reports", icon: <BarChart3 size={18} /> },
          {
            index: 9,
            label: "Notifications",
            icon: <Bell size={18} />,
            badge: unreadNotifCount > 0 ? (unreadNotifCount > 99 ? "99+" : unreadNotifCount) : undefined,
            badgeColor: "bg-amber-400 text-slate-950 font-black",
          },
          { index: 8, label: "Quick Search", icon: <Search size={18} /> },
          { index: 11, label: "Agent Profile", icon: <UserCheck size={18} /> },
        ],
      },
    ];
  }, [role, leadCount, unreadNotifCount]);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#042f2e] text-slate-200 select-none border-r border-teal-900/60">
      {/* Brand Header */}
      <div className={`flex items-center justify-between p-4 border-b border-teal-900/60 ${collapsed ? "justify-center" : ""}`}>
        {!collapsed ? (
          <div className="flex items-center gap-2.5">
            <FriendlySalaryLogo small={false} />
          </div>
        ) : (
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-emerald-700 font-black text-white shadow-md text-sm">
            FL
          </div>
        )}

        {/* Mobile close button */}
        <button
          onClick={onCloseMobile}
          className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
        >
          <X size={18} />
        </button>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5 no-scrollbar">
        {sections.map((sec, sIdx) => (
          <div key={sIdx} className="space-y-1">
            {!collapsed && (
              <p className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {sec.title}
              </p>
            )}
            {sec.items.map((item) => {
              const isActive = activeMain === item.index;
              return (
                <button
                  key={item.index}
                  onClick={() => {
                    onSelectTab(item.index);
                    onCloseMobile();
                  }}
                  title={collapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer group relative ${collapsed ? "justify-center" : ""
                    } ${isActive
                      ? "btn-saffron text-white shadow-lg shadow-teal-950/50 ring-1 ring-white/20"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                    }`}
                >
                  <span className={`shrink-0 transition-transform ${isActive ? "scale-105" : "group-hover:scale-105"}`}>
                    {item.icon}
                  </span>

                  {!collapsed && (
                    <span className="flex-1 text-left truncate tracking-wide">
                      {item.label}
                    </span>
                  )}

                  {!collapsed && item.badge !== undefined && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-black tracking-tight border shrink-0 ${item.badgeColor || "bg-teal-500/20 text-teal-300 border-teal-500/30"
                        }`}
                    >
                      {item.badge}
                    </span>
                  )}

                  {collapsed && item.badge !== undefined && (
                    <span className="absolute top-1 right-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-slate-950" />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Referral Link Quick CTA */}
      {!collapsed ? (
        <div className="p-3 mx-3 mb-3 rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 border border-teal-500/30 shadow-md">
          <div className="flex items-center gap-2 text-teal-300 text-xs font-bold mb-1">
            <Sparkles size={13} />
            <span>Agent Referral Link</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-tight mb-2.5">
            Auto-routes leads 100% directly to your queue.
          </p>
          <button
            onClick={onOpenReferralModal}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl btn-saffron text-white text-xs font-bold shadow-md cursor-pointer transition hover:brightness-105"
          >
            <Share2 size={13} />
            <span>Share My Link</span>
          </button>
        </div>
      ) : (
        <div className="p-2 flex justify-center mb-2">
          <button
            onClick={onOpenReferralModal}
            title="My Referral Link"
            className="h-9 w-9 flex items-center justify-center rounded-xl btn-saffron text-white shadow-md cursor-pointer"
          >
            <Share2 size={16} />
          </button>
        </div>
      )}

      {/* User Footer & Status */}
      <div className="p-3 border-t border-teal-900/60 bg-[#032423]/90">
        {!collapsed ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-teal-600 to-emerald-700 flex items-center justify-center font-black text-white text-xs shadow-xs">
                  {userName.slice(0, 2).toUpperCase()}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-slate-950" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{userName}</p>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Online · On Duty</span>
                </div>
              </div>
            </div>

            <button
              onClick={onLogout}
              title="Logout"
              className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-teal-500/10 transition cursor-pointer shrink-0"
            >
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="relative">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-teal-600 to-emerald-700 flex items-center justify-center font-black text-white text-xs shadow-xs">
                {userName.slice(0, 2).toUpperCase()}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-slate-950" />
            </div>
            <button
              onClick={onLogout}
              title="Logout"
              className="p-1.5 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-teal-500/10 transition cursor-pointer"
            >
              <LogOut size={16} />
            </button>
          </div>
        )}

        {/* Desktop Collapse / Expand Button */}
        <div className="hidden md:flex items-center justify-center mt-2 pt-2 border-t border-slate-800/40">
          <button
            onClick={onToggleCollapse}
            className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-white transition cursor-pointer px-2 py-1 rounded-lg hover:bg-slate-800"
          >
            {collapsed ? (
              <>
                <ChevronRight size={14} />
              </>
            ) : (
              <>
                <ChevronLeft size={14} />
                <span>Collapse Sidebar</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-all duration-300 ease-in-out z-30 h-screen sticky top-0 ${collapsed ? "w-20" : "w-64"
          }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 md:hidden animate-fade-in"
          onClick={onCloseMobile}
        >
          <div
            className="w-72 h-full bg-[#042f2e] shadow-2xl animate-slide-in-left"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
