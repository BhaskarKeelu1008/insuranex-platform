import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, DataTable, EmptyState, StatusBadge, TextInput, TextSelect } from '@insuranex/ui';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type Program = {
  id: string;
  code: string;
  nameKey: string;
  underwritingYear: number;
  currencyCode: string;
  status: string;
  priority: number;
};

export function ReinsuranceProgramsPage() {
  const { t } = useExperience();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [nameKey, setNameKey] = useState('');
  const [year, setYear] = useState('2026');
  const [currency, setCurrency] = useState('USD');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: Program[] }>('/reinsurance/programs');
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

  async function create() {
    setBusy(true);
    try {
      await apiFetch('/reinsurance/programs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          nameKey: nameKey || `ri.program.${code}`,
          underwritingYear: Number(year),
          currencyCode: currency,
          effectiveFrom: new Date(`${year}-01-01T00:00:00.000Z`).toISOString(),
          effectiveTo: new Date(`${year}-12-31T23:59:59.000Z`).toISOString(),
        }),
      });
      setCode('');
      setNameKey('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <StudioPageHeader
        title={t('ri.programs.title')}
        description={t('ri.programs.description')}
        breadcrumbs={[
          { label: t('nav.reinsurance') },
          { label: t('ri.programs.title') },
        ]}
        actions={
          <Button variant="secondary" onClick={() => navigate('/reinsurance/treaties')}>
            {t('ri.treaties.title')}
          </Button>
        }
      />
      {error ? (
        <div style={{ marginBottom: '1rem' }}>
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {hasPermission('REINSURANCE:CREATE') ? (
        <Card style={{ marginBottom: '1rem' }}>
          <h3 style={{ marginTop: 0 }}>{t('ri.programs.create')}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12 }}>
            <TextInput label={t('common.code')} value={code} onChange={(e) => setCode(e.target.value)} />
            <TextInput label={t('common.name')} value={nameKey} onChange={(e) => setNameKey(e.target.value)} />
            <TextInput label={t('ri.underwritingYear')} value={year} onChange={(e) => setYear(e.target.value)} />
            <TextSelect label={t('quotes.currency')} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              <option value="USD">USD</option>
              <option value="INR">INR</option>
              <option value="VND">VND</option>
            </TextSelect>
          </div>
          <div style={{ marginTop: 12 }}>
            <Button disabled={busy || !code} onClick={() => void create()}>
              {t('common.create')}
            </Button>
          </div>
        </Card>
      ) : null}

      <DataTable
        loading={loading}
        rows={items}
        empty={
          <EmptyState title={t('ri.programs.emptyTitle')} description={t('ri.programs.emptyDescription')} />
        }
        columns={[
          { key: 'code', header: t('common.code'), render: (row) => <code>{row.code}</code> },
          { key: 'name', header: t('common.name'), render: (row) => t(row.nameKey) },
          { key: 'year', header: t('ri.underwritingYear'), render: (row) => row.underwritingYear },
          { key: 'currency', header: t('quotes.currency'), render: (row) => row.currencyCode },
          {
            key: 'status',
            header: t('common.status'),
            render: (row) => <StatusBadge status={row.status} />,
          },
        ]}
      />
      <p style={{ marginTop: 16 }}>
        <Link to="/reinsurance/reinsurers">{t('ri.reinsurers.title')}</Link>
        {' · '}
        <Link to="/reinsurance/brokers">{t('ri.brokers.title')}</Link>
      </p>
    </div>
  );
}
