import { type FormEvent, useEffect, useState } from 'react';

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';

type UserRow = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
};

export function UsersPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<UserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');

  async function load() {
    try {
      const result = await apiFetch<{ items: UserRow[] }>('/users');
      setItems(result.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    try {
      await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({ email, password, firstName, lastName }),
      });
      setEmail('');
      setPassword('');
      setFirstName('');
      setLastName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  async function suspend(id: string) {
    await apiFetch(`/users/${id}/suspend`, { method: 'POST' });
    await load();
  }

  async function activate(id: string) {
    await apiFetch(`/users/${id}/activate`, { method: 'POST' });
    await load();
  }

  return (
    <div>
      <h2 className="text-xl font-semibold">Users</h2>
      <p className="mt-1 text-sm text-slate-500">Tenant-scoped identity administration</p>
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

      {hasPermission('USER:CREATE') ? (
        <form onSubmit={(e) => void onCreate(e)} className="mt-6 grid gap-3 rounded border bg-white p-4 md:grid-cols-2">
          <input
            className="rounded border px-3 py-2 text-sm"
            placeholder="First name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
          />
          <input
            className="rounded border px-3 py-2 text-sm"
            placeholder="Last name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
          />
          <input
            className="rounded border px-3 py-2 text-sm"
            placeholder="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="rounded border px-3 py-2 text-sm"
            placeholder="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm text-white md:col-span-2">
            Create user
          </button>
        </form>
      ) : null}

      <div className="mt-6 overflow-x-auto rounded border bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-slate-500">
            <tr>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((user) => (
              <tr key={user.id} className="border-b last:border-0">
                <td className="px-3 py-2">
                  {user.firstName} {user.lastName}
                </td>
                <td className="px-3 py-2">{user.email}</td>
                <td className="px-3 py-2">{user.status}</td>
                <td className="px-3 py-2 space-x-2">
                  {hasPermission('USER:DELETE') && user.status === 'ACTIVE' ? (
                    <button type="button" className="text-red-700" onClick={() => void suspend(user.id)}>
                      Suspend
                    </button>
                  ) : null}
                  {hasPermission('USER:EDIT') && user.status === 'SUSPENDED' ? (
                    <button type="button" className="text-emerald-700" onClick={() => void activate(user.id)}>
                      Activate
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
