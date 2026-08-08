import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  TextInput,
  ThemePreview,
  useToast,
} from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { StudioPageHeader } from '../components/StudioPageHeader';
import { useExperience } from '../experience/ExperienceContext';

type ExperiencePayload = {
  context: {
    locale: string;
    defaultLocale: string;
    supportedLocales: string[];
    timezone: string;
    currency: {
      currencyCode: string;
      symbol: string;
      decimalPlaces: number;
      decimalSeparator: string;
      thousandSeparator: string;
      position: 'before' | 'after';
      roundingMode: string;
    };
    theme: {
      colors: Record<string, string>;
      typography: { fontFamily: string; baseFontSize: number };
      shape: { borderRadius: number };
      styles?: Record<string, string>;
      branding: {
        logoUrl: string | null;
        faviconUrl?: string | null;
        loginBackgroundUrl?: string | null;
      };
    };
  };
};

type TabId = 'branding' | 'theme' | 'languages' | 'localization' | 'currency' | 'datetime' | 'timezone';

export function ExperiencePage() {
  const { t, refresh, formatCurrencyValue, context, applyTheme } = useExperience();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>('branding');
  const [data, setData] = useState<ExperiencePayload | null>(null);
  const [logoUrl, setLogoUrl] = useState('');
  const [loginBackgroundUrl, setLoginBackgroundUrl] = useState('');
  const [primary, setPrimary] = useState('#0f172a');
  const [secondary, setSecondary] = useState('#334155');
  const [accent, setAccent] = useState('#0369a1');
  const [background, setBackground] = useState('#f8fafc');
  const [text, setText] = useState('#0f172a');
  const [radius, setRadius] = useState(8);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void apiFetch<ExperiencePayload>('/experience').then((res) => {
      setData(res);
      setLogoUrl(res.context.theme.branding.logoUrl ?? '');
      setLoginBackgroundUrl(res.context.theme.branding.loginBackgroundUrl ?? '');
      setPrimary(res.context.theme.colors.primary ?? '#0f172a');
      setSecondary(res.context.theme.colors.secondary ?? '#334155');
      setAccent(res.context.theme.colors.accent ?? '#0369a1');
      setBackground(res.context.theme.colors.background ?? '#f8fafc');
      setText(res.context.theme.colors.text ?? '#0f172a');
      setRadius(res.context.theme.shape.borderRadius ?? 8);
    });
  }, []);

  async function saveTheme() {
    setSaving(true);
    try {
      const theme = {
        colors: {
          primary,
          secondary,
          accent,
          background,
          text,
        },
        typography: data?.context.theme.typography ?? { fontFamily: 'Segoe UI, system-ui, sans-serif', baseFontSize: 14 },
        shape: { borderRadius: radius },
        styles: data?.context.theme.styles ?? {
          buttonStyle: 'solid',
          headerStyle: 'solid',
          sidebarStyle: 'solid',
        },
        branding: {
          logoUrl: logoUrl || null,
          faviconUrl: data?.context.theme.branding.faviconUrl ?? null,
          loginBackgroundUrl: loginBackgroundUrl || null,
        },
      };
      const result = await apiFetch<{ success: boolean; message: string; data: ExperiencePayload }>(
        '/experience',
        { method: 'PATCH', body: JSON.stringify({ theme }) },
      );
      setData(result.data);
      applyTheme(result.data.context.theme as never);
      toast.push(result.message || 'Experience updated.', 'success');
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  const ctx = data?.context ?? context;
  if (!ctx) {
    return <div className="inx-secondary">Loading experience…</div>;
  }

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: 'branding', label: 'Branding' },
    { id: 'theme', label: 'Theme' },
    { id: 'languages', label: 'Languages' },
    { id: 'localization', label: 'Localization' },
    { id: 'currency', label: 'Currency' },
    { id: 'datetime', label: 'Date & Number' },
    { id: 'timezone', label: 'Timezone' },
  ];

  return (
    <div>
      <StudioPageHeader
        title={t('nav.experience') === 'nav.experience' ? 'Experience' : t('nav.experience')}
        description="White-label branding, localization, and regional presentation"
        breadcrumbs={[{ label: 'Experience' }, { label: 'Settings' }]}
        actions={
          <Button loading={saving} onClick={() => void saveTheme()}>
            {t('common.save') === 'common.save' ? 'Save' : t('common.save')}
          </Button>
        }
      />

      <div className="inx-tabs" role="tablist">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`inx-tab${tab === item.id ? ' inx-tab--active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(260px, 0.8fr)' }}>
        <div>
          {tab === 'branding' ? (
            <Card header={<h2 className="inx-card-title">Branding assets</h2>}>
              <div style={{ display: 'grid', gap: '0.85rem' }}>
                <TextInput label="Logo URL" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://…" />
                <TextInput
                  label="Login background URL"
                  value={loginBackgroundUrl}
                  onChange={(e) => setLoginBackgroundUrl(e.target.value)}
                  placeholder="https://… (optional)"
                />
                <Alert tone="info">Asset URLs only — binaries are not stored in PostgreSQL.</Alert>
              </div>
            </Card>
          ) : null}

          {tab === 'theme' ? (
            <Card header={<h2 className="inx-card-title">Theme tokens</h2>}>
              <div style={{ display: 'grid', gap: '0.85rem', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
                <TextInput label="Primary" value={primary} onChange={(e) => setPrimary(e.target.value)} />
                <TextInput label="Secondary" value={secondary} onChange={(e) => setSecondary(e.target.value)} />
                <TextInput label="Accent" value={accent} onChange={(e) => setAccent(e.target.value)} />
                <TextInput label="Background" value={background} onChange={(e) => setBackground(e.target.value)} />
                <TextInput label="Text" value={text} onChange={(e) => setText(e.target.value)} />
                <TextInput
                  label="Border radius"
                  type="number"
                  value={String(radius)}
                  onChange={(e) => setRadius(Number(e.target.value))}
                />
              </div>
            </Card>
          ) : null}

          {tab === 'languages' ? (
            <Card header={<h2 className="inx-card-title">Languages</h2>}>
              <p className="inx-secondary">Default: <code>{ctx.defaultLocale}</code></p>
              <p className="inx-secondary" style={{ marginTop: '0.5rem' }}>
                Supported: {ctx.supportedLocales.join(', ')}
              </p>
              <p className="inx-secondary" style={{ marginTop: '0.5rem' }}>
                Active: <code>{ctx.locale}</code> (use header locale switcher)
              </p>
            </Card>
          ) : null}

          {tab === 'localization' ? (
            <Card header={<h2 className="inx-card-title">Localization</h2>}>
              <p className="inx-secondary">
                Navigation, validation, and form labels resolve through the Experience translation catalog.
                Field codes remain canonical across locales.
              </p>
            </Card>
          ) : null}

          {tab === 'currency' ? (
            <Card header={<h2 className="inx-card-title">Currency presentation</h2>}>
              <p className="inx-secondary">
                {ctx.currency.currencyCode} · sample {formatCurrencyValue(1_000_000.5)}
              </p>
              <p className="inx-caption" style={{ marginTop: '0.5rem' }}>
                Presentation only — underlying numeric values stay canonical.
              </p>
            </Card>
          ) : null}

          {tab === 'datetime' ? (
            <Card header={<h2 className="inx-card-title">Date & number format</h2>}>
              <p className="inx-secondary">Driven by locale {ctx.locale} and tenant format configuration.</p>
            </Card>
          ) : null}

          {tab === 'timezone' ? (
            <Card header={<h2 className="inx-card-title">Timezone</h2>}>
              <p className="inx-secondary">{ctx.timezone}</p>
              <p className="inx-caption" style={{ marginTop: '0.5rem' }}>
                Timestamps persist in UTC and render in this timezone.
              </p>
            </Card>
          ) : null}
        </div>

        <Card header={<h2 className="inx-card-title">Live preview</h2>}>
          <ThemePreview logoUrl={logoUrl || ctx.theme.branding.logoUrl} productName="Studio" />
          <div style={{ marginTop: '0.85rem', display: 'flex', gap: '0.5rem' }}>
            <div style={{ width: 28, height: 28, borderRadius: 6, background: primary }} title="Primary" />
            <div style={{ width: 28, height: 28, borderRadius: 6, background: accent }} title="Accent" />
            <div style={{ width: 28, height: 28, borderRadius: 6, background: background, border: '1px solid var(--inx-color-border)' }} title="Background" />
          </div>
        </Card>
      </div>
    </div>
  );
}
