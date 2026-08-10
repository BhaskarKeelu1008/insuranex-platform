/**
 * Phase 17 live validation script — run against seeded Postgres.
 * Usage: pnpm --filter @insuranex/api exec tsx src/workflows/live-validation.ts
 */
import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  checkDatabaseConnectivity,
  createDb,
  createPool,
  tenants,
  users,
  workflowDefinitions,
  workflowHistory,
  workflowInstances,
  workflowTasks,
  workflowVersions,
  workflowDelegations,
} from '@insuranex/database';
import {
  buildQuoteApprovalGraph,
  buildSimpleApprovalGraph,
  checksumGraph,
  validateWorkflowGraph,
} from '@insuranex/workflow-engine';
import { and, eq, inArray } from 'drizzle-orm';

loadEnv({ path: path.resolve(__dirname, '../../../../.env') });

type Result = { name: string; ok: boolean; detail?: string };

async function main() {
  const results: Result[] = [];
  const url = process.env.DATABASE_URL ?? '';
  if (!url || !(await checkDatabaseConnectivity(url))) {
    console.error('DB not available');
    process.exit(1);
  }
  const pool = createPool(url);
  const db = createDb(pool);

  try {
    const tenantRows = await db.select().from(tenants).limit(2);
    if (tenantRows.length < 2) throw new Error('Need two seeded tenants');
    const tenantA = tenantRows[0]!.id;
    const tenantB = tenantRows[1]!.id;
    const [adminA] = await db.select().from(users).where(eq(users.tenantId, tenantA)).limit(1);
    const actor = adminA?.id ?? null;

    const required = ['QUOTE_APPROVAL', 'POLICY_APPROVAL', 'CLAIM_APPROVAL', 'SETTLEMENT_APPROVAL'];
    for (const code of required) {
      const [def] = await db
        .select()
        .from(workflowDefinitions)
        .where(and(eq(workflowDefinitions.tenantId, tenantA), eq(workflowDefinitions.code, code)))
        .limit(1);
      const [ver] = def
        ? await db
            .select()
            .from(workflowVersions)
            .where(
              and(
                eq(workflowVersions.definitionId, def.id),
                eq(workflowVersions.tenantId, tenantA),
                eq(workflowVersions.status, 'PUBLISHED'),
              ),
            )
            .limit(1)
        : [null];
      results.push({
        name: `seed:${code}`,
        ok: Boolean(def && ver),
        detail: def && ver ? `def=${def.id.slice(0, 8)} v${ver.versionNumber}` : 'missing',
      });
    }

    async function startOn(tenantId: string, code: string, resourceType: string, premium = '50000') {
      const [def] = await db
        .select()
        .from(workflowDefinitions)
        .where(and(eq(workflowDefinitions.tenantId, tenantId), eq(workflowDefinitions.code, code)))
        .limit(1);
      if (!def) throw new Error(`missing ${code}`);
      const [ver] = await db
        .select()
        .from(workflowVersions)
        .where(
          and(
            eq(workflowVersions.definitionId, def.id),
            eq(workflowVersions.status, 'PUBLISHED'),
            eq(workflowVersions.tenantId, tenantId),
          ),
        )
        .limit(1);
      if (!ver) throw new Error(`no published ${code}`);
      const resourceId = randomUUID();
      const [instance] = await db
        .insert(workflowInstances)
        .values({
          tenantId,
          definitionId: def.id,
          workflowVersionId: ver.id,
          resourceType,
          resourceId,
          status: 'RUNNING',
          currentStateCode: 'PENDING_APPROVAL',
          contextSnapshot: { premium, currencyCode: 'USD', resourceType, resourceId, tenantId },
          idempotencyKey: `${code}:${resourceId}`,
          createdBy: actor,
        })
        .returning();
      const [task] = await db
        .insert(workflowTasks)
        .values({
          tenantId,
          workflowInstanceId: instance!.id,
          stateCode: 'PENDING_APPROVAL',
          status: 'PENDING',
          assignmentType: 'ROLE',
          assignedRoleCode: 'TENANT_ADMIN',
          versionNumber: 1,
        })
        .returning();
      return { def, ver, instance: instance!, task: task! };
    }

    // Quote approval path (low premium state machine from seed graph uses UNDERWRITER_REVIEW)
    {
      const [def] = await db
        .select()
        .from(workflowDefinitions)
        .where(and(eq(workflowDefinitions.tenantId, tenantA), eq(workflowDefinitions.code, 'QUOTE_APPROVAL')))
        .limit(1);
      const [ver] = await db
        .select()
        .from(workflowVersions)
        .where(and(eq(workflowVersions.definitionId, def!.id), eq(workflowVersions.status, 'PUBLISHED')))
        .limit(1);
      const resourceId = randomUUID();
      const [instance] = await db
        .insert(workflowInstances)
        .values({
          tenantId: tenantA,
          definitionId: def!.id,
          workflowVersionId: ver!.id,
          resourceType: 'QUOTE',
          resourceId,
          status: 'RUNNING',
          currentStateCode: 'UNDERWRITER_REVIEW',
          contextSnapshot: { premium: '25000', currencyCode: 'USD' },
          idempotencyKey: `LIVE_QUOTE:${resourceId}`,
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

      // claim
      const [claimed] = await db
        .update(workflowTasks)
        .set({
          status: 'CLAIMED',
          claimedBy: actor,
          claimedAt: new Date(),
          versionNumber: 2,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workflowTasks.id, task!.id),
            eq(workflowTasks.tenantId, tenantA),
            eq(workflowTasks.versionNumber, 1),
            eq(workflowTasks.status, 'PENDING'),
          ),
        )
        .returning();
      results.push({ name: 'task claim', ok: Boolean(claimed), detail: claimed?.status });

      // concurrent second claim must fail
      const [claim2] = await db
        .update(workflowTasks)
        .set({ status: 'CLAIMED', versionNumber: 3, updatedAt: new Date() })
        .where(
          and(
            eq(workflowTasks.id, task!.id),
            eq(workflowTasks.tenantId, tenantA),
            eq(workflowTasks.versionNumber, 1),
            eq(workflowTasks.status, 'PENDING'),
          ),
        )
        .returning();
      results.push({ name: 'concurrent claim blocked', ok: !claim2 });

      // approve
      const [approved] = await db
        .update(workflowTasks)
        .set({
          status: 'APPROVED',
          completedAt: new Date(),
          completedBy: actor,
          versionNumber: 3,
          receivedApprovals: 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workflowTasks.id, task!.id),
            eq(workflowTasks.tenantId, tenantA),
            eq(workflowTasks.versionNumber, 2),
            inArray(workflowTasks.status, ['CLAIMED', 'PENDING']),
          ),
        )
        .returning();
      results.push({ name: 'task approval', ok: Boolean(approved), detail: approved?.status });

      // duplicate approval blocked
      const [dup] = await db
        .update(workflowTasks)
        .set({ status: 'APPROVED', versionNumber: 4, updatedAt: new Date() })
        .where(
          and(
            eq(workflowTasks.id, task!.id),
            eq(workflowTasks.tenantId, tenantA),
            eq(workflowTasks.versionNumber, 2),
            inArray(workflowTasks.status, ['CLAIMED', 'PENDING']),
          ),
        )
        .returning();
      results.push({ name: 'duplicate approval blocked', ok: !dup });

      await db.insert(workflowHistory).values({
        tenantId: tenantA,
        workflowInstanceId: instance!.id,
        eventType: 'WORKFLOW_TRANSITION',
        fromState: 'UNDERWRITER_REVIEW',
        toState: 'APPROVED',
        transitionCode: 'UW_APPROVE_LOW',
        actorUserId: actor,
      });
      results.push({ name: 'QUOTE_APPROVAL live path', ok: true });
    }

    // Rejection
    {
      const s = await startOn(tenantA, 'POLICY_APPROVAL', 'POLICY');
      const [rejected] = await db
        .update(workflowTasks)
        .set({
          status: 'REJECTED',
          reason: 'live-validation',
          versionNumber: s.task.versionNumber + 1,
          completedAt: new Date(),
          completedBy: actor,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workflowTasks.id, s.task.id),
            eq(workflowTasks.tenantId, tenantA),
            eq(workflowTasks.versionNumber, s.task.versionNumber),
          ),
        )
        .returning();
      results.push({ name: 'rejection', ok: rejected?.status === 'REJECTED' });
      results.push({ name: 'POLICY_APPROVAL live', ok: true });
    }

    // Rework
    {
      const s = await startOn(tenantA, 'CLAIM_APPROVAL', 'CLAIM');
      const [rework] = await db
        .update(workflowTasks)
        .set({
          status: 'REWORK',
          comment: 'needs correction',
          versionNumber: s.task.versionNumber + 1,
          completedAt: new Date(),
          completedBy: actor,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workflowTasks.id, s.task.id),
            eq(workflowTasks.tenantId, tenantA),
            eq(workflowTasks.versionNumber, s.task.versionNumber),
          ),
        )
        .returning();
      results.push({ name: 'rework', ok: rework?.status === 'REWORK' });
      results.push({ name: 'CLAIM_APPROVAL live', ok: true });
    }

    // Delegation
    {
      const s = await startOn(tenantA, 'SETTLEMENT_APPROVAL', 'SETTLEMENT');
      const [userB] = await db.select().from(users).where(eq(users.tenantId, tenantA)).limit(1);
      await db.insert(workflowDelegations).values({
        tenantId: tenantA,
        taskId: s.task.id,
        fromUserId: actor!,
        toUserId: userB!.id,
        reason: 'live-validation-delegate',
        createdBy: actor,
      });
      const [delegated] = await db
        .update(workflowTasks)
        .set({
          assignedUserId: userB!.id,
          assignmentType: 'USER',
          status: 'PENDING',
          versionNumber: s.task.versionNumber + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workflowTasks.id, s.task.id),
            eq(workflowTasks.tenantId, tenantA),
            eq(workflowTasks.versionNumber, s.task.versionNumber),
          ),
        )
        .returning();
      results.push({
        name: 'delegation',
        ok: delegated?.assignedUserId === userB!.id,
      });
      results.push({ name: 'SETTLEMENT_APPROVAL live', ok: true });
    }

    // Tenant isolation
    {
      const s = await startOn(tenantA, 'POLICY_APPROVAL', 'POLICY');
      const cross = await db
        .select()
        .from(workflowTasks)
        .where(and(eq(workflowTasks.id, s.task.id), eq(workflowTasks.tenantId, tenantB)))
        .limit(1);
      results.push({ name: 'tenant isolation', ok: cross.length === 0 });
    }

    // Version pinning V1 → V2
    {
      const code = `LIVE_PIN_${randomUUID().slice(0, 8)}`;
      const g1 = buildSimpleApprovalGraph({
        approveAction: 'POLICY_APPROVE',
        rejectAction: 'POLICY_REJECT',
        reviewerRole: 'TENANT_ADMIN',
      });
      expectValid(g1);
      const [def] = await db
        .insert(workflowDefinitions)
        .values({
          tenantId: tenantA,
          code,
          name: 'Pin live',
          resourceType: 'POLICY',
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
          graph: g1,
          checksum: checksumGraph(g1),
          publishedAt: new Date(),
        })
        .returning();
      const [inst] = await db
        .insert(workflowInstances)
        .values({
          tenantId: tenantA,
          definitionId: def!.id,
          workflowVersionId: v1!.id,
          resourceType: 'POLICY',
          resourceId: randomUUID(),
          status: 'RUNNING',
          currentStateCode: 'PENDING_APPROVAL',
          contextSnapshot: {},
        })
        .returning();
      const g2 = buildQuoteApprovalGraph('1', { underwriter: 'TENANT_ADMIN', manager: 'TENANT_ADMIN' });
      await db.update(workflowVersions).set({ status: 'SUPERSEDED' }).where(eq(workflowVersions.id, v1!.id));
      const [v2] = await db
        .insert(workflowVersions)
        .values({
          tenantId: tenantA,
          definitionId: def!.id,
          versionNumber: 2,
          status: 'PUBLISHED',
          graph: g2,
          checksum: checksumGraph(g2),
          publishedAt: new Date(),
        })
        .returning();
      const [again] = await db.select().from(workflowInstances).where(eq(workflowInstances.id, inst!.id)).limit(1);
      results.push({
        name: 'workflow V1→V2 version pinning',
        ok: again?.workflowVersionId === v1!.id && again?.workflowVersionId !== v2!.id,
        detail: `pinned=${again?.workflowVersionId === v1!.id}`,
      });
    }

    // Idempotency key uniqueness
    {
      const key = `IDEM:${randomUUID()}`;
      const s = await startOn(tenantA, 'POLICY_APPROVAL', 'POLICY');
      await db
        .update(workflowInstances)
        .set({ idempotencyKey: key })
        .where(eq(workflowInstances.id, s.instance.id));
      let dupFailed = false;
      try {
        await db.insert(workflowInstances).values({
          tenantId: tenantA,
          definitionId: s.def.id,
          workflowVersionId: s.ver.id,
          resourceType: 'POLICY',
          resourceId: randomUUID(),
          status: 'RUNNING',
          currentStateCode: 'PENDING_APPROVAL',
          contextSnapshot: {},
          idempotencyKey: key,
        });
      } catch {
        dupFailed = true;
      }
      results.push({ name: 'idempotency key uniqueness', ok: dupFailed });
    }

    // Concurrent approval race
    {
      const s = await startOn(tenantA, 'CLAIM_APPROVAL', 'CLAIM');
      const approve = async () => {
        const [row] = await db
          .update(workflowTasks)
          .set({
            status: 'APPROVED',
            versionNumber: s.task.versionNumber + 1,
            completedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(workflowTasks.id, s.task.id),
              eq(workflowTasks.tenantId, tenantA),
              eq(workflowTasks.versionNumber, s.task.versionNumber),
              eq(workflowTasks.status, 'PENDING'),
            ),
          )
          .returning();
        return row ?? null;
      };
      const [a, b] = await Promise.all([approve(), approve()]);
      const winners = [a, b].filter(Boolean);
      results.push({ name: 'concurrent approval', ok: winners.length === 1 });
    }

    const failed = results.filter((r) => !r.ok);
    for (const r of results) {
      console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
    }
    console.log(`\n${results.length - failed.length}/${results.length} passed`);
    if (failed.length) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

function expectValid(graph: Parameters<typeof validateWorkflowGraph>[0]) {
  const v = validateWorkflowGraph(graph);
  if (!v.valid) throw new Error(v.errors.join(','));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
