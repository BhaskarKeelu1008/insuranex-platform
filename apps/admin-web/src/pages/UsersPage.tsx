import { type FormEvent, useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { Alert, Button, Card, ConfirmDialog, DataTable, EmptyState, StatusBadge, TextInput, useToast } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StudioPageHeader } from '../components/StudioPageHeader';
import { useExperience } from '../experience/ExperienceContext';

type UserRow = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
};

export function UsersPage() {
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const [items, setItems] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<{ id: string; action: 'suspend' | 'activate' } | null>(null);

  async function load() {
    setLoading(true);
    try {
      const result = await apiFetch<{ items: UserRow[] }>('/users');
      setItems(result.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('users.loadFailed'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    try {
      await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({ email, password, firstName, lastName }),
      });
      setEmail('');
      setPassword('');
      setFirstName('');
      setLastName('');
      toast.push(t('users.created'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setCreating(false);
    }
  }

  async function runConfirm() {
    if (!confirm) return;
    const path =
      confirm.action === 'suspend'
        ? `/users/${confirm.id}/suspend`
        : `/users/${confirm.id}/activate`;
    await apiFetch(path, { method: 'POST' });
    toast.push(confirm.action === 'suspend' ? t('users.suspended') : t('users.activated'), 'success');
    setConfirm(null);
    await load();
  }

  return (
    <div>
      <StudioPageHeader
        icon={<Users />}
        title={t('users.title')}
        description={t('users.description')}
        breadcrumbs={[
          { label: t('nav.security'), to: '/security/users' },
          { label: t('users.title') },
        ]}
      />

      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      {hasPermission('USER:CREATE') ? (
        <Card header={<h2 className="inx-card-title">{t('users.create')}</h2>}>
          <form onSubmit={(e) => void onCreate(e)} style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <TextInput label={t('users.firstName')} value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
            <TextInput label={t('users.lastName')} value={lastName} onChange={(e) => setLastName(e.target.value)} required />
            <TextInput label={t('common.email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <TextInput label={t('common.password')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <div style={{ gridColumn: '1 / -1' }}>
              <Button type="submit" loading={creating}>{t('users.create')}</Button>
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
              title={t('users.emptyTitle')}
              description={t('users.emptyDescription')}
            />
          }
          columns={[
            {
              key: 'name',
              header: t('common.name'),
              render: (u) => `${u.firstName} ${u.lastName}`,
            },
            { key: 'email', header: t('common.email'), render: (u) => u.email },
            { key: 'status', header: t('common.status'), render: (u) => <StatusBadge status={u.status} /> },
            {
              key: 'actions',
              header: t('common.actions'),
              render: (u) => (
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  {hasPermission('USER:DELETE') && u.status === 'ACTIVE' ? (
                    <Button size="sm" variant="danger" onClick={() => setConfirm({ id: u.id, action: 'suspend' })}>
                      {t('users.suspend')}
                    </Button>
                  ) : null}
                  {hasPermission('USER:EDIT') && u.status === 'SUSPENDED' ? (
                    <Button size="sm" variant="secondary" onClick={() => setConfirm({ id: u.id, action: 'activate' })}>
                      {t('users.activate')}
                    </Button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.action === 'suspend' ? t('users.suspendConfirmTitle') : t('users.activateConfirmTitle')}
        description={t('users.confirmBody')}
        confirmLabel={confirm?.action === 'suspend' ? t('users.suspend') : t('users.activate')}
        tone={confirm?.action === 'suspend' ? 'danger' : 'primary'}
        onClose={() => setConfirm(null)}
        onConfirm={() => void runConfirm()}
      />
    </div>
  );
}
