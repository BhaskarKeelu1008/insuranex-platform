import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import {
  assertConfigStatusTransition,
  isMutableConfigStatus,
  isPublishedLocked,
  type ConfigStatus,
} from '@insuranex/config-engine';
import {
  WorkflowActionDispatcher,
  buildQuoteApprovalGraph,
  checksumGraph,
  createNoopNotificationEmitter,
  defaultAssignmentResolver,
  findOutgoingTransitions,
  getState,
  isEndState,
  parseWorkflowGraph,
  planParallelApprovals,
  resolveTaskDueAt,
  selectTransition,
  validateWorkflowGraph,
  parallelGroupSatisfied,
  type WorkflowContext,
  type WorkflowGraph,
  type WorkflowNotificationEmitter,
} from '@insuranex/workflow-engine';
import {
  claims,
  quoteApprovals,
  quotes,
  settlementVersions,
  workflowAssignments,
  workflowDefinitions,
  workflowDelegations,
  workflowHistory,
  workflowInstances,
  workflowTaskHistory,
  workflowTasks,
  workflowVersions,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { buildPageMeta, parsePageParams } from '../common/pagination';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import type {
  CloneWorkflowDto,
  CreateWorkflowDto,
  CreateWorkflowVersionDto,
  DelegateTaskDto,
  PreviewWorkflowDto,
  StartWorkflowDto,
  TransitionCommentDto,
  UpdateWorkflowDto,
  UpdateWorkflowVersionDto,
} from './workflows.dto';

@Injectable()
export class WorkflowsService implements OnModuleInit {
  readonly actions = new WorkflowActionDispatcher();
  private notify: WorkflowNotificationEmitter = createNoopNotificationEmitter();

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    this.registerDefaultBusinessActions();
  }

  setNotificationEmitter(emitter: WorkflowNotificationEmitter) {
    this.notify = emitter;
  }

  // ── Definitions ───────────────────────────────────────────

  async listDefinitions(resourceType?: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const where = resourceType
      ? and(eq(workflowDefinitions.tenantId, tenantId), eq(workflowDefinitions.resourceType, resourceType))
      : eq(workflowDefinitions.tenantId, tenantId);
    const items = await this.db
      .select()
      .from(workflowDefinitions)
      .where(where)
      .orderBy(asc(workflowDefinitions.code));
    return { items };
  }

  async createDefinition(dto: CreateWorkflowDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .insert(workflowDefinitions)
      .values({
        tenantId,
        code: dto.code,
        name: dto.name,
        description: dto.description ?? null,
        resourceType: dto.resourceType,
        status: 'DRAFT',
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'WORKFLOW',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { code: dto.code },
    });
    return row!;
  }

  async getDefinition(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const def = await this.requireDefinition(tenantId, id);
    const versions = await this.db
      .select()
      .from(workflowVersions)
      .where(and(eq(workflowVersions.definitionId, id), eq(workflowVersions.tenantId, tenantId)))
      .orderBy(desc(workflowVersions.versionNumber));
    return { definition: def, versions };
  }

  async updateDefinition(id: string, dto: UpdateWorkflowDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const def = await this.requireDefinition(tenantId, id);
    if (def.isSystem) throw new AppError('FORBIDDEN', 'System workflows cannot be edited; clone instead', 403);
    const [row] = await this.db
      .update(workflowDefinitions)
      .set({
        name: dto.name ?? def.name,
        description: dto.description === undefined ? def.description : dto.description,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(workflowDefinitions.id, id), eq(workflowDefinitions.tenantId, tenantId)))
      .returning();
    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'WORKFLOW',
      resourceId: id,
      result: 'SUCCESS',
    });
    return row!;
  }

  async cloneDefinition(id: string, dto: CloneWorkflowDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const source = await this.requireDefinition(tenantId, id);
    const [published] = await this.db
      .select()
      .from(workflowVersions)
      .where(
        and(
          eq(workflowVersions.definitionId, id),
          eq(workflowVersions.tenantId, tenantId),
          eq(workflowVersions.status, 'PUBLISHED'),
        ),
      )
      .orderBy(desc(workflowVersions.versionNumber))
      .limit(1);

    const [cloned] = await this.db
      .insert(workflowDefinitions)
      .values({
        tenantId,
        code: dto.code,
        name: dto.name,
        description: source.description,
        resourceType: source.resourceType,
        status: 'DRAFT',
        isSystem: false,
        clonedFromId: source.id,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();

    if (published) {
      await this.db.insert(workflowVersions).values({
        tenantId,
        definitionId: cloned!.id,
        versionNumber: 1,
        status: 'DRAFT',
        label: `Cloned from ${source.code} v${published.versionNumber}`,
        graph: published.graph,
        checksum: published.checksum,
        createdBy: userId,
      });
      await this.db
        .update(workflowDefinitions)
        .set({ currentVersionNumber: 1, updatedAt: new Date() })
        .where(eq(workflowDefinitions.id, cloned!.id));
    }

    await this.audit.write({
      action: 'CREATE',
      resourceType: 'WORKFLOW',
      resourceId: cloned!.id,
      result: 'SUCCESS',
      metadata: { clonedFrom: id },
    });
    return cloned!;
  }

  // ── Versions ──────────────────────────────────────────────

  async createVersion(definitionId: string, dto: CreateWorkflowVersionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const def = await this.requireDefinition(tenantId, definitionId);
    const graph = dto.graph as WorkflowGraph;
    const validation = validateWorkflowGraph(graph);
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.errors.join('; '), 400);
    }
    const next = def.currentVersionNumber + 1;
    const [version] = await this.db
      .insert(workflowVersions)
      .values({
        tenantId,
        definitionId,
        versionNumber: next,
        status: 'DRAFT',
        label: dto.label ?? null,
        graph,
        checksum: checksumGraph(graph),
        createdBy: userId,
      })
      .returning();
    await this.db
      .update(workflowDefinitions)
      .set({ currentVersionNumber: next, updatedBy: userId, updatedAt: new Date() })
      .where(and(eq(workflowDefinitions.id, definitionId), eq(workflowDefinitions.tenantId, tenantId)));
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'WORKFLOW_VERSION',
      resourceId: version!.id,
      result: 'SUCCESS',
      metadata: { definitionId, versionNumber: next },
    });
    return version!;
  }

  async updateVersion(definitionId: string, versionId: string, dto: UpdateWorkflowVersionDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const version = await this.requireVersion(tenantId, definitionId, versionId);
    if (!isMutableConfigStatus(version.status as ConfigStatus)) {
      throw new AppError('CONFLICT', 'Only DRAFT/VALIDATED versions can be edited', 409);
    }
    let graph = version.graph as WorkflowGraph;
    if (dto.graph) {
      graph = dto.graph as WorkflowGraph;
      const validation = validateWorkflowGraph(graph);
      if (!validation.valid) {
        throw new AppError('VALIDATION_ERROR', validation.errors.join('; '), 400);
      }
    }
    const [row] = await this.db
      .update(workflowVersions)
      .set({
        label: dto.label === undefined ? version.label : dto.label,
        graph,
        checksum: checksumGraph(graph),
        updatedAt: new Date(),
      })
      .where(and(eq(workflowVersions.id, versionId), eq(workflowVersions.tenantId, tenantId)))
      .returning();
    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'WORKFLOW_VERSION',
      resourceId: versionId,
      result: 'SUCCESS',
      metadata: { actor: userId },
    });
    return row!;
  }

  async validateVersion(definitionId: string, versionId: string) {
    return this.transitionVersion(definitionId, versionId, 'VALIDATED', 'VALIDATE');
  }
  async submitVersion(definitionId: string, versionId: string) {
    return this.transitionVersion(definitionId, versionId, 'UAT', 'SUBMIT');
  }
  async approveVersion(definitionId: string, versionId: string) {
    return this.transitionVersion(definitionId, versionId, 'APPROVED', 'APPROVE');
  }

  async publishVersion(definitionId: string, versionId: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const version = await this.requireVersion(tenantId, definitionId, versionId);
    assertConfigStatusTransition(version.status as ConfigStatus, 'PUBLISHED');
    const graph = parseWorkflowGraph(version.graph);
    if (!graph) throw new AppError('VALIDATION_ERROR', 'Invalid workflow graph', 400);
    const validation = validateWorkflowGraph(graph);
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.errors.join('; '), 400);
    }

    const published = await this.db.transaction(async (tx) => {
      await tx
        .update(workflowVersions)
        .set({ status: 'SUPERSEDED', updatedAt: new Date() })
        .where(
          and(
            eq(workflowVersions.definitionId, definitionId),
            eq(workflowVersions.tenantId, tenantId),
            eq(workflowVersions.status, 'PUBLISHED'),
          ),
        );
      const [row] = await tx
        .update(workflowVersions)
        .set({
          status: 'PUBLISHED',
          publishedAt: new Date(),
          publishedBy: userId,
          checksum: checksumGraph(graph),
          updatedAt: new Date(),
        })
        .where(and(eq(workflowVersions.id, versionId), eq(workflowVersions.tenantId, tenantId)))
        .returning();
      await tx
        .update(workflowDefinitions)
        .set({ status: 'PUBLISHED', updatedBy: userId, updatedAt: new Date() })
        .where(and(eq(workflowDefinitions.id, definitionId), eq(workflowDefinitions.tenantId, tenantId)));
      return row!;
    });

    await this.audit.write({
      action: 'PUBLISH',
      resourceType: 'WORKFLOW_VERSION',
      resourceId: versionId,
      result: 'SUCCESS',
    });
    return published;
  }

  async preview(definitionId: string, versionId: string | null, dto: PreviewWorkflowDto) {
    const { tenantId } = RequestContext.requirePrincipal();
    let graph: WorkflowGraph | null = dto.graph as WorkflowGraph | null;
    if (!graph && versionId) {
      const version = await this.requireVersion(tenantId, definitionId, versionId);
      graph = parseWorkflowGraph(version.graph);
    }
    if (!graph) throw new AppError('VALIDATION_ERROR', 'Graph required for preview', 400);
    const validation = validateWorkflowGraph(graph);
    const context = {
      resourceType: 'PREVIEW',
      resourceId: '00000000-0000-0000-0000-000000000000',
      tenantId,
      premium: '50000',
      currencyCode: 'USD',
      ...(dto.context ?? {}),
    } as WorkflowContext;

    const path: Array<{ state: string; transition?: string }> = [{ state: graph.startStateCode }];
    let current = graph.startStateCode;
    const guard = new Set<string>();
    while (!isEndState(graph, current) && !guard.has(current)) {
      guard.add(current);
      const outgoing = findOutgoingTransitions(graph, current);
      const selected = selectTransition(outgoing, context);
      if (!selected) break;
      current = selected.toState;
      path.push({ state: current, transition: selected.code });
    }

    return {
      validation,
      samplePath: path,
      checksum: checksumGraph(graph),
      context,
    };
  }

  // ── Runtime: start / instances ────────────────────────────

  async startWorkflow(dto: StartWorkflowDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    if (dto.idempotencyKey) {
      const [existing] = await this.db
        .select()
        .from(workflowInstances)
        .where(
          and(
            eq(workflowInstances.tenantId, tenantId),
            eq(workflowInstances.idempotencyKey, dto.idempotencyKey),
          ),
        )
        .limit(1);
      if (existing) return { instance: existing, idempotent: true };
    }

    const resolved = await this.resolvePublishedVersion({
      tenantId,
      workflowCode: dto.workflowCode,
      resourceType: dto.resourceType,
      productId: dto.productId,
      lobId: dto.lobId,
    });
    if (!resolved) throw new AppError('NOT_FOUND', 'No published workflow for code', 404);

    const graph = parseWorkflowGraph(resolved.version.graph);
    if (!graph) throw new AppError('VALIDATION_ERROR', 'Published workflow graph invalid', 400);

    const context: WorkflowContext = {
      resourceType: dto.resourceType,
      resourceId: dto.resourceId,
      tenantId,
      ...(dto.context ?? {}),
    };

    const [instance] = await this.db
      .insert(workflowInstances)
      .values({
        tenantId,
        definitionId: resolved.definition.id,
        workflowVersionId: resolved.version.id,
        resourceType: dto.resourceType,
        resourceId: dto.resourceId,
        status: 'RUNNING',
        currentStateCode: graph.startStateCode,
        contextSnapshot: context,
        idempotencyKey: dto.idempotencyKey ?? null,
        createdBy: userId,
      })
      .returning();

    await this.appendHistory({
      tenantId,
      instanceId: instance!.id,
      eventType: 'WORKFLOW_STARTED',
      toState: graph.startStateCode,
      actorUserId: userId,
    });

    await this.audit.write({
      action: 'START',
      resourceType: 'WORKFLOW_INSTANCE',
      resourceId: instance!.id,
      result: 'SUCCESS',
      metadata: {
        workflowVersionId: resolved.version.id,
        resourceType: dto.resourceType,
        resourceId: dto.resourceId,
      },
    });

    // Auto-advance from START via submit transition
    const advanced = await this.applyTransitionInternal({
      tenantId,
      userId,
      instanceId: instance!.id,
      preferredTransitionCode: undefined,
      comment: null,
      reason: null,
      expectedVersion: 1,
    });

    return { instance: advanced.instance, tasks: advanced.tasks, idempotent: false };
  }

  async listInstances(query?: {
    page?: string | number;
    pageSize?: string | number;
    status?: string;
    resourceType?: string;
  }) {
    const { tenantId } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const filters = [eq(workflowInstances.tenantId, tenantId)];
    if (query?.status) filters.push(eq(workflowInstances.status, query.status as never));
    if (query?.resourceType) filters.push(eq(workflowInstances.resourceType, query.resourceType));
    const where = and(...filters);
    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(workflowInstances)
      .where(where);
    const items = await this.db
      .select()
      .from(workflowInstances)
      .where(where)
      .orderBy(desc(workflowInstances.startedAt))
      .limit(pageSize)
      .offset(offset);
    return { items, meta: buildPageMeta(page, pageSize, countRow?.total ?? 0) };
  }

  async getInstance(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const instance = await this.requireInstance(tenantId, id);
    const [version] = await this.db
      .select()
      .from(workflowVersions)
      .where(and(eq(workflowVersions.id, instance.workflowVersionId), eq(workflowVersions.tenantId, tenantId)))
      .limit(1);
    const tasks = await this.db
      .select()
      .from(workflowTasks)
      .where(and(eq(workflowTasks.workflowInstanceId, id), eq(workflowTasks.tenantId, tenantId)))
      .orderBy(desc(workflowTasks.createdAt));
    const history = await this.db
      .select()
      .from(workflowHistory)
      .where(and(eq(workflowHistory.workflowInstanceId, id), eq(workflowHistory.tenantId, tenantId)))
      .orderBy(asc(workflowHistory.createdAt));
    return { instance, version, tasks, history };
  }

  async cancelInstance(id: string, dto: TransitionCommentDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const instance = await this.requireInstance(tenantId, id);
    if (instance.status !== 'RUNNING') {
      throw new AppError('CONFLICT', 'Only running workflows can be cancelled', 409);
    }
    const [updated] = await this.db
      .update(workflowInstances)
      .set({
        status: 'CANCELLED',
        completedAt: new Date(),
        versionNumber: instance.versionNumber + 1,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(workflowInstances.id, id),
          eq(workflowInstances.tenantId, tenantId),
          eq(workflowInstances.versionNumber, instance.versionNumber),
        ),
      )
      .returning();
    if (!updated) throw new AppError('CONFLICT', 'Workflow instance changed', 409);

    await this.db
      .update(workflowTasks)
      .set({ status: 'CANCELLED', updatedAt: new Date() })
      .where(
        and(
          eq(workflowTasks.workflowInstanceId, id),
          eq(workflowTasks.tenantId, tenantId),
          inArray(workflowTasks.status, ['PENDING', 'CLAIMED', 'IN_PROGRESS']),
        ),
      );

    await this.appendHistory({
      tenantId,
      instanceId: id,
      eventType: 'WORKFLOW_CANCELLED',
      fromState: instance.currentStateCode,
      actorUserId: userId,
      comment: dto.comment,
      reason: dto.reason,
    });
    await this.audit.write({
      action: 'CANCEL',
      resourceType: 'WORKFLOW_INSTANCE',
      resourceId: id,
      result: 'SUCCESS',
    });
    void this.notify({
      type: 'WorkflowCancelled',
      tenantId,
      workflowInstanceId: id,
      resourceType: instance.resourceType,
      resourceId: instance.resourceId,
    });
    return updated;
  }

  // ── Tasks ─────────────────────────────────────────────────

  async listTasks(query?: {
    page?: string | number;
    pageSize?: string | number;
    status?: string;
    mine?: string;
  }) {
    const { tenantId, userId, permissions, roles } = RequestContext.requirePrincipal();
    const { page, pageSize, offset } = parsePageParams(query ?? {});
    const filters = [eq(workflowTasks.tenantId, tenantId)];
    if (query?.status) filters.push(eq(workflowTasks.status, query.status as never));

    if (query?.mine === 'true') {
      const roleCodes = roles ?? [];
      filters.push(
        or(
          eq(workflowTasks.assignedUserId, userId),
          eq(workflowTasks.claimedBy, userId),
          roleCodes.length
            ? inArray(workflowTasks.assignedRoleCode, roleCodes)
            : sql`false`,
        )!,
      );
    }

    const where = and(...filters);
    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(workflowTasks)
      .where(where);
    const items = await this.db
      .select()
      .from(workflowTasks)
      .where(where)
      .orderBy(asc(workflowTasks.dueAt), desc(workflowTasks.createdAt))
      .limit(pageSize)
      .offset(offset);

    // Filter inbox to tasks user can act on (assignment or claim)
    const visible =
      query?.mine === 'true'
        ? items.filter((t) => this.canActOnTask(t, userId, permissions, roles ?? []))
        : items;

    return { items: visible, meta: buildPageMeta(page, pageSize, countRow?.total ?? 0) };
  }

  async getTask(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const task = await this.requireTask(tenantId, id);
    const history = await this.db
      .select()
      .from(workflowTaskHistory)
      .where(and(eq(workflowTaskHistory.taskId, id), eq(workflowTaskHistory.tenantId, tenantId)))
      .orderBy(asc(workflowTaskHistory.createdAt));
    return { task, history };
  }

  async claimTask(id: string) {
    const { tenantId, userId, permissions, roles } = RequestContext.requirePrincipal();
    const task = await this.requireTask(tenantId, id);
    if (!['PENDING', 'ESCALATED'].includes(task.status)) {
      throw new AppError('CONFLICT', 'Task cannot be claimed in current status', 409);
    }
    if (!this.canActOnTask(task, userId, permissions, roles ?? [])) {
      throw new AppError('FORBIDDEN', 'Not authorized to claim this task', 403);
    }
    const [updated] = await this.db
      .update(workflowTasks)
      .set({
        status: 'CLAIMED',
        claimedBy: userId,
        claimedAt: new Date(),
        versionNumber: task.versionNumber + 1,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(workflowTasks.id, id),
          eq(workflowTasks.tenantId, tenantId),
          eq(workflowTasks.versionNumber, task.versionNumber),
          inArray(workflowTasks.status, ['PENDING', 'ESCALATED']),
        ),
      )
      .returning();
    if (!updated) throw new AppError('CONFLICT', 'Task already claimed', 409);

    await this.appendTaskHistory({
      tenantId,
      taskId: id,
      instanceId: task.workflowInstanceId,
      eventType: 'TASK_CLAIMED',
      fromStatus: task.status,
      toStatus: 'CLAIMED',
      actorUserId: userId,
    });
    await this.audit.write({
      action: 'CLAIM',
      resourceType: 'WORKFLOW_TASK',
      resourceId: id,
      result: 'SUCCESS',
    });
    const instance = await this.requireInstance(tenantId, task.workflowInstanceId);
    void this.notify({
      type: 'WorkflowTaskAssigned',
      tenantId,
      workflowInstanceId: task.workflowInstanceId,
      taskId: id,
      resourceType: instance.resourceType,
      resourceId: instance.resourceId,
      payload: { assignedUserId: userId },
    });
    return updated;
  }

  async releaseTask(id: string) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const task = await this.requireTask(tenantId, id);
    if (task.status !== 'CLAIMED' || task.claimedBy !== userId) {
      throw new AppError('CONFLICT', 'Only the claiming user can release the task', 409);
    }
    const [updated] = await this.db
      .update(workflowTasks)
      .set({
        status: 'PENDING',
        claimedBy: null,
        claimedAt: null,
        versionNumber: task.versionNumber + 1,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(workflowTasks.id, id),
          eq(workflowTasks.tenantId, tenantId),
          eq(workflowTasks.versionNumber, task.versionNumber),
          eq(workflowTasks.claimedBy, userId),
        ),
      )
      .returning();
    if (!updated) throw new AppError('CONFLICT', 'Task release conflict', 409);
    await this.appendTaskHistory({
      tenantId,
      taskId: id,
      instanceId: task.workflowInstanceId,
      eventType: 'TASK_RELEASED',
      fromStatus: 'CLAIMED',
      toStatus: 'PENDING',
      actorUserId: userId,
    });
    return updated;
  }

  async approveTask(id: string, dto: TransitionCommentDto) {
    return this.decideTask(id, 'APPROVE', dto);
  }
  async rejectTask(id: string, dto: TransitionCommentDto) {
    return this.decideTask(id, 'REJECT', dto);
  }
  async reworkTask(id: string, dto: TransitionCommentDto) {
    return this.decideTask(id, 'REWORK', dto);
  }

  async escalateTask(id: string, dto: TransitionCommentDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const task = await this.requireTask(tenantId, id);
    if (!['PENDING', 'CLAIMED', 'IN_PROGRESS'].includes(task.status)) {
      throw new AppError('CONFLICT', 'Task cannot be escalated', 409);
    }
    const [updated] = await this.db
      .update(workflowTasks)
      .set({
        status: 'ESCALATED',
        versionNumber: task.versionNumber + 1,
        updatedAt: new Date(),
        comment: dto.comment ?? task.comment,
        reason: dto.reason ?? task.reason,
        metadata: { ...(task.metadata as object), escalatedAt: new Date().toISOString() },
      })
      .where(
        and(
          eq(workflowTasks.id, id),
          eq(workflowTasks.tenantId, tenantId),
          eq(workflowTasks.versionNumber, task.versionNumber),
        ),
      )
      .returning();
    if (!updated) throw new AppError('CONFLICT', 'Task escalate conflict', 409);
    await this.appendTaskHistory({
      tenantId,
      taskId: id,
      instanceId: task.workflowInstanceId,
      eventType: 'TASK_ESCALATED',
      fromStatus: task.status,
      toStatus: 'ESCALATED',
      actorUserId: userId,
      comment: dto.comment,
    });
    await this.audit.write({
      action: 'ESCALATE',
      resourceType: 'WORKFLOW_TASK',
      resourceId: id,
      result: 'SUCCESS',
    });
    return updated;
  }

  async delegateTask(id: string, dto: DelegateTaskDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const task = await this.requireTask(tenantId, id);
    if (!['PENDING', 'CLAIMED', 'IN_PROGRESS'].includes(task.status)) {
      throw new AppError('CONFLICT', 'Task cannot be delegated', 409);
    }
    if (task.assignedUserId && task.assignedUserId !== userId && task.claimedBy !== userId) {
      throw new AppError('FORBIDDEN', 'Only assignee/claimer can delegate', 403);
    }

    await this.db.insert(workflowDelegations).values({
      tenantId,
      taskId: id,
      fromUserId: userId,
      toUserId: dto.toUserId,
      reason: dto.reason ?? null,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      createdBy: userId,
    });

    const [updated] = await this.db
      .update(workflowTasks)
      .set({
        assignedUserId: dto.toUserId,
        assignmentType: 'USER',
        claimedBy: null,
        claimedAt: null,
        status: 'PENDING',
        versionNumber: task.versionNumber + 1,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(workflowTasks.id, id),
          eq(workflowTasks.tenantId, tenantId),
          eq(workflowTasks.versionNumber, task.versionNumber),
        ),
      )
      .returning();
    if (!updated) throw new AppError('CONFLICT', 'Delegation conflict', 409);

    await this.appendTaskHistory({
      tenantId,
      taskId: id,
      instanceId: task.workflowInstanceId,
      eventType: 'TASK_DELEGATED',
      fromStatus: task.status,
      toStatus: 'PENDING',
      actorUserId: userId,
      comment: dto.reason,
      metadata: { toUserId: dto.toUserId },
    });
    await this.audit.write({
      action: 'DELEGATE',
      resourceType: 'WORKFLOW_TASK',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { toUserId: dto.toUserId },
    });
    return updated;
  }

  async dashboard() {
    const { tenantId, userId, roles } = RequestContext.requirePrincipal();
    const [pending] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(workflowTasks)
      .where(and(eq(workflowTasks.tenantId, tenantId), eq(workflowTasks.status, 'PENDING')));
    const [overdue] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(workflowTasks)
      .where(
        and(
          eq(workflowTasks.tenantId, tenantId),
          inArray(workflowTasks.status, ['PENDING', 'CLAIMED', 'IN_PROGRESS']),
          sql`${workflowTasks.dueAt} < now()`,
        ),
      );
    const [running] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(workflowInstances)
      .where(and(eq(workflowInstances.tenantId, tenantId), eq(workflowInstances.status, 'RUNNING')));
    const [completed] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(workflowInstances)
      .where(and(eq(workflowInstances.tenantId, tenantId), eq(workflowInstances.status, 'COMPLETED')));
    const [rejected] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(workflowHistory)
      .where(
        and(eq(workflowHistory.tenantId, tenantId), eq(workflowHistory.eventType, 'WORKFLOW_REJECTED')),
      );

    const mine = await this.listTasks({ mine: 'true', pageSize: 1, status: 'PENDING' });

    return {
      pending: pending?.n ?? 0,
      overdue: overdue?.n ?? 0,
      inProgress: running?.n ?? 0,
      completed: completed?.n ?? 0,
      rejected: rejected?.n ?? 0,
      myTasks: mine.meta.total,
      actor: { userId, roles },
    };
  }

  // ── Internals ─────────────────────────────────────────────

  private async decideTask(
    taskId: string,
    decision: 'APPROVE' | 'REJECT' | 'REWORK',
    dto: TransitionCommentDto,
  ) {
    const { tenantId, userId, permissions, roles } = RequestContext.requirePrincipal();
    const task = await this.requireTask(tenantId, taskId);
    if (!['PENDING', 'CLAIMED', 'IN_PROGRESS', 'ESCALATED'].includes(task.status)) {
      throw new AppError('CONFLICT', 'Task is not actionable', 409);
    }
    if (!this.canActOnTask(task, userId, permissions, roles ?? [])) {
      throw new AppError('FORBIDDEN', 'Not authorized for this task', 403);
    }
    if (dto.expectedVersion != null && dto.expectedVersion !== task.versionNumber) {
      throw new AppError('CONFLICT', 'Task version changed', 409);
    }

    const transitionHint =
      dto.transitionCode ??
      (decision === 'APPROVE' ? 'APPROVE' : decision === 'REJECT' ? 'REJECT' : 'REWORK');

    // Parallel: count approval toward group
    if (decision === 'APPROVE' && task.approvalMode !== 'SINGLE') {
      const received = task.receivedApprovals + 1;
      const [partial] = await this.db
        .update(workflowTasks)
        .set({
          receivedApprovals: received,
          status: 'APPROVED',
          completedAt: new Date(),
          completedBy: userId,
          comment: dto.comment ?? null,
          versionNumber: task.versionNumber + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workflowTasks.id, taskId),
            eq(workflowTasks.tenantId, tenantId),
            eq(workflowTasks.versionNumber, task.versionNumber),
            inArray(workflowTasks.status, ['PENDING', 'CLAIMED', 'IN_PROGRESS', 'ESCALATED']),
          ),
        )
        .returning();
      if (!partial) throw new AppError('CONFLICT', 'Concurrent task approval conflict', 409);

      await this.appendTaskHistory({
        tenantId,
        taskId,
        instanceId: task.workflowInstanceId,
        eventType: 'TASK_APPROVED',
        fromStatus: task.status,
        toStatus: 'APPROVED',
        actorUserId: userId,
        comment: dto.comment,
      });

      const satisfied = parallelGroupSatisfied({
        mode: task.approvalMode,
        requiredApprovals: task.requiredApprovals,
        receivedApprovals: received,
      });
      if (!satisfied) {
        return { task: partial, instance: await this.requireInstance(tenantId, task.workflowInstanceId) };
      }
      // Cancel sibling pending tasks in parallel group
      if (task.parallelGroupKey) {
        await this.db
          .update(workflowTasks)
          .set({ status: 'CANCELLED', updatedAt: new Date() })
          .where(
            and(
              eq(workflowTasks.workflowInstanceId, task.workflowInstanceId),
              eq(workflowTasks.tenantId, tenantId),
              eq(workflowTasks.parallelGroupKey, task.parallelGroupKey),
              inArray(workflowTasks.status, ['PENDING', 'CLAIMED', 'IN_PROGRESS']),
            ),
          );
      }
    } else if (decision === 'APPROVE') {
      const [done] = await this.db
        .update(workflowTasks)
        .set({
          status: 'APPROVED',
          receivedApprovals: task.receivedApprovals + 1,
          completedAt: new Date(),
          completedBy: userId,
          comment: dto.comment ?? null,
          versionNumber: task.versionNumber + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workflowTasks.id, taskId),
            eq(workflowTasks.tenantId, tenantId),
            eq(workflowTasks.versionNumber, task.versionNumber),
            inArray(workflowTasks.status, ['PENDING', 'CLAIMED', 'IN_PROGRESS', 'ESCALATED']),
          ),
        )
        .returning();
      if (!done) throw new AppError('CONFLICT', 'Concurrent task approval conflict', 409);
      await this.appendTaskHistory({
        tenantId,
        taskId,
        instanceId: task.workflowInstanceId,
        eventType: 'TASK_APPROVED',
        fromStatus: task.status,
        toStatus: 'APPROVED',
        actorUserId: userId,
        comment: dto.comment,
      });
    } else {
      const status = decision === 'REJECT' ? 'REJECTED' : 'REWORK';
      const [done] = await this.db
        .update(workflowTasks)
        .set({
          status,
          completedAt: new Date(),
          completedBy: userId,
          comment: dto.comment ?? null,
          reason: dto.reason ?? null,
          versionNumber: task.versionNumber + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workflowTasks.id, taskId),
            eq(workflowTasks.tenantId, tenantId),
            eq(workflowTasks.versionNumber, task.versionNumber),
            inArray(workflowTasks.status, ['PENDING', 'CLAIMED', 'IN_PROGRESS', 'ESCALATED']),
          ),
        )
        .returning();
      if (!done) throw new AppError('CONFLICT', 'Concurrent task decision conflict', 409);
      await this.appendTaskHistory({
        tenantId,
        taskId,
        instanceId: task.workflowInstanceId,
        eventType: decision === 'REJECT' ? 'TASK_REJECTED' : 'TASK_REWORK',
        fromStatus: task.status,
        toStatus: status,
        actorUserId: userId,
        comment: dto.comment,
      });
    }

    const advanced = await this.applyTransitionInternal({
      tenantId,
      userId,
      instanceId: task.workflowInstanceId,
      preferredTransitionCode: transitionHint,
      comment: dto.comment,
      reason: dto.reason,
      expectedVersion: undefined,
      decision,
    });

    return { task: await this.requireTask(tenantId, taskId), ...advanced };
  }

  private async applyTransitionInternal(args: {
    tenantId: string;
    userId?: string | null;
    instanceId: string;
    preferredTransitionCode?: string;
    comment?: string | null;
    reason?: string | null;
    expectedVersion?: number;
    decision?: 'APPROVE' | 'REJECT' | 'REWORK';
  }) {
    const instance = await this.requireInstance(args.tenantId, args.instanceId);
    if (instance.status !== 'RUNNING') {
      throw new AppError('CONFLICT', 'Workflow is not running', 409);
    }
    if (args.expectedVersion != null && args.expectedVersion !== instance.versionNumber) {
      throw new AppError('CONFLICT', 'Workflow instance version changed', 409);
    }

    const [version] = await this.db
      .select()
      .from(workflowVersions)
      .where(
        and(
          eq(workflowVersions.id, instance.workflowVersionId),
          eq(workflowVersions.tenantId, args.tenantId),
        ),
      )
      .limit(1);
    const graph = parseWorkflowGraph(version?.graph);
    if (!graph) throw new AppError('VALIDATION_ERROR', 'Workflow graph missing', 400);

    const context = instance.contextSnapshot as WorkflowContext;
    let outgoing = findOutgoingTransitions(graph, instance.currentStateCode);

    if (args.preferredTransitionCode) {
      const preferred = outgoing.filter(
        (t) =>
          t.code === args.preferredTransitionCode ||
          t.code.includes(args.preferredTransitionCode!) ||
          t.labelKey.toUpperCase().includes(args.preferredTransitionCode!),
      );
      if (preferred.length) outgoing = preferred;
    }
    if (args.decision === 'REJECT') {
      const reject = outgoing.filter(
        (t) => t.code.toUpperCase().includes('REJECT') || t.toState === 'REJECTED',
      );
      if (reject.length) outgoing = reject;
    }
    if (args.decision === 'REWORK') {
      const rework = outgoing.filter(
        (t) => t.code.toUpperCase().includes('REWORK') || t.toState === 'REWORK',
      );
      if (rework.length) outgoing = rework;
    }

    const selected = selectTransition(outgoing, context);
    if (!selected) {
      throw new AppError('CONFLICT', 'No valid workflow transition from current state', 409);
    }

    const fullTransition = graph.transitions.find((t) => t.code === selected.code)!;
    const fromState = instance.currentStateCode;
    const toState = fullTransition.toState;

    const [updated] = await this.db
      .update(workflowInstances)
      .set({
        currentStateCode: toState,
        versionNumber: instance.versionNumber + 1,
        updatedAt: new Date(),
        status: isEndState(graph, toState) ? 'COMPLETED' : 'RUNNING',
        completedAt: isEndState(graph, toState) ? new Date() : null,
      })
      .where(
        and(
          eq(workflowInstances.id, instance.id),
          eq(workflowInstances.tenantId, args.tenantId),
          eq(workflowInstances.versionNumber, instance.versionNumber),
          eq(workflowInstances.status, 'RUNNING'),
        ),
      )
      .returning();
    if (!updated) throw new AppError('CONFLICT', 'Concurrent workflow transition conflict', 409);

    await this.appendHistory({
      tenantId: args.tenantId,
      instanceId: instance.id,
      eventType:
        toState === 'REJECTED'
          ? 'WORKFLOW_REJECTED'
          : toState === 'REWORK'
            ? 'WORKFLOW_REWORKED'
            : isEndState(graph, toState)
              ? 'WORKFLOW_COMPLETED'
              : 'WORKFLOW_TRANSITION',
      fromState,
      toState,
      transitionCode: fullTransition.code,
      actorUserId: args.userId,
      comment: args.comment,
      reason: args.reason,
    });

    await this.actions.dispatch({
      actions: fullTransition.actions,
      tenantId: args.tenantId,
      resourceType: instance.resourceType,
      resourceId: instance.resourceId,
      workflowInstanceId: instance.id,
      actorUserId: args.userId,
      context,
      idempotencyKeyPrefix: `wf:${instance.id}:${fullTransition.code}:${updated.versionNumber}`,
    });

    const tasks = await this.ensureTasksForState({
      tenantId: args.tenantId,
      instance: updated,
      graph,
      stateCode: toState,
      actorUserId: args.userId,
    });

    if (isEndState(graph, toState)) {
      void this.notify({
        type: toState === 'REJECTED' ? 'WorkflowRejected' : 'WorkflowCompleted',
        tenantId: args.tenantId,
        workflowInstanceId: instance.id,
        resourceType: instance.resourceType,
        resourceId: instance.resourceId,
      });
    }

    return { instance: updated, tasks, transition: fullTransition };
  }

  private async ensureTasksForState(args: {
    tenantId: string;
    instance: typeof workflowInstances.$inferSelect;
    graph: WorkflowGraph;
    stateCode: string;
    actorUserId?: string | null;
  }) {
    const state = getState(args.graph, args.stateCode);
    if (!state?.createsTask) return [];

    const plan = planParallelApprovals(state);
    const dueAt = resolveTaskDueAt(state.slaHours);
    const created = [];

    for (const roleCode of plan.roleCodes) {
      const assignment = await defaultAssignmentResolver({
        config: state.assignment ?? { type: 'ROLE', roleCode },
        context: args.instance.contextSnapshot as WorkflowContext,
        tenantId: args.tenantId,
      });
      const [task] = await this.db
        .insert(workflowTasks)
        .values({
          tenantId: args.tenantId,
          workflowInstanceId: args.instance.id,
          stateCode: args.stateCode,
          taskType: state.taskType ?? 'APPROVAL',
          status: 'PENDING',
          priority: state.priority ?? 100,
          assignmentType: assignment.assignmentType,
          assignedUserId: assignment.assignedUserId ?? null,
          assignedRoleCode: assignment.assignedRoleCode ?? roleCode,
          assignedGroupId: assignment.assignedGroupId ?? null,
          parallelGroupKey: plan.groupKey,
          approvalMode: plan.mode,
          requiredApprovals: plan.requiredApprovals,
          dueAt,
        })
        .returning();
      created.push(task!);
      await this.appendTaskHistory({
        tenantId: args.tenantId,
        taskId: task!.id,
        instanceId: args.instance.id,
        eventType: 'TASK_CREATED',
        toStatus: 'PENDING',
        actorUserId: args.actorUserId,
      });
      void this.notify({
        type: 'WorkflowTaskCreated',
        tenantId: args.tenantId,
        workflowInstanceId: args.instance.id,
        taskId: task!.id,
        resourceType: args.instance.resourceType,
        resourceId: args.instance.resourceId,
      });
    }
    return created;
  }

  private registerDefaultBusinessActions() {
    const applyQuote = async (args: {
      resourceId: string;
      tenantId: string;
      decision: 'APPROVED' | 'DECLINED';
      actorUserId?: string | null;
      idempotencyKey: string;
    }) => {
      const [quote] = await this.db
        .select()
        .from(quotes)
        .where(and(eq(quotes.id, args.resourceId), eq(quotes.tenantId, args.tenantId)))
        .limit(1);
      if (!quote) return;
      if (quote.status === args.decision || quote.status === 'APPROVED' || quote.status === 'DECLINED') {
        // Still clear any leftover PENDING approvals so issuance eligibility passes.
        await this.db
          .update(quoteApprovals)
          .set({
            status: args.decision === 'APPROVED' || quote.status === 'APPROVED' ? 'APPROVED' : 'DECLINED',
            decidedBy: args.actorUserId ?? null,
            decidedAt: new Date(),
            notes: 'Resolved via workflow (idempotent)',
          })
          .where(
            and(
              eq(quoteApprovals.quoteId, args.resourceId),
              eq(quoteApprovals.tenantId, args.tenantId),
              eq(quoteApprovals.status, 'PENDING'),
            ),
          );
        return;
      }
      await this.db
        .update(quotes)
        .set({
          status: args.decision,
          updatedBy: args.actorUserId ?? quote.updatedBy,
          updatedAt: new Date(),
        })
        .where(and(eq(quotes.id, args.resourceId), eq(quotes.tenantId, args.tenantId)));
      // Clear pending quote_approvals so policy issuance eligibility passes
      await this.db
        .update(quoteApprovals)
        .set({
          status: args.decision === 'APPROVED' ? 'APPROVED' : 'DECLINED',
          decidedBy: args.actorUserId ?? null,
          decidedAt: new Date(),
          notes: 'Resolved via workflow',
        })
        .where(
          and(
            eq(quoteApprovals.quoteId, args.resourceId),
            eq(quoteApprovals.tenantId, args.tenantId),
            eq(quoteApprovals.status, 'PENDING'),
          ),
        );
      await this.audit.write({
        action: args.decision === 'APPROVED' ? 'APPROVE' : 'DECLINE',
        resourceType: 'QUOTE',
        resourceId: args.resourceId,
        result: 'SUCCESS',
        tenantId: args.tenantId,
        actorUserId: args.actorUserId,
        metadata: { via: 'WORKFLOW', idempotencyKey: args.idempotencyKey },
      });
    };

    this.actions.register('QUOTE_APPROVE', async (a) =>
      applyQuote({
        resourceId: a.resourceId,
        tenantId: a.tenantId,
        decision: 'APPROVED',
        actorUserId: a.actorUserId,
        idempotencyKey: a.idempotencyKey,
      }),
    );
    this.actions.register('QUOTE_REJECT', async (a) =>
      applyQuote({
        resourceId: a.resourceId,
        tenantId: a.tenantId,
        decision: 'DECLINED',
        actorUserId: a.actorUserId,
        idempotencyKey: a.idempotencyKey,
      }),
    );

    this.actions.register('CLAIM_APPROVE', async (a) => {
      const [claim] = await this.db
        .select()
        .from(claims)
        .where(and(eq(claims.id, a.resourceId), eq(claims.tenantId, a.tenantId)))
        .limit(1);
      if (!claim || claim.status === 'APPROVED') return;
      await this.db
        .update(claims)
        .set({ status: 'APPROVED', updatedBy: a.actorUserId ?? null, updatedAt: new Date() })
        .where(and(eq(claims.id, a.resourceId), eq(claims.tenantId, a.tenantId)));
    });
    this.actions.register('CLAIM_REJECT', async (a) => {
      const [claim] = await this.db
        .select()
        .from(claims)
        .where(and(eq(claims.id, a.resourceId), eq(claims.tenantId, a.tenantId)))
        .limit(1);
      if (!claim || claim.status === 'REJECTED') return;
      await this.db
        .update(claims)
        .set({ status: 'REJECTED', updatedBy: a.actorUserId ?? null, updatedAt: new Date() })
        .where(and(eq(claims.id, a.resourceId), eq(claims.tenantId, a.tenantId)));
    });

    this.actions.register('SETTLEMENT_APPROVE', async (a) => {
      const [row] = await this.db
        .select()
        .from(settlementVersions)
        .where(and(eq(settlementVersions.id, a.resourceId), eq(settlementVersions.tenantId, a.tenantId)))
        .limit(1);
      if (!row || row.status === 'APPROVED') return;
      await this.db
        .update(settlementVersions)
        .set({
          status: 'APPROVED',
          approvedBy: a.actorUserId ?? null,
          approvedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(settlementVersions.id, a.resourceId), eq(settlementVersions.tenantId, a.tenantId)));
    });
    this.actions.register('SETTLEMENT_REJECT', async (a) => {
      await this.db
        .update(settlementVersions)
        .set({ status: 'REJECTED', updatedAt: new Date() })
        .where(and(eq(settlementVersions.id, a.resourceId), eq(settlementVersions.tenantId, a.tenantId)));
    });

    this.actions.register('POLICY_APPROVE', async () => undefined);
    this.actions.register('POLICY_REJECT', async () => undefined);
    this.actions.register('GENERATE_DOCUMENT', async () => undefined);
  }

  private async resolvePublishedVersion(args: {
    tenantId: string;
    workflowCode: string;
    resourceType: string;
    productId?: string | null;
    lobId?: string | null;
  }) {
    const [definition] = await this.db
      .select()
      .from(workflowDefinitions)
      .where(
        and(
          eq(workflowDefinitions.tenantId, args.tenantId),
          eq(workflowDefinitions.code, args.workflowCode),
        ),
      )
      .limit(1);
    if (!definition) return null;

    // Prefer assignment match, else definition's published version
    if (args.productId || args.lobId) {
      const assignments = await this.db
        .select()
        .from(workflowAssignments)
        .where(
          and(
            eq(workflowAssignments.tenantId, args.tenantId),
            eq(workflowAssignments.resourceType, args.resourceType),
            eq(workflowAssignments.status, 'ACTIVE'),
          ),
        )
        .orderBy(asc(workflowAssignments.priority));
      for (const a of assignments) {
        if (args.productId && a.productId && a.productId !== args.productId) continue;
        if (args.lobId && a.lobId && a.lobId !== args.lobId) continue;
        if (a.definitionId !== definition.id) continue;
        break;
      }
    }

    const [version] = await this.db
      .select()
      .from(workflowVersions)
      .where(
        and(
          eq(workflowVersions.definitionId, definition.id),
          eq(workflowVersions.tenantId, args.tenantId),
          eq(workflowVersions.status, 'PUBLISHED'),
        ),
      )
      .orderBy(desc(workflowVersions.versionNumber))
      .limit(1);
    if (!version) return null;
    return { definition, version };
  }

  private async transitionVersion(
    definitionId: string,
    versionId: string,
    to: ConfigStatus,
    action: string,
  ) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const version = await this.requireVersion(tenantId, definitionId, versionId);
    if (isPublishedLocked(version.status as ConfigStatus) && to !== 'RETIRED') {
      throw new AppError('CONFLICT', 'Published versions are immutable', 409);
    }
    assertConfigStatusTransition(version.status as ConfigStatus, to);
    if (to === 'VALIDATED' || to === 'UAT' || to === 'APPROVED') {
      const graph = parseWorkflowGraph(version.graph);
      if (!graph || !validateWorkflowGraph(graph).valid) {
        throw new AppError('VALIDATION_ERROR', 'Workflow graph invalid', 400);
      }
    }
    const [row] = await this.db
      .update(workflowVersions)
      .set({ status: to, updatedAt: new Date() })
      .where(and(eq(workflowVersions.id, versionId), eq(workflowVersions.tenantId, tenantId)))
      .returning();
    await this.audit.write({
      action,
      resourceType: 'WORKFLOW_VERSION',
      resourceId: versionId,
      result: 'SUCCESS',
      metadata: { to, actor: userId },
    });
    return row!;
  }

  private canActOnTask(
    task: typeof workflowTasks.$inferSelect,
    userId: string,
    permissions: string[],
    roleCodes: string[],
  ) {
    if (task.assignedUserId && task.assignedUserId === userId) return true;
    if (task.claimedBy && task.claimedBy === userId) return true;
    if (task.assignedRoleCode && roleCodes.includes(task.assignedRoleCode)) return true;
    // Role-queue tasks: users with task permissions may claim when not user-locked.
    if (
      !task.assignedUserId &&
      task.assignmentType === 'ROLE' &&
      permissions.includes('WORKFLOW:TASK_APPROVE')
    ) {
      return true;
    }
    return false;
  }

  private async requireDefinition(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(workflowDefinitions)
      .where(and(eq(workflowDefinitions.id, id), eq(workflowDefinitions.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Workflow not found', 404);
    return row;
  }

  private async requireVersion(tenantId: string, definitionId: string, versionId: string) {
    const [row] = await this.db
      .select()
      .from(workflowVersions)
      .where(
        and(
          eq(workflowVersions.id, versionId),
          eq(workflowVersions.definitionId, definitionId),
          eq(workflowVersions.tenantId, tenantId),
        ),
      )
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Workflow version not found', 404);
    return row;
  }

  private async requireInstance(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(workflowInstances)
      .where(and(eq(workflowInstances.id, id), eq(workflowInstances.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Workflow instance not found', 404);
    return row;
  }

  private async requireTask(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(workflowTasks)
      .where(and(eq(workflowTasks.id, id), eq(workflowTasks.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Workflow task not found', 404);
    return row;
  }

  private async appendHistory(args: {
    tenantId: string;
    instanceId: string;
    eventType: string;
    fromState?: string | null;
    toState?: string | null;
    transitionCode?: string | null;
    actorUserId?: string | null;
    comment?: string | null;
    reason?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    await this.db.insert(workflowHistory).values({
      tenantId: args.tenantId,
      workflowInstanceId: args.instanceId,
      eventType: args.eventType,
      fromState: args.fromState ?? null,
      toState: args.toState ?? null,
      transitionCode: args.transitionCode ?? null,
      actorUserId: args.actorUserId ?? null,
      comment: args.comment ?? null,
      reason: args.reason ?? null,
      metadata: args.metadata ?? {},
    });
  }

  private async appendTaskHistory(args: {
    tenantId: string;
    taskId: string;
    instanceId: string;
    eventType: string;
    fromStatus?: string | null;
    toStatus?: string | null;
    actorUserId?: string | null;
    comment?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    await this.db.insert(workflowTaskHistory).values({
      tenantId: args.tenantId,
      taskId: args.taskId,
      workflowInstanceId: args.instanceId,
      eventType: args.eventType,
      fromStatus: args.fromStatus ?? null,
      toStatus: args.toStatus ?? null,
      actorUserId: args.actorUserId ?? null,
      comment: args.comment ?? null,
      metadata: args.metadata ?? {},
    });
  }
}

/** Expose demo graph builder for seed/tests without circular imports. */
export { buildQuoteApprovalGraph };
