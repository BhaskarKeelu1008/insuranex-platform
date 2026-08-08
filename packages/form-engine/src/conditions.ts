import type { FormValues, UiCondition } from './types';

function getValue(values: FormValues, field: string): unknown {
  return values[field];
}

/**
 * Evaluate a limited UI condition. Does not execute arbitrary code.
 */
export function evaluateCondition(condition: UiCondition | null | undefined, values: FormValues): boolean {
  if (!condition) return true;
  const actual = getValue(values, condition.field);

  switch (condition.op) {
    case 'eq':
      return actual === condition.value;
    case 'neq':
      return actual !== condition.value;
    case 'in':
      return Array.isArray(condition.value) && condition.value.includes(actual as never);
    case 'not_in':
      return Array.isArray(condition.value) && !condition.value.includes(actual as never);
    case 'empty':
      return actual === undefined || actual === null || actual === '' || (Array.isArray(actual) && actual.length === 0);
    case 'not_empty':
      return !(actual === undefined || actual === null || actual === '' || (Array.isArray(actual) && actual.length === 0));
    default:
      return false;
  }
}
