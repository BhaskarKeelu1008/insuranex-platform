import { useEffect, useMemo, useState } from 'react';
import { Alert, Card, DataTable, EmptyState, TextInput } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { StudioPageHeader } from '../components/StudioPageHeader';

type PermissionRow = {
  id: string;
  resource: string;
  action: string;
  description: string;
};

export function PermissionsPage() {
  const [items, setItems] = useState<PermissionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void apiFetch<{ items: PermissionRow[] }>('/permissions')
      .then((result) => setItems(result.items))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, []);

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
        title="Permissions"
        description="Platform permission catalog (read-only)"
        breadcrumbs={[{ label: 'Security' }, { label: 'Permissions' }]}
      />
      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      <Card>
        <TextInput
          label="Search"
          placeholder="Filter by resource, action, or description"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </Card>

      <div style={{ marginTop: '1.25rem' }}>
        <DataTable
          loading={loading}
          rows={filtered}
          empty={<EmptyState title="No permissions match" description="Try a different search term." />}
          columns={[
            {
              key: 'code',
              header: 'Code',
              render: (p) => (
                <code>
                  {p.resource}:{p.action}
                </code>
              ),
            },
            { key: 'resource', header: 'Resource', render: (p) => p.resource },
            { key: 'description', header: 'Description', render: (p) => p.description },
          ]}
        />
      </div>
    </div>
  );
}
