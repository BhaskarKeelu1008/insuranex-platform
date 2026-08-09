import { describe, expect, it } from 'vitest';
import {
  applyChangesInMemory,
  assertOptimisticConcurrency,
  buildExecutionKey,
  canTransitionTransactionStatus,
} from '@insuranex/policy-transaction-engine';

describe('Phase 8 policy transaction helpers', () => {
  it('supports Motor/Property/Drone change application identically', () => {
    for (const field of ['vehicle.registrationNumber', 'property.address', 'drone.serialNumber']) {
      const applied = applyChangesInMemory({
        fieldValues: { [field]: 'OLD', 'risk.sumInsured': 1000 },
        selectedCoverCodes: ['OWN_DAMAGE'],
        changes: [{ fieldKey: field, op: 'UPDATE', oldValue: 'OLD', newValue: 'NEW' }],
      });
      expect(applied.fieldValues[field]).toBe('NEW');
    }
  });

  it('guards concurrency and execution keys', () => {
    expect(buildExecutionKey('p1', 't1')).toBe('p1:t1');
    expect(() =>
      assertOptimisticConcurrency({ basePolicyVersionNumber: 1, currentPolicyVersionNumber: 2 }),
    ).toThrow('POLICY_VERSION_CHANGED');
    expect(canTransitionTransactionStatus('APPROVED', 'EXECUTED')).toBe(true);
  });
});
