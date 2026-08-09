export * from './storage';
export * from './variables';
export * from './template';
export * from './context';
export * from './renderer';
export * from './jobs';
export * from './process-job';
export * from './legacy-text';

export const DEFAULT_DOCUMENT_TYPE_CODES = [
  'POLICY_SCHEDULE',
  'POLICY_CERTIFICATE',
  'POLICY_WORDING',
  'ENDORSEMENT_SCHEDULE',
  'ENDORSEMENT_CERTIFICATE',
  'CLAIM_ACKNOWLEDGEMENT',
  'CLAIM_SETTLEMENT',
  'PAYMENT_RECEIPT',
  'INVOICE',
  'COMMISSION_STATEMENT',
] as const;

export const document_enginePackage = {
  name: '@insuranex/document-engine',
  phase: 16,
} as const;
