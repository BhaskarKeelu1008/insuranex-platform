import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';

type ConfigItem = {
  id: string;
  code: string;
  name: string;
  componentType: string;
  scope: string;
  latestVersion?: { id: string; versionNumber: number; status: string };
};

export function ConfigurationListPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<ConfigItem[]>([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('example.config.item');
  const [name, setName] = useState('Example Configuration');
  const [componentType, setComponentType] = useState('GENERIC');

  const load = useCallback(async () => {
    const query = q ? `?q=${encodeURIComponent(q)}` : '';
    const result = await apiFetch<{ items: ConfigItem[] }>(`/configuration${query}`);
    setItems(result.items);
  }, [q]);

  useEffect(() => {
    void load().catch((err: unknown) =>
      setError(err instanceof Error ? err.message : 'Failed to load'),
    );
  }, [load]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    try {
      await apiFetch('/configuration', {
        method: 'POST',
        body: JSON.stringify({ code, name, componentType, scope: 'TENANT', payload: {} }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  return (
    <div>
      <h2 className="text-xl font-semibold">Configuration Items</h2>
      <p className="mt-1 text-sm text-slate-500">Generic metadata registry (Phase 3)</p>
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

      <div className="mt-4 flex gap-2">
        <input
          className="rounded border px-3 py-2 text-sm"
          placeholder="Search code or name"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {hasPermission('CONFIGURATION:CREATE') ? (
        <form onSubmit={(e) => void onCreate(e)} className="mt-4 grid gap-2 rounded border bg-white p-4 md:grid-cols-4">
          <input className="rounded border px-3 py-2 text-sm" value={code} onChange={(e) => setCode(e.target.value)} required />
          <input className="rounded border px-3 py-2 text-sm" value={name} onChange={(e) => setName(e.target.value)} required />
          <select className="rounded border px-3 py-2 text-sm" value={componentType} onChange={(e) => setComponentType(e.target.value)}>
            <option value="GENERIC">GENERIC</option>
            <option value="FIELD">FIELD</option>
            <option value="MODULE">MODULE</option>
            <option value="MENU">MENU</option>
            <option value="SCREEN">SCREEN</option>
          </select>
          <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm text-white">
            Create
          </button>
        </form>
      ) : null}

      <div className="mt-6 overflow-x-auto rounded border bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-slate-500">
            <tr>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Version</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b last:border-0">
                <td className="px-3 py-2 font-mono text-xs">
                  <Link className="underline" to={`/configuration/items/${item.id}`}>
                    {item.code}
                  </Link>
                </td>
                <td className="px-3 py-2">{item.name}</td>
                <td className="px-3 py-2">{item.componentType}</td>
                <td className="px-3 py-2">v{item.latestVersion?.versionNumber ?? '-'}</td>
                <td className="px-3 py-2">{item.latestVersion?.status ?? '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
