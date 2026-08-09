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

type DocumentType = {
  id: string;
  code: string;
  name: string;
};

type TemplateRow = {
  id: string;
  code: string;
  name: string;
  documentTypeCode: string;
  status: string;
  currentVersionNumber: number;
  defaultLocale: string;
};

type TemplateVersion = {
  id: string;
  versionNumber: number;
  status: string;
  locale: string;
  bodyHtml: string;
  headerHtml: string | null;
  footerHtml: string | null;
  css: string;
  checksum: string | null;
  createdAt: string;
};

type TemplateDetail = {
  template: TemplateRow & { description: string | null };
  versions: TemplateVersion[];
};

type GeneratedDocument = {
  id: string;
  documentNumber: string | null;
  documentTypeCode: string;
  sourceType: string;
  sourceId: string;
  locale: string;
  fileName: string;
  mimeType: string;
  status: string;
  sizeBytes: number;
  createdAt: string;
};

type PageMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type DocumentVariable = {
  id: string;
  key: string;
  label: string;
  type: string;
  source: string;
  allowedDocumentTypes: string[] | '*';
};

type PreviewResult = {
  preview: {
    html: string;
    contentType: string;
    base64: string;
    fileName: string;
  };
};

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentTemplatesListPage() {
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const [items, setItems] = useState<TemplateRow[]>([]);
  const [types, setTypes] = useState<DocumentType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [documentTypeCode, setDocumentTypeCode] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [templatesRes, typesRes] = await Promise.all([
        apiFetch<{ items: TemplateRow[] }>('/document-templates'),
        apiFetch<{ items: DocumentType[] }>('/document-types'),
      ]);
      setItems(templatesRes.items);
      setTypes(typesRes.items);
      setDocumentTypeCode((prev) => prev || typesRes.items[0]?.code || '');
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
      await apiFetch('/document-templates', {
        method: 'POST',
        body: JSON.stringify({ code, name, documentTypeCode }),
      });
      toast.push(t('documents.templates.created'), 'success');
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
        title={t('documents.templates.title')}
        description={t('documents.templates.description')}
        breadcrumbs={[{ label: t('nav.documents') }, { label: t('documents.templates.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {hasPermission('DOCUMENT:CREATE') ? (
        <Card header={<h2 className="inx-card-title">{t('documents.templates.create')}</h2>}>
          <form
            onSubmit={(e) => void onCreate(e)}
            style={{
              display: 'grid',
              gap: '0.75rem',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            }}
          >
            <TextInput
              label={t('common.code')}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            <TextInput
              label={t('common.name')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <TextSelect
              label={t('documents.documentType')}
              value={documentTypeCode}
              onChange={(e) => setDocumentTypeCode(e.target.value)}
              required
            >
              {types.length === 0 ? <option value="">—</option> : null}
              {types.map((dt) => (
                <option key={dt.id} value={dt.code}>
                  {dt.code} — {dt.name}
                </option>
              ))}
            </TextSelect>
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
          empty={
            <EmptyState
              title={t('documents.templates.emptyTitle')}
              description={t('documents.templates.emptyDescription')}
            />
          }
          columns={[
            {
              key: 'code',
              header: t('common.code'),
              render: (row) => (
                <Link to={`/documents/templates/${row.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                  <code>{row.code}</code>
                </Link>
              ),
            },
            { key: 'name', header: t('common.name'), render: (row) => row.name },
            {
              key: 'type',
              header: t('documents.documentType'),
              render: (row) => <code>{row.documentTypeCode}</code>,
            },
            {
              key: 'version',
              header: t('common.version'),
              render: (row) => (row.currentVersionNumber ? `v${row.currentVersionNumber}` : '—'),
            },
            {
              key: 'status',
              header: t('common.status'),
              render: (row) => <StatusBadge status={row.status} />,
            },
          ]}
        />
      </div>
    </div>
  );
}

export function DocumentTemplateDetailPage() {
  const { id = '' } = useParams();
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const [detail, setDetail] = useState<TemplateDetail | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [locale, setLocale] = useState('en-US');
  const [bodyHtml, setBodyHtml] = useState('<p>{{customer.name}}</p>');
  const [headerHtml, setHeaderHtml] = useState('');
  const [footerHtml, setFooterHtml] = useState('');
  const [css, setCss] = useState('');
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await apiFetch<TemplateDetail>(`/document-templates/${id}`);
    setDetail(result);
    const latest = result.versions[0];
    if (latest) {
      setSelectedVersionId((prev) => prev ?? latest.id);
    }
  }, [id]);

  useEffect(() => {
    void load().catch((err: unknown) =>
      setError(err instanceof Error ? err.message : t('error.loadFailed')),
    );
  }, [load, t]);

  const selected = detail?.versions.find((v) => v.id === selectedVersionId) ?? detail?.versions[0];

  async function createVersion(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ version: TemplateVersion }>(`/document-templates/${id}/versions`, {
        method: 'POST',
        body: JSON.stringify({
          locale,
          bodyHtml,
          headerHtml: headerHtml || null,
          footerHtml: footerHtml || null,
          css: css || null,
        }),
      });
      toast.push(t('config.versionCreated'), 'success');
      setSelectedVersionId(res.version.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function runAction(action: 'validate' | 'submit' | 'approve' | 'publish') {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/document-templates/${id}/versions/${selected.id}/${action}`, {
        method: 'POST',
        body: '{}',
      });
      const messages: Record<typeof action, string> = {
        validate: t('config.validated'),
        submit: t('config.submitted'),
        approve: t('config.approved'),
        publish: t('config.published'),
      };
      toast.push(messages[action], 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function preview(opts?: { draft?: boolean }) {
    setBusy(true);
    setError(null);
    try {
      const useDraft = opts?.draft || !selected;
      const path = useDraft
        ? `/document-templates/${id}/preview`
        : `/document-templates/${id}/versions/${selected!.id}/preview`;
      const body = useDraft
        ? {
            locale,
            bodyHtml,
            headerHtml: headerHtml || null,
            footerHtml: footerHtml || null,
            css: css || null,
          }
        : { locale: selected!.locale };
      const res = await apiFetch<PreviewResult>(path, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const { contentType, base64, html } = res.preview;
      if (base64) {
        setPreviewSrc(`data:${contentType};base64,${base64}`);
      } else if (html) {
        setPreviewSrc(`data:text/html;charset=utf-8;base64,${btoa(unescape(encodeURIComponent(html)))}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  if (!detail) {
    return <div className="inx-secondary">{error ?? t('common.loading')}</div>;
  }

  const { template, versions } = detail;

  return (
    <div>
      <StudioPageHeader
        title={template.name}
        description={template.code}
        breadcrumbs={[
          { label: t('nav.documents'), to: '/documents/templates' },
          { label: t('documents.templates.title'), to: '/documents/templates' },
          { label: template.code },
        ]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <div
        style={{
          display: 'grid',
          gap: '1rem',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          marginBottom: '1rem',
        }}
      >
        <Card>
          <div className="inx-caption">{t('documents.documentType')}</div>
          <strong>
            <code>{template.documentTypeCode}</code>
          </strong>
        </Card>
        <Card>
          <div className="inx-caption">{t('common.status')}</div>
          <StatusBadge status={template.status} />
        </Card>
        <Card>
          <div className="inx-caption">{t('common.version')}</div>
          <strong>{selected ? `v${selected.versionNumber}` : '—'}</strong>
        </Card>
        <Card>
          <div className="inx-caption">{t('config.checksum')}</div>
          <code className="inx-caption">{selected?.checksum || '—'}</code>
        </Card>
      </div>

      <Card header={<h2 className="inx-card-title">{t('config.versions')}</h2>}>
        <DataTable
          rows={versions}
          empty={<EmptyState title={t('documents.versions.emptyTitle')} description={t('documents.versions.emptyDescription')} />}
          columns={[
            {
              key: 'version',
              header: t('common.version'),
              render: (v) => (
                <button
                  type="button"
                  className="inx-btn inx-btn--ghost inx-btn--sm"
                  onClick={() => setSelectedVersionId(v.id)}
                  style={{
                    fontWeight: v.id === selected?.id ? 700 : 400,
                    color: v.id === selected?.id ? 'var(--inx-color-accent)' : undefined,
                  }}
                >
                  v{v.versionNumber}
                </button>
              ),
            },
            {
              key: 'status',
              header: t('common.status'),
              render: (v) => <StatusBadge status={v.status} />,
            },
            { key: 'locale', header: t('nav.locale'), render: (v) => v.locale },
            {
              key: 'created',
              header: t('documents.createdAt'),
              render: (v) => new Date(v.createdAt).toISOString().slice(0, 10),
            },
          ]}
        />
        <div className="inx-sticky-actions" style={{ marginTop: '0.85rem' }}>
          {hasPermission('DOCUMENT:VALIDATE') ? (
            <Button
              type="button"
              variant="secondary"
              disabled={!selected || busy}
              onClick={() => void runAction('validate')}
            >
              {t('config.validate')}
            </Button>
          ) : null}
          {hasPermission('DOCUMENT:SUBMIT') ? (
            <Button
              type="button"
              variant="secondary"
              disabled={!selected || busy}
              onClick={() => void runAction('submit')}
            >
              {t('config.submitUat')}
            </Button>
          ) : null}
          {hasPermission('DOCUMENT:APPROVE') ? (
            <Button
              type="button"
              variant="secondary"
              disabled={!selected || busy}
              onClick={() => void runAction('approve')}
            >
              {t('config.approve')}
            </Button>
          ) : null}
          {hasPermission('DOCUMENT:PUBLISH') ? (
            <Button
              type="button"
              variant="accent"
              disabled={!selected || busy}
              onClick={() => void runAction('publish')}
            >
              {t('config.publish')}
            </Button>
          ) : null}
          {hasPermission('DOCUMENT:VIEW') ? (
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void preview()}>
              {t('documents.preview')}
            </Button>
          ) : null}
        </div>
      </Card>

      {hasPermission('DOCUMENT:EDIT') ? (
        <Card
          header={<h2 className="inx-card-title">{t('config.createVersion')}</h2>}
          style={{ marginTop: '1rem' }}
        >
          <form onSubmit={(e) => void createVersion(e)} style={{ display: 'grid', gap: '0.85rem' }}>
            <TextInput
              label={t('nav.locale')}
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
            />
            <TextTextarea
              label={t('documents.bodyHtml')}
              value={bodyHtml}
              onChange={(e) => setBodyHtml(e.target.value)}
              rows={10}
              required
              style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.8rem' }}
            />
            <TextTextarea
              label={t('documents.headerHtml')}
              value={headerHtml}
              onChange={(e) => setHeaderHtml(e.target.value)}
              rows={3}
              style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.8rem' }}
            />
            <TextTextarea
              label={t('documents.footerHtml')}
              value={footerHtml}
              onChange={(e) => setFooterHtml(e.target.value)}
              rows={3}
              style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.8rem' }}
            />
            <TextTextarea
              label={t('documents.css')}
              value={css}
              onChange={(e) => setCss(e.target.value)}
              rows={4}
              style={{ fontFamily: 'ui-monospace, monospace', fontSize: '0.8rem' }}
            />
            <div className="inx-sticky-actions">
              <Button type="submit" disabled={busy}>
                {t('config.createVersion')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => void preview({ draft: true })}
              >
                {t('documents.previewDraft')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {previewSrc ? (
        <Card header={<h2 className="inx-card-title">{t('documents.preview')}</h2>} style={{ marginTop: '1rem' }}>
          <iframe
            title={t('documents.preview')}
            src={previewSrc}
            style={{
              width: '100%',
              minHeight: 480,
              border: '1px solid var(--inx-border, #e5e7eb)',
              borderRadius: 6,
              background: '#fff',
            }}
          />
        </Card>
      ) : null}
    </div>
  );
}

export function GeneratedDocumentsPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<GeneratedDocument[]>([]);
  const [meta, setMeta] = useState<PageMeta>({ page: 1, pageSize: 50, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: GeneratedDocument[]; meta: PageMeta }>(
        `/documents?page=${page}&pageSize=50`,
      );
      setItems(res.items);
      setMeta(res.meta);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [page, t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <StudioPageHeader
        title={t('documents.generated.title')}
        description={t('documents.generated.description')}
        breadcrumbs={[{ label: t('nav.documents') }, { label: t('documents.generated.title') }]}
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
          <EmptyState
            title={t('documents.generated.emptyTitle')}
            description={t('documents.generated.emptyDescription')}
          />
        }
        columns={[
          {
            key: 'number',
            header: t('documents.documentNumber'),
            render: (row) => <code>{row.documentNumber ?? row.id.slice(0, 8)}</code>,
          },
          {
            key: 'type',
            header: t('documents.documentType'),
            render: (row) => <code>{row.documentTypeCode}</code>,
          },
          {
            key: 'source',
            header: t('documents.source'),
            render: (row) => (
              <span className="inx-secondary">
                {row.sourceType}/{row.sourceId.slice(0, 8)}
              </span>
            ),
          },
          { key: 'file', header: t('documents.fileName'), render: (row) => row.fileName },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'size',
            header: t('documents.size'),
            render: (row) => formatBytes(row.sizeBytes),
          },
          {
            key: 'created',
            header: t('documents.createdAt'),
            render: (row) => new Date(row.createdAt).toISOString().slice(0, 19).replace('T', ' '),
          },
        ]}
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginTop: '1rem',
          gap: '0.75rem',
        }}
      >
        <div className="inx-caption">
          {t('documents.pagination', {
            page: meta.page,
            totalPages: meta.totalPages,
            total: meta.total,
          })}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            {t('common.back')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={page >= meta.totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            {t('documents.next')}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function VariablesPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<DocumentVariable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        const res = await apiFetch<{ items: Omit<DocumentVariable, 'id'>[] }>('/document-variables');
        setItems(res.items.map((v) => ({ ...v, id: v.key })));
        setError(null);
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
        title={t('documents.variables.title')}
        description={t('documents.variables.description')}
        breadcrumbs={[{ label: t('nav.documents') }, { label: t('documents.variables.title') }]}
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
          <EmptyState
            title={t('documents.variables.emptyTitle')}
            description={t('documents.variables.emptyDescription')}
          />
        }
        columns={[
          {
            key: 'key',
            header: t('documents.variableKey'),
            render: (row) => <code>{`{{${row.key}}}`}</code>,
          },
          { key: 'label', header: t('common.name'), render: (row) => row.label },
          { key: 'type', header: t('common.type'), render: (row) => row.type },
          { key: 'source', header: t('documents.variableSource'), render: (row) => row.source },
          {
            key: 'types',
            header: t('documents.allowedTypes'),
            render: (row) =>
              row.allowedDocumentTypes === '*'
                ? '*'
                : row.allowedDocumentTypes.join(', '),
          },
        ]}
      />
    </div>
  );
}

export function DocumentTypesPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<(DocumentType & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        const res = await apiFetch<{ items: DocumentType[] }>('/document-types');
        setItems(res.items);
        setError(null);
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
        title={t('documents.types.title')}
        description={t('documents.types.description')}
        breadcrumbs={[{ label: t('nav.documents') }, { label: t('documents.types.title') }]}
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
          <EmptyState
            title={t('documents.types.emptyTitle')}
            description={t('documents.types.emptyDescription')}
          />
        }
        columns={[
          { key: 'code', header: t('common.code'), render: (row) => <code>{row.code}</code> },
          { key: 'name', header: t('common.name'), render: (row) => row.name },
        ]}
      />
    </div>
  );
}
