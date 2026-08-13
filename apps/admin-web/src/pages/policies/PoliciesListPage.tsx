import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Alert, Button, DataTable, EmptyState, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type PolicyRow = {
  id: string;
  policyNumber: string;
  customerDisplayName: string;
  currencyCode: string;
  status: string;
  totalPayable: string;
  effectiveFrom: string;
  effectiveTo: string | null;
};

export function PoliciesListPage() {
  const { t, formatCurrencyValue } = useExperience();
  const navigate = useNavigate();
  const [items, setItems] = useState<PolicyRow[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
      const res = await apiFetch<{ items: PolicyRow[] }>(`/policies${query}`);
      setItems(res.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [q, t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <StudioPageHeader
        icon={<ShieldCheck />}
        title={t('policies.title')}
        description={t('policies.description')}
        breadcrumbs={[{ label: t('nav.policies') }]}
        actions={
          <Button variant="secondary" onClick={() => navigate('/quotes')}>
            {t('nav.quotes')}
          </Button>
        }
      />

      <div style={{ marginBottom: '1rem', display: 'flex', gap: 8 }}>
        <input
          className="inx-input"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('policies.search')}
          aria-label={t('policies.search')}
          style={{ width: 'auto', minWidth: 280 }}
        />
        <Button variant="secondary" onClick={() => void load()}>
          {t('common.search')}
        </Button>
      </div>

      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <DataTable
        loading={loading}
        rows={items}
        empty={<EmptyState title={t('policies.emptyTitle')} description={t('policies.emptyDescription')} />}
        columns={[
          {
            key: 'policyNumber',
            header: t('policies.number'),
            render: (row) => <Link to={`/policies/${row.id}`}>{row.policyNumber}</Link>,
          },
          {
            key: 'customer',
            header: t('policies.customer'),
            render: (row) => row.customerDisplayName,
          },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'dates',
            header: t('policies.effectiveFrom'),
            render: (row) => new Date(row.effectiveFrom).toISOString().slice(0, 10),
          },
          {
            key: 'currency',
            header: t('quotes.currency'),
            render: (row) => row.currencyCode,
          },
          {
            key: 'total',
            header: t('quotes.premium.total_payable'),
            render: (row) => formatCurrencyValue(Number(row.totalPayable || 0)),
          },
        ]}
      />
    </div>
  );
}
