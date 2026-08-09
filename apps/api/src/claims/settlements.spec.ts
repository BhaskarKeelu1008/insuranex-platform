import { describe, expect, it } from 'vitest';
import { calculateSettlement } from '@insuranex/settlement-engine';
import { assertPaymentWithinRemaining, formatPaymentNumber } from '@insuranex/payment-engine';

describe('Phase 11 settlement + payment helpers', () => {
  it('uses same settlement engine for Motor Property Drone demos', () => {
    const motor = calculateSettlement({
      currencyCode: 'USD',
      claimedAmount: '500000',
      assessedAmount: '450000',
      coverLimit: '400000',
      deductibleFixed: '20000',
      config: { applyDepreciation: false, applyExcess: false, applyRecoveries: false, applySalvage: false },
    });
    expect(motor.approvedAmount).toBe('380000.00');

    const property = calculateSettlement({
      currencyCode: 'USD',
      claimedAmount: '1000000',
      assessedAmount: '800000',
      sublimit: '600000',
      deductibleFixed: '50000',
      config: {
        applyCoverLimit: false,
        applySumInsured: false,
        applyDepreciation: false,
        applyExcess: false,
        applyRecoveries: false,
        applySalvage: false,
      },
    });
    expect(property.approvedAmount).toBe('550000.00');

    const drone = calculateSettlement({
      currencyCode: 'USD',
      claimedAmount: '2000000',
      assessedAmount: '1500000',
      coverLimit: '1200000',
      deductibleFixed: '100000',
      config: { applyDepreciation: false, applyExcess: false, applyRecoveries: false, applySalvage: false },
    });
    expect(drone.approvedAmount).toBe('1100000.00');
  });

  it('protects partial payment balance and formats PAY numbers', () => {
    expect(formatPaymentNumber({ prefix: 'PAY', includeYear: true, padding: 6, lastSequence: 0 }, 1, 2026)).toBe(
      'PAY-2026-000001',
    );
    expect(() =>
      assertPaymentWithinRemaining({
        currencyCode: 'USD',
        approvedAmount: '380000',
        alreadyPaidAmount: '200000',
        requestAmount: '180000',
      }),
    ).not.toThrow();
    expect(() =>
      assertPaymentWithinRemaining({
        currencyCode: 'USD',
        approvedAmount: '380000',
        alreadyPaidAmount: '200000',
        requestAmount: '200000',
      }),
    ).toThrow('PAYMENT_AMOUNT_EXCEEDS_REMAINING');
  });
});
