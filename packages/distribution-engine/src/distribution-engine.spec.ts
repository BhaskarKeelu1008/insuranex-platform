import { describe, expect, it } from 'vitest';
import {
  assertNoCircularParent,
  isAppointmentActive,
  isEligibilityActive,
  isLicenseValid,
  buildProducerSnapshot,
} from './index';

describe('distribution-engine', () => {
  it('prevents circular producer hierarchy', () => {
    const parents = new Map<string, string | null>([
      ['a', null],
      ['b', 'a'],
      ['c', 'b'],
    ]);
    expect(() =>
      assertNoCircularParent({ producerId: 'a', parentProducerId: 'c', parentsById: parents }),
    ).toThrow('PRODUCER_HIERARCHY_CYCLE');
    expect(() =>
      assertNoCircularParent({ producerId: 'd', parentProducerId: 'a', parentsById: parents }),
    ).not.toThrow();
  });

  it('validates appointments, licenses, and eligibility', () => {
    const asOf = new Date('2026-03-15');
    expect(
      isAppointmentActive({
        status: 'ACTIVE',
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: new Date('2026-12-31'),
        asOf,
      }),
    ).toBe(true);
    expect(
      isLicenseValid({ status: 'ACTIVE', expiryDate: new Date('2026-12-31'), asOf }),
    ).toBe(true);
    expect(
      isLicenseValid({ status: 'ACTIVE', expiryDate: new Date('2026-01-01'), asOf }),
    ).toBe(false);
    expect(
      isEligibilityActive({
        status: 'ACTIVE',
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        asOf,
        lobId: 'motor',
        rowLobId: 'motor',
        productId: 'pc',
        rowProductId: 'pc',
      }),
    ).toBe(true);
  });

  it('builds producer attribution snapshot', () => {
    const snap = buildProducerSnapshot({
      id: 'p1',
      producerCode: 'AGT-A',
      producerType: 'INDIVIDUAL_AGENT',
      name: 'Agent A',
      channelCode: 'AGENT',
    });
    expect(snap.producerCode).toBe('AGT-A');
    expect(snap.channelCode).toBe('AGENT');
  });
});
