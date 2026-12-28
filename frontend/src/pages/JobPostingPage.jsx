import React, { useEffect, useState } from 'react';
import { createJob, getJobs, updateJob, updateJobStatus, deleteJob } from '../api/client';

const empty={title:'',department:'',description:'',requirements:'',experienceRequired:'',education:'',employmentType:'',location:''};
export default function JobPostingPage(){
 const [form,setForm]=useState(empty); const [jobs,setJobs]=useState([]); const [editing,setEditing]=useState(null); const [status,setStatus]=useState(''); const [error,setError]=useState('');
 const load=()=>getJobs().then(r=>setJobs(r.data||[])).catch(e=>setError(e.response?.data?.message||'Unable to load jobs.'));
 useEffect(()=>load(),[]);
 const submit=async(e)=>{e.preventDefault();setError('');try{const data={...form,requirements:form.requirements.split(',').map(v=>v.trim()).filter(Boolean)};if(editing){await updateJob(editing,data);setStatus('Job updated.')}else{await createJob(data);setStatus('Job posting created.')}setForm(empty);setEditing(null);load();}catch(e){setError(e.response?.data?.message||'Unable to save job.')}};
 const edit=(j)=>{setEditing(j._id);setForm({title:j.title||'',department:j.department||'',description:j.description||'',requirements:(j.requirements||[]).join(', '),experienceRequired:j.experienceRequired||'',education:j.education||'',employmentType:j.employmentType||'',location:j.location||''});window.scrollTo({top:0,behavior:'smooth'})};
 const close=async(j)=>{await updateJobStatus(j._id,j.status==='closed'?'open':'closed');load()};
 const remove=async(j)=>{if(!window.confirm(`Delete "${j.title}"? This cannot be undone.`))return;try{await deleteJob(j._id);setStatus('Job posting deleted.');load()}catch(e){setError(e.response?.data?.message||'Unable to delete job.')}};
 const copyLink=async(j)=>{const url=`${window.location.origin}/apply/${j._id}`;try{await navigator.clipboard.writeText(url);setStatus('Application link copied.')}catch{window.prompt('Copy application link:',url)}};
 const set=(k,v)=>setForm(f=>({...f,[k]:v}));
 return <main className="page"><header className="page-heading"><div><h1>Job Postings</h1><p>Create and manage roles and public applications.</p></div></header>
 {status&&<div className="state success">{status}</div>} {error&&<div className="state error">{error}</div>}
 <section className="job-layout"><form className="panel job-form" onSubmit={submit}>
  <label>Job Title<input required value={form.title} onChange={e=>set('title',e.target.value)}/></label><label>Department<input value={form.department} onChange={e=>set('department',e.target.value)}/></label>
  <label className="wide">Job Description<textarea required rows="6" value={form.description} onChange={e=>set('description',e.target.value)}/></label><label className="wide">Required Skills<input value={form.requirements} onChange={e=>set('requirements',e.target.value)} placeholder="Comma separated"/></label>
  <label>Experience Required<input value={form.experienceRequired} onChange={e=>set('experienceRequired',e.target.value)}/></label><label>Education<input value={form.education} onChange={e=>set('education',e.target.value)}/></label>
  <label>Employment Type<select value={form.employmentType} onChange={e=>set('employmentType',e.target.value)}><option value="">Select</option><option>Full-time</option><option>Part-time</option><option>Contract</option><option>Internship</option></select></label><label>Location<input value={form.location} onChange={e=>set('location',e.target.value)}/></label>
  <div className="wide actions"><button className="primary" type="submit">{editing?'Save Changes':'Create Job'}</button>{editing&&<button type="button" onClick={()=>{setEditing(null);setForm(empty)}}>Cancel</button>}</div>
 </form><section className="panel postings"><h2>Job postings</h2>{jobs.map(j=><div className="posting" key={j._id}><div><strong>{j.title}</strong><small>{j.location||'—'} · {(j.status||'open')==='open'?'Active':'Closed'}</small></div><div>{j.status==='open'&&<button onClick={()=>copyLink(j)}>Copy link</button>}<button onClick={()=>edit(j)}>Edit</button><button onClick={()=>close(j)}>{j.status==='closed'?'Reopen':'Close'}</button><button onClick={()=>remove(j)}>Delete</button></div></div>)}{!jobs.length&&<div className="empty">No job postings yet</div>}</section></section>
 </main>;
}
