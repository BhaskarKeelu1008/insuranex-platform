import type { ReactNode } from 'react';

export type BreadcrumbItem = { label: string; href?: string };

export function PageHeader({
  title,
  description,
  breadcrumbs,
  actions,
  icon,
}: {
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <header className="inx-page-header">
      <div className="inx-page-header__main">
        {icon ? <div className="inx-page-header__icon" aria-hidden>{icon}</div> : null}
        <div>
          {breadcrumbs?.length ? (
            <nav className="inx-breadcrumb" aria-label="Breadcrumb">
              {breadcrumbs.map((item, index) => (
                <span
                  key={`${item.label}-${index}`}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  {index > 0 ? <span className="inx-breadcrumb__sep">/</span> : null}
                  {item.href ? <a href={item.href}>{item.label}</a> : <span className="inx-caption">{item.label}</span>}
                </span>
              ))}
            </nav>
          ) : null}
          <h1 className="inx-page-title">{title}</h1>
          {description ? (
            <p className="inx-secondary" style={{ marginTop: '0.4rem', maxWidth: 640 }}>
              {description}
            </p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="inx-page-header__actions">{actions}</div> : null}
    </header>
  );
}
