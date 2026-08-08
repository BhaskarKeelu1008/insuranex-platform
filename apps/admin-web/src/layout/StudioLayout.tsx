import { NavLink, Outlet } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';
import { useExperience } from '../experience/ExperienceContext';

export function StudioLayout() {
  const { user, logout } = useAuth();
  const { t, context, setLocale } = useExperience();

  return (
    <div
      className="min-h-screen"
      style={{
        backgroundColor: 'var(--inx-color-background, #f8fafc)',
        color: 'var(--inx-color-text, #0f172a)',
        fontFamily: 'var(--inx-font-family, Segoe UI, system-ui, sans-serif)',
      }}
    >
      <header
        className="border-b"
        style={{
          borderColor: '#e2e8f0',
          backgroundColor: '#ffffff',
        }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            {context?.theme.branding.logoUrl ? (
              <img
                src={context.theme.branding.logoUrl}
                alt=""
                className="h-8 w-8 rounded object-contain"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <div
                className="flex h-8 w-8 items-center justify-center rounded text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--inx-color-primary, #0f172a)' }}
              >
                IN
              </div>
            )}
            <div>
              <div className="text-lg font-semibold tracking-tight">InsuraNex Studio</div>
              <div className="text-xs opacity-70">
                {user?.tenant?.name ?? 'Tenant'} · {user?.email}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {context ? (
              <select
                aria-label="Locale"
                className="rounded border border-slate-300 px-2 py-1.5 text-sm"
                value={context.locale}
                onChange={(e) => void setLocale(e.target.value)}
              >
                {context.supportedLocales.map((locale) => (
                  <option key={locale} value={locale}>
                    {locale}
                  </option>
                ))}
              </select>
            ) : null}
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              {t('nav.logout')}
            </button>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 md:grid-cols-[200px_1fr]">
        <nav className="flex flex-col gap-1 text-sm">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-50">
            {t('nav.configuration')}
          </div>
          <NavLink
            to="/configuration/items"
            className={({ isActive }) =>
              `rounded px-3 py-2 ${isActive ? 'text-white' : 'hover:bg-slate-200'}`
            }
            style={({ isActive }) =>
              isActive ? { backgroundColor: 'var(--inx-color-primary, #0f172a)' } : undefined
            }
          >
            {t('nav.items')}
          </NavLink>
          <NavLink
            to="/configuration/fields"
            className={({ isActive }) =>
              `rounded px-3 py-2 ${isActive ? 'text-white' : 'hover:bg-slate-200'}`
            }
            style={({ isActive }) =>
              isActive ? { backgroundColor: 'var(--inx-color-primary, #0f172a)' } : undefined
            }
          >
            {t('nav.fields')}
          </NavLink>
          <NavLink
            to="/forms"
            className={({ isActive }) =>
              `rounded px-3 py-2 ${isActive ? 'text-white' : 'hover:bg-slate-200'}`
            }
            style={({ isActive }) =>
              isActive ? { backgroundColor: 'var(--inx-color-primary, #0f172a)' } : undefined
            }
          >
            {t('nav.forms')}
          </NavLink>

          <div className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide opacity-50">
            {t('nav.experience')}
          </div>
          <NavLink
            to="/experience"
            className={({ isActive }) =>
              `rounded px-3 py-2 ${isActive ? 'text-white' : 'hover:bg-slate-200'}`
            }
            style={({ isActive }) =>
              isActive ? { backgroundColor: 'var(--inx-color-primary, #0f172a)' } : undefined
            }
          >
            {t('nav.experience')}
          </NavLink>

          <div className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide opacity-50">
            {t('nav.security')}
          </div>
          <NavLink
            to="/security/users"
            className={({ isActive }) =>
              `rounded px-3 py-2 ${isActive ? 'text-white' : 'hover:bg-slate-200'}`
            }
            style={({ isActive }) =>
              isActive ? { backgroundColor: 'var(--inx-color-primary, #0f172a)' } : undefined
            }
          >
            {t('nav.users')}
          </NavLink>
          <NavLink
            to="/security/roles"
            className={({ isActive }) =>
              `rounded px-3 py-2 ${isActive ? 'text-white' : 'hover:bg-slate-200'}`
            }
            style={({ isActive }) =>
              isActive ? { backgroundColor: 'var(--inx-color-primary, #0f172a)' } : undefined
            }
          >
            {t('nav.roles')}
          </NavLink>
          <NavLink
            to="/security/permissions"
            className={({ isActive }) =>
              `rounded px-3 py-2 ${isActive ? 'text-white' : 'hover:bg-slate-200'}`
            }
            style={({ isActive }) =>
              isActive ? { backgroundColor: 'var(--inx-color-primary, #0f172a)' } : undefined
            }
          >
            {t('nav.permissions')}
          </NavLink>
        </nav>
        <main>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
