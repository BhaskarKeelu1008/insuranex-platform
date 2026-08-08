import { type FormEvent, useEffect, useState } from 'react';
import { Alert, Button, Card, ConfirmDialog, DataTable, EmptyState, StatusBadge, TextInput, useToast } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StudioPageHeader } from '../components/StudioPageHeader';

type UserRow = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
};

export function UsersPage() {
  const { hasPermission } = useAuth();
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
      setError(err instanceof Error ? err.message : 'Failed to load users');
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
      toast.push('User created successfully.', 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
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
    toast.push(confirm.action === 'suspend' ? 'User suspended.' : 'User activated.', 'success');
    setConfirm(null);
    await load();
  }

  return (
    <div>
      <StudioPageHeader
        title="Users"
        description="Tenant-scoped identity administration"
        breadcrumbs={[
          { label: 'Security', to: '/security/users' },
          { label: 'Users' },
        ]}
      />

      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      {hasPermission('USER:CREATE') ? (
        <Card header={<h2 className="inx-card-title">Create user</h2>}>
          <form onSubmit={(e) => void onCreate(e)} style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <TextInput label="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
            <TextInput label="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
            <TextInput label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <TextInput label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <div style={{ gridColumn: '1 / -1' }}>
              <Button type="submit" loading={creating}>Create user</Button>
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
              title="No users yet"
              description="Invite your first administrator or operator for this tenant."
            />
          }
          columns={[
            {
              key: 'name',
              header: 'Name',
              render: (u) => `${u.firstName} ${u.lastName}`,
            },
            { key: 'email', header: 'Email', render: (u) => u.email },
            { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.status} /> },
            {
              key: 'actions',
              header: 'Actions',
              render: (u) => (
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  {hasPermission('USER:DELETE') && u.status === 'ACTIVE' ? (
                    <Button size="sm" variant="danger" onClick={() => setConfirm({ id: u.id, action: 'suspend' })}>
                      Suspend
                    </Button>
                  ) : null}
                  {hasPermission('USER:EDIT') && u.status === 'SUSPENDED' ? (
                    <Button size="sm" variant="secondary" onClick={() => setConfirm({ id: u.id, action: 'activate' })}>
                      Activate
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
        title={confirm?.action === 'suspend' ? 'Suspend user?' : 'Activate user?'}
        description="This updates user status within the current tenant only."
        confirmLabel={confirm?.action === 'suspend' ? 'Suspend' : 'Activate'}
        tone={confirm?.action === 'suspend' ? 'danger' : 'primary'}
        onClose={() => setConfirm(null)}
        onConfirm={() => void runConfirm()}
      />
    </div>
  );
}
