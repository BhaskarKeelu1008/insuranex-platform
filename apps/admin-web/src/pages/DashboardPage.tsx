import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Boxes,
  ClipboardList,
  FormInput,
  LayoutDashboard,
  Palette,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Button, Card, MetricCard, Skeleton, StatusBadge } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StudioPageHeader } from '../components/StudioPageHeader';
import { useExperience } from '../experience/ExperienceContext';

export function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const { context, formatCurrencyValue, t } = useExperience();
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({
    users: 0,
    configs: 0,
    forms: 0,
    publishedForms: 0,
  });

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [users, configs, forms] = await Promise.all([
          hasPermission('USER:VIEW')
            ? apiFetch<{ items: unknown[] }>('/users').catch(() => ({ items: [] }))
            : Promise.resolve({ items: [] }),
          hasPermission('CONFIGURATION:VIEW')
            ? apiFetch<{ items: unknown[] }>('/configuration').catch(() => ({ items: [] }))
            : Promise.resolve({ items: [] }),
          hasPermission('FORM:VIEW')
            ? apiFetch<{ items: Array<{ publishedVersion?: unknown }> }>('/forms').catch(() => ({
                items: [],
              }))
            : Promise.resolve({ items: [] }),
        ]);
        setCounts({
          users: users.items.length,
          configs: configs.items.length,
          forms: forms.items.length,
          publishedForms: forms.items.filter((f) => f.publishedVersion).length,
        });
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [hasPermission]);

  const description = [user?.tenant?.name, context?.locale, context?.currency.currencyCode]
    .filter(Boolean)
    .join(' · ');

  return (
    <div>
      <StudioPageHeader
        icon={<LayoutDashboard />}
        title={t('dashboard.welcome', { name: user?.firstName ?? 'Admin' })}
        description={description || t('dashboard.description')}
        breadcrumbs={[
          { label: t('dashboard.breadcrumb.platform') },
          { label: t('dashboard.breadcrumb.dashboard') },
        ]}
      />

      <div className="inx-kpi-grid">
        {loading ? (
          <>
            <Skeleton height={96} />
            <Skeleton height={96} />
            <Skeleton height={96} />
            <Skeleton height={96} />
          </>
        ) : (
          <>
            <MetricCard
              label={t('dashboard.activeUsers')}
              value={counts.users}
              hint={t('dashboard.inThisTenant')}
              tone="info"
            />
            <MetricCard
              label={t('dashboard.configItems')}
              value={counts.configs}
              hint={t('dashboard.tenantScoped')}
              tone="accent"
            />
            <MetricCard
              label={t('dashboard.forms')}
              value={counts.forms}
              hint={`${counts.publishedForms} ${t('dashboard.publishedForms')}`}
              tone="success"
            />
            <MetricCard
              label={t('dashboard.currencySample')}
              value={formatCurrencyValue(1_000_000.5)}
              hint={t('dashboard.presentationOnly')}
              tone="purple"
            />
          </>
        )}
      </div>

      <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <Card variant="accent" header={<h2 className="inx-card-title">{t('dashboard.quickActions')}</h2>}>
          <div style={{ display: 'grid', gap: '0.55rem' }}>
            {hasPermission('CONFIGURATION:CREATE') ? (
              <Link to="/configuration/items">
                <Button variant="secondary" block leftIcon={<Boxes size={16} />}>
                  {t('dashboard.createConfig')}
                </Button>
              </Link>
            ) : null}
            {hasPermission('FIELD:CREATE') ? (
              <Link to="/configuration/fields">
                <Button variant="secondary" block leftIcon={<ClipboardList size={16} />}>
                  {t('dashboard.manageFields')}
                </Button>
              </Link>
            ) : null}
            {hasPermission('FORM:CREATE') ? (
              <Link to="/forms">
                <Button variant="secondary" block leftIcon={<FormInput size={16} />}>
                  {t('dashboard.createForm')}
                </Button>
              </Link>
            ) : null}
            {hasPermission('INSURANCE_PRODUCT:VIEW') ? (
              <Link to="/insurance/products">
                <Button variant="secondary" block leftIcon={<ShieldCheck size={16} />}>
                  {t('nav.products')}
                </Button>
              </Link>
            ) : null}
            {hasPermission('EXPERIENCE:VIEW') ? (
              <Link to="/experience">
                <Button variant="secondary" block leftIcon={<Palette size={16} />}>
                  {t('dashboard.manageExperience')}
                </Button>
              </Link>
            ) : null}
            {hasPermission('USER:VIEW') ? (
              <Link to="/security/users">
                <Button variant="secondary" block leftIcon={<Users size={16} />}>
                  {t('dashboard.manageUsers')}
                </Button>
              </Link>
            ) : null}
          </div>
        </Card>

        <Card header={<h2 className="inx-card-title">{t('dashboard.systemHealth')}</h2>}>
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <HealthRow label={t('dashboard.api')} status="ACTIVE" value={t('dashboard.operational')} />
            <HealthRow label={t('dashboard.authentication')} status="READY" value={t('dashboard.ready')} />
            <HealthRow
              label={t('dashboard.experienceContext')}
              status={context ? 'SUCCESS' : 'PENDING'}
              value={context ? t('dashboard.loaded') : t('dashboard.pending')}
            />
            <HealthRow label={t('dashboard.timezone')} value={context?.timezone ?? 'UTC'} />
          </div>
        </Card>

        <Card header={<h2 className="inx-card-title">{t('dashboard.recentActivity')}</h2>}>
          <p className="inx-secondary">{t('dashboard.recentActivityBody')}</p>
          <div style={{ marginTop: '0.85rem' }}>
            <Link to="/configuration/items">
              <Button size="sm">{t('dashboard.openConfiguration')}</Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

function HealthRow({
  label,
  value,
  status,
}: {
  label: string;
  value: string;
  status?: string;
}) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
      <span className="inx-secondary">{label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        {status ? <StatusBadge status={status} /> : null}
        <strong style={{ fontSize: '0.875rem' }}>{value}</strong>
      </div>
    </div>
  );
}
