import { useEffect, useMemo } from 'react';
import { useForm, Controller, type FieldValues } from 'react-hook-form';

import {
  resolveForm,
  validateFormValues,
  type FieldDefinitionRef,
  type FormSchema,
  type FormValues,
  type ResolvedFormField,
} from '../index';

export type TranslateFn = (key: string, variables?: Record<string, string | number>) => string;
export type FormatCurrencyFn = (value: number) => string;

export type DynamicFormProps = {
  code: string;
  name: string;
  schema: FormSchema;
  definitions: Record<string, FieldDefinitionRef>;
  defaultValues?: FormValues;
  locale?: string;
  translate: TranslateFn;
  formatCurrency?: FormatCurrencyFn;
  onSubmit?: (values: FormValues) => void | Promise<void>;
  readOnly?: boolean;
};

function fieldLabel(field: ResolvedFormField, translate: TranslateFn, locale?: string): string {
  const translations = field.definition.translations ?? {};
  if (locale && translations[locale]) return translations[locale]!;
  return translate(field.definition.labelKey);
}

function UnsupportedField({ type }: { type: string }) {
  return (
    <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
      Unsupported field type: {type}
    </div>
  );
}

function FieldControl({
  field,
  control,
  translate,
  formatCurrency,
  disabled,
}: {
  field: ResolvedFormField;
  control: ReturnType<typeof useForm>['control'];
  translate: TranslateFn;
  formatCurrency?: FormatCurrencyFn;
  disabled?: boolean;
}) {
  const type = String(field.definition.technicalType);
  const name = field.fieldCode;
  const readOnly = disabled || field.effectiveReadOnly;

  if (!field.effectiveVisible) return null;

  return (
    <Controller
      name={name}
      control={control}
      render={({ field: rhf }) => {
        const common = {
          id: name,
          disabled: readOnly,
          className:
            'mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100',
        };

        switch (type) {
          case 'TEXTAREA':
            return <textarea {...common} rows={3} value={String(rhf.value ?? '')} onChange={rhf.onChange} />;
          case 'BOOLEAN':
            return (
              <input
                type="checkbox"
                id={name}
                disabled={readOnly}
                checked={Boolean(rhf.value)}
                onChange={(e) => rhf.onChange(e.target.checked)}
                className="mt-2 h-4 w-4"
              />
            );
          case 'NUMBER':
          case 'INTEGER':
          case 'DECIMAL':
          case 'CURRENCY':
            return (
              <div>
                <input
                  {...common}
                  type="number"
                  step={type === 'INTEGER' ? 1 : 'any'}
                  value={rhf.value === undefined || rhf.value === null ? '' : String(rhf.value)}
                  onChange={(e) =>
                    rhf.onChange(e.target.value === '' ? '' : Number(e.target.value))
                  }
                />
                {type === 'CURRENCY' && formatCurrency && typeof rhf.value === 'number' ? (
                  <div className="mt-1 text-xs text-slate-500">{formatCurrency(rhf.value)}</div>
                ) : null}
              </div>
            );
          case 'DATE':
            return (
              <input
                {...common}
                type="date"
                value={String(rhf.value ?? '')}
                onChange={rhf.onChange}
              />
            );
          case 'DATETIME':
            return (
              <input
                {...common}
                type="datetime-local"
                value={String(rhf.value ?? '')}
                onChange={rhf.onChange}
              />
            );
          case 'SELECT':
            return (
              <select {...common} value={String(rhf.value ?? '')} onChange={rhf.onChange}>
                <option value="">—</option>
                {(field.definition.options ?? [])
                  .filter((o) => o.status !== 'INACTIVE')
                  .sort((a, b) => a.order - b.order)
                  .map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label ?? translate(opt.labelKey)}
                    </option>
                  ))}
              </select>
            );
          case 'MULTI_SELECT':
            return (
              <select
                {...common}
                multiple
                value={Array.isArray(rhf.value) ? (rhf.value as string[]) : []}
                onChange={(e) => {
                  const selected = Array.from(e.target.selectedOptions).map((o) => o.value);
                  rhf.onChange(selected);
                }}
              >
                {(field.definition.options ?? [])
                  .filter((o) => o.status !== 'INACTIVE')
                  .sort((a, b) => a.order - b.order)
                  .map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label ?? translate(opt.labelKey)}
                    </option>
                  ))}
              </select>
            );
          case 'TEXT':
            return <input {...common} type="text" value={String(rhf.value ?? '')} onChange={rhf.onChange} />;
          default:
            return <UnsupportedField type={type} />;
        }
      }}
    />
  );
}

/**
 * Runtime form renderer — Studio preview MUST reuse this component.
 */
export function DynamicForm({
  code,
  name,
  schema,
  definitions,
  defaultValues,
  locale,
  translate,
  formatCurrency,
  onSubmit,
  readOnly,
}: DynamicFormProps) {
  const form = useForm<FieldValues>({
    defaultValues: defaultValues ?? {},
    mode: 'onChange',
  });

  const values = form.watch() as FormValues;

  const resolved = useMemo(
    () => resolveForm(code, name, schema, definitions, values),
    [code, name, schema, definitions, values],
  );

  useEffect(() => {
    // keep RHF dirty/touched state; validation derived below
  }, [values]);

  const validationErrors = useMemo(
    () => validateFormValues(resolved, values),
    [resolved, values],
  );

  const errorMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const err of validationErrors) {
      map[err.fieldCode] = translate(err.messageKey, err.variables);
    }
    return map;
  }, [validationErrors, translate]);

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (validationErrors.length) return;
        void onSubmit?.(values);
      }}
    >
      {resolved.sections.map((section) => (
        <section key={section.code} className="space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            {translate(section.labelKey)}
          </h3>
          {section.fields
            .filter((f) => f.effectiveVisible)
            .map((field) => (
              <div key={field.fieldCode}>
                <label htmlFor={field.fieldCode} className="block text-sm font-medium text-slate-700">
                  {fieldLabel(field, translate, locale)}
                  {field.effectiveRequired ? <span className="text-red-600"> *</span> : null}
                </label>
                <FieldControl
                  field={field}
                  control={form.control}
                  translate={translate}
                  formatCurrency={formatCurrency}
                  disabled={readOnly}
                />
                {errorMap[field.fieldCode] ? (
                  <p className="mt-1 text-xs text-red-600">{errorMap[field.fieldCode]}</p>
                ) : null}
              </div>
            ))}
        </section>
      ))}
      {!readOnly ? (
        <div className="flex gap-2">
          <button
            type="submit"
            className="rounded px-4 py-2 text-sm text-white"
            style={{ backgroundColor: 'var(--inx-color-primary, #0f172a)' }}
          >
            {translate('common.submit')}
          </button>
          <button
            type="button"
            onClick={() => form.reset(defaultValues ?? {})}
            className="rounded border border-slate-300 px-4 py-2 text-sm"
          >
            {translate('common.reset')}
          </button>
        </div>
      ) : null}
      <div className="text-xs text-slate-400">
        valid={validationErrors.length === 0 ? 'true' : 'false'} · dirty=
        {form.formState.isDirty ? 'true' : 'false'}
      </div>
    </form>
  );
}
