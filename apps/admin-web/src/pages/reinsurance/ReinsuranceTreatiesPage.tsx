import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, DataTable, EmptyState, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type Treaty = {
  id: string;
  code: string;
  nameKey: string;
  treatyType: string;
  currencyCode: string;
  status: string;
  priority: number;
  currentVersionNumber: number;
};

type TreatyDetail = {
  treaty: Treaty;
  versions: Array<{
    id: string;
    versionNumber: number;
    status: string;
    effectiveFrom: string;
    effectiveTo: string | null;
    companyRetentionRate: string | null;
    cededRate: string | null;
    retentionAmount: string | null;
    capacityLines: string | null;
    attachmentPoint: string | null;
    layerLimit: string | null;
  }>;
  participants: Array<{
    id: string;
    role: string;
    shareRate: string;
    metadata: { code?: string };
  }>;
};

export function ReinsuranceTreatiesPage() {
  const { t } = useExperience();
  const navigate = useNavigate();
  const [items, setItems] = useState<Treaty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: Treaty[] }>('/reinsurance/treaties');
      setItems(res.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <StudioPageHeader
        title={t('ri.treaties.title')}
        description={t('ri.treaties.description')}
        breadcrumbs={[{ label: t('nav.reinsurance') }, { label: t('ri.treaties.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={<EmptyState title={t('ri.treaties.emptyTitle')} description={t('ri.treaties.emptyDescription')} />}
        columns={[
          {
            key: 'code',
            header: t('common.code'),
            render: (row) => (
              <Link to={`/reinsurance/treaties/${row.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                <code>{row.code}</code>
              </Link>
            ),
          },
          { key: 'name', header: t('common.name'), render: (row) => t(row.nameKey) },
          {
            key: 'type',
            header: t('ri.treatyType'),
            render: (row) => t(`ri.treatyType.${row.treatyType}`),
          },
          { key: 'priority', header: t('ri.priority'), render: (row) => row.priority },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'actions',
            header: t('common.actions'),
            render: (row) => (
              <Button size="sm" variant="secondary" onClick={() => navigate(`/reinsurance/treaties/${row.id}`)}>
                {t('ri.treatyBuilder')}
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
}

export function ReinsuranceTreatyDetailPage() {
  const { id = '' } = useParams();
  const { t, formatCurrencyValue } = useExperience();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<TreatyDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<TreatyDetail>(`/reinsurance/treaties/${id}`);
      setDetail(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function transition(action: 'validate' | 'submit' | 'approve' | 'publish') {
    if (!detail?.versions[0]) return;
    setBusy(true);
    try {
      await apiFetch(`/reinsurance/treaties/${id}/versions/${detail.versions[0].id}/${action}`, {
        method: 'POST',
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  if (!detail) {
    return (
      <div>
        <StudioPageHeader title={t('ri.treaties.title')} breadcrumbs={[{ label: t('nav.reinsurance') }]} />
        {error ? <Alert tone="error">{error}</Alert> : <p>{t('common.loading')}</p>}
      </div>
    );
  }

  const latest = detail.versions[0];
  const treaty = detail.treaty;

  return (
    <div>
      <StudioPageHeader
        title={t(treaty.nameKey)}
        description={`${treaty.code} · ${t(`ri.treatyType.${treaty.treatyType}`)}`}
        breadcrumbs={[
          { label: t('nav.reinsurance') },
          { label: t('ri.treaties.title'), to: '/reinsurance/treaties' },
          { label: treaty.code },
        ]}
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {hasPermission('REINSURANCE:VALIDATE') && latest?.status === 'DRAFT' ? (
              <Button disabled={busy} onClick={() => void transition('validate')}>
                {t('ri.validate')}
              </Button>
            ) : null}
            {hasPermission('REINSURANCE:SUBMIT') && latest?.status === 'VALIDATED' ? (
              <Button disabled={busy} onClick={() => void transition('submit')}>
                {t('ri.submit')}
              </Button>
            ) : null}
            {hasPermission('REINSURANCE:APPROVE') && latest?.status === 'UAT' ? (
              <Button disabled={busy} onClick={() => void transition('approve')}>
                {t('ri.approve')}
              </Button>
            ) : null}
            {hasPermission('REINSURANCE:PUBLISH') && latest?.status === 'APPROVED' ? (
              <Button disabled={busy} onClick={() => void transition('publish')}>
                {t('ri.publish')}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => navigate('/reinsurance/treaties')}>
              {t('common.back')}
            </Button>
          </div>
        }
      />

      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <div style={{ display: 'grid', gap: '1rem' }}>
        <Card>
          <h3 style={{ marginTop: 0 }}>{t('ri.overview')}</h3>
          <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusBadge status={latest?.status ?? treaty.status} />
            <div>
              <strong>{t('ri.priority')}:</strong> {treaty.priority}
            </div>
            <div>
              <strong>{t('quotes.currency')}:</strong> {treaty.currencyCode}
            </div>
          </div>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('ri.retentionCapacity')}</h3>
          {treaty.treatyType === 'QUOTA_SHARE' || treaty.treatyType === 'FACULTATIVE' ? (
            <p>
              {t('ri.companyRetention')}: {latest?.companyRetentionRate ?? '—'} · {t('ri.ceded')}:{' '}
              {latest?.cededRate ?? '—'}
            </p>
          ) : null}
          {treaty.treatyType === 'SURPLUS' ? (
            <p>
              {t('ri.retentionAmount')}: {latest?.retentionAmount ?? '—'} · {t('ri.capacityLines')}:{' '}
              {latest?.capacityLines ?? '—'}
            </p>
          ) : null}
          {treaty.treatyType === 'EXCESS_OF_LOSS' ? (
            <p>
              {t('ri.attachment')}: {latest?.attachmentPoint ?? '—'} · {t('ri.layerLimit')}:{' '}
              {latest?.layerLimit ?? '—'}
            </p>
          ) : null}
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('ri.participants')}</h3>
          <ul>
            {detail.participants.map((p) => (
              <li key={p.id}>
                {p.metadata?.code ?? p.role}: {p.shareRate} ({t(`ri.role.${p.role}`)})
              </li>
            ))}
            {!detail.participants.length ? <li>—</li> : null}
          </ul>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('ri.versionHistory')}</h3>
          <ul>
            {detail.versions.map((v) => (
              <li key={v.id} style={{ marginBottom: 8 }}>
                v{v.versionNumber} <StatusBadge status={v.status} />{' '}
                {new Date(v.effectiveFrom).toISOString().slice(0, 10)}
                {v.effectiveTo ? ` → ${new Date(v.effectiveTo).toISOString().slice(0, 10)}` : ''}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      {/* formatCurrencyValue kept available for future amount formatting */}
      <span style={{ display: 'none' }}>{formatCurrencyValue(0)}</span>
    </div>
  );
}
