import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, DataTable, EmptyState, TextInput, TextSelect, useToast } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StudioPageHeader } from '../components/StudioPageHeader';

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
      setError(err instanceof Error ? err.message : 'Failed to load fields');
    } finally {
      setLoading(false);
    }
  }, []);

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
      toast.push('Field created.', 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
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
        title="Field Library"
        description="Reusable field definitions — technical type vs semantic type"
        breadcrumbs={[{ label: 'Configuration', to: '/configuration/items' }, { label: 'Field Library' }]}
      />
      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      <Card>
        <TextInput label="Search" placeholder="Code, label, or semantic type" value={q} onChange={(e) => setQ(e.target.value)} />
      </Card>

      {hasPermission('FIELD:CREATE') ? (
        <Card header={<h2 className="inx-card-title">Create field</h2>} style={{ marginTop: '1rem' }}>
          <form onSubmit={(e) => void onCreate(e)} style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
            <TextInput label="Code" value={code} onChange={(e) => setCode(e.target.value)} required />
            <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <TextInput label="Label" value={label} onChange={(e) => setLabel(e.target.value)} required />
            <TextSelect label="Technical type" value={technicalType} onChange={(e) => setTechnicalType(e.target.value)}>
              <option value="TEXT">TEXT</option>
              <option value="TEXTAREA">TEXTAREA</option>
              <option value="NUMBER">NUMBER</option>
              <option value="DATE">DATE</option>
              <option value="CURRENCY">CURRENCY</option>
              <option value="BOOLEAN">BOOLEAN</option>
              <option value="SELECT">SELECT</option>
            </TextSelect>
            <TextInput
              label="Semantic type"
              value={semanticType}
              onChange={(e) => setSemanticType(e.target.value.toUpperCase())}
              required
            />
            <div style={{ alignSelf: 'end' }}>
              <Button type="submit">Create field</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <div style={{ marginTop: '1.25rem' }}>
        <DataTable
          loading={loading}
          rows={filtered}
          empty={<EmptyState title="No fields yet" description="Create reusable fields for dynamic forms." />}
          columns={[
            { key: 'code', header: 'Code', render: (f) => <code>{f.code}</code> },
            { key: 'label', header: 'Label', render: (f) => f.label },
            { key: 'technical', header: 'Technical', render: (f) => f.technicalType },
            { key: 'semantic', header: 'Semantic', render: (f) => f.semanticType },
            { key: 'tier', header: 'Tier', render: (f) => f.libraryTier },
          ]}
        />
      </div>
    </div>
  );
}
