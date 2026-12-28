import React from 'react';

export default function SettingsPage({ onLogout }) {
 return <main className="page"><header className="page-heading"><div><h1>Settings</h1><p>Basic account settings.</p></div></header><section className="panel settings-panel"><h2>Account</h2><p>Manage access to your HireSight account.</p><button className="danger" onClick={onLogout}>Logout</button></section></main>;
}
