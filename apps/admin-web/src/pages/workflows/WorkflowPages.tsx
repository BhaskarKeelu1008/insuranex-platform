import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  DataTable,
  EmptyState,
  StatusBadge,
  TextInput,
  TextSelect,
  TextTextarea,
  useToast,
} from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type WorkflowDef = {
  id: string;
  code: string;
  name: string;
  resourceType: string;
  status: string;
  currentVersionNumber: number;
};

type WorkflowVersion = {
  id: string;
  versionNumber: number;
  status: string;
  label: string | null;
  graph: {
    states: Array<{ code: string; labelKey: string; type: string }>;
    transitions: Array<{ code: string; fromState: string; toState: string; labelKey: string }>;
    startStateCode: string;
    endStateCodes: string[];
  };
};

type WorkflowTask = {
  id: string;
  stateCode: string;
  status: string;
  priority: number;
  dueAt: string | null;
  workflowInstanceId: string;
  assignedRoleCode: string | null;
};

type WorkflowInstance = {
  id: string;
  resourceType: string;
  resourceId: string;
  status: string;
  currentStateCode: string;
  workflowVersionId: string;
  startedAt: string;
};

type Dashboard = {
  pending: number;
  overdue: number;
  inProgress: number;
  completed: number;
  rejected: number;
  myTasks: number;
};

export function WorkflowDashboardPage() {
  const { t } = useExperience();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setData(await apiFetch<Dashboard>('/workflows/dashboard'));
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      }
    })();
  }, [t]);

  const cards = [
    { key: 'myTasks', label: t('workflow.dashboard.myTasks') },
    { key: 'pending', label: t('workflow.dashboard.pending') },
    { key: 'overdue', label: t('workflow.dashboard.overdue') },
    { key: 'inProgress', label: t('workflow.dashboard.inProgress') },
    { key: 'completed', label: t('workflow.dashboard.completed') },
    { key: 'rejected', label: t('workflow.dashboard.rejected') },
  ] as const;

  return (
    <div>
      <StudioPageHeader
        title={t('workflow.dashboard.title')}
        description={t('workflow.dashboard.description')}
        breadcrumbs={[{ label: t('nav.workflow') }, { label: t('workflow.dashboard.title') }]}
      />
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
          gap: '1rem',
        }}
      >
        {cards.map((c) => (
          <Card key={c.key}>
            <div className="inx-caption">{c.label}</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 700 }}>
              {data ? data[c.key] : '—'}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function WorkflowDefinitionsPage() {
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const [items, setItems] = useState<WorkflowDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [resourceType, setResourceType] = useState('QUOTE');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: WorkflowDef[] }>('/workflows');
      setItems(res.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    try {
      await apiFetch('/workflows', {
        method: 'POST',
        body: JSON.stringify({ code, name, resourceType }),
      });
      toast.push(t('workflow.definitions.created'), 'success');
      setCode('');
      setName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('workflow.definitions.title')}
        description={t('workflow.definitions.description')}
        breadcrumbs={[{ label: t('nav.workflow') }, { label: t('workflow.definitions.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {hasPermission('WORKFLOW:CREATE') ? (
        <Card style={{ marginBottom: '1.25rem' }}>
          <form
            onSubmit={onCreate}
            style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: '1fr 1fr 1fr auto' }}
          >
            <TextInput label={t('common.code')} value={code} onChange={(e) => setCode(e.target.value)} required />
            <TextInput label={t('common.name')} value={name} onChange={(e) => setName(e.target.value)} required />
            <TextSelect
              label={t('workflow.resourceType')}
              value={resourceType}
              onChange={(e) => setResourceType(e.target.value)}
            >
              <option value="QUOTE">QUOTE</option>
              <option value="POLICY">POLICY</option>
              <option value="CLAIM">CLAIM</option>
              <option value="SETTLEMENT">SETTLEMENT</option>
              <option value="PAYMENT">PAYMENT</option>
              <option value="ENDORSEMENT">ENDORSEMENT</option>
            </TextSelect>
            <div style={{ alignSelf: 'end' }}>
              <Button type="submit">{t('workflow.definitions.create')}</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState
            title={t('workflow.definitions.emptyTitle')}
            description={t('workflow.definitions.emptyDescription')}
          />
        }
        columns={[
          {
            key: 'code',
            header: t('common.code'),
            render: (row) => (
              <Link to={`/workflows/definitions/${row.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                {row.code}
              </Link>
            ),
          },
          { key: 'name', header: t('common.name'), render: (row) => row.name },
          { key: 'resource', header: t('workflow.resourceType'), render: (row) => row.resourceType },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'version',
            header: t('workflow.version'),
            render: (row) => `v${row.currentVersionNumber}`,
          },
        ]}
      />
    </div>
  );
}

export function WorkflowDefinitionDetailPage() {
  const { id = '' } = useParams();
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const [definition, setDefinition] = useState<WorkflowDef | null>(null);
  const [versions, setVersions] = useState<WorkflowVersion[]>([]);
  const [selected, setSelected] = useState<WorkflowVersion | null>(null);
  const [graphJson, setGraphJson] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiFetch<{ definition: WorkflowDef; versions: WorkflowVersion[] }>(
      `/workflows/${id}`,
    );
    setDefinition(res.definition);
    setVersions(res.versions);
    const first = res.versions[0] ?? null;
    setSelected(first);
    setGraphJson(first ? JSON.stringify(first.graph, null, 2) : '');
  }, [id]);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : t('error.loadFailed')));
  }, [load, t]);

  async function saveVersion() {
    if (!selected) return;
    try {
      const graph = JSON.parse(graphJson) as WorkflowVersion['graph'];
      await apiFetch(`/workflows/${id}/versions/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ graph }),
      });
      toast.push(t('workflow.versions.saved'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  }

  async function lifecycle(action: 'validate' | 'submit' | 'approve' | 'publish') {
    if (!selected) return;
    try {
      await apiFetch(`/workflows/${id}/versions/${selected.id}/${action}`, { method: 'POST' });
      toast.push(t(`workflow.versions.${action}`), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  }

  async function runPreview() {
    if (!selected) return;
    try {
      const res = await apiFetch<{ samplePath: Array<{ state: string; transition?: string }> }>(
        `/workflows/${id}/versions/${selected.id}/preview`,
        { method: 'POST', body: JSON.stringify({ context: { premium: '150000', currencyCode: 'USD' } }) },
      );
      setPreview(res.samplePath.map((p) => p.state).join(' → '));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  }

  async function addVersion() {
    try {
      const graph = JSON.parse(graphJson || '{"states":[],"transitions":[],"startStateCode":"START","endStateCodes":[]}');
      await apiFetch(`/workflows/${id}/versions`, {
        method: 'POST',
        body: JSON.stringify({ label: 'Draft', graph }),
      });
      toast.push(t('workflow.versions.created'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={definition?.name ?? t('workflow.definitions.title')}
        description={definition?.code}
        breadcrumbs={[
          { label: t('nav.workflow'), to: '/workflows/definitions' },
          { label: t('workflow.definitions.title'), to: '/workflows/definitions' },
          { label: definition?.code ?? id },
        ]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: '1rem' }}>
        <Card>
          <div className="inx-caption" style={{ marginBottom: '0.5rem' }}>
            {t('workflow.versions.title')}
          </div>
          {versions.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                setSelected(v);
                setGraphJson(JSON.stringify(v.graph, null, 2));
                setPreview(null);
              }}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                padding: '0.5rem',
                marginBottom: '0.35rem',
                border:
                  selected?.id === v.id
                    ? '1px solid var(--inx-color-accent)'
                    : '1px solid transparent',
                background: 'transparent',
                cursor: 'pointer',
              }}
            >
              v{v.versionNumber} <StatusBadge status={v.status} />
            </button>
          ))}
          {hasPermission('WORKFLOW:EDIT') ? (
            <Button type="button" variant="secondary" size="sm" onClick={() => void addVersion()}>
              {t('workflow.versions.create')}
            </Button>
          ) : null}
        </Card>

        <div style={{ display: 'grid', gap: '1rem' }}>
          {selected ? (
            <>
              <Card>
                <div className="inx-caption">{t('workflow.builder.title')}</div>
                <div style={{ marginTop: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {(selected.graph.states ?? []).map((s) => (
                    <div
                      key={s.code}
                      style={{
                        border: '1px solid var(--inx-color-border)',
                        borderRadius: 8,
                        padding: '0.5rem 0.75rem',
                      }}
                    >
                      <strong>{s.code}</strong>
                      <div className="inx-caption">{s.type}</div>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: '0.75rem' }} className="inx-caption">
                  {(selected.graph.transitions ?? [])
                    .map((tr) => `${tr.fromState} —${tr.code}→ ${tr.toState}`)
                    .join(' · ')}
                </div>
              </Card>

              <Card>
                <TextTextarea
                  label={t('workflow.builder.advancedJson')}
                  value={graphJson}
                  onChange={(e) => setGraphJson(e.target.value)}
                  rows={16}
                />
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                  {hasPermission('WORKFLOW:EDIT') ? (
                    <Button type="button" onClick={() => void saveVersion()}>
                      {t('common.save')}
                    </Button>
                  ) : null}
                  {hasPermission('WORKFLOW:VALIDATE') ? (
                    <Button type="button" variant="secondary" onClick={() => void lifecycle('validate')}>
                      {t('workflow.versions.validate')}
                    </Button>
                  ) : null}
                  {hasPermission('WORKFLOW:SUBMIT') ? (
                    <Button type="button" variant="secondary" onClick={() => void lifecycle('submit')}>
                      {t('workflow.versions.submit')}
                    </Button>
                  ) : null}
                  {hasPermission('WORKFLOW:APPROVE') ? (
                    <Button type="button" variant="secondary" onClick={() => void lifecycle('approve')}>
                      {t('workflow.versions.approve')}
                    </Button>
                  ) : null}
                  {hasPermission('WORKFLOW:PUBLISH') ? (
                    <Button type="button" variant="secondary" onClick={() => void lifecycle('publish')}>
                      {t('workflow.versions.publish')}
                    </Button>
                  ) : null}
                  <Button type="button" variant="secondary" onClick={() => void runPreview()}>
                    {t('workflow.preview')}
                  </Button>
                </div>
                {preview ? (
                  <div style={{ marginTop: '0.75rem' }}>
                    <Alert tone="info">{preview}</Alert>
                  </div>
                ) : null}
              </Card>
            </>
          ) : (
            <EmptyState title={t('workflow.versions.emptyTitle')} description={t('workflow.versions.emptyDescription')} />
          )}
        </div>
      </div>
    </div>
  );
}

export function WorkflowTasksPage() {
  const { t } = useExperience();
  const toast = useToast();
  const [items, setItems] = useState<WorkflowTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: WorkflowTask[] }>('/workflow-tasks?mine=true&pageSize=50');
      setItems(res.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(id: string, action: string) {
    try {
      await apiFetch(`/workflow-tasks/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ comment: action }),
      });
      toast.push(t('workflow.tasks.actionDone'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('workflow.tasks.title')}
        description={t('workflow.tasks.description')}
        breadcrumbs={[{ label: t('nav.workflow') }, { label: t('workflow.tasks.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState title={t('workflow.tasks.emptyTitle')} description={t('workflow.tasks.emptyDescription')} />
        }
        columns={[
          {
            key: 'id',
            header: t('workflow.tasks.task'),
            render: (row) => (
              <Link to={`/workflows/instances/${row.workflowInstanceId}`} style={{ color: 'var(--inx-color-accent)' }}>
                {row.id.slice(0, 8)}
              </Link>
            ),
          },
          { key: 'state', header: t('workflow.state'), render: (row) => row.stateCode },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          { key: 'role', header: t('workflow.assignment'), render: (row) => row.assignedRoleCode ?? '—' },
          {
            key: 'due',
            header: t('workflow.dueAt'),
            render: (row) => (row.dueAt ? new Date(row.dueAt).toISOString().slice(0, 16).replace('T', ' ') : '—'),
          },
          {
            key: 'actions',
            header: t('common.actions'),
            render: (row) => (
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                <Button type="button" size="sm" variant="secondary" onClick={() => void act(row.id, 'claim')}>
                  {t('workflow.tasks.claim')}
                </Button>
                <Button type="button" size="sm" onClick={() => void act(row.id, 'approve')}>
                  {t('workflow.tasks.approve')}
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => void act(row.id, 'reject')}>
                  {t('workflow.tasks.reject')}
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => void act(row.id, 'rework')}>
                  {t('workflow.tasks.rework')}
                </Button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

export function WorkflowInstancesPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<WorkflowInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ items: WorkflowInstance[] }>('/workflow-instances?pageSize=50');
        setItems(res.items);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      } finally {
        setLoading(false);
      }
    })();
  }, [t]);

  return (
    <div>
      <StudioPageHeader
        title={t('workflow.instances.title')}
        description={t('workflow.instances.description')}
        breadcrumbs={[{ label: t('nav.workflow') }, { label: t('workflow.instances.title') }]}
      />
      {error ? <Alert tone="error">{error}</Alert> : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState
            title={t('workflow.instances.emptyTitle')}
            description={t('workflow.instances.emptyDescription')}
          />
        }
        columns={[
          {
            key: 'id',
            header: 'ID',
            render: (row) => (
              <Link to={`/workflows/instances/${row.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                {row.id.slice(0, 8)}
              </Link>
            ),
          },
          { key: 'resource', header: t('workflow.resourceType'), render: (row) => row.resourceType },
          { key: 'state', header: t('workflow.state'), render: (row) => row.currentStateCode },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'started',
            header: t('workflow.startedAt'),
            render: (row) => new Date(row.startedAt).toISOString().slice(0, 19).replace('T', ' '),
          },
        ]}
      />
    </div>
  );
}

export function WorkflowInstanceDetailPage() {
  const { id = '' } = useParams();
  const { t } = useExperience();
  const [data, setData] = useState<{
    instance: WorkflowInstance;
    tasks: WorkflowTask[];
    history: Array<{ eventType: string; fromState: string | null; toState: string | null; createdAt: string }>;
    version: { versionNumber: number; id: string };
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setData(await apiFetch(`/workflow-instances/${id}`));
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      }
    })();
  }, [id, t]);

  return (
    <div>
      <StudioPageHeader
        title={t('workflow.instances.detail')}
        description={id}
        breadcrumbs={[
          { label: t('nav.workflow') },
          { label: t('workflow.instances.title'), to: '/workflows/instances' },
          { label: id.slice(0, 8) },
        ]}
      />
      {error ? <Alert tone="error">{error}</Alert> : null}
      {data ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <Card>
            <div>
              {data.instance.resourceType} / {data.instance.resourceId}
            </div>
            <div>
              {t('workflow.state')}: <strong>{data.instance.currentStateCode}</strong> ·{' '}
              <StatusBadge status={data.instance.status} /> · {t('workflow.version')} v
              {data.version.versionNumber}
            </div>
          </Card>
          <Card>
            <div className="inx-caption">{t('workflow.tasks.title')}</div>
            <ul>
              {data.tasks.map((task) => (
                <li key={task.id}>
                  {task.stateCode} — {task.status}
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <div className="inx-caption">{t('workflow.history.title')}</div>
            <ul>
              {data.history.map((h, i) => (
                <li key={`${h.createdAt}-${i}`}>
                  {h.eventType}: {h.fromState ?? '∅'} → {h.toState ?? '∅'} (
                  {new Date(h.createdAt).toISOString().slice(0, 19)})
                </li>
              ))}
            </ul>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
