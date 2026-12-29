import React, { useEffect, useState } from 'react';
import { getCandidates,getJobs,scheduleInterview,getInterviews,rescheduleInterview,updateInterviewStatus } from '../api/client';

export default function SchedulePage(){
 const [candidates,setCandidates]=useState([]);const [jobs,setJobs]=useState([]);const [interviews,setInterviews]=useState([]);
 const [form,setForm]=useState({candidateId:'',jobId:'',interviewType:'Technical',date:'',time:'',notes:''});const [error,setError]=useState('');const [success,setSuccess]=useState('');
 const [loading,setLoading]=useState(true);
 const load=async()=>{
   setLoading(true);setError('');
   const results=await Promise.allSettled([getCandidates(),getJobs(),getInterviews()]);
   const [candidateResult,jobResult,interviewResult]=results;
   if(candidateResult.status==='fulfilled') setCandidates(candidateResult.value.data||[]);
   if(jobResult.status==='fulfilled') setJobs(jobResult.value.data||[]);
   if(interviewResult.status==='fulfilled') setInterviews(interviewResult.value.data||[]);
   const failed=results.find((result)=>result.status==='rejected');
   if(failed) {
     const requestError=failed.reason;
     setError(requestError?.response?.data?.message||requestError?.message||'Some interview scheduling data could not be loaded.');
   }
   setLoading(false);
 };
 useEffect(()=>load(),[]);
 const set=(k,v)=>setForm(f=>({...f,[k]:v}));
 const submit=async(e)=>{e.preventDefault();setError('');setSuccess('');try{await scheduleInterview({candidateId:form.candidateId,jobId:form.jobId,interviewType:form.interviewType==='Technical'?'Technical Interview':'HR Interview',scheduledDate:new Date(`${form.date}T${form.time}`).toISOString(),notes:form.notes});setSuccess('Interview scheduled successfully.');setForm({candidateId:'',jobId:'',interviewType:'Technical',date:'',time:'',notes:''});load()}catch(e){setError(e.response?.data?.message||'Unable to schedule interview.')}};
 const cancel=async(i)=>{try{await updateInterviewStatus(i._id,'cancelled');await load()}catch(e){setError(e.response?.data?.message||'Unable to cancel interview.')}};
 const edit=async(i)=>{const date=window.prompt('New date (YYYY-MM-DD)',new Date(i.scheduledDate).toISOString().slice(0,10));const time=window.prompt('New time (HH:MM)',new Date(i.scheduledDate).toISOString().slice(11,16));if(!date||!time)return;try{await rescheduleInterview(i._id,{scheduledDate:new Date(`${date}T${time}`).toISOString()});load()}catch(e){setError(e.response?.data?.message||'Unable to reschedule interview.')}};
 return <main className="page"><header className="page-heading"><div><h1>Schedule Interview</h1><p>Schedule upcoming candidate interviews.</p></div></header>
 {success&&<div className="state success">{success}</div>} {error&&<div className="state error">{error}</div>}
 {loading&&<div className="state">Loading interviews…</div>}
 <section className="schedule-layout"><form className="panel schedule-form" onSubmit={submit}>
  <label>Select Candidate<select required value={form.candidateId} onChange={e=>set('candidateId',e.target.value)}><option value="">Select candidate</option>{candidates.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}</select></label>
  <label>Select Job Posting<select required value={form.jobId} onChange={e=>set('jobId',e.target.value)}><option value="">Select job</option>{jobs.map(j=><option key={j._id} value={j._id}>{j.title}</option>)}</select></label>
  <label>Interview Type<select value={form.interviewType} onChange={e=>set('interviewType',e.target.value)}><option>Technical</option><option>HR</option></select></label>
  <label>Interview Date<input required type="date" value={form.date} onChange={e=>set('date',e.target.value)}/></label><label>Interview Time<input required type="time" value={form.time} onChange={e=>set('time',e.target.value)}/></label>
  <label className="wide">Interview Notes<textarea rows="4" value={form.notes} onChange={e=>set('notes',e.target.value)}/></label><button className="primary wide" type="submit">Schedule Interview</button>
 </form> <section className="panel upcoming"><h2>Upcoming interviews</h2>{interviews.filter(i=>i.status!=='cancelled').map(i=><div className="interview-row" key={i._id}><div><strong>{i.candidateId?.name||'Candidate'}</strong><small>{i.jobId?.title||'Job'} · {new Date(i.scheduledDate).toLocaleString()}</small></div><div><button onClick={()=>edit(i)}>Edit</button><button onClick={()=>cancel(i)}>Cancel</button></div></div>)}{!loading&&!interviews.filter(i=>i.status!=='cancelled').length&&<div className="empty">No upcoming interviews</div>}</section></section>
 </main>;
}
