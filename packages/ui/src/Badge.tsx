export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent';

const STATUS_TONE: Record<string, BadgeTone> = {
  REQUIRED: 'warning',
  DRAFT: 'neutral',
  VALIDATED: 'info',
  UAT: 'warning',
  APPROVED: 'accent',
  PUBLISHED: 'success',
  SUPERSEDED: 'neutral',
  RETIRED: 'danger',
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  INACTIVE: 'neutral',
  INVITED: 'info',
  FAILURE: 'danger',
  SUCCESS: 'success',
};

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: string;
  tone?: BadgeTone;
}) {
  return <span className={`inx-badge inx-badge--${tone}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const tone = STATUS_TONE[status.toUpperCase()] ?? 'neutral';
  return <Badge tone={tone}>{status}</Badge>;
}
