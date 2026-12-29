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
  return <main className="page">
    <header className="page-heading"><div><h1>Welcome back, {user?.name || user?.email?.split('@')[0] || 'Recruiter'}</h1><p>Here's an overview of your recruitment activity.</p></div></header>
    <section className="stat-grid">{stats.map(({ label, value, icon: Icon }) => <article className="stat-card" key={label}><div><span>{label}</span><strong>{value ?? 0}</strong></div><Icon /></article>)}</section>
    <section className="dashboard-grid">
      <article className="panel"><div className="panel-heading"><h2>Recent Candidates</h2><button onClick={() => setActiveTab('candidates')}>View all <ArrowUpRight size={15} /></button></div>
        <div className="table-wrap"><table><thead><tr><th>Candidate name</th><th>Applied job</th><th>AI match</th><th>Status</th><th>Date added</th><th></th></tr></thead><tbody>
          {data.recentCandidates?.length ? data.recentCandidates.map((c) => <tr key={c.id}><td><strong>{c.name}</strong><small>{c.email}</small></td><td>{c.appliedJob || '—'}</td><td>{c.matchScore ?? '—'}{c.matchScore != null ? '%' : ''}</td><td><span className="status">{c.status}</span></td><td>{c.createdAt ? new Date(c.createdAt).toLocaleDateString() : '—'}</td><td><button className="table-action" onClick={()=>setActiveTab('candidates')}>View profile</button></td></tr>) : <tr><td colSpan="6" className="empty">No candidates yet</td></tr>}
        </tbody></table></div>
      </article>
      <article className="panel"><div className="panel-heading"><h2>Active Job Postings</h2></div>
        <div className="table-wrap"><table><thead><tr><th>Job title</th><th>Applicants</th><th>Shortlisted</th><th>Status</th><th></th></tr></thead><tbody>{data.activeJobPostings?.length ? data.activeJobPostings.map((j)=><tr key={j.id}><td><strong>{j.title}</strong></td><td>{j.applicants}</td><td>{j.shortlisted}</td><td><span className="status">Active</span></td><td><button className="table-action" onClick={()=>setActiveTab('candidates')}>View applicants</button></td></tr>):<tr><td colSpan="5" className="empty">No active job postings</td></tr>}</tbody></table></div>
      </article>
    </section>
  </main>;
}
