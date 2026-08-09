import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, StatusBadge, TextInput, TextSelect } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type TxType = {
  id: string;
  code: string;
  nameKey: string;
  descriptionKey: string;
  transactionKind: string;
  allowedFields: string[];
  requiresApproval: boolean;
  recalculationRequired: boolean;
  documentGenerationRequired: boolean;
};

type PolicyDetail = {
  policy: {
    id: string;
    policyNumber: string;
    customerDisplayName: string;
    status: string;
    currentVersionNumber: number;
    currencyCode: string;
    totalPayable: string;
    snapshot: Record<string, unknown>;
  };
  product: { code: string; nameKey: string } | null;
  risks: Array<{ fieldValues: Record<string, unknown>; displayName: string }>;
  covers: Array<{ coverCode: string; selected: boolean; mandatory: boolean }>;
};

type ChangeDraft = { fieldKey: string; op: 'UPDATE' | 'ADD' | 'REMOVE' | 'REPLACE'; newValue: string };

export function PolicyTransactionNewPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { t, formatCurrencyValue } = useExperience();
  const [policy, setPolicy] = useState<PolicyDetail | null>(null);
  const [types, setTypes] = useState<TxType[]>([]);
  const [typeCode, setTypeCode] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reasonText, setReasonText] = useState('');
  const [changes, setChanges] = useState<ChangeDraft[]>([{ fieldKey: '', op: 'UPDATE', newValue: '' }]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, typeRes] = await Promise.all([
        apiFetch<PolicyDetail>(`/policies/${id}`),
        apiFetch<{ items: TxType[] }>(`/policies/${id}/transactions/types`),
      ]);
      setPolicy(p);
      setTypes(typeRes.items);
      if (typeRes.items[0]) setTypeCode(typeRes.items[0].code);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedType = types.find((x) => x.code === typeCode);
  const fieldValues = useMemo(() => {
    const merged: Record<string, unknown> = {};
    for (const r of policy?.risks ?? []) Object.assign(merged, r.fieldValues ?? {});
    return merged;
  }, [policy]);

  const fieldOptions = useMemo(() => {
    const allowed = selectedType?.allowedFields?.filter(Boolean) ?? [];
    if (allowed.length) return allowed;
    return Object.keys(fieldValues);
  }, [selectedType, fieldValues]);

  async function createDraft() {
    if (!hasPermission('POLICY_TRANSACTION:CREATE')) return;
    setBusy(true);
    try {
      const payloadChanges = changes
        .filter((c) => c.fieldKey.trim())
        .map((c) => {
          if (c.fieldKey.startsWith('cover.')) {
            const op = selectedType?.code === 'COVER_REMOVE' || c.op === 'REMOVE' ? 'REMOVE' : 'ADD';
            return {
              fieldKey: c.fieldKey,
              op: op as 'ADD' | 'REMOVE',
              newValue: op === 'ADD',
            };
          }
          let parsed: unknown = c.newValue;
          if (c.newValue !== '' && !Number.isNaN(Number(c.newValue)) && /^-?\d+(\.\d+)?$/.test(c.newValue)) {
            parsed = Number(c.newValue);
          }
          return { fieldKey: c.fieldKey, op: c.op, newValue: parsed };
        });

      const res = await apiFetch<{ transaction: { id: string } }>(`/policies/${id}/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionTypeCode: typeCode,
          effectiveDate: new Date(`${effectiveDate}T00:00:00.000Z`).toISOString(),
          reasonText: reasonText || null,
          changes: payloadChanges,
        }),
      });
      navigate(`/policies/${id}/transactions/${res.transaction.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  if (!policy) {
    return (
      <div>
        <StudioPageHeader title={t('txn.builder')} breadcrumbs={[{ label: t('nav.policies'), to: '/policies' }]} />
        {error ? <Alert tone="error">{error}</Alert> : <p>{t('common.loading')}</p>}
      </div>
    );
  }

  const currency =
    (policy.policy.snapshot?.currencyCode as string | undefined) || policy.policy.currencyCode;

  return (
    <div>
      <StudioPageHeader
        title={t('txn.builder')}
        description={policy.policy.policyNumber}
        breadcrumbs={[
          { label: t('nav.policies'), to: '/policies' },
          { label: policy.policy.policyNumber, to: `/policies/${id}` },
          { label: t('txn.list'), to: `/policies/${id}/transactions` },
          { label: t('txn.new') },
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
          gridTemplateColumns: 'minmax(220px, 1fr) minmax(280px, 1.2fr) minmax(280px, 1.2fr)',
          gap: '1rem',
          alignItems: 'start',
        }}
      >
        <Card>
          <h3 style={{ marginTop: 0 }}>{t('txn.type')}</h3>
          <TextSelect
            label={t('txn.selectType')}
            value={typeCode}
            onChange={(e) => setTypeCode(e.target.value)}
          >
            {types.map((ty) => (
              <option key={ty.id} value={ty.code}>
                {t(ty.nameKey)} ({t(`txn.kind.${ty.transactionKind}`)})
              </option>
            ))}
          </TextSelect>
          {selectedType ? <p style={{ fontSize: 13 }}>{t(selectedType.descriptionKey)}</p> : null}
          <TextInput
            label={t('txn.effectiveDate')}
            type="date"
            value={effectiveDate}
            onChange={(e) => setEffectiveDate(e.target.value)}
          />
          <TextInput
            label={t('txn.reason')}
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
          />
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('txn.currentPolicy')}</h3>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <StatusBadge status={policy.policy.status} />
            <span>
              {t('common.version')} {policy.policy.currentVersionNumber}
            </span>
          </div>
          <p>
            <strong>{t('policies.customer')}:</strong> {policy.policy.customerDisplayName}
          </p>
          <p>
            <strong>{t('txn.previousPremium')}:</strong>{' '}
            {formatCurrencyValue(Number(policy.policy.totalPayable || 0))} {currency}
          </p>
          <h4>{t('policies.risks')}</h4>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>
            {JSON.stringify(fieldValues, null, 2)}
          </pre>
          <h4>{t('policies.covers')}</h4>
          <ul>
            {policy.covers
              .filter((c) => c.selected)
              .map((c) => (
                <li key={c.coverCode}>{c.coverCode}</li>
              ))}
          </ul>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('txn.proposedChanges')}</h3>
          {changes.map((c, idx) => (
            <div key={idx} style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
              <TextSelect
                label={t('txn.fieldKey')}
                value={c.fieldKey}
                onChange={(e) => {
                  const next = [...changes];
                  next[idx] = { ...c, fieldKey: e.target.value };
                  setChanges(next);
                }}
              >
                <option value="">{t('txn.fieldKey')}</option>
                {fieldOptions.map((fk) => (
                  <option key={fk} value={fk}>
                    {fk}
                  </option>
                ))}
                {(selectedType?.code === 'COVER_ADD' || selectedType?.code === 'COVER_REMOVE') &&
                  policy.covers.map((cover) => (
                    <option key={`cover.${cover.coverCode}`} value={`cover.${cover.coverCode}`}>
                      cover.{cover.coverCode}
                    </option>
                  ))}
              </TextSelect>
              <TextSelect
                label={t('common.type')}
                value={c.op}
                onChange={(e) => {
                  const next = [...changes];
                  next[idx] = { ...c, op: e.target.value as ChangeDraft['op'] };
                  setChanges(next);
                }}
              >
                <option value="UPDATE">UPDATE</option>
                <option value="ADD">ADD</option>
                <option value="REMOVE">REMOVE</option>
                <option value="REPLACE">REPLACE</option>
              </TextSelect>
              <TextInput
                label={t('txn.newValue')}
                value={c.newValue}
                onChange={(e) => {
                  const next = [...changes];
                  next[idx] = { ...c, newValue: e.target.value };
                  setChanges(next);
                }}
              />
              {c.fieldKey && fieldValues[c.fieldKey] !== undefined ? (
                <div style={{ fontSize: 12 }}>
                  {t('txn.current')}: {String(fieldValues[c.fieldKey])}
                </div>
              ) : null}
            </div>
          ))}
          <Button
            variant="secondary"
            onClick={() => setChanges([...changes, { fieldKey: '', op: 'UPDATE', newValue: '' }])}
          >
            {t('txn.addChange')}
          </Button>
          <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
            <Button disabled={busy || !typeCode} onClick={() => void createDraft()}>
              {t('txn.saveDraft')}
            </Button>
            <Button variant="secondary" onClick={() => navigate(`/policies/${id}/transactions`)}>
              {t('common.cancel')}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
