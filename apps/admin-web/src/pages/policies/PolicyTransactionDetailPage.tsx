import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type TxDetail = {
  transaction: {
    id: string;
    transactionTypeCode: string;
    transactionKind: string;
    status: string;
    basePolicyVersionNumber: number;
    resultingPolicyVersionNumber: number | null;
    effectiveDate: string;
    currencyCode: string;
    previousTotalPayable: string;
    newTotalPayable: string;
    premiumAdjustment: string;
    requiresApproval: boolean;
    reasonText: string | null;
  };
  changes: Array<{
    fieldKey: string;
    op: string;
    oldValue: unknown;
    newValue: unknown;
  }>;
  beforeAfter: Array<{
    fieldKey: string;
    op: string;
    oldValue: unknown;
    newValue: unknown;
  }>;
  approvals: Array<{ status: string; notes: string | null }>;
};

type PolicyHeader = {
  policy: { policyNumber: string; currentVersionNumber: number; currencyCode: string };
  product: { nameKey: string } | null;
};

export function PolicyTransactionDetailPage() {
  const { id = '', transactionId = '' } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { t, formatCurrencyValue } = useExperience();
  const [policy, setPolicy] = useState<PolicyHeader | null>(null);
  const [detail, setDetail] = useState<TxDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, tx] = await Promise.all([
        apiFetch<PolicyHeader>(`/policies/${id}`),
        apiFetch<TxDetail>(`/policies/${id}/transactions/${transactionId}`),
      ]);
      setPolicy(p);
      setDetail(tx);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, transactionId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: 'validate' | 'submit' | 'approve' | 'reject' | 'execute' | 'cancel') {
    setBusy(true);
    setInfo(null);
    try {
      if (action === 'execute') {
        await apiFetch(`/policies/${id}/transactions/${transactionId}/execute`, { method: 'POST' });
        setInfo(t('txn.executed'));
        await load();
        return;
      }
      const body =
        action === 'approve' || action === 'reject'
          ? JSON.stringify({ notes: null })
          : undefined;
      await apiFetch(`/policies/${id}/transactions/${transactionId}/${action}`, {
        method: 'POST',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body,
      });
      if (action === 'validate') setInfo(t('txn.validated'));
      if (action === 'submit') setInfo(t('txn.submitted'));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  if (!detail || !policy) {
    return (
      <div>
        <StudioPageHeader title={t('txn.title')} breadcrumbs={[{ label: t('nav.policies'), to: '/policies' }]} />
        {error ? <Alert tone="error">{error}</Alert> : <p>{t('common.loading')}</p>}
      </div>
    );
  }

  const tx = detail.transaction;
  const currency = tx.currencyCode || policy.policy.currencyCode;

  return (
    <div>
      <StudioPageHeader
        title={t(`txn.type.${tx.transactionTypeCode}`)}
        description={`${policy.policy.policyNumber} · ${t(`txn.kind.${tx.transactionKind}`)}`}
        breadcrumbs={[
          { label: t('nav.policies'), to: '/policies' },
          { label: policy.policy.policyNumber, to: `/policies/${id}` },
          { label: t('txn.list'), to: `/policies/${id}/transactions` },
          { label: t(`txn.type.${tx.transactionTypeCode}`) },
        ]}
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {hasPermission('POLICY_TRANSACTION:VALIDATE') && ['DRAFT', 'REJECTED'].includes(tx.status) ? (
              <Button disabled={busy} onClick={() => void run('validate')}>
                {t('txn.validate')}
              </Button>
            ) : null}
            {hasPermission('POLICY_TRANSACTION:SUBMIT') &&
            ['DRAFT', 'VALIDATED'].includes(tx.status) ? (
              <Button disabled={busy} onClick={() => void run('submit')}>
                {t('txn.submit')}
              </Button>
            ) : null}
            {hasPermission('POLICY_TRANSACTION:APPROVE') && tx.status === 'APPROVAL_PENDING' ? (
              <>
                <Button disabled={busy} onClick={() => void run('approve')}>
                  {t('txn.approve')}
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => void run('reject')}>
                  {t('txn.reject')}
                </Button>
              </>
            ) : null}
            {hasPermission('POLICY_TRANSACTION:EXECUTE') &&
            (tx.status === 'APPROVED' || (tx.status === 'VALIDATED' && !tx.requiresApproval)) ? (
              <Button disabled={busy} onClick={() => void run('execute')}>
                {t('txn.execute')}
              </Button>
            ) : null}
            {hasPermission('POLICY_TRANSACTION:CANCEL') &&
            !['EXECUTED', 'CANCELLED'].includes(tx.status) ? (
              <Button variant="secondary" disabled={busy} onClick={() => void run('cancel')}>
                {t('txn.cancel')}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => navigate(`/policies/${id}/transactions`)}>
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
          <h3 style={{ marginTop: 0 }}>{t('txn.preview')}</h3>
          <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusBadge status={tx.status} />
            <div>
              <strong>{t('txn.effectiveDate')}:</strong>{' '}
              {new Date(tx.effectiveDate).toISOString().slice(0, 10)}
            </div>
            <div>
              <strong>{t('txn.baseVersion')}:</strong> v{tx.basePolicyVersionNumber}
            </div>
            {tx.resultingPolicyVersionNumber != null ? (
              <div>
                <strong>{t('txn.resultingVersion')}:</strong> v{tx.resultingPolicyVersionNumber}
              </div>
            ) : null}
            <div>
              {tx.requiresApproval ? t('txn.approvalRequired') : t('txn.approvalNotRequired')}
            </div>
          </div>
          {tx.reasonText ? (
            <p>
              <strong>{t('txn.reason')}:</strong> {tx.reasonText}
            </p>
          ) : null}
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('txn.beforeAfter')}</h3>
          {(detail.beforeAfter.length ? detail.beforeAfter : detail.changes).map((row) => (
            <div
              key={`${row.fieldKey}-${row.op}`}
              style={{
                display: 'grid',
                gridTemplateColumns: '1.2fr 1fr 1fr',
                gap: 12,
                padding: '8px 0',
                borderBottom: '1px solid var(--inx-border, #e5e7eb)',
              }}
            >
              <strong>
                {row.fieldKey} ({row.op})
              </strong>
              <span>
                {t('txn.current')}: {String(row.oldValue ?? '—')}
              </span>
              <span>
                {t('txn.proposed')}: {String(row.newValue ?? '—')}
              </span>
            </div>
          ))}
          {!detail.beforeAfter.length && !detail.changes.length ? <p>—</p> : null}
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('txn.premiumImpact')}</h3>
          <div style={{ display: 'grid', gap: 8, maxWidth: 420 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{t('txn.previousPremium')}</span>
              <span>
                {formatCurrencyValue(Number(tx.previousTotalPayable || 0))} {currency}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{t('txn.newPremium')}</span>
              <span>
                {formatCurrencyValue(Number(tx.newTotalPayable || 0))} {currency}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
              <span>{t('txn.adjustment')}</span>
              <span>
                {formatCurrencyValue(Number(tx.premiumAdjustment || 0))} {currency}
              </span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
