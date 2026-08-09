import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Button, DataTable, EmptyState, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type Account = {
  id: string;
  accountCode: string;
  name: string;
  accountType: string;
  parentAccountId: string | null;
  currencyCode: string | null;
  status: string;
};

type Period = {
  id: string;
  periodCode: string;
  name: string;
  status: string;
  startsOn: string;
  endsOn: string;
};

type Rule = {
  id: string;
  code: string;
  name: string;
  eventType: string;
  status: string;
};

type EventRow = {
  id: string;
  eventType: string;
  sourceModule: string;
  sourceId: string;
  currencyCode: string;
  amount: string;
  processingStatus: string;
  journalId: string | null;
  createdAt: string;
  attemptCount?: number;
  lastError?: string | null;
  errorMessage?: string | null;
  processedAt?: string | null;
  aggregateType?: string | null;
  aggregateId?: string | null;
  correlationId?: string | null;
};

type Journal = {
  id: string;
  journalNumber: string;
  journalDate: string;
  sourceType: string;
  sourceId: string;
  currencyCode: string;
  status: string;
  totalDebit: string;
  totalCredit: string;
  description: string | null;
  accountingTrace?: Record<string, unknown>;
};

type JournalLine = {
  id: string;
  lineNumber: number;
  accountCode: string;
  description: string | null;
  debitAmount: string;
  creditAmount: string;
  dimensions: Record<string, unknown>;
};

type ArAp = {
  id: string;
  reference: string;
  sourceType: string;
  sourceId: string;
  currencyCode: string;
  amount: string;
  paidAmount: string;
  outstandingAmount: string;
  status: string;
};

type Dashboard = {
  currencyCode: string;
  grossWrittenPremium: string;
  premiumReceivable: string;
  claimsExpense: string;
  claimsPayable: string;
  reinsuranceCeded: string;
  outstandingReceivables: string;
  outstandingPayables: string;
};

type GlRow = {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  openingBalance: string;
  debit: string;
  credit: string;
  closingBalance: string;
  currencyCode: string;
};

type TrialBalanceRow = {
  id: string;
  accountCode: string;
  accountName: string;
  debit: string;
  credit: string;
  balance: string;
  currencyCode: string;
};

type StatementLine = {
  id: string;
  date: string;
  journalNumber: string;
  description: string | null;
  debit: string;
  credit: string;
  runningBalance: string;
  currencyCode: string;
};

function formatMoney(formatCurrencyValue: (value: number) => string, amount: string, currency: string) {
  const n = Number(amount);
  if (Number.isNaN(n)) return `${amount} ${currency}`;
  return `${formatCurrencyValue(n)} ${currency}`;
}

function formatDate(value: string) {
  return new Date(value).toISOString().slice(0, 10);
}

export function FinanceDashboardPage() {
  const { t, formatCurrencyValue } = useExperience();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<Dashboard>('/finance/dashboard');
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      }
    })();
  }, [t]);

  const cards = data
    ? [
        { key: 'gwp', label: t('finance.metric.gwp'), value: data.grossWrittenPremium },
        { key: 'ar', label: t('finance.metric.premiumReceivable'), value: data.premiumReceivable },
        { key: 'ce', label: t('finance.metric.claimsExpense'), value: data.claimsExpense },
        { key: 'cp', label: t('finance.metric.claimsPayable'), value: data.claimsPayable },
        { key: 'ri', label: t('finance.metric.reinsuranceCeded'), value: data.reinsuranceCeded },
        { key: 'oar', label: t('finance.metric.outstandingAr'), value: data.outstandingReceivables },
        { key: 'oap', label: t('finance.metric.outstandingAp'), value: data.outstandingPayables },
      ]
    : [];

  return (
    <div>
      <StudioPageHeader
        title={t('finance.dashboard.title')}
        description={t('finance.dashboard.description')}
        breadcrumbs={[{ label: t('nav.finance') }, { label: t('finance.dashboard.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
          gap: '1rem',
        }}
      >
        {cards.map((c) => (
          <div
            key={c.key}
            style={{
              padding: '1.25rem',
              border: '1px solid var(--inx-border, #e5e7eb)',
              borderRadius: 8,
              background: 'var(--inx-surface, #fff)',
            }}
          >
            <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 8 }}>{c.label}</div>
            <div style={{ fontSize: 20, fontWeight: 600 }}>
              {data ? formatMoney(formatCurrencyValue, c.value, data.currencyCode) : '—'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartOfAccountsPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: Account[] }>('/finance/accounts');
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

  const byId = new Map(items.map((a) => [a.id, a]));

  return (
    <div>
      <StudioPageHeader
        title={t('finance.accounts.title')}
        description={t('finance.accounts.description')}
        breadcrumbs={[{ label: t('nav.finance') }, { label: t('finance.accounts.title') }]}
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
            title={t('finance.accounts.emptyTitle')}
            description={t('finance.accounts.emptyDescription')}
          />
        }
        columns={[
          { key: 'code', header: t('common.code'), render: (row) => row.accountCode },
          { key: 'name', header: t('common.name'), render: (row) => row.name },
          {
            key: 'type',
            header: t('common.type'),
            render: (row) => t(`finance.accountType.${row.accountType}`),
          },
          {
            key: 'parent',
            header: t('finance.parentAccount'),
            render: (row) =>
              row.parentAccountId ? (byId.get(row.parentAccountId)?.accountCode ?? '—') : '—',
          },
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

export function AccountingPeriodsPage() {
  const { t } = useExperience();
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<Period[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: Period[] }>('/finance/periods');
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

  async function toggle(period: Period) {
    if (!hasPermission('FINANCE:PERIOD_MANAGE')) return;
    setBusy(period.id);
    try {
      const path =
        period.status === 'OPEN'
          ? `/finance/periods/${period.id}/close`
          : `/finance/periods/${period.id}/reopen`;
      await apiFetch(path, { method: 'POST' });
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
        title={t('finance.periods.title')}
        description={t('finance.periods.description')}
        breadcrumbs={[{ label: t('nav.finance') }, { label: t('finance.periods.title') }]}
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
            title={t('finance.periods.emptyTitle')}
            description={t('finance.periods.emptyDescription')}
          />
        }
        columns={[
          { key: 'code', header: t('common.code'), render: (row) => row.periodCode },
          { key: 'name', header: t('common.name'), render: (row) => row.name },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'actions',
            header: t('common.actions'),
            render: (row) =>
              hasPermission('FINANCE:PERIOD_MANAGE') ? (
                <Button size="sm" variant="secondary" disabled={busy === row.id} onClick={() => void toggle(row)}>
                  {row.status === 'OPEN' ? t('finance.periods.close') : t('finance.periods.reopen')}
                </Button>
              ) : null,
          },
        ]}
      />
    </div>
  );
}

export function AccountingRulesPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ items: Rule[] }>('/finance/accounting-rules');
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
        title={t('finance.rules.title')}
        description={t('finance.rules.description')}
        breadcrumbs={[{ label: t('nav.finance') }, { label: t('finance.rules.title') }]}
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
          <EmptyState title={t('finance.rules.emptyTitle')} description={t('finance.rules.emptyDescription')} />
        }
        columns={[
          { key: 'code', header: t('common.code'), render: (row) => row.code },
          { key: 'name', header: t('common.name'), render: (row) => row.name },
          {
            key: 'event',
            header: t('finance.eventType'),
            render: (row) => t(`finance.event.${row.eventType}`) || row.eventType,
          },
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

export function FinancialEventsPage() {
  const { t, formatCurrencyValue } = useExperience();
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replaying, setReplaying] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const path = hasPermission('OUTBOX:VIEW') ? '/finance/outbox' : '/finance/events';
      const res = await apiFetch<{ items: EventRow[] }>(path);
      setItems(res.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t, hasPermission]);

  useEffect(() => {
    void load();
  }, [load]);

  const replay = async (id: string) => {
    if (!hasPermission('OUTBOX:REPLAY')) return;
    setReplaying(id);
    try {
      await apiFetch(`/finance/outbox/${id}/replay`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setReplaying(null);
    }
  };

  return (
    <div>
      <StudioPageHeader
        title={t('finance.events.title')}
        description={t('finance.events.description')}
        breadcrumbs={[{ label: t('nav.finance') }, { label: t('finance.events.title') }]}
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
          <EmptyState title={t('finance.events.emptyTitle')} description={t('finance.events.emptyDescription')} />
        }
        columns={[
          {
            key: 'type',
            header: t('finance.eventType'),
            render: (row) => t(`finance.event.${row.eventType}`) || row.eventType,
          },
          {
            key: 'aggregate',
            header: t('finance.outbox.aggregate'),
            render: (row) =>
              row.aggregateType
                ? `${row.aggregateType} / ${(row.aggregateId ?? row.sourceId).slice(0, 8)}…`
                : `${row.sourceModule} / ${row.sourceId.slice(0, 8)}…`,
          },
          {
            key: 'amount',
            header: t('finance.amount'),
            render: (row) => formatMoney(formatCurrencyValue, row.amount, row.currencyCode),
          },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.processingStatus} />,
          },
          {
            key: 'attempts',
            header: t('finance.outbox.attempts'),
            render: (row) => String(row.attemptCount ?? 0),
          },
          {
            key: 'created',
            header: t('finance.outbox.createdAt'),
            render: (row) => new Date(row.createdAt).toLocaleString(),
          },
          {
            key: 'error',
            header: t('finance.outbox.lastError'),
            render: (row) => row.errorMessage ?? row.lastError ?? '—',
          },
          {
            key: 'processed',
            header: t('finance.outbox.processedAt'),
            render: (row) => (row.processedAt ? new Date(row.processedAt).toLocaleString() : '—'),
          },
          {
            key: 'journal',
            header: t('finance.journal'),
            render: (row) =>
              row.journalId ? (
                <Link to={`/finance/journals/${row.journalId}`} style={{ color: 'var(--inx-color-accent)' }}>
                  {t('common.view')}
                </Link>
              ) : (
                '—'
              ),
          },
          {
            key: 'actions',
            header: t('common.actions'),
            render: (row) =>
              hasPermission('OUTBOX:REPLAY') && (row.processingStatus === 'DEAD' || row.processingStatus === 'RETRY') ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={replaying === row.id}
                  onClick={() => void replay(row.id)}
                >
                  {t('finance.outbox.replay')}
                </Button>
              ) : (
                '—'
              ),
          },
        ]}
      />
    </div>
  );
}

export function JournalsListPage() {
  const { t, formatCurrencyValue } = useExperience();
  const [items, setItems] = useState<Journal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ items: Journal[] }>('/finance/journals');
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
        title={t('finance.journals.title')}
        description={t('finance.journals.description')}
        breadcrumbs={[{ label: t('nav.finance') }, { label: t('finance.journals.title') }]}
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
            title={t('finance.journals.emptyTitle')}
            description={t('finance.journals.emptyDescription')}
          />
        }
        columns={[
          {
            key: 'number',
            header: t('finance.journalNumber'),
            render: (row) => (
              <Link to={`/finance/journals/${row.id}`} style={{ color: 'var(--inx-color-accent)' }}>
                <code>{row.journalNumber}</code>
              </Link>
            ),
          },
          {
            key: 'date',
            header: t('finance.date'),
            render: (row) => formatDate(row.journalDate),
          },
          { key: 'source', header: t('finance.source'), render: (row) => row.sourceType },
          {
            key: 'debit',
            header: t('finance.debit'),
            render: (row) => formatMoney(formatCurrencyValue, row.totalDebit, row.currencyCode),
          },
          {
            key: 'credit',
            header: t('finance.credit'),
            render: (row) => formatMoney(formatCurrencyValue, row.totalCredit, row.currencyCode),
          },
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

export function JournalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, formatCurrencyValue } = useExperience();
  const { hasPermission } = useAuth();
  const [journal, setJournal] = useState<Journal | null>(null);
  const [lines, setLines] = useState<JournalLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiFetch<{ journal: Journal; lines: JournalLine[] }>(`/finance/journals/${id}`);
      setJournal(res.journal);
      setLines(res.lines);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function reverse() {
    if (!id || !hasPermission('FINANCE:REVERSE')) return;
    setBusy(true);
    try {
      await apiFetch(`/finance/journals/${id}/reverse`, { method: 'POST', body: JSON.stringify({}) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  const balanced = journal && Number(journal.totalDebit) === Number(journal.totalCredit);
  const trace = journal?.accountingTrace ?? null;

  return (
    <div>
      <StudioPageHeader
        title={journal?.journalNumber ?? t('finance.journals.title')}
        description={journal?.description ?? t('finance.journals.description')}
        breadcrumbs={[
          { label: t('nav.finance') },
          { label: t('finance.journals.title'), to: '/finance/journals' },
          { label: journal?.journalNumber ?? '…' },
        ]}
        actions={
          journal?.status === 'POSTED' && hasPermission('FINANCE:REVERSE') ? (
            <Button variant="secondary" disabled={busy} onClick={() => void reverse()}>
              {t('finance.journals.reverse')}
            </Button>
          ) : null
        }
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      {journal ? (
        <div style={{ display: 'grid', gap: '1.5rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem', fontSize: 14 }}>
            <div>
              <div style={{ opacity: 0.65 }}>{t('finance.date')}</div>
              <div>{formatDate(journal.journalDate)}</div>
            </div>
            <div>
              <div style={{ opacity: 0.65 }}>{t('finance.source')}</div>
              <div>
                {journal.sourceType} / {journal.sourceId}
              </div>
            </div>
            <div>
              <div style={{ opacity: 0.65 }}>{t('common.status')}</div>
              <StatusBadge status={journal.status} />
            </div>
            <div>
              <div style={{ opacity: 0.65 }}>{t('finance.balanceCheck')}</div>
              <div style={{ color: balanced ? 'var(--inx-success, #15803d)' : 'var(--inx-danger, #b91c1c)' }}>
                {balanced ? t('finance.balanced') : t('finance.unbalanced')}
              </div>
            </div>
          </div>

          <DataTable
            rows={lines}
            columns={[
              { key: 'n', header: '#', render: (row) => row.lineNumber },
              { key: 'acct', header: t('finance.account'), render: (row) => row.accountCode },
              { key: 'desc', header: t('common.description'), render: (row) => row.description ?? '—' },
              {
                key: 'dr',
                header: t('finance.debit'),
                render: (row) => formatMoney(formatCurrencyValue, row.debitAmount, journal.currencyCode),
              },
              {
                key: 'cr',
                header: t('finance.credit'),
                render: (row) => formatMoney(formatCurrencyValue, row.creditAmount, journal.currencyCode),
              },
              {
                key: 'dim',
                header: t('finance.dimensions'),
                render: (row) =>
                  Object.keys(row.dimensions || {}).length ? JSON.stringify(row.dimensions) : '—',
              },
            ]}
          />

          <div style={{ display: 'flex', gap: '2rem', fontWeight: 600 }}>
            <span>
              {t('finance.totalDebit')}: {formatMoney(formatCurrencyValue, journal.totalDebit, journal.currencyCode)}
            </span>
            <span>
              {t('finance.totalCredit')}:{' '}
              {formatMoney(formatCurrencyValue, journal.totalCredit, journal.currencyCode)}
            </span>
          </div>

          {trace ? (
            <div>
              <h3 style={{ marginBottom: '0.5rem' }}>{t('finance.accountingTrace')}</h3>
              <pre
                style={{
                  padding: '1rem',
                  background: 'var(--inx-muted, #f8fafc)',
                  borderRadius: 8,
                  overflow: 'auto',
                  fontSize: 12,
                }}
              >
                {JSON.stringify(trace, null, 2)}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function GeneralLedgerPage() {
  const { t, formatCurrencyValue } = useExperience();
  const [rows, setRows] = useState<GlRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ items: Omit<GlRow, 'id'>[] }>('/finance/general-ledger');
        setRows(res.items.map((item) => ({ ...item, id: item.accountId })));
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
        title={t('finance.gl.title')}
        description={t('finance.gl.description')}
        breadcrumbs={[{ label: t('nav.finance') }, { label: t('finance.gl.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      <DataTable
        loading={loading}
        rows={rows}
        empty={<EmptyState title={t('finance.gl.emptyTitle')} description={t('finance.gl.emptyDescription')} />}
        columns={[
          {
            key: 'acct',
            header: t('finance.account'),
            render: (row) => (
              <Link
                to={`/finance/accounts/${row.accountId}/statement`}
                style={{ color: 'var(--inx-color-accent)' }}
              >
                {row.accountCode} — {row.accountName}
              </Link>
            ),
          },
          {
            key: 'open',
            header: t('finance.openingBalance'),
            render: (row) => formatMoney(formatCurrencyValue, row.openingBalance, row.currencyCode),
          },
          {
            key: 'dr',
            header: t('finance.debit'),
            render: (row) => formatMoney(formatCurrencyValue, row.debit, row.currencyCode),
          },
          {
            key: 'cr',
            header: t('finance.credit'),
            render: (row) => formatMoney(formatCurrencyValue, row.credit, row.currencyCode),
          },
          {
            key: 'close',
            header: t('finance.closingBalance'),
            render: (row) => formatMoney(formatCurrencyValue, row.closingBalance, row.currencyCode),
          },
        ]}
      />
    </div>
  );
}

export function TrialBalancePage() {
  const { t, formatCurrencyValue } = useExperience();
  const [data, setData] = useState<{
    items: TrialBalanceRow[];
    totalDebit: string;
    totalCredit: string;
    balanced: boolean;
    currencyCode: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{
          items: Omit<TrialBalanceRow, 'id'>[];
          totalDebit: string;
          totalCredit: string;
          balanced: boolean;
          currencyCode: string;
        }>('/finance/trial-balance');
        setData({
          ...res,
          items: res.items.map((item) => ({ ...item, id: item.accountCode })),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      }
    })();
  }, [t]);

  return (
    <div>
      <StudioPageHeader
        title={t('finance.trialBalance.title')}
        description={t('finance.trialBalance.description')}
        breadcrumbs={[{ label: t('nav.finance') }, { label: t('finance.trialBalance.title') }]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      {data ? (
        <>
          <div style={{ marginBottom: '1rem' }}>
            <Alert tone={data.balanced ? 'success' : 'error'}>
              {data.balanced ? t('finance.balanced') : t('finance.unbalanced')} — {t('finance.totalDebit')}{' '}
              {formatMoney(formatCurrencyValue, data.totalDebit, data.currencyCode)} / {t('finance.totalCredit')}{' '}
              {formatMoney(formatCurrencyValue, data.totalCredit, data.currencyCode)}
            </Alert>
          </div>
          <DataTable
            rows={data.items}
            columns={[
              {
                key: 'code',
                header: t('finance.account'),
                render: (row) => `${row.accountCode} — ${row.accountName}`,
              },
              {
                key: 'dr',
                header: t('finance.debit'),
                render: (row) =>
                  formatMoney(formatCurrencyValue, row.debit, row.currencyCode || data.currencyCode),
              },
              {
                key: 'cr',
                header: t('finance.credit'),
                render: (row) =>
                  formatMoney(formatCurrencyValue, row.credit, row.currencyCode || data.currencyCode),
              },
              {
                key: 'bal',
                header: t('finance.balance'),
                render: (row) =>
                  formatMoney(formatCurrencyValue, row.balance, row.currencyCode || data.currencyCode),
              },
            ]}
          />
        </>
      ) : null}
    </div>
  );
}

export function AccountStatementPage() {
  const { id } = useParams<{ id: string }>();
  const { t, formatCurrencyValue } = useExperience();
  const [data, setData] = useState<{ account: Account; lines: StatementLine[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    void (async () => {
      try {
        const res = await apiFetch<{ account: Account; lines: Omit<StatementLine, 'id'>[] }>(
          `/finance/accounts/${id}/statement`,
        );
        setData({
          account: res.account,
          lines: res.lines.map((line, index) => ({ ...line, id: String(index) })),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      }
    })();
  }, [id, t]);

  return (
    <div>
      <StudioPageHeader
        title={data ? `${data.account.accountCode} — ${data.account.name}` : t('finance.statement.title')}
        description={t('finance.statement.description')}
        breadcrumbs={[
          { label: t('nav.finance') },
          { label: t('finance.gl.title'), to: '/finance/general-ledger' },
          { label: t('finance.statement.title') },
        ]}
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      {data ? (
        <DataTable
          rows={data.lines}
          empty={
            <EmptyState
              title={t('finance.statement.emptyTitle')}
              description={t('finance.statement.emptyDescription')}
            />
          }
          columns={[
            { key: 'date', header: t('finance.date'), render: (row) => formatDate(row.date) },
            { key: 'jrn', header: t('finance.journalNumber'), render: (row) => row.journalNumber },
            { key: 'desc', header: t('common.description'), render: (row) => row.description ?? '—' },
            {
              key: 'dr',
              header: t('finance.debit'),
              render: (row) => formatMoney(formatCurrencyValue, row.debit, row.currencyCode),
            },
            {
              key: 'cr',
              header: t('finance.credit'),
              render: (row) => formatMoney(formatCurrencyValue, row.credit, row.currencyCode),
            },
            {
              key: 'run',
              header: t('finance.runningBalance'),
              render: (row) => formatMoney(formatCurrencyValue, row.runningBalance, row.currencyCode),
            },
          ]}
        />
      ) : null}
    </div>
  );
}

function ArApTablePage({ kind }: { kind: 'receivables' | 'payables' }) {
  const { t, formatCurrencyValue } = useExperience();
  const [items, setItems] = useState<ArAp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const title = kind === 'receivables' ? t('finance.receivables.title') : t('finance.payables.title');
  const description =
    kind === 'receivables' ? t('finance.receivables.description') : t('finance.payables.description');

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ items: ArAp[] }>(`/finance/${kind}`);
        setItems(res.items);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('error.loadFailed'));
      } finally {
        setLoading(false);
      }
    })();
  }, [kind, t]);

  return (
    <div>
      <StudioPageHeader
        title={title}
        description={description}
        breadcrumbs={[{ label: t('nav.finance') }, { label: title }]}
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
            title={
              kind === 'receivables' ? t('finance.receivables.emptyTitle') : t('finance.payables.emptyTitle')
            }
            description={
              kind === 'receivables'
                ? t('finance.receivables.emptyDescription')
                : t('finance.payables.emptyDescription')
            }
          />
        }
        columns={[
          { key: 'ref', header: t('finance.reference'), render: (row) => row.reference },
          { key: 'source', header: t('finance.source'), render: (row) => row.sourceType },
          {
            key: 'amt',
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
        ]}
      />
    </div>
  );
}

export function ReceivablesPage() {
  return <ArApTablePage kind="receivables" />;
}

export function PayablesPage() {
  return <ArApTablePage kind="payables" />;
}
