import { describe, expect, it } from 'vitest';

import { canTransitionConfigStatus, isPublishedLocked } from './types';
import { detectDependencyCycle, validateConfigurationDraft } from './validation';
import { resolveInheritedValue } from './inheritance';

describe('config-engine lifecycle', () => {
  it('allows DRAFT → VALIDATED', () => {
    expect(canTransitionConfigStatus('DRAFT', 'VALIDATED')).toBe(true);
  });

  it('locks published statuses', () => {
    expect(isPublishedLocked('PUBLISHED')).toBe(true);
    expect(isPublishedLocked('DRAFT')).toBe(false);
  });

  it('validates field draft payload', () => {
    const result = validateConfigurationDraft({
      code: 'example.customer.name',
      name: 'Customer Name',
      scope: 'TENANT',
      componentType: 'FIELD',
      status: 'DRAFT',
      payload: { technicalType: 'TEXT', semanticType: 'PERSON_NAME' },
    });
    expect(result.valid).toBe(true);
  });

  it('detects dependency cycles', () => {
    expect(
      detectDependencyCycle(
        [
          { fromId: 'a', toId: 'b' },
          { fromId: 'b', toId: 'a' },
        ],
        'a',
      ),
    ).toBe(true);
  });

  it('resolves inheritance override', () => {
    const result = resolveInheritedValue('local', 'parent', 'parent-id');
    expect(result.source).toBe('OVERRIDE');
    expect(result.value).toBe('local');
  });
});
