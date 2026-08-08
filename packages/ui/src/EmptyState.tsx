import type { ReactNode } from 'react';

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="inx-empty">
      {icon ? <div className="inx-empty__icon">{icon}</div> : null}
      <h3 className="inx-section-title">{title}</h3>
      {description ? <p className="inx-secondary" style={{ margin: '0.5rem auto 0', maxWidth: 420 }}>{description}</p> : null}
      {action ? <div style={{ marginTop: '1rem' }}>{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="inx-empty" role="alert">
      <h3 className="inx-section-title">{title}</h3>
      {description ? <p className="inx-secondary" style={{ marginTop: '0.5rem' }}>{description}</p> : null}
      {action ? <div style={{ marginTop: '1rem' }}>{action}</div> : null}
    </div>
  );
}

export function Skeleton({ height = 16, width = '100%' }: { height?: number | string; width?: number | string }) {
  return <div className="inx-skeleton" style={{ height, width }} />;
}
