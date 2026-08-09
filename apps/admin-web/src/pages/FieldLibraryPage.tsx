import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, DataTable, EmptyState, TextInput, TextSelect, useToast } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StudioPageHeader } from '../components/StudioPageHeader';
import { useExperience } from '../experience/ExperienceContext';

type FieldRow = {
  id: string;
  code: string;
  name: string;
  label: string;
  technicalType: string;
  semanticType: string;
  libraryTier: string;
};

export function FieldLibraryPage() {
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const [items, setItems] = useState<FieldRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [code, setCode] = useState('example.customer.name');
  const [name, setName] = useState('Customer Name');
  const [label, setLabel] = useState('Customer Name');
  const [technicalType, setTechnicalType] = useState('TEXT');
  const [semanticType, setSemanticType] = useState('PERSON_NAME');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiFetch<{ items: FieldRow[] }>('/fields');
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

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    try {
      await apiFetch('/fields', {
        method: 'POST',
        body: JSON.stringify({
          code,
          name,
          label,
          technicalType,
          semanticType,
          libraryTier: 'TENANT',
        }),
      });
      toast.push(t('fields.created'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  }

  const filtered = items.filter((f) => {
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return (
      f.code.toLowerCase().includes(needle) ||
      f.label.toLowerCase().includes(needle) ||
      f.semanticType.toLowerCase().includes(needle)
    );
  });

  return (
    <div>
      <StudioPageHeader
        title={t('fields.title')}
        description={t('fields.description')}
        breadcrumbs={[{ label: t('nav.configuration'), to: '/configuration/items' }, { label: t('fields.title') }]}
      />
      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      <Card>
        <TextInput label={t('common.search')} placeholder={t('fields.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </Card>

      {hasPermission('FIELD:CREATE') ? (
        <Card header={<h2 className="inx-card-title">{t('fields.create')}</h2>} style={{ marginTop: '1rem' }}>
          <form onSubmit={(e) => void onCreate(e)} style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
            <TextInput label={t('common.code')} value={code} onChange={(e) => setCode(e.target.value)} required />
            <TextInput label={t('common.name')} value={name} onChange={(e) => setName(e.target.value)} required />
            <TextInput label={t('fields.label')} value={label} onChange={(e) => setLabel(e.target.value)} required />
            <TextSelect label={t('fields.technicalType')} value={technicalType} onChange={(e) => setTechnicalType(e.target.value)}>
              <option value="TEXT">TEXT</option>
              <option value="TEXTAREA">TEXTAREA</option>
              <option value="NUMBER">NUMBER</option>
              <option value="DATE">DATE</option>
              <option value="CURRENCY">CURRENCY</option>
              <option value="BOOLEAN">BOOLEAN</option>
              <option value="SELECT">SELECT</option>
            </TextSelect>
            <TextInput
              label={t('fields.semanticType')}
              value={semanticType}
              onChange={(e) => setSemanticType(e.target.value.toUpperCase())}
              required
            />
            <div style={{ alignSelf: 'end' }}>
              <Button type="submit">{t('fields.create')}</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <div style={{ marginTop: '1.25rem' }}>
        <DataTable
          loading={loading}
          rows={filtered}
          empty={<EmptyState title={t('fields.emptyTitle')} description={t('fields.emptyDescription')} />}
          columns={[
            { key: 'code', header: t('common.code'), render: (f) => <code>{f.code}</code> },
            { key: 'label', header: t('fields.label'), render: (f) => f.label },
            { key: 'technical', header: t('fields.technicalType'), render: (f) => f.technicalType },
            { key: 'semantic', header: t('fields.semanticType'), render: (f) => f.semanticType },
            { key: 'tier', header: t('fields.tier'), render: (f) => f.libraryTier },
          ]}
        />
      </div>
    </div>
  );
}
