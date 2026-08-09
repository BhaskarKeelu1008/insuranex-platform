import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  StatusBadge,
  TextInput,
  TextSelect,
  useToast,
} from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type TemplateRow = {
  id: string;
  tenantId: string | null;
  code: string;
  nameKey: string;
  lobCode: string;
  status: string;
};

type LobRow = {
  id: string;
  code: string;
  nameKey: string;
};

export function TemplatesPage() {
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState<TemplateRow[]>([]);
  const [lobs, setLobs] = useState<LobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [newProductCode, setNewProductCode] = useState('');
  const [lobId, setLobId] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [templates, lobList] = await Promise.all([
        apiFetch<{ items: TemplateRow[] }>('/insurance/templates'),
        apiFetch<{ items: LobRow[] }>('/insurance/lobs'),
      ]);
      setItems(templates.items);
      setLobs(lobList.items);
      setLobId((prev) => prev || lobList.items[0]?.id || '');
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

  async function cloneTemplate(event: FormEvent) {
    event.preventDefault();
    if (!cloningId || !newProductCode.trim() || !lobId) return;
    setSaving(true);
    try {
      const product = await apiFetch<{ id: string }>('/insurance/templates/' + cloningId + '/clone', {
        method: 'POST',
        body: JSON.stringify({
          newProductCode: newProductCode.trim(),
          lobId,
        }),
      });
      toast.push(t('insurance.cloned'), 'success');
      setCloningId(null);
      setNewProductCode('');
      navigate(`/insurance/products/${product.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('insurance.templates.title')}
        description={t('insurance.templates.description')}
        breadcrumbs={[
          { label: t('nav.insurance') },
          { label: t('nav.templates') },
        ]}
      />

      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {cloningId && hasPermission('INSURANCE_TEMPLATE:CLONE') ? (
        <Card header={<h2 className="inx-card-title">{t('insurance.templates.clone')}</h2>}>
          <form
            onSubmit={(e) => void cloneTemplate(e)}
            style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}
          >
            <TextInput
              label={t('common.code')}
              value={newProductCode}
              onChange={(e) => setNewProductCode(e.target.value)}
              required
            />
            <TextSelect label={t('nav.lobs')} value={lobId} onChange={(e) => setLobId(e.target.value)} required>
              {lobs.map((lob) => (
                <option key={lob.id} value={lob.id}>
                  {t(lob.nameKey)} ({lob.code})
                </option>
              ))}
            </TextSelect>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.5rem' }}>
              <Button type="submit" loading={saving}>
                {t('insurance.templates.clone')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setCloningId(null)}>
                {t('common.close')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <div style={{ marginTop: '1.25rem' }}>
        <DataTable
          loading={loading}
          rows={items}
          empty={<EmptyState title={t('insurance.templates.title')} />}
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
              key: 'lob',
              header: t('nav.lobs'),
              render: (row) => row.lobCode,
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
            {
              key: 'actions',
              header: t('common.actions'),
              render: (row) =>
                hasPermission('INSURANCE_TEMPLATE:CLONE') ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setCloningId(row.id);
                      setNewProductCode(`${row.code}_CLONE`);
                    }}
                  >
                    {t('insurance.templates.clone')}
                  </Button>
                ) : null,
            },
          ]}
        />
      </div>
    </div>
  );
}
