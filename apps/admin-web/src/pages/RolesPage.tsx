import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Shield } from 'lucide-react';
import { Alert, Button, Card, DataTable, EmptyState, StatusBadge, TextInput, useToast } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StudioPageHeader } from '../components/StudioPageHeader';
import { useExperience } from '../experience/ExperienceContext';

type RoleRow = {
  id: string;
  code: string;
  name: string;
  description: string;
  status: string;
};

type PermissionRow = {
  id: string;
  resource: string;
  action: string;
  description: string;
};

export function RolesPage() {
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const [items, setItems] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const roles = await apiFetch<{ items: RoleRow[] }>('/roles');
      setItems(roles.items);
      if (hasPermission('PERMISSION:VIEW')) {
        const perms = await apiFetch<{ items: PermissionRow[] }>('/permissions');
        setPermissions(perms.items);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [hasPermission, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    await apiFetch('/roles', { method: 'POST', body: JSON.stringify({ code, name }) });
    setCode('');
    setName('');
    toast.push(t('roles.created'), 'success');
    await load();
  }

  async function openRole(roleId: string) {
    setSelectedRoleId(roleId);
    const detail = await apiFetch<{ permissions: Array<{ id: string }> }>(`/roles/${roleId}`);
    setSelectedPermissionIds(detail.permissions.map((p) => p.id));
  }

  async function savePermissions() {
    if (!selectedRoleId) return;
    await apiFetch(`/roles/${selectedRoleId}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissionIds: selectedPermissionIds }),
    });
    toast.push(t('roles.permissionsUpdated'), 'success');
  }

  const grouped = useMemo(() => {
    const map = new Map<string, PermissionRow[]>();
    for (const p of permissions) {
      const list = map.get(p.resource) ?? [];
      list.push(p);
      map.set(p.resource, list);
    }
    return Array.from(map.entries());
  }, [permissions]);

  return (
    <div>
      <StudioPageHeader
        icon={<Shield />}
        title={t('roles.title')}
        description={t('roles.description')}
        breadcrumbs={[{ label: t('nav.security') }, { label: t('roles.title') }]}
      />
      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      {hasPermission('ROLE:CREATE') ? (
        <Card header={<h2 className="inx-card-title">{t('roles.create')}</h2>}>
          <form onSubmit={(e) => void onCreate(e)} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            <TextInput label={t('common.code')} value={code} onChange={(e) => setCode(e.target.value)} required />
            <TextInput label={t('common.name')} value={name} onChange={(e) => setName(e.target.value)} required />
            <div style={{ alignSelf: 'end' }}>
              <Button type="submit">{t('common.create')}</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <div style={{ marginTop: '1.25rem' }}>
        <DataTable
          loading={loading}
          rows={items}
          empty={<EmptyState title={t('roles.emptyTitle')} description={t('roles.emptyDescription')} />}
          columns={[
            { key: 'code', header: t('common.code'), render: (r) => <code>{r.code}</code> },
            { key: 'name', header: t('common.name'), render: (r) => r.name },
            { key: 'status', header: t('common.status'), render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'actions',
              header: t('common.actions'),
              render: (r) =>
                hasPermission('ROLE:EDIT') ? (
                  <Button size="sm" variant="secondary" onClick={() => void openRole(r.id)}>
                    {t('roles.permissions')}
                  </Button>
                ) : null,
            },
          ]}
        />
      </div>

      {selectedRoleId ? (
        <Card header={<h2 className="inx-card-title">{t('roles.rolePermissions')}</h2>} style={{ marginTop: '1.25rem' }}>
          <div style={{ display: 'grid', gap: '1rem' }}>
            {grouped.map(([resource, perms]) => (
              <div key={resource}>
                <div className="inx-section-title" style={{ marginBottom: '0.5rem' }}>{resource}</div>
                <div style={{ display: 'grid', gap: '0.35rem' }}>
                  {perms.map((p: PermissionRow) => {
                    const checked = selectedPermissionIds.includes(p.id);
                    return (
                      <label key={p.id} className="inx-secondary" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <input
                          className="inx-checkbox"
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setSelectedPermissionIds((prev) =>
                              e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                            );
                          }}
                        />
                        <span>
                          <strong>{p.action}</strong> — {p.description}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="inx-sticky-actions">
            <Button variant="secondary" onClick={() => setSelectedRoleId(null)}>{t('common.cancel')}</Button>
            <Button onClick={() => void savePermissions()}>{t('roles.savePermissions')}</Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
