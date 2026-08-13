import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';
import {
  coverLabelKey,
  formatSequence,
  parseMoneyForDisplay,
  resolveMessageKey,
  resolveRiskSubtitle,
  resolveRiskTitle,
  resolveSumInsuredDisplay,
  riskRoleFallbackKey,
  riskRoleLabelKey,
} from '../quotes/quotePresentation';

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
    currentVersionNumber?: number;
    snapshot: Record<string, unknown>;
  };
  product: { code: string; nameKey: string } | null;
  quote: { quoteNumber: string } | null;
  currentVersion?: { versionNumber: number; issuedAt?: string | null };
  risks: Array<{
    id: string;
    riskTypeCode: string;
    displayName: string;
    sequence: number;
    fieldValues: Record<string, unknown>;
  }>;
  covers: Array<{
    coverCode: string;
    selected: boolean;
    mandatory: boolean;
    assignmentKind: string;
    limitAmount?: string | null;
    deductibleAmount?: string | null;
    premiumAmount?: string | null;
  }>;
  premiumComponents: Array<{ code: string; nameKey: string; amount: string; componentType: string }>;
  parties?: Array<{
    id: string;
    role: string;
    displayName: string;
    partySnapshot?: Record<string, unknown>;
  }>;
  documents: Array<{
    id: string;
    documentType: string;
    fileName: string;
    generatedAt: string;
  }>;
};

type PolicyCommission = {
  policy: {
    id: string;
    policyNumber: string;
    producerId: string | null;
    producerCode: string | null;
    distributionChannelCode: string | null;
    currencyCode: string;
  };
  transactions: Array<{
    id: string;
    transactionType: string;
    commissionAmount: string;
    currencyCode: string;
    status: string;
    createdAt: string;
  }>;
  totalCommission: string;
};

function localizeRiskRole(
  riskTypeCode: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const key = riskRoleLabelKey(riskTypeCode);
  const label = t(key);
  return label === key ? t(riskRoleFallbackKey(riskTypeCode)) : label;
}

export function PolicyDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { t, formatCurrencyValue, formatDateValue } = useExperience();
  const [detail, setDetail] = useState<PolicyDetail | null>(null);
  const [commission, setCommission] = useState<PolicyCommission | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [docContent, setDocContent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const money = useCallback(
    (amount: string | number | null | undefined) => formatCurrencyValue(parseMoneyForDisplay(amount)),
    [formatCurrencyValue],
  );

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<PolicyDetail>(`/policies/${id}`);
      setDetail(res);
      setError(null);
      if (hasPermission('COMMISSION:VIEW')) {
        try {
          const comm = await apiFetch<PolicyCommission>(`/commission/policies/${id}`);
          setCommission(comm);
        } catch {
          setCommission(null);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, t, hasPermission]);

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

  const snapCurrency = useMemo(() => {
    if (!detail) return '';
    return (detail.policy.snapshot?.currencyCode as string | undefined) || detail.policy.currencyCode;
  }, [detail]);

  if (!detail) {
    return (
      <div>
        <StudioPageHeader title={t('policies.title')} breadcrumbs={[{ label: t('nav.policies'), to: '/policies' }]} />
        {error ? <Alert tone="error">{error}</Alert> : <p>{t('common.loading')}</p>}
      </div>
    );
  }

  const productName = detail.product ? t(detail.product.nameKey) : t('policies.title');
  const versionNumber =
    detail.currentVersion?.versionNumber ?? detail.policy.currentVersionNumber ?? 1;
  const primaryRiskType = detail.risks[0]?.riskTypeCode ?? 'RISK';
  const riskSectionTitle = localizeRiskRole(primaryRiskType, t);
  const policyholder =
    detail.parties?.find((p) => p.role === 'POLICYHOLDER')?.displayName ??
    detail.policy.customerDisplayName;
  const beneficiaries = detail.parties?.filter((p) => p.role === 'BENEFICIARY') ?? [];
  const selectedCovers = detail.covers.filter((c) => c.selected);
  const periodFrom = formatDateValue(detail.policy.effectiveFrom);
  const periodTo = detail.policy.effectiveTo ? formatDateValue(detail.policy.effectiveTo) : '—';

  return (
    <div className="inx-workspace">
      <StudioPageHeader
        title={productName}
        description={`${t('policies.number')}: ${detail.policy.policyNumber}`}
        breadcrumbs={[
          { label: t('nav.policies'), to: '/policies' },
          { label: detail.policy.policyNumber },
        ]}
        actions={
          <div className="inx-workspace__actions">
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
          <div className="inx-workspace__eyebrow">{t('policies.title')}</div>
          <div className="inx-workspace__quote-number">{detail.policy.policyNumber}</div>
          <div className="inx-workspace__product">{productName}</div>
        </div>
        <div className="inx-workspace__meta-facts">
          <StatusBadge status={detail.policy.status} />
          <div>
            <span className="inx-caption">{t('common.version')}</span>
            <strong> {versionNumber}</strong>
          </div>
          <div>
            <span className="inx-caption">{t('quotes.currency')}</span>
            <strong> {snapCurrency}</strong>
          </div>
        </div>
      </div>

      <div className="inx-workspace__layout">
        <div className="inx-workspace__main">
          <Card header={<h2 className="inx-card-title">{t('policies.overview')}</h2>}>
            <dl className="inx-review-grid">
              <div>
                <dt>{t('quotes.policyholder')}</dt>
                <dd>{policyholder}</dd>
              </div>
              <div>
                <dt>{t('policies.period')}</dt>
                <dd>
                  {periodFrom} – {periodTo}
                </dd>
              </div>
              <div>
                <dt>{t('quotes.product')}</dt>
                <dd>{productName}</dd>
              </div>
              <div>
                <dt>{t('policies.issuedAt')}</dt>
                <dd>{detail.policy.issuedAt ? formatDateValue(detail.policy.issuedAt) : '—'}</dd>
              </div>
              {detail.quote ? (
                <div>
                  <dt>{t('quotes.number')}</dt>
                  <dd>
                    <Link to={`/quotes/${detail.policy.quoteId}`}>{detail.quote.quoteNumber}</Link>
                  </dd>
                </div>
              ) : null}
            </dl>
          </Card>

          <Card header={<h2 className="inx-card-title">{t('quotes.policyholder')}</h2>}>
            <p className="inx-workspace__lead">{policyholder}</p>
            <div className="inx-caption">{t('policies.snapshotHint')}</div>
          </Card>

          <Card header={<h2 className="inx-card-title">{riskSectionTitle}</h2>}>
            <div className="inx-risk-list">
              {detail.risks.map((risk) => {
                const values = risk.fieldValues ?? {};
                const title = resolveRiskTitle(
                  values,
                  risk.displayName,
                  risk.riskTypeCode,
                  risk.sequence,
                  t,
                );
                const subtitle = resolveRiskSubtitle(values, [], t, money);
                const sumInsured = resolveSumInsuredDisplay(values);
                const roleLabel = localizeRiskRole(risk.riskTypeCode, t);
                return (
                  <article key={risk.id} className="inx-risk-card inx-risk-card--readonly">
                    <header className="inx-risk-card__header">
                      <div>
                        <div className="inx-risk-card__eyebrow">
                          {roleLabel} {formatSequence(risk.sequence)}
                        </div>
                        <div className="inx-risk-card__title">{title}</div>
                        {subtitle ? <div className="inx-risk-card__subtitle">{subtitle}</div> : null}
                      </div>
                      {sumInsured ? (
                        <div className="inx-risk-card__si">
                          <span className="inx-caption">{t('quotes.coverage.sumInsured')}</span>
                          <strong>{money(sumInsured)}</strong>
                        </div>
                      ) : null}
                    </header>
                    {Object.keys(values).length ? (
                      <div className="inx-risk-card__body">
                        <dl className="inx-field-readout">
                          {Object.entries(values).map(([code, raw]) => (
                            <div key={code}>
                              <dt>{t(`field.${code}.label`) === `field.${code}.label` ? code : t(`field.${code}.label`)}</dt>
                              <dd>
                                {resolveSumInsuredDisplay({ [code]: raw }) != null &&
                                (code.toLowerCase().includes('sum') ||
                                  code.toLowerCase().includes('value'))
                                  ? money(String(raw ?? ''))
                                  : String(raw ?? '—')}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </Card>

          {beneficiaries.length ? (
            <Card header={<h2 className="inx-card-title">{t('quotes.beneficiaries')}</h2>}>
              <div className="inx-table-wrap">
                <table className="inx-table">
                  <thead>
                    <tr>
                      <th>{t('quotes.beneficiary.name')}</th>
                      <th>{t('quotes.beneficiary.role')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {beneficiaries.map((b) => (
                      <tr key={b.id}>
                        <td>{b.displayName}</td>
                        <td>{t(`policies.partyRole.${b.role}`)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}

          <Card header={<h2 className="inx-card-title">{t('quotes.selectedCoverages')}</h2>}>
            <div className="inx-cover-list">
              {selectedCovers.map((cover) => (
                <div key={cover.coverCode} className="inx-cover-card inx-cover-card--selected">
                  <div className="inx-cover-card__body">
                    <div className="inx-cover-card__title">{t(coverLabelKey(cover.coverCode))}</div>
                    <div className="inx-cover-card__meta">
                      {cover.mandatory ? <span>{t('quotes.mandatory')}</span> : null}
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
                </div>
              ))}
            </div>
          </Card>

          <Card header={<h2 className="inx-card-title">{t('policies.documents')}</h2>}>
            <div className="inx-doc-list">
              {detail.documents.length === 0 ? (
                <p className="inx-caption">{t('policies.documentsEmpty')}</p>
              ) : (
                detail.documents.map((d) => (
                  <div key={d.id} className="inx-doc-row">
                    <div>
                      <div className="inx-doc-row__title">{t(`policies.doc.${d.documentType}`)}</div>
                      <div className="inx-caption">
                        {d.fileName} · {new Date(d.generatedAt).toISOString().slice(0, 10)}
                      </div>
                    </div>
                    {hasPermission('POLICY:DOCUMENT_VIEW') ? (
                      <Button variant="secondary" size="sm" onClick={() => void viewDoc(d.id)}>
                        {t('policies.viewDocument')}
                      </Button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
            {docContent ? (
              <pre className="inx-doc-preview">{docContent}</pre>
            ) : null}
          </Card>

          {hasPermission('COMMISSION:VIEW') && commission ? (
            <Card header={<h2 className="inx-card-title">{t('commission.policy.title')}</h2>}>
            <dl className="inx-review-grid">
              <div>
                <dt>{t('distribution.channels.title')}</dt>
                <dd>{commission.policy.distributionChannelCode ?? '—'}</dd>
              </div>
              <div>
                <dt>{t('distribution.producers.title')}</dt>
                <dd>
                  {commission.policy.producerCode ? (
                    commission.policy.producerId ? (
                      <Link to={`/distribution/producers/${commission.policy.producerId}`}>
                        {commission.policy.producerCode}
                      </Link>
                    ) : (
                      commission.policy.producerCode
                    )
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div>
                <dt>{t('commission.policy.total')}</dt>
                <dd>
                  {money(commission.totalCommission)} {commission.policy.currencyCode}
                </dd>
              </div>
            </dl>
            </Card>
          ) : null}
        </div>

        <aside className="inx-workspace__side">
          <Card className="inx-premium-card" header={<h2 className="inx-card-title">{t('policies.premium')}</h2>}>
            <div className="inx-premium-lines">
              {detail.premiumComponents
                .filter((c) => c.componentType !== 'TOTAL')
                .map((c) => (
                  <div key={c.code} className="inx-premium-line">
                    <span>{t(resolveMessageKey(c.nameKey))}</span>
                    <span>
                      {money(c.amount)} {snapCurrency}
                    </span>
                  </div>
                ))}
              <div className="inx-premium-total">
                <span>{t('quotes.premium.totalPremium')}</span>
                <strong>
                  {money(detail.policy.totalPayable)} {snapCurrency}
                </strong>
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
