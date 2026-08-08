import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, DataTable, EmptyState, StatusBadge, TextInput, useToast } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StudioPageHeader } from '../components/StudioPageHeader';
import { useExperience } from '../experience/ExperienceContext';

type FormItem = {
  id: string;
  code: string;
  name: string;
  latestVersion?: { versionNumber: number; status: string };
  publishedVersion?: { versionNumber: number; status: string };
};

export function FormsListPage() {
  const { t } = useExperience();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<FormItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('example.custom.form');
  const [name, setName] = useState('Custom Example Form');

  async function load() {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: FormItem[] }>('/forms');
      setItems(res.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load forms');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createForm() {
    try {
      const res = await apiFetch<{ success: boolean; message: string }>('/forms', {
        method: 'POST',
        body: JSON.stringify({
          code,
          name,
          schema: {
            schemaVersion: 1,
            sections: [
              {
                code: 'main',
                labelKey: 'form.example.customer.section.main',
                order: 1,
                fields: [],
              },
            ],
          },
        }),
      });
      toast.push(res.message || 'Form created.', 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('nav.forms') === 'nav.forms' ? 'Forms' : t('nav.forms')}
        description="Build and publish dynamic forms using the shared form engine"
        breadcrumbs={[{ label: 'Configuration' }, { label: 'Forms' }]}
        actions={
          hasPermission('FORM:CREATE') ? (
            <Button onClick={() => void createForm()}>Create form</Button>
          ) : null
        }
      />
      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      {hasPermission('FORM:CREATE') ? (
        <Card header={<h2 className="inx-card-title">New form</h2>}>
          <div style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <TextInput label="Code" value={code} onChange={(e) => setCode(e.target.value)} />
            <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        </Card>
      ) : null}

      <div style={{ marginTop: '1.25rem' }}>
        <DataTable
          loading={loading}
          rows={items}
          empty={
            <EmptyState
              title="No forms yet"
              description="Create your first form to start building dynamic experiences."
              action={
                hasPermission('FORM:CREATE') ? (
                  <Button onClick={() => void createForm()}>Create Form</Button>
                ) : null
              }
            />
          }
          columns={[
            {
              key: 'code',
              header: 'Code',
              render: (item) => (
                <Link to={`/forms/${item.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                  <code>{item.code}</code>
                </Link>
              ),
            },
            { key: 'name', header: 'Name', render: (item) => item.name },
            {
              key: 'draft',
              header: 'Latest',
              render: (item) =>
                item.latestVersion ? (
                  <>
                    v{item.latestVersion.versionNumber}{' '}
                    <StatusBadge status={item.latestVersion.status} />
                  </>
                ) : (
                  '—'
                ),
            },
            {
              key: 'published',
              header: 'Published',
              render: (item) =>
                item.publishedVersion ? `v${item.publishedVersion.versionNumber}` : '—',
            },
          ]}
        />
      </div>
    </div>
  );
}
