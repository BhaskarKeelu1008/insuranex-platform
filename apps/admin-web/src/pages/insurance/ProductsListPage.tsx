import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Package } from 'lucide-react';
import { Alert, Button, DataTable, EmptyState, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type LobRow = {
  id: string;
  code: string;
  nameKey: string;
};

type ProductRow = {
  id: string;
  code: string;
  nameKey: string;
  lobId: string;
  businessStatus: string;
};

export function ProductsListPage() {
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const navigate = useNavigate();
  const [items, setItems] = useState<ProductRow[]>([]);
  const [lobs, setLobs] = useState<LobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const lobById = useMemo(() => new Map(lobs.map((lob) => [lob.id, lob])), [lobs]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [products, lobList] = await Promise.all([
        apiFetch<{ items: ProductRow[] }>('/insurance/products'),
        apiFetch<{ items: LobRow[] }>('/insurance/lobs'),
      ]);
      setItems(products.items);
      setLobs(lobList.items);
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
        icon={<Package />}
        title={t('insurance.products.title')}
        description={t('insurance.products.description')}
        breadcrumbs={[
          { label: t('nav.insurance') },
          { label: t('nav.products') },
        ]}
        actions={
          hasPermission('INSURANCE_PRODUCT:CREATE') ? (
            <Button onClick={() => navigate('/insurance/products/new')}>
              {t('insurance.products.create')}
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
          <EmptyState
            title={t('insurance.products.emptyTitle')}
            description={t('insurance.products.emptyDescription')}
            action={
              hasPermission('INSURANCE_PRODUCT:CREATE') ? (
                <Button onClick={() => navigate('/insurance/products/new')}>
                  {t('insurance.products.create')}
                </Button>
              ) : null
            }
          />
        }
        columns={[
          {
            key: 'code',
            header: t('common.code'),
            render: (row) => (
              <Link to={`/insurance/products/${row.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                <code>{row.code}</code>
              </Link>
            ),
          },
          {
            key: 'name',
            header: t('common.name'),
            render: (row) => t(row.nameKey),
          },
          {
            key: 'businessStatus',
            header: t('insurance.businessStatus'),
            render: (row) => <StatusBadge status={row.businessStatus} />,
          },
          {
            key: 'lob',
            header: t('nav.lobs'),
            render: (row) => {
              const lob = lobById.get(row.lobId);
              return lob ? t(lob.nameKey) : '—';
            },
          },
          {
            key: 'actions',
            header: t('common.actions'),
            render: (row) => (
              <Button size="sm" variant="secondary" onClick={() => navigate(`/insurance/products/${row.id}`)}>
                {t('dashboard.openConfiguration')}
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
}
