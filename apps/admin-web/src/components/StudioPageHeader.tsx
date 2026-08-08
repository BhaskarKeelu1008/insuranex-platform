import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type StudioBreadcrumb = { label: string; to?: string };

export function StudioPageHeader({
  title,
  description,
  breadcrumbs,
  actions,
}: {
  title: string;
  description?: string;
  breadcrumbs?: StudioBreadcrumb[];
  actions?: ReactNode;
}) {
  return (
    <header className="inx-page-header">
      <div>
        {breadcrumbs?.length ? (
          <nav className="inx-breadcrumb" aria-label="Breadcrumb">
            {breadcrumbs.map((item, index) => (
              <span
                key={`${item.label}-${index}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                {index > 0 ? <span className="inx-breadcrumb__sep">/</span> : null}
                {item.to ? <Link to={item.to}>{item.label}</Link> : <span className="inx-caption">{item.label}</span>}
              </span>
            ))}
          </nav>
        ) : null}
        <h1 className="inx-page-title">{title}</h1>
        {description ? (
          <p className="inx-secondary" style={{ marginTop: '0.35rem' }}>
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="inx-page-header__actions">{actions}</div> : null}
    </header>
  );
}
