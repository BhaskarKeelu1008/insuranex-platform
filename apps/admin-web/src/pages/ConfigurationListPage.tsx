import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, DataTable, EmptyState, StatusBadge, TextInput, TextSelect, useToast } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StudioPageHeader } from '../components/StudioPageHeader';

type ConfigItem = {
  id: string;
  code: string;
  name: string;
  componentType: string;
  scope: string;
  latestVersion?: { id: string; versionNumber: number; status: string };
};

export function ConfigurationListPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<ConfigItem[]>([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('example.config.item');
  const [name, setName] = useState('Example Configuration');
  const [componentType, setComponentType] = useState('GENERIC');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = q ? `?q=${encodeURIComponent(q)}` : '';
      const result = await apiFetch<{ items: ConfigItem[] }>(`/configuration${query}`);
      setItems(result.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    try {
      await apiFetch('/configuration', {
        method: 'POST',
        body: JSON.stringify({ code, name, componentType, scope: 'TENANT', payload: {} }),
      });
      toast.push('Configuration created.', 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  return (
    <div>
      <StudioPageHeader
        title="Configuration Items"
        description="Versioned configuration registry for your tenant"
        breadcrumbs={[{ label: 'Configuration' }, { label: 'Items' }]}
      />
      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      <Card>
        <TextInput
          label="Search"
          placeholder="Search code or name"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </Card>

      {hasPermission('CONFIGURATION:CREATE') ? (
        <Card header={<h2 className="inx-card-title">Create configuration</h2>} style={{ marginTop: '1rem' }}>
          <form
            onSubmit={(e) => void onCreate(e)}
            style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}
          >
            <TextInput label="Code" value={code} onChange={(e) => setCode(e.target.value)} required />
            <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <TextSelect label="Type" value={componentType} onChange={(e) => setComponentType(e.target.value)}>
              <option value="GENERIC">GENERIC</option>
              <option value="MODULE">MODULE</option>
              <option value="MENU">MENU</option>
              <option value="SCREEN">SCREEN</option>
            </TextSelect>
            <div style={{ alignSelf: 'end' }}>
              <Button type="submit">Create</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <div style={{ marginTop: '1.25rem' }}>
        <DataTable
          loading={loading}
          rows={items}
          empty={
            <EmptyState
              title="No configuration items"
              description="Create your first configuration artifact to begin versioning."
            />
          }
          columns={[
            {
              key: 'code',
              header: 'Code',
              render: (item) => (
                <Link to={`/configuration/items/${item.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                  <code>{item.code}</code>
                </Link>
              ),
            },
            { key: 'name', header: 'Name', render: (item) => item.name },
            { key: 'type', header: 'Type', render: (item) => item.componentType },
            {
              key: 'version',
              header: 'Version',
              render: (item) => (item.latestVersion ? `v${item.latestVersion.versionNumber}` : '—'),
            },
            {
              key: 'status',
              header: 'Status',
              render: (item) =>
                item.latestVersion ? <StatusBadge status={item.latestVersion.status} /> : '—',
            },
          ]}
        />
      </div>
    </div>
  );
}
