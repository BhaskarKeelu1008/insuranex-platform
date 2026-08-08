import { describe, expect, it } from 'vitest';

import { evaluateCondition } from './conditions';
import { assertFormSchema, resolveForm, validateFormValues } from './resolve';
import type { FieldDefinitionRef, FormSchema } from './types';

const schema: FormSchema = {
  schemaVersion: 1,
  sections: [
    {
      code: 'main',
      labelKey: 'form.example.customer.section.main',
      order: 1,
      fields: [
        { fieldCode: 'example.customer.name', order: 1, required: true },
        { fieldCode: 'example.customer.email', order: 2, required: true },
        {
          fieldCode: 'example.customer.taxNumber',
          order: 3,
          requiredCondition: { field: 'example.customer.type', op: 'eq', value: 'BUSINESS' },
          visibilityCondition: { field: 'example.customer.type', op: 'eq', value: 'BUSINESS' },
        },
        { fieldCode: 'example.customer.type', order: 0, required: true },
        { fieldCode: 'example.amount', order: 4 },
        {
          fieldCode: 'example.customer.country',
          order: 5,
        },
      ],
    },
  ],
};

const definitions: Record<string, FieldDefinitionRef> = {
  'example.customer.name': {
    code: 'example.customer.name',
    technicalType: 'TEXT',
    labelKey: 'field.example.customer.name.label',
    validation: { maxLength: 100 },
  },
  'example.customer.email': {
    code: 'example.customer.email',
    technicalType: 'TEXT',
    labelKey: 'field.example.customer.email.label',
    validation: { pattern: '^[^@]+@[^@]+\\.[^@]+$' },
  },
  'example.customer.type': {
    code: 'example.customer.type',
    technicalType: 'SELECT',
    labelKey: 'field.example.customer.type.label',
    options: [
      { code: 'PERSON', labelKey: 'option.person', order: 1 },
      { code: 'BUSINESS', labelKey: 'option.business', order: 2 },
    ],
  },
  'example.customer.taxNumber': {
    code: 'example.customer.taxNumber',
    technicalType: 'TEXT',
    labelKey: 'field.example.customer.taxNumber.label',
  },
  'example.amount': {
    code: 'example.amount',
    technicalType: 'CURRENCY',
    labelKey: 'field.example.amount.label',
  },
  'example.customer.country': {
    code: 'example.customer.country',
    technicalType: 'SELECT',
    labelKey: 'field.example.customer.country.label',
  },
};

describe('form engine', () => {
  it('orders fields and resolves visibility/requiredness', () => {
    const resolved = resolveForm('example.customer.form', 'Example', schema, definitions, {
      'example.customer.type': 'PERSON',
    });
    const codes = resolved.sections[0]!.fields.map((f) => f.fieldCode);
    expect(codes[0]).toBe('example.customer.type');
    const tax = resolved.sections[0]!.fields.find((f) => f.fieldCode === 'example.customer.taxNumber');
    expect(tax?.effectiveVisible).toBe(false);

    const business = resolveForm('example.customer.form', 'Example', schema, definitions, {
      'example.customer.type': 'BUSINESS',
    });
    const taxB = business.sections[0]!.fields.find((f) => f.fieldCode === 'example.customer.taxNumber');
    expect(taxB?.effectiveVisible).toBe(true);
    expect(taxB?.effectiveRequired).toBe(true);
  });

  it('validates required and pattern', () => {
    const resolved = resolveForm('example.customer.form', 'Example', schema, definitions, {});
    const errors = validateFormValues(resolved, {
      'example.customer.type': 'PERSON',
      'example.customer.email': 'not-an-email',
    });
    expect(errors.some((e) => e.messageKey === 'validation.required')).toBe(true);
    expect(errors.some((e) => e.fieldCode === 'example.customer.email')).toBe(true);
  });

  it('evaluates safe conditions only', () => {
    expect(evaluateCondition({ field: 'a', op: 'eq', value: 'YES' }, { a: 'YES' })).toBe(true);
    expect(evaluateCondition({ field: 'a', op: 'eq', value: 'YES' }, { a: 'NO' })).toBe(false);
  });

  it('parses schema', () => {
    const parsed = assertFormSchema(schema);
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.sections).toHaveLength(1);
  });
});
