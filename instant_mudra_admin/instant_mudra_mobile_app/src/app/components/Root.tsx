import { useState } from "react";
import { Outlet, useNavigate, useLocation } from "react-router";
import { Toaster } from "sonner";
import {
  Smartphone,
  Maximize2,
  FileCheck2,
  KeyRound,
} from "lucide-react";

export function Root() {
  const navigate = useNavigate();
  const location = useLocation();
  const [frameMode, setFrameMode] = useState<"phone" | "fullscreen">("phone");

  const isInside = location.pathname.includes("/dashboard") || location.pathname.includes("/profile");

  return (
    <div
      className="relative min-h-[100dvh] w-full flex flex-col items-center justify-center font-sans select-none overflow-x-hidden"
      style={{
        background: "radial-gradient(ellipse at 50% 15%, #230E38 0%, #120924 55%, #080314 100%)",
      }}
    >
      {/* Top Companion Header (Only on Desktop screens) */}
      <header className="hidden md:flex items-center justify-between w-full max-w-[420px] px-3 py-2 z-50 text-xs">
        <div className="flex items-center gap-2">
          <img
            src="/logo.png"
            alt="Friendly Salary"
            className="h-7 w-auto object-contain"
            style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.5))" }}
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => navigate(isInside ? "/" : "/dashboard")}
            className="py-1 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300 hover:text-white border border-white/10 transition-all flex items-center gap-1 text-[11px] font-semibold backdrop-blur-md shadow-sm"
            title="Toggle between Login and Inside App views"
          >
            {isInside ? (
              <>
                <KeyRound className="w-3 h-3 text-[#D5468E]" />
                <span>Login View</span>
              </>
            ) : (
              <>
                <FileCheck2 className="w-3 h-3 text-emerald-400" />
                <span>Inside App</span>
              </>
            )}
          </button>

          <button
            onClick={() => setFrameMode(frameMode === "phone" ? "fullscreen" : "phone")}
            title="Toggle Device Frame"
            className="py-1 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300 hover:text-white border border-white/10 transition-all flex items-center gap-1 text-[11px] font-medium backdrop-blur-md shadow-sm"
          >
            {frameMode === "phone" ? (
              <>
                <Maximize2 className="w-3 h-3" /> <span>Expand</span>
              </>
            ) : (
              <>
                <Smartphone className="w-3 h-3" /> <span>Phone Frame</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Container - Fullscreen on Mobile / Device Emulation, Framed on Desktop */}
      <main
        className={`relative flex flex-col transition-all duration-300 w-full min-h-[100dvh] h-[100dvh] md:min-h-0 md:h-[880px] md:max-h-[92vh] md:w-[420px] ${
          frameMode === "phone"
            ? "md:rounded-[44px] md:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.85),0_0_0_10px_#1B0F33,0_0_0_12px_#341B5C] md:border md:border-white/10 overflow-hidden"
            : "md:max-w-xl md:h-[100dvh] md:rounded-none md:shadow-none"
        }`}
        style={{
          background: "#120924",
        }}
      >
        {/* Scrollable Viewport (Signature Obsidian Midnight Canvas) */}
        <div
          className="flex-1 overflow-y-auto overflow-x-hidden relative flex flex-col no-scrollbar"
          style={{ background: "#120924" }}
          id="app-scroll-container"
        >
          <Outlet />
        </div>
      </main>

      {/* Toast notifications */}
      <Toaster position="top-center" richColors />
    </div>
  );
}
