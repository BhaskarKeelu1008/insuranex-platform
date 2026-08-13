import { describe, expect, it } from 'vitest';

import {
  deriveRiskDisplayName,
  parseMoneyForDisplay,
  resolveMessageKey,
  resolveRiskTitle,
  resolveSumInsuredDisplay,
} from './quotePresentation';

describe('quotePresentation', () => {
  it('maps rating premium keys to catalog keys', () => {
    expect(resolveMessageKey('quote.premium.base')).toBe('quotes.premium.base');
    expect(resolveMessageKey('quotes.premium.tax')).toBe('quotes.premium.tax');
    expect(resolveMessageKey('cover.maternity')).toBe('cover.maternity');
  });

  it('prefers person full name for risk titles', () => {
    const title = resolveRiskTitle(
      { 'person.fullName': 'Jane Doe', 'person.relationship': 'Spouse' },
      'PERSON 02',
      'PERSON',
      2,
      (key) => (key === 'quotes.riskRole.PERSON' ? 'Insured member' : key),
    );
    expect(title).toBe('Jane Doe');
  });

  it('falls back to localized role label instead of PERSON #n', () => {
    const title = resolveRiskTitle({}, 'PERSON', 'PERSON', 3, (key) =>
      key === 'quotes.riskRole.PERSON' ? 'Insured member' : key,
    );
    expect(title).toBe('Insured member 03');
  });

  it('resolves sum insured from configured field codes', () => {
    expect(resolveSumInsuredDisplay({ 'risk.sumInsured': '1000000' })).toBe('1000000');
    expect(resolveSumInsuredDisplay({ 'vehicle.vehicleValue': '250000' })).toBe('250000');
  });

  it('derives display names for persistence', () => {
    expect(
      deriveRiskDisplayName({ 'person.fullName': 'John Doe' }, 'PERSON', 1),
    ).toBe('John Doe');
  });

  it('parses money strings for display only', () => {
    expect(parseMoneyForDisplay('50.25')).toBe(50.25);
    expect(parseMoneyForDisplay('')).toBe(0);
    expect(parseMoneyForDisplay('abc')).toBe(0);
  });
});
