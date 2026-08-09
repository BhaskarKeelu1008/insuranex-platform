import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type TxRow = {
  id: string;
  transactionTypeCode: string;
  transactionKind: string;
  status: string;
  basePolicyVersionNumber: number;
  resultingPolicyVersionNumber: number | null;
  effectiveDate: string;
  premiumAdjustment: string;
  currencyCode: string;
  createdAt: string;
};

type PolicyHeader = {
  policy: {
    id: string;
    policyNumber: string;
    customerDisplayName: string;
    status: string;
    currentVersionNumber: number;
    currencyCode: string;
  };
  product: { code: string; nameKey: string } | null;
};

export function PolicyTransactionsPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { t, formatCurrencyValue } = useExperience();
  const [policy, setPolicy] = useState<PolicyHeader | null>(null);
  const [items, setItems] = useState<TxRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, tx] = await Promise.all([
        apiFetch<PolicyHeader>(`/policies/${id}`),
        apiFetch<{ items: TxRow[] }>(`/policies/${id}/transactions`),
      ]);
      setPolicy(p);
      setItems(tx.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!policy) {
    return (
      <div>
        <StudioPageHeader title={t('txn.title')} breadcrumbs={[{ label: t('nav.policies'), to: '/policies' }]} />
        {error ? <Alert tone="error">{error}</Alert> : <p>{t('common.loading')}</p>}
      </div>
    );
  }

  return (
    <div>
      <StudioPageHeader
        title={t('txn.workspace')}
        description={`${policy.policy.policyNumber} · ${t('common.version')} ${policy.policy.currentVersionNumber}`}
        breadcrumbs={[
          { label: t('nav.policies'), to: '/policies' },
          { label: policy.policy.policyNumber, to: `/policies/${id}` },
          { label: t('txn.list') },
        ]}
        actions={
          <div style={{ display: 'flex', gap: 8 }}>
            {hasPermission('POLICY_TRANSACTION:CREATE') ? (
              <Button onClick={() => navigate(`/policies/${id}/transactions/new`)}>{t('txn.new')}</Button>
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

      <Card style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <StatusBadge status={policy.policy.status} />
          <div>
            <strong>{t('policies.customer')}:</strong> {policy.policy.customerDisplayName}
          </div>
          <div>
            <strong>{t('nav.products')}:</strong>{' '}
            {policy.product ? t(policy.product.nameKey) : '—'}
          </div>
          <div>
            <strong>{t('common.version')}:</strong> {policy.policy.currentVersionNumber}
          </div>
        </div>
      </Card>

      {items.length === 0 ? (
        <Card>
          <h3 style={{ marginTop: 0 }}>{t('txn.emptyTitle')}</h3>
          <p>{t('txn.emptyDescription')}</p>
        </Card>
      ) : (
        <Card>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--inx-border, #e5e7eb)' }}>
                <th style={{ padding: 8 }}>{t('txn.type')}</th>
                <th style={{ padding: 8 }}>{t('txn.kind')}</th>
                <th style={{ padding: 8 }}>{t('txn.status')}</th>
                <th style={{ padding: 8 }}>{t('txn.baseVersion')}</th>
                <th style={{ padding: 8 }}>{t('txn.adjustment')}</th>
                <th style={{ padding: 8 }}>{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} style={{ borderBottom: '1px solid var(--inx-border, #e5e7eb)' }}>
                  <td style={{ padding: 8 }}>{t(`txn.type.${row.transactionTypeCode}`)}</td>
                  <td style={{ padding: 8 }}>{t(`txn.kind.${row.transactionKind}`)}</td>
                  <td style={{ padding: 8 }}>
                    <StatusBadge status={row.status} />
                  </td>
                  <td style={{ padding: 8 }}>
                    v{row.basePolicyVersionNumber}
                    {row.resultingPolicyVersionNumber != null
                      ? ` → v${row.resultingPolicyVersionNumber}`
                      : ''}
                  </td>
                  <td style={{ padding: 8 }}>
                    {formatCurrencyValue(Number(row.premiumAdjustment || 0))} {row.currencyCode}
                  </td>
                  <td style={{ padding: 8 }}>
                    <Link to={`/policies/${id}/transactions/${row.id}`}>{t('common.actions')}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
