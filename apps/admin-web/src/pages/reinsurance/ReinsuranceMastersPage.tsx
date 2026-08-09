import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, DataTable, EmptyState, TextInput } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type Reinsurer = { id: string; code: string; name: string; countryCode: string | null; status: string };
type Broker = { id: string; code: string; name: string; status: string };

export function ReinsuranceReinsurersPage() {
  const { t } = useExperience();
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<Reinsurer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: Reinsurer[] }>('/reinsurance/reinsurers');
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

  async function create() {
    try {
      await apiFetch('/reinsurance/reinsurers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, name }),
      });
      setCode('');
      setName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('ri.reinsurers.title')}
        description={t('ri.reinsurers.description')}
        breadcrumbs={[{ label: t('nav.reinsurance') }, { label: t('ri.reinsurers.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      {hasPermission('REINSURANCE:CREATE') ? (
        <Card style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 12, alignItems: 'end' }}>
            <TextInput label={t('common.code')} value={code} onChange={(e) => setCode(e.target.value)} />
            <TextInput label={t('common.name')} value={name} onChange={(e) => setName(e.target.value)} />
            <Button disabled={!code || !name} onClick={() => void create()}>
              {t('common.create')}
            </Button>
          </div>
        </Card>
      ) : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={<EmptyState title={t('ri.reinsurers.emptyTitle')} description={t('ri.reinsurers.emptyDescription')} />}
        columns={[
          { key: 'code', header: t('common.code'), render: (r) => <code>{r.code}</code> },
          { key: 'name', header: t('common.name'), render: (r) => r.name },
          { key: 'country', header: t('ri.country'), render: (r) => r.countryCode ?? '—' },
        ]}
      />
    </div>
  );
}

export function ReinsuranceBrokersPage() {
  const { t } = useExperience();
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<Broker[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: Broker[] }>('/reinsurance/brokers');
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

  async function create() {
    try {
      await apiFetch('/reinsurance/brokers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, name }),
      });
      setCode('');
      setName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('ri.brokers.title')}
        description={t('ri.brokers.description')}
        breadcrumbs={[{ label: t('nav.reinsurance') }, { label: t('ri.brokers.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      {hasPermission('REINSURANCE:CREATE') ? (
        <Card style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 12, alignItems: 'end' }}>
            <TextInput label={t('common.code')} value={code} onChange={(e) => setCode(e.target.value)} />
            <TextInput label={t('common.name')} value={name} onChange={(e) => setName(e.target.value)} />
            <Button disabled={!code || !name} onClick={() => void create()}>
              {t('common.create')}
            </Button>
          </div>
        </Card>
      ) : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={<EmptyState title={t('ri.brokers.emptyTitle')} description={t('ri.brokers.emptyDescription')} />}
        columns={[
          { key: 'code', header: t('common.code'), render: (r) => <code>{r.code}</code> },
          { key: 'name', header: t('common.name'), render: (r) => r.name },
        ]}
      />
    </div>
  );
}
