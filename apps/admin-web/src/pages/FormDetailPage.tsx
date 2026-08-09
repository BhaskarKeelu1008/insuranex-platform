import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { DynamicForm } from '@insuranex/form-engine/react';
import type { FormSchema } from '@insuranex/form-engine';
import { Alert, Button, Card, StatusBadge, TextSelect, useToast } from '@insuranex/ui';

import { apiFetch } from '../api/client';
import { StudioPageHeader } from '../components/StudioPageHeader';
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
  const toast = useToast();
  const [detail, setDetail] = useState<FormDetail | null>(null);
  const [runtime, setRuntime] = useState<RuntimePayload | null>(null);
  const [fields, setFields] = useState<FieldItem[]>([]);
  const [mode, setMode] = useState<'draft' | 'published'>('published');
  const [selectedField, setSelectedField] = useState('');
  const [selectedPlacement, setSelectedPlacement] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [form, fieldList] = await Promise.all([
        apiFetch<FormDetail>(`/forms/${id}`),
        apiFetch<{ items: FieldItem[] }>('/fields'),
      ]);
      setDetail(form);
      setFields(fieldList.items);
      const rt = await apiFetch<RuntimePayload>(`/forms/${id}/runtime?mode=${mode}`);
      setRuntime(rt);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.loadFailed'));
    }
  }, [id, mode, t]);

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
    section.fields.push({ fieldCode: selectedField, order: nextOrder, required: false });
    schema.sections[0] = section;
    const res = await apiFetch<{ message: string }>(`/forms/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ schema }),
    });
    toast.push(res.message || t('forms.draftUpdated'), 'success');
    setSelectedPlacement(selectedField);
    await load();
  }

  async function toggleRequired() {
    if (!draft || !selectedPlacement) return;
    const schema = structuredClone(draft.payload) as FormSchema;
    const section = schema.sections[0];
    if (!section) return;
    const field = section.fields.find((f) => f.fieldCode === selectedPlacement);
    if (!field) return;
    field.required = !field.required;
    await apiFetch(`/forms/${id}`, { method: 'PATCH', body: JSON.stringify({ schema }) });
    toast.push(t('forms.propsUpdated'), 'success');
    await load();
  }

  async function transition(toStatus: string) {
    if (!draft) return;
    await apiFetch(`/forms/${id}/versions/${draft.id}/transition`, {
      method: 'POST',
      body: JSON.stringify({ toStatus }),
    });
    toast.push(t('forms.transitioned', { status: toStatus }), 'success');
    await load();
  }

  async function createVersion() {
    await apiFetch(`/forms/${id}/versions`, { method: 'POST' });
    toast.push(t('forms.versionCreated'), 'success');
    await load();
  }

  if (!detail || !runtime) {
    return <div className="inx-secondary">{error ?? t('common.loading')}</div>;
  }

  const canvasFields = draft?.payload.sections?.[0]?.fields ?? [];
  const selectedMeta = canvasFields.find((f) => f.fieldCode === selectedPlacement);

  return (
    <div>
      <StudioPageHeader
        title={detail.name}
        description={`${detail.code} · ${t('forms.previewUsesRuntime')}`}
        breadcrumbs={[{ label: t('forms.title'), to: '/forms' }, { label: detail.code }]}
        actions={
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button size="sm" variant={mode === 'published' ? 'primary' : 'secondary'} onClick={() => setMode('published')}>
              {t('common.published')}
            </Button>
            <Button size="sm" variant={mode === 'draft' ? 'primary' : 'secondary'} onClick={() => setMode('draft')}>
              {t('common.draft')}
            </Button>
          </div>
        }
      />

      {error ? <div style={{ marginBottom: '1rem' }}><Alert tone="error">{error}</Alert></div> : null}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <Button size="sm" variant="secondary" onClick={() => void createVersion()}>{t('forms.createVersion')}</Button>
        <Button size="sm" variant="secondary" onClick={() => void transition('VALIDATED')}>{t('config.validate')}</Button>
        <Button size="sm" variant="secondary" onClick={() => void transition('UAT')}>{t('config.submitUat')}</Button>
        <Button size="sm" variant="secondary" onClick={() => void transition('APPROVED')}>{t('config.approve')}</Button>
        <Button size="sm" onClick={() => void transition('PUBLISHED')}>{t('config.publish')}</Button>
      </div>

      <div
        style={{
          display: 'grid',
          gap: '1rem',
          gridTemplateColumns: 'minmax(200px, 240px) minmax(0, 1fr) minmax(200px, 260px)',
        }}
        className="inx-form-builder"
      >
        <Card header={<h2 className="inx-card-title">{t('forms.fieldLibrary')}</h2>}>
          <TextSelect
            label={t('forms.addExisting')}
            value={selectedField}
            onChange={(e) => setSelectedField(e.target.value)}
          >
            <option value="">{t('forms.selectFieldOption')}</option>
            {fields.map((f) => (
              <option key={f.id} value={f.code}>
                {f.code}
              </option>
            ))}
          </TextSelect>
          <div style={{ marginTop: '0.75rem' }}>
            <Button block size="sm" onClick={() => void addField()} disabled={!selectedField}>
              {t('forms.addToDraft')}
            </Button>
          </div>
          <ul style={{ marginTop: '1rem', paddingLeft: '1.1rem' }} className="inx-secondary">
            {fields.slice(0, 12).map((f) => (
              <li key={f.id}>{f.code}</li>
            ))}
          </ul>
        </Card>

        <Card header={<h2 className="inx-card-title">{t('forms.canvas')}</h2>}>
          <div style={{ marginBottom: '0.75rem' }}>
            {canvasFields.length === 0 ? (
              <p className="inx-secondary">{t('forms.addFieldsHint')}</p>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.4rem' }}>
                {canvasFields.map((f) => (
                  <li key={`${f.fieldCode}-${f.order}`}>
                    <button
                      type="button"
                      className={`inx-btn inx-btn--${selectedPlacement === f.fieldCode ? 'primary' : 'secondary'} inx-btn--sm`}
                      style={{ width: '100%', justifyContent: 'space-between' }}
                      onClick={() => setSelectedPlacement(f.fieldCode)}
                    >
                      <span>
                        {f.order}. {f.fieldCode}
                      </span>
                      {f.required ? <StatusBadge status="REQUIRED" /> : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div style={{ borderTop: '1px solid var(--inx-color-border)', paddingTop: '1rem' }}>
            <div className="inx-caption" style={{ marginBottom: '0.65rem' }}>
              {t('experience.livePreview')} ({mode === 'published' ? t('common.published') : t('common.draft')}) · v{runtime.version.versionNumber} · {runtime.version.status}
            </div>
            <DynamicForm
              code={detail.code}
              name={detail.name}
              schema={runtime.schema}
              definitions={runtime.definitions as never}
              locale={context?.locale}
              translate={t}
              formatCurrency={formatCurrencyValue}
            />
          </div>
        </Card>

        <Card header={<h2 className="inx-card-title">{t('forms.properties')}</h2>}>
          {selectedPlacement && selectedMeta ? (
            <div style={{ display: 'grid', gap: '0.75rem' }}>
              <div>
                <div className="inx-label">{t('fields.label')}</div>
                <code>{selectedPlacement}</code>
              </div>
              <div>
                <div className="inx-label">{t('forms.required')}</div>
                <StatusBadge status={selectedMeta.required ? 'ACTIVE' : 'INACTIVE'} />
              </div>
              <Button size="sm" variant="secondary" onClick={() => void toggleRequired()}>
                {t('forms.toggleRequired')}
              </Button>
            </div>
          ) : (
            <p className="inx-secondary">{t('forms.selectField')}</p>
          )}
        </Card>
      </div>

      <Card header={<h2 className="inx-card-title">{t('config.versions')}</h2>} style={{ marginTop: '1rem' }}>
        <ul style={{ margin: 0, paddingLeft: '1.1rem' }} className="inx-secondary">
          {detail.versions.map((v) => (
            <li key={v.id}>
              v{v.versionNumber} — <StatusBadge status={v.status} />
            </li>
          ))}
        </ul>
      </Card>

      <style>{`
        @media (max-width: 1100px) {
          .inx-form-builder { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
