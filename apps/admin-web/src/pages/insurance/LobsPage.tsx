import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { Alert, Button, Card, DataTable, EmptyState, StatusBadge, TextInput, useToast } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type LobRow = {
  id: string;
  code: string;
  nameKey: string;
  status: string;
  displayOrder: number;
};

export function LobsPage() {
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const [items, setItems] = useState<LobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [nameKey, setNameKey] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiFetch<{ items: LobRow[] }>('/insurance/lobs');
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
      setNameKey(`lob.${code.trim().toLowerCase()}`);
    }
  }, [code]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    try {
      await apiFetch('/insurance/lobs', {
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
        icon={<Shield />}
        title={t('insurance.lobs.title')}
        description={t('insurance.lobs.description')}
        breadcrumbs={[
          { label: t('nav.insurance') },
          { label: t('nav.lobs') },
        ]}
      />

      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {hasPermission('INSURANCE_LOB:CREATE') ? (
        <Card header={<h2 className="inx-card-title">{t('insurance.lobs.create')}</h2>}>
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
                {t('insurance.lobs.create')}
              </Button>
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
              title={t('insurance.lobs.emptyTitle')}
              description={t('insurance.lobs.emptyDescription')}
            />
          }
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
