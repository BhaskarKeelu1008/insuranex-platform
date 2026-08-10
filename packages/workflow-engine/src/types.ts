/**
 * Workflow graph types (immutable snapshot stored on workflow_versions.graph).
 */
import type { RuleCondition } from '@insuranex/rule-engine';

export type WorkflowStateType = 'START' | 'NORMAL' | 'END';

export type WorkflowStateDef = {
  code: string;
  labelKey: string;
  type: WorkflowStateType;
  /** When entering this state, create an approval task. */
  createsTask?: boolean;
  taskType?: string;
  assignment?: WorkflowAssignmentConfig;
  slaHours?: number;
  priority?: number;
  approvalMode?: 'SINGLE' | 'ALL' | 'ANY' | 'N_OF_M';
  requiredApprovals?: number;
  /** Parallel assignee role codes for ALL / ANY / N_OF_M. */
  parallelAssigneeRoleCodes?: string[];
};

export type WorkflowAssignmentConfig = {
  type: 'USER' | 'ROLE' | 'GROUP' | 'MANAGER' | 'RESOURCE_OWNER' | 'DYNAMIC';
  userId?: string;
  roleCode?: string;
  groupId?: string;
  dynamicKey?: string;
};

export type WorkflowActionConfig = {
  /** Action key dispatched to registered handlers, e.g. QUOTE_APPROVE */
  key: string;
  params?: Record<string, unknown>;
};

export type WorkflowTransitionDef = {
  code: string;
  labelKey: string;
  fromState: string;
  toState: string;
  /** All conditions must pass (AND). Uses rule-engine operators. */
  conditions?: RuleCondition[];
  requiredPermission?: string;
  assignment?: WorkflowAssignmentConfig;
  actions?: WorkflowActionConfig[];
  /** Prefer this transition when multiple match (lower = higher priority). */
  priority?: number;
};

export type WorkflowGraph = {
  states: WorkflowStateDef[];
  transitions: WorkflowTransitionDef[];
  startStateCode: string;
  endStateCodes: string[];
};

export type WorkflowContext = {
  resourceType: string;
  resourceId: string;
  tenantId: string;
  productCode?: string;
  lobCode?: string;
  channelCode?: string;
  premium?: string;
  amount?: string;
  currencyCode?: string;
  [key: string]: unknown;
};

export type WorkflowActionHandler = (args: {
  actionKey: string;
  params?: Record<string, unknown>;
  tenantId: string;
  resourceType: string;
  resourceId: string;
  workflowInstanceId: string;
  actorUserId?: string | null;
  context: WorkflowContext;
  idempotencyKey: string;
}) => Promise<void>;

export type WorkflowNotificationEvent =
  | 'WorkflowTaskCreated'
  | 'WorkflowTaskAssigned'
  | 'WorkflowTaskDue'
  | 'WorkflowApproved'
  | 'WorkflowRejected'
  | 'WorkflowReworked'
  | 'WorkflowCompleted'
  | 'WorkflowCancelled';

export type WorkflowNotificationEmitter = (event: {
  type: WorkflowNotificationEvent;
  tenantId: string;
  workflowInstanceId: string;
  taskId?: string;
  resourceType: string;
  resourceId: string;
  payload?: Record<string, unknown>;
}) => Promise<void> | void;
