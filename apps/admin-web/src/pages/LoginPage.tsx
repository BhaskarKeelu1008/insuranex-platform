import { type FormEvent, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { Alert, BrandLogo, Button, Card, TextInput, PLATFORM_BRANDING } from '@insuranex/ui';
import {
  DEFAULT_THEME,
  themeToCssVariables,
  type TenantTheme,
} from '@insuranex/experience-engine';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';

type PublicBranding = {
  found: boolean;
  tenantCode: string;
  name: string | null;
  defaultLocale: string;
  theme: TenantTheme;
};

function applyTheme(theme: TenantTheme): void {
  if (typeof document === 'undefined') return;
  const vars = themeToCssVariables(theme);
  const root = document.documentElement;
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
  root.style.backgroundColor = theme.colors.background;
  root.style.color = theme.colors.text;
  const favicon = theme.branding.faviconUrl || PLATFORM_BRANDING.favicon;
  let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = favicon;
}

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const [tenantCode, setTenantCode] = useState('dev');
  const [email, setEmail] = useState('admin@insuranex.local');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [branding, setBranding] = useState<PublicBranding | null>(null);

  useEffect(() => {
    applyTheme(DEFAULT_THEME);
  }, []);

  useEffect(() => {
    const code = tenantCode.trim();
    if (!code) {
      applyTheme(DEFAULT_THEME);
      setBranding(null);
      return;
    }
    let cancelled = false;
    const handle = window.setTimeout(() => {
      void apiFetch<PublicBranding>(`/experience/branding/${encodeURIComponent(code)}`)
        .then((res) => {
          if (cancelled) return;
          setBranding(res);
          applyTheme(res.theme);
        })
        .catch(() => {
          if (cancelled) return;
          applyTheme(DEFAULT_THEME);
          setBranding(null);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [tenantCode]);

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

  const theme = branding?.theme ?? DEFAULT_THEME;
  const loginBg = theme.branding.loginBackgroundUrl;
  const logoUrl = theme.branding.logoUrl;

  return (
    <div className="inx-login">
      <div
        className="inx-login__bg"
        style={
          loginBg
            ? {
                backgroundImage: `linear-gradient(120deg, color-mix(in srgb, ${theme.colors.primary} 72%, transparent), color-mix(in srgb, ${theme.colors.secondary} 55%, transparent)), url(${loginBg})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : {
                background: `linear-gradient(135deg, ${theme.colors.primary} 0%, ${theme.colors.secondary} 55%, ${theme.colors.accent} 100%)`,
              }
        }
      />
      <div className="inx-login__panel">
        <div className="inx-login__brand">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.85rem' }}>
            <BrandLogo logoUrl={logoUrl} variant="full" height={40} alt={branding?.name ?? 'InsuraNex'} />
          </div>
          <h1 className="inx-display">Welcome back</h1>
          <p className="inx-secondary" style={{ marginTop: '0.4rem' }}>
            {branding?.found && branding.name
              ? `Sign in to ${branding.name}`
              : 'Sign in to your tenant workspace'}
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
