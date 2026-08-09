import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, StatusBadge, TextInput } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type ClaimDetail = {
  claim: {
    id: string;
    claimNumber: string;
    policyId: string;
    status: string;
    versionNumber: number;
    lossDate: string;
    currencyCode: string;
    estimatedLoss: string;
    assessedAmount: string | null;
    approvedSettlementAmount: string | null;
    paidAmount: string;
    currentReserve: string;
    deductibleAmount: string | null;
    eligibleAmount: string | null;
    coverageResult: string | null;
    claimantDisplayName: string;
    productCode: string | null;
    reinsuranceAllocationId: string | null;
    coverageTrace: Record<string, unknown>;
  };
  policy: { policyNumber: string } | null;
  risks: Array<{ id: string; displayName: string; riskTypeCode: string }>;
  covers: Array<{
    coverCode: string;
    coverageResult: string | null;
    claimedAmount: string;
    limitAmount: string | null;
    deductibleAmount: string | null;
    eligibleAmount: string | null;
  }>;
  timeline: Array<{ id: string; eventType: string; message: string | null; createdAt: string }>;
  notes: Array<{ id: string; body: string; createdAt: string }>;
  documents: Array<{ id: string; documentType: string; fileName: string }>;
  reserve: { currentAmount: string; reserveVersion: number } | null;
  reserveHistory: Array<{ id: string; oldAmount: string; newAmount: string; adjustment: string; reason: string | null }>;
  assessments: Array<{ id: string; status: string; assessorRole: string; assessedAmount?: string | null }>;
};

type SettlementRow = {
  id: string;
  versionNumber: number;
  status: string;
  claimedAmount: string;
  assessedAmount: string;
  approvedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  coverLimit: string | null;
  deductibleAmount: string | null;
  excessAmount: string | null;
  salvageAmount: string | null;
  recoveryAmount: string | null;
  retentionShare: string | null;
  cededShare: string | null;
  calculationTrace: { steps?: Array<{ code: string; inputAmount: string; outputAmount: string }> };
  reason: string | null;
  createdAt: string;
};

type PaymentRow = {
  id: string;
  paymentNumber: string;
  amount: string;
  status: string;
  settlementVersionId: string;
  createdAt: string;
};

export function ClaimDetailPage() {
  const { id = '' } = useParams();
  const { t, formatCurrencyValue } = useExperience();
  const { hasPermission, user } = useAuth();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<ClaimDetail | null>(null);
  const [settlements, setSettlements] = useState<SettlementRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [reserveAmount, setReserveAmount] = useState('');
  const [assessedAmount, setAssessedAmount] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<ClaimDetail>(`/claims/${id}`);
      setDetail(res);
      setReserveAmount(String(res.claim.currentReserve));
      setAssessedAmount(String(res.claim.assessedAmount ?? res.claim.estimatedLoss));
      const [s, p] = await Promise.all([
        apiFetch<{ items: SettlementRow[] }>(`/claims/${id}/settlements`).catch(() => ({ items: [] })),
        apiFetch<{ items: PaymentRow[] }>(`/claims/${id}/payments`).catch(() => ({ items: [] })),
      ]);
      setSettlements(s.items);
      setPayments(p.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(path: string, body?: unknown) {
    setBusy(true);
    try {
      await apiFetch(`/claims/${id}${path}`, {
        method: 'POST',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  if (!detail) {
    return (
      <div>
        <StudioPageHeader title={t('claims.title')} breadcrumbs={[{ label: t('nav.claims'), to: '/claims' }]} />
        {error ? <Alert tone="error">{error}</Alert> : <p>{t('common.loading')}</p>}
      </div>
    );
  }

  const c = detail.claim;
  const currency = c.currencyCode;
  const latestSettlement = settlements[0];
  const money = (v: string | null | undefined) =>
    v == null ? '—' : `${formatCurrencyValue(Number(v))} ${currency}`;

  return (
    <div>
      <StudioPageHeader
        title={c.claimNumber}
        description={`${c.claimantDisplayName} · ${c.productCode ?? ''}`}
        breadcrumbs={[
          { label: t('nav.claims'), to: '/claims' },
          { label: c.claimNumber },
        ]}
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {hasPermission('CLAIM:VALIDATE') ? (
              <Button disabled={busy} variant="secondary" onClick={() => void run('/coverage/verify')}>
                {t('claims.verifyCoverage')}
              </Button>
            ) : null}
            {hasPermission('CLAIM:ASSIGN') && user?.id ? (
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() => void run('/assign', { assigneeUserId: user.id })}
              >
                {t('claims.assign')}
              </Button>
            ) : null}
            {hasPermission('CLAIM:APPROVE') ? (
              <Button
                disabled={busy}
                onClick={() => void run('/approve', { expectedVersion: c.versionNumber })}
              >
                {t('claims.approve')}
              </Button>
            ) : null}
            {hasPermission('CLAIM:REJECT') ? (
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() => void run('/reject', { expectedVersion: c.versionNumber })}
              >
                {t('claims.reject')}
              </Button>
            ) : null}
            {hasPermission('CLAIM:EDIT') ? (
              <Button disabled={busy} variant="secondary" onClick={() => void run('/close')}>
                {t('settlement.closeClaim')}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => navigate('/claims')}>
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

      <div style={{ display: 'grid', gap: '1rem' }}>
        <Card>
          <h3 style={{ marginTop: 0 }}>{t('ri.overview')}</h3>
          <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusBadge status={c.status} />
            {c.coverageResult ? <StatusBadge status={c.coverageResult} /> : null}
            <div>
              <strong>{t('nav.policies')}:</strong>{' '}
              {detail.policy ? (
                <Link to={`/policies/${c.policyId}`}>{detail.policy.policyNumber}</Link>
              ) : (
                '—'
              )}
            </div>
            <div>
              <strong>{t('claims.estimatedLoss')}:</strong> {money(c.estimatedLoss)}
            </div>
            <div>
              <strong>{t('settlement.assessed')}:</strong> {money(c.assessedAmount)}
            </div>
            <div>
              <strong>{t('settlement.approved')}:</strong> {money(c.approvedSettlementAmount)}
            </div>
            <div>
              <strong>{t('payment.paid')}:</strong> {money(c.paidAmount)}
            </div>
          </div>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('claims.assessment')}</h3>
          <ul>
            {detail.assessments.map((a) => (
              <li key={a.id}>
                {a.assessorRole}: {a.status} {a.assessedAmount ? `· ${money(a.assessedAmount)}` : ''}
              </li>
            ))}
          </ul>
          {hasPermission('SETTLEMENT:EDIT') ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'end', maxWidth: 420 }}>
              <TextInput
                label={t('settlement.assessed')}
                value={assessedAmount}
                onChange={(e) => setAssessedAmount(e.target.value)}
              />
              <Button
                disabled={busy}
                onClick={() => void run('/assessments', { assessedAmount, summary: 'Assessment recorded' })}
              >
                {t('common.save')}
              </Button>
            </div>
          ) : null}
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('claims.reserve')}</h3>
          <p>
            {money(c.currentReserve)} (v{detail.reserve?.reserveVersion ?? 1})
          </p>
          {hasPermission('CLAIM:RESERVE_EDIT') ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'end', maxWidth: 420 }}>
              <TextInput
                label={t('claims.updateReserve')}
                value={reserveAmount}
                onChange={(e) => setReserveAmount(e.target.value)}
              />
              <Button
                disabled={busy}
                onClick={() =>
                  void run('/reserves', {
                    amount: reserveAmount,
                    reason: 'Manual adjustment',
                    expectedVersion: c.versionNumber,
                  })
                }
              >
                {t('common.save')}
              </Button>
            </div>
          ) : null}
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('settlement.title')}</h3>
          {hasPermission('SETTLEMENT:CREATE') ? (
            <Button
              disabled={busy}
              onClick={() =>
                void run('/settlements', {
                  assessedAmount: assessedAmount || undefined,
                  reason: 'Settlement calculation',
                })
              }
            >
              {t('settlement.calculate')}
            </Button>
          ) : null}
          <ul>
            {settlements.map((s) => (
              <li key={s.id} style={{ marginBottom: 12 }}>
                <strong>
                  V{s.versionNumber}
                </strong>{' '}
                <StatusBadge status={s.status} /> · {t('settlement.approved')}: {money(s.approvedAmount)} ·{' '}
                {t('payment.outstanding')}: {money(s.outstandingAmount)}
                {s.reason ? ` — ${s.reason}` : ''}
                <div style={{ fontSize: 13, marginTop: 4 }}>
                  {t('claims.estimatedLoss')}: {money(s.claimedAmount)} · {t('settlement.assessed')}:{' '}
                  {money(s.assessedAmount)} · {t('settlement.limit')}: {money(s.coverLimit)} ·{' '}
                  {t('claims.deductible')}: {money(s.deductibleAmount)}
                </div>
                {s.calculationTrace?.steps?.length ? (
                  <pre style={{ fontSize: 11, whiteSpace: 'pre-wrap' }}>
                    {s.calculationTrace.steps
                      .map((step) => `${step.code}: ${step.inputAmount} → ${step.outputAmount}`)
                      .join('\n')}
                  </pre>
                ) : null}
                {(s.retentionShare || s.cededShare) && (
                  <div style={{ fontSize: 13 }}>
                    {t('settlement.reinsurance')}: {t('ri.retention')} {money(s.retentionShare)} ·{' '}
                    {t('ri.ceded')} {money(s.cededShare)}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                  {hasPermission('SETTLEMENT:SUBMIT') && ['CALCULATED', 'REVIEW'].includes(s.status) ? (
                    <Button disabled={busy} variant="secondary" onClick={() => void run(`/settlements/${s.id}/submit`)}>
                      {t('settlement.submit')}
                    </Button>
                  ) : null}
                  {hasPermission('SETTLEMENT:APPROVE') &&
                  ['CALCULATED', 'REVIEW', 'APPROVAL_PENDING'].includes(s.status) ? (
                    <Button disabled={busy} onClick={() => void run(`/settlements/${s.id}/approve`, {})}>
                      {t('settlement.approve')}
                    </Button>
                  ) : null}
                  {hasPermission('SETTLEMENT:REJECT') &&
                  ['CALCULATED', 'REVIEW', 'APPROVAL_PENDING'].includes(s.status) ? (
                    <Button
                      disabled={busy}
                      variant="secondary"
                      onClick={() => void run(`/settlements/${s.id}/reject`, {})}
                    >
                      {t('settlement.reject')}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('payment.title')}</h3>
          {latestSettlement ? (
            <p>
              {t('settlement.approved')}: {money(latestSettlement.approvedAmount)} · {t('payment.paid')}:{' '}
              {money(latestSettlement.paidAmount)} · {t('payment.outstanding')}:{' '}
              {money(latestSettlement.outstandingAmount)}
            </p>
          ) : null}
          {hasPermission('PAYMENT:CREATE') &&
          latestSettlement &&
          ['APPROVED', 'PARTIALLY_PAID'].includes(latestSettlement.status) ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'end', maxWidth: 480, marginBottom: 12 }}>
              <TextInput
                label={t('payment.amount')}
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
              />
              <Button
                disabled={busy || !paymentAmount}
                onClick={() =>
                  void run('/payments', {
                    settlementVersionId: latestSettlement.id,
                    amount: paymentAmount,
                    idempotencyKey: `${latestSettlement.id}:${paymentAmount}`,
                  }).then(() => setPaymentAmount(''))
                }
              >
                {t('payment.request')}
              </Button>
            </div>
          ) : null}
          <ul>
            {payments.map((p) => (
              <li key={p.id} style={{ marginBottom: 8 }}>
                <strong>{p.paymentNumber}</strong> · {money(p.amount)} · <StatusBadge status={p.status} />
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  {hasPermission('PAYMENT:APPROVE') && p.status === 'APPROVAL_PENDING' ? (
                    <Button disabled={busy} variant="secondary" onClick={() => void run(`/payments/${p.id}/approve`)}>
                      {t('payment.approve')}
                    </Button>
                  ) : null}
                  {hasPermission('PAYMENT:PROCESS') && ['APPROVED', 'PROCESSING'].includes(p.status) ? (
                    <>
                      <Button
                        disabled={busy}
                        onClick={() => void run(`/payments/${p.id}/process`, { succeed: true })}
                      >
                        {t('payment.processSuccess')}
                      </Button>
                      <Button
                        disabled={busy}
                        variant="secondary"
                        onClick={() =>
                          void run(`/payments/${p.id}/process`, {
                            succeed: false,
                            failureReason: 'Simulated failure',
                          })
                        }
                      >
                        {t('payment.processFail')}
                      </Button>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('claims.coverage')}</h3>
          <ul>
            {detail.covers.map((cover) => (
              <li key={cover.coverCode}>
                {cover.coverCode} — {cover.coverageResult ? t(`claims.coverage.${cover.coverageResult}`) : '—'} ·{' '}
                {t('claims.eligible')}: {cover.eligibleAmount ?? '—'}
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('claims.timeline')}</h3>
          <ul>
            {detail.timeline.map((e) => (
              <li key={e.id}>
                {new Date(e.createdAt).toISOString().slice(0, 16)} — {t(`claims.event.${e.eventType}`)}{' '}
                {e.message ?? ''}
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('claims.notes')}</h3>
          <ul>
            {detail.notes.map((n) => (
              <li key={n.id}>
                {new Date(n.createdAt).toISOString().slice(0, 16)} — {n.body}
              </li>
            ))}
          </ul>
          {hasPermission('CLAIM:EDIT') ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'end' }}>
              <TextInput label={t('claims.addNote')} value={note} onChange={(e) => setNote(e.target.value)} />
              <Button
                disabled={busy || !note}
                onClick={() => void run('/notes', { body: note }).then(() => setNote(''))}
              >
                {t('common.save')}
              </Button>
            </div>
          ) : null}
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('claims.documents')}</h3>
          <ul>
            {detail.documents.map((d) => (
              <li key={d.id}>
                {t(`claims.doc.${d.documentType}`)} — {d.fileName}
              </li>
            ))}
          </ul>
          <h4>{t('policies.risks')}</h4>
          <ul>
            {detail.risks.map((r) => (
              <li key={r.id}>
                {r.displayName} ({r.riskTypeCode})
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
