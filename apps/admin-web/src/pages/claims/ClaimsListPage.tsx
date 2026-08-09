import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Button, DataTable, EmptyState, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type ClaimRow = {
  id: string;
  claimNumber: string;
  policyId: string;
  claimantDisplayName: string;
  productCode: string | null;
  status: string;
  lossDate: string;
  estimatedLoss: string;
  currentReserve: string;
  currencyCode: string;
  assignedHandlerId: string | null;
};

export function ClaimsListPage() {
  const { t, formatCurrencyValue } = useExperience();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<ClaimRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: ClaimRow[] }>('/claims');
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
        title={t('claims.title')}
        description={t('claims.description')}
        breadcrumbs={[{ label: t('nav.claims') }]}
        actions={
          hasPermission('CLAIM:CREATE') ? (
            <Button onClick={() => navigate('/claims/new')}>{t('claims.new')}</Button>
          ) : null
        }
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState
            title={t('claims.emptyTitle')}
            description={t('claims.emptyDescription')}
            action={
              hasPermission('CLAIM:CREATE') ? (
                <Button onClick={() => navigate('/claims/new')}>{t('claims.new')}</Button>
              ) : null
            }
          />
        }
        columns={[
          {
            key: 'number',
            header: t('claims.number'),
            render: (row) => (
              <Link to={`/claims/${row.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                <code>{row.claimNumber}</code>
              </Link>
            ),
          },
          { key: 'customer', header: t('policies.customer'), render: (row) => row.claimantDisplayName },
          { key: 'product', header: t('nav.products'), render: (row) => row.productCode ?? '—' },
          {
            key: 'lossDate',
            header: t('claims.lossDate'),
            render: (row) => new Date(row.lossDate).toISOString().slice(0, 10),
          },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'estimated',
            header: t('claims.estimatedLoss'),
            render: (row) => `${formatCurrencyValue(Number(row.estimatedLoss))} ${row.currencyCode}`,
          },
          {
            key: 'reserve',
            header: t('claims.reserve'),
            render: (row) => `${formatCurrencyValue(Number(row.currentReserve))} ${row.currencyCode}`,
          },
        ]}
      />
    </div>
  );
}
