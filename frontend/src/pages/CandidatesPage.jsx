import React, { useEffect, useMemo, useState } from 'react';
import { Download, Search, Users, X } from 'lucide-react';
import { downloadCandidateResume, getCandidates, getJobs, matchCandidate, updateCandidateStatus } from '../api/client';

const STATUS_OPTIONS = ['Applied', 'Screened', 'Interview', 'Offered', 'Rejected'];
const STATUS_LABEL = { Screened: 'Shortlisted', Interview: 'Interview Scheduled', Offered: 'Selected' };

function badgeClass(status) {
  const s = String(status || 'Applied').toLowerCase();
  if (s === 'screened' || s === 'shortlisted') return 'status-screened';
  if (s === 'interview' || s === 'interview scheduled') return 'status-interview';
  if (s === 'offered' || s === 'selected') return 'status-offered';
  if (s === 'rejected') return 'status-rejected';
  return 'status-applied';
}

function formatItemList(items, kind) {
  if (!Array.isArray(items) || !items.length) return <p style={{ color: 'var(--text-muted)', fontSize: '13.5px' }}>Not specified in resume.</p>;
  return (
    <div className="structured-list">
      {items.map((item, idx) => {
        if (typeof item === 'string') return <div className="structured-item" key={idx}><strong>{item}</strong></div>;
        if (kind === 'education') {
          return (
            <div className="structured-item" key={idx}>
              <strong>{item.degree || 'Degree'}</strong>
              <span>{[item.institution, item.year].filter(Boolean).join(' · ') || '—'}</span>
            </div>
          );
        }
        return (
          <div className="structured-item" key={idx}>
            <strong>{item.role || item.title || 'Role'}</strong>
            <span>{[item.company, item.duration].filter(Boolean).join(' · ') || '—'}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function CandidatesPage() {
  const [candidates, setCandidates] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [search, setSearch] = useState('');
  const [jobFilter, setJobFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('name');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [c, j] = await Promise.all([getCandidates(), getJobs()]);
      setCandidates(c.data || []);
      setJobs(j.data || []);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to load candidates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => {
    const handleSearch = (event) => setSearch(String(event.detail || ''));
    window.addEventListener('hi-global-search', handleSearch);
    return () => window.removeEventListener('hi-global-search', handleSearch);
  }, []);

  const jobName = (candidate) =>
    jobs.find((j) => String(j._id) === String(candidate.appliedJob?._id || candidate.appliedJob))?.title ||
    candidate.appliedJob?.title ||
    '—';

  const filtered = useMemo(
    () =>
      candidates
        .filter(
          (c) =>
            (!search || `${c.name} ${c.email} ${(c.skills || []).join(' ')}`.toLowerCase().includes(search.toLowerCase())) &&
            (!jobFilter || String(c.appliedJob?._id || c.appliedJob) === jobFilter) &&
            (!statusFilter || c.status === statusFilter)
        )
        .sort((a, b) =>
          sort === 'score' ? (b.match?.score ?? -1) - (a.match?.score ?? -1) : String(a.name).localeCompare(b.name)
        ),
    [candidates, search, jobFilter, statusFilter, sort]
  );

  const updateStatus = async (candidate, status) => {
    try {
      await updateCandidateStatus(candidate._id, status);
      await load();
      if (selected?._id === candidate._id) setSelected({ ...candidate, status });
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to update status.');
    }
  };

  const runMatch = async (candidate) => {
    const jobId = candidate.appliedJob?._id || candidate.appliedJob || jobs[0]?._id;
    if (!jobId) return;
    try {
      await matchCandidate(candidate._id, jobId);
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to evaluate match.');
    }
  };

  return (
    <main className="page candidates-page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Talent Operations <span /> Pipeline</div>
          <h1 className="page-title">Candidates</h1>
          <p className="page-subtitle">Search, filter, evaluate, and move candidates through your hiring stages.</p>
        </div>
        <span className="count-pill">{candidates.length} {candidates.length === 1 ? 'candidate' : 'candidates'}</span>
      </header>

      {error && <div className="state error">{error}</div>}

      <section className="toolbar">
        <label className="search-field">
          <Search size={16} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, email, or skill..." />
        </label>
        <select value={jobFilter} onChange={(e) => setJobFilter(e.target.value)} aria-label="Filter by job">
          <option value="">All jobs</option>
          {jobs.map((j) => <option key={j._id} value={j._id}>{j.title}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s] || s}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort candidates">
          <option value="name">Sort: Name</option>
          <option value="score">Sort: Match score</option>
        </select>
        {(search || jobFilter || statusFilter || sort !== 'name') && (
          <button className="clear-filter" onClick={() => { setSearch(''); setJobFilter(''); setStatusFilter(''); setSort('name'); }}>
            Clear
          </button>
        )}
      </section>

      <section className="panel" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div className="panel-loading">Loading candidates…</div>
        ) : !filtered.length ? (
          <div className="empty-panel">
            <span className="empty-icon"><Users size={22} /></span>
            <strong>{candidates.length ? 'No candidates match these filters' : 'No candidates yet'}</strong>
            <p>{candidates.length ? 'Try adjusting your search or filter selections.' : 'Import resumes in Resume Assistant to build your talent pool.'}</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Applied Job</th>
                  <th>AI Match</th>
                  <th>Status</th>
                  <th>Added</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c._id} onClick={() => setSelected(c)}>
                    <td>
                      <div className="candidate-cell">
                        <span className="candidate-avatar">{(c.name || '?').slice(0, 1).toUpperCase()}</span>
                        <span>
                          <strong>{c.name}</strong>
                          <small>{c.email}</small>
                        </span>
                      </div>
                    </td>
                    <td className="table-muted">{jobName(c)}</td>
                    <td className="table-match-score">{c.match?.score != null ? `${c.match.score}%` : '—'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select
                        value={c.status || 'Applied'}
                        onChange={(e) => updateStatus(c, e.target.value)}
                        style={{ width: 'auto', minWidth: '150px', padding: '6px 10px', fontSize: '13px' }}
                      >
                        {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s] || s}</option>)}
                      </select>
                    </td>
                    <td className="table-muted">{c.createdAt ? new Date(c.createdAt).toLocaleDateString() : '—'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button className="table-action-btn" onClick={() => runMatch(c)}>Evaluate</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <div className="drawer-backdrop" onClick={() => setSelected(null)}>
          <aside className="candidate-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <div>
                <div className="eyebrow">Candidate Profile</div>
                <h2>{selected.name}</h2>
                <p>{selected.email}{selected.phone ? ` · ${selected.phone}` : ''}</p>
              </div>
              <button className="icon-button" onClick={() => setSelected(null)} aria-label="Close"><X size={20} /></button>
            </div>

            <div className="detail-grid">
              <div><strong>Applied Job</strong><span>{jobName(selected)}</span></div>
              <div><strong>AI Match</strong><span>{selected.match?.score != null ? `${selected.match.score}%` : 'Not evaluated'}</span></div>
            </div>

            <div>
              <span className={`status-badge ${badgeClass(selected.status)}`}>
                {STATUS_LABEL[selected.status] || selected.status || 'Applied'}
              </span>
            </div>

            <h3>AI Evaluation</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', lineHeight: 1.6 }}>
              {selected.match?.summary || 'Click Evaluate to generate a match report against a job posting.'}
            </p>

            <h3>Skills</h3>
            {(selected.skills || []).length ? (
              <div className="chips">{selected.skills.map((s) => <span key={s}>{s}</span>)}</div>
            ) : <p style={{ color: 'var(--text-muted)', fontSize: '13.5px' }}>No skills extracted.</p>}

            {(selected.match?.missingSkills || []).length > 0 && (
              <>
                <h3>Missing Skills</h3>
                <div className="chips">{selected.match.missingSkills.map((s) => <span className="missing" key={s}>{s}</span>)}</div>
              </>
            )}

            <h3>Experience</h3>
            {formatItemList(selected.experience, 'experience')}

            <h3>Education</h3>
            {formatItemList(selected.education, 'education')}

            {selected.resumeFileName && (
              <div style={{ marginTop: '24px' }}>
                <button className="btn-secondary" onClick={() => downloadCandidateResume(selected._id)}>
                  <Download size={15} /> Download Resume
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
