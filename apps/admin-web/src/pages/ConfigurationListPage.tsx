import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, DataTable, EmptyState, StatusBadge, TextInput, TextSelect, useToast } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StudioPageHeader } from '../components/StudioPageHeader';
import { useExperience } from '../experience/ExperienceContext';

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
  const { t } = useExperience();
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
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [q, t]);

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
      toast.push(t('config.created'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('config.title')}
        description={t('config.description')}
        breadcrumbs={[{ label: t('nav.configuration') }, { label: t('nav.items') }]}
      />
      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      <Card>
        <TextInput
          label={t('common.search')}
          placeholder={t('config.search')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </Card>

      {hasPermission('CONFIGURATION:CREATE') ? (
        <Card header={<h2 className="inx-card-title">{t('config.create')}</h2>} style={{ marginTop: '1rem' }}>
          <form
            onSubmit={(e) => void onCreate(e)}
            style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}
          >
            <TextInput label={t('common.code')} value={code} onChange={(e) => setCode(e.target.value)} required />
            <TextInput label={t('common.name')} value={name} onChange={(e) => setName(e.target.value)} required />
            <TextSelect label={t('common.type')} value={componentType} onChange={(e) => setComponentType(e.target.value)}>
              <option value="GENERIC">GENERIC</option>
              <option value="MODULE">MODULE</option>
              <option value="MENU">MENU</option>
              <option value="SCREEN">SCREEN</option>
            </TextSelect>
            <div style={{ alignSelf: 'end' }}>
              <Button type="submit">{t('common.create')}</Button>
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
              title={t('config.emptyTitle')}
              description={t('config.emptyDescription')}
            />
          }
          columns={[
            {
              key: 'code',
              header: t('common.code'),
              render: (item) => (
                <Link to={`/configuration/items/${item.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                  <code>{item.code}</code>
                </Link>
              ),
            },
            { key: 'name', header: t('common.name'), render: (item) => item.name },
            { key: 'type', header: t('common.type'), render: (item) => item.componentType },
            {
              key: 'version',
              header: t('common.version'),
              render: (item) => (item.latestVersion ? `v${item.latestVersion.versionNumber}` : '—'),
            },
            {
              key: 'status',
              header: t('common.status'),
              render: (item) =>
                item.latestVersion ? <StatusBadge status={item.latestVersion.status} /> : '—',
            },
          ]}
        />
      </div>
    </div>
  );
}
