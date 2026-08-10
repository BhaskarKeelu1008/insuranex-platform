import { createHash } from 'node:crypto';

import type { WorkflowGraph, WorkflowStateDef, WorkflowTransitionDef } from './types';

export type GraphValidationResult = {
  valid: boolean;
  errors: string[];
};

function isObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function parseWorkflowGraph(raw: unknown): WorkflowGraph | null {
  if (!isObject(raw)) return null;
  const states = Array.isArray(raw.states) ? (raw.states as WorkflowStateDef[]) : null;
  const transitions = Array.isArray(raw.transitions)
    ? (raw.transitions as WorkflowTransitionDef[])
    : null;
  if (!states || !transitions) return null;
  const startStateCode = String(raw.startStateCode ?? '');
  const endStateCodes = Array.isArray(raw.endStateCodes)
    ? (raw.endStateCodes as string[])
    : [];
  return { states, transitions, startStateCode, endStateCodes };
}

export function checksumGraph(graph: WorkflowGraph): string {
  return createHash('sha256').update(JSON.stringify(graph)).digest('hex');
}

/**
 * Validate workflow graph structure.
 * Cycles are allowed for REWORK loops but START must be reachable and END must exist.
 */
export function validateWorkflowGraph(graph: WorkflowGraph): GraphValidationResult {
  const errors: string[] = [];
  if (!graph.states?.length) errors.push('GRAPH_NO_STATES');
  if (!graph.startStateCode) errors.push('GRAPH_NO_START');
  if (!graph.endStateCodes?.length) errors.push('GRAPH_NO_END');

  const codes = new Set<string>();
  for (const s of graph.states ?? []) {
    if (!s.code) errors.push('STATE_MISSING_CODE');
    else if (codes.has(s.code)) errors.push(`STATE_DUPLICATE:${s.code}`);
    else codes.add(s.code);
    if (!s.labelKey) errors.push(`STATE_MISSING_LABEL:${s.code || '?'}`);
    if (!['START', 'NORMAL', 'END'].includes(s.type)) {
      errors.push(`STATE_INVALID_TYPE:${s.code}`);
    }
  }

  if (graph.startStateCode && !codes.has(graph.startStateCode)) {
    errors.push(`START_UNKNOWN:${graph.startStateCode}`);
  }
  for (const end of graph.endStateCodes ?? []) {
    if (!codes.has(end)) errors.push(`END_UNKNOWN:${end}`);
  }

  const start = (graph.states ?? []).find((s) => s.code === graph.startStateCode);
  if (start && start.type !== 'START') errors.push('START_TYPE_MISMATCH');

  for (const t of graph.transitions ?? []) {
    if (!t.code) errors.push('TRANSITION_MISSING_CODE');
    if (!t.fromState || !codes.has(t.fromState)) {
      errors.push(`TRANSITION_FROM_UNKNOWN:${t.code || '?'}:${t.fromState}`);
    }
    if (!t.toState || !codes.has(t.toState)) {
      errors.push(`TRANSITION_TO_UNKNOWN:${t.code || '?'}:${t.toState}`);
    }
    if (t.conditions) {
      for (const c of t.conditions) {
        if (!c.field || !c.op) errors.push(`TRANSITION_BAD_CONDITION:${t.code}`);
      }
    }
  }

  // Reachability from START (ignore cycles)
  if (codes.size && graph.startStateCode && codes.has(graph.startStateCode)) {
    const adj = new Map<string, string[]>();
    for (const t of graph.transitions ?? []) {
      const list = adj.get(t.fromState) ?? [];
      list.push(t.toState);
      adj.set(t.fromState, list);
    }
    const seen = new Set<string>();
    const queue = [graph.startStateCode];
    while (queue.length) {
      const cur = queue.shift()!;
      if (seen.has(cur)) continue;
      seen.add(cur);
      for (const n of adj.get(cur) ?? []) queue.push(n);
    }
    for (const end of graph.endStateCodes ?? []) {
      if (!seen.has(end)) errors.push(`END_UNREACHABLE:${end}`);
    }
    for (const code of codes) {
      if (!seen.has(code) && code !== graph.startStateCode) {
        // Warn-level: orphan states are invalid for publish
        errors.push(`STATE_UNREACHABLE:${code}`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function findOutgoingTransitions(
  graph: WorkflowGraph,
  fromState: string,
): WorkflowTransitionDef[] {
  return (graph.transitions ?? [])
    .filter((t) => t.fromState === fromState)
    .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
}

export function getState(graph: WorkflowGraph, code: string): WorkflowStateDef | undefined {
  return (graph.states ?? []).find((s) => s.code === code);
}

export function isEndState(graph: WorkflowGraph, code: string): boolean {
  return (graph.endStateCodes ?? []).includes(code);
}
