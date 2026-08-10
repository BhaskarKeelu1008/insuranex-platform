/**
 * Assignment resolution + parallel approval helpers.
 */
import type { WorkflowAssignmentConfig, WorkflowContext, WorkflowStateDef } from './types';

export type ResolvedAssignment = {
  assignmentType: WorkflowAssignmentConfig['type'];
  assignedUserId?: string | null;
  assignedRoleCode?: string | null;
  assignedGroupId?: string | null;
};

export type AssignmentResolver = (args: {
  config: WorkflowAssignmentConfig;
  context: WorkflowContext;
  tenantId: string;
}) => Promise<ResolvedAssignment> | ResolvedAssignment;

export const defaultAssignmentResolver: AssignmentResolver = ({ config, context }) => {
  switch (config.type) {
    case 'USER':
      return {
        assignmentType: 'USER',
        assignedUserId: config.userId ?? null,
      };
    case 'ROLE':
      return {
        assignmentType: 'ROLE',
        assignedRoleCode: config.roleCode ?? null,
      };
    case 'GROUP':
      return {
        assignmentType: 'GROUP',
        assignedGroupId: config.groupId ?? null,
      };
    case 'RESOURCE_OWNER':
      return {
        assignmentType: 'USER',
        assignedUserId: String(context.ownerUserId ?? context.createdBy ?? '') || null,
      };
    case 'MANAGER':
    case 'DYNAMIC':
      return {
        assignmentType: config.type,
        assignedRoleCode: config.roleCode ?? config.dynamicKey ?? null,
      };
    default:
      return { assignmentType: 'ROLE', assignedRoleCode: config.roleCode ?? null };
  }
};

export function resolveTaskDueAt(slaHours?: number, now = new Date()): Date | null {
  if (!slaHours || slaHours <= 0) return null;
  return new Date(now.getTime() + slaHours * 60 * 60 * 1000);
}

export type ParallelPlan = {
  mode: 'SINGLE' | 'ALL' | 'ANY' | 'N_OF_M';
  requiredApprovals: number;
  roleCodes: string[];
  groupKey: string;
};

export function planParallelApprovals(state: WorkflowStateDef): ParallelPlan {
  const mode = state.approvalMode ?? 'SINGLE';
  const roles = state.parallelAssigneeRoleCodes?.length
    ? state.parallelAssigneeRoleCodes
    : state.assignment?.roleCode
      ? [state.assignment.roleCode]
      : ['APPROVER'];

  if (mode === 'ALL') {
    return {
      mode,
      requiredApprovals: roles.length,
      roleCodes: roles,
      groupKey: `ALL:${state.code}`,
    };
  }
  if (mode === 'ANY') {
    return {
      mode,
      requiredApprovals: 1,
      roleCodes: roles,
      groupKey: `ANY:${state.code}`,
    };
  }
  if (mode === 'N_OF_M') {
    const n = Math.max(1, Math.min(state.requiredApprovals ?? 1, roles.length));
    return {
      mode,
      requiredApprovals: n,
      roleCodes: roles,
      groupKey: `N:${state.code}:${n}`,
    };
  }
  return {
    mode: 'SINGLE',
    requiredApprovals: 1,
    roleCodes: roles.slice(0, 1),
    groupKey: `SINGLE:${state.code}`,
  };
}

/** After one approval in a parallel group, decide if the group is complete. */
export function parallelGroupSatisfied(args: {
  mode: string;
  requiredApprovals: number;
  receivedApprovals: number;
}): boolean {
  return args.receivedApprovals >= args.requiredApprovals;
}
