import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Button, Card, StatusBadge, TextInput, TextTextarea, useToast } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StudioPageHeader } from '../components/StudioPageHeader';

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
  const toast = useToast();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [payloadText, setPayloadText] = useState('{}');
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
      toast.push('Draft saved.', 'success');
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
    toast.push('Validated.', 'success');
    await load();
  }

  async function createVersion() {
    await apiFetch(`/configuration/${id}/versions`, { method: 'POST', body: '{}' });
    toast.push('New draft version created.', 'success');
    await load();
  }

  async function submit() {
    if (!latest) return;
    await apiFetch(`/configuration/${id}/versions/${latest.id}/submit`, { method: 'POST', body: '{}' });
    toast.push('Submitted to UAT.', 'success');
    await load();
  }

  async function approve() {
    if (!latest) return;
    await apiFetch(`/configuration/${id}/versions/${latest.id}/approve`, { method: 'POST', body: '{}' });
    toast.push('Approved.', 'success');
    await load();
  }

  async function publish() {
    if (!latest) return;
    await apiFetch(`/configuration/${id}/publish`, {
      method: 'POST',
      body: JSON.stringify({ versionId: latest.id }),
    });
    toast.push('Published successfully.', 'success');
    await load();
  }

  if (!detail) {
    return <div className="inx-secondary">{error ?? 'Loading…'}</div>;
  }

  return (
    <div>
      <StudioPageHeader
        title={detail.name}
        description={detail.code}
        breadcrumbs={[
          { label: 'Configuration', to: '/configuration/items' },
          { label: detail.code },
        ]}
      />
      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', marginBottom: '1rem' }}>
        <Card><div className="inx-caption">Type</div><strong>{detail.componentType}</strong></Card>
        <Card><div className="inx-caption">Scope</div><strong>{detail.scope}</strong></Card>
        <Card><div className="inx-caption">Status</div>{latest ? <StatusBadge status={latest.status} /> : '—'}</Card>
        <Card><div className="inx-caption">Checksum</div><code className="inx-caption">{latest?.checksum || '—'}</code></Card>
      </div>

      <Card header={<h2 className="inx-card-title">Draft editor</h2>}>
        <form onSubmit={(e) => void saveDraft(e)} style={{ display: 'grid', gap: '0.85rem' }}>
          <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <TextTextarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
          <TextTextarea
            label="Metadata payload (JSON)"
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
            rows={10}
            style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.8rem' }}
          />
          <div className="inx-sticky-actions">
            {hasPermission('CONFIGURATION:EDIT') ? <Button type="submit">Save Draft</Button> : null}
            {hasPermission('CONFIGURATION:VALIDATE') ? (
              <Button type="button" variant="secondary" onClick={() => void validate()}>Validate</Button>
            ) : null}
            {hasPermission('CONFIGURATION:CREATE') ? (
              <Button type="button" variant="secondary" onClick={() => void createVersion()}>Create Version</Button>
            ) : null}
            {hasPermission('CONFIGURATION:SUBMIT') ? (
              <Button type="button" variant="secondary" onClick={() => void submit()}>Submit UAT</Button>
            ) : null}
            {hasPermission('CONFIGURATION:APPROVE') ? (
              <Button type="button" variant="secondary" onClick={() => void approve()}>Approve</Button>
            ) : null}
            {hasPermission('CONFIGURATION:PUBLISH') ? (
              <Button type="button" variant="accent" onClick={() => void publish()}>Publish</Button>
            ) : null}
          </div>
        </form>
      </Card>

      <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', marginTop: '1rem' }}>
        <Card header={<h2 className="inx-card-title">Versions</h2>}>
          <ul style={{ margin: 0, paddingLeft: '1.1rem' }} className="inx-secondary">
            {detail.versions.map((v) => (
              <li key={v.id} style={{ marginBottom: '0.35rem' }}>
                v{v.versionNumber} — <StatusBadge status={v.status} />
              </li>
            ))}
          </ul>
        </Card>
        <Card header={<h2 className="inx-card-title">Dependencies</h2>}>
          {detail.dependencies.length === 0 ? (
            <p className="inx-secondary">None</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '1.1rem' }} className="inx-secondary">
              {detail.dependencies.map((d) => (
                <li key={d.id}>
                  <code>
                    {d.dependencyType} → {d.toItemId}
                  </code>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
