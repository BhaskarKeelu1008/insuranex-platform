import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, TextInput, TextSelect, useToast } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type LobRow = {
  id: string;
  code: string;
  nameKey: string;
};

type CoverRow = {
  id: string;
  code: string;
  nameKey: string;
};

type RiskRow = {
  id: string;
  code: string;
  nameKey: string;
};

type FieldRow = {
  id: string;
  configurationItemId: string;
  code: string;
  label: string;
  labelKey?: string;
};

type BuilderStep = 'basic' | 'structure' | 'done';

export function ProductBuilderPage() {
  const { hasPermission } = useAuth();
  const { t } = useExperience();
  const toast = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState<BuilderStep>('basic');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [lobs, setLobs] = useState<LobRow[]>([]);
  const [covers, setCovers] = useState<CoverRow[]>([]);
  const [risks, setRisks] = useState<RiskRow[]>([]);
  const [fields, setFields] = useState<FieldRow[]>([]);

  const [code, setCode] = useState('');
  const [nameKey, setNameKey] = useState('');
  const [lobId, setLobId] = useState('');
  const [currencies, setCurrencies] = useState('USD');
  const [productId, setProductId] = useState<string | null>(null);

  const [subCode, setSubCode] = useState('');
  const [subNameKey, setSubNameKey] = useState('');
  const [coverId, setCoverId] = useState('');
  const [riskTypeId, setRiskTypeId] = useState('');
  const [fieldItemId, setFieldItemId] = useState('');

  useEffect(() => {
    void Promise.all([
      apiFetch<{ items: LobRow[] }>('/insurance/lobs'),
      apiFetch<{ items: CoverRow[] }>('/insurance/covers'),
      apiFetch<{ items: RiskRow[] }>('/insurance/risk-types'),
      apiFetch<{ items: FieldRow[] }>('/fields'),
    ])
      .then(([lobList, coverList, riskList, fieldList]) => {
        setLobs(lobList.items);
        setCovers(coverList.items);
        setRisks(riskList.items);
        setFields(fieldList.items);
        if (lobList.items[0]) setLobId(lobList.items[0].id);
        if (coverList.items[0]) setCoverId(coverList.items[0].id);
        if (riskList.items[0]) setRiskTypeId(riskList.items[0].id);
        if (fieldList.items[0]) setFieldItemId(fieldList.items[0].configurationItemId);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      });
  }, [t]);

  useEffect(() => {
    if (code.trim()) {
      setNameKey(`product.${code.trim().toLowerCase()}`);
    }
  }, [code]);

  useEffect(() => {
    if (subCode.trim()) {
      setSubNameKey(`subclass.${subCode.trim().toLowerCase()}`);
    }
  }, [subCode]);

  const currencyList = useMemo(
    () =>
      currencies
        .split(/[\s,]+/)
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean),
    [currencies],
  );

  async function createProduct(event: FormEvent) {
    event.preventDefault();
    if (!hasPermission('INSURANCE_PRODUCT:CREATE')) return;
    setSaving(true);
    setError(null);
    try {
      const created = await apiFetch<{ product: { id: string; code: string } }>('/insurance/products', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim(),
          nameKey: nameKey.trim(),
          lobId,
          supportedCurrencies: currencyList,
        }),
      });
      setProductId(created.product.id);
      toast.push(t('insurance.created'), 'success');
      setStep('structure');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  async function addSubClass(event: FormEvent) {
    event.preventDefault();
    if (!productId || !subCode.trim()) return;
    setSaving(true);
    try {
      await apiFetch(`/insurance/products/${productId}/sub-classes`, {
        method: 'POST',
        body: JSON.stringify({ code: subCode.trim(), nameKey: subNameKey.trim() || `subclass.${subCode.trim().toLowerCase()}` }),
      });
      setSubCode('');
      setSubNameKey('');
      toast.push(t('insurance.created'), 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  async function addCover(event: FormEvent) {
    event.preventDefault();
    if (!productId || !coverId) return;
    setSaving(true);
    try {
      await apiFetch(`/insurance/products/${productId}/cover-assignments`, {
        method: 'POST',
        body: JSON.stringify({ coverId }),
      });
      toast.push(t('insurance.created'), 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  async function addRisk(event: FormEvent) {
    event.preventDefault();
    if (!productId || !riskTypeId) return;
    setSaving(true);
    try {
      await apiFetch(`/insurance/products/${productId}/risks`, {
        method: 'POST',
        body: JSON.stringify({ riskTypeId }),
      });
      toast.push(t('insurance.created'), 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  async function addField(event: FormEvent) {
    event.preventDefault();
    if (!productId || !fieldItemId) return;
    setSaving(true);
    try {
      await apiFetch(`/insurance/products/${productId}/field-assignments`, {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'PRODUCT',
          targetId: productId,
          fieldItemId,
        }),
      });
      toast.push(t('insurance.created'), 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  if (!hasPermission('INSURANCE_PRODUCT:CREATE') && !hasPermission('INSURANCE_PRODUCT:VIEW')) {
    return <Alert tone="error">{t('tenant.accessDenied')}</Alert>;
  }

  return (
    <div>
      <StudioPageHeader
        title={t('insurance.products.builder')}
        description={t('insurance.products.description')}
        breadcrumbs={[
          { label: t('nav.insurance') },
          { label: t('nav.products'), to: '/insurance/products' },
          { label: t('insurance.products.builder') },
        ]}
      />

      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <div className="inx-tabs" role="tablist" style={{ marginBottom: '1rem' }}>
        {(['basic', 'structure', 'done'] as BuilderStep[]).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={step === id}
            className={`inx-tab${step === id ? ' inx-tab--active' : ''}`}
            onClick={() => {
              if (id === 'basic' || (id === 'structure' && productId) || (id === 'done' && productId)) {
                setStep(id);
              }
            }}
          >
            {id === 'basic'
              ? t('insurance.tab.overview')
              : id === 'structure'
                ? t('insurance.tab.structure')
                : t('dashboard.openConfiguration')}
          </button>
        ))}
      </div>

      {step === 'basic' ? (
        <Card header={<h2 className="inx-card-title">{t('insurance.products.create')}</h2>}>
          <form
            onSubmit={(e) => void createProduct(e)}
            style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}
          >
            <TextInput
              label={t('common.code')}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            <TextInput
              label={t('common.name')}
              value={nameKey}
              onChange={(e) => setNameKey(e.target.value)}
              required
            />
            <TextSelect
              label={t('nav.lobs')}
              value={lobId}
              onChange={(e) => setLobId(e.target.value)}
              required
            >
              {lobs.map((lob) => (
                <option key={lob.id} value={lob.id}>
                  {t(lob.nameKey)} ({lob.code})
                </option>
              ))}
            </TextSelect>
            <TextInput
              label={t('insurance.supportedCurrencies')}
              value={currencies}
              onChange={(e) => setCurrencies(e.target.value)}
              placeholder="USD, EUR"
            />
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.5rem' }}>
              <Button type="submit" loading={saving} disabled={!hasPermission('INSURANCE_PRODUCT:CREATE')}>
                {t('insurance.products.create')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => navigate('/insurance/products')}>
                {t('common.close')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {step === 'structure' && productId ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <Card header={<h2 className="inx-card-title">{t('insurance.addSubClass')}</h2>}>
            <form
              onSubmit={(e) => void addSubClass(e)}
              style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}
            >
              <TextInput label={t('common.code')} value={subCode} onChange={(e) => setSubCode(e.target.value)} />
              <TextInput label={t('common.name')} value={subNameKey} onChange={(e) => setSubNameKey(e.target.value)} />
              <div style={{ gridColumn: '1 / -1' }}>
                <Button type="submit" size="sm" loading={saving} disabled={!hasPermission('INSURANCE_PRODUCT:EDIT')}>
                  {t('insurance.addSubClass')}
                </Button>
              </div>
            </form>
          </Card>

          <Card header={<h2 className="inx-card-title">{t('insurance.addCover')}</h2>}>
            <form onSubmit={(e) => void addCover(e)} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'end' }}>
              <TextSelect label={t('nav.covers')} value={coverId} onChange={(e) => setCoverId(e.target.value)}>
                {covers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {t(c.nameKey)} ({c.code})
                  </option>
                ))}
              </TextSelect>
              <Button type="submit" size="sm" loading={saving} disabled={!hasPermission('INSURANCE_PRODUCT:EDIT')}>
                {t('insurance.addCover')}
              </Button>
            </form>
          </Card>

          <Card header={<h2 className="inx-card-title">{t('insurance.addRisk')}</h2>}>
            <form onSubmit={(e) => void addRisk(e)} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'end' }}>
              <TextSelect label={t('nav.risks')} value={riskTypeId} onChange={(e) => setRiskTypeId(e.target.value)}>
                {risks.map((r) => (
                  <option key={r.id} value={r.id}>
                    {t(r.nameKey)} ({r.code})
                  </option>
                ))}
              </TextSelect>
              <Button type="submit" size="sm" loading={saving} disabled={!hasPermission('INSURANCE_PRODUCT:EDIT')}>
                {t('insurance.addRisk')}
              </Button>
            </form>
          </Card>

          <Card header={<h2 className="inx-card-title">{t('insurance.addField')}</h2>}>
            <form onSubmit={(e) => void addField(e)} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'end' }}>
              <TextSelect label={t('nav.fields')} value={fieldItemId} onChange={(e) => setFieldItemId(e.target.value)}>
                {fields.map((f) => (
                  <option key={f.configurationItemId} value={f.configurationItemId}>
                    {f.labelKey ? t(f.labelKey) : f.label} ({f.code})
                  </option>
                ))}
              </TextSelect>
              <Button type="submit" size="sm" loading={saving} disabled={!hasPermission('INSURANCE_PRODUCT:EDIT')}>
                {t('insurance.addField')}
              </Button>
            </form>
          </Card>

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Button onClick={() => setStep('done')}>{t('dashboard.openConfiguration')}</Button>
            <Button variant="secondary" onClick={() => navigate(`/insurance/products/${productId}`)}>
              {t('insurance.products.title')}
            </Button>
          </div>
        </div>
      ) : null}

      {step === 'done' && productId ? (
        <Card header={<h2 className="inx-card-title">{t('insurance.created')}</h2>}>
          <p className="inx-secondary" style={{ marginBottom: '1rem' }}>
            <code>{code}</code>
          </p>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Button onClick={() => navigate(`/insurance/products/${productId}`)}>
              {t('dashboard.openConfiguration')}
            </Button>
            <Link to="/insurance/products" style={{ alignSelf: 'center' }}>
              {t('nav.products')}
            </Link>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
