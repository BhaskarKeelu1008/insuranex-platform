import { evaluateCondition, evaluateRules } from './evaluate';
import type {
  BusinessRuleDefinition,
  RuleAction,
  RuleCondition,
  RuleExecutionResult,
  RuleOperator,
  RuleOutcome,
} from './evaluate';

export type {
  BusinessRuleDefinition,
  RuleAction,
  RuleCondition,
  RuleExecutionResult,
  RuleOperator,
  RuleOutcome,
};

export { evaluateCondition, evaluateRules };

export const rule_enginePackage = {
  name: '@insuranex/rule-engine',
  phase: 6,
} as const;
