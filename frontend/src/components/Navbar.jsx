import React, { useState } from 'react';
import {
  Activity, Bell, BriefcaseBusiness, CalendarDays, LayoutDashboard,
  LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, Settings,
  Upload, UserRound, Users, X,
} from 'lucide-react';

const mainItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'candidates', label: 'Candidates', icon: Users },
  { id: 'upload', label: 'Resume Assistant', icon: Upload },
  { id: 'jobs', label: 'Job Postings', icon: BriefcaseBusiness },
  { id: 'schedule', label: 'Interviews', icon: CalendarDays },
];

export default function Navbar({ activeTab, setActiveTab, user, onLogout, children }) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState('');

  const navigate = (id) => {
    setActiveTab(id);
    setOpen(false);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    window.dispatchEvent(new CustomEvent('hi-global-search', { detail: search }));
    if (activeTab !== 'candidates') navigate('candidates');
  };

  const displayName = user?.name || user?.email?.split('@')[0] || 'Recruiter';
  const initials = displayName.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <>
      <aside className={`app-sidebar${open ? ' app-sidebar-open' : ''}${collapsed ? ' app-sidebar-collapsed' : ''}`}>
        <div className="brand-row">
          <button className="brand-lockup" onClick={() => navigate('dashboard')}>
            <span className="brand-mark"><Activity size={18} strokeWidth={2.2} /></span>
            <strong>HireSight</strong>
          </button>
          <button
            className="collapse-button"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          <span className="sidebar-label">Workspace</span>
          {mainItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`sidebar-link${activeTab === id || (id === 'schedule' && activeTab === 'interviews') ? ' active' : ''}`}
              onClick={() => navigate(id)}
              title={collapsed ? label : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-spacer" />

        <nav className="sidebar-nav sidebar-footer" aria-label="Account navigation">
          <span className="sidebar-label">Account</span>
          <button
            className={`sidebar-link${activeTab === 'settings' ? ' active' : ''}`}
            onClick={() => navigate('settings')}
            title={collapsed ? 'Settings' : undefined}
          >
            <Settings size={18} />
            <span>Settings</span>
          </button>
          <button
            className={`sidebar-link${activeTab === 'profile' ? ' active' : ''}`}
            onClick={() => navigate('profile')}
            title={collapsed ? 'Profile' : undefined}
          >
            <UserRound size={18} />
            <span>Profile</span>
          </button>
        </nav>

        <div className="sidebar-user">
          <span className="avatar avatar-initials">{initials}</span>
          <span>
            <strong>{displayName}</strong>
            <small>Recruiter</small>
          </span>
          <button className="icon-button" onClick={onLogout} title="Log out" aria-label="Log out">
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {open && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />}

      <div className="app-main-column">
        <header className="app-topbar">
          <button className="mobile-menu-button icon-button" onClick={() => setOpen(!open)} aria-label="Toggle navigation">
            {open ? <X size={19} /> : <Menu size={19} />}
          </button>
          <form className="global-search" onSubmit={submitSearch}>
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search candidates or jobs..."
              aria-label="Search candidates or jobs"
            />
          </form>
          <div className="topbar-actions">
            <button className="icon-button" onClick={() => navigate('dashboard')} aria-label="Notifications" title="Overview alerts">
              <Bell size={18} />
            </button>
            <button className="topbar-profile" onClick={() => navigate('profile')}>
              <span className="avatar avatar-initials">{initials}</span>
              <span>{displayName}</span>
            </button>
          </div>
        </header>
        {children}
      </div>
    </>
  );
}
