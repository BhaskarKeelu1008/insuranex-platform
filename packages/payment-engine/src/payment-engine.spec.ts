import { describe, expect, it } from 'vitest';
import {
  assertPaymentWithinRemaining,
  buildPaymentIdempotencyKey,
  deriveSettlementPaymentStatus,
  formatPaymentNumber,
} from './index';

describe('payment-engine', () => {
  it('formats PAY numbers and idempotency keys', () => {
    expect(
      formatPaymentNumber({ prefix: 'PAY', includeYear: true, padding: 6, lastSequence: 0 }, 1, 2026),
    ).toBe('PAY-2026-000001');
    expect(
      buildPaymentIdempotencyKey({ settlementVersionId: 's1', clientKey: 'r1', amount: '100' }),
    ).toBe('s1:r1');
  });

  it('protects remaining balance under partial payments', () => {
    expect(
      assertPaymentWithinRemaining({
        currencyCode: 'USD',
        approvedAmount: '100000',
        alreadyPaidAmount: '40000',
        requestAmount: '60000',
      }).remaining,
    ).toBe('60000.00');
    expect(() =>
      assertPaymentWithinRemaining({
        currencyCode: 'USD',
        approvedAmount: '100000',
        alreadyPaidAmount: '70000',
        requestAmount: '50000',
      }),
    ).toThrow('PAYMENT_AMOUNT_EXCEEDS_REMAINING');
  });

  it('derives settlement payment status', () => {
    expect(
      deriveSettlementPaymentStatus({
        currencyCode: 'USD',
        approvedAmount: '100000',
        paidAmount: '40000',
      }),
    ).toBe('PARTIALLY_PAID');
    expect(
      deriveSettlementPaymentStatus({
        currencyCode: 'USD',
        approvedAmount: '100000',
        paidAmount: '100000',
      }),
    ).toBe('PAID');
  });
});
