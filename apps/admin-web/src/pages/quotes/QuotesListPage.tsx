import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileText, Plus } from 'lucide-react';
import { Alert, Button, DataTable, EmptyState, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type QuoteRow = {
  id: string;
  quoteNumber: string;
  customerDisplayName: string;
  currencyCode: string;
  status: string;
  totalPayable: string;
  productId: string;
};

export function QuotesListPage() {
  const { hasPermission } = useAuth();
  const { t, formatCurrencyValue } = useExperience();
  const navigate = useNavigate();
  const [items, setItems] = useState<QuoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: QuoteRow[] }>('/quotes');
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
        icon={<FileText />}
        title={t('quotes.title')}
        description={t('quotes.description')}
        breadcrumbs={[{ label: t('nav.quotes') }]}
        actions={
          hasPermission('QUOTE:CREATE') ? (
            <Button leftIcon={<Plus size={16} />} onClick={() => navigate('/quotes/new')}>
              {t('quotes.create')}
            </Button>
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
          <EmptyState title={t('quotes.emptyTitle')} description={t('quotes.emptyDescription')} />
        }
        columns={[
          {
            key: 'quoteNumber',
            header: t('quotes.number'),
            render: (row) => <Link to={`/quotes/${row.id}`}>{row.quoteNumber}</Link>,
          },
          {
            key: 'customer',
            header: t('quotes.customer'),
            render: (row) => row.customerDisplayName,
          },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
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
