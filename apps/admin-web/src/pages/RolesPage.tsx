import { type FormEvent, useCallback, useEffect, useState } from 'react';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';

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
  const [items, setItems] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const roles = await apiFetch<{ items: RoleRow[] }>('/roles');
    setItems(roles.items);
    if (hasPermission('PERMISSION:VIEW')) {
      const perms = await apiFetch<{ items: PermissionRow[] }>('/permissions');
      setPermissions(perms.items);
    }
  }, [hasPermission]);

  useEffect(() => {
    void load().catch((err: unknown) =>
      setError(err instanceof Error ? err.message : 'Failed to load roles'),
    );
  }, [load]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    await apiFetch('/roles', {
      method: 'POST',
      body: JSON.stringify({ code, name }),
    });
    setCode('');
    setName('');
    await load();
  }

  async function openPermissions(roleId: string) {
    setSelectedRoleId(roleId);
    const result = await apiFetch<{ items: PermissionRow[] }>(`/roles/${roleId}/permissions`);
    setSelectedPermissionIds(result.items.map((p) => p.id));
  }

  async function savePermissions() {
    if (!selectedRoleId) return;
    await apiFetch(`/roles/${selectedRoleId}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissionIds: selectedPermissionIds }),
    });
    setSelectedRoleId(null);
  }

  function togglePermission(id: string) {
    setSelectedPermissionIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  return (
    <div>
      <h2 className="text-xl font-semibold">Roles</h2>
      <p className="mt-1 text-sm text-slate-500">Tenant-configurable roles and permission assignment</p>
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

      {hasPermission('ROLE:CREATE') ? (
        <form onSubmit={(e) => void onCreate(e)} className="mt-6 flex flex-wrap gap-3 rounded border bg-white p-4">
          <input
            className="rounded border px-3 py-2 text-sm"
            placeholder="CODE"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            required
          />
          <input
            className="rounded border px-3 py-2 text-sm"
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm text-white">
            Create role
          </button>
        </form>
      ) : null}

      <div className="mt-6 overflow-x-auto rounded border bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-slate-500">
            <tr>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((role) => (
              <tr key={role.id} className="border-b last:border-0">
                <td className="px-3 py-2 font-mono text-xs">{role.code}</td>
                <td className="px-3 py-2">{role.name}</td>
                <td className="px-3 py-2">{role.status}</td>
                <td className="px-3 py-2">
                  {hasPermission('ROLE:EDIT') ? (
                    <button type="button" className="text-slate-700 underline" onClick={() => void openPermissions(role.id)}>
                      Permissions
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedRoleId ? (
        <div className="mt-6 rounded border bg-white p-4">
          <h3 className="font-medium">Assign permissions</h3>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {permissions.map((perm) => {
              const code = `${perm.resource}:${perm.action}`;
              return (
                <label key={perm.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedPermissionIds.includes(perm.id)}
                    onChange={() => togglePermission(perm.id)}
                  />
                  <span className="font-mono text-xs">{code}</span>
                  <span className="text-slate-500">{perm.description}</span>
                </label>
              );
            })}
          </div>
          <div className="mt-4 flex gap-2">
            <button type="button" className="rounded bg-slate-900 px-3 py-2 text-sm text-white" onClick={() => void savePermissions()}>
              Save
            </button>
            <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => setSelectedRoleId(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
