import {
  businessRules,
  createDb,
  insuranceProducts,
  policyNumberSequences,
  quoteNumberSequences,
} from '@insuranex/database';
import { and, eq } from 'drizzle-orm';

type Db = ReturnType<typeof createDb>;

const DEFAULT_PRICING = {
  strategy: 'BASE_RATE_V1',
  baseRate: '0.012',
  coverRates: {
    FLOOD: '0.0015',
    EARTHQUAKE: '0.002',
    THEFT: '0.002',
    ACCIDENTAL_DAMAGE: '0.0015',
    THIRD_PARTY_LIABILITY: '0.001',
    BAGGAGE: '0.0008',
    TRIP_CANCELLATION: '0.0012',
  },
  discountRate: '0.05',
  surchargeRate: '0',
  taxRate: '0.1',
  feeAmount: '50',
  sumInsuredField: 'risk.sumInsured',
  roundingMode: 'HALF_UP',
};

export async function seedTenantQuotes(
  db: Db,
  opts: { tenantId: string; userId: string; includeMotorAgeRule: boolean },
) {
  const existingSeq = await db
    .select()
    .from(quoteNumberSequences)
    .where(eq(quoteNumberSequences.tenantId, opts.tenantId))
    .limit(1);
  if (!existingSeq[0]) {
    await db.insert(quoteNumberSequences).values({
      tenantId: opts.tenantId,
      prefix: 'Q',
      includeYear: true,
      padding: 6,
      lastSequence: 0,
      yearKey: new Date().getFullYear(),
    });
  }

  const existingPolicySeq = await db
    .select()
    .from(policyNumberSequences)
    .where(eq(policyNumberSequences.tenantId, opts.tenantId))
    .limit(1);
  if (!existingPolicySeq[0]) {
    await db.insert(policyNumberSequences).values({
      tenantId: opts.tenantId,
      prefix: 'POL',
      includeYear: true,
      padding: 6,
      lastSequence: 0,
      yearKey: new Date().getFullYear(),
    });
  }

  const products = await db
    .select()
    .from(insuranceProducts)
    .where(eq(insuranceProducts.tenantId, opts.tenantId));

  for (const product of products) {
    const cfg = (product.pricingConfig ?? {}) as Record<string, unknown>;
    if (!cfg.baseRate) {
      await db
        .update(insuranceProducts)
        .set({
          pricingConfig: {
            ...DEFAULT_PRICING,
            ...(product.code === 'PRIVATE_CAR'
              ? { baseRate: '0.015', coverRates: { ...DEFAULT_PRICING.coverRates, THEFT: '0.0025' } }
              : {}),
            ...(product.code === 'STANDARD_PROPERTY'
              ? { baseRate: '0.008', coverRates: { FLOOD: '0.002', EARTHQUAKE: '0.0025' } }
              : {}),
            ...(product.code === 'COMMERCIAL_DRONE'
              ? {
                  baseRate: '0.02',
                  coverRates: {
                    ACCIDENTAL_DAMAGE: '0.003',
                    THEFT: '0.002',
                    THIRD_PARTY_LIABILITY: '0.0015',
                  },
                }
              : {}),
          },
          updatedAt: new Date(),
        })
        .where(eq(insuranceProducts.id, product.id));
    }
  }

  if (opts.includeMotorAgeRule) {
    await ensureRule(db, {
      tenantId: opts.tenantId,
      userId: opts.userId,
      code: 'MOTOR_HIGH_AGE',
      nameKey: 'rule.motor_high_age',
      descriptionKey: 'rule.motor_high_age.description',
      productCode: 'PRIVATE_CAR',
      lobCode: 'MOTOR',
      priority: 10,
      conditions: [{ field: 'vehicle.age', op: 'gt', value: 15 }],
      actions: [
        {
          type: 'REFER',
          messageKey: 'rule.motor_high_age.message',
          messageCode: 'RULE_REFER',
        },
      ],
    });

    await ensureRule(db, {
      tenantId: opts.tenantId,
      userId: opts.userId,
      code: 'HIGH_SUM_INSURED_APPROVAL',
      nameKey: 'rule.high_sum_insured',
      descriptionKey: 'rule.high_sum_insured.description',
      productCode: null,
      lobCode: null,
      priority: 20,
      conditions: [{ field: 'sumInsured', op: 'gt', value: 5_000_000 }],
      actions: [
        {
          type: 'REQUIRE_APPROVAL',
          messageKey: 'rule.high_sum_insured.message',
          messageCode: 'RULE_APPROVAL',
        },
      ],
    });
  }
}

async function ensureRule(
  db: Db,
  input: {
    tenantId: string;
    userId: string;
    code: string;
    nameKey: string;
    descriptionKey: string;
    productCode: string | null;
    lobCode: string | null;
    priority: number;
    conditions: unknown[];
    actions: unknown[];
  },
) {
  const existing = await db
    .select()
    .from(businessRules)
    .where(and(eq(businessRules.tenantId, input.tenantId), eq(businessRules.code, input.code)))
    .limit(1);
  if (existing[0]) return existing[0];

  const [row] = await db
    .insert(businessRules)
    .values({
      tenantId: input.tenantId,
      code: input.code,
      nameKey: input.nameKey,
      descriptionKey: input.descriptionKey,
      scope: 'QUOTE',
      productCode: input.productCode,
      lobCode: input.lobCode,
      priority: input.priority,
      conditions: input.conditions,
      actions: input.actions,
      status: 'ACTIVE',
      createdBy: input.userId,
      updatedBy: input.userId,
    })
    .returning();
  return row;
}
