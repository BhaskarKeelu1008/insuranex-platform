import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Boxes,
  ClipboardList,
  Copy,
  FileText,
  FormInput,
  Globe2,
  KeyRound,
  LayoutDashboard,
  Menu,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  ShieldCheck,
  Users,
  Wallet,
  X,
  Activity,
  BookOpen,
  Calendar,
  Scale,
  BookText,
  Book,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  Network,
  Percent,
  FileSpreadsheet,
  Receipt,
  Files,
  Braces,
  Tags,
  GitBranch,
  Inbox,
  Building2,
  ListChecks,
  Workflow,
} from 'lucide-react';
import { BrandLogo, Button } from '@insuranex/ui';

import { useAuth } from '../auth/AuthContext';
import { useExperience } from '../experience/ExperienceContext';
import { NotificationBell } from '../pages/notifications/NotificationsPages';

type NavItem = {
  to: string;
  labelKey: string;
  icon: typeof LayoutDashboard;
  permission?: string;
  permissionsAny?: string[];
};

type NavGroup = {
  labelKey: string;
  items: NavItem[];
};

const NAV: NavGroup[] = [
  {
    labelKey: 'nav.platform',
    items: [{ to: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard }],
  },
  {
    labelKey: 'nav.configuration',
    items: [
      { to: '/configuration/items', labelKey: 'nav.items', icon: Boxes, permission: 'CONFIGURATION:VIEW' },
      { to: '/configuration/fields', labelKey: 'nav.fields', icon: ClipboardList, permission: 'FIELD:VIEW' },
      { to: '/forms', labelKey: 'nav.forms', icon: FormInput, permission: 'FORM:VIEW' },
    ],
  },
  {
    labelKey: 'nav.insurance',
    items: [
      { to: '/insurance/lobs', labelKey: 'nav.lobs', icon: Shield, permission: 'INSURANCE_LOB:VIEW' },
      { to: '/insurance/products', labelKey: 'nav.products', icon: Package, permission: 'INSURANCE_PRODUCT:VIEW' },
      { to: '/insurance/covers', labelKey: 'nav.covers', icon: ShieldCheck, permission: 'INSURANCE_COVER:VIEW' },
      { to: '/insurance/risks', labelKey: 'nav.risks', icon: AlertTriangle, permission: 'INSURANCE_RISK:VIEW' },
      { to: '/insurance/templates', labelKey: 'nav.templates', icon: Copy, permission: 'INSURANCE_TEMPLATE:VIEW' },
    ],
  },
  {
    labelKey: 'nav.reinsurance',
    items: [
      { to: '/reinsurance/programs', labelKey: 'nav.riPrograms', icon: Boxes, permission: 'REINSURANCE:VIEW' },
      { to: '/reinsurance/treaties', labelKey: 'nav.riTreaties', icon: ClipboardList, permission: 'REINSURANCE:VIEW' },
      { to: '/reinsurance/reinsurers', labelKey: 'nav.riReinsurers', icon: Users, permission: 'REINSURANCE:VIEW' },
      { to: '/reinsurance/brokers', labelKey: 'nav.riBrokers', icon: Globe2, permission: 'REINSURANCE:VIEW' },
    ],
  },
  {
    labelKey: 'nav.quotes',
    items: [
      { to: '/quotes', labelKey: 'nav.quotes', icon: FileText, permission: 'QUOTE:VIEW' },
      { to: '/policies', labelKey: 'nav.policies', icon: ShieldCheck, permission: 'POLICY:VIEW' },
      { to: '/claims', labelKey: 'nav.claims', icon: ClipboardList, permission: 'CLAIM:VIEW' },
    ],
  },
  {
    labelKey: 'nav.finance',
    items: [
      { to: '/finance/dashboard', labelKey: 'finance.dashboard.title', icon: Wallet, permission: 'FINANCE:REPORT_VIEW' },
      { to: '/finance/accounts', labelKey: 'finance.accounts.title', icon: BookOpen, permission: 'FINANCE:VIEW' },
      { to: '/finance/periods', labelKey: 'finance.periods.title', icon: Calendar, permission: 'FINANCE:VIEW' },
      { to: '/finance/accounting-rules', labelKey: 'finance.rules.title', icon: Scale, permission: 'FINANCE:VIEW' },
      { to: '/finance/events', labelKey: 'finance.events.title', icon: Activity, permission: 'FINANCE:VIEW' },
      { to: '/finance/journals', labelKey: 'finance.journals.title', icon: BookText, permission: 'FINANCE:VIEW' },
      { to: '/finance/general-ledger', labelKey: 'finance.gl.title', icon: Book, permission: 'FINANCE:REPORT_VIEW' },
      { to: '/finance/trial-balance', labelKey: 'finance.trialBalance.title', icon: Landmark, permission: 'FINANCE:REPORT_VIEW' },
      { to: '/finance/receivables', labelKey: 'finance.receivables.title', icon: ArrowDownLeft, permission: 'FINANCE:VIEW' },
      { to: '/finance/payables', labelKey: 'finance.payables.title', icon: ArrowUpRight, permission: 'FINANCE:VIEW' },
    ],
  },
  {
    labelKey: 'nav.distribution',
    items: [
      { to: '/distribution/channels', labelKey: 'distribution.channels.title', icon: Network, permission: 'DISTRIBUTION:VIEW' },
      { to: '/distribution/producers', labelKey: 'distribution.producers.title', icon: Users, permission: 'DISTRIBUTION:VIEW' },
    ],
  },
  {
    labelKey: 'nav.commission',
    items: [
      { to: '/commission/rules', labelKey: 'commission.rules.title', icon: Percent, permission: 'COMMISSION:VIEW' },
      { to: '/commission/transactions', labelKey: 'commission.transactions.title', icon: Receipt, permission: 'COMMISSION:VIEW' },
      { to: '/commission/statements', labelKey: 'commission.statements.title', icon: FileSpreadsheet, permission: 'COMMISSION:REPORT_VIEW' },
      { to: '/commission/payables', labelKey: 'commission.payables.title', icon: Wallet, permission: 'COMMISSION:VIEW' },
    ],
  },
  {
    labelKey: 'nav.documents',
    items: [
      { to: '/documents/types', labelKey: 'documents.types.title', icon: Tags, permission: 'DOCUMENT:VIEW' },
      { to: '/documents/templates', labelKey: 'documents.templates.title', icon: FileText, permission: 'DOCUMENT:VIEW' },
      { to: '/documents/generated', labelKey: 'documents.generated.title', icon: Files, permission: 'DOCUMENT:VIEW' },
      { to: '/documents/variables', labelKey: 'documents.variables.title', icon: Braces, permission: 'DOCUMENT:VIEW' },
    ],
  },
  {
    labelKey: 'nav.workflow',
    items: [
      { to: '/workflows', labelKey: 'workflow.dashboard.title', icon: Workflow, permission: 'WORKFLOW:TASK_VIEW' },
      { to: '/workflows/definitions', labelKey: 'workflow.definitions.title', icon: GitBranch, permission: 'WORKFLOW:VIEW' },
      { to: '/workflows/tasks', labelKey: 'workflow.tasks.title', icon: Inbox, permission: 'WORKFLOW:TASK_VIEW' },
      { to: '/workflows/instances', labelKey: 'workflow.instances.title', icon: ListChecks, permission: 'WORKFLOW:VIEW' },
    ],
  },
  {
    labelKey: 'nav.notifications',
    items: [
      { to: '/notifications', labelKey: 'notifications.dashboard.title', icon: Bell, permission: 'NOTIFICATION:DELIVERY_VIEW' },
      { to: '/notifications/definitions', labelKey: 'notifications.definitions.title', icon: ListChecks, permission: 'NOTIFICATION:VIEW' },
      { to: '/notifications/templates', labelKey: 'notifications.templates.title', icon: FileText, permission: 'NOTIFICATION:TEMPLATE_VIEW' },
      { to: '/notifications/deliveries', labelKey: 'notifications.deliveries.title', icon: Activity, permission: 'NOTIFICATION:DELIVERY_VIEW' },
      { to: '/notifications/center', labelKey: 'notifications.center.title', icon: Inbox, permission: undefined },
    ],
  },
  {
    labelKey: 'nav.experience',
    items: [
      { to: '/experience', labelKey: 'nav.experience', icon: Palette, permission: 'EXPERIENCE:VIEW' },
    ],
  },
  {
    labelKey: 'nav.saas',
    items: [
      {
        to: '/platform/tenants',
        labelKey: 'nav.platformTenants',
        icon: Building2,
        permissionsAny: ['TENANT:CREATE', 'TENANT:VIEW'],
      },
      { to: '/tenants/onboarding', labelKey: 'nav.onboarding', icon: ListChecks, permission: 'ONBOARDING:VIEW' },
      { to: '/tenants/readiness', labelKey: 'nav.readiness', icon: ShieldCheck, permission: 'TENANT:VIEW' },
      { to: '/operations/status', labelKey: 'nav.operations', icon: Activity, permission: 'OUTBOX:VIEW' },
    ],
  },
  {
    labelKey: 'nav.security',
    items: [
      { to: '/security/users', labelKey: 'nav.users', icon: Users, permission: 'USER:VIEW' },
      { to: '/security/roles', labelKey: 'nav.roles', icon: Shield, permission: 'ROLE:VIEW' },
      { to: '/security/permissions', labelKey: 'nav.permissions', icon: KeyRound, permission: 'PERMISSION:VIEW' },
    ],
  },
];

function localeDisplayName(locale: string, inLocale: string): string {
  try {
    const [lang = locale, region] = locale.split('-');
    const languageNames = new Intl.DisplayNames([inLocale], { type: 'language' });
    const langName = languageNames.of(lang) ?? locale;
    if (region) {
      const regionNames = new Intl.DisplayNames([inLocale], { type: 'region' });
      const regionName = regionNames.of(region);
      return regionName ? `${langName} (${regionName})` : langName;
    }
    return langName;
  } catch {
    return locale;
  }
}

export function StudioLayout() {
  const { user, logout, hasPermission } = useAuth();
  const { t, context, setLocale } = useExperience();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const groups = useMemo(
    () =>
      NAV.map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          if (item.permissionsAny?.length) {
            return item.permissionsAny.some((code) => hasPermission(code));
          }
          return !item.permission || hasPermission(item.permission);
        }),
      })).filter((g) => g.items.length > 0),
    [hasPermission],
  );

  const productName = user?.tenant?.name ?? t('nav.adminStudio');
  const displayLocale = context?.locale ?? 'en-US';

  return (
    <div className={`inx-app${collapsed ? ' inx-app--collapsed' : ''}`}>
      {mobileOpen ? (
        <button
          type="button"
          className="inx-sidebar-backdrop"
          aria-label={t('common.close')}
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside className={`inx-sidebar${mobileOpen ? ' inx-sidebar--open' : ''}`} aria-label="Primary">
        <div className="inx-sidebar__brand">
          <BrandLogo logoUrl={context?.theme.branding.logoUrl} height={32} className="inx-sidebar__logo" alt="" />
          {!collapsed || mobileOpen ? (
            <div style={{ minWidth: 0, color: 'var(--inx-color-on-primary)' }}>
              <div style={{ fontWeight: 650, fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {productName}
              </div>
              <div className="inx-caption">{t('nav.adminStudio')}</div>
            </div>
          ) : null}
        </div>

        <nav className="inx-sidebar__nav">
          {groups.map((group) => (
            <div key={group.labelKey} className="inx-nav-group">
              {(!collapsed || mobileOpen) && (
                <div className="inx-nav-group__label">{t(group.labelKey)}</div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const label = t(item.labelKey);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={collapsed && !mobileOpen ? label : undefined}
                    className={({ isActive }) =>
                      `inx-nav-link${isActive ? ' inx-nav-link--active' : ''}`
                    }
                  >
                    <Icon aria-hidden />
                    {(!collapsed || mobileOpen) && <span>{label}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <div className="inx-main">
        <header className="inx-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Button
              variant="ghost"
              size="sm"
              aria-label={t('nav.toggleNav')}
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
              onClick={() => setCollapsed((v) => !v)}
            >
              {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </Button>
            <div className="inx-caption" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Globe2 size={14} />
              {context?.locale ?? '—'}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            {context ? (
              <label className="inx-caption" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <span className="sr-only">{t('nav.locale')}</span>
                <select
                  className="inx-select"
                  style={{ width: 'auto', padding: '0.4rem 0.55rem' }}
                  aria-label={t('nav.locale')}
                  value={context.locale}
                  onChange={(e) => void setLocale(e.target.value)}
                >
                  {context.supportedLocales.map((locale) => (
                    <option key={locale} value={locale}>
                      {localeDisplayName(locale, displayLocale)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <NotificationBell />

            <div ref={menuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="inx-btn inx-btn--secondary inx-btn--sm"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <Users size={16} />
                <span style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user?.firstName ?? t('nav.profile')}
                </span>
              </button>
              {menuOpen ? (
                <div className="inx-menu" role="menu">
                  <div style={{ padding: '0.45rem 0.65rem' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                      {user?.firstName} {user?.lastName}
                    </div>
                    <div className="inx-caption">{user?.email}</div>
                    <div className="inx-caption">{user?.tenant?.name}</div>
                  </div>
                  <div className="inx-menu__sep" />
                  <div className="inx-caption" style={{ padding: '0.25rem 0.65rem' }}>
                    {t('nav.locale')}: {context?.locale ?? '—'}
                  </div>
                  <div className="inx-caption" style={{ padding: '0.25rem 0.65rem' }}>
                    {t('experience.timezone')}: {context?.timezone ?? 'UTC'}
                  </div>
                  <div className="inx-menu__sep" />
                  <button
                    type="button"
                    className="inx-menu__item"
                    role="menuitem"
                    onClick={() => void logout()}
                  >
                    {t('nav.logout')}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="inx-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
