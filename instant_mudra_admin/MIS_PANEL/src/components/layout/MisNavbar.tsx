import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  RefreshCw,
  Download,
  Search,
  LogOut,
  SlidersHorizontal,
  ChevronDown,
  Building,
  User as UserIcon,
  ShieldCheck,
  Menu,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { misService, MisSearchMatch } from '../../services/misService';

interface MisNavbarProps {
  title?: string;
  subtitle?: string;
  onExportClick?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  onToggleSidebar?: () => void;
  sidebarCollapsed?: boolean;
}

export const MisNavbar: React.FC<MisNavbarProps> = ({
  title = 'MIS Executive Dashboard',
  subtitle = 'Enterprise Portfolio Intelligence & Real-Time Analytics',
  onExportClick,
  onRefresh,
  refreshing = false,
  onToggleSidebar,
  sidebarCollapsed,
}) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<MisSearchMatch[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.key === 'k') || (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA')) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setDropdownOpen(true);
      } else if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const q = searchTerm.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    setSearchError(null);
    const t = setTimeout(async () => {
      const res = await misService.universalSearch(q);
      if (res.status === 401 || res.status === 403) {
        setSearchResults([]);
        setSearchError('Session expired. Sign in again to search.');
      } else {
        setSearchResults(res.results || []);
        setSearchError(null);
      }
      setSearchLoading(false);
    }, 220);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDropdownOpen(false);
    const q = searchTerm.trim();
    if (q) {
      navigate(`/lead-search?q=${encodeURIComponent(q)}`);
    } else {
      navigate('/lead-search');
    }
  };

  const handleSelectUniversalResult = (m: MisSearchMatch) => {
    setDropdownOpen(false);
    const params = new URLSearchParams({
      q: searchTerm.trim() || m.leadNumber || m.mobile,
      id: String(m.userId),
    });
    if (m.leadId) params.set('leadId', String(m.leadId));
    navigate(`/lead-search?${params.toString()}`);
  };

  // Get User Initials
  const getInitials = (name?: string) => {
    if (!name) return 'FS';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <header className="mis-navbar">
      {/* Left: Brand Title & Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: '1 1 auto' }}>
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="btn btn-ghost"
            style={{ padding: 6, color: '#475569', borderRadius: 8, flexShrink: 0 }}
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            <Menu size={18} />
          </button>
        )}

        <div style={{ minWidth: 0, flex: '1 1 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'nowrap', minWidth: 0 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0D9488', letterSpacing: '0.04em', whiteSpace: 'nowrap', flexShrink: 0 }}>
              MIS PORTAL
            </span>
            <span style={{ color: '#CBD5E1', fontSize: '0.75rem', flexShrink: 0 }}>/</span>
            <h1
              title={title}
              style={{
                fontSize: '1.0625rem',
                fontWeight: 800,
                color: '#0F172A',
                letterSpacing: '-0.02em',
                lineHeight: 1.25,
                margin: 0,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                minWidth: 0,
              }}
            >
              {title}
            </h1>
            <div className="live-pulse-container" style={{ flexShrink: 0 }}>
              <span className="live-pulse-dot" />
              <span>LIVE</span>
            </div>
          </div>
          {subtitle && (
            <p
              title={subtitle}
              style={{
                fontSize: '0.75rem',
                color: '#64748B',
                margin: '2px 0 0 0',
                fontWeight: 500,
                lineHeight: 1.2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Center: Universal Lead / Customer / PAN / Mobile Search Bar */}
      <div
        ref={searchBoxRef}
        style={{
          position: 'relative',
          width: 340,
          minWidth: 200,
          maxWidth: 400,
          flexShrink: 1,
        }}
      >
        <form
          onSubmit={handleSearchSubmit}
          style={{
            display: 'flex',
            alignItems: 'center',
            position: 'relative',
            width: '100%',
          }}
        >
          <Search
            size={14}
            color="#0D9488"
            style={{ position: 'absolute', left: 12, pointerEvents: 'none' }}
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setDropdownOpen(true);
            }}
            placeholder="Universal Search: Lead ID, Mobile, PAN, Loan..."
            style={{
              width: '100%',
              height: 36,
              paddingLeft: 34,
              paddingRight: 60,
              borderRadius: 10,
              border: '1px solid #CBD5E1',
              background: '#F8FAFC',
              fontSize: '0.78125rem',
              color: '#0F172A',
              fontWeight: 500,
              outline: 'none',
              transition: 'all 0.18s ease',
            }}
            onFocus={(e) => {
              setDropdownOpen(true);
              e.currentTarget.style.background = '#FFFFFF';
              e.currentTarget.style.borderColor = '#0D9488';
              e.currentTarget.style.boxShadow = '0 0 0 3px rgba(13, 148, 136, 0.12)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.background = '#F8FAFC';
              e.currentTarget.style.borderColor = '#CBD5E1';
              e.currentTarget.style.boxShadow = 'none';
            }}
          />
          <kbd
            style={{
              position: 'absolute',
              right: 8,
              fontSize: '0.625rem',
              fontWeight: 700,
              color: '#94A3B8',
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: 5,
              padding: '2px 5px',
              pointerEvents: 'none',
            }}
          >
            Ctrl+K
          </kbd>
        </form>

        {/* Live Universal Search Dropdown */}
        {dropdownOpen && searchTerm.trim().length >= 2 && (
          <div
            style={{
              position: 'absolute',
              top: 'calc(100% + 8px)',
              left: 0,
              right: -40,
              maxHeight: 420,
              overflowY: 'auto',
              background: '#FFFFFF',
              borderRadius: 12,
              border: '1px solid #E2E8F0',
              boxShadow: '0 18px 36px -6px rgba(15, 23, 42, 0.22)',
              zIndex: 200,
              padding: 8,
            }}
          >
            <div style={{ padding: '4px 8px 6px', fontSize: '0.68rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Lead &amp; Borrower 360° Matches</span>
              {searchLoading && <Loader2 size={12} className="animate-spin" color="#0D9488" />}
            </div>

            {!searchLoading && searchError ? (
              <div style={{ padding: '12px 10px', textAlign: 'center', fontSize: '0.78rem', color: '#DC2626', fontWeight: 700 }}>
                ⚠️ {searchError}
              </div>
            ) : !searchLoading && searchResults.length === 0 ? (
              <div style={{ padding: '14px 10px', textAlign: 'center', fontSize: '0.78rem', color: '#64748B' }}>
                No instant matches. Press <strong>Enter</strong> for deep lookup.
              </div>
            ) : (
              searchResults.slice(0, 8).map((m, idx) => (
                <button
                  key={`${m.leadId || m.userId}-${idx}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectUniversalResult(m);
                  }}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    background: 'transparent',
                    border: 'none',
                    borderRadius: 8,
                    padding: '8px 10px',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    borderBottom: '1px solid #F1F5F9',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = '#F0FDFA')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.8rem', color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {m.name} <span style={{ color: '#0F766E', fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>({m.leadNumber})</span>
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#475569', marginTop: 2 }}>
                      📱 {m.mobile} · 🪪 {m.pan} · 🏢 {m.branchName}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#0F766E', fontWeight: 700, marginTop: 1 }}>
                      With: {m.activeDesk?.officer_name || 'Unassigned'} ({m.activeDesk?.department_label || m.currentStage})
                    </div>
                  </div>
                  <ArrowRight size={14} color="#0D9488" style={{ flexShrink: 0 }} />
                </button>
              ))
            )}

            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setDropdownOpen(false);
                navigate(`/lead-search?q=${encodeURIComponent(searchTerm.trim())}`);
              }}
              style={{
                width: '100%',
                marginTop: 6,
                padding: '7px 10px',
                borderRadius: 8,
                border: 'none',
                background: '#F0FDFA',
                color: '#0F766E',
                fontWeight: 800,
                fontSize: '0.75rem',
                cursor: 'pointer',
              }}
            >
              Open Full 360° Search Page for "{searchTerm.trim()}" →
            </button>
          </div>
        )}
      </div>

      {/* Right: Actions, Backend Health & User Profile */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        {/* Backend Node Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 9px',
            borderRadius: 8,
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            fontSize: '0.71875rem',
            color: '#475569',
            fontWeight: 600,
          }}
          title="Direct Institutional API Connection (Port 5000)"
        >
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10B981' }} />
          <span>API 5000</span>
        </div>

        {/* Refresh Action */}
        {onRefresh && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onRefresh}
            disabled={refreshing}
            style={{ fontSize: '0.75rem', padding: '7px 12px' }}
            title="Reload latest live metrics"
          >
            <RefreshCw
              size={14}
              className={refreshing ? 'animate-spin' : ''}
              color={refreshing ? '#0D9488' : '#475569'}
            />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        )}

        {/* Quick Export Action */}
        {onExportClick && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={onExportClick}
            style={{ fontSize: '0.75rem', padding: '7px 14px' }}
            title="Download active report dataset"
          >
            <Download size={14} />
            <span>Quick Export</span>
          </button>
        )}

        {/* User Profile Pill & Menu */}
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              padding: '4px 10px 4px 6px',
              borderRadius: '9999px',
              border: '1px solid #E2E8F0',
              background: '#FFFFFF',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#CBD5E1')}
            onMouseLeave={(e) => (e.currentTarget.style.borderColor = '#E2E8F0')}
          >
            {/* User Avatar Circle */}
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #0D9488 0%, #042F2E 100%)',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '0.71875rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                letterSpacing: '-0.02em',
                boxShadow: '0 1px 3px rgba(13, 148, 136, 0.3)',
              }}
            >
              {getInitials(user?.name)}
            </div>

            <div style={{ textAlign: 'left', lineHeight: 1.2 }}>
              <div style={{ fontSize: '0.78125rem', fontWeight: 700, color: '#0F172A' }}>
                {user?.name || 'MIS Executive'}
              </div>
              <div style={{ fontSize: '0.65625rem', color: '#64748B', fontWeight: 600 }}>
                {user?.role || 'Admin'} · {user?.branch || 'HQ Central'}
              </div>
            </div>

            <ChevronDown size={14} color="#94A3B8" />
          </button>

          {/* User Dropdown Popover */}
          {userMenuOpen && (
            <>
              <div
                style={{ position: 'fixed', inset: 0, zIndex: 60 }}
                onClick={() => setUserMenuOpen(false)}
              />
              <div
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 'calc(100% + 8px)',
                  width: 240,
                  background: '#FFFFFF',
                  borderRadius: 12,
                  boxShadow: '0 12px 28px -4px rgba(15, 23, 42, 0.15), 0 4px 8px -2px rgba(15, 23, 42, 0.05)',
                  border: '1px solid #E2E8F0',
                  padding: 8,
                  zIndex: 70,
                }}
              >
                <div style={{ padding: '8px 10px', borderBottom: '1px solid #F1F5F9' }}>
                  <div style={{ fontSize: '0.8125rem', fontWeight: 800, color: '#0F172A' }}>
                    {user?.name || 'MIS Executive'}
                  </div>
                  <div style={{ fontSize: '0.71875rem', color: '#64748B', marginTop: 1 }}>
                    {user?.email || 'mis@friendlysalary.com'}
                  </div>
                  <div style={{ marginTop: 6, display: 'flex', gap: 6 }}>
                    <span className="badge badge-teal" style={{ fontSize: '0.625rem' }}>
                      <ShieldCheck size={10} /> {user?.role || 'Executive Admin'}
                    </span>
                    <span className="badge badge-slate" style={{ fontSize: '0.625rem' }}>
                      <Building size={10} /> {user?.branch || 'HQ Central'}
                    </span>
                  </div>
                </div>

                <div style={{ padding: '4px 0' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/catalog');
                    }}
                    className="btn btn-ghost"
                    style={{
                      width: '100%',
                      justifyContent: 'flex-start',
                      fontSize: '0.75rem',
                      padding: '7px 10px',
                      color: '#334155',
                    }}
                  >
                    <SlidersHorizontal size={14} color="#0D9488" />
                    <span>105 Report Repositories</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                    className="btn btn-ghost"
                    style={{
                      width: '100%',
                      justifyContent: 'flex-start',
                      fontSize: '0.75rem',
                      padding: '7px 10px',
                      color: '#DC2626',
                    }}
                  >
                    <LogOut size={14} color="#DC2626" />
                    <span>Sign Out MIS Session</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

export default MisNavbar;
