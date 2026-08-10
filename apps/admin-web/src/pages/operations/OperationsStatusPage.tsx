import { useEffect, useState } from 'react';
import { Alert, Badge, Card, MetricCard, Skeleton } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type OpsStatus = {
  api?: { status?: string };
  checks?: {
    database?: string;
    redis?: string;
    worker?: string;
  };
  worker?: {
    status?: string;
    healthy?: boolean;
    lastPollAt?: string | null;
  };
  queues?: {
    financeOutbox?: { pending?: number; processing?: number; retry?: number; dead?: number };
    documentJobs?: { pending?: number; retry?: number; failed?: number };
    notificationDeliveries?: { pending?: number; retry?: number; failed?: number };
  };
  generatedAt?: string;
};

type TenantQueues = {
  financeOutbox?: { pending?: number; dead?: number };
  documentJobs?: { pending?: number; failed?: number };
  notificationDeliveries?: { pending?: number; failed?: number };
  generatedAt?: string;
};

function checkTone(value?: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (value === 'up' || value === 'ok') return 'success';
  if (value === 'skipped') return 'neutral';
  if (value === 'degraded' || value === 'down') return 'danger';
  return 'warning';
}

function CheckBadge({ value }: { value?: string }) {
  return <Badge tone={checkTone(value)}>{value ?? '—'}</Badge>;
}

export function OperationsStatusPage() {
  const { t } = useExperience();
  const { hasPermission } = useAuth();
  const [status, setStatus] = useState<OpsStatus | null>(null);
  const [queues, setQueues] = useState<TenantQueues | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const canView = hasPermission('OUTBOX:VIEW');

  useEffect(() => {
    if (!canView) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [platform, tenant] = await Promise.all([
          apiFetch<OpsStatus>('/operations/status'),
          apiFetch<TenantQueues>('/operations/queues').catch(() => null),
        ]);
        if (!cancelled) {
          setStatus(platform);
          setQueues(tenant);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [canView]);

  if (!canView) {
    return (
      <div>
        <StudioPageHeader
          title={t('operations.status.title')}
          breadcrumbs={[{ label: t('nav.saas') }, { label: t('nav.operations') }]}
        />
        <Alert tone="warning">{t('common.error') || 'Missing permission OUTBOX:VIEW'}</Alert>
      </div>
    );
  }

  const checks = status?.checks;
  const q = status?.queues;

  return (
    <div>
      <StudioPageHeader
        title={t('operations.status.title')}
        description={status?.generatedAt ? `Updated ${status.generatedAt}` : undefined}
        breadcrumbs={[{ label: t('nav.saas') }, { label: t('nav.operations') }]}
      />

      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <div
        style={{
          display: 'grid',
          gap: '1rem',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          marginBottom: '1.25rem',
        }}
      >
        {loading ? (
          <>
            <Skeleton height={96} />
            <Skeleton height={96} />
            <Skeleton height={96} />
          </>
        ) : (
          <>
            <Card>
              <div style={{ display: 'grid', gap: '0.35rem', padding: '0.25rem' }}>
                <div style={{ fontSize: 12, opacity: 0.7 }}>Database</div>
                <CheckBadge value={checks?.database} />
              </div>
            </Card>
            <Card>
              <div style={{ display: 'grid', gap: '0.35rem', padding: '0.25rem' }}>
                <div style={{ fontSize: 12, opacity: 0.7 }}>Redis</div>
                <CheckBadge value={checks?.redis} />
              </div>
            </Card>
            <Card>
              <div style={{ display: 'grid', gap: '0.35rem', padding: '0.25rem' }}>
                <div style={{ fontSize: 12, opacity: 0.7 }}>Worker</div>
                <CheckBadge value={checks?.worker ?? status?.worker?.status} />
                {status?.worker?.lastPollAt ? (
                  <div style={{ fontSize: 11, opacity: 0.65 }}>Last poll {status.worker.lastPollAt}</div>
                ) : null}
              </div>
            </Card>
          </>
        )}
      </div>

      <h2 className="inx-card-title" style={{ marginBottom: '0.75rem' }}>
        Queues
      </h2>
      <div
        style={{
          display: 'grid',
          gap: '1rem',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          marginBottom: '1.25rem',
        }}
      >
        {loading ? (
          <>
            <Skeleton height={88} />
            <Skeleton height={88} />
            <Skeleton height={88} />
          </>
        ) : (
          <>
            <MetricCard
              label="Finance outbox pending"
              value={q?.financeOutbox?.pending ?? 0}
              hint={`dead ${q?.financeOutbox?.dead ?? 0} · retry ${q?.financeOutbox?.retry ?? 0}`}
            />
            <MetricCard
              label="Document jobs pending"
              value={q?.documentJobs?.pending ?? 0}
              hint={`failed ${q?.documentJobs?.failed ?? 0}`}
            />
            <MetricCard
              label="Notifications pending"
              value={q?.notificationDeliveries?.pending ?? 0}
              hint={`failed ${q?.notificationDeliveries?.failed ?? 0}`}
            />
          </>
        )}
      </div>

      {queues ? (
        <Card header={<h2 className="inx-card-title">This tenant</h2>}>
          <div style={{ display: 'grid', gap: '0.35rem', fontSize: 14 }}>
            <div>
              Outbox pending {queues.financeOutbox?.pending ?? 0} · dead {queues.financeOutbox?.dead ?? 0}
            </div>
            <div>
              Documents pending {queues.documentJobs?.pending ?? 0} · failed{' '}
              {queues.documentJobs?.failed ?? 0}
            </div>
            <div>
              Notifications pending {queues.notificationDeliveries?.pending ?? 0} · failed{' '}
              {queues.notificationDeliveries?.failed ?? 0}
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
