/**
 * Phase 17 — seed published generic workflows per tenant.
 */
import {
  workflowDefinitions,
  workflowVersions,
  type Database,
} from '@insuranex/database';
import {
  buildQuoteApprovalGraph,
  buildSimpleApprovalGraph,
  checksumGraph,
  validateWorkflowGraph,
} from '@insuranex/workflow-engine';
import { and, eq } from 'drizzle-orm';

export async function seedTenantWorkflows(
  db: Database,
  tenantId: string,
  userId?: string | null,
  approverRoleCode = 'TENANT_ADMIN',
) {
  await seedPublishedWorkflow(db, {
    tenantId,
    userId,
    code: 'QUOTE_APPROVAL',
    name: 'Quote Approval',
    resourceType: 'QUOTE',
    graph: buildQuoteApprovalGraph('100000', {
      underwriter: approverRoleCode,
      manager: approverRoleCode,
    }),
  });

  await seedPublishedWorkflow(db, {
    tenantId,
    userId,
    code: 'POLICY_APPROVAL',
    name: 'Policy Approval',
    resourceType: 'POLICY',
    graph: buildSimpleApprovalGraph({
      approveAction: 'POLICY_APPROVE',
      rejectAction: 'POLICY_REJECT',
      reviewerRole: approverRoleCode,
    }),
  });

  await seedPublishedWorkflow(db, {
    tenantId,
    userId,
    code: 'CLAIM_APPROVAL',
    name: 'Claim Approval',
    resourceType: 'CLAIM',
    graph: buildSimpleApprovalGraph({
      approveAction: 'CLAIM_APPROVE',
      rejectAction: 'CLAIM_REJECT',
      reviewerRole: approverRoleCode,
    }),
  });

  await seedPublishedWorkflow(db, {
    tenantId,
    userId,
    code: 'SETTLEMENT_APPROVAL',
    name: 'Settlement Approval',
    resourceType: 'SETTLEMENT',
    graph: buildSimpleApprovalGraph({
      approveAction: 'SETTLEMENT_APPROVE',
      rejectAction: 'SETTLEMENT_REJECT',
      reviewerRole: approverRoleCode,
    }),
  });
}

async function seedPublishedWorkflow(
  db: Database,
  args: {
    tenantId: string;
    userId?: string | null;
    code: string;
    name: string;
    resourceType: string;
    graph: ReturnType<typeof buildQuoteApprovalGraph>;
  },
) {
  const [existing] = await db
    .select()
    .from(workflowDefinitions)
    .where(and(eq(workflowDefinitions.tenantId, args.tenantId), eq(workflowDefinitions.code, args.code)))
    .limit(1);
  if (existing) return;

  const validation = validateWorkflowGraph(args.graph);
  if (!validation.valid) {
    throw new Error(`Invalid seed workflow ${args.code}: ${validation.errors.join(',')}`);
  }

  const [definition] = await db
    .insert(workflowDefinitions)
    .values({
      tenantId: args.tenantId,
      code: args.code,
      name: args.name,
      resourceType: args.resourceType,
      status: 'PUBLISHED',
      isSystem: true,
      currentVersionNumber: 1,
      createdBy: args.userId ?? null,
      updatedBy: args.userId ?? null,
    })
    .returning();

  await db.insert(workflowVersions).values({
    tenantId: args.tenantId,
    definitionId: definition!.id,
    versionNumber: 1,
    status: 'PUBLISHED',
    label: 'v1',
    graph: args.graph,
    checksum: checksumGraph(args.graph),
    publishedAt: new Date(),
    publishedBy: args.userId ?? null,
    createdBy: args.userId ?? null,
  });
}
