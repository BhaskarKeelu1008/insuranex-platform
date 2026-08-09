import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  formatCurrency,
  formatDate,
  formatNumber,
  themeToCssVariables,
  translate,
  type ExperienceContext,
  type TranslationCatalog,
} from '@insuranex/experience-engine';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';

type ExperienceApi = {
  context: ExperienceContext;
  translations: TranslationCatalog;
};

type ExperienceContextValue = {
  loading: boolean;
  context: ExperienceContext | null;
  catalog: TranslationCatalog;
  t: (key: string, variables?: Record<string, string | number>) => string;
  setLocale: (locale: string) => Promise<void>;
  refresh: () => Promise<void>;
  formatCurrencyValue: (value: number) => string;
  formatNumberValue: (value: number) => string;
  formatDateValue: (value: Date | string) => string;
  applyTheme: (theme: ExperienceContext['theme']) => void;
};

const ExperienceReactContext = createContext<ExperienceContextValue | null>(null);

function applyThemeVars(theme: ExperienceContext['theme']): void {
  const vars = themeToCssVariables(theme);
  const root = document.documentElement;
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
  root.style.backgroundColor = theme.colors.background;
  root.style.color = theme.colors.text;
  root.style.fontFamily = theme.typography.fontFamily;
  if (theme.branding.faviconUrl) {
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = theme.branding.faviconUrl;
  } else {
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = '/branding/platform/favicon.svg';
  }
}

export function ExperienceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [context, setContext] = useState<ExperienceContext | null>(null);
  const [catalog, setCatalog] = useState<TranslationCatalog>({});

  const refresh = useCallback(async () => {
    if (!user) {
      setContext(null);
      setCatalog({});
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch<ExperienceApi>('/experience');
      setContext(data.context);
      setCatalog(data.translations);
      applyThemeVars(data.context.theme);
    } catch {
      setContext(null);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setLocale = useCallback(async (locale: string) => {
    localStorage.setItem('inx_locale', locale);
    const data = await apiFetch<ExperienceApi>('/experience/locale', {
      method: 'POST',
      body: JSON.stringify({ locale }),
    });
    setContext(data.context);
    setCatalog(data.translations);
  }, []);

  const t = useCallback(
    (key: string, variables?: Record<string, string | number>) => {
      if (!context) return key;
      return translate({
        key,
        locale: context.locale,
        variables,
        catalog,
        tenantDefaultLocale: context.defaultLocale,
      });
    },
    [catalog, context],
  );

  const value = useMemo<ExperienceContextValue>(
    () => ({
      loading,
      context,
      catalog,
      t,
      setLocale,
      refresh,
      applyTheme: applyThemeVars,
      formatCurrencyValue: (v) =>
        context ? formatCurrency(v, context.locale, context.currency) : String(v),
      formatNumberValue: (v) =>
        context ? formatNumber(v, context.locale, context.numberFormat) : String(v),
      formatDateValue: (v) =>
        context ? formatDate(v, context.locale, context.timezone, context.dateFormat) : String(v),
    }),
    [loading, context, catalog, t, setLocale, refresh],
  );

  return (
    <ExperienceReactContext.Provider value={value}>{children}</ExperienceReactContext.Provider>
  );
}

export function useExperience(): ExperienceContextValue {
  const ctx = useContext(ExperienceReactContext);
  if (!ctx) {
    throw new Error('useExperience must be used within ExperienceProvider');
  }
  return ctx;
}
