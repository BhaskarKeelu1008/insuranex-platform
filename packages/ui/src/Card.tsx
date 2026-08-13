import type { HTMLAttributes, ReactNode } from 'react';

export type CardVariant = 'default' | 'elevated' | 'interactive' | 'metric' | 'warning' | 'success' | 'info' | 'accent';

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  variant?: CardVariant;
  header?: ReactNode;
  footer?: ReactNode;
};

export function Card({ variant = 'default', header, footer, children, className, ...rest }: CardProps) {
  const classes = [
    'inx-card',
    variant === 'elevated' || variant === 'metric' ? 'inx-card--elevated' : '',
    variant === 'metric' ? 'inx-card--metric' : '',
    variant === 'interactive' ? 'inx-card--interactive' : '',
    variant === 'accent' ? 'inx-card--accent' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} {...rest}>
      {header ? <div className="inx-card__header">{header}</div> : null}
      <div className="inx-card__body">{children}</div>
      {footer ? <div className="inx-card__footer">{footer}</div> : null}
    </div>
  );
}

export type MetricTone = 'accent' | 'success' | 'info' | 'warning' | 'purple';

export function MetricCard({
  label,
  value,
  hint,
  tone = 'accent',
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: MetricTone;
}) {
  return (
    <Card variant="metric">
      <div className={`inx-metric inx-metric--${tone}`}>
        <div className="inx-metric__label">{label}</div>
        <div className="inx-metric__value">{value}</div>
        {hint ? <div className="inx-caption">{hint}</div> : null}
      </div>
    </Card>
  );
}
