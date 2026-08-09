import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  DataTable,
  EmptyState,
  StatusBadge,
  TextInput,
  TextSelect,
  useToast,
} from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type TabId = 'overview' | 'subClasses' | 'covers' | 'risks' | 'fields' | 'versions';

type VersionRow = {
  id: string;
  versionNumber: number;
  status: string;
  createdAt?: string;
};

type CoverOption = {
  id: string;
  code: string;
  nameKey: string;
};

type RiskOption = {
  id: string;
  code: string;
  nameKey: string;
};

type FieldOption = {
  id: string;
  configurationItemId: string;
  code: string;
  label: string;
  labelKey?: string;
};

type ProductDetail = {
  id: string;
  code: string;
  nameKey: string;
  businessStatus: string;
  supportedCurrencies: string[];
  supportedLocales: string[];
  lob: { id: string; code: string; nameKey: string } | null;
  subClasses: Array<{ id: string; code: string; nameKey: string; status: string }>;
  coverAssignments: Array<{
    id: string;
    assignmentKind: string;
    cover: { id: string; code: string; nameKey: string };
  }>;
  risks: Array<{
    id: string;
    isPrimary: boolean;
    riskType: { id: string; code: string; nameKey: string };
  }>;
  fieldAssignments: Array<{
    id: string;
    fieldItemId: string;
    section: string | null;
    targetType: string;
  }>;
  versions: VersionRow[];
};

export function ProductDetailPage() {
  const { id = '' } = useParams();
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabId>('overview');
  const [detail, setDetail] = useState<ProductDetail | null>(null);
  const [covers, setCovers] = useState<CoverOption[]>([]);
  const [risks, setRisks] = useState<RiskOption[]>([]);
  const [fields, setFields] = useState<FieldOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [subCode, setSubCode] = useState('');
  const [subNameKey, setSubNameKey] = useState('');
  const [coverId, setCoverId] = useState('');
  const [riskTypeId, setRiskTypeId] = useState('');
  const [fieldItemId, setFieldItemId] = useState('');

  const fieldById = useMemo(
    () => new Map(fields.map((f) => [f.configurationItemId, f])),
    [fields],
  );

  const load = useCallback(async () => {
    try {
      const [product, coverList, riskList, fieldList] = await Promise.all([
        apiFetch<ProductDetail>(`/insurance/products/${id}`),
        apiFetch<{ items: CoverOption[] }>('/insurance/covers'),
        apiFetch<{ items: RiskOption[] }>('/insurance/risk-types'),
        apiFetch<{ items: FieldOption[] }>('/fields'),
      ]);
      setDetail(product);
      setCovers(coverList.items);
      setRisks(riskList.items);
      setFields(fieldList.items);
      setCoverId((prev) => prev || coverList.items[0]?.id || '');
      setRiskTypeId((prev) => prev || riskList.items[0]?.id || '');
      setFieldItemId((prev) => prev || fieldList.items[0]?.configurationItemId || '');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (subCode.trim()) {
      setSubNameKey(`subclass.${subCode.trim().toLowerCase()}`);
    }
  }, [subCode]);

  const latestVersion = detail?.versions[0];

  async function addSubClass(event: FormEvent) {
    event.preventDefault();
    if (!subCode.trim()) return;
    setSaving(true);
    try {
      await apiFetch(`/insurance/products/${id}/sub-classes`, {
        method: 'POST',
        body: JSON.stringify({
          code: subCode.trim(),
          nameKey: subNameKey.trim() || `subclass.${subCode.trim().toLowerCase()}`,
        }),
      });
      setSubCode('');
      setSubNameKey('');
      toast.push(t('insurance.created'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  async function addCover(event: FormEvent) {
    event.preventDefault();
    if (!coverId) return;
    setSaving(true);
    try {
      await apiFetch(`/insurance/products/${id}/cover-assignments`, {
        method: 'POST',
        body: JSON.stringify({ coverId }),
      });
      toast.push(t('insurance.created'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  async function addRisk(event: FormEvent) {
    event.preventDefault();
    if (!riskTypeId) return;
    setSaving(true);
    try {
      await apiFetch(`/insurance/products/${id}/risks`, {
        method: 'POST',
        body: JSON.stringify({ riskTypeId }),
      });
      toast.push(t('insurance.created'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  async function addField(event: FormEvent) {
    event.preventDefault();
    if (!fieldItemId) return;
    setSaving(true);
    try {
      await apiFetch(`/insurance/products/${id}/field-assignments`, {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'PRODUCT',
          targetId: id,
          fieldItemId,
        }),
      });
      toast.push(t('insurance.created'), 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  async function transition(versionId: string, toStatus: string) {
    setSaving(true);
    try {
      await apiFetch(`/insurance/products/${id}/versions/${versionId}/transition`, {
        method: 'POST',
        body: JSON.stringify({ toStatus }),
      });
      toast.push(
        toStatus === 'PUBLISHED' ? t('insurance.published') : t('insurance.updated'),
        'success',
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  if (!detail) {
    return <div className="inx-secondary">{error ?? t('common.loading')}</div>;
  }

  const tabs: Array<{ id: TabId; labelKey: string }> = [
    { id: 'overview', labelKey: 'insurance.tab.overview' },
    { id: 'subClasses', labelKey: 'insurance.tab.subClasses' },
    { id: 'covers', labelKey: 'insurance.tab.covers' },
    { id: 'risks', labelKey: 'insurance.tab.risks' },
    { id: 'fields', labelKey: 'insurance.tab.fields' },
    { id: 'versions', labelKey: 'insurance.tab.versions' },
  ];

  return (
    <div>
      <StudioPageHeader
        title={t(detail.nameKey)}
        description={detail.code}
        breadcrumbs={[
          { label: t('nav.insurance') },
          { label: t('nav.products'), to: '/insurance/products' },
          { label: detail.code },
        ]}
        actions={
          <Button size="sm" variant="secondary" onClick={() => navigate('/insurance/products')}>
            {t('nav.products')}
          </Button>
        }
      />

      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <div className="inx-tabs" role="tablist">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`inx-tab${tab === item.id ? ' inx-tab--active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <Card header={<h2 className="inx-card-title">{t('insurance.tab.overview')}</h2>}>
          <div style={{ display: 'grid', gap: '0.65rem' }}>
            <p>
              <span className="inx-caption">{t('common.code')}: </span>
              <code>{detail.code}</code>
            </p>
            <p>
              <span className="inx-caption">{t('insurance.businessStatus')}: </span>
              <StatusBadge status={detail.businessStatus} />
            </p>
            <p>
              <span className="inx-caption">{t('insurance.configStatus')}: </span>
              {latestVersion ? <StatusBadge status={latestVersion.status} /> : '—'}
            </p>
            <p>
              <span className="inx-caption">{t('nav.lobs')}: </span>
              {detail.lob ? t(detail.lob.nameKey) : '—'}
            </p>
            <p>
              <span className="inx-caption">{t('insurance.supportedCurrencies')}: </span>
              {detail.supportedCurrencies.length ? detail.supportedCurrencies.join(', ') : '—'}
            </p>
            <p>
              <span className="inx-caption">{t('experience.languages')}: </span>
              {detail.supportedLocales.length ? detail.supportedLocales.join(', ') : '—'}
            </p>
          </div>
        </Card>
      ) : null}

      {tab === 'subClasses' ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {hasPermission('INSURANCE_PRODUCT:EDIT') ? (
            <Card header={<h2 className="inx-card-title">{t('insurance.addSubClass')}</h2>}>
              <form
                onSubmit={(e) => void addSubClass(e)}
                style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}
              >
                <TextInput label={t('common.code')} value={subCode} onChange={(e) => setSubCode(e.target.value)} required />
                <TextInput label={t('common.name')} value={subNameKey} onChange={(e) => setSubNameKey(e.target.value)} required />
                <div style={{ gridColumn: '1 / -1' }}>
                  <Button type="submit" loading={saving}>
                    {t('insurance.addSubClass')}
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}
          <DataTable
            rows={detail.subClasses}
            empty={<EmptyState title={t('insurance.tab.subClasses')} />}
            columns={[
              { key: 'code', header: t('common.code'), render: (row) => <code>{row.code}</code> },
              { key: 'name', header: t('common.name'), render: (row) => t(row.nameKey) },
              { key: 'status', header: t('common.status'), render: (row) => <StatusBadge status={row.status} /> },
            ]}
          />
        </div>
      ) : null}

      {tab === 'covers' ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {hasPermission('INSURANCE_PRODUCT:EDIT') ? (
            <Card header={<h2 className="inx-card-title">{t('insurance.addCover')}</h2>}>
              <form onSubmit={(e) => void addCover(e)} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'end' }}>
                <TextSelect label={t('nav.covers')} value={coverId} onChange={(e) => setCoverId(e.target.value)}>
                  {covers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {t(c.nameKey)} ({c.code})
                    </option>
                  ))}
                </TextSelect>
                <Button type="submit" loading={saving}>
                  {t('insurance.addCover')}
                </Button>
              </form>
            </Card>
          ) : null}
          <DataTable
            rows={detail.coverAssignments}
            empty={<EmptyState title={t('insurance.tab.covers')} />}
            columns={[
              {
                key: 'code',
                header: t('common.code'),
                render: (row) => <code>{row.cover.code}</code>,
              },
              {
                key: 'name',
                header: t('common.name'),
                render: (row) => t(row.cover.nameKey),
              },
              {
                key: 'kind',
                header: t('config.scope'),
                render: (row) => row.assignmentKind,
              },
            ]}
          />
        </div>
      ) : null}

      {tab === 'risks' ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {hasPermission('INSURANCE_PRODUCT:EDIT') ? (
            <Card header={<h2 className="inx-card-title">{t('insurance.addRisk')}</h2>}>
              <form onSubmit={(e) => void addRisk(e)} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'end' }}>
                <TextSelect label={t('nav.risks')} value={riskTypeId} onChange={(e) => setRiskTypeId(e.target.value)}>
                  {risks.map((r) => (
                    <option key={r.id} value={r.id}>
                      {t(r.nameKey)} ({r.code})
                    </option>
                  ))}
                </TextSelect>
                <Button type="submit" loading={saving}>
                  {t('insurance.addRisk')}
                </Button>
              </form>
            </Card>
          ) : null}
          <DataTable
            rows={detail.risks}
            empty={<EmptyState title={t('insurance.tab.risks')} />}
            columns={[
              {
                key: 'code',
                header: t('common.code'),
                render: (row) => <code>{row.riskType.code}</code>,
              },
              {
                key: 'name',
                header: t('common.name'),
                render: (row) => t(row.riskType.nameKey),
              },
              {
                key: 'primary',
                header: t('common.status'),
                render: (row) => (row.isPrimary ? <StatusBadge status="ACTIVE" /> : '—'),
              },
            ]}
          />
        </div>
      ) : null}

      {tab === 'fields' ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {hasPermission('INSURANCE_PRODUCT:EDIT') ? (
            <Card header={<h2 className="inx-card-title">{t('insurance.addField')}</h2>}>
              <form onSubmit={(e) => void addField(e)} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'end' }}>
                <TextSelect label={t('nav.fields')} value={fieldItemId} onChange={(e) => setFieldItemId(e.target.value)}>
                  {fields.map((f) => (
                    <option key={f.configurationItemId} value={f.configurationItemId}>
                      {f.labelKey ? t(f.labelKey) : f.label} ({f.code})
                    </option>
                  ))}
                </TextSelect>
                <Button type="submit" loading={saving}>
                  {t('insurance.addField')}
                </Button>
              </form>
            </Card>
          ) : null}
          <DataTable
            rows={detail.fieldAssignments}
            empty={<EmptyState title={t('insurance.tab.fields')} />}
            columns={[
              {
                key: 'code',
                header: t('common.code'),
                render: (row) => {
                  const field = fieldById.get(row.fieldItemId);
                  return field ? <code>{field.code}</code> : row.fieldItemId.slice(0, 8);
                },
              },
              {
                key: 'label',
                header: t('fields.label'),
                render: (row) => {
                  const field = fieldById.get(row.fieldItemId);
                  if (!field) return '—';
                  return field.labelKey ? t(field.labelKey) : field.label;
                },
              },
              {
                key: 'section',
                header: t('config.scope'),
                render: (row) => row.section ?? row.targetType,
              },
            ]}
          />
        </div>
      ) : null}

      {tab === 'versions' ? (
        <DataTable
          rows={detail.versions}
          empty={<EmptyState title={t('insurance.tab.versions')} />}
          columns={[
            {
              key: 'version',
              header: t('config.versions'),
              render: (row) => `v${row.versionNumber}`,
            },
            {
              key: 'status',
              header: t('common.status'),
              render: (row) => <StatusBadge status={row.status} />,
            },
            {
              key: 'actions',
              header: t('common.actions'),
              render: (row) => (
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  {hasPermission('INSURANCE_PRODUCT:VALIDATE') && row.status === 'DRAFT' ? (
                    <Button size="sm" loading={saving} onClick={() => void transition(row.id, 'VALIDATED')}>
                      {t('insurance.validate')}
                    </Button>
                  ) : null}
                  {hasPermission('INSURANCE_PRODUCT:PUBLISH') && row.status === 'APPROVED' ? (
                    <Button size="sm" loading={saving} onClick={() => void transition(row.id, 'PUBLISHED')}>
                      {t('insurance.publish')}
                    </Button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      ) : null}
    </div>
  );
}
