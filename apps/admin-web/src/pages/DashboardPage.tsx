import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Boxes, ClipboardList, FormInput, Palette, Users } from 'lucide-react';
import { Button, Card, MetricCard, Skeleton } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StudioPageHeader } from '../components/StudioPageHeader';
import { useExperience } from '../experience/ExperienceContext';

export function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const { context, formatCurrencyValue } = useExperience();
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

  return (
    <div>
      <StudioPageHeader
        title={`Welcome, ${user?.firstName ?? 'Admin'}`}
        description={`${user?.tenant?.name ?? 'Tenant'} · ${context?.locale ?? ''} · ${context?.currency.currencyCode ?? ''}`}
        breadcrumbs={[{ label: 'Platform' }, { label: 'Dashboard' }]}
      />

      <div
        style={{
          display: 'grid',
          gap: '1rem',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          marginBottom: '1.25rem',
        }}
      >
        {loading ? (
          <>
            <Skeleton height={96} />
            <Skeleton height={96} />
            <Skeleton height={96} />
            <Skeleton height={96} />
          </>
        ) : (
          <>
            <MetricCard label="Active users" value={counts.users} hint="In this tenant" />
            <MetricCard label="Configuration items" value={counts.configs} hint="Tenant-scoped" />
            <MetricCard label="Forms" value={counts.forms} hint={`${counts.publishedForms} published`} />
            <MetricCard
              label="Currency sample"
              value={formatCurrencyValue(1_000_000.5)}
              hint="Presentation only"
            />
          </>
        )}
      </div>

      <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <Card header={<h2 className="inx-card-title">Quick actions</h2>}>
          <div style={{ display: 'grid', gap: '0.55rem' }}>
            {hasPermission('CONFIGURATION:CREATE') ? (
              <Link to="/configuration/items">
                <Button variant="secondary" block leftIcon={<Boxes size={16} />}>
                  Create configuration
                </Button>
              </Link>
            ) : null}
            {hasPermission('FIELD:CREATE') ? (
              <Link to="/configuration/fields">
                <Button variant="secondary" block leftIcon={<ClipboardList size={16} />}>
                  Manage fields
                </Button>
              </Link>
            ) : null}
            {hasPermission('FORM:CREATE') ? (
              <Link to="/forms">
                <Button variant="secondary" block leftIcon={<FormInput size={16} />}>
                  Create form
                </Button>
              </Link>
            ) : null}
            {hasPermission('EXPERIENCE:VIEW') ? (
              <Link to="/experience">
                <Button variant="secondary" block leftIcon={<Palette size={16} />}>
                  Manage experience
                </Button>
              </Link>
            ) : null}
            {hasPermission('USER:VIEW') ? (
              <Link to="/security/users">
                <Button variant="secondary" block leftIcon={<Users size={16} />}>
                  Manage users
                </Button>
              </Link>
            ) : null}
          </div>
        </Card>

        <Card header={<h2 className="inx-card-title">System health</h2>}>
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <HealthRow label="API" value="Operational" />
            <HealthRow label="Authentication" value="Ready" />
            <HealthRow label="Experience context" value={context ? 'Loaded' : 'Pending'} />
            <HealthRow label="Timezone" value={context?.timezone ?? 'UTC'} />
          </div>
        </Card>

        <Card header={<h2 className="inx-card-title">Recent activity</h2>}>
          <p className="inx-secondary">
            Audit events are recorded for identity, configuration, experience, and form mutations.
            Continue in Configuration or Security modules.
          </p>
          <div style={{ marginTop: '0.85rem' }}>
            <Link to="/configuration/items">
              <Button size="sm">Open configuration</Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

function HealthRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
      <span className="inx-secondary">{label}</span>
      <strong style={{ fontSize: '0.875rem' }}>{value}</strong>
    </div>
  );
}
