import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarClock,
  FileSpreadsheet,
  FileSearch,
  DownloadCloud,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Server,
  Search,
} from 'lucide-react';
import { DEFAULT_REPORT_CATALOG } from '../../data/reportCatalog';

interface MisSidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

export const MisSidebar: React.FC<MisSidebarProps> = ({ collapsed, onToggle }) => {
  return (
    <aside className={`mis-sidebar${collapsed ? ' collapsed' : ''}`}>
      {/* Brand Header */}
      <div className="mis-sidebar-header">
        {!collapsed ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: 'linear-gradient(135deg, #FFFFFF 0%, #F0FDFA 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 5,
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                flexShrink: 0,
              }}
            >
              <img src="./favicon.png" alt="FS" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            </div>
            <div style={{ overflow: 'hidden' }}>
              <div
                style={{
                  fontSize: '0.9375rem',
                  fontWeight: 800,
                  color: '#FFFFFF',
                  letterSpacing: '-0.02em',
                  whiteSpace: 'nowrap',
                }}
              >
                Friendly Salary
              </div>
              <div
                style={{
                  fontSize: '0.65625rem',
                  color: '#5EEAD4',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  whiteSpace: 'nowrap',
                }}
              >
                Enterprise MIS Portal
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{ margin: '0 auto', cursor: 'pointer' }}
            onClick={onToggle}
            title="Expand Sidebar"
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 9,
                background: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 4,
              }}
            >
              <img src="./favicon.png" alt="FS" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onToggle}
          style={{
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            color: '#A7F3D0',
            borderRadius: 8,
            width: 28,
            height: 28,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.15s ease',
            flexShrink: 0,
          }}
          title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.18)';
            e.currentTarget.style.color = '#FFFFFF';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
            e.currentTarget.style.color = '#A7F3D0';
          }}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="mis-sidebar-nav">
        {!collapsed && <div className="mis-nav-group-title">Executive Intelligence</div>}

        <NavLink
          to="/"
          end
          className={({ isActive }) => `mis-nav-item${isActive ? ' active' : ''}`}
          title={collapsed ? 'Executive MIS Dashboard' : undefined}
        >
          <LayoutDashboard size={18} style={{ flexShrink: 0 }} />
          {!collapsed && <span>MIS Executive Dashboard</span>}
        </NavLink>

        <NavLink
          to="/daily-mis"
          className={({ isActive }) => `mis-nav-item${isActive ? ' active' : ''}`}
          title={collapsed ? 'Daily Operational MIS' : undefined}
        >
          <CalendarClock size={18} style={{ flexShrink: 0 }} />
          {!collapsed && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <span>Daily Operational MIS</span>
              <span
                style={{
                  fontSize: '0.625rem',
                  fontWeight: 800,
                  background: 'rgba(20, 184, 166, 0.25)',
                  color: '#5EEAD4',
                  padding: '1px 6px',
                  borderRadius: 4,
                  border: '1px solid rgba(94, 234, 212, 0.3)',
                }}
              >
                LIVE
              </span>
            </div>
          )}
        </NavLink>

        <NavLink
          to="/lead-search"
          className={({ isActive }) => `mis-nav-item${isActive ? ' active' : ''}`}
          title={collapsed ? 'Universal Lead 360 Search' : undefined}
        >
          <Search size={18} style={{ flexShrink: 0 }} />
          {!collapsed && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <span>Universal Lead 360°</span>
              <span
                style={{
                  fontSize: '0.625rem',
                  fontWeight: 800,
                  background: 'rgba(245, 158, 11, 0.22)',
                  color: '#FCD34D',
                  padding: '1px 6px',
                  borderRadius: 4,
                  border: '1px solid rgba(252, 211, 77, 0.35)',
                }}
              >
                A-Z
              </span>
            </div>
          )}
        </NavLink>

        {!collapsed && <div className="mis-nav-group-title">Reports &amp; Data Hub</div>}

        <NavLink
          to="/catalog"
          className={({ isActive }) => `mis-nav-item${isActive ? ' active' : ''}`}
          title={collapsed ? `${DEFAULT_REPORT_CATALOG.length}-Report Catalog` : undefined}
        >
          <FileSpreadsheet size={18} style={{ flexShrink: 0 }} />
          {!collapsed && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <span>{DEFAULT_REPORT_CATALOG.length}-Report Catalog</span>
              <span
                style={{
                  fontSize: '0.625rem',
                  fontWeight: 800,
                  background: 'rgba(255, 255, 255, 0.12)',
                  color: '#FFFFFF',
                  padding: '1px 6px',
                  borderRadius: 4,
                }}
              >
                {DEFAULT_REPORT_CATALOG.length}
              </span>
            </div>
          )}
        </NavLink>

        <NavLink
          to="/viewer"
          className={({ isActive }) => `mis-nav-item${isActive ? ' active' : ''}`}
          title={collapsed ? 'Live Report Viewer' : undefined}
        >
          <FileSearch size={18} style={{ flexShrink: 0 }} />
          {!collapsed && <span>Live Report Viewer</span>}
        </NavLink>

        <NavLink
          to="/exports"
          className={({ isActive }) => `mis-nav-item${isActive ? ' active' : ''}`}
          title={collapsed ? 'Export Center (Excel/CSV)' : undefined}
        >
          <DownloadCloud size={18} style={{ flexShrink: 0 }} />
          {!collapsed && <span>Export Center (Excel/CSV)</span>}
        </NavLink>

        {!collapsed && <div className="mis-nav-group-title">Institutional Systems</div>}

        <a
          href={(import.meta as any).env?.VITE_ADMIN_PANEL_URL || (typeof window !== 'undefined' ? window.location.origin : '/')}
          target="_blank"
          rel="noreferrer"
          className="mis-nav-item"
          style={{ color: '#5EEAD4' }}
          title={collapsed ? 'Master Admin Panel ↗' : 'Open Instant Mudra Master Admin in new tab'}
        >
          <ExternalLink size={18} style={{ flexShrink: 0 }} />
          {!collapsed && <span>Back to Master Admin ↗</span>}
        </a>
      </nav>

      {/* Footer Info */}
      <div className="mis-sidebar-footer">
        {!collapsed ? (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10B981', boxShadow: '0 0 6px #10B981' }} />
              <span style={{ color: '#E2E8F0', fontWeight: 700, fontSize: '0.6875rem' }}>
                Port 5000 Online
              </span>
            </div>
            <div style={{ fontSize: '0.625rem', color: '#64748B', marginTop: 2 }}>
              MIS Core v2.4 Enterprise
            </div>
          </div>
        ) : (
          <div
            style={{ margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            title="Backend Port 5000 Online"
          >
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981', boxShadow: '0 0 6px #10B981' }} />
          </div>
        )}
      </div>
    </aside>
  );
};

export default MisSidebar;
