import React, { useState } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import apiClient from '../api/client';

export default function SettingsPage({ onLogout }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setStatus('');
    setError('');
    if (newPassword.length < 8) return setError('New password must be at least 8 characters.');
    if (newPassword !== confirmPassword) return setError('New passwords do not match.');
    setSaving(true);
    try {
      const response = await apiClient.put('/auth/change-password', { currentPassword, newPassword });
      setStatus(response.data?.message || 'Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to change password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="page">
      <header className="page-header">
        <div>
          <div className="eyebrow">Account <span /> Preferences</div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Manage your password and active session.</p>
        </div>
      </header>

      <section className="settings-grid">
        <div className="panel">
          <div className="settings-card-header">
            <div>
              <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={18} color="var(--accent)" /> Security
              </h2>
              <p>Update the password used to sign in to your HireSight account.</p>
            </div>
          </div>

          <form className="settings-form" onSubmit={handlePasswordChange}>
            <label>
              Current Password
              <input required type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
            </label>
            <label>
              New Password
              <input required type="password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
            </label>
            <label>
              Confirm New Password
              <input required type="password" minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" />
            </label>

            {status && <div className="state success" style={{ marginBottom: 0 }}>{status}</div>}
            {error && <div className="state error" style={{ marginBottom: 0 }}>{error}</div>}

            <div className="actions">
              <button className="primary" type="submit" disabled={saving}>
                {saving ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>

        <div className="panel">
          <div className="settings-card-header">
            <div>
              <h2>Session</h2>
              <p>Sign out of your recruiter account on this device.</p>
            </div>
          </div>
          <div style={{ marginTop: '16px' }}>
            <button className="danger" onClick={onLogout}>
              <LogOut size={16} /> Log Out
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
