import { useEffect, useState } from 'react';

import { apiFetch } from '../api/client';

type PermissionRow = {
  id: string;
  resource: string;
  action: string;
  description: string;
};

export function PermissionsPage() {
  const [items, setItems] = useState<PermissionRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiFetch<{ items: PermissionRow[] }>('/permissions')
      .then((result) => setItems(result.items))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, []);

  return (
    <div>
      <h2 className="text-xl font-semibold">Permissions</h2>
      <p className="mt-1 text-sm text-slate-500">Platform permission catalog (read-only)</p>
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      <div className="mt-6 overflow-x-auto rounded border bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-slate-500">
            <tr>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Description</th>
            </tr>
          </thead>
          <tbody>
            {items.map((perm) => (
              <tr key={perm.id} className="border-b last:border-0">
                <td className="px-3 py-2 font-mono text-xs">
                  {perm.resource}:{perm.action}
                </td>
                <td className="px-3 py-2">{perm.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
