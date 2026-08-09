/** Legacy Phase 7 plain-text schedule renderer (kept for compatibility). */
export type DocumentRenderInput = {
  documentType: 'POLICY_SCHEDULE' | 'POLICY_CERTIFICATE';
  policyNumber: string;
  currencyCode: string;
  customerName: string;
  productName: string;
  productCode?: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  totalPayable: string;
  risks: Array<{ displayName: string; riskTypeCode: string; fieldValues?: Record<string, unknown> }>;
  covers: Array<{ coverCode: string; selected: boolean; mandatory?: boolean }>;
  premiumComponents: Array<{ nameKey: string; code: string; amount: string }>;
  issuedAt: string;
};

export type DocumentRenderer = {
  render(input: DocumentRenderInput): Promise<{ body: string; contentType: string; fileName: string }>;
};

export class TextScheduleRenderer implements DocumentRenderer {
  async render(input: DocumentRenderInput) {
    const lines = [
      input.documentType === 'POLICY_CERTIFICATE' ? 'POLICY CERTIFICATE' : 'POLICY SCHEDULE',
      `Policy Number: ${input.policyNumber}`,
      `Customer: ${input.customerName}`,
      `Product: ${input.productName}${input.productCode ? ` (${input.productCode})` : ''}`,
      `Currency: ${input.currencyCode}`,
      `Effective From: ${input.effectiveFrom}`,
      `Effective To: ${input.effectiveTo ?? '—'}`,
      `Issued At (UTC): ${input.issuedAt}`,
      '',
      'Risks:',
      ...input.risks.map(
        (r, i) =>
          `  ${i + 1}. ${r.displayName || r.riskTypeCode} [${r.riskTypeCode}] ${JSON.stringify(r.fieldValues ?? {})}`,
      ),
      '',
      'Covers:',
      ...input.covers
        .filter((c) => c.selected)
        .map((c) => `  - ${c.coverCode}${c.mandatory ? ' (mandatory)' : ''}`),
      '',
      'Premium:',
      ...input.premiumComponents.map((c) => `  ${c.code}: ${c.amount} ${input.currencyCode}`),
      `Total Payable: ${input.totalPayable} ${input.currencyCode}`,
    ];
    const body = lines.join('\n');
    const suffix = input.documentType === 'POLICY_CERTIFICATE' ? 'certificate' : 'schedule';
    return {
      body,
      contentType: 'text/plain; charset=utf-8',
      fileName: `${input.policyNumber}-${suffix}.txt`,
    };
  }
}
