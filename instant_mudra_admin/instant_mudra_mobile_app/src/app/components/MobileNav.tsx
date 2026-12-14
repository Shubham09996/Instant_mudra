import { FileCheck2, UserCheck } from "lucide-react";
import { useNavigate, useLocation } from "react-router";

export function MobileNav() {
  const navigate = useNavigate();
  const location = useLocation();

  const NAV_ITEMS = [
    {
      icon: FileCheck2,
      label: "Sanctioned Loan",
      path: "/dashboard",
      badge: "LIVE"
    },
    {
      icon: UserCheck,
      label: "Profile",
      path: "/profile",
      badge: null
    },
  ];

  return (
    <div className="flex-shrink-0 z-30 px-3 pb-2 pt-1">
      <nav
        className="flex items-center justify-around py-1.5 px-2 rounded-2xl border transition-all"
        style={{
          background: "rgba(22, 12, 42, 0.92)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderColor: "rgba(255, 255, 255, 0.12)",
          boxShadow: "0 -4px 25px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(213, 70, 142, 0.15)",
        }}
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;

          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl transition-all duration-200 active:scale-95 ${
                isActive
                  ? "text-white shadow-lg"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
              style={
                isActive
                  ? {
                      background: "linear-gradient(135deg, #D5468E 0%, #7E22CE 100%)",
                      boxShadow: "0 4px 16px rgba(213, 70, 142, 0.45)",
                    }
                  : {}
              }
            >
              <Icon className={`w-4 h-4 ${isActive ? "stroke-[2.4]" : "stroke-[1.8]"}`} />
              <span className={`text-xs ${isActive ? "font-bold text-white tracking-wide" : "font-medium"}`}>
                {item.label}
              </span>
              {item.badge && !isActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
