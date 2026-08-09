import { describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { LocalDevelopmentStorage, TextScheduleRenderer } from './index';

describe('document-engine', () => {
  it('renders schedule from snapshot fields only', async () => {
    const rendered = await new TextScheduleRenderer().render({
      documentType: 'POLICY_SCHEDULE',
      policyNumber: 'POL-2026-000001',
      currencyCode: 'USD',
      customerName: 'Ada',
      productName: 'Private Car',
      productCode: 'PRIVATE_CAR',
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
      totalPayable: '1100.00',
      risks: [{ displayName: 'Vehicle 1', riskTypeCode: 'VEHICLE', fieldValues: { 'vehicle.make': 'Toyota' } }],
      covers: [{ coverCode: 'OWN_DAMAGE', selected: true, mandatory: true }],
      premiumComponents: [{ nameKey: 'quote.premium.base', code: 'BASE', amount: '1000.00' }],
      issuedAt: '2026-01-02T00:00:00.000Z',
    });
    expect(rendered.body).toContain('POL-2026-000001');
    expect(rendered.body).toContain('USD');
    expect(rendered.body).toContain('OWN_DAMAGE');
  });

  it('stores documents via LocalDevelopmentStorage abstraction', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'inx-docs-'));
    try {
      const storage = new LocalDevelopmentStorage(dir);
      const saved = await storage.save({
        tenantId: 't1',
        storageKey: 't1/policies/p1/schedule.txt',
        fileName: 'schedule.txt',
        contentType: 'text/plain',
        body: 'hello',
      });
      expect(saved.checksum).toHaveLength(64);
      const read = await storage.read(saved.storageKey);
      expect(read.toString('utf8')).toBe('hello');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
