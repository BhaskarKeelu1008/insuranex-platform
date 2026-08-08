import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { apiFetch } from '../api/client';
import { useExperience } from '../experience/ExperienceContext';

type FormItem = {
  id: string;
  code: string;
  name: string;
  latestVersion?: { versionNumber: number; status: string };
  publishedVersion?: { versionNumber: number; status: string };
};

export function FormsListPage() {
  const { t } = useExperience();
  const [items, setItems] = useState<FormItem[]>([]);
  const [code, setCode] = useState('example.custom.form');
  const [name, setName] = useState('Custom Example Form');
  const [message, setMessage] = useState('');

  async function load() {
    const res = await apiFetch<{ items: FormItem[] }>('/forms');
    setItems(res.items);
  }

  useEffect(() => {
    void load();
  }, []);

  async function createForm() {
    setMessage('');
    const res = await apiFetch<{ success: boolean; message: string }>('/forms', {
      method: 'POST',
      body: JSON.stringify({
        code,
        name,
        schema: {
          schemaVersion: 1,
          sections: [
            {
              code: 'main',
              labelKey: 'form.example.customer.section.main',
              order: 1,
              fields: [],
            },
          ],
        },
      }),
    });
    setMessage(res.message);
    await load();
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{t('nav.forms')}</h1>
        <p className="text-sm opacity-70">Form builder — sections, fields, versions, preview</p>
      </div>

      <div className="rounded border border-slate-200 bg-white p-4">
        <h2 className="mb-2 font-medium">Create Form</h2>
        <div className="flex flex-wrap gap-2">
          <input
            className="rounded border border-slate-300 px-3 py-2 text-sm"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="code"
          />
          <input
            className="rounded border border-slate-300 px-3 py-2 text-sm"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="name"
          />
          <button
            type="button"
            onClick={() => void createForm()}
            className="rounded px-4 py-2 text-sm text-white"
            style={{ backgroundColor: 'var(--inx-color-primary, #0f172a)' }}
          >
            {t('common.save')}
          </button>
        </div>
        {message ? <p className="mt-2 text-sm text-green-700">{message}</p> : null}
      </div>

      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="py-2">Code</th>
            <th>Name</th>
            <th>Draft</th>
            <th>Published</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className="border-b border-slate-100">
              <td className="py-2">
                <Link className="text-sky-700 underline" to={`/forms/${item.id}`}>
                  {item.code}
                </Link>
              </td>
              <td>{item.name}</td>
              <td>
                {item.latestVersion
                  ? `v${item.latestVersion.versionNumber} (${item.latestVersion.status})`
                  : '—'}
              </td>
              <td>
                {item.publishedVersion
                  ? `v${item.publishedVersion.versionNumber}`
                  : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
