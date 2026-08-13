import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ChevronDown, Globe2, Menu, PanelLeftClose, PanelLeftOpen, Users, X } from 'lucide-react';
import { BrandLogo, Button } from '@insuranex/ui';

import { useAuth } from '../auth/AuthContext';
import { useExperience } from '../experience/ExperienceContext';
import { NotificationBell } from '../pages/notifications/NotificationsPages';
import {
  STUDIO_NAV,
  findActiveGroupId,
  isNavItemActive,
  readExpandedSections,
  readSidebarCollapsed,
  writeExpandedSections,
  writeSidebarCollapsed,
} from './navigation';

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
  const [collapsed, setCollapsed] = useState(() => readSidebarCollapsed());
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useState<string[]>(() => readExpandedSections(['platform']));
  const menuRef = useRef<HTMLDivElement>(null);

  const groups = useMemo(
    () =>
      STUDIO_NAV.map((group) => ({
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

  const allTargets = useMemo(() => groups.flatMap((g) => g.items.map((i) => i.to)), [groups]);
  const activeGroupId = useMemo(
    () => findActiveGroupId(location.pathname, groups),
    [location.pathname, groups],
  );

  // Never hide the active route's section.
  useEffect(() => {
    if (!activeGroupId) return;
    setExpandedIds((prev) => {
      if (prev.includes(activeGroupId)) return prev;
      const next = [...prev, activeGroupId];
      writeExpandedSections(next);
      return next;
    });
  }, [activeGroupId]);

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

  const showLabels = !collapsed || mobileOpen;
  const productName = user?.tenant?.name ?? t('nav.adminStudio');
  const displayLocale = context?.locale ?? 'en-US';
  const currencyCode = context?.currency.currencyCode;
  const metaLine = [currencyCode, context?.locale].filter(Boolean).join(' · ');

  function toggleCollapsed() {
    setCollapsed((v) => {
      const next = !v;
      writeSidebarCollapsed(next);
      return next;
    });
  }

  function toggleSection(id: string) {
    setExpandedIds((prev) => {
      const isOpen = prev.includes(id);
      // Keep active section open even if the user tries to collapse it.
      if (isOpen && id === activeGroupId) return prev;
      const next = isOpen ? prev.filter((x) => x !== id) : [...prev, id];
      writeExpandedSections(next);
      return next;
    });
  }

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
          {showLabels ? (
            <div className="inx-sidebar__brand-text">
              <div className="inx-sidebar__brand-name">{productName}</div>
              {metaLine ? <div className="inx-sidebar__brand-meta">{metaLine}</div> : null}
              <div className="inx-sidebar__brand-studio">{t('nav.adminStudio')}</div>
            </div>
          ) : null}
          <button
            type="button"
            className="inx-sidebar__collapse-btn"
            aria-label={collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
            aria-pressed={collapsed}
            onClick={toggleCollapsed}
          >
            {collapsed ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
          </button>
        </div>

        <nav className="inx-sidebar__nav">
          {groups.map((group) => {
            const SectionIcon = group.icon;
            const sectionLabel = t(group.labelKey);
            const expanded = expandedIds.includes(group.id);
            const panelId = `inx-nav-panel-${group.id}`;
            const headerId = `inx-nav-header-${group.id}`;
            const hasActiveChild = group.id === activeGroupId;

            if (!showLabels) {
              return (
                <div key={group.id} className="inx-nav-group inx-nav-group--rail">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const label = t(item.labelKey);
                    const active = isNavItemActive(location.pathname, item.to, allTargets);
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        title={label}
                        aria-label={label}
                        className={`inx-nav-link${active ? ' inx-nav-link--active' : ''}`}
                      >
                        <Icon aria-hidden />
                      </NavLink>
                    );
                  })}
                </div>
              );
            }

            return (
              <div
                key={group.id}
                className={`inx-nav-group${expanded ? ' inx-nav-group--open' : ''}${hasActiveChild ? ' inx-nav-group--active' : ''}`}
              >
                <button
                  type="button"
                  id={headerId}
                  className="inx-nav-group__toggle"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => toggleSection(group.id)}
                >
                  <SectionIcon className="inx-nav-group__icon" aria-hidden />
                  <span className="inx-nav-group__label">{sectionLabel}</span>
                  <ChevronDown
                    className={`inx-nav-group__chevron${expanded ? ' inx-nav-group__chevron--open' : ''}`}
                    aria-hidden
                    size={16}
                  />
                  <span className="sr-only">
                    {expanded ? t('nav.collapseSection') : t('nav.expandSection')}
                  </span>
                </button>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={headerId}
                  className={`inx-nav-group__panel${expanded ? ' inx-nav-group__panel--open' : ''}`}
                  hidden={!expanded}
                >
                  {expanded
                    ? group.items.map((item) => {
                        const Icon = item.icon;
                        const label = t(item.labelKey);
                        const active = isNavItemActive(location.pathname, item.to, allTargets);
                        return (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            className={`inx-nav-link${active ? ' inx-nav-link--active' : ''}`}
                          >
                            <Icon aria-hidden />
                            <span>{label}</span>
                          </NavLink>
                        );
                      })
                    : null}
                </div>
              </div>
            );
          })}
        </nav>
      </aside>

      <div className="inx-main">
        <header className="inx-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Button
              variant="ghost"
              size="sm"
              className="inx-topbar__mobile-toggle"
              aria-label={t('nav.toggleNav')}
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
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
