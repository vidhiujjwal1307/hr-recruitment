import React, { useState } from 'react';
import Navbar from './components/Navbar';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import UploadResumePage from './pages/UploadResumePage';
import JobPostingPage from './pages/JobPostingPage';
import CandidatesPage from './pages/CandidatesPage';
import SchedulePage from './pages/SchedulePage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import PublicJobsPage from './pages/PublicJobsPage';
import PublicApplyPage from './pages/PublicApplyPage';

function RecruiterApp() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(localStorage.getItem('authToken')));
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } });

  const handleLogin = (loggedInUser) => { setUser(loggedInUser); setIsAuthenticated(true); setActiveTab('dashboard'); };
  const handleLogout = () => { localStorage.removeItem('authToken'); localStorage.removeItem('user'); setUser(null); setIsAuthenticated(false); };

  if (!isAuthenticated) return <LoginPage onLogin={handleLogin} />;

  const pages = {
    dashboard: <DashboardPage setActiveTab={setActiveTab} user={user} />,
    upload: <UploadResumePage />,
    jobs: <JobPostingPage />,
    schedule: <SchedulePage />,
    candidates: <CandidatesPage />,
    profile: <ProfilePage user={user} onLogout={handleLogout} />,
    settings: <SettingsPage onLogout={handleLogout} />,
  };

  return <div className="app-shell"><Navbar activeTab={activeTab} setActiveTab={setActiveTab} user={user} onLogout={handleLogout}>{pages[activeTab] || pages.dashboard}</Navbar></div>;
}

export default function App() {
  const pathname = window.location.pathname;
  if (pathname === '/jobs') return <PublicJobsPage />;
  if (pathname.startsWith('/apply/')) return <PublicApplyPage jobId={pathname.split('/')[2]} />;
  return <RecruiterApp />;
}
