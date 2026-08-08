import { describe, expect, it } from 'vitest';

import { can, permissionCode, unionPermissions } from './can';

describe('authorization can()', () => {
  const subject = {
    userId: 'u1',
    tenantId: 't1',
    permissions: ['USER:VIEW', 'USER:CREATE'],
  };

  it('allows when permission present', () => {
    const result = can(subject, 'USER', 'VIEW');
    expect(result.decision).toBe('ALLOW');
    expect(result.permission).toBe('USER:VIEW');
  });

  it('denies when permission missing', () => {
    const result = can(subject, 'USER', 'DELETE');
    expect(result.decision).toBe('DENY');
  });

  it('builds permission codes', () => {
    expect(permissionCode('role', 'edit')).toBe('ROLE:EDIT');
  });

  it('unions role permissions', () => {
    expect(unionPermissions(['A:1'], ['A:1', 'B:2'])).toEqual(['A:1', 'B:2']);
  });
});
