/**
 * Allowlisted document template variables (Phase 16).
 * Templates may only reference these paths — no arbitrary JS.
 */
export type VariableType = 'STRING' | 'MONEY' | 'DATE' | 'DATETIME' | 'NUMBER' | 'BOOLEAN' | 'LIST';

export type VariableDefinition = {
  key: string;
  label: string;
  type: VariableType;
  source: string;
  format?: string;
  allowedDocumentTypes: string[] | '*';
};

export const DOCUMENT_VARIABLE_REGISTRY: VariableDefinition[] = [
  { key: 'tenant.name', label: 'Tenant name', type: 'STRING', source: 'experience', allowedDocumentTypes: '*' },
  { key: 'tenant.code', label: 'Tenant code', type: 'STRING', source: 'experience', allowedDocumentTypes: '*' },
  { key: 'brand.companyName', label: 'Company name', type: 'STRING', source: 'experience', allowedDocumentTypes: '*' },
  { key: 'brand.logoUrl', label: 'Logo URL', type: 'STRING', source: 'experience', allowedDocumentTypes: '*' },
  { key: 'brand.primaryColor', label: 'Primary color', type: 'STRING', source: 'experience', allowedDocumentTypes: '*' },
  { key: 'brand.secondaryColor', label: 'Secondary color', type: 'STRING', source: 'experience', allowedDocumentTypes: '*' },
  { key: 'brand.address', label: 'Company address', type: 'STRING', source: 'experience', allowedDocumentTypes: '*' },
  { key: 'brand.contact', label: 'Company contact', type: 'STRING', source: 'experience', allowedDocumentTypes: '*' },
  { key: 'brand.footer', label: 'Footer text', type: 'STRING', source: 'experience', allowedDocumentTypes: '*' },
  { key: 'document.number', label: 'Document number', type: 'STRING', source: 'document', allowedDocumentTypes: '*' },
  { key: 'document.type', label: 'Document type', type: 'STRING', source: 'document', allowedDocumentTypes: '*' },
  { key: 'document.locale', label: 'Document locale', type: 'STRING', source: 'document', allowedDocumentTypes: '*' },
  { key: 'document.generatedAt', label: 'Generation date', type: 'DATETIME', source: 'document', allowedDocumentTypes: '*' },
  { key: 'document.pageLabel', label: 'Page label', type: 'STRING', source: 'document', allowedDocumentTypes: '*' },
  { key: 'policy.policyNumber', label: 'Policy number', type: 'STRING', source: 'policy', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'POLICY_WORDING', 'ENDORSEMENT_SCHEDULE', 'ENDORSEMENT_CERTIFICATE'] },
  { key: 'policy.productName', label: 'Product name', type: 'STRING', source: 'policy', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'POLICY_WORDING', 'ENDORSEMENT_SCHEDULE', 'ENDORSEMENT_CERTIFICATE'] },
  { key: 'policy.productCode', label: 'Product code', type: 'STRING', source: 'policy', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'ENDORSEMENT_SCHEDULE'] },
  { key: 'policy.effectiveFrom', label: 'Effective from', type: 'DATE', source: 'policy', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'ENDORSEMENT_SCHEDULE'] },
  { key: 'policy.effectiveTo', label: 'Effective to', type: 'DATE', source: 'policy', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'ENDORSEMENT_SCHEDULE'] },
  { key: 'policy.status', label: 'Policy status', type: 'STRING', source: 'policy', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'ENDORSEMENT_SCHEDULE'] },
  { key: 'policy.currencyCode', label: 'Currency', type: 'STRING', source: 'policy', allowedDocumentTypes: '*' },
  { key: 'customer.name', label: 'Customer name', type: 'STRING', source: 'customer', allowedDocumentTypes: '*' },
  { key: 'customer.address', label: 'Customer address', type: 'STRING', source: 'customer', allowedDocumentTypes: '*' },
  { key: 'customer.phone', label: 'Customer phone', type: 'STRING', source: 'customer', allowedDocumentTypes: '*' },
  { key: 'producer.name', label: 'Producer name', type: 'STRING', source: 'producer', allowedDocumentTypes: '*' },
  { key: 'producer.code', label: 'Producer code', type: 'STRING', source: 'producer', allowedDocumentTypes: '*' },
  { key: 'premium.base', label: 'Base premium', type: 'MONEY', source: 'premium', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'ENDORSEMENT_SCHEDULE', 'INVOICE'] },
  { key: 'premium.tax', label: 'Tax', type: 'MONEY', source: 'premium', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'ENDORSEMENT_SCHEDULE', 'INVOICE'] },
  { key: 'premium.fees', label: 'Fees', type: 'MONEY', source: 'premium', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'INVOICE'] },
  { key: 'premium.total', label: 'Total payable', type: 'MONEY', source: 'premium', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'ENDORSEMENT_SCHEDULE', 'INVOICE'] },
  { key: 'risks.summary', label: 'Risks summary', type: 'STRING', source: 'risks', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'ENDORSEMENT_SCHEDULE'] },
  { key: 'covers.summary', label: 'Covers summary', type: 'STRING', source: 'covers', allowedDocumentTypes: ['POLICY_SCHEDULE', 'POLICY_CERTIFICATE', 'ENDORSEMENT_SCHEDULE'] },
  { key: 'claim.claimNumber', label: 'Claim number', type: 'STRING', source: 'claim', allowedDocumentTypes: ['CLAIM_ACKNOWLEDGEMENT', 'CLAIM_SETTLEMENT'] },
  { key: 'claim.status', label: 'Claim status', type: 'STRING', source: 'claim', allowedDocumentTypes: ['CLAIM_ACKNOWLEDGEMENT', 'CLAIM_SETTLEMENT'] },
  { key: 'claim.lossDate', label: 'Loss date', type: 'DATE', source: 'claim', allowedDocumentTypes: ['CLAIM_ACKNOWLEDGEMENT', 'CLAIM_SETTLEMENT'] },
  { key: 'settlement.amount', label: 'Settlement amount', type: 'MONEY', source: 'settlement', allowedDocumentTypes: ['CLAIM_SETTLEMENT', 'PAYMENT_RECEIPT'] },
  { key: 'settlement.status', label: 'Settlement status', type: 'STRING', source: 'settlement', allowedDocumentTypes: ['CLAIM_SETTLEMENT'] },
  { key: 'commission.total', label: 'Commission total', type: 'MONEY', source: 'commission', allowedDocumentTypes: ['COMMISSION_STATEMENT'] },
  { key: 'labels.title', label: 'Document title', type: 'STRING', source: 'labels', allowedDocumentTypes: '*' },
  { key: 'labels.schedule', label: 'Schedule label', type: 'STRING', source: 'labels', allowedDocumentTypes: '*' },
  { key: 'labels.certificate', label: 'Certificate label', type: 'STRING', source: 'labels', allowedDocumentTypes: '*' },
  { key: 'labels.premium', label: 'Premium label', type: 'STRING', source: 'labels', allowedDocumentTypes: '*' },
  { key: 'labels.risks', label: 'Risks label', type: 'STRING', source: 'labels', allowedDocumentTypes: '*' },
  { key: 'labels.covers', label: 'Covers label', type: 'STRING', source: 'labels', allowedDocumentTypes: '*' },
];

const REGISTRY_KEYS = new Set(DOCUMENT_VARIABLE_REGISTRY.map((v) => v.key));

export function isAllowedVariableKey(key: string): boolean {
  return REGISTRY_KEYS.has(key);
}

export function getVariableDefinition(key: string): VariableDefinition | undefined {
  return DOCUMENT_VARIABLE_REGISTRY.find((v) => v.key === key);
}

/** Extract {{path}} placeholders from template HTML/CSS. */
export function extractTemplateVariables(html: string): string[] {
  const found = new Set<string>();
  const re = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    if (m[1]) found.add(m[1]);
  }
  return [...found].sort();
}
