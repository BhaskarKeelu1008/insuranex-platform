import { describe, expect, it } from 'vitest';

import { evaluateCondition, evaluateRules } from './evaluate';

describe('rule-engine', () => {
  it('evaluates numeric and in operators', () => {
    expect(evaluateCondition({ field: 'vehicle.age', op: 'gt', value: 15 }, { 'vehicle.age': 16 })).toBe(true);
    expect(evaluateCondition({ field: 'usage', op: 'in', value: ['COMMERCIAL'] }, { usage: 'PRIVATE' })).toBe(
      false,
    );
    expect(evaluateCondition({ field: 'sumInsured', op: 'between', value: [1000, 5000] }, { sumInsured: 3000 })).toBe(
      true,
    );
  });

  it('aggregates REFER over PASS and returns structured messages', () => {
    const result = evaluateRules(
      [
        {
          code: 'MOTOR_HIGH_AGE',
          nameKey: 'rule.motor_high_age',
          priority: 10,
          conditions: [{ field: 'vehicle.age', op: 'gt', value: 15 }],
          actions: [
            {
              type: 'REFER',
              messageKey: 'rule.motor_high_age.message',
              messageCode: 'RULE_REFER',
            },
          ],
          status: 'ACTIVE',
        },
      ],
      { 'vehicle.age': 20 },
    );

    expect(result.outcome).toBe('REFER');
    expect(result.fired[0]?.ruleCode).toBe('MOTOR_HIGH_AGE');
    expect(result.messages[0]?.messageKey).toBe('rule.motor_high_age.message');
  });

  it('does not fire inactive rules', () => {
    const result = evaluateRules(
      [
        {
          code: 'X',
          nameKey: 'x',
          priority: 1,
          conditions: [{ field: 'a', op: 'eq', value: 1 }],
          actions: [{ type: 'REJECT', messageKey: 'm' }],
          status: 'INACTIVE',
        },
      ],
      { a: 1 },
    );
    expect(result.outcome).toBe('PASS');
  });
});
