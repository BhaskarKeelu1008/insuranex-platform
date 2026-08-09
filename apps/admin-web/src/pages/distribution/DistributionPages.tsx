import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Button, DataTable, EmptyState, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type Channel = {
  id: string;
  code: string;
  name: string;
  status: string;
};

type ProducerRow = {
  id: string;
  producerCode: string;
  producerType: string;
  name: string;
  status: string;
  channelId: string | null;
  email: string | null;
};

type Appointment = {
  id: string;
  status: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  reference: string | null;
  lobId: string | null;
  productId: string | null;
};

type License = {
  id: string;
  licenseNumber: string;
  licenseType: string;
  issuingAuthority: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  status: string;
};

type Eligibility = {
  id: string;
  status: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  lobId: string | null;
  productId: string | null;
  channelId: string | null;
};

type ProducerDetail = {
  producer: ProducerRow & {
    legalName: string | null;
    phone: string | null;
    parentProducerId: string | null;
    effectiveFrom: string;
    effectiveTo: string | null;
  };
  channel: { id: string; code: string; name: string } | null;
  appointments: Appointment[];
  licenses: License[];
  eligibility: Eligibility[];
};

type CommissionRule = {
  id: string;
  code: string;
  name: string;
  status: string;
  currentVersionNumber: number;
  description: string | null;
};

type CommissionTransaction = {
  id: string;
  transactionType: string;
  policyId: string;
  producerId: string;
  currencyCode: string;
  basis: string;
  basisAmount: string;
  commissionAmount: string;
  status: string;
  sourceEvent: string;
  createdAt: string;
};

type CommissionStatement = {
  id: string;
  producerId: string;
  periodCode: string;
  currencyCode: string;
  totalEarned: string;
  totalAdjustments: string;
  totalReversals: string;
  netAmount: string;
  status: string;
  createdAt: string;
};

type CommissionPayable = {
  id: string;
  producerId: string;
  transactionId: string;
  currencyCode: string;
  amount: string;
  paidAmount: string;
  outstandingAmount: string;
  status: string;
  dueDate: string | null;
};

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  return new Date(value).toISOString().slice(0, 10);
}

function formatMoney(formatCurrencyValue: (value: number) => string, amount: string, currency: string) {
  const n = Number(amount);
  if (Number.isNaN(n)) return `${amount} ${currency}`;
  return `${formatCurrencyValue(n)} ${currency}`;
}

type ProducerTab = 'overview' | 'appointments' | 'licenses' | 'eligibility';

export function ChannelsPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ items: Channel[] }>('/distribution/channels');
        setItems(res.items);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      } finally {
        setLoading(false);
      }
    })();
  }, [t]);

  return (
    <div>
      <StudioPageHeader
        title={t('distribution.channels.title')}
        description={t('distribution.channels.description')}
        breadcrumbs={[{ label: t('nav.distribution') }, { label: t('distribution.channels.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState
            title={t('distribution.channels.emptyTitle')}
            description={t('distribution.channels.emptyDescription')}
          />
        }
        columns={[
          { key: 'code', header: t('common.code'), render: (row) => row.code },
          { key: 'name', header: t('common.name'), render: (row) => row.name },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
        ]}
      />
    </div>
  );
}

export function ProducersListPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<ProducerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: ProducerRow[] }>('/distribution/producers');
      setItems(res.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <StudioPageHeader
        title={t('distribution.producers.title')}
        description={t('distribution.producers.description')}
        breadcrumbs={[{ label: t('nav.distribution') }, { label: t('distribution.producers.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState
            title={t('distribution.producers.emptyTitle')}
            description={t('distribution.producers.emptyDescription')}
          />
        }
        columns={[
          {
            key: 'code',
            header: t('common.code'),
            render: (row) => (
              <Link to={`/distribution/producers/${row.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                <code>{row.producerCode}</code>
              </Link>
            ),
          },
          { key: 'name', header: t('common.name'), render: (row) => row.name },
          {
            key: 'type',
            header: t('common.type'),
            render: (row) => t(`distribution.producerType.${row.producerType}`),
          },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          { key: 'email', header: t('common.email'), render: (row) => row.email ?? '—' },
        ]}
      />
    </div>
  );
}

export function ProducerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useExperience();
  const [detail, setDetail] = useState<ProducerDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<ProducerTab>('overview');

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiFetch<ProducerDetail>(`/distribution/producers/${id}`);
      setDetail(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const tabs: Array<{ id: ProducerTab; labelKey: string }> = [
    { id: 'overview', labelKey: 'distribution.producers.overview' },
    { id: 'appointments', labelKey: 'distribution.appointments' },
    { id: 'licenses', labelKey: 'distribution.licenses' },
    { id: 'eligibility', labelKey: 'distribution.eligibility' },
  ];

  return (
    <div>
      <StudioPageHeader
        title={detail?.producer.name ?? t('distribution.producers.title')}
        description={detail ? detail.producer.producerCode : t('distribution.producers.description')}
        breadcrumbs={[
          { label: t('nav.distribution') },
          { label: t('distribution.producers.title'), to: '/distribution/producers' },
          { label: detail?.producer.producerCode ?? '…' },
        ]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      {detail ? (
        <>
          <div className="inx-tabs" role="tablist" style={{ marginBottom: '1rem' }}>
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`inx-tab${tab === item.id ? ' inx-tab--active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {t(item.labelKey)}
              </button>
            ))}
          </div>

          {tab === 'overview' ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem', fontSize: 14 }}>
              <div>
                <div style={{ opacity: 0.65 }}>{t('common.code')}</div>
                <div>
                  <code>{detail.producer.producerCode}</code>
                </div>
              </div>
              <div>
                <div style={{ opacity: 0.65 }}>{t('common.type')}</div>
                <div>{t(`distribution.producerType.${detail.producer.producerType}`)}</div>
              </div>
              <div>
                <div style={{ opacity: 0.65 }}>{t('common.status')}</div>
                <StatusBadge status={detail.producer.status} />
              </div>
              <div>
                <div style={{ opacity: 0.65 }}>{t('distribution.channels.title')}</div>
                <div>{detail.channel ? `${detail.channel.code} — ${detail.channel.name}` : '—'}</div>
              </div>
              <div>
                <div style={{ opacity: 0.65 }}>{t('common.email')}</div>
                <div>{detail.producer.email ?? '—'}</div>
              </div>
              <div>
                <div style={{ opacity: 0.65 }}>{t('distribution.producers.effectiveFrom')}</div>
                <div>{formatDate(detail.producer.effectiveFrom)}</div>
              </div>
              <div>
                <div style={{ opacity: 0.65 }}>{t('distribution.producers.effectiveTo')}</div>
                <div>{formatDate(detail.producer.effectiveTo)}</div>
              </div>
            </div>
          ) : null}

          {tab === 'appointments' ? (
            <DataTable
              rows={detail.appointments}
              empty={
                <EmptyState
                  title={t('distribution.producers.appointmentsEmpty')}
                  description={t('distribution.producers.appointmentsEmptyDescription')}
                />
              }
              columns={[
                {
                  key: 'status',
                  header: t('common.status'),
                  render: (row) => <StatusBadge status={row.status} />,
                },
                {
                  key: 'from',
                  header: t('distribution.producers.effectiveFrom'),
                  render: (row) => formatDate(row.effectiveFrom),
                },
                {
                  key: 'to',
                  header: t('distribution.producers.effectiveTo'),
                  render: (row) => formatDate(row.effectiveTo),
                },
                { key: 'ref', header: t('finance.reference'), render: (row) => row.reference ?? '—' },
              ]}
            />
          ) : null}

          {tab === 'licenses' ? (
            <DataTable
              rows={detail.licenses}
              empty={
                <EmptyState
                  title={t('distribution.producers.licensesEmpty')}
                  description={t('distribution.producers.licensesEmptyDescription')}
                />
              }
              columns={[
                { key: 'number', header: t('distribution.licenses.number'), render: (row) => row.licenseNumber },
                { key: 'type', header: t('common.type'), render: (row) => row.licenseType },
                {
                  key: 'authority',
                  header: t('distribution.licenses.authority'),
                  render: (row) => row.issuingAuthority ?? '—',
                },
                {
                  key: 'expiry',
                  header: t('distribution.licenses.expiry'),
                  render: (row) => formatDate(row.expiryDate),
                },
                {
                  key: 'status',
                  header: t('common.status'),
                  render: (row) => <StatusBadge status={row.status} />,
                },
              ]}
            />
          ) : null}

          {tab === 'eligibility' ? (
            <DataTable
              rows={detail.eligibility}
              empty={
                <EmptyState
                  title={t('distribution.producers.eligibilityEmpty')}
                  description={t('distribution.producers.eligibilityEmptyDescription')}
                />
              }
              columns={[
                {
                  key: 'status',
                  header: t('common.status'),
                  render: (row) => <StatusBadge status={row.status} />,
                },
                {
                  key: 'from',
                  header: t('distribution.producers.effectiveFrom'),
                  render: (row) => formatDate(row.effectiveFrom),
                },
                {
                  key: 'to',
                  header: t('distribution.producers.effectiveTo'),
                  render: (row) => formatDate(row.effectiveTo),
                },
              ]}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function CommissionRulesPage() {
  const { t } = useExperience();
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<CommissionRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: CommissionRule[] }>('/commission/rules');
      setItems(res.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function publish(ruleId: string) {
    if (!hasPermission('COMMISSION:EDIT')) return;
    setBusy(ruleId);
    try {
      await apiFetch(`/commission/rules/${ruleId}/publish`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('commission.rules.title')}
        description={t('commission.rules.description')}
        breadcrumbs={[{ label: t('nav.commission') }, { label: t('commission.rules.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState
            title={t('commission.rules.emptyTitle')}
            description={t('commission.rules.emptyDescription')}
          />
        }
        columns={[
          { key: 'code', header: t('common.code'), render: (row) => row.code },
          { key: 'name', header: t('common.name'), render: (row) => row.name },
          {
            key: 'version',
            header: t('common.version'),
            render: (row) => row.currentVersionNumber,
          },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'actions',
            header: t('common.actions'),
            render: (row) =>
              hasPermission('COMMISSION:EDIT') && row.status !== 'PUBLISHED' ? (
                <Button size="sm" variant="secondary" disabled={busy === row.id} onClick={() => void publish(row.id)}>
                  {t('commission.rules.publish')}
                </Button>
              ) : null,
          },
        ]}
      />
    </div>
  );
}

export function CommissionTransactionsPage() {
  const { t, formatCurrencyValue } = useExperience();
  const [items, setItems] = useState<CommissionTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ items: CommissionTransaction[] }>('/commission/transactions');
        setItems(res.items);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      } finally {
        setLoading(false);
      }
    })();
  }, [t]);

  return (
    <div>
      <StudioPageHeader
        title={t('commission.transactions.title')}
        description={t('commission.transactions.description')}
        breadcrumbs={[{ label: t('nav.commission') }, { label: t('commission.transactions.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState
            title={t('commission.transactions.emptyTitle')}
            description={t('commission.transactions.emptyDescription')}
          />
        }
        columns={[
          {
            key: 'type',
            header: t('common.type'),
            render: (row) => t(`commission.transactionType.${row.transactionType}`) || row.transactionType,
          },
          {
            key: 'policy',
            header: t('nav.policies'),
            render: (row) => (
              <Link to={`/policies/${row.policyId}`} style={{ color: 'var(--inx-color-accent)' }}>
                {row.policyId.slice(0, 8)}…
              </Link>
            ),
          },
          {
            key: 'basis',
            header: t('commission.basis.label'),
            render: (row) => t(`commission.basis.${row.basis}`) || row.basis,
          },
          {
            key: 'amount',
            header: t('commission.transactions.amount'),
            render: (row) => formatMoney(formatCurrencyValue, row.commissionAmount, row.currencyCode),
          },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'date',
            header: t('finance.date'),
            render: (row) => formatDate(row.createdAt),
          },
        ]}
      />
    </div>
  );
}

export function CommissionStatementsPage() {
  const { t, formatCurrencyValue } = useExperience();
  const [items, setItems] = useState<CommissionStatement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ items: CommissionStatement[] }>('/commission/statements');
        setItems(res.items);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      } finally {
        setLoading(false);
      }
    })();
  }, [t]);

  return (
    <div>
      <StudioPageHeader
        title={t('commission.statements.title')}
        description={t('commission.statements.description')}
        breadcrumbs={[{ label: t('nav.commission') }, { label: t('commission.statements.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState
            title={t('commission.statements.emptyTitle')}
            description={t('commission.statements.emptyDescription')}
          />
        }
        columns={[
          { key: 'period', header: t('commission.statements.period'), render: (row) => row.periodCode },
          {
            key: 'earned',
            header: t('commission.statements.earned'),
            render: (row) => formatMoney(formatCurrencyValue, row.totalEarned, row.currencyCode),
          },
          {
            key: 'net',
            header: t('commission.statements.net'),
            render: (row) => formatMoney(formatCurrencyValue, row.netAmount, row.currencyCode),
          },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'date',
            header: t('finance.date'),
            render: (row) => formatDate(row.createdAt),
          },
        ]}
      />
    </div>
  );
}

export function CommissionPayablesPage() {
  const { t, formatCurrencyValue } = useExperience();
  const [items, setItems] = useState<CommissionPayable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ items: CommissionPayable[] }>('/commission/payables');
        setItems(res.items);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      } finally {
        setLoading(false);
      }
    })();
  }, [t]);

  return (
    <div>
      <StudioPageHeader
        title={t('commission.payables.title')}
        description={t('commission.payables.description')}
        breadcrumbs={[{ label: t('nav.commission') }, { label: t('commission.payables.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState
            title={t('commission.payables.emptyTitle')}
            description={t('commission.payables.emptyDescription')}
          />
        }
        columns={[
          {
            key: 'amount',
            header: t('finance.amount'),
            render: (row) => formatMoney(formatCurrencyValue, row.amount, row.currencyCode),
          },
          {
            key: 'paid',
            header: t('finance.paid'),
            render: (row) => formatMoney(formatCurrencyValue, row.paidAmount, row.currencyCode),
          },
          {
            key: 'out',
            header: t('finance.outstanding'),
            render: (row) => formatMoney(formatCurrencyValue, row.outstandingAmount, row.currencyCode),
          },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'due',
            header: t('commission.payables.dueDate'),
            render: (row) => formatDate(row.dueDate),
          },
        ]}
      />
    </div>
  );
}
