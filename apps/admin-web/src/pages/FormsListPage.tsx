import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormInput } from 'lucide-react';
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
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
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
      toast.push(res.message || t('form.created'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  }

  return (
    <div>
      <StudioPageHeader
        icon={<FormInput />}
        title={t('forms.title')}
        description={t('forms.description')}
        breadcrumbs={[{ label: t('nav.configuration') }, { label: t('forms.title') }]}
        actions={
          hasPermission('FORM:CREATE') ? (
            <Button onClick={() => void createForm()}>{t('forms.create')}</Button>
          ) : null
        }
      />
      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      {hasPermission('FORM:CREATE') ? (
        <Card header={<h2 className="inx-card-title">{t('forms.newForm')}</h2>}>
          <div style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <TextInput label={t('common.code')} value={code} onChange={(e) => setCode(e.target.value)} />
            <TextInput label={t('common.name')} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        </Card>
      ) : null}

      <div style={{ marginTop: '1.25rem' }}>
        <DataTable
          loading={loading}
          rows={items}
          empty={
            <EmptyState
              title={t('forms.emptyTitle')}
              description={t('forms.emptyDescription')}
              action={
                hasPermission('FORM:CREATE') ? (
                  <Button onClick={() => void createForm()}>{t('forms.create')}</Button>
                ) : null
              }
            />
          }
          columns={[
            {
              key: 'code',
              header: t('common.code'),
              render: (item) => (
                <Link to={`/forms/${item.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                  <code>{item.code}</code>
                </Link>
              ),
            },
            { key: 'name', header: t('common.name'), render: (item) => item.name },
            {
              key: 'draft',
              header: t('forms.latest'),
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
              header: t('common.published'),
              render: (item) =>
                item.publishedVersion ? `v${item.publishedVersion.versionNumber}` : '—',
            },
          ]}
        />
      </div>
    </div>
  );
}
