import { useEffect, useState } from 'react';

import { apiFetch } from '../api/client';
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
      branding: { logoUrl: string | null };
    };
  };
};

export function ExperiencePage() {
  const { t, refresh, formatCurrencyValue, context } = useExperience();
  const [data, setData] = useState<ExperiencePayload | null>(null);
  const [message, setMessage] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [primary, setPrimary] = useState('#0f172a');

  useEffect(() => {
    void apiFetch<ExperiencePayload>('/experience').then((res) => {
      setData(res);
      setLogoUrl(res.context.theme.branding.logoUrl ?? '');
      setPrimary(res.context.theme.colors.primary ?? '#0f172a');
    });
  }, []);

  async function saveTheme() {
    setMessage('');
    const theme = {
      ...data?.context.theme,
      colors: {
        ...data?.context.theme.colors,
        primary,
      },
      branding: {
        ...data?.context.theme.branding,
        logoUrl: logoUrl || null,
        faviconUrl: null,
        loginBackgroundUrl: null,
      },
    };
    const result = await apiFetch<{ success: boolean; message: string; data: ExperiencePayload }>(
      '/experience',
      {
        method: 'PATCH',
        body: JSON.stringify({ theme }),
      },
    );
    setMessage(result.message);
    setData(result.data);
    await refresh();
  }

  if (!data && !context) {
    return <div className="text-sm opacity-70">Loading experience…</div>;
  }

  const ctx = data?.context ?? context!;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">{t('nav.experience')}</h1>
        <p className="text-sm opacity-70">
          Languages, branding, theme, currency, date & number format, timezone
        </p>
      </div>

      <section className="space-y-2 rounded border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Languages</h2>
        <p className="text-sm">
          Default: <code>{ctx.defaultLocale}</code>
        </p>
        <p className="text-sm">Supported: {ctx.supportedLocales.join(', ')}</p>
        <p className="text-sm">
          Active locale: <code>{ctx.locale}</code> (use header switcher)
        </p>
      </section>

      <section className="space-y-2 rounded border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Timezone / Currency / Format demo</h2>
        <p className="text-sm">Timezone: {ctx.timezone}</p>
        <p className="text-sm">
          Currency: {ctx.currency.currencyCode} · sample {formatCurrencyValue(1_000_000.5)}
        </p>
      </section>

      <section className="space-y-3 rounded border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Branding / Theme</h2>
        <label className="block text-sm">
          Logo URL
          <input
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            placeholder="https://…"
          />
        </label>
        <label className="block text-sm">
          Primary color
          <input
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
            value={primary}
            onChange={(e) => setPrimary(e.target.value)}
          />
        </label>
        <button
          type="button"
          onClick={() => void saveTheme()}
          className="rounded px-4 py-2 text-sm text-white"
          style={{ backgroundColor: 'var(--inx-color-primary, #0f172a)' }}
        >
          {t('common.save')}
        </button>
        {message ? <p className="text-sm text-green-700">{message}</p> : null}
      </section>
    </div>
  );
}
