import { describe, expect, it } from 'vitest';
import { AppError } from '@insuranex/shared';
import { can, permissionCode } from '@insuranex/authorization';

describe('Phase 2 security primitives', () => {
  it('denies missing USER:DELETE', () => {
    const result = can(
      { userId: 'u', tenantId: 't', permissions: ['USER:VIEW', 'USER:CREATE', 'USER:EDIT'] },
      'USER',
      'DELETE',
    );
    expect(result.decision).toBe('DENY');
    expect(result.permission).toBe(permissionCode('USER', 'DELETE'));
  });

  it('allows USER:CREATE when granted', () => {
    const result = can(
      { userId: 'u', tenantId: 't', permissions: ['USER:CREATE'] },
      'USER',
      'CREATE',
    );
    expect(result.decision).toBe('ALLOW');
  });

  it('AppError carries status without leaking secrets', () => {
    const error = new AppError('INVALID_CREDENTIALS', 'Invalid credentials', 401);
    expect(error.message).toBe('Invalid credentials');
    expect(error.message.toLowerCase()).not.toContain('password');
    expect(error.statusCode).toBe(401);
  });
});
