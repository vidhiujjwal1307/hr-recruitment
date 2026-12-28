import React, { useEffect, useState } from 'react';
import { getJobs, uploadResume } from '../api/client';
import { UploadCloud } from 'lucide-react';

export default function UploadResumePage() {
  const [jobs,setJobs]=useState([]); const [jobId,setJobId]=useState(''); const [file,setFile]=useState(null);
  const [details,setDetails]=useState(null); const [status,setStatus]=useState(''); const [error,setError]=useState(''); const [progress,setProgress]=useState(0);
  useEffect(()=>{getJobs().then(r=>setJobs(r.data||[])).catch(()=>setError('Unable to load jobs.'));},[]);
  const submit=async(e)=>{e.prevent?.(e); if(!file) return setError('Choose a PDF or DOCX resume.'); if(!jobId) return setError('Select a job posting.'); setError('');setStatus('Uploading and evaluating…');setProgress(35);const fd=new FormData();fd.append('resume',file);fd.append('jobId',jobId);try{const r=await uploadResume(fd);setProgress(100);setStatus(r.message||'Resume saved successfully.');setDetails(r.data);}catch(e){setProgress(0);setStatus('');setError(e.response?.data?.message||'Upload failed.');}};
  const onDrop=(e)=>{e.preventDefault();const f=e.dataTransfer.files?.[0];if(f)setFile(f)};
  return <main className="page"><header className="page-heading"><div><h1>Import Resume</h1><p>Upload a resume, review extracted details, and run AI evaluation.</p></div></header>
    <section className="form-layout"><form className="panel resume-form" onSubmit={submit}>
      <label>Associate with job posting<select required value={jobId} onChange={e=>setJobId(e.target.value)}><option value="">Select a job</option>{jobs.map(j=><option key={j._id} value={j._id}>{j.title}</option>)}</select></label>
      <div className="dropzone" onDragOver={e=>e.preventDefault()} onDrop={onDrop}><UploadCloud/><strong>{file ? file.name : 'Drop resume here'}</strong><span>PDF or DOCX · 10 MB maximum</span><input type="file" accept=".pdf,.docx" onChange={e=>setFile(e.target.files?.[0]||null)}/></div>
      {progress>0&&<div className="progress"><span style={{width:`${progress}%`}}/></div>}
      {status&&<div className="state success">{status}</div>} {error&&<div className="state error">{error}</div>}
      <button className="primary" type="submit">Upload & Evaluate</button>
    </form>
    {details&&<article className="panel review-panel"><h2>Extracted details</h2><div className="detail-grid"><div><strong>Name</strong><span>{details.name}</span></div><div><strong>Email</strong><span>{details.email}</span></div><div><strong>Phone</strong><span>{details.phone || '—'}</span></div></div><h3>Education</h3><p>{JSON.stringify(details.education||[])}</p><h3>Experience</h3><p>{JSON.stringify(details.experience||[])}</p><h3>Skills</h3><div className="chips">{(details.skills||[]).map(s=><span key={s}>{s}</span>)}</div></article>}
    </section>
  </main>;
}
