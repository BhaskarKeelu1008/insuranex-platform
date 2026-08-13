export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent' | 'purple';

/** Map common domain statuses → visual tone. Unknown statuses fall back to neutral. */
const STATUS_TONE: Record<string, BadgeTone> = {
  // Configuration lifecycle
  REQUIRED: 'warning',
  DRAFT: 'neutral',
  VALIDATED: 'info',
  UAT: 'warning',
  APPROVED: 'accent',
  PUBLISHED: 'success',
  SUPERSEDED: 'neutral',
  RETIRED: 'danger',

  // Operational
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  INACTIVE: 'neutral',
  DEACTIVATED: 'danger',
  INVITED: 'info',
  PROVISIONING: 'info',
  READY: 'success',

  // Results
  FAILURE: 'danger',
  FAILED: 'danger',
  SUCCESS: 'success',
  COMPLETED: 'success',
  PROCESSED: 'success',

  // Quotes / policies / claims
  RATED: 'info',
  REFERRED: 'warning',
  APPROVAL_PENDING: 'warning',
  PENDING: 'info',
  IN_REVIEW: 'warning',
  PROCESSING: 'info',
  ISSUED: 'success',
  BOUND: 'success',
  CANCELLED: 'danger',
  REJECTED: 'danger',
  DECLINED: 'danger',
  CLOSED: 'neutral',
  OPEN: 'info',
  SETTLED: 'success',
  PAID: 'success',

  // Jobs / outbox
  RETRY: 'warning',
  DEAD: 'danger',
  QUEUED: 'info',

  // Documents / notifications
  GENERATED: 'success',
  DELIVERED: 'success',
  SENT: 'success',
  BOUNCED: 'danger',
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
  const key = status.toUpperCase().replace(/\s+/g, '_');
  const tone = STATUS_TONE[key] ?? 'neutral';
  return <Badge tone={tone}>{status}</Badge>;
}
