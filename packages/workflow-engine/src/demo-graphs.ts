import type { WorkflowGraph } from './types';

/** Generic sequential quote approval with optional manager branch by premium. */
export function buildQuoteApprovalGraph(
  managerThreshold = '100000',
  roles: { underwriter?: string; manager?: string } = {},
): WorkflowGraph {
  const underwriter = roles.underwriter ?? 'UNDERWRITER';
  const manager = roles.manager ?? 'MANAGER';
  return {
    startStateCode: 'START',
    endStateCodes: ['APPROVED', 'REJECTED'],
    states: [
      { code: 'START', labelKey: 'workflow.state.START', type: 'START' },
      {
        code: 'UNDERWRITER_REVIEW',
        labelKey: 'workflow.state.UNDERWRITER_REVIEW',
        type: 'NORMAL',
        createsTask: true,
        taskType: 'APPROVAL',
        assignment: { type: 'ROLE', roleCode: underwriter },
        slaHours: 24,
        priority: 50,
        approvalMode: 'SINGLE',
      },
      {
        code: 'MANAGER_APPROVAL',
        labelKey: 'workflow.state.MANAGER_APPROVAL',
        type: 'NORMAL',
        createsTask: true,
        taskType: 'APPROVAL',
        assignment: { type: 'ROLE', roleCode: manager },
        slaHours: 8,
        priority: 40,
        approvalMode: 'SINGLE',
      },
      { code: 'APPROVED', labelKey: 'workflow.state.APPROVED', type: 'END' },
      { code: 'REJECTED', labelKey: 'workflow.state.REJECTED', type: 'END' },
      {
        code: 'REWORK',
        labelKey: 'workflow.state.REWORK',
        type: 'NORMAL',
        createsTask: false,
      },
    ],
    transitions: [
      {
        code: 'START_TO_UW',
        labelKey: 'workflow.transition.SUBMIT',
        fromState: 'START',
        toState: 'UNDERWRITER_REVIEW',
        priority: 10,
      },
      {
        code: 'UW_APPROVE_LOW',
        labelKey: 'workflow.transition.APPROVE',
        fromState: 'UNDERWRITER_REVIEW',
        toState: 'APPROVED',
        conditions: [{ field: 'premium', op: 'lte', value: managerThreshold }],
        actions: [{ key: 'QUOTE_APPROVE' }],
        priority: 10,
      },
      {
        code: 'UW_ESCALATE_HIGH',
        labelKey: 'workflow.transition.ESCALATE',
        fromState: 'UNDERWRITER_REVIEW',
        toState: 'MANAGER_APPROVAL',
        conditions: [{ field: 'premium', op: 'gt', value: managerThreshold }],
        priority: 20,
      },
      {
        code: 'UW_REJECT',
        labelKey: 'workflow.transition.REJECT',
        fromState: 'UNDERWRITER_REVIEW',
        toState: 'REJECTED',
        actions: [{ key: 'QUOTE_REJECT' }],
        priority: 30,
      },
      {
        code: 'UW_REWORK',
        labelKey: 'workflow.transition.REWORK',
        fromState: 'UNDERWRITER_REVIEW',
        toState: 'REWORK',
        priority: 40,
      },
      {
        code: 'REWORK_RESUBMIT',
        labelKey: 'workflow.transition.SUBMIT',
        fromState: 'REWORK',
        toState: 'UNDERWRITER_REVIEW',
        priority: 10,
      },
      {
        code: 'MGR_APPROVE',
        labelKey: 'workflow.transition.APPROVE',
        fromState: 'MANAGER_APPROVAL',
        toState: 'APPROVED',
        actions: [{ key: 'QUOTE_APPROVE' }],
        priority: 10,
      },
      {
        code: 'MGR_REJECT',
        labelKey: 'workflow.transition.REJECT',
        fromState: 'MANAGER_APPROVAL',
        toState: 'REJECTED',
        actions: [{ key: 'QUOTE_REJECT' }],
        priority: 20,
      },
      {
        code: 'MGR_REWORK',
        labelKey: 'workflow.transition.REWORK',
        fromState: 'MANAGER_APPROVAL',
        toState: 'REWORK',
        priority: 30,
      },
    ],
  };
}

export function buildSimpleApprovalGraph(args: {
  approveAction: string;
  rejectAction: string;
  reviewerRole?: string;
}): WorkflowGraph {
  const role = args.reviewerRole ?? 'APPROVER';
  return {
    startStateCode: 'START',
    endStateCodes: ['APPROVED', 'REJECTED'],
    states: [
      { code: 'START', labelKey: 'workflow.state.START', type: 'START' },
      {
        code: 'PENDING_APPROVAL',
        labelKey: 'workflow.state.PENDING_APPROVAL',
        type: 'NORMAL',
        createsTask: true,
        assignment: { type: 'ROLE', roleCode: role },
        slaHours: 24,
        approvalMode: 'SINGLE',
      },
      { code: 'APPROVED', labelKey: 'workflow.state.APPROVED', type: 'END' },
      { code: 'REJECTED', labelKey: 'workflow.state.REJECTED', type: 'END' },
    ],
    transitions: [
      {
        code: 'SUBMIT',
        labelKey: 'workflow.transition.SUBMIT',
        fromState: 'START',
        toState: 'PENDING_APPROVAL',
      },
      {
        code: 'APPROVE',
        labelKey: 'workflow.transition.APPROVE',
        fromState: 'PENDING_APPROVAL',
        toState: 'APPROVED',
        actions: [{ key: args.approveAction }],
      },
      {
        code: 'REJECT',
        labelKey: 'workflow.transition.REJECT',
        fromState: 'PENDING_APPROVAL',
        toState: 'REJECTED',
        actions: [{ key: args.rejectAction }],
      },
    ],
  };
}

export function buildParallelAllGraph(): WorkflowGraph {
  return {
    startStateCode: 'START',
    endStateCodes: ['APPROVED', 'REJECTED'],
    states: [
      { code: 'START', labelKey: 'workflow.state.START', type: 'START' },
      {
        code: 'PARALLEL_REVIEW',
        labelKey: 'workflow.state.PARALLEL_REVIEW',
        type: 'NORMAL',
        createsTask: true,
        approvalMode: 'ALL',
        parallelAssigneeRoleCodes: ['UNDERWRITER', 'FINANCE'],
        slaHours: 24,
      },
      { code: 'APPROVED', labelKey: 'workflow.state.APPROVED', type: 'END' },
      { code: 'REJECTED', labelKey: 'workflow.state.REJECTED', type: 'END' },
    ],
    transitions: [
      {
        code: 'SUBMIT',
        labelKey: 'workflow.transition.SUBMIT',
        fromState: 'START',
        toState: 'PARALLEL_REVIEW',
      },
      {
        code: 'APPROVE',
        labelKey: 'workflow.transition.APPROVE',
        fromState: 'PARALLEL_REVIEW',
        toState: 'APPROVED',
        actions: [{ key: 'CLAIM_APPROVE' }],
      },
      {
        code: 'REJECT',
        labelKey: 'workflow.transition.REJECT',
        fromState: 'PARALLEL_REVIEW',
        toState: 'REJECTED',
        actions: [{ key: 'CLAIM_REJECT' }],
      },
    ],
  };
}
