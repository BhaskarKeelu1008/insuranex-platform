import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, StatusBadge, TextInput, TextSelect } from '@insuranex/ui';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';
import {
  coverLabelKey,
  deriveRiskDisplayName,
  formatSequence,
  lifecycleStepsForStatus,
  parseMoneyForDisplay,
  resolveMessageKey,
  resolveRiskSubtitle,
  resolveRiskTitle,
  resolveSumInsuredDisplay,
  riskRoleFallbackKey,
  riskRoleLabelKey,
} from './quotePresentation';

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
  customer: {
    id: string;
    email: string | null;
    phone: string | null;
    externalRef: string | null;
    locale: string | null;
  } | null;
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
    limitAmount?: string | null;
    deductibleAmount?: string | null;
    excessAmount?: string | null;
    sublimitAmount?: string | null;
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

function localizeRiskRole(
  riskTypeCode: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const key = riskRoleLabelKey(riskTypeCode);
  const label = t(key);
  return label === key ? t(riskRoleFallbackKey(riskTypeCode)) : label;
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
  const [expandedRisks, setExpandedRisks] = useState<Record<string, boolean>>({});

  const [customerName, setCustomerName] = useState('');
  const [customerPartyType, setCustomerPartyType] = useState<'INDIVIDUAL' | 'ORGANIZATION'>('INDIVIDUAL');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [fieldValues, setFieldValues] = useState<Record<string, unknown>>({});
  const [riskFieldValues, setRiskFieldValues] = useState<Record<string, Record<string, unknown>>>({});
  const [coverSelected, setCoverSelected] = useState<Record<string, boolean>>({});
  const [risks, setRisks] = useState<QuoteDetail['risks']>([]);

  const money = useCallback(
    (amount: string | number | null | undefined) => formatCurrencyValue(parseMoneyForDisplay(amount)),
    [formatCurrencyValue],
  );

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<QuoteDetail>(`/quotes/${id}`);
      setDetail(res);
      setCustomerName(res.quote.customerDisplayName);
      setCustomerPartyType(
        res.quote.customerPartyType === 'ORGANIZATION' ? 'ORGANIZATION' : 'INDIVIDUAL',
      );
      setCustomerEmail(res.customer?.email ?? '');
      setCustomerPhone(res.customer?.phone ?? '');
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
      for (const field of res.runtimeFields) {
        if (!field.riskTypeCode) continue;
        for (const risk of res.risks.filter((r) => r.riskTypeCode === field.riskTypeCode)) {
          byRisk[risk.id] = {
            ...(byRisk[risk.id] ?? {}),
            [field.fieldCode]: risk.fieldValues?.[field.fieldCode] ?? byRisk[risk.id]?.[field.fieldCode] ?? '',
          };
        }
      }
      setFieldValues(productFields);
      setRiskFieldValues(byRisk);
      setCoverSelected(Object.fromEntries(res.covers.map((c) => [c.coverCode, c.selected])));
      setExpandedRisks((prev) => {
        const next = { ...prev };
        for (const risk of res.risks) {
          if (next[risk.id] === undefined) next[risk.id] = risk.sequence === 1;
        }
        return next;
      });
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

  const primaryRiskType = risks[0]?.riskTypeCode ?? detail?.risks[0]?.riskTypeCode ?? 'RISK';
  const riskSectionTitle = localizeRiskRole(primaryRiskType, t);
  const addRiskLabel = t('quotes.actions.addNamed', { label: riskSectionTitle });

  const selectedCoverCount = useMemo(
    () => Object.values(coverSelected).filter(Boolean).length,
    [coverSelected],
  );

  const totalSumInsured = useMemo(() => {
    let total = 0;
    for (const risk of risks) {
      const values = riskFieldValues[risk.id] ?? risk.fieldValues ?? {};
      const si = resolveSumInsuredDisplay(values);
      if (si) total += parseMoneyForDisplay(si);
    }
    return total;
  }, [risks, riskFieldValues]);

  async function persistDraft() {
    if (!detail) return;
    setBusy(true);
    setInfo(null);
    try {
      const payloadRisks = risks.map((risk) => {
        const values = {
          ...(riskFieldValues[risk.id] ?? {}),
          ...(risk.sequence === 1 ? fieldValues : {}),
        };
        return {
          riskTypeCode: risk.riskTypeCode,
          sequence: risk.sequence,
          displayName: deriveRiskDisplayName(values, risk.riskTypeCode, risk.sequence),
          fieldValues: values,
        };
      });
      await apiFetch(`/quotes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer: {
            displayName: customerName,
            partyType: customerPartyType,
            email: customerEmail || null,
            phone: customerPhone || null,
          },
          fieldValues,
          risks: payloadRisks,
          covers: (detail.covers ?? []).map((c) => ({
            coverCode: c.coverCode,
            selected: coverSelected[c.coverCode] ?? c.selected,
            limitAmount: c.limitAmount ?? null,
            deductibleAmount: c.deductibleAmount ?? null,
            excessAmount: c.excessAmount ?? null,
            sublimitAmount: c.sublimitAmount ?? null,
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
      const res = await apiFetch<{
        valid: boolean;
        issues: Array<{ fieldKey?: string; messageKey: string; params?: Record<string, unknown> }>;
      }>(`/quotes/${id}/validate`, { method: 'POST' });
      const nextErrors: Record<string, string> = {};
      for (const issue of res.issues) {
        if (issue.fieldKey) {
          nextErrors[issue.fieldKey] = t(
            issue.messageKey,
            issue.params as Record<string, string | number> | undefined,
          );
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
    if (!detail?.risks[0] && !risks[0]) return;
    const primary = risks[0] ?? detail!.risks[0]!;
    const nextSeq = Math.max(...risks.map((r) => r.sequence), 0) + 1;
    const tempId = `new-${nextSeq}`;
    setRisks((prev) => [
      ...prev,
      {
        id: tempId,
        riskTypeCode: primary.riskTypeCode,
        sequence: nextSeq,
        displayName: `${localizeRiskRole(primary.riskTypeCode, t)} ${formatSequence(nextSeq)}`,
        fieldValues: {},
      },
    ]);
    setRiskFieldValues((prev) => ({ ...prev, [tempId]: {} }));
    setExpandedRisks((prev) => ({ ...prev, [tempId]: true }));
  }

  function removeRisk(riskId: string) {
    if (risks.length <= 1) return;
    setRisks((prev) => prev.filter((r) => r.id !== riskId).map((r, i) => ({ ...r, sequence: i + 1 })));
    setRiskFieldValues((prev) => {
      const next = { ...prev };
      delete next[riskId];
      return next;
    });
  }

  function updateRiskField(riskId: string, field: RuntimeField, raw: string) {
    const isNumeric =
      field.technicalType === 'NUMBER' ||
      field.technicalType === 'INTEGER' ||
      field.technicalType === 'DECIMAL';
    // Keep CURRENCY as string to avoid unsafe float coercion in the UI layer.
    const value =
      field.technicalType === 'CURRENCY'
        ? raw
        : isNumeric
          ? raw === ''
            ? ''
            : raw
          : raw;
    setRiskFieldValues((prev) => ({
      ...prev,
      [riskId]: {
        ...(prev[riskId] ?? {}),
        [field.fieldCode]: value,
      },
    }));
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
  const productName = detail.product ? t(detail.product.nameKey) : t('quotes.workspace');
  const lifecycle = lifecycleStepsForStatus(detail.quote.status);
  const canEdit = Boolean(actions.saveDraft);

  return (
    <div className="inx-workspace">
      <StudioPageHeader
        title={productName}
        description={`${t('quotes.number')}: ${detail.quote.quoteNumber}`}
        breadcrumbs={[
          { label: t('nav.quotes'), to: '/quotes' },
          { label: detail.quote.quoteNumber },
        ]}
        actions={
          <div className="inx-workspace__actions">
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
                {t('quotes.actions.calculatePremium')}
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
        <div className="inx-workspace__alert">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      {info ? (
        <div className="inx-workspace__alert">
          <Alert tone="success">{info}</Alert>
        </div>
      ) : null}

      <div className="inx-workspace__meta">
        <div className="inx-workspace__meta-main">
          <div className="inx-workspace__eyebrow">{t('quotes.workspace')}</div>
          <div className="inx-workspace__quote-number">{detail.quote.quoteNumber}</div>
          <div className="inx-workspace__product">{productName}</div>
        </div>
        <div className="inx-workspace__meta-facts">
          <StatusBadge status={detail.quote.status} />
          <div>
            <span className="inx-caption">{t('quotes.version')}</span>
            <strong> {detail.quote.currentVersionNumber}</strong>
          </div>
          <div>
            <span className="inx-caption">{t('quotes.currency')}</span>
            <strong> {detail.quote.currencyCode}</strong>
          </div>
        </div>
      </div>

      <ol className="inx-lifecycle" aria-label={t('quotes.lifecycle')}>
        {lifecycle.map((step) => {
          const currentIdx = lifecycle.indexOf(detail.quote.status);
          const stepIdx = lifecycle.indexOf(step);
          const state =
            step === detail.quote.status ? 'current' : stepIdx < currentIdx && currentIdx >= 0 ? 'done' : 'todo';
          return (
            <li key={step} className={`inx-lifecycle__step inx-lifecycle__step--${state}`}>
              <span className="inx-lifecycle__dot" aria-hidden />
              <span>{t(`quotes.status.${step}`)}</span>
            </li>
          );
        })}
      </ol>

      <div className="inx-workspace__layout">
        <div className="inx-workspace__main">
          <Card header={<h2 className="inx-card-title">{t('quotes.policyholder')}</h2>}>
            <div className="inx-workspace__grid">
              <TextSelect
                id="quote-party-type"
                label={t('quotes.customerType')}
                value={customerPartyType}
                disabled={!canEdit}
                onChange={(e) => setCustomerPartyType(e.target.value as 'INDIVIDUAL' | 'ORGANIZATION')}
              >
                <option value="INDIVIDUAL">{t('quotes.party.INDIVIDUAL')}</option>
                <option value="ORGANIZATION">{t('quotes.party.ORGANIZATION')}</option>
              </TextSelect>
              <TextInput
                id="quote-customer-name"
                label={t('quotes.customerName')}
                value={customerName}
                required
                disabled={!canEdit}
                error={fieldErrors['customer.displayName']}
                onChange={(e) => setCustomerName(e.target.value)}
              />
              <TextInput
                id="quote-customer-email"
                label={t('quotes.customerEmail')}
                type="email"
                value={customerEmail}
                disabled={!canEdit}
                onChange={(e) => setCustomerEmail(e.target.value)}
              />
              <TextInput
                id="quote-customer-phone"
                label={t('quotes.customerPhone')}
                value={customerPhone}
                disabled={!canEdit}
                onChange={(e) => setCustomerPhone(e.target.value)}
              />
              {detail.customer?.externalRef ? (
                <div>
                  <div className="inx-caption">{t('quotes.customerRef')}</div>
                  <div>{detail.customer.externalRef}</div>
                </div>
              ) : null}
            </div>
          </Card>

          <Card
            header={
              <div className="inx-workspace__section-head">
                <h2 className="inx-card-title">{riskSectionTitle}</h2>
                {canEdit ? (
                  <Button variant="secondary" size="sm" onClick={addRisk}>
                    <Plus size={16} aria-hidden />
                    {addRiskLabel}
                  </Button>
                ) : null}
              </div>
            }
          >
            <div className="inx-risk-list">
              {risks.map((risk) => {
                const values = riskFieldValues[risk.id] ?? {};
                const fieldsForRisk = riskFields.filter(
                  (f) => !f.riskTypeCode || f.riskTypeCode === risk.riskTypeCode,
                );
                const title = resolveRiskTitle(values, risk.displayName, risk.riskTypeCode, risk.sequence, t);
                const subtitle = resolveRiskSubtitle(values, fieldsForRisk, t, money);
                const sumInsured = resolveSumInsuredDisplay(values);
                const open = expandedRisks[risk.id] ?? false;
                const roleLabel = localizeRiskRole(risk.riskTypeCode, t);

                return (
                  <article key={risk.id} className={`inx-risk-card${open ? ' inx-risk-card--open' : ''}`}>
                    <header className="inx-risk-card__header">
                      <button
                        type="button"
                        className="inx-risk-card__toggle"
                        aria-expanded={open}
                        onClick={() => setExpandedRisks((prev) => ({ ...prev, [risk.id]: !open }))}
                      >
                        <div>
                          <div className="inx-risk-card__eyebrow">
                            {roleLabel} {formatSequence(risk.sequence)}
                          </div>
                          <div className="inx-risk-card__title">{title}</div>
                          {subtitle ? <div className="inx-risk-card__subtitle">{subtitle}</div> : null}
                        </div>
                        {open ? <ChevronUp size={18} aria-hidden /> : <ChevronDown size={18} aria-hidden />}
                      </button>
                      <div className="inx-risk-card__actions">
                        {sumInsured ? (
                          <div className="inx-risk-card__si">
                            <span className="inx-caption">{t('quotes.coverage.sumInsured')}</span>
                            <strong>{money(sumInsured)}</strong>
                          </div>
                        ) : null}
                        {canEdit && risks.length > 1 ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={t('quotes.actions.removeRisk')}
                            onClick={() => removeRisk(risk.id)}
                          >
                            <Trash2 size={16} />
                          </Button>
                        ) : null}
                      </div>
                    </header>
                    {open ? (
                      <div className="inx-risk-card__body">
                        <div className="inx-workspace__grid">
                          {fieldsForRisk.map((field) => (
                            <TextInput
                              key={`${risk.id}-${field.fieldCode}`}
                              id={`${risk.id}-${field.fieldCode}`}
                              label={t(field.labelKey)}
                              required={field.required}
                              disabled={!canEdit || field.readOnly}
                              value={String(values[field.fieldCode] ?? '')}
                              error={fieldErrors[field.fieldCode]}
                              onChange={(e) => updateRiskField(risk.id, field, e.target.value)}
                            />
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </Card>

          <Card header={<h2 className="inx-card-title">{t('quotes.selectedCoverages')}</h2>}>
            <div className="inx-cover-list">
              {detail.covers.map((cover) => {
                const selected = coverSelected[cover.coverCode] ?? cover.selected;
                const kindLabel = cover.mandatory
                  ? t('quotes.mandatory')
                  : cover.assignmentKind === 'EXTENSION'
                    ? t('quotes.extension')
                    : t('quotes.optional');
                return (
                  <label
                    key={cover.coverCode}
                    className={`inx-cover-card${selected ? ' inx-cover-card--selected' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      disabled={cover.mandatory || !canEdit}
                      onChange={(e) =>
                        setCoverSelected((prev) => ({ ...prev, [cover.coverCode]: e.target.checked }))
                      }
                    />
                    <div className="inx-cover-card__body">
                      <div className="inx-cover-card__title">{t(coverLabelKey(cover.coverCode))}</div>
                      <div className="inx-cover-card__meta">
                        <span>{kindLabel}</span>
                        <span className="inx-caption">{cover.coverCode}</span>
                      </div>
                      {cover.limitAmount ? (
                        <div className="inx-cover-card__limit">
                          {t('quotes.coverage.limit')}: {money(cover.limitAmount)}
                        </div>
                      ) : null}
                      {cover.deductibleAmount ? (
                        <div className="inx-cover-card__limit">
                          {t('quotes.coverage.deductible')}: {money(cover.deductibleAmount)}
                        </div>
                      ) : null}
                    </div>
                  </label>
                );
              })}
            </div>
          </Card>

          {productFields.length ? (
            <Card header={<h2 className="inx-card-title">{t('quotes.additional')}</h2>}>
              <div className="inx-workspace__grid">
                {productFields.map((field) => (
                  <TextInput
                    key={field.fieldCode}
                    id={`product-${field.fieldCode}`}
                    label={t(field.labelKey)}
                    required={field.required}
                    disabled={!canEdit || field.readOnly}
                    value={String(fieldValues[field.fieldCode] ?? '')}
                    error={fieldErrors[field.fieldCode]}
                    onChange={(e) =>
                      setFieldValues((prev) => ({
                        ...prev,
                        [field.fieldCode]: e.target.value,
                      }))
                    }
                  />
                ))}
              </div>
            </Card>
          ) : null}

          {referral ? (
            <Card header={<h2 className="inx-card-title">{t('quotes.referral')}</h2>}>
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

          <Card header={<h2 className="inx-card-title">{t('quotes.review.title')}</h2>}>
            <dl className="inx-review-grid">
              <div>
                <dt>{t('quotes.policyholder')}</dt>
                <dd>{customerName || '—'}</dd>
              </div>
              <div>
                <dt>{t('quotes.product')}</dt>
                <dd>{productName}</dd>
              </div>
              <div>
                <dt>{riskSectionTitle}</dt>
                <dd>{risks.length}</dd>
              </div>
              <div>
                <dt>{t('quotes.selectedCoverages')}</dt>
                <dd>{selectedCoverCount}</dd>
              </div>
              <div>
                <dt>{t('quotes.coverage.totalSumInsured')}</dt>
                <dd>{totalSumInsured > 0 ? money(totalSumInsured) : '—'}</dd>
              </div>
              <div>
                <dt>{t('quotes.premium.total_payable')}</dt>
                <dd>{money(detail.quote.totalPayable)}</dd>
              </div>
              <div>
                <dt>{t('common.status')}</dt>
                <dd>
                  <StatusBadge status={detail.quote.status} />
                </dd>
              </div>
            </dl>
          </Card>
        </div>

        <aside className="inx-workspace__side">
          <Card className="inx-premium-card" header={<h2 className="inx-card-title">{t('quotes.premiumSummary')}</h2>}>
            <div className="inx-premium-lines">
              {detail.premiumComponents
                .filter((c) => c.componentType !== 'TOTAL')
                .map((c) => (
                  <div key={c.code} className="inx-premium-line">
                    <span>{t(resolveMessageKey(c.nameKey))}</span>
                    <span>{money(c.amount)}</span>
                  </div>
                ))}
              <div className="inx-premium-total">
                <span>{t('quotes.premium.totalPremium')}</span>
                <strong>{money(detail.quote.totalPayable)}</strong>
              </div>
            </div>
            <div className="inx-premium-meta">
              <div>
                <span className="inx-caption">{t('quotes.currency')}</span>
                <div>{detail.quote.currencyCode}</div>
              </div>
              <div>
                <span className="inx-caption">{t('quotes.paymentFrequency')}</span>
                <div>{t('quotes.paymentFrequency.annual')}</div>
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
