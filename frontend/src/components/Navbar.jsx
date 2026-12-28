import React, { useState } from 'react';
import { Activity, CalendarDays, LayoutDashboard, LogOut, Menu, Settings, Upload, UserRound, Users, BriefcaseBusiness, X } from 'lucide-react';

const mainItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'candidates', label: 'Candidates', icon: Users },
  { id: 'upload', label: 'Import Resume', icon: Upload },
  { id: 'jobs', label: 'Job Postings', icon: BriefcaseBusiness },
  { id: 'schedule', label: 'Interviews', icon: CalendarDays },
];

export default function Navbar({ activeTab, setActiveTab, user, onLogout, children }) {
  const [open, setOpen] = useState(false);
  const navigate = (id) => { setActiveTab(id); setOpen(false); };
  const displayName = user?.name || user?.email?.split('@')[0] || 'Recruiter';
  const initials = displayName.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <>
      <aside className={`app-sidebar${open ? ' app-sidebar-open' : ''}`}>
        <button className="brand-lockup" onClick={() => navigate('dashboard')}><span className="brand-mark"><Activity size={18} /></span><strong>HireSight</strong></button>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {mainItems.map(({ id, label, icon: Icon }) => <button key={id} className={`sidebar-link${activeTab === id ? ' active' : ''}`} onClick={() => navigate(id)}><Icon size={18} /><span>{label}</span></button>)}
        </nav>
        <div className="sidebar-spacer" />
        <nav className="sidebar-nav sidebar-footer" aria-label="Footer navigation">
          <button className={`sidebar-link${activeTab === 'settings' ? ' active' : ''}`} onClick={() => navigate('settings')}><Settings size={18} /><span>Settings</span></button>
          <button className={`sidebar-link${activeTab === 'profile' ? ' active' : ''}`} onClick={() => navigate('profile')}><UserRound size={18} /><span>Profile</span></button>
        </nav>
        <div className="sidebar-user"><span className="avatar avatar-initials">{initials}</span><span><strong>{displayName}</strong><small>Recruiter</small></span><button className="icon-button" onClick={onLogout} title="Log out"><LogOut size={16} /></button></div>
      </aside>
      {open && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />}
      <div className="app-main-column">
        <header className="app-mobilebar"><button className="icon-button" onClick={() => setOpen(!open)} aria-label="Toggle navigation">{open ? <X /> : <Menu />}</button><strong>HireSight</strong></header>
        {children}
      </div>
    </>
  );
}
