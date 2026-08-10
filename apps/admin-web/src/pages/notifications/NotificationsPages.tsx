import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  DataTable,
  EmptyState,
  StatusBadge,
  TextInput,
  TextSelect,
  useToast,
} from '@insuranex/ui';
import { Bell } from 'lucide-react';

import { apiFetch } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { StudioPageHeader } from '../../components/StudioPageHeader';
import { useExperience } from '../../experience/ExperienceContext';

type Definition = {
  id: string;
  code: string;
  name: string;
  eventCode: string;
  status: string;
  priority: string;
  isMandatory: boolean;
};

type Template = {
  id: string;
  code: string;
  name: string;
  channel: string;
  status: string;
  currentVersionNumber: number;
};

type Delivery = {
  id: string;
  channel: string;
  status: string;
  eventCode?: string;
  recipientAddress?: string | null;
  attemptCount: number;
  createdAt: string;
  sentAt?: string | null;
  lastError?: string | null;
};

type InAppNotification = {
  id: string;
  title: string;
  body: string;
  priority: string;
  eventCode: string;
  readAt?: string | null;
  createdAt: string;
  href?: string | null;
};

export function NotificationDashboardPage() {
  const { t } = useExperience();
  const [dash, setDash] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiFetch<Record<string, number>>('/notifications/dashboard')
      .then(setDash)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const cards = [
    { key: 'total', label: 'Total' },
    { key: 'pending', label: 'Pending' },
    { key: 'processing', label: 'Processing' },
    { key: 'sent', label: 'Sent' },
    { key: 'failed', label: 'Failed' },
    { key: 'retry', label: 'Retry' },
  ];

  return (
    <div>
      <StudioPageHeader title={t('notifications.dashboard.title') || 'Notifications'} />
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 12 }}>
        {cards.map((c) => (
          <Card key={c.key} style={{ padding: 16 }}>
            <div style={{ fontSize: 12, opacity: 0.7 }}>{c.label}</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{dash?.[c.key] ?? '—'}</div>
          </Card>
        ))}
      </div>
      <div style={{ marginTop: 24, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Link to="/notifications/definitions">
          <Button variant="secondary">Definitions</Button>
        </Link>
        <Link to="/notifications/templates">
          <Button variant="secondary">Templates</Button>
        </Link>
        <Link to="/notifications/deliveries">
          <Button variant="secondary">Deliveries</Button>
        </Link>
        <Link to="/notifications/center">
          <Button variant="secondary">Notification center</Button>
        </Link>
      </div>
    </div>
  );
}

export function NotificationDefinitionsPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<Definition[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    void apiFetch<{ items: Definition[] }>('/notifications/definitions')
      .then((r) => setItems(r.items))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <StudioPageHeader title={t('notifications.definitions.title') || 'Notification definitions'} />
      {error ? <Alert tone="error">{error}</Alert> : null}
      <DataTable
        rows={items}
        empty={<EmptyState title="No definitions" description="Seed or create notification definitions." />}
        columns={[
          { key: 'eventCode', header: 'Event', render: (row) => row.eventCode },
          { key: 'name', header: 'Name', render: (row) => row.name },
          { key: 'priority', header: 'Priority', render: (row) => row.priority },
          {
            key: 'status',
            header: 'Status',
            render: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'id',
            header: '',
            render: (row) => <Link to={`/notifications/definitions/${row.id}`}>Open</Link>,
          },
        ]}
      />
    </div>
  );
}

export function NotificationDefinitionDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState<
    | (Definition & {
        versions: Array<{ id: string; versionNumber: number; status: string; config: unknown }>;
      })
    | null
  >(null);

  useEffect(() => {
    if (!id) return;
    void apiFetch(`/notifications/definitions/${id}`).then((v) => setData(v as never));
  }, [id]);

  if (!data) return <div style={{ padding: 24 }}>Loading…</div>;

  return (
    <div>
      <StudioPageHeader title={data.name} description={data.eventCode} />
      <Card style={{ padding: 16, marginBottom: 16 }}>
        <div>Code: {data.code}</div>
        <div>Priority: {data.priority}</div>
        <div>Mandatory: {data.isMandatory ? 'Yes' : 'No'}</div>
        <StatusBadge status={data.status} />
      </Card>
      <h3>Versions</h3>
      <DataTable
        rows={data.versions}
        columns={[
          { key: 'versionNumber', header: 'Version', render: (r) => r.versionNumber },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'config',
            header: 'Config',
            render: (r) => <code style={{ fontSize: 11 }}>{JSON.stringify(r.config)}</code>,
          },
        ]}
      />
    </div>
  );
}

export function NotificationTemplatesPage() {
  const [items, setItems] = useState<Template[]>([]);
  useEffect(() => {
    void apiFetch<{ items: Template[] }>('/notification-templates').then((r) => setItems(r.items));
  }, []);
  return (
    <div>
      <StudioPageHeader title="Notification templates" />
      <DataTable
        rows={items}
        empty={<EmptyState title="No templates" />}
        columns={[
          { key: 'code', header: 'Code', render: (r) => r.code },
          { key: 'channel', header: 'Channel', render: (r) => r.channel },
          { key: 'name', header: 'Name', render: (r) => r.name },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'id',
            header: '',
            render: (r) => <Link to={`/notifications/templates/${r.id}`}>Open</Link>,
          },
        ]}
      />
    </div>
  );
}

export function NotificationTemplateDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [data, setData] = useState<
    | (Template & {
        versions: Array<{
          id: string;
          versionNumber: number;
          locale: string;
          status: string;
          subject?: string | null;
          title?: string | null;
          bodyText?: string | null;
          bodyHtml?: string | null;
        }>;
      })
    | null
  >(null);
  const [previewHtml, setPreviewHtml] = useState('');
  const [locale, setLocale] = useState('en-US');

  const load = useCallback(() => {
    if (!id) return;
    void apiFetch(`/notification-templates/${id}`).then((v) => setData(v as never));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function preview() {
    if (!id) return;
    const res = await apiFetch<{ html: string }>(`/notification-templates/${id}/preview`, {
      method: 'POST',
      body: JSON.stringify({ locale }),
    });
    setPreviewHtml(res.html);
    toast.push('Preview rendered (no delivery, "success")');
  }

  if (!data) return <div style={{ padding: 24 }}>Loading…</div>;

  return (
    <div>
      <StudioPageHeader title={data.name} description={`${data.code} · ${data.channel}`} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 16, alignItems: 'end' }}>
        <TextSelect label="Locale" value={locale} onChange={(e) => setLocale(e.target.value)}>
          <option value="en-US">en-US</option>
          <option value="vi-VN">vi-VN</option>
          <option value="zh-CN">zh-CN</option>
          <option value="hi-IN">hi-IN</option>
        </TextSelect>
        <Button onClick={() => void preview()}>Preview</Button>
      </div>
      {previewHtml ? (
        <Card style={{ padding: 0, marginBottom: 16, overflow: 'hidden' }}>
          <iframe title="preview" srcDoc={previewHtml} style={{ width: '100%', height: 420, border: 0 }} />
        </Card>
      ) : null}
      <DataTable
        rows={data.versions}
        columns={[
          { key: 'versionNumber', header: 'Ver', render: (r) => r.versionNumber },
          { key: 'locale', header: 'Locale', render: (r) => r.locale },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'subject', header: 'Subject', render: (r) => r.subject ?? '—' },
          { key: 'title', header: 'Title', render: (r) => r.title ?? '—' },
        ]}
      />
    </div>
  );
}

export function NotificationDeliveriesPage() {
  const [items, setItems] = useState<Delivery[]>([]);
  const [status, setStatus] = useState('');
  const toast = useToast();

  const load = useCallback(() => {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    void apiFetch<{ items: Delivery[] }>(`/notification-deliveries${q}`).then((r) => setItems(r.items));
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  async function retry(id: string) {
    await apiFetch(`/notification-deliveries/${id}/retry`, { method: 'POST' });
    toast.push('Queued for retry', "success");
    load();
  }

  return (
    <div>
      <StudioPageHeader title="Notification deliveries" />
      <div style={{ marginBottom: 12, maxWidth: 240 }}>
        <TextSelect label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          <option value="PENDING">PENDING</option>
          <option value="SENT">SENT</option>
          <option value="FAILED">FAILED</option>
          <option value="RETRY">RETRY</option>
        </TextSelect>
      </div>
      <DataTable
        rows={items}
        empty={<EmptyState title="No deliveries" />}
        columns={[
          { key: 'eventCode', header: 'Event', render: (r) => r.eventCode ?? '—' },
          { key: 'channel', header: 'Channel', render: (r) => r.channel },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'attemptCount', header: 'Attempts', render: (r) => r.attemptCount },
          { key: 'recipientAddress', header: 'Recipient', render: (r) => r.recipientAddress ?? '—' },
          {
            key: 'id',
            header: '',
            render: (r) =>
              r.status === 'FAILED' || r.status === 'RETRY' ? (
                <Button size="sm" variant="secondary" onClick={() => void retry(r.id)}>
                  Retry
                </Button>
              ) : (
                <Link to={`/notifications/deliveries/${r.id}`}>Detail</Link>
              ),
          },
        ]}
      />
    </div>
  );
}

export function NotificationDeliveryDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    if (!id) return;
    void apiFetch(`/notification-deliveries/${id}`).then((v) => setData(v as never));
  }, [id]);
  if (!data) return <div style={{ padding: 24 }}>Loading…</div>;
  return (
    <div>
      <StudioPageHeader title="Delivery detail" />
      <Card style={{ padding: 16 }}>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{JSON.stringify(data, null, 2)}</pre>
      </Card>
    </div>
  );
}

export function NotificationCenterPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState<'all' | 'unread' | 'read'>('all');
  const [items, setItems] = useState<InAppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(() => {
    const q = tab === 'unread' ? '?unread=true' : '';
    void apiFetch<{ items: InAppNotification[]; unreadCount: number }>(`/me/notifications${q}`).then((r) => {
      const filtered =
        tab === 'read'
          ? r.items.filter((i) => i.readAt)
          : tab === 'unread'
            ? r.items.filter((i) => !i.readAt)
            : r.items;
      setItems(filtered);
      setUnreadCount(r.unreadCount);
    });
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  async function markRead(n: InAppNotification) {
    if (!n.readAt) {
      await apiFetch(`/me/notifications/${n.id}/read`, { method: 'POST' });
    }
    if (n.href) navigate(n.href);
    load();
  }

  async function markAll() {
    await apiFetch('/me/notifications/read-all', { method: 'POST' });
    toast.push('Marked all as read', "success");
    load();
  }

  return (
    <div>
      <StudioPageHeader
        title="Notification center"
        actions={
          <Button variant="secondary" onClick={() => void markAll()}>
            Mark all read
          </Button>
        }
      />
      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {(['all', 'unread', 'read'] as const).map((k) => (
          <Button key={k} variant={tab === k ? 'primary' : 'secondary'} onClick={() => setTab(k)}>
            {k === 'unread' ? `Unread (${unreadCount})` : k[0]!.toUpperCase() + k.slice(1)}
          </Button>
        ))}
        <Link to="/notifications/preferences">
          <Button variant="secondary">Preferences</Button>
        </Link>
      </div>
      {items.length === 0 ? (
        <EmptyState title="No notifications" description="You're all caught up." icon={<Bell />} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {items.map((n) => (
            <Card
              key={n.id}
              style={{
                padding: 14,
                cursor: 'pointer',
                opacity: n.readAt ? 0.75 : 1,
                borderLeft: n.readAt ? undefined : '3px solid var(--inx-color-primary, #0f766e)',
              }}
              onClick={() => void markRead(n)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <strong>{n.title}</strong>
                <StatusBadge status={n.priority} />
              </div>
              <div style={{ marginTop: 6, fontSize: 14 }}>{n.body}</div>
              <div style={{ marginTop: 8, fontSize: 12, opacity: 0.65 }}>
                {n.eventCode} · {new Date(n.createdAt).toLocaleString()}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function NotificationPreferencesPage() {
  const toast = useToast();
  const [items, setItems] = useState<Array<{ id?: string; eventCode: string; channel: string; enabled: boolean }>>(
    [],
  );
  const [eventCode, setEventCode] = useState('QUOTE_APPROVAL_REQUIRED');
  const [channel, setChannel] = useState('EMAIL');
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    void apiFetch<{ items: typeof items }>('/me/notification-preferences').then((r) => setItems(r.items));
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    const res = await apiFetch<{ items: typeof items }>('/me/notification-preferences', {
      method: 'PATCH',
      body: JSON.stringify({ preferences: [{ eventCode, channel, enabled }] }),
    });
    setItems(res.items);
    toast.push('Preferences saved', "success");
  }

  return (
    <div>
      <StudioPageHeader title="Notification preferences" />
      <Card style={{ padding: 16, maxWidth: 520, marginBottom: 16 }}>
        <form onSubmit={(e) => void save(e)} style={{ display: 'grid', gap: 12 }}>
          <TextInput label="Event code" value={eventCode} onChange={(e) => setEventCode(e.target.value)} />
          <TextSelect label="Channel" value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="IN_APP">IN_APP</option>
            <option value="EMAIL">EMAIL</option>
          </TextSelect>
          <TextSelect
            label="Enabled"
            value={enabled ? 'true' : 'false'}
            onChange={(e) => setEnabled(e.target.value === 'true')}
          >
            <option value="true">On</option>
            <option value="false">Off</option>
          </TextSelect>
          <Button type="submit">Save</Button>
        </form>
        <p style={{ fontSize: 12, opacity: 0.7, marginTop: 12 }}>
          Mandatory operational notifications cannot be disabled by preference.
        </p>
      </Card>
      <DataTable
        rows={items}
        empty={<EmptyState title="No preferences saved" />}
        columns={[
          { key: 'eventCode', header: 'Event', render: (r) => r.eventCode },
          { key: 'channel', header: 'Channel', render: (r) => r.channel },
          { key: 'enabled', header: 'Enabled', render: (r) => (r.enabled ? 'ON' : 'OFF') },
        ]}
      />
    </div>
  );
}

export function NotificationBell() {
  const { user } = useAuth();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    const tick = () => {
      void apiFetch<{ unreadCount: number }>('/me/notifications?pageSize=1')
        .then((r) => setCount(r.unreadCount))
        .catch(() => undefined);
    };
    tick();
    const id = window.setInterval(tick, 15000);
    return () => window.clearInterval(id);
  }, [user]);

  return (
    <Link
      to="/notifications/center"
      title="Notifications"
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', color: 'inherit' }}
    >
      <Bell size={18} />
      {count > 0 ? (
        <span
          style={{
            position: 'absolute',
            top: -6,
            right: -8,
            background: '#b91c1c',
            color: '#fff',
            borderRadius: 999,
            fontSize: 10,
            minWidth: 16,
            height: 16,
            display: 'grid',
            placeItems: 'center',
            padding: '0 4px',
          }}
        >
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </Link>
  );
}
