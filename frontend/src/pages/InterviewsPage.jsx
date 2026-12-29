import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronDown, ChevronUp, RefreshCw, Search, Sparkles } from 'lucide-react';
import { generateQuestions, getCandidates, getInterviews, getJobs, rescheduleInterview, scheduleInterview, updateInterviewStatus } from '../api/client';

const tabs = [
  { id: 'toSchedule', label: 'To Schedule' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Completed' },
];

const candidateFor = (item) => (typeof item.candidateId === 'object' ? item.candidateId : item.candidate || {});
const jobFor = (item) => (typeof item.jobId === 'object' ? item.jobId : item.job || {});
const localDateValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const localTimeValue = (date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
const recordId = (item) => String(item?._id || item?.id || '');
const getError = (err) => err?.response?.data?.message || err?.message || 'Please try again.';

export default function InterviewsPage({ onSessionExpired }) {
  const [interviews, setInterviews] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [activeTab, setActiveTab] = useState('toSchedule');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [expandedId, setExpandedId] = useState('');

  const [setupCandidate, setSetupCandidate] = useState(null);
  const [form, setForm] = useState({ type: 'Technical Interview', date: '', time: '', duration: '30', interviewerEmail: '', questions: '' });
  const [generating, setGenerating] = useState(false);

  const [rescheduleItem, setRescheduleItem] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleEmail, setRescheduleEmail] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [intRes, candRes, jobRes] = await Promise.all([getInterviews(), getCandidates(), getJobs()]);
      setInterviews(Array.isArray(intRes?.data) ? intRes.data : []);
      setCandidates(Array.isArray(candRes?.data) ? candRes.data : []);
      const nextJobs = Array.isArray(jobRes?.data) ? jobRes.data : [];
      setJobs(nextJobs);
      setSelectedJobId((curr) => (nextJobs.some((j) => recordId(j) === curr) ? curr : recordId(nextJobs[0])));
    } catch (err) {
      if ([401, 403].includes(err.response?.status)) setError('Your session has expired. Please sign in again.');
      else setError(`Unable to load interviews. ${getError(err)}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, []);

  const scheduledCandidateIds = useMemo(
    () => new Set(interviews.filter((i) => i.status !== 'cancelled').map((i) => recordId(candidateFor(i)))),
    [interviews]
  );

  const toScheduleCandidates = useMemo(
    () => candidates.filter((c) => c.status === 'Interview' && !scheduledCandidateIds.has(recordId(c)))
      .filter((c) => `${c.name || ''} ${c.email || ''}`.toLowerCase().includes(query.toLowerCase())),
    [candidates, scheduledCandidateIds, query]
  );

  const visibleInterviews = useMemo(
    () => interviews.filter((i) => (activeTab === 'upcoming' ? ['scheduled', 'in_progress'].includes(i.status) : i.status === 'completed'))
      .filter((i) => {
        const c = candidateFor(i);
        const j = jobFor(i);
        return `${c.name || ''} ${c.email || ''} ${j.title || ''}`.toLowerCase().includes(query.toLowerCase());
      })
      .sort((a, b) => new Date(a.scheduledDate || 0) - new Date(b.scheduledDate || 0)),
    [interviews, activeTab, query]
  );

  const tabCounts = useMemo(() => ({
    toSchedule: candidates.filter((c) => c.status === 'Interview' && !scheduledCandidateIds.has(recordId(c))).length,
    upcoming: interviews.filter((i) => ['scheduled', 'in_progress'].includes(i.status)).length,
    completed: interviews.filter((i) => i.status === 'completed').length,
  }), [candidates, interviews, scheduledCandidateIds]);

  const handleGenerateQuestions = async () => {
    if (!setupCandidate || !selectedJobId) return;
    setGenerating(true);
    setError('');
    try {
      const res = await generateQuestions(recordId(setupCandidate), selectedJobId);
      const raw = res.data?.questions;
      const list = Array.isArray(raw) ? raw : String(raw || '').split('\n').map((s) => s.trim()).filter(Boolean);
      setForm((curr) => ({ ...curr, questions: list.join('\n') }));
    } catch (err) {
      setError(`Could not generate questions. ${getError(err)}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateInterview = async (event) => {
    event.preventDefault();
    if (!setupCandidate || !selectedJobId) return;
    const parsedDate = new Date(`${form.date}T${form.time}`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate <= new Date()) {
      setError('Choose a valid interview date and time in the future.');
      return;
    }
    setUpdatingId('new');
    setError('');
    setSuccessMessage('');
    try {
      const questions = form.questions.split('\n').map((q) => q.trim()).filter(Boolean);
      const res = await scheduleInterview({
        candidateId: recordId(setupCandidate),
        jobId: selectedJobId,
        scheduledDate: parsedDate.toISOString(),
        interviewerEmail: form.interviewerEmail.trim(),
        interviewType: form.type,
        durationMinutes: Number(form.duration),
        questions,
      });
      setInterviews((curr) => [res.data, ...curr]);
      setSetupCandidate(null);
      setForm({ type: 'Technical Interview', date: '', time: '', duration: '30', interviewerEmail: '', questions: '' });
      setSuccessMessage('Interview scheduled successfully.');
      setActiveTab('upcoming');
    } catch (err) {
      setError(`Could not schedule interview. ${getError(err)}`);
    } finally {
      setUpdatingId('');
    }
  };

  const changeStatus = async (interview, status) => {
    const id = recordId(interview);
    setUpdatingId(id);
    setError('');
    try {
      const res = await updateInterviewStatus(id, status);
      setInterviews((curr) => curr.map((item) => (recordId(item) === id ? res.data : item)));
    } catch (err) {
      setError(`Unable to update interview status. ${getError(err)}`);
    } finally {
      setUpdatingId('');
    }
  };

  const beginReschedule = (interview) => {
    const when = new Date(interview.scheduledDate);
    setRescheduleItem(interview);
    setRescheduleDate(localDateValue(when));
    setRescheduleTime(localTimeValue(when));
    setRescheduleEmail(interview.interviewerEmail || '');
  };

  const saveReschedule = async (event) => {
    event.preventDefault();
    if (!rescheduleItem) return;
    const id = recordId(rescheduleItem);
    setUpdatingId(id);
    setError('');
    try {
      const res = await rescheduleInterview(id, {
        scheduledDate: new Date(`${rescheduleDate}T${rescheduleTime}`).toISOString(),
        interviewerEmail: rescheduleEmail,
      });
      setInterviews((curr) => curr.map((item) => (recordId(item) === id ? res.data : item)));
      setRescheduleItem(null);
    } catch (err) {
      setError(`Unable to reschedule interview. ${getError(err)}`);
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <div className="interviews-page">
      <header className="page-header">
        <div>
          <div className="eyebrow">TALENT OPERATIONS <span /> INTERVIEW PIPELINE</div>
          <h1 className="page-title">Interviews</h1>
          <p className="page-subtitle">Schedule candidates and manage every interview in one place.</p>
        </div>
        <button className="refresh-button" onClick={loadAll} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'spin-icon' : ''} /> Refresh
        </button>
      </header>

      {successMessage && <div className="notice-banner success"><Check size={16} />{successMessage}</div>}
      {error && (
        <div className="dashboard-error" role="alert">
          <span>{error}</span>
          {error.startsWith('Your session has expired') ? (
            <button onClick={() => onSessionExpired?.()}>Sign in again</button>
          ) : (
            <button onClick={loadAll} disabled={loading}>Retry</button>
          )}
        </div>
      )}

      <nav className="interview-pipeline-tabs" aria-label="Interview workflow stages">
        {tabs.map((tab) => (
          <button key={tab.id} className={activeTab === tab.id ? 'active' : ''} onClick={() => setActiveTab(tab.id)}>
            {tab.label}<span>{tabCounts[tab.id]}</span>
          </button>
        ))}
      </nav>

      <div className="interview-table-toolbar">
        <div>
          <h2>{activeTab === 'toSchedule' ? 'Candidates ready to schedule' : activeTab === 'upcoming' ? 'Upcoming interviews' : 'Completed interviews'}</h2>
        </div>
        <label className="candidate-list-search">
          <Search size={15} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search candidates or roles..." />
        </label>
      </div>

      <section className="dashboard-panel interview-table-panel">
        {loading ? (
          <div className="panel-loading"><RefreshCw size={18} className="spin-icon" /></div>
        ) : activeTab === 'toSchedule' ? (
          toScheduleCandidates.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon"><CalendarDays size={22} /></span>
              <strong>No candidates waiting to be scheduled</strong>
              <p>Select a candidate&apos;s status as Interview Scheduled on the Candidates page to schedule them here.</p>
            </div>
          ) : (
            <div className="eligible-candidate-list">
              {toScheduleCandidates.map((cand) => (
                <article className="eligible-candidate-row" key={recordId(cand)}>
                  <span className="candidate-avatar">{cand.name?.slice(0, 1)?.toUpperCase() || '?'}</span>
                  <div className="eligible-candidate-name">
                    <strong>{cand.name || 'Unnamed candidate'}</strong>
                    <span>{cand.email || 'No email'}</span>
                  </div>
                  <span className="status-badge status-interview">Interview</span>
                  <button
                    className="candidate-interview-action"
                    disabled={!jobs.length}
                    onClick={() => { setError(''); setSuccessMessage(''); setSetupCandidate(cand); }}
                  >
                    Schedule Interview
                  </button>
                </article>
              ))}
            </div>
          )
        ) : visibleInterviews.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon"><CalendarDays size={22} /></span>
            <strong>{activeTab === 'upcoming' ? 'No upcoming interviews' : 'No completed interviews yet'}</strong>
            <p>{activeTab === 'upcoming' ? 'Scheduled interviews will appear here once booked.' : 'Mark upcoming interviews as complete to track them here.'}</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="interview-table">
              <thead>
                <tr><th>Candidate</th><th>Position</th><th>Date &amp; time</th><th>Type</th><th>Interviewer</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {visibleInterviews.map((interview) => {
                  const cand = candidateFor(interview);
                  const job = jobFor(interview);
                  const id = recordId(interview);
                  const when = interview.scheduledDate ? new Date(interview.scheduledDate) : null;
                  const expanded = expandedId === id;
                  return (
                    <React.Fragment key={id}>
                      <tr>
                        <td><div className="candidate-cell"><span className="candidate-avatar">{cand.name?.slice(0, 1)?.toUpperCase() || '?'}</span><span><strong>{cand.name || 'Candidate'}</strong><small>{cand.email || ''}</small></span></div></td>
                        <td>{job.title || 'Position'}</td>
                        <td><strong>{when?.toLocaleDateString() || '—'}</strong><small className="interview-date-time">{when?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) || ''} {interview.durationMinutes ? `· ${interview.durationMinutes} min` : ''}</small></td>
                        <td>{interview.interviewType || 'Interview'}</td>
                        <td>{interview.interviewerEmail || '—'}</td>
                        <td><span className={`status-badge interview-status-${interview.status}`}>{interview.status?.replace('_', ' ')}</span></td>
                        <td>
                          <div className="interview-row-actions">
                            {activeTab === 'upcoming' && (
                              <>
                                <button disabled={updatingId === id} onClick={() => beginReschedule(interview)}>Reschedule</button>
                                <button disabled={updatingId === id} onClick={() => changeStatus(interview, 'completed')} title="Mark completed"><Check size={14} /></button>
                              </>
                            )}
                            <button onClick={() => setExpandedId(expanded ? '' : id)} aria-expanded={expanded}>
                              {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />} Questions
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="interview-detail-row">
                          <td colSpan="7">
                            <strong>Interview questions</strong>
                            {Array.isArray(interview.questions) && interview.questions.length ? (
                              <ol>{interview.questions.map((q, idx) => <li key={`${id}-q-${idx}`}>{q}</li>)}</ol>
                            ) : <p>No questions are attached to this interview.</p>}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {setupCandidate && (
        <div className="detail-overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setSetupCandidate(null); }}>
          <section className="detail-modal interview-setup-modal" role="dialog" aria-modal="true">
            <header className="detail-modal-header">
              <div><span className="eyebrow">INTERVIEW WORKFLOW</span><h2>Schedule interview</h2><p>{setupCandidate.name} · {setupCandidate.email}</p></div>
            </header>
            <form className="interview-setup-form" onSubmit={handleCreateInterview}>
              <div className="setup-fields-grid">
                <label>Job position<select required value={selectedJobId} onChange={(e) => setSelectedJobId(e.target.value)}>{jobs.map((j) => <option key={recordId(j)} value={recordId(j)}>{j.title}</option>)}</select></label>
                <label>Interview type<select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{['Technical Interview', 'HR Interview', 'Live Interview'].map((t) => <option key={t}>{t}</option>)}</select></label>
                <label>Date<input required type="date" min={localDateValue(new Date())} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
                <label>Time<input required type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></label>
                <label>Duration<select value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })}>{['15', '30', '45', '60'].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
                <label>Interviewer email <span className="optional-field-label">Optional</span><input type="email" value={form.interviewerEmail} onChange={(e) => setForm({ ...form, interviewerEmail: e.target.value })} placeholder="interviewer@company.com" /></label>
              </div>
              <div className="interview-questions-field">
                <div className="interview-questions-heading">
                  <div><h3>Interview questions</h3><p>Optional questions to prepare for this interview.</p></div>
                  <button type="button" className="btn-secondary" onClick={handleGenerateQuestions} disabled={generating} style={{ minHeight: '34px', fontSize: '13px' }}><Sparkles size={14} />{generating ? 'Generating…' : 'Generate with AI'}</button>
                </div>
                <textarea rows={3} value={form.questions} onChange={(e) => setForm({ ...form, questions: e.target.value })} placeholder="Add one question per line…" />
              </div>
              <footer className="interview-setup-actions">
                <button type="button" className="btn-secondary" onClick={() => setSetupCandidate(null)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={updatingId === 'new'}>{updatingId === 'new' ? 'Scheduling…' : 'Schedule interview'}</button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {rescheduleItem && (
        <div className="detail-overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setRescheduleItem(null); }}>
          <section className="detail-modal reschedule-modal" role="dialog" aria-modal="true">
            <header className="detail-modal-header"><div><span className="eyebrow">INTERVIEW PIPELINE</span><h2>Reschedule interview</h2><p>{candidateFor(rescheduleItem).name} · {jobFor(rescheduleItem).title}</p></div></header>
            <form className="interview-setup-form" onSubmit={saveReschedule}>
              <div className="setup-fields-grid">
                <label>New date<input required type="date" value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)} /></label>
                <label>New time<input required type="time" value={rescheduleTime} onChange={(e) => setRescheduleTime(e.target.value)} /></label>
                <label className="reschedule-email">Interviewer email<input type="email" value={rescheduleEmail} onChange={(e) => setRescheduleEmail(e.target.value)} /></label>
              </div>
              <footer className="interview-setup-actions">
                <button type="button" className="btn-secondary" onClick={() => setRescheduleItem(null)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={Boolean(updatingId)}>Save new time</button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
