import type { ConfigComponentType, ConfigScope, ConfigStatus } from './types';

export type ConfigValidationIssue = {
  code: string;
  message: string;
  path?: string;
};

export type ConfigValidationResult = {
  valid: boolean;
  issues: ConfigValidationIssue[];
};

export function validateConfigurationDraft(input: {
  code: string;
  name: string;
  scope: ConfigScope;
  componentType: ConfigComponentType;
  status: ConfigStatus;
  payload?: Record<string, unknown>;
}): ConfigValidationResult {
  const issues: ConfigValidationIssue[] = [];

  if (!/^[a-z][a-z0-9_.]*$/.test(input.code)) {
    issues.push({
      code: 'INVALID_CODE',
      message: 'Code must be lowercase, start with a letter, and use letters, numbers, dots, underscores',
      path: 'code',
    });
  }

  if (!input.name.trim()) {
    issues.push({ code: 'MISSING_NAME', message: 'Name is required', path: 'name' });
  }

  if (input.status !== 'DRAFT' && input.status !== 'VALIDATED') {
    issues.push({
      code: 'INVALID_VALIDATE_STATUS',
      message: 'Only DRAFT or VALIDATED versions can be re-validated',
      path: 'status',
    });
  }

  if (input.componentType === 'FIELD') {
    const technicalType = input.payload?.technicalType;
    const semanticType = input.payload?.semanticType;
    if (typeof technicalType !== 'string' || !technicalType) {
      issues.push({
        code: 'MISSING_TECHNICAL_TYPE',
        message: 'FIELD configuration requires payload.technicalType',
        path: 'payload.technicalType',
      });
    }
    if (typeof semanticType !== 'string' || !semanticType) {
      issues.push({
        code: 'MISSING_SEMANTIC_TYPE',
        message: 'FIELD configuration requires payload.semanticType',
        path: 'payload.semanticType',
      });
    }
  }

  return { valid: issues.length === 0, issues };
}

/** Detect simple cycles in an adjacency list of item IDs. */
export function detectDependencyCycle(
  edges: Array<{ fromId: string; toId: string }>,
  startId: string,
): boolean {
  const graph = new Map<string, string[]>();
  for (const edge of edges) {
    const list = graph.get(edge.fromId) ?? [];
    list.push(edge.toId);
    graph.set(edge.fromId, list);
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();

  const dfs = (node: string): boolean => {
    if (visiting.has(node)) return true;
    if (visited.has(node)) return false;
    visiting.add(node);
    for (const next of graph.get(node) ?? []) {
      if (dfs(next)) return true;
    }
    visiting.delete(node);
    visited.add(node);
    return false;
  };

  return dfs(startId);
}
