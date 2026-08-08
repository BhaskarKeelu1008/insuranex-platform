import { evaluateCondition } from './conditions';
import type {
  FieldDefinitionRef,
  FieldValidationError,
  FormSchema,
  FormValues,
  ResolvedForm,
  ResolvedFormField,
} from './types';

export function resolveForm(
  code: string,
  name: string,
  schema: FormSchema,
  definitions: Record<string, FieldDefinitionRef>,
  values: FormValues,
): ResolvedForm {
  const sections = [...schema.sections]
    .sort((a, b) => a.order - b.order)
    .map((section) => {
      const fields: ResolvedFormField[] = [...section.fields]
        .sort((a, b) => a.order - b.order)
        .map((placement) => {
          const definition = definitions[placement.fieldCode] ?? {
            code: placement.fieldCode,
            technicalType: 'TEXT',
            labelKey: `field.${placement.fieldCode}.label`,
          };
          const baseVisible = placement.visible ?? true;
          const visible =
            baseVisible && evaluateCondition(placement.visibilityCondition, values);
          const baseRequired =
            placement.required ?? definition.validation?.required ?? false;
          const conditionallyRequired = evaluateCondition(placement.requiredCondition, values);
          const effectiveRequired =
            visible && (placement.requiredCondition ? conditionallyRequired : baseRequired);

          return {
            ...placement,
            definition,
            effectiveVisible: visible,
            effectiveRequired,
            effectiveReadOnly: placement.readOnly ?? false,
          };
        });

      return {
        code: section.code,
        labelKey: section.labelKey,
        order: section.order,
        fields,
      };
    });

  return { code, name, sections };
}

export function validateFormValues(
  resolved: ResolvedForm,
  values: FormValues,
): FieldValidationError[] {
  const errors: FieldValidationError[] = [];

  for (const section of resolved.sections) {
    for (const field of section.fields) {
      if (!field.effectiveVisible) continue;
      const value = values[field.fieldCode];
      const validation = {
        ...field.definition.validation,
        ...field.validation,
        required: field.effectiveRequired,
      };

      if (validation.required) {
        const empty =
          value === undefined ||
          value === null ||
          value === '' ||
          (Array.isArray(value) && value.length === 0);
        if (empty) {
          errors.push({
            fieldCode: field.fieldCode,
            messageKey: 'validation.required',
            variables: { field: field.fieldCode },
          });
          continue;
        }
      }

      if (value === undefined || value === null || value === '') continue;

      if (typeof value === 'string') {
        if (validation.minLength !== undefined && value.length < validation.minLength) {
          errors.push({
            fieldCode: field.fieldCode,
            messageKey: 'validation.minLength',
            variables: { field: field.fieldCode, min: validation.minLength },
          });
        }
        if (validation.maxLength !== undefined && value.length > validation.maxLength) {
          errors.push({
            fieldCode: field.fieldCode,
            messageKey: 'validation.maxLength',
            variables: { field: field.fieldCode, max: validation.maxLength },
          });
        }
        if (validation.pattern) {
          try {
            const re = new RegExp(validation.pattern);
            if (!re.test(value)) {
              errors.push({
                fieldCode: field.fieldCode,
                messageKey: 'validation.invalidFormat',
                variables: { field: field.fieldCode },
              });
            }
          } catch {
            errors.push({
              fieldCode: field.fieldCode,
              messageKey: 'validation.invalid',
              variables: { field: field.fieldCode },
            });
          }
        }
      }

      if (typeof value === 'number' || (typeof value === 'string' && value !== '' && !Number.isNaN(Number(value)))) {
        const num = typeof value === 'number' ? value : Number(value);
        if (validation.min !== undefined && num < validation.min) {
          errors.push({
            fieldCode: field.fieldCode,
            messageKey: 'validation.min',
            variables: { field: field.fieldCode, min: validation.min },
          });
        }
        if (validation.max !== undefined && num > validation.max) {
          errors.push({
            fieldCode: field.fieldCode,
            messageKey: 'validation.max',
            variables: { field: field.fieldCode, max: validation.max },
          });
        }
      }
    }
  }

  return errors;
}

export function assertFormSchema(payload: unknown): FormSchema {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Form schema must be an object');
  }
  const raw = payload as Record<string, unknown>;
  const sections = Array.isArray(raw.sections) ? raw.sections : [];
  return {
    schemaVersion: 1,
    sections: sections.map((section, index) => {
      const s = section as Record<string, unknown>;
      const fields = Array.isArray(s.fields) ? s.fields : [];
      return {
        code: String(s.code ?? `section_${index + 1}`),
        labelKey: String(s.labelKey ?? `form.section.${s.code ?? index}`),
        order: typeof s.order === 'number' ? s.order : index + 1,
        fields: fields.map((field, fIndex) => {
          const f = field as Record<string, unknown>;
          return {
            fieldCode: String(f.fieldCode ?? ''),
            order: typeof f.order === 'number' ? f.order : fIndex + 1,
            required: typeof f.required === 'boolean' ? f.required : undefined,
            readOnly: typeof f.readOnly === 'boolean' ? f.readOnly : undefined,
            visible: typeof f.visible === 'boolean' ? f.visible : undefined,
            validation:
              f.validation && typeof f.validation === 'object'
                ? (f.validation as FormSchema['sections'][0]['fields'][0]['validation'])
                : undefined,
            visibilityCondition:
              f.visibilityCondition && typeof f.visibilityCondition === 'object'
                ? (f.visibilityCondition as FormSchema['sections'][0]['fields'][0]['visibilityCondition'])
                : null,
            requiredCondition:
              f.requiredCondition && typeof f.requiredCondition === 'object'
                ? (f.requiredCondition as FormSchema['sections'][0]['fields'][0]['requiredCondition'])
                : null,
          };
        }),
      };
    }),
  };
}
