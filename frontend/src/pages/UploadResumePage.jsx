import React, { useEffect, useState } from 'react';
import { FileText, Sparkles, UploadCloud } from 'lucide-react';
import { askCandidateQA, getCandidates, getJobs, uploadResume } from '../api/client';

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function renderParsedItems(items, kind) {
  if (!Array.isArray(items) || !items.length) return <p style={{ color: 'var(--text-muted)', fontSize: '13.5px' }}>None detected.</p>;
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

export default function UploadResumePage() {
  const [jobs, setJobs] = useState([]);
  const [jobId, setJobId] = useState('');
  const [file, setFile] = useState(null);
  const [details, setDetails] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);

  const [candidates, setCandidates] = useState([]);
  const [assistantCandidate, setAssistantCandidate] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantError, setAssistantError] = useState('');

  const loadOptions = async () => {
    try {
      const [jobRes, candRes] = await Promise.all([getJobs(), getCandidates()]);
      setJobs(jobRes.data || []);
      setCandidates(candRes.data || []);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to load resume assistant options.');
    }
  };

  useEffect(() => { loadOptions(); }, []);

  const selectFile = (selected) => {
    setStatus('');
    setError('');
    if (!selected) return;
    if (!/\.(pdf|docx)$/i.test(selected.name)) return setError('Choose a PDF or DOCX resume.');
    if (selected.size > MAX_FILE_SIZE) return setError('Resume exceeds the 10 MB size limit.');
    setFile(selected);
  };

  const onDrop = (event) => {
    event.preventDefault();
    selectFile(event.dataTransfer.files?.[0] || null);
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setStatus('');
    if (!file) return setError('Choose a PDF or DOCX resume.');
    if (!jobId) return setError('Select a job posting.');
    setStatus('Uploading and parsing resume…');
    setProgress(35);
    const formData = new FormData();
    formData.append('resume', file);
    formData.append('jobId', jobId);
    try {
      setProgress(70);
      const response = await uploadResume(formData);
      setProgress(100);
      setStatus(response.message || 'Resume parsed and candidate saved.');
      setDetails(response.data);
      const candRes = await getCandidates();
      setCandidates(candRes.data || []);
      setAssistantCandidate(response.data?._id || '');
    } catch (reqErr) {
      setProgress(0);
      setStatus('');
      setError(reqErr.response?.data?.message || 'Resume upload failed.');
    }
  };

  const ask = async (event) => {
    event.preventDefault();
    if (!assistantCandidate || !question.trim()) return setAssistantError('Select a candidate and enter a question.');
    setAssistantLoading(true);
    setAssistantError('');
    setAnswer('');
    try {
      const response = await askCandidateQA(assistantCandidate, question.trim());
      setAnswer(response.data?.answer || 'No answer was returned.');
    } catch (reqErr) {
      setAssistantError(reqErr.response?.data?.message || 'Unable to answer this question.');
    } finally {
      setAssistantLoading(false);
    }
  };

  return (
    <main className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">AI Tools <span /> Resume Parsing</div>
          <h1 className="page-title">Resume Assistant</h1>
          <p className="page-subtitle">Import PDF or DOCX resumes, extract candidate profiles, and ask AI questions.</p>
        </div>
      </header>

      <section className="resume-assistant-layout">
        <div className="resume-column">
          <form className="panel resume-form" onSubmit={submit}>
            <h2>Import Resume</h2>
            <p className="section-desc">Associate the resume with an open role to automatically score the match.</p>

            <label>
              Target Job Posting
              <select required value={jobId} onChange={(e) => setJobId(e.target.value)}>
                <option value="">Select a job</option>
                {jobs.map((job) => <option key={job._id} value={job._id}>{job.title}</option>)}
              </select>
            </label>

            <div className={`dropzone${file ? ' has-file' : ''}`} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
              {file ? <FileText size={32} /> : <UploadCloud size={34} />}
              <strong>{file ? file.name : 'Drop resume here or browse'}</strong>
              <span>PDF or DOCX · Max 10 MB</span>
              <label className="file-picker">
                Choose File
                <input type="file" accept=".pdf,.docx" onChange={(e) => selectFile(e.target.files?.[0] || null)} />
              </label>
            </div>

            {progress > 0 && <div className="progress"><span style={{ width: `${progress}%` }} /></div>}
            {status && <div className="state success" style={{ marginBottom: 0 }}>{status}</div>}
            {error && <div className="state error" style={{ marginBottom: 0 }}>{error}</div>}

            <button className="primary" type="submit">Upload &amp; Evaluate</button>
          </form>

          {details && (
            <article className="panel review-panel">
              <h2>Extracted Profile</h2>
              <div className="detail-grid">
                <div><strong>Name</strong><span>{details.name}</span></div>
                <div><strong>Email</strong><span>{details.email}</span></div>
                <div><strong>Phone</strong><span>{details.phone || '—'}</span></div>
                <div><strong>Match Score</strong><span>{details.match?.score != null ? `${details.match.score}%` : '—'}</span></div>
              </div>
              <h3>Skills</h3>
              {(details.skills || []).length ? (
                <div className="chips">{details.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>
              ) : <p style={{ color: 'var(--text-muted)', fontSize: '13.5px' }}>None detected.</p>}
              <h3>Experience</h3>
              {renderParsedItems(details.experience, 'experience')}
              <h3>Education</h3>
              {renderParsedItems(details.education, 'education')}
            </article>
          )}
        </div>

        <form className="panel assistant-panel" onSubmit={ask}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
            <Sparkles size={18} color="var(--accent)" />
            <h2>Resume AI Assistant</h2>
          </div>
          <p className="section-desc">Ask targeted questions grounded strictly in a candidate&apos;s uploaded resume.</p>

          <label>
            Candidate
            <select value={assistantCandidate} onChange={(e) => setAssistantCandidate(e.target.value)}>
              <option value="">Select candidate</option>
              {candidates.map((c) => <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>)}
            </select>
          </label>

          <label>
            Question
            <textarea
              rows="5"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. What backend frameworks and databases has this candidate worked with?"
            />
          </label>

          <button className="primary" type="submit" disabled={assistantLoading}>
            {assistantLoading ? 'Thinking…' : 'Ask Assistant'}
          </button>

          {assistantError && <div className="state error" style={{ marginBottom: 0 }}>{assistantError}</div>}
          {answer && (
            <div className="assistant-answer">
              <strong>Assistant Response</strong>
              <p>{answer}</p>
            </div>
          )}
        </form>
      </section>
    </main>
  );
}
