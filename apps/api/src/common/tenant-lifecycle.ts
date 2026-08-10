import { canTenantTransact } from '@insuranex/tenant-engine';
import { tenants, type Database } from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { eq } from 'drizzle-orm';

/**
 * Phase 19 gap closure — transaction gate.
 * Blocks quote / policy / claim creation while a tenant is not ACTIVE
 * (e.g. PROVISIONING, SUSPENDED, DEACTIVATED, INACTIVE).
 */
export async function assertTenantCanTransact(db: Database, tenantId: string): Promise<void> {
  const [tenant] = await db
    .select({ status: tenants.status })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!tenant) {
    throw new AppError('NOT_FOUND', 'Tenant not found', 404);
  }
  if (!canTenantTransact(tenant.status)) {
    throw new AppError(
      'TENANT_NOT_ACTIVE',
      'Tenant is not active — transactions are not permitted',
      403,
      { status: tenant.status },
    );
  }
}
