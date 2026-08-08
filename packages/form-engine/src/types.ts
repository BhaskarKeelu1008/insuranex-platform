export type FormFieldTechnicalType =
  | 'TEXT'
  | 'TEXTAREA'
  | 'NUMBER'
  | 'INTEGER'
  | 'DECIMAL'
  | 'BOOLEAN'
  | 'DATE'
  | 'DATETIME'
  | 'CURRENCY'
  | 'SELECT'
  | 'MULTI_SELECT';

export type UiConditionOperator = 'eq' | 'neq' | 'in' | 'not_in' | 'empty' | 'not_empty';

/**
 * Safe, limited UI condition — no arbitrary JavaScript.
 * Example: { field: 'customer.type', op: 'eq', value: 'BUSINESS' }
 */
export type UiCondition = {
  field: string;
  op: UiConditionOperator;
  value?: string | number | boolean | Array<string | number | boolean>;
};

export type FieldValidationMeta = {
  required?: boolean;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
};

export type StaticOption = {
  code: string;
  labelKey: string;
  label?: string;
  order: number;
  status?: 'ACTIVE' | 'INACTIVE';
};

export type FieldDefinitionRef = {
  code: string;
  technicalType: FormFieldTechnicalType | string;
  semanticType?: string;
  labelKey: string;
  descriptionKey?: string;
  /** Locale → label overrides from field library */
  translations?: Record<string, string>;
  validation?: FieldValidationMeta;
  optionsSource?: 'STATIC' | 'REFERENCE';
  options?: StaticOption[];
  defaultValue?: string | number | boolean | null;
};

export type FormFieldPlacement = {
  fieldCode: string;
  order: number;
  required?: boolean;
  readOnly?: boolean;
  visible?: boolean;
  /** Form-level validation overrides (does not mutate global field). */
  validation?: FieldValidationMeta;
  visibilityCondition?: UiCondition | null;
  requiredCondition?: UiCondition | null;
};

export type FormSection = {
  code: string;
  labelKey: string;
  order: number;
  fields: FormFieldPlacement[];
};

/**
 * Machine-readable form schema stored in configuration_versions.payload.
 * Suitable for future AI draft → human review → publish.
 */
export type FormSchema = {
  schemaVersion: 1;
  sections: FormSection[];
};

export type ResolvedFormField = FormFieldPlacement & {
  definition: FieldDefinitionRef;
  effectiveRequired: boolean;
  effectiveVisible: boolean;
  effectiveReadOnly: boolean;
};

export type ResolvedFormSection = Omit<FormSection, 'fields'> & {
  fields: ResolvedFormField[];
};

export type ResolvedForm = {
  code: string;
  name: string;
  sections: ResolvedFormSection[];
};

export type FormValues = Record<string, unknown>;

export type FieldValidationError = {
  fieldCode: string;
  messageKey: string;
  variables?: Record<string, string | number>;
};
