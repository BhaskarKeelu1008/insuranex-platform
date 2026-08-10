import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Badge,
  BrandLogo,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  EmptyState,
  StatusBadge,
  TextInput,
  TextSelect,
  useToast,
  type BadgeTone,
} from '@insuranex/ui';
import { Building2, CheckCircle2, Circle, Lock, SkipForward } from 'lucide-react';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type Tenant = {
  id: string;
  code: string;
  name: string;
  displayName?: string | null;
  legalName?: string | null;
  registrationNumber?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  countryCode?: string | null;
  address?: string | null;
  website?: string | null;
  status: string;
  versionNumber: number;
  activatedAt?: string | null;
  suspendedAt?: string | null;
  deactivatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

type PageMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type OnboardingRecord = {
  id: string;
  status: string;
  progressPercent: number;
  currentStepCode?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
};

type OnboardingStep = {
  id: string;
  stepCode: string;
  name: string;
  description?: string | null;
  category: string;
  sortOrder: number;
  required: boolean;
  status: string;
  dependsOn?: string[] | null;
  setupRouteKey?: string | null;
  setupPath?: string | null;
  completedAt?: string | null;
};

type ReadinessCheck = {
  code: string;
  category: string;
  status: 'PASS' | 'FAIL' | 'SKIP' | 'WARN';
  required: boolean;
  messageCode?: string;
};

type ReadinessResult = {
  ready: boolean;
  checks: ReadinessCheck[];
};

type TenantDetailResponse = {
  tenant: Tenant;
  onboarding: OnboardingRecord | null;
  readiness: ReadinessResult;
};

type OnboardingTemplate = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  status: string;
};

type Invitation = {
  id: string;
  email: string;
  roleCode: string;
  status: string;
  expiresAt: string;
  createdAt: string;
};

type TenantAction = 'activate' | 'suspend' | 'deactivate';

function normalizeSetupPath(path: string | null | undefined, tenantId: string): string | null {
  if (!path) return null;
  let normalized = path.replace(':tenantId', tenantId).replace(/^\/saas\/tenants\//, '/platform/tenants/');
  if (normalized.endsWith('/profile')) {
    normalized = `${normalized.replace(/\/profile$/, '')}?tab=profile`;
  }
  return normalized;
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  return new Date(value).toLocaleString();
}

function stepIcon(status: string) {
  if (status === 'COMPLETED') return <CheckCircle2 size={18} color="var(--inx-color-success, #059669)" />;
  if (status === 'BLOCKED') return <Lock size={18} color="var(--inx-color-warning, #d97706)" />;
  if (status === 'SKIPPED') return <SkipForward size={18} />;
  return <Circle size={18} opacity={0.45} />;
}

function readinessTone(status: ReadinessCheck['status']): BadgeTone {
  if (status === 'PASS') return 'success';
  if (status === 'FAIL') return 'danger';
  if (status === 'WARN') return 'warning';
  return 'neutral';
}

// ── Platform dashboard ────────────────────────────────────────

export function PlatformTenantsDashboardPage() {
  const { t } = useExperience();
  const { hasPermission } = useAuth();
  const [dash, setDash] = useState<Record<string, number> | null>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const canCreate = hasPermission('TENANT:CREATE');

  const load = useCallback(() => {
    void Promise.all([
      apiFetch<Record<string, number>>('/platform/tenants/dashboard'),
      apiFetch<{ items: Tenant[] }>(`/tenants?pageSize=100${statusFilter ? `&status=${encodeURIComponent(statusFilter)}` : ''}`),
    ])
      .then(([metrics, list]) => {
        setDash(metrics);
        setTenants(list.items);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tenants;
    return tenants.filter(
      (row) =>
        row.code.toLowerCase().includes(q) ||
        row.name.toLowerCase().includes(q) ||
        (row.displayName ?? '').toLowerCase().includes(q),
    );
  }, [search, tenants]);

  const cards = [
    { key: 'total', label: t('tenants.metrics.total') || 'Total tenants' },
    { key: 'active', label: t('tenants.metrics.active') || 'Active' },
    { key: 'provisioning', label: t('tenants.metrics.provisioning') || 'Provisioning' },
    { key: 'suspended', label: t('tenants.metrics.suspended') || 'Suspended' },
    { key: 'onboarding', label: t('tenants.metrics.onboarding') || 'Onboarding' },
  ];

  return (
    <div>
      <StudioPageHeader
        title={t('tenants.dashboard.title') || 'Platform tenants'}
        description={t('tenants.dashboard.description') || 'SaaS administration — monitor tenant lifecycle and onboarding.'}
        actions={
          canCreate ? (
            <Link to="/platform/tenants/new">
              <Button>{t('tenants.create') || 'Create tenant'}</Button>
            </Link>
          ) : null
        }
      />
      {error ? <Alert tone="error">{error}</Alert> : null}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 12,
          marginBottom: 24,
        }}
      >
        {cards.map((c) => (
          <Card key={c.key} style={{ padding: 16 }}>
            <div style={{ fontSize: 12, opacity: 0.7 }}>{c.label}</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{dash?.[c.key] ?? '—'}</div>
          </Card>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap', alignItems: 'end' }}>
        <div style={{ flex: '1 1 220px', maxWidth: 360 }}>
          <TextInput
            label={t('common.search') || 'Search'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('tenants.searchPlaceholder') || 'Code or name…'}
          />
        </div>
        <div style={{ width: 200 }}>
          <TextSelect label={t('common.status') || 'Status'} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">{t('common.all') || 'All'}</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="PROVISIONING">PROVISIONING</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="DEACTIVATED">DEACTIVATED</option>
          </TextSelect>
        </div>
        <Link to="/platform/tenants/list">
          <Button variant="secondary">{t('tenants.viewAll') || 'Full list'}</Button>
        </Link>
      </div>

      <DataTable
        rows={filtered}
        empty={<EmptyState title={t('tenants.empty') || 'No tenants'} description={t('tenants.emptyDescription') || 'Create a tenant to begin onboarding.'} icon={<Building2 />} />}
        columns={[
          { key: 'code', header: t('tenants.code') || 'Code', render: (row) => <code>{row.code}</code> },
          { key: 'name', header: t('tenants.name') || 'Name', render: (row) => row.displayName ?? row.name },
          {
            key: 'status',
            header: t('common.status') || 'Status',
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'created',
            header: t('tenants.created') || 'Created',
            render: (row) => formatDate(row.createdAt),
          },
          {
            key: 'id',
            header: '',
            render: (row) => <Link to={`/platform/tenants/${row.id}`}>{t('common.open') || 'Open'}</Link>,
          },
        ]}
      />
    </div>
  );
}

// ── Paginated list ──────────────────────────────────────────

export function TenantsListPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<Tenant[]>([]);
  const [meta, setMeta] = useState<PageMeta>({ page: 1, pageSize: 25, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = status ? `&status=${encodeURIComponent(status)}` : '';
      const res = await apiFetch<{ items: Tenant[]; meta: PageMeta }>(`/tenants?page=${page}&pageSize=25${q}`);
      setItems(res.items);
      setMeta(res.meta);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [page, status, t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <StudioPageHeader
        title={t('tenants.list.title') || 'All tenants'}
        breadcrumbs={[
          { label: t('tenants.dashboard.title') || 'Platform tenants', to: '/platform/tenants' },
          { label: t('tenants.list.title') || 'All tenants' },
        ]}
      />
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div style={{ marginBottom: 12, maxWidth: 240 }}>
        <TextSelect label={t('common.status') || 'Status'} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">{t('common.all') || 'All'}</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="PROVISIONING">PROVISIONING</option>
          <option value="SUSPENDED">SUSPENDED</option>
          <option value="DEACTIVATED">DEACTIVATED</option>
        </TextSelect>
      </div>
      <DataTable
        loading={loading}
        rows={items}
        empty={<EmptyState title={t('tenants.empty') || 'No tenants'} />}
        columns={[
          { key: 'code', header: t('tenants.code') || 'Code', render: (r) => <code>{r.code}</code> },
          { key: 'name', header: t('tenants.name') || 'Name', render: (r) => r.displayName ?? r.name },
          { key: 'status', header: t('common.status') || 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'updated', header: t('common.updated') || 'Updated', render: (r) => formatDate(r.updatedAt) },
          { key: 'id', header: '', render: (r) => <Link to={`/platform/tenants/${r.id}`}>{t('common.open') || 'Open'}</Link> },
        ]}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16, alignItems: 'center' }}>
        <span className="inx-caption">
          {t('documents.pagination', { page: meta.page, totalPages: meta.totalPages, total: meta.total }) ||
            `Page ${meta.page} of ${meta.totalPages} (${meta.total} total)`}
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="secondary" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
            {t('common.back') || 'Back'}
          </Button>
          <Button variant="secondary" size="sm" disabled={page >= meta.totalPages || loading} onClick={() => setPage((p) => p + 1)}>
            {t('documents.next') || 'Next'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Create tenant ───────────────────────────────────────────

export function TenantCreatePage() {
  const { t } = useExperience();
  const toast = useToast();
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<OnboardingTemplate[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [website, setWebsite] = useState('');
  const [defaultLocale, setDefaultLocale] = useState('en-US');
  const [timezone, setTimezone] = useState('UTC');
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [templateCode, setTemplateCode] = useState('STANDARD_INSURANCE_TENANT');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminFirstName, setAdminFirstName] = useState('');
  const [adminLastName, setAdminLastName] = useState('');

  useEffect(() => {
    void apiFetch<{ items: OnboardingTemplate[] }>('/tenant-onboarding/templates')
      .then((r) => setTemplates(r.items))
      .catch(() => undefined);
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        code,
        name,
        displayName: displayName || undefined,
        legalName: legalName || undefined,
        contactEmail: contactEmail || undefined,
        contactPhone: contactPhone || undefined,
        countryCode: countryCode || undefined,
        website: website || undefined,
        defaultLocale,
        timezone,
        currencyCode,
        templateCode,
      };
      if (adminEmail && adminPassword && adminFirstName && adminLastName) {
        body.admin = {
          email: adminEmail,
          password: adminPassword,
          firstName: adminFirstName,
          lastName: adminLastName,
        };
      }
      const result = await apiFetch<TenantDetailResponse>('/tenants', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify(body),
      });
      toast.push(t('tenants.created') || 'Tenant created', 'success');
      navigate(`/platform/tenants/${result.tenant.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('tenants.create.title') || 'Create tenant'}
        breadcrumbs={[
          { label: t('tenants.dashboard.title') || 'Platform tenants', to: '/platform/tenants' },
          { label: t('tenants.create.title') || 'Create tenant' },
        ]}
      />
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Card style={{ padding: 20, maxWidth: 720 }}>
        <form onSubmit={(e) => void submit(e)} style={{ display: 'grid', gap: 14 }}>
          <h3 className="inx-section-title">{t('tenants.section.identity') || 'Identity'}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <TextInput label={t('tenants.code') || 'Code'} value={code} onChange={(e) => setCode(e.target.value)} required />
            <TextInput label={t('tenants.name') || 'Name'} value={name} onChange={(e) => setName(e.target.value)} required />
            <TextInput label={t('tenants.displayName') || 'Display name'} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            <TextInput label={t('tenants.legalName') || 'Legal name'} value={legalName} onChange={(e) => setLegalName(e.target.value)} />
          </div>

          <h3 className="inx-section-title">{t('tenants.section.profile') || 'Profile'}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <TextInput label={t('tenants.contactEmail') || 'Contact email'} type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
            <TextInput label={t('tenants.contactPhone') || 'Contact phone'} value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
            <TextInput label={t('tenants.countryCode') || 'Country code'} value={countryCode} onChange={(e) => setCountryCode(e.target.value)} />
            <TextInput label={t('tenants.website') || 'Website'} value={website} onChange={(e) => setWebsite(e.target.value)} />
          </div>

          <h3 className="inx-section-title">{t('tenants.section.defaults') || 'Defaults'}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <TextInput label={t('experience.locale') || 'Locale'} value={defaultLocale} onChange={(e) => setDefaultLocale(e.target.value)} />
            <TextInput label={t('experience.timezone') || 'Timezone'} value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            <TextInput label={t('experience.currency') || 'Currency'} value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value)} />
          </div>
          <TextSelect label={t('tenants.template') || 'Onboarding template'} value={templateCode} onChange={(e) => setTemplateCode(e.target.value)}>
            <option value="STANDARD_INSURANCE_TENANT">STANDARD_INSURANCE_TENANT</option>
            {templates.map((tpl) => (
              <option key={tpl.id} value={tpl.code}>
                {tpl.name} ({tpl.code})
              </option>
            ))}
          </TextSelect>

          <h3 className="inx-section-title">{t('tenants.section.admin') || 'Initial admin (optional)'}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <TextInput label={t('users.email') || 'Email'} type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} />
            <TextInput label={t('auth.password') || 'Password'} type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} />
            <TextInput label={t('users.firstName') || 'First name'} value={adminFirstName} onChange={(e) => setAdminFirstName(e.target.value)} />
            <TextInput label={t('users.lastName') || 'Last name'} value={adminLastName} onChange={(e) => setAdminLastName(e.target.value)} />
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <Button type="submit" loading={submitting}>
              {t('tenants.create') || 'Create tenant'}
            </Button>
            <Link to="/platform/tenants">
              <Button type="button" variant="secondary">
                {t('common.cancel') || 'Cancel'}
              </Button>
            </Link>
          </div>
        </form>
      </Card>
    </div>
  );
}

// ── Tenant detail ───────────────────────────────────────────

type DetailTab = 'overview' | 'profile' | 'onboarding' | 'readiness';

export function TenantDetailPage() {
  const { id } = useParams();
  const { t, context } = useExperience();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get('tab') as DetailTab) || 'overview';
  const [data, setData] = useState<TenantDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<TenantAction | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [editName, setEditName] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editContactEmail, setEditContactEmail] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const canEdit = hasPermission('TENANT:EDIT') || hasPermission('TENANT:CREATE');

  const load = useCallback(() => {
    if (!id) return;
    void apiFetch<TenantDetailResponse>(`/tenants/${id}`)
      .then((res) => {
        setData(res);
        setEditName(res.tenant.name);
        setEditDisplayName(res.tenant.displayName ?? '');
        setEditContactEmail(res.tenant.contactEmail ?? '');
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function runAction(action: TenantAction) {
    if (!id) return;
    setActionLoading(true);
    try {
      await apiFetch(`/tenants/${id}/${action}`, { method: 'POST' });
      toast.push(t(`tenants.action.${action}`) || `Tenant ${action}d`, 'success');
      setPendingAction(null);
      load();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setActionLoading(false);
    }
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (!id || !data) return;
    setSavingProfile(true);
    try {
      await apiFetch(`/tenants/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          displayName: editDisplayName || null,
          contactEmail: editContactEmail || null,
          expectedVersion: data.tenant.versionNumber,
        }),
      });
      toast.push(t('common.saved') || 'Saved', 'success');
      load();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  if (!data) {
    return <div style={{ padding: 24 }}>{error ? <Alert tone="error">{error}</Alert> : t('common.loading') || 'Loading…'}</div>;
  }

  const { tenant, onboarding, readiness } = data;
  const tabs: { id: DetailTab; label: string }[] = [
    { id: 'overview', label: t('tenants.tab.overview') || 'Overview' },
    { id: 'profile', label: t('tenants.tab.profile') || 'Profile' },
    { id: 'onboarding', label: t('tenants.tab.onboarding') || 'Onboarding' },
    { id: 'readiness', label: t('tenants.tab.readiness') || 'Readiness' },
  ];

  return (
    <div>
      <StudioPageHeader
        title={tenant.displayName ?? tenant.name}
        description={`${tenant.code} · v${tenant.versionNumber}`}
        breadcrumbs={[
          { label: t('tenants.dashboard.title') || 'Platform tenants', to: '/platform/tenants' },
          { label: tenant.code },
        ]}
        actions={
          canEdit ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {tenant.status !== 'ACTIVE' ? (
                <Button variant="primary" size="sm" onClick={() => setPendingAction('activate')}>
                  {t('tenants.activate') || 'Activate'}
                </Button>
              ) : null}
              {tenant.status === 'ACTIVE' ? (
                <Button variant="secondary" size="sm" onClick={() => setPendingAction('suspend')}>
                  {t('tenants.suspend') || 'Suspend'}
                </Button>
              ) : null}
              {tenant.status !== 'DEACTIVATED' ? (
                <Button variant="danger" size="sm" onClick={() => setPendingAction('deactivate')}>
                  {t('tenants.deactivate') || 'Deactivate'}
                </Button>
              ) : null}
              <Link to={`/platform/tenants/${id}/invitations`}>
                <Button variant="secondary" size="sm">
                  {t('tenants.invitations') || 'Invitations'}
                </Button>
              </Link>
            </div>
          ) : null
        }
      />

      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        <StatusBadge status={tenant.status} />
        {onboarding ? <StatusBadge status={onboarding.status} /> : null}
        <StatusBadge status={readiness.ready ? 'READY' : 'NOT_READY'} />
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {tabs.map((item) => (
          <Button
            key={item.id}
            variant={tab === item.id ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setSearchParams({ tab: item.id })}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {tab === 'overview' ? (
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
          <Card style={{ padding: 16 }}>
            <h3 className="inx-section-title">{t('tenants.lifecycle') || 'Lifecycle'}</h3>
            <dl style={{ margin: 0, fontSize: 14, display: 'grid', gap: 8 }}>
              <div>
                <dt className="inx-caption">{t('common.status') || 'Status'}</dt>
                <dd>
                  <StatusBadge status={tenant.status} />
                </dd>
              </div>
              <div>
                <dt className="inx-caption">{t('tenants.activated') || 'Activated'}</dt>
                <dd>{formatDate(tenant.activatedAt)}</dd>
              </div>
              <div>
                <dt className="inx-caption">{t('tenants.created') || 'Created'}</dt>
                <dd>{formatDate(tenant.createdAt)}</dd>
              </div>
            </dl>
          </Card>
          <Card style={{ padding: 16 }}>
            <h3 className="inx-section-title">{t('tenants.onboarding.progress') || 'Onboarding progress'}</h3>
            {onboarding ? (
              <>
                <div style={{ fontSize: 32, fontWeight: 700 }}>{onboarding.progressPercent}%</div>
                <p className="inx-secondary">{onboarding.currentStepCode ?? '—'}</p>
                <Link to={`/platform/tenants/${id}/onboarding`}>
                  <Button variant="secondary" size="sm">
                    {t('tenants.openOnboarding') || 'Open onboarding wizard'}
                  </Button>
                </Link>
              </>
            ) : (
              <EmptyState title={t('tenants.onboarding.notStarted') || 'Not started'} />
            )}
          </Card>
          <Card style={{ padding: 16 }}>
            <h3 className="inx-section-title">{t('tenants.readiness.title') || 'Readiness'}</h3>
            <StatusBadge status={readiness.ready ? 'READY' : 'NOT_READY'} />
            <p className="inx-secondary" style={{ marginTop: 8 }}>
              {readiness.checks.filter((c) => c.required && c.status === 'FAIL').length}{' '}
              {t('tenants.readiness.blocking') || 'blocking checks'}
            </p>
            <Link to={`/platform/tenants/${id}/readiness`}>
              <Button variant="secondary" size="sm">
                {t('tenants.openReadiness') || 'View checklist'}
              </Button>
            </Link>
          </Card>
          <Card style={{ padding: 16 }}>
            <h3 className="inx-section-title">{t('tenants.brandingPreview') || 'Branding preview'}</h3>
            <BrandLogo logoUrl={context?.theme.branding.logoUrl} height={40} />
            <p className="inx-secondary" style={{ marginTop: 12 }}>
              {t('tenants.brandingHint') || 'Configure logo, colors, and locale in Experience.'}
            </p>
            <Link to="/experience">
              <Button variant="secondary" size="sm">
                {t('nav.experience') || 'Experience'}
              </Button>
            </Link>
          </Card>
        </div>
      ) : null}

      {tab === 'profile' ? (
        <Card style={{ padding: 20, maxWidth: 640 }}>
          <form onSubmit={(e) => void saveProfile(e)} style={{ display: 'grid', gap: 12 }}>
            <TextInput label={t('tenants.name') || 'Name'} value={editName} onChange={(e) => setEditName(e.target.value)} disabled={!canEdit} />
            <TextInput label={t('tenants.displayName') || 'Display name'} value={editDisplayName} onChange={(e) => setEditDisplayName(e.target.value)} disabled={!canEdit} />
            <TextInput label={t('tenants.contactEmail') || 'Contact email'} value={editContactEmail} onChange={(e) => setEditContactEmail(e.target.value)} disabled={!canEdit} />
            <div className="inx-caption">
              {t('tenants.legalName') || 'Legal name'}: {tenant.legalName ?? '—'}
            </div>
            {canEdit ? (
              <Button type="submit" loading={savingProfile}>
                {t('common.save') || 'Save'}
              </Button>
            ) : null}
          </form>
        </Card>
      ) : null}

      {tab === 'onboarding' ? (
        <div>
          <Link to={`/platform/tenants/${id}/onboarding`}>
            <Button>{t('tenants.openOnboarding') || 'Open onboarding wizard'}</Button>
          </Link>
        </div>
      ) : null}

      {tab === 'readiness' ? (
        <TenantReadinessContent tenantId={id!} initial={readiness} embedded />
      ) : null}

      <ConfirmDialog
        open={pendingAction !== null}
        title={t(`tenants.confirm.${pendingAction}.title`) || `Confirm ${pendingAction}`}
        description={
          t(`tenants.confirm.${pendingAction}.description`) ||
          `Are you sure you want to ${pendingAction} tenant "${tenant.code}"?`
        }
        confirmLabel={t(`tenants.${pendingAction}`) || pendingAction || 'Confirm'}
        tone={pendingAction === 'deactivate' ? 'danger' : 'primary'}
        loading={actionLoading}
        onClose={() => setPendingAction(null)}
        onConfirm={() => pendingAction && void runAction(pendingAction)}
      />
    </div>
  );
}

// ── Onboarding wizard ───────────────────────────────────────

type OnboardingViewProps = {
  tenantId: string;
  breadcrumbs?: Array<{ label: string; to?: string }>;
};

function TenantOnboardingWizard({ tenantId, breadcrumbs }: OnboardingViewProps) {
  const { t } = useExperience();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [onboarding, setOnboarding] = useState<OnboardingRecord | null>(null);
  const [steps, setSteps] = useState<OnboardingStep[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const canEdit = hasPermission('ONBOARDING:EDIT') || hasPermission('TENANT:CREATE');

  const load = useCallback(() => {
    setLoading(true);
    void apiFetch<{ onboarding: OnboardingRecord | null; steps: OnboardingStep[] }>(`/tenants/${tenantId}/onboarding`)
      .then((res) => {
        setOnboarding(res.onboarding);
        setSteps(res.steps);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  async function completeStep(stepCode: string) {
    try {
      await apiFetch(`/tenants/${tenantId}/onboarding/steps/${encodeURIComponent(stepCode)}/complete`, { method: 'POST' });
      toast.push(t('tenants.onboarding.stepCompleted') || 'Step completed', 'success');
      load();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  async function skipStep(stepCode: string) {
    try {
      await apiFetch(`/tenants/${tenantId}/onboarding/steps/${encodeURIComponent(stepCode)}/skip`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Skipped from Studio onboarding wizard' }),
      });
      toast.push(t('tenants.onboarding.stepSkipped') || 'Step skipped', 'success');
      load();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  async function completeOnboarding() {
    try {
      await apiFetch(`/tenants/${tenantId}/onboarding/complete`, { method: 'POST' });
      toast.push(t('tenants.onboarding.completed') || 'Onboarding marked complete', 'success');
      load();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  const nextStep = steps.find((s) => s.status === 'NOT_STARTED' || s.status === 'IN_PROGRESS' || s.status === 'BLOCKED');

  if (loading && !onboarding) {
    return <div style={{ padding: 24 }}>{t('common.loading') || 'Loading…'}</div>;
  }

  return (
    <div>
      <StudioPageHeader
        title={t('tenants.onboarding.title') || 'Tenant onboarding'}
        description={t('tenants.onboarding.description') || 'Complete setup steps to activate the tenant.'}
        breadcrumbs={breadcrumbs}
        actions={
          canEdit && onboarding ? (
            <Button variant="secondary" onClick={() => void completeOnboarding()}>
              {t('tenants.onboarding.completeAll') || 'Complete onboarding'}
            </Button>
          ) : null
        }
      />
      {error ? <Alert tone="error">{error}</Alert> : null}

      {!onboarding ? (
        <EmptyState
          title={t('tenants.onboarding.notStarted') || 'Onboarding not started'}
          description={t('tenants.onboarding.notStartedHint') || 'Start onboarding from tenant creation or platform admin.'}
        />
      ) : (
        <>
          <Card style={{ padding: 20, marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <div className="inx-caption">{t('tenants.onboarding.progress') || 'Progress'}</div>
                <div style={{ fontSize: 36, fontWeight: 700 }}>{onboarding.progressPercent}%</div>
                <StatusBadge status={onboarding.status} />
              </div>
              {nextStep ? (
                <div>
                  <div className="inx-caption">{t('tenants.onboarding.nextStep') || 'Next step'}</div>
                  <strong>{nextStep.name}</strong>
                </div>
              ) : null}
            </div>
            <div
              style={{
                marginTop: 16,
                height: 8,
                borderRadius: 999,
                background: 'var(--inx-border, #e5e7eb)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${onboarding.progressPercent}%`,
                  height: '100%',
                  background: 'var(--inx-color-primary, #0f766e)',
                  transition: 'width 0.3s ease',
                }}
              />
            </div>
          </Card>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {steps.map((step) => {
              const setupLink = normalizeSetupPath(step.setupPath, tenantId);
              return (
                <Card key={step.id} style={{ padding: 16, opacity: step.status === 'BLOCKED' ? 0.85 : 1 }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    {stepIcon(step.status)}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                        <div>
                          <strong>{step.name}</strong>
                          <span className="inx-caption" style={{ marginLeft: 8 }}>
                            {step.category}
                            {step.required ? '' : ` · ${t('common.optional') || 'optional'}`}
                          </span>
                        </div>
                        <StatusBadge status={step.status} />
                      </div>
                      {step.description ? <p className="inx-secondary" style={{ marginTop: 6 }}>{step.description}</p> : null}
                      {step.dependsOn?.length ? (
                        <p className="inx-caption" style={{ marginTop: 6 }}>
                          {t('tenants.onboarding.dependsOn') || 'Depends on'}: {step.dependsOn.join(', ')}
                        </p>
                      ) : null}
                      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                        {setupLink ? (
                          <Link to={setupLink}>
                            <Button size="sm" variant="secondary">
                              {t('tenants.onboarding.openSetup') || 'Open setup'}
                            </Button>
                          </Link>
                        ) : null}
                        {canEdit && step.status !== 'COMPLETED' && step.status !== 'SKIPPED' ? (
                          <>
                            <Button size="sm" onClick={() => void completeStep(step.stepCode)} disabled={step.status === 'BLOCKED'}>
                              {t('tenants.onboarding.markComplete') || 'Mark complete'}
                            </Button>
                            {!step.required ? (
                              <Button size="sm" variant="ghost" onClick={() => void skipStep(step.stepCode)}>
                                {t('tenants.onboarding.skip') || 'Skip'}
                              </Button>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export function TenantOnboardingPage() {
  const { id } = useParams();
  const { t } = useExperience();
  if (!id) return null;
  return (
    <TenantOnboardingWizard
      tenantId={id}
      breadcrumbs={[
        { label: t('tenants.dashboard.title') || 'Platform tenants', to: '/platform/tenants' },
        { label: t('tenants.onboarding.title') || 'Onboarding' },
      ]}
    />
  );
}

export function CurrentTenantOnboardingPage() {
  const { user } = useAuth();
  const { t } = useExperience();
  const tenantId = user?.tenant?.id;
  if (!tenantId) {
    return <Alert tone="error">{t('tenants.noTenant') || 'No tenant context on your account.'}</Alert>;
  }
  return <TenantOnboardingWizard tenantId={tenantId} />;
}

// ── Readiness ───────────────────────────────────────────────

function TenantReadinessContent({
  tenantId,
  initial,
  embedded,
}: {
  tenantId: string;
  initial?: ReadinessResult;
  embedded?: boolean;
}) {
  const { t } = useExperience();
  const [readiness, setReadiness] = useState<ReadinessResult | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (embedded && initial) return;
    void apiFetch<ReadinessResult>(`/tenants/${tenantId}/readiness`)
      .then(setReadiness)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [tenantId, embedded, initial]);

  if (!readiness) {
    return <div style={{ padding: embedded ? 0 : 24 }}>{error ? <Alert tone="error">{error}</Alert> : t('common.loading') || 'Loading…'}</div>;
  }

  const byCategory = readiness.checks.reduce<Record<string, ReadinessCheck[]>>((acc, check) => {
    (acc[check.category] ??= []).push(check);
    return acc;
  }, {});

  return (
    <div>
      {!embedded ? (
        <StudioPageHeader
          title={t('tenants.readiness.title') || 'Tenant readiness'}
          description={t('tenants.readiness.description') || 'Activation gates — required checks must pass.'}
        />
      ) : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Card style={{ padding: 16, marginBottom: 16 }}>
        <StatusBadge status={readiness.ready ? 'READY' : 'NOT_READY'} />
        <p className="inx-secondary" style={{ marginTop: 8 }}>
          {readiness.ready
            ? t('tenants.readiness.readyMessage') || 'All required checks passed. Tenant may be activated.'
            : t('tenants.readiness.notReadyMessage') || 'Resolve failing checks before activation.'}
        </p>
      </Card>
      {Object.entries(byCategory).map(([category, checks]) => (
        <Card key={category} style={{ padding: 16, marginBottom: 12 }}>
          <h3 className="inx-section-title">{category}</h3>
          <DataTable
            rows={checks.map((check) => ({ ...check, id: check.code }))}
            columns={[
              { key: 'code', header: t('tenants.readiness.check') || 'Check', render: (r) => <code>{r.code}</code> },
              {
                key: 'status',
                header: t('common.status') || 'Status',
                render: (r) => <Badge tone={readinessTone(r.status)}>{r.status}</Badge>,
              },
              {
                key: 'required',
                header: t('tenants.readiness.required') || 'Required',
                render: (r) => (r.required ? t('common.yes') || 'Yes' : t('common.no') || 'No'),
              },
              {
                key: 'message',
                header: t('tenants.readiness.message') || 'Message',
                render: (r) => r.messageCode ?? '—',
              },
            ]}
          />
        </Card>
      ))}
    </div>
  );
}

export function TenantReadinessPage() {
  const { id } = useParams();
  const { t } = useExperience();
  if (!id) return null;
  return (
    <div>
      <StudioPageHeader
        title={t('tenants.readiness.title') || 'Tenant readiness'}
        breadcrumbs={[
          { label: t('tenants.dashboard.title') || 'Platform tenants', to: '/platform/tenants' },
          { label: t('tenants.readiness.title') || 'Readiness' },
        ]}
      />
      <TenantReadinessContent tenantId={id} />
    </div>
  );
}

export function CurrentTenantReadinessPage() {
  const { user } = useAuth();
  const { t } = useExperience();
  const tenantId = user?.tenant?.id;
  if (!tenantId) {
    return <Alert tone="error">{t('tenants.noTenant') || 'No tenant context on your account.'}</Alert>;
  }
  return (
    <div>
      <StudioPageHeader title={t('tenants.readiness.title') || 'Tenant readiness'} />
      <TenantReadinessContent tenantId={tenantId} />
    </div>
  );
}

// ── Invitations ─────────────────────────────────────────────

export function TenantInvitationsPage() {
  const { id } = useParams();
  const { t } = useExperience();
  const toast = useToast();
  const [items, setItems] = useState<Invitation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [roleCode, setRoleCode] = useState('OPERATIONS_USER');
  const [token, setToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    void apiFetch<{ items: Invitation[] }>(`/tenants/${id}/invitations`)
      .then((r) => {
        setItems(r.items);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function invite(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ invitation: Invitation; token: string }>(`/tenants/${id}/invitations`, {
        method: 'POST',
        body: JSON.stringify({ email, roleCode }),
      });
      setToken(res.token);
      setEmail('');
      toast.push(t('tenants.invitation.sent') || 'Invitation created', 'success');
      load();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('tenants.invitations.title') || 'Tenant invitations'}
        breadcrumbs={[
          { label: t('tenants.dashboard.title') || 'Platform tenants', to: '/platform/tenants' },
          { label: t('tenants.invitations.title') || 'Invitations' },
        ]}
      />
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Card style={{ padding: 16, maxWidth: 520, marginBottom: 20 }}>
        <form onSubmit={(e) => void invite(e)} style={{ display: 'grid', gap: 12 }}>
          <TextInput label={t('users.email') || 'Email'} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <TextInput label={t('roles.code') || 'Role code'} value={roleCode} onChange={(e) => setRoleCode(e.target.value)} />
          <Button type="submit" loading={submitting}>
            {t('tenants.invitation.send') || 'Send invitation'}
          </Button>
        </form>
        {token ? (
          <div style={{ marginTop: 12 }}>
            <Alert tone="warning">
              {t('tenants.invitation.tokenOnce') || 'Copy this link now — it will not be shown again:'}{' '}
              <code style={{ wordBreak: 'break-all' }}>
                {`${window.location.origin}/accept-invitation?token=${token}`}
              </code>
            </Alert>
          </div>
        ) : null}
      </Card>
      <DataTable
        rows={items}
        empty={<EmptyState title={t('tenants.invitation.empty') || 'No invitations'} />}
        columns={[
          { key: 'email', header: t('users.email') || 'Email', render: (r) => r.email },
          { key: 'role', header: t('roles.code') || 'Role', render: (r) => r.roleCode },
          { key: 'status', header: t('common.status') || 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'expires', header: t('tenants.invitation.expires') || 'Expires', render: (r) => formatDate(r.expiresAt) },
        ]}
      />
    </div>
  );
}
