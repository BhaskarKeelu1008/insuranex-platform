import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, DataTable, EmptyState, StatusBadge, TextInput, useToast } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type CoverRow = {
  id: string;
  tenantId: string | null;
  code: string;
  nameKey: string;
  category: string;
  status: string;
};

export function CoversPage() {
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const [items, setItems] = useState<CoverRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [nameKey, setNameKey] = useState('');
  const [category, setCategory] = useState('GENERAL');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiFetch<{ items: CoverRow[] }>('/insurance/covers');
      setItems(result.items);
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

  useEffect(() => {
    if (code.trim()) {
      setNameKey(`cover.${code.trim().toLowerCase()}`);
    }
  }, [code]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    try {
      await apiFetch('/insurance/covers', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim(),
          nameKey: nameKey.trim(),
          category: category.trim() || 'GENERAL',
        }),
      });
      setCode('');
      setNameKey('');
      setCategory('GENERAL');
      toast.push(t('insurance.created'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('insurance.covers.title')}
        description={t('insurance.covers.description')}
        breadcrumbs={[
          { label: t('nav.insurance') },
          { label: t('nav.covers') },
        ]}
      />

      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {hasPermission('INSURANCE_COVER:CREATE') ? (
        <Card header={<h2 className="inx-card-title">{t('insurance.covers.create')}</h2>}>
          <form
            onSubmit={(e) => void onCreate(e)}
            style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}
          >
            <TextInput
              label={t('common.code')}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            <TextInput
              label={t('common.name')}
              value={nameKey}
              onChange={(e) => setNameKey(e.target.value)}
              required
            />
            <TextInput
              label={t('config.scope')}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
            <div style={{ gridColumn: '1 / -1' }}>
              <Button type="submit" loading={creating}>
                {t('insurance.covers.create')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <div style={{ marginTop: '1.25rem' }}>
        <DataTable
          loading={loading}
          rows={items}
          empty={<EmptyState title={t('insurance.covers.emptyTitle')} />}
          columns={[
            {
              key: 'code',
              header: t('common.code'),
              render: (row) => <code>{row.code}</code>,
            },
            {
              key: 'name',
              header: t('common.name'),
              render: (row) => t(row.nameKey),
            },
            {
              key: 'scope',
              header: t('config.scope'),
              render: (row) =>
                row.tenantId == null ? (
                  <Badge tone="info">{t('nav.platform')}</Badge>
                ) : (
                  <Badge tone="accent">{t('dashboard.tenantScoped')}</Badge>
                ),
            },
            {
              key: 'status',
              header: t('common.status'),
              render: (row) => <StatusBadge status={row.status} />,
            },
          ]}
        />
      </div>
    </div>
  );
}
