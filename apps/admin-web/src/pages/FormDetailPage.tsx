import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { DynamicForm } from '@insuranex/form-engine/react';
import type { FormSchema } from '@insuranex/form-engine';

import { apiFetch } from '../api/client';
import { useExperience } from '../experience/ExperienceContext';

type FormDetail = {
  id: string;
  code: string;
  name: string;
  versions: Array<{
    id: string;
    versionNumber: number;
    status: string;
    payload: FormSchema;
  }>;
};

type RuntimePayload = {
  schema: FormSchema;
  definitions: Record<string, never>;
  version: { id: string; versionNumber: number; status: string };
};

type FieldItem = {
  id: string;
  code: string;
  label: string;
};

export function FormDetailPage() {
  const { id = '' } = useParams();
  const { t, formatCurrencyValue, context } = useExperience();
  const [detail, setDetail] = useState<FormDetail | null>(null);
  const [runtime, setRuntime] = useState<RuntimePayload | null>(null);
  const [fields, setFields] = useState<FieldItem[]>([]);
  const [mode, setMode] = useState<'draft' | 'published'>('published');
  const [selectedField, setSelectedField] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const [form, fieldList] = await Promise.all([
      apiFetch<FormDetail>(`/forms/${id}`),
      apiFetch<{ items: FieldItem[] }>('/fields'),
    ]);
    setDetail(form);
    setFields(fieldList.items);
    const rt = await apiFetch<RuntimePayload>(`/forms/${id}/runtime?mode=${mode}`);
    setRuntime(rt);
  }, [id, mode]);

  useEffect(() => {
    void load();
  }, [load]);

  const draft = useMemo(
    () => detail?.versions.find((v) => v.status === 'DRAFT') ?? detail?.versions[0],
    [detail],
  );

  async function addField() {
    if (!draft || !selectedField) return;
    const schema = structuredClone(draft.payload) as FormSchema;
    const section = schema.sections[0] ?? {
      code: 'main',
      labelKey: 'form.example.customer.section.main',
      order: 1,
      fields: [],
    };
    if (!schema.sections[0]) schema.sections = [section];
    const nextOrder = (section.fields.at(-1)?.order ?? 0) + 1;
    section.fields.push({
      fieldCode: selectedField,
      order: nextOrder,
      required: false,
    });
    schema.sections[0] = section;
    const res = await apiFetch<{ message: string }>(`/forms/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ schema }),
    });
    setMessage(res.message);
    await load();
  }

  async function transition(toStatus: string) {
    if (!draft) return;
    await apiFetch(`/forms/${id}/versions/${draft.id}/transition`, {
      method: 'POST',
      body: JSON.stringify({ toStatus }),
    });
    setMessage(`Transitioned to ${toStatus}`);
    await load();
  }

  async function createVersion() {
    await apiFetch(`/forms/${id}/versions`, { method: 'POST' });
    setMessage('Draft version created');
    await load();
  }

  if (!detail || !runtime) {
    return <div className="text-sm opacity-70">Loading form…</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">{detail.name}</h1>
        <p className="text-sm opacity-70">
          <code>{detail.code}</code> · preview uses runtime renderer
        </p>
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        <button
          type="button"
          className={`rounded border px-3 py-1.5 ${mode === 'published' ? 'bg-slate-900 text-white' : ''}`}
          onClick={() => setMode('published')}
        >
          Published preview
        </button>
        <button
          type="button"
          className={`rounded border px-3 py-1.5 ${mode === 'draft' ? 'bg-slate-900 text-white' : ''}`}
          onClick={() => setMode('draft')}
        >
          Draft preview
        </button>
        <button type="button" className="rounded border px-3 py-1.5" onClick={() => void createVersion()}>
          Create version
        </button>
        <button type="button" className="rounded border px-3 py-1.5" onClick={() => void transition('VALIDATED')}>
          Validate draft
        </button>
        <button type="button" className="rounded border px-3 py-1.5" onClick={() => void transition('UAT')}>
          UAT
        </button>
        <button type="button" className="rounded border px-3 py-1.5" onClick={() => void transition('APPROVED')}>
          Approve
        </button>
        <button type="button" className="rounded border px-3 py-1.5" onClick={() => void transition('PUBLISHED')}>
          Publish
        </button>
      </div>
      {message ? <p className="text-sm text-green-700">{message}</p> : null}

      <section className="rounded border border-slate-200 bg-white p-4">
        <h2 className="mb-2 font-medium">Add existing field to draft</h2>
        <div className="flex gap-2">
          <select
            className="rounded border border-slate-300 px-3 py-2 text-sm"
            value={selectedField}
            onChange={(e) => setSelectedField(e.target.value)}
          >
            <option value="">Select field…</option>
            {fields.map((f) => (
              <option key={f.id} value={f.code}>
                {f.code}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void addField()}
            className="rounded px-4 py-2 text-sm text-white"
            style={{ backgroundColor: 'var(--inx-color-primary, #0f172a)' }}
          >
            Add
          </button>
        </div>
        <ul className="mt-3 list-disc pl-5 text-sm">
          {(draft?.payload.sections?.[0]?.fields ?? []).map((f) => (
            <li key={`${f.fieldCode}-${f.order}`}>
              {f.order}. {f.fieldCode} {f.required ? '(required)' : ''}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded border border-slate-200 bg-white p-4">
        <h2 className="mb-3 font-medium">
          Preview ({mode}) · v{runtime.version.versionNumber} · {runtime.version.status}
        </h2>
        <DynamicForm
          code={detail.code}
          name={detail.name}
          schema={runtime.schema}
          definitions={runtime.definitions as never}
          locale={context?.locale}
          translate={t}
          formatCurrency={formatCurrencyValue}
        />
      </section>

      <section className="rounded border border-slate-200 bg-white p-4 text-sm">
        <h2 className="mb-2 font-medium">Versions</h2>
        <ul className="space-y-1">
          {detail.versions.map((v) => (
            <li key={v.id}>
              v{v.versionNumber} — {v.status}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
