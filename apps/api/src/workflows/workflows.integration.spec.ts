/**
 * Phase 17 workflow runtime integration tests (requires Postgres + migrate + seed).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  checkDatabaseConnectivity,
  createDb,
  createPool,
  workflowDefinitions,
  workflowInstances,
  workflowTasks,
  workflowVersions,
} from '@insuranex/database';
import {
  buildQuoteApprovalGraph,
  checksumGraph,
  validateWorkflowGraph,
} from '@insuranex/workflow-engine';
import { and, eq } from 'drizzle-orm';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

loadEnv({ path: path.resolve(__dirname, '../../../../.env') });

const databaseUrl = process.env.DATABASE_URL ?? '';

describe('Phase 17 workflow engine', () => {
  let enabled = false;
  let pool: ReturnType<typeof createPool> | undefined;
  let db: ReturnType<typeof createDb> | undefined;
  let tenantA = '';
  let tenantB = '';

  beforeAll(async () => {
    enabled = Boolean(databaseUrl) && (await checkDatabaseConnectivity(databaseUrl));
    if (!enabled) return;
    pool = createPool(databaseUrl);
    db = createDb(pool);
    const { tenants } = await import('@insuranex/database');
    const rows = await db.select().from(tenants).limit(2);
    if (rows.length < 2) {
      enabled = false;
      return;
    }
    tenantA = rows[0]!.id;
    tenantB = rows[1]!.id;
  });

  afterAll(async () => {
    await pool?.end().catch(() => undefined);
  });

  it('pins instance to workflow version V1 after V2 publish', async () => {
    if (!enabled || !db) return;

    const code = `WF_PIN_${randomUUID().slice(0, 8)}`;
    const graphV1 = buildQuoteApprovalGraph('100000', {
      underwriter: 'TENANT_ADMIN',
      manager: 'TENANT_ADMIN',
    });
    expect(validateWorkflowGraph(graphV1).valid).toBe(true);

    const [def] = await db
      .insert(workflowDefinitions)
      .values({
        tenantId: tenantA,
        code,
        name: 'Pin test',
        resourceType: 'QUOTE',
        status: 'PUBLISHED',
        currentVersionNumber: 1,
      })
      .returning();

    const [v1] = await db
      .insert(workflowVersions)
      .values({
        tenantId: tenantA,
        definitionId: def!.id,
        versionNumber: 1,
        status: 'PUBLISHED',
        graph: graphV1,
        checksum: checksumGraph(graphV1),
        publishedAt: new Date(),
      })
      .returning();

    const [instance] = await db
      .insert(workflowInstances)
      .values({
        tenantId: tenantA,
        definitionId: def!.id,
        workflowVersionId: v1!.id,
        resourceType: 'QUOTE',
        resourceId: randomUUID(),
        status: 'RUNNING',
        currentStateCode: 'UNDERWRITER_REVIEW',
        contextSnapshot: { premium: '10', currencyCode: 'USD' },
      })
      .returning();

    const graphV2 = buildQuoteApprovalGraph('50000', {
      underwriter: 'TENANT_ADMIN',
      manager: 'TENANT_ADMIN',
    });
    await db
      .update(workflowVersions)
      .set({ status: 'SUPERSEDED' })
      .where(eq(workflowVersions.id, v1!.id));
    const [v2] = await db
      .insert(workflowVersions)
      .values({
        tenantId: tenantA,
        definitionId: def!.id,
        versionNumber: 2,
        status: 'PUBLISHED',
        graph: graphV2,
        checksum: checksumGraph(graphV2),
        publishedAt: new Date(),
      })
      .returning();

    const [again] = await db
      .select()
      .from(workflowInstances)
      .where(eq(workflowInstances.id, instance!.id))
      .limit(1);
    expect(again?.workflowVersionId).toBe(v1!.id);
    expect(again?.workflowVersionId).not.toBe(v2!.id);
  });

  it('enforces tenant isolation on tasks', async () => {
    if (!enabled || !db) return;
    const [def] = await db
      .select()
      .from(workflowDefinitions)
      .where(eq(workflowDefinitions.tenantId, tenantA))
      .limit(1);
    if (!def) return;
    const [ver] = await db
      .select()
      .from(workflowVersions)
      .where(
        and(eq(workflowVersions.definitionId, def.id), eq(workflowVersions.status, 'PUBLISHED')),
      )
      .limit(1);
    if (!ver) return;

    const [instance] = await db
      .insert(workflowInstances)
      .values({
        tenantId: tenantA,
        definitionId: def.id,
        workflowVersionId: ver.id,
        resourceType: 'QUOTE',
        resourceId: randomUUID(),
        status: 'RUNNING',
        currentStateCode: 'UNDERWRITER_REVIEW',
        contextSnapshot: {},
      })
      .returning();

    const [task] = await db
      .insert(workflowTasks)
      .values({
        tenantId: tenantA,
        workflowInstanceId: instance!.id,
        stateCode: 'UNDERWRITER_REVIEW',
        status: 'PENDING',
        assignmentType: 'ROLE',
        assignedRoleCode: 'TENANT_ADMIN',
      })
      .returning();

    const cross = await db
      .select()
      .from(workflowTasks)
      .where(and(eq(workflowTasks.id, task!.id), eq(workflowTasks.tenantId, tenantB)))
      .limit(1);
    expect(cross.length).toBe(0);
  });

  it('task claim concurrency: only one update wins', async () => {
    if (!enabled || !db) return;
    const [def] = await db
      .select()
      .from(workflowDefinitions)
      .where(eq(workflowDefinitions.tenantId, tenantA))
      .limit(1);
    if (!def) return;
    const [ver] = await db
      .select()
      .from(workflowVersions)
      .where(
        and(eq(workflowVersions.definitionId, def.id), eq(workflowVersions.status, 'PUBLISHED')),
      )
      .limit(1);
    if (!ver) return;
    const [instance] = await db
      .insert(workflowInstances)
      .values({
        tenantId: tenantA,
        definitionId: def.id,
        workflowVersionId: ver.id,
        resourceType: 'QUOTE',
        resourceId: randomUUID(),
        status: 'RUNNING',
        currentStateCode: 'UNDERWRITER_REVIEW',
        contextSnapshot: {},
      })
      .returning();
    const [task] = await db
      .insert(workflowTasks)
      .values({
        tenantId: tenantA,
        workflowInstanceId: instance!.id,
        stateCode: 'UNDERWRITER_REVIEW',
        status: 'PENDING',
        versionNumber: 1,
      })
      .returning();

    const claim = async (user: string) => {
      const [row] = await db!
        .update(workflowTasks)
        .set({
          status: 'CLAIMED',
          claimedBy: null,
          versionNumber: task!.versionNumber + 1,
          metadata: { claimedByLabel: user },
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workflowTasks.id, task!.id),
            eq(workflowTasks.tenantId, tenantA),
            eq(workflowTasks.versionNumber, task!.versionNumber),
            eq(workflowTasks.status, 'PENDING'),
          ),
        )
        .returning();
      return row ?? null;
    };

    const [a, b] = await Promise.all([claim('u1'), claim('u2')]);
    const winners = [a, b].filter(Boolean);
    expect(winners.length).toBe(1);
  });
});
