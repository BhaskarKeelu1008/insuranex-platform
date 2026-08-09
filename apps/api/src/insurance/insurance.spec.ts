import { describe, expect, it } from 'vitest';
import {
  assertConfigStatusTransition,
  findEffectiveDateOverlap,
  isMutableConfigStatus,
  prepareTemplateClone,
  resolveFieldBehavior,
  type ProductSnapshot,
} from '@insuranex/product-engine';
import { AppError } from '@insuranex/shared';

import { ensureDraftMutable } from './insurance.service';

describe('Phase 5 insurance field override / snapshot helpers', () => {
  it('resolveFieldBehavior prefers assignment overrides', () => {
    expect(
      resolveFieldBehavior(
        { required: true, readOnly: true, visible: false },
        { required: false, readOnly: false, visible: true },
      ),
    ).toEqual({ required: true, readOnly: true, visible: false });
  });

  it('resolveFieldBehavior falls back when override is null', () => {
    expect(resolveFieldBehavior({ required: null, visible: null }, { required: true })).toEqual({
      required: true,
      readOnly: false,
      visible: true,
    });
  });

  it('prepareTemplateClone resets identity for draft clone', () => {
    const snapshot: ProductSnapshot = {
      schemaVersion: 1,
      product: {
        id: 'src-id',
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
      subClasses: [{ id: 'sc1', code: 'PRIVATE', nameKey: 'sc.private', descriptionKey: '', displayOrder: 0 }],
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
    expect(cloned.subClasses).toHaveLength(1);
  });

  it('findEffectiveDateOverlap detects conflicting windows', () => {
    expect(
      findEffectiveDateOverlap(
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
      ),
    ).toBe('PRIVATE_CAR');
  });

  it('ensureDraftMutable allows DRAFT/VALIDATED and rejects PUBLISHED', () => {
    expect(isMutableConfigStatus('DRAFT')).toBe(true);
    expect(() => ensureDraftMutable({ status: 'DRAFT' })).not.toThrow();
    expect(() => ensureDraftMutable({ status: 'PUBLISHED' })).toThrow(AppError);
    expect(() => assertConfigStatusTransition('APPROVED', 'PUBLISHED')).not.toThrow();
    expect(() => assertConfigStatusTransition('PUBLISHED', 'DRAFT')).toThrow();
  });
});
