export type RuleOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'in'
  | 'notIn'
  | 'exists'
  | 'between';

export type RuleCondition = {
  field: string;
  op: RuleOperator;
  value?: unknown;
};

export type RuleActionType =
  | 'REJECT'
  | 'REFER'
  | 'REQUIRE_APPROVAL'
  | 'SET_VALUE'
  | 'ADD_MESSAGE'
  | 'SELECT_TARIFF';

export type RuleAction = {
  type: RuleActionType;
  messageKey?: string;
  messageCode?: string;
  field?: string;
  value?: unknown;
  tariffCode?: string;
  params?: Record<string, unknown>;
};

export type BusinessRuleDefinition = {
  code: string;
  nameKey: string;
  descriptionKey?: string;
  scope?: string;
  priority: number;
  conditions: RuleCondition[];
  actions: RuleAction[];
  status?: string;
};

export type RuleOutcome =
  | 'PASS'
  | 'REJECT'
  | 'REFER'
  | 'REQUIRE_APPROVAL'
  | 'MESSAGE'
  | 'SET_VALUE'
  | 'SELECT_TARIFF';

export type RuleMessage = {
  messageKey: string;
  messageCode?: string;
  ruleCode: string;
  params?: Record<string, unknown>;
};

export type FiredRuleResult = {
  ruleCode: string;
  outcome: RuleOutcome;
  messages: RuleMessage[];
  setValues: Record<string, unknown>;
  tariffCode?: string;
};

export type RuleExecutionResult = {
  outcome: RuleOutcome;
  fired: FiredRuleResult[];
  messages: RuleMessage[];
  setValues: Record<string, unknown>;
  tariffCode?: string;
};

function getPath(context: Record<string, unknown>, path: string): unknown {
  if (!path) return undefined;
  if (Object.prototype.hasOwnProperty.call(context, path)) {
    return context[path];
  }
  const parts = path.split('.');
  let current: unknown = context;
  for (const part of parts) {
    if (current == null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function toComparableNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return null;
}

export function evaluateCondition(condition: RuleCondition, context: Record<string, unknown>): boolean {
  const left = getPath(context, condition.field);
  const { op, value } = condition;

  switch (op) {
    case 'exists':
      return left !== undefined && left !== null && left !== '';
    case 'eq':
      return left === value;
    case 'neq':
      return left !== value;
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const l = toComparableNumber(left);
      const r = toComparableNumber(value);
      if (l == null || r == null) return false;
      if (op === 'gt') return l > r;
      if (op === 'gte') return l >= r;
      if (op === 'lt') return l < r;
      return l <= r;
    }
    case 'in':
      return Array.isArray(value) && value.includes(left);
    case 'notIn':
      return Array.isArray(value) && !value.includes(left);
    case 'between': {
      if (!Array.isArray(value) || value.length < 2) return false;
      const l = toComparableNumber(left);
      const a = toComparableNumber(value[0]);
      const b = toComparableNumber(value[1]);
      if (l == null || a == null || b == null) return false;
      return l >= a && l <= b;
    }
    default:
      return false;
  }
}

function outcomeRank(outcome: RuleOutcome): number {
  switch (outcome) {
    case 'REJECT':
      return 50;
    case 'REFER':
      return 40;
    case 'REQUIRE_APPROVAL':
      return 30;
    case 'SELECT_TARIFF':
      return 20;
    case 'SET_VALUE':
    case 'MESSAGE':
      return 10;
    default:
      return 0;
  }
}

function mergeOutcome(current: RuleOutcome, next: RuleOutcome): RuleOutcome {
  return outcomeRank(next) > outcomeRank(current) ? next : current;
}

/**
 * Deterministic sandboxed rule evaluation.
 * Does NOT evaluate arbitrary JavaScript or SQL.
 */
export function evaluateRules(
  rules: BusinessRuleDefinition[],
  context: Record<string, unknown>,
): RuleExecutionResult {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  const fired: FiredRuleResult[] = [];
  const messages: RuleMessage[] = [];
  const setValues: Record<string, unknown> = {};
  let outcome: RuleOutcome = 'PASS';
  let tariffCode: string | undefined;

  for (const rule of sorted) {
    if (rule.status && rule.status !== 'ACTIVE') continue;
    const matched = rule.conditions.every((c) => evaluateCondition(c, context));
    if (!matched) continue;

    const ruleMessages: RuleMessage[] = [];
    let ruleOutcome: RuleOutcome = 'PASS';
    let ruleTariff: string | undefined;

    for (const action of rule.actions) {
      switch (action.type) {
        case 'REJECT':
          ruleOutcome = mergeOutcome(ruleOutcome, 'REJECT');
          if (action.messageKey) {
            const msg = {
              messageKey: action.messageKey,
              messageCode: action.messageCode ?? 'RULE_REJECT',
              ruleCode: rule.code,
              params: action.params,
            };
            ruleMessages.push(msg);
            messages.push(msg);
          }
          break;
        case 'REFER':
          ruleOutcome = mergeOutcome(ruleOutcome, 'REFER');
          if (action.messageKey) {
            const msg = {
              messageKey: action.messageKey,
              messageCode: action.messageCode ?? 'RULE_REFER',
              ruleCode: rule.code,
              params: action.params,
            };
            ruleMessages.push(msg);
            messages.push(msg);
          }
          break;
        case 'REQUIRE_APPROVAL':
          ruleOutcome = mergeOutcome(ruleOutcome, 'REQUIRE_APPROVAL');
          if (action.messageKey) {
            const msg = {
              messageKey: action.messageKey,
              messageCode: action.messageCode ?? 'RULE_APPROVAL',
              ruleCode: rule.code,
              params: action.params,
            };
            ruleMessages.push(msg);
            messages.push(msg);
          }
          break;
        case 'ADD_MESSAGE':
          ruleOutcome = mergeOutcome(ruleOutcome, 'MESSAGE');
          if (action.messageKey) {
            const msg = {
              messageKey: action.messageKey,
              messageCode: action.messageCode ?? 'RULE_MESSAGE',
              ruleCode: rule.code,
              params: action.params,
            };
            ruleMessages.push(msg);
            messages.push(msg);
          }
          break;
        case 'SET_VALUE':
          ruleOutcome = mergeOutcome(ruleOutcome, 'SET_VALUE');
          if (action.field) {
            setValues[action.field] = action.value;
          }
          break;
        case 'SELECT_TARIFF':
          ruleOutcome = mergeOutcome(ruleOutcome, 'SELECT_TARIFF');
          ruleTariff = action.tariffCode ?? (typeof action.value === 'string' ? action.value : undefined);
          tariffCode = ruleTariff ?? tariffCode;
          break;
        default:
          break;
      }
    }

    fired.push({
      ruleCode: rule.code,
      outcome: ruleOutcome,
      messages: ruleMessages,
      setValues: { ...setValues },
      tariffCode: ruleTariff,
    });
    outcome = mergeOutcome(outcome, ruleOutcome);
  }

  return { outcome, fired, messages, setValues, tariffCode };
}
