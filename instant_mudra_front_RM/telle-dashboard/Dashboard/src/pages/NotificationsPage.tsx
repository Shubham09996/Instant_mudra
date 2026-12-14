import React, { useEffect, useState, useMemo } from "react";
import {
  Search as SearchIcon,
  Bell,
  Sparkles,
  Filter,
  Clock3,
  Inbox,
  CheckCheck,
  BellRing,
  RefreshCw,
  ExternalLink,
  PhoneCall,
  Calendar,
  FileText,
  CreditCard,
  ShieldAlert,
  UserCheck,
  Volume2
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "../utils/api";
import { playFollowUpChime } from "../utils/soundEffects";

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: string;
  priority: "High" | "Normal" | "Low" | string;
  time: string;
  unread: boolean;
  leadId?: string | number | null;
  timestamp?: number;
}

interface NotificationsPageProps {
  onViewLead?: (lead: any) => void;
  onViewLoan?: (loan: any) => void;
}

export function NotificationsPage({ onViewLead, onViewLoan }: NotificationsPageProps) {
  const [activeFilter, setActiveFilter] = useState("All");
  const [readIds, setReadIds] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchNotifications = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await apiFetch('/telecaller/notifications');
      if (res.ok) {
        const json = await res.json();
        setNotifications(json.data || []);
      }
    } catch (err) {
      console.error("Failed to fetch notifications", err);
      if (!silent) toast.error("Could not fetch notifications from server");
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const unreadCount = useMemo(() => {
    return notifications.filter(item => item.unread && !readIds.includes(item.id)).length;
  }, [notifications, readIds]);

  const visibleNotifications = useMemo(() => {
    return notifications.filter(notification => {
      const isUnread = notification.unread && !readIds.includes(notification.id);
      
      let matchesFilter = true;
      if (activeFilter === "Unread") {
        matchesFilter = isUnread;
      } else if (activeFilter !== "All") {
        matchesFilter = (notification.category || "").toLowerCase() === activeFilter.toLowerCase();
      }

      const matchesSearch = `${notification.title} ${notification.body} ${notification.category}`
        .toLowerCase()
        .includes(searchTerm.toLowerCase());

      return matchesFilter && matchesSearch;
    });
  }, [notifications, activeFilter, readIds, searchTerm]);

  const markAsRead = async (id: string) => {
    setReadIds(prev => (prev.includes(id) ? prev : [...prev, id]));
    try {
      await apiFetch('/telecaller/notifications/read', {
        method: 'POST',
        body: JSON.stringify({ id }),
      });
      toast.success("Notification marked as read");
    } catch (err) {
      console.error('Failed to mark notification as read in DB', err);
    }
  };

  const markAllRead = async () => {
    const allIds = notifications.map(item => item.id);
    setReadIds(allIds);
    try {
      await apiFetch('/telecaller/notifications/read-all', {
        method: 'POST',
      });
      toast.success("All notifications marked as read");
    } catch (err) {
      console.error('Failed to mark all notifications read', err);
    }
  };

  const handleOpenLead = async (leadId: string | number | null | undefined) => {
    if (!leadId) {
      toast.info("No lead reference linked with this notification.");
      return;
    }
    try {
      const res = await apiFetch(`/telecaller/lead/${leadId}`);
      if (res.ok) {
        const json = await res.json();
        if (json && json.status === 'success' && json.data) {
          if (onViewLead) {
            onViewLead(json.data);
          } else if (onViewLoan) {
            onViewLoan(json.data);
          }
          return;
        }
      }
      toast.info(`Opening application #${leadId}...`);
      if (onViewLead) onViewLead({ id: leadId, name: `Applicant #${leadId}` });
    } catch (e) {
      toast.error("Failed to load lead details");
    }
  };

  // Dynamic filter options based on available notifications
  const filterOptions = [
    { label: "All", count: notifications.length },
    { label: "Unread", count: unreadCount },
    { label: "Lead", count: notifications.filter(n => (n.category || '').toLowerCase() === 'lead').length },
    { label: "Follow-up", count: notifications.filter(n => (n.category || '').toLowerCase() === 'follow-up').length },
    { label: "Documents", count: notifications.filter(n => (n.category || '').toLowerCase() === 'documents').length },
    { label: "Approvals", count: notifications.filter(n => (n.category || '').toLowerCase() === 'approvals').length },
    { label: "Repayment", count: notifications.filter(n => (n.category || '').toLowerCase() === 'repayment').length },
    { label: "System", count: notifications.filter(n => (n.category || '').toLowerCase() === 'system').length },
  ];

  const summaryCards = [
    { 
      label: "High Priority", 
      value: notifications.filter(item => item.priority === "High").length.toString(), 
      tone: "bg-teal-50 text-teal-700 border-teal-200" 
    },
    { 
      label: "Unread Alerts", 
      value: unreadCount.toString(), 
      tone: "bg-sky-50 text-sky-700 border-sky-200" 
    },
    { 
      label: "Pending Follow-ups", 
      value: notifications.filter(item => (item.category || '').toLowerCase() === "follow-up").length.toString(), 
      tone: "bg-amber-50 text-amber-700 border-amber-200" 
    },
    { 
      label: "Disbursals / Repayments", 
      value: notifications.filter(item => (item.category || '').toLowerCase() === "repayment").length.toString(), 
      tone: "bg-emerald-50 text-emerald-700 border-emerald-200" 
    },
  ];

  const getCategoryIcon = (category: string) => {
    switch ((category || '').toLowerCase()) {
      case 'lead':
        return <UserCheck size={16} />;
      case 'follow-up':
        return <Calendar size={16} />;
      case 'documents':
        return <FileText size={16} />;
      case 'repayment':
        return <CreditCard size={16} />;
      case 'approvals':
        return <Sparkles size={16} />;
      case 'system':
      case 'fraud':
        return <ShieldAlert size={16} />;
      default:
        return <Bell size={16} />;
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Banner */}
      <div className="overflow-hidden rounded-2xl border border-slate-700/60 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6 text-white shadow-xl shadow-slate-950/20">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.25em] text-rose-400">
              <BellRing size={14} className="animate-pulse" />
              <span>Real-Time Notifications & Live Activity</span>
            </div>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-white">Telecaller Activity & Alerts Center</h2>
            <p className="mt-1 max-w-2xl text-xs text-slate-300">
              Monitor newly received leads, scheduled follow-up triggers, document verification updates, credit sanctions, and disbursals in real time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold backdrop-blur flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${unreadCount > 0 ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
              <span>{unreadCount} Unread</span>
            </div>
            <button
              onClick={() => fetchNotifications(false)}
              disabled={isLoading}
              className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white transition-all hover:bg-white/20 hover:-translate-y-0.5 active:scale-95 cursor-pointer disabled:opacity-50"
              title="Refresh notifications"
            >
              <RefreshCw size={13} className={isLoading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
            <button
              onClick={markAllRead}
              className="rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 py-2 text-xs font-bold text-white transition-all hover:-translate-y-0.5 active:scale-95 shadow-md cursor-pointer"
            >
              Mark all as read
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_0.65fr]">
        {/* Main Feed Column */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-300 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="rounded-xl bg-slate-100 p-2 text-slate-700">
                <Filter size={15} />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">Activity Feed</p>
                <p className="text-xs text-slate-500">Live operational alerts & status changes</p>
              </div>
            </div>
            
            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {filterOptions.map(option => {
                const active = activeFilter === option.label;
                return (
                  <button
                    key={option.label}
                    onClick={() => setActiveFilter(option.label)}
                    className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? "bg-slate-900 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <span>{option.label}</span>
                    {option.count > 0 && (
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                        active ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                      }`}>
                        {option.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search within Notifications */}
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 focus-within:bg-white focus-within:border-rose-500 focus-within:ring-2 focus-within:ring-teal-500/10 transition">
            <SearchIcon size={15} className="text-slate-400 shrink-0" />
            <input
              value={searchTerm}
              onChange={event => setSearchTerm(event.target.value)}
              placeholder="Search notifications by applicant name, loan ID, note, category..."
              className="w-full border-0 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400 font-medium"
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm("")} className="text-xs text-slate-400 hover:text-slate-600 font-bold">
                Clear
              </button>
            )}
          </div>

          {/* List of Notification Cards */}
          <div className="space-y-3">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400 gap-2">
                <RefreshCw size={24} className="animate-spin text-rose-500" />
                <p className="text-xs font-semibold">Loading live notifications...</p>
              </div>
            ) : visibleNotifications.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-10 text-center text-xs text-slate-500">
                <Inbox size={32} className="mx-auto mb-2 text-slate-300" />
                <p className="font-bold text-slate-700">No notifications found</p>
                <p className="mt-0.5 text-slate-400">No active alerts matching your current filter criteria.</p>
              </div>
            ) : (
              visibleNotifications.map(notification => {
                const isRead = readIds.includes(notification.id) || !notification.unread;
                const isHigh = notification.priority === "High";

                let accentGradient = "from-indigo-500 to-blue-600";
                if (isHigh) accentGradient = "from-rose-500 to-amber-500";
                else if (notification.category === "Repayment") accentGradient = "from-emerald-500 to-teal-600";
                else if (notification.category === "System") accentGradient = "from-slate-700 to-slate-800";

                return (
                  <div
                    key={notification.id}
                    className={`group rounded-2xl border p-4 transition-all duration-200 ${
                      isRead
                        ? "border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-xs"
                        : "border-teal-200 bg-teal-50/30 shadow-xs hover:border-rose-300 hover:bg-rose-50/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3.5">
                        <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${accentGradient} text-white shadow-xs`}>
                          {getCategoryIcon(notification.category)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs md:text-sm font-bold text-slate-900">{notification.title}</p>
                            {!isRead && (
                              <span className="rounded-full bg-rose-600 px-2 py-0.2 text-[9px] font-black uppercase tracking-wider text-white shadow-xs">
                                New
                              </span>
                            )}
                            {isHigh && (
                              <span className="rounded-full bg-amber-100 border border-amber-200 text-amber-800 px-1.5 py-0.2 text-[9px] font-black uppercase tracking-wider">
                                Urgent
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600 font-medium">{notification.body}</p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-slate-100 border border-slate-200/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                              {notification.category || 'General'}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                              <Clock3 size={11} />
                              {notification.time}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        {notification.leadId && (
                          <button
                            onClick={() => handleOpenLead(notification.leadId)}
                            className="flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white transition-all hover:scale-105 active:scale-95 shadow-xs cursor-pointer"
                            title="Open lead application details"
                          >
                            <ExternalLink size={11} />
                            <span>Open Lead</span>
                          </button>
                        )}
                        {!isRead ? (
                          <button
                            onClick={() => markAsRead(notification.id)}
                            className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 transition cursor-pointer shadow-2xs"
                          >
                            Mark Read
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
                            <CheckCheck size={11} />
                            Seen
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Sidebar: Dynamic Summary & Daily Checklist */}
        <div className="space-y-4">
          {/* Priority Summary Cards */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <div className="rounded-xl bg-violet-50 p-2 text-violet-600">
                <Sparkles size={16} />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">Live Alert Summary</p>
                <p className="text-xs text-slate-500">Overview of current telecaller queue</p>
              </div>
            </div>

            <div className="grid gap-2.5 pt-1">
              {summaryCards.map(card => (
                <div key={card.label} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">{card.label}</span>
                  <span className={`rounded-xl px-2.5 py-1 text-xs font-black border ${card.tone}`}>
                    {card.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Action Quick Guide */}
          <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-indigo-50/30 p-5 shadow-xs space-y-3">
            <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">Telecaller Best Practices</p>
            <ul className="space-y-2.5 text-xs text-slate-600 font-medium">
              <li className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-rose-500 shrink-0" />
                <span>Call new leads within <strong>15 minutes</strong> of application for highest conversion rate.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                <span>Clear pending follow-ups scheduled for today before end of shift.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>Verify salary slips & bank statements before submitting cases to Credit review.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

