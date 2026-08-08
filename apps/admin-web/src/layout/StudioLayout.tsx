import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Bell,
  Boxes,
  ClipboardList,
  FormInput,
  Globe2,
  KeyRound,
  LayoutDashboard,
  Menu,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@insuranex/ui';

import { useAuth } from '../auth/AuthContext';
import { useExperience } from '../experience/ExperienceContext';

type NavItem = {
  to: string;
  labelKey: string;
  fallback: string;
  icon: typeof LayoutDashboard;
  permission?: string;
};

type NavGroup = {
  labelKey: string;
  fallback: string;
  items: NavItem[];
};

const NAV: NavGroup[] = [
  {
    labelKey: 'nav.platform',
    fallback: 'Platform',
    items: [{ to: '/dashboard', labelKey: 'nav.dashboard', fallback: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    labelKey: 'nav.configuration',
    fallback: 'Configuration',
    items: [
      { to: '/configuration/items', labelKey: 'nav.items', fallback: 'Configuration Items', icon: Boxes, permission: 'CONFIGURATION:VIEW' },
      { to: '/configuration/fields', labelKey: 'nav.fields', fallback: 'Field Library', icon: ClipboardList, permission: 'FIELD:VIEW' },
      { to: '/forms', labelKey: 'nav.forms', fallback: 'Forms', icon: FormInput, permission: 'FORM:VIEW' },
    ],
  },
  {
    labelKey: 'nav.experience',
    fallback: 'Experience',
    items: [
      { to: '/experience', labelKey: 'nav.experience', fallback: 'Branding & Theme', icon: Palette, permission: 'EXPERIENCE:VIEW' },
    ],
  },
  {
    labelKey: 'nav.security',
    fallback: 'Security',
    items: [
      { to: '/security/users', labelKey: 'nav.users', fallback: 'Users', icon: Users, permission: 'USER:VIEW' },
      { to: '/security/roles', labelKey: 'nav.roles', fallback: 'Roles', icon: Shield, permission: 'ROLE:VIEW' },
      { to: '/security/permissions', labelKey: 'nav.permissions', fallback: 'Permissions', icon: KeyRound, permission: 'PERMISSION:VIEW' },
    ],
  },
];

function LocaleLabel(locale: string): string {
  const map: Record<string, string> = {
    'en-US': 'English',
    'vi-VN': 'Tiếng Việt',
    'zh-CN': '中文',
  };
  return map[locale] ?? locale;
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
        items: group.items.filter((item) => !item.permission || hasPermission(item.permission)),
      })).filter((g) => g.items.length > 0),
    [hasPermission],
  );

  const logoUrl = context?.theme.branding.logoUrl;
  const productName = user?.tenant?.name ?? 'Studio';

  return (
    <div className={`inx-app${collapsed ? ' inx-app--collapsed' : ''}`}>
      {mobileOpen ? (
        <button
          type="button"
          className="inx-sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside className={`inx-sidebar${mobileOpen ? ' inx-sidebar--open' : ''}`} aria-label="Primary">
        <div className="inx-sidebar__brand">
          {logoUrl ? (
            <img src={logoUrl} alt="" className="inx-sidebar__logo" />
          ) : (
            <div className="inx-sidebar__logo-fallback">IN</div>
          )}
          {!collapsed || mobileOpen ? (
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 650, fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {productName}
              </div>
              <div className="inx-caption">Admin Studio</div>
            </div>
          ) : null}
        </div>

        <nav className="inx-sidebar__nav">
          {groups.map((group) => (
            <div key={group.labelKey} className="inx-nav-group">
              {(!collapsed || mobileOpen) && (
                <div className="inx-nav-group__label">{t(group.labelKey) === group.labelKey ? group.fallback : t(group.labelKey)}</div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const label = t(item.labelKey) === item.labelKey ? item.fallback : t(item.labelKey);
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
              aria-label="Toggle navigation"
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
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
                <span className="sr-only">Locale</span>
                <select
                  className="inx-select"
                  style={{ width: 'auto', padding: '0.4rem 0.55rem' }}
                  aria-label="Locale"
                  value={context.locale}
                  onChange={(e) => void setLocale(e.target.value)}
                >
                  {context.supportedLocales.map((locale) => (
                    <option key={locale} value={locale}>
                      {LocaleLabel(locale)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <button type="button" className="inx-btn inx-btn--ghost inx-btn--sm" aria-label="Notifications">
              <Bell size={18} />
            </button>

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
                  {user?.firstName ?? 'User'}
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
                    Locale: {context?.locale ?? '—'}
                  </div>
                  <div className="inx-caption" style={{ padding: '0.25rem 0.65rem' }}>
                    Timezone: {context?.timezone ?? 'UTC'}
                  </div>
                  <div className="inx-menu__sep" />
                  <button
                    type="button"
                    className="inx-menu__item"
                    role="menuitem"
                    onClick={() => void logout()}
                  >
                    {t('nav.logout') === 'nav.logout' ? 'Logout' : t('nav.logout')}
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
