import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type StoredDocument = {
  storageKey: string;
  contentType: string;
  checksum: string;
  bytes: Buffer;
  fileName: string;
};

export type DocumentStorage = {
  save(input: {
    tenantId: string;
    storageKey: string;
    fileName: string;
    contentType: string;
    body: Buffer | string;
  }): Promise<StoredDocument>;
  read(storageKey: string): Promise<Buffer>;
};

export class LocalDevelopmentStorage implements DocumentStorage {
  constructor(private readonly rootDir: string) {}

  async save(input: {
    tenantId: string;
    storageKey: string;
    fileName: string;
    contentType: string;
    body: Buffer | string;
  }): Promise<StoredDocument> {
    const bytes = Buffer.isBuffer(input.body) ? input.body : Buffer.from(input.body, 'utf8');
    const fullPath = path.join(this.rootDir, input.storageKey);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, bytes);
    return {
      storageKey: input.storageKey,
      contentType: input.contentType,
      checksum: createHash('sha256').update(bytes).digest('hex'),
      bytes,
      fileName: input.fileName,
    };
  }

  async read(storageKey: string): Promise<Buffer> {
    return readFile(path.join(this.rootDir, storageKey));
  }
}

/** Placeholder for future S3 — business logic must depend on DocumentStorage only. */
export class S3Storage implements DocumentStorage {
  async save(): Promise<StoredDocument> {
    throw new Error('S3Storage is not configured in this environment');
  }
  async read(): Promise<Buffer> {
    throw new Error('S3Storage is not configured in this environment');
  }
}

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

/**
 * Generic text/HTML schedule renderer — replaceable (PDF libraries later).
 * Uses only snapshot-provided data; never reads live product masters.
 */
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

export const document_enginePackage = {
  name: '@insuranex/document-engine',
  phase: 7,
} as const;
