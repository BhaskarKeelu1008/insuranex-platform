import type { ReactNode } from 'react';

export type AppShellProps = {
  title: string;
  subtitle?: string;
  children?: ReactNode;
};

/**
 * Minimal shell primitive for Phase 1 app scaffolds.
 * Studio layouts arrive in later phases.
 */
export function AppShell({ title, subtitle, children }: AppShellProps) {
  return (
    <div className="inx-shell">
      <header className="inx-shell__header">
        <h1 className="inx-shell__title">{title}</h1>
        {subtitle ? <p className="inx-shell__subtitle">{subtitle}</p> : null}
      </header>
      {children ? <main className="inx-shell__main">{children}</main> : null}
    </div>
  );
}
