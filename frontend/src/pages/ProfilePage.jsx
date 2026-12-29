import React, { useState } from 'react';
import { Pencil } from 'lucide-react';

export default function ProfilePage({ user, onUpdate = () => {} }) {
  const [name, setName] = useState(user?.name || '');
  const [email] = useState(user?.email || '');
  const [info, setInfo] = useState(() => localStorage.getItem('profileInfo') || '');
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState('');

  const saveProfile = (event) => {
    event.preventDefault();
    localStorage.setItem('profileInfo', info);
    onUpdate({ name: name.trim() || name });
    setEditing(false);
    setSaved('Profile updated.');
  };

  const initials = (name || email || '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <main className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Account <span /> Recruiter</div>
          <h1 className="page-title">Profile</h1>
          <p className="page-subtitle">Manage your recruiter identity and bio.</p>
        </div>
      </header>

      <section className="profile-layout">
        {saved && <div className="state success" style={{ marginBottom: 0 }}>{saved}</div>}

        <div className="panel profile-card">
          <div className="profile-hero">
            <div className="profile-avatar">{initials}</div>
            <div>
              <h2>{name || 'Recruiter'}</h2>
              <p>{email}</p>
            </div>
          </div>

          {editing ? (
            <form onSubmit={saveProfile} className="resume-form">
              <label>
                Recruiter Name
                <input required value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label>
                Email Address
                <input type="email" value={email} disabled />
              </label>
              <label>
                About / Role Notes
                <textarea rows="4" value={info} onChange={(e) => setInfo(e.target.value)} placeholder="Add a short note about the roles or teams you hire for..." />
              </label>
              <div className="actions">
                <button className="primary" type="submit">Save Profile</button>
                <button className="btn-secondary" type="button" onClick={() => setEditing(false)}>Cancel</button>
              </div>
            </form>
          ) : (
            <>
              <div className="profile-meta-block">
                <label>About / Role Notes</label>
                <p>{info || 'No profile information added yet.'}</p>
              </div>
              <div className="actions">
                <button className="btn-secondary" onClick={() => { setSaved(''); setEditing(true); }}>
                  <Pencil size={14} /> Edit Profile
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
