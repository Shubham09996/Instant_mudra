import React, { useState, useEffect } from "react";
import {
  Menu,
  Search,
  Bell,
  LogOut,
  Clock,
  Sparkles,
  PhoneCall,
  UserCheck
} from "lucide-react";

interface TopHeaderProps {
  pageTitle: string;
  onOpenMobileMenu: () => void;
  unreadNotifCount: number;
  onOpenNotifications: () => void;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  onLogout: () => void;
  onGlobalSearch?: (query: string) => void;
  onOpenProfile: () => void;
}

export function TopHeader({
  pageTitle,
  onOpenMobileMenu,
  unreadNotifCount,
  onOpenNotifications,
  canInstallPwa,
  onInstallPwa,
  onLogout,
  onGlobalSearch,
  onOpenProfile
}: TopHeaderProps) {
  const [time, setTime] = useState(() => new Date());
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedTime = time.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  const formattedDate = time.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200/90 px-4 md:px-6 flex items-center justify-between gap-4 shadow-2xs select-none">
      {/* Left: Mobile Toggle & Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="md:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
        >
          <Menu size={20} />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <span className="hidden sm:inline-block text-xs font-bold text-slate-400 uppercase tracking-wider">
            Workspace
          </span>
          <span className="hidden sm:inline-block text-slate-300">/</span>
          <h1 className="text-base md:text-lg font-black text-slate-900 truncate tracking-tight">
            {pageTitle}
          </h1>
        </div>
      </div>

      {/* Center: Global Search Bar */}
      <div className="hidden lg:flex items-center flex-1 max-w-md mx-4">
        <div className="relative w-full">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (onGlobalSearch) onGlobalSearch(e.target.value);
            }}
            placeholder="Quick search by applicant, mobile, loan ID... (Ctrl + K)"
            className="w-full bg-slate-50 border border-slate-200/80 rounded-xl pl-9 pr-12 py-2 text-xs text-slate-800 placeholder-slate-400 font-medium outline-none transition focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/10 shadow-2xs"
          />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 bg-white border border-slate-200 px-1.5 py-0.5 rounded-md shadow-2xs">
            ⌘K
          </span>
        </div>
      </div>

      {/* Right: Live Shift Clock & Action Tools */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Live Clock & Shift Badge */}
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70 text-slate-700 text-xs font-semibold">
          <Clock size={13} className="text-teal-600" />
          <span>{formattedDate}</span>
          <span className="text-slate-300">·</span>
          <span className="font-bold text-slate-900 font-mono">{formattedTime}</span>
        </div>


        {/* Notifications Icon Button */}
        <button
          type="button"
          onClick={onOpenNotifications}
          className="relative p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
          title="Notifications"
        >
          <Bell size={18} />
          {unreadNotifCount > 0 && (
            <span className="absolute top-1 right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-teal-600 text-[9px] font-black text-white ring-2 ring-white">
              {unreadNotifCount > 99 ? "99+" : unreadNotifCount}
            </span>
          )}
        </button>

        {/* Profile Button */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-1.5 p-1.5 md:px-2.5 md:py-1.5 rounded-xl hover:bg-slate-100 transition cursor-pointer text-slate-700"
          title="My Profile"
        >
          <div className="h-7 w-7 rounded-lg bg-gradient-to-tr from-teal-600 to-emerald-700 flex items-center justify-center text-white text-xs font-bold">
            FL
          </div>
          <span className="hidden md:inline text-xs font-bold text-slate-800">Agent</span>
        </button>

        {/* Logout */}
        <button
          type="button"
          onClick={onLogout}
          className="rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-100 transition cursor-pointer"
          title="Sign Out"
        >
          <LogOut size={16} />
        </button>
      </div>
    </header>
  );
}
