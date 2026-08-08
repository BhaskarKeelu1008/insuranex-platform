import { type FormEvent, useCallback, useEffect, useState } from 'react';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';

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
  const [items, setItems] = useState<FieldRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('example.customer.name');
  const [name, setName] = useState('Customer Name');
  const [label, setLabel] = useState('Customer Name');
  const [technicalType, setTechnicalType] = useState('TEXT');
  const [semanticType, setSemanticType] = useState('PERSON_NAME');

  const load = useCallback(async () => {
    const result = await apiFetch<{ items: FieldRow[] }>('/fields');
    setItems(result.items);
  }, []);

  useEffect(() => {
    void load().catch((err: unknown) =>
      setError(err instanceof Error ? err.message : 'Failed to load fields'),
    );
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
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  return (
    <div>
      <h2 className="text-xl font-semibold">Field Library</h2>
      <p className="mt-1 text-sm text-slate-500">
        Technical type vs semantic type foundation (no insurance LOB fields yet)
      </p>
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

      {hasPermission('FIELD:CREATE') ? (
        <form onSubmit={(e) => void onCreate(e)} className="mt-6 grid gap-2 rounded border bg-white p-4 md:grid-cols-2">
          <input className="rounded border px-3 py-2 text-sm" value={code} onChange={(e) => setCode(e.target.value)} required />
          <input className="rounded border px-3 py-2 text-sm" value={name} onChange={(e) => setName(e.target.value)} required />
          <input className="rounded border px-3 py-2 text-sm" value={label} onChange={(e) => setLabel(e.target.value)} required />
          <select className="rounded border px-3 py-2 text-sm" value={technicalType} onChange={(e) => setTechnicalType(e.target.value)}>
            <option value="TEXT">TEXT</option>
            <option value="NUMBER">NUMBER</option>
            <option value="DATE">DATE</option>
            <option value="CURRENCY">CURRENCY</option>
            <option value="BOOLEAN">BOOLEAN</option>
          </select>
          <input
            className="rounded border px-3 py-2 text-sm md:col-span-2"
            value={semanticType}
            onChange={(e) => setSemanticType(e.target.value.toUpperCase())}
            required
          />
          <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm text-white md:col-span-2">
            Create field
          </button>
        </form>
      ) : null}

      <div className="mt-6 overflow-x-auto rounded border bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-slate-500">
            <tr>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Label</th>
              <th className="px-3 py-2">Technical</th>
              <th className="px-3 py-2">Semantic</th>
              <th className="px-3 py-2">Tier</th>
            </tr>
          </thead>
          <tbody>
            {items.map((field) => (
              <tr key={field.id} className="border-b last:border-0">
                <td className="px-3 py-2 font-mono text-xs">{field.code}</td>
                <td className="px-3 py-2">{field.label}</td>
                <td className="px-3 py-2">{field.technicalType}</td>
                <td className="px-3 py-2">{field.semanticType}</td>
                <td className="px-3 py-2">{field.libraryTier}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
