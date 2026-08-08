import { describe, expect, it } from 'vitest';
import {
  assertConfigStatusTransition,
  canTransitionConfigStatus,
  isPublishedLocked,
  validateConfigurationDraft,
} from '@insuranex/config-engine';

describe('Phase 3 configuration flows', () => {
  it('supports create → validate → publish lifecycle transitions', () => {
    expect(canTransitionConfigStatus('DRAFT', 'VALIDATED')).toBe(true);
    expect(canTransitionConfigStatus('VALIDATED', 'UAT')).toBe(true);
    expect(canTransitionConfigStatus('UAT', 'APPROVED')).toBe(true);
    expect(canTransitionConfigStatus('APPROVED', 'PUBLISHED')).toBe(true);
    expect(() => assertConfigStatusTransition('PUBLISHED', 'DRAFT')).toThrow();
  });

  it('locks published versions against overwrite', () => {
    expect(isPublishedLocked('PUBLISHED')).toBe(true);
  });

  it('validates example.customer.name FIELD definition', () => {
    const result = validateConfigurationDraft({
      code: 'example.customer.name',
      name: 'Customer Name',
      scope: 'TENANT',
      componentType: 'FIELD',
      status: 'DRAFT',
      payload: {
        technicalType: 'TEXT',
        semanticType: 'PERSON_NAME',
      },
    });
    expect(result.valid).toBe(true);
  });

  it('rejects invalid field codes', () => {
    const result = validateConfigurationDraft({
      code: 'Bad Code',
      name: 'X',
      scope: 'TENANT',
      componentType: 'GENERIC',
      status: 'DRAFT',
    });
    expect(result.valid).toBe(false);
  });
});
