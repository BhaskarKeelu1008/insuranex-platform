import { z } from 'zod';

const ruleConditionSchema = z.object({
  field: z.string().min(1),
  op: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'notIn', 'exists', 'between']),
  value: z.unknown().optional(),
});

const assignmentSchema = z.object({
  type: z.enum(['USER', 'ROLE', 'GROUP', 'MANAGER', 'RESOURCE_OWNER', 'DYNAMIC']),
  userId: z.string().uuid().optional(),
  roleCode: z.string().optional(),
  groupId: z.string().optional(),
  dynamicKey: z.string().optional(),
});

const actionSchema = z.object({
  key: z.string().min(1),
  params: z.record(z.string(), z.unknown()).optional(),
});

const stateSchema = z.object({
  code: z.string().min(1),
  labelKey: z.string().min(1),
  type: z.enum(['START', 'NORMAL', 'END']),
  createsTask: z.boolean().optional(),
  taskType: z.string().optional(),
  assignment: assignmentSchema.optional(),
  slaHours: z.number().optional(),
  priority: z.number().optional(),
  approvalMode: z.enum(['SINGLE', 'ALL', 'ANY', 'N_OF_M']).optional(),
  requiredApprovals: z.number().int().optional(),
  parallelAssigneeRoleCodes: z.array(z.string()).optional(),
});

const transitionSchema = z.object({
  code: z.string().min(1),
  labelKey: z.string().min(1),
  fromState: z.string().min(1),
  toState: z.string().min(1),
  conditions: z.array(ruleConditionSchema).optional(),
  requiredPermission: z.string().optional(),
  assignment: assignmentSchema.optional(),
  actions: z.array(actionSchema).optional(),
  priority: z.number().optional(),
});

export const workflowGraphSchema = z.object({
  states: z.array(stateSchema).min(2),
  transitions: z.array(transitionSchema).min(1),
  startStateCode: z.string().min(1),
  endStateCodes: z.array(z.string()).min(1),
});

export const createWorkflowSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  description: z.string().optional().nullable(),
  resourceType: z.string().min(1).max(64),
});
export type CreateWorkflowDto = z.infer<typeof createWorkflowSchema>;

export const updateWorkflowSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional().nullable(),
});
export type UpdateWorkflowDto = z.infer<typeof updateWorkflowSchema>;

export const createWorkflowVersionSchema = z.object({
  label: z.string().optional().nullable(),
  graph: workflowGraphSchema,
});
export type CreateWorkflowVersionDto = z.infer<typeof createWorkflowVersionSchema>;

export const updateWorkflowVersionSchema = z.object({
  label: z.string().optional().nullable(),
  graph: workflowGraphSchema.optional(),
});
export type UpdateWorkflowVersionDto = z.infer<typeof updateWorkflowVersionSchema>;

export const startWorkflowSchema = z.object({
  workflowCode: z.string().min(1),
  resourceType: z.string().min(1),
  resourceId: z.string().uuid(),
  context: z.record(z.string(), z.unknown()).optional(),
  productId: z.string().uuid().optional().nullable(),
  lobId: z.string().uuid().optional().nullable(),
  channelCode: z.string().optional().nullable(),
  idempotencyKey: z.string().optional().nullable(),
});
export type StartWorkflowDto = z.infer<typeof startWorkflowSchema>;

export const transitionCommentSchema = z.object({
  comment: z.string().optional().nullable(),
  reason: z.string().optional().nullable(),
  expectedVersion: z.number().int().optional(),
  transitionCode: z.string().optional(),
});
export type TransitionCommentDto = z.infer<typeof transitionCommentSchema>;

export const delegateTaskSchema = z.object({
  toUserId: z.string().uuid(),
  reason: z.string().optional().nullable(),
  endsAt: z.string().datetime().optional().nullable(),
});
export type DelegateTaskDto = z.infer<typeof delegateTaskSchema>;

export const previewWorkflowSchema = z.object({
  graph: workflowGraphSchema.optional(),
  context: z.record(z.string(), z.unknown()).optional(),
});
export type PreviewWorkflowDto = z.infer<typeof previewWorkflowSchema>;

export const cloneWorkflowSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
});
export type CloneWorkflowDto = z.infer<typeof cloneWorkflowSchema>;
