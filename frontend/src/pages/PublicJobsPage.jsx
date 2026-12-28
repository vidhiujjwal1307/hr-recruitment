import React, { useEffect, useState } from 'react';
import { getPublicJobs } from '../api/client';

export default function PublicJobsPage() {
  const [jobs,setJobs]=useState([]); const [error,setError]=useState('');
  useEffect(()=>{getPublicJobs().then(r=>setJobs(r.data||[])).catch(e=>setError(e.response?.data?.message||'Unable to load jobs.'));},[]);
  return <main className="public-page"><header className="public-header"><strong>HireSight</strong><span>Find your next opportunity</span></header><section className="public-content"><h1>Open positions</h1><p>Explore current opportunities and submit your application.</p>{error&&<div className="state error">{error}</div>}<div className="public-job-grid">{jobs.map(job=><article className="public-job" key={job._id}><h2>{job.title}</h2><p>{job.location||'Location not specified'} · {job.employmentType||'Employment type not specified'}</p><small>{job.experienceRequired||'Experience details available in the full posting'}</small><p className="public-description">{job.description}</p><a href={`/apply/${job._id}`}>View details & apply</a></article>)}</div>{!jobs.length&&!error&&<div className="empty">No active positions at this time.</div>}</section></main>;
}
