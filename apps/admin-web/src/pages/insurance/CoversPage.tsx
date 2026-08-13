import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, ShieldCheck } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  MetricCard,
  StatusBadge,
  TextInput,
  useToast,
} from '@insuranex/ui';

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
  const [showCreate, setShowCreate] = useState(false);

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

  const stats = useMemo(() => {
    const active = items.filter((i) => i.status === 'ACTIVE').length;
    const platform = items.filter((i) => i.tenantId == null).length;
    const tenant = items.filter((i) => i.tenantId != null).length;
    return { total: items.length, active, platform, tenant };
  }, [items]);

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
      setShowCreate(false);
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
        icon={<ShieldCheck />}
        title={t('insurance.covers.title')}
        description={t('insurance.covers.description')}
        breadcrumbs={[{ label: t('nav.insurance') }, { label: t('nav.covers') }]}
        actions={
          hasPermission('INSURANCE_COVER:CREATE') ? (
            <Button leftIcon={<Plus size={16} />} onClick={() => setShowCreate((v) => !v)}>
              {t('insurance.covers.create')}
            </Button>
          ) : null
        }
      />

      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <div className="inx-kpi-grid">
        <MetricCard label={t('insurance.covers.title')} value={stats.total} tone="accent" />
        <MetricCard label={t('common.status')} value={stats.active} hint="ACTIVE" tone="success" />
        <MetricCard label={t('nav.platform')} value={stats.platform} tone="info" />
        <MetricCard label={t('dashboard.tenantScoped')} value={stats.tenant} tone="purple" />
      </div>

      {showCreate && hasPermission('INSURANCE_COVER:CREATE') ? (
        <Card
          variant="accent"
          header={<h2 className="inx-card-title">{t('insurance.covers.create')}</h2>}
          style={{ marginBottom: '1.25rem' }}
        >
          <form
            onSubmit={(e) => void onCreate(e)}
            style={{
              display: 'grid',
              gap: '0.85rem',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            }}
          >
            <TextInput
              label={t('common.code')}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              placeholder="ACCIDENTAL_DAMAGE"
            />
            <TextInput
              label={t('common.name')}
              value={nameKey}
              onChange={(e) => setNameKey(e.target.value)}
              required
              placeholder="cover.accidental_damage"
            />
            <TextInput
              label={t('config.scope')}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="GENERAL"
            />
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.5rem' }}>
              <Button type="submit" loading={creating}>
                {t('insurance.covers.create')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState
            title={t('insurance.covers.emptyTitle')}
            description={t('insurance.covers.description')}
          />
        }
        columns={[
          {
            key: 'code',
            header: t('common.code'),
            render: (row) => <span className="inx-code">{row.code}</span>,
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
  );
}
