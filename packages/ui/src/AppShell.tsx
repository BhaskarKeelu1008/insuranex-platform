import type { ReactNode } from 'react';

/** @deprecated Prefer Studio shell in apps; kept for package compatibility. */
export type AppShellProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

export function AppShell({ title, subtitle, children }: AppShellProps) {
  return (
    <div className="inx-login">
      <div className="inx-login__bg" />
      <div className="inx-login__panel">
        <div className="inx-login__brand">
          <h1 className="inx-display">{title}</h1>
          {subtitle ? <p className="inx-secondary">{subtitle}</p> : null}
        </div>
        {children}
      </div>
    </div>
  );
}
