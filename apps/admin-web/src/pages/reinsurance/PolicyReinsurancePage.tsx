import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type Allocation = {
  id: string;
  policyVersionId: string;
  treatyId: string | null;
  currencyCode: string;
  grossSumInsured: string;
  grossPremium: string;
  retentionSumInsured: string;
  retentionPremium: string;
  cededSumInsured: string;
  cededPremium: string;
  status: string;
  calculationTrace: Record<string, unknown>;
  snapshot: Record<string, unknown>;
};

type AllocationDetail = {
  allocation: Allocation;
  components: Array<{
    id: string;
    role: string;
    participantCode: string;
    shareRate: string;
    sumInsured: string;
    premium: string;
  }>;
};

type PolicyHeader = {
  policy: { id: string; policyNumber: string; currencyCode: string; currentVersionNumber: number };
};

export function PolicyReinsurancePage() {
  const { id = '' } = useParams();
  const { t, formatCurrencyValue } = useExperience();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [policy, setPolicy] = useState<PolicyHeader | null>(null);
  const [items, setItems] = useState<Allocation[]>([]);
  const [selected, setSelected] = useState<AllocationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, alloc] = await Promise.all([
        apiFetch<PolicyHeader>(`/policies/${id}`),
        apiFetch<{ items: Allocation[] }>(`/policies/${id}/reinsurance`),
      ]);
      setPolicy(p);
      setItems(alloc.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function calculate() {
    setBusy(true);
    try {
      await apiFetch(`/policies/${id}/reinsurance/calculate`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function openAllocation(allocationId: string) {
    try {
      const res = await apiFetch<AllocationDetail>(`/policies/${id}/reinsurance/allocations/${allocationId}`);
      setSelected(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }

  if (!policy) {
    return (
      <div>
        <StudioPageHeader title={t('ri.allocations.title')} breadcrumbs={[{ label: t('nav.policies'), to: '/policies' }]} />
        {error ? <Alert tone="error">{error}</Alert> : <p>{t('common.loading')}</p>}
      </div>
    );
  }

  const currency = policy.policy.currencyCode;

  return (
    <div>
      <StudioPageHeader
        title={t('ri.allocations.title')}
        description={`${policy.policy.policyNumber} · v${policy.policy.currentVersionNumber}`}
        breadcrumbs={[
          { label: t('nav.policies'), to: '/policies' },
          { label: policy.policy.policyNumber, to: `/policies/${id}` },
          { label: t('ri.allocations.title') },
        ]}
        actions={
          <div style={{ display: 'flex', gap: 8 }}>
            {hasPermission('REINSURANCE:ALLOCATE') ? (
              <Button disabled={busy} onClick={() => void calculate()}>
                {t('ri.calculate')}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => navigate(`/policies/${id}`)}>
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
        {items.map((a) => (
          <Card key={a.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <StatusBadge status={a.status} />{' '}
                <strong>
                  {t('ri.grossSi')}: {formatCurrencyValue(Number(a.grossSumInsured))} {a.currencyCode || currency}
                </strong>
              </div>
              <Button size="sm" variant="secondary" onClick={() => void openAllocation(a.id)}>
                {t('ri.viewAllocation')}
              </Button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 8, marginTop: 12 }}>
              <div>
                {t('ri.retention')}: {formatCurrencyValue(Number(a.retentionSumInsured))} /{' '}
                {formatCurrencyValue(Number(a.retentionPremium))}
              </div>
              <div>
                {t('ri.ceded')}: {formatCurrencyValue(Number(a.cededSumInsured))} /{' '}
                {formatCurrencyValue(Number(a.cededPremium))}
              </div>
            </div>
          </Card>
        ))}
        {!items.length ? <Card>{t('ri.allocations.emptyDescription')}</Card> : null}

        {selected ? (
          <Card>
            <h3 style={{ marginTop: 0 }}>{t('ri.allocationDetail')}</h3>
            <p>
              {t('ri.grossSi')}: {formatCurrencyValue(Number(selected.allocation.grossSumInsured))} {currency}
              <br />
              {t('ri.grossPremium')}: {formatCurrencyValue(Number(selected.allocation.grossPremium))} {currency}
            </p>
            <h4>{t('ri.participants')}</h4>
            <ul>
              {selected.components.map((c) => (
                <li key={c.id}>
                  {c.participantCode} ({t(`ri.role.${c.role}`)}) {c.shareRate} — SI{' '}
                  {formatCurrencyValue(Number(c.sumInsured))} · {t('policies.premium')}{' '}
                  {formatCurrencyValue(Number(c.premium))}
                </li>
              ))}
            </ul>
            <h4>{t('ri.calculationTrace')}</h4>
            <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>
              {JSON.stringify(selected.allocation.calculationTrace, null, 2)}
            </pre>
            <p>
              <Link to={`/policies/${id}`}>{policy.policy.policyNumber}</Link>
            </p>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
