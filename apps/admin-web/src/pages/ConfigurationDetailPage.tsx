import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';

type Version = {
  id: string;
  versionNumber: number;
  status: string;
  payload: Record<string, unknown>;
  checksum: string;
  createdAt: string;
};

type Detail = {
  id: string;
  code: string;
  name: string;
  description: string;
  componentType: string;
  scope: string;
  metadata: Record<string, unknown>;
  versions: Version[];
  dependencies: Array<{ id: string; toItemId: string; dependencyType: string }>;
};

export function ConfigurationDetailPage() {
  const { id = '' } = useParams();
  const { hasPermission } = useAuth();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [payloadText, setPayloadText] = useState('{}');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await apiFetch<Detail>(`/configuration/${id}`);
    setDetail(result);
    setName(result.name);
    setDescription(result.description);
    const latest = result.versions[0];
    setPayloadText(JSON.stringify(latest?.payload ?? {}, null, 2));
  }, [id]);

  useEffect(() => {
    void load().catch((err: unknown) =>
      setError(err instanceof Error ? err.message : 'Failed to load'),
    );
  }, [load]);

  const latest = detail?.versions[0];

  async function saveDraft(event: FormEvent) {
    event.preventDefault();
    try {
      const payload = JSON.parse(payloadText) as Record<string, unknown>;
      await apiFetch(`/configuration/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name, description, payload }),
      });
      setMessage('Draft saved');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  }

  async function validate() {
    const result = await apiFetch<{ valid: boolean; issues: Array<{ message: string }> }>(
      `/configuration/${id}/validate`,
      { method: 'POST', body: '{}' },
    );
    if (!result.valid) {
      setError(result.issues.map((i) => i.message).join('; '));
      return;
    }
    setMessage('Validated');
    await load();
  }

  async function createVersion() {
    await apiFetch(`/configuration/${id}/versions`, { method: 'POST', body: '{}' });
    setMessage('New draft version created');
    await load();
  }

  async function submit() {
    if (!latest) return;
    await apiFetch(`/configuration/${id}/versions/${latest.id}/submit`, { method: 'POST', body: '{}' });
    setMessage('Submitted to UAT');
    await load();
  }

  async function approve() {
    if (!latest) return;
    await apiFetch(`/configuration/${id}/versions/${latest.id}/approve`, { method: 'POST', body: '{}' });
    setMessage('Approved');
    await load();
  }

  async function publish() {
    if (!latest) return;
    await apiFetch(`/configuration/${id}/publish`, {
      method: 'POST',
      body: JSON.stringify({ versionId: latest.id }),
    });
    setMessage('Published');
    await load();
  }

  if (!detail) {
    return <div className="text-sm text-slate-500">{error ?? 'Loading…'}</div>;
  }

  return (
    <div>
      <Link to="/configuration/items" className="text-sm text-slate-500 underline">
        ← Configuration Items
      </Link>
      <h2 className="mt-2 text-xl font-semibold">{detail.name}</h2>
      <p className="font-mono text-xs text-slate-500">{detail.code}</p>
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}

      <dl className="mt-4 grid gap-2 text-sm md:grid-cols-2">
        <div>
          <dt className="text-slate-500">Type</dt>
          <dd>{detail.componentType}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Scope</dt>
          <dd>{detail.scope}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Latest status</dt>
          <dd>{latest?.status}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Checksum</dt>
          <dd className="truncate font-mono text-xs">{latest?.checksum || '-'}</dd>
        </div>
      </dl>

      <form onSubmit={(e) => void saveDraft(e)} className="mt-6 space-y-3 rounded border bg-white p-4">
        <label className="block text-sm">
          Name
          <input className="mt-1 w-full rounded border px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block text-sm">
          Description
          <textarea className="mt-1 w-full rounded border px-3 py-2" value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="block text-sm">
          Metadata payload (JSON)
          <textarea
            className="mt-1 h-40 w-full rounded border px-3 py-2 font-mono text-xs"
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
          />
        </label>
        {hasPermission('CONFIGURATION:EDIT') ? (
          <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm text-white">
            Save Draft
          </button>
        ) : null}
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        {hasPermission('CONFIGURATION:VALIDATE') ? (
          <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => void validate()}>
            Validate
          </button>
        ) : null}
        {hasPermission('CONFIGURATION:CREATE') ? (
          <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => void createVersion()}>
            Create Version
          </button>
        ) : null}
        {hasPermission('CONFIGURATION:SUBMIT') ? (
          <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => void submit()}>
            Submit UAT
          </button>
        ) : null}
        {hasPermission('CONFIGURATION:APPROVE') ? (
          <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => void approve()}>
            Approve
          </button>
        ) : null}
        {hasPermission('CONFIGURATION:PUBLISH') ? (
          <button type="button" className="rounded bg-emerald-700 px-3 py-2 text-sm text-white" onClick={() => void publish()}>
            Publish
          </button>
        ) : null}
      </div>

      <h3 className="mt-8 font-medium">Versions</h3>
      <ul className="mt-2 space-y-2 text-sm">
        {detail.versions.map((v) => (
          <li key={v.id} className="rounded border bg-white px-3 py-2">
            Version {v.versionNumber} — <span className="font-medium">{v.status}</span>
          </li>
        ))}
      </ul>

      <h3 className="mt-8 font-medium">Dependencies</h3>
      <ul className="mt-2 space-y-1 text-sm text-slate-600">
        {detail.dependencies.length === 0 ? <li>None</li> : null}
        {detail.dependencies.map((d) => (
          <li key={d.id} className="font-mono text-xs">
            {d.dependencyType} → {d.toItemId}
          </li>
        ))}
      </ul>
    </div>
  );
}
