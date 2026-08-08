/**
 * Inheritance foundation (BASE + OVERRIDE).
 * Phase 3 stores parent links; full merge resolution arrives with Form/Product engines.
 */
export type InheritanceSource = 'BASE' | 'OVERRIDE' | 'LOCAL';

export type InheritedValue<T> = {
  value: T;
  source: InheritanceSource;
  inheritedFromItemId?: string;
};

export function resolveInheritedValue<T>(
  local: T | undefined,
  parent: T | undefined,
  parentItemId?: string,
): InheritedValue<T | undefined> {
  if (local !== undefined) {
    return {
      value: local,
      source: parent !== undefined ? 'OVERRIDE' : 'LOCAL',
      inheritedFromItemId: parent !== undefined ? parentItemId : undefined,
    };
  }
  if (parent !== undefined) {
    return { value: parent, source: 'BASE', inheritedFromItemId: parentItemId };
  }
  return { value: undefined, source: 'LOCAL' };
}
