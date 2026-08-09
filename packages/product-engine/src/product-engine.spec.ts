import { describe, expect, it } from 'vitest';

import {
  findEffectiveDateOverlap,
  prepareTemplateClone,
  resolveFieldBehavior,
  type ProductSnapshot,
} from './index';

describe('resolveFieldBehavior', () => {
  it('uses assignment overrides over field defaults', () => {
    expect(
      resolveFieldBehavior({ required: true, visible: false }, { required: false, visible: true }),
    ).toEqual({ required: true, readOnly: false, visible: false });
  });

  it('falls back when override is null', () => {
    expect(resolveFieldBehavior({ required: null }, { required: true })).toEqual({
      required: true,
      readOnly: false,
      visible: true,
    });
  });
});

describe('findEffectiveDateOverlap', () => {
  it('detects overlapping windows for same code', () => {
    const conflict = findEffectiveDateOverlap(
      {
        code: 'PRIVATE_CAR',
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: new Date('2026-12-31'),
      },
      [
        {
          code: 'PRIVATE_CAR',
          effectiveFrom: new Date('2026-06-01'),
          effectiveTo: null,
        },
      ],
    );
    expect(conflict).toBe('PRIVATE_CAR');
  });

  it('allows non-overlapping windows', () => {
    expect(
      findEffectiveDateOverlap(
        {
          code: 'PRIVATE_CAR',
          effectiveFrom: new Date('2027-01-01'),
          effectiveTo: null,
        },
        [
          {
            code: 'PRIVATE_CAR',
            effectiveFrom: new Date('2025-01-01'),
            effectiveTo: new Date('2026-12-31'),
          },
        ],
      ),
    ).toBeNull();
  });
});

describe('prepareTemplateClone', () => {
  it('resets identity and business status for draft clone', () => {
    const snapshot: ProductSnapshot = {
      schemaVersion: 1,
      product: {
        id: 'src',
        code: 'MOTOR_TEMPLATE',
        nameKey: 'product.private_car',
        descriptionKey: '',
        lobCode: 'MOTOR',
        businessStatus: 'ACTIVE',
        supportedCurrencies: ['USD'],
        supportedLocales: ['en-US'],
        pricingConfig: {},
        effectiveFrom: null,
        effectiveTo: null,
      },
      subClasses: [],
      covers: [],
      risks: [],
      fieldAssignments: [],
    };
    const cloned = prepareTemplateClone({
      templateCode: 'MOTOR_PRIVATE_CAR',
      newProductCode: 'FLEET_CAR',
      lobCode: 'MOTOR',
      snapshot,
    });
    expect(cloned.product.code).toBe('FLEET_CAR');
    expect(cloned.product.businessStatus).toBe('DRAFT');
    expect(cloned.product.id).toBe('');
  });
});
