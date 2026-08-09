import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type RuntimeField = {
  fieldCode: string;
  section: string;
  required: boolean;
  readOnly: boolean;
  labelKey: string;
  technicalType?: string;
  riskTypeCode?: string | null;
};

type QuoteDetail = {
  quote: {
    id: string;
    quoteNumber: string;
    customerDisplayName: string;
    customerPartyType: string;
    currencyCode: string;
    status: string;
    totalPremium: string;
    totalTax: string;
    totalFees: string;
    totalPayable: string;
    currentVersionNumber: number;
    productId: string;
  };
  product: { id: string; code: string; nameKey: string } | null;
  risks: Array<{
    id: string;
    riskTypeCode: string;
    sequence: number;
    displayName: string;
    fieldValues: Record<string, unknown>;
  }>;
  covers: Array<{
    coverCode: string;
    selected: boolean;
    mandatory: boolean;
    assignmentKind: string;
  }>;
  premiumComponents: Array<{
    code: string;
    nameKey: string;
    amount: string;
    componentType: string;
  }>;
  ruleResults: Array<{
    ruleCode: string;
    outcome: string;
    messages: Array<{ messageKey: string; messageCode?: string }>;
  }>;
  runtimeFields: RuntimeField[];
  allowedActions: {
    saveDraft: boolean;
    validate: boolean;
    calculate: boolean;
    submit: boolean;
    approve: boolean;
    decline: boolean;
    issuePolicy: boolean;
  };
  currentVersion: {
    calculationTrace: Record<string, unknown>;
    ruleResult: Record<string, unknown>;
  };
};

function coverLabelKey(code: string) {
  return `cover.${code.toLowerCase()}`;
}

export function QuoteWorkspacePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { t, formatCurrencyValue } = useExperience();
  const [detail, setDetail] = useState<QuoteDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [fieldValues, setFieldValues] = useState<Record<string, unknown>>({});
  const [riskFieldValues, setRiskFieldValues] = useState<Record<string, Record<string, unknown>>>({});
  const [coverSelected, setCoverSelected] = useState<Record<string, boolean>>({});
  const [risks, setRisks] = useState<QuoteDetail['risks']>([]);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<QuoteDetail>(`/quotes/${id}`);
      setDetail(res);
      setCustomerName(res.quote.customerDisplayName);
      setRisks(res.risks);
      const productFields: Record<string, unknown> = {};
      const byRisk: Record<string, Record<string, unknown>> = {};
      for (const risk of res.risks) {
        byRisk[risk.id] = { ...(risk.fieldValues ?? {}) };
      }
      for (const field of res.runtimeFields) {
        if (field.riskTypeCode) continue;
        const fromRisk = res.risks[0]?.fieldValues?.[field.fieldCode];
        productFields[field.fieldCode] = fromRisk ?? '';
      }
      // Merge risk values into first risk map for risk-typed fields
      for (const field of res.runtimeFields) {
        if (!field.riskTypeCode) continue;
        const risk = res.risks.find((r) => r.riskTypeCode === field.riskTypeCode) ?? res.risks[0];
        if (!risk) continue;
        byRisk[risk.id] = {
          ...(byRisk[risk.id] ?? {}),
          [field.fieldCode]: risk.fieldValues?.[field.fieldCode] ?? '',
        };
      }
      setFieldValues(productFields);
      setRiskFieldValues(byRisk);
      setCoverSelected(Object.fromEntries(res.covers.map((c) => [c.coverCode, c.selected])));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const productFields = useMemo(
    () => (detail?.runtimeFields ?? []).filter((f) => !f.riskTypeCode),
    [detail],
  );
  const riskFields = useMemo(
    () => (detail?.runtimeFields ?? []).filter((f) => Boolean(f.riskTypeCode)),
    [detail],
  );

  async function persistDraft() {
    if (!detail) return;
    setBusy(true);
    setInfo(null);
    try {
      const payloadRisks = risks.map((risk) => ({
        riskTypeCode: risk.riskTypeCode,
        sequence: risk.sequence,
        displayName: risk.displayName,
        fieldValues: {
          ...(riskFieldValues[risk.id] ?? {}),
          // also merge product-level values onto primary risk for rating context
          ...(risk.sequence === 1 ? fieldValues : {}),
        },
      }));
      await apiFetch(`/quotes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer: { displayName: customerName },
          fieldValues,
          risks: payloadRisks,
          covers: (detail.covers ?? []).map((c) => ({
            coverCode: c.coverCode,
            selected: coverSelected[c.coverCode] ?? c.selected,
          })),
        }),
      });
      await load();
      setInfo(t('common.save'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function onValidate() {
    await persistDraft();
    setBusy(true);
    try {
      const res = await apiFetch<{ valid: boolean; issues: Array<{ fieldKey?: string; messageKey: string; params?: Record<string, unknown> }> }>(
        `/quotes/${id}/validate`,
        { method: 'POST' },
      );
      const nextErrors: Record<string, string> = {};
      for (const issue of res.issues) {
        if (issue.fieldKey) {
          nextErrors[issue.fieldKey] = t(issue.messageKey, issue.params as Record<string, string | number> | undefined);
        }
      }
      setFieldErrors(nextErrors);
      setInfo(res.valid ? t('quotes.validation.ok') : t('quotes.validation.failed'));
      if (!res.valid) setError(t('quotes.validation.failed'));
      else setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function onCalculate() {
    await persistDraft();
    setBusy(true);
    try {
      await apiFetch(`/quotes/${id}/calculate`, { method: 'POST' });
      await load();
      setInfo(t('quotes.calculated'));
      setError(null);
      setFieldErrors({});
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function onIssuePolicy() {
    if (!detail) return;
    setBusy(true);
    setInfo(null);
    try {
      const issued = await apiFetch<{ policy: { id: string } }>(`/policies/from-quote/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generateDocuments: true }),
      });
      setInfo(t('policies.issued'));
      navigate(`/policies/${issued.policy.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function onAction(path: 'submit' | 'approve' | 'decline') {
    setBusy(true);
    try {
      await apiFetch(`/quotes/${id}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      await load();
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  function addRisk() {
    if (!detail?.risks[0]) return;
    const primary = detail.risks[0];
    const nextSeq = Math.max(...risks.map((r) => r.sequence), 0) + 1;
    const tempId = `new-${nextSeq}`;
    setRisks((prev) => [
      ...prev,
      {
        id: tempId,
        riskTypeCode: primary.riskTypeCode,
        sequence: nextSeq,
        displayName: `${primary.riskTypeCode} ${nextSeq}`,
        fieldValues: {},
      },
    ]);
    setRiskFieldValues((prev) => ({ ...prev, [tempId]: {} }));
  }

  if (!detail) {
    return (
      <div>
        <StudioPageHeader title={t('quotes.workspace')} breadcrumbs={[{ label: t('nav.quotes'), to: '/quotes' }]} />
        {error ? <Alert tone="error">{error}</Alert> : <p>{t('common.loading')}</p>}
      </div>
    );
  }

  const referral = detail.ruleResults.find((r) => r.outcome === 'REFER' || r.outcome === 'REQUIRE_APPROVAL');
  const actions = detail.allowedActions;

  return (
    <div>
      <StudioPageHeader
        title={`${detail.quote.quoteNumber}`}
        description={detail.product ? t(detail.product.nameKey) : t('quotes.workspace')}
        breadcrumbs={[
          { label: t('nav.quotes'), to: '/quotes' },
          { label: detail.quote.quoteNumber },
        ]}
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {actions.saveDraft && hasPermission('QUOTE:EDIT') ? (
              <Button variant="secondary" disabled={busy} onClick={() => void persistDraft()}>
                {t('quotes.actions.saveDraft')}
              </Button>
            ) : null}
            {actions.validate && hasPermission('QUOTE:VALIDATE') ? (
              <Button variant="secondary" disabled={busy} onClick={() => void onValidate()}>
                {t('quotes.actions.validate')}
              </Button>
            ) : null}
            {actions.calculate && hasPermission('QUOTE:CALCULATE') ? (
              <Button disabled={busy} onClick={() => void onCalculate()}>
                {t('quotes.actions.calculate')}
              </Button>
            ) : null}
            {actions.submit && hasPermission('QUOTE:SUBMIT') ? (
              <Button variant="secondary" disabled={busy} onClick={() => void onAction('submit')}>
                {t('quotes.actions.submit')}
              </Button>
            ) : null}
            {actions.approve && hasPermission('QUOTE:APPROVE') ? (
              <Button disabled={busy} onClick={() => void onAction('approve')}>
                {t('quotes.actions.approve')}
              </Button>
            ) : null}
            {actions.issuePolicy && hasPermission('POLICY:ISSUE') ? (
              <Button disabled={busy} onClick={() => void onIssuePolicy()}>
                {t('policies.issue')}
              </Button>
            ) : null}
            {actions.decline && hasPermission('QUOTE:DECLINE') ? (
              <Button variant="secondary" disabled={busy} onClick={() => void onAction('decline')}>
                {t('quotes.actions.decline')}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => navigate('/quotes')}>
              {t('common.back')}
            </Button>
          </div>
        }
      />

      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      {info ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="success">{info}</Alert>
        </div>
      ) : null}

      <div style={{ display: 'grid', gap: '1rem' }}>
        <Card>
          <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusBadge status={detail.quote.status} />
            <div>
              <strong>{t('quotes.currency')}:</strong> {detail.quote.currencyCode}
            </div>
            <div>
              <strong>{t('quotes.version')}:</strong> {detail.quote.currentVersionNumber}
            </div>
            <div>
              <strong>{t('quotes.product')}:</strong> {detail.product ? t(detail.product.nameKey) : '—'}
            </div>
          </div>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('quotes.customer')}</h3>
          <label style={{ display: 'block', maxWidth: 420 }}>
            <div style={{ marginBottom: 4 }}>{t('quotes.customerName')}</div>
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              style={{ width: '100%', padding: '0.5rem' }}
              disabled={!actions.saveDraft}
            />
            {fieldErrors['customer.displayName'] ? (
              <div style={{ color: 'var(--inx-danger, #b42318)', marginTop: 4 }}>
                {fieldErrors['customer.displayName']}
              </div>
            ) : null}
          </label>
        </Card>

        <Card>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ marginTop: 0 }}>{t('quotes.risks')}</h3>
            {actions.saveDraft ? (
              <Button variant="secondary" onClick={addRisk}>
                {t('quotes.actions.addRisk')}
              </Button>
            ) : null}
          </div>
          {risks.map((risk) => (
            <div key={risk.id} style={{ marginBottom: '1.25rem', paddingBottom: '1rem', borderBottom: '1px solid var(--inx-border, #e5e7eb)' }}>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>
                {risk.displayName || risk.riskTypeCode} #{risk.sequence}
              </div>
              <div style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                {riskFields
                  .filter((f) => !f.riskTypeCode || f.riskTypeCode === risk.riskTypeCode)
                  .map((field) => (
                    <label key={`${risk.id}-${field.fieldCode}`}>
                      <div style={{ marginBottom: 4 }}>
                        {t(field.labelKey)}
                        {field.required ? ' *' : ''}
                      </div>
                      <input
                        value={String(riskFieldValues[risk.id]?.[field.fieldCode] ?? '')}
                        onChange={(e) =>
                          setRiskFieldValues((prev) => ({
                            ...prev,
                            [risk.id]: {
                              ...(prev[risk.id] ?? {}),
                              [field.fieldCode]:
                                field.technicalType === 'NUMBER' ||
                                field.technicalType === 'INTEGER' ||
                                field.technicalType === 'DECIMAL' ||
                                field.technicalType === 'CURRENCY'
                                  ? e.target.value === ''
                                    ? ''
                                    : Number(e.target.value)
                                  : e.target.value,
                            },
                          }))
                        }
                        disabled={!actions.saveDraft || field.readOnly}
                        style={{ width: '100%', padding: '0.5rem' }}
                      />
                      {fieldErrors[field.fieldCode] ? (
                        <div style={{ color: 'var(--inx-danger, #b42318)', marginTop: 4 }}>
                          {fieldErrors[field.fieldCode]}
                        </div>
                      ) : null}
                    </label>
                  ))}
              </div>
            </div>
          ))}
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('quotes.covers')}</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {detail.covers.map((cover) => (
              <label key={cover.coverCode} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={coverSelected[cover.coverCode] ?? cover.selected}
                  disabled={cover.mandatory || !actions.saveDraft}
                  onChange={(e) =>
                    setCoverSelected((prev) => ({ ...prev, [cover.coverCode]: e.target.checked }))
                  }
                />
                <span>
                  {t(coverLabelKey(cover.coverCode))} ({cover.coverCode})
                  {cover.mandatory
                    ? ` — ${t('quotes.mandatory')}`
                    : cover.assignmentKind === 'EXTENSION'
                      ? ` — ${t('quotes.extension')}`
                      : ` — ${t('quotes.optional')}`}
                </span>
              </label>
            ))}
          </div>
        </Card>

        {productFields.length ? (
          <Card>
            <h3 style={{ marginTop: 0 }}>{t('quotes.additional')}</h3>
            <div style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
              {productFields.map((field) => (
                <label key={field.fieldCode}>
                  <div style={{ marginBottom: 4 }}>
                    {t(field.labelKey)}
                    {field.required ? ' *' : ''}
                  </div>
                  <input
                    value={String(fieldValues[field.fieldCode] ?? '')}
                    onChange={(e) =>
                      setFieldValues((prev) => ({
                        ...prev,
                        [field.fieldCode]: e.target.value,
                      }))
                    }
                    disabled={!actions.saveDraft || field.readOnly}
                    style={{ width: '100%', padding: '0.5rem' }}
                  />
                  {fieldErrors[field.fieldCode] ? (
                    <div style={{ color: 'var(--inx-danger, #b42318)', marginTop: 4 }}>
                      {fieldErrors[field.fieldCode]}
                    </div>
                  ) : null}
                </label>
              ))}
            </div>
          </Card>
        ) : null}

        {referral ? (
          <Card>
            <h3 style={{ marginTop: 0 }}>{t('quotes.referral')}</h3>
            <p>
              <strong>{t('quotes.referral.rule')}:</strong> {referral.ruleCode}
            </p>
            <p>
              <strong>{t('quotes.referral.reason')}:</strong>{' '}
              {referral.messages[0]?.messageKey
                ? t(referral.messages[0].messageKey)
                : t('quote.approval.required')}
            </p>
            <p>
              <strong>{t('common.status')}:</strong> {t('quotes.referral.pending')}
            </p>
          </Card>
        ) : null}

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('quotes.premiumSummary')}</h3>
          <div style={{ display: 'grid', gap: 6, maxWidth: 420 }}>
            {detail.premiumComponents
              .filter((c) => c.componentType !== 'TOTAL')
              .map((c) => (
                <div key={c.code} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{t(c.nameKey)}</span>
                  <span>{formatCurrencyValue(Number(c.amount))}</span>
                </div>
              ))}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                borderTop: '1px solid var(--inx-border, #e5e7eb)',
                paddingTop: 8,
                fontWeight: 700,
              }}
            >
              <span>{t('quotes.premium.total_payable')}</span>
              <span>{formatCurrencyValue(Number(detail.quote.totalPayable || 0))}</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
