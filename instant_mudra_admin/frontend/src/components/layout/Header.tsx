import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { getLiveClockIST } from "../../utils/dateUtils";
import { searchService, SearchResults } from "../../services/searchService";
import { fmt } from "../../utils/formatters";


export function Header({
  title,
  sub,
  children,
  onLogout,
  onOpenProfile,
  adminUser,
  onToggleMobileMenu,
  onBack,
  showBackButton = true,
}: {
  title: string;
  sub?: string;
  children?: React.ReactNode;
  onLogout?: () => void;
  onOpenProfile?: () => void;
  adminUser?: { name: string; email: string } | null;
  onToggleMobileMenu?: () => void;
  onBack?: () => void;
  showBackButton?: boolean;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [notif, setNotif] = useState(true);
  const [currentTime, setCurrentTime] = useState<string>(() => getLiveClockIST());

  // Global Quick Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const adminName = adminUser?.name || "Super Admin";
  const initials =
    adminName
      .split(" ")
      .map(w => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "SA";

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(getLiveClockIST());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Keyboard shortcut Ctrl+K or '/' to focus global search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.key === "k") || (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA")) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Click outside to close search dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced search
  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 2) {
      setSearchResults(null);
      setIsSearching(false);
      return;
    }
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchService.search(searchQuery);
        setSearchResults(res);
      } catch (err) {
        console.warn("Search error:", err);
      } finally {
        setIsSearching(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectSearchResult = (type: "match" | "customer" | "loan" | "application" | "staff", item: any) => {
    setSearchOpen(false);
    setSearchQuery("");
    if (type === "staff") {
      navigate(`/users?search=${encodeURIComponent(item.name || item.id)}`);
      return;
    }
    const targetUserId = item.userId || item.dbId || item.id;
    const params = new URLSearchParams();
    if (targetUserId) params.set("id", String(targetUserId));
    if (item.leadId) params.set("leadId", String(item.leadId));
    const displaySearch = item.leadNumber || item.mobile || item.pan || item.name || item.customer || item.id;
    if (displaySearch) params.set("search", String(displaySearch));
    navigate(`/customers?${params.toString()}`);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const q = searchQuery.trim();
      if (q.length < 2) return;
      const matchesList = searchResults?.matches || searchResults?.customers || [];
      if (matchesList.length === 1) {
        handleSelectSearchResult("match", matchesList[0]);
      } else {
        setSearchOpen(false);
        setSearchQuery("");
        navigate(`/customers?search=${encodeURIComponent(q)}`);
      }
    }
  };

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/dashboard");
    }
  };

  // Listen for Alt+Left Arrow keyboard shortcut to go back
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onBack]);

  const isHomeDashboard = location.pathname === "/" || location.pathname === "/dashboard";

  return (
    <header
      style={{
        padding: "10px clamp(14px, 2vw, 24px)",
        background: "rgba(255, 255, 255, 0.95)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        borderBottom: "1px solid #E2E8F0",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "clamp(8px, 1.5vw, 16px)",
        flexShrink: 0,
        position: "sticky",
        top: 0,
        zIndex: 100,
        boxShadow: "0 1px 2px 0 rgba(15, 23, 42, 0.03)",
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* Left side: Hamburger Toggle, Back Button & Page Title */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: "1 1 auto" }}>
        {/* Mobile / Tablet Hamburger Button */}
        {onToggleMobileMenu && (
          <button
            className="header-hamburger"
            onClick={onToggleMobileMenu}
            aria-label="Open Navigation Menu"
            title="Toggle Navigation"
          >
            ☰
          </button>
        )}

        {/* Universal Back Button */}
        {showBackButton && (
          <button
            type="button"
            onClick={handleBack}
            className="btn-header-back"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "5px 11px",
              background: isHomeDashboard ? "#F8FAFC" : "#f0fdfa",
              border: isHomeDashboard ? "1px solid #E2E8F0" : "1px solid #99f6e4",
              borderRadius: 7,
              color: isHomeDashboard ? "#64748B" : "#0f766e",
              fontSize: "0.78125rem",
              fontWeight: 600,
              cursor: "pointer",
              transition: "all 0.14s ease",
              flexShrink: 0,
            }}
            title="Back to Previous Page (Alt+Left)"
          >
            <span style={{ fontSize: "0.85rem", lineHeight: 1 }}>←</span>
            <span>Back</span>
          </button>
        )}

        <div style={{ minWidth: 0, overflow: "hidden" }}>
          <h1
            style={{
              margin: 0,
              fontSize: "clamp(0.925rem, 1.3vw, 1.05rem)",
              fontWeight: 800,
              color: "#0F172A",
              letterSpacing: "-0.015em",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {title}
          </h1>
          {sub && (
            <div
              style={{
                fontSize: "0.72rem",
                color: "#64748B",
                marginTop: 1,
                fontWeight: 500,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {sub}
            </div>
          )}
        </div>
      </div>

      {/* Center: Global Instant Omnisearch Bar */}
      <div
        ref={searchContainerRef}
        style={{
          position: "relative",
          flex: "0 1 360px",
          maxWidth: 400,
          margin: "0 8px",
        }}
        className="hide-on-mobile"
      >
        <div
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
          }}
        >
          <span
            style={{
              position: "absolute",
              left: 10,
              fontSize: "0.85rem",
              color: "#94A3B8",
              pointerEvents: "none",
            }}
          >
            🔍
          </span>
          <input
            ref={searchInputRef}
            type="text"
            className="input"
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            onKeyDown={handleSearchKeyDown}
            onFocus={() => setSearchOpen(true)}
            placeholder="Search Lead ID, Loan No, Mobile, PAN, Name (Ctrl+K)"
            style={{
              paddingLeft: 30,
              paddingRight: 50,
              height: 33,
              fontSize: "0.78125rem",
              background: "#F8FAFC",
              border: "1px solid #E2E8F0",
              borderRadius: 7,
              width: "100%",
              transition: "all 0.14s ease",
            }}
          />
          <span
            style={{
              position: "absolute",
              right: 8,
              fontSize: "0.625rem",
              fontWeight: 700,
              color: "#64748B",
              background: "#E2E8F0",
              padding: "1px 5px",
              borderRadius: 4,
              pointerEvents: "none",
              fontFamily: "var(--mono)",
            }}
          >
            ⌘K
          </span>
        </div>

        {/* Global Search Results Dropdown */}
        {searchOpen && searchQuery.trim().length >= 2 && (
          <div
            style={{
              position: "absolute",
              top: "calc(100% + 6px)",
              left: 0,
              right: 0,
              background: "#FFFFFF",
              border: "1px solid #CBD5E1",
              borderRadius: 10,
              boxShadow: "0 12px 32px -4px rgba(15, 23, 42, 0.12), 0 4px 12px -2px rgba(15, 23, 42, 0.04)",
              maxHeight: 420,
              overflowY: "auto",
              zIndex: 9999,
              padding: "6px 0",
            }}
          >
            {isSearching ? (
              <div style={{ padding: "14px", textAlign: "center", fontSize: "0.78rem", color: "#64748B" }}>
                Searching records…
              </div>
            ) : !searchResults || (
              (searchResults.customers?.length === 0) &&
              (searchResults.loans?.length === 0) &&
              (searchResults.applications?.length === 0) &&
              (searchResults.staff?.length === 0)
            ) ? (
              <div style={{ padding: "14px", textAlign: "center", fontSize: "0.78rem", color: "#64748B" }}>
                No matching customers, loans, or staff found for "<strong>{searchQuery}</strong>"
              </div>
            ) : (
              <div>
                {/* Rich Lead & Borrower 360° Matches (shows Branch, Stage & Active Holder) */}
                {((searchResults.matches && searchResults.matches.length > 0) || (searchResults.customers && searchResults.customers.length > 0)) && (
                  <div style={{ marginBottom: 4 }}>
                    <div style={{ padding: "4px 12px", fontSize: "0.65rem", fontWeight: 700, color: "#0f766e", background: "#f0fdfa", letterSpacing: "0.06em", textTransform: "uppercase" }}>
                      Lead &amp; Borrower 360° ({(searchResults.matches || searchResults.customers).length})
                    </div>
                    {(searchResults.matches && searchResults.matches.length > 0 ? searchResults.matches : searchResults.customers).slice(0, 6).map((c: any, idx: number) => (
                      <div
                        key={`${c.leadId || c.userId || c.id}-${idx}`}
                        onClick={() => handleSelectSearchResult("match", c)}
                        style={{
                          padding: "8px 12px",
                          cursor: "pointer",
                          borderBottom: "1px solid #F1F5F9",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          transition: "background 0.1s ease",
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = "#F0FDFA")}
                        onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: "0.8rem", fontWeight: 800, color: "#0F172A", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {c.name} {c.leadNumber && <span className="mono" style={{ fontSize: "0.7rem", color: "#0F766E" }}>({c.leadNumber})</span>}
                          </div>
                          <div style={{ fontSize: "0.7rem", color: "#475569", marginTop: 1 }}>
                            📱 {c.mobile} · {c.pan && c.pan !== "—" ? `PAN: ${c.pan}` : c.city} {c.branchName ? `· 🏢 ${c.branchName}` : ""}
                          </div>
                          {c.activeDesk && (
                            <div style={{ fontSize: "0.69rem", color: "#0F766E", fontWeight: 700, marginTop: 1 }}>
                              With: {c.activeDesk.officer_name || "Unassigned"} ({c.activeDesk.department_label || c.currentStage})
                            </div>
                          )}
                        </div>
                        <span style={{ fontSize: "0.65rem", background: "#CCFBF1", color: "#0F766E", padding: "3px 7px", borderRadius: 5, fontWeight: 800, flexShrink: 0 }}>
                          360° A–Z →
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Loans */}
                {searchResults.loans && searchResults.loans.length > 0 && (
                  <div style={{ marginBottom: 4 }}>
                    <div style={{ padding: "4px 12px", fontSize: "0.65rem", fontWeight: 700, color: "#059669", background: "#ECFDF5", letterSpacing: "0.06em", textTransform: "uppercase" }}>
                      Loans ({searchResults.loans.length})
                    </div>
                    {searchResults.loans.slice(0, 4).map(l => (
                      <div
                        key={l.id}
                        onClick={() => handleSelectSearchResult("loan", l)}
                        style={{
                          padding: "7px 12px",
                          cursor: "pointer",
                          borderBottom: "1px solid #F1F5F9",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          transition: "background 0.1s ease",
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = "#F8FAFC")}
                        onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                      >
                        <div>
                          <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#0F172A" }}>
                            {l.id} · <span style={{ fontWeight: 600 }}>{l.customer}</span>
                          </div>
                          <div style={{ fontSize: "0.7rem", color: "#64748B" }}>
                            Amount: <strong>{fmt(l.applied)}</strong> · Status: {l.status}
                          </div>
                        </div>
                        <span style={{ fontSize: "0.65rem", background: "#ECFDF5", color: "#059669", padding: "2px 6px", borderRadius: 4, fontWeight: 700 }}>
                          Loan Book →
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Applications */}
                {searchResults.applications && searchResults.applications.length > 0 && (
                  <div style={{ marginBottom: 4 }}>
                    <div style={{ padding: "4px 12px", fontSize: "0.65rem", fontWeight: 700, color: "#7C3AED", background: "#F5F3FF", letterSpacing: "0.06em", textTransform: "uppercase" }}>
                      Applications ({searchResults.applications.length})
                    </div>
                    {searchResults.applications.slice(0, 3).map(a => (
                      <div
                        key={a.id}
                        onClick={() => handleSelectSearchResult("application", a)}
                        style={{
                          padding: "7px 12px",
                          cursor: "pointer",
                          borderBottom: "1px solid #F1F5F9",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = "#F8FAFC")}
                        onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                      >
                        <div>
                          <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#0F172A" }}>{a.customer}</div>
                          <div style={{ fontSize: "0.7rem", color: "#64748B" }}>
                            Stage: <strong>{a.stage}</strong> · Amount: {fmt(a.amount)}
                          </div>
                        </div>
                        <span style={{ fontSize: "0.65rem", background: "#F5F3FF", color: "#7C3AED", padding: "2px 6px", borderRadius: 4, fontWeight: 700 }}>
                          View Lead →
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Staff */}
                {searchResults.staff && searchResults.staff.length > 0 && (
                  <div>
                    <div style={{ padding: "4px 12px", fontSize: "0.65rem", fontWeight: 700, color: "#475569", background: "#F1F5F9", letterSpacing: "0.06em", textTransform: "uppercase" }}>
                      Staff ({searchResults.staff.length})
                    </div>
                    {searchResults.staff.slice(0, 3).map(s => (
                      <div
                        key={s.id}
                        onClick={() => handleSelectSearchResult("staff", s)}
                        style={{
                          padding: "7px 12px",
                          cursor: "pointer",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = "#F8FAFC")}
                        onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                      >
                        <div>
                          <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#0F172A" }}>{s.name}</div>
                          <div style={{ fontSize: "0.7rem", color: "#64748B" }}>
                            Role: <strong>{s.role}</strong> · {s.contact}
                          </div>
                        </div>
                        <span style={{ fontSize: "0.65rem", background: "#F1F5F9", color: "#334155", padding: "2px 6px", borderRadius: 4, fontWeight: 700 }}>
                          Staff →
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right side: Action Badges, Clock, and User Menu */}
      <div style={{ display: "flex", alignItems: "center", gap: "clamp(6px, 1vw, 10px)", flexShrink: 0 }}>
        {/* System Health Status Indicator */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "4px 9px",
            background: "#ECFDF5",
            border: "1px solid #A7F3D0",
            borderRadius: 99,
            fontSize: "0.65rem",
            fontWeight: 700,
            color: "#059669",
            letterSpacing: "0.02em",
            whiteSpace: "nowrap",
          }}
        >
          <span
            className="pulse-dot"
            style={{ width: 6, height: 6, borderRadius: "50%", background: "#10B981", flexShrink: 0 }}
          />
          <span className="hide-on-mobile">LIVE PORTAL</span>
          <span className="compact-on-mobile" style={{ display: "none" }}>LIVE</span>
        </div>



        {children}

        {/* Notifications Button */}
        <div style={{ position: "relative" }}>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setNotif(false)}
            style={{
              width: 32,
              height: 32,
              padding: 0,
              borderRadius: 7,
              fontSize: 13,
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
            }}
            title="Notifications"
          >
            🔔
          </button>
          {notif && (
            <span
              style={{
                position: "absolute",
                top: 4,
                right: 4,
                width: 6,
                height: 6,
                background: "#EF4444",
                borderRadius: "50%",
                boxShadow: "0 0 6px #EF4444",
                pointerEvents: "none",
              }}
            />
          )}
        </div>


        {/* Live Date / Time Chip */}
        <div
          className="hide-on-mobile"
          style={{
            fontSize: "0.6875rem",
            fontWeight: 600,
            color: "#475569",
            background: "#FFFFFF",
            padding: "4px 9px",
            borderRadius: 7,
            border: "1px solid #E2E8F0",
            fontFamily: "var(--mono)",
            display: "flex",
            alignItems: "center",
            gap: 5,
            boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
            whiteSpace: "nowrap",
          }}
        >
          <span style={{ color: "#94A3B8" }}>📅</span> {currentTime}
        </div>

        {/* Admin Profile Button */}
        {onOpenProfile && (
          <button
            onClick={onOpenProfile}
            className="btn btn-ghost btn-sm"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "3px 8px",
              background: "#F8FAFC",
              border: "1px solid #E2E8F0",
              borderRadius: 7,
              cursor: "pointer",
              transition: "all 0.14s ease",
            }}
            title="Admin Profile & Settings"
          >
            <div
              style={{
                width: 24,
                height: 24,
                borderRadius: "50%",
                background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)",
                color: "#FFFFFF",
                fontSize: "0.65rem",
                fontWeight: 800,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 1px 4px rgba(13, 148, 136,0.25)",
                flexShrink: 0,
              }}
            >
              {initials}
            </div>
            <span
              className="hide-on-mobile"
              style={{
                fontSize: "0.78rem",
                fontWeight: 700,
                color: "#0F172A",
                maxWidth: 110,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {adminName}
            </span>
          </button>
        )}
      </div>
    </header>
  );
}
