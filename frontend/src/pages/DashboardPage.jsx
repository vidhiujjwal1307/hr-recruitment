import React, { useEffect, useState } from 'react';
import { getAnalyticsData, getJobs } from '../api/client';
import { Users, BriefcaseBusiness, UserCheck, CalendarDays, ArrowUpRight } from 'lucide-react';

export default function DashboardPage({ setActiveTab, user }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { getAnalyticsData().then((r) => setData(r.data)).catch((e) => setError(e.response?.data?.message || 'Unable to load dashboard.')); }, []);
  if (error) return <main className="page"><div className="state error">{error}</div></main>;
  if (!data) return <main className="page"><div className="state">Loading dashboard…</div></main>;
  const stats = [
    { label: 'Total Candidates', value: data.totalCandidates, icon: Users },
    { label: 'Active Job Postings', value: data.activeJobs, icon: BriefcaseBusiness },
    { label: 'Shortlisted Candidates', value: data.shortlistedCandidates, icon: UserCheck },
    { label: 'Upcoming Interviews', value: data.upcomingInterviews, icon: CalendarDays },
  ];
  const pipeline = data.pipelineBreakdown || {};
  return <main className="page">
    <header className="page-heading"><div><h1>Welcome back, {user?.name || user?.email?.split('@')[0] || 'Recruiter'}</h1><p>Here's an overview of your recruitment activity.</p></div></header>
    <section className="stat-grid">{stats.map(({ label, value, icon: Icon }) => <article className="stat-card" key={label}><div><span>{label}</span><strong>{value ?? 0}</strong></div><Icon /></article>)}</section>
    <section className="dashboard-grid">
      <article className="panel"><div className="panel-heading"><h2>Recent Candidates</h2><button onClick={() => setActiveTab('candidates')}>View all <ArrowUpRight size={15} /></button></div>
        <div className="table-wrap"><table><thead><tr><th>Candidate</th><th>Applied job</th><th>AI match</th><th>Status</th><th>Date added</th></tr></thead><tbody>
          {data.recentCandidates?.length ? data.recentCandidates.map((c) => <tr key={c.id}><td><strong>{c.name}</strong><small>{c.email}</small></td><td>{c.appliedJob || '—'}</td><td>{c.matchScore ?? '—'}{c.matchScore != null ? '%' : ''}</td><td><span className="status">{c.status}</span></td><td>{c.createdAt ? new Date(c.createdAt).toLocaleDateString() : '—'}</td></tr>) : <tr><td colSpan="5" className="empty">No candidates yet</td></tr>}
        </tbody></table></div>
      </article>
      <article className="panel"><div className="panel-heading"><h2>Active Job Postings</h2></div>
        <div className="job-list">{data.activeJobPostings?.length ? data.activeJobPostings.map((j) => <div className="job-row" key={j.id}><div><strong>{j.title}</strong><small>{j.applicants} applicants · {j.shortlisted} shortlisted</small></div><button onClick={() => setActiveTab('candidates')}>View Applicants</button></div>) : <div className="empty">No active job postings</div>}</div>
      </article>
    </section>
  </main>;
}
