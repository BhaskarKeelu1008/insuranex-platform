import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Alert, Badge, Button, Card, DataTable, EmptyState, StatusBadge, TextInput, useToast } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type RiskRow = {
  id: string;
  tenantId: string | null;
  code: string;
  nameKey: string;
  status: string;
};

export function RisksPage() {
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const [items, setItems] = useState<RiskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [nameKey, setNameKey] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiFetch<{ items: RiskRow[] }>('/insurance/risk-types');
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
      setNameKey(`risk.${code.trim().toLowerCase()}`);
    }
  }, [code]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    try {
      await apiFetch('/insurance/risk-types', {
        method: 'POST',
        body: JSON.stringify({ code: code.trim(), nameKey: nameKey.trim() }),
      });
      setCode('');
      setNameKey('');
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
        icon={<AlertTriangle />}
        title={t('insurance.risks.title')}
        description={t('insurance.risks.description')}
        breadcrumbs={[
          { label: t('nav.insurance') },
          { label: t('nav.risks') },
        ]}
      />

      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {hasPermission('INSURANCE_RISK:CREATE') ? (
        <Card header={<h2 className="inx-card-title">{t('insurance.risks.create')}</h2>}>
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
            <div style={{ gridColumn: '1 / -1' }}>
              <Button type="submit" loading={creating}>
                {t('insurance.risks.create')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <div style={{ marginTop: '1.25rem' }}>
        <DataTable
          loading={loading}
          rows={items}
          empty={<EmptyState title={t('insurance.risks.emptyTitle')} />}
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
