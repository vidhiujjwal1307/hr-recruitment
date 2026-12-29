import React, { useEffect, useState } from 'react';
import Navbar from './components/Navbar';
import LoginPage from './pages/LoginPage';
import AnalyticsPage from './pages/AnalyticsPage';
import UploadResumePage from './pages/UploadResumePage';
import JobPostingPage from './pages/JobPostingPage';
import CandidatesPage from './pages/CandidatesPage';
import InterviewsPage from './pages/InterviewsPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import PublicJobsPage from './pages/PublicJobsPage';
import PublicApplyPage from './pages/PublicApplyPage';
import apiClient from './api/client';

function RecruiterApp() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(localStorage.getItem('authToken')));
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } });

  const handleLogin = (loggedInUser) => { setUser(loggedInUser); setIsAuthenticated(true); setActiveTab('dashboard'); };
  const handleLogout = () => { localStorage.removeItem('authToken'); localStorage.removeItem('user'); setUser(null); setIsAuthenticated(false); };
  const handleProfileUpdate = (updates) => {
    const updatedUser = { ...user, ...updates };
    setUser(updatedUser);
    localStorage.setItem('user', JSON.stringify(updatedUser));
  };

  useEffect(() => {
    const handleSessionExpired = () => {
      setUser(null);
      setIsAuthenticated(false);
    };
    window.addEventListener('hi-session-expired', handleSessionExpired);
    return () => window.removeEventListener('hi-session-expired', handleSessionExpired);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    apiClient.get('/auth/me').then((response) => {
      if (response.data?.user) handleProfileUpdate(response.data.user);
    }).catch(() => {});
  }, []);

  if (!isAuthenticated) {
    const isSignup = window.location.pathname === '/signup';
    const navigateAuth = (path) => {
      window.history.pushState({}, '', path);
      window.location.reload();
    };
    return <LoginPage onLogin={handleLogin} mode={isSignup ? 'signup' : 'login'} onNavigate={navigateAuth} />;
  }

  const pages = {
    dashboard: <AnalyticsPage onNavigate={setActiveTab} onSessionExpired={handleLogout} user={user} />,
    upload: <UploadResumePage />,
    jobs: <JobPostingPage />,
    schedule: <InterviewsPage onSessionExpired={handleLogout} />,
    interviews: <InterviewsPage onSessionExpired={handleLogout} />,
    candidates: <CandidatesPage />,
    profile: <ProfilePage user={user} onLogout={handleLogout} onUpdate={handleProfileUpdate} />,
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
