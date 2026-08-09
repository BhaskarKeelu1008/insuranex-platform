export * from './money';
export * from './pricing';

export const rating_enginePackage = {
  name: '@insuranex/rating-engine',
  phase: 6,
} as const;

/** Alias used in docs — pricing foundation lives in rating-engine for Phase 6. */
export const pricing_enginePackage = rating_enginePackage;
