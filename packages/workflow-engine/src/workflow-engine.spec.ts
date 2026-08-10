import { describe, expect, it } from 'vitest';
import {
  buildParallelAllGraph,
  buildQuoteApprovalGraph,
  buildSimpleApprovalGraph,
  checksumGraph,
  evaluateWorkflowConditions,
  parallelGroupSatisfied,
  planParallelApprovals,
  selectTransition,
  validateWorkflowGraph,
  WorkflowActionDispatcher,
} from './index';

describe('Phase 17 workflow-engine', () => {
  it('validates quote approval graph', () => {
    const graph = buildQuoteApprovalGraph('100000');
    const result = validateWorkflowGraph(graph);
    expect(result.valid).toBe(true);
    expect(checksumGraph(graph)).toHaveLength(64);
  });

  it('rejects invalid graph with unknown transition target', () => {
    const graph = buildSimpleApprovalGraph({
      approveAction: 'X',
      rejectAction: 'Y',
    });
    graph.transitions.push({
      code: 'BAD',
      labelKey: 'x',
      fromState: 'PENDING_APPROVAL',
      toState: 'NOPE',
    });
    const result = validateWorkflowGraph(graph);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('TRANSITION_TO_UNKNOWN'))).toBe(true);
  });

  it('selects conditional transition using money-safe compare', () => {
    const graph = buildQuoteApprovalGraph('100000');
    const fromUw = graph.transitions.filter((t) => t.fromState === 'UNDERWRITER_REVIEW');
    const low = selectTransition(fromUw, {
      resourceType: 'QUOTE',
      resourceId: 'q1',
      tenantId: 't1',
      premium: '50000',
      currencyCode: 'USD',
    });
    expect(low?.code).toBe('UW_APPROVE_LOW');
    const high = selectTransition(fromUw, {
      resourceType: 'QUOTE',
      resourceId: 'q1',
      tenantId: 't1',
      premium: '250000.50',
      currencyCode: 'USD',
    });
    expect(high?.code).toBe('UW_ESCALATE_HIGH');
  });

  it('evaluates conditions without floating-point money errors', () => {
    expect(
      evaluateWorkflowConditions([{ field: 'premium', op: 'gt', value: '0.1' }], {
        resourceType: 'QUOTE',
        resourceId: 'q',
        tenantId: 't',
        premium: '0.2',
        currencyCode: 'USD',
      }),
    ).toBe(true);
  });

  it('plans parallel ALL / ANY / N_OF_M', () => {
    const all = planParallelApprovals({
      code: 'PARALLEL_REVIEW',
      labelKey: 'x',
      type: 'NORMAL',
      approvalMode: 'ALL',
      parallelAssigneeRoleCodes: ['UNDERWRITER', 'FINANCE'],
    });
    expect(all.requiredApprovals).toBe(2);
    expect(parallelGroupSatisfied({ mode: 'ALL', requiredApprovals: 2, receivedApprovals: 1 })).toBe(
      false,
    );
    expect(parallelGroupSatisfied({ mode: 'ALL', requiredApprovals: 2, receivedApprovals: 2 })).toBe(
      true,
    );

    const any = planParallelApprovals({
      code: 'P',
      labelKey: 'x',
      type: 'NORMAL',
      approvalMode: 'ANY',
      parallelAssigneeRoleCodes: ['A', 'B'],
    });
    expect(any.requiredApprovals).toBe(1);

    const nOfM = planParallelApprovals({
      code: 'P',
      labelKey: 'x',
      type: 'NORMAL',
      approvalMode: 'N_OF_M',
      requiredApprovals: 2,
      parallelAssigneeRoleCodes: ['A', 'B', 'C'],
    });
    expect(nOfM.requiredApprovals).toBe(2);
  });

  it('validates parallel ALL graph', () => {
    expect(validateWorkflowGraph(buildParallelAllGraph()).valid).toBe(true);
  });

  it('dispatches registered business actions only', async () => {
    const calls: string[] = [];
    const dispatcher = new WorkflowActionDispatcher();
    dispatcher.register('QUOTE_APPROVE', async ({ actionKey }) => {
      calls.push(actionKey);
    });
    await dispatcher.dispatch({
      actions: [{ key: 'QUOTE_APPROVE' }, { key: 'UNKNOWN_ACTION' }],
      tenantId: 't',
      resourceType: 'QUOTE',
      resourceId: 'q',
      workflowInstanceId: 'w',
      context: { resourceType: 'QUOTE', resourceId: 'q', tenantId: 't' },
      idempotencyKeyPrefix: 'wf:1',
    });
    expect(calls).toEqual(['QUOTE_APPROVE']);
  });
});
