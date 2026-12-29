import React, { useEffect, useState } from 'react';
import { BriefcaseBusiness, Copy, Pencil, Trash2 } from 'lucide-react';
import { createJob, deleteJob, getJobs, updateJob, updateJobStatus } from '../api/client';

const empty = {
  title: '',
  department: '',
  description: '',
  requirements: '',
  experienceRequired: '',
  education: '',
  employmentType: '',
  location: '',
};

export default function JobPostingPage() {
  const [form, setForm] = useState(empty);
  const [jobs, setJobs] = useState([]);
  const [editing, setEditing] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setError('');
    return getJobs()
      .then((r) => setJobs(r.data || []))
      .catch((e) => setError(e.response?.data?.message || 'Unable to load jobs.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const data = {
        ...form,
        requirements: form.requirements.split(',').map((v) => v.trim()).filter(Boolean),
      };
      if (editing) {
        await updateJob(editing, data);
        setStatus('Job posting updated.');
      } else {
        await createJob(data);
        setStatus('Job posting created.');
      }
      setForm(empty);
      setEditing(null);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save job.');
    }
  };

  const edit = (j) => {
    setEditing(j._id);
    setForm({
      title: j.title || '',
      department: j.department || '',
      description: j.description || '',
      requirements: (j.requirements || []).join(', '),
      experienceRequired: j.experienceRequired || '',
      education: j.education || '',
      employmentType: j.employmentType || '',
      location: j.location || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleStatus = async (j) => {
    try {
      await updateJobStatus(j._id, j.status === 'closed' ? 'open' : 'closed');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update job status.');
    }
  };

  const remove = async (j) => {
    if (!window.confirm(`Delete "${j.title}"? This cannot be undone.`)) return;
    try {
      await deleteJob(j._id);
      setStatus('Job posting deleted.');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to delete job.');
    }
  };

  const copyLink = async (j) => {
    const url = `${window.location.origin}/apply/${j._id}`;
    try {
      await navigator.clipboard.writeText(url);
      setStatus('Public application link copied to clipboard.');
    } catch {
      window.prompt('Copy application link:', url);
    }
  };

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <main className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Hiring Pipeline <span /> Open Roles</div>
          <h1 className="page-title">Job Postings</h1>
          <p className="page-subtitle">Create roles, manage requirements, and share public application links.</p>
        </div>
        <span className="count-pill">{jobs.length} {jobs.length === 1 ? 'role' : 'roles'}</span>
      </header>

      {status && <div className="state success">{status}</div>}
      {error && <div className="state error">{error}</div>}

      <section className="job-layout">
        <form className="panel job-form" onSubmit={submit}>
          <div className="form-section-title">
            <h2>{editing ? 'Edit Job Posting' : 'Create New Job Posting'}</h2>
            <p>Fill out the role details candidates and AI matching will use.</p>
          </div>

          <label>
            Job Title
            <input required value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Senior Backend Engineer" />
          </label>
          <label>
            Department
            <input value={form.department} onChange={(e) => set('department', e.target.value)} placeholder="e.g. Engineering" />
          </label>
          <label className="wide">
            Job Description
            <textarea required rows="5" value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Describe responsibilities, team context, and impact..." />
          </label>
          <label className="wide">
            Required Skills
            <input value={form.requirements} onChange={(e) => set('requirements', e.target.value)} placeholder="Python, FastAPI, MongoDB, React (comma separated)" />
          </label>
          <label>
            Experience Required
            <input value={form.experienceRequired} onChange={(e) => set('experienceRequired', e.target.value)} placeholder="e.g. 3+ years" />
          </label>
          <label>
            Education
            <input value={form.education} onChange={(e) => set('education', e.target.value)} placeholder="e.g. B.S. in CS" />
          </label>
          <label>
            Employment Type
            <select value={form.employmentType} onChange={(e) => set('employmentType', e.target.value)}>
              <option value="">Select type</option>
              <option>Full-time</option>
              <option>Part-time</option>
              <option>Contract</option>
              <option>Internship</option>
            </select>
          </label>
          <label>
            Location
            <input value={form.location} onChange={(e) => set('location', e.target.value)} placeholder="Remote, Hybrid, or City" />
          </label>

          <div className="wide actions">
            <button className="primary" type="submit">{editing ? 'Save Changes' : 'Create Job'}</button>
            {editing && <button className="btn-secondary" type="button" onClick={() => { setEditing(null); setForm(empty); }}>Cancel</button>}
          </div>
        </form>

        <section className="panel">
          <div className="panel-heading" style={{ marginBottom: '8px' }}>
            <div>
              <h2>Published Postings</h2>
              <p>Active and closed positions in your workspace.</p>
            </div>
          </div>

          {loading ? (
            <div className="panel-loading">Loading postings…</div>
          ) : !jobs.length ? (
            <div className="empty-panel compact">
              <span className="empty-icon"><BriefcaseBusiness size={20} /></span>
              <strong>No job postings yet</strong>
              <p>Create your first role using the form on the left.</p>
            </div>
          ) : (
            <div className="postings-list">
              {jobs.map((j) => {
                const isOpen = (j.status || 'open') === 'open';
                return (
                  <article className="posting-card" key={j._id}>
                    <div className="posting-card-top">
                      <div>
                        <strong>{j.title}</strong>
                        <small>{[j.department, j.location || 'Remote', j.employmentType].filter(Boolean).join(' · ')}</small>
                      </div>
                      <span className={`job-status-pill ${isOpen ? 'open' : 'closed'}`}>
                        {isOpen ? 'Active' : 'Closed'}
                      </span>
                    </div>
                    <div className="posting-actions">
                      {isOpen && (
                        <button onClick={() => copyLink(j)}><Copy size={13} /> Copy Link</button>
                      )}
                      <button onClick={() => edit(j)}><Pencil size={13} /> Edit</button>
                      <button onClick={() => toggleStatus(j)}>{isOpen ? 'Close' : 'Reopen'}</button>
                      <button className="danger-outline" onClick={() => remove(j)}><Trash2 size={13} /> Delete</button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
