import { useState } from 'react';
import { Activity } from 'lucide-react';
import apiClient from '../api/client';

export default function LoginPage({ onLogin, mode = 'login', onNavigate = () => {} }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const isSignup = mode === 'signup';

  const saveSession = ({ token, user }) => {
    const sessionUser = { ...user, authProvider: 'local' };
    localStorage.setItem('authToken', token);
    localStorage.setItem('user', JSON.stringify(sessionUser));
    onLogin(sessionUser);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (isSignup && !form.name.trim()) return setError('Please enter your name.');
    if (isSignup && form.password.length < 8) return setError('Password must be at least 8 characters.');
    if (isSignup && form.password !== form.confirmPassword) return setError('Passwords do not match.');

    setSubmitting(true);
    try {
      const payload = isSignup
        ? { name: form.name.trim(), email: form.email, password: form.password }
        : { email: form.email, password: form.password };
      const response = await apiClient.post(`/auth/${isSignup ? 'signup' : 'login'}`, payload);
      saveSession(response.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const updateField = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  return (
    <main className="login-page">
      <div className="login-glow login-glow-one"></div>
      <div className="login-glow login-glow-two"></div>

      <section className="login-container">
        <div className="login-brand">
          <div className="brand-logo" aria-hidden="true"><Activity size={22} strokeWidth={2.2} /></div>
          <div className="brand-info">
            <h1>HireSight</h1>
            <p>Smarter Hiring, Better Decisions</p>
          </div>
        </div>

        <div className="login-card">
          <div className="login-header">
            <h2>{isSignup ? 'Create Account' : 'Sign In'}</h2>
            <p>{isSignup ? 'Create your account to start hiring smarter' : 'Access your recruitment dashboard'}</p>
          </div>

          <form onSubmit={handleSubmit} className="login-form">
            {isSignup && (
              <label>
                Name
                <input
                  required
                  type="text"
                  value={form.name}
                  onChange={updateField('name')}
                  placeholder="Your name"
                  autoComplete="name"
                />
              </label>
            )}

            <label>
              Email
              <input
                required
                type="email"
                value={form.email}
                onChange={updateField('email')}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </label>

            <label>
              Password
              <input
                required
                type="password"
                value={form.password}
                onChange={updateField('password')}
                placeholder="Enter your password"
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                minLength={isSignup ? 8 : undefined}
              />
            </label>

            {isSignup && (
              <label>
                Confirm Password
                <input
                  required
                  type="password"
                  value={form.confirmPassword}
                  onChange={updateField('confirmPassword')}
                  placeholder="Confirm your password"
                  autoComplete="new-password"
                />
              </label>
            )}

            {error && <div className="login-error">⚠️ {error}</div>}

            <button className="login-submit" type="submit" disabled={submitting}>
              {submitting ? (isSignup ? 'Creating account...' : 'Signing in...') : (isSignup ? 'Create Account →' : 'Log In →')}
            </button>
          </form>

          <div className="signup-text">
            {isSignup ? 'Already have an account?' : 'New to HireSight?'}
            <button type="button" onClick={() => onNavigate(isSignup ? '/login' : '/signup')}>
              {isSignup ? 'Log In' : 'Sign Up'}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
