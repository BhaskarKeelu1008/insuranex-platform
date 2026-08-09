import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type PolicyDetail = {
  policy: {
    id: string;
    policyNumber: string;
    customerDisplayName: string;
    currencyCode: string;
    status: string;
    totalPremium: string;
    totalTax: string;
    totalFees: string;
    totalPayable: string;
    effectiveFrom: string;
    effectiveTo: string | null;
    issuedAt: string | null;
    quoteId: string;
    snapshot: Record<string, unknown>;
  };
  product: { code: string; nameKey: string } | null;
  quote: { quoteNumber: string } | null;
  risks: Array<{
    id: string;
    riskTypeCode: string;
    displayName: string;
    sequence: number;
    fieldValues: Record<string, unknown>;
  }>;
  covers: Array<{ coverCode: string; selected: boolean; mandatory: boolean; assignmentKind: string }>;
  premiumComponents: Array<{ code: string; nameKey: string; amount: string; componentType: string }>;
  documents: Array<{
    id: string;
    documentType: string;
    fileName: string;
    generatedAt: string;
  }>;
};

export function PolicyDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { t, formatCurrencyValue } = useExperience();
  const [detail, setDetail] = useState<PolicyDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [docContent, setDocContent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<PolicyDetail>(`/policies/${id}`);
      setDetail(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function generate(documentType: 'POLICY_SCHEDULE' | 'POLICY_CERTIFICATE') {
    setBusy(true);
    try {
      await apiFetch(`/policies/${id}/documents/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentType }),
      });
      await load();
      setInfo(t('policies.documents'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function viewDoc(documentId: string) {
    try {
      const res = await apiFetch<{ body: string }>(`/policies/${id}/documents/${documentId}/content`);
      setDocContent(res.body);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }

  if (!detail) {
    return (
      <div>
        <StudioPageHeader title={t('policies.title')} breadcrumbs={[{ label: t('nav.policies'), to: '/policies' }]} />
        {error ? <Alert tone="error">{error}</Alert> : <p>{t('common.loading')}</p>}
      </div>
    );
  }

  const snapCurrency =
    (detail.policy.snapshot?.currencyCode as string | undefined) || detail.policy.currencyCode;

  return (
    <div>
      <StudioPageHeader
        title={detail.policy.policyNumber}
        description={detail.product ? t(detail.product.nameKey) : t('policies.title')}
        breadcrumbs={[
          { label: t('nav.policies'), to: '/policies' },
          { label: detail.policy.policyNumber },
        ]}
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {hasPermission('POLICY_TRANSACTION:VIEW') ? (
              <Button variant="secondary" onClick={() => navigate(`/policies/${id}/transactions`)}>
                {t('txn.list')}
              </Button>
            ) : null}
            {hasPermission('POLICY_TRANSACTION:CREATE') ? (
              <Button onClick={() => navigate(`/policies/${id}/transactions/new`)}>
                {t('txn.new')}
              </Button>
            ) : null}
            {hasPermission('REINSURANCE:VIEW_ALLOCATION') ? (
              <Button variant="secondary" onClick={() => navigate(`/policies/${id}/reinsurance`)}>
                {t('ri.allocations.title')}
              </Button>
            ) : null}
            {hasPermission('POLICY:DOCUMENT_GENERATE') ? (
              <>
                <Button variant="secondary" disabled={busy} onClick={() => void generate('POLICY_SCHEDULE')}>
                  {t('policies.generateSchedule')}
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => void generate('POLICY_CERTIFICATE')}>
                  {t('policies.generateCertificate')}
                </Button>
              </>
            ) : null}
            <Button variant="secondary" onClick={() => navigate('/policies')}>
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
          <h3 style={{ marginTop: 0 }}>{t('policies.overview')}</h3>
          <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusBadge status={detail.policy.status} />
            <div>
              <strong>{t('quotes.currency')}:</strong> {snapCurrency}
            </div>
            <div>
              <strong>{t('policies.effectiveFrom')}:</strong>{' '}
              {new Date(detail.policy.effectiveFrom).toISOString().slice(0, 10)}
            </div>
            <div>
              <strong>{t('policies.effectiveTo')}:</strong>{' '}
              {detail.policy.effectiveTo
                ? new Date(detail.policy.effectiveTo).toISOString().slice(0, 10)
                : '—'}
            </div>
            <div>
              <strong>{t('policies.issuedAt')}:</strong>{' '}
              {detail.policy.issuedAt ? new Date(detail.policy.issuedAt).toISOString() : '—'}
            </div>
            {detail.quote ? (
              <div>
                <strong>{t('quotes.number')}:</strong>{' '}
                <Link to={`/quotes/${detail.policy.quoteId}`}>{detail.quote.quoteNumber}</Link>
              </div>
            ) : null}
          </div>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('policies.customer')}</h3>
          <p>{detail.policy.customerDisplayName}</p>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('policies.risks')}</h3>
          {detail.risks.map((r) => (
            <div key={r.id} style={{ marginBottom: 12 }}>
              <strong>
                {r.displayName} ({r.riskTypeCode})
              </strong>
              <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>
                {JSON.stringify(r.fieldValues ?? {}, null, 2)}
              </pre>
            </div>
          ))}
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('policies.covers')}</h3>
          <ul>
            {detail.covers
              .filter((c) => c.selected)
              .map((c) => (
                <li key={c.coverCode}>
                  {t(`cover.${c.coverCode.toLowerCase()}`)} ({c.coverCode})
                  {c.mandatory ? ` — ${t('quotes.mandatory')}` : ''}
                </li>
              ))}
          </ul>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('policies.premium')}</h3>
          <div style={{ display: 'grid', gap: 6, maxWidth: 420 }}>
            {detail.premiumComponents
              .filter((c) => c.componentType !== 'TOTAL')
              .map((c) => (
                <div key={c.code} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{t(c.nameKey)}</span>
                  <span>
                    {formatCurrencyValue(Number(c.amount))} {snapCurrency}
                  </span>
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
              <span>
                {formatCurrencyValue(Number(detail.policy.totalPayable || 0))} {snapCurrency}
              </span>
            </div>
          </div>
        </Card>

        <Card>
          <h3 style={{ marginTop: 0 }}>{t('policies.documents')}</h3>
          <ul>
            {detail.documents.map((d) => (
              <li key={d.id} style={{ marginBottom: 8 }}>
                {t(`policies.doc.${d.documentType}`)} — {d.fileName}{' '}
                {hasPermission('POLICY:DOCUMENT_VIEW') ? (
                  <Button variant="secondary" onClick={() => void viewDoc(d.id)}>
                    {t('policies.viewDocument')}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          {docContent ? (
            <pre
              style={{
                whiteSpace: 'pre-wrap',
                background: 'var(--inx-surface-muted, #f8fafc)',
                padding: 12,
                borderRadius: 8,
              }}
            >
              {docContent}
            </pre>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
