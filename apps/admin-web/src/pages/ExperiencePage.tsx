import { useEffect, useMemo, useState } from 'react';
import { CURRENCY_PRESETS, resolveCurrencyPreset } from '@insuranex/experience-engine';
import {
  Alert,
  BrandLogo,
  Button,
  Card,
  TextInput,
  TextSelect,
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
  translations?: Record<string, Record<string, string>>;
};

type TabId =
  | 'branding'
  | 'theme'
  | 'languages'
  | 'localization'
  | 'currency'
  | 'datetime'
  | 'timezone'
  | 'translations';

const PREVIEW_KEYS = [
  'field.example.customer.name.label',
  'field.example.sumAssured.label',
  'field.example.premium.label',
  'field.example.policyTerm.label',
  'field.example.effectiveDate.label',
  'field.example.status.label',
  'nav.dashboard',
  'users.title',
  'common.save',
];

export function ExperiencePage() {
  const { t, refresh, formatCurrencyValue, formatDateValue, formatNumberValue, context, applyTheme, catalog } =
    useExperience();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>('branding');
  const [data, setData] = useState<ExperiencePayload | null>(null);
  const [logoUrl, setLogoUrl] = useState('');
  const [faviconUrl, setFaviconUrl] = useState('');
  const [loginBackgroundUrl, setLoginBackgroundUrl] = useState('');
  const [primary, setPrimary] = useState('#0f172a');
  const [secondary, setSecondary] = useState('#334155');
  const [accent, setAccent] = useState('#0369a1');
  const [background, setBackground] = useState('#f8fafc');
  const [text, setText] = useState('#0f172a');
  const [radius, setRadius] = useState(8);
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void apiFetch<ExperiencePayload>('/experience').then((res) => {
      setData(res);
      setLogoUrl(res.context.theme.branding.logoUrl ?? '');
      setFaviconUrl(res.context.theme.branding.faviconUrl ?? '');
      setLoginBackgroundUrl(res.context.theme.branding.loginBackgroundUrl ?? '');
      setPrimary(res.context.theme.colors.primary ?? '#0f172a');
      setSecondary(res.context.theme.colors.secondary ?? '#334155');
      setAccent(res.context.theme.colors.accent ?? '#0369a1');
      setBackground(res.context.theme.colors.background ?? '#f8fafc');
      setText(res.context.theme.colors.text ?? '#0f172a');
      setRadius(res.context.theme.shape.borderRadius ?? 8);
      setCurrencyCode(res.context.currency.currencyCode ?? 'USD');
    });
  }, []);

  async function saveExperience(extra: Record<string, unknown> = {}) {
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
        typography: data?.context.theme.typography ?? {
          fontFamily: 'Segoe UI, system-ui, sans-serif',
          baseFontSize: 14,
        },
        shape: { borderRadius: radius },
        styles: data?.context.theme.styles ?? {
          buttonStyle: 'solid',
          headerStyle: 'solid',
          sidebarStyle: 'solid',
        },
        branding: {
          logoUrl: logoUrl || null,
          faviconUrl: faviconUrl || null,
          loginBackgroundUrl: loginBackgroundUrl || null,
        },
      };
      const currency = resolveCurrencyPreset(currencyCode);
      const result = await apiFetch<{ success: boolean; message: string; data: ExperiencePayload }>(
        '/experience',
        {
          method: 'PATCH',
          body: JSON.stringify({ theme, currency, ...extra }),
        },
      );
      setData(result.data);
      applyTheme(result.data.context.theme as never);
      setCurrencyCode(result.data.context.currency.currencyCode);
      toast.push(result.message || t('experience.updated'), 'success');
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  const ctx = data?.context ?? context;
  const translationMatrix = useMemo(() => {
    const locales = ctx?.supportedLocales?.length
      ? ctx.supportedLocales
      : Object.keys(catalog);
    const source = catalog;
    return PREVIEW_KEYS.map((key) => ({
      key,
      values: Object.fromEntries(locales.map((locale) => [locale, source[locale]?.[key] ?? '—'])),
    }));
  }, [catalog, ctx?.supportedLocales]);

  if (!ctx) {
    return <div className="inx-secondary">{t('experience.loading')}</div>;
  }

  const tabs: Array<{ id: TabId; labelKey: string }> = [
    { id: 'branding', labelKey: 'experience.branding' },
    { id: 'theme', labelKey: 'experience.theme' },
    { id: 'languages', labelKey: 'experience.languages' },
    { id: 'localization', labelKey: 'experience.localization' },
    { id: 'currency', labelKey: 'experience.currency' },
    { id: 'datetime', labelKey: 'experience.datetime' },
    { id: 'timezone', labelKey: 'experience.timezone' },
    { id: 'translations', labelKey: 'experience.translations' },
  ];

  return (
    <div>
      <StudioPageHeader
        title={t('experience.title')}
        description={t('experience.description')}
        breadcrumbs={[{ label: t('experience.title') }, { label: t('experience.settings') }]}
        actions={
          <Button loading={saving} onClick={() => void saveExperience()}>
            {t('common.save')}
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
            {t(item.labelKey)}
          </button>
        ))}
      </div>

      <div
        style={{
          display: 'grid',
          gap: '1rem',
          gridTemplateColumns: 'minmax(0, 1.2fr) minmax(260px, 0.8fr)',
        }}
      >
        <div>
          {tab === 'branding' ? (
            <Card header={<h2 className="inx-card-title">{t('experience.brandingAssets')}</h2>}>
              <div style={{ display: 'grid', gap: '0.85rem' }}>
                <TextInput
                  label={t('experience.logoUrl')}
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="/branding/…"
                />
                <TextInput
                  label="Favicon URL"
                  value={faviconUrl}
                  onChange={(e) => setFaviconUrl(e.target.value)}
                  placeholder="/branding/platform/favicon.svg"
                />
                <TextInput
                  label={t('experience.loginBackgroundUrl')}
                  value={loginBackgroundUrl}
                  onChange={(e) => setLoginBackgroundUrl(e.target.value)}
                  placeholder="https://… (optional)"
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <BrandLogo logoUrl={logoUrl || ctx.theme.branding.logoUrl} height={36} alt="" />
                  <span className="inx-caption">Logo preview (tenant → platform fallback)</span>
                </div>
                <Alert tone="info">{t('experience.assetsHint')}</Alert>
              </div>
            </Card>
          ) : null}

          {tab === 'theme' ? (
            <Card header={<h2 className="inx-card-title">{t('experience.themeTokens')}</h2>}>
              <div
                style={{
                  display: 'grid',
                  gap: '0.85rem',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                }}
              >
                <TextInput label={t('experience.primary')} value={primary} onChange={(e) => setPrimary(e.target.value)} />
                <TextInput
                  label={t('experience.secondary')}
                  value={secondary}
                  onChange={(e) => setSecondary(e.target.value)}
                />
                <TextInput label={t('experience.accent')} value={accent} onChange={(e) => setAccent(e.target.value)} />
                <TextInput
                  label={t('experience.background')}
                  value={background}
                  onChange={(e) => setBackground(e.target.value)}
                />
                <TextInput label={t('experience.text')} value={text} onChange={(e) => setText(e.target.value)} />
                <TextInput
                  label={t('experience.borderRadius')}
                  type="number"
                  value={String(radius)}
                  onChange={(e) => setRadius(Number(e.target.value))}
                />
              </div>
            </Card>
          ) : null}

          {tab === 'languages' ? (
            <Card header={<h2 className="inx-card-title">{t('experience.languages')}</h2>}>
              <p className="inx-secondary">
                {t('experience.defaultLocale')}: <code>{ctx.defaultLocale}</code>
              </p>
              <p className="inx-secondary" style={{ marginTop: '0.5rem' }}>
                {t('experience.supported')}: {ctx.supportedLocales.join(', ')}
              </p>
              <p className="inx-secondary" style={{ marginTop: '0.5rem' }}>
                {t('experience.active')}: <code>{ctx.locale}</code> ({t('experience.useHeaderSwitcher')})
              </p>
            </Card>
          ) : null}

          {tab === 'localization' ? (
            <Card header={<h2 className="inx-card-title">{t('experience.localization')}</h2>}>
              <p className="inx-secondary">{t('experience.localizationBody')}</p>
            </Card>
          ) : null}

          {tab === 'currency' ? (
            <Card header={<h2 className="inx-card-title">{t('experience.currencyPresentation')}</h2>}>
              <div style={{ display: 'grid', gap: '0.85rem' }}>
                <TextSelect
                  label={t('experience.currencyCode')}
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                >
                  {Object.keys(CURRENCY_PRESETS).map((code) => (
                    <option key={code} value={code}>
                      {code} ({CURRENCY_PRESETS[code]?.symbol})
                    </option>
                  ))}
                </TextSelect>
                <p className="inx-secondary">
                  {currencyCode} · {t('experience.sample')} {formatCurrencyValue(1_000_000.5)}
                </p>
                <p className="inx-caption">{t('experience.presentationOnly')}</p>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={saving}
                  onClick={() => void saveExperience({ currency: resolveCurrencyPreset(currencyCode) })}
                >
                  {t('common.save')}
                </Button>
              </div>
            </Card>
          ) : null}

          {tab === 'datetime' ? (
            <Card header={<h2 className="inx-card-title">{t('experience.datetime')}</h2>}>
              <p className="inx-secondary">{t('experience.dateNumberBody')}</p>
              <p className="inx-secondary" style={{ marginTop: '0.65rem' }}>
                {formatDateValue(new Date('2026-08-08T12:00:00.000Z'))} · {formatNumberValue(1234567.89)}
              </p>
            </Card>
          ) : null}

          {tab === 'timezone' ? (
            <Card header={<h2 className="inx-card-title">{t('experience.timezone')}</h2>}>
              <p className="inx-secondary">{ctx.timezone}</p>
              <p className="inx-caption" style={{ marginTop: '0.5rem' }}>
                {t('experience.timezoneBody')}
              </p>
            </Card>
          ) : null}

          {tab === 'translations' ? (
            <Card header={<h2 className="inx-card-title">{t('experience.translations')}</h2>}>
              <div style={{ overflowX: 'auto' }}>
                <table className="inx-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left', padding: '0.45rem' }}>{t('experience.translationKey')}</th>
                      {ctx.supportedLocales.map((locale) => (
                        <th key={locale} style={{ textAlign: 'left', padding: '0.45rem' }}>
                          {locale}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {translationMatrix.map((row) => (
                      <tr key={row.key}>
                        <td style={{ padding: '0.45rem' }}>
                          <code>{row.key}</code>
                        </td>
                        {ctx.supportedLocales.map((locale) => (
                          <td key={locale} style={{ padding: '0.45rem' }}>
                            {row.values[locale]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}
        </div>

        <Card header={<h2 className="inx-card-title">{t('experience.livePreview')}</h2>}>
          <ThemePreview logoUrl={logoUrl || ctx.theme.branding.logoUrl} productName="Studio" />
          <div style={{ marginTop: '0.85rem', display: 'flex', gap: '0.5rem' }}>
            <div style={{ width: 28, height: 28, borderRadius: 6, background: primary }} title="Primary" />
            <div style={{ width: 28, height: 28, borderRadius: 6, background: accent }} title="Accent" />
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 6,
                background,
                border: '1px solid var(--inx-color-border)',
              }}
              title="Background"
            />
          </div>
          <p className="inx-caption" style={{ marginTop: '0.75rem' }}>
            {formatCurrencyValue(100000)} · {formatDateValue(new Date())}
          </p>
        </Card>
      </div>
    </div>
  );
}
