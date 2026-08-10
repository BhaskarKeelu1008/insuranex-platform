import { type FormEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { Alert, BrandLogo, Button, Card, TextInput, PLATFORM_BRANDING } from '@insuranex/ui';
import {
  DEFAULT_THEME,
  themeToCssVariables,
  type TenantTheme,
} from '@insuranex/experience-engine';

import { apiFetch } from '../api/client';

type InvitationPreview = {
  email: string;
  tenantCode: string;
  tenantName: string;
  roleCode: string;
  expiresAt: string;
};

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

export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [branding, setBranding] = useState<PublicBranding | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    applyTheme(DEFAULT_THEME);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoadError('This invitation link is missing a token.');
      setLoading(false);
      return;
    }
    let cancelled = false;
    void apiFetch<InvitationPreview>(`/invitations/${encodeURIComponent(token)}`)
      .then((res) => {
        if (cancelled) return;
        setPreview(res);
        setLoadError(null);
        return apiFetch<PublicBranding>(`/experience/branding/${encodeURIComponent(res.tenantCode)}`)
          .then((b) => {
            if (cancelled) return;
            setBranding(b);
            applyTheme(b.theme);
          })
          .catch(() => {
            if (cancelled) return;
            applyTheme(DEFAULT_THEME);
          });
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'This invitation link is invalid or has expired.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);
    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match');
      return;
    }
    if (password.length < 8) {
      setSubmitError('Password must be at least 8 characters');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/invitations/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
        body: JSON.stringify({ password, firstName, lastName }),
      });
      setAccepted(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to accept invitation');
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
                backgroundImage: `linear-gradient(120deg, color-mix(in srgb, ${theme.colors.background} 78%, transparent), color-mix(in srgb, ${theme.colors.background} 55%, transparent)), url(${loginBg})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : undefined
        }
      />
      <div className="inx-login__panel">
        <div className="inx-login__brand">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.85rem' }}>
            <BrandLogo logoUrl={logoUrl} variant="full" height={40} alt={preview?.tenantName ?? 'InsuraNex'} />
          </div>
          <h1 className="inx-display">Accept your invitation</h1>
          <p className="inx-secondary" style={{ marginTop: '0.4rem' }}>
            {preview
              ? `Join ${preview.tenantName} as ${preview.roleCode.replace(/_/g, ' ').toLowerCase()}`
              : 'Set up your account to get started'}
          </p>
        </div>

        <Card variant="elevated" className="inx-login__card">
          {loading ? (
            <p className="inx-secondary" style={{ textAlign: 'center', padding: '1rem 0' }}>
              Checking your invitation…
            </p>
          ) : loadError ? (
            <Alert tone="error">{loadError}</Alert>
          ) : accepted ? (
            <div style={{ display: 'grid', gap: '0.9rem', textAlign: 'center' }}>
              <Alert tone="success">Your account is ready. You can now sign in.</Alert>
              <Link to="/login">
                <Button block size="lg">
                  Go to sign in
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={(e) => void onSubmit(e)} style={{ display: 'grid', gap: '0.9rem' }}>
              <TextInput id="email" label="Email" value={preview?.email ?? ''} disabled readOnly />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                <TextInput
                  id="firstName"
                  label="First name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  autoComplete="given-name"
                  required
                />
                <TextInput
                  id="lastName"
                  label="Last name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  autoComplete="family-name"
                  required
                />
              </div>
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
                    autoComplete="new-password"
                    minLength={8}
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
              <TextInput
                id="confirmPassword"
                label="Confirm password"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />

              {submitError ? <Alert tone="error">{submitError}</Alert> : null}

              <Button type="submit" block loading={submitting} size="lg">
                Activate account
              </Button>
            </form>
          )}
        </Card>

        <p className="inx-caption" style={{ textAlign: 'center', marginTop: '1rem' }}>
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
