import React, { useState } from 'react';

export default function ProfilePage({ user, onLogout }) {
 const [name,setName]=useState(user?.name||'');const [email,setEmail]=useState(user?.email||'');const [info,setInfo]=useState('');const [editing,setEditing]=useState(false);
 return <main className="page"><header className="page-heading"><div><h1>Profile</h1><p>Your recruiter profile.</p></div></header><section className="panel profile-panel">{editing?<form onSubmit={e=>{e.preventDefault();setEditing(false)}}><label>Recruiter name<input value={name} onChange={e=>setName(e.target.value)}/></label><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Profile information<textarea rows="4" value={info} onChange={e=>setInfo(e.target.value)}/></label><button className="primary" type="submit">Save profile</button></form>:<><div className="profile-avatar">{(name||email||'?').charAt(0).toUpperCase()}</div><h2>{name||'Recruiter'}</h2><p>{email}</p><p>{info||'No profile information added.'}</p><button className="primary" onClick={()=>setEditing(true)}>Edit profile</button></>}</section></main>;
}
