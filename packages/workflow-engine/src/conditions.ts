/**
 * Safe workflow condition evaluation via rule-engine + money-aware numeric compare.
 */
import { evaluateCondition, type RuleCondition } from '@insuranex/rule-engine';
import { moneyCmp, moneyFromDecimal, currencyScale } from '@insuranex/rating-engine';

import type { WorkflowContext } from './types';

function isMoneyLike(value: unknown): boolean {
  if (typeof value === 'number' && Number.isFinite(value)) return true;
  if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())) return true;
  return false;
}

/**
 * Evaluate transition conditions. Uses moneyCmp for gt/gte/lt/lte when both sides are money-like.
 * Never executes JavaScript / SQL / shell.
 */
export function evaluateWorkflowConditions(
  conditions: RuleCondition[] | undefined,
  context: WorkflowContext,
): boolean {
  if (!conditions?.length) return true;
  const currency = String(context.currencyCode ?? 'USD');
  const scale = currencyScale(currency);

  return conditions.every((condition) => {
    if (['gt', 'gte', 'lt', 'lte'].includes(condition.op)) {
      const left = context[condition.field] ?? getNested(context, condition.field);
      const right = condition.value;
      if (isMoneyLike(left) && isMoneyLike(right)) {
        try {
          const a = moneyFromDecimal(String(left), currency, scale);
          const b = moneyFromDecimal(String(right), currency, scale);
          const cmp = moneyCmp(a, b);
          if (condition.op === 'gt') return cmp > 0;
          if (condition.op === 'gte') return cmp >= 0;
          if (condition.op === 'lt') return cmp < 0;
          return cmp <= 0;
        } catch {
          return false;
        }
      }
    }
    return evaluateCondition(condition, context as Record<string, unknown>);
  });
}

function getNested(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const p of parts) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
}

/**
 * Select the first matching outgoing transition (priority ASC).
 */
export function selectTransition<T extends { conditions?: RuleCondition[]; priority?: number }>(
  transitions: T[],
  context: WorkflowContext,
): T | null {
  const sorted = [...transitions].sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
  for (const t of sorted) {
    if (evaluateWorkflowConditions(t.conditions, context)) return t;
  }
  return null;
}
