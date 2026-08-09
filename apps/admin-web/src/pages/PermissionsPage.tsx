import { useEffect, useMemo, useState } from 'react';
import { Alert, Card, DataTable, EmptyState, TextInput } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { StudioPageHeader } from '../components/StudioPageHeader';
import { useExperience } from '../experience/ExperienceContext';

type PermissionRow = {
  id: string;
  resource: string;
  action: string;
  description: string;
};

export function PermissionsPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<PermissionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void apiFetch<{ items: PermissionRow[] }>('/permissions')
      .then((result) => setItems(result.items))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : t('error.loadFailed')))
      .finally(() => setLoading(false));
  }, [t]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(
      (p) =>
        p.resource.toLowerCase().includes(needle) ||
        p.action.toLowerCase().includes(needle) ||
        p.description.toLowerCase().includes(needle),
    );
  }, [items, q]);

  return (
    <div>
      <StudioPageHeader
        title={t('permissions.title')}
        description={t('permissions.description')}
        breadcrumbs={[{ label: t('nav.security') }, { label: t('permissions.title') }]}
      />
      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      <Card>
        <TextInput
          label={t('common.search')}
          placeholder={t('permissions.search')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </Card>

      <div style={{ marginTop: '1.25rem' }}>
        <DataTable
          loading={loading}
          rows={filtered}
          empty={<EmptyState title={t('permissions.emptyTitle')} description={t('permissions.emptyDescription')} />}
          columns={[
            {
              key: 'code',
              header: t('common.code'),
              render: (p) => (
                <code>
                  {p.resource}:{p.action}
                </code>
              ),
            },
            { key: 'resource', header: t('permissions.resource'), render: (p) => p.resource },
            { key: 'description', header: t('common.description'), render: (p) => p.description },
          ]}
        />
      </div>
    </div>
  );
}
