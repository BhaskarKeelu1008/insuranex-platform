import { type FormEvent, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { Alert, Button, Card, TextInput } from '@insuranex/ui';
import { DEFAULT_THEME, themeToCssVariables } from '@insuranex/experience-engine';

import { useAuth } from '../auth/AuthContext';

/** Platform fallback branding before tenant experience loads (login is pre-auth). */
function ensureFallbackTheme(): void {
  const vars = themeToCssVariables(DEFAULT_THEME);
  const root = document.documentElement;
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

ensureFallbackTheme();

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const [tenantCode, setTenantCode] = useState('dev');
  const [email, setEmail] = useState('admin@insuranex.local');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(tenantCode, email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="inx-login">
      <div className="inx-login__bg" />
      <div className="inx-login__panel">
        <div className="inx-login__brand">
          <div className="inx-sidebar__logo-fallback" style={{ margin: '0 auto 0.75rem', width: 44, height: 44, fontSize: 14 }}>
            IN
          </div>
          <h1 className="inx-display">Welcome back</h1>
          <p className="inx-secondary" style={{ marginTop: '0.4rem' }}>
            Sign in to your tenant workspace
          </p>
        </div>

        <Card variant="elevated" className="inx-login__card">
          <form onSubmit={(e) => void onSubmit(e)} style={{ display: 'grid', gap: '0.9rem' }}>
            <TextInput
              id="tenantCode"
              label="Tenant code"
              value={tenantCode}
              onChange={(e) => setTenantCode(e.target.value)}
              autoComplete="organization"
              required
            />
            <TextInput
              id="email"
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
            />
            <div className="inx-field">
              <label className="inx-label" htmlFor="password">
                Password
              </label>
              <div className="inx-input-affix">
                <input
                  id="password"
                  className="inx-input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="inx-input-affix__action"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error ? <Alert tone="error">{error}</Alert> : null}

            <Button type="submit" block loading={submitting} size="lg">
              Sign in
            </Button>
          </form>
        </Card>

        <p className="inx-caption" style={{ textAlign: 'center', marginTop: '1rem' }}>
          Demo: <code>dev</code> / admin@insuranex.local · <code>devb</code> / admin@tenant-b.local
        </p>
        <p className="inx-caption" style={{ textAlign: 'center', marginTop: '0.35rem' }}>
          Enterprise configuration platform · v0.1
        </p>
      </div>
    </div>
  );
}
